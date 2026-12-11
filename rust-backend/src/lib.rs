pub mod auth;
pub mod store;
pub mod validation;
pub mod voice_dsp;
pub mod zip;

include!(concat!(env!("OUT_DIR"), "/embedded_assets.rs"));

use std::collections::{HashMap, HashSet};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{DefaultBodyLimit, Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::mpsc;

use auth::{load_or_create_session_secret, sign_session_token, verify_session_token};
use store::{AppStore, VoiceNotePayload};
use zip::build_zip_buffer;

static EMBEDDED_SERVER_STARTED: OnceLock<()> = OnceLock::new();
static EMBEDDED_SERVER_RUNNING: AtomicBool = AtomicBool::new(false);

struct ConnectedClient {
    user_id: Option<String>,
    tx: mpsc::UnboundedSender<String>,
}

struct AppState {
    store: Mutex<AppStore>,
    jwt_secret: Vec<u8>,
    clients: Mutex<HashMap<usize, ConnectedClient>>,
    next_client_id: AtomicUsize,
}

impl AppState {
    fn online_user_ids(&self) -> Vec<String> {
        let guard = self.clients.lock().expect("clients lock");
        let mut set = HashSet::new();
        for c in guard.values() {
            if let Some(ref uid) = c.user_id {
                set.insert(uid.clone());
            }
        }
        set.into_iter().collect()
    }

    fn broadcast_event(&self, event: &Value, target_user_ids: Option<&[String]>) {
        let raw = event.to_string();
        let guard = self.clients.lock().expect("clients lock");
        for client in guard.values() {
            if let Some(targets) = target_user_ids {
                let Some(ref uid) = client.user_id else {
                    continue;
                };
                if !targets.iter().any(|t| t == uid) {
                    continue;
                }
            }
            let _ = client.tx.send(raw.clone());
        }
    }
}

type SharedState = Arc<AppState>;
type ApiError = (StatusCode, Json<Value>);

fn err_json(status: StatusCode, msg: impl Into<String>) -> ApiError {
    (status, Json(json!({ "error": msg.into() })))
}

fn extract_bearer_token(headers: &HeaderMap) -> Option<&str> {
    let raw = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    let token = raw.strip_prefix("Bearer ")?.trim();
    if token.is_empty() {
        None
    } else {
        Some(token)
    }
}

fn get_viewer_id(state: &SharedState, headers: &HeaderMap) -> Option<String> {
    let token = extract_bearer_token(headers)?;
    let payload = verify_session_token(&state.jwt_secret, token)?;
    let store = state.store.lock().expect("store lock");
    store.get_user_by_id(&payload.sub).map(|u| u.public.id)
}

fn require_auth(state: &SharedState, headers: &HeaderMap) -> Result<String, ApiError> {
    get_viewer_id(state, headers)
        .ok_or_else(|| err_json(StatusCode::UNAUTHORIZED, "Требуется вход по почте"))
}

// --- Request DTOs ---

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RegisterBody {
    email: Option<String>,
    password: Option<String>,
    username: Option<String>,
    display_name: Option<String>,
    avatar_emoji: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SignInBody {
    email: Option<String>,
    password: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProfileBody {
    display_name: Option<String>,
    bio: Option<String>,
    avatar_emoji: Option<String>,
    pin_label: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PostsQuery {
    filter: Option<String>,
    tag: Option<String>,
    clan: Option<String>,
    author_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreatePostBody {
    content: Option<String>,
    image_url: Option<String>,
    poll_options: Option<Vec<String>>,
    quoted_post_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct VoteBody {
    option_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CommentBody {
    content: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateRoomBody {
    title: Option<String>,
    description: Option<String>,
    avatar_emoji: Option<String>,
    topic_tag: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OpenDmBody {
    peer_user_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SendMessageBody {
    content: Option<String>,
    reply_to_id: Option<String>,
    voice: Option<VoiceNotePayload>,
    burn_after_sec: Option<i64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReactionBody {
    emoji: Option<String>,
}

#[derive(Deserialize)]
struct WsQuery {
    token: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AndroidFileDto {
    path: &'static str,
    language: &'static str,
    size: usize,
    content: &'static str,
}

// --- Route handlers ---

async fn health_handler() -> Json<Value> {
    Json(json!({
        "ok": true,
        "runtime": "rust",
        "embedWeb": !DIST_FILES.is_empty()
    }))
}

async fn register_handler(
    State(state): State<SharedState>,
    Json(body): Json<RegisterBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let mut store = state.store.lock().expect("store lock");
    let user = store
        .register_by_email(
            body.email.as_deref().unwrap_or(""),
            body.password.as_deref().unwrap_or(""),
            body.username.as_deref().unwrap_or(""),
            body.display_name.as_deref().unwrap_or(""),
            body.avatar_emoji.as_deref(),
        )
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    let token = sign_session_token(&state.jwt_secret, &user.public.id, &user.email);
    Ok((
        StatusCode::CREATED,
        Json(json!({ "accessToken": token, "user": user })),
    ))
}

async fn sign_in_handler(
    State(state): State<SharedState>,
    Json(body): Json<SignInBody>,
) -> Result<Json<Value>, ApiError> {
    let store = state.store.lock().expect("store lock");
    let user = store
        .sign_in_by_email(
            body.email.as_deref().unwrap_or(""),
            body.password.as_deref().unwrap_or(""),
        )
        .map_err(|e| err_json(StatusCode::UNAUTHORIZED, e))?;
    let token = sign_session_token(&state.jwt_secret, &user.public.id, &user.email);
    Ok(Json(json!({ "accessToken": token, "user": user })))
}

async fn me_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let store = state.store.lock().expect("store lock");
    let user = store
        .get_user_by_id(&uid)
        .ok_or_else(|| err_json(StatusCode::NOT_FOUND, "Пользователь не найден"))?;
    Ok(Json(json!({ "user": user })))
}

async fn logout_handler() -> Json<Value> {
    Json(json!({ "ok": true }))
}

async fn users_list_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Json<Value> {
    let viewer_id = get_viewer_id(&state, &headers);
    let store = state.store.lock().expect("store lock");
    let users = store.list_users(viewer_id.as_deref());
    drop(store);
    Json(json!({ "users": users, "onlineUserIds": state.online_user_ids() }))
}

async fn update_profile_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<UpdateProfileBody>,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let user = store
        .update_profile(
            &uid,
            body.display_name.as_deref(),
            body.bio.as_deref(),
            body.avatar_emoji.as_deref(),
            body.pin_label.as_deref(),
        )
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    Ok(Json(json!({ "user": user })))
}

async fn toggle_follow_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(target_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let (is_following, followers_count) = store
        .toggle_follow(&uid, &target_id)
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    Ok(Json(json!({
        "isFollowing": is_following,
        "followersCount": followers_count
    })))
}

async fn discovery_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Json<Value> {
    let viewer_id = get_viewer_id(&state, &headers);
    let store = state.store.lock().expect("store lock");
    let hashtags = store.get_trending_hashtags();
    let clans = store.get_top_clans();
    let users = store.list_users(viewer_id.as_deref());
    drop(store);
    Json(json!({
        "hashtags": hashtags,
        "clans": clans,
        "users": users,
        "onlineUserIds": state.online_user_ids()
    }))
}

async fn list_posts_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(q): Query<PostsQuery>,
) -> Json<Value> {
    let viewer_id = get_viewer_id(&state, &headers);
    let filter = match q.filter.as_deref() {
        Some("following") => "following",
        Some("polls") => "polls",
        _ => "all",
    };
    let store = state.store.lock().expect("store lock");
    let posts = store.list_posts(
        viewer_id.as_deref(),
        filter,
        q.tag.as_deref(),
        q.clan.as_deref(),
        q.author_id.as_deref(),
    );
    Json(json!({ "posts": posts }))
}

async fn create_post_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<CreatePostBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let post = store
        .create_post(
            &uid,
            body.content.as_deref().unwrap_or(""),
            body.image_url.as_deref(),
            body.poll_options,
            body.quoted_post_id.as_deref(),
        )
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    drop(store);
    state.broadcast_event(&json!({ "type": "post:new", "post": post }), None);
    Ok((StatusCode::CREATED, Json(json!({ "post": post }))))
}

async fn toggle_like_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(post_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let post = store
        .toggle_like(&uid, &post_id)
        .map_err(|e| err_json(StatusCode::NOT_FOUND, e))?;
    Ok(Json(json!({ "post": post })))
}

async fn toggle_repost_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(post_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let post = store
        .toggle_repost(&uid, &post_id)
        .map_err(|e| err_json(StatusCode::NOT_FOUND, e))?;
    Ok(Json(json!({ "post": post })))
}

async fn vote_poll_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(post_id): Path<String>,
    Json(body): Json<VoteBody>,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let post = store
        .vote_poll(&uid, &post_id, body.option_id.as_deref().unwrap_or(""))
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    Ok(Json(json!({ "post": post })))
}

async fn list_comments_handler(
    State(state): State<SharedState>,
    Path(post_id): Path<String>,
) -> Json<Value> {
    let store = state.store.lock().expect("store lock");
    Json(json!({ "comments": store.list_comments(&post_id) }))
}

async fn create_comment_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(post_id): Path<String>,
    Json(body): Json<CommentBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let comment = store
        .create_comment(&uid, &post_id, body.content.as_deref().unwrap_or(""))
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    Ok((StatusCode::CREATED, Json(json!({ "comment": comment }))))
}

async fn list_chats_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
) -> Json<Value> {
    let viewer_id = get_viewer_id(&state, &headers);
    let mut store = state.store.lock().expect("store lock");
    let chats = store.list_chats(viewer_id.as_deref());
    drop(store);
    Json(json!({ "chats": chats, "onlineUserIds": state.online_user_ids() }))
}

async fn create_room_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<CreateRoomBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let chat = store
        .create_open_room(
            &uid,
            body.title.as_deref().unwrap_or(""),
            body.description.as_deref(),
            body.avatar_emoji.as_deref(),
            body.topic_tag.as_deref(),
        )
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    drop(store);
    state.broadcast_event(&json!({ "type": "chat:created", "chat": chat }), None);
    Ok((StatusCode::CREATED, Json(json!({ "chat": chat }))))
}

async fn open_dm_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<OpenDmBody>,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let peer_id = body.peer_user_id.as_deref().unwrap_or("");
    let mut store = state.store.lock().expect("store lock");
    let (chat, created) = store
        .open_or_create_dm(&uid, peer_id)
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    drop(store);
    if created {
        let targets = [uid, peer_id.to_string()];
        state.broadcast_event(
            &json!({ "type": "chat:created", "chat": chat }),
            Some(&targets),
        );
    }
    Ok(Json(json!({ "chat": chat })))
}

async fn list_messages_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(chat_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let viewer_id = get_viewer_id(&state, &headers);
    let mut store = state.store.lock().expect("store lock");
    let messages = store
        .list_messages(viewer_id.as_deref(), &chat_id)
        .map_err(|e| err_json(StatusCode::FORBIDDEN, e))?;
    Ok(Json(json!({ "messages": messages })))
}

async fn send_message_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path(chat_id): Path<String>,
    Json(body): Json<SendMessageBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let (message, targets) = store
        .send_message(
            &uid,
            &chat_id,
            body.content.as_deref(),
            body.reply_to_id.as_deref(),
            body.voice,
            body.burn_after_sec,
        )
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    drop(store);
    state.broadcast_event(
        &json!({ "type": "message:new", "message": message }),
        targets.as_deref(),
    );
    Ok((StatusCode::CREATED, Json(json!({ "message": message }))))
}

async fn toggle_reaction_handler(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Path((chat_id, message_id)): Path<(String, String)>,
    Json(body): Json<ReactionBody>,
) -> Result<Json<Value>, ApiError> {
    let uid = require_auth(&state, &headers)?;
    let mut store = state.store.lock().expect("store lock");
    let (reactions, targets) = store
        .toggle_reaction(&uid, &chat_id, &message_id, body.emoji.as_deref().unwrap_or(""))
        .map_err(|e| err_json(StatusCode::BAD_REQUEST, e))?;
    drop(store);
    state.broadcast_event(
        &json!({
            "type": "message:reaction",
            "chatId": chat_id,
            "messageId": message_id,
            "reactions": reactions
        }),
        targets.as_deref(),
    );
    Ok(Json(json!({ "reactions": reactions })))
}

async fn android_files_handler() -> Json<Value> {
    let files: Vec<AndroidFileDto> = ANDROID_FILES
        .iter()
        .map(|&(path, language, content)| AndroidFileDto {
            path,
            language,
            size: content.len(),
            content,
        })
        .collect();
    Json(json!({
        "packageName": "com.itdopen.app",
        "minSdk": 29,
        "targetSdk": 35,
        "files": files
    }))
}

async fn android_download_handler() -> Result<Response, ApiError> {
    if ANDROID_FILES.is_empty() {
        return Err(err_json(StatusCode::NOT_FOUND, "Android-проект не найден"));
    }
    let entries: Vec<(String, &[u8])> = ANDROID_FILES
        .iter()
        .map(|&(path, _, content)| (format!("itd-open-android/{}", path), content.as_bytes()))
        .collect();
    let refs: Vec<(&str, &[u8])> = entries.iter().map(|(n, b)| (n.as_str(), *b)).collect();
    let zip_bytes = build_zip_buffer(&refs);

    Ok((
        [
            (header::CONTENT_TYPE, "application/zip"),
            (
                header::CONTENT_DISPOSITION,
                "attachment; filename=\"itd-open-android.zip\"",
            ),
        ],
        zip_bytes,
    )
        .into_response())
}

// --- WebSocket Hub ---

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<SharedState>,
    Query(query): Query<WsQuery>,
) -> Response {
    ws.on_upgrade(move |socket| handle_socket(socket, state, query.token))
}

async fn handle_socket(socket: WebSocket, state: SharedState, query_token: Option<String>) {
    let (mut sender, mut receiver) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();
    let client_id = state.next_client_id.fetch_add(1, Ordering::Relaxed);

    let initial_uid = query_token.as_deref().and_then(|tok| {
        let payload = verify_session_token(&state.jwt_secret, tok)?;
        let store = state.store.lock().expect("store lock");
        store.get_user_by_id(&payload.sub).map(|u| u.public.id)
    });

    {
        let mut guard = state.clients.lock().expect("clients lock");
        guard.insert(
            client_id,
            ConnectedClient {
                user_id: initial_uid.clone(),
                tx: tx.clone(),
            },
        );
    }

    if let Some(ref uid) = initial_uid {
        let online = state.online_user_ids();
        let _ = tx.send(json!({ "type": "auth:ok", "userId": uid, "onlineUserIds": online }).to_string());
        state.broadcast_event(&json!({ "type": "presence", "onlineUserIds": online }), None);
    }

    let send_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if sender.send(Message::Text(msg)).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(frame)) = receiver.next().await {
        let Message::Text(raw) = frame else {
            continue;
        };
        let Ok(parsed) = serde_json::from_str::<Value>(&raw) else {
            continue;
        };
        let kind = parsed.get("type").and_then(|v| v.as_str()).unwrap_or("");
        if kind == "auth" {
            let tok = parsed.get("token").and_then(|v| v.as_str()).unwrap_or("");
            let valid_uid = verify_session_token(&state.jwt_secret, tok).and_then(|payload| {
                let store = state.store.lock().expect("store lock");
                store.get_user_by_id(&payload.sub).map(|u| u.public.id)
            });
            if let Some(uid) = valid_uid {
                {
                    let mut guard = state.clients.lock().expect("clients lock");
                    if let Some(c) = guard.get_mut(&client_id) {
                        c.user_id = Some(uid.clone());
                    }
                }
                let online = state.online_user_ids();
                let _ = tx.send(json!({ "type": "auth:ok", "userId": uid, "onlineUserIds": online }).to_string());
                state.broadcast_event(&json!({ "type": "presence", "onlineUserIds": online }), None);
            } else {
                let _ = tx.send(json!({ "type": "auth:error", "message": "Недействительный токен" }).to_string());
            }
        } else if kind == "typing" {
            let chat_id = parsed.get("chatId").and_then(|v| v.as_str()).unwrap_or("");
            let uid = {
                let guard = state.clients.lock().expect("clients lock");
                guard.get(&client_id).and_then(|c| c.user_id.clone())
            };
            if let Some(uid) = uid {
                let info = {
                    let store = state.store.lock().expect("store lock");
                    if store.can_access_chat(Some(&uid), chat_id) {
                        store.get_user_by_id(&uid).map(|u| u.public.display_name)
                    } else {
                        None
                    }
                };
                if let Some(display_name) = info {
                    state.broadcast_event(
                        &json!({
                            "type": "typing",
                            "chatId": chat_id,
                            "userId": uid,
                            "displayName": display_name
                        }),
                        None,
                    );
                }
            }
        }
    }

    let was_authed = {
        let mut guard = state.clients.lock().expect("clients lock");
        guard
            .remove(&client_id)
            .and_then(|c| c.user_id)
            .is_some()
    };
    send_task.abort();
    if was_authed {
        state.broadcast_event(
            &json!({ "type": "presence", "onlineUserIds": state.online_user_ids() }),
            None,
        );
    }
}

// --- Embedded SPA & Static Assets ---

async fn static_handler(uri: Uri) -> Response {
    let raw_path = uri.path().trim_start_matches('/');
    if raw_path.starts_with("api/") || raw_path == "api" || raw_path == "ws" {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Маршрут не найден" })),
        )
            .into_response();
    }
    if raw_path.contains("..") || raw_path.contains('\\') {
        return StatusCode::BAD_REQUEST.into_response();
    }

    if DIST_FILES.is_empty() {
        return Json(json!({
            "service": "itd-open-android-backend",
            "status": "ok"
        }))
        .into_response();
    }

    let target = if raw_path.is_empty() {
        "index.html"
    } else {
        raw_path
    };

    if let Some(&(_, mime, bytes)) = DIST_FILES.iter().find(|&&(p, _, _)| p == target) {
        let cache = if target.starts_with("assets/") {
            "public, max-age=31536000, immutable"
        } else {
            "no-cache"
        };
        return (
            StatusCode::OK,
            [(header::CONTENT_TYPE, mime), (header::CACHE_CONTROL, cache)],
            bytes,
        )
            .into_response();
    }

    if !target.contains('.') {
        if let Some(&(_, mime, bytes)) = DIST_FILES.iter().find(|&&(p, _, _)| p == "index.html") {
            return (
                StatusCode::OK,
                [(header::CONTENT_TYPE, mime), (header::CACHE_CONTROL, "no-cache")],
                bytes,
            )
                .into_response();
        }
    }

    StatusCode::NOT_FOUND.into_response()
}

fn build_router(state: SharedState) -> Router {
    Router::new()
        .route("/health", get(health_handler))
        .route("/api/v1/auth/register", post(register_handler))
        .route("/api/v1/auth/sign-in", post(sign_in_handler))
        .route("/api/v1/auth/me", get(me_handler))
        .route("/api/v1/auth/logout", post(logout_handler))
        .route("/api/users", get(users_list_handler))
        .route("/api/users/me", patch(update_profile_handler))
        .route("/api/users/:userId/follow", post(toggle_follow_handler))
        .route("/api/discovery", get(discovery_handler))
        .route("/api/posts", get(list_posts_handler).post(create_post_handler))
        .route("/api/posts/:postId/like", post(toggle_like_handler))
        .route("/api/posts/:postId/repost", post(toggle_repost_handler))
        .route("/api/posts/:postId/vote", post(vote_poll_handler))
        .route(
            "/api/posts/:postId/comments",
            get(list_comments_handler).post(create_comment_handler),
        )
        .route("/api/v1/messenger/chats", get(list_chats_handler))
        .route("/api/v1/messenger/rooms", post(create_room_handler))
        .route("/api/v1/messenger/dm", post(open_dm_handler))
        .route(
            "/api/v1/messenger/chats/:chatId/messages",
            get(list_messages_handler).post(send_message_handler),
        )
        .route(
            "/api/v1/messenger/chats/:chatId/messages/:messageId/reactions",
            post(toggle_reaction_handler),
        )
        .route("/api/android/files", get(android_files_handler))
        .route("/api/android/download", get(android_download_handler))
        .route("/ws", get(ws_handler))
        .fallback(static_handler)
        .layer(DefaultBodyLimit::max(4 * 1024 * 1024))
        .with_state(state)
}

async fn run_async_server(bind_ip: [u8; 4], port: u16, db_path: PathBuf) -> Result<(), String> {
    let jwt_secret = load_or_create_session_secret(Some(&db_path));
    let state = Arc::new(AppState {
        store: Mutex::new(AppStore::new(Some(db_path))),
        jwt_secret,
        clients: Mutex::new(HashMap::new()),
        next_client_id: AtomicUsize::new(1),
    });

    // Background sweep for burn-after-read messages every 2s
    let sweeper_state = Arc::clone(&state);
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(2));
        loop {
            ticker.tick().await;
            let now_ms = chrono::Utc::now().timestamp_millis();
            let expired = {
                let mut store = sweeper_state.store.lock().expect("store lock");
                store.prune_expired_messages(now_ms)
            };
            for (chat_id, message_id) in expired {
                sweeper_state.broadcast_event(
                    &json!({
                        "type": "message:expired",
                        "chatId": chat_id,
                        "messageId": message_id
                    }),
                    None,
                );
            }
        }
    });

    let app = build_router(state);
    let addr = SocketAddr::from((bind_ip, port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| format!("Failed to bind {}: {}", addr, e))?;
    EMBEDDED_SERVER_RUNNING.store(true, Ordering::Release);
    println!("ITD Open Rust server listening on http://{}", addr);
    axum::serve(listener, app)
        .await
        .map_err(|e| format!("Server error: {}", e))
}

pub fn run_blocking(bind_ip: [u8; 4], port: u16, data_dir: Option<PathBuf>) {
    let db_path = match data_dir {
        Some(dir) => dir.join("itd-open-db.json"),
        None => AppStore::default_path(),
    };
    let rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .expect("tokio runtime");
    if let Err(err) = rt.block_on(run_async_server(bind_ip, port, db_path)) {
        eprintln!("{}", err);
    }
}

pub fn start_embedded_background(data_dir: PathBuf, port: u16) -> bool {
    if EMBEDDED_SERVER_STARTED.set(()).is_err() {
        return EMBEDDED_SERVER_RUNNING.load(Ordering::Acquire);
    }
    let db_path = data_dir.join("itd-open-db.json");
    std::thread::Builder::new()
        .name("itd-rust-backend".to_string())
        .spawn(move || {
            let rt = tokio::runtime::Builder::new_multi_thread()
                .worker_threads(2)
                .enable_all()
                .build()
                .expect("tokio runtime");
            if let Err(err) = rt.block_on(run_async_server([127, 0, 0, 1], port, db_path)) {
                eprintln!("ITD embedded Rust backend error: {}", err);
                EMBEDDED_SERVER_RUNNING.store(false, Ordering::Release);
            }
        })
        .is_ok()
}

#[cfg(target_os = "android")]
mod android_jni {
    use super::{start_embedded_background, voice_dsp, EMBEDDED_SERVER_RUNNING};
    use jni::objects::{JClass, JFloatArray, JString, ReleaseMode};
    use jni::sys::{jboolean, jfloat, jint, JNI_FALSE, JNI_TRUE};
    use jni::JNIEnv;
    use std::path::PathBuf;
    use std::sync::atomic::Ordering;

    #[no_mangle]
    pub extern "system" fn Java_com_itdopen_app_server_RustBackend_startNative(
        mut env: JNIEnv,
        _cls: JClass,
        data_dir: JString,
        port: jint,
    ) -> jboolean {
        let dir_str: String = match env.get_string(&data_dir) {
            Ok(s) => s.into(),
            Err(_) => return JNI_FALSE,
        };
        let port_u16 = if port > 0 && port <= 65535 {
            port as u16
        } else {
            18742
        };
        if start_embedded_background(PathBuf::from(dir_str), port_u16) {
            JNI_TRUE
        } else {
            JNI_FALSE
        }
    }

    #[no_mangle]
    pub extern "system" fn Java_com_itdopen_app_server_RustBackend_isRunning(
        _env: JNIEnv,
        _cls: JClass,
    ) -> jboolean {
        if EMBEDDED_SERVER_RUNNING.load(Ordering::Acquire) {
            JNI_TRUE
        } else {
            JNI_FALSE
        }
    }

    fn with_float_array<F>(env: &mut JNIEnv, samples: &JFloatArray, f: F)
    where
        F: FnOnce(&mut [f32]),
    {
        if let Ok(mut elems) =
            unsafe { env.get_array_elements(samples, ReleaseMode::CopyBack) }
        {
            let len = elems.len();
            let ptr = elems.as_mut_ptr();
            if !ptr.is_null() && len > 0 {
                let slice = unsafe { std::slice::from_raw_parts_mut(ptr, len) };
                f(slice);
            }
        }
    }

    #[no_mangle]
    pub extern "system" fn Java_com_itdopen_app_audio_VoiceEngine_ringMod(
        mut env: JNIEnv,
        _obj: JClass,
        samples: JFloatArray,
        sample_rate: jint,
        carrier_hz: jfloat,
        mix: jfloat,
    ) {
        with_float_array(&mut env, &samples, |slice| {
            voice_dsp::ring_mod(slice, sample_rate, carrier_hz, mix);
        });
    }

    #[no_mangle]
    pub extern "system" fn Java_com_itdopen_app_audio_VoiceEngine_intercom(
        mut env: JNIEnv,
        _obj: JClass,
        samples: JFloatArray,
        sample_rate: jint,
    ) {
        with_float_array(&mut env, &samples, |slice| {
            voice_dsp::intercom(slice, sample_rate);
        });
    }

    #[no_mangle]
    pub extern "system" fn Java_com_itdopen_app_audio_VoiceEngine_echo(
        mut env: JNIEnv,
        _obj: JClass,
        samples: JFloatArray,
        sample_rate: jint,
        delay_sec: jfloat,
        decay: jfloat,
    ) {
        with_float_array(&mut env, &samples, |slice| {
            voice_dsp::echo(slice, sample_rate, delay_sec, decay);
        });
    }

    #[no_mangle]
    pub extern "system" fn Java_com_itdopen_app_audio_VoiceEngine_pitchShift(
        mut env: JNIEnv,
        _obj: JClass,
        samples: JFloatArray,
        semitones: jfloat,
    ) {
        with_float_array(&mut env, &samples, |slice| {
            voice_dsp::pitch_shift(slice, semitones);
        });
    }

    #[no_mangle]
    pub extern "system" fn Java_com_itdopen_app_audio_VoiceEngine_bitCrush(
        mut env: JNIEnv,
        _obj: JClass,
        samples: JFloatArray,
        bits: jint,
        hold: jint,
    ) {
        with_float_array(&mut env, &samples, |slice| {
            voice_dsp::bit_crush(slice, bits, hold);
        });
    }
}

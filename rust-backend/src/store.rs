use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};

use crate::auth::{hash_password, random_hex, verify_password};
use crate::validation::{
    extract_hashtags, is_safe_media_url, is_valid_burn_duration, is_valid_email, is_valid_username,
    normalize_email, normalize_username, validate_password, ALLOWED_REACTION_EMOJIS,
    AVAILABLE_AVATAR_EMOJIS, FREE_PROFILE_PINS,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceNotePayload {
    pub duration_sec: i64,
    pub effect: String,
    pub waveform: Vec<i64>,
    pub audio_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserPublic {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub avatar_emoji: String,
    pub pin_label: String,
    pub bio: String,
    pub verified: bool,
    pub followers_count: usize,
    pub following_count: usize,
    pub posts_count: usize,
    pub is_following: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthUser {
    #[serde(flatten)]
    pub public: UserPublic,
    pub email: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PostAuthorMini {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub avatar_emoji: String,
    pub pin_label: String,
    pub verified: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PollOptionDto {
    pub id: String,
    pub label: String,
    pub votes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PostPollDto {
    pub options: Vec<PollOptionDto>,
    pub total_votes: usize,
    pub voted_option_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuotedPostDto {
    pub id: String,
    pub author: PostAuthorMini,
    pub content: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PostDto {
    pub id: String,
    pub author: UserPublic,
    pub content: String,
    pub image_url: Option<String>,
    pub likes_count: usize,
    pub comments_count: usize,
    pub reposts_count: usize,
    pub views_count: usize,
    pub is_liked: bool,
    pub is_reposted: bool,
    pub poll: Option<PostPollDto>,
    pub quoted_post: Option<QuotedPostDto>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommentDto {
    pub id: String,
    pub post_id: String,
    pub author: PostAuthorMini,
    pub content: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HashtagStat {
    pub tag: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClanStat {
    pub emoji: String,
    pub members_count: usize,
    pub posts_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatLastMessageDto {
    pub id: String,
    pub sender_name: String,
    pub content: String,
    pub is_voice: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSummaryDto {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub avatar_emoji: String,
    pub description: String,
    pub topic_tag: String,
    pub members_count: usize,
    pub peer_user: Option<UserPublic>,
    pub last_message: Option<ChatLastMessageDto>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplyPreviewDto {
    pub id: String,
    pub sender_name: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessageDto {
    pub id: String,
    pub chat_id: String,
    pub sender: PostAuthorMini,
    pub content: String,
    pub reply_to: Option<ReplyPreviewDto>,
    pub voice: Option<VoiceNotePayload>,
    pub reactions: HashMap<String, Vec<String>>,
    pub burn_after_sec: i64,
    pub expires_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UserRecord {
    id: String,
    email: String,
    password_hash: String,
    username: String,
    display_name: String,
    avatar_emoji: String,
    pin_label: String,
    bio: String,
    verified: bool,
    created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FollowRecord {
    follower_id: String,
    followee_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PollOptionRecord {
    id: String,
    label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PollRecord {
    options: Vec<PollOptionRecord>,
    votes_by_user: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PostRecord {
    id: String,
    author_id: String,
    content: String,
    image_url: Option<String>,
    liked_by: Vec<String>,
    reposted_by: Vec<String>,
    views_count: usize,
    poll: Option<PollRecord>,
    quoted_post_id: Option<String>,
    created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CommentRecord {
    id: String,
    post_id: String,
    author_id: String,
    content: String,
    created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatRecord {
    id: String,
    kind: String, // "group" | "dm"
    title: String,
    avatar_emoji: String,
    description: String,
    topic_tag: String,
    member_ids: Vec<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MessageRecord {
    id: String,
    chat_id: String,
    sender_id: String,
    content: String,
    reply_to_id: Option<String>,
    voice: Option<VoiceNotePayload>,
    reactions: HashMap<String, Vec<String>>,
    burn_after_sec: i64,
    expires_at: Option<String>,
    created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedState {
    version: u32,
    users: Vec<UserRecord>,
    follows: Vec<FollowRecord>,
    posts: Vec<PostRecord>,
    comments: Vec<CommentRecord>,
    chats: Vec<ChatRecord>,
    messages: Vec<MessageRecord>,
}

fn parse_ts_ms(iso: &str) -> i64 {
    DateTime::parse_from_rfc3339(iso)
        .map(|dt| dt.timestamp_millis())
        .unwrap_or(0)
}

fn create_initial_state() -> PersistedState {
    let now = Utc::now();
    let min_ago = |m: i64| (now - Duration::minutes(m)).to_rfc3339();
    let hr_ago = |h: i64| (now - Duration::hours(h)).to_rfc3339();

    let users = vec![
        UserRecord {
            id: "u_demo".into(),
            email: "demo@itd.open".into(),
            password_hash: hash_password("demo1234"),
            username: "artem_open".into(),
            display_name: "Артём Соколов".into(),
            avatar_emoji: "⚡".into(),
            pin_label: "Открытый доступ".into(),
            bio: "Тестирую открытый бэкенд на Rust, вход по почте и голосовой DSP без подписок.".into(),
            verified: true,
            created_at: hr_ago(72),
        },
        UserRecord {
            id: "u_mira".into(),
            email: "mira@itd.open".into(),
            password_hash: hash_password("mira1234"),
            username: "mira_sound".into(),
            display_name: "Мира Волкова".into(),
            avatar_emoji: "🎧".into(),
            pin_label: "Звукорежиссёр".into(),
            bio: "Собираю модульные синты и пишу голосовые через фильтр рации.".into(),
            verified: true,
            created_at: hr_ago(120),
        },
        UserRecord {
            id: "u_denis".into(),
            email: "denis@itd.open".into(),
            password_hash: hash_password("denis1234"),
            username: "denis_kt".into(),
            display_name: "Денис Морозов".into(),
            avatar_emoji: "🚀".into(),
            pin_label: "Инженер".into(),
            bio: "Rust, Kotlin, Jetpack Compose, C++ NDK и открытые протоколы без лишних стен.".into(),
            verified: true,
            created_at: hr_ago(96),
        },
        UserRecord {
            id: "u_kira".into(),
            email: "kira@itd.open".into(),
            password_hash: hash_password("kira1234"),
            username: "kira_night".into(),
            display_name: "Кира Лебедева".into(),
            avatar_emoji: "🦉".into(),
            pin_label: "Фотограф".into(),
            bio: "Снимаю вечерний город на плёнку и сижу в ночном портале.".into(),
            verified: false,
            created_at: hr_ago(48),
        },
    ];

    let follows = vec![
        FollowRecord { follower_id: "u_demo".into(), followee_id: "u_mira".into() },
        FollowRecord { follower_id: "u_demo".into(), followee_id: "u_denis".into() },
        FollowRecord { follower_id: "u_mira".into(), followee_id: "u_denis".into() },
        FollowRecord { follower_id: "u_mira".into(), followee_id: "u_kira".into() },
        FollowRecord { follower_id: "u_denis".into(), followee_id: "u_mira".into() },
        FollowRecord { follower_id: "u_kira".into(), followee_id: "u_demo".into() },
    ];

    let mut p1_votes = HashMap::new();
    p1_votes.insert("u_mira".into(), "opt_2".into());
    p1_votes.insert("u_kira".into(), "opt_1".into());
    p1_votes.insert("u_denis".into(), "opt_2".into());

    let posts = vec![
        PostRecord {
            id: "p_1".into(),
            author_id: "u_denis".into(),
            content: "Переписали сервер на Rust в один бинарник, вход полностью на почту + пароль и открыли все чаты без подписок. В Android-клиенте сразу подключены Ktor, WebSocket, Room и свой C++ VoiceEngine. #android #rust #открытыйкод #итд".into(),
            image_url: Some("/src/assets/images/feed_coffee_setup_1796969765833.jpg".into()),
            liked_by: vec!["u_demo".into(), "u_mira".into(), "u_kira".into()],
            reposted_by: vec!["u_mira".into()],
            views_count: 418,
            poll: Some(PollRecord {
                options: vec![
                    PollOptionRecord { id: "opt_1".into(), label: "Сгорающие сообщения по таймеру".into() },
                    PollOptionRecord { id: "opt_2".into(), label: "Voice FX студия прямо в чатах".into() },
                    PollOptionRecord { id: "opt_3".into(), label: "Открытый Портал живых комнат".into() },
                ],
                votes_by_user: p1_votes,
            }),
            quoted_post_id: None,
            created_at: min_ago(18),
        },
        PostRecord {
            id: "p_2".into(),
            author_id: "u_mira".into(),
            content: "Записала новый пресет «Рация» и «Робот» для голосовых заметок. Теперь эффекты работают и на Android через NDK, и в браузере через Web Audio API — заходите в комнату «Voice FX и звук» послушать. #звук #voicefx".into(),
            image_url: Some("/src/assets/images/feed_synth_studio_1796969763010.jpg".into()),
            liked_by: vec!["u_denis".into(), "u_kira".into()],
            reposted_by: vec![],
            views_count: 287,
            poll: None,
            quoted_post_id: None,
            created_at: min_ago(52),
        },
        PostRecord {
            id: "p_3".into(),
            author_id: "u_kira".into(),
            content: "Вечерний кадр после дождя. Кайф, что теперь в ленту и чаты можно отправлять фото и голосовые свободно, без платных ограничений на профиль и значки. #фото #ночнойэфир".into(),
            image_url: Some("/src/assets/images/feed_city_dusk_1796969765295.jpg".into()),
            liked_by: vec!["u_demo".into(), "u_mira".into()],
            reposted_by: vec!["u_demo".into()],
            views_count: 194,
            poll: None,
            quoted_post_id: Some("p_1".into()),
            created_at: hr_ago(3),
        },
    ];

    let comments = vec![
        CommentRecord {
            id: "c_1".into(),
            post_id: "p_1".into(),
            author_id: "u_mira".into(),
            content: "Вход по почте без SMS-ожиданий и капч — просто спасение.".into(),
            created_at: min_ago(12),
        },
        CommentRecord {
            id: "c_2".into(),
            post_id: "p_1".into(),
            author_id: "u_kira".into(),
            content: "Забрала сгорающие сообщения на 5 минут для быстрых переписок в личке.".into(),
            created_at: min_ago(7),
        },
        CommentRecord {
            id: "c_3".into(),
            post_id: "p_2".into(),
            author_id: "u_denis".into(),
            content: "RingMod в C++ движке звучит очень чисто, почти без задержки.".into(),
            created_at: min_ago(35),
        },
    ];

    let chats = vec![
        ChatRecord {
            id: "chat_general".into(),
            kind: "group".into(),
            title: "Общий зал".into(),
            avatar_emoji: "⚡".into(),
            description: "Открытый чат для всех участников. Пишите, тестируйте таймер сгорания и реакции.".into(),
            topic_tag: "общее".into(),
            member_ids: vec!["u_demo".into(), "u_mira".into(), "u_denis".into(), "u_kira".into()],
            created_at: hr_ago(72),
            updated_at: min_ago(4),
        },
        ChatRecord {
            id: "chat_voice".into(),
            kind: "group".into(),
            title: "Voice FX и звук".into(),
            avatar_emoji: "🎧".into(),
            description: "Тест голосовых сообщений с DSP-фильтрами: Рация, Робот, Эхо и Питч.".into(),
            topic_tag: "звук".into(),
            member_ids: vec!["u_demo".into(), "u_mira".into(), "u_denis".into()],
            created_at: hr_ago(60),
            updated_at: min_ago(19),
        },
        ChatRecord {
            id: "chat_android".into(),
            kind: "group".into(),
            title: "Android / Kotlin".into(),
            avatar_emoji: "🚀".into(),
            description: "Сборка Compose-клиента, Ktor WebSocket, Room и C++ libvoiceengine.so.".into(),
            topic_tag: "код".into(),
            member_ids: vec!["u_demo".into(), "u_denis".into()],
            created_at: hr_ago(40),
            updated_at: min_ago(31),
        },
        ChatRecord {
            id: "chat_dm_demo_mira".into(),
            kind: "dm".into(),
            title: String::new(),
            avatar_emoji: "🎧".into(),
            description: String::new(),
            topic_tag: "личка".into(),
            member_ids: vec!["u_demo".into(), "u_mira".into()],
            created_at: hr_ago(24),
            updated_at: min_ago(15),
        },
    ];

    let mut m1_react = HashMap::new();
    m1_react.insert("🔥".into(), vec!["u_mira".into(), "u_kira".into()]);
    m1_react.insert("👍".into(), vec!["u_demo".into()]);

    let mut m2_react = HashMap::new();
    m2_react.insert("⚡".into(), vec!["u_denis".into()]);

    let mut m3_react = HashMap::new();
    m3_react.insert("❤️".into(), vec!["u_denis".into()]);

    let mut m4_react = HashMap::new();
    m4_react.insert("🚀".into(), vec!["u_demo".into()]);

    let messages = vec![
        MessageRecord {
            id: "m_1".into(),
            chat_id: "chat_general".into(),
            sender_id: "u_denis".into(),
            content: "Добро пожаловать в открытый зал! Здесь чаты доступны сразу после входа по почте — никаких премиум-барьеров.".into(),
            reply_to_id: None,
            voice: None,
            reactions: m1_react,
            burn_after_sec: 0,
            expires_at: None,
            created_at: min_ago(25),
        },
        MessageRecord {
            id: "m_2".into(),
            chat_id: "chat_general".into(),
            sender_id: "u_kira".into(),
            content: "Проверьте кнопку таймера рядом с полем ввода — можно отправлять сгорающие сообщения на 30 секунд или 5 минут.".into(),
            reply_to_id: Some("m_1".into()),
            voice: None,
            reactions: m2_react,
            burn_after_sec: 0,
            expires_at: None,
            created_at: min_ago(4),
        },
        MessageRecord {
            id: "m_3".into(),
            chat_id: "chat_voice".into(),
            sender_id: "u_mira".into(),
            content: "Тест эффекта «Рация» из нашей Voice FX студии".into(),
            reply_to_id: None,
            voice: Some(VoiceNotePayload {
                duration_sec: 4,
                effect: "intercom".into(),
                waveform: vec![18, 34, 62, 48, 84, 71, 40, 66, 92, 55, 38, 74, 82, 45, 29, 51, 63, 32, 24, 16],
                audio_data_url: None,
            }),
            reactions: m3_react,
            burn_after_sec: 0,
            expires_at: None,
            created_at: min_ago(19),
        },
        MessageRecord {
            id: "m_4".into(),
            chat_id: "chat_android".into(),
            sender_id: "u_denis".into(),
            content: "Весь проект Android (Kotlin + Jetpack Compose + C++ NDK VoiceEngine) доступен во вкладке «Android» — можно сразу скачать архивом .zip.".into(),
            reply_to_id: None,
            voice: None,
            reactions: m4_react,
            burn_after_sec: 0,
            expires_at: None,
            created_at: min_ago(31),
        },
        MessageRecord {
            id: "m_5".into(),
            chat_id: "chat_dm_demo_mira".into(),
            sender_id: "u_mira".into(),
            content: "Привет! Личка открыта для всех без ограничений. Зацени новые фильтры голоса.".into(),
            reply_to_id: None,
            voice: None,
            reactions: HashMap::new(),
            burn_after_sec: 0,
            expires_at: None,
            created_at: min_ago(15),
        },
    ];

    PersistedState {
        version: 1,
        users,
        follows,
        posts,
        comments,
        chats,
        messages,
    }
}

pub struct AppStore {
    state: PersistedState,
    persist_path: Option<PathBuf>,
}

impl AppStore {
    pub fn new(persist_path: Option<PathBuf>) -> Self {
        let mut loaded = None;
        if let Some(ref p) = persist_path {
            if p.exists() {
                if let Ok(raw) = fs::read_to_string(p) {
                    if let Ok(parsed) = serde_json::from_str::<PersistedState>(&raw) {
                        if parsed.version == 1 && !parsed.users.is_empty() {
                            loaded = Some(parsed);
                        }
                    }
                }
            }
        }
        let state = loaded.unwrap_or_else(create_initial_state);
        let store = Self { state, persist_path };
        store.save();
        store
    }

    pub fn default_path() -> PathBuf {
        std::env::var("DB_PATH")
            .map(PathBuf::from)
            .unwrap_or_else(|_| Path::new(".data").join("itd-open-db.json"))
    }

    fn save(&self) {
        let Some(ref path) = self.persist_path else {
            return;
        };
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let tmp = path.with_extension("json.tmp");
        if let Ok(json) = serde_json::to_string_pretty(&self.state) {
            if fs::write(&tmp, json).is_ok() {
                let _ = fs::rename(&tmp, path);
            }
        }
    }

    fn user_to_public(&self, user: &UserRecord, viewer_id: Option<&str>) -> UserPublic {
        let followers_count = self
            .state
            .follows
            .iter()
            .filter(|f| f.followee_id == user.id)
            .count();
        let following_count = self
            .state
            .follows
            .iter()
            .filter(|f| f.follower_id == user.id)
            .count();
        let posts_count = self
            .state
            .posts
            .iter()
            .filter(|p| p.author_id == user.id)
            .count();
        let is_following = viewer_id.is_some_and(|vid| {
            self.state
                .follows
                .iter()
                .any(|f| f.follower_id == vid && f.followee_id == user.id)
        });

        UserPublic {
            id: user.id.clone(),
            username: user.username.clone(),
            display_name: user.display_name.clone(),
            avatar_emoji: user.avatar_emoji.clone(),
            pin_label: user.pin_label.clone(),
            bio: user.bio.clone(),
            verified: user.verified,
            followers_count,
            following_count,
            posts_count,
            is_following,
            created_at: user.created_at.clone(),
        }
    }

    fn user_to_auth(&self, user: &UserRecord) -> AuthUser {
        AuthUser {
            public: self.user_to_public(user, Some(&user.id)),
            email: user.email.clone(),
        }
    }

    fn user_to_mini(user: &UserRecord) -> PostAuthorMini {
        PostAuthorMini {
            id: user.id.clone(),
            username: user.username.clone(),
            display_name: user.display_name.clone(),
            avatar_emoji: user.avatar_emoji.clone(),
            pin_label: user.pin_label.clone(),
            verified: user.verified,
        }
    }

    pub fn get_user_by_id(&self, user_id: &str) -> Option<AuthUser> {
        self.state
            .users
            .iter()
            .find(|u| u.id == user_id)
            .map(|u| self.user_to_auth(u))
    }

    pub fn list_users(&self, viewer_id: Option<&str>) -> Vec<UserPublic> {
        self.state
            .users
            .iter()
            .map(|u| self.user_to_public(u, viewer_id))
            .collect()
    }

    pub fn register_by_email(
        &mut self,
        email_raw: &str,
        password: &str,
        username_raw: &str,
        display_name_raw: &str,
        avatar_emoji_opt: Option<&str>,
    ) -> Result<AuthUser, String> {
        let email = normalize_email(email_raw);
        if !is_valid_email(&email) {
            return Err("Введите корректный email".into());
        }
        if let Some(err) = validate_password(password) {
            return Err(err.into());
        }
        let username = normalize_username(username_raw);
        if !is_valid_username(&username) {
            return Err("Никнейм: 3–24 символа (латиница, цифры, _)".into());
        }
        let display_name: String = display_name_raw.trim().chars().take(48).collect();
        if display_name.chars().count() < 2 {
            return Err("Имя должно содержать минимум 2 символа".into());
        }
        if self.state.users.iter().any(|u| u.email == email) {
            return Err("Эта почта уже зарегистрирована".into());
        }
        if self.state.users.iter().any(|u| u.username == username) {
            return Err("Этот @никнейм уже занят".into());
        }

        let avatar_emoji = avatar_emoji_opt
            .filter(|e| AVAILABLE_AVATAR_EMOJIS.contains(e))
            .unwrap_or(AVAILABLE_AVATAR_EMOJIS[0])
            .to_string();

        let record = UserRecord {
            id: format!("u_{}", random_hex(6)),
            email,
            password_hash: hash_password(password),
            username,
            display_name,
            avatar_emoji,
            pin_label: "Открытый доступ".into(),
            bio: String::new(),
            verified: false,
            created_at: Utc::now().to_rfc3339(),
        };
        let new_id = record.id.clone();
        self.state.users.push(record);
        for chat in &mut self.state.chats {
            if chat.kind == "group" && !chat.member_ids.contains(&new_id) {
                chat.member_ids.push(new_id.clone());
            }
        }
        self.save();
        Ok(self.get_user_by_id(&new_id).expect("just inserted"))
    }

    pub fn sign_in_by_email(&self, email_raw: &str, password: &str) -> Result<AuthUser, String> {
        let email = normalize_email(email_raw);
        if !is_valid_email(&email) {
            return Err("Введите корректный email".into());
        }
        let Some(user) = self.state.users.iter().find(|u| u.email == email) else {
            return Err("Неверная почта или пароль".into());
        };
        if !verify_password(password, &user.password_hash) {
            return Err("Неверная почта или пароль".into());
        }
        Ok(self.user_to_auth(user))
    }

    pub fn update_profile(
        &mut self,
        user_id: &str,
        display_name: Option<&str>,
        bio: Option<&str>,
        avatar_emoji: Option<&str>,
        pin_label: Option<&str>,
    ) -> Result<AuthUser, String> {
        let Some(idx) = self.state.users.iter().position(|u| u.id == user_id) else {
            return Err("Пользователь не найден".into());
        };
        if let Some(dn) = display_name {
            let clean: String = dn.trim().chars().take(48).collect();
            if clean.chars().count() < 2 {
                return Err("Имя должно содержать минимум 2 символа".into());
            }
            self.state.users[idx].display_name = clean;
        }
        if let Some(b) = bio {
            self.state.users[idx].bio = b.trim().chars().take(220).collect();
        }
        if let Some(emoji) = avatar_emoji {
            if AVAILABLE_AVATAR_EMOJIS.contains(&emoji) {
                self.state.users[idx].avatar_emoji = emoji.to_string();
            }
        }
        if let Some(pin) = pin_label {
            if FREE_PROFILE_PINS.contains(&pin) {
                self.state.users[idx].pin_label = pin.to_string();
            }
        }
        self.save();
        Ok(self.get_user_by_id(user_id).expect("exists"))
    }

    pub fn toggle_follow(
        &mut self,
        viewer_id: &str,
        target_user_id: &str,
    ) -> Result<(bool, usize), String> {
        if viewer_id == target_user_id {
            return Err("Нельзя подписаться на себя".into());
        }
        if !self.state.users.iter().any(|u| u.id == target_user_id) {
            return Err("Пользователь не найден".into());
        }
        let pos = self
            .state
            .follows
            .iter()
            .position(|f| f.follower_id == viewer_id && f.followee_id == target_user_id);
        let is_following = if let Some(idx) = pos {
            self.state.follows.remove(idx);
            false
        } else {
            self.state.follows.push(FollowRecord {
                follower_id: viewer_id.to_string(),
                followee_id: target_user_id.to_string(),
            });
            true
        };
        self.save();
        let followers_count = self
            .state
            .follows
            .iter()
            .filter(|f| f.followee_id == target_user_id)
            .count();
        Ok((is_following, followers_count))
    }

    fn post_to_dto(&self, post: &PostRecord, viewer_id: Option<&str>) -> PostDto {
        let author_rec = self
            .state
            .users
            .iter()
            .find(|u| u.id == post.author_id)
            .unwrap_or(&self.state.users[0]);
        let comments_count = self
            .state
            .comments
            .iter()
            .filter(|c| c.post_id == post.id)
            .count();

        let poll = post.poll.as_ref().map(|p| {
            let total_votes = p.votes_by_user.len();
            let options = p
                .options
                .iter()
                .map(|opt| PollOptionDto {
                    id: opt.id.clone(),
                    label: opt.label.clone(),
                    votes: p.votes_by_user.values().filter(|v| *v == &opt.id).count(),
                })
                .collect();
            let voted_option_id = viewer_id.and_then(|vid| p.votes_by_user.get(vid).cloned());
            PostPollDto {
                options,
                total_votes,
                voted_option_id,
            }
        });

        let quoted_post = post.quoted_post_id.as_ref().and_then(|qid| {
            let q = self.state.posts.iter().find(|p| &p.id == qid)?;
            let qa = self.state.users.iter().find(|u| u.id == q.author_id)?;
            Some(QuotedPostDto {
                id: q.id.clone(),
                author: Self::user_to_mini(qa),
                content: q.content.clone(),
                created_at: q.created_at.clone(),
            })
        });

        PostDto {
            id: post.id.clone(),
            author: self.user_to_public(author_rec, viewer_id),
            content: post.content.clone(),
            image_url: post.image_url.clone(),
            likes_count: post.liked_by.len(),
            comments_count,
            reposts_count: post.reposted_by.len(),
            views_count: post.views_count,
            is_liked: viewer_id.is_some_and(|vid| post.liked_by.iter().any(|id| id == vid)),
            is_reposted: viewer_id.is_some_and(|vid| post.reposted_by.iter().any(|id| id == vid)),
            poll,
            quoted_post,
            created_at: post.created_at.clone(),
        }
    }

    pub fn list_posts(
        &self,
        viewer_id: Option<&str>,
        filter: &str,
        tag: Option<&str>,
        clan: Option<&str>,
        author_id: Option<&str>,
    ) -> Vec<PostDto> {
        let followees: HashSet<String> = if filter == "following" {
            if let Some(vid) = viewer_id {
                let mut set: HashSet<String> = self
                    .state
                    .follows
                    .iter()
                    .filter(|f| f.follower_id == vid)
                    .map(|f| f.followee_id.clone())
                    .collect();
                set.insert(vid.to_string());
                set
            } else {
                HashSet::new()
            }
        } else {
            HashSet::new()
        };

        let clean_tag = tag.map(|t| t.trim_start_matches('#').to_lowercase());
        let clan_users: HashSet<String> = clan
            .map(|c| {
                self.state
                    .users
                    .iter()
                    .filter(|u| u.avatar_emoji == c)
                    .map(|u| u.id.clone())
                    .collect()
            })
            .unwrap_or_default();

        let mut list: Vec<&PostRecord> = self
            .state
            .posts
            .iter()
            .filter(|p| {
                if filter == "following" && viewer_id.is_some() && !followees.contains(&p.author_id) {
                    return false;
                }
                if filter == "polls" && p.poll.is_none() {
                    return false;
                }
                if let Some(ref ct) = clean_tag {
                    if !ct.is_empty() && !extract_hashtags(&p.content).contains(ct) {
                        return false;
                    }
                }
                if clan.is_some_and(|c| !c.is_empty()) && !clan_users.contains(&p.author_id) {
                    return false;
                }
                if let Some(aid) = author_id {
                    if !aid.is_empty() && p.author_id != aid {
                        return false;
                    }
                }
                true
            })
            .collect();

        list.sort_by(|a, b| parse_ts_ms(&b.created_at).cmp(&parse_ts_ms(&a.created_at)));
        list.into_iter()
            .map(|p| self.post_to_dto(p, viewer_id))
            .collect()
    }

    pub fn create_post(
        &mut self,
        author_id: &str,
        content_raw: &str,
        image_url_opt: Option<&str>,
        poll_options_opt: Option<Vec<String>>,
        quoted_post_id_opt: Option<&str>,
    ) -> Result<PostDto, String> {
        let content = content_raw.trim().to_string();
        let char_len = content.chars().count();
        if !(1..=1000).contains(&char_len) {
            return Err("Текст поста должен быть от 1 до 1000 символов".into());
        }
        if !is_safe_media_url(image_url_opt) {
            return Err("Недопустимый формат изображения".into());
        }
        let image_url = image_url_opt
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let poll = if let Some(opts) = poll_options_opt {
            if opts.is_empty() {
                None
            } else {
                let clean: Vec<String> = opts
                    .into_iter()
                    .map(|o| o.trim().chars().take(80).collect::<String>())
                    .filter(|o| !o.is_empty())
                    .collect();
                if !(2..=4).contains(&clean.len()) {
                    return Err("В опросе должно быть от 2 до 4 вариантов".into());
                }
                Some(PollRecord {
                    options: clean
                        .into_iter()
                        .enumerate()
                        .map(|(i, label)| PollOptionRecord {
                            id: format!("opt_{}", i + 1),
                            label,
                        })
                        .collect(),
                    votes_by_user: HashMap::new(),
                })
            }
        } else {
            None
        };

        let quoted_post_id = quoted_post_id_opt
            .filter(|qid| self.state.posts.iter().any(|p| p.id == *qid))
            .map(ToString::to_string);

        let record = PostRecord {
            id: format!("p_{}", random_hex(6)),
            author_id: author_id.to_string(),
            content,
            image_url,
            liked_by: Vec::new(),
            reposted_by: Vec::new(),
            views_count: 1,
            poll,
            quoted_post_id,
            created_at: Utc::now().to_rfc3339(),
        };
        self.state.posts.insert(0, record);
        self.save();
        Ok(self.post_to_dto(&self.state.posts[0], Some(author_id)))
    }

    pub fn toggle_like(&mut self, viewer_id: &str, post_id: &str) -> Result<PostDto, String> {
        let Some(idx) = self.state.posts.iter().position(|p| p.id == post_id) else {
            return Err("Пост не найден".into());
        };
        if let Some(pos) = self.state.posts[idx]
            .liked_by
            .iter()
            .position(|u| u == viewer_id)
        {
            self.state.posts[idx].liked_by.remove(pos);
        } else {
            self.state.posts[idx].liked_by.push(viewer_id.to_string());
        }
        self.save();
        Ok(self.post_to_dto(&self.state.posts[idx], Some(viewer_id)))
    }

    pub fn toggle_repost(&mut self, viewer_id: &str, post_id: &str) -> Result<PostDto, String> {
        let Some(idx) = self.state.posts.iter().position(|p| p.id == post_id) else {
            return Err("Пост не найден".into());
        };
        if let Some(pos) = self.state.posts[idx]
            .reposted_by
            .iter()
            .position(|u| u == viewer_id)
        {
            self.state.posts[idx].reposted_by.remove(pos);
        } else {
            self.state.posts[idx]
                .reposted_by
                .push(viewer_id.to_string());
        }
        self.save();
        Ok(self.post_to_dto(&self.state.posts[idx], Some(viewer_id)))
    }

    pub fn vote_poll(
        &mut self,
        viewer_id: &str,
        post_id: &str,
        option_id: &str,
    ) -> Result<PostDto, String> {
        let Some(idx) = self.state.posts.iter().position(|p| p.id == post_id) else {
            return Err("Опрос не найден".into());
        };
        let Some(ref mut poll) = self.state.posts[idx].poll else {
            return Err("Опрос не найден".into());
        };
        if !poll.options.iter().any(|o| o.id == option_id) {
            return Err("Вариант не найден".into());
        }
        poll.votes_by_user
            .insert(viewer_id.to_string(), option_id.to_string());
        self.save();
        Ok(self.post_to_dto(&self.state.posts[idx], Some(viewer_id)))
    }

    pub fn list_comments(&self, post_id: &str) -> Vec<CommentDto> {
        let mut items: Vec<&CommentRecord> = self
            .state
            .comments
            .iter()
            .filter(|c| c.post_id == post_id)
            .collect();
        items.sort_by(|a, b| parse_ts_ms(&a.created_at).cmp(&parse_ts_ms(&b.created_at)));
        items
            .into_iter()
            .map(|c| {
                let author = self
                    .state
                    .users
                    .iter()
                    .find(|u| u.id == c.author_id)
                    .unwrap_or(&self.state.users[0]);
                CommentDto {
                    id: c.id.clone(),
                    post_id: c.post_id.clone(),
                    author: Self::user_to_mini(author),
                    content: c.content.clone(),
                    created_at: c.created_at.clone(),
                }
            })
            .collect()
    }

    pub fn create_comment(
        &mut self,
        author_id: &str,
        post_id: &str,
        content_raw: &str,
    ) -> Result<CommentDto, String> {
        if !self.state.posts.iter().any(|p| p.id == post_id) {
            return Err("Пост не найден".into());
        }
        let content = content_raw.trim().to_string();
        let len = content.chars().count();
        if !(1..=500).contains(&len) {
            return Err("Комментарий должен быть от 1 до 500 символов".into());
        }
        let rec = CommentRecord {
            id: format!("c_{}", random_hex(6)),
            post_id: post_id.to_string(),
            author_id: author_id.to_string(),
            content: content.clone(),
            created_at: Utc::now().to_rfc3339(),
        };
        let dto = {
            let author = self
                .state
                .users
                .iter()
                .find(|u| u.id == author_id)
                .unwrap_or(&self.state.users[0]);
            CommentDto {
                id: rec.id.clone(),
                post_id: rec.post_id.clone(),
                author: Self::user_to_mini(author),
                content,
                created_at: rec.created_at.clone(),
            }
        };
        self.state.comments.push(rec);
        self.save();
        Ok(dto)
    }

    pub fn get_trending_hashtags(&self) -> Vec<HashtagStat> {
        let mut counts: HashMap<String, usize> = HashMap::new();
        for p in &self.state.posts {
            for tag in extract_hashtags(&p.content) {
                *counts.entry(tag).or_insert(0) += 1;
            }
        }
        let mut stats: Vec<HashtagStat> = counts
            .into_iter()
            .map(|(tag, count)| HashtagStat { tag, count })
            .collect();
        stats.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.tag.cmp(&b.tag)));
        stats.truncate(8);
        stats
    }

    pub fn get_top_clans(&self) -> Vec<ClanStat> {
        let mut map: HashMap<String, (usize, usize)> = HashMap::new();
        for u in &self.state.users {
            let user_posts = self
                .state
                .posts
                .iter()
                .filter(|p| p.author_id == u.id)
                .count();
            let entry = map.entry(u.avatar_emoji.clone()).or_insert((0, 0));
            entry.0 += 1;
            entry.1 += user_posts;
        }
        let mut list: Vec<ClanStat> = map
            .into_iter()
            .map(|(emoji, (members_count, posts_count))| ClanStat {
                emoji,
                members_count,
                posts_count,
            })
            .collect();
        list.sort_by(|a, b| {
            b.members_count
                .cmp(&a.members_count)
                .then_with(|| b.posts_count.cmp(&a.posts_count))
        });
        list.truncate(6);
        list
    }

    pub fn prune_expired_messages(&mut self, now_ms: i64) -> Vec<(String, String)> {
        let mut expired = Vec::new();
        let mut remaining = Vec::with_capacity(self.state.messages.len());
        for m in self.state.messages.drain(..) {
            if let Some(ref exp) = m.expires_at {
                if parse_ts_ms(exp) <= now_ms {
                    expired.push((m.chat_id, m.id));
                    continue;
                }
            }
            remaining.push(m);
        }
        self.state.messages = remaining;
        if !expired.is_empty() {
            self.save();
        }
        expired
    }

    fn chat_to_summary(&self, chat: &ChatRecord, viewer_id: Option<&str>) -> ChatSummaryDto {
        let mut msgs: Vec<&MessageRecord> = self
            .state
            .messages
            .iter()
            .filter(|m| m.chat_id == chat.id)
            .collect();
        msgs.sort_by(|a, b| parse_ts_ms(&b.created_at).cmp(&parse_ts_ms(&a.created_at)));
        let last = msgs.first().copied();
        let last_sender = last.and_then(|m| self.state.users.iter().find(|u| u.id == m.sender_id));

        let mut peer_user = None;
        let mut title = chat.title.clone();
        let mut avatar_emoji = chat.avatar_emoji.clone();

        if chat.kind == "dm" {
            let peer_id = viewer_id
                .and_then(|vid| chat.member_ids.iter().find(|id| id.as_str() != vid))
                .or_else(|| chat.member_ids.first());
            if let Some(pid) = peer_id {
                if let Some(peer_rec) = self.state.users.iter().find(|u| &u.id == pid) {
                    peer_user = Some(self.user_to_public(peer_rec, viewer_id));
                    title = peer_rec.display_name.clone();
                    avatar_emoji = peer_rec.avatar_emoji.clone();
                }
            }
        }

        let members_count = if chat.kind == "group" {
            chat.member_ids.len().max(self.state.users.len())
        } else {
            chat.member_ids.len()
        };

        let last_message = last.map(|m| ChatLastMessageDto {
            id: m.id.clone(),
            sender_name: last_sender
                .map(|u| u.display_name.clone())
                .unwrap_or_else(|| "Участник".into()),
            content: if let Some(ref v) = m.voice {
                format!("Голосовое ({}с)", v.duration_sec)
            } else {
                m.content.clone()
            },
            is_voice: m.voice.is_some(),
            created_at: m.created_at.clone(),
        });

        let updated_at = last
            .map(|m| m.created_at.clone())
            .unwrap_or_else(|| chat.updated_at.clone());

        ChatSummaryDto {
            id: chat.id.clone(),
            kind: chat.kind.clone(),
            title,
            avatar_emoji,
            description: chat.description.clone(),
            topic_tag: chat.topic_tag.clone(),
            members_count,
            peer_user,
            last_message,
            updated_at,
        }
    }

    pub fn list_chats(&mut self, viewer_id: Option<&str>) -> Vec<ChatSummaryDto> {
        self.prune_expired_messages(Utc::now().timestamp_millis());
        let mut summaries: Vec<ChatSummaryDto> = self
            .state
            .chats
            .iter()
            .filter(|c| {
                c.kind == "group"
                    || viewer_id.is_some_and(|vid| c.member_ids.iter().any(|id| id == vid))
            })
            .map(|c| self.chat_to_summary(c, viewer_id))
            .collect();
        summaries.sort_by(|a, b| parse_ts_ms(&b.updated_at).cmp(&parse_ts_ms(&a.updated_at)));
        summaries
    }

    pub fn create_open_room(
        &mut self,
        creator_id: &str,
        title_raw: &str,
        description_raw: Option<&str>,
        avatar_emoji_opt: Option<&str>,
        topic_tag_opt: Option<&str>,
    ) -> Result<ChatSummaryDto, String> {
        let title: String = title_raw.trim().chars().take(48).collect();
        if title.chars().count() < 2 {
            return Err("Название комнаты должно быть не короче 2 символов".into());
        }
        let desc_clean: String = description_raw
            .unwrap_or("")
            .trim()
            .chars()
            .take(180)
            .collect();
        let description = if desc_clean.is_empty() {
            "Открытая комната Портала".into()
        } else {
            desc_clean
        };
        let tag_clean: String = topic_tag_opt
            .unwrap_or("портал")
            .trim()
            .to_lowercase()
            .chars()
            .take(24)
            .collect();
        let topic_tag = if tag_clean.is_empty() {
            "портал".into()
        } else {
            tag_clean
        };
        let avatar_emoji = avatar_emoji_opt
            .filter(|e| AVAILABLE_AVATAR_EMOJIS.contains(e))
            .unwrap_or("🪐")
            .to_string();

        let now_iso = Utc::now().to_rfc3339();
        let record = ChatRecord {
            id: format!("chat_{}", random_hex(6)),
            kind: "group".into(),
            title,
            avatar_emoji,
            description,
            topic_tag,
            member_ids: self.state.users.iter().map(|u| u.id.clone()).collect(),
            created_at: now_iso.clone(),
            updated_at: now_iso,
        };
        self.state.chats.insert(0, record);
        self.save();
        Ok(self.chat_to_summary(&self.state.chats[0], Some(creator_id)))
    }

    pub fn open_or_create_dm(
        &mut self,
        viewer_id: &str,
        peer_user_id: &str,
    ) -> Result<(ChatSummaryDto, bool), String> {
        if viewer_id == peer_user_id {
            return Err("Нельзя открыть личку с самим собой".into());
        }
        if !self.state.users.iter().any(|u| u.id == peer_user_id) {
            return Err("Пользователь не найден".into());
        }
        if let Some(existing) = self.state.chats.iter().find(|c| {
            c.kind == "dm"
                && c.member_ids.len() == 2
                && c.member_ids.iter().any(|id| id == viewer_id)
                && c.member_ids.iter().any(|id| id == peer_user_id)
        }) {
            return Ok((self.chat_to_summary(existing, Some(viewer_id)), false));
        }

        let now_iso = Utc::now().to_rfc3339();
        let record = ChatRecord {
            id: format!("chat_dm_{}", random_hex(6)),
            kind: "dm".into(),
            title: String::new(),
            avatar_emoji: "💬".into(),
            description: String::new(),
            topic_tag: "личка".into(),
            member_ids: vec![viewer_id.to_string(), peer_user_id.to_string()],
            created_at: now_iso.clone(),
            updated_at: now_iso,
        };
        self.state.chats.insert(0, record);
        self.save();
        Ok((
            self.chat_to_summary(&self.state.chats[0], Some(viewer_id)),
            true,
        ))
    }

    pub fn can_access_chat(&self, viewer_id: Option<&str>, chat_id: &str) -> bool {
        let Some(chat) = self.state.chats.iter().find(|c| c.id == chat_id) else {
            return false;
        };
        if chat.kind == "group" {
            return true;
        }
        viewer_id.is_some_and(|vid| chat.member_ids.iter().any(|id| id == vid))
    }

    fn message_to_dto(&self, m: &MessageRecord) -> ChatMessageDto {
        let sender = self
            .state
            .users
            .iter()
            .find(|u| u.id == m.sender_id)
            .unwrap_or(&self.state.users[0]);

        let reply_to = m.reply_to_id.as_ref().and_then(|rid| {
            let ref_msg = self.state.messages.iter().find(|x| &x.id == rid)?;
            let ref_sender = self
                .state
                .users
                .iter()
                .find(|u| u.id == ref_msg.sender_id);
            Some(ReplyPreviewDto {
                id: ref_msg.id.clone(),
                sender_name: ref_sender
                    .map(|u| u.display_name.clone())
                    .unwrap_or_else(|| "Участник".into()),
                content: if let Some(ref v) = ref_msg.voice {
                    format!("Голосовое ({}с)", v.duration_sec)
                } else {
                    ref_msg.content.chars().take(100).collect()
                },
            })
        });

        ChatMessageDto {
            id: m.id.clone(),
            chat_id: m.chat_id.clone(),
            sender: Self::user_to_mini(sender),
            content: m.content.clone(),
            reply_to,
            voice: m.voice.clone(),
            reactions: m.reactions.clone(),
            burn_after_sec: m.burn_after_sec,
            expires_at: m.expires_at.clone(),
            created_at: m.created_at.clone(),
        }
    }

    pub fn list_messages(
        &mut self,
        viewer_id: Option<&str>,
        chat_id: &str,
    ) -> Result<Vec<ChatMessageDto>, String> {
        if !self.can_access_chat(viewer_id, chat_id) {
            return Err("Чат недоступен".into());
        }
        self.prune_expired_messages(Utc::now().timestamp_millis());
        let mut items: Vec<&MessageRecord> = self
            .state
            .messages
            .iter()
            .filter(|m| m.chat_id == chat_id)
            .collect();
        items.sort_by(|a, b| parse_ts_ms(&a.created_at).cmp(&parse_ts_ms(&b.created_at)));
        Ok(items.into_iter().map(|m| self.message_to_dto(m)).collect())
    }

    pub fn send_message(
        &mut self,
        sender_id: &str,
        chat_id: &str,
        content_raw: Option<&str>,
        reply_to_id_opt: Option<&str>,
        voice_opt: Option<VoiceNotePayload>,
        burn_after_sec_opt: Option<i64>,
    ) -> Result<(ChatMessageDto, Option<Vec<String>>), String> {
        let Some(chat_idx) = self.state.chats.iter().position(|c| c.id == chat_id) else {
            return Err("Чат не найден".into());
        };
        if self.state.chats[chat_idx].kind == "dm"
            && !self.state.chats[chat_idx]
                .member_ids
                .iter()
                .any(|id| id == sender_id)
        {
            return Err("Нет доступа к этому чату".into());
        }
        if self.state.chats[chat_idx].kind == "group"
            && !self.state.chats[chat_idx]
                .member_ids
                .iter()
                .any(|id| id == sender_id)
        {
            self.state.chats[chat_idx]
                .member_ids
                .push(sender_id.to_string());
        }

        let content: String = content_raw.unwrap_or("").trim().chars().take(1500).collect();
        if voice_opt.is_none() && content.is_empty() {
            return Err("Введите сообщение или запишите голосовое".into());
        }

        let safe_voice = voice_opt.map(|v| {
            let effect = match v.effect.as_str() {
                "original" | "pitch_up" | "pitch_down" | "robot" | "intercom" | "echo" => v.effect,
                _ => "original".into(),
            };
            let duration_sec = v.duration_sec.clamp(1, 180);
            let waveform: Vec<i64> = if v.waveform.is_empty() {
                vec![20, 45, 70, 50, 80, 60, 35, 55, 75, 40, 25, 45]
            } else {
                v.waveform
                    .into_iter()
                    .take(32)
                    .map(|n| n.clamp(8, 100))
                    .collect()
            };
            let audio_data_url = v.audio_data_url.filter(|u| {
                u.len() <= 2_500_000
                    && (u.starts_with("data:audio/wav;base64,")
                        || u.starts_with("data:audio/webm;base64,")
                        || u.starts_with("data:audio/ogg;base64,"))
            });
            VoiceNotePayload {
                duration_sec,
                effect,
                waveform,
                audio_data_url,
            }
        });

        let burn_after_sec = burn_after_sec_opt
            .filter(|b| is_valid_burn_duration(*b))
            .unwrap_or(0);
        let now = Utc::now();
        let created_at = now.to_rfc3339();
        let expires_at = if burn_after_sec > 0 {
            Some((now + Duration::seconds(burn_after_sec)).to_rfc3339())
        } else {
            None
        };

        let reply_to_id = reply_to_id_opt
            .filter(|rid| {
                self.state
                    .messages
                    .iter()
                    .any(|m| m.id == *rid && m.chat_id == chat_id)
            })
            .map(ToString::to_string);

        let rec = MessageRecord {
            id: format!("m_{}", random_hex(6)),
            chat_id: chat_id.to_string(),
            sender_id: sender_id.to_string(),
            content,
            reply_to_id,
            voice: safe_voice,
            reactions: HashMap::new(),
            burn_after_sec,
            expires_at,
            created_at: created_at.clone(),
        };
        let dto = self.message_to_dto(&rec);
        self.state.messages.push(rec);
        self.state.chats[chat_idx].updated_at = created_at;
        let target_members = if self.state.chats[chat_idx].kind == "dm" {
            Some(self.state.chats[chat_idx].member_ids.clone())
        } else {
            None
        };
        self.save();
        Ok((dto, target_members))
    }

    pub fn toggle_reaction(
        &mut self,
        user_id: &str,
        chat_id: &str,
        message_id: &str,
        emoji: &str,
    ) -> Result<(HashMap<String, Vec<String>>, Option<Vec<String>>), String> {
        if !ALLOWED_REACTION_EMOJIS.contains(&emoji) {
            return Err("Неподдерживаемая реакция".into());
        }
        let Some(chat) = self.state.chats.iter().find(|c| c.id == chat_id) else {
            return Err("Чат не найден".into());
        };
        if chat.kind == "dm" && !chat.member_ids.iter().any(|id| id == user_id) {
            return Err("Нет доступа к чату".into());
        }
        let target_members = if chat.kind == "dm" {
            Some(chat.member_ids.clone())
        } else {
            None
        };
        let Some(msg) = self
            .state
            .messages
            .iter_mut()
            .find(|m| m.id == message_id && m.chat_id == chat_id)
        else {
            return Err("Сообщение не найдено".into());
        };
        let list = msg.reactions.entry(emoji.to_string()).or_default();
        if let Some(pos) = list.iter().position(|id| id == user_id) {
            list.remove(pos);
        } else {
            list.push(user_id.to_string());
        }
        let reactions = msg.reactions.clone();
        self.save();
        Ok((reactions, target_members))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registration_duplicate_rejection_and_sign_in() {
        let mut store = AppStore::new(None);
        let reg = store
            .register_by_email(
                "Alice@Example.com",
                "password123",
                "alice_kt",
                "Алиса",
                Some("🦊"),
            )
            .expect("register ok");
        assert_eq!(reg.email, "alice@example.com");
        assert_eq!(reg.public.username, "alice_kt");

        assert!(store
            .register_by_email("alice@example.com", "password123", "alice_other", "Алиса 2", None)
            .is_err());

        let logged = store
            .sign_in_by_email("alice@example.com", "password123")
            .expect("sign in ok");
        assert_eq!(logged.public.id, reg.public.id);
        assert!(store.sign_in_by_email("alice@example.com", "wrong").is_err());
    }

    #[test]
    fn posts_polls_open_dms_and_burn_ttl_pruning() {
        let mut store = AppStore::new(None);
        let bob = store
            .register_by_email("bob@example.com", "password123", "bob_dev", "Боб", None)
            .expect("bob");

        let post = store
            .create_post(
                &bob.public.id,
                "Проверяем опрос #тест",
                None,
                Some(vec!["Да".into(), "Конечно".into()]),
                None,
            )
            .expect("post");

        let voted = store
            .vote_poll(&bob.public.id, &post.id, "opt_1")
            .expect("vote");
        assert_eq!(voted.poll.as_ref().unwrap().total_votes, 1);
        assert_eq!(
            voted.poll.as_ref().unwrap().voted_option_id.as_deref(),
            Some("opt_1")
        );

        let (dm, created) = store
            .open_or_create_dm(&bob.public.id, "u_mira")
            .expect("dm");
        assert!(created);
        assert_eq!(dm.kind, "dm");

        let (sent, _) = store
            .send_message(
                &bob.public.id,
                &dm.id,
                Some("Сгорающее сообщение"),
                None,
                None,
                Some(30),
            )
            .expect("send burn");
        let future_ms = parse_ts_ms(sent.expires_at.as_deref().unwrap()) + 1000;
        let pruned = store.prune_expired_messages(future_ms);
        assert_eq!(pruned.len(), 1);
        assert_eq!(pruned[0].1, sent.id);
    }
}

package com.itdopen.app.data.remote

import com.itdopen.app.BuildConfig
import com.itdopen.app.data.model.*
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.*
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive

class ItdOpenApiClient(
    initialBaseUrl: String = BuildConfig.API_BASE_URL,
) {
    @Volatile
    var baseUrl: String = initialBaseUrl.trim().trimEnd('/')
        set(value) {
            field = value.trim().trimEnd('/')
        }

    private val wsUrl: String
        get() = when {
            baseUrl.startsWith("https://") -> "wss://${baseUrl.removePrefix("https://")}/ws"
            baseUrl.startsWith("http://") -> "ws://${baseUrl.removePrefix("http://")}/ws"
            else -> BuildConfig.WS_BASE_URL
        }

    @Volatile
    var bearerToken: String? = null

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    private val http = HttpClient(OkHttp) {
        install(ContentNegotiation) { json(json) }
        install(WebSockets)
        defaultRequest {
            header("X-Platform", "android")
            header("X-App-Version", BuildConfig.VERSION_NAME)
            bearerToken?.let { header(HttpHeaders.Authorization, "Bearer $it") }
        }
    }

    private suspend inline fun <reified T> HttpResponse.readOrThrow(): T {
        if (!status.isSuccess()) {
            val raw = runCatching { bodyAsText() }.getOrDefault("")
            val serverErr = runCatching {
                json.decodeFromString(JsonObject.serializer(), raw)["error"]?.jsonPrimitive?.content
            }.getOrNull()
            throw IllegalStateException(serverErr ?: "HTTP ${status.value}")
        }
        return body()
    }

    suspend fun registerByEmail(req: EmailRegisterRequest): AuthResponse =
        http.post("$baseUrl/api/v1/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(req)
        }.readOrThrow()

    suspend fun signInByEmail(req: EmailSignInRequest): AuthResponse =
        http.post("$baseUrl/api/v1/auth/sign-in") {
            contentType(ContentType.Application.Json)
            setBody(req)
        }.readOrThrow()

    suspend fun fetchMe(): AuthUserDto {
        val resp: Map<String, AuthUserDto> = http.get("$baseUrl/api/v1/auth/me").readOrThrow()
        return resp.getValue("user")
    }

    suspend fun fetchPosts(filter: String = "all"): List<PostDto> =
        http.get("$baseUrl/api/posts") {
            parameter("filter", filter)
        }.readOrThrow<PostsResponse>().posts

    suspend fun createPost(content: String, pollOptions: List<String>? = null): PostDto {
        val resp: Map<String, PostDto> = http.post("$baseUrl/api/posts") {
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(content = content, pollOptions = pollOptions))
        }.readOrThrow()
        return resp.getValue("post")
    }

    suspend fun toggleLike(postId: String): PostDto {
        val resp: Map<String, PostDto> = http.post("$baseUrl/api/posts/$postId/like").readOrThrow()
        return resp.getValue("post")
    }

    suspend fun votePoll(postId: String, optionId: String): PostDto {
        val resp: Map<String, PostDto> = http.post("$baseUrl/api/posts/$postId/vote") {
            contentType(ContentType.Application.Json)
            setBody(mapOf("optionId" to optionId))
        }.readOrThrow()
        return resp.getValue("post")
    }

    suspend fun fetchChats(): ChatsResponse =
        http.get("$baseUrl/api/v1/messenger/chats").readOrThrow()

    suspend fun createOpenRoom(req: CreateRoomRequest): ChatSummaryDto {
        val resp: Map<String, ChatSummaryDto> = http.post("$baseUrl/api/v1/messenger/rooms") {
            contentType(ContentType.Application.Json)
            setBody(req)
        }.readOrThrow()
        return resp.getValue("chat")
    }

    suspend fun openDm(peerUserId: String): ChatSummaryDto {
        val resp: Map<String, ChatSummaryDto> = http.post("$baseUrl/api/v1/messenger/dm") {
            contentType(ContentType.Application.Json)
            setBody(OpenDmRequest(peerUserId))
        }.readOrThrow()
        return resp.getValue("chat")
    }

    suspend fun fetchMessages(chatId: String): List<ChatMessageDto> =
        http.get("$baseUrl/api/v1/messenger/chats/$chatId/messages")
            .readOrThrow<MessagesResponse>().messages

    suspend fun sendMessage(chatId: String, req: SendMessageRequest): ChatMessageDto {
        val resp: Map<String, ChatMessageDto> = http.post("$baseUrl/api/v1/messenger/chats/$chatId/messages") {
            contentType(ContentType.Application.Json)
            setBody(req)
        }.readOrThrow()
        return resp.getValue("message")
    }

    suspend fun updateProfile(req: UpdateProfileRequest): AuthUserDto {
        val resp: Map<String, AuthUserDto> = http.patch("$baseUrl/api/users/me") {
            contentType(ContentType.Application.Json)
            setBody(req)
        }.readOrThrow()
        return resp.getValue("user")
    }

    fun observeRealtimeEvents(token: String): Flow<Pair<String, JsonObject>> = flow {
        http.webSocket("$wsUrl?token=$token") {
            for (frame in incoming) {
                if (frame is Frame.Text) {
                    val obj = json.decodeFromString(JsonObject.serializer(), frame.readText())
                    val type = obj["type"]?.jsonPrimitive?.content ?: continue
                    emit(type to obj)
                }
            }
        }
    }
}

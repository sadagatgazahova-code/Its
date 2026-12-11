package com.itdopen.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.DynamicFeed
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.room.Room
import com.itdopen.app.audio.AndroidVoiceRecorder
import com.itdopen.app.audio.VoiceEffectPreset
import com.itdopen.app.data.local.CachedChatEntity
import com.itdopen.app.data.local.CachedMessageEntity
import com.itdopen.app.data.local.OpenChatDatabase
import com.itdopen.app.data.local.SecureSessionStore
import com.itdopen.app.data.model.*
import com.itdopen.app.data.remote.ItdOpenApiClient
import com.itdopen.app.server.RustBackend
import com.itdopen.app.ui.screens.*
import com.itdopen.app.ui.theme.ItdOpenTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.jsonPrimitive

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val sessionStore = SecureSessionStore(applicationContext)
        val localBackendUrl = RustBackend.startAsync(applicationContext)
        val initialServerUrl = sessionStore.serverUrl?.takeIf { it.isNotBlank() }
            ?: localBackendUrl
            ?: BuildConfig.API_BASE_URL
        val api = ItdOpenApiClient(initialBaseUrl = initialServerUrl).apply {
            bearerToken = sessionStore.accessToken
        }

        setContent {
            ItdOpenTheme {
                ItdOpenRoot(
                    api = api,
                    sessionStore = sessionStore,
                    initialServerUrl = initialServerUrl,
                    localBackendUrl = localBackendUrl,
                )
            }
        }
    }
}

@Composable
private fun ItdOpenRoot(
    api: ItdOpenApiClient,
    sessionStore: SecureSessionStore,
    initialServerUrl: String,
    localBackendUrl: String?,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val voiceRecorder = remember { AndroidVoiceRecorder() }
    var serverUrl by remember { mutableStateOf(initialServerUrl) }
    var currentUser by remember { mutableStateOf<AuthUserDto?>(null) }
    var authError by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }

    var activeTab by remember { mutableIntStateOf(0) }
    var feedFilter by remember { mutableStateOf("all") }
    var posts by remember { mutableStateOf<List<PostDto>>(emptyList()) }
    var chats by remember { mutableStateOf<List<ChatSummaryDto>>(emptyList()) }
    var selectedChat by remember { mutableStateOf<ChatSummaryDto?>(null) }
    var messages by remember { mutableStateOf<List<ChatMessageDto>>(emptyList()) }
    var isMicRecording by remember { mutableStateOf(false) }
    var activePreset by remember { mutableStateOf(VoiceEffectPreset.INTERCOM) }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            voiceRecorder.start()
            isMicRecording = true
        }
    }

    val chatDb = remember {
        Room.databaseBuilder(context.applicationContext, OpenChatDatabase::class.java, "itd_open_cache.db")
            .fallbackToDestructiveMigration(dropAllTables = true)
            .build()
    }
    val chatDao = remember { chatDb.chatDao() }

    suspend fun syncMessages(chatId: String) {
        val fetched = api.fetchMessages(chatId)
        messages = fetched
        chatDao.upsertMessages(
            fetched.map { m ->
                CachedMessageEntity(
                    messageId = m.id,
                    chatId = m.chatId,
                    senderName = m.sender.displayName,
                    senderEmoji = m.sender.avatarEmoji,
                    content = m.content,
                    voiceEffect = m.voice?.effect,
                    voiceDurationSec = m.voice?.durationSec,
                    burnAfterSec = m.burnAfterSec,
                    expiresAt = m.expiresAt,
                    createdAt = m.createdAt,
                )
            },
        )
    }

    suspend fun syncChats() {
        val fetched = api.fetchChats().chats
        chats = fetched
        chatDao.upsertChats(
            fetched.map { c ->
                CachedChatEntity(
                    chatId = c.id,
                    kind = c.kind,
                    title = c.title,
                    avatarEmoji = c.avatarEmoji,
                    topicTag = c.topicTag,
                    lastMessagePreview = c.lastMessage?.content,
                    updatedAt = c.updatedAt,
                )
            },
        )
    }

    fun refreshAll() {
        scope.launch {
            runCatching {
                posts = api.fetchPosts(feedFilter)
                syncChats()
            }
        }
    }

    LaunchedEffect(Unit) {
        if (localBackendUrl != null) {
            withContext(Dispatchers.IO) { RustBackend.awaitReady() }
        }
        if (!api.bearerToken.isNullOrBlank()) {
            runCatching { api.fetchMe() }
                .onSuccess { currentUser = it }
                .onFailure {
                    api.bearerToken = null
                    sessionStore.clear()
                }
        }
    }

    LaunchedEffect(currentUser?.id) {
        val token = api.bearerToken ?: return@LaunchedEffect
        refreshAll()
        runCatching {
            api.observeRealtimeEvents(token).collect { (type, payload) ->
                if (type == "message:new" || type == "message:expired" || type == "chat:created") {
                    if (type == "message:expired") {
                        payload["messageId"]?.jsonPrimitive?.content?.let { expiredId ->
                            chatDao.deleteExpiredMessage(expiredId)
                        }
                    }
                    syncChats()
                    selectedChat?.let { syncMessages(it.id) }
                } else if (type == "post:new") {
                    posts = api.fetchPosts()
                }
            }
        }
    }

    Surface(modifier = Modifier.fillMaxSize()) {
        if (currentUser == null) {
            EmailAuthScreen(
                serverUrl = serverUrl,
                localBackendUrl = localBackendUrl,
                onChangeServerUrl = { next ->
                    serverUrl = next
                    api.baseUrl = next
                    sessionStore.serverUrl = next
                },
                errorMessage = authError,
                isLoading = loading,
                onSignIn = { email, password ->
                    scope.launch {
                        loading = true; authError = null
                        runCatching { api.signInByEmail(EmailSignInRequest(email, password)) }
                            .onSuccess { resp ->
                                api.bearerToken = resp.accessToken
                                sessionStore.accessToken = resp.accessToken
                                sessionStore.lastEmail = resp.user.email
                                currentUser = resp.user
                            }
                            .onFailure { authError = it.message ?: "Ошибка входа" }
                        loading = false
                    }
                },
                onRegister = { email, password, username, displayName ->
                    scope.launch {
                        loading = true; authError = null
                        runCatching {
                            api.registerByEmail(EmailRegisterRequest(email, password, username, displayName))
                        }
                            .onSuccess { resp ->
                                api.bearerToken = resp.accessToken
                                sessionStore.accessToken = resp.accessToken
                                sessionStore.lastEmail = resp.user.email
                                currentUser = resp.user
                            }
                            .onFailure { authError = it.message ?: "Ошибка регистрации" }
                        loading = false
                    }
                },
            )
            return@Surface
        }

        Scaffold(
            bottomBar = {
                if (selectedChat == null) {
                    NavigationBar {
                        NavigationBarItem(
                            selected = activeTab == 0,
                            onClick = { activeTab = 0 },
                            icon = { Icon(Icons.Default.DynamicFeed, null) },
                            label = { Text("Лента") },
                        )
                        NavigationBarItem(
                            selected = activeTab == 1,
                            onClick = { activeTab = 1 },
                            icon = { Icon(Icons.Default.ChatBubbleOutline, null) },
                            label = { Text("Чаты") },
                        )
                        NavigationBarItem(
                            selected = activeTab == 2,
                            onClick = { activeTab = 2 },
                            icon = { Icon(Icons.Default.Explore, null) },
                            label = { Text("Портал") },
                        )
                        NavigationBarItem(
                            selected = activeTab == 3,
                            onClick = { activeTab = 3 },
                            icon = { Icon(Icons.Default.Person, null) },
                            label = { Text("Профиль") },
                        )
                    }
                }
            },
        ) { padding ->
            Box(Modifier.padding(padding).fillMaxSize()) {
                val activeChat = selectedChat
                if (activeChat != null) {
                    ChatDetailScreen(
                        chat = activeChat,
                        currentUserId = currentUser!!.id,
                        messages = messages,
                        isRecording = isMicRecording,
                        onBack = { selectedChat = null },
                        onSendText = { text, burn ->
                            scope.launch {
                                runCatching {
                                    api.sendMessage(activeChat.id, SendMessageRequest(content = text, burnAfterSec = burn))
                                    syncMessages(activeChat.id)
                                }
                            }
                        },
                        onToggleVoiceRecord = { preset, burn ->
                            activePreset = preset
                            if (!isMicRecording) {
                                val granted = ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.RECORD_AUDIO,
                                ) == PackageManager.PERMISSION_GRANTED
                                if (granted) {
                                    voiceRecorder.start()
                                    isMicRecording = true
                                } else {
                                    micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                }
                            } else {
                                isMicRecording = false
                                val clip = voiceRecorder.stopAndProcess(activePreset)
                                scope.launch {
                                    runCatching {
                                        api.sendMessage(
                                            activeChat.id,
                                            SendMessageRequest(
                                                content = "Голосовое · ${clip.effect.labelRu}",
                                                voice = VoiceNoteDto(
                                                    durationSec = clip.durationSec,
                                                    effect = clip.effect.apiId,
                                                    waveform = clip.waveform,
                                                    audioDataUrl = clip.audioDataUrl,
                                                ),
                                                burnAfterSec = burn,
                                            ),
                                        )
                                        syncMessages(activeChat.id)
                                    }
                                }
                            }
                        },
                        onPlayVoice = { dataUrl -> AndroidVoiceRecorder.playWavDataUrl(dataUrl) },
                    )
                } else when (activeTab) {
                    0 -> FeedScreen(
                        posts = posts,
                        currentUserId = currentUser!!.id,
                        activeFilter = feedFilter,
                        onSelectFilter = { nextFilter ->
                            feedFilter = nextFilter
                            scope.launch {
                                runCatching { posts = api.fetchPosts(nextFilter) }
                            }
                        },
                        onCreatePost = { text ->
                            scope.launch {
                                runCatching { api.createPost(text); posts = api.fetchPosts(feedFilter) }
                            }
                        },
                        onToggleLike = { id ->
                            scope.launch {
                                runCatching { api.toggleLike(id); posts = api.fetchPosts(feedFilter) }
                            }
                        },
                        onVotePoll = { postId, optId ->
                            scope.launch {
                                runCatching { api.votePoll(postId, optId); posts = api.fetchPosts(feedFilter) }
                            }
                        },
                        onOpenDm = { peerId ->
                            scope.launch {
                                runCatching {
                                    val dm = api.openDm(peerId)
                                    syncChats()
                                    selectedChat = dm
                                    syncMessages(dm.id)
                                }
                            }
                        },
                    )
                    1 -> ChatsListScreen(
                        chats = chats,
                        onSelectChat = { chat ->
                            selectedChat = chat
                            scope.launch {
                                runCatching { syncMessages(chat.id) }
                            }
                        },
                        onCreateRoom = { title, desc ->
                            scope.launch {
                                runCatching {
                                    api.createOpenRoom(CreateRoomRequest(title, desc))
                                    syncChats()
                                }
                            }
                        },
                    )
                    2 -> PortalScreen(
                        rooms = chats.filter { it.kind == "group" },
                        onEnterRoom = { chat ->
                            selectedChat = chat
                            scope.launch {
                                runCatching { syncMessages(chat.id) }
                            }
                        },
                        onCreateRoom = { title, desc ->
                            scope.launch {
                                runCatching {
                                    val room = api.createOpenRoom(CreateRoomRequest(title, desc))
                                    syncChats()
                                    selectedChat = room
                                    syncMessages(room.id)
                                }
                            }
                        },
                    )
                    else -> ProfileScreen(
                        user = currentUser!!,
                        serverUrl = serverUrl,
                        localBackendUrl = localBackendUrl,
                        onChangeServerUrl = { next ->
                            serverUrl = next
                            api.baseUrl = next
                            sessionStore.serverUrl = next
                        },
                        onSaveProfile = { name, bio, emoji, pin ->
                            scope.launch {
                                runCatching {
                                    currentUser = api.updateProfile(
                                        UpdateProfileRequest(name, bio, emoji, pin),
                                    )
                                }
                            }
                        },
                        onLogout = {
                            api.bearerToken = null
                            sessionStore.clear()
                            currentUser = null
                        },
                    )
                }
            }
        }
    }
}

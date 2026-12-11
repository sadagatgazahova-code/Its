package com.itdopen.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.itdopen.app.audio.VoiceEffectPreset
import com.itdopen.app.data.model.*

@Composable
fun EmailAuthScreen(
    serverUrl: String,
    localBackendUrl: String?,
    onChangeServerUrl: (String) -> Unit,
    errorMessage: String?,
    isLoading: Boolean,
    onSignIn: (email: String, password: String) -> Unit,
    onRegister: (email: String, password: String, username: String, displayName: String) -> Unit,
) {
    var isRegister by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var showServerBox by remember { mutableStateOf(false) }
    var serverDraft by remember(serverUrl) { mutableStateOf(serverUrl) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("ИТД Открытый", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(6.dp))
        Text(
            "Вход по почте без номера телефона и подписок. Все чаты и Voice FX открыты сразу.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(24.dp))

        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Электронная почта") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))

        if (isRegister) {
            OutlinedTextField(
                value = displayName,
                onValueChange = { displayName = it },
                label = { Text("Имя") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text("Никнейм (без @)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(12.dp))
        }

        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Пароль (от 6 символов)") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        if (!errorMessage.isNullOrBlank()) {
            Spacer(Modifier.height(10.dp))
            Text(errorMessage, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Spacer(Modifier.height(20.dp))
        Button(
            onClick = {
                if (isRegister) onRegister(email, password, username, displayName)
                else onSignIn(email, password)
            },
            enabled = !isLoading,
            modifier = Modifier.fillMaxWidth().height(50.dp),
            shape = RoundedCornerShape(14.dp),
        ) {
            Text(if (isRegister) "Создать аккаунт по почте" else "Войти по почте")
        }

        Spacer(Modifier.height(12.dp))
        TextButton(
            onClick = { isRegister = !isRegister },
            modifier = Modifier.align(Alignment.CenterHorizontally),
        ) {
            Text(if (isRegister) "Уже есть аккаунт? Войти" else "Нет аккаунта? Регистрация по email")
        }

        TextButton(
            onClick = { showServerBox = !showServerBox },
            modifier = Modifier.align(Alignment.CenterHorizontally),
        ) {
            Text(if (showServerBox) "Скрыть адрес сервера" else "Сервер: $serverUrl")
        }

        if (showServerBox) {
            Spacer(Modifier.height(8.dp))
            if (localBackendUrl != null) {
                FilterChip(
                    selected = serverDraft.trimEnd('/') == localBackendUrl,
                    onClick = {
                        serverDraft = localBackendUrl
                        onChangeServerUrl(localBackendUrl)
                    },
                    label = { Text("Локальный Rust-сервер на телефоне") },
                )
                Spacer(Modifier.height(6.dp))
            }
            OutlinedTextField(
                value = serverDraft,
                onValueChange = {
                    serverDraft = it
                    onChangeServerUrl(it)
                },
                label = { Text("URL бэкенда (http://... или https://...)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
fun FeedScreen(
    posts: List<PostDto>,
    currentUserId: String,
    onCreatePost: (String) -> Unit,
    onToggleLike: (String) -> Unit,
    onVotePoll: (String, String) -> Unit,
    onOpenDm: (String) -> Unit,
) {
    var draft by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Card(shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(14.dp)) {
                    OutlinedTextField(
                        value = draft,
                        onValueChange = { draft = it },
                        placeholder = { Text("Что нового? Добавьте #хэштег") },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2,
                    )
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = {
                            if (draft.isNotBlank()) {
                                onCreatePost(draft.trim())
                                draft = ""
                            }
                        },
                        modifier = Modifier.align(Alignment.End),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text("Опубликовать")
                    }
                }
            }
        }

        items(posts, key = { it.id }) { post ->
            Card(shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(post.author.avatarEmoji, style = MaterialTheme.typography.titleLarge)
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(post.author.displayName, fontWeight = FontWeight.SemiBold)
                                Text(
                                    "@${post.author.username} · ${post.author.pinLabel}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                        if (post.author.id != currentUserId) {
                            TextButton(onClick = { onOpenDm(post.author.id) }) {
                                Text("Написать")
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(post.content, style = MaterialTheme.typography.bodyLarge)

                    post.poll?.let { poll ->
                        Spacer(Modifier.height(10.dp))
                        poll.options.forEach { opt ->
                            val pct = if (poll.totalVotes > 0) (opt.votes * 100 / poll.totalVotes) else 0
                            OutlinedButton(
                                onClick = { onVotePoll(post.id, opt.id) },
                                modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
                                shape = RoundedCornerShape(10.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(opt.label)
                                    Text("$pct%")
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { onToggleLike(post.id) }) {
                            Icon(
                                imageVector = if (post.isLiked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                                contentDescription = "Лайк",
                            )
                        }
                        Text("${post.likesCount}")
                        Spacer(Modifier.width(16.dp))
                        Text(
                            "Комментарии: ${post.commentsCount} · Просмотры: ${post.viewsCount}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun ChatsListScreen(
    chats: List<ChatSummaryDto>,
    onSelectChat: (ChatSummaryDto) -> Unit,
    onCreateRoom: (title: String, desc: String) -> Unit,
) {
    var showCreate by remember { mutableStateOf(false) }
    var roomTitle by remember { mutableStateOf("") }
    var roomDesc by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Открытые чаты", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            TextButton(onClick = { showCreate = !showCreate }) {
                Text(if (showCreate) "Отмена" else "+ Комната")
            }
        }

        if (showCreate) {
            Card(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = roomTitle,
                        onValueChange = { roomTitle = it },
                        label = { Text("Название комнаты") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = roomDesc,
                        onValueChange = { roomDesc = it },
                        label = { Text("Описание") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Button(
                        onClick = {
                            if (roomTitle.isNotBlank()) {
                                onCreateRoom(roomTitle.trim(), roomDesc.trim())
                                roomTitle = ""
                                roomDesc = ""
                                showCreate = false
                            }
                        },
                        modifier = Modifier.align(Alignment.End),
                    ) {
                        Text("Создать в Портале")
                    }
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(chats, key = { it.id }) { chat ->
                Card(
                    modifier = Modifier.fillMaxWidth().clickable { onSelectChat(chat) },
                    shape = RoundedCornerShape(14.dp),
                ) {
                    Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(chat.avatarEmoji, style = MaterialTheme.typography.headlineSmall)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(chat.title, fontWeight = FontWeight.SemiBold)
                            Text(
                                chat.lastMessage?.content ?: chat.description,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ChatDetailScreen(
    chat: ChatSummaryDto,
    messages: List<ChatMessageDto>,
    isRecording: Boolean,
    onBack: () -> Unit,
    onSendText: (text: String, burnAfterSec: Int) -> Unit,
    onToggleVoiceRecord: (preset: VoiceEffectPreset, burnAfterSec: Int) -> Unit,
    onPlayVoice: (dataUrl: String) -> Unit,
) {
    var input by remember { mutableStateOf("") }
    var burnAfterSec by remember { mutableIntStateOf(0) }
    var selectedFx by remember { mutableStateOf(VoiceEffectPreset.INTERCOM) }
    var showFxBar by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Назад")
            }
            Text("${chat.avatarEmoji} ${chat.title}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }

        LazyColumn(
            modifier = Modifier.weight(1f).padding(horizontal = 14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(messages, key = { it.id }) { msg ->
                Card(shape = RoundedCornerShape(14.dp)) {
                    Column(Modifier.padding(12.dp)) {
                        Text(
                            "${msg.sender.avatarEmoji} ${msg.sender.displayName}" +
                                if (msg.burnAfterSec > 0) " · таймер ${msg.burnAfterSec}с" else "",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        msg.voice?.let { voice ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    "Голосовое (${voice.durationSec}с · FX: ${voice.effect})",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier.weight(1f),
                                )
                                if (!voice.audioDataUrl.isNullOrBlank()) {
                                    TextButton(onClick = { onPlayVoice(voice.audioDataUrl) }) {
                                        Text("Слушать")
                                    }
                                }
                            }
                        }
                        if (msg.content.isNotBlank()) {
                            Text(msg.content, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }

        if (showFxBar) {
            LazyRow(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(VoiceEffectPreset.entries) { preset ->
                    FilterChip(
                        selected = selectedFx == preset,
                        onClick = { selectedFx = preset },
                        label = { Text(preset.labelRu) },
                    )
                }
                item {
                    Button(
                        onClick = { onToggleVoiceRecord(selectedFx, burnAfterSec) },
                        colors = if (isRecording) {
                            ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                        } else {
                            ButtonDefaults.buttonColors()
                        },
                    ) {
                        Text(if (isRecording) "Стоп и отправить" else "Запись FX")
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = {
                burnAfterSec = when (burnAfterSec) {
                    0 -> 30
                    30 -> 300
                    300 -> 3600
                    else -> 0
                }
            }) {
                Icon(
                    Icons.Default.Timer,
                    contentDescription = "Таймер сгорания",
                    tint = if (burnAfterSec > 0) MaterialTheme.colorScheme.error else LocalContentColor.current,
                )
            }
            IconButton(onClick = { showFxBar = !showFxBar }) {
                Icon(
                    Icons.Default.GraphicEq,
                    contentDescription = "Voice FX",
                    tint = if (showFxBar || isRecording) MaterialTheme.colorScheme.primary else LocalContentColor.current,
                )
            }
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                placeholder = {
                    Text(if (burnAfterSec > 0) "Сгорит через ${burnAfterSec}с..." else "Сообщение...")
                },
                modifier = Modifier.weight(1f),
                singleLine = true,
            )
            IconButton(onClick = {
                if (input.isNotBlank()) {
                    onSendText(input.trim(), burnAfterSec)
                    input = ""
                }
            }) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Отправить")
            }
        }
    }
}

@Composable
fun PortalScreen(
    rooms: List<ChatSummaryDto>,
    onEnterRoom: (ChatSummaryDto) -> Unit,
    onCreateRoom: (title: String, desc: String) -> Unit,
) {
    var showCreate by remember { mutableStateOf(false) }
    var roomTitle by remember { mutableStateOf("") }
    var roomDesc by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Открытый Портал комнат", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Все комнаты доступны без инвайтов и подписок.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                TextButton(onClick = { showCreate = !showCreate }) {
                    Text(if (showCreate) "Отмена" else "+ Комната")
                }
            }
        }
        if (showCreate) {
            item {
                Card(shape = RoundedCornerShape(16.dp)) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = roomTitle,
                            onValueChange = { roomTitle = it },
                            label = { Text("Название комнаты") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = roomDesc,
                            onValueChange = { roomDesc = it },
                            label = { Text("Описание") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Button(
                            onClick = {
                                if (roomTitle.isNotBlank()) {
                                    onCreateRoom(roomTitle.trim(), roomDesc.trim())
                                    roomTitle = ""
                                    roomDesc = ""
                                    showCreate = false
                                }
                            },
                            modifier = Modifier.align(Alignment.End),
                        ) {
                            Text("Создать в Портале")
                        }
                    }
                }
            }
        }
        items(rooms, key = { it.id }) { room ->
            Card(
                modifier = Modifier.fillMaxWidth().clickable { onEnterRoom(room) },
                shape = RoundedCornerShape(16.dp),
            ) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(room.avatarEmoji, style = MaterialTheme.typography.headlineMedium)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(room.title, fontWeight = FontWeight.Bold)
                        Text("#${room.topicTag} · ${room.membersCount} уч.", style = MaterialTheme.typography.bodySmall)
                        Text(room.description, style = MaterialTheme.typography.bodySmall, maxLines = 2)
                    }
                }
            }
        }
    }
}

@Composable
fun ProfileScreen(
    user: AuthUserDto,
    serverUrl: String,
    localBackendUrl: String?,
    onChangeServerUrl: (String) -> Unit,
    onSaveProfile: (displayName: String, bio: String, avatarEmoji: String, pinLabel: String) -> Unit,
    onLogout: () -> Unit,
) {
    var name by remember(user.id) { mutableStateOf(user.displayName) }
    var bio by remember(user.id) { mutableStateOf(user.bio) }
    var emoji by remember(user.id) { mutableStateOf(user.avatarEmoji) }
    var pin by remember(user.id) { mutableStateOf(user.pinLabel.ifBlank { "Открытый доступ" }) }
    var serverDraft by remember(serverUrl) { mutableStateOf(serverUrl) }
    val pins = listOf("Открытый доступ", "Звукорежиссёр", "Инженер", "Ночной эфир", "Аудиофил")
    val avatars = listOf("⚡", "🎧", "🚀", "🦉", "🦊", "👾", "🔥", "💎")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("${user.avatarEmoji} ${user.displayName}", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Text("@${user.username} · ${user.email}", style = MaterialTheme.typography.bodySmall)

        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Имя") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = bio, onValueChange = { bio = it }, label = { Text("О себе") }, modifier = Modifier.fillMaxWidth())

        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            items(avatars) { a ->
                FilterChip(selected = emoji == a, onClick = { emoji = a }, label = { Text(a) })
            }
        }
        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            items(pins) { p ->
                FilterChip(selected = pin == p, onClick = { pin = p }, label = { Text(p) })
            }
        }

        if (localBackendUrl != null) {
            FilterChip(
                selected = serverDraft.trimEnd('/') == localBackendUrl,
                onClick = {
                    serverDraft = localBackendUrl
                    onChangeServerUrl(localBackendUrl)
                },
                label = { Text("Встроенный Rust-сервер ($localBackendUrl)") },
            )
        }

        OutlinedTextField(
            value = serverDraft,
            onValueChange = {
                serverDraft = it
                onChangeServerUrl(it)
            },
            label = { Text("URL сервера бэкенда") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(onClick = { onSaveProfile(name.trim(), bio.trim(), emoji, pin) }) {
                Text("Сохранить")
            }
            OutlinedButton(onClick = onLogout) {
                Text("Выйти")
            }
        }
    }
}

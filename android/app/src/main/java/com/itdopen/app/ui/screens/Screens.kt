package com.itdopen.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.itdopen.app.audio.VoiceEffectPreset
import com.itdopen.app.data.model.*

@Composable
private fun ItdSurfaceCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val cardModifier = if (onClick != null) {
        modifier.clickable(onClick = onClick)
    } else {
        modifier
    }
    Surface(
        modifier = cardModifier,
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
    ) {
        Column(content = content)
    }
}

@Composable
private fun highlightHashtags(text: String) = run {
    val accent = MaterialTheme.colorScheme.primary
    buildAnnotatedString {
        val regex = Regex("#[\\p{L}\\p{N}_]{2,32}")
        var last = 0
        for (match in regex.findAll(text)) {
            if (match.range.first > last) {
                append(text.substring(last, match.range.first))
            }
            withStyle(SpanStyle(color = accent, fontWeight = FontWeight.Medium)) {
                append(match.value)
            }
            last = match.range.last + 1
        }
        if (last < text.length) {
            append(text.substring(last))
        }
    }
}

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
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        ItdSurfaceCard(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(20.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.primary),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text("⚡", fontSize = 20.sp, color = Color.White)
                    }
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text("ИТД", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                        Text(
                            "Открытая лента и чаты без подписок",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Spacer(Modifier.height(16.dp))

                // Mode switcher pill matching AuthModal.tsx
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    listOf(false to "Войти", true to "Создать аккаунт").forEach { (regMode, title) ->
                        val active = isRegister == regMode
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .height(38.dp)
                                .clickable { isRegister = regMode },
                            shape = RoundedCornerShape(9.dp),
                            color = if (active) MaterialTheme.colorScheme.surface else Color.Transparent,
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    title,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(16.dp))

                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Электронная почта") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                if (isRegister) {
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { displayName = it },
                        label = { Text("Имя") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = username,
                        onValueChange = { username = it },
                        label = { Text("Никнейм (без @)") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Пароль (от 6 символов)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                if (!errorMessage.isNullOrBlank()) {
                    Spacer(Modifier.height(10.dp))
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.error.copy(alpha = 0.12f),
                    ) {
                        Text(
                            errorMessage,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        )
                    }
                }

                Spacer(Modifier.height(16.dp))
                Button(
                    onClick = {
                        if (isRegister) onRegister(email, password, username, displayName)
                        else onSignIn(email, password)
                    },
                    enabled = !isLoading,
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text(
                        if (isLoading) "Подождите..." else if (isRegister) "Зарегистрироваться" else "Войти по почте",
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                if (!isRegister) {
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = {
                            email = "demo@itd.open"
                            password = "demo1234"
                        },
                        modifier = Modifier.fillMaxWidth().height(42.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text("Тестовый аккаунт (demo@itd.open)", fontSize = 12.sp)
                    }
                }

                Spacer(Modifier.height(8.dp))
                TextButton(
                    onClick = { showServerBox = !showServerBox },
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                ) {
                    Text(
                        if (showServerBox) "Скрыть настройки сервера" else "Сервер: $serverUrl",
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        fontSize = 12.sp,
                    )
                }

                if (showServerBox) {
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
                        label = { Text("URL Rust-бэкенда") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
fun FeedScreen(
    posts: List<PostDto>,
    currentUserId: String,
    activeFilter: String,
    onSelectFilter: (String) -> Unit,
    onCreatePost: (String) -> Unit,
    onToggleLike: (String) -> Unit,
    onVotePoll: (String, String) -> Unit,
    onOpenDm: (String) -> Unit,
) {
    var draft by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        // ITD top bar + feed filter strip matching FeedView.tsx
        Surface(
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        ) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)) {
                Text("ИТД", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("all" to "Все посты", "following" to "Подписки", "polls" to "Опросы").forEach { (id, title) ->
                        val selected = activeFilter == id
                        FilterChip(
                            selected = selected,
                            onClick = { onSelectFilter(id) },
                            label = { Text(title, fontWeight = FontWeight.SemiBold) },
                            shape = RoundedCornerShape(10.dp),
                        )
                    }
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                ItdSurfaceCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp)) {
                        OutlinedTextField(
                            value = draft,
                            onValueChange = { draft = it },
                            placeholder = { Text("Поделитесь мыслью, добавьте #хэштег...") },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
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
                            shape = RoundedCornerShape(11.dp),
                        ) {
                            Text("Опубликовать", fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            items(posts, key = { it.id }) { post ->
                ItdSurfaceCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                Box(
                                    modifier = Modifier
                                        .size(42.dp)
                                        .clip(CircleShape)
                                        .background(MaterialTheme.colorScheme.surfaceVariant),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(post.author.avatarEmoji, fontSize = 19.sp)
                                }
                                Spacer(Modifier.width(10.dp))
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            post.author.displayName,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        if (post.author.verified) {
                                            Spacer(Modifier.width(4.dp))
                                            Icon(
                                                Icons.Default.Check,
                                                contentDescription = "Подтверждён",
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(15.dp),
                                            )
                                        }
                                    }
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
                        Text(
                            text = highlightHashtags(post.content),
                            style = MaterialTheme.typography.bodyLarge,
                        )

                        post.poll?.let { poll ->
                            Spacer(Modifier.height(12.dp))
                            poll.options.forEach { opt ->
                                val pct = if (poll.totalVotes > 0) (opt.votes * 100 / poll.totalVotes) else 0
                                val isVoted = poll.votedOptionId == opt.id
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 3.dp)
                                        .clickable { onVotePoll(post.id, opt.id) },
                                    shape = RoundedCornerShape(11.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                                    border = BorderStroke(
                                        1.dp,
                                        if (isVoted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                                    ),
                                ) {
                                    Box(Modifier.fillMaxWidth()) {
                                        Box(modifier = Modifier.matchParentSize()) {
                                            if (pct > 0) {
                                                Box(
                                                    modifier = Modifier
                                                        .fillMaxHeight()
                                                        .fillMaxWidth(pct / 100f)
                                                        .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)),
                                                )
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                        ) {
                                            Text(
                                                opt.label,
                                                fontWeight = if (isVoted) FontWeight.SemiBold else FontWeight.Normal,
                                            )
                                            Text("$pct%", fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                }
                            }
                        }

                        Spacer(Modifier.height(10.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (post.isLiked) MaterialTheme.colorScheme.error.copy(alpha = 0.1f) else Color.Transparent,
                                modifier = Modifier.clickable { onToggleLike(post.id) },
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Icon(
                                        imageVector = if (post.isLiked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                                        contentDescription = "Лайк",
                                        tint = if (post.isLiked) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Spacer(Modifier.width(5.dp))
                                    Text("${post.likesCount}", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                            Spacer(Modifier.width(14.dp))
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

    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Surface(
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Открытые чаты", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Button(
                    onClick = { showCreate = !showCreate },
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                ) {
                    Text(if (showCreate) "Отмена" else "+ Комната", fontSize = 13.sp)
                }
            }
        }

        if (showCreate) {
            ItdSurfaceCard(Modifier.fillMaxWidth().padding(14.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = roomTitle,
                        onValueChange = { roomTitle = it },
                        label = { Text("Название комнаты") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = roomDesc,
                        onValueChange = { roomDesc = it },
                        label = { Text("Описание") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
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
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Text("Создать в Портале")
                    }
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(chats, key = { it.id }) { chat ->
                ItdSurfaceCard(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = { onSelectChat(chat) },
                ) {
                    Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(46.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(chat.avatarEmoji, fontSize = 22.sp)
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(chat.title, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                Text(
                                    if (chat.kind == "group") "#${chat.topicTag}" else "ЛС",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                            }
                            Spacer(Modifier.height(2.dp))
                            Text(
                                chat.lastMessage?.content ?: chat.description,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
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
    currentUserId: String,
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

    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Surface(
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Назад")
                }
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(chat.avatarEmoji, fontSize = 18.sp)
                }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(chat.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(
                        if (chat.kind == "group") "Открытая комната · ${chat.membersCount} уч." else "Личный чат без ограничений",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f).padding(horizontal = 14.dp),
            contentPadding = PaddingValues(vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(messages, key = { it.id }) { msg ->
                val isOwn = msg.sender.id == currentUserId
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = if (isOwn) Alignment.End else Alignment.Start,
                ) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = if (isOwn) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                        border = if (isOwn) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                        modifier = Modifier.widthIn(max = 310.dp),
                    ) {
                        Column(Modifier.padding(12.dp)) {
                            Text(
                                "${msg.sender.avatarEmoji} ${msg.sender.displayName}" +
                                    if (msg.burnAfterSec > 0) " · 🔥 ${msg.burnAfterSec}с" else "",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = if (isOwn) Color.White.copy(alpha = 0.85f) else MaterialTheme.colorScheme.primary,
                            )
                            msg.voice?.let { voice ->
                                Spacer(Modifier.height(6.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    if (!voice.audioDataUrl.isNullOrBlank()) {
                                        FilledIconButton(
                                            onClick = { onPlayVoice(voice.audioDataUrl) },
                                            modifier = Modifier.size(34.dp),
                                        ) {
                                            Icon(Icons.Default.PlayArrow, contentDescription = "Слушать", modifier = Modifier.size(18.dp))
                                        }
                                        Spacer(Modifier.width(8.dp))
                                    }
                                    Row(
                                        modifier = Modifier.weight(1f).height(24.dp),
                                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        voice.waveform.take(16).forEach { bar ->
                                            val frac = (bar.coerceIn(15, 100) / 100f)
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .fillMaxHeight(frac)
                                                    .clip(RoundedCornerShape(2.dp))
                                                    .background(
                                                        if (isOwn) Color.White.copy(alpha = 0.8f)
                                                        else MaterialTheme.colorScheme.primary.copy(alpha = 0.7f),
                                                    ),
                                            )
                                        }
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        "${voice.durationSec}с · ${voice.effect}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (isOwn) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                            if (msg.content.isNotBlank()) {
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    msg.content,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = if (isOwn) Color.White else MaterialTheme.colorScheme.onSurface,
                                )
                            }
                        }
                    }
                }
            }
        }

        if (showFxBar) {
            Surface(
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            ) {
                LazyRow(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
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
                            shape = RoundedCornerShape(10.dp),
                            colors = if (isRecording) {
                                ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                            } else {
                                ButtonDefaults.buttonColors()
                            },
                        ) {
                            Text(if (isRecording) "Стоп и отправить" else "Запись Rust FX")
                        }
                    }
                }
            }
        }

        Surface(
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp),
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
                        tint = if (burnAfterSec > 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = { showFxBar = !showFxBar }) {
                    Icon(
                        Icons.Default.GraphicEq,
                        contentDescription = "Rust Voice FX",
                        tint = if (showFxBar || isRecording) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                OutlinedTextField(
                    value = input,
                    onValueChange = { input = it },
                    placeholder = {
                        Text(if (burnAfterSec > 0) "Сгорит через ${burnAfterSec}с..." else "Сообщение...")
                    },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(14.dp),
                    singleLine = true,
                )
                Spacer(Modifier.width(6.dp))
                FilledIconButton(
                    onClick = {
                        if (input.isNotBlank()) {
                            onSendText(input.trim(), burnAfterSec)
                            input = ""
                        }
                    },
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Отправить")
                }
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
        modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            ItdSurfaceCard(Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("Открытый Портал", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "Вход в любую комнату в один клик — без инвайтов и подписок.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Spacer(Modifier.width(10.dp))
                    Button(
                        onClick = { showCreate = !showCreate },
                        shape = RoundedCornerShape(11.dp),
                    ) {
                        Text(if (showCreate) "Скрыть" else "+ Комната")
                    }
                }
            }
        }
        if (showCreate) {
            item {
                ItdSurfaceCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = roomTitle,
                            onValueChange = { roomTitle = it },
                            label = { Text("Название комнаты") },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = roomDesc,
                            onValueChange = { roomDesc = it },
                            label = { Text("Описание") },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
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
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text("Создать в Портале")
                        }
                    }
                }
            }
        }
        items(rooms, key = { it.id }) { room ->
            ItdSurfaceCard(
                modifier = Modifier.fillMaxWidth(),
                onClick = { onEnterRoom(room) },
            ) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(MaterialTheme.colorScheme.surfaceVariant),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(room.avatarEmoji, fontSize = 23.sp)
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(room.title, fontWeight = FontWeight.Bold)
                        Text(
                            "#${room.topicTag} · ${room.membersCount} уч.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        Text(
                            room.description,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                        )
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
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ItdSurfaceCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(58.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(MaterialTheme.colorScheme.surfaceVariant),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(user.avatarEmoji, fontSize = 28.sp)
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(user.displayName, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(
                            "@${user.username} · ${user.email}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            "${user.postsCount} пост. · ${user.followersCount} подп. · ${user.followingCount} подписок",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }

                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Имя") },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = bio,
                    onValueChange = { bio = it },
                    label = { Text("О себе") },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Text("Клан-аватар (бесплатно)", style = MaterialTheme.typography.labelMedium)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(avatars) { a ->
                        FilterChip(selected = emoji == a, onClick = { emoji = a }, label = { Text(a) })
                    }
                }
                Text("Значок профиля", style = MaterialTheme.typography.labelMedium)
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
                    label = { Text("URL Rust-сервера бэкенда") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = { onSaveProfile(name.trim(), bio.trim(), emoji, pin) },
                        shape = RoundedCornerShape(11.dp),
                    ) {
                        Text("Сохранить")
                    }
                    OutlinedButton(
                        onClick = onLogout,
                        shape = RoundedCornerShape(11.dp),
                    ) {
                        Text("Выйти")
                    }
                }
            }
        }
    }
}

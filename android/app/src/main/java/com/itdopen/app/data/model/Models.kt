package com.itdopen.app.data.model

import kotlinx.serialization.Serializable

@Serializable
data class EmailSignInRequest(
    val email: String,
    val password: String,
)

@Serializable
data class EmailRegisterRequest(
    val email: String,
    val password: String,
    val username: String,
    val displayName: String,
    val avatarEmoji: String = "⚡",
)

@Serializable
data class AuthResponse(
    val accessToken: String,
    val user: AuthUserDto,
)

@Serializable
data class AuthUserDto(
    val id: String,
    val email: String,
    val username: String,
    val displayName: String,
    val avatarEmoji: String,
    val pinLabel: String = "",
    val bio: String = "",
    val verified: Boolean = false,
    val followersCount: Int = 0,
    val followingCount: Int = 0,
    val postsCount: Int = 0,
    val createdAt: String = "",
)

@Serializable
data class UserPublicDto(
    val id: String,
    val username: String,
    val displayName: String,
    val avatarEmoji: String,
    val pinLabel: String = "",
    val bio: String = "",
    val verified: Boolean = false,
    val followersCount: Int = 0,
    val followingCount: Int = 0,
    val postsCount: Int = 0,
    val isFollowing: Boolean = false,
    val createdAt: String = "",
)

@Serializable
data class PollOptionDto(
    val id: String,
    val label: String,
    val votes: Int,
)

@Serializable
data class PostPollDto(
    val options: List<PollOptionDto>,
    val totalVotes: Int,
    val votedOptionId: String? = null,
)

@Serializable
data class PostDto(
    val id: String,
    val author: UserPublicDto,
    val content: String,
    val imageUrl: String? = null,
    val likesCount: Int,
    val commentsCount: Int,
    val repostsCount: Int,
    val viewsCount: Int,
    val isLiked: Boolean,
    val isReposted: Boolean,
    val poll: PostPollDto? = null,
    val createdAt: String,
)

@Serializable
data class PostsResponse(val posts: List<PostDto>)

@Serializable
data class CreatePostRequest(
    val content: String,
    val pollOptions: List<String>? = null,
)

@Serializable
data class VoiceNoteDto(
    val durationSec: Int,
    val effect: String,
    val waveform: List<Int>,
    val audioDataUrl: String? = null,
)

@Serializable
data class ChatLastMessageDto(
    val id: String,
    val senderName: String,
    val content: String,
    val isVoice: Boolean,
    val createdAt: String,
)

@Serializable
data class ChatSummaryDto(
    val id: String,
    val kind: String, // "group" | "dm"
    val title: String,
    val avatarEmoji: String,
    val description: String = "",
    val topicTag: String = "общее",
    val membersCount: Int = 1,
    val peerUser: UserPublicDto? = null,
    val lastMessage: ChatLastMessageDto? = null,
    val updatedAt: String,
)

@Serializable
data class ChatsResponse(
    val chats: List<ChatSummaryDto>,
    val onlineUserIds: List<String> = emptyList(),
)

@Serializable
data class ChatSenderDto(
    val id: String,
    val username: String,
    val displayName: String,
    val avatarEmoji: String,
    val pinLabel: String = "",
    val verified: Boolean = false,
)

@Serializable
data class ChatMessageDto(
    val id: String,
    val chatId: String,
    val sender: ChatSenderDto,
    val content: String,
    val voice: VoiceNoteDto? = null,
    val reactions: Map<String, List<String>> = emptyMap(),
    val burnAfterSec: Int = 0,
    val expiresAt: String? = null,
    val createdAt: String,
)

@Serializable
data class MessagesResponse(val messages: List<ChatMessageDto>)

@Serializable
data class SendMessageRequest(
    val content: String,
    val replyToId: String? = null,
    val voice: VoiceNoteDto? = null,
    val burnAfterSec: Int = 0,
)

@Serializable
data class CreateRoomRequest(
    val title: String,
    val description: String,
    val avatarEmoji: String = "🪐",
    val topicTag: String = "портал",
)

@Serializable
data class OpenDmRequest(val peerUserId: String)

@Serializable
data class UpdateProfileRequest(
    val displayName: String,
    val bio: String,
    val avatarEmoji: String,
    val pinLabel: String,
)

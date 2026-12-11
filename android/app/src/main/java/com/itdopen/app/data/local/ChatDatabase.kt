package com.itdopen.app.data.local

import android.content.Context
import androidx.room.*
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "cached_chats")
data class CachedChatEntity(
    @PrimaryKey val chatId: String,
    val kind: String,
    val title: String,
    val avatarEmoji: String,
    val topicTag: String,
    val lastMessagePreview: String?,
    val updatedAt: String,
)

@Entity(tableName = "cached_messages")
data class CachedMessageEntity(
    @PrimaryKey val messageId: String,
    val chatId: String,
    val senderName: String,
    val senderEmoji: String,
    val content: String,
    val voiceEffect: String?,
    val voiceDurationSec: Int?,
    val burnAfterSec: Int,
    val expiresAt: String?,
    val createdAt: String,
)

@Dao
interface ChatCacheDao {
    @Query("SELECT * FROM cached_chats ORDER BY updatedAt DESC")
    fun observeChats(): Flow<List<CachedChatEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertChats(chats: List<CachedChatEntity>)

    @Query("SELECT * FROM cached_messages WHERE chatId = :chatId ORDER BY createdAt ASC")
    fun observeMessages(chatId: String): Flow<List<CachedMessageEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMessages(messages: List<CachedMessageEntity>)

    @Query("DELETE FROM cached_messages WHERE messageId = :messageId")
    suspend fun deleteExpiredMessage(messageId: String)
}

@Database(
    entities = [CachedChatEntity::class, CachedMessageEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class OpenChatDatabase : RoomDatabase() {
    abstract fun chatDao(): ChatCacheDao
}

class SecureSessionStore(context: Context) {
    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val prefs = EncryptedSharedPreferences.create(
        context,
        "itdopen_auth_prefs",
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    var accessToken: String?
        get() = prefs.getString("access_token", null)
        set(value) = prefs.edit().putString("access_token", value).apply()

    var lastEmail: String?
        get() = prefs.getString("last_email", null)
        set(value) = prefs.edit().putString("last_email", value).apply()

    var serverUrl: String?
        get() = prefs.getString("server_url", null)
        set(value) = prefs.edit().putString("server_url", value).apply()

    fun clear() {
        val savedUrl = serverUrl
        prefs.edit().clear().apply()
        if (!savedUrl.isNullOrBlank()) serverUrl = savedUrl
    }
}

package com.itdopen.app.server

import android.content.Context
import java.io.File

object RustBackend {
    const val LOCAL_PORT: Int = 18742
    const val LOCAL_URL: String = "http://127.0.0.1:$LOCAL_PORT"

    val isAvailable: Boolean = runCatching {
        System.loadLibrary("itd_backend")
        true
    }.getOrDefault(false)

    private external fun startNative(dataDir: String, port: Int): Boolean
    private external fun isRunning(): Boolean

    fun startAsync(context: Context): String? {
        if (!isAvailable) return null
        val dir = File(context.filesDir, "itd-rust-data").apply { mkdirs() }
        val started = runCatching { startNative(dir.absolutePath, LOCAL_PORT) }.getOrDefault(false)
        return if (started) LOCAL_URL else null
    }

    fun awaitReady(timeoutMs: Long = 2000L): Boolean {
        if (!isAvailable) return false
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            if (runCatching { isRunning() }.getOrDefault(false)) return true
            Thread.sleep(25L)
        }
        return runCatching { isRunning() }.getOrDefault(false)
    }
}

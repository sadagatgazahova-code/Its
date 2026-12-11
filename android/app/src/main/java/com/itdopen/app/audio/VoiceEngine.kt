package com.itdopen.app.audio

enum class VoiceEffectPreset(val apiId: String, val labelRu: String) {
    ORIGINAL("original", "Чистый"),
    INTERCOM("intercom", "Рация"),
    ROBOT("robot", "Робот"),
    ECHO("echo", "Эхо"),
    PITCH_UP("pitch_up", "+Питч"),
    PITCH_DOWN("pitch_down", "-Питч"),
}

object VoiceEngine {
    val isNativeReady: Boolean = runCatching {
        System.loadLibrary("itd_backend")
        true
    }.getOrDefault(false)

    external fun ringMod(samples: FloatArray, sampleRate: Int, carrierHz: Float, mix: Float)
    external fun intercom(samples: FloatArray, sampleRate: Int)
    external fun echo(samples: FloatArray, sampleRate: Int, delaySec: Float, decay: Float)
    external fun pitchShift(samples: FloatArray, semitones: Float)
    external fun bitCrush(samples: FloatArray, bits: Int, hold: Int)

    fun applyPreset(samples: FloatArray, sampleRate: Int, preset: VoiceEffectPreset) {
        if (!isNativeReady) return
        when (preset) {
            VoiceEffectPreset.ORIGINAL -> Unit
            VoiceEffectPreset.INTERCOM -> intercom(samples, sampleRate)
            VoiceEffectPreset.ROBOT -> {
                ringMod(samples, sampleRate, carrierHz = 72f, mix = 0.85f)
                bitCrush(samples, bits = 8, hold = 2)
            }
            VoiceEffectPreset.ECHO -> echo(samples, sampleRate, delaySec = 0.24f, decay = 0.45f)
            VoiceEffectPreset.PITCH_UP -> pitchShift(samples, semitones = 4.5f)
            VoiceEffectPreset.PITCH_DOWN -> pitchShift(samples, semitones = -4.5f)
        }
    }
}

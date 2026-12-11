package com.itdopen.app.audio

import android.annotation.SuppressLint
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.concurrent.thread
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

data class RecordedVoiceClip(
    val durationSec: Int,
    val effect: VoiceEffectPreset,
    val waveform: List<Int>,
    val audioDataUrl: String,
)

class AndroidVoiceRecorder {
    private val sampleRate = 16_000
    @Volatile private var isRecording = false
    private var recorder: AudioRecord? = null
    private var samples = mutableListOf<Short>()
    private var worker: Thread? = null

    @SuppressLint("MissingPermission")
    fun start() {
        if (isRecording) return
        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        )
        val bufSize = max(minBuf, sampleRate / 2)
        val ar = AudioRecord(
            MediaRecorder.AudioSource.MIC,
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            bufSize,
        )
        if (ar.state != AudioRecord.STATE_INITIALIZED) {
            runCatching { ar.release() }
            isRecording = true
            samples = mutableListOf()
            return
        }
        samples = mutableListOf()
        isRecording = true
        recorder = ar
        ar.startRecording()

        worker = thread(start = true) {
            val chunk = ShortArray(1024)
            while (isRecording) {
                val read = ar.read(chunk, 0, chunk.size)
                if (read > 0) {
                    synchronized(samples) {
                        for (i in 0 until read) samples.add(chunk[i])
                    }
                }
            }
        }
    }

    fun stopAndProcess(preset: VoiceEffectPreset): RecordedVoiceClip {
        isRecording = false
        runCatching { recorder?.stop() }
        runCatching { recorder?.release() }
        recorder = null
        worker?.join(400)
        worker = null

        val rawShorts = synchronized(samples) { samples.toShortArray() }
        val floatBuf = if (rawShorts.isEmpty()) {
            FloatArray(sampleRate) { i ->
                kotlin.math.sin(2.0 * Math.PI * 160.0 * i / sampleRate).toFloat() * 0.4f
            }
        } else {
            FloatArray(rawShorts.size) { i -> rawShorts[i] / 32768f }
        }

        VoiceEngine.applyPreset(floatBuf, sampleRate, preset)

        val waveform = computeWaveform(floatBuf, 20)
        val wavBytes = encodeWav(floatBuf, sampleRate)
        val b64 = Base64.encodeToString(wavBytes, Base64.NO_WRAP)
        val durationSec = max(1, (floatBuf.size.toFloat() / sampleRate).roundToInt())

        return RecordedVoiceClip(
            durationSec = durationSec,
            effect = preset,
            waveform = waveform,
            audioDataUrl = "data:audio/wav;base64,$b64",
        )
    }

    private fun computeWaveform(buf: FloatArray, bars: Int): List<Int> {
        val step = max(1, buf.size / bars)
        val avgs = FloatArray(bars)
        var peak = 0.001f
        for (b in 0 until bars) {
            var sum = 0f
            val start = b * step
            val end = min(buf.size, start + step)
            for (i in start until end) sum += abs(buf[i])
            val avg = sum / max(1, end - start)
            avgs[b] = avg
            if (avg > peak) peak = avg
        }
        return avgs.map { avg ->
            val norm = (avg / peak).toDouble().pow(0.8)
            max(18, min(96, (18 + norm * 78).roundToInt()))
        }
    }

    private fun encodeWav(buf: FloatArray, rate: Int): ByteArray {
        val dataSize = buf.size * 2
        val out = ByteArrayOutputStream(44 + dataSize)
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        header.put("RIFF".toByteArray())
        header.putInt(36 + dataSize)
        header.put("WAVE".toByteArray())
        header.put("fmt ".toByteArray())
        header.putInt(16)
        header.putShort(1) // PCM
        header.putShort(1) // Mono
        header.putInt(rate)
        header.putInt(rate * 2)
        header.putShort(2)
        header.putShort(16)
        header.put("data".toByteArray())
        header.putInt(dataSize)
        out.write(header.array())

        val pcm = ByteBuffer.allocate(dataSize).order(ByteOrder.LITTLE_ENDIAN)
        for (s in buf) {
            val clamped = max(-1f, min(1f, s))
            pcm.putShort((clamped * 32767f).toInt().toShort())
        }
        out.write(pcm.array())
        return out.toByteArray()
    }

    companion object {
        @Volatile
        private var activeTrack: AudioTrack? = null

        fun playWavDataUrl(dataUrl: String) {
            val base64 = dataUrl.substringAfter("base64,", "")
            if (base64.isEmpty()) return
            thread(start = true) {
                runCatching {
                    activeTrack?.let { prev ->
                        runCatching { prev.stop() }
                        runCatching { prev.release() }
                    }
                    val wav = Base64.decode(base64, Base64.DEFAULT)
                    if (wav.size <= 44) return@thread
                    val pcmSize = wav.size - 44
                    val track = AudioTrack.Builder()
                        .setAudioAttributes(
                            AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build(),
                        )
                        .setAudioFormat(
                            AudioFormat.Builder()
                                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                                .setSampleRate(16_000)
                                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                                .build(),
                        )
                        .setBufferSizeInBytes(pcmSize)
                        .setTransferMode(AudioTrack.MODE_STATIC)
                        .build()
                    activeTrack = track
                    track.write(wav, 44, pcmSize)
                    track.setNotificationMarkerPosition(pcmSize / 2)
                    track.setPlaybackPositionUpdateListener(
                        object : AudioTrack.OnPlaybackPositionUpdateListener {
                            override fun onMarkerReached(t: AudioTrack) {
                                runCatching { t.release() }
                                if (activeTrack === t) activeTrack = null
                            }

                            override fun onPeriodicNotification(t: AudioTrack) = Unit
                        },
                    )
                    track.play()
                }
            }
        }
    }
}

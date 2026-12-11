#include <jni.h>
#include <cmath>
#include <vector>
#include <algorithm>

namespace {
constexpr float kPi = 3.14159265358979323846f;

inline float clampSample(float v) {
    return std::max(-1.0f, std::min(1.0f, v));
}

void processRingMod(float* buf, int len, int sampleRate, float carrierHz, float mix) {
    const float phaseInc = 2.0f * kPi * carrierHz / static_cast<float>(sampleRate);
    float phase = 0.0f;
    for (int i = 0; i < len; ++i) {
        const float mod = std::sin(phase);
        buf[i] = clampSample(buf[i] * (1.0f - mix) + (buf[i] * mod) * mix);
        phase += phaseInc;
        if (phase > 2.0f * kPi) phase -= 2.0f * kPi;
    }
}

void processIntercom(float* buf, int len, int sampleRate) {
    // 1-pole high-pass (~380Hz) + 1-pole low-pass (~2600Hz) + soft radio saturation
    const float dt = 1.0f / static_cast<float>(sampleRate);
    const float rcHp = 1.0f / (2.0f * kPi * 380.0f);
    const float alphaHp = rcHp / (rcHp + dt);
    const float rcLp = 1.0f / (2.0f * kPi * 2600.0f);
    const float alphaLp = dt / (rcLp + dt);

    float prevIn = 0.0f;
    float prevHp = 0.0f;
    float prevLp = 0.0f;
    for (int i = 0; i < len; ++i) {
        const float hp = alphaHp * (prevHp + buf[i] - prevIn);
        prevIn = buf[i];
        prevHp = hp;
        const float lp = prevLp + alphaLp * (hp - prevLp);
        prevLp = lp;
        buf[i] = clampSample(std::tanh(lp * 2.4f) * 0.9f);
    }
}

void processEcho(float* buf, int len, int sampleRate, float delaySec, float decay) {
    const int delaySamples = std::max(1, static_cast<int>(delaySec * static_cast<float>(sampleRate)));
    std::vector<float> out(len);
    for (int i = 0; i < len; ++i) {
        float wet = buf[i];
        if (i >= delaySamples) {
            wet += out[i - delaySamples] * decay;
        }
        out[i] = clampSample(wet);
    }
    std::copy(out.begin(), out.end(), buf);
}

void processPitchShift(float* buf, int len, float semitones) {
    // Simple granular/resampling pitch shift with Hann window crossfade
    const float ratio = std::pow(2.0f, semitones / 12.0f);
    std::vector<float> src(buf, buf + len);
    for (int i = 0; i < len; ++i) {
        const float pos = std::fmod(static_cast<float>(i) * ratio, static_cast<float>(len));
        const int idx = static_cast<int>(pos);
        const float frac = pos - static_cast<float>(idx);
        const int next = std::min(len - 1, idx + 1);
        buf[i] = clampSample(src[idx] * (1.0f - frac) + src[next] * frac);
    }
}

void processBitCrush(float* buf, int len, int bits, int hold) {
    const float levels = std::pow(2.0f, static_cast<float>(std::max(2, std::min(16, bits))));
    const int step = std::max(1, hold);
    float held = 0.0f;
    for (int i = 0; i < len; ++i) {
        if (i % step == 0) {
            held = std::round(buf[i] * levels) / levels;
        }
        buf[i] = clampSample(held);
    }
}
} // namespace

extern "C" {

JNIEXPORT void JNICALL
Java_com_itdopen_app_audio_VoiceEngine_ringMod(
    JNIEnv* env, jobject, jfloatArray samples, jint sampleRate, jfloat carrierHz, jfloat mix
) {
    jsize len = env->GetArrayLength(samples);
    jfloat* data = env->GetFloatArrayElements(samples, nullptr);
    if (!data) return;
    processRingMod(data, len, sampleRate, carrierHz, mix);
    env->ReleaseFloatArrayElements(samples, data, 0);
}

JNIEXPORT void JNICALL
Java_com_itdopen_app_audio_VoiceEngine_intercom(
    JNIEnv* env, jobject, jfloatArray samples, jint sampleRate
) {
    jsize len = env->GetArrayLength(samples);
    jfloat* data = env->GetFloatArrayElements(samples, nullptr);
    if (!data) return;
    processIntercom(data, len, sampleRate);
    env->ReleaseFloatArrayElements(samples, data, 0);
}

JNIEXPORT void JNICALL
Java_com_itdopen_app_audio_VoiceEngine_echo(
    JNIEnv* env, jobject, jfloatArray samples, jint sampleRate, jfloat delaySec, jfloat decay
) {
    jsize len = env->GetArrayLength(samples);
    jfloat* data = env->GetFloatArrayElements(samples, nullptr);
    if (!data) return;
    processEcho(data, len, sampleRate, delaySec, decay);
    env->ReleaseFloatArrayElements(samples, data, 0);
}

JNIEXPORT void JNICALL
Java_com_itdopen_app_audio_VoiceEngine_pitchShift(
    JNIEnv* env, jobject, jfloatArray samples, jfloat semitones
) {
    jsize len = env->GetArrayLength(samples);
    jfloat* data = env->GetFloatArrayElements(samples, nullptr);
    if (!data) return;
    processPitchShift(data, len, semitones);
    env->ReleaseFloatArrayElements(samples, data, 0);
}

JNIEXPORT void JNICALL
Java_com_itdopen_app_audio_VoiceEngine_bitCrush(
    JNIEnv* env, jobject, jfloatArray samples, jint bits, jint hold
) {
    jsize len = env->GetArrayLength(samples);
    jfloat* data = env->GetFloatArrayElements(samples, nullptr);
    if (!data) return;
    processBitCrush(data, len, bits, hold);
    env->ReleaseFloatArrayElements(samples, data, 0);
}

} // extern "C"

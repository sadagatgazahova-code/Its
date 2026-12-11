import type { VoiceEffectId, VoiceNotePayload } from '../shared/types';

function clampSample(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

/**
 * Pure PCM DSP processor mirroring the native C++ NDK VoiceEngine (voice_engine.cpp).
 */
export function applyVoiceDsp(samples: Float32Array, sampleRate: number, effect: VoiceEffectId): Float32Array {
  const out = new Float32Array(samples);
  const len = out.length;

  if (effect === 'original') return out;

  if (effect === 'robot') {
    const carrierHz = 72;
    const phaseInc = (2 * Math.PI * carrierHz) / sampleRate;
    let phase = 0;
    const levels = 256;
    let held = 0;
    for (let i = 0; i < len; i++) {
      const mod = Math.sin(phase);
      const ringed = out[i] * 0.15 + out[i] * mod * 0.85;
      if (i % 2 === 0) held = Math.round(ringed * levels) / levels;
      out[i] = clampSample(held);
      phase += phaseInc;
    }
    return out;
  }

  if (effect === 'intercom') {
    const dt = 1 / sampleRate;
    const rcHp = 1 / (2 * Math.PI * 380);
    const alphaHp = rcHp / (rcHp + dt);
    const rcLp = 1 / (2 * Math.PI * 2600);
    const alphaLp = dt / (rcLp + dt);
    let prevIn = 0;
    let prevHp = 0;
    let prevLp = 0;
    for (let i = 0; i < len; i++) {
      const hp = alphaHp * (prevHp + out[i] - prevIn);
      prevIn = out[i];
      prevHp = hp;
      const lp = prevLp + alphaLp * (hp - prevLp);
      prevLp = lp;
      out[i] = clampSample(Math.tanh(lp * 2.4) * 0.9);
    }
    return out;
  }

  if (effect === 'echo') {
    const delaySamples = Math.max(1, Math.floor(0.24 * sampleRate));
    for (let i = delaySamples; i < len; i++) {
      out[i] = clampSample(out[i] + out[i - delaySamples] * 0.45);
    }
    return out;
  }

  if (effect === 'pitch_up' || effect === 'pitch_down') {
    const semitones = effect === 'pitch_up' ? 4.5 : -4.5;
    const ratio = Math.pow(2, semitones / 12);
    const res = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const pos = (i * ratio) % len;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const next = Math.min(len - 1, idx + 1);
      res[i] = clampSample(out[idx] * (1 - frac) + out[next] * frac);
    }
    return res;
  }

  return out;
}

export function computeWaveformBars(samples: Float32Array, bars = 20): number[] {
  const step = Math.max(1, Math.floor(samples.length / bars));
  const rawAvgs: number[] = [];
  let maxAvg = 0.001;
  for (let b = 0; b < bars; b++) {
    let sum = 0;
    const start = b * step;
    const end = Math.min(samples.length, start + step);
    for (let i = start; i < end; i++) {
      sum += Math.abs(samples[i]);
    }
    const avg = sum / Math.max(1, end - start);
    rawAvgs.push(avg);
    if (avg > maxAvg) maxAvg = avg;
  }
  return rawAvgs.map((avg) => {
    const norm = Math.pow(avg / maxAvg, 0.8);
    return Math.max(18, Math.min(96, Math.round(18 + norm * 78)));
  });
}

export function encodePcmToWavDataUrl(samples: Float32Array, sampleRate: number): string {
  const numBytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + numBytes);
  const view = new DataView(buf);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = clampSample(samples[i]);
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/**
 * Generates a short expressive vocal-formant test phrase when mic is unavailable
 * or user clicks "Синтез-тест" to preview DSP effects immediately.
 */
export function generateSyntheticVoiceClip(effect: VoiceEffectId, durationSec = 2): VoiceNotePayload {
  const sampleRate = 16000;
  const len = sampleRate * durationSec;
  const raw = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const syllable = Math.max(0, Math.sin(2 * Math.PI * 2.5 * t));
    const f0 = 150 + 35 * Math.sin(2 * Math.PI * 1.4 * t);
    const wave =
      0.5 * Math.sin(2 * Math.PI * f0 * t) +
      0.3 * Math.sin(2 * Math.PI * f0 * 2.01 * t) +
      0.15 * Math.sin(2 * Math.PI * f0 * 3.03 * t);
    raw[i] = wave * syllable * 0.6;
  }
  const processed = applyVoiceDsp(raw, sampleRate, effect);
  return {
    durationSec,
    effect,
    waveform: computeWaveformBars(processed, 20),
    audioDataUrl: encodePcmToWavDataUrl(processed, sampleRate),
  };
}

export async function processRecordedBlob(blob: Blob, effect: VoiceEffectId): Promise<VoiceNotePayload> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const arrayBuf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    const channel = decoded.getChannelData(0);
    // Downsample to 16kHz mono for lightweight WAV transmission
    const targetRate = 16000;
    const ratio = decoded.sampleRate / targetRate;
    const outLen = Math.max(1600, Math.floor(channel.length / ratio));
    const mono = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      mono[i] = channel[Math.min(channel.length - 1, Math.floor(i * ratio))];
    }
    const processed = applyVoiceDsp(mono, targetRate, effect);
    return {
      durationSec: Math.max(1, Math.round(outLen / targetRate)),
      effect,
      waveform: computeWaveformBars(processed, 20),
      audioDataUrl: encodePcmToWavDataUrl(processed, targetRate),
    };
  } finally {
    await ctx.close();
  }
}

use std::f32::consts::TAU;

#[inline]
fn clamp_sample(v: f32) -> f32 {
    v.clamp(-1.0, 1.0)
}

pub fn ring_mod(buf: &mut [f32], sample_rate: i32, carrier_hz: f32, mix: f32) {
    let sr = sample_rate.max(1) as f32;
    let phase_inc = TAU * carrier_hz / sr;
    let mut phase = 0.0_f32;
    for sample in buf.iter_mut() {
        let mod_val = phase.sin();
        *sample = clamp_sample(*sample * (1.0 - mix) + (*sample * mod_val) * mix);
        phase += phase_inc;
        if phase > TAU {
            phase -= TAU;
        }
    }
}

pub fn intercom(buf: &mut [f32], sample_rate: i32) {
    let sr = sample_rate.max(1) as f32;
    let dt = 1.0 / sr;
    let rc_hp = 1.0 / (TAU * 380.0);
    let alpha_hp = rc_hp / (rc_hp + dt);
    let rc_lp = 1.0 / (TAU * 2600.0);
    let alpha_lp = dt / (rc_lp + dt);

    let mut prev_in = 0.0_f32;
    let mut prev_hp = 0.0_f32;
    let mut prev_lp = 0.0_f32;

    for sample in buf.iter_mut() {
        let hp = alpha_hp * (prev_hp + *sample - prev_in);
        prev_in = *sample;
        prev_hp = hp;
        let lp = prev_lp + alpha_lp * (hp - prev_lp);
        prev_lp = lp;
        *sample = clamp_sample((lp * 2.4).tanh() * 0.9);
    }
}

pub fn echo(buf: &mut [f32], sample_rate: i32, delay_sec: f32, decay: f32) {
    if buf.is_empty() {
        return;
    }
    let delay_samples = ((delay_sec * sample_rate.max(1) as f32) as usize).max(1);
    let mut out = vec![0.0_f32; buf.len()];
    for i in 0..buf.len() {
        let mut wet = buf[i];
        if i >= delay_samples {
            wet += out[i - delay_samples] * decay;
        }
        out[i] = clamp_sample(wet);
    }
    buf.copy_from_slice(&out);
}

pub fn pitch_shift(buf: &mut [f32], semitones: f32) {
    let len = buf.len();
    if len <= 1 {
        return;
    }
    let ratio = 2.0_f32.powf(semitones / 12.0);
    let src = buf.to_vec();
    let len_f = len as f32;
    for i in 0..len {
        let pos = ((i as f32) * ratio) % len_f;
        let idx = (pos as usize).min(len - 1);
        let frac = pos - (idx as f32);
        let next = (idx + 1).min(len - 1);
        buf[i] = clamp_sample(src[idx] * (1.0 - frac) + src[next] * frac);
    }
}

pub fn bit_crush(buf: &mut [f32], bits: i32, hold: i32) {
    let clamped_bits = bits.clamp(2, 16) as f32;
    let levels = 2.0_f32.powf(clamped_bits);
    let step = hold.max(1) as usize;
    let mut held = 0.0_f32;
    for (i, sample) in buf.iter_mut().enumerate() {
        if i % step == 0 {
            held = (*sample * levels).round() / levels;
        }
        *sample = clamp_sample(held);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn voice_dsp_effects_clamp_and_transform_signal() {
        let orig: Vec<f32> = (0..1600)
            .map(|i| (TAU * 220.0 * (i as f32) / 16000.0).sin() * 0.6)
            .collect();

        let mut a = orig.clone();
        intercom(&mut a, 16000);
        assert!(a.iter().all(|v| (-1.0..=1.0).contains(v)));
        assert_ne!(a, orig);

        let mut b = orig.clone();
        ring_mod(&mut b, 16000, 72.0, 0.85);
        bit_crush(&mut b, 8, 2);
        assert!(b.iter().all(|v| (-1.0..=1.0).contains(v)));
        assert_ne!(b, orig);

        let mut c = orig.clone();
        echo(&mut c, 16000, 0.24, 0.45);
        pitch_shift(&mut c, 4.5);
        assert!(c.iter().all(|v| (-1.0..=1.0).contains(v)));
    }
}

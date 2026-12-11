use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use hmac::{Hmac, Mac};
use scrypt::{scrypt, Params};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;

type HmacSha256 = Hmac<Sha256>;

const SESSION_TTL_SECS: i64 = 7 * 24 * 60 * 60;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionPayload {
    pub sub: String,
    pub email: String,
    pub iat: i64,
    pub exp: i64,
}

pub fn random_bytes<const N: usize>() -> [u8; N] {
    let mut buf = [0u8; N];
    getrandom::getrandom(&mut buf).expect("CSPRNG failure");
    buf
}

pub fn random_hex(bytes_len: usize) -> String {
    let mut buf = vec![0u8; bytes_len];
    getrandom::getrandom(&mut buf).expect("CSPRNG failure");
    hex_encode(&buf)
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

fn hex_decode(raw: &str) -> Option<Vec<u8>> {
    if raw.len() % 2 != 0 {
        return None;
    }
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len() / 2);
    for chunk in bytes.chunks_exact(2) {
        let hi = (chunk[0] as char).to_digit(16)? as u8;
        let lo = (chunk[1] as char).to_digit(16)? as u8;
        out.push((hi << 4) | lo);
    }
    Some(out)
}

pub fn load_session_secret() -> Vec<u8> {
    load_or_create_session_secret(None)
}

pub fn load_or_create_session_secret(db_path: Option<&std::path::Path>) -> Vec<u8> {
    if let Ok(env_secret) = std::env::var("SESSION_SECRET") {
        let trimmed = env_secret.trim();
        if trimmed.len() >= 16 {
            return trimmed.as_bytes().to_vec();
        }
    }
    if let Some(path) = db_path {
        if let Some(dir) = path.parent() {
            let secret_file = dir.join(".session-secret");
            if let Ok(existing) = std::fs::read_to_string(&secret_file) {
                if let Some(decoded) = hex_decode(existing.trim()) {
                    if decoded.len() >= 32 {
                        return decoded;
                    }
                }
            }
            let secret = random_bytes::<32>();
            let _ = std::fs::create_dir_all(dir);
            let _ = std::fs::write(&secret_file, hex_encode(&secret));
            return secret.to_vec();
        }
    }
    random_bytes::<32>().to_vec()
}

pub fn hash_password(password: &str) -> String {
    let salt = random_bytes::<16>();
    let salt_hex = hex_encode(&salt);
    let params = Params::new(14, 8, 1, 64).expect("valid scrypt params");
    let mut derived = [0u8; 64];
    scrypt(password.as_bytes(), salt_hex.as_bytes(), &params, &mut derived)
        .expect("scrypt derivation");
    format!("{}:{}", salt_hex, hex_encode(&derived))
}

pub fn verify_password(password: &str, stored: &str) -> bool {
    let Some((salt_hex, expected_hex)) = stored.split_once(':') else {
        return false;
    };
    let Some(expected) = hex_decode(expected_hex) else {
        return false;
    };
    if expected.len() != 64 {
        return false;
    }
    let params = Params::new(14, 8, 1, 64).expect("valid scrypt params");
    let mut derived = [0u8; 64];
    if scrypt(password.as_bytes(), salt_hex.as_bytes(), &params, &mut derived).is_err() {
        return false;
    }
    bool::from(derived.ct_eq(&expected))
}

pub fn sign_session_token(secret: &[u8], user_id: &str, email: &str) -> String {
    let now = chrono::Utc::now().timestamp();
    let header_b64 = URL_SAFE_NO_PAD.encode(br#"{"alg":"HS256","typ":"JWT"}"#);
    let payload = SessionPayload {
        sub: user_id.to_string(),
        email: email.to_string(),
        iat: now,
        exp: now + SESSION_TTL_SECS,
    };
    let payload_json = serde_json::to_vec(&payload).expect("serialize JWT payload");
    let payload_b64 = URL_SAFE_NO_PAD.encode(payload_json);
    let signing_input = format!("{}.{}", header_b64, payload_b64);

    let mut mac = HmacSha256::new_from_slice(secret).expect("HMAC key");
    mac.update(signing_input.as_bytes());
    let sig_b64 = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());
    format!("{}.{}", signing_input, sig_b64)
}

pub fn verify_session_token(secret: &[u8], token: &str) -> Option<SessionPayload> {
    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return None;
    }
    let signing_input = format!("{}.{}", parts[0], parts[1]);
    let provided_sig = URL_SAFE_NO_PAD.decode(parts[2]).ok()?;

    let mut mac = HmacSha256::new_from_slice(secret).ok()?;
    mac.update(signing_input.as_bytes());
    let expected_sig = mac.finalize().into_bytes();

    if provided_sig.len() != expected_sig.len()
        || !bool::from(provided_sig.as_slice().ct_eq(expected_sig.as_slice()))
    {
        return None;
    }

    let payload_bytes = URL_SAFE_NO_PAD.decode(parts[1]).ok()?;
    let payload: SessionPayload = serde_json::from_slice(&payload_bytes).ok()?;
    if payload.exp < chrono::Utc::now().timestamp() {
        return None;
    }
    Some(payload)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scrypt_hashes_and_verifies() {
        let hash = hash_password("secret123");
        assert!(verify_password("secret123", &hash));
        assert!(!verify_password("wrong", &hash));
    }

    #[test]
    fn jwt_signs_verifies_and_rejects_tamper() {
        let secret = random_bytes::<32>();
        let token = sign_session_token(&secret, "u_1", "test@itd.open");
        let parsed = verify_session_token(&secret, &token).expect("valid token");
        assert_eq!(parsed.sub, "u_1");
        assert_eq!(parsed.email, "test@itd.open");

        let tampered = format!("{}x", &token[..token.len() - 1]);
        assert!(verify_session_token(&secret, &tampered).is_none());
    }

    #[test]
    fn persisted_session_secret_reuses_key_across_calls() {
        let dir = std::env::temp_dir().join(format!("itd_secret_test_{}", random_hex(4)));
        let db = dir.join("itd-open-db.json");
        let s1 = load_or_create_session_secret(Some(&db));
        let s2 = load_or_create_session_secret(Some(&db));
        assert_eq!(s1.len(), 32);
        assert_eq!(s1, s2);
        let _ = std::fs::remove_dir_all(&dir);
    }
}

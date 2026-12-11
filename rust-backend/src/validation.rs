use std::collections::HashSet;

pub const AVAILABLE_AVATAR_EMOJIS: &[&str] = &["⚡", "🎧", "🚀", "🦉", "🦊", "👾", "🔥", "💎", "🪐"];

pub const FREE_PROFILE_PINS: &[&str] = &[
    "Открытый доступ",
    "Звукорежиссёр",
    "Инженер",
    "Фотограф",
    "Ночной эфир",
    "Аудиофил",
];

pub const ALLOWED_REACTION_EMOJIS: &[&str] = &["🔥", "❤️", "👍", "🎧", "⚡", "😂"];

pub fn normalize_email(raw: &str) -> String {
    raw.trim().to_lowercase()
}

pub fn is_valid_email(raw: &str) -> bool {
    let clean = normalize_email(raw);
    if clean.is_empty() || clean.len() > 120 || clean.contains(char::is_whitespace) {
        return false;
    }
    let Some((local, domain)) = clean.split_once('@') else {
        return false;
    };
    if local.is_empty() || domain.contains('@') {
        return false;
    }
    let Some((host, tld)) = domain.rsplit_once('.') else {
        return false;
    };
    !host.is_empty() && tld.len() >= 2
}

pub fn normalize_username(raw: &str) -> String {
    raw.trim().trim_start_matches('@').to_lowercase()
}

pub fn is_valid_username(raw: &str) -> bool {
    let clean = normalize_username(raw);
    let len = clean.chars().count();
    (3..=24).contains(&len) && clean.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

pub fn validate_password(password: &str) -> Option<&'static str> {
    if password.chars().count() < 6 {
        return Some("Пароль должен содержать минимум 6 символов");
    }
    if password.len() > 128 {
        return Some("Пароль слишком длинный");
    }
    None
}

pub fn extract_hashtags(text: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '#' {
            let start = i + 1;
            let mut end = start;
            while end < chars.len() && (chars[end].is_alphanumeric() || chars[end] == '_') {
                end += 1;
            }
            let len = end - start;
            if (2..=32).contains(&len) {
                let tag: String = chars[start..end].iter().collect::<String>().to_lowercase();
                if seen.insert(tag.clone()) {
                    out.push(tag);
                }
            }
            i = end;
        } else {
            i += 1;
        }
    }
    out
}

pub fn is_valid_burn_duration(val: i64) -> bool {
    matches!(val, 0 | 30 | 300 | 3600)
}

pub fn is_safe_media_url(url: Option<&str>) -> bool {
    let Some(raw) = url else {
        return true;
    };
    let clean = raw.trim();
    if clean.is_empty() {
        return true;
    }
    if clean.contains("..") || clean.contains('\\') {
        return false;
    }
    let Some(rest) = clean.strip_prefix("/src/assets/images/") else {
        return false;
    };
    !rest.is_empty() && rest.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validators_enforce_rules() {
        assert!(is_valid_email("User@Example.COM"));
        assert!(!is_valid_email("bad-email"));
        assert!(is_valid_username("@valid_name_1"));
        assert!(!is_valid_username("ab"));
        assert_eq!(validate_password("123456"), None);
        assert!(validate_password("123").is_some());
    }

    #[test]
    fn hashtags_and_media_checks_work() {
        assert_eq!(
            extract_hashtags("Привет #Android и #звук и снова #android"),
            vec!["android".to_string(), "звук".to_string()]
        );
        assert!(is_valid_burn_duration(30));
        assert!(!is_valid_burn_duration(999));
        assert!(is_safe_media_url(None));
        assert!(is_safe_media_url(Some("/src/assets/images/feed_city_dusk.jpg")));
        assert!(!is_safe_media_url(Some("javascript:alert(1)")));
        assert!(!is_safe_media_url(Some("/src/assets/images/../../etc/passwd")));
    }
}

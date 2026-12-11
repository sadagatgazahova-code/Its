use std::path::PathBuf;

fn main() {
    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(3000);
    let data_dir = std::env::var("DATA_DIR")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from);
    let bind_ip = if std::env::var("BIND_LOCALHOST").as_deref() == Ok("1") {
        [127, 0, 0, 1]
    } else {
        [0, 0, 0, 0]
    };
    itd_backend::run_blocking(bind_ip, port, data_dir);
}

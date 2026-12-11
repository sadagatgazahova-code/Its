use std::env;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

fn mime_for(path: &str) -> &'static str {
    if path.ends_with(".html") {
        "text/html; charset=utf-8"
    } else if path.ends_with(".js") || path.ends_with(".mjs") {
        "application/javascript; charset=utf-8"
    } else if path.ends_with(".css") {
        "text/css; charset=utf-8"
    } else if path.ends_with(".json") {
        "application/json; charset=utf-8"
    } else if path.ends_with(".svg") {
        "image/svg+xml"
    } else if path.ends_with(".png") {
        "image/png"
    } else if path.ends_with(".jpg") || path.ends_with(".jpeg") {
        "image/jpeg"
    } else if path.ends_with(".webp") {
        "image/webp"
    } else if path.ends_with(".ico") {
        "image/x-icon"
    } else if path.ends_with(".woff2") {
        "font/woff2"
    } else {
        "application/octet-stream"
    }
}

fn lang_for(rel: &str) -> &'static str {
    if rel.ends_with(".kt") {
        "kotlin"
    } else if rel.ends_with(".cpp") || rel.ends_with(".h") {
        "cpp"
    } else if rel.ends_with("CMakeLists.txt") {
        "cmake"
    } else if rel.ends_with(".xml") {
        "xml"
    } else {
        "gradle"
    }
}

fn collect_recursive(root: &Path, dir: &Path, skip_android_artifacts: bool, out: &mut Vec<(String, PathBuf)>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if path.is_dir() {
            if skip_android_artifacts && (name_str == "build" || name_str == ".gradle" || name_str == "jniLibs") {
                continue;
            }
            collect_recursive(root, &path, skip_android_artifacts, out);
        } else if path.is_file() {
            if let Ok(rel) = path.strip_prefix(root) {
                let rel_posix = rel
                    .components()
                    .map(|c| c.as_os_str().to_string_lossy().into_owned())
                    .collect::<Vec<_>>()
                    .join("/");
                out.push((rel_posix, fs::canonicalize(&path).unwrap_or(path)));
            }
        }
    }
}

fn main() {
    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let dest = out_dir.join("embedded_assets.rs");
    let mut f = fs::File::create(&dest).unwrap();

    if env::var_os("CARGO_FEATURE_EMBED_WEB").is_none() {
        writeln!(f, "pub static DIST_FILES: &[(&str, &str, &[u8])] = &[];").unwrap();
        writeln!(f, "pub static ANDROID_FILES: &[(&str, &str, &str)] = &[];").unwrap();
        return;
    }

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let repo_root = manifest_dir.parent().unwrap().to_path_buf();
    let dist_dir = repo_root.join("dist");
    let android_dir = repo_root.join("android");

    println!("cargo:rerun-if-changed={}", dist_dir.display());
    println!("cargo:rerun-if-changed={}", android_dir.display());

    let mut dist_files = Vec::new();
    collect_recursive(&dist_dir, &dist_dir, false, &mut dist_files);
    dist_files.sort_by(|a, b| a.0.cmp(&b.0));

    let mut android_files = Vec::new();
    collect_recursive(&android_dir, &android_dir, true, &mut android_files);
    android_files.sort_by(|a, b| a.0.cmp(&b.0));

    writeln!(f, "pub static DIST_FILES: &[(&str, &str, &[u8])] = &[").unwrap();
    for (rel, abs) in &dist_files {
        let abs_str = abs.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\"");
        let mime = mime_for(rel);
        writeln!(
            f,
            "    ({:?}, {:?}, include_bytes!(\"{}\")),",
            rel, mime, abs_str
        )
        .unwrap();
    }
    writeln!(f, "];\n").unwrap();

    writeln!(f, "pub static ANDROID_FILES: &[(&str, &str, &str)] = &[").unwrap();
    for (rel, abs) in &android_files {
        let abs_str = abs.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\"");
        let lang = lang_for(rel);
        writeln!(
            f,
            "    ({:?}, {:?}, include_str!(\"{}\")),",
            rel, lang, abs_str
        )
        .unwrap();
    }
    writeln!(f, "];").unwrap();
}

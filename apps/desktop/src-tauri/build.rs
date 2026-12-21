//! 除 Tauri 默认构建外，把仓库根的 `deploy/`（路线 A 一键部署包）编译进桌面端，
//! 供「应用内一键部署（路线 B）」直接上传 Worker 与静态资源，不依赖运行时文件路径。
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};

fn content_type(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "webp" => "image/webp",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "txt" => "text/plain; charset=utf-8",
        "webmanifest" => "application/manifest+json; charset=utf-8",
        "wasm" => "application/wasm",
        _ => "application/octet-stream",
    }
}

fn collect(dir: &Path, base: &Path, out: &mut Vec<(String, PathBuf, &'static str)>) {
    let mut entries: Vec<_> = fs::read_dir(dir)
        .unwrap_or_else(|e| panic!("读取 {} 失败：{e}；请先在仓库根目录运行 pnpm selfhost:bundle", dir.display()))
        .filter_map(|e| e.ok())
        .collect();
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let path = entry.path();
        println!("cargo:rerun-if-changed={}", path.display());
        if path.is_dir() {
            collect(&path, base, out);
        } else {
            let rel = path.strip_prefix(base).expect("asset under web/").to_string_lossy().replace('\\', "/");
            let ct = content_type(&path);
            out.push((format!("/{rel}"), path, ct));
        }
    }
}

fn main() {
    let manifest_dir = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap());
    let deploy = manifest_dir.join("../../../deploy");
    let worker_js = deploy.join("worker.js");
    let web_dir = deploy.join("web");
    println!("cargo:rerun-if-changed={}", worker_js.display());
    println!("cargo:rerun-if-changed={}", web_dir.display());
    println!("cargo:rerun-if-changed=build.rs");

    if !worker_js.is_file() || !web_dir.is_dir() {
        panic!(
            "缺少 {} 或 {}：请先在仓库根目录运行 pnpm selfhost:bundle 生成 deploy/ 再构建桌面端",
            worker_js.display(),
            web_dir.display()
        );
    }

    let mut assets = Vec::new();
    collect(&web_dir, &web_dir, &mut assets);
    let mut generated = String::new();
    generated.push_str(&format!(
        "pub const WORKER_JS: &[u8] = include_bytes!({:?});\n",
        worker_js.to_string_lossy()
    ));
    generated.push_str("pub const WEB_ASSETS: &[(&str, &[u8], &str)] = &[\n");
    for (rel, path, ct) in &assets {
        generated.push_str(&format!(
            "    ({:?}, include_bytes!({:?}), {:?}),\n",
            rel,
            path.to_string_lossy(),
            ct
        ));
    }
    generated.push_str("];\n");
    let out_dir = PathBuf::from(std::env::var("OUT_DIR").unwrap());
    let out_path = out_dir.join("embedded_deploy.rs");
    File::create(&out_path).expect("write embedded_deploy.rs").write_all(generated.as_bytes()).expect("write embedded_deploy.rs");

    tauri_build::build()
}

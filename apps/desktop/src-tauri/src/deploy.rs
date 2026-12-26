//! 路线 B：应用内一键部署到用户的 Cloudflare 免费账号（不建 R2，不需要绑定信用卡）。
//! 只使用 D1 + Workers + 静态资源；令牌只在本命令内使用，不落盘。
//!
//! 流程：校验令牌并取账号 → 创建/复用 D1 `note-db` → 上传静态资源（assets-upload-session）
//! → 上传 Worker（D1 / version_metadata / ALLOWED_ORIGINS / 随机 SETUP_TOKEN 绑定）
//! → 开启 `*.workers.dev` → 返回连接信息（由前端预填地址与初始化令牌）。

use std::time::Duration;

use reqwest::{Client, Method};
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

const API: &str = "https://api.cloudflare.com/client/v4";
const SCRIPT_NAME: &str = "note";
const DB_NAME: &str = "note-db";
const COMPAT_DATE: &str = "2026-12-19";

include!(concat!(env!("OUT_DIR"), "/embedded_deploy.rs"));

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DeployResult {
    pub url: String,
    pub setup_token: String,
    pub account_id: String,
    pub database_id: String,
    pub script_name: String,
}

struct CfResp {
    status: u16,
    body: Value,
}

fn cf_error(resp: &CfResp) -> String {
    let msgs: Vec<String> = resp
        .body
        .get("errors")
        .and_then(|e| e.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|e| {
                    let code = e.get("code").and_then(|c| c.as_i64()).unwrap_or(0);
                    let msg = e.get("message").and_then(|m| m.as_str())?;
                    if code != 0 { Some(format!("{msg}（{code}）")) } else { Some(msg.to_string()) }
                })
                .collect()
        })
        .unwrap_or_default();
    if msgs.is_empty() {
        format!("HTTP {}：{}", resp.status, resp.body.to_string().chars().take(200).collect::<String>())
    } else {
        msgs.join("；")
    }
}

fn cf_code(resp: &CfResp) -> i64 {
    resp.body
        .get("errors")
        .and_then(|e| e.as_array())
        .and_then(|arr| arr.first())
        .and_then(|e| e.get("code"))
        .and_then(|c| c.as_i64())
        .unwrap_or(0)
}

fn cf_ok(resp: &CfResp) -> Result<Value, String> {
    if resp.status >= 200 && resp.status < 300 && resp.body.get("success").and_then(|s| s.as_bool()) == Some(true) {
        Ok(resp.body.get("result").cloned().unwrap_or(Value::Null))
    } else {
        Err(cf_error(resp))
    }
}

async fn cf_send(client: &Client, method: Method, url: &str, bearer: &str, body: Option<Value>) -> Result<CfResp, String> {
    let mut req = client.request(method, url).bearer_auth(bearer);
    if let Some(b) = body {
        req = req.json(&b);
    }
    let res = req.send().await.map_err(|e| format!("无法连接 Cloudflare：{e}"))?;
    let status = res.status().as_u16();
    let text = res.text().await.map_err(|e| format!("读取 Cloudflare 响应失败：{e}"))?;
    let body = serde_json::from_str::<Value>(&text).unwrap_or_else(|_| json!({ "raw": text.chars().take(300).collect::<String>() }));
    Ok(CfResp { status, body })
}

async fn cf_json(client: &Client, method: Method, path: &str, bearer: &str, body: Option<Value>) -> Result<Value, String> {
    let resp = cf_send(client, method, &format!("{API}{path}"), bearer, body).await?;
    cf_ok(&resp)
}

fn random_bytes(n: usize) -> Vec<u8> {
    use std::io::Read;
    let mut buf = vec![0u8; n];
    let mut f = std::fs::File::open("/dev/urandom").expect("open /dev/urandom");
    f.read_exact(&mut buf).expect("read /dev/urandom");
    buf
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex_encode(&hasher.finalize())
}

fn base64_encode(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    out
}

/// 资产清单：路径带前导斜杠（Cloudflare assets 约定），值为 sha256 与字节数
fn asset_manifest(assets: &[(&str, &[u8], &str)]) -> Value {
    let mut map = serde_json::Map::new();
    for (path, bytes, _ct) in assets {
        map.insert((*path).to_string(), json!({ "hash": sha256_hex(bytes), "size": bytes.len() }));
    }
    Value::Object(map)
}

struct MultipartPart<'a> {
    name: String,
    filename: Option<String>,
    content_type: String,
    data: &'a [u8],
}

fn multipart_body(boundary: &str, parts: &[MultipartPart<'_>]) -> Vec<u8> {
    let mut out = Vec::new();
    for p in parts {
        out.extend_from_slice(format!("--{boundary}\r\n").as_bytes());
        match &p.filename {
            Some(f) => out.extend_from_slice(format!("Content-Disposition: form-data; name=\"{}\"; filename=\"{}\"\r\n", p.name, f).as_bytes()),
            None => out.extend_from_slice(format!("Content-Disposition: form-data; name=\"{}\"\r\n", p.name).as_bytes()),
        }
        out.extend_from_slice(format!("Content-Type: {}\r\n\r\n", p.content_type).as_bytes());
        out.extend_from_slice(p.data);
        out.extend_from_slice(b"\r\n");
    }
    out.extend_from_slice(format!("--{boundary}--\r\n").as_bytes());
    out
}

fn worker_metadata(database_id: &str, setup_token: &str, asset_jwt: &str) -> Value {
    json!({
        "main_module": "worker.js",
        "compatibility_date": COMPAT_DATE,
        "compatibility_flags": ["nodejs_compat"],
        "bindings": [
            { "type": "d1", "name": "DB", "database_id": database_id },
            { "type": "version_metadata", "name": "CF_VERSION_METADATA" },
            { "type": "plain_text", "name": "ALLOWED_ORIGINS", "text": "" },
            { "type": "secret_text", "name": "SETUP_TOKEN", "text": setup_token }
        ],
        "assets": {
            "jwt": asset_jwt,
            "config": {
                "not_found_handling": "single-page-application",
                "run_worker_first": ["/", "/api/*", "/setup"]
            }
        }
    })
}

fn pick_account_id(accounts: &Value) -> Result<String, String> {
    accounts
        .as_array()
        .and_then(|arr| arr.iter().find_map(|a| a.get("id").and_then(|id| id.as_str())))
        .map(|s| s.to_string())
        .ok_or_else(|| "这个令牌下没有可访问的 Cloudflare 账号（需要 Account Settings:Read 权限，或请用预填权限的链接重新创建令牌）".to_string())
}

fn pick_database_id(databases: &Value) -> Option<String> {
    databases.as_array()?.iter().find_map(|d| {
        if d.get("name").and_then(|n| n.as_str()) == Some(DB_NAME) {
            d.get("uuid").or_else(|| d.get("id")).and_then(|v| v.as_str()).map(|s| s.to_string())
        } else {
            None
        }
    })
}

fn script_url(account_subdomain: &str, script_name: &str) -> String {
    format!("https://{script_name}.{account_subdomain}.workers.dev")
}

async fn upload_assets(client: &Client, account_id: &str, token: &str) -> Result<String, String> {
    let manifest = asset_manifest(WEB_ASSETS);
    let session = cf_json(
        client,
        Method::POST,
        &format!("/accounts/{account_id}/workers/scripts/{SCRIPT_NAME}/assets-upload-session"),
        token,
        Some(json!({ "manifest": manifest })),
    )
    .await?;
    let initial_jwt = session
        .get("jwt")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Cloudflare 没有返回静态资源上传令牌".to_string())?
        .to_string();
    let buckets: Vec<Vec<String>> = session
        .get("buckets")
        .and_then(|b| b.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|bucket| bucket.as_array().map(|b| b.iter().filter_map(|h| h.as_str().map(|s| s.to_string())).collect()))
                .collect()
        })
        .unwrap_or_default();
    let mut completion_jwt = initial_jwt.clone();
    let mut uploaded_any = false;
    for bucket in buckets {
        if bucket.is_empty() {
            continue;
        }
        let mut encoded: Vec<(String, String, String)> = Vec::new();
        for hash in &bucket {
            let (bytes, ct) = WEB_ASSETS
                .iter()
                .find(|(_, b, _)| &sha256_hex(b) == hash)
                .map(|(_, b, ct)| (*b, *ct))
                .ok_or_else(|| format!("云端要求上传一个本地不存在的资源：{hash}"))?;
            encoded.push((hash.clone(), base64_encode(bytes), ct.to_string()));
        }
        let parts: Vec<MultipartPart<'_>> = encoded
            .iter()
            .map(|(hash, b64, ct)| MultipartPart {
                name: hash.clone(),
                filename: Some(hash.clone()),
                content_type: ct.clone(),
                data: b64.as_bytes(),
            })
            .collect();
        let boundary = format!("----note{}", hex_encode(&random_bytes(12)));
        let body = multipart_body(&boundary, &parts);
        let url = format!("{API}/accounts/{account_id}/workers/assets/upload?base64=true");
        let res = client
            .post(&url)
            .bearer_auth(&initial_jwt)
            .header("content-type", format!("multipart/form-data; boundary={boundary}"))
            .body(body)
            .send()
            .await
            .map_err(|e| format!("上传静态资源失败：{e}"))?;
        let status = res.status().as_u16();
        let text = res.text().await.unwrap_or_default();
        let parsed = serde_json::from_str::<Value>(&text).unwrap_or_else(|_| json!({ "raw": text.chars().take(200).collect::<String>() }));
        let resp = CfResp { status, body: parsed };
        let result = cf_ok(&resp).map_err(|e| format!("上传静态资源失败：{e}"))?;
        if let Some(jwt) = result.get("jwt").and_then(|v| v.as_str()) {
            completion_jwt = jwt.to_string();
        }
        uploaded_any = true;
    }
    if !uploaded_any {
        completion_jwt = initial_jwt;
    }
    Ok(completion_jwt)
}

async fn upload_worker(client: &Client, account_id: &str, token: &str, database_id: &str, setup_token: &str, asset_jwt: &str) -> Result<(), String> {
    let metadata = worker_metadata(database_id, setup_token, asset_jwt).to_string();
    let boundary = format!("----note{}", hex_encode(&random_bytes(12)));
    let parts = vec![
        MultipartPart { name: "metadata".into(), filename: None, content_type: "application/json".into(), data: metadata.as_bytes() },
        MultipartPart {
            name: "worker.js".into(),
            filename: Some("worker.js".into()),
            content_type: "application/javascript+module".into(),
            data: WORKER_JS,
        },
    ];
    let body = multipart_body(&boundary, &parts);
    let url = format!("{API}/accounts/{account_id}/workers/scripts/{SCRIPT_NAME}");
    let res = client
        .put(&url)
        .bearer_auth(token)
        .header("content-type", format!("multipart/form-data; boundary={boundary}"))
        .body(body)
        .send()
        .await
        .map_err(|e| format!("上传 Worker 失败：{e}"))?;
    let status = res.status().as_u16();
    let text = res.text().await.unwrap_or_default();
    let parsed = serde_json::from_str::<Value>(&text).unwrap_or_else(|_| json!({ "raw": text.chars().take(300).collect::<String>() }));
    let resp = CfResp { status, body: parsed };
    cf_ok(&resp).map_err(|e| format!("上传 Worker 失败：{e}"))?;
    Ok(())
}

async fn ensure_workers_dev(client: &Client, account_id: &str, token: &str) -> Result<String, String> {
    let sub_resp = cf_send(client, Method::GET, &format!("{API}/accounts/{account_id}/workers/subdomain"), token, None).await?;
    let account_subdomain = if sub_resp.status >= 200 && sub_resp.status < 300 && sub_resp.body.get("success").and_then(|s| s.as_bool()) == Some(true) {
        cf_ok(&sub_resp)?
            .get("subdomain")
            .and_then(|s| s.as_str())
            .map(|s| s.to_string())
            .ok_or_else(|| "Cloudflare 没有返回 workers.dev 子域名".to_string())?
    } else if cf_code(&sub_resp) == 10007 {
        // 账号还没注册 workers.dev 子域名：自动挑一个可用的（note-xxxxxx）
        let mut last_err = String::new();
        let mut registered = None;
        for _ in 0..3 {
            let candidate = format!("note-{}", hex_encode(&random_bytes(3)));
            let put = cf_send(
                client,
                Method::PUT,
                &format!("{API}/accounts/{account_id}/workers/subdomain"),
                token,
                Some(json!({ "subdomain": candidate })),
            )
            .await?;
            match cf_ok(&put) {
                Ok(v) => {
                    registered = v.get("subdomain").and_then(|s| s.as_str()).map(|s| s.to_string()).or(Some(candidate));
                    break;
                }
                Err(e) => last_err = e,
            }
        }
        registered.ok_or_else(|| format!("自动注册 workers.dev 子域名失败：{last_err}。请到 Cloudflare 控制台 Workers 页面手动注册后重试"))?
    } else {
        return Err(format!("读取 workers.dev 子域名失败：{}", cf_error(&sub_resp)));
    };

    let enable = cf_send(
        client,
        Method::POST,
        &format!("{API}/accounts/{account_id}/workers/scripts/{SCRIPT_NAME}/subdomain"),
        token,
        Some(json!({ "enabled": true, "previews_enabled": false })),
    )
    .await;
    match enable {
        Ok(resp) if cf_ok(&resp).is_ok() => {}
        Ok(resp) => {
            if cf_error(&resp).contains("subdomain") {
                return Err(format!("开启 workers.dev 访问失败：{}", cf_error(&resp)));
            }
        }
        Err(e) => return Err(e),
    }
    Ok(account_subdomain)
}

async fn deploy_inner(token: &str) -> Result<DeployResult, String> {
    let token = token.trim();
    if token.is_empty() {
        return Err("请先粘贴 Cloudflare API 令牌".to_string());
    }
    // 与自动更新插件共用 ring 加密提供者；已安装时忽略重复安装。
    // rustls 0.23.48 起把 ring 的 default_provider 标为 deprecated（ring 不支持后量子算法）；
    // 保持 ring 是为了不引入 aws-lc-rs 的 C/CMake 构建依赖，切换加密提供者时删掉本 allow。
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let client = Client::builder()
        .timeout(Duration::from_secs(120))
        .user_agent("note-desktop")
        .build()
        .map_err(|e| format!("初始化网络客户端失败：{e}"))?;

    let accounts = cf_json(&client, Method::GET, "/accounts?per_page=50", token, None).await.map_err(|e| {
        if e.contains("403") || e.contains("10000") || e.contains("Authentication") || e.contains("Unauthorized") {
            format!("令牌校验失败或权限不足：{e}。请用「创建部署令牌」链接重新生成（需要 Workers Scripts:Edit、D1:Edit、Account Settings:Read）。")
        } else {
            e
        }
    })?;
    let account_id = pick_account_id(&accounts)?;

    let dbs = cf_json(&client, Method::GET, &format!("/accounts/{account_id}/d1/database"), token, None).await?;
    let database_id = match pick_database_id(&dbs) {
        Some(id) => id,
        None => {
            let created = cf_json(
                &client,
                Method::POST,
                &format!("/accounts/{account_id}/d1/database"),
                token,
                Some(json!({ "name": DB_NAME })),
            )
            .await
            .map_err(|e| format!("创建 D1 数据库失败：{e}"))?;
            created
                .get("uuid")
                .or_else(|| created.get("id"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .ok_or_else(|| "Cloudflare 创建 D1 后没有返回数据库 ID".to_string())?
        }
    };

    let asset_jwt = upload_assets(&client, &account_id, token).await?;
    let setup_token = format!("note_setup_{}", hex_encode(&random_bytes(24)));
    upload_worker(&client, &account_id, token, &database_id, &setup_token, &asset_jwt).await?;
    let account_subdomain = ensure_workers_dev(&client, &account_id, token).await?;
    let url = script_url(&account_subdomain, SCRIPT_NAME);

    Ok(DeployResult {
        url,
        setup_token,
        account_id,
        database_id,
        script_name: SCRIPT_NAME.to_string(),
    })
}

/// 应用内一键部署：令牌只用于本次调用，不保存、不写日志。
#[tauri::command]
pub async fn cf_deploy(token: String) -> Result<DeployResult, String> {
    deploy_inner(&token).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_matches_standard_vectors() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"hello world"), "aGVsbG8gd29ybGQ=");
    }

    #[test]
    fn sha256_hex_known_value() {
        assert_eq!(sha256_hex(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    #[test]
    fn manifest_paths_lead_with_slash_and_include_size_hash() {
        let m = asset_manifest(&[("/index.html", b"hi", "text/html")]);
        assert_eq!(m["/index.html"]["size"], 2);
        assert_eq!(m["/index.html"]["hash"], sha256_hex(b"hi"));
    }

    #[test]
    fn multipart_body_contains_fields_and_boundary() {
        let parts = vec![
            MultipartPart { name: "metadata".into(), filename: None, content_type: "application/json".into(), data: b"{}" },
            MultipartPart { name: "worker.js".into(), filename: Some("worker.js".into()), content_type: "application/javascript+module".into(), data: b"export default {}" },
        ];
        let body = String::from_utf8(multipart_body("BOUND", &parts)).unwrap();
        assert!(body.starts_with("--BOUND\r\nContent-Disposition: form-data; name=\"metadata\"\r\nContent-Type: application/json\r\n\r\n{}\r\n"));
        assert!(body.contains("name=\"worker.js\"; filename=\"worker.js\"\r\nContent-Type: application/javascript+module\r\n\r\nexport default {}"));
        assert!(body.ends_with("--BOUND--\r\n"));
    }

    #[test]
    fn metadata_uses_d1_database_id_and_setup_token_secret() {
        let m = worker_metadata("db-uuid", "note_setup_abc", "asset-jwt");
        assert_eq!(m["main_module"], "worker.js");
        assert_eq!(m["bindings"][0], json!({ "type": "d1", "name": "DB", "database_id": "db-uuid" }));
        assert_eq!(m["bindings"][1], json!({ "type": "version_metadata", "name": "CF_VERSION_METADATA" }));
        assert_eq!(m["bindings"][3], json!({ "type": "secret_text", "name": "SETUP_TOKEN", "text": "note_setup_abc" }));
        assert_eq!(m["assets"]["config"]["run_worker_first"], json!(["/", "/api/*", "/setup"]));
        assert_eq!(m["assets"]["jwt"], "asset-jwt");
    }

    #[test]
    fn embedded_bundle_has_worker_and_web_index() {
        assert!(!WORKER_JS.is_empty(), "内嵌 worker.js 不能为空");
        assert!(WEB_ASSETS.iter().any(|(p, _, ct)| *p == "/index.html" && ct.starts_with("text/html")));
        assert!(WEB_ASSETS.iter().all(|(p, _, _)| p.starts_with('/')));
    }

    #[test]
    fn picks_account_and_existing_database() {
        let accounts = json!([{ "id": "acc-1", "name": "A" }]);
        assert_eq!(pick_account_id(&accounts).unwrap(), "acc-1");
        assert!(pick_account_id(&json!([])).is_err());
        let dbs = json!([{ "uuid": "db-1", "name": "other" }, { "uuid": "db-2", "name": "note-db" }]);
        assert_eq!(pick_database_id(&dbs).as_deref(), Some("db-2"));
        assert_eq!(pick_database_id(&json!([])), None);
        assert_eq!(script_url("alice", "note"), "https://note.alice.workers.dev");
    }
}

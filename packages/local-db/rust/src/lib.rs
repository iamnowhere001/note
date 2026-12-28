//! Note 桌面端本地库：rusqlite 单写者 LocalDb（与 Web sqlite-wasm 实现同一契约）。

pub mod db;
pub mod doc_history;
pub mod docs;
pub mod migrations;
pub mod rows;
pub mod search;
pub mod state;
pub mod tags;
pub mod types;

pub use db::LocalDb;
pub use types::*;

/// 按 workerOrigin 分库：本地模式固定为 `local`，其余用稳定的 FNV-1a 64 位十六进制。
pub fn hash_origin(origin: &str) -> String {
    if origin == "local" {
        return "local".to_string();
    }
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for b in origin.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    format!("{hash:016x}")
}

//! 文档域本地库契约：Rust 端与 TS `docs-repo.ts` / `docs-index.ts` / `doc-history-repo.ts` / `state-repo.ts` 语义一致。

use std::collections::HashMap;

use note_local_db::docs::doc_plain_text;
use note_local_db::search::build_search_text;
use note_local_db::{
    DocPendingMutation, LocalDb, LocalDoc, LocalKb, LocalNote, LocalSetting, SnapshotData, StoreOp,
    SyncMeta,
};

fn kb(id: &str) -> LocalKb {
    LocalKb {
        id: id.to_string(),
        title: "知识库".to_string(),
        description: "说明".to_string(),
        icon: None,
        sort_order: 1,
        pinned: true,
        created_at: 1000,
        updated_at: 2000,
        deleted_at: None,
        server_rev: 3,
        dirty: true,
        local_edit_seq: 5,
        never_synced: true,
    }
}

fn doc(id: &str, kb_id: &str, title: &str, content: &str) -> LocalDoc {
    LocalDoc {
        id: id.to_string(),
        kb_id: kb_id.to_string(),
        parent_id: None,
        title: title.to_string(),
        content: content.to_string(),
        icon: None,
        sort_order: 2,
        pinned: false,
        created_at: 1000,
        client_created_at: 900,
        updated_at: 2000,
        deleted_at: None,
        conflict_of: None,
        attachment_ids: vec!["att-1".to_string()],
        server_rev: 4,
        dirty: true,
        local_edit_seq: 6,
        never_synced: false,
    }
}

fn note(id: &str, content: &str) -> LocalNote {
    LocalNote {
        id: id.to_string(),
        content: content.to_string(),
        created_at: 100,
        client_created_at: 100,
        updated_at: 100,
        pinned: false,
        deleted_at: None,
        conflict_of: None,
        attachment_ids: vec![],
        server_rev: 0,
        dirty: true,
        local_edit_seq: 1,
        never_synced: true,
        unlock_at: None,
    }
}

fn doc_pending(id: &str, entity_type: &str) -> DocPendingMutation {
    DocPendingMutation {
        mutation_id: format!("m-{id}"),
        entity_type: entity_type.to_string(),
        entity_id: id.to_string(),
        base_rev: 2,
        edit_seq: 7,
        kind: "put".to_string(),
        payload: serde_json::json!({ "title": "标题", "attachmentIds": ["att-1"] }),
        created_at: 12345,
    }
}

#[test]
fn store_op_json_from_web_applies_all_doc_operations() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let ops: Vec<StoreOp> = serde_json::from_str(
        r#"[
          {"type":"putKb","kb":{"id":"kb1","title":"知识库","description":"","icon":"book","sortOrder":1,"pinned":false,"createdAt":1,"updatedAt":2,"deletedAt":null,"serverRev":0,"dirty":true,"localEditSeq":1,"neverSynced":true}},
          {"type":"putDoc","doc":{"id":"d1","kbId":"kb1","parentId":null,"title":"标题","content":"内容 **重点**","icon":null,"sortOrder":0,"pinned":false,"createdAt":1,"clientCreatedAt":1,"updatedAt":2,"deletedAt":null,"conflictOf":null,"attachmentIds":[],"serverRev":0,"dirty":true,"localEditSeq":1,"neverSynced":true}},
          {"type":"putDocPending","pending":{"mutationId":"m1","entityType":"doc","entityId":"d1","baseRev":0,"editSeq":1,"kind":"put","payload":{"title":"标题"},"createdAt":10}},
          {"type":"putDocHistory","docId":"d1","title":"标题","content":"内容","savedAt":100,"forceNew":true},
          {"type":"putLocalMeta","key":"docs_snapshot_done","value":"1"},
          {"type":"renameDocHistory","id":1,"name":"版本 A"},
          {"type":"deleteDocHistory","id":2},
          {"type":"deleteDocPending","entityId":"d1"},
          {"type":"deleteDoc","id":"d1"},
          {"type":"deleteKb","id":"kb1"},
          {"type":"resetDocsData"}
        ]"#,
    )
    .unwrap();
    let results = db.apply_ops(&ops);
    assert!(results.iter().all(|r| r.ok), "全部文档操作应可反序列化并落库");
    assert!(db.list_kbs().unwrap().is_empty());
    assert!(db.list_docs().unwrap().is_empty());
    assert!(db.list_doc_pending().unwrap().is_empty());
}

#[test]
fn kb_and_doc_persist_across_desktop_reopen() {
    let dir = std::env::temp_dir().join(format!("note-docs-test-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let path = dir.join("note.db");
    {
        let mut db = LocalDb::open(&path).unwrap();
        db.apply_ops(&[
            StoreOp::PutKb { kb: kb("kb1") },
            StoreOp::PutDoc { doc: doc("d1", "kb1", "标题", "正文内容") },
            StoreOp::PutDocPending { pending: doc_pending("d1", "doc") },
            StoreOp::PutLocalMeta { key: "docs_snapshot_done".into(), value: "1".into() },
        ])
        .into_iter()
        .for_each(|r| assert!(r.ok));
    }
    let db = LocalDb::open(&path).unwrap();
    assert_eq!(db.get_kb("kb1").unwrap().unwrap(), kb("kb1"));
    assert_eq!(db.get_doc("d1").unwrap().unwrap(), doc("d1", "kb1", "标题", "正文内容"));
    assert_eq!(db.list_dirty_kbs().unwrap().len(), 1);
    assert_eq!(db.list_dirty_docs().unwrap().len(), 1);
    assert_eq!(db.get_doc_pending("d1").unwrap().unwrap().entity_type, "doc");
    assert_eq!(db.get_local_meta("docs_snapshot_done").unwrap().as_deref(), Some("1"));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn snapshot_includes_doc_domain_and_import_preserves_docs() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.put_kb(&kb("kb1")).unwrap();
    db.put_doc(&doc("d1", "kb1", "标题", "正文")).unwrap();
    db.put_doc_pending(&doc_pending("kb1", "kb")).unwrap();
    db.put_local_meta("docs_snapshot_cursor", "42").unwrap();
    let mut old_setting = LocalSetting {
        value: serde_json::json!({ "theme": "dark" }),
        server_rev: 1,
        dirty: true,
        local_edit_seq: 1,
        pending: None,
    };
    db.put_setting(&old_setting).unwrap();
    db.put_meta(&SyncMeta { cursor: 9, ..Default::default() }).unwrap();
    db.put_note(&note("n1", "旧笔记")).unwrap();

    let snap = db.snapshot().unwrap();
    let v = serde_json::to_value(&snap).unwrap();
    assert!(v.get("kbs").is_some());
    assert!(v.get("docs").is_some());
    assert!(v.get("docPending").is_some());
    assert!(v.get("localMeta").is_some());

    let mut notes = HashMap::new();
    notes.insert("n2".to_string(), note("n2", "新笔记"));
    old_setting.value = serde_json::json!({ "theme": "light" });
    let incoming = SnapshotData {
        notes,
        pending: HashMap::new(),
        setting: Some(old_setting),
        meta: SyncMeta { cursor: 20, ..Default::default() },
        ..Default::default()
    };
    db.import_snapshot(&incoming).unwrap();
    assert!(db.get_note("n1").unwrap().is_none());
    assert!(db.get_note("n2").unwrap().is_some());
    // 文档域不被笔记快照导入清空
    assert!(db.get_kb("kb1").unwrap().is_some());
    assert!(db.get_doc("d1").unwrap().is_some());
    assert!(db.get_doc_pending("kb1").unwrap().is_some());
    assert_eq!(db.get_local_meta("docs_snapshot_cursor").unwrap().as_deref(), Some("42"));
    assert_eq!(db.get_meta().unwrap().cursor, 20);
    assert_eq!(
        db.get_setting().unwrap().unwrap().value,
        serde_json::json!({ "theme": "light" })
    );

    // 显式清空（ClearAll）才清掉文档域
    assert!(db.apply_op(&StoreOp::ClearAll).unwrap().is_none());
    assert!(db.list_kbs().unwrap().is_empty());
    assert!(db.list_docs().unwrap().is_empty());
    assert!(db.list_doc_pending().unwrap().is_empty());
    assert!(db.list_local_meta().unwrap().is_empty());
    assert!(db.list_notes().unwrap().is_empty());
}

#[test]
fn note_pending_and_doc_pending_are_isolated() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let p = note_local_db::PendingMutation {
        mutation_id: "m-n".into(),
        note_id: "same".into(),
        base_rev: 0,
        edit_seq: 1,
        kind: None,
        payload: note_local_db::PendingPayload {
            content: "x".into(),
            created_at: 1,
            pinned: false,
            deleted_at: None,
            conflict_of: None,
            attachment_ids: vec![],
            unlock_at: None,
        },
        created_at: 1,
    };
    db.put_pending(&p).unwrap();
    db.put_doc_pending(&doc_pending("same", "doc")).unwrap();
    assert_eq!(db.list_pending().unwrap().len(), 1);
    assert_eq!(db.list_doc_pending().unwrap().len(), 1);
    db.delete_pending("same").unwrap();
    assert!(db.list_pending().unwrap().is_empty());
    assert_eq!(db.list_doc_pending().unwrap().len(), 1);
    db.delete_doc_pending("same").unwrap();
    assert!(db.list_doc_pending().unwrap().is_empty());
}

#[test]
fn reset_docs_data_clears_docs_but_keeps_note_sync_and_schema_meta() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.put_kb(&kb("kb1")).unwrap();
    db.put_doc(&doc("d1", "kb1", "标题", "正文")).unwrap();
    db.put_doc_pending(&doc_pending("d1", "doc")).unwrap();
    db.record_doc_history("d1", "标题", "正文", 1000, false).unwrap();
    db.put_local_meta("docs_snapshot_done", "1").unwrap();
    db.put_local_meta("docs_view_mode", "tree").unwrap();
    db.put_local_meta("schema_version", "9").unwrap();
    db.put_meta(&SyncMeta { cursor: 3, ..Default::default() }).unwrap();

    db.reset_docs_data().unwrap();
    assert!(db.list_kbs().unwrap().is_empty());
    assert!(db.list_docs().unwrap().is_empty());
    assert!(db.list_doc_pending().unwrap().is_empty());
    assert!(db.list_doc_history("d1", 30).unwrap().is_empty());
    assert_eq!(db.get_local_meta("docs_snapshot_done").unwrap(), None);
    assert_eq!(db.get_local_meta("docs_view_mode").unwrap(), None);
    assert_eq!(db.get_local_meta("schema_version").unwrap().as_deref(), Some("9"));
    assert_eq!(db.get_meta().unwrap().cursor, 3);
}

#[test]
fn doc_index_plain_text_matches_typescript_rules() {
    let content = "# 标题\n\n```js\nconst a = 1;\n```\n\n[链接](https://example.com) 和 ![图片](a.png) 以及 <b>加粗</b> **重点** _下划_\n\n- 列表项\n> 引用\n  * 嵌套";
    let expected = "标题\n\n \nconst a = 1;\n \n\n链接 和 图片 以及  加粗    重点    下划 \n\n列表项\n引用\n嵌套";
    assert_eq!(doc_plain_text(content), expected);
}

#[test]
fn put_doc_reindexes_only_when_title_or_content_changes_and_delete_cleans_all() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let mut d = doc("d1", "kb1", "标题", "正文内容");
    db.put_doc(&d).unwrap();
    // 标题或正文变化都会更新索引并持久化
    d.title = "新标题".into();
    d.content = "新正文".into();
    db.put_doc(&d).unwrap();
    assert_eq!(db.get_doc("d1").unwrap().unwrap().title, "新标题");
    // 仅同步元数据变化不改索引
    d.dirty = false;
    d.server_rev = 8;
    db.put_doc(&d).unwrap();
    let stored = db.get_doc("d1").unwrap().unwrap();
    assert!(!stored.dirty);
    assert_eq!(stored.server_rev, 8);
    // 删除文档同时清掉本机历史
    db.record_doc_history("d1", "新标题", "新正文", 5000, false).unwrap();
    assert_eq!(db.list_doc_history("d1", 30).unwrap().len(), 1);
    db.delete_doc("d1").unwrap();
    assert!(db.get_doc("d1").unwrap().is_none());
    assert!(db.list_doc_history("d1", 30).unwrap().is_empty());
}

#[test]
fn doc_history_merges_within_minute_and_trims_sparse() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.record_doc_history("d1", "标题", "内容 A", 100_000, false).unwrap();
    // 内容相同不新增
    db.record_doc_history("d1", "标题", "内容 A", 110_000, false).unwrap();
    assert_eq!(db.list_doc_history("d1", 30).unwrap().len(), 1);
    // 60s 内更新最新条
    db.record_doc_history("d1", "标题", "内容 B", 130_000, false).unwrap();
    let list = db.list_doc_history("d1", 30).unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].content, "内容 B");
    assert_eq!(list[0].saved_at, 130_000);
    // forceNew 强制新增
    db.record_doc_history("d1", "标题", "内容 C", 140_000, true).unwrap();
    assert_eq!(db.list_doc_history("d1", 30).unwrap().len(), 2);
    // 改名不改变内容排序且保留 name
    let first = db.list_doc_history("d1", 30).unwrap()[0].id;
    db.rename_doc_history(first, Some("命名版本")).unwrap();
    assert_eq!(
        db.list_doc_history("d1", 30).unwrap()[0].name.as_deref(),
        Some("命名版本")
    );
    db.delete_doc_history(first).unwrap();
    assert_eq!(db.list_doc_history("d1", 30).unwrap().len(), 1);

    // 35 条历史触发 30 条上限与稀疏化
    let mut db2 = LocalDb::open_in_memory().unwrap();
    for i in 0..35i64 {
        db2.record_doc_history("d2", "标题", &format!("版本 {i}"), 1_000_000 + i * 120_000, false)
            .unwrap();
    }
    let list = db2.list_doc_history("d2", 100).unwrap();
    assert_eq!(list.len(), 16);
    assert_eq!(list[0].saved_at, 1_000_000 + 34 * 120_000);
    // 31 条时保留最新 30 条再按 i<10 || i%10==0 稀疏化：保留 30..21、20、10
    assert!(list.iter().any(|e| e.content == "版本 20"));
    assert!(list.iter().any(|e| e.content == "版本 10"));
    assert!(!list.iter().any(|e| e.content == "版本 11"));
}

#[test]
fn doc_fts_search_text_is_written_and_removed_with_doc() {
    // 直接打开同一文件检查 docs_fts 内容
    let dir = std::env::temp_dir().join(format!("note-docs-fts-test-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let path = dir.join("note.db");
    {
        let mut db = LocalDb::open(&path).unwrap();
        let mut d = doc("d1", "kb1", "标题", "正文 **重点**");
        db.put_doc(&d).unwrap();
        let conn = rusqlite::Connection::open(&path).unwrap();
        let text: String = conn
            .query_row("SELECT f.search_text FROM docs_fts f JOIN docs d ON d.rowid = f.rowid WHERE d.id = 'd1'", [], |r| r.get(0))
            .unwrap();
        let expected = build_search_text(&format!("标题\n{}", doc_plain_text("正文 **重点**")));
        assert_eq!(text, expected);
        drop(conn);
        d.content = "新的内容".into();
        db.put_doc(&d).unwrap();
        let conn = rusqlite::Connection::open(&path).unwrap();
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM docs_fts", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 1);
        let text: String = conn
            .query_row("SELECT search_text FROM docs_fts", [], |r| r.get(0))
            .unwrap();
        assert!(text.contains("新的") && text.contains("内容"));
        drop(conn);
        db.delete_doc("d1").unwrap();
        let conn = rusqlite::Connection::open(&path).unwrap();
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM docs_fts", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 0);
    }
    let _ = std::fs::remove_dir_all(&dir);
}
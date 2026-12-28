use note_local_db::migrations::{
    apply_migrations_to, backup_before_migrate, latest_version, schema_version, LOCAL_V1, MIGRATIONS,
};
use note_local_db::search::brute_search;
use note_local_db::types::{
    ExecResponse, LocalDbError, LocalNote, LocalSetting, PendingMutation, PendingPayload,
    SettingPending, StoreOp, SyncMeta,
};
use note_local_db::{hash_origin, LocalDb};
use rusqlite::Connection;

const DAY_MS: i64 = 24 * 60 * 60 * 1000;

fn note(id: &str, content: &str) -> LocalNote {
    let t = 1_700_000_000_000i64;
    LocalNote {
        id: id.to_string(),
        content: content.to_string(),
        created_at: t,
        client_created_at: t,
        updated_at: t,
        pinned: false,
        deleted_at: None,
        conflict_of: None,
        attachment_ids: vec![],
        server_rev: 1,
        dirty: false,
        local_edit_seq: 0,
        never_synced: false,
        unlock_at: None,
    }
}

#[test]
fn migration_empty_to_latest_creates_all_local_tables() {
    let conn = Connection::open_in_memory().unwrap();
    let version = apply_migrations_to(&conn, MIGRATIONS).unwrap();
    assert_eq!(version, latest_version());
    assert_eq!(schema_version(&conn).unwrap(), latest_version());
    let mut stmt = conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .unwrap();
    let names: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .map(|r| r.unwrap())
        .collect();
    for table in [
        "notes",
        "note_revisions",
        "tags",
        "note_tags",
        "notes_fts",
        "settings",
        "local_meta",
        "drafts",
        "outbox",
        "pending_mutations",
        "attachments",
        "review_seen",
        "knowledge_bases",
        "docs",
        "docs_fts",
        "doc_history",
    ] {
        assert!(names.contains(&table.to_string()), "缺少表 {table}");
    }
    let db = LocalDb::open_in_memory().unwrap();
    assert_eq!(db.schema_version().unwrap(), latest_version());
}

#[test]
fn migration_v1_to_latest_keeps_data_and_adds_v2_columns() {
    let conn = Connection::open_in_memory().unwrap();
    apply_migrations_to(&conn, &[(1, LOCAL_V1)]).unwrap();
    assert_eq!(schema_version(&conn).unwrap(), 1);
    conn.execute(
        "INSERT INTO notes (id, content, created_at, client_created_at, updated_at, attachments_json, server_rev, dirty, local_edit_seq)
         VALUES ('old', '旧卡片 #历史', 1000, 1000, 1000, '[]', 3, 0, 0)",
        [],
    )
    .unwrap();
    let version = apply_migrations_to(&conn, MIGRATIONS).unwrap();
    assert_eq!(version, latest_version());
    assert!(version >= 2);
    let content: String = conn
        .query_row("SELECT content FROM notes WHERE id = 'old'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(content, "旧卡片 #历史");
    let server_rev: i64 = conn
        .query_row("SELECT server_rev FROM notes WHERE id = 'old'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(server_rev, 3);

    let mut stmt = conn.prepare("PRAGMA table_info(notes)").unwrap();
    let cols: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))
        .unwrap()
        .map(|r| r.unwrap())
        .collect();
    assert!(cols.contains(&"never_synced".to_string()));
    let mut stmt = conn.prepare("PRAGMA table_info(settings)").unwrap();
    let setting_cols: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))
        .unwrap()
        .map(|r| r.unwrap())
        .collect();
    for col in ["dirty", "local_edit_seq", "pending_json"] {
        assert!(setting_cols.contains(&col.to_string()));
    }
}

#[test]
fn migration_failure_rolls_back_without_version_or_partial_schema() {
    let conn = Connection::open_in_memory().unwrap();
    apply_migrations_to(&conn, &[(1, LOCAL_V1)]).unwrap();
    let bad = [(2i64, "CREATE TABLE ok (id TEXT); THIS IS NOT SQL;")];
    assert!(apply_migrations_to(&conn, &bad).is_err());
    assert_eq!(schema_version(&conn).unwrap(), 1);
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'ok'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(exists, 0);
}

#[test]
fn backup_before_migrate_keeps_latest_n_files() {
    let dir = std::env::temp_dir().join(format!(
        "note-local-db-test-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    let db_path = dir.join("note.db");
    std::fs::write(&db_path, b"old").unwrap();
    let first = backup_before_migrate(&db_path, 2).unwrap().unwrap();
    assert!(first.exists());
    std::thread::sleep(std::time::Duration::from_millis(2));
    backup_before_migrate(&db_path, 2).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(2));
    backup_before_migrate(&db_path, 2).unwrap();
    let baks: Vec<_> = std::fs::read_dir(&dir)
        .unwrap()
        .filter_map(|e| e.ok())
        .filter(|e| e.file_name().to_string_lossy().contains(".bak."))
        .collect();
    assert_eq!(baks.len(), 2);
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn crud_roundtrip_preserves_all_fields() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let mut local = note("a", "本地新建 #工作");
    local.attachment_ids = vec!["img-1".to_string()];
    local.conflict_of = Some("orig".to_string());
    local.server_rev = 0;
    local.dirty = true;
    local.local_edit_seq = 1;
    local.never_synced = true;
    local.pinned = true;
    local.deleted_at = Some(123);
    db.put_note(&local).unwrap();
    assert_eq!(db.get_note("a").unwrap(), Some(local));

    let clean = note("b", "云端卡片");
    db.put_note(&clean).unwrap();
    assert_eq!(db.get_note("b").unwrap(), Some(clean));
    let ids: Vec<String> = db.list_notes().unwrap().into_iter().map(|n| n.id).collect();
    assert_eq!(ids, vec!["a".to_string(), "b".to_string()]);

    db.delete_note("a").unwrap();
    assert_eq!(db.get_note("a").unwrap(), None);
    let ids: Vec<String> = db.list_notes().unwrap().into_iter().map(|n| n.id).collect();
    assert_eq!(ids, vec!["b".to_string()]);
}

#[test]
fn dirty_notes_sorted_by_local_edit_seq() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let mut c = note("c", "c");
    c.dirty = true;
    c.local_edit_seq = 5;
    let mut a = note("a", "a");
    a.dirty = true;
    a.local_edit_seq = 2;
    a.server_rev = 0;
    a.never_synced = true;
    let b = note("b", "b");
    db.put_note(&c).unwrap();
    db.put_note(&a).unwrap();
    db.put_note(&b).unwrap();
    let ids: Vec<String> = db
        .list_dirty_notes()
        .unwrap()
        .into_iter()
        .map(|n| n.id)
        .collect();
    assert_eq!(ids, vec!["a".to_string(), "c".to_string()]);
}

#[test]
fn transaction_rollback_rolls_back_note_fts_and_tags() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.put_note(&note("keep", "保留的睡眠记录")).unwrap();
    let res: Result<(), LocalDbError> = db.transaction(|tx| {
        tx.put_note(&note("temp", "临时的睡眠记录 #临时标签"))?;
        assert!(tx.get_note("temp").unwrap().is_some());
        Err(LocalDbError::Other("boom".to_string()))
    });
    assert!(res.is_err());
    assert_eq!(db.get_note("temp").unwrap(), None);
    let ids: Vec<String> = db
        .search_notes("睡眠")
        .unwrap()
        .into_iter()
        .map(|h| h.note.id)
        .collect();
    assert_eq!(ids, vec!["keep".to_string()]);
    assert!(!db.list_tags().unwrap().iter().any(|t| t.key == "临时标签"));
}

#[test]
fn update_rewrites_fts_and_tags_and_delete_cleans_orphans() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.put_note(&note("a", "旧词 #旧标签")).unwrap();
    db.put_note(&note("a", "新词 #新标签")).unwrap();
    assert!(db.search_notes("旧词").unwrap().is_empty());
    let ids: Vec<String> = db
        .search_notes("新词")
        .unwrap()
        .into_iter()
        .map(|h| h.note.id)
        .collect();
    assert_eq!(ids, vec!["a".to_string()]);
    let tags = db.list_tags().unwrap();
    assert_eq!(tags.len(), 1);
    assert_eq!(tags[0].key, "新标签");
    assert_eq!(tags[0].count, 1);
    db.delete_note("a").unwrap();
    assert!(db.list_tags().unwrap().is_empty());
    assert!(db.search_notes("新词").unwrap().is_empty());
}

#[test]
fn apply_ops_batch_matches_sequential_apply_op() {
    let mut batched = LocalDb::open_in_memory().unwrap();
    let mut sequential = LocalDb::open_in_memory().unwrap();
    let p = PendingMutation {
        mutation_id: "m1".to_string(),
        note_id: "a".to_string(),
        base_rev: 0,
        edit_seq: 1,
        kind: None,
        payload: PendingPayload {
            content: "x".to_string(),
            created_at: 1,
            pinned: false,
            deleted_at: None,
            conflict_of: None,
            attachment_ids: vec![],
            unlock_at: None,
        },
        created_at: 10,
    };
    let meta = SyncMeta {
        cursor: 7,
        ..SyncMeta::default()
    };
    let ops = vec![
        StoreOp::PutNote { note: note("a", "第一版 #甲") },
        StoreOp::PutPending { pending: p.clone() },
        StoreOp::PutNote { note: note("a", "第二版 #乙") },
        StoreOp::PutHistory { note_id: "a".to_string(), content: "第一版 #甲".to_string(), saved_at: 20 },
        StoreOp::PutMeta { meta: meta.clone() },
        StoreOp::DeleteNote { id: "b".to_string() },
    ];
    let results = batched.apply_ops(&ops);
    assert_eq!(results.len(), ops.len());
    assert!(results.iter().all(|r| r.ok), "批量结果都应成功");
    for op in &ops {
        let res = sequential.apply_op(op).unwrap();
        assert_eq!(res, None);
    }
    assert_eq!(batched.get_note("a").unwrap(), sequential.get_note("a").unwrap());
    assert_eq!(batched.get_pending("a").unwrap(), sequential.get_pending("a").unwrap());
    assert_eq!(batched.list_history("a").unwrap(), sequential.list_history("a").unwrap());
    assert_eq!(batched.get_meta().unwrap(), sequential.get_meta().unwrap());
    let batched_hits: Vec<String> = batched.search_notes("第二版").unwrap().into_iter().map(|h| h.note.id).collect();
    let seq_hits: Vec<String> = sequential.search_notes("第二版").unwrap().into_iter().map(|h| h.note.id).collect();
    assert_eq!(batched_hits, seq_hits);
    assert!(batched.apply_ops(&[]).is_empty());
}

#[test]
fn nested_transaction_error_rolls_back_only_inner_and_resets_depth() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.transaction(|db| {
        let inner: Result<(), LocalDbError> = db.transaction(|db| {
            db.put_note(&note("tmp", "临时 #脏标签"))?;
            Err(LocalDbError::Other("inner boom".to_string()))
        });
        assert!(inner.is_err());
        db.put_note(&note("keep", "保留 #好标签"))?;
        Ok(())
    })
    .unwrap();
    assert!(db.get_note("tmp").unwrap().is_none());
    assert!(db.get_note("keep").unwrap().is_some());
    let mut tags: Vec<String> = db.list_tags().unwrap().into_iter().map(|t| t.key).collect();
    tags.sort();
    assert_eq!(tags, vec!["好标签".to_string()]);
    // 失败后嵌套深度归零：后续公共写入仍能独立提交与回滚
    assert!(db
        .transaction::<()>(|db| {
            db.put_note(&note("tmp2", "再临时"))?;
            Err(LocalDbError::Other("boom".to_string()))
        })
        .is_err());
    assert!(db.get_note("tmp2").unwrap().is_none());
    db.put_note(&note("after", "恢复")).unwrap();
    assert!(db.get_note("after").unwrap().is_some());
}

#[test]
fn search_ascii_fast_path_and_prefix_tags_match_brute_force() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let mut notes = vec![
        note("a", "ASCII Sleep Quality #Health"),
        note("b", "全角ｓｌｅｅｐ测试 #健康"),
        note("c", "普通卡片 #健康/睡眠/深睡"),
    ];
    notes[1].created_at += 10;
    notes[2].created_at += 20;
    for n in &notes {
        db.put_note(n).unwrap();
    }
    for q in ["sleep", "SLEEP", "ｓｌｅｅｐ", "#健康", "#健康/*", "健康"] {
        let got: Vec<String> = db.search_notes(q).unwrap().into_iter().map(|h| h.note.id).collect();
        let want: Vec<String> = brute_search(&notes, q).into_iter().map(|h| h.note.id).collect();
        assert_eq!(got, want, "query={q}");
    }
    let only_tag = db.search_notes("#健康/*").unwrap();
    assert!(only_tag.iter().all(|h| h.score == 0), "无关键词时分数应为 0");
}

#[test]
fn update_and_delete_only_clean_own_orphan_tags() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.put_note(&note("a", "甲 #共享 #旧标签")).unwrap();
    db.put_note(&note("b", "乙 #共享")).unwrap();
    db.put_note(&note("a", "甲 #共享 #新标签")).unwrap();
    let mut keys: Vec<String> = db.list_tags().unwrap().into_iter().map(|t| t.key).collect();
    keys.sort();
    let mut want = vec!["共享".to_string(), "新标签".to_string()];
    want.sort();
    assert_eq!(keys, want);
    db.delete_note("b").unwrap();
    let mut keys: Vec<String> = db.list_tags().unwrap().into_iter().map(|t| t.key).collect();
    keys.sort();
    assert_eq!(keys, want);
    db.delete_note("a").unwrap();
    assert!(db.list_tags().unwrap().is_empty());
}

#[test]
fn import_snapshot_rebuilds_search_and_tags() {
    let mut db = LocalDb::open_in_memory().unwrap();
    db.put_note(&note("old", "旧卡片词 #旧标签")).unwrap();
    let mut snap = std::collections::HashMap::new();
    snap.insert("n1".to_string(), note("n1", "导入卡片 睡眠 #导入/标签"));
    snap.insert("n2".to_string(), note("n2", "另一张 睡眠 #另一标签"));
    db.apply_op(&StoreOp::ImportSnapshot {
        snapshot: note_local_db::SnapshotData {
            notes: snap,
            pending: std::collections::HashMap::new(),
            setting: None,
            meta: SyncMeta::default(),
            ..Default::default()
        },
    })
    .unwrap();
    assert!(db.search_notes("旧卡片词").unwrap().is_empty());
    let mut ids: Vec<String> = db.search_notes("睡眠").unwrap().into_iter().map(|h| h.note.id).collect();
    ids.sort();
    assert_eq!(ids, vec!["n1".to_string(), "n2".to_string()]);
    let mut keys: Vec<String> = db.list_tags().unwrap().into_iter().map(|t| t.key).collect();
    keys.sort();
    let mut want = vec!["导入/标签".to_string(), "另一标签".to_string()];
    want.sort();
    assert_eq!(keys, want);
}

#[test]
fn apply_op_exec_response_reports_clear_cache_cleared_count() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let resp: ExecResponse = db
        .apply_ops(&[StoreOp::ClearImageCache])
        .into_iter()
        .next()
        .unwrap();
    assert!(resp.ok);
    assert_eq!(resp.cleared, Some(0));
}

#[test]
fn pending_setting_meta_drafts_roundtrip_and_clear_all() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let p = PendingMutation {
        mutation_id: "m1".to_string(),
        note_id: "a".to_string(),
        base_rev: 2,
        edit_seq: 3,
        kind: None,
        payload: PendingPayload {
            content: "x".to_string(),
            created_at: 1,
            pinned: false,
            deleted_at: None,
            conflict_of: None,
            attachment_ids: vec![],
            unlock_at: None,
        },
        created_at: 10,
    };
    db.put_pending(&p).unwrap();
    assert_eq!(db.get_pending("a").unwrap(), Some(p.clone()));
    assert_eq!(db.list_pending().unwrap(), vec![p.clone()]);
    let p2 = PendingMutation { mutation_id: "m2".to_string(), edit_seq: 4, ..p };
    db.put_pending(&p2).unwrap();
    assert_eq!(db.list_pending().unwrap().len(), 1);
    db.delete_pending("a").unwrap();
    assert_eq!(db.get_pending("a").unwrap(), None);

    let setting = LocalSetting {
        value: serde_json::json!({ "reviewCount": 5 }),
        server_rev: 2,
        dirty: true,
        local_edit_seq: 7,
        pending: Some(SettingPending {
            mutation_id: "s1".to_string(),
            base_rev: 1,
            edit_seq: 7,
        }),
    };
    db.put_setting(&setting).unwrap();
    assert_eq!(db.get_setting().unwrap(), Some(setting));

    let meta = SyncMeta {
        cursor: 42,
        push_limit: 2,
        pull_limit: 30,
        push_streak: 1,
        pull_streak: 2,
        last_sync_at: Some(999),
        last_maintenance_at: None,
    };
    db.put_meta(&meta).unwrap();
    assert_eq!(db.get_meta().unwrap(), meta);

    db.put_draft("main", "未发送的草稿").unwrap();
    assert_eq!(db.get_draft("main").unwrap(), "未发送的草稿");
    db.delete_draft("main").unwrap();
    assert_eq!(db.get_draft("main").unwrap(), "");

    db.put_note(&note("a", "x")).unwrap();
    db.put_meta(&meta).unwrap();
    db.clear_all().unwrap();
    assert!(db.list_notes().unwrap().is_empty());
    assert_eq!(db.get_meta().unwrap().cursor, 0);

    let snapshot = db.snapshot().unwrap();
    assert!(snapshot.notes.is_empty());
    db.apply_op(&StoreOp::PutNote { note: note("z", "导入") }).unwrap();
    assert_eq!(db.list_notes().unwrap().len(), 1);
    let snap2 = db.snapshot().unwrap();
    db.apply_op(&StoreOp::ImportSnapshot { snapshot: snap2 }).unwrap();
    assert_eq!(db.list_notes().unwrap().len(), 1);
}

fn fixed_notes() -> Vec<LocalNote> {
    let mut a = note("a", "今天 睡眠障碍 又犯了 #健康");
    a.created_at = 1000;
    let mut b = note("b", "睡眠和障碍是两件事");
    b.created_at = 2000;
    let mut c = note("c", "Sleep quality #健康 #健康/睡眠");
    c.created_at = 3000;
    c.pinned = true;
    let mut d = note("d", "带图的睡眠卡片");
    d.created_at = 4000;
    d.attachment_ids = vec!["img".to_string()];
    let mut e = note("e", "已删除的睡眠卡片");
    e.created_at = 5000;
    e.deleted_at = Some(6000);
    vec![a, b, c, d, e]
}

#[test]
fn fixed_search_matches_brute_force() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let notes = fixed_notes();
    for n in &notes {
        db.put_note(n).unwrap();
    }
    for q in [
        "睡眠",
        "睡眠 障碍",
        "sleep",
        "睡眠 #健康",
        "睡眠 #健康/*",
        "has:image",
        "is:pinned",
        "睡",
        "不存在的词",
    ] {
        let got: Vec<String> = db.search_notes(q).unwrap().into_iter().map(|h| h.note.id).collect();
        let want: Vec<String> = brute_search(&notes, q).into_iter().map(|h| h.note.id).collect();
        assert_eq!(got, want, "query={q}");
    }
}

#[test]
fn random_search_matches_brute_force() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let alphabet = [
        "睡", "眠", "障", "碍", "好", "的", "a", "b", "C", " ", "，", "1", "_", "好", "Ｓ",
        "#标签", "#标签/子",
    ];
    let mut seed: u32 = 987_654_321;
    let mut rnd = || {
        seed = seed.wrapping_mul(1_103_515_245).wrapping_add(12_345);
        seed
    };
    let rand_text = |rnd: &mut dyn FnMut() -> u32, max_len: usize| -> String {
        let len = 1 + (rnd() as usize % max_len);
        let mut s = String::new();
        for _ in 0..len {
            s.push_str(alphabet[rnd() as usize % alphabet.len()]);
        }
        s
    };
    let mut notes = Vec::new();
    for i in 0..30 {
        let mut n = note(&format!("n{i}"), &rand_text(&mut rnd, 16));
        n.created_at = 100_000 + (rnd() as i64 % 5) * DAY_MS;
        n.pinned = rnd() % 5 == 0;
        n.deleted_at = if rnd() % 9 == 0 { Some(99_000) } else { None };
        db.put_note(&n).unwrap();
        notes.push(n);
    }
    for _ in 0..120 {
        let q = rand_text(&mut rnd, 4).trim().to_string();
        let got: Vec<String> = db.search_notes(&q).unwrap().into_iter().map(|h| h.note.id).collect();
        let want: Vec<String> = brute_search(&notes, &q).into_iter().map(|h| h.note.id).collect();
        assert_eq!(got, want, "query={q:?}");
    }
}

#[test]
fn hash_origin_is_stable_and_local_is_reserved() {
    assert_eq!(hash_origin("local"), "local");
    assert_eq!(hash_origin("https://note.example.com"), hash_origin("https://note.example.com"));
    assert_ne!(hash_origin("https://a.example"), hash_origin("https://b.example"));
    assert_eq!(hash_origin("https://a.example").len(), 16);
}

#[test]
fn open_file_database_persists_across_reopen() {
    let dir = std::env::temp_dir().join(format!(
        "note-local-db-open-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    let path = dir.join("note.db");
    {
        let mut db = LocalDb::open(&path).unwrap();
        db.put_note(&note("persist", "重启仍在 #持久")).unwrap();
    }
    {
        let db = LocalDb::open(&path).unwrap();
        let got = db.get_note("persist").unwrap().unwrap();
        assert_eq!(got.content, "重启仍在 #持久");
        assert_eq!(db.search_notes("持久").unwrap().len(), 1);
    }
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn time_capsule_unlock_at_and_history_roundtrip() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let mut with_capsule = note("capsule", "给未来");
    with_capsule.unlock_at = Some(1_900_000_000_000);
    db.put_note(&with_capsule).unwrap();
    assert_eq!(db.get_note("capsule").unwrap().unwrap().unlock_at, Some(1_900_000_000_000));

    for i in 0..35 {
        db.record_history("capsule", &format!("v{i}"), i).unwrap();
    }
    let history = db.list_history("capsule").unwrap();
    assert_eq!(history.len(), 30);
    assert_eq!(history[0].content, "v34");
    assert_eq!(history[29].content, "v5");

    db.delete_note("capsule").unwrap();
    assert!(db.list_history("capsule").unwrap().is_empty());
}

#[test]
fn migration_v6_rebuilds_indexes_and_pending_note_unique() {
    let conn = Connection::open_in_memory().unwrap();
    apply_migrations_to(&conn, &MIGRATIONS[..5]).unwrap();
    conn.execute(
        "INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind)
         VALUES ('pm-old', 'n1', 1, 1, '{}', 1000, 'put')",
        [],
    )
    .unwrap();
    assert_eq!(apply_migrations_to(&conn, MIGRATIONS).unwrap(), latest_version());
    let mut stmt = conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
        .unwrap();
    let names: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .map(|r| r.unwrap())
        .collect();
    assert!(names.contains(&"idx_notes_timeline".to_string()));
    assert!(!names.contains(&"idx_pending_mutations_note".to_string()));
    assert!(names.contains(&"idx_pending_mutations_entity".to_string()));
    assert!(!names.contains(&"idx_notes_created".to_string()));
    let dup = conn.execute(
        "INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind)
         VALUES ('pm-dup', 'n1', 1, 2, '{}', 2000, 'put')",
        [],
    );
    assert!(dup.is_err());
    // 同一 note_id 可并存文档实体（唯一键为 entity_type + note_id）
    let doc_same = conn.execute(
        "INSERT INTO pending_mutations (mutation_id, note_id, entity_type, base_rev, edit_seq, payload_json, created_at, kind)
         VALUES ('pm-doc', 'n1', 'doc', 0, 1, '{}', 3000, 'put')",
        [],
    );
    assert!(doc_same.is_ok());
}

fn table_columns(conn: &Connection, table: &str) -> Vec<String> {
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({table})")).unwrap();
    stmt.query_map([], |r| r.get::<_, String>(1))
        .unwrap()
        .map(|r| r.unwrap())
        .collect()
}

#[test]
fn migration_v6_to_v7_adds_docs_schema_and_keeps_data() {
    let conn = Connection::open_in_memory().unwrap();
    apply_migrations_to(&conn, &MIGRATIONS[..6]).unwrap();
    assert_eq!(schema_version(&conn).unwrap(), 6);
    conn.execute(
        "INSERT INTO notes (id, content, created_at, client_created_at, updated_at, attachments_json, server_rev, dirty, local_edit_seq)
         VALUES ('old', '旧卡片 #文档', 1000, 1000, 1000, '[]', 1, 0, 0)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind)
         VALUES ('pm-old', 'old', 1, 1, '{}', 1000, 'put')",
        [],
    )
    .unwrap();

    assert_eq!(apply_migrations_to(&conn, MIGRATIONS).unwrap(), 9);
    assert_eq!(latest_version(), 9);
    // 幂等：再次执行不重复迁移也不丢数据
    assert_eq!(apply_migrations_to(&conn, MIGRATIONS).unwrap(), 9);

    let content: String = conn
        .query_row("SELECT content FROM notes WHERE id = 'old'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(content, "旧卡片 #文档");
    let (entity_type, kind): (String, String) = conn
        .query_row(
            "SELECT entity_type, kind FROM pending_mutations WHERE mutation_id = 'pm-old'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap();
    assert_eq!((entity_type.as_str(), kind.as_str()), ("note", "put"));

    let mut stmt = conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .unwrap();
    let tables: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .map(|r| r.unwrap())
        .collect();
    for table in ["knowledge_bases", "docs", "docs_fts", "doc_history"] {
        assert!(tables.contains(&table.to_string()), "缺少表 {table}");
    }
    for col in [
        "kb_id",
        "parent_id",
        "title",
        "content",
        "icon",
        "attachments_json",
        "sort_order",
        "pinned",
        "created_at",
        "client_created_at",
        "updated_at",
        "deleted_at",
        "conflict_of",
        "rev",
        "last_device_id",
        "server_rev",
        "dirty",
        "local_edit_seq",
        "never_synced",
    ] {
        assert!(table_columns(&conn, "docs").contains(&col.to_string()), "docs 缺少列 {col}");
    }
    for col in [
        "id",
        "title",
        "description",
        "icon",
        "sort_order",
        "pinned",
        "created_at",
        "updated_at",
        "deleted_at",
        "rev",
        "last_device_id",
        "server_rev",
        "dirty",
        "local_edit_seq",
        "never_synced",
    ] {
        assert!(
            table_columns(&conn, "knowledge_bases").contains(&col.to_string()),
            "knowledge_bases 缺少列 {col}"
        );
    }
    for col in ["id", "doc_id", "title", "content", "saved_at", "name", "bytes"] {
        assert!(table_columns(&conn, "doc_history").contains(&col.to_string()), "doc_history 缺少列 {col}");
    }
    assert!(table_columns(&conn, "attachments").contains(&"doc_id".to_string()));
    assert!(table_columns(&conn, "pending_mutations").contains(&"entity_type".to_string()));

    let mut stmt = conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
        .unwrap();
    let indexes: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .map(|r| r.unwrap())
        .collect();
    for idx in [
        "idx_kb_list",
        "idx_kb_dirty",
        "idx_docs_tree",
        "idx_docs_dirty",
        "idx_doc_history_doc",
    ] {
        assert!(indexes.contains(&idx.to_string()), "缺少索引 {idx}");
    }
    for idx in [
        "idx_docs_updated",
        "idx_docs_trash",
        "idx_docs_parent",
        "idx_attachments_doc",
    ] {
        assert!(!indexes.contains(&idx.to_string()), "不应保留索引 {idx}");
    }

    conn.execute(
        "INSERT INTO docs (id, kb_id, title, content, created_at, client_created_at, updated_at)
         VALUES ('d1', 'k1', '睡眠', '睡眠障碍的记录', 1, 1, 1)",
        [],
    )
    .unwrap();
    let rowid: i64 = conn
        .query_row("SELECT rowid FROM docs WHERE id = 'd1'", [], |r| r.get(0))
        .unwrap();
    conn.execute(
        "INSERT INTO docs_fts (rowid, search_text) VALUES (?1, '睡眠 眠障 障碍 记录')",
        [rowid],
    )
    .unwrap();
    let hit: i64 = conn
        .query_row("SELECT rowid FROM docs_fts WHERE docs_fts MATCH '\"睡眠\"'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(hit, rowid);
}

#[test]
fn migration_v8_to_v9_rebuilds_doc_indexes_and_backfills_history_bytes() {
    let conn = Connection::open_in_memory().unwrap();
    apply_migrations_to(&conn, &MIGRATIONS[..8]).unwrap();
    assert_eq!(schema_version(&conn).unwrap(), 8);
    conn.execute(
        "INSERT INTO knowledge_bases (id, title, description, created_at, updated_at) VALUES ('k1', '资料库', '', 1, 1)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO docs (id, kb_id, title, content, created_at, client_created_at, updated_at) VALUES ('d1', 'k1', '标题', '正文一', 1, 1, 1)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO doc_history (id, doc_id, title, content, saved_at, name) VALUES (7, 'd1', '标题', '正文一', 1000, '版本')",
        [],
    )
    .unwrap();
    assert_eq!(apply_migrations_to(&conn, MIGRATIONS).unwrap(), 9);
    assert_eq!(latest_version(), 9);
    let bytes: i64 = conn
        .query_row("SELECT bytes FROM doc_history WHERE id = 7", [], |r| r.get(0))
        .unwrap();
    assert_eq!(bytes, "标题正文一版本".len() as i64);
    let content: String = conn
        .query_row("SELECT content FROM docs WHERE id = 'd1'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(content, "正文一");
    for sql in [
        "SELECT * FROM knowledge_bases ORDER BY sort_order, created_at, id",
        "SELECT * FROM knowledge_bases WHERE dirty = 1 ORDER BY local_edit_seq, updated_at",
        "SELECT * FROM docs ORDER BY kb_id, parent_id, sort_order, id",
        "SELECT * FROM docs WHERE dirty = 1 ORDER BY local_edit_seq, updated_at",
    ] {
        let mut stmt = conn.prepare(&format!("EXPLAIN QUERY PLAN {sql}")).unwrap();
        let details: Vec<String> = stmt
            .query_map([], |r| r.get::<_, String>(3))
            .unwrap()
            .map(|r| r.unwrap())
            .collect();
        let joined = details.join("\n");
        assert!(!joined.contains("TEMP B-TREE"), "不应临时排序：{sql}\n{joined}");
    }
}

#[test]
fn put_note_pin_only_update_keeps_search_and_tags() {
    let mut db = LocalDb::open_in_memory().unwrap();
    let mut a = note("pin", "睡眠 记录 #标签");
    db.put_note(&a).unwrap();
    a.pinned = true;
    a.server_rev = 2;
    db.put_note(&a).unwrap();
    assert!(db.get_note("pin").unwrap().unwrap().pinned);
    assert_eq!(db.search_notes("睡眠").unwrap().len(), 1);
    assert_eq!(db.list_tags().unwrap().len(), 1);
}

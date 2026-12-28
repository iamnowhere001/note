//! 搜索结果下推 SQL 后仍与暴力匹配逐条一致（标签特殊字符、前缀、图片、置顶、大小写）。

use note_local_db::search::brute_search;
use note_local_db::{LocalDb, LocalNote};

fn note(id: &str, content: &str, pinned: bool, attachments: Vec<&str>, deleted: bool) -> LocalNote {
    LocalNote {
        id: id.to_string(),
        content: content.to_string(),
        created_at: 1_700_000_000_000 + id.len() as i64,
        client_created_at: 1_700_000_000_000,
        updated_at: 1_700_000_000_000,
        pinned,
        deleted_at: if deleted { Some(1) } else { None },
        conflict_of: None,
        attachment_ids: attachments.into_iter().map(|s| s.to_string()).collect(),
        server_rev: 0,
        dirty: true,
        local_edit_seq: 1,
        never_synced: true,
        unlock_at: None,
    }
}

#[test]
fn search_pushdown_matches_brute_for_tag_wildcards_prefix_and_flags() {
    let notes = vec![
        note("a", "学习 #100%完成 正文", false, vec![], false),
        note("b", "别的 #100x完成 正文", false, vec![], false),
        note("c", "项目 #项目/子 #项目/子/深", true, vec!["img-1"], false),
        note("d", "相近 #项目甲", false, vec![], false),
        note("e", "下划 #a_b 与 #axb", false, vec!["img-2"], false),
        note("f", "ABC 睡眠", false, vec![], false),
        note("g", "已删除 #100%完成", false, vec![], true),
    ];
    let mut db = LocalDb::open_in_memory().unwrap();
    for n in &notes {
        db.put_note(n).unwrap();
    }
    for q in [
        "#100%完成",
        "#100x完成",
        "#项目/*",
        "#项目/子/*",
        "#a_b",
        "has:image",
        "is:pinned",
        "#项目/* has:image is:pinned",
        "has:image #a_b",
        "ABC 睡眠",
        "abc 睡眠",
        "睡眠 #项目/*",
        "睡眠 has:image",
    ] {
        let got: Vec<String> = db.search_notes(q).unwrap().into_iter().map(|h| h.note.id).collect();
        let want: Vec<String> = brute_search(&notes, q).into_iter().map(|h| h.note.id).collect();
        assert_eq!(got, want, "查询「{q}」与暴力匹配不一致");
    }
    assert_eq!(
        db.search_notes("#100%完成").unwrap().into_iter().map(|h| h.note.id).collect::<Vec<_>>(),
        vec!["a".to_string()]
    );
    assert_eq!(
        db.search_notes("#a_b").unwrap().into_iter().map(|h| h.note.id).collect::<Vec<_>>(),
        vec!["e".to_string()]
    );
    let hits = db.search_notes("abc 睡眠").unwrap();
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].note.id, "f");
    assert_eq!(hits[0].score, 2, "大小写不敏感评分：abc 与 睡眠 各命中 1 次");
}

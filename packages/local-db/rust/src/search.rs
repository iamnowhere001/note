//! 本地搜索：CJK bigram + 精确后过滤（与 `@note/core` / TS `local-db/search.ts` 语义一致）。

use chrono::{DateTime, Local, NaiveDate, TimeZone};
use rusqlite::Connection;
use unicode_general_category::{get_general_category, GeneralCategory};
use unicode_normalization::UnicodeNormalization;
use unicode_script::{Script, UnicodeScript};

use crate::rows::{prefixed_columns, row_to_note};
use crate::tags::{parse_tags, tag_name_key};
use crate::types::{LocalDbError, LocalNote, SearchHit};

const DAY_MS: i64 = 24 * 60 * 60 * 1000;

pub fn normalize_text(s: &str) -> String {
    if s.is_ascii() {
        return s.to_ascii_lowercase();
    }
    s.nfkc().collect::<String>().to_lowercase()
}

fn fold_lower(s: &str) -> String {
    if s.is_ascii() {
        s.to_ascii_lowercase()
    } else {
        s.to_lowercase()
    }
}

fn is_cjk(c: char) -> bool {
    matches!(
        c.script(),
        Script::Han | Script::Hiragana | Script::Katakana | Script::Hangul
    )
}

fn is_word_char(c: char) -> bool {
    matches!(
        get_general_category(c),
        GeneralCategory::UppercaseLetter
            | GeneralCategory::LowercaseLetter
            | GeneralCategory::TitlecaseLetter
            | GeneralCategory::ModifierLetter
            | GeneralCategory::OtherLetter
            | GeneralCategory::DecimalNumber
            | GeneralCategory::LetterNumber
            | GeneralCategory::OtherNumber
            | GeneralCategory::NonspacingMark
            | GeneralCategory::SpacingMark
            | GeneralCategory::EnclosingMark
    )
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RunKind {
    Cjk,
    Word,
}

struct Run {
    kind: RunKind,
    text: String,
}

fn split_runs(normalized: &str) -> Vec<Run> {
    let mut runs: Vec<Run> = Vec::new();
    let mut kind: Option<RunKind> = None;
    let mut buf = String::new();
    let flush = |runs: &mut Vec<Run>, kind: &mut Option<RunKind>, buf: &mut String| {
        if let Some(k) = kind.take() {
            if !buf.is_empty() {
                runs.push(Run { kind: k, text: std::mem::take(buf) });
            }
        }
        buf.clear();
    };
    for ch in normalized.chars() {
        if is_cjk(ch) {
            if kind != Some(RunKind::Cjk) {
                flush(&mut runs, &mut kind, &mut buf);
                kind = Some(RunKind::Cjk);
            }
            buf.push(ch);
        } else if is_word_char(ch) {
            if kind != Some(RunKind::Word) {
                flush(&mut runs, &mut kind, &mut buf);
                kind = Some(RunKind::Word);
            }
            buf.push(ch);
        } else {
            flush(&mut runs, &mut kind, &mut buf);
        }
    }
    flush(&mut runs, &mut kind, &mut buf);
    runs
}

fn ngrams(chars: &[char], n: usize) -> Vec<String> {
    let mut out = Vec::new();
    if chars.len() < n {
        return out;
    }
    for i in 0..=(chars.len() - n) {
        out.push(chars[i..i + n].iter().collect());
    }
    out
}

/// 写入 FTS5 的 search_text：CJK 重叠二元组（单字保留），非 CJK 整词 ≤3 或重叠三元组。
pub fn build_search_text(content: &str) -> String {
    let mut tokens: Vec<String> = Vec::new();
    for run in split_runs(&normalize_text(content)) {
        let chars: Vec<char> = run.text.chars().collect();
        match run.kind {
            RunKind::Word => {
                if chars.len() <= 3 {
                    tokens.push(run.text);
                } else {
                    tokens.extend(ngrams(&chars, 3));
                }
            }
            RunKind::Cjk => {
                if chars.len() == 1 {
                    tokens.push(chars[0].to_string());
                } else {
                    tokens.extend(ngrams(&chars, 2));
                }
            }
        }
    }
    tokens.join(" ")
}

fn quote_fts(token: &str) -> String {
    format!("\"{}\"", token.replace('"', "\"\""))
}

pub struct QueryPlan {
    pub fts: Option<String>,
    pub terms: Vec<String>,
}

pub fn plan_query(query: &str) -> QueryPlan {
    let normalized = normalize_text(query).trim().to_string();
    if normalized.is_empty() {
        return QueryPlan { fts: None, terms: Vec::new() };
    }
    let terms: Vec<String> = normalized.split_whitespace().map(|s| s.to_string()).collect();
    let mut fts_parts: Vec<String> = Vec::new();
    for term in &terms {
        for run in split_runs(term) {
            let chars: Vec<char> = run.text.chars().collect();
            match run.kind {
                RunKind::Word => {
                    if chars.len() < 3 {
                        continue;
                    }
                    for g in ngrams(&chars, 3) {
                        fts_parts.push(quote_fts(&g));
                    }
                }
                RunKind::Cjk => {
                    if chars.len() == 1 {
                        continue;
                    }
                    for g in ngrams(&chars, 2) {
                        fts_parts.push(quote_fts(&g));
                    }
                }
            }
        }
    }
    QueryPlan {
        fts: if fts_parts.is_empty() { None } else { Some(fts_parts.join(" AND ")) },
        terms,
    }
}

pub fn matches_post_filter(normalized_content: &str, terms: &[String]) -> bool {
    terms.iter().all(|t| normalized_content.contains(t))
}

fn parse_date_arg(s: &str) -> Option<i64> {
    let bytes = s.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return None;
    }
    if !bytes
        .iter()
        .enumerate()
        .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
    {
        return None;
    }
    let date = NaiveDate::parse_from_str(s, "%Y-%m-%d").ok()?;
    let naive = date.and_hms_opt(0, 0, 0)?;
    Local.from_local_datetime(&naive).earliest().map(|dt| dt.timestamp_millis())
}

#[derive(Debug, Default)]
pub struct SearchFilters {
    pub terms: Vec<String>,
    pub tag: Option<String>,
    pub has_image: bool,
    pub pinned_only: bool,
    pub after: Option<i64>,
    pub before: Option<i64>,
}

pub fn parse_search_query(query: &str) -> SearchFilters {
    let mut out = SearchFilters::default();
    for tok in query.split_whitespace() {
        if tok.is_empty() {
            continue;
        }
        if tok.starts_with('#') && tok.chars().count() > 1 {
            out.tag = Some(tok.to_string());
        } else if tok == "has:image" {
            out.has_image = true;
        } else if tok == "is:pinned" {
            out.pinned_only = true;
        } else if let Some(rest) = tok.strip_prefix("after:") {
            out.after = parse_date_arg(rest);
        } else if let Some(rest) = tok.strip_prefix("before:") {
            out.before = parse_date_arg(rest);
        } else {
            out.terms.push(tok.to_string());
        }
    }
    out
}

fn start_of_local_day(ts: i64) -> i64 {
    let Some(dt) = DateTime::from_timestamp_millis(ts) else {
        return ts;
    };
    let local = dt.with_timezone(&Local);
    let date = local.date_naive();
    let Some(naive) = date.and_hms_opt(0, 0, 0) else {
        return ts;
    };
    Local
        .from_local_datetime(&naive)
        .earliest()
        .map(|d| d.timestamp_millis())
        .unwrap_or(ts)
}

struct TagFilter {
    key: String,
    child_prefix: Option<String>,
}

fn compile_tag_filter(tag_query: &str) -> TagFilter {
    let raw = tag_name_key(tag_query.trim_start_matches('#'));
    match raw.strip_suffix("/*") {
        Some(key) => TagFilter { key: key.to_string(), child_prefix: Some(format!("{key}/")) },
        None => TagFilter { key: raw, child_prefix: None },
    }
}

fn has_tag(content: &str, filter: &TagFilter) -> bool {
    parse_tags(content).iter().any(|t| {
        if let Some(prefix) = &filter.child_prefix {
            t.key == filter.key || t.key.starts_with(prefix)
        } else {
            t.key == filter.key
        }
    })
}

fn is_empty_filters(f: &SearchFilters) -> bool {
    f.terms.is_empty()
        && f.tag.is_none()
        && !f.has_image
        && !f.pinned_only
        && f.after.is_none()
        && f.before.is_none()
}

fn filter_and_score(
    pool: Vec<LocalNote>,
    f: &SearchFilters,
    plan: &QueryPlan,
    tag_already_filtered: bool,
) -> Vec<SearchHit> {
    let tag_filter = f.tag.as_deref().map(compile_tag_filter);
    let has_terms = !f.terms.is_empty();
    let folded_terms: Vec<String> = f.terms.iter().map(|t| fold_lower(t)).collect();
    let mut hits: Vec<SearchHit> = Vec::new();
    for note in pool {
        if !tag_already_filtered {
            if let Some(tag_filter) = &tag_filter {
                if !has_tag(&note.content, tag_filter) {
                    continue;
                }
            }
        }
        if f.has_image && note.attachment_ids.is_empty() {
            continue;
        }
        if f.pinned_only && !note.pinned {
            continue;
        }
        if let Some(after) = f.after {
            if start_of_local_day(note.created_at) < after {
                continue;
            }
        }
        if let Some(before) = f.before {
            if start_of_local_day(note.created_at) >= before + DAY_MS {
                continue;
            }
        }
        let mut score = 0;
        if has_terms {
            if !matches_post_filter(&normalize_text(&note.content), &plan.terms) {
                continue;
            }
            let folded = fold_lower(&note.content);
            score = score_of_folded(&folded, &folded_terms);
        }
        hits.push(SearchHit { note, score });
    }
    hits.sort_by(|a, b| {
        b.score
            .cmp(&a.score)
            .then_with(|| b.note.created_at.cmp(&a.note.created_at))
            .then_with(|| a.note.id.cmp(&b.note.id))
    });
    hits
}

fn score_of_folded(lower: &str, folded_terms: &[String]) -> i64 {
    if folded_terms.is_empty() {
        return 0;
    }
    folded_terms.iter().map(|t| lower.matches(t.as_str()).count() as i64).sum()
}

/// 把无词项也能下推的过滤条件（删除态 / 标签 / 图片 / 置顶）写进 SQL，
/// 避免先加载整表再逐条 parse_tags。标签前缀用 substr 精确匹配，避免 tag 含 % _ 时 LIKE 误匹配。
fn pushdown_filters(
    f: &SearchFilters,
    start_idx: usize,
    correlated: bool,
) -> (String, Vec<rusqlite::types::Value>) {
    let mut clauses: Vec<String> = vec!["n.deleted_at IS NULL".to_string()];
    let mut params: Vec<rusqlite::types::Value> = Vec::new();
    let mut idx = start_idx;
    if let Some(tag) = f.tag.as_deref() {
        let tf = compile_tag_filter(tag);
        match tf.child_prefix {
            Some(prefix) => {
                let plen = prefix.chars().count() as i64;
                clauses.push(if correlated {
                    format!(
                        "EXISTS (SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id AND (nt.tag_id = ?{idx} OR substr(nt.tag_id, 1, ?{len}) = ?{pidx}))",
                        idx = idx,
                        len = idx + 1,
                        pidx = idx + 2
                    )
                } else {
                    format!(
                        "n.id IN (SELECT note_id FROM note_tags WHERE tag_id = ?{idx} OR substr(tag_id, 1, ?{len}) = ?{pidx})",
                        idx = idx,
                        len = idx + 1,
                        pidx = idx + 2
                    )
                });
                params.push(rusqlite::types::Value::Text(tf.key));
                params.push(rusqlite::types::Value::Integer(plen));
                params.push(rusqlite::types::Value::Text(prefix));
                idx += 3;
            }
            None => {
                clauses.push(if correlated {
                    format!(
                        "EXISTS (SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id AND nt.tag_id = ?{idx})"
                    )
                } else {
                    format!("n.id IN (SELECT note_id FROM note_tags WHERE tag_id = ?{idx})")
                });
                params.push(rusqlite::types::Value::Text(tf.key));
                idx += 1;
            }
        }
    }
    if f.has_image {
        clauses.push("(n.attachments_json <> '[]' AND n.attachments_json <> '')".to_string());
    }
    if f.pinned_only {
        clauses.push("n.pinned = 1".to_string());
    }
    let _ = idx;
    (clauses.join(" AND "), params)
}

fn query_notes(
    conn: &Connection,
    sql: &str,
    params: Vec<rusqlite::types::Value>,
) -> Result<Vec<LocalNote>, LocalDbError> {
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params), row_to_note)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

/// 在本地库执行搜索（FTS 召回 + 精确后过滤；无词项查询下推 SQL 过滤）
pub fn search_notes(conn: &Connection, query: &str) -> Result<Vec<SearchHit>, LocalDbError> {
    let f = parse_search_query(query);
    if is_empty_filters(&f) {
        return Ok(Vec::new());
    }
    let plan = plan_query(&f.terms.join(" "));
    let use_fts = !f.terms.is_empty() && plan.fts.is_some();
    let pool = if use_fts {
        let (clauses, filter_params) = pushdown_filters(&f, 2, true);
        let sql = format!(
            "SELECT {} FROM notes_fts JOIN notes n ON n.rowid = notes_fts.rowid WHERE notes_fts MATCH ?1 AND {}",
            prefixed_columns("n"),
            clauses
        );
        let mut params: Vec<rusqlite::types::Value> = Vec::with_capacity(filter_params.len() + 1);
        params.push(rusqlite::types::Value::Text(plan.fts.clone().unwrap_or_default()));
        params.extend(filter_params);
        query_notes(conn, &sql, params)?
    } else {
        let (clauses, filter_params) = pushdown_filters(&f, 1, false);
        let sql = format!(
            "SELECT {} FROM notes n WHERE {}",
            prefixed_columns("n"),
            clauses
        );
        query_notes(conn, &sql, filter_params)?
    };
    Ok(filter_and_score(pool, &f, &plan, true))
}

/// 暴力匹配（仅测试对拍/回退用）：与 FTS 路径使用同一后处理
pub fn brute_search(notes: &[LocalNote], query: &str) -> Vec<SearchHit> {
    let f = parse_search_query(query);
    if is_empty_filters(&f) {
        return Vec::new();
    }
    let plan = plan_query(&f.terms.join(" "));
    let pool: Vec<LocalNote> = notes.iter().filter(|n| n.deleted_at.is_none()).cloned().collect();
    filter_and_score(pool, &f, &plan, false)
}

/// 供测试验证：确保日期解析按本地午夜（忽略时区细节差异）
pub fn local_date_start(s: &str) -> Option<i64> {
    parse_date_arg(s)
}

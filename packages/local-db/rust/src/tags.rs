//! 标签解析：与 `@note/core` 的 `parseTags` / `uniqueTags` 规则一致（v3.0 §3.3）。

use unicode_general_category::{get_general_category, GeneralCategory};
use unicode_normalization::UnicodeNormalization;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TagRef {
    pub name: String,
    pub key: String,
}

const MAX_LEVELS: usize = 4;
const MAX_CHARS: usize = 32;

pub fn tag_name_key(name: &str) -> String {
    name.nfkc().collect::<String>().to_lowercase()
}

fn is_tag_char(c: char) -> bool {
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
    ) || matches!(c, '_' | '-' | '/')
}

fn is_allowed_before(c: char) -> bool {
    c.is_whitespace()
        || matches!(
            c,
            '(' | '[' | '（' | '【' | '「' | '『' | '《' | '〈' | '{' | '，' | ',' | '。' | '.'
                | '；' | ';' | '：' | ':' | '、' | '！' | '!' | '？' | '?' | '"' | '\'' | '“' | '‘'
        )
}

fn is_url_prefix(token: &str) -> bool {
    let mut chars = token.chars();
    let Some(first) = chars.next() else { return false };
    if !first.is_ascii_alphabetic() {
        return false;
    }
    let Some(pos) = token.find("://") else { return false };
    let scheme = &token[..pos];
    scheme
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '.' | '-'))
        && !token[pos + 3..].chars().any(char::is_whitespace)
}

fn prev_char(chars: &[char], idx: usize) -> Option<char> {
    if idx == 0 {
        None
    } else {
        Some(chars[idx - 1])
    }
}

pub fn parse_tags(content: &str) -> Vec<TagRef> {
    let chars: Vec<char> = content.chars().collect();
    let mut tags = Vec::new();
    let mut i = 0usize;
    while i < chars.len() {
        if chars[i] != '#' {
            i += 1;
            continue;
        }
        let prev_ok = match prev_char(&chars, i) {
            None => true,
            Some(p) => is_allowed_before(p),
        };
        if !prev_ok {
            i += 1;
            continue;
        }
        let mut j = i + 1;
        while j < chars.len() && is_tag_char(chars[j]) {
            j += 1;
        }
        let raw: String = chars[i + 1..j].iter().collect();
        let raw = raw.trim_end_matches(['/', '-']).to_string();
        if raw.is_empty() {
            i += 1;
            continue;
        }
        // 跳过 URL 片段：scheme://...#frag
        let mut start = i;
        while start > 0 {
            let c = chars[start - 1];
            if c.is_whitespace() || c == '（' {
                break;
            }
            start -= 1;
        }
        let token: String = chars[start..i].iter().collect();
        if is_url_prefix(&token) {
            i = j;
            continue;
        }
        let levels: Vec<&str> = raw.split('/').collect();
        let valid = levels.len() <= MAX_LEVELS
            && levels.iter().all(|l| !l.is_empty())
            && raw.chars().count() <= MAX_CHARS;
        if !valid {
            i = if j > i + 1 { j } else { i + 1 };
            continue;
        }
        let key = tag_name_key(&raw);
        let consumed = raw.chars().count();
        tags.push(TagRef { name: raw, key });
        i += 1 + consumed;
    }
    tags
}

/// 去重后的标签（按首次出现顺序，key 去重）
pub fn unique_tags(content: &str) -> Vec<TagRef> {
    let mut seen = Vec::new();
    let mut out = Vec::new();
    for tag in parse_tags(content) {
        if seen.contains(&tag.key) {
            continue;
        }
        seen.push(tag.key.clone());
        out.push(tag);
    }
    out
}

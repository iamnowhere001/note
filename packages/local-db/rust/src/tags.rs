//! 标签解析：与 `@note/core` 的 `parseTags` / `uniqueTags` 规则一致（v3.0 §3.3）。

use unicode_normalization::UnicodeNormalization;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TagRef {
    pub name: String,
    pub key: String,
}

const MAX_LEVELS: usize = 4;
const MAX_CHARS: usize = 32;

pub fn tag_name_key(name: &str) -> String {
    if name.is_ascii() {
        return name.to_ascii_lowercase();
    }
    name.nfkc().collect::<String>().to_lowercase()
}

fn is_tag_char(c: char) -> bool {
    // 空白、控制字符、#、括号、引号与句读标点结束标签；其余字符（字母数字、% · ： 等符号）留在标签内
    if c.is_whitespace() || c.is_control() {
        return false;
    }
    !matches!(
        c,
        '#' | '(' | ')' | '[' | ']' | '{' | '}' | '<' | '>'
            | '（' | '）' | '【' | '】' | '｛' | '｝' | '「' | '」' | '『' | '』' | '《' | '》' | '〈' | '〉'
            | '"' | '\'' | '“' | '”' | '‘' | '’' | '＂' | '＇'
            | ',' | '，' | '。' | '；' | ';' | '！' | '!' | '？' | '?' | '、' | '…' | '—'
    )
}

fn trim_tag_tail(raw: &str) -> &str {
    raw.trim_end_matches(['/', '-', '.', ':', '：', '·', '・'])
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

/// 从 start 开始扫描标签主体，返回结束下标；成对全角括号留在主体内，未闭合的 `（` 及其后内容不计入标签
fn scan_tag_body(chars: &[char], start: usize) -> usize {
    let mut j = start;
    let mut depth = 0usize;
    let mut open_at: Option<usize> = None;
    while j < chars.len() {
        let c = chars[j];
        if c == '（' {
            if depth == 0 {
                open_at = Some(j);
            }
            depth += 1;
            j += 1;
            continue;
        }
        if c == '）' {
            if depth == 0 {
                break;
            }
            depth -= 1;
            if depth == 0 {
                open_at = None;
            }
            j += 1;
            continue;
        }
        if !is_tag_char(c) {
            break;
        }
        j += 1;
    }
    if depth > 0 {
        if let Some(idx) = open_at {
            return idx;
        }
    }
    j
}

pub fn parse_tags(content: &str) -> Vec<TagRef> {
    if !content.contains('#') {
        return Vec::new();
    }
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
        let j = scan_tag_body(&chars, i + 1);
        let raw: String = chars[i + 1..j].iter().collect();
        let raw = trim_tag_tail(&raw).to_string();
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

#[cfg(test)]
mod tests {
    use super::*;

    fn names(content: &str) -> Vec<String> {
        parse_tags(content).into_iter().map(|t| t.name).collect()
    }

    #[test]
    fn keeps_symbols_in_tag_body() {
        assert_eq!(names("#5%的改变"), vec!["5%的改变"]);
        assert_eq!(names("#读书·笔记 和 #项目：复盘"), vec!["读书·笔记", "项目：复盘"]);
    }

    #[test]
    fn stops_at_sentence_punctuation_and_trims_tail() {
        assert_eq!(names("先 #读书，再 #工作（忙）"), vec!["读书", "工作（忙）"]);
        assert_eq!(names("#标签： 后面"), vec!["标签"]);
    }

    #[test]
    fn keeps_paired_fullwidth_parens_in_tag_name() {
        assert_eq!(names("#得到/课程/万维钢·精英日课6（年度日更）\n正文"), vec!["得到/课程/万维钢·精英日课6（年度日更）"]);
        assert_eq!(names("（#工作）"), vec!["工作"]);
        assert_eq!(names("#工作（忙 后面"), vec!["工作"]);
    }
}

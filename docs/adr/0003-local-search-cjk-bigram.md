# ADR-0003 · 搜索只在本地，CJK bigram + 精确后过滤；服务端无派生数据

状态：采纳（2026-12-19）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
免费层 Worker CPU 极紧，且搜索是高频、低延迟诉求。中文分词/子串匹配在服务端做既费 CPU 又需要维护派生索引；个人卡片量完全可在本地毫秒级扫描。

## 决策
- 服务端不存 `search_text`，不建 FTS5、`tags`、`note_tags`、`user_id`；`notes` 只存原始内容与同步字段。
- 客户端（`packages/core/src/search.ts`）：`buildSearchText` 对 CJK 连续串生成重叠 bigram（单字保留），非 CJK 词 ≤3 字符保留整词、>3 生成重叠 trigram；`planQuery` 只用 FTS 召回长度足够的词（CJK ≥2、非 CJK ≥3），短词回退全表扫描；**`bruteMatches` / `matchesPostFilter` 为权威结果**。
- 搜索语法（`apps/web/src/domain/notes/view.ts`）：空格分词 AND、`#标签`、`#标签/*`、`has:image`、`is:pinned`、`after:/before:YYYY-MM-DD`；结果按命中次数 + 时间排序。
- 属性测试用 300 组随机样本对拍「FTS 候选 + 后过滤 === 暴力匹配」。

## 备选与否决理由
- 服务端 FTS5：违背免费层预算与「无派生数据」原则，且离线不可用。
- 客户端 trigram 全量索引：中文场景索引膨胀明显，bigram 足够且更省空间。
- 依赖 Intl.Segmenter 分词：浏览器差异大，且对「睡眠障碍」子串检索不友好。

## 后果
- 本地 schema 可自由建 `notes_fts` 虚拟表（`packages/db/src/local.ts`），不需要服务端迁移。
- 新增搜索语法/排序规则先改 `view.test.ts` / `search.test.ts` 再改实现；不得为搜索往服务端加字段。

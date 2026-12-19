# packages/core

职责：纯函数与共享契约——协议类型/Zod schema（`schemas.ts`）、标签解析（`tags.ts`）、
搜索索引与查询规划（`search.ts`：CJK bigram + 精确后过滤）、时间（`time.ts`）、
UUIDv7（`uuid.ts`）、三方合并（`merge.ts`）、每日回顾选卡（`review.ts`）、文本归一化（`text.ts`）。

不负责：IO、网络、数据库、UI、运行时依赖（零依赖，只用标准库与 zod）。

## 不变量

- 纯函数、deterministic；同一输入永远同一输出（回顾选卡由 `salt|date|id` 哈希决定）。
- 搜索的权威结果是 `bruteMatches` / `matchesPostFilter`；FTS 查询只是候选召回，不能漏召回。
- 标签 key 用 NFKC + 小写；`#` 需位于开头或空白/开括号/标点之后，URL 片段不算标签。
- schema 是 payload 单一来源，派生 TS 类型；改字段先写 ADR + 兼容测试。

## 入口与测试

- 入口：`src/index.ts`（对外只从这里导出）。
- 测试：`pnpm --filter @note/core test`（含 300 组随机对拍：FTS 候选 + 后过滤 === 暴力匹配）。
- 坑：`tsconfig.base.json` 的 `types: []`，需要 Node 类型时在本包 tsconfig 声明。

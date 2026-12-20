# M6-03 · 搜索记忆、拼音匹配、补全与排序
何时读我：实现/评审此卡时。上游：ROADMAP M6-03、v3.0 §3.5/§5.8；依赖：M1-02、M5-07。

## 目标
搜索浮层首次打开即有「记忆」：最近搜索只存本机可一键清除；输入全拼或首字母（如 shuijiao / sj）可命中中文卡片；`#` 标签与 `has:`/`is:`/`after:`/`before:` 字段补全可用键盘上下确认；结果可在相关度与时间之间切换并记住偏好。

## 非目标
不改协议/服务端与 SQLite 迁移；不引入拼音依赖；拼音索引只在前端内存派生；不改搜索语法本身。

## 验收标准（可测）
- [ ] `searchPrefs.test.ts`：最近搜索去重/上限/清除、排序偏好容错、相关度/时间排序稳定
- [ ] `pinyin.test.ts`：真实拼音表可查「睡觉」全拼/首字母、大小写归一、过滤条件与已删除卡片不混入、直接命中不重复
- [ ] `searchCompletion.test.ts`：`#` 标签与 `has:`/`is:`/`after:`/`before:` 字段补全、整词替换与补空格
- [ ] `SearchOverlay` 支持最近搜索、清除、结果排序切换与补全键盘操作（↑↓/Enter/Tab/Esc，IME 组合不触发）
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/public/pinyin.json`、`apps/web/src/domain/search/pinyin.ts`、`apps/web/src/domain/search/searchPrefs.ts`、`apps/web/src/domain/search/searchCompletion.ts`、`apps/web/src/components/SearchOverlay.tsx`、`apps/web/src/App.tsx`、`apps/web/src/design/copy.ts`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：拼音表需按需加载不占首屏预算；2 万张卡片派生索引的内存与首次构建耗时。

## 实际改动与偏差

完成：本地最近搜索（去重置顶/上限 8/一键清除）、拼音与首字母本地派生索引（public/pinyin.json 懒加载 + 常见多音字补充）、#标签与 has:/is:/after:/before: 字段补全、结果相关度/时间切换并记忆。\n构建：拼音表不占首屏资产，首屏 JS 153.9KB；服务端与 SQLite 迁移均未改。\n偏差：Foundation 单字转写只给一个读音，多音字用常见补充表覆盖（如 睡觉 shuijiao）。

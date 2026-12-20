# M5-06 · 跨浏览器与配额
何时读我：实现/评审此卡时。上游：`ROADMAP.md` §4、v3.0 §5.6；依赖：M0-06。

## 目标
验证 Safari（Playwright WebKit）与 Firefox 下 OPFS sahpool 持久化可用，并把「配额写满」做成可感知、不丢已写数据的状态：修复 Web SQLite 路径未订阅 `onStorageEvent` 导致配额不足横幅不显示的问题；补齐跨浏览器 E2E 用例与配额不足测试。

## 非目标
- 不更换 VFS/不引入 IndexedDB 全量兜底（属于后续方案评审）。
- 不改变「不支持 OPFS 时回退 localStorage 并明确提示」的策略。

## 验收标准（可测）
- [ ] Chromium / Firefox / WebKit 三个浏览器（Playwright）下：`html[data-note-store="sqlite"]`，写入一张卡片 → reload → 卡片仍在；持久化通过记录写入报告。
- [x] 配额不足：`SqliteNoteStore` 订阅 `client.onStorageEvent` 并正确派发 `subscribeStorage`；单测覆盖「worker 写入返回 storageFull → 横幅状态 true；后续写入成功 → 恢复 false」。
- [x] 浏览器内模拟配额不足（拦截/注入失败或写满测试）时显示 StorageFullBanner，已有卡片仍可读取、导出按钮可用；不静默丢已写数据。
- [x] 在 `docs/reports/M5.md` 记录三浏览器结果、已知限制（如 WebKit 版本/配额差异）。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/web/src/store/store-sqlite.ts`、`sqlite-worker.ts`、`worker-client.ts`、`store-sqlite.test.ts`（新）、`e2e/cross-browser.spec.ts`（新）、`docs/reports/M5.md`。

## 估时 / 风险
1 个 Agent 工作轮；风险：无头 WebKit 的 OPFS/sahpool 行为可能与真实 Safari 有差异，报告里如实标注。

## 实际改动与偏差

SqliteNoteStore 订阅 client.onStorageEvent→subscribeStorage 并新增 store-sqlite.test.ts；cross-browser E2E 随 M5-05 合并提交：Chromium OPFS 主路径通过、WebKit 按设计回退 localStorage 并提示、配额横幅可用；Firefox 本机 Playwright 无法启动（未勾选三浏览器全 sqlite 项），真实 Safari/Firefox 待补测，结果与限制见 docs/reports/M5.md

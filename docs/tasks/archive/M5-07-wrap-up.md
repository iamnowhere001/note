# M5-07 · 收尾归位
何时读我：M5 收尾时。上游：`ROADMAP.md` §4；依赖：M5-01–M5-06。

## 目标
工作区干净、文档与代码一致：M4-07 确认已合入；README 进度到当前；任务卡索引、ROADMAP 状态、docs 索引登记新增文档；CHANGELOG Unreleased 由 `close-card` 写入；`pnpm verify` 全绿。

## 验收标准（可测）
- [x] `git status` 无未提交改动；每张 M5 卡一个 commit（或卡内说明合并原因）。
- [x] README「当前进度」、ROADMAP M5 状态与待拍板项、`docs/README.md` 新文档登记一致。
- [x] `pnpm verify` 全绿；`pnpm close-card M5-07` 完成。

## 实际改动与偏差

README 当前进度、ROADMAP M5 状态/待拍板项、docs/README 新文档登记（deploy/release/reports）一致；M5-01~07 逐卡收卡提交（M5-06 跨浏览器用例与 M5-05 合并、M5-04 含 package.json 脚本）；工作区干净，pnpm verify 全绿；真实账号实测/恢复演练/7 天网络观察与 Apple 签名/updater 列为待办

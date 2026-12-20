# M6-06 · 冲突副本处理台：并排对比、选边或合并

何时读我：实现/评审此卡时。上游：ROADMAP M6-06、v3.0 §6.4/§6.8；依赖：M2-02、M1-08。

## 目标
新增「冲突副本」处理台（`#/conflicts`）：把「当前卡片（远端已保存版本）」与「冲突副本（本地未合并版本）」并排展示、标出各自独有行；支持选左、选右、或合并保存为新版本（合并文本可继续编辑），处理完成后删除冲突副本（可撤销，移入回收站）；侧栏仅在存在冲突对时显示入口与数量，冲突提示 Toast 可直达处理台。

## 非目标
不改服务端裁决、协议字段与 SQLite 迁移；不做多副本批量一键合并；不做字符级 diff（按行标记差异）；不改冲突副本生成规则。

## 验收标准（可测）
- [ ] `conflicts.test.ts`：`listConflicts` 只收未删除原卡片与未删除副本的配对、忽略孤立/已删副本、按副本时间倒序；`compareConflictLines` 标出两侧独有行；`unionMergeContent` 行并集去重与换行归一；`planConflictResolution` 选左/选右/合并补丁与空内容/超长校验
- [ ] `router.test.ts`：`#/conflicts` 识别为 conflicts 视图
- [ ] `ConflictView` 并排对比、差异高亮、选左/选右/合并（可编辑）与空态；合并为空或超长就地提示
- [ ] 解决动作写回原卡片/删除副本均先写本地库并后台同步；删除副本可撤销；侧栏仅有冲突时显示数量入口；冲突 Toast 带「去处理」直达
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/src/domain/notes/conflicts.ts`（+测试）、`apps/web/src/views/ConflictView.tsx`、`apps/web/src/app/router.ts`（+测试）、`apps/web/src/components/Sidebar.tsx`、`apps/web/src/App.tsx`、`apps/web/src/hooks/useNoteActions.ts`、`apps/web/src/hooks/useSync.ts`、`apps/web/src/design/copy.ts`、`apps/web/src/design/copy.test.ts`、`apps/web/src/styles.css`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：冲突副本由服务端生成时 `pinned=false`，选右只覆盖正文与附件；合并后写回原卡片会进入正常同步（无协议变更）。

## 实际改动与偏差

完成：新增冲突副本处理台 #/conflicts（并排对比、按行高亮差异、选左/选右/合并保存为新版本，处理后副本移入回收站可撤销）；侧栏仅有冲突对时显示数量入口，冲突 Toast 带「去处理」直达；选边/合并均先写本地库并后台同步。\n构建：首屏 JS 160.4KB / CSS 13.6KB，pnpm verify、E2E 关键路径/无障碍/视觉快照通过；服务端裁决、协议字段与 SQLite 迁移未改。

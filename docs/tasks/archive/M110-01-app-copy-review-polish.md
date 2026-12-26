# M110-01 · 应用文案审查与收敛优化

档位：L
何时读我：审查或调整全应用界面文案（E4「说人话、不废话」人工审查项）、收敛重复的隐私/本机说明、统一交互动词或清理零引用文案键时。上游：`docs/product/invariants.md`（E4/E9）、`CODEOWNERS`、`docs/design/ui-checklist.md`。

## 目标
- 按 E4「同一条说明只出现一处」收敛重复的本机/不上传套话与自我解释句，保留用户看不到的差异与下一步。
- 统一交互动词「点按」→「点击」。
- 清理代码与测试中均零引用的文案键，减少后续文案维护面。

## 非目标
- 不改「笔记 / 卡片 / 记录 / 输入台」产品命名体系（属产品命名决策，另立卡）。
- 不改 BYOC 自部署必要技术词（Cloudflare / D1 / SETUP_TOKEN / pnpm selfhost）。
- 不改 AI 请求、缓存、同步、备份逻辑；不改历史更新日志与 CHANGELOG 旧条目。

## 验收标准（可测）
- [x] 关联笔记弹窗、随机漫步、认知地图的副标题/空态不再复读「本机计算、不上传、不自动改标签」；总说明集中留在设置页
- [x] 设置页语音输入说明不再逐字复述快捷记录小窗提示；知识库字数口径与冲突合并提示各只说一次
- [x] 界面文案与模板、单测快照、E2E 断言中不再出现「点按」，统一「点击」
- [x] 删除经代码 + 测试双重校验的零引用文案键后，`pnpm check` 与 `pnpm verify` 的守卫、构建与业务测试全绿（`test:coverage` 受沙箱清理守卫拦截，见偏差）
- [x] 受影响文案单测与相关 E2E 实跑通过

## 涉及文件（预期）
`apps/web/src/design/{copy,relatedCopy,smartCopy,mapCopy,walkCopy,statsCopy,weeklyCopy,viewLazyCopy,networkCopy,docsCopy,settingsCopy,...}Copy.ts`、`apps/web/src/design/*.test.ts`、`e2e/{weekly,stats}.spec.ts`、受影响的 `*Copy.ts` 与 `docs/tasks/{README,M110-01-*.md}`、`CHANGELOG.md`

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 收敛重复隐私说明与自我解释句 | `copy.ts`、`relatedCopy.ts`、`smartCopy.ts`、`mapCopy.ts`、`walkCopy.ts`、`statsCopy.ts`、`settingsCopy.ts`、`docsCopy.ts` | 文案单测、`pnpm check` | 无 |
| 2 | 统一「点按 → 点击」（定义 + 单测 + E2E 断言） | `copy.ts`、`statsCopy.ts`、`weeklyCopy.ts`、`viewLazyCopy.ts`、`copy.test.ts`、`statsCopy.test.ts`、`e2e/weekly.spec.ts` | 文案单测、相关 E2E | 步 1 |
| 3 | 删除代码与测试均零引用的文案键 | 各 `*Copy.ts` | `pnpm check`、`pnpm verify` | 步 1–2 |
| 4 | 任务卡收尾与变更日志 | `docs/tasks/**`、`CHANGELOG.md` | `pnpm close-card` | 步 3 |

## 规模 / 风险
约 20 文件 / 约 180 行。风险：文案快照与 E2E 有 980 处断言，只改明确列入清单的键；死键删除前用「代码 + 测试双重零引用」脚本核对，排除 REQUIRED_KEYS 与同文件函数引用。

## 实际改动与偏差



- 偏差：`pnpm verify` 的 `test:coverage` 被运行环境的 safe-delete 批量清理守卫拦截（`apps/web/coverage/.tmp` 208 文件 > 阈值 50/turn），与本卡文案改动无关；其余 12 步全绿，覆盖率报告已打印（statements 89.88%）。
- 偏差：同一环境守卫也拦截 Playwright 清理默认 `test-results`（691 子目录），改用 `--output=/tmp/pw-copy-e2e` 独立输出目录实跑受影响 E2E。

## 验收证据

- 文案体检量化（脚本逐行统计 `apps/web/src/design/*Copy.ts`）：「点按」定义 7→0、「大模型」0→0、「不上传/不联网」8→4（保留 4 处各有功能语境：用量记账、地图导出署名、自动加载图片开关、智能分组总说明）；代码 + 测试双重零引用文案键 100→0；`git diff --stat` 21 文件 +22 / -122 行。
- 单测：`pnpm --filter @note/web exec vitest run src/design/` → 17 文件 86 例全绿（含 `copy.test.ts` 的 `weeklyDayAction` 与 `statsCopy.test.ts` 的 `statsDayAction` 改为「点击」）；`pnpm check` 12/12，oxlint 1008 文件 0 warning / 0 error。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts --output=/tmp/pw-copy-e2e` 跑 12 份受影响 spec（weekly / stats / related-dialog / walk / map / map-insight-next / settings-smart / settings-network / settings-platform / capture-window / docs-overview / notes-ai-related-tags）→ **43 passed**，含空态、390px 窄屏与无障碍用例。
- 质量门：`pnpm verify` 12 步全绿（guards / test:selfhost / test:release / test:verify / test:close-card / test:hooks / test:metrics / test:docs-facts / check / test:sync / test:contract / build），`test:coverage` 受环境守卫拦截如上。
- 人工复核：纯措辞与死键清理，未改样式、布局、交互或状态；相关视图已在上述 E2E 中覆盖，无需新增视觉快照。
收敛重复的隐私/本机套话与自我解释句，统一「点按→点击」，删除 100 个代码与测试均零引用的文案键。

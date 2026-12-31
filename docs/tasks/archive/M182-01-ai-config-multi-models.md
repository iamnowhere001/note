# M182-01 · 设置 › 智能：AI 增强（可选）更名 AI 配置，支持保存多个模型并切换

档位：M
成本自报：轮次 10 / 返工 1 / 模型 强
何时读我：改设置 › 智能 › AI 配置分组、多模型本地存储或 AI 调用闸门时。上游：ADR-0032（补充）；依赖：无。

## 目标

设置 › 智能里的「AI 增强（可选）」分组更名为「AI 配置」；同一分组里可以配置并保存多个大模型（服务商 / 地址 / 模型 / API Key），点选其中一个作为当前使用，所有 AI 功能都读当前选中的配置；旧版单配置（`note.llm.provider/baseUrl/model/apiKey`）无缝迁移为第一个已保存模型。

## 非目标

不改总开关默认关闭、测试连接探针、AI 功能逐项开关与缓存 / 用量；不改同步 / 备份 / 协议 / Worker；不新增运行时依赖；不做模型重命名与拖拽排序。

## 视觉目标

- 参考图：用户截图（纸墨金风格设置卡）与设置 › 智能现有「AI 配置」卡；沿用同一张纸面发丝线分区与金色强调。
- 版式草图：卡片头部下加一条「已保存的模型」区：标题行左侧小标题 + 右侧虚线胶囊「添加模型」；下方一行可换行的模型卡（上行小字服务商、下行等宽模型名），当前使用的卡片带强调色描边、淡金底与勾；多于一个模型时在下方给出轻量「删除当前配置」，点击后原地变成行内确认。摘要行与表单保持原样。
- 3 个具体点：① 模型卡主次分明（服务商弱、模型名等宽强）；② 选中态一眼可辨且键盘可达；③ 添加 / 删除退居次要位置不抢表单焦点。

## 验收标准（可测，每条须能指向证据）

- [x] 设置 › 智能分组标题为「AI 配置」，不再出现「AI 增强（可选）」
- [x] 可添加多个模型配置并保存：各自服务商 / 地址 / 模型 / API Key 互不覆盖，刷新后仍在
- [x] 点选模型卡切换当前配置：摘要 / 表单随之更新，`note.llm.provider/baseUrl/model/apiKey` 镜像为当前配置，AI 闸门读取当前配置
- [x] 删除当前配置需行内确认并清除其密钥；至少保留一个配置；坏存储与旧版单配置键回退 / 迁移正确
- [x] 文案测试、单测、`pnpm check`、`pnpm verify`、受影响 E2E（settings-llm / settings-llm-controls / llm-annotation / settings-llm-playground）通过
- [x] 视觉取证：`pnpm screenshot smart` + 多种子模型截图 + `pnpm ui:audit`（桌面 + 移动）输出摘要

## 验收证据

- **单测**：`pnpm --filter @note/web exec vitest run src/domain/prefs/llmPrefs.test.ts src/design/llmCopy.test.ts src/design/llmControlCopy.test.ts src/design/copy.test.ts` → 4 文件 42 例全过（`llmPrefs.test.ts` 9 例覆盖旧单配置键迁移、多模型增删切换、上限 12、坏 JSON / 非法条目回退与订阅通知；文案测试含「AI 配置」分组名与模型名称 / 删除确认拼装）。
- **类型与静态检查**：`pnpm check` → 14 任务成功，oxlint 0 警告 0 错误。
- **全量门禁**：`pnpm verify` → `VERIFY_OK`（10.8s；guards / tests / test:coverage / build / verify:budget / docs-facts 全绿）。
- **E2E**：`pnpm test:e2e settings-llm.spec.ts settings-llm-controls.spec.ts settings-llm-playground.spec.ts llm-annotation.spec.ts` → 13 passed；新增用例「AI 配置：可保存多个模型并切换，各自地址与密钥互不覆盖；刷新保留，删除当前配置回落到其余模型」覆盖添加、切换、刷新保留、旧键镜像与行内确认删除。
- **截图**：`pnpm screenshot smart --out .screenshots/m182-01` → 3 张（smart-desktop-light / desktop-dark / mobile-light）；该场景只拍设置 › 智能页顶，未滚到 AI 配置卡（如实说明）。AI 配置多模型区见同目录补充截图（预置 DeepSeek / 智谱 GLM / 通义千问 三个模型）：`multi-desktop-light.png`（已保存的模型三卡横排，智谱 GLM 选中态金色描边 + 勾，右上虚线「添加模型」，下方轻量「删除当前配置」，摘要行显示 智谱 GLM / glm-5.4 / Key 掩码）、`multi-desktop-light-form.png`（点「修改配置」表单字段与原有布局一致）、`multi-desktop-light-delete.png`（删除确认变成淡红描边行内确认块，文案含配置名与密钥提示）、`multi-desktop-dark.png`（暗色主题层级与对比正常）、`multi-mobile-light.png`（390 宽模型卡折为两行，无横向溢出）。
- **机检**：`pnpm ui:audit '#/settings/smart'` → 1440×900 通过；390×844 通过（提示命中区 < 44px：1 个），axe serious/critical 0、无横向溢出。

## 截图证据

- 视图：`multi-desktop-light` / `multi-desktop-dark` / `multi-mobile-light`（种子 3 个模型）；`multi-desktop-light-form`（1000 高展开表单）；`multi-desktop-light-delete`（1000 高删除确认）。
- 自评 10 条要点：标题与分组层级清楚；模型卡服务商小字 + 等宽模型名主次分明；选中态金色描边 + 淡金底 + 勾；添加按钮退居右上虚线胶囊；删除当前配置只在多模型时出现且需二次确认；摘要行与表单未受挤压；暗色主题对比正常；移动端换行无溢出；键盘焦点环可辨（focus-visible 令牌）；未新增裸色值 / px / !important。

## 涉及文件（预期）

`apps/web/src/domain/prefs/llmPrefs.ts` + 测试、`apps/web/src/design/llmCopy.ts` + 测试、`llmControlCopy.ts` + 测试、`apps/web/src/components/settings/SettingsLlm.tsx`、`LlmProfiles.tsx`、`apps/web/src/styles/settings/llm-controls.css`、`e2e/settings-llm.spec.ts` / `settings-llm-controls.spec.ts` / `llm-annotation.spec.ts`、`docs/adr/0032-llm-api-foundation.md` 补充、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 10 文件、~350 行；风险：本地偏好结构扩展需兼容旧单配置键与既有 E2E 直接写旧键的种子（旧键继续作为当前配置镜像）；API Key 存在本地，删除需确认避免误删。

## 实际改动与偏差



- 实改：`llmPrefs.ts` 新增 `note.llm.profiles` 多模型存储与 `addLlmProfile / selectLlmProfile / removeLlmProfile`，旧单配置键读取自动迁移并持续镜像当前模型；`SettingsLlm.tsx` 接入并把模型选择条拆到 `LlmProfiles.tsx`（守住 400 行上限）；分组标题改「AI 配置」并补多模型文案；`llm-controls.css` 新增模型选择条样式；补齐单测、E2E 与 ADR-0032 补充。
- 偏差：开关标题「启用 AI 增强」保持不变（用户只要求分组更名）；重命名与排序按非目标未做。
- 验收证据与截图证据均按实际命令结果填写；`smart` 场景默认只拍页顶已如实标注，多模型区以补充截图为准。
AI 配置更名并支持多个已保存模型：新增/切换/删除与旧单配置迁移，单测、verify、受影响 E2E、截图与 ui:audit 通过

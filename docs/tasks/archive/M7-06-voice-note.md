# M7-06 · 语音便签（系统听写优先，不存音频）
何时读我：实现/评审此卡时。上游：ROADMAP §6 M7、ADR-0014；依赖：M4-04（快捷记录小窗）。

## 目标
快捷小窗新增「按住说话」：按下调用 macOS 系统听写（本机识别），识别的文字直接进输入框，松开发送即纯文本卡片；
note 不录音、不存音频。启动失败时安静提示手动快捷键，不阻断打字主流程。设置里可关闭。

## 非目标
- 不引入任何离线识别模型/二进制依赖（留待单独审批，见 ADR-0014）。
- 不改发送/草稿/图片/标签流程；不在 Web 端提供语音入口（快捷小窗仅桌面端）。

## 验收标准（可测）
- [ ] Rust：`dictation_control(mode)` 只接受 start/stop；`parse_dictation_outcome` 对 started/stopped/notfound/未知输出有单测（`cargo test`）
- [ ] Web：`dictation.ts` 偏好默认开启、关闭可读、坏存储回退开启；非 Tauri 环境启动/结束安静返回（vitest）
- [ ] 小窗：按住显示「松开结束」并尝试启动；失败时显示回退提示且输入框保持聚焦；松开调用停止；按钮随设置开关显隐
- [ ] 设置 → 快捷键（桌面端）新增「语音便签（按住说话）」开关
- [ ] `pnpm verify` 全绿；`cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` 全绿

## 涉及文件（预期）
`apps/desktop/src-tauri/src/quick.rs`、`lib.rs`、`apps/web/src/capture/dictation.ts`(+test)、`CaptureApp.tsx`、`SettingsShortcuts.tsx`、`styles.css`、`copy.ts`、`settingsCopy.ts`、`docs/adr/0014-*.md`

## 估时 / 风险
≤ 0.5 个 Agent 工作轮；风险：System Events 自动化授权与系统听写开关因机器而异——失败路径已设计为一行提示 + 手动快捷键；需在真机手工确认一次（自动化环境无麦克风权限）。

## 实际改动与偏差

完成：桌面壳新增 dictation_control(mode)（osascript+System Events 点击最前台进程菜单栏的开始/停止听写，不录音不存音频，失败返回中文错误）；快捷小窗新增「按住说话/松开结束」按钮（按下聚焦输入框并尝试启动系统听写，失败显示一行快捷键提示，松开停止）；capture/dictation.ts 管偏好 note.capture.voice（默认开）与听写桥；设置→快捷键（桌面端）新增语音便签开关；ADR-0014 记录离线识别预留需单独依赖审批。
测试：Rust quick.rs 新增 dictation_outcome_is_explicit（cargo test 10 例全过）；web capture/dictation.test.ts 2 例；pnpm verify 全绿（首屏 JS 167.6KB / CSS 13.7KB）。
偏差：未引入离线识别模块（零新增依赖约束）；系统听写依赖用户开启「键盘→听写」并授权 System Events，未授权时退化为快捷键提示；需真机手工确认一次听写链路。

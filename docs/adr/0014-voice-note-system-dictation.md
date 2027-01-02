# ADR-0014 · 语音便签：优先系统听写、不录不存音频（零新增依赖）

状态：采纳（2026-12-20）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
M7-06 希望快捷小窗里「按住说话 → 本地听写 → 纯文本卡片（不存音频）」，并要求优先用系统听写、离线识别作为桌面端可选模块且需依赖审批。本轮依赖策略是**零新增运行时依赖**，所以不引入任何 ASR 库/模型/二进制。

## 决策
- **不碰音频**：note 自身不录音、不缓存音频、不申请麦克风；转写完全交给 macOS 系统听写（现代 Apple Silicon 上为本机识别，由用户在系统里开启「键盘 → 听写」）。识别出的文字由系统直接敲进快捷小窗的输入框，随后走现有 `capture_submit` → 纯文本卡片。天然满足「不存音频」。
- **按住说话**：快捷小窗工具栏新增「按住说话」按钮（`pointerdown` → 聚焦输入框并调用 Tauri 命令 `dictation_control("start")`；`pointerup/leave/cancel` → `dictation_control("stop")`）。
  - 桌面壳（Rust `quick.rs`）用 `osascript` + System Events 在**最前台进程的菜单栏**里寻找并点击「开始听写…/Start Dictation…」或「停止听写/Stop Dictation」菜单项，返回 `started | stopped | notfound`；未授权/失败返回中文错误。
  - 启动失败（未授权、系统未开启听写、菜单项不存在）时，前端不报错弹窗，只在输入框下方显示一行安静提示：按 🌐 键两次（或菜单 编辑 → 开始听写）手动开始；输入框保持聚焦，文字照样进入卡片。
  - 纯函数 `parse_dictation_outcome` 与 `dictation_outcome_is_explicit` Rust 单测锁定；Web 侧 `dictation.ts` 的偏好与无桥回退有 vitest 用例。
- **开关**：`note.capture.voice`（设备本地偏好，默认开启）；设置 → 快捷键 → 「语音便签（按住说话）」可关闭，关闭后小窗隐藏按钮、回到纯键盘输入；小窗每次获得焦点按最新偏好刷新。
- **离线识别可选模块（预留，不实现）**：如未来需要不依赖系统听写的离线识别（如本地 whisper 模型），属于新增模型/二进制依赖，须单独走依赖审批后再以桌面端可选模块形式接入；接口位置留在 `dictation.ts`（`startSystemDictation/stopSystemDictation`）。

## 备选与否决理由
- 在 WKWebView 里用 `SpeechRecognition`：WKWebView 不提供 Web Speech API；Chrome 的实现会把音频发到云端，违背「本地听写」。
- 自实现录音 + 本地 ASR：需要引入模型与原生音频/识别依赖（Speech.framework 绑定或 whisper），与「零新增运行时依赖」冲突，且无法在本轮验证。
- 自己申请麦克风录音再交给系统：多一份音频副本与权限弹窗，违背「不存音频」的最小化原则。

## 后果
- 系统听写依赖用户系统设置与 System Events 自动化授权；未授权时的体验是「按钮给出快捷键提示」，主流程（打字 → 发送）不受影响。
- Windows/Linux 桌面端命令返回「当前平台不支持系统听写」；当前桌面端仅 macOS。

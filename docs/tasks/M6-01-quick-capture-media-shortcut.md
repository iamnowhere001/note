# M6-01 · 快捷小窗补图、剪贴板预填与自定义快捷键
何时读我：实现/评审此卡时。上游：ROADMAP M6-01、v3.0 §3.9；依赖：M3-02。

## 目标
快捷小窗支持从剪贴板粘贴或拖入图片并随卡片提交；唤起时若输入为空则预填剪贴板文本；桌面端全局快捷键可在设置页从预设中切换并即时生效。

## 非目标
不改图片压缩/上传协议与附件管线；不做任意按键录制；不改主窗口输入台粘贴逻辑；不新增运行时依赖。

## 验收标准（可测）
- [ ] `shortcutPrefs.test.ts`：默认预设、损坏值回落、读写、标签文案
- [ ] `captureUtils.test.ts`：空草稿才预填、图片处理中不可发送、纯图可发送
- [ ] 小窗 `⌘V` 粘贴图片 / 拖入图片最多 9 张，`⌘Enter` 与主窗口队列携带 `attachmentIds`
- [ ] 桌面端设置「快捷键」可从预设切换全局快捷键并即时重注册；失败有文案提示
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/src/domain/prefs/shortcutPrefs.ts`、`apps/web/src/capture/*`、`apps/web/src/hooks/useCaptureInbox.ts`、`apps/web/src/components/SettingsShortcuts.tsx`、`apps/web/src/design/copy.ts`、`apps/desktop/src-tauri/src/quick.rs`、`apps/desktop/src-tauri/src/lib.rs`、`apps/desktop/src-tauri/tauri.conf.json`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：Tauri 拖入需关闭 `dragDropEnabled` 改走 HTML5 drop；跨窗口附件共享依赖同源 IndexedDB/localStorage。

## 实际改动与偏差

完成：小窗支持粘贴/拖入图片（队列携带 attachmentIds）、唤起预填剪贴板文本、桌面全局快捷键预设自定义与即时重注册。\n构建：@note/core 标记 sideEffects:false，去掉 Web/Worker 误打包的 zod，首屏 JS 降至 149.8KB。\n偏差：拖入图片需 capture 窗口 dragDropEnabled=false 改走 HTML5 drop；剪贴板读取用 macOS pbpaste，不新增依赖。

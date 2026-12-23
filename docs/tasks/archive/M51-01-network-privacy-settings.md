# M51-01 · 设置「网络与隐私」：联网开关、隐私边界与按需加载图片

何时读我：实现/评审设置 › 网络与隐私、附件图片按需加载与自动检查更新开关时。上游：`docs/design/visual-system.md`、`docs/product/invariants.md` E4/E5/E6/E8/E9、v3.0 §3.10/§7。

## 目标

在设置页新增「网络与隐私」独立分类（参考 Quiet 的同类分区，按 note 现状取舍）：把应用里真实存在的联网行为交还给用户——自动加载来自自己服务器的网络图片、自动检查更新（桌面端启动/回前台/定时，移动端打开关于页）；并把「不接第三方统计、不上传崩溃报告、数据只在本机与自己的服务器」写成只读的隐私边界说明。不新增运行时依赖、不改协议与数据模型。

## 非目标

不接第三方统计、崩溃上报或广告 SDK（规格 §7 明确不做，因此只做只读说明而非假开关）；不做可编辑的网络代理设置（网页版由浏览器决定代理、桌面端沿用系统网络设置，只做只读说明）；不改变云同步开关与上传流程；不改首屏预算阈值。

## 验收标准（可测）

- [ ] 设置左栏新增「网络与隐私」（偏好分组，位于快捷键之后）：`settingsNav.test.ts` 覆盖 Web 未登录/已登录、桌面本地/已连接四种组合；方向键循环纳入该分类。
- [ ] 联网开关（设备本地 localStorage，默认开启）：`自动加载网络图片` 关闭后，本机无缓存/无本地 Blob 的图片不发起网络请求，缩略图、灯箱与编辑态显示「网络图片 · 点击加载」占位，点击后单独加载；恢复开启后自动加载。
- [ ] `自动检查更新` 关闭后：桌面端启动延迟检查、回到前台与每 4 小时自动复查都不再请求更新源，关于页也不再自动检查（可手动）；移动端打开关于页不自动检查；重新开启即时恢复（桌面端当次触发一次检查）。
- [ ] 隐私边界只读说明：使用统计（不收集）、崩溃报告（不发送）、数据去向（本机与你的服务器）；网络代理由系统/浏览器决定（跟随系统）；网页版自动检查更新位置显示「刷新即最新」只读说明。
- [ ] 文案全部来自 `networkCopy.ts`（含图片占位），无成功类提示与技术错误码；开关为原生按钮 `role="switch"`，键盘可达，浅/深对比度使用现有令牌。
- [ ] 单测：`networkPrefs.test.ts`（默认开启、写入 off/on、坏值与存储异常回退、订阅通知）、`networkCopy.test.ts`；`e2e/settings-network.spec.ts` 与既有 `settings-smart.spec.ts` 导航断言同步。
- [ ] `pnpm verify` 全绿；设置 › 网络与隐私浅/深/移动截图目检。

## 涉及文件（预期）

`apps/web/src/domain/prefs/{networkPrefs.ts,networkPrefs.test.ts,settingsNav.ts,settingsNav.test.ts}`、`apps/web/src/design/{networkCopy.ts,networkCopy.test.ts}`、`apps/web/src/hooks/{useNetworkPrefs.ts,useAttachmentUrl.ts,useDesktopUpdate.ts}`、`apps/web/src/store/attachments.ts`、`apps/web/src/components/{SettingsNetwork.tsx,SettingsRail.tsx,SettingsView.tsx,SettingsAbout.tsx,AttachmentGrid.tsx,EditAttachments.tsx,Icon.tsx}`、`apps/web/src/styles/{settings.css,lightbox.css}`、`e2e/{settings-network.spec.ts,settings-smart.spec.ts}`、`scripts/screenshot.mjs`、`docs/spec/Note-产品与技术方案-v3.0.md` §3.10。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：设置样式与灯箱样式均为按需注入，不影响首屏 CSS；网络图片门控需保证本机 Blob / SHA 缓存命中时仍可直接显示（关闭开关不等于让已缓存图片不可见）。

## 实际改动与偏差



- 地球图标单独成 `components/IconGlobe.tsx`（不挤占 `Icon.tsx` 行数红线）；新增 `hooks/useNetworkPrefs.ts`（`useSyncExternalStore` 订阅）与 `hooks/useAttachmentUrl.ts`（本机/缓存命中直接显示，未命中且关闭开关时占位，点击单次放行）。
- 使用统计、崩溃报告、数据去向与网络代理为只读徽标行（不造假开关）；桌面端关闭自动检查后关于页停在「可手动检查」态（新增 `aboutCheckOffDesc`），移动端同受开关约束。
- 补 `store/attachments.gate.test.ts`、`networkCopy.test.ts`、`e2e/settings-network.spec.ts` 与 `desktop-update.spec.ts` 关闭自动检查用例；Web 单测 480 项、相关 e2e（settings-network / settings-smart / desktop-update / a11y）与 `pnpm verify` 全绿。
设置新增「网络与隐私」：自动加载网络图片与自动检查更新开关（设备本地、默认开启，图片关闭后占位点击加载，更新关闭后桌面/移动自动检查全跳过），使用统计/崩溃报告/数据去向与网络代理只读说明

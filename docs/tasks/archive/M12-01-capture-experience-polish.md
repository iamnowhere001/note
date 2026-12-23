# M12-01 · 记录与复查体验打磨

> 何时读我：实现/验收此卡时。上游：`docs/design/visual-system.md`、`docs/product/invariants.md`；依赖：M10-01、M11-01。

## 目标

以真实录入、编辑、搜索、图片与回看流程消除差距，不靠新增装饰或功能堆叠。保留 M11 快照复用、渐进时间线、本地先写与纯文本数据兼容。flomo 仅只读参考，未登录不推断私有界面。

## 非目标

不改协议、数据库、同步裁决、账号机制；不新增依赖或放宽守卫；不修改 flomo，不在其账号中写入、导入或生成测试卡片。

## 验收标准（可测）

- [x] 已有正文时可准确切换无序/有序列表，不在行首丢字/插字；加粗/下划线/删除线不将格式标记泄漏为字面文本；编辑回填保留格式。
- [x] 从正文、标签和图片处打开编辑后返回相同定位；置顶/删除/编辑菜单支持 Esc 返回触发点，实时变更不被新卡片动画遮挡。
- [x] 手机宽度下工具不溢出，触屏图标有 44px 点击区域；编辑保存与工具条不被横向裁掉；大图可关闭、可用 Esc 关闭并归还焦点。
- [x] 新安装首屏方向明确，已有明暗偏好不跳变；模板、帮助、限额和图片替代文本使用统一文案；空态显示真实统计。
- [x] 未配置云端登录时复制的是离线可带走的纯文本，不产生不可打开的虚假本机链接；有定位目标时高亮且清晰提示未找到。
- [x] 浏览器回归覆盖以上反例，必要测试补齐；`pnpm verify` 全绿（保留预算阈值）；逐项记录实际改动、偏差、未验证范围。

## 涉及文件（预期）

`apps/web/src/components/rich/*`、`Composer.tsx`、`MemoCard.tsx`、`MemoMenu.tsx`、`MemoList.tsx`、`TagView.tsx`、`SearchOverlay.tsx`、`AttachmentGrid.tsx`、`TopBar.tsx`、`Sidebar.tsx`、`views/{ReviewView,SettingsView}.tsx`、`styles/{base,composer,rich,cards,foundation,desktop}.css`、`design/copy.ts`、`index.html`、测试与任务索引。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：contentEditable 选区/浏览器差异、IME、CSS 预算已接近 15KB；真账号未授权时仅用匿名会话验证公开部分。

## 实际改动与偏差



（完成后补记）
记录与复查体验对照 flomo 补齐：富文本选区/列表切换与格式回填、卡片编辑/菜单定位保持与焦点归还、定位高亮与未找到提示、仅本机纯文本复制且不渲染复制链接、新安装默认浅色且首帧不跳变、空态真实统计与回收站入口、图片替代文本与统一限额文案、触屏 44px 与移动换行、原图查看器固定关闭键与 Esc 归还焦点；新增 e2e/experience.spec.ts（10 用例）。
偏差：移除卡片 content-visibility:auto 与编辑栏快捷键提示（按视觉规范）；copy.ts 超出 600 行，纯模板函数拆至 copyTemplates.ts 再导出；触屏规则合并至 styles/touch.css，设置样式改为打开时注入以守住 15KB CSS 预算；移动端视觉基线 home-mobile-light 已更新。
验证：pnpm verify 通过（CSS 13.2KB / JS 188.3KB）；端到端 23 通过、2 个 @bench 跳过；真实 flomo 登录态、Safari/Firefox 与真机触屏未验证。

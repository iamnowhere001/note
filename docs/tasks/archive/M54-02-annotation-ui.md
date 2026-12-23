# M54-02 · 页边朱批：批注组件、关于批注浮层与首次发送预览

何时读我：实现/评审批注界面与漫步接入时。上游：[`docs/design/llm-annotation.md`](../../design/llm-annotation.md) §1.4/§6/§7/§10、[ADR-0033](../../adr/0033-llm-annotation.md)；依赖：M54-01。

## 目标

用「页边朱批」替换漫步「沿途一问」的虚线框：`AnnotationNote` 共享组件（左竖线 + 衬线正文 + 署名签按钮 + 关于批注浮层 + 操作行），首次发送行内预览，再问一句替换，看本机提示/回到批注，沉默与错误态，设置页哲学小字；`WalkStage` 接入并验证浅/深/移动端与 axe。

## 非目标

- 不新增时间线卡片/回顾/相关笔记入口（P1/P2，另开卡）；不改设置页已有大模型表单字段；不新增依赖；不改本机提示算法。

## 验收清单

- [x] `components/AnnotationNote.tsx` + `styles/annotation.css`：`.annot` 无框、左竖线 `--accent-ring`、衬线正文、署名签按钮、「关于批注」浮层（`useMenuPopover` 锚定、Esc 归还焦点、三行信条 + 本次模型/时间 + 清除这条批注 + 去设置）；状态覆盖默认/请求中/沉默/错误/预览；触屏点击区 ≥44px；`aria-live="polite"`。
- [x] `WalkStage` 的 `WalkMuse`：`llmReady=false` 不读/不显示缓存；首次「请它批注」先出预览（发送对象 + 片段 + 字数；`note.llm.notice.v1` 只拦一次）；沉默显示中性「这一次没有批注。」；失败保留旧批注并给行内错误 + 再试一次；「再问一句」带上一句；「看本机提示 / 回到批注」切换。
- [x] `SettingsLlm`：大模型增强分组总开关说明下方加一行哲学小字（`annotSettingsNote`）。
- [x] `e2e/settings-llm.spec.ts` / `walk.spec.ts` 更新并通过（首预览确认、再问替换、关于浮层、清除单条、关开关零请求且缓存批注消失、axe 0 serious/critical）；浅/深/390px 截图目检。
- [x] `pnpm check`、相关 Playwright、`pnpm verify` 全绿。

## 涉及文件

`apps/web/src/components/AnnotationNote.tsx` `components/walk/WalkStage.tsx` `components/SettingsLlm.tsx`；`styles/annotation.css` `styles/walk.css` `styles/settings.css`；`e2e/settings-llm.spec.ts` `e2e/walk.spec.ts`。

## 实际改动与偏差

页边朱批：新增 AnnotationNote 组件与 styles/annotation.css（左金线 + 衬线正文 + 署名签、关于批注浮层、首次发送预览、沉默/错误态、看本机提示/回到批注、关总开关不读不显示缓存）；WalkStage 接入并移除旧虚线框；SettingsLlm 加哲学小字与 #/settings/smart 深链；e2e/llm-annotation.spec.ts 新增，settings-llm/walk 回归通过，浅深与 390px 截图目检。

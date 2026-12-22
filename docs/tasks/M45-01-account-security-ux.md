# M45-01 · 账号与安全：页面交互与操作体验精修

何时读我：改 `AccountSecurityPanel`、`PasskeysPanel`、`ApiTokensPanel`、`SettingsPrimitives`（行内确认/骨架）或账号安全文案时。上游：体验不变量 E2/E8/E9/E10、`docs/design/visual-system.md`；依赖：M7-03、M7-04、M39-01。

## 目标

在不改变「修改密码 / Passkey / 个人 API Token / 危险操作」四段分组与行布局的前提下，把账号与安全页的操作反馈、错误预防、焦点与读屏体验做到位：密码实时校验与可见切换、Passkey 等待/取消/成功反馈、行内二次确认替代 `window.confirm`、新 Token 聚焦全选与可收起、删除账号页内二次确认。

## 非目标

不改协议、服务端接口与数据结构；不改设置弹窗左右栏结构与其他分类；不新增依赖；不改变密码最短 12 位与 Passkey/Token 服务端语义。

## 验收标准（可测）

- [x] 修改密码：输入即提示「还差 N 位 / 两次输入不一致 / 两次输入一致」；两个输入框可切换明文（`aria-pressed`）；提交中按钮「正在修改…」；成功清空并恢复密文；`aria-invalid` 与 `aria-describedby` 指向状态行。
- [x] 大写锁定开启时在状态行提示；Esc/Enter 行为不破坏现有弹窗键盘圈定。
- [x] Passkey：添加时按钮「等待验证…」且输入禁用；用户取消为中性提示而非红色错误；成功提示带名称并刷新列表；加载用骨架；失败保留重试。
- [x] Passkey 移除与 API Token 撤销：改为行内确认（Esc 只退出确认、回焦触发按钮；确认中「正在移除…/正在撤销…」）；成功后乐观更新列表并刷新。
- [x] API Token：生成中「正在生成…」；新 Token 区块全宽高亮、聚焦并全选；复制成功「已复制」，复制失败自动选中并提示手动复制；「我已保存」收起并回焦名称输入。
- [x] 删除账号：按钮改为「删除账号」→ 页内二次确认（淡红确认块、默认焦点「取消」、Esc 取消并回焦、密码错误回表单并回焦输入框、提交中「正在删除…」）。
- [x] 列表加载改用骨架；`fetchPasskeys/fetchApiTokens` 非 200 走失败态而不是伪装空态；最近使用改相对时间并配图标徽标；占位文案缩短避免桌面端截断。
- [x] `e2e/account-security.spec.ts` 6 例通过（含 axe 无 serious/critical）；`accountSecurity` 校验单测与文案单测通过；`pnpm verify` 全绿。

## 涉及文件（预期）

`apps/web/src/components/{AccountSecurityPanel,PasskeysPanel,ApiTokensPanel,SettingsPrimitives,Icon}.tsx`、`apps/web/src/domain/prefs/accountSecurity.ts`（+test）、`apps/web/src/design/{accountSecurityCopy,settingsCopy,settingsCopy.test}.ts`、`apps/web/src/hooks/{useInlineConfirm,useSettingsList}.ts`、`apps/web/src/api/{api,passkey}.ts`、`apps/web/src/styles/settings.css`、`e2e/account-security.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：Enter 触发页内确认时 Chrome 会把同一次按键派给刚聚焦的按钮（已用 `preventDefault` 防止立刻点掉「取消」）；行内确认的焦点归还用挂载回调实现，需保留 e2e 断言。

## 实际改动与偏差

完成：密码实时校验与明文切换、Passkey 等待/取消/成功反馈、Token 新值聚焦全选/手动复制降级/「我已保存」、三处行内二次确认（默认焦点与回焦按安全级别区分）、列表骨架与失败态、相对时间与图标徽标。
偏差：`passkeyLastUsed/apiTokenLastUsed` 由 `accountLastUsed` 相对时间取代；`fetchPasskeys/fetchApiTokens` 非 200 改为抛错以显示失败重试；不涉及协议与服务端。
验证：web typecheck、单测（accountSecurity/settingsCopy/copy/passkey）、`e2e/account-security.spec.ts` 6 例（含 axe）通过；`pnpm verify` 全绿；浅/深/移动与关键状态截图目检。
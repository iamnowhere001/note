# M200-01 · P0 冗余清理：Android 设置平台判定、复制链接统一、更新横幅与桌面菜单去重

档位：L
何时读我：修 Android 设置页平台判定、卡片「复制链接」格式、Android 更新提示位置、桌面原生菜单/托盘重复入口时。上游：2027-01-02 功能冗余评估 P0；依赖：无（不改协议 / schema / 状态机）。

## 目标
1. 设置页按 `platform` 而非 `store.kind` 判桌面：Android 隐藏桌面快捷键组与全局快捷键预设、网络页改用手机端文案与 Android 更新检查。
2. 卡片「复制链接」统一为可分享的 Web 链接（基于同步服务地址），不再在桌面 / Android 生成 `note://` 深链。
3. 移除 Android 主视口顶部的更新横幅，更新提示只保留在设置 › 关于。
4. 桌面原生菜单移除「打开主窗口 / 快捷记录」重复项；托盘按平台只保留与左键互补的一项。

## 非目标
不改同步协议、数据模型、卡片内容与深链 `note://note` 的唤起能力；不移除 Android 分享 / 快捷方式 / 通知 / 底部输入；不改桌面快捷记录小窗与一键部署（P1 再议）；不改快捷键目录与「按一下试试」。

## 规模说明
- 为何不拆：四项都是评估 P0 的「重复入口 / 平台错配」清理，彼此独立但同属一次冗余收口；拆开会多张卡与多次全量门。按拆解表顺序逐项红→绿，每步可单独回滚。
- 回滚顺序：先恢复 `SettingsView` 的 `desktop` 直传与 `SettingsNetwork`/`SettingsShortcuts` 分支，再恢复 `tauri.ts` 的 `note://`、`AppViewport` 横幅与 `menu.rs`/`tray.rs` 菜单项。
- 每步验证：单测 + 目标 E2E（`shortcuts` / `settings-network` / `settings-platform` / `mobile-system`）+ `pnpm check`；Rust 改动用 `pnpm test:desktop`；收尾 `pnpm verify` + `pnpm verify:full`。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | Android 设置平台判定：新增 `desktopSettingsEnabled(desktop, platform)`；`SettingsView` 传有效桌面值；`SettingsShortcuts` / `SettingsNetwork` 按平台分支与文案；Android 网络页触发 `checkAndroidUpdate` | `design/platformCopy.ts`、`design/platformCopy.test.ts`、`design/networkCopy.ts`、`views/SettingsView.tsx`、`components/settings/SettingsShortcuts.tsx`、`SettingsNetwork.tsx`、`e2e/mobile-system.spec.ts`、`e2e/shortcuts.spec.ts` | 单测 + E2E | 无 |
| 2 | 复制链接统一：`app/noteLink.ts` 纯函数（服务地址优先、Web 同源次之、回退 hash）+ `tauri.ts` 接入 + 单测 | `app/noteLink.ts`（新）、`app/noteLink.test.ts`（新）、`app/tauri.ts` | 单测 + `pnpm check` | 无 |
| 3 | 移除 Android 更新横幅：删组件与渲染、清 `dismissAndroidUpdate` 与专属文案；E2E 改为「关于页提示、顶部无横幅」 | `app/AppViewport.tsx`、`components/shell/AndroidUpdateBanner.tsx`（删）、`hooks/useAndroidUpdate.ts`、`hooks/useAndroidUpdate.test.ts`、`design/androidCopy.ts`、`e2e/mobile-system.spec.ts` | 单测 + E2E | 无 |
| 4 | 桌面菜单 / 托盘去重：`menu.rs` 去自定义项、`lib.rs` 去菜单事件、`tray.rs` 按平台保留互补项 + 纯函数测试 | `apps/desktop/src-tauri/src/menu.rs`、`lib.rs`、`quick/tray.rs` | `pnpm test:desktop` | 无 |
| 5 | 收尾：全量门、卡片证据、CHANGELOG、`close-card` | 本卡、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify` + `pnpm verify:full` | 1–4 |

## 验收标准（可测）
- [x] Android 壳设置 › 快捷键不出现桌面端分组与快捷记录预设，也不出现网页版提示；Web 与桌面行为不变
- [x] Android 壳设置 › 网络与隐私显示手机端更新 / 代理说明，不出现桌面端文案；重新开启自动检查触发 Android 更新检查
- [x] 复制链接在桌面 / Android 生成基于同步服务地址的 `https://…/#/note/<id>`（无服务地址回退 `#/note/<id>`），Web 仍为同源链接；任何端都不再生成 `note://` 复制结果
- [x] Android 发现新版本时主视口顶部不出现横幅；设置 › 关于仍展示「发现新版本」并可经 `open_url` 去下载
- [x] 桌面原生菜单不再含「打开主窗口 / 快捷记录」；托盘菜单 macOS 只保留「打开主窗口」、Windows 只保留「快捷记录」，均保留回顾状态与退出
- [ ] 相关单测、目标 E2E、`pnpm check`、`pnpm test:desktop`、`pnpm verify`、`pnpm verify:full` 通过

## 验收证据（L 档必填）
- 单测：`pnpm --filter @note/web exec vitest run src/design/platformCopy.test.ts src/app/noteLink.test.ts src/hooks/useAndroidUpdate.test.ts src/design/networkCopy.test.ts src/design/copy.test.ts` → 5 文件 36 通过（含新增 `desktopSettingsEnabled`、`noteShareLink` 与 `noteLink` 桌面 / Android / Web 接线用例）。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts --project=chromium e2e/mobile-system.spec.ts e2e/shortcuts.spec.ts e2e/settings-network.spec.ts e2e/settings-platform.spec.ts` → 15 passed（新增 Android 设置页平台分支用例；Android 更新用例改为「顶部无横幅、关于页可下载」；Web / macOS 设置用例保持通过）。
- Rust：`pnpm test:desktop` → clippy 通过 + 30 passed（新增 `tray_menu_keeps_only_complementary_entry`）。
- 守卫：`pnpm verify:guards` → GUARDS_OK（3143 文件 / 454 文档）。
- 质量门：`pnpm check` 在本卡改动完成时（21:46）曾全绿；随后工作区出现并发未提交改动（`AccountSecurityPanel` / `SettingsSync` / `SettingsSyncConnected` / `SettingsView` 账号入口，非本卡），导致 `tsc` 报 `SettingsSyncConnected.tsx` 缺 `onOpenAccount` 解构与 `COPY.syncAccountManage` 缺失；本卡文件自身无类型错误。`pnpm verify` / `pnpm verify:full` 因此暂未通过，待并发改动收敛后复跑。

## 实际改动与偏差
- 设置平台判定：`platformCopy.ts` 新增 `desktopSettingsEnabled(desktop, platform)`；`SettingsView` 用它给 `SettingsShortcuts` / `SettingsNetwork` 传有效桌面值；`SettingsShortcuts` 增 `platform` 入参、网页版提示仅 `platform === 'web'` 显示；`SettingsNetwork` 增 `platform` 入参、Android 用新增 `autoUpdateDescAndroid` / `proxyDescAndroid`，开启自动检查时调 `checkAndroidUpdate(true)`。
- 复制链接：新增 `app/noteLink.ts`（`noteShareLink`：服务地址 → Web 同源 → `#/note/<id>`，拒绝非 http(s) 基址）；`app/tauri.ts` 的 `noteLink` 读取 `note.serverBase` 与 Web 同源，不再生成 `note://`。
- Android 更新：删除 `components/shell/AndroidUpdateBanner.tsx` 与 `AppViewport` 渲染；`useAndroidUpdate` 去掉 `dismissed` / `dismissAndroidUpdate`；`androidCopy.ts` 删除横幅专属文案；单测与 `e2e/mobile-system.spec.ts` 同步为「仅关于页提示」。
- 桌面菜单：`menu.rs` 移除 `MENU_MAIN` / `MENU_CAPTURE` 与「打开主窗口 / 快捷记录」菜单项，保留编辑 / 窗口 / 全屏；`lib.rs` 移除 `on_menu_event`；`tray.rs` 新增 `tray_secondary_item(macos)`，macOS 托盘只留「打开主窗口」、其他平台只留「快捷记录」。
- 偏差：工作区存在并发未提交改动（账号入口），本卡未触碰其文件；`SettingsView` 同时含双方改动，未覆盖对方内容。`pnpm verify` / `verify:full` 未绿原因见验收证据。

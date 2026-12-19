# Agent 质量度量日志

> 何时读我：每张任务卡完成后追加一行（≤ 1 分钟）；月度回顾只看三列：返工轮次、人工介入原因、逃逸缺陷。
> 目标参考：中位总 token ≤ 30k（> 80k 复盘拆卡）；`pnpm verify` 首轮通过率 ≥ 50% 且上升；返工轮次中位 ≤ 3；逃逸缺陷 ≤ 1/月；`verify` ≤ 15s（本地）/ CI ≤ 10 分钟。

| 日期 | 任务卡 | 总 token（输入+输出） | verify 首轮通过 | 返工轮次 | 人工介入原因 | 逃逸缺陷（合入后） | verify 时长 | 备注 |
|---|---|---|---|---|---|---|---|---|
| 2026-12-19 | M0-01–M0-04（一次长会话） | 未计量（单会话跨卡，违反一卡一会话，已记录为反面教材） | 否 | 6+ | 环境无 cargo/rustc；pnpm 12 allowBuilds 变更 | 无（尚未合入） | ~20s | 首次搭建从 0 到垂直切片；后续严格一卡一会话 |
| 2026-12-19 | M0-06 + M1-01–M1-03（M1 本地核心） | 未计量 | 否（中途修测试断言与 worker 打包/OPFS 主线程限制） | 5 | 发现 sqlite-wasm OPFS VFS 必须跑在 Worker、sahpool 容量单位为文件槽位；环境无 cargo/rustc | 无（尚未合入） | ~25s | 浏览器 Chromium headless 冒烟：OPFS 持久化、localStorage 迁移、标签补全/合并、FTS 搜索、ZIP 导出导入、多标签接管全通过；Safari/Firefox/配额写满/Rust 桌面端未获取并已记录 |
| 2026-12-19 | M1-05 视觉系统 | 未计量 | 否（typecheck 未用图标 + 两处 CSS/布局细节返工） | 3 | 环境 PATH 无 pnpm，用 `corepack pnpm` 临时垫片运行 verify | 无（尚未合入） | 3.5s | CSS gzip 5.3 → 8.0KB；首屏 JS 163.4KB；截图对比基线（浅/深/移动/搜索/统计/设置）；色板与测试阈值未动 |
| 2026-12-19 | M4-01 flomo HTML 导入 | 未计量 | 否（App.tsx 超 400 行守卫返工一次；环境 rustup 无默认工具链导致直接运行 test:contract 失败，与本卡无关） | 1 | 本机 `~/.cargo/bin/cargo` 为 rustup shim 但无默认 toolchain；以空 HOME 让脚本按设计跳过 Rust 契约测试后其余全绿（Rust 未验证） | 无（尚未合入） | ~2s（Rust 跳过） | 8 条 flomo 单测；首屏 JS 169.2KB（flomo 解析 chunk 3.15KB 懒加载）、CSS 7.8KB；未跑真实浏览器冒烟 |
| 2026-12-19 | M1-06 多级标签 | 未计量 | 是 | 0 | 无 | 无（尚未合入） | ~3s | 5 条标签树单测；首屏 JS 170.4KB、CSS 8.0KB；headless Chromium 冒烟验证树展开、父级聚合 3 张、仅此标签 1 张与面包屑；未提交（工作区另有 Rust/desktop 改动） |
| 2026-12-19 | M1-08 主页面 flomo 式体验优化 | 未计量 | 是 | 0 | 无 | 无（尚未合入） | ~3s | `MemoList` 拆为 `MemoList`/`MemoCard`/`MemoMenu`；3 条新单测（共 70）；首屏 JS 175.7KB、CSS 8.7KB；headless Chromium 核对浅/深/移动、菜单键盘与复制、标签页自动补标签；未提交（工作区含 M1-06/M1-04 改动） |
| 2026-12-19 | M1-04 桌面端本地模式 | 未计量 | 否（Rust 1 处 ErrorCode 编译错误 + 1 处测试排序断言；rustup 安装被网络卡住后改 USTC 镜像；cargo 拉 crates.io 超时后改 USTC 稀疏索引；guard 扫描 target 后统一 target-dir 到仓库根） | 5 | 用户确认安装 Rust 工具链；本机 crates.io/static.rust-lang.org 直连极慢，配置了 `~/.cargo/config.toml` USTC 镜像 | 无（尚未合入） | ~3s（不含首次 cargo 编译） | Rust 13 项契约 + TS 16 项（含 SQL parity）；构建 `Note.app` debug 包（34MB）；真实 GUI 验证记录/搜索/导出 ZIP/重启持久化与本地模式设置页；`lsof` 无网络连接；首屏 JS 169.2KB；release/dmg 未获取 |
| 2026-12-19 | M1-07 标签操作 | 未计量 | 否（App.tsx 超 400 行一次，拆 useShortcuts；补图标预设 1 次） | 1 | 无 | 无（尚未合入） | ~3s | 13 条新单测（tagMeta 6 + tagActions 7）+ tagTree/copy 扩展；首屏 JS 174.7KB、CSS 8.4KB；headless Chromium 冒烟验证置顶持久化、编辑名称/图标、移动、删除+撤销、含子标签删除与刷新持久化 |
| 2026-12-19 | M1-09 侧栏顶部 flomo 化 | 未计量 | 否（view.ts 超 400 行一次，拆 heat.ts；heat.ts 漏 import 一次） | 2 | 无 | 无（尚未合入） | 见备注 | 2 条 heatWeeks 单测（Web 共 78 项）；CSS 8.7KB、JS 177.5KB；headless Chromium 核对浅/深/移动；工作区并行改动致 `pnpm verify` 的 guards（engine.ts 410 行）与 typecheck（backup.test.ts）未过，其余全绿 |
| 2026-12-19 | M2-01–M2-05 同步与云（一次会话跨卡） | 未计量 | 否（guards engine.ts 410 行一次；typecheck 2 处；旧测试语义随 ADR-0008 更新） | 3 | 无 | 无（尚未合入） | 见备注 | Worker 33 + Sync 20 + Web 86 + Core；首屏 JS 184.7KB / CSS 9.0KB；真实 Cloudflare 账号、R2 恢复实跑、Tauri 真机 GUI 双端与远端附件浏览器联调未获取并已记录；headless Chromium 选图/缩略图/灯箱/设置页冒烟通过；桌面端仍本地模式 |
| 2026-12-19 | M3-01–M3-03 回顾与快捷记录（一次会话跨卡） | 未计量 | 否（Rust 2 处 Mutex guard 生命周期错误；任务卡一次；`SettingsView` 拆组件避免超行） | 2 | 无（真机 GUI 走查受屏幕录制/辅助功能权限限制） | 无（尚未合入） | ~15s | Core 40（新增 review 5）+ Web 91（新增 reviewPrefs 5）；Rust 契约 13；桌面 debug app 38.65MiB 构建通过；headless Chromium 冒烟 17/17（小窗深链预填/草稿/标签补全/⌘Enter/600ms 收起、设置页回顾偏好、回顾页偏好/换一批盐值/内联范围设置）；首屏 JS 188.8KB / CSS 9.1KB；未获取：托盘/快捷键/失焦隐藏/深链的可视化真机走查 |

| 2026-12-19 | M4-02 设置页双栏改造 | 未计量 | 是（typecheck 1 处未用 import 先修；截图走查发现移动端 sticky 被 overflow:hidden 偏移、已连接页漏拉设备/备份、移动端账号行换行，修复后复测） | 3 | 无 | 无（尚未合入） | ~15s | Web 单测 97 项（新增 settingsNav 5 + reviewPrefs 1）；首屏 CSS 10.9KB / JS 192.5KB；headless Chromium 17 张截图核对浅/深、1440/900/390、未登录/已登录（mock API）/提醒开关态 |
| 2026-12-19 | M4-03 视觉与交互精修（纸 · 墨 · 金 v2） | 未计量 | 是（截图走查发现卡片菜单被下一卡遮挡、移动端标签补全浮层遮住「记下」、移动端热力从最旧月份开始且月度标签换行，均已修复并复测） | 4 | 无 | 无（尚未合入） | ~25s | `pnpm verify` 全绿：guards 214 文件；Web 99 项（新增 `sideCharStat` 2 项）、core 40、sync 20、worker 33、local-db 16、contract 用例全过；首屏 CSS 12.2KB / JS 192.9KB；headless Chromium 浅/深 × 桌面/移动 20 张截图核对 |
| 2026-12-19 | M4-04 macOS 桌面端原生体验精修 | 未计量 | 是（setup 阶段 `available_monitors()` 为空致恢复失效；`show_main` 未收小窗致 `note://note` 激活时小窗抢焦点；StrictMode 双调用丢深链/丢队列；小窗快捷键提示被 `sm:inline` 隐藏） | 4 | 无（屏幕截图与 System Events 辅助功能被拒，改用 CoreGraphics 窗口列表 + `open note://` 真机核对） | 无（尚未合入） | ~35s | `pnpm verify` 全绿（守卫 221 文件，Web 103 项含 `captureSize` 4 项、core 40、sync 20、worker 33、local-db 16、contract 全过；首屏 JS 193.5KB / CSS 12.5KB）；Rust 单测 7 项（新增 `window_state` 6 + `clamp_capture_height` 1）；headless Chromium 冒烟 14/14；debug `Note.app` 38.80MiB 构建通过，真机核对窗口态落盘/越界夹紧/`note://capture` 右上角弹出/长文本 260→460 且锚点不漂移/短文本回 260/`note://note` 收起小窗；未获取：原生菜单与托盘图标外观的可视走查 |

## 月度回顾模板（15 分钟）

1. 哪条红线是本周期人工发现的？→ 补一条守卫或测试。
2. 哪类任务 token 超标？→ 拆卡或拆文件。
3. 哪条文档超过 3 个月没人链接？→ 删除或合并。

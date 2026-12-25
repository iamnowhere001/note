# M92-02 · 本地偏好存储工厂：收敛重复的 localStorage 样板

何时读我：改 `apps/web/src/domain/prefs/localPref.ts` 或 `domain/{prefs,notes,search,review}` 下的本机偏好模块时。

## 背景与痛点
- `networkPrefs` / `smartPrefs` / `llmPrefs` 各自复制了同一套「安全取 localStorage + listeners Set + notify + 'on'/'off' 读写」样板（三份几乎逐行相同，仅默认值不同）。
- `fontPrefs` / `homeViewPrefs` / `searchPrefs` / `reviewPrefs` 各自复制「getItem → JSON.parse → normalize → 异常回退 → setItem(JSON)」读写；全仓另有 15+ 份同形态 `defaultStorage()`。
- 新增一个本机偏好要抄 40 行样板，默认值/异常回退容易写歪。

## 目标
1. 新增 `domain/prefs/localPref.ts`：`PrefStorage`、`defaultPrefStorage()`、`createPrefChannel()`、`createLocalFlag(key, defaultValue, channel?)`（'on'/'off' 开关，缺省/坏值/异常回退默认值，写入后通知）与 `createLocalJsonPref(key, normalize, fallback)`（读-解析-归一化-回退 + 写入归一化 JSON，异常安全）。
2. 迁移 `networkPrefs`、`smartPrefs`、`llmPrefs` 的开关与订阅样板到 `createLocalFlag` + 共享 channel；迁移 `fontPrefs`、`homeViewPrefs`、`searchPrefs`、`reviewPrefs` 的读写到 `createLocalJsonPref`。
3. 各模块公开 API、存储键名、存储值格式、默认值与订阅语义完全不变，既有测试不改一行仍全绿。

## 非目标
不迁移按 map 存多 tag 的 `tagView`/`tagTreeState`、直接存字符串的 `shortcutPrefs` 与 `capture/dictation`、走 local_meta 的 `docs/prefs`；不改任何默认值或键名；不新增依赖。

## 验收标准（可测）
- [x] 新增 `domain/prefs/localPref.test.ts`：默认值（开/关）、'on'/'off' 写读、坏值回退、存储异常读写不抛、共享 channel 通知与取消订阅、JSON 偏好解析失败/缺省/写入异常回退
- [x] `networkPrefs.ts` / `smartPrefs.ts` / `llmPrefs.ts` 不再各自定义 `defaultStorage` / `listeners` / `notify` / `readOn` / `writeFlag` 样板
- [x] `fontPrefs.ts` / `homeViewPrefs.ts` / `searchPrefs.ts` / `reviewPrefs.ts` 不再各自手写 JSON 解析回退读写，改走 `createLocalJsonPref`
- [x] 既有偏好单测（llm/network/smart/font/homeView/search/review）全部通过且测试文件未改动（`git diff --stat` 无测试改动）
- [x] `pnpm check` 与 `pnpm verify` 通过

## 涉及文件（预期）
- 新增：`apps/web/src/domain/prefs/localPref.ts`、`localPref.test.ts`
- 修改：`apps/web/src/domain/prefs/{networkPrefs,smartPrefs,llmPrefs,fontPrefs}.ts`、`domain/notes/homeViewPrefs.ts`、`domain/search/searchPrefs.ts`、`domain/review/reviewPrefs.ts`
- 文档：`docs/tasks/M92-02-local-pref-factory.md`、`docs/tasks/README.md`

## 规模 / 风险
约 10 文件 / −120 行（净减少）；风险：存储值格式与默认值必须逐项不变（network/smart 默认开、llm 默认关、JSON 偏好归一化后写回）。

## 验收证据
- 先红：`pnpm --filter @note/web exec vitest run src/domain/prefs/localPref.test.ts` 失败（`./localPref.ts` 不存在）→ 绿：6 用例通过
- 偏好回归：`vitest run src/domain/prefs src/domain/notes/homeViewPrefs.test.ts src/domain/search/searchPrefs.test.ts src/domain/review/reviewPrefs.test.ts src/domain/review/reviewRhythm.test.ts` → 13 文件 64 用例通过；既有测试文件 0 改动
- 样板复核：network/smart/llm/font/search/homeView 内已无 `defaultStorage` / `readOn` / `writeFlag` / `JSON.parse`；reviewPrefs 仅余结构化 map 读取（`readReviewedDates`）与独立订阅集合，未在本卡范围
- 质量门：`pnpm check`（12 tasks successful，0 warnings/0 errors）；`pnpm verify` → VERIFY_OK（16.6s）
- 规模：9 文件，+96/−261（另有新文件 `localPref.ts` 103 行、`localPref.test.ts`）

## 实际改动与偏差


新增 `domain/prefs/localPref.ts`：`PrefStorage`、`defaultPrefStorage`、`createPrefChannel`、`createLocalFlag`（'on'/'off'，缺省/坏值/异常回退默认值）、`createLocalJsonPref`（解析→归一化→回退，写入前归一化）。
迁移 networkPrefs/smartPrefs/llmPrefs 到 `createLocalFlag` + 共享 channel（保留原公开函数与订阅语义，存储键与值不变）；迁移 fontPrefs/homeViewPrefs/searchPrefs/reviewPrefs 到 `createLocalJsonPref`。
偏差：无（未迁移 tagView/tagTreeState/shortcutPrefs/docs prefs）。
新增 domain/prefs/localPref.ts（开关与 JSON 偏好工厂），迁移 7 个本机偏好模块，删除约 165 行重复 localStorage 样板。

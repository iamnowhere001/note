/** 启动阶段占位文案（main.tsx 在 React 挂载前使用）；并入 copy.ts 统一出口。 */
export const BOOT_COPY = {
  opening: '正在打开本地数据…',
  waiting: '另一个标签页正在使用本地数据，关闭它后这里会自动接管…',
  migrating: '正在迁移旧版本地数据…',
  ready: '正在打开本地数据…',
  fallback: '正在打开本地数据…',
  rootMissing: '找不到 #root 挂载点',
} as const;

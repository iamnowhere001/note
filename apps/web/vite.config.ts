import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const requireFromLocalDb = createRequire(new URL('../../packages/local-db/package.json', import.meta.url));

function sqliteWasmDist(): string {
  return join(dirname(requireFromLocalDb.resolve('@sqlite.org/sqlite-wasm/package.json')), 'dist');
}

/** 浏览器运行时实际加载的 sqlite-wasm 文件：node.mjs（Node 入口）/ *.d.mts（类型）/ LICENSE.md 不进 dist 与离线壳清单 */
function isRuntimeWasmAsset(name: string): boolean {
  if (name === 'node.mjs' || name.endsWith('.d.mts') || name.endsWith('.md')) return false;
  return /\.(mjs|js|wasm)$/.test(name);
}

const MIME: Record<string, string> = {
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
};

/**
 * sqlite-wasm 静态资源插件：开发时从 node_modules 提供 /sqlite-wasm/*，构建时复制到 dist/sqlite-wasm/。
 * 不进入首屏 JS bundle（首屏预算只统计 dist/assets），由 bootstrap 按需动态加载。
 */
function sqliteWasmAssets(): Plugin {
  let outDir = 'dist';
  return {
    name: 'note-sqlite-wasm-assets',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    configureServer(server) {
      const dist = sqliteWasmDist();
      server.middlewares.use('/sqlite-wasm/', (req, res, next) => {
        const file = decodeURIComponent((req.url ?? '').split('?')[0] ?? '').replace(/^\/+/, '');
        if (!file || file.includes('..')) return next();
        try {
          const body = readFileSync(join(dist, file));
          const ext = file.slice(file.lastIndexOf('.'));
          res.setHeader('content-type', MIME[ext] ?? 'application/octet-stream');
          res.end(body);
        } catch {
          next();
        }
      });
    },
    closeBundle() {
      const dist = sqliteWasmDist();
      const target = join(outDir, 'sqlite-wasm');
      mkdirSync(target, { recursive: true });
      for (const name of readdirSync(dist)) {
        if (isRuntimeWasmAsset(name)) copyFileSync(join(dist, name), join(target, name));
      }
    },
  };
}

const APP_VERSION: string = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

/** 更新日志静态资源：开发时提供 /changelog.md，构建时把仓库根 CHANGELOG.md 复制到 dist/（设置页按需读取，不占 JS 预算） */
function changelogAsset(): Plugin {
  let outDir = 'dist';
  const src = new URL('../../CHANGELOG.md', import.meta.url);
  return {
    name: 'note-changelog-asset',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use('/changelog.md', (_req, res) => {
        res.setHeader('content-type', 'text/markdown; charset=utf-8');
        res.end(readFileSync(src));
      });
    },
    closeBundle() {
      copyFileSync(src, join(outDir, 'changelog.md'));
    },
  };
}

/**
 * PWA 离线壳构建插件：生成 dist/sw-assets.json 预缓存清单，并把构建哈希注入 dist/sw.js，
 * 让每次发版都会触发 Service Worker 更新缓存版本；清单生成在全部构建产物落盘后执行。
 */
function pwaAssets(): Plugin {
  return {
    name: 'note-pwa-assets',
    closeBundle() {
      const dist = 'dist';
      const swPath = join(dist, 'sw.js');
      if (!existsSync(swPath)) return;
      const skip = new Set(['sw.js', 'sw-assets.json', 'version.json', '_headers', 'manifest.json']);
      const assets: string[] = [];
      const walk = (dir: string, rel: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const childRel = rel ? `${rel}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            // 思维工具静态内容（/tools）与 iOS 启动图（/splash，由系统原生读取）：不进安装预缓存
            if (rel === '' && (entry.name === 'tools' || entry.name === 'splash')) continue;
            walk(join(dir, entry.name), childRel);
          } else if (!(rel === '' && skip.has(entry.name))) {
            assets.push(`/${childRel}`);
          }
        }
      };
      walk(dist, '');
      assets.sort();
      const build = createHash('sha256').update(assets.join('\n')).digest('hex').slice(0, 12);
      writeFileSync(join(dist, 'sw-assets.json'), `${JSON.stringify({ build, assets })}\n`);
      writeFileSync(swPath, readFileSync(swPath, 'utf8').replace('__SW_BUILD__', build));
    },
  };
}

export default defineConfig({
  define: { __NOTE_VERSION__: JSON.stringify(APP_VERSION) },
  // 截图 / e2e 等并行的第二个 Vite 实例可用环境变量换独立缓存目录，避免与 5173 的 dev server 争用 node_modules/.vite
  cacheDir: process.env.NOTE_VITE_CACHE_DIR ?? 'node_modules/.vite',
  build: {
    manifest: 'manifest.json',
    rollupOptions: {
      output: {
        // 按需加载的分块输出到 dist/chunks（与 sqlite-wasm/、changelog.md 一样不属于首屏资产）
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    sqliteWasmAssets(),
    changelogAsset(),
    {
      name: 'note-version-json',
      closeBundle() {
        writeFileSync(join('dist', 'version.json'), `${JSON.stringify({ version: APP_VERSION })}\n`);
      },
    },
    pwaAssets(),
  ],
  server: {
    // macOS 下默认 localhost 只绑定 ::1，127.0.0.1 会连不上；监听全部地址，本机（localhost/127.0.0.1）与局域网真机都可访问
    host: true,
    port: 5173,
    // 端口被占（比如上一次残留的 Vite 进程）时直接报错，不静默换到 5174 导致浏览器还连着旧服务
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // CI 2 核 runner 上 check 与其他校验任务并发时会有 CPU 抢占，5s 默认值出现过纯内存用例偶发超时
    testTimeout: 20_000,
  },
});

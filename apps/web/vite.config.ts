import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const requireFromLocalDb = createRequire(new URL('../../packages/local-db/package.json', import.meta.url));

function sqliteWasmDist(): string {
  return join(dirname(requireFromLocalDb.resolve('@sqlite.org/sqlite-wasm/package.json')), 'dist');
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
      for (const name of readdirSync(dist)) copyFileSync(join(dist, name), join(target, name));
    },
  };
}

const APP_VERSION: string = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

export default defineConfig({
  define: { __NOTE_VERSION__: JSON.stringify(APP_VERSION) },
  plugins: [react(), tailwindcss(), sqliteWasmAssets(), {
    name: 'note-version-json',
    closeBundle() {
      writeFileSync(join('dist', 'version.json'), `${JSON.stringify({ version: APP_VERSION })}\n`);
    },
  }],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

import { app } from './app.ts';
import { handleMaintenance } from './maintenance.ts';
import { ensureSchema } from './migrate.ts';
import type { Env } from './types.ts';

/** Cron（每 10 分钟）：自动迁移后执行一步维护（回收站清理、revision/changes 裁剪、过期回执与配对链接、孤儿附件） */
export async function runScheduled(env: Env): Promise<void> {
  await ensureSchema(env.DB);
  await handleMaintenance(env);
}

export { app };

interface ScheduledContext {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> | Response {
    return app.fetch(request, env);
  },
  scheduled(_controller: unknown, env: Env, ctx: ScheduledContext): void {
    ctx.waitUntil(
      runScheduled(env).catch((err: unknown) => {
        console.error('scheduled_maintenance_error', err);
      }),
    );
  },
};

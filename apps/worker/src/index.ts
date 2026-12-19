import { app } from './app.ts';
export { app };

export default {
  fetch(request: Request, env: import('./types.ts').Env): Promise<Response> | Response {
    return app.fetch(request, env);
  },
};

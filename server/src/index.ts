import { env } from './config/env.js';
import { createApp } from './app.js';
import { initStore } from './db/store.js';

await initStore();

createApp().listen(env.port, () => {
  console.log(`[sevai] api listening on http://localhost:${env.port}  (mcp at /mcp)`);
});

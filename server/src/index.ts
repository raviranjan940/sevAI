import { env } from './config/env.js';
import { createApp } from './app.js';

createApp().listen(env.port, () => {
  console.log(`[sevai] api listening on http://localhost:${env.port}  (mcp at /mcp)`);
});

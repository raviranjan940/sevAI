import { env } from './config/env.js';
import { createApp } from './app.js';
import { initStore } from './db/store.js';
import { refreshHostedModels } from './modules/ai/catalog.js';

await initStore();
// Load Groq's model list so the built-in models show their exact names.
await refreshHostedModels(true);

createApp().listen(env.port, () => {
  console.log(`[sevai] api listening on http://localhost:${env.port}  (mcp at /mcp)`);
});

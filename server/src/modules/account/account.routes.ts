import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/store.js';
import type { AppId, ProviderId } from '../../db/types.js';
import { encrypt, hashToken, mask, newId, randomToken } from '../../lib/crypto.js';
import { HttpError, parse, route } from '../../lib/http.js';
import { requireUser } from '../../middleware/auth.js';
import { env } from '../../config/env.js';
import { defaultBuiltIn, hostedModels, hostedReady, isHostedModel, LITE_ID } from '../ai/catalog.js';
import { PROVIDERS, settingsFor } from '../ai/index.js';
import { usageToday } from '../chat/chat.service.js';
import { revoke } from '../integrations/tokens.js';
import { allTools, decideApproval } from '../tools/registry.js';
import { seedWorkspace } from '../workspace/seed.js';

export const accountRouter = Router();
accountRouter.use(requireUser);

const own = <T extends { userId: string }>(list: T[], userId: string) => list.filter((x) => x.userId === userId);

// ---------------- Apps (connections) ----------------
export const APPS: { id: AppId; name: string; blurb: string }[] = [
  { id: 'mail', name: 'Mail', blurb: 'Read, search, draft and send email.' },
  { id: 'calendar', name: 'Calendar', blurb: 'See your day, plan events, send invites.' },
  { id: 'drive', name: 'Drive', blurb: 'Find and read files and spreadsheets.' },
  { id: 'docs', name: 'Docs', blurb: 'Write new documents from a chat.' },
  { id: 'tasks', name: 'Tasks', blurb: 'Keep a to-do list that sevAi can update.' },
  { id: 'chat', name: 'Team chat', blurb: 'Catch up on channels and post updates.' },
];

accountRouter.get('/apps', (req, res) => {
  const connections = own(db.data.connections, req.user!.id).map(({ tokenEnc: _t, ...c }) => c);
  const tools = allTools.map(({ name, app, title, description }) => ({ name, app, title, description }));
  res.json({ apps: APPS, connections, tools });
});

accountRouter.post(
  '/apps',
  route((req, res) => {
    const body = parse(
      z.object({ app: z.enum(['mail', 'calendar', 'drive', 'docs', 'tasks', 'chat']), space: z.string().trim().min(1).max(30), account: z.string().trim().max(120).optional() }),
      req.body,
    );
    const userId = req.user!.id;
    if (own(db.data.connections, userId).some((c) => c.app === body.app && c.space.toLowerCase() === body.space.toLowerCase())) {
      throw new HttpError(409, `You already have ${body.app} connected in "${body.space}".`, 'duplicate');
    }
    // Sample connection over the private sample workspace. Live accounts come in through /api/oauth/start.
    const c = {
      id: newId('con'),
      userId,
      app: body.app,
      space: body.space,
      account: body.account || req.user!.email,
      tokenEnc: encrypt(`demo:${randomToken(8)}`),
      demo: true,
      createdAt: new Date().toISOString(),
    };
    db.data.connections.push(c);
    db.save();
    const { tokenEnc: _t, ...safe } = c;
    res.status(201).json({ connection: safe });
  }),
);

accountRouter.delete(
  '/apps/:id',
  route(async (req, res) => {
    const conn = db.data.connections.find((c) => c.id === req.params.id && c.userId === req.user!.id);
    if (conn) {
      await revoke(conn);
      db.data.connections = db.data.connections.filter((c) => c !== conn);
      db.save();
    }
    res.json({ ok: true });
  }),
);

accountRouter.post('/apps/reset-sample', (req, res) => {
  seedWorkspace(req.user!);
  res.json({ ok: true });
});

// ---------------- API keys ----------------
accountRouter.get('/keys', (req, res) => {
  res.json({ keys: own(db.data.apiKeys, req.user!.id).map(({ hash: _h, ...k }) => k) });
});

accountRouter.post(
  '/keys',
  route((req, res) => {
    const { label } = parse(z.object({ label: z.string().trim().min(1).max(40) }), req.body);
    const secret = `sev_${randomToken(24)}`;
    const key = { id: newId('key'), userId: req.user!.id, label, hash: hashToken(secret), preview: mask(secret), createdAt: new Date().toISOString(), lastUsedAt: null };
    db.data.apiKeys.push(key);
    db.save();
    const { hash: _h, ...safe } = key;
    // The full key is shown once, here.
    res.status(201).json({ key: safe, secret });
  }),
);

accountRouter.delete('/keys/:id', (req, res) => {
  db.data.apiKeys = db.data.apiKeys.filter((k) => !(k.id === req.params.id && k.userId === req.user!.id));
  db.save();
  res.json({ ok: true });
});

// ---------------- Memory ----------------
accountRouter.get('/memories', (req, res) => {
  res.json({ memories: own(db.data.memories, req.user!.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
});

accountRouter.post(
  '/memories',
  route((req, res) => {
    const { text } = parse(z.object({ text: z.string().trim().min(1).max(500) }), req.body);
    const m = { id: newId('mem'), userId: req.user!.id, text, createdAt: new Date().toISOString() };
    db.data.memories.push(m);
    db.save();
    res.status(201).json({ memory: m });
  }),
);

accountRouter.delete('/memories/:id', (req, res) => {
  db.data.memories = db.data.memories.filter((m) => !(m.id === req.params.id && m.userId === req.user!.id));
  db.save();
  res.json({ ok: true });
});

// ---------------- Skills ----------------
const skillSchema = z.object({
  name: z.string().trim().min(1).max(60),
  trigger: z.string().trim().min(1).max(200),
  instructions: z.string().trim().min(1).max(4000),
  enabled: z.boolean().optional(),
});

accountRouter.get('/skills', (req, res) => {
  res.json({ skills: own(db.data.skills, req.user!.id) });
});

accountRouter.post(
  '/skills',
  route((req, res) => {
    const body = parse(skillSchema, req.body);
    const s = { id: newId('skl'), userId: req.user!.id, ...body, enabled: body.enabled ?? true, createdAt: new Date().toISOString() };
    db.data.skills.push(s);
    db.save();
    res.status(201).json({ skill: s });
  }),
);

accountRouter.patch(
  '/skills/:id',
  route((req, res) => {
    const s = db.data.skills.find((x) => x.id === req.params.id && x.userId === req.user!.id);
    if (!s) throw new HttpError(404, 'No such skill.');
    Object.assign(s, parse(skillSchema.partial(), req.body));
    db.save();
    res.json({ skill: s });
  }),
);

accountRouter.delete('/skills/:id', (req, res) => {
  db.data.skills = db.data.skills.filter((s) => !(s.id === req.params.id && s.userId === req.user!.id));
  db.save();
  res.json({ ok: true });
});

// ---------------- AI settings ----------------
const publicSettings = (userId: string) => {
  const { keyEnc: _k, ...s } = settingsFor(userId);
  return s;
};

accountRouter.get('/settings', (req, res) => {
  res.json({
    settings: publicSettings(req.user!.id),
    providers: PROVIDERS,
    builtIn: { ready: hostedReady(), models: hostedModels(), liteId: LITE_ID, dailyTokenLimit: env.hosted.dailyTokenLimit },
    usage: usageToday(req.user!.id),
  });
});

accountRouter.put(
  '/settings',
  route((req, res) => {
    const body = parse(
      z.object({
        provider: z.enum(['sevai', 'openai', 'anthropic', 'gemini', 'compatible']),
        model: z.string().trim().min(1).max(100).optional(),
        baseUrl: z.string().url().optional().or(z.literal('')),
        apiKey: z.string().trim().max(400).optional(),
        webSearch: z.boolean().optional(),
      }),
      req.body,
    );
    const s = settingsFor(req.user!.id);
    const provider = body.provider as ProviderId;
    if (provider !== s.provider) {
      s.keyEnc = undefined;
      s.keyPreview = undefined;
    }
    s.provider = provider;
    if (provider === 'sevai') {
      const model = body.model || defaultBuiltIn();
      if (model !== LITE_ID && !isHostedModel(model)) throw new HttpError(400, `sevAi doesn't offer the model "${model}".`, 'unknown_model');
      if (model !== LITE_ID && !hostedReady()) throw new HttpError(400, "sevAi's hosted models aren't switched on for this server yet.", 'hosted_off');
      s.model = model;
    } else s.model = body.model || PROVIDERS[provider].defaultModel;
    s.baseUrl = body.baseUrl || undefined;
    if (body.webSearch !== undefined) s.webSearch = body.webSearch;
    if (body.apiKey) {
      s.keyEnc = encrypt(body.apiKey);
      s.keyPreview = mask(body.apiKey);
    }
    if (PROVIDERS[provider].needsKey && !s.keyEnc) throw new HttpError(400, `${PROVIDERS[provider].label} needs an API key.`, 'key_required');
    if (provider === 'compatible' && !s.baseUrl) throw new HttpError(400, 'An OpenAI-compatible provider needs a base URL.', 'base_url_required');
    db.save();
    res.json({ settings: publicSettings(req.user!.id) });
  }),
);

// ---------------- Approvals ----------------
accountRouter.get('/approvals', (req, res) => {
  const list = own(db.data.approvals, req.user!.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);
  res.json({ approvals: list });
});

accountRouter.post(
  '/approvals/:id',
  route(async (req, res) => {
    const { approve } = parse(z.object({ approve: z.boolean() }), req.body);
    res.json({ approval: await decideApproval(req.user!, req.params.id, approve) });
  }),
);

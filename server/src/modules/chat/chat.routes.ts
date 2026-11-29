import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/store.js';
import { newId } from '../../lib/crypto.js';
import { parse, route } from '../../lib/http.js';
import { requireUser } from '../../middleware/auth.js';
import { conversationFor, reply, usageToday } from './chat.service.js';

export const chatRouter = Router();
chatRouter.use(requireUser);

chatRouter.get('/conversations', (req, res) => {
  const list = db.data.conversations.filter((c) => c.userId === req.user!.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json({ conversations: list, usage: usageToday(req.user!.id) });
});

chatRouter.post('/conversations', (req, res) => {
  const now = new Date().toISOString();
  const c = { id: newId('cnv'), userId: req.user!.id, title: 'New chat', createdAt: now, updatedAt: now };
  db.data.conversations.push(c);
  db.save();
  res.status(201).json({ conversation: c });
});

chatRouter.get(
  '/conversations/:id',
  route((req, res) => {
    const conversation = conversationFor(req.user!, req.params.id);
    const messages = db.data.messages.filter((m) => m.conversationId === conversation.id);
    res.json({ conversation, messages });
  }),
);

chatRouter.patch(
  '/conversations/:id',
  route((req, res) => {
    const conversation = conversationFor(req.user!, req.params.id);
    conversation.title = parse(z.object({ title: z.string().trim().min(1).max(80) }), req.body).title;
    db.save();
    res.json({ conversation });
  }),
);

chatRouter.delete(
  '/conversations/:id',
  route((req, res) => {
    const conversation = conversationFor(req.user!, req.params.id);
    db.data.conversations = db.data.conversations.filter((c) => c !== conversation);
    db.data.messages = db.data.messages.filter((m) => m.conversationId !== conversation.id);
    db.save();
    res.json({ ok: true });
  }),
);

const sendSchema = z.object({
  content: z.string().trim().min(1).max(8000),
  attachments: z
    .array(
      z.object({
        name: z.string().max(200),
        type: z.string().max(100),
        size: z.number().max(20_000_000),
        text: z.string().max(60_000).optional(),
        // Images arrive already resized by the browser, as data URLs.
        dataUrl: z
          .string()
          .max(3_000_000)
          .regex(/^data:image\/[\w.+-]+;base64,/)
          .optional(),
      }),
    )
    .max(5)
    .optional(),
});

/** Streams the reply as Server-Sent Events: tool, delta, done, error. */
chatRouter.post(
  '/conversations/:id/messages',
  route(async (req, res) => {
    const body = parse(sendSchema, req.body);
    conversationFor(req.user!, req.params.id);
    const stream = reply(req.user!, req.params.id, body);

    // Surface limit and validation errors as plain JSON before the stream starts.
    const first = await stream.next();
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const send = (e: unknown) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    if (!first.done) send(first.value);
    for await (const event of stream) send(event);
    res.end();
  }),
);

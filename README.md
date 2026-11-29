# sevAi

**Help that gets things done across your apps.** sevAi is an AI helper that reads your mail, plans your calendar, finds your files, keeps a to-do list and catches you up on team chat. Anything that sends, invites or deletes waits for your **Approve**. The same tools are also served as a hosted **MCP server**, so Claude Code, Cursor or any MCP client can use them with one key.

The name comes from *sevā*, Hindi for service given with care. The logo is a diya (oil lamp) whose bowl is a speech bubble: help that lights the way, with a reply on its way.

## Run it

```bash
npm install
npm run dev
```

- Web app: http://localhost:5273
- API: http://localhost:4100 (the web app proxies `/api` and `/mcp` to it)

Sign in with any email. With SMTP set up (below) the six-digit code is emailed; without it, development builds show it on the sign-in screen and in the server log.

Then open **Apps**. With Google/Slack keys set up you connect real accounts; without them (or with "Use sample data instead") you get a private sample workspace. Try: "What's on my calendar tomorrow?", "Any unread emails?", "Email kabir@studio.example about the logo looking great", "What's new in #launch?", "Remember that I prefer morning meetings".

### Production

```bash
npm run build
NODE_ENV=production SEVAI_SECRET=<32+ random chars> npm start
```

In production the Express server also serves the built web app from `client/dist`. Copy `server/.env.example` to `server/.env` to configure it.

## Features

| Area | What it does |
| --- | --- |
| Sign-in | Email one-time code, hashed and rate limited; httpOnly session cookie. No passwords. |
| Chat | Streaming replies (SSE), tool-call cards, Markdown, file attachments (text files are read), chat history. |
| Apps | Mail, Calendar, Drive, Docs, Tasks, Team chat. Several accounts per app, each in a named **space** (Work, Home…). |
| Approvals | Sends, invites and deletes become an Approve card in chat and on the Approvals page, from chat or MCP alike. |
| AI tools (MCP) | `POST /mcp`, JSON-RPC over Streamable HTTP: `initialize`, `tools/list`, `tools/call`. One API key covers every space. Keys are stored hashed and shown once. |
| Models | **sevAi models (Groq)** run on one free Groq key (`GROQ_API_KEY`, from console.groq.com/keys) for every user, listed by Groq's exact model ids (read live from Groq, narrowed with `GROQ_MODELS`), with a daily token allowance per user (`DAILY_TOKEN_LIMIT`); **sevAi Lite** works offline with no key; or bring your own OpenAI, Anthropic, Gemini or OpenAI-compatible key, encrypted with AES-256-GCM. Images can be attached for models that read them. |
| Memory & skills | Facts sevAi keeps ("Remember that…"), plus playbooks you write and toggle. Both go into every chat. |
| Web search | Optional, via DuckDuckGo instant answers. |
| Look | Light and dark themes, responsive from phones to wide screens, reduced-motion aware. |

## Connect real accounts and email

Copy `server/.env.example` to `server/.env`, fill in what you have, and restart `npm run dev`. Anything left empty keeps the development fallback.

### Email for sign-in codes

Any SMTP service works: set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM`.

| Service | Host / port | User / password |
| --- | --- | --- |
| Gmail | `smtp.gmail.com` / 465 (`SMTP_SECURE=true`) | your Gmail address / an [app password](https://myaccount.google.com/apppasswords) (needs 2-step verification) |
| Resend | `smtp.resend.com` / 465 | `resend` / your API key (verify your domain first) |
| Brevo | `smtp-relay.brevo.com` / 587 | your SMTP login / SMTP key |

In production, sign-in refuses to start without SMTP instead of showing the code.

### Google (Mail, Calendar, Drive, Docs, Tasks)

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project.
2. **APIs & Services → Library**: enable Gmail API, Google Calendar API, Google Drive API and Google Tasks API.
3. **OAuth consent screen**: choose External, add your email as a test user while the app is in Testing. Gmail and Drive scopes are "restricted", so a public launch needs Google's verification.
4. **Credentials → Create credentials → OAuth client ID → Web application.** Authorised redirect URI: `<PUBLIC_URL>/api/oauth/google/callback` (locally `http://localhost:5273/api/oauth/google/callback`).
5. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

Scopes asked per app: Mail `gmail.modify`, Calendar `calendar.events`, Drive `drive.readonly`, Docs `drive.file`, Tasks `tasks`. Tokens are refreshed automatically and revoked when you disconnect.

### Slack (Team chat)

1. At [api.slack.com/apps](https://api.slack.com/apps), **Create New App → From scratch**.
2. **OAuth & Permissions**: add the redirect URL `<PUBLIC_URL>/api/oauth/slack/callback`, and these **User Token Scopes**: `channels:read`, `channels:history`, `groups:read`, `groups:history`, `chat:write`, `users:read`.
3. Copy the Client ID and Client Secret from **Basic Information** into `SLACK_CLIENT_ID` and `SLACK_CLIENT_SECRET`.

Slack only accepts **https** redirect URLs. Locally, run a tunnel such as `cloudflared tunnel --url http://localhost:5273` and set `PUBLIC_URL` to the https address it prints.

When an app has several spaces (Work, Home), the model can pick one with the tool's `space` argument; otherwise sevAi uses the first live account, then sample data.

## Deploy for free (Render + Neon)

One free **Render** web service builds the client and runs the API, which also serves the web app, so everything is on one https address. Data goes to a free **Neon** Postgres database via `DATABASE_URL`, because Render's free disk is wiped on every restart.

1. **Neon:** create a project at [neon.tech](https://neon.tech) and copy the connection string (`postgresql://…sslmode=require`).
2. **Render:** New → Blueprint → pick this GitHub repo. `render.yaml` sets the build (`npm install --include=dev && npm run build`), the start (`npm start`), the health check and a generated `SEVAI_SECRET`.
3. Fill in the env vars Render asks for: `DATABASE_URL`, `PUBLIC_URL` and `CLIENT_ORIGIN` (both your `https://<name>.onrender.com`), the Clerk keys (`VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_PUBLISHABLE_KEY` are the same `pk_` key), and the Google and Slack keys.
4. **Google:** add `https://<name>.onrender.com/api/oauth/google/callback` to the OAuth client's redirect URIs.
5. **Slack:** use `https://<name>.onrender.com/api/oauth/slack/callback` as the redirect URL (no tunnel needed in production).

Free-plan notes: the service sleeps after 15 minutes without visits and takes about a minute to wake. Clerk development keys work on onrender.com; Clerk production keys need a domain you own.

## Add sevAi to Claude Code

Create a key under **Use in your AI tools**, then:

```bash
claude mcp add --transport http sevai http://localhost:4100/mcp --header "Authorization: Bearer sev_..."
```

## Project layout

```
server/                    Express + TypeScript API
  src/config/env.ts        settings from env / .env
  src/db/                  types and a JSON-file store (swap for Postgres/Mongo here)
  src/lib/                 crypto (AES-GCM, hashing), HTTP helpers
  src/middleware/auth.ts   session, API key and rate limiting
  src/modules/
    auth/                  email-code sign-in
    chat/                  conversations and the agent loop (SSE)
    ai/                    model providers: lite, openai(+gemini, compatible), anthropic
    tools/                 tool registry, approval gate, workspace tools
    account/               apps, keys, memory, skills, settings, approvals routes
    mcp/                   hosted MCP endpoint
    workspace/             sample data behind demo connections
client/                    React + TypeScript (Vite)
  src/styles/              design tokens, global, layout, pages
  src/components/          Logo, Icon set, Modal
  src/layouts/AppLayout    sidebar + mobile drawer
  src/pages/               Landing, SignIn, Chat, Apps, Connect, Memory, Approvals, Settings
```

### Extending

- **Another provider (e.g. Microsoft 365):** add it to `integrations/providers.ts`, its start/callback branch to `integrations/oauth.routes.ts`, and a handlers file like `integrations/google.ts`; `executeTool` in `tools/registry.ts` routes live connections to it.
- **Several API servers:** OAuth `state` is kept in memory in `oauth.routes.ts`; move it to the database or Redis first.
- **A new tool:** add a `ToolDef` to `workspaceTools.ts` (or a new file in `tools/`) and list it in `registry.ts`. Set `needsApproval` for anything that sends, invites or deletes. Chat and MCP both pick it up.
- **A new model provider:** implement `ModelProvider.complete()` in `ai/` and register it in `ai/index.ts`.
- **Email for sign-in codes:** send the code in `auth.service.ts → requestCode()`.
- **Database:** `db/store.ts` is the only file that touches storage.

## Brand

- Colors: Lagoon teal `#0F8B7E`, Sindoor coral `#FF5A4E`, Peach `#FFB38A`, Lilac `#A598FF`, on warm paper `#FBF8F3` or deep ink `#120F24`.
- Type: Bricolage Grotesque (display), Figtree (text), JetBrains Mono (code).
- Mark: `client/public/sevai-mark.svg`; animated version in `client/src/components/Logo.tsx` (the flame flickers, the dots bounce while sevAi is thinking).

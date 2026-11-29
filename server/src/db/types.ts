export type ProviderId = 'sevai' | 'openai' | 'anthropic' | 'gemini' | 'compatible';

export interface User {
  id: string;
  /** Set when the account signs in through Clerk. */
  clerkId?: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface Session {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
}

export interface SignInCode {
  email: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
}

export type AppId = 'mail' | 'calendar' | 'drive' | 'docs' | 'tasks' | 'chat';

/** A connected account, saved under a name the user picks (a "space": Work, Home…). */
export interface Connection {
  id: string;
  userId: string;
  app: AppId;
  space: string;
  account: string;
  /** Encrypted provider token. Demo connections store a placeholder. */
  tokenEnc: string;
  demo: boolean;
  createdAt: string;
}

export interface ApiKey {
  id: string;
  userId: string;
  label: string;
  hash: string;
  preview: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface AiSettings {
  userId: string;
  provider: ProviderId;
  model: string;
  baseUrl?: string;
  keyEnc?: string;
  keyPreview?: string;
  webSearch: boolean;
}

export interface Memory {
  id: string;
  userId: string;
  text: string;
  createdAt: string;
}

export interface Skill {
  id: string;
  userId: string;
  name: string;
  trigger: string;
  instructions: string;
  enabled: boolean;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: 'done' | 'error' | 'waiting' | 'approved' | 'declined';
  result?: unknown;
  approvalId?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: ToolCallRecord[];
  attachments?: { name: string; type: string; size: number }[];
  createdAt: string;
}

/** An action that sends, invites or deletes. It waits here until the user approves it. */
export interface Approval {
  id: string;
  userId: string;
  conversationId: string | null;
  messageId: string | null;
  source: 'chat' | 'mcp';
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  status: 'pending' | 'approved' | 'declined';
  result?: unknown;
  createdAt: string;
  decidedAt?: string;
}

export interface Usage {
  userId: string;
  day: string;
  liteMessages: number;
  /** Tokens used today on sevAi's hosted models. */
  hostedTokens?: number;
}

/** Sample data behind demo connections, kept per user so actions stick. */
export interface Workspace {
  userId: string;
  mail: { id: string; from: string; to: string; subject: string; body: string; date: string; unread: boolean; folder: 'inbox' | 'sent' | 'trash' }[];
  events: { id: string; title: string; start: string; end: string; attendees: string[]; location?: string }[];
  files: { id: string; name: string; kind: 'doc' | 'sheet' | 'slides' | 'pdf'; modified: string; content: string }[];
  tasks: { id: string; title: string; due?: string; done: boolean }[];
  channels: { id: string; name: string; messages: { from: string; text: string; at: string }[] }[];
}

export interface DbShape {
  users: User[];
  sessions: Session[];
  signInCodes: SignInCode[];
  connections: Connection[];
  apiKeys: ApiKey[];
  aiSettings: AiSettings[];
  memories: Memory[];
  skills: Skill[];
  conversations: Conversation[];
  messages: Message[];
  approvals: Approval[];
  usage: Usage[];
  workspaces: Workspace[];
}

export type AppId = 'mail' | 'calendar' | 'drive' | 'docs' | 'tasks' | 'chat';
export type ProviderId = 'sevai' | 'openai' | 'anthropic' | 'gemini' | 'compatible';

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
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

export type ChatEvent =
  | { type: 'tool'; call: ToolCallRecord }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: Message }
  | { type: 'error'; message: string };

export interface AppInfo {
  id: AppId;
  name: string;
  blurb: string;
}

export interface Connection {
  id: string;
  app: AppId;
  space: string;
  account: string;
  demo: boolean;
  createdAt: string;
}

export interface ToolInfo {
  name: string;
  app: AppId | null;
  title: string;
  description: string;
}

export interface ApiKey {
  id: string;
  label: string;
  preview: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface Memory {
  id: string;
  text: string;
  createdAt: string;
}

export interface Skill {
  id: string;
  name: string;
  trigger: string;
  instructions: string;
  enabled: boolean;
  createdAt: string;
}

export interface AiSettings {
  provider: ProviderId;
  model: string;
  baseUrl?: string;
  keyPreview?: string;
  webSearch: boolean;
}

export interface ProviderInfo {
  label: string;
  defaultModel: string;
  needsKey: boolean;
}

export interface Approval {
  id: string;
  source: 'chat' | 'mcp';
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  status: 'pending' | 'approved' | 'declined';
  result?: unknown;
  conversationId: string | null;
  createdAt: string;
  decidedAt?: string;
}

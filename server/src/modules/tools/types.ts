import type { AppId, User } from '../../db/types.js';

export interface JsonSchema {
  type: 'object';
  properties: Record<string, { type: string; description?: string; items?: { type: string }; enum?: string[] }>;
  required?: string[];
}

export interface ToolContext {
  user: User;
}

export interface ToolDef {
  name: string;
  /** Which connected app the tool needs. `null` = always available. */
  app: AppId | null;
  title: string;
  description: string;
  parameters: JsonSchema;
  /** True when the call sends, invites or deletes, so it must wait for Approve. */
  needsApproval: (args: Record<string, unknown>) => boolean;
  /** One line a person can read on the Approve card. */
  summarize: (args: Record<string, unknown>) => string;
  run: (ctx: ToolContext, args: Record<string, unknown>) => Promise<unknown> | unknown;
}

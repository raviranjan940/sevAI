import type { JsonSchema } from '../tools/types.js';

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export type Turn =
  /** `images` are data URLs (data:image/png;base64,…) sent with this message only. */
  | { role: 'user'; content: string; images?: string[] }
  | { role: 'assistant'; content: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; id: string; name: string; content: string };

export interface ToolSpec {
  name: string;
  description: string;
  parameters: JsonSchema;
}

export interface CompletionRequest {
  system: string;
  turns: Turn[];
  tools: ToolSpec[];
}

export interface ModelReply {
  text: string;
  toolCalls: ToolCall[];
  /** Tokens used by this call, when the provider reports them. */
  usage?: { input: number; output: number };
}

/** Every model provider implements this one method. Add a provider by adding a file. */
export interface ModelProvider {
  complete(req: CompletionRequest): Promise<ModelReply>;
}

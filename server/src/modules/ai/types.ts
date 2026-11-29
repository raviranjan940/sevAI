import type { JsonSchema } from '../tools/types.js';

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export type Turn =
  | { role: 'user'; content: string }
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
}

/** Every model provider implements this one method. Add a provider by adding a file. */
export interface ModelProvider {
  complete(req: CompletionRequest): Promise<ModelReply>;
}

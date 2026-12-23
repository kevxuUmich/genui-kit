import { vi } from "vitest";

export type Params = {
  model: string;
  max_tokens: number;
  system: string;
  stream?: boolean;
  thinking: unknown;
  output_config: { effort: string; format: { type: string; schema: unknown } };
  messages: { role: string; content: string }[];
};

export class AnthropicError extends Error {}
export class APIError extends AnthropicError {}
export class APIUserAbortError extends APIError {}
export class APIConnectionError extends APIError {}
export class AuthenticationError extends APIError {}
export class PermissionDeniedError extends APIError {}

export const parse = vi.fn<(params: Params, options: unknown) => Promise<unknown>>();
export const create = vi.fn<(params: Params, options: { signal: AbortSignal; timeout: number }) => Promise<AsyncIterable<unknown>>>();
export const configs: unknown[] = [];

export default class Anthropic {
  messages = { parse, create };
  constructor(config: unknown) {
    configs.push(config);
  }
}

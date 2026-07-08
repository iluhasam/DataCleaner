export interface LlmMessage {
  role: "system" | "user";
  content: string;
}

export interface LlmCompletionRequest {
  messages: LlmMessage[];
  maxTokens?: number;
}

export interface LlmCompletionResult {
  content: string;
  /** Total tokens billed for this call (prompt + completion), for budgeting. */
  tokensUsed: number;
}

export interface LLMProvider {
  readonly id: string;
  readonly model: string;
  complete(req: LlmCompletionRequest): Promise<LlmCompletionResult>;
}

/** Minimal fetch signature so tests can inject a stub without DOM lib types. */
export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
  },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string>; json: () => Promise<unknown> }>;

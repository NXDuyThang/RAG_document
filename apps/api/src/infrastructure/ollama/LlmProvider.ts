export interface LlmRequest {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
}

export interface LlmProvider {
  complete(request: LlmRequest): Promise<string>;
}

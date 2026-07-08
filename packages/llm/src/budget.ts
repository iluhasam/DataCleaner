/** Per-job token budget. When exceeded, the LLM layer stops and deterministic results still stand. */
export class TokenBudget {
  private used = 0;

  constructor(private readonly limit: number) {}

  add(tokens: number): void {
    this.used += tokens;
  }
  get spent(): number {
    return this.used;
  }
  exceeded(): boolean {
    return this.used >= this.limit;
  }
}

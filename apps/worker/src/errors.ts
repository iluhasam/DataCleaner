/** A permanent failure (e.g. plan limit) — the job must fail without retrying. */
export class NonRetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryableError";
  }
}

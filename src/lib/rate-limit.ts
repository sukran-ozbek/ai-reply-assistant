/**
 * A small in-memory daily limit, so a public demo can't run up the API bill.
 *
 * Counts reset at midnight UTC. On serverless hosting each instance keeps its
 * own counts and they reset on a cold start, so treat this as a safety net for
 * a portfolio demo, not as billing protection for a real product. For that,
 * move the counters to a shared store such as Redis.
 */
export type LimitResult = { allowed: boolean; remaining: number; reason?: "user" | "global" };

export class DailyRateLimiter {
  private day = "";
  private perKey = new Map<string, number>();
  private total = 0;

  constructor(
    private readonly perKeyLimit: number,
    private readonly globalLimit: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Counts one request for `key` if it is under both limits. */
  take(key: string): LimitResult {
    this.rollOver();
    const used = this.perKey.get(key) ?? 0;

    if (this.total >= this.globalLimit) {
      return { allowed: false, remaining: 0, reason: "global" };
    }
    if (used >= this.perKeyLimit) {
      return { allowed: false, remaining: 0, reason: "user" };
    }

    this.perKey.set(key, used + 1);
    this.total += 1;
    return { allowed: true, remaining: this.perKeyLimit - used - 1 };
  }

  /** Gives a request back, for example when the AI call failed before any output. */
  refund(key: string): void {
    const used = this.perKey.get(key) ?? 0;
    if (used > 0) {
      this.perKey.set(key, used - 1);
      this.total = Math.max(0, this.total - 1);
    }
  }

  private rollOver(): void {
    const today = this.now().toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.perKey.clear();
      this.total = 0;
    }
  }
}

function readLimit(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

// One limiter per server instance.
export const limiter = new DailyRateLimiter(
  readLimit(process.env.DAILY_LIMIT_PER_IP, 15),
  readLimit(process.env.DAILY_LIMIT_GLOBAL, 200),
);

/** Best-effort client IP from the proxy headers Vercel and most hosts set. */
export function clientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") ?? "local";
}

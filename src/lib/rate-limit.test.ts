import { describe, expect, it } from "vitest";
import { DailyRateLimiter, clientKey } from "./rate-limit";

describe("DailyRateLimiter", () => {
  it("allows up to the per-key limit, then blocks", () => {
    const limiter = new DailyRateLimiter(2, 100);
    expect(limiter.take("a")).toEqual({ allowed: true, remaining: 1 });
    expect(limiter.take("a")).toEqual({ allowed: true, remaining: 0 });
    expect(limiter.take("a")).toMatchObject({ allowed: false, reason: "user" });
    expect(limiter.take("b").allowed).toBe(true);
  });

  it("enforces the global limit across keys", () => {
    const limiter = new DailyRateLimiter(10, 2);
    limiter.take("a");
    limiter.take("b");
    expect(limiter.take("c")).toMatchObject({ allowed: false, reason: "global" });
  });

  it("resets at midnight UTC", () => {
    let now = new Date("2026-12-24T23:59:00Z");
    const limiter = new DailyRateLimiter(1, 100, () => now);
    limiter.take("a");
    expect(limiter.take("a").allowed).toBe(false);
    now = new Date("2026-12-25T00:01:00Z");
    expect(limiter.take("a").allowed).toBe(true);
  });

  it("gives a request back on refund", () => {
    const limiter = new DailyRateLimiter(1, 100);
    limiter.take("a");
    limiter.refund("a");
    expect(limiter.take("a").allowed).toBe(true);
  });
});

describe("clientKey", () => {
  it("uses the first x-forwarded-for address", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
  });

  it("falls back to a local key", () => {
    expect(clientKey(new Headers())).toBe("local");
  });
});

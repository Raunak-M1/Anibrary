import { describe, expect, it } from "vitest";
import { isAuthorizedCron } from "../../src/lib/cron-auth.ts";

const SECRET = "0123456789abcdef0123456789abcdef";
describe("cron authorization", () => {
  it("accepts the exact bearer secret", () => { expect(isAuthorizedCron(`Bearer ${SECRET}`, SECRET)).toBe(true); });
  it("rejects a missing, wrong or malformed header", () => {
    expect(isAuthorizedCron(null, SECRET)).toBe(false);
    expect(isAuthorizedCron("Bearer nope", SECRET)).toBe(false);
    expect(isAuthorizedCron(SECRET, SECRET)).toBe(false);
    expect(isAuthorizedCron(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(isAuthorizedCron(`Bearer ${SECRET}x`, SECRET)).toBe(false);
  });
  it("refuses to run when no usable secret is configured", () => {
    expect(isAuthorizedCron("Bearer ", undefined)).toBe(false);
    expect(isAuthorizedCron("Bearer short", "short")).toBe(false);
    const placeholder = "GENERATE_A_LONG_RANDOM_SECRET";
    expect(isAuthorizedCron(`Bearer ${placeholder}`, placeholder)).toBe(false);
  });
});

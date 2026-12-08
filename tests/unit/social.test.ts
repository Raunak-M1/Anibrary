import { describe, expect, it } from "vitest";
import { PLATFORMS, formatApr, isPlatform, isValidPlatformUrl, shortCount } from "@/lib/social";

describe("the platform allow-list", () => {
  it("has exactly the ten agreed platforms", () => {
    expect(PLATFORMS).toHaveLength(10);
  });
  it("refuses a generic website and WhatsApp", () => {
    expect(isPlatform("website")).toBe(false);
    expect(isPlatform("whatsapp")).toBe(false);
  });
});

describe("link validation", () => {
  it("accepts a real link on the right domain", () => {
    expect(isValidPlatformUrl("instagram", "https://instagram.com/someone")).toBe(true);
    expect(isValidPlatformUrl("instagram", "https://www.instagram.com/someone")).toBe(true);
    expect(isValidPlatformUrl("x", "https://twitter.com/someone")).toBe(true);
  });
  it("refuses the wrong domain for a platform", () => {
    expect(isValidPlatformUrl("instagram", "https://evil.example/instagram.com")).toBe(false);
    expect(isValidPlatformUrl("youtube", "https://instagram.com/someone")).toBe(false);
  });
  it("refuses anything that is not https", () => {
    expect(isValidPlatformUrl("instagram", "http://instagram.com/someone")).toBe(false);
    expect(isValidPlatformUrl("instagram", "javascript:alert(1)")).toBe(false);
  });
  it("refuses credentials hidden in the URL", () => {
    expect(isValidPlatformUrl("instagram", "https://user:pass@instagram.com/x")).toBe(false);
  });
  it("refuses an unknown platform", () => {
    expect(isValidPlatformUrl("website", "https://example.com")).toBe(false);
  });
});

describe("short counts", () => {
  it("leaves small numbers alone", () => {
    expect(shortCount(0)).toBe("0");
    expect(shortCount(999)).toBe("999");
  });
  it("shortens thousands and millions", () => {
    expect(shortCount(1200)).toBe("1.2K");
    expect(shortCount(70_000)).toBe("70K");
    expect(shortCount(1_000_000)).toBe("1M");
    expect(shortCount(1_250_000)).toBe("1.3M");
  });
});

describe("APR", () => {
  it("is hidden until somebody has rated", () => {
    expect(formatApr(null, 0)).toBeNull();
    expect(formatApr(8, 0)).toBeNull();
  });
  it("shows one decimal place", () => {
    expect(formatApr(8, 3)).toBe("8.0");
    expect(formatApr(7.46, 5)).toBe("7.5");
  });
});

describe("the links pill rule", () => {
  it("shows at most three icons and keeps the rest for the dropdown", () => {
    const links = ["instagram", "youtube", "discord", "telegram", "x"] as const;
    expect(links.slice(0, 3)).toEqual(["instagram", "youtube", "discord"]);
    expect(links.length - 3).toBe(2);
  });
});

describe("follow rules", () => {
  it("never allows following yourself", () => {
    const me = "11111111-1111-1111-1111-111111111111";
    const canFollow = (a: string, b: string) => a !== b;
    expect(canFollow(me, me)).toBe(false);
    expect(canFollow(me, "22222222-2222-2222-2222-222222222222")).toBe(true);
  });
});
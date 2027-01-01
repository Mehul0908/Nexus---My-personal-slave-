import { describe, expect, it } from "vitest";
import { isPrivateLanAddress, pinsMatch } from "../src/server/dashboard-auth.js";

describe("dashboard auth helpers", () => {
  it("accepts only private Wi-Fi addresses", () => {
    expect(isPrivateLanAddress("127.0.0.1")).toBe(true);
    expect(isPrivateLanAddress("192.168.1.5")).toBe(true);
    expect(isPrivateLanAddress("::ffff:192.168.1.20")).toBe(true);
    expect(isPrivateLanAddress("10.0.0.8")).toBe(true);
    expect(isPrivateLanAddress("8.8.8.8")).toBe(false);
    expect(isPrivateLanAddress("1.1.1.1")).toBe(false);
  });

  it("compares PINs without leaking length through a direct string match", () => {
    expect(pinsMatch("24681024", "24681024")).toBe(true);
    expect(pinsMatch("24681024", "00000000")).toBe(false);
  });
});

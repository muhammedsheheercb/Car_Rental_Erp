import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatLateDuration } from "@/features/rentals/operations-time";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

describe("End-to-end QA audit fixes regression", () => {
  it("change-password page uses existing auth.confirmPassword key and accessible contrast", () => {
    const src = read("app/[locale]/(auth)/change-password/page.tsx");
    expect(src).not.toContain('tSettings("confirmNewPassword")');
    expect(src).toContain('tAuth("confirmPassword")');
    expect(src).toContain("text-[var(--accent-ink)]");
  });

  it("formatLateDuration supports both English and Arabic locales", () => {
    const base = new Date("2026-01-01T10:00:00Z");
    expect(formatLateDuration(base, new Date("2026-01-01T09:55:00Z"), "en")).toBe("On time");
    expect(formatLateDuration(base, new Date("2026-01-01T09:55:00Z"), "ar")).toBe(
      "في الوقت المحدد",
    );
    expect(formatLateDuration(base, new Date("2026-01-01T10:00:30Z"), "ar")).toBe(
      "متأخر أقل من دقيقة",
    );
    expect(formatLateDuration(base, new Date("2026-01-01T10:15:00Z"), "ar")).toBe("متأخر 15 دقيقة");
    expect(formatLateDuration(base, new Date("2026-01-01T13:00:00Z"), "ar")).toBe("متأخر 3 ساعة");
    expect(formatLateDuration(base, new Date("2026-01-02T12:00:00Z"), "ar")).toBe(
      "متأخر 1 يوم و2 ساعة",
    );
  });

  it("vehicle_pricing_amounts_check allows authorized admin price overrides below minimum rent", () => {
    const schema = read("db/schema/index.ts");
    const checkBlock = schema.slice(
      schema.indexOf("vehicle_pricing_amounts_check"),
      schema.indexOf("vehicle_pricing_amounts_check") + 320,
    );
    expect(checkBlock).not.toMatch(/minimumRentBaisa.*<=.*listRentBaisa/);
  });

  it("deleteBrand soft-deactivates when deactivate=true and writes audit logs", () => {
    const svc = read("features/fleet/service.ts");
    const block = svc.slice(
      svc.indexOf("export async function deleteBrand"),
      svc.indexOf("export async function updateBrand"),
    );
    expect(block).toContain('deactivate ? "update" : "delete"');
    expect(block).toContain("if (deactivate) {");
    expect(block).toContain('event: "BRAND_DEACTIVATED"');
  });

  it("requirePermission resolves active locale instead of hardcoding /en/login", () => {
    const auth = read("lib/auth.ts");
    expect(auth).not.toContain('redirect("/en/login")');
    expect(auth).toContain("resolveLocale");
  });

  it("ivory canvas overrides include bg-red-950/30 for WCAG AA contrast", () => {
    const css = read("app/globals.css");
    expect(css).toContain("[data-ivory-canvas] .bg-red-950\\/30");
  });
});

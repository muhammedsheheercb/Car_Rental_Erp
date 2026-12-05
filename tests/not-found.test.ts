import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import arMessages from "@/messages/ar.json";
import enMessages from "@/messages/en.json";

describe("MUSCAT CARS 404 Not Found page", () => {
  it("provides exact EN copy and complete AR translation parity", () => {
    expect(enMessages.notFoundPage.title).toBe("Page Not Found");
    expect(enMessages.notFoundPage.description).toBe(
      "The page you're looking for doesn't exist, may have been moved, or is temporarily unavailable.",
    );
    expect(enMessages.notFoundPage.backToDashboard).toBe("Back to Dashboard");
    expect(enMessages.notFoundPage.goBack).toBe("Go Back");

    expect(Object.keys(arMessages.notFoundPage).sort()).toEqual(
      Object.keys(enMessages.notFoundPage).sort(),
    );
    for (const [key, value] of Object.entries(arMessages.notFoundPage)) {
      expect(value.trim().length, `ar notFoundPage.${key} should be non-empty`).toBeGreaterThan(0);
    }
  });

  it("wires locale catch-all, locale not-found, and root not-found routes cleanly", () => {
    const catchAll = readFileSync("app/[locale]/[...rest]/page.tsx", "utf8");
    const localeNotFound = readFileSync("app/[locale]/not-found.tsx", "utf8");
    const rootNotFound = readFileSync("app/not-found.tsx", "utf8");

    expect(catchAll).toContain("notFound()");
    expect(localeNotFound).toContain("NotFoundView");
    expect(localeNotFound).toContain('getTranslations("notFoundPage")');
    expect(rootNotFound).toContain("NotFoundView");
    expect(existsSync("app/loading.tsx")).toBe(false);
    expect(existsSync("app/[locale]/loading.tsx")).toBe(false);
  });

  it("includes dark Obsidian theme, LanguageSwitcher, Back to Dashboard, and Go Back actions", () => {
    const viewSource = readFileSync("components/not-found-view.tsx", "utf8");
    const actionsSource = readFileSync("components/not-found-actions.tsx", "utf8");

    expect(viewSource).toContain("data-dark-surface");
    expect(viewSource).toContain("LanguageSwitcher");
    expect(viewSource).toContain("NotFoundActions");
    expect(viewSource).toContain("rtl:scale-x-[-1]");

    expect(actionsSource).toContain("router.back()");
    expect(actionsSource).toContain("dashboardHref");
    expect(actionsSource).toContain("rtl:scale-x-[-1]");
  });
});

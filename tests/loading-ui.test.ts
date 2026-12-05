import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import arMessages from "@/messages/ar.json";
import enMessages from "@/messages/en.json";

describe("MUSCAT CARS loading experience & skeletons", () => {
  it("provides bilingual EN/AR loading copy with MUSCAT CARS branding", () => {
    expect(enMessages.loading.title).toBe("Loading MUSCAT CARS...");
    expect(enMessages.loading.subtitle).toBe("Preparing your fleet workspace");
    expect(Object.keys(arMessages.loading).sort()).toEqual(Object.keys(enMessages.loading).sort());
    for (const [key, value] of Object.entries(arMessages.loading)) {
      expect(value.trim().length, `ar loading.${key} should be non-empty`).toBeGreaterThan(0);
    }
  });

  it("replaces the legacy generic blue loader with the unified MUSCAT CARS branded screen", () => {
    const entryLoading = readFileSync("app/[locale]/(entry)/loading.tsx", "utf8");
    const authLoading = readFileSync("app/[locale]/(auth)/loading.tsx", "utf8");
    expect(entryLoading).toContain("BrandedLoadingScreen");
    expect(authLoading).toContain("BrandedLoadingScreen");
    expect(authLoading).not.toContain("bg-blue-600");
    expect(authLoading).not.toContain("Car Rental");
  });

  it("wires route-specific skeletons and default workspace skeleton from the single loading module", () => {
    const routeSkeletons: Array<[string, string]> = [
      ["app/[locale]/(protected)/loading.tsx", "DataTablePageSkeleton"],
      ["app/[locale]/(protected)/dashboard/loading.tsx", "DashboardSkeleton"],
      ["app/[locale]/(protected)/fleet/loading.tsx", "FleetPageSkeleton"],
      ["app/[locale]/(protected)/rentals/loading.tsx", "RentalsPageSkeleton"],
      ["app/[locale]/(protected)/customers/loading.tsx", "DataTablePageSkeleton"],
      ["app/[locale]/(protected)/ledger/loading.tsx", "DataTablePageSkeleton"],
    ];
    for (const [file, symbol] of routeSkeletons) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("@/components/loading-ui");
      expect(source).toContain(symbol);
    }
  });

  it("uses pure CSS GPU-friendly animations with reduced-motion and RTL support", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".mc-shimmer");
    expect(css).toContain(".mc-progress-bar");
    expect(css).toContain(".mc-car-glide");
    expect(css).toContain('[dir="rtl"] .mc-progress-bar');
    expect(css).toContain("prefers-reduced-motion: reduce");

    const loadingUi = readFileSync("components/loading-ui.tsx", "utf8");
    expect(loadingUi).not.toContain("setInterval");
    expect(loadingUi).not.toContain("setTimeout");
    expect(loadingUi).not.toContain("<video");
  });

  it("wires Next.js useLinkStatus in navigation and InlineLoadingBar in search/filter controls", () => {
    const navSource = readFileSync("components/concierge-nav.tsx", "utf8");
    expect(navSource).toContain("useLinkStatus");
    expect(navSource).toContain("mc-nav-pending");

    const filterControlFiles = [
      "components/fleet-controls.tsx",
      "components/bookings-controls.tsx",
      "components/master-search.tsx",
      "components/blacklist-controls.tsx",
      "components/blacklist-picker.tsx",
      "components/ledger-controls.tsx",
      "components/operational-filters.tsx",
      "components/daily-activity-controls.tsx",
      "components/reports-controls.tsx",
    ];
    for (const file of filterControlFiles) {
      expect(readFileSync(file, "utf8")).toContain("InlineLoadingBar");
    }
  });
});

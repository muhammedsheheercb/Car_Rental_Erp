import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createUrlSyncGuard,
  hasSearchParamChanges,
  SEARCH_DEBOUNCE_MS,
} from "@/lib/use-debounced-callback";

describe("Search debounce utilities and stale URL sync guard", () => {
  it("standardizes search debounce delay to 300ms", () => {
    expect(SEARCH_DEBOUNCE_MS).toBe(300);
  });

  it("skips no-op URL updates when trimmed or default filter values have not changed", () => {
    const params = new URLSearchParams("q=toyota&page=2");
    expect(hasSearchParamChanges(params, { q: "toyota" })).toBe(false);
    expect(hasSearchParamChanges(params, { q: "  toyota  " })).toBe(false);
    expect(hasSearchParamChanges(params, { q: "toyota", filter: "all" }, { filter: "all" })).toBe(
      false,
    );
    expect(hasSearchParamChanges(params, { q: "camry" })).toBe(true);
    expect(hasSearchParamChanges(params, { q: "" })).toBe(true);
    expect(
      hasSearchParamChanges(params, { q: "toyota", filter: "available" }, { filter: "all" }),
    ).toBe(true);
  });

  it("detects combined booking search + dropdown filter updates when q is merged", () => {
    const current = new URLSearchParams("");
    expect(hasSearchParamChanges(current, { q: "AGR-101", status: "ACTIVE" })).toBe(true);
    expect(
      hasSearchParamChanges(new URLSearchParams("q=AGR-101&status=ACTIVE"), {
        q: "AGR-101",
        status: "ACTIVE",
      }),
    ).toBe(false);
  });

  it("prevents stale in-flight URL responses from overwriting newer typed input", () => {
    const guard = createUrlSyncGuard();

    // User types "toy" -> dispatched -> while in flight, user types "ota" (debounce pending)
    guard.markDispatched("toy");
    expect(guard.shouldSyncFromUrl("toy", true)).toBe(false);

    // Second debounce fires and dispatches "toyota"
    guard.markDispatched("toyota");

    // Stale first response ("toy") settles after second dispatch fired -> ignored
    expect(guard.shouldSyncFromUrl("toy", false)).toBe(false);

    // Latest response ("toyota") settles -> clears pending state without clobbering input
    expect(guard.shouldSyncFromUrl("toyota", false)).toBe(false);

    // External navigation (e.g. Browser Back to "toy" or Clear link to "") now syncs cleanly
    expect(guard.shouldSyncFromUrl("toy", false)).toBe(true);
    expect(guard.shouldSyncFromUrl("", false)).toBe(true);
  });

  it("prevents stale search response from undoing an immediate Clear action", () => {
    const guard = createUrlSyncGuard();
    guard.markDispatched("ahmed");
    guard.markDispatched(""); // user clicked Clear immediately before "ahmed" settled
    expect(guard.shouldSyncFromUrl("ahmed", false)).toBe(false);
    expect(guard.shouldSyncFromUrl("", false)).toBe(false);
  });

  it("allows genuine external navigation even while an older dispatch never resolved", () => {
    const guard = createUrlSyncGuard();
    guard.markDispatched("toyota");
    // External link navigates directly to "nissan" (never dispatched by us)
    expect(guard.shouldSyncFromUrl("nissan", false)).toBe(true);
  });

  it("verifies all 7 debounced search components use the shared hook and SignatureForm uses rAF", () => {
    const standardDebouncedFiles = [
      "components/bookings-controls.tsx",
      "components/master-search.tsx",
      "components/blacklist-controls.tsx",
      "components/blacklist-picker.tsx",
      "components/ledger-controls.tsx",
      "components/operational-filters.tsx",
    ];
    for (const file of standardDebouncedFiles) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("useDebouncedCallback");
      expect(source).toContain("SEARCH_DEBOUNCE_MS");
    }

    const bookingsSource = readFileSync("components/bookings-controls.tsx", "utf8");
    expect(bookingsSource).toContain("q: queryRef.current");

    const fleetSource = readFileSync("components/fleet-controls.tsx", "utf8");
    expect(fleetSource).toContain("useDebouncedCallback");
    expect(fleetSource).toContain("FLEET_SEARCH_DEBOUNCE_MS = 500");
    expect(fleetSource).toContain("activeParamsRef");
    expect(fleetSource).toContain("canonicalQuery");

    const settingsSource = readFileSync("components/settings-forms.tsx", "utf8");
    expect(settingsSource).toContain("requestAnimationFrame");
    expect(settingsSource).toContain("cancelAnimationFrame");
    expect(settingsSource).toContain("canvasRectRef");
    expect(settingsSource).toContain("onLostPointerCapture");
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  canonicalQuery,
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

  it("canonicalizes query parameter order for sync-guard matching", () => {
    expect(canonicalQuery(new URLSearchParams("q=toyota&brand=Toyota"))).toBe(
      canonicalQuery(new URLSearchParams("brand=Toyota&q=toyota")),
    );
    expect(canonicalQuery(new URLSearchParams(""))).toBe("");
  });

  it("detects Clear and re-search against active dispatched params while prior URL transition is in flight", () => {
    const staleSearchParams = new URLSearchParams("");
    let activeParams = new URLSearchParams("");
    const guard = createUrlSyncGuard();

    // 1. User types "toyota" -> dispatches ?brand=toyota (staleSearchParams is still "")
    expect(hasSearchParamChanges(activeParams, { brand: "toyota" })).toBe(true);
    activeParams = new URLSearchParams("brand=toyota");
    guard.markDispatched(canonicalQuery(activeParams));

    // 2. While ?brand=toyota is still in flight, user clicks Clear filters
    expect(hasSearchParamChanges(staleSearchParams, { brand: "" })).toBe(false); // stale check would drop Clear
    expect(hasSearchParamChanges(activeParams, { brand: "" })).toBe(true); // activeParams catches Clear
    activeParams = new URLSearchParams("");
    guard.markDispatched(canonicalQuery(activeParams));

    // Stale ?brand=toyota settles late -> ignored by guard
    expect(guard.shouldSyncFromUrl("brand=toyota", false)).toBe(false);
    // Clear settles -> resets guard without clobbering input
    expect(guard.shouldSyncFromUrl("", false)).toBe(false);

    // 3. User searches "toy" then "toyota" again -> both dispatch cleanly
    expect(hasSearchParamChanges(activeParams, { brand: "toy" })).toBe(true);
    activeParams = new URLSearchParams("brand=toy");
    expect(hasSearchParamChanges(activeParams, { brand: "toyota" })).toBe(true);
  });

  it("verifies all 7 debounced search components use the shared hook, URL controls track activeParamsRef, and SignatureForm uses rAF", () => {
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

    const urlBackedSearchFiles = [
      "components/fleet-controls.tsx",
      "components/operational-filters.tsx",
      "components/master-search.tsx",
      "components/bookings-controls.tsx",
      "components/blacklist-controls.tsx",
      "components/ledger-controls.tsx",
    ];
    for (const file of urlBackedSearchFiles) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("activeParamsRef");
      expect(source).toContain("canonicalQuery");
    }

    const bookingsSource = readFileSync("components/bookings-controls.tsx", "utf8");
    expect(bookingsSource).toContain("q: queryRef.current");

    const fleetSource = readFileSync("components/fleet-controls.tsx", "utf8");
    expect(fleetSource).toContain("useDebouncedCallback");
    expect(fleetSource).toContain("FLEET_SEARCH_DEBOUNCE_MS = 500");

    const settingsSource = readFileSync("components/settings-forms.tsx", "utf8");
    expect(settingsSource).toContain("requestAnimationFrame");
    expect(settingsSource).toContain("cancelAnimationFrame");
    expect(settingsSource).toContain("canvasRectRef");
    expect(settingsSource).toContain("onLostPointerCapture");
  });
});

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { InlineLoadingBar } from "@/components/loading-ui";
import { translateStatus } from "@/lib/i18n-helpers";
import {
  canonicalQuery,
  createUrlSyncGuard,
  hasSearchParamChanges,
  SEARCH_DEBOUNCE_MS,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

type BranchOption = { id: string; name: string; code: string };

const STATUSES = ["", "RESERVED", "ACTIVE", "RETURNED", "CANCELLED"] as const;

export function BookingsControls({ total, branches }: { total: number; branches: BranchOption[] }) {
  const tRentals = useTranslations("rentals");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const queryRef = useRef(query);
  const activeParamsRef = useRef(new URLSearchParams(params.toString()));
  const [syncGuard] = useState(createUrlSyncGuard);

  const status = params.get("status") ?? "";
  const branch = params.get("branch") ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";

  const commitParams = (updates: Record<string, string>, preserveQuery = true) => {
    const base = activeParamsRef.current;
    const merged: Record<string, string> = preserveQuery
      ? { q: queryRef.current, ...updates }
      : updates;
    if (!hasSearchParamChanges(base, merged)) return;
    const next = new URLSearchParams(base.toString());
    for (const [key, value] of Object.entries(merged)) {
      const trimmed = value.trim();
      if (trimmed) next.set(key, trimmed);
      else next.delete(key);
    }
    next.delete("page");
    activeParamsRef.current = next;
    syncGuard.markDispatched(canonicalQuery(next));
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`));
  };

  const debouncedSearch = useDebouncedCallback(() => commitParams({}), SEARCH_DEBOUNCE_MS);

  const updateParams = (updates: Record<string, string>, preserveQuery = true) => {
    debouncedSearch.cancel();
    commitParams(updates, preserveQuery);
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(params.toString());
    if (!syncGuard.shouldSyncFromUrl(canonicalQuery(urlParams), debouncedSearch.isPending())) {
      return;
    }
    activeParamsRef.current = urlParams;
    const nextQ = urlParams.get("q") ?? "";
    setQuery(nextQ);
    queryRef.current = nextQ;
  }, [debouncedSearch, params, syncGuard]);

  const hasFilters = Boolean(query || status || branch || from || to);

  return (
    <div className="space-y-3 border-b border-[var(--edge)] p-4" aria-busy={pending}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs text-[var(--muted)]">
          {tRentals("searchBookings")}
          <input
            value={query}
            maxLength={120}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              queryRef.current = value;
              debouncedSearch.run();
            }}
            placeholder={tRentals("searchBookingsPlaceholder")}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="text-xs text-[var(--muted)]">
          {tCommon("status")}
          <select
            value={status}
            onChange={(event) => updateParams({ status: event.target.value })}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
          >
            {STATUSES.map((item) => (
              <option key={item || "all"} value={item}>
                {item ? translateStatus(tStatus, item) : tCommon("allStatuses")}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--muted)]">
          {tCommon("branch")}
          <select
            value={branch}
            onChange={(event) => updateParams({ branch: event.target.value })}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
          >
            <option value="">{tCommon("allBranches")}</option>
            {branches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.code}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--muted)]">
          {tCommon("fromDate")}
          <input
            type="date"
            value={from}
            onChange={(event) => {
              const nextFrom = event.target.value;
              updateParams({
                from: nextFrom,
                ...(nextFrom && to && nextFrom > to ? { to: "" } : {}),
              });
            }}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="text-xs text-[var(--muted)]">
          {tCommon("toDate")}
          <input
            type="date"
            min={from || undefined}
            value={to}
            onChange={(event) => updateParams({ to: event.target.value })}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <p role="status">
          {pending ? tRentals("filteringBookings") : tRentals("bookingsCount", { count: total })}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              debouncedSearch.cancel();
              setQuery("");
              queryRef.current = "";
              updateParams({ q: "", status: "", branch: "", from: "", to: "" }, false);
            }}
            className="min-h-9 px-2 text-sm text-[var(--accent)]"
          >
            {tCommon("clearFilters")}
          </button>
        )}
      </div>
      <InlineLoadingBar pending={pending} />
    </div>
  );
}

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { InlineLoadingBar } from "@/components/loading-ui";
import {
  canonicalQuery,
  createUrlSyncGuard,
  hasSearchParamChanges,
  SEARCH_DEBOUNCE_MS,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

export function BlacklistControls({
  total,
  activeCount,
  removedCount,
}: {
  total: number;
  activeCount: number;
  removedCount: number;
}) {
  const tBl = useTranslations("customers.blacklistPage");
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
  const status = params.get("status") ?? "all";

  const statusOptions = [
    ["all", tCommon("all")],
    ["active", tStatus("ACTIVE")],
    ["removed", tStatus("REMOVED")],
  ] as const;

  const commitNavigate = (nextQuery: string, nextStatus?: string) => {
    const base = activeParamsRef.current;
    const resolvedStatus = nextStatus ?? base.get("status") ?? "all";
    if (!hasSearchParamChanges(base, { q: nextQuery, status: resolvedStatus }, { status: "all" })) {
      return;
    }
    const next = new URLSearchParams(base.toString());
    const trimmed = nextQuery.trim();
    if (trimmed) next.set("q", trimmed);
    else next.delete("q");
    if (resolvedStatus !== "all") next.set("status", resolvedStatus);
    else next.delete("status");
    next.delete("page");
    activeParamsRef.current = next;
    syncGuard.markDispatched(canonicalQuery(next));
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`));
  };

  const debouncedSearch = useDebouncedCallback(
    (nextQuery: string) => commitNavigate(nextQuery),
    SEARCH_DEBOUNCE_MS,
  );

  const navigate = (nextQuery: string, nextStatus?: string) => {
    debouncedSearch.cancel();
    commitNavigate(nextQuery, nextStatus);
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

  const countFor = (value: string) =>
    value === "active"
      ? activeCount
      : value === "removed"
        ? removedCount
        : activeCount + removedCount;

  return (
    <div className="mt-6 space-y-3" aria-busy={pending}>
      <div className="flex max-w-xl gap-2">
        <label className="min-w-0 flex-1 text-sm">
          <span className="sr-only">{tCommon("search")}</span>
          <input
            value={query}
            maxLength={120}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              queryRef.current = value;
              debouncedSearch.run(value);
            }}
            placeholder={tBl("searchPlaceholder")}
            className="min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3"
          />
        </label>
        {query && (
          <button
            type="button"
            onClick={() => {
              debouncedSearch.cancel();
              setQuery("");
              queryRef.current = "";
              navigate("");
            }}
            className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm"
          >
            {tCommon("clear")}
          </button>
        )}
      </div>

      <div className="flex max-w-full flex-wrap items-center gap-2">
        {statusOptions.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => navigate(queryRef.current, value)}
            aria-pressed={status === value}
            className={`min-h-10 shrink-0 rounded-full border px-3 text-sm ${status === value ? "border-[var(--accent)] bg-[var(--accent)] font-medium text-black" : "border-[var(--edge)]"}`}
          >
            {label} ({countFor(value)})
          </button>
        ))}
        {(status !== "all" || query) && (
          <button
            type="button"
            onClick={() => {
              debouncedSearch.cancel();
              setQuery("");
              queryRef.current = "";
              navigate("", "all");
            }}
            className="min-h-10 px-2 text-sm text-[var(--accent)]"
          >
            {tCommon("resetFilters")}
          </button>
        )}
      </div>

      <p className="text-sm text-[var(--muted)]" role="status">
        {pending ? tBl("updatingRegister") : tBl("matchingRecords", { count: total })}
      </p>
      <InlineLoadingBar pending={pending} />
    </div>
  );
}

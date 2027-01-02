"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search } from "@/components/erp-icons";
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
    <div
      className="space-y-3 rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_6px_24px_rgba(15,23,42,0.04)]"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex max-w-xl flex-1 gap-2">
          <label className="relative min-w-0 flex-1 text-sm">
            <span className="sr-only">{tCommon("search")}</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            />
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
              className="min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white ps-9 pe-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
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
              className="min-h-11 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-medium text-[#475569] transition hover:bg-[#F8FAFC]"
            >
              {tCommon("clear")}
            </button>
          )}
        </div>

        <p className="shrink-0 text-xs font-medium text-[#64748B]" role="status">
          {pending ? tBl("updatingRegister") : tBl("matchingRecords", { count: total })}
        </p>
      </div>

      <div className="flex max-w-full flex-wrap items-center gap-2">
        {statusOptions.map(([value, label]) => {
          const active = status === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => navigate(queryRef.current, value)}
              aria-pressed={active}
              data-keep-light-text={active ? "" : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition ${
                active
                  ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-sm"
                  : "border-[#D8DEE8] bg-white text-[#334155] hover:border-[#9A742E]/50 hover:bg-[#FDF9F0]"
              }`}
            >
              <span>{label}</span>
              <span
                data-keep-light-text={active ? "" : undefined}
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  active ? "bg-white/15 text-white" : "bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {countFor(value)}
              </span>
            </button>
          );
        })}
        {(status !== "all" || query) && (
          <button
            type="button"
            onClick={() => {
              debouncedSearch.cancel();
              setQuery("");
              queryRef.current = "";
              navigate("", "all");
            }}
            className="min-h-9 px-2 text-xs font-semibold text-[#8A6420] hover:underline"
          >
            {tCommon("resetFilters")}
          </button>
        )}
      </div>

      <InlineLoadingBar pending={pending} />
    </div>
  );
}

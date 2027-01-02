"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { IconSelect } from "@/components/icon-select";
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
const METHODS = ["", "CASH", "CARD", "BANK_TRANSFER", "ONLINE"] as const;

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#94A3B8]"
    >
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.5 13.5 3.5 3.5" />
    </svg>
  );
}

function AllBranchesIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
    >
      <rect x="3" y="4" width="7" height="16" rx="1" />
      <rect x="14" y="8" width="7" height="12" rx="1" />
      <path d="M6.5 8h.01M6.5 12h.01M6.5 16h.01M17.5 12h.01M17.5 16h.01" />
    </svg>
  );
}

function BranchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
    >
      <path d="M4 20V6l8-3 8 3v14" />
      <path d="M9 10h2M13 10h2M9 14h2M13 14h2" />
      <path d="M10 20v-3h4v3" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
    >
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
    >
      <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
      <path d="M8 2.5v4M16 2.5v4M3.5 9.5h17" />
    </svg>
  );
}

export function FinanceControls({
  total,
  branches,
  isFine,
}: {
  total: number;
  branches: BranchOption[];
  isFine: boolean;
}) {
  const tFinance = useTranslations("finance");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tNav = useTranslations("nav");
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [datesOpen, setDatesOpen] = useState(Boolean(params.get("from") || params.get("to")));
  const queryRef = useRef(query);
  const activeParamsRef = useRef(new URLSearchParams(params.toString()));
  const [syncGuard] = useState(createUrlSyncGuard);

  const branch = params.get("branch") ?? "";
  const method = params.get("method") ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const dateCount = [from, to].filter(Boolean).length;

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
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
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

  const hasFilters = Boolean(query || branch || method || from || to);

  return (
    <div
      className="space-y-3 border-b border-[var(--edge)] bg-[#FAFBFD] px-4 py-3.5 sm:px-5 print:hidden"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <label className="relative block min-w-0 flex-1 lg:max-w-[300px]">
          <span className="sr-only">{tCommon("search")}</span>
          <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center">
            <SearchIcon />
          </span>
          <input
            value={query}
            maxLength={120}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              queryRef.current = value;
              debouncedSearch.run();
            }}
            placeholder={tFinance("searchPlaceholder")}
            className="min-h-10 w-full min-w-0 rounded-xl border border-[var(--edge)] bg-white pe-3 ps-9 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
          />
        </label>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <div className={`grid gap-2 sm:flex sm:items-center ${isFine ? "" : "grid-cols-2"}`}>
            <div className="min-w-0 sm:w-[175px]">
              <IconSelect
                name="branch"
                value={branch}
                onChange={(val) => updateParams({ branch: val })}
                placeholder={tCommon("allBranches")}
                ariaLabel={tCommon("branch")}
                searchable
                options={[
                  { value: "", label: tCommon("allBranches"), icon: <AllBranchesIcon /> },
                  ...branches.map((item) => ({
                    value: item.id,
                    label: item.name,
                    sublabel: item.code,
                    icon: <BranchIcon />,
                  })),
                ]}
              />
            </div>

            {!isFine && (
              <div className="min-w-0 sm:w-[165px]">
                <IconSelect
                  name="method"
                  value={method}
                  onChange={(val) => updateParams({ method: val })}
                  placeholder={tCommon("allModes")}
                  ariaLabel={tCommon("paymentMode")}
                  options={METHODS.map((item) => ({
                    value: item,
                    label: item ? translateStatus(tStatus, item) : tCommon("allModes"),
                    icon: <WalletIcon />,
                  }))}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDatesOpen((prev) => !prev)}
            aria-expanded={datesOpen}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              datesOpen || dateCount > 0
                ? "border-[#C89B4B] bg-[#FAF6EC] text-[#8A6830]"
                : "border-[var(--edge)] bg-white text-[#475569] hover:border-[#C89B4B] hover:text-[#0F172A]"
            }`}
          >
            <CalendarIcon />
            <span>{tNav("filters")}</span>
            {dateCount > 0 && (
              <span
                data-keep-light-text
                className="rounded-full bg-[#8A6830] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white"
              >
                {dateCount}
              </span>
            )}
          </button>

          <span role="status" className="whitespace-nowrap text-xs font-medium text-[#64748B]">
            {tCommon("recordsCount", { count: total })}
          </span>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                debouncedSearch.cancel();
                setQuery("");
                queryRef.current = "";
                updateParams({ q: "", branch: "", method: "", from: "", to: "" }, false);
              }}
              className="cursor-pointer whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-[#8A6830] hover:bg-[#FAF6EC] hover:underline"
            >
              {tCommon("clear")}
            </button>
          )}
        </div>
      </div>

      {datesOpen && (
        <div className="grid gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3 sm:grid-cols-2">
          <label className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
            {tFinance("fromLabel")}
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
              className="mt-1 min-h-10 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-xs text-[#0F172A] focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
            />
          </label>
          <label className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
            {tFinance("toLabel")}
            <input
              type="date"
              min={from || undefined}
              value={to}
              onChange={(event) => updateParams({ to: event.target.value })}
              className="mt-1 min-h-10 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-xs text-[#0F172A] focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
            />
          </label>
        </div>
      )}

      <InlineLoadingBar pending={pending} />
    </div>
  );
}

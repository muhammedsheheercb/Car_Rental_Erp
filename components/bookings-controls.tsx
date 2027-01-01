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

const STATUSES = ["", "RESERVED", "ACTIVE", "RETURNED", "CANCELLED"] as const;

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

function FilterSlidersIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
    >
      <path d="M3 5h14M6 10h8M8.5 15h3" />
    </svg>
  );
}

function AllStatusesIcon() {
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
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  );
}

function ReservedStatusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-sky-600"
    >
      <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
      <path d="M8 2.5v4M16 2.5v4M3.5 9.5h17" />
    </svg>
  );
}

function ActiveStatusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-emerald-600"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8.5 5 3.5-5 3.5v-7Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ReturnedStatusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-slate-600"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.2 2.3 2.3 4.7-4.8" />
    </svg>
  );
}

function CancelledStatusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-red-600"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6M15 9l-6 6" />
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

function statusIcon(status: (typeof STATUSES)[number]) {
  switch (status) {
    case "RESERVED":
      return <ReservedStatusIcon />;
    case "ACTIVE":
      return <ActiveStatusIcon />;
    case "RETURNED":
      return <ReturnedStatusIcon />;
    case "CANCELLED":
      return <CancelledStatusIcon />;
    default:
      return <AllStatusesIcon />;
  }
}

export function BookingsControls({ total, branches }: { total: number; branches: BranchOption[] }) {
  const tRentals = useTranslations("rentals");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tNav = useTranslations("nav");
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const queryRef = useRef(query);
  const activeParamsRef = useRef(new URLSearchParams(params.toString()));
  const [syncGuard] = useState(createUrlSyncGuard);

  const status = params.get("status") ?? "";
  const branch = params.get("branch") ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";

  const activeAdvancedCount = [status, branch, from, to].filter(Boolean).length;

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
  const inputCls =
    "min-h-10 w-full min-w-0 rounded-xl border border-[var(--edge)] bg-white px-3 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm";

  return (
    <div
      className="space-y-3 border-b border-[var(--edge)] bg-[#FAFBFD] p-3.5 sm:p-4"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-end">
        {/* Search Bar + Mobile Filter Toggle */}
        <div className="flex items-end gap-2 lg:min-w-[240px] lg:flex-[1.3]">
          <label className="min-w-0 flex-1 text-[11px] font-medium text-[var(--muted)]">
            {tRentals("searchBookings")}
            <span className="relative mt-1 block">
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
                placeholder={tRentals("searchBookingsPlaceholder")}
                className={`${inputCls} ps-9`}
              />
            </span>
          </label>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            aria-expanded={mobileFiltersOpen}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors lg:hidden ${
              mobileFiltersOpen || activeAdvancedCount > 0
                ? "border-[#C89B4B] bg-[#FAF6EC] text-[#8A6830]"
                : "border-[var(--edge)] bg-white text-[#334155] hover:border-[#C89B4B]"
            }`}
          >
            <FilterSlidersIcon />
            <span>{tNav("filters")}</span>
            {activeAdvancedCount > 0 && (
              <span
                data-keep-light-text
                className="rounded-full bg-[#8A6830] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white"
              >
                {activeAdvancedCount}
              </span>
            )}
          </button>
        </div>

        {/* Advanced Filters (collapsible on mobile, inline row on desktop) */}
        <div
          className={`${
            mobileFiltersOpen ? "grid" : "hidden"
          } grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid lg:flex-[2.2] lg:grid-cols-4`}
        >
          <div className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
            <label htmlFor="bookings-filter-status" className="block">
              {tCommon("status")}
            </label>
            <div className="mt-1">
              <IconSelect
                id="bookings-filter-status"
                name="status"
                value={status}
                onChange={(val) => updateParams({ status: val })}
                placeholder={tCommon("allStatuses")}
                options={STATUSES.map((item) => ({
                  value: item,
                  label: item ? translateStatus(tStatus, item) : tCommon("allStatuses"),
                  icon: statusIcon(item),
                }))}
              />
            </div>
          </div>
          <div className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
            <label htmlFor="bookings-filter-branch" className="block">
              {tCommon("branch")}
            </label>
            <div className="mt-1">
              <IconSelect
                id="bookings-filter-branch"
                name="branch"
                value={branch}
                onChange={(val) => updateParams({ branch: val })}
                placeholder={tCommon("allBranches")}
                searchable
                options={[
                  {
                    value: "",
                    label: tCommon("allBranches"),
                    icon: <AllBranchesIcon />,
                  },
                  ...branches.map((item) => ({
                    value: item.id,
                    label: item.name,
                    sublabel: item.code,
                    icon: <BranchIcon />,
                  })),
                ]}
              />
            </div>
          </div>
          <label className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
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
              className={`mt-1 ${inputCls}`}
            />
          </label>
          <label className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
            {tCommon("toDate")}
            <input
              type="date"
              min={from || undefined}
              value={to}
              onChange={(event) => updateParams({ to: event.target.value })}
              className={`mt-1 ${inputCls}`}
            />
          </label>
        </div>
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
            className="min-h-8 cursor-pointer rounded-lg px-2 text-xs font-semibold text-[#8A6830] hover:bg-[#FAF6EC] hover:underline"
          >
            {tCommon("clearFilters")}
          </button>
        )}
      </div>
      <InlineLoadingBar pending={pending} />
    </div>
  );
}

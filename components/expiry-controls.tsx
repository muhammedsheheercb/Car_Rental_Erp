"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { IconSelect } from "@/components/icon-select";
import { InlineLoadingBar } from "@/components/loading-ui";
import {
  canonicalQuery,
  createUrlSyncGuard,
  hasSearchParamChanges,
  SEARCH_DEBOUNCE_MS,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

type BranchOption = { id: string; name: string; code: string };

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

function DocIcon() {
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
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-emerald-700"
    >
      <path d="M12 3 5 6v6c0 4.5 3 8 7 9 4-1 7-4.5 7-9V6l-7-3Z" />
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

export function ExpiryControls({ total, branches }: { total: number; branches: BranchOption[] }) {
  const tExpiry = useTranslations("fleet.expiry");
  const tFleet = useTranslations("fleet");
  const tCommon = useTranslations("common");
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
  const docType = params.get("docType") ?? "all";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const status = params.get("status") ?? "";

  const dateCount = [from, to].filter(Boolean).length;

  const commitParams = (updates: Record<string, string>, preserveQuery = true) => {
    const base = activeParamsRef.current;
    const merged: Record<string, string> = preserveQuery
      ? { q: queryRef.current, ...updates }
      : updates;
    if (!hasSearchParamChanges(base, merged, { docType: "all" })) return;
    const next = new URLSearchParams(base.toString());
    for (const [key, value] of Object.entries(merged)) {
      const trimmed = value.trim();
      if (trimmed && !(key === "docType" && trimmed === "all")) next.set(key, trimmed);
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

  const hasFilters = Boolean(query || branch || docType !== "all" || from || to || status);

  return (
    <div
      className="space-y-3 border-b border-[var(--edge)] px-4 py-3.5 sm:px-5"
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
            placeholder={tExpiry("searchPlaceholder")}
            className="min-h-10 w-full min-w-0 rounded-xl border border-[var(--edge)] bg-white pe-3 ps-9 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
          />
        </label>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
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

            <div className="min-w-0 sm:w-[165px]">
              <IconSelect
                name="docType"
                value={docType}
                onChange={(val) => updateParams({ docType: val })}
                placeholder={tCommon("allDocuments")}
                ariaLabel={tExpiry("documentType")}
                options={[
                  { value: "all", label: tCommon("allDocuments"), icon: <DocIcon /> },
                  { value: "mulkiya", label: tFleet("mulkiya"), icon: <DocIcon /> },
                  { value: "insurance", label: tFleet("insurance"), icon: <ShieldIcon /> },
                ]}
              />
            </div>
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
            <span>{tExpiry("dateFilter")}</span>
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
            {tExpiry("recordsCount", { count: total })}
          </span>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                debouncedSearch.cancel();
                setQuery("");
                queryRef.current = "";
                updateParams(
                  { q: "", branch: "", docType: "all", from: "", to: "", status: "" },
                  false,
                );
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
            {tExpiry("expiryFrom")}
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
            {tExpiry("expiryTo")}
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

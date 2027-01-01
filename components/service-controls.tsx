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

type BranchOption = { id: string; name: string };

const STATUSES = ["", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;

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

function StatusDotIcon({ color }: { color: string }) {
  return <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${color}`} />;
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
    case "SCHEDULED":
      return <StatusDotIcon color="bg-sky-600" />;
    case "IN_PROGRESS":
      return <StatusDotIcon color="bg-amber-500" />;
    case "COMPLETED":
      return <StatusDotIcon color="bg-emerald-600" />;
    case "CANCELLED":
      return <StatusDotIcon color="bg-red-500" />;
    default:
      return <AllStatusesIcon />;
  }
}

export function ServiceControls({ total, branches }: { total: number; branches: BranchOption[] }) {
  const tService = useTranslations("service");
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

  const hasFilters = Boolean(query || status || branch);

  return (
    <div
      className="space-y-2.5 border-b border-[var(--edge)] px-4 py-3.5 sm:px-5"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        {/* Search Input */}
        <label className="relative block min-w-0 flex-1 lg:max-w-[380px]">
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
            placeholder={tService("searchPlaceholder")}
            className="min-h-10 w-full min-w-0 rounded-xl border border-[var(--edge)] bg-white pe-3 ps-9 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
          />
        </label>

        {/* Right side controls: Status, Branch, Count */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <div className="min-w-0 sm:w-[155px]">
              <IconSelect
                name="status"
                value={status}
                onChange={(val) => updateParams({ status: val })}
                placeholder={tCommon("allStatuses")}
                ariaLabel={tCommon("status")}
                options={STATUSES.map((item) => ({
                  value: item,
                  label: item ? translateStatus(tStatus, item) : tCommon("allStatuses"),
                  icon: statusIcon(item),
                }))}
              />
            </div>

            <div className="min-w-0 sm:w-[165px]">
              <IconSelect
                name="branch"
                value={branch}
                onChange={(val) => updateParams({ branch: val })}
                placeholder={tCommon("allBranches")}
                ariaLabel={tCommon("branch")}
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
                    icon: <BranchIcon />,
                  })),
                ]}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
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
                  updateParams({ q: "", status: "", branch: "" }, false);
                }}
                className="cursor-pointer whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-[#8A6830] hover:bg-[#FAF6EC] hover:underline"
              >
                {tCommon("clear")}
              </button>
            )}
          </div>
        </div>
      </div>

      <InlineLoadingBar pending={pending} />
    </div>
  );
}

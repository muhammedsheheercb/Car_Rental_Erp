"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { IconSelect } from "@/components/icon-select";
import { InlineLoadingBar } from "@/components/loading-ui";
import {
  createUrlSyncGuard,
  hasSearchParamChanges,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

type Option = { id: string; name: string };
type ModelOption = Option & { brandId: string };
type BranchOption = Option & { code: string };

export type FleetFilterCounts = {
  all: number;
  available: number;
  on_rent: number;
  reserved: number;
  blocked: number;
  inactive: number;
  mulkiya_expired: number;
  insurance_expired: number;
};

const FLEET_SEARCH_DEBOUNCE_MS = 500;

function canonicalQuery(searchParams: URLSearchParams): string {
  const sorted = new URLSearchParams(searchParams.toString());
  sorted.sort();
  return sorted.toString();
}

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

function TagIcon() {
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
      <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
      <circle cx="7" cy="7" r="1.2" fill="currentColor" />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
    >
      <path d="M3 5h14M6 10h8M8.5 15h3" />
    </svg>
  );
}

export function FleetStatusPills({ counts }: { counts: FleetFilterCounts }) {
  const tFleet = useTranslations("fleet");
  const tStatus = useTranslations("status");
  const tCommon = useTranslations("common");
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();

  const filter = params.get("filter") ?? "all";

  const statusFilters: Array<[keyof FleetFilterCounts, string]> = [
    ["all", tFleet("filterAll")],
    ["available", tStatus("AVAILABLE")],
    ["on_rent", tStatus("ON_RENT")],
    ["reserved", tStatus("RESERVED")],
    ["blocked", tStatus("SERVICE_OR_TRANSFER")],
    ["inactive", tStatus("INACTIVE")],
    ["mulkiya_expired", tFleet("filterMulkiyaExpired")],
    ["insurance_expired", tFleet("filterInsuranceExpired")],
  ];

  const selectFilter = (value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value && value !== "all") next.set("filter", value);
    else next.delete("filter");
    next.delete("page");
    start(() =>
      router.replace(`${pathname}${next.size ? `?${next}` : ""}`, {
        scroll: false,
      }),
    );
  };

  const hasFilter =
    filter !== "all" ||
    Boolean(
      params.get("q") ||
        params.get("registration") ||
        params.get("branch") ||
        params.get("brand") ||
        params.get("model"),
    );

  return (
    <div
      className="flex max-w-full flex-wrap items-center gap-2 pb-0.5"
      aria-busy={pending || undefined}
    >
      {statusFilters.map(([value, label]) => {
        const active = filter === value;
        return (
          <button
            key={value}
            type="button"
            data-keep-light-text={active ? "" : undefined}
            onClick={() => selectFilter(value)}
            aria-pressed={active}
            className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-[13px] ${
              active
                ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-[0_2px_8px_rgba(15,28,46,0.18)]"
                : "border-[var(--edge)] bg-white text-[#334155] hover:border-[#C89B4B] hover:text-[#0F172A]"
            }`}
          >
            <span className="whitespace-nowrap">{label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none ${
                active ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]"
              }`}
              data-keep-light-text={active ? "" : undefined}
            >
              {counts[value]}
            </span>
          </button>
        );
      })}
      {hasFilter && (
        <button
          type="button"
          onClick={() => {
            start(() => router.replace(pathname, { scroll: false }));
          }}
          className="inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-full px-2.5 text-xs font-semibold text-[#8A6830] hover:bg-[#FAF6EC] hover:underline"
        >
          {tCommon("clearAll")}
        </button>
      )}
    </div>
  );
}

export function FleetControls({
  total,
  branches = [],
  brands = [],
  models = [],
}: {
  total: number;
  branches?: BranchOption[];
  brands?: Option[];
  models?: ModelOption[];
}) {
  const tFleet = useTranslations("fleet");
  const tCommon = useTranslations("common");
  const tFilters = useTranslations("filters");
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [registration, setRegistration] = useState(params.get("registration") ?? "");
  const [moreOpen, setMoreOpen] = useState(
    Boolean(params.get("registration") || params.get("model")),
  );
  const queryRef = useRef(query);
  const regRef = useRef(registration);
  const activeParamsRef = useRef(new URLSearchParams(params.toString()));
  const [syncGuard] = useState(createUrlSyncGuard);

  const branch = params.get("branch") ?? "";
  const brand = params.get("brand") ?? "";
  const model = params.get("model") ?? "";

  const extraCount = [registration, model].filter(Boolean).length;

  const visibleModels = useMemo(() => {
    if (!brand) return models;
    const matchedBrand = brands.find(
      (b) => b.id === brand || b.name.toLowerCase() === brand.toLowerCase(),
    );
    return matchedBrand ? models.filter((m) => m.brandId === matchedBrand.id) : models;
  }, [brand, brands, models]);

  const commitParams = (updates: Record<string, string>, preserveInputs = true) => {
    const base = activeParamsRef.current;
    const merged: Record<string, string> = preserveInputs
      ? { q: queryRef.current, registration: regRef.current, ...updates }
      : updates;
    if (!hasSearchParamChanges(base, merged, { filter: "all" })) return;
    const next = new URLSearchParams(base.toString());
    for (const [key, value] of Object.entries(merged)) {
      const trimmed = value.trim();
      if (trimmed && !(key === "filter" && trimmed === "all")) next.set(key, trimmed);
      else next.delete(key);
    }
    next.delete("page");
    activeParamsRef.current = next;
    syncGuard.markDispatched(canonicalQuery(next));
    start(() =>
      router.replace(`${pathname}${next.size ? `?${next}` : ""}`, {
        scroll: false,
      }),
    );
  };

  const debouncedSearch = useDebouncedCallback(() => commitParams({}), FLEET_SEARCH_DEBOUNCE_MS);

  const updateParams = (updates: Record<string, string>, preserveInputs = true) => {
    debouncedSearch.cancel();
    commitParams(updates, preserveInputs);
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(params.toString());
    if (!syncGuard.shouldSyncFromUrl(canonicalQuery(urlParams), debouncedSearch.isPending())) {
      return;
    }
    activeParamsRef.current = urlParams;
    const nextQ = urlParams.get("q") ?? "";
    const nextReg = urlParams.get("registration") ?? "";
    setQuery(nextQ);
    setRegistration(nextReg);
    queryRef.current = nextQ;
    regRef.current = nextReg;
  }, [debouncedSearch, params, syncGuard]);

  return (
    <div
      className="space-y-3 border-b border-[var(--edge)] px-4 py-3.5 sm:px-5"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p role="status" className="shrink-0 text-sm font-medium text-[#475569]">
          {pending ? tFleet("updatingOverview") : tFleet("vehiclesCount", { count: total })}
        </p>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          {/* Search input */}
          <label className="relative block min-w-0 flex-1 sm:min-w-[230px] sm:max-w-[290px]">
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
              placeholder={tFleet("searchPlaceholder")}
              className="min-h-10 w-full min-w-0 rounded-xl border border-[var(--edge)] bg-white pe-3 ps-9 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
            />
          </label>

          {/* Branch & Brand Dropdowns */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <div className="min-w-0 sm:w-[175px]">
              <IconSelect
                name="branch"
                value={branch}
                onChange={(val) => updateParams({ branch: val })}
                placeholder={tCommon("allBranches")}
                ariaLabel={tFilters("branch")}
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

            <div className="min-w-0 sm:w-[160px]">
              <IconSelect
                name="brand"
                value={brand}
                onChange={(val) => updateParams({ brand: val, model: "" })}
                placeholder={tCommon("allBrands")}
                ariaLabel={tFilters("brand")}
                searchable
                options={[
                  {
                    value: "",
                    label: tCommon("allBrands"),
                    icon: <TagIcon />,
                  },
                  ...brands.map((item) => ({
                    value: item.name,
                    label: item.name,
                    icon: <TagIcon />,
                  })),
                ]}
              />
            </div>
          </div>

          {/* Toggle for additional existing filters (Plate / Model) */}
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              moreOpen || extraCount > 0
                ? "border-[#C89B4B] bg-[#FAF6EC] text-[#8A6830]"
                : "border-[var(--edge)] bg-white text-[#475569] hover:border-[#C89B4B] hover:text-[#0F172A]"
            }`}
          >
            <SlidersIcon />
            <span>{tFleet("moreFilters")}</span>
            {extraCount > 0 && (
              <span
                data-keep-light-text
                className="rounded-full bg-[#8A6830] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white"
              >
                {extraCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Expandable Plate & Model Filters */}
      {moreOpen && (
        <div className="grid gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3 sm:grid-cols-2">
          <label className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
            {tFilters("registrationNumber")}
            <input
              value={registration}
              maxLength={120}
              onChange={(event) => {
                const value = event.target.value;
                setRegistration(value);
                regRef.current = value;
                debouncedSearch.run();
              }}
              placeholder={tFleet("regPlaceholder")}
              className="mt-1 min-h-10 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-xs text-[#0F172A] focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
            />
          </label>

          <label className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
            {tFilters("model")}
            <select
              value={model}
              onChange={(event) => updateParams({ model: event.target.value })}
              className="mt-1 min-h-10 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-xs text-[#0F172A] focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
            >
              <option value="">{tCommon("allModels")}</option>
              {visibleModels.map((item) => (
                <option key={item.id} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <InlineLoadingBar pending={pending} />
    </div>
  );
}

"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { InlineLoadingBar } from "@/components/loading-ui";
import {
  createUrlSyncGuard,
  hasSearchParamChanges,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

type Option = { id: string; name: string };
type ModelOption = Option & { brandId: string };
type BranchOption = Option & { code: string };

const FLEET_SEARCH_DEBOUNCE_MS = 500;

function canonicalQuery(searchParams: URLSearchParams): string {
  const sorted = new URLSearchParams(searchParams.toString());
  sorted.sort();
  return sorted.toString();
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
  const tStatus = useTranslations("status");
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [registration, setRegistration] = useState(params.get("registration") ?? "");
  const queryRef = useRef(query);
  const regRef = useRef(registration);
  const activeParamsRef = useRef(new URLSearchParams(params.toString()));
  const [syncGuard] = useState(createUrlSyncGuard);

  const filter = params.get("filter") ?? "all";
  const branch = params.get("branch") ?? "";
  const brand = params.get("brand") ?? "";
  const model = params.get("model") ?? "";

  const statusFilters = [
    ["all", tFleet("filterAll")],
    ["available", tStatus("AVAILABLE")],
    ["on_rent", tStatus("ON_RENT")],
    ["reserved", tStatus("RESERVED")],
    ["blocked", tStatus("SERVICE_OR_TRANSFER")],
    ["inactive", tStatus("INACTIVE")],
    ["mulkiya_expired", tFleet("filterMulkiyaExpired")],
    ["insurance_expired", tFleet("filterInsuranceExpired")],
  ] as const;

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

  const hasAnyFilter = Boolean(
    query || registration || branch || brand || model || filter !== "all",
  );

  return (
    <div className="mt-6 space-y-3" aria-busy={pending}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs text-[var(--muted)]">
          {tCommon("search")}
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
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
          />
        </label>

        <label className="text-xs text-[var(--muted)]">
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
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
          />
        </label>

        <label className="text-xs text-[var(--muted)]">
          {tFilters("branch")}
          <select
            value={branch}
            onChange={(event) => updateParams({ branch: event.target.value })}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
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
          {tFilters("brand")}
          <select
            value={brand}
            onChange={(event) => updateParams({ brand: event.target.value, model: "" })}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
          >
            <option value="">{tCommon("allBrands")}</option>
            {brands.map((item) => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-[var(--muted)]">
          {tFilters("model")}
          <select
            value={model}
            onChange={(event) => updateParams({ model: event.target.value })}
            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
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

      <div className="flex max-w-full items-center gap-2 overflow-x-auto pb-1 [overscroll-behavior-inline:contain]">
        {statusFilters.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => updateParams({ filter: value })}
            aria-pressed={filter === value}
            className={`min-h-10 shrink-0 rounded-full border px-3 text-sm ${filter === value ? "border-[var(--accent)] bg-[var(--accent)] font-medium text-black" : "border-[var(--edge)]"}`}
          >
            {label}
          </button>
        ))}
        {hasAnyFilter && (
          <button
            type="button"
            onClick={() => {
              debouncedSearch.cancel();
              setQuery("");
              setRegistration("");
              queryRef.current = "";
              regRef.current = "";
              updateParams(
                {
                  q: "",
                  registration: "",
                  branch: "",
                  brand: "",
                  model: "",
                  filter: "all",
                },
                false,
              );
            }}
            className="min-h-10 shrink-0 rounded-full px-3 text-sm text-[var(--accent)]"
          >
            {tCommon("clearAll")}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted)]">
        <p role="status">
          {pending ? tFleet("updatingOverview") : tFleet("vehiclesCount", { count: total })}
        </p>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
            {tFleet("legendRented")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
            {tFleet("legendAvailable")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            {tFleet("legendReserved")}
          </span>
        </div>
      </div>
      <InlineLoadingBar pending={pending} />
    </div>
  );
}

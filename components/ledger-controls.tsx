"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, Users } from "@/components/erp-icons";
import { InlineLoadingBar } from "@/components/loading-ui";
import { LEDGER_FILTER_TYPES, type LedgerFilterType } from "@/features/ledger/calculations";
import { translateStatus } from "@/lib/i18n-helpers";
import {
  canonicalQuery,
  createUrlSyncGuard,
  hasSearchParamChanges,
  SEARCH_DEBOUNCE_MS,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

type CustomerOption = {
  id: string;
  customerNumber: string;
  name: string;
  mobile: string;
  blacklistId: string | null;
  isActive: boolean;
};

export function LedgerCustomerPicker({
  customers,
  selectedCustomerId,
  initialQuery,
}: {
  customers: CustomerOption[];
  selectedCustomerId: string;
  initialQuery: string;
}) {
  const tLedger = useTranslations("ledger");
  const tStatus = useTranslations("status");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(initialQuery);
  const queryRef = useRef(query);
  const activeParamsRef = useRef(new URLSearchParams(searchParams.toString()));
  const [syncGuard] = useState(createUrlSyncGuard);

  const commitQuery = (value: string) => {
    const base = activeParamsRef.current;
    if (!hasSearchParamChanges(base, { q: value })) return;
    const next = new URLSearchParams(base.toString());
    const trimmed = value.trim();
    if (trimmed) next.set("q", trimmed);
    else next.delete("q");
    next.delete("page");
    activeParamsRef.current = next;
    syncGuard.markDispatched(canonicalQuery(next));
    startTransition(() => {
      router.replace(`${pathname}${next.size ? `?${next.toString()}` : ""}` as never, {
        scroll: false,
      });
    });
  };

  const debouncedSearch = useDebouncedCallback(
    (value: string) => commitQuery(value),
    SEARCH_DEBOUNCE_MS,
  );

  useEffect(() => {
    const urlParams = new URLSearchParams(searchParams.toString());
    if (!syncGuard.shouldSyncFromUrl(canonicalQuery(urlParams), debouncedSearch.isPending())) {
      return;
    }
    activeParamsRef.current = urlParams;
    const nextQ = urlParams.get("q") ?? "";
    setQuery(nextQ);
    queryRef.current = nextQ;
  }, [debouncedSearch, searchParams, syncGuard]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    queryRef.current = value;
    debouncedSearch.run(value);
  };

  const selectCustomer = (nextCustomerId: string) => {
    debouncedSearch.cancel();
    const next = new URLSearchParams();
    const trimmed = queryRef.current.trim();
    if (trimmed) next.set("q", trimmed);
    if (nextCustomerId) next.set("customerId", nextCustomerId);
    activeParamsRef.current = next;
    syncGuard.markDispatched(canonicalQuery(next));
    startTransition(() => {
      router.push(`${pathname}${next.size ? `?${next.toString()}` : ""}` as never);
    });
  };

  return (
    <div
      aria-busy={pending}
      className="grid gap-3 rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_6px_24px_rgba(15,23,42,0.04)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto] md:items-end print:hidden"
    >
      <label className="block text-xs font-medium text-[#475569]">
        {tLedger("searchCustomer")}
        <div className="relative mt-1.5">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
          />
          <input
            type="search"
            name="q"
            maxLength={120}
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={tLedger("searchPlaceholder")}
            aria-label={tLedger("searchCustomer")}
            className="min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white ps-9 pe-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
          />
        </div>
      </label>

      <label className="block text-xs font-medium text-[#475569]">
        {tLedger("selectCustomer", { count: customers.length })}
        <div className="relative mt-1.5">
          <Users
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
          />
          <select
            aria-label={tLedger("chooseCustomer")}
            value={selectedCustomerId}
            onChange={(e) => selectCustomer(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white ps-9 pe-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
          >
            <option value="">{tLedger("chooseCustomer")}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.customerNumber} · {c.mobile}
                {c.blacklistId
                  ? ` [${tStatus("BLACKLISTED")}]`
                  : !c.isActive
                    ? ` [${tStatus("INACTIVE")}]`
                    : ""}
              </option>
            ))}
          </select>
        </div>
      </label>

      {selectedCustomerId && (
        <button
          type="button"
          onClick={() => selectCustomer("")}
          className="min-h-11 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-medium text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
        >
          {tLedger("allCustomers")}
        </button>
      )}
      <InlineLoadingBar pending={pending} className="md:col-span-full" />
    </div>
  );
}

export function LedgerTransactionFilters({
  customerId,
  initialFrom,
  initialTo,
  initialType,
  searchQuery,
}: {
  customerId: string;
  initialFrom: string;
  initialTo: string;
  initialType: LedgerFilterType;
  searchQuery: string;
}) {
  const tLedger = useTranslations("ledger");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const router = useRouter();
  const pathname = usePathname();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [type, setType] = useState<LedgerFilterType>(initialType);

  useEffect(() => {
    setFrom(initialFrom);
    setTo(initialTo);
    setType(initialType);
  }, [initialFrom, initialTo, initialType]);

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    next.set("customerId", customerId);
    if (searchQuery) next.set("q", searchQuery);
    let nextFrom = from;
    let nextTo = to;
    if (nextFrom && nextTo && nextFrom > nextTo) {
      [nextFrom, nextTo] = [nextTo, nextFrom];
    }
    if (nextFrom) next.set("from", nextFrom);
    if (nextTo) next.set("to", nextTo);
    if (type !== "ALL") next.set("type", type);
    router.push(`${pathname}?${next.toString()}` as never);
  };

  const clear = () => {
    setFrom("");
    setTo("");
    setType("ALL");
    const next = new URLSearchParams();
    next.set("customerId", customerId);
    if (searchQuery) next.set("q", searchQuery);
    router.push(`${pathname}?${next.toString()}` as never);
  };

  const hasFilters = Boolean(initialFrom || initialTo || initialType !== "ALL");

  return (
    <form
      onSubmit={apply}
      className="grid gap-3 rounded-xl border border-[var(--edge)] bg-[#FAFBFD] p-3.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_auto] lg:items-end print:hidden"
    >
      <label className="block text-xs font-medium text-[#475569]">
        {tCommon("fromDate")}
        <input
          type="date"
          name="from"
          value={from}
          onChange={(e) => {
            const nextFrom = e.target.value;
            setFrom(nextFrom);
            if (nextFrom && to && nextFrom > to) setTo("");
          }}
          className="mt-1 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
        />
      </label>

      <label className="block text-xs font-medium text-[#475569]">
        {tCommon("toDate")}
        <input
          type="date"
          name="to"
          min={from || undefined}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="mt-1 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
        />
      </label>

      <label className="block text-xs font-medium text-[#475569]">
        {tLedger("transactionType")}
        <select
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value as LedgerFilterType)}
          className="mt-1 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
        >
          {LEDGER_FILTER_TYPES.map((t) => (
            <option key={t} value={t}>
              {t === "ALL" ? tLedger("allTransactionTypes") : translateStatus(tStatus, t)}
            </option>
          ))}
        </select>
      </label>

      <div className="flex gap-2">
        <button
          type="submit"
          data-keep-light-text
          className="min-h-10 flex-1 rounded-xl bg-[#9A742E] px-4 text-sm font-semibold text-white transition hover:bg-[#846224]"
        >
          {tCommon("filter")}
        </button>
        {hasFilters && (
          <button
            type="button"
            onClick={clear}
            className="min-h-10 rounded-xl border border-[#D8DEE8] bg-white px-3 text-sm font-medium text-[#475569] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
          >
            {tCommon("clear")}
          </button>
        )}
      </div>
    </form>
  );
}

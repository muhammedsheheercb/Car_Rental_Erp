"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { CalendarInput } from "@/components/calendar-input";
import { Search } from "@/components/erp-icons";
import { InlineLoadingBar } from "@/components/loading-ui";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import {
  PAYMENT_MODES,
  type PaymentModeFilter,
  REPORT_LIST,
  type ReportDefinition,
  type ReportSlug,
} from "@/features/reports/definitions";
import { translateSafe, translateStatus } from "@/lib/i18n-helpers";

type BranchOption = { id: string; name: string; code: string };

export function ReportsControls({
  definition,
  branches,
  initialFilters,
}: {
  definition: ReportDefinition;
  branches: BranchOption[];
  initialFilters: {
    report: ReportSlug;
    q: string;
    branchId: string;
    status: string;
    paymentMode: PaymentModeFilter;
    from: string;
    to: string;
  };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const tReports = useTranslations("reports");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tActivity = useTranslations("activity");
  const [pending, startTransition] = useTransition();

  const slug = definition.slug;
  const searchPlaceholder = translateSafe(
    tReports,
    `catalog.${slug}.searchPlaceholder`,
    definition.searchPlaceholder,
  );
  const statusLabel = translateSafe(
    tReports,
    `catalog.${slug}.statusLabel`,
    definition.statusLabel,
  );
  const dateRangeLabel = translateSafe(
    tReports,
    `catalog.${slug}.dateRangeLabel`,
    definition.dateRangeLabel,
  );
  const translateStatusOption = (value: string, label: string) => {
    if (slug === "daily-activity") {
      return translateSafe(tActivity, `categories.${value}`, label);
    }
    return translateStatus(tStatus, label);
  };

  const [q, setQ] = useState(initialFilters.q);
  const [branchId, setBranchId] = useState(initialFilters.branchId);
  const [status, setStatus] = useState(initialFilters.status);
  const [paymentMode, setPaymentMode] = useState<PaymentModeFilter>(initialFilters.paymentMode);
  const [from, setFrom] = useState(initialFilters.from);
  const [to, setTo] = useState(initialFilters.to);

  useEffect(() => {
    setQ(initialFilters.q);
    setBranchId(initialFilters.branchId);
    setStatus(initialFilters.status);
    setPaymentMode(initialFilters.paymentMode);
    setFrom(initialFilters.from);
    setTo(initialFilters.to);
  }, [
    initialFilters.q,
    initialFilters.branchId,
    initialFilters.status,
    initialFilters.paymentMode,
    initialFilters.from,
    initialFilters.to,
  ]);

  const navigate = (next: {
    report: ReportSlug;
    q?: string;
    branchId?: string;
    status?: string;
    paymentMode?: PaymentModeFilter;
    from?: string;
    to?: string;
  }) => {
    const params = new URLSearchParams();
    params.set("report", next.report);
    const trimmedQ = (next.q ?? "").trim();
    if (trimmedQ) params.set("q", trimmedQ);
    if (next.branchId) params.set("branchId", next.branchId);
    if (next.status && next.status !== "ALL") params.set("status", next.status);
    if (next.paymentMode && next.paymentMode !== "ALL") params.set("paymentMode", next.paymentMode);
    let nextFrom = next.from ?? "";
    let nextTo = next.to ?? "";
    if (nextFrom && nextTo && nextFrom > nextTo) {
      [nextFrom, nextTo] = [nextTo, nextFrom];
    }
    if (nextFrom) params.set("from", nextFrom);
    if (nextTo) params.set("to", nextTo);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}` as never);
    });
  };

  const selectReport = (nextSlug: ReportSlug) => {
    if (nextSlug === definition.slug) return;
    // Preserve shared branch and Oman date bounds; reset report-specific status/mode/search.
    navigate({
      report: nextSlug,
      branchId,
      from,
      to,
    });
  };

  const apply = (event: React.FormEvent) => {
    event.preventDefault();
    navigate({
      report: definition.slug,
      q,
      branchId,
      status: definition.supportsStatus ? status : "ALL",
      paymentMode: definition.supportsPaymentMode ? paymentMode : "ALL",
      from,
      to,
    });
  };

  const clearFilters = () => {
    setQ("");
    setBranchId("");
    setStatus("ALL");
    setPaymentMode("ALL");
    setFrom("");
    setTo("");
    navigate({ report: definition.slug });
  };

  const applyPreset = (preset: "today" | "7d" | "month" | "all") => {
    if (preset === "all") {
      setFrom("");
      setTo("");
      navigate({
        report: definition.slug,
        q,
        branchId,
        status: definition.supportsStatus ? status : "ALL",
        paymentMode: definition.supportsPaymentMode ? paymentMode : "ALL",
      });
      return;
    }
    const now = new Date();
    const todayStr = formatOmanDateTime(now).slice(0, 10);
    let nextFrom = todayStr;
    const nextTo = todayStr;
    if (preset === "7d") {
      nextFrom = formatOmanDateTime(new Date(now.getTime() - 6 * 86_400_000)).slice(0, 10);
    } else if (preset === "month") {
      nextFrom = `${todayStr.slice(0, 7)}-01`;
    }
    setFrom(nextFrom);
    setTo(nextTo);
    navigate({
      report: definition.slug,
      q,
      branchId,
      status: definition.supportsStatus ? status : "ALL",
      paymentMode: definition.supportsPaymentMode ? paymentMode : "ALL",
      from: nextFrom,
      to: nextTo,
    });
  };

  const hasFilters = Boolean(
    initialFilters.q ||
      initialFilters.branchId ||
      initialFilters.status !== "ALL" ||
      initialFilters.paymentMode !== "ALL" ||
      initialFilters.from ||
      initialFilters.to,
  );

  return (
    <div className="space-y-4 print:hidden" aria-busy={pending}>
      <InlineLoadingBar pending={pending} />
      {/* 12-Report Selector */}
      <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#64748B]">
              {tReports("selectReportHeading")}
            </h2>
          </div>
          <label className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#64748B]">
            <span className="shrink-0">{tReports("jumpTo")}</span>
            <select
              aria-label={tReports("selectReportHeading")}
              value={definition.slug}
              onChange={(e) => selectReport(e.target.value as ReportSlug)}
              className="min-h-10 w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
            >
              {REPORT_LIST.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.number}. {translateSafe(tReports, `catalog.${r.slug}.title`, r.title)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {REPORT_LIST.map((item) => {
            const active = item.slug === definition.slug;
            return (
              <button
                key={item.slug}
                type="button"
                aria-pressed={active}
                data-keep-light-text={active ? "" : undefined}
                onClick={() => selectReport(item.slug)}
                className={`min-h-10 rounded-xl border px-3 py-2 text-start text-xs transition-colors ${
                  active
                    ? "border-[#0F1C2E] bg-[#0F1C2E] font-semibold text-white shadow-sm"
                    : "border-[#E2E8F0] bg-[#FAFBFD] font-medium text-[#334155] hover:border-[#9A742E]/45 hover:bg-[#FDF9F0] hover:text-[#0F172A]"
                }`}
              >
                {translateSafe(tReports, `catalog.${item.slug}.shortTitle`, item.shortTitle)}
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter Bar */}
      <form
        onSubmit={apply}
        className="space-y-4 rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_6px_24px_rgba(15,23,42,0.04)] sm:p-5"
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
            <span>{tCommon("search")}</span>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              />
              <input
                type="search"
                name="q"
                maxLength={120}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={tCommon("search")}
                className="min-h-11 min-w-0 w-full rounded-xl border border-[#CBD5E1] bg-white ps-9 pe-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              />
            </div>
          </label>

          {definition.supportsBranch && (
            <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
              <span>{tCommon("branch")}</span>
              <select
                name="branchId"
                aria-label={tCommon("branch")}
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="min-h-11 min-w-0 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              >
                <option value="">{tCommon("allPermittedBranches")}</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} · {branch.code}
                  </option>
                ))}
              </select>
            </label>
          )}

          {definition.supportsStatus && (
            <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
              <span>{statusLabel}</span>
              <select
                name="status"
                aria-label={statusLabel}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="min-h-11 min-w-0 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              >
                <option value="ALL">{tCommon("all")}</option>
                {definition.statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {translateStatusOption(opt.value, opt.label)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {definition.supportsPaymentMode && (
            <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
              <span>{tCommon("paymentMode")}</span>
              <select
                name="paymentMode"
                aria-label={tCommon("paymentMode")}
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentModeFilter)}
                className="min-h-11 min-w-0 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              >
                <option value="ALL">{tCommon("allPaymentModes")}</option>
                {PAYMENT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {translateStatus(tStatus, mode)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
          <div className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
            <label htmlFor="reportFrom">
              {tReports("fromDateWithLabel", { label: dateRangeLabel })}
            </label>
            <CalendarInput
              id="reportFrom"
              name="from"
              type="date"
              value={from}
              onChange={(nextFrom) => {
                setFrom(nextFrom);
                if (nextFrom && to && nextFrom > to) setTo("");
              }}
              className="min-h-11 min-w-0 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
              wrapperClassName="w-full"
            />
          </div>

          <div className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
            <label htmlFor="reportTo">
              {tReports("toDateWithLabel", { label: dateRangeLabel })}
            </label>
            <CalendarInput
              id="reportTo"
              name="to"
              type="date"
              min={from || undefined}
              value={to}
              onChange={setTo}
              className="min-h-11 min-w-0 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
              wrapperClassName="w-full"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              data-keep-light-text
              className="min-h-11 flex-1 rounded-xl bg-[#9A742E] px-5 text-sm font-semibold text-white transition hover:bg-[#846224] disabled:opacity-60 sm:flex-none"
            >
              {pending ? tCommon("loading") : tCommon("applyFilters")}
            </button>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                disabled={pending}
                className="min-h-11 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-medium text-[#475569] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
              >
                {tCommon("clear")}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--edge)] pt-3 text-xs">
          <span className="font-medium text-[#64748B]">{tCommon("quickRange")}</span>
          <button
            type="button"
            onClick={() => applyPreset("today")}
            className="min-h-8 rounded-full border border-[#E2E8F0] bg-[#FAFBFD] px-3 font-medium text-[#475569] transition hover:border-[#9A742E]/50 hover:bg-[#FDF9F0] hover:text-[#7A5922]"
          >
            {tCommon("today")}
          </button>
          <button
            type="button"
            onClick={() => applyPreset("7d")}
            className="min-h-8 rounded-full border border-[#E2E8F0] bg-[#FAFBFD] px-3 font-medium text-[#475569] transition hover:border-[#9A742E]/50 hover:bg-[#FDF9F0] hover:text-[#7A5922]"
          >
            {tCommon("last7Days")}
          </button>
          <button
            type="button"
            onClick={() => applyPreset("month")}
            className="min-h-8 rounded-full border border-[#E2E8F0] bg-[#FAFBFD] px-3 font-medium text-[#475569] transition hover:border-[#9A742E]/50 hover:bg-[#FDF9F0] hover:text-[#7A5922]"
          >
            {tCommon("thisMonth")}
          </button>
          {(from || to) && (
            <button
              type="button"
              onClick={() => applyPreset("all")}
              className="min-h-8 rounded-full border border-[#E2E8F0] bg-white px-3 font-medium text-[#64748B] transition hover:border-[#94A3B8] hover:text-[#0F172A]"
            >
              {tCommon("allDates")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AlertTriangle, Printer, Users } from "@/components/erp-icons";
import { LedgerCustomerPicker, LedgerTransactionFilters } from "@/components/ledger-controls";
import {
  formatOmanDateTimeDisplay,
  isDateExpiredInOman,
  type LedgerFilterType,
} from "@/features/ledger/calculations";
import { loadCustomerLedger, searchLedgerCustomers } from "@/features/ledger/service";
import { formatOMR } from "@/features/rentals/calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";

function typeBadgeClass(type: Exclude<LedgerFilterType, "ALL">): string {
  switch (type) {
    case "ADVANCE":
    case "RECEIPT":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "FINE":
    case "LEGAL_FINE":
    case "DAMAGE":
      return "border-rose-200 bg-rose-50 text-rose-700";
    case "PAYBACK":
    case "REVERSAL":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "RENT_CHARGE":
    case "DEPOSIT":
      return "border-sky-200 bg-sky-50 text-sky-800";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

function typeAccentClass(type: Exclude<LedgerFilterType, "ALL">): string {
  switch (type) {
    case "ADVANCE":
    case "RECEIPT":
      return "border-s-emerald-500";
    case "FINE":
    case "LEGAL_FINE":
    case "DAMAGE":
      return "border-s-rose-500";
    case "PAYBACK":
    case "REVERSAL":
      return "border-s-amber-500";
    case "RENT_CHARGE":
    case "DEPOSIT":
      return "border-s-sky-500";
    default:
      return "border-s-slate-400";
  }
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "RESERVED":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "RETURNED":
    case "FINALIZED":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "CANCELLED":
    case "VOID":
      return "border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

function statusAccentClass(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "border-s-emerald-500";
    case "RESERVED":
      return "border-s-amber-500";
    case "RETURNED":
    case "FINALIZED":
      return "border-s-sky-500";
    case "CANCELLED":
    case "VOID":
      return "border-s-rose-500";
    default:
      return "border-s-slate-300";
  }
}

const LEDGER_PAGE_SIZE = 15;

export default async function CustomerLedgerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    customerId?: string;
    q?: string;
    from?: string;
    to?: string;
    type?: string;
    page?: string;
  }>;
}) {
  const { locale } = await params;
  const [actor, query, tLedger, tCust, tCommon, tStatus, tNav, tReports] = await Promise.all([
    requirePagePermission(locale, "customers", "read"),
    searchParams,
    getTranslations("ledger"),
    getTranslations("customers"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("nav"),
    getTranslations("reports"),
  ]);
  if (!can(actor, "finance", "read")) redirect(`/${locale}/forbidden`);
  const q = query.q?.trim() ?? "";
  const selectedId = query.customerId?.trim() ?? "";
  const currentPage = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);

  const [matchingCustomers, data] = await Promise.all([
    searchLedgerCustomers(q, 50),
    selectedId
      ? loadCustomerLedger(selectedId, actor, {
          from: query.from,
          to: query.to,
          type: query.type,
          page: currentPage,
        })
      : Promise.resolve(null),
  ]);

  // Ensure the currently selected customer appears in the dropdown even if search text narrows the list
  const pickerCustomers =
    data && !matchingCustomers.some((c) => c.id === data.customer.id)
      ? [
          {
            id: data.customer.id,
            customerNumber: data.customer.customerNumber,
            name: data.customer.name,
            mobile: data.customer.mobile,
            drivingLicenceNumber: data.customer.drivingLicenceNumber,
            isActive: data.customer.isActive,
            blacklistId: data.blacklist?.id ?? null,
            blacklistReason: data.blacklist?.reason ?? null,
          },
          ...matchingCustomers,
        ]
      : matchingCustomers;

  const canPrintLedger = can(actor, "finance", "print") || can(actor, "customers", "print");
  const canReadRentals = can(actor, "rentals", "read");
  const canPrintRentals = can(actor, "rentals", "print");
  const canPrintFinance = can(actor, "finance", "print");

  const ledgerHref = (overrides: {
    customerId?: string;
    page?: number;
    from?: string;
    to?: string;
    type?: string;
  }) => {
    const p = new URLSearchParams();
    const nextCustomer = overrides.customerId ?? selectedId;
    if (nextCustomer) p.set("customerId", nextCustomer);
    if (q) p.set("q", q);
    const nextFrom = overrides.from ?? data?.filters.from ?? "";
    const nextTo = overrides.to ?? data?.filters.to ?? "";
    const nextType = overrides.type ?? data?.filters.type ?? "ALL";
    if (nextFrom) p.set("from", nextFrom);
    if (nextTo) p.set("to", nextTo);
    if (nextType && nextType !== "ALL") p.set("type", nextType);
    if (overrides.page && overrides.page > 1) p.set("page", String(overrides.page));
    return `/${locale}/ledger${p.size ? `?${p.toString()}` : ""}`;
  };

  const printHref = () => {
    if (!data) return `/${locale}/ledger`;
    const p = new URLSearchParams();
    p.set("customerId", data.customer.id);
    if (data.filters.from) p.set("from", data.filters.from);
    if (data.filters.to) p.set("to", data.filters.to);
    if (data.filters.type !== "ALL") p.set("type", data.filters.type);
    return `/${locale}/ledger/print?${p.toString()}`;
  };

  const ledgerStart =
    data && data.ledger.totalFiltered > 0 ? (data.ledger.page - 1) * LEDGER_PAGE_SIZE + 1 : 0;
  const ledgerEnd = data
    ? Math.min(data.ledger.page * LEDGER_PAGE_SIZE, data.ledger.totalFiltered)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tLedger("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tLedger("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tLedger("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link
            href={`/${locale}/customers` as never}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
          >
            <Users aria-hidden="true" className="h-4 w-4 text-[#64748B]" />
            <span>{tNav("customers")}</span>
          </Link>
          {data && canPrintLedger && (
            <Link
              href={printHref() as never}
              data-keep-light-text
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#9A742E] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#846224]"
            >
              <Printer aria-hidden="true" className="h-4 w-4" />
              <span>{tLedger("printStatement")}</span>
            </Link>
          )}
        </div>
      </div>

      <LedgerCustomerPicker
        customers={pickerCustomers}
        selectedCustomerId={data?.customer.id ?? ""}
        initialQuery={q}
      />

      {selectedId && !data && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-medium text-rose-700"
        >
          {tLedger("notFound")}
        </div>
      )}

      {!data ? (
        <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {tLedger("selectCustomerHeading")}
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {tLedger("selectCustomerHint", { count: matchingCustomers.length })}
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#475569]">
              {matchingCustomers.length}
            </span>
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-[44rem] w-full text-sm">
              <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                <tr>
                  <th className="px-5 py-3 text-start">{tCommon("customer")}</th>
                  <th className="px-4 py-3 text-start">{tCust("mobileCol")}</th>
                  <th className="px-4 py-3 text-start">{tCust("drivingLicence")}</th>
                  <th className="px-4 py-3 text-center">{tCommon("status")}</th>
                  <th className="px-5 py-3 text-end">{tCommon("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--edge)]">
                {matchingCustomers.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-[#FAF8F4]">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#0F172A]">{c.name}</p>
                      <p className="font-mono text-xs text-[#64748B]">{c.customerNumber}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#334155]">{c.mobile}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#334155]">
                      {c.drivingLicenceNumber}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          c.blacklistId
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : c.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        {c.blacklistId
                          ? tStatus("BLACKLISTED")
                          : c.isActive
                            ? tStatus("ACTIVE")
                            : tStatus("INACTIVE")}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      <Link
                        href={ledgerHref({ customerId: c.id, page: 1 }) as never}
                        data-keep-light-text
                        className="inline-flex min-h-9 items-center rounded-xl bg-[#9A742E] px-3.5 text-xs font-semibold text-white transition hover:bg-[#846224]"
                      >
                        {tLedger("openLedger")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
            {matchingCustomers.map((c) => (
              <div
                key={c.id}
                className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${
                  c.blacklistId
                    ? "border-s-rose-500"
                    : c.isActive
                      ? "border-s-emerald-500"
                      : "border-s-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">{c.name}</p>
                    <p className="font-mono text-xs text-[#64748B]">{c.customerNumber}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      c.blacklistId
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : c.isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                    }`}
                  >
                    {c.blacklistId
                      ? tStatus("BLACKLISTED")
                      : c.isActive
                        ? tStatus("ACTIVE")
                        : tStatus("INACTIVE")}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {tCust("mobileCol")}
                    </p>
                    <p className="mt-0.5 font-mono text-[#0F172A]">{c.mobile}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {tCust("drivingLicence")}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[#0F172A]">
                      {c.drivingLicenceNumber}
                    </p>
                  </div>
                </div>
                <Link
                  href={ledgerHref({ customerId: c.id, page: 1 }) as never}
                  data-keep-light-text
                  className="mt-3 flex min-h-10 w-full items-center justify-center rounded-xl bg-[#9A742E] px-3 text-xs font-semibold text-white transition hover:bg-[#846224]"
                >
                  {tLedger("openLedger")}
                </Link>
              </div>
            ))}
          </div>

          {!matchingCustomers.length && (
            <p className="p-8 text-center text-sm text-[#64748B]">{tCust("noCustomers")}</p>
          )}
        </section>
      ) : (
        <>
          {data.blacklist && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div className="min-w-0">
                <p className="font-semibold">
                  {tLedger("blacklistAlert", { reason: data.blacklist.reason })}
                </p>
                <p className="mt-1 text-xs text-rose-700">{data.blacklist.description}</p>
                {(data.blacklist.startsAt || data.blacklist.endsAt) && (
                  <p className="mt-1 font-mono text-xs text-rose-700">
                    {tReports("period")}: {data.blacklist.startsAt ?? "—"} —{" "}
                    {data.blacklist.endsAt ?? tCust("blacklistPage.indefinite")}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Customer Profile & Identity Summary */}
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <div className="flex flex-col gap-4 border-b border-[var(--edge)] pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-semibold text-[#0F172A] sm:text-2xl">
                    {data.customer.name}
                  </h2>
                  <span className="rounded-md border border-[#E6D5B8] bg-[#FDF9F0] px-2 py-0.5 font-mono text-xs font-semibold text-[#8A6420]">
                    {data.customer.customerNumber}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      data.blacklist
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : data.customer.isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                    }`}
                  >
                    {data.blacklist
                      ? tStatus("BLACKLISTED")
                      : data.customer.isActive
                        ? tStatus("ACTIVE")
                        : tStatus("INACTIVE")}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[#475569]">
                  {data.customer.mobile}
                  {data.customer.email ? ` · ${data.customer.email}` : ""}
                  {` · ${data.customer.address}`}
                </p>
                {data.customer.sponsorDetails && (
                  <p className="mt-1 text-xs text-[#64748B]">
                    {tCust("sponsor")}: {data.customer.sponsorDetails}
                  </p>
                )}
              </div>

              <div className="shrink-0 rounded-xl border border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 sm:text-end">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                  {tLedger("outstandingBalance")}
                </p>
                <p
                  className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                    data.financials.balanceStatus === "DUE"
                      ? "text-amber-700"
                      : data.financials.balanceStatus === "CREDIT"
                        ? "text-sky-700"
                        : "text-emerald-700"
                  }`}
                >
                  {formatOMR(data.financials.outstandingBalanceBaisa)}
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {data.financials.balanceStatus === "DUE"
                    ? tLedger("dueHint")
                    : data.financials.balanceStatus === "CREDIT"
                      ? tLedger("creditHint")
                      : tLedger("settledHint")}
                </p>
              </div>
            </div>

            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  [
                    tCust("drivingLicence"),
                    data.customer.drivingLicenceNumber,
                    data.customer.drivingLicenceExpiry,
                  ],
                  [tCust("civilId"), data.customer.civilIdNumber, data.customer.civilIdExpiry],
                  [tCust("passport"), data.customer.passportNumber, data.customer.passportExpiry],
                  [tCust("visa"), data.customer.visaNumber, data.customer.visaExpiry],
                ] as const
              ).map(([label, number, expiry]) => {
                const expired = isDateExpiredInOman(expiry);
                return (
                  <div
                    key={label}
                    className={`rounded-xl border p-3 ${
                      expired ? "border-rose-200 bg-rose-50/60" : "border-[#EEF2F6] bg-[#FAFBFD]"
                    }`}
                  >
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {label}
                    </dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-[#0F172A]">
                      {number || "—"}
                    </dd>
                    <dd
                      className={`mt-1 text-xs ${expired ? "font-semibold text-rose-700" : "text-[#64748B]"}`}
                    >
                      {expiry
                        ? `${expiry}${expired ? ` ${tLedger("expiredTag")}` : ""}`
                        : tLedger("noExpiry")}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {data.customer.remarks && (
              <p className="mt-3 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                <span className="font-semibold text-[#0F172A]">{tCommon("remarks")}:</span>{" "}
                {data.customer.remarks}
              </p>
            )}
          </section>

          {/* Financial KPI Overview */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-[#64748B]">{tLedger("totalDebits")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
                {formatOMR(data.financials.totalDebitsBaisa)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {data.bookings.length} · {data.rentedVehicles.length}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-emerald-800">{tLedger("totalCredits")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-emerald-700 sm:text-lg">
                {formatOMR(data.financials.totalCreditsBaisa)}
              </p>
              <p className="mt-1 text-xs text-emerald-800/80">
                {tCommon("recordsCount", { count: data.ledger.totalEntries })}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-[#64748B]">{tLedger("advancePayments")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
                {formatOMR(data.financials.advancesBaisa)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {tCommon("recordsCount", { count: data.financials.advanceCount })}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-[#64748B]">{tLedger("receiptsCollected")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
                {formatOMR(data.financials.receiptsBaisa)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {tCommon("recordsCount", { count: data.financials.receiptCount })}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-[#64748B]">{tLedger("activeInvoices")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
                {formatOMR(data.financials.invoicedBaisa)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {data.financials.activeInvoiceCount} / {data.invoices.length}
              </p>
            </div>
            <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-rose-800">{tLedger("finesNormalLegal")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-rose-700 sm:text-lg">
                {formatOMR(data.financials.finesBaisa)}
              </p>
              <p className="mt-1 text-xs text-rose-800/80">
                {tCommon("recordsCount", { count: data.financials.fineCount })}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-[#64748B]">{tLedger("additionalCharges")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
                {formatOMR(data.financials.extraChargesBaisa)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {tCommon("recordsCount", { count: data.financials.extraChargeCount })}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-amber-800">{tLedger("paybackTransactions")}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-amber-700 sm:text-lg">
                {formatOMR(data.financials.paybacksBaisa)}
              </p>
              <p className="mt-1 text-xs text-amber-800/80">
                {tCommon("recordsCount", { count: data.financials.paybackCount })}
              </p>
            </div>
          </section>

          {/* Complete Chronological Transaction Ledger (15 per page) */}
          <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <div className="space-y-4 border-b border-[var(--edge)] p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#0F172A] sm:text-xl">
                    {tLedger("chronologicalTitle")}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {tLedger("chronologicalSubtitle")}
                  </p>
                </div>
                <p className="text-xs font-medium text-[#64748B]">
                  {tCommon("recordsCount", { count: data.ledger.totalFiltered })} ·{" "}
                  {tCommon("pageOf", { page: data.ledger.page, total: data.ledger.totalPages })}
                </p>
              </div>

              <LedgerTransactionFilters
                customerId={data.customer.id}
                initialFrom={data.filters.from}
                initialTo={data.filters.to}
                initialType={data.filters.type}
                searchQuery={q}
              />

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] px-4 py-3 text-xs lg:grid-cols-4">
                <div>
                  <span className="text-[#64748B]">
                    {data.filters.from
                      ? tLedger("openingBefore", { date: data.filters.from })
                      : tLedger("openingBalance")}
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                    {formatOMR(data.ledger.openingBalanceBaisa)}
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B]">{tLedger("filteredDebits")}</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                    {formatOMR(data.ledger.periodDebitBaisa)}
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B]">{tLedger("filteredCredits")}</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-emerald-700">
                    {formatOMR(data.ledger.periodCreditBaisa)}
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B]">
                    {data.filters.from || data.filters.to
                      ? tLedger("periodClosingBalance")
                      : tLedger("closingBalance")}
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#8A6420]">
                    {formatOMR(data.ledger.periodClosingBalanceBaisa)}
                  </p>
                </div>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="min-w-[60rem] w-full text-sm">
                <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3 text-start">{tCommon("dateTimeOman")}</th>
                    <th className="px-3 py-3 text-start">{tLedger("transactionType")}</th>
                    <th className="px-3 py-3 text-start">{tLedger("referenceCol")}</th>
                    <th className="px-3 py-3 text-start">{tCommon("description")}</th>
                    <th className="px-3 py-3 text-end">{tLedger("debitCol")}</th>
                    <th className="px-3 py-3 text-end">{tLedger("creditCol")}</th>
                    <th className="px-4 py-3 text-end">{tLedger("runningBalanceCol")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--edge)]">
                  {data.filters.from && data.ledger.page === 1 && (
                    <tr className="bg-[#F8FAFC] text-xs">
                      <td className="px-4 py-2.5 font-mono text-[#64748B]">
                        {tLedger("openingBefore", { date: data.filters.from })}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {tLedger("openingBalance")}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[#94A3B8]">—</td>
                      <td className="px-3 py-2.5 text-[#64748B]">
                        {tLedger("openingBroughtForward")}
                      </td>
                      <td className="px-3 py-2.5 text-end font-mono text-[#94A3B8]">—</td>
                      <td className="px-3 py-2.5 text-end font-mono text-[#94A3B8]">—</td>
                      <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatOMR(data.ledger.openingBalanceBaisa)}
                      </td>
                    </tr>
                  )}
                  {data.ledger.pageRows.map((entry) => (
                    <tr key={entry.id} className="align-top transition-colors hover:bg-[#FAF8F4]">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#64748B]">
                        {formatOmanDateTimeDisplay(entry.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${typeBadgeClass(entry.displayType)}`}
                        >
                          {translateStatus(tStatus, entry.displayType)}
                        </span>
                        {entry.paymentMethod && (
                          <p className="mt-1 text-[11px] text-[#64748B]">
                            {translateStatus(tStatus, entry.paymentMethod)}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">
                        {entry.agreementNumber ? (
                          canReadRentals && entry.rentalId ? (
                            <Link
                              href={`/${locale}/rentals/${entry.rentalId}` as never}
                              className="block font-semibold text-[#8A6420] hover:underline"
                            >
                              {entry.agreementNumber}
                            </Link>
                          ) : (
                            <span className="block font-medium text-[#0F172A]">
                              {entry.agreementNumber}
                            </span>
                          )
                        ) : null}
                        {entry.receiptNumber ? (
                          canPrintFinance && entry.paymentId ? (
                            <Link
                              href={`/${locale}/documents/receipt/${entry.paymentId}` as never}
                              className="block text-[#475569] hover:text-[#0F172A] hover:underline"
                            >
                              {entry.receiptNumber}
                            </Link>
                          ) : (
                            <span className="block text-[#64748B]">{entry.receiptNumber}</span>
                          )
                        ) : null}
                        {!entry.agreementNumber && !entry.receiptNumber && (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                        {entry.branchName && (
                          <span className="block font-sans text-[11px] text-[#64748B]">
                            {entry.branchName}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-sm text-[#334155]">{entry.description}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-end font-mono tabular-nums text-[#0F172A]">
                        {entry.debitBaisa > 0 ? (
                          formatOMR(entry.debitBaisa)
                        ) : (
                          <span className="text-[#CBD5E1]">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-end font-mono tabular-nums text-emerald-700">
                        {entry.creditBaisa > 0 ? (
                          formatOMR(entry.creditBaisa)
                        ) : (
                          <span className="text-[#CBD5E1]">—</span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-end font-mono font-semibold tabular-nums ${
                          entry.runningBalanceBaisa > 0
                            ? "text-amber-700"
                            : entry.runningBalanceBaisa < 0
                              ? "text-sky-700"
                              : "text-emerald-700"
                        }`}
                      >
                        {formatOMR(entry.runningBalanceBaisa)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
              {data.filters.from && data.ledger.page === 1 && (
                <div className="rounded-xl border border-s-4 border-[var(--edge)] border-s-slate-400 bg-white p-3.5 text-xs shadow-[0_2px_8px_rgba(15,23,42,0.06)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {tLedger("openingBalance")}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                      {formatOMR(data.ledger.openingBalanceBaisa)}
                    </span>
                  </div>
                  <p className="mt-2 text-[#64748B]">
                    {tLedger("openingBefore", { date: data.filters.from })} ·{" "}
                    {tLedger("openingBroughtForward")}
                  </p>
                </div>
              )}
              {data.ledger.pageRows.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${typeAccentClass(entry.displayType)}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${typeBadgeClass(entry.displayType)}`}
                      >
                        {translateStatus(tStatus, entry.displayType)}
                      </span>
                      {entry.paymentMethod && (
                        <span className="ms-1.5 text-[11px] text-[#64748B]">
                          {translateStatus(tStatus, entry.paymentMethod)}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                      {formatOmanDateTimeDisplay(entry.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[#0F172A]">{entry.description}</p>
                  {(entry.agreementNumber || entry.receiptNumber || entry.branchName) && (
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs">
                      {entry.agreementNumber &&
                        (canReadRentals && entry.rentalId ? (
                          <Link
                            href={`/${locale}/rentals/${entry.rentalId}` as never}
                            className="font-semibold text-[#8A6420] hover:underline"
                          >
                            {entry.agreementNumber}
                          </Link>
                        ) : (
                          <span className="font-medium text-[#334155]">
                            {entry.agreementNumber}
                          </span>
                        ))}
                      {entry.receiptNumber &&
                        (canPrintFinance && entry.paymentId ? (
                          <Link
                            href={`/${locale}/documents/receipt/${entry.paymentId}` as never}
                            className="text-[#475569] hover:underline"
                          >
                            {entry.receiptNumber}
                          </Link>
                        ) : (
                          <span className="text-[#64748B]">{entry.receiptNumber}</span>
                        ))}
                      {entry.branchName && (
                        <span className="font-sans text-[#64748B]">{entry.branchName}</span>
                      )}
                    </div>
                  )}
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                        {tLedger("debitCol")}
                      </p>
                      <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                        {entry.debitBaisa > 0 ? formatOMR(entry.debitBaisa) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                        {tLedger("creditCol")}
                      </p>
                      <p className="mt-0.5 font-mono font-semibold tabular-nums text-emerald-700">
                        {entry.creditBaisa > 0 ? formatOMR(entry.creditBaisa) : "—"}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                        {tLedger("runningBalanceCol")}
                      </p>
                      <p
                        className={`mt-0.5 font-mono font-bold tabular-nums ${
                          entry.runningBalanceBaisa > 0
                            ? "text-amber-700"
                            : entry.runningBalanceBaisa < 0
                              ? "text-sky-700"
                              : "text-emerald-700"
                        }`}
                      >
                        {formatOMR(entry.runningBalanceBaisa)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {!data.ledger.pageRows.length && (
              <p className="p-8 text-center text-sm text-[#64748B]">{tLedger("noTransactions")}</p>
            )}

            {data.ledger.totalFiltered > 0 && (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5 text-xs text-[#64748B] sm:flex-row print:hidden">
                <span>
                  {tCommon("pageOf", { page: data.ledger.page, total: data.ledger.totalPages })} (
                  {ledgerStart}–{ledgerEnd} / {data.ledger.totalFiltered})
                </span>
                <nav aria-label={tLedger("chronologicalTitle")} className="flex items-center gap-2">
                  {data.ledger.page > 1 ? (
                    <Link
                      href={ledgerHref({ page: data.ledger.page - 1 }) as never}
                      className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                    >
                      {tCommon("previous")}
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                      {tCommon("previous")}
                    </span>
                  )}
                  {data.ledger.page < data.ledger.totalPages ? (
                    <Link
                      href={ledgerHref({ page: data.ledger.page + 1 }) as never}
                      className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                    >
                      {tCommon("next")}
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                      {tCommon("next")}
                    </span>
                  )}
                </nav>
              </div>
            )}
          </section>

          {/* Active & Historical Vehicles Rented */}
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <h2 className="text-lg font-semibold text-[#0F172A]">
              {tLedger("vehiclesRented", { count: data.rentedVehicles.length })}
            </h2>
            {data.rentedVehicles.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.rentedVehicles.map((v) => (
                  <div
                    key={v.vehicleId}
                    className={`rounded-xl border border-s-4 border-[var(--edge)] bg-[#FAFBFD] p-4 text-sm ${statusAccentClass(v.usageStatus)}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A]">
                          {v.brandName} {v.modelName} ({v.year})
                        </p>
                        <p className="font-mono text-xs text-[#64748B]">
                          {v.vehicleNumber} · {v.registrationNumber}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(v.usageStatus)}`}
                      >
                        {v.usageStatus === "ACTIVE"
                          ? tStatus("ON_RENT")
                          : v.usageStatus === "RESERVED"
                            ? tStatus("RESERVED")
                            : tStatus("HISTORICAL")}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#475569]">
                      {tCommon("branch")}: {v.branchName} · {v.color} · {v.rentalCount}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                      {formatOmanDateTimeDisplay(v.lastUsedAt)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[#64748B]">{tLedger("noVehiclesRented")}</p>
            )}
          </section>

          {/* Booking History */}
          <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
              <h2 className="text-lg font-semibold text-[#0F172A]">
                {tLedger("bookingHistory", { count: data.bookings.length })}
              </h2>
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-[54rem] w-full text-sm">
                <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3 text-start">{tReports("columns.Agreement")}</th>
                    <th className="px-3 py-3 text-start">{tCommon("vehicle")}</th>
                    <th className="px-3 py-3 text-start">{tCommon("branch")}</th>
                    <th className="px-3 py-3 text-start">{tReports("columns.Period (Oman)")}</th>
                    <th className="px-3 py-3 text-center">{tCommon("status")}</th>
                    <th className="px-3 py-3 text-end">{tCommon("total")}</th>
                    <th className="px-4 py-3 text-end print:hidden">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--edge)]">
                  {data.bookings.map((b) => (
                    <tr key={b.id} className="transition-colors hover:bg-[#FAF8F4]">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {canReadRentals ? (
                          <Link
                            href={`/${locale}/rentals/${b.id}` as never}
                            className="text-[#8A6420] hover:underline"
                          >
                            {b.agreementNumber}
                          </Link>
                        ) : (
                          <span className="text-[#0F172A]">{b.agreementNumber}</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-[#0F172A]">
                          {b.brandName} {b.modelName}
                        </p>
                        <p className="font-mono text-xs text-[#64748B]">
                          {b.vehicleNumber} · {b.registrationNumber}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#334155]">{b.branchName}</td>
                      <td className="px-3 py-3 font-mono text-xs text-[#64748B]">
                        <div>{formatOmanDateTimeDisplay(b.startsAt)}</div>
                        <div>
                          {formatOmanDateTimeDisplay(b.actualReturnAt ?? b.expectedReturnAt)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(b.status)}`}
                        >
                          {translateStatus(tStatus, b.status)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-end font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatOMR(b.totalBaisa)}
                      </td>
                      <td className="px-4 py-3 text-end text-xs print:hidden">
                        <div className="flex justify-end gap-1.5">
                          {canReadRentals && (
                            <Link
                              href={`/${locale}/rentals/${b.id}` as never}
                              className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                            >
                              {tCommon("view")}
                            </Link>
                          )}
                          {canPrintRentals && (
                            <Link
                              href={`/${locale}/documents/agreement/${b.id}` as never}
                              className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                            >
                              {tCommon("print")}
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
              {data.bookings.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${statusAccentClass(b.status)}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-[#8A6420]">
                        {b.agreementNumber}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                        {b.brandName} {b.modelName}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {b.vehicleNumber} · {b.registrationNumber}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(b.status)}`}
                    >
                      {translateStatus(tStatus, b.status)}
                    </span>
                  </div>
                  <div className="mt-2.5 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs text-[#475569]">
                    <p className="font-medium text-[#0F172A]">{b.branchName}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                      {formatOmanDateTimeDisplay(b.startsAt)} →{" "}
                      {formatOmanDateTimeDisplay(b.actualReturnAt ?? b.expectedReturnAt)}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                      {formatOMR(b.totalBaisa)}
                    </span>
                    <div className="flex gap-1.5 print:hidden">
                      {canReadRentals && (
                        <Link
                          href={`/${locale}/rentals/${b.id}` as never}
                          className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155]"
                        >
                          {tCommon("view")}
                        </Link>
                      )}
                      {canPrintRentals && (
                        <Link
                          href={`/${locale}/documents/agreement/${b.id}` as never}
                          className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155]"
                        >
                          {tCommon("print")}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {!data.bookings.length && (
              <p className="p-6 text-center text-sm text-[#64748B]">{tLedger("noBookings")}</p>
            )}
          </section>

          {/* Invoices */}
          <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
              <h2 className="text-lg font-semibold text-[#0F172A]">
                {tLedger("invoicesTitle", { count: data.invoices.length })}
              </h2>
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-[54rem] w-full text-sm">
                <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3 text-start">{tReports("columns.Invoice # / Date")}</th>
                    <th className="px-3 py-3 text-start">{tReports("columns.Agreement")}</th>
                    <th className="px-3 py-3 text-start">{tReports("columns.Date (Oman)")}</th>
                    <th className="px-3 py-3 text-center">{tCommon("status")}</th>
                    <th className="px-3 py-3 text-end">{tReports("columns.Grand Total")}</th>
                    <th className="px-3 py-3 text-end">{tReports("columns.Advance + Recv")}</th>
                    <th className="px-3 py-3 text-end">{tReports("columns.Balance Due")}</th>
                    <th className="px-4 py-3 text-end print:hidden">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--edge)]">
                  {data.invoices.map((inv) => (
                    <tr key={inv.id} className="transition-colors hover:bg-[#FAF8F4]">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        <Link
                          href={`/${locale}/invoices/${inv.id}` as never}
                          className="text-[#8A6420] hover:underline"
                        >
                          {inv.invoiceNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-[#334155]">
                        {inv.agreementNumber}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-[#64748B]">
                        {formatOmanDateTimeDisplay(inv.createdAt)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(inv.status)}`}
                        >
                          {translateStatus(tStatus, inv.status)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-end font-mono tabular-nums text-[#0F172A]">
                        {formatOMR(inv.grandTotalBaisa)}
                      </td>
                      <td className="px-3 py-3 text-end font-mono tabular-nums text-emerald-700">
                        {formatOMR(inv.advanceBaisa + inv.receivedBaisa)}
                      </td>
                      <td className="px-3 py-3 text-end font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatOMR(inv.balanceBaisa)}
                      </td>
                      <td className="px-4 py-3 text-end text-xs print:hidden">
                        <div className="flex justify-end gap-1.5">
                          <Link
                            href={`/${locale}/invoices/${inv.id}` as never}
                            className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                          >
                            {tCommon("view")}
                          </Link>
                          {canPrintFinance && (
                            <Link
                              href={`/${locale}/documents/invoice/${inv.id}` as never}
                              className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                            >
                              {tCommon("print")}
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
              {data.invoices.map((inv) => (
                <div
                  key={inv.id}
                  className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${statusAccentClass(inv.status)}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/${locale}/invoices/${inv.id}` as never}
                        className="font-mono text-xs font-semibold text-[#8A6420] hover:underline"
                      >
                        {inv.invoiceNumber}
                      </Link>
                      <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                        {inv.agreementNumber} · {formatOmanDateTimeDisplay(inv.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(inv.status)}`}
                    >
                      {translateStatus(tStatus, inv.status)}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                        {tReports("columns.Grand Total")}
                      </p>
                      <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatOMR(inv.grandTotalBaisa)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                        {tReports("columns.Advance + Recv")}
                      </p>
                      <p className="mt-0.5 font-mono font-semibold tabular-nums text-emerald-700">
                        {formatOMR(inv.advanceBaisa + inv.receivedBaisa)}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                        {tReports("columns.Balance Due")}
                      </p>
                      <p className="mt-0.5 font-mono font-bold tabular-nums text-[#0F172A]">
                        {formatOMR(inv.balanceBaisa)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end gap-1.5 print:hidden">
                    <Link
                      href={`/${locale}/invoices/${inv.id}` as never}
                      className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155]"
                    >
                      {tCommon("view")}
                    </Link>
                    {canPrintFinance && (
                      <Link
                        href={`/${locale}/documents/invoice/${inv.id}` as never}
                        className="rounded-lg border border-[#D8DEE8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155]"
                      >
                        {tCommon("print")}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {!data.invoices.length && (
              <p className="p-6 text-center text-sm text-[#64748B]">{tCommon("noRecords")}</p>
            )}
          </section>

          {/* Advances & Receipts */}
          <div className="grid gap-6 xl:grid-cols-2">
            <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  {tLedger("advancePayments")} ({data.advances.length})
                </h2>
                <span className="font-mono text-sm font-bold tabular-nums text-emerald-700">
                  {formatOMR(data.financials.advancesBaisa)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[28rem] w-full text-xs">
                  <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5 text-start">{tLedger("referenceCol")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Date (Oman)")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Mode")}</th>
                      <th className="px-4 py-2.5 text-end">{tCommon("amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--edge)]">
                    {data.advances.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF8F4]">
                        <td className="px-4 py-2.5 font-mono">
                          {canPrintFinance ? (
                            <Link
                              href={`/${locale}/documents/receipt/${p.id}` as never}
                              className="font-semibold text-[#8A6420] hover:underline"
                            >
                              {p.receiptNumber}
                            </Link>
                          ) : (
                            <span className="font-medium text-[#0F172A]">{p.receiptNumber}</span>
                          )}
                          {p.agreementNumber && (
                            <div className="text-[#64748B]">{p.agreementNumber}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#64748B]">
                          {formatOmanDateTimeDisplay(p.receivedAt)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[#0F172A]">
                            {translateStatus(tStatus, p.method)}
                          </div>
                          <div className="text-[#64748B]">{p.recordedByName}</div>
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-emerald-700">
                          {formatOMR(p.amountBaisa)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.advances.length && (
                  <p className="p-5 text-center text-sm text-[#64748B]">{tCommon("noRecords")}</p>
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  {tLedger("receiptsCollected")} ({data.receipts.length})
                </h2>
                <span className="font-mono text-sm font-bold tabular-nums text-emerald-700">
                  {formatOMR(data.financials.receiptsBaisa)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[28rem] w-full text-xs">
                  <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5 text-start">{tLedger("referenceCol")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Date (Oman)")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Mode")}</th>
                      <th className="px-4 py-2.5 text-end">{tCommon("amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--edge)]">
                    {data.receipts.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF8F4]">
                        <td className="px-4 py-2.5 font-mono">
                          {canPrintFinance ? (
                            <Link
                              href={`/${locale}/documents/receipt/${p.id}` as never}
                              className="font-semibold text-[#8A6420] hover:underline"
                            >
                              {p.receiptNumber}
                            </Link>
                          ) : (
                            <span className="font-medium text-[#0F172A]">{p.receiptNumber}</span>
                          )}
                          {p.agreementNumber && (
                            <div className="text-[#64748B]">{p.agreementNumber}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#64748B]">
                          {formatOmanDateTimeDisplay(p.receivedAt)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[#0F172A]">
                            {translateStatus(tStatus, p.method)} ·{" "}
                            {translateStatus(tStatus, p.kind)}
                          </div>
                          <div className="text-[#64748B]">{p.recordedByName}</div>
                        </td>
                        <td
                          className={`px-4 py-2.5 text-end font-mono font-semibold tabular-nums ${
                            p.kind === "REVERSAL" ? "text-amber-700" : "text-emerald-700"
                          }`}
                        >
                          {p.kind === "REVERSAL" ? "-" : ""}
                          {formatOMR(p.amountBaisa)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.receipts.length && (
                  <p className="p-5 text-center text-sm text-[#64748B]">{tCommon("noRecords")}</p>
                )}
              </div>
            </section>
          </div>

          {/* Paybacks + Fines & Additional Charges */}
          <div className="grid gap-6 xl:grid-cols-2">
            <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  {tLedger("paybacksTitle", { count: data.paybacks.length })}
                </h2>
                <span className="font-mono text-sm font-bold tabular-nums text-amber-700">
                  {formatOMR(data.financials.paybacksBaisa)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[28rem] w-full text-xs">
                  <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5 text-start">{tLedger("referenceCol")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Date (Oman)")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Mode")}</th>
                      <th className="px-4 py-2.5 text-end">{tCommon("amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--edge)]">
                    {data.paybacks.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF8F4]">
                        <td className="px-4 py-2.5 font-mono">
                          {canPrintFinance ? (
                            <Link
                              href={`/${locale}/documents/receipt/${p.id}` as never}
                              className="font-semibold text-[#8A6420] hover:underline"
                            >
                              {p.receiptNumber}
                            </Link>
                          ) : (
                            <span className="font-medium text-[#0F172A]">{p.receiptNumber}</span>
                          )}
                          {p.agreementNumber && (
                            <div className="text-[#64748B]">{p.agreementNumber}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#64748B]">
                          {formatOmanDateTimeDisplay(p.receivedAt)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[#0F172A]">
                            {translateStatus(tStatus, p.method)}
                          </div>
                          <div className="text-[#64748B]">{p.recordedByName}</div>
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-amber-700">
                          {formatOMR(p.amountBaisa)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.paybacks.length && (
                  <p className="p-5 text-center text-sm text-[#64748B]">{tCommon("noRecords")}</p>
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  {tLedger("finesTitle", {
                    count: data.fines.length + data.extraCharges.length,
                  })}
                </h2>
                <span className="font-mono text-sm font-bold tabular-nums text-rose-700">
                  {formatOMR(data.financials.finesAndChargesBaisa)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[28rem] w-full text-xs">
                  <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5 text-start">{tReports("columns.Type")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Details")}</th>
                      <th className="px-3 py-2.5 text-start">{tReports("columns.Date (Oman)")}</th>
                      <th className="px-4 py-2.5 text-end">{tCommon("amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--edge)]">
                    {data.fines.map((f) => (
                      <tr key={`fine-${f.id}`} className="hover:bg-[#FAF8F4]">
                        <td className="px-4 py-2.5">
                          <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                            {f.kind === "LEGAL" ? tStatus("LEGAL_FINE") : tStatus("FINE")}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-semibold text-[#8A6420]">
                            {f.agreementNumber} · {f.registrationNumber}
                          </div>
                          <div className="text-[#334155]">{f.details}</div>
                          {f.kind === "LEGAL" && canPrintFinance && (
                            <Link
                              href={`/${locale}/documents/legal-fine/${f.id}` as never}
                              className="mt-1 inline-block text-[11px] font-semibold text-[#8A6420] hover:underline print:hidden"
                            >
                              {tCommon("printA4")}
                            </Link>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#64748B]">
                          {formatOmanDateTimeDisplay(f.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-rose-700">
                          {formatOMR(f.amountBaisa)}
                        </td>
                      </tr>
                    ))}
                    {data.extraCharges.map((c) => (
                      <tr key={`charge-${c.id}`} className="hover:bg-[#FAF8F4]">
                        <td className="px-4 py-2.5">
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {translateStatus(tStatus, c.component)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-[#64748B]">{c.agreementNumber}</div>
                          <div className="text-[#334155]">{c.description}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#64748B]">
                          {formatOmanDateTimeDisplay(c.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-[#0F172A]">
                          {formatOMR(c.amountBaisa)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.fines.length && !data.extraCharges.length && (
                  <p className="p-5 text-center text-sm text-[#64748B]">{tCommon("noRecords")}</p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

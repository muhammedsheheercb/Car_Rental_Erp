import { and, desc, eq, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { InvoiceControls } from "@/components/invoice-controls";
import { InvoiceForm } from "@/components/invoice-form";
import { db } from "@/db/client";
import { customers, invoices, rentals, vehicles } from "@/db/schema";
import { bookingRows } from "@/features/finance/queries";
import { omrInput } from "@/features/invoices/calculations";
import { invoiceBookingsBatch } from "@/features/invoices/queries";
import { formatOmanDateTime, parseOmanDateTime } from "@/features/rentals/booking-calculations";
import { formatOMR } from "@/features/rentals/calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { escapeLikePattern, isValidIsoDateString } from "@/lib/validation";

const PAGE_SIZE = 15;

function invoiceStatusStyle(status: string): { pill: string; accent: string } {
  switch (status) {
    case "FINALIZED":
      return {
        pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
        accent: "border-s-emerald-600",
      };
    case "DRAFT":
      return {
        pill: "border-amber-200 bg-amber-50 text-amber-800",
        accent: "border-s-amber-500",
      };
    default:
      return {
        pill: "border-rose-200 bg-rose-50 text-rose-700",
        accent: "border-s-rose-500",
      };
  }
}

export default async function InvoicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    status?: string;
    from?: string;
    to?: string;
    page?: string;
    booking?: string;
    new?: string;
  }>;
}) {
  const { locale } = await params;
  const [actor, query, tInvoices, tCommon, tStatus] = await Promise.all([
    requirePagePermission(locale, "finance", "read"),
    searchParams,
    getTranslations("invoices"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const q = (query.q ?? "").trim().slice(0, 120);
  const statusFilter = ["DRAFT", "FINALIZED", "VOID"].includes(query.status ?? "")
    ? (query.status as "DRAFT" | "FINALIZED" | "VOID")
    : undefined;
  let fromStr = query.from && isValidIsoDateString(query.from) ? query.from : "";
  let toStr = query.to && isValidIsoDateString(query.to) ? query.to : "";
  if (fromStr && toStr && fromStr > toStr) [fromStr, toStr] = [toStr, fromStr];
  const date = (v: string) => {
    try {
      return v ? parseOmanDateTime(`${v}T00:00`) : undefined;
    } catch {
      return undefined;
    }
  };
  const from = date(fromStr);
  const to = date(toStr);
  const escapedQ = q ? `%${escapeLikePattern(q)}%` : "";

  const baseWhere = and(
    actor.role === "SUPER_ADMIN"
      ? undefined
      : actor.branchIds.length
        ? inArray(invoices.branchId, actor.branchIds)
        : sql`false`,
    escapedQ
      ? or(
          ilike(invoices.invoiceNumber, escapedQ),
          ilike(rentals.agreementNumber, escapedQ),
          ilike(customers.name, escapedQ),
          ilike(vehicles.registrationNumber, escapedQ),
        )
      : undefined,
    from ? gte(invoices.createdAt, from) : undefined,
    to ? lt(invoices.createdAt, new Date(to.getTime() + 86400000)) : undefined,
  );
  const where = and(baseWhere, statusFilter ? eq(invoices.status, statusFilter) : undefined);

  const [rows, countRows, pillRows] = await Promise.all([
    db
      .select({
        invoice: invoices,
        booking: rentals.agreementNumber,
        customer: customers.name,
        registration: vehicles.registrationNumber,
      })
      .from(invoices)
      .innerJoin(rentals, eq(rentals.id, invoices.rentalId))
      .innerJoin(customers, eq(customers.id, rentals.customerId))
      .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
      .where(where)
      .orderBy(desc(invoices.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({
        n: sql<number>`count(*)::integer`,
        sumGrand: sql<string>`coalesce(sum(${invoices.grandTotalBaisa}), 0)::bigint`,
      })
      .from(invoices)
      .innerJoin(rentals, eq(rentals.id, invoices.rentalId))
      .innerJoin(customers, eq(customers.id, rentals.customerId))
      .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
      .where(where),
    db
      .select({
        all: sql<number>`count(*)::int`,
        draft: sql<number>`count(*) filter (where ${invoices.status} = 'DRAFT')::int`,
        finalized: sql<number>`count(*) filter (where ${invoices.status} = 'FINALIZED')::int`,
        voided: sql<number>`count(*) filter (where ${invoices.status} = 'VOID')::int`,
      })
      .from(invoices)
      .innerJoin(rentals, eq(rentals.id, invoices.rentalId))
      .innerJoin(customers, eq(customers.id, rentals.customerId))
      .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
      .where(baseWhere),
  ]);

  const total = Number(countRows[0]?.n ?? 0);
  const totalGrandBaisa = Number(countRows[0]?.sumGrand ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * PAGE_SIZE;
  const pillCounts = {
    all: Number(pillRows[0]?.all ?? 0),
    DRAFT: Number(pillRows[0]?.draft ?? 0),
    FINALIZED: Number(pillRows[0]?.finalized ?? 0),
    VOID: Number(pillRows[0]?.voided ?? 0),
  };

  const uuidRe = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const bookingIdFilter =
    !query.new && query.booking && uuidRe.test(query.booking) ? query.booking : undefined;
  const allBookings =
    query.new || query.booking
      ? await bookingRows(actor, bookingIdFilter ? { rentalId: bookingIdFilter } : undefined)
      : [];
  const options = await invoiceBookingsBatch(
    allBookings.filter((r) => can(actor, "finance", "create", r.rental.branchId)),
    actor,
  );

  const buildHref = (overrides: { status?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const nextStatus = overrides.status !== undefined ? overrides.status : (statusFilter ?? "");
    if (nextStatus) p.set("status", nextStatus);
    if (fromStr) p.set("from", fromStr);
    if (toStr) p.set("to", toStr);
    if (overrides.page && overrides.page > 1) p.set("page", String(overrides.page));
    return `/${locale}/invoices${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            FINANCE · INVOICES
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tInvoices("title")}
          </h1>
        </div>
        {can(actor, "finance", "create") && (
          <Link
            data-keep-light-text
            href={`/${locale}/invoices?new=1` as never}
            className="inline-flex min-h-10 w-full shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:w-auto sm:text-sm"
          >
            + {tInvoices("addInvoice")}
          </Link>
        )}
      </div>

      {/* Inline Create Invoice Card (when ?new=1 or ?booking=...) */}
      {(query.new || query.booking) && can(actor, "finance", "create") && (
        <section className="overflow-hidden rounded-2xl border border-[#D8B467]/60 bg-white shadow-[0_6px_24px_rgba(15,23,42,0.05)]">
          <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAF6EC]/60 px-5 py-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">{tInvoices("addInvoice")}</h2>
            <Link
              href={`/${locale}/invoices` as never}
              className="text-xs font-semibold text-[#8A6830] hover:underline"
            >
              {tCommon("close")} ×
            </Link>
          </div>
          <div className="p-4 sm:p-5">
            <InvoiceForm bookings={options} initialBooking={query.booking} />
          </div>
        </section>
      )}

      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE4EE] bg-[#F4F7FB] px-3.5 py-3 sm:px-4">
          <span className="text-xs font-medium text-[#475569]">{tInvoices("grandTotalCol")}</span>
          <span className="whitespace-nowrap text-sm font-bold tabular-nums text-[#0F172A] sm:text-base">
            {formatOMR(totalGrandBaisa)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 sm:px-4">
          <span className="text-xs font-medium text-emerald-800">
            {translateStatus(tStatus, "FINALIZED")}
          </span>
          <span className="text-base font-bold tabular-nums text-emerald-800">
            {pillCounts.FINALIZED}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#F3DFA8] bg-[#FFFBEB] px-3.5 py-3 sm:px-4">
          <span className="text-xs font-medium text-[#92620A]">
            {translateStatus(tStatus, "DRAFT")}
          </span>
          <span className="text-base font-bold tabular-nums text-[#92620A]">
            {pillCounts.DRAFT}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#F5C6CE] bg-[#FFF1F3] px-3.5 py-3 sm:px-4">
          <span className="text-xs font-medium text-[#B91C1C]">
            {translateStatus(tStatus, "VOID")}
          </span>
          <span className="text-base font-bold tabular-nums text-[#B91C1C]">{pillCounts.VOID}</span>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: "", label: tCommon("allStatuses"), count: pillCounts.all },
          { key: "DRAFT", label: translateStatus(tStatus, "DRAFT"), count: pillCounts.DRAFT },
          {
            key: "FINALIZED",
            label: translateStatus(tStatus, "FINALIZED"),
            count: pillCounts.FINALIZED,
          },
          { key: "VOID", label: translateStatus(tStatus, "VOID"), count: pillCounts.VOID },
        ].map((pill) => {
          const active = (statusFilter ?? "") === pill.key;
          return (
            <Link
              key={pill.key || "all"}
              href={buildHref({ status: pill.key, page: 1 }) as never}
              data-keep-light-text={active ? "" : undefined}
              className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                active
                  ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-[0_2px_8px_rgba(15,28,46,0.18)]"
                  : "border-[var(--edge)] bg-white text-[#334155] hover:border-[#C89B4B] hover:text-[#0F172A]"
              }`}
            >
              <span>{pill.label}</span>
              <span
                data-keep-light-text={active ? "" : undefined}
                className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none ${
                  active ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]"
                }`}
              >
                {pill.count}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Unified Invoices Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <InvoiceControls total={total} />

        {/* Mobile Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {rows.map(({ invoice: i, booking, customer, registration }) => {
            const style = invoiceStatusStyle(i.status);
            return (
              <article
                key={i.id}
                className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${style.accent} bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/${locale}/invoices/${i.id}` as never}
                      className="block truncate font-mono text-xs font-bold text-[#8A6830] hover:underline"
                    >
                      {i.invoiceNumber}
                    </Link>
                    <p className="mt-0.5 truncate text-sm font-semibold text-[#0F172A]">
                      {customer}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#64748B]">
                      {booking} · {registration}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
                  >
                    {translateStatus(tStatus, i.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-xs">
                  <div>
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tInvoices("grandTotalCol")}
                    </p>
                    <p className="mt-0.5 font-mono font-bold tabular-nums text-[#0F172A]">
                      {tCommon("omr")} {omrInput(i.grandTotalBaisa)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tInvoices("balanceAtIssueCol")}
                    </p>
                    <p className="mt-0.5 font-mono font-bold tabular-nums text-[#8A6830]">
                      {tCommon("omr")} {omrInput(i.balanceBaisa)}
                    </p>
                  </div>
                  <div className="col-span-2 border-t border-[var(--edge)] pt-1.5 font-mono text-[11px] text-[#64748B]">
                    {formatOmanDateTime(i.createdAt).replace("T", " ")}
                  </div>
                </div>

                <div className="flex justify-end border-t border-[var(--edge)] pt-2.5">
                  <Link
                    href={`/${locale}/invoices/${i.id}` as never}
                    className="inline-flex min-h-8 items-center rounded-lg border border-[var(--edge)] bg-white px-3 text-xs font-medium text-[#1E293B] hover:border-[#C89B4B]"
                  >
                    {tCommon("view")}
                  </Link>
                </div>
              </article>
            );
          })}
          {!rows.length && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tInvoices("noInvoices")}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th className="px-5 py-3 text-start">{tInvoices("invoiceCol")}</th>
                <th className="px-3 py-3 text-start">{tInvoices("bookingCol")}</th>
                <th className="px-3 py-3 text-start">{tCommon("customer")}</th>
                <th className="px-3 py-3 text-start">{tCommon("registration")}</th>
                <th className="px-3 py-3 text-start">{tCommon("dateTimeOman")}</th>
                <th className="px-3 py-3 text-center">{tCommon("status")}</th>
                <th className="px-3 py-3 text-end">{tInvoices("grandTotalCol")}</th>
                <th className="px-5 py-3 text-end">{tInvoices("balanceAtIssueCol")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {rows.map(({ invoice: i, booking, customer, registration }) => {
                const style = invoiceStatusStyle(i.status);
                return (
                  <tr key={i.id} className="align-middle transition-colors hover:bg-[#FAF8F4]">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/${locale}/invoices/${i.id}` as never}
                        className="font-mono text-xs font-bold text-[#8A6830] hover:underline"
                      >
                        {i.invoiceNumber}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs text-[#475569]">
                      {booking}
                    </td>
                    <td className="px-3 py-3.5 text-xs font-semibold text-[#0F172A]">{customer}</td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <span className="inline-block rounded bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[10.5px] text-[#475569]">
                        {registration}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs tabular-nums text-[#334155]">
                      {formatOmanDateTime(i.createdAt).replace("T", " ")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-center">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
                      >
                        {translateStatus(tStatus, i.status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-end font-mono text-xs font-bold tabular-nums text-[#0F172A]">
                      {tCommon("omr")} {omrInput(i.grandTotalBaisa)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-end font-mono text-xs font-bold tabular-nums text-[#8A6830]">
                      {tCommon("omr")} {omrInput(i.balanceBaisa)}
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-[var(--muted)]">
                    {tInvoices("noInvoices")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {total > 0 && (
          <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm">
            <span className="tabular-nums text-[var(--muted)]">
              {tCommon("pageOf", { page: safePage, total: totalPages })}
              <span className="ms-2 text-[11px] opacity-80">
                ({offset + 1}–{Math.min(offset + rows.length, total)} / {total})
              </span>
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={buildHref({ page: page - 1 }) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3 font-medium text-[#1E293B] transition-colors hover:border-[#C89B4B]"
                >
                  {tCommon("previous")}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-9 cursor-not-allowed items-center rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 font-medium text-[#94A3B8]"
                >
                  {tCommon("previous")}
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={buildHref({ page: page + 1 }) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3 font-medium text-[#1E293B] transition-colors hover:border-[#C89B4B]"
                >
                  {tCommon("next")}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-9 cursor-not-allowed items-center rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 font-medium text-[#94A3B8]"
                >
                  {tCommon("next")}
                </span>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}

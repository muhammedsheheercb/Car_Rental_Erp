import { and, desc, eq, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { InvoiceForm } from "@/components/invoice-form";
import { db } from "@/db/client";
import { customers, invoices, rentals, vehicles } from "@/db/schema";
import { bookingRows } from "@/features/finance/queries";
import { omrInput } from "@/features/invoices/calculations";
import { invoiceBookingsBatch } from "@/features/invoices/queries";
import { formatOmanDateTime, parseOmanDateTime } from "@/features/rentals/booking-calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { escapeLikePattern, isValidIsoDateString } from "@/lib/validation";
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
  const where = and(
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
    statusFilter ? eq(invoices.status, statusFilter) : undefined,
    from ? gte(invoices.createdAt, from) : undefined,
    to ? lt(invoices.createdAt, new Date(to.getTime() + 86400000)) : undefined,
  );
  const base = () =>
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
      .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId));
  const rows = await base()
    .where(where)
    .orderBy(desc(invoices.createdAt))
    .limit(15)
    .offset((page - 1) * 15);
  const [count] = await db
    .select({ n: sql<number>`count(*)::integer` })
    .from(invoices)
    .innerJoin(rentals, eq(rentals.id, invoices.rentalId))
    .innerJoin(customers, eq(customers.id, rentals.customerId))
    .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
    .where(where);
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
  const href = (n: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (statusFilter) p.set("status", statusFilter);
    if (fromStr) p.set("from", fromStr);
    if (toStr) p.set("to", toStr);
    p.set("page", String(n));
    return `/${locale}/invoices?${p}`;
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">{tInvoices("title")}</h1>
        {can(actor, "finance", "create") && (
          <Link className="btn" href={`/${locale}/invoices?new=1` as never}>
            {tInvoices("addInvoice")}
          </Link>
        )}
      </div>
      {(query.new || query.booking) && can(actor, "finance", "create") && (
        <InvoiceForm bookings={options} initialBooking={query.booking} />
      )}
      <form
        key={`${q}|${statusFilter ?? ""}|${fromStr}|${toStr}`}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <input
          className="input"
          name="q"
          maxLength={120}
          aria-label={tCommon("search")}
          placeholder={tInvoices("searchPlaceholder")}
          defaultValue={q}
        />
        <select
          name="status"
          aria-label={tCommon("status")}
          className="input"
          defaultValue={statusFilter ?? ""}
        >
          <option value="">{tCommon("allStatuses")}</option>
          <option value="DRAFT">{tStatus("DRAFT")}</option>
          <option value="FINALIZED">{tStatus("FINALIZED")}</option>
          <option value="VOID">{tStatus("VOID")}</option>
        </select>
        <label>
          {tCommon("fromDate")}
          <input className="input" type="date" name="from" defaultValue={fromStr} />
        </label>
        <label>
          {tCommon("toDate")}
          <input className="input" type="date" name="to" defaultValue={toStr} />
        </label>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn flex-1">
            {tCommon("searchFilter")}
          </button>
          {(q || statusFilter || fromStr || toStr) && (
            <Link
              href={`/${locale}/invoices` as never}
              className="min-h-11 content-center rounded-lg border border-[var(--edge)] px-3 text-sm text-[var(--accent)]"
            >
              {tCommon("clear")}
            </Link>
          )}
        </div>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr>
              {[
                { id: "invoice", label: tInvoices("invoiceCol") },
                { id: "booking", label: tInvoices("bookingCol") },
                { id: "customer", label: tCommon("customer") },
                { id: "registration", label: tCommon("registration") },
                { id: "date", label: tCommon("dateTimeOman") },
                { id: "status", label: tCommon("status") },
                { id: "total", label: tInvoices("grandTotalCol") },
                { id: "balance", label: tInvoices("balanceAtIssueCol") },
              ].map((h) => (
                <th className="p-3 text-start" key={h.id}>
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ invoice: i, booking, customer, registration }) => (
              <tr key={i.id} className="border-t border-[var(--edge)]">
                <td className="p-3">
                  <Link className="underline" href={`/${locale}/invoices/${i.id}` as never}>
                    {i.invoiceNumber}
                  </Link>
                </td>
                <td className="p-3">{booking}</td>
                <td className="p-3">{customer}</td>
                <td className="p-3">{registration}</td>
                <td className="p-3">{formatOmanDateTime(i.createdAt).replace("T", " ")}</td>
                <td className="p-3">{translateStatus(tStatus, i.status)}</td>
                <td className="p-3">{omrInput(i.grandTotalBaisa)}</td>
                <td className="p-3">{omrInput(i.balanceBaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>{tInvoices("noInvoices")}</p>}
      <div className="flex items-center justify-end gap-3 text-sm">
        {page > 1 && (
          <Link
            href={href(page - 1) as never}
            className="min-h-10 content-center rounded-lg border border-[var(--edge)] px-3"
          >
            {tCommon("previous")}
          </Link>
        )}
        <span className="text-[var(--muted)]">
          {tCommon("pageOf", { page, total: Math.max(1, Math.ceil(count.n / 15)) })} ·{" "}
          {tInvoices("invoicesCount", { count: count.n })}
        </span>
        {page * 15 < count.n && (
          <Link
            href={href(page + 1) as never}
            className="min-h-10 content-center rounded-lg border border-[var(--edge)] px-3"
          >
            {tCommon("next")}
          </Link>
        )}
      </div>
    </div>
  );
}

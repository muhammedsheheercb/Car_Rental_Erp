import { and, asc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { InvoiceForm, VoidInvoiceForm } from "@/components/invoice-form";
import { db } from "@/db/client";
import { invoiceHistory, invoices } from "@/db/schema";
import { bookingRows } from "@/features/finance/queries";
import { totals } from "@/features/finance/service";
import { omrInput } from "@/features/invoices/calculations";
import { invoiceBooking } from "@/features/invoices/queries";
import { calculateExcessKm, formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateFieldLabel, translateStatus } from "@/lib/i18n-helpers";

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id, locale } = await params;
  const [actor, tInvoices, tCommon, tStatus, tFields] = await Promise.all([
    requirePagePermission(locale, "finance", "read"),
    getTranslations("invoices"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("fieldLabels"),
  ]);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const [i] = await db
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.id, id),
        actor.role === "SUPER_ADMIN"
          ? undefined
          : actor.branchIds.length
            ? inArray(invoices.branchId, actor.branchIds)
            : sql`false`,
      ),
    );
  if (!i) notFound();
  const [history, financial, rows] = await Promise.all([
    db
      .select()
      .from(invoiceHistory)
      .where(eq(invoiceHistory.invoiceId, id))
      .orderBy(asc(invoiceHistory.createdAt)),
    totals(db, i.rentalId),
    bookingRows(actor, { rentalId: i.rentalId }),
  ]);
  const row = rows[0];
  if (!row) notFound();
  const options = i.status === "DRAFT" ? [await invoiceBooking(row, actor)] : [];
  const snapshot = i.snapshot as {
    booking?: {
      agreementNumber: string;
      startsAt: string;
      pickupOdometerKm: number;
      returnOdometerKm: number;
      dailyRateBaisa: number;
      pricingPeriod: string;
      expectedReturnAt: string;
      actualReturnAt: string;
      includedKm: number;
      freeKm: number;
      excessKmChargeBaisa: number;
      openKm: boolean;
    };
    customer?: { name: string; mobile: string; address: string };
    vehicle?: { registrationNumber: string };
    transfers?: {
      id: string;
      startingKm: number;
      endingKm: number;
      newStartingKm: number;
      transferredAt: string;
      balanceBaisa: number;
      snapshot: {
        previousVehicle?: { registrationNumber: string };
        newVehicle?: { registrationNumber: string };
        mileage?: { extraKm: number };
      };
    }[];
    charges?: { id: string; component: string; description: string; amountBaisa: number }[];
    depositBaisa?: number;
    ledgerAdjustmentsBaisa?: number;
    paymentTotals?: { paybacks: number };
  };
  const c = snapshot.customer;
  const r = snapshot.booking;

  const badgeCls =
    i.status === "FINALIZED"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : i.status === "DRAFT"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-rose-200 bg-rose-50 text-rose-700";

  return (
    <article className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            href={`/${locale}/invoices` as never}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A6830] hover:underline print:hidden"
          >
            ← {tInvoices("title")}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="break-all text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
              {tInvoices("invoiceTitle", { number: i.invoiceNumber })}
            </h1>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeCls}`}>
              {translateStatus(tStatus, i.status)}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {tInvoices("issuedOman", { date: formatOmanDateTime(i.createdAt).replace("T", " ") })}
          </p>
        </div>
        {can(actor, "finance", "print", i.branchId) && (
          <Link
            data-keep-light-text
            href={`/${locale}/documents/invoice/${id}` as never}
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:text-sm print:hidden"
          >
            {tInvoices("printInvoiceA4")}
          </Link>
        )}
      </div>

      {/* Customer & Booking Info */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            {r?.agreementNumber ?? tInvoices("bookingCol")}
          </h2>
        </div>
        <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          {Object.entries({
            "Booking Number": r?.agreementNumber,
            "Booking Date / Time": r?.startsAt
              ? formatOmanDateTime(new Date(r.startsAt)).replace("T", " ")
              : null,
            "Registration Number": snapshot.vehicle?.registrationNumber,
            Customer: c?.name,
            Mobile: c?.mobile,
            Address: c?.address,
            "Rate (OMR)": r ? omrInput(r.dailyRateBaisa) : null,
            "Rental Type": r?.pricingPeriod ? translateStatus(tStatus, r.pricingPeriod) : null,
            "Starting KM": r?.pickupOdometerKm,
            "Ending KM": r?.returnOdometerKm,
            Days: r
              ? Math.ceil(
                  (new Date(r.actualReturnAt ?? r.expectedReturnAt).getTime() -
                    new Date(r.startsAt).getTime()) /
                    86400000,
                )
              : null,
            "Extra KM":
              (snapshot.transfers ?? []).reduce(
                (n, t) => n + (t.snapshot.mileage?.extraKm ?? 0),
                0,
              ) +
              (r?.returnOdometerKm == null
                ? 0
                : calculateExcessKm({
                    startingKm: r.pickupOdometerKm ?? 0,
                    returnKm: r.returnOdometerKm,
                    maximumKm: r.includedKm,
                    freeKm: r.freeKm,
                    openKm: r.openKm,
                  })),
            "Excess KM Charge / KM (OMR)": r ? omrInput(r.excessKmChargeBaisa) : null,
            "Expected Return": r?.expectedReturnAt
              ? formatOmanDateTime(new Date(r.expectedReturnAt)).replace("T", " ")
              : null,
          }).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
              <dt className="text-[11px] font-medium text-[var(--muted)]">
                {translateFieldLabel(tFields, k)}
              </dt>
              <dd className="mt-0.5 break-words text-sm font-medium text-[#0F172A]">{v ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Line Charges Table */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">{tInvoices("componentCol")}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[var(--raised)] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th className="px-5 py-3 text-start">{tInvoices("componentCol")}</th>
                <th className="px-3 py-3 text-start">{tCommon("description")}</th>
                <th className="px-5 py-3 text-end">{tCommon("omr")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {snapshot.charges?.map((ch) => (
                <tr key={ch.id} className="hover:bg-[#FAF8F4]">
                  <td className="whitespace-nowrap px-5 py-3 text-xs font-semibold text-[#0F172A]">
                    {translateStatus(tStatus, ch.component)}
                  </td>
                  <td className="px-3 py-3 text-xs text-[#475569]">{ch.description}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-end font-mono text-xs font-bold tabular-nums text-[#0F172A]">
                    {omrInput(ch.amountBaisa)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Totals Breakdown Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          {Object.entries({
            Subtotal: i.subtotalBaisa,
            "Additional Washing": i.washingBaisa,
            "Additional Petrol": i.petrolBaisa,
            Discount: i.discountBaisa,
            "Total Amount": i.grandTotalBaisa - (snapshot.depositBaisa ?? 0),
            "Grand Total": i.grandTotalBaisa,
            "Transfer Vehicle Balance (already included)":
              snapshot.transfers?.at(-1)?.balanceBaisa ?? 0,
            "Advance Received": i.advanceBaisa,
            "Received Amount": i.receivedBaisa,
            "Balance at issue": i.balanceBaisa,
            "Current Ledger Balance (includes held deposit)": financial.balance,
            "Security Deposit": snapshot.depositBaisa ?? 0,
            "Ledger Adjustments / Refund Credits": snapshot.ledgerAdjustmentsBaisa ?? 0,
            "Paybacks at issue": snapshot.paymentTotals?.paybacks ?? 0,
          }).map(([k, v]) => {
            const highlight = k === "Grand Total" || k === "Balance at issue";
            return (
              <div
                key={k}
                className={`rounded-xl border p-3 ${
                  highlight
                    ? "border-[#D8B467]/60 bg-[#FAF6EC]"
                    : "border-[var(--edge)] bg-[var(--raised)]"
                }`}
              >
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {translateFieldLabel(tFields, k)}
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                  {tCommon("omr")} {omrInput(v)}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      {!!snapshot.transfers?.length && (
        <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            {tInvoices("vehicleTransferHistory")}
          </h2>
          <div className="mt-3 space-y-2">
            {snapshot.transfers.map((t) => (
              <p
                key={t.id}
                className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] px-3 py-2 text-xs text-[#334155]"
              >
                {formatOmanDateTime(new Date(t.transferredAt)).replace("T", " ")}{" "}
                {tCommon("omanTime")} · {t.snapshot.previousVehicle?.registrationNumber} (
                {t.startingKm}–{t.endingKm} {tCommon("km")}) →{" "}
                {t.snapshot.newVehicle?.registrationNumber} (
                {tInvoices("transferStarting", { km: t.newStartingKm })})
              </p>
            ))}
          </div>
        </section>
      )}

      {i.remarks && (
        <p className="rounded-xl border border-[var(--edge)] bg-white px-4 py-3 text-sm text-[#334155]">
          {i.remarks}
        </p>
      )}

      {i.status === "DRAFT" && can(actor, "finance", "update", i.branchId) && (
        <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
          <InvoiceForm
            bookings={options}
            initialBooking={i.rentalId}
            record={{
              id: i.id,
              washing: omrInput(i.washingBaisa),
              petrol: omrInput(i.petrolBaisa),
              discount: omrInput(i.discountBaisa),
              remarks: i.remarks ?? "",
            }}
          />
        </section>
      )}

      {i.status !== "VOID" &&
        can(actor, "finance", "delete", i.branchId) &&
        (i.status !== "FINALIZED" || can(actor, "finance", "approve", i.branchId)) && (
          <section className="rounded-2xl border border-rose-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
            <VoidInvoiceForm invoiceId={i.id} />
          </section>
        )}

      <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5 print:hidden">
        <h2 className="text-sm font-semibold text-[#0F172A]">{tInvoices("invoiceHistory")}</h2>
        <div className="mt-3 space-y-2">
          {history.map((h) => (
            <p
              key={h.id}
              className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] px-3 py-2 text-xs text-[#334155]"
            >
              {formatOmanDateTime(h.createdAt).replace("T", " ")} {tCommon("omanTime")} ·{" "}
              <span className="font-semibold text-[#0F172A]">
                {translateStatus(tStatus, h.action)}
              </span>{" "}
              · {h.reason}
            </p>
          ))}
        </div>
      </section>
    </article>
  );
}

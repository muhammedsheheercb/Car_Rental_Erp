import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { FileText, Search, User } from "@/components/erp-icons";
import { TransferForm } from "@/components/transfer-form";
import { db } from "@/db/client";
import {
  invoices,
  rentalCharges,
  rentalVehicleSwaps,
  vehicleBrands,
  vehiclePricing,
} from "@/db/schema";
import { bookingRows } from "@/features/finance/queries";
import { totals } from "@/features/finance/service";
import { omrInput } from "@/features/invoices/calculations";
import { invoicePayments } from "@/features/invoices/service";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { transferCandidates } from "@/features/transfers/service";
import { can, requirePagePermission } from "@/lib/auth";
import { translateFieldLabel, translateStatus } from "@/lib/i18n-helpers";

export default async function TransfersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ booking?: string; q?: string }>;
}) {
  const { locale } = await params;
  const [actor, query, tTransfers, tCommon, tStatus, tRentals, tFields] = await Promise.all([
    requirePagePermission(locale, "rentals", "read"),
    searchParams,
    getTranslations("transfers"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("rentals"),
    getTranslations("fieldLabels"),
  ]);
  const q = (query.q ?? "").trim().slice(0, 120);
  const bookingUuid =
    query.booking && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(query.booking)
      ? query.booking
      : undefined;
  const rows = bookingUuid
    ? await bookingRows(actor, { rentalId: bookingUuid })
    : await bookingRows(actor, { status: "ACTIVE" });
  const selected = bookingUuid ? rows[0] : undefined;
  const filtered = selected
    ? []
    : rows.filter((row) =>
        `${row.rental.agreementNumber} ${row.customer.name} ${row.vehicle.registrationNumber}`
          .toLowerCase()
          .includes(q.toLowerCase()),
      );

  if (!selected) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tRentals("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tTransfers("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {tTransfers("preserveNote")}
          </p>
        </div>

        <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <form
            key={q}
            className="flex flex-col gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                name="q"
                maxLength={120}
                aria-label={tTransfers("searchPlaceholder")}
                className="min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white ps-9 pe-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
                defaultValue={q}
                placeholder={tTransfers("searchPlaceholder")}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                data-keep-light-text
                className="min-h-10 flex-1 rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white transition hover:bg-[#846224] sm:flex-none sm:text-sm"
              >
                {tCommon("search")}
              </button>
              {q && (
                <Link
                  href={`/${locale}/transfers` as never}
                  className="inline-flex min-h-10 items-center rounded-xl border border-[#D8DEE8] bg-white px-3.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] sm:text-sm"
                >
                  {tCommon("clear")}
                </Link>
              )}
              <span className="inline-flex h-8 shrink-0 items-center rounded-full border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#475569]">
                {filtered.length}
              </span>
            </div>
          </form>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-[46rem] w-full text-start text-sm">
              <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                <tr>
                  <th className="px-5 py-3 text-start">{tFields("Bill / Booking Number")}</th>
                  <th className="px-4 py-3 text-start">{tCommon("customer")}</th>
                  <th className="px-4 py-3 text-start">{tCommon("vehicle")}</th>
                  <th className="px-4 py-3 text-start">{tCommon("branch")}</th>
                  <th className="px-5 py-3 text-end">{tCommon("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--edge)]">
                {filtered.map((row) => (
                  <tr key={row.rental.id} className="transition-colors hover:bg-[#FAF8F4]">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-[#8A6420]">
                      {row.rental.agreementNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#0F172A]">{row.customer.name}</p>
                      <p className="font-mono text-xs text-[#64748B]">{row.customer.mobile}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#0F172A]">{row.vehicle.vehicleNumber}</p>
                      <p className="inline-block rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] text-[#475569]">
                        {row.vehicle.registrationNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#334155]">{row.branch}</td>
                    <td className="px-5 py-3.5 text-end">
                      <Link
                        href={`/${locale}/transfers?booking=${row.rental.id}` as never}
                        data-keep-light-text
                        className="inline-flex min-h-9 items-center rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white transition hover:bg-[#846224]"
                      >
                        {tTransfers("title")} →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
            {filtered.map((row) => (
              <Link
                key={row.rental.id}
                href={`/${locale}/transfers?booking=${row.rental.id}` as never}
                className="block rounded-xl border border-s-4 border-[var(--edge)] border-s-emerald-500 bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] transition hover:border-[#C89B4B]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-[#8A6420]">
                      {row.rental.agreementNumber}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-[#0F172A]">
                      {row.customer.name}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    {tStatus("ACTIVE")}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {tCommon("vehicle")}
                    </p>
                    <p className="mt-0.5 font-semibold text-[#0F172A]">
                      {row.vehicle.vehicleNumber}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B]">
                      {row.vehicle.registrationNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {tCommon("branch")}
                    </p>
                    <p className="mt-0.5 font-semibold text-[#0F172A]">{row.branch}</p>
                    <p className="font-mono text-[11px] text-[#64748B]">{row.customer.mobile}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {!filtered.length && (
            <p className="p-8 text-center text-sm text-[#64748B]">
              {tTransfers("noActiveRentals")}
            </p>
          )}
        </section>
      </div>
    );
  }

  const { rental: r, customer: c, vehicle: v } = selected;
  const [options, financial, paid, history, charges, brand, pricing, invoiceRows] =
    await Promise.all([
      transferCandidates(r, actor),
      totals(db, r.id),
      invoicePayments(db, r.id),
      db
        .select()
        .from(rentalVehicleSwaps)
        .where(eq(rentalVehicleSwaps.rentalId, r.id))
        .orderBy(asc(rentalVehicleSwaps.transferredAt)),
      db.select().from(rentalCharges).where(eq(rentalCharges.rentalId, r.id)),
      db.select().from(vehicleBrands).where(eq(vehicleBrands.id, v.brandId)),
      db.select().from(vehiclePricing).where(eq(vehiclePricing.vehicleId, v.id)),
      db.select().from(invoices).where(eq(invoices.rentalId, r.id)),
    ]);
  const original = history[0]?.snapshot.booking as typeof r | undefined;
  const sum = (component: string) =>
    charges.filter((ch) => ch.component === component).reduce((n, ch) => n + ch.amountBaisa, 0);
  const now = new Date();
  const remainingDays = Math.max(
    0,
    Math.ceil((r.expectedReturnAt.getTime() - now.getTime()) / 86400000),
  );

  const customerFields: Record<string, string | number | null> = {
    "Bill / Booking Number": r.agreementNumber,
    "Customer Name": c.name,
    Phone: c.mobile,
    Address: c.address,
    "Civil Number": c.civilIdNumber,
    "Civil Expiry": c.civilIdExpiry,
    "Passport Number": c.passportNumber,
    "Passport Expiry": c.passportExpiry,
    "Licence Number": c.drivingLicenceNumber,
    "Licence Expiry": c.drivingLicenceExpiry,
    "Visa Number": c.visaNumber,
    "Visa Expiry": c.visaExpiry,
  };

  const scheduleFields: Record<string, string | number | null> = {
    Vehicle: v.vehicleNumber,
    Brand: brand[0]?.name ?? null,
    "Registration Number": v.registrationNumber,
    Branch: selected.branch,
    User: actor.displayName,
    "Booking Date / Time (Oman)": formatOmanDateTime(r.startsAt),
    "Expected Return (Oman)": formatOmanDateTime(r.expectedReturnAt),
    "Rental Type": translateStatus(tStatus, r.pricingPeriod),
    "Hire Duration": r.rentDuration,
    "Number of Days": Math.ceil((r.expectedReturnAt.getTime() - r.startsAt.getTime()) / 86400000),
    "Remaining Days": remainingDays,
  };

  const mileageAndChargeFields: Record<string, string | number | null> = {
    "Rent Amount (OMR)": omrInput(r.dailyRateBaisa),
    "Minimum Charge (OMR)": omrInput(
      pricing.find((p) => p.period === r.pricingPeriod)?.minimumRentBaisa ?? 0,
    ),
    "Original KM Maximum": original?.includedKm ?? r.includedKm,
    "Original Free KM": original?.freeKm ?? r.freeKm,
    "Excess KM Charge / KM (OMR)": omrInput(r.excessKmChargeBaisa),
    "Starting KM": r.pickupOdometerKm,
    "Current KM Maximum": r.includedKm,
    "Current Free KM": r.freeKm,
    "Open KM": r.openKm ? tCommon("yes") : tCommon("no"),
    "Extra KM Charge (OMR)": omrInput(sum("EXCESS_KM")),
    "Damage (OMR)": omrInput(sum("DAMAGE")),
    "Washing (OMR)": omrInput(sum("WASHING")),
    "Petrol (OMR)": omrInput(sum("PETROL")),
    "Fine (OMR)": omrInput(sum("FINE") + sum("OVERDUE_FINE")),
    "Grand Total (OMR)": omrInput(r.totalBaisa),
    "Advance (OMR)": omrInput(paid.advance),
    "Paid By Customer (OMR)": omrInput(paid.received),
    "Balance / Transfer Balance (OMR)": omrInput(financial.balance),
    "Remaining Payback (OMR)": omrInput(financial.remainingBaisa),
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${locale}/transfers` as never}
              className="text-xs font-semibold text-[#8A6420] hover:underline"
            >
              ← {tTransfers("title")}
            </Link>
            <span className="text-[#CBD5E1]">/</span>
            <span className="font-mono text-xs font-semibold text-[#64748B]">
              {r.agreementNumber}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tTransfers("title")} · {r.agreementNumber}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {tTransfers("preserveNote")}
          </p>
        </div>
        <Link
          href={`/${locale}/invoices?booking=${r.id}` as never}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] transition hover:border-[#C89B4B] hover:bg-[#FDF9F0] sm:text-sm"
        >
          <FileText className="h-4 w-4 text-[#8A6830]" />
          <span>{tRentals("invoice")}</span>
        </Link>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#64748B]">{tFields("Grand Total (OMR)")}</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0F172A]">
            {omrInput(r.totalBaisa)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-emerald-800">
            {tFields("Paid By Customer (OMR)")}
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700">
            {omrInput(paid.advance + paid.received)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E6D5B8] bg-[#FDF9F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#7A5922]">
            {tFields("Balance / Transfer Balance (OMR)")}
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#8A6420]">
            {omrInput(financial.balance)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#64748B]">{tFields("Remaining Days")}</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0F172A]">
            {remainingDays}
          </p>
        </div>
      </section>

      {/* Organized Contract Details (3 Grouped Cards) */}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-2.5 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
              <User className="h-4 w-4 text-[#8A6830]" />
            </span>
            <h2 className="text-sm font-semibold text-[#0F172A]">{tCommon("customer")}</h2>
          </div>
          <dl className="grid grid-cols-2 gap-3 p-4 text-xs sm:grid-cols-3">
            {Object.entries(customerFields).map(([k, value]) => (
              <div key={k} className="rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {translateFieldLabel(tFields, k)}
                </dt>
                <dd className="mt-0.5 break-words font-semibold text-[#0F172A]">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-2.5 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6] font-mono text-xs font-bold text-[#8A6830]">
              ⛟
            </span>
            <h2 className="text-sm font-semibold text-[#0F172A]">{tCommon("vehicle")}</h2>
          </div>
          <dl className="grid grid-cols-2 gap-3 p-4 text-xs sm:grid-cols-3">
            {Object.entries(scheduleFields).map(([k, value]) => (
              <div key={k} className="rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {translateFieldLabel(tFields, k)}
                </dt>
                <dd className="mt-0.5 break-words font-semibold text-[#0F172A]">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Mileage & Financial Breakdown */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-2.5 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
            <FileText className="h-4 w-4 text-[#8A6830]" />
          </span>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            {tTransfers("kmCol")} & {tTransfers("chargesCol")}
          </h2>
        </div>
        <dl className="grid grid-cols-2 gap-2.5 p-4 text-xs sm:grid-cols-3 lg:grid-cols-5">
          {Object.entries(mileageAndChargeFields).map(([k, value]) => (
            <div key={k} className="rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] px-3 py-2">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                {translateFieldLabel(tFields, k)}
              </dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                {value ?? "—"}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Transfer Form */}
      {r.status === "ACTIVE" && can(actor, "rentals", "update", r.branchId) && (
        <TransferForm
          rental={{
            id: r.id,
            startingKm: r.pickupOdometerKm ?? v.currentOdometerKm,
            maximumKm: r.includedKm,
            freeKm: r.freeKm,
            rate: r.excessKmChargeBaisa,
            openKm: r.openKm,
            balance: financial.balance,
          }}
          transferredAt={formatOmanDateTime(now)}
          options={options.map((o) => ({
            id: o.vehicle.id,
            name: `${o.vehicle.vehicleNumber} · ${o.brand} · ${o.vehicle.registrationNumber}`,
            startingKm: o.vehicle.currentOdometerKm,
            details: {
              Vehicle: o.vehicle.vehicleNumber,
              Brand: o.brand,
              "Registration Number": o.vehicle.registrationNumber,
              "Engine Service Next KM": o.service
                ? o.service.lastEngineServiceKm + o.service.engineServiceIntervalKm
                : null,
              "Gear Oil Next KM": o.service
                ? o.service.lastGearOilChangeKm + o.service.gearOilIntervalKm
                : null,
              "Remaining Days": remainingDays,
              "Rental Type": translateStatus(tStatus, r.pricingPeriod),
              "Configured Rent (OMR)": omrInput(o.pricing.listRentBaisa),
              "Contract Rent (OMR)": omrInput(r.dailyRateBaisa),
              "Configured KM Maximum": o.pricing.includedKm,
              "Configured Excess KM Charge (OMR)": omrInput(o.pricing.excessKmChargeBaisa),
              "Starting KM": o.vehicle.currentOdometerKm,
              "Expected Return (Oman)": formatOmanDateTime(r.expectedReturnAt),
            },
          }))}
        />
      )}

      {/* Related Invoices */}
      {invoiceRows.length > 0 && (
        <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#64748B]">
              {tRentals("invoice")}:
            </span>
            {invoiceRows.map((i) => (
              <Link
                key={i.id}
                href={`/${locale}/invoices/${i.id}` as never}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D3AD] bg-[#FDF9F0] px-3 py-1 font-mono text-xs font-semibold text-[#8A6420] transition hover:bg-[#F7EEDB]"
              >
                <span>{i.invoiceNumber}</span>
                <span>·</span>
                <span>{translateStatus(tStatus, i.status)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Transfer History */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[#0F172A]">
            {tTransfers("transferHistory")}
          </h2>
          <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#475569]">
            {history.length}
          </span>
        </div>

        {history.length ? (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3 text-start">{tCommon("date")}</th>
                    <th className="px-3 py-3 text-start">{tTransfers("vehiclesCol")}</th>
                    <th className="px-3 py-3 text-start">{tTransfers("kmCol")}</th>
                    <th className="px-3 py-3 text-start">{tTransfers("remainingAllowanceCol")}</th>
                    <th className="px-3 py-3 text-end">{tTransfers("chargesCol")}</th>
                    <th className="px-3 py-3 text-end">{tTransfers("receivedCol")}</th>
                    <th className="px-3 py-3 text-end">{tTransfers("balanceCol")}</th>
                    <th className="px-3 py-3 text-start">{tCommon("user")}</th>
                    <th className="px-4 py-3 text-start">{tCommon("remarks")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--edge)]">
                  {history.map((h) => {
                    const snap = h.snapshot as {
                      previousVehicle?: { registrationNumber: string };
                      newVehicle?: { registrationNumber: string };
                      user?: string;
                    };
                    return (
                      <tr key={h.id} className="hover:bg-[#FAF8F4]">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#64748B]">
                          {formatOmanDateTime(h.transferredAt).replace("T", " ")}{" "}
                          {tCommon("omanTime")}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs font-semibold text-[#0F172A]">
                          {snap.previousVehicle?.registrationNumber ?? "—"} →{" "}
                          {snap.newVehicle?.registrationNumber ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-[#334155]">
                          {h.startingKm} → {h.endingKm} ({h.newStartingKm})
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-[#334155]">
                          {h.remainingMaximumKm} / {h.remainingFreeKm} {tCommon("km")}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-end font-mono text-xs text-[#0F172A]">
                          {omrInput(h.chargesBaisa)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-end font-mono text-xs text-emerald-700">
                          {omrInput(h.receivedBaisa)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-end font-mono text-xs font-bold text-[#8A6420]">
                          {omrInput(h.balanceBaisa)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-[#334155]">
                          {snap.user ?? "—"}
                        </td>
                        <td className="break-words px-4 py-3 text-xs text-[#64748B]">
                          {h.remarks}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile History Cards */}
            <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
              {history.map((h) => {
                const snap = h.snapshot as {
                  previousVehicle?: { registrationNumber: string };
                  newVehicle?: { registrationNumber: string };
                  user?: string;
                };
                return (
                  <div
                    key={h.id}
                    className="rounded-xl border border-s-4 border-[var(--edge)] border-s-[#C89B4B] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-mono text-xs font-bold text-[#0F172A]">
                        {snap.previousVehicle?.registrationNumber ?? "—"} →{" "}
                        {snap.newVehicle?.registrationNumber ?? "—"}
                      </p>
                      <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                        {formatOmanDateTime(h.transferredAt).replace("T", " ")}
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs">
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                          {tTransfers("chargesCol")}
                        </p>
                        <p className="mt-0.5 font-mono font-semibold text-[#0F172A]">
                          {omrInput(h.chargesBaisa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                          {tTransfers("receivedCol")}
                        </p>
                        <p className="mt-0.5 font-mono font-semibold text-emerald-700">
                          {omrInput(h.receivedBaisa)}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                          {tTransfers("balanceCol")}
                        </p>
                        <p className="mt-0.5 font-mono font-bold text-[#8A6420]">
                          {omrInput(h.balanceBaisa)}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2 font-mono text-[11px] text-[#475569]">
                      {h.startingKm} → {h.endingKm} ({h.newStartingKm}) · {h.remainingMaximumKm} /{" "}
                      {h.remainingFreeKm} {tCommon("km")}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      <span className="font-semibold text-[#334155]">{snap.user ?? "—"}:</span>{" "}
                      {h.remarks}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <p className="p-8 text-center text-sm text-[#64748B]">{tTransfers("noTransfers")}</p>
        )}
      </section>
    </div>
  );
}

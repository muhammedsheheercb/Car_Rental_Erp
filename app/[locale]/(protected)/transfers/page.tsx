import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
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
  if (!selected)
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-semibold">{tTransfers("title")}</h1>
        <form key={q} className="flex gap-2">
          <input
            name="q"
            maxLength={120}
            aria-label={tTransfers("searchPlaceholder")}
            className="input"
            defaultValue={q}
            placeholder={tTransfers("searchPlaceholder")}
          />
          <button type="submit" className="btn">
            {tCommon("search")}
          </button>
          {q && (
            <Link
              href={`/${locale}/transfers` as never}
              className="min-h-11 content-center rounded-lg border border-[var(--edge)] px-3 text-sm text-[var(--accent)]"
            >
              {tCommon("clear")}
            </Link>
          )}
        </form>
        <div className="grid gap-3">
          {filtered.map((row) => (
            <Link
              key={row.rental.id}
              className="rounded-xl border border-[var(--edge)] p-4"
              href={`/${locale}/transfers?booking=${row.rental.id}` as never}
            >
              {row.rental.agreementNumber} · {row.customer.name} · {row.vehicle.registrationNumber}
            </Link>
          ))}
          {!filtered.length && <p>{tTransfers("noActiveRentals")}</p>}
        </div>
      </div>
    );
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
  const fields: Record<string, string | number | null> = {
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
    Vehicle: v.vehicleNumber,
    Brand: brand[0]?.name ?? null,
    "Registration Number": v.registrationNumber,
    "Booking Date / Time (Oman)": formatOmanDateTime(r.startsAt),
    "Rental Type": translateStatus(tStatus, r.pricingPeriod),
    "Hire Duration": r.rentDuration,
    "Number of Days": Math.ceil((r.expectedReturnAt.getTime() - r.startsAt.getTime()) / 86400000),
    "Remaining Days": remainingDays,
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
    Branch: selected.branch,
    User: actor.displayName,
    "Expected Return (Oman)": formatOmanDateTime(r.expectedReturnAt),
  };
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">
        {tTransfers("title")} · {r.agreementNumber}
      </h1>
      <p>{tTransfers("preserveNote")}</p>
      <dl className="grid gap-3 rounded-xl border border-[var(--edge)] p-4 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(fields).map(([k, value]) => (
          <div key={k}>
            <dt className="text-sm text-[var(--muted)]">{translateFieldLabel(tFields, k)}</dt>
            <dd>{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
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
      <Link className="btn inline-block" href={`/${locale}/invoices?booking=${r.id}` as never}>
        {tRentals("invoice")}
      </Link>
      {invoiceRows.map((i) => (
        <p key={i.id}>
          <Link href={`/${locale}/invoices/${i.id}` as never}>
            {i.invoiceNumber} · {translateStatus(tStatus, i.status)}
          </Link>
        </p>
      ))}
      <h2 className="text-xl font-semibold">{tTransfers("transferHistory")}</h2>
      {history.length ? (
        <div className="overflow-x-auto rounded-2xl border border-[var(--edge)] bg-[var(--surface)]">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] text-xs text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tCommon("date")}</th>
                <th className="px-4 py-3 text-start">{tTransfers("vehiclesCol")}</th>
                <th className="px-4 py-3 text-start">{tTransfers("kmCol")}</th>
                <th className="px-4 py-3 text-start">{tTransfers("remainingAllowanceCol")}</th>
                <th className="px-4 py-3 text-start">{tTransfers("chargesCol")}</th>
                <th className="px-4 py-3 text-start">{tTransfers("receivedCol")}</th>
                <th className="px-4 py-3 text-start">{tTransfers("balanceCol")}</th>
                <th className="px-4 py-3 text-start">{tCommon("user")}</th>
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
                  <tr key={h.id}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                      {formatOmanDateTime(h.transferredAt).replace("T", " ")} {tCommon("omanTime")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono">
                      {snap.previousVehicle?.registrationNumber ?? "—"} →{" "}
                      {snap.newVehicle?.registrationNumber ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {h.startingKm} → {h.endingKm} ({h.newStartingKm})
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {h.remainingMaximumKm} / {h.remainingFreeKm} {tCommon("km")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{omrInput(h.chargesBaisa)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{omrInput(h.receivedBaisa)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-[var(--accent)]">
                      {omrInput(h.balanceBaisa)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{snap.user ?? "—"}</td>
                    <td className="break-words px-4 py-3 text-[var(--muted)]">{h.remarks}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{tTransfers("noTransfers")}</p>
      )}
    </div>
  );
}

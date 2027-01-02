import { and, asc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BookOpen, FileText, Printer } from "@/components/erp-icons";
import { RentalLatePreview } from "@/components/rental-late-preview";
import { RentalLifecycleForms } from "@/components/rental-lifecycle-forms";
import { db } from "@/db/client";
import {
  branches,
  customers,
  rentalCancellations,
  rentalCharges,
  rentalExtensions,
  rentals,
  users,
  vehicleDamageEvidence,
  vehicleModels,
  vehicles,
} from "@/db/schema";
import { totals } from "@/features/finance/service";
import { formatOMR } from "@/features/rentals/calculations";
import { cancellationPolicy } from "@/features/rentals/late-charges";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";

const date = (value: Date) =>
  value.toLocaleString("en-GB", {
    timeZone: "Asia/Muscat",
    dateStyle: "medium",
    timeStyle: "short",
  });

function statusBadgeClass(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "RESERVED":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "RETURNED":
      return "border-slate-200 bg-slate-100 text-slate-700";
    case "CANCELLED":
      return "border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border-amber-200 bg-amber-50 text-amber-800";
  }
}

export default async function AgreementPage({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id, locale } = await params;
  const [actor, tRentals, tCust, tCommon, tStatus, tOps, tFinance] = await Promise.all([
    requirePagePermission(locale, "rentals", "read"),
    getTranslations("rentals"),
    getTranslations("customers"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("operations"),
    getTranslations("finance"),
  ]);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const [record] = await db
    .select({
      rental: rentals,
      vehicle: vehicles,
      customer: customers,
      model: vehicleModels.name,
      branch: branches.name,
    })
    .from(rentals)
    .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
    .innerJoin(customers, eq(customers.id, rentals.customerId))
    .innerJoin(vehicleModels, eq(vehicleModels.id, vehicles.modelId))
    .innerJoin(branches, eq(branches.id, rentals.branchId))
    .where(
      and(
        eq(rentals.id, id),
        actor.role === "SUPER_ADMIN"
          ? undefined
          : actor.branchIds.length
            ? inArray(rentals.branchId, actor.branchIds)
            : sql`false`,
      ),
    )
    .limit(1);
  if (!record) notFound();
  const financial = await totals(db, id);
  const [extensions, cancellations, evidence, charges] = await Promise.all([
    db
      .select({ history: rentalExtensions, user: users.displayName })
      .from(rentalExtensions)
      .innerJoin(users, eq(users.id, rentalExtensions.approvedBy))
      .where(eq(rentalExtensions.rentalId, id))
      .orderBy(asc(rentalExtensions.approvedAt)),
    db
      .select({ history: rentalCancellations, user: users.displayName })
      .from(rentalCancellations)
      .innerJoin(users, eq(users.id, rentalCancellations.cancelledBy))
      .where(eq(rentalCancellations.rentalId, id)),
    db
      .select({ image: vehicleDamageEvidence, user: users.displayName })
      .from(vehicleDamageEvidence)
      .innerJoin(users, eq(users.id, vehicleDamageEvidence.recordedBy))
      .where(eq(vehicleDamageEvidence.rentalId, id))
      .orderBy(asc(vehicleDamageEvidence.recordedAt)),
    db
      .select()
      .from(rentalCharges)
      .where(eq(rentalCharges.rentalId, id))
      .orderBy(asc(rentalCharges.createdAt)),
  ]);
  const { rental, customer, vehicle } = record;
  const now = new Date();
  const canUpdate = can(actor, "rentals", "update", rental.branchId);
  const canApprove = can(actor, "rentals", "approve", rental.branchId);
  const canCancel = cancellationPolicy({
    createdAt: rental.createdAt,
    now,
    windowMinutes: rental.cancellationWindowMinutes,
    authorizedAdmin: (actor.role === "ADMIN" || actor.role === "SUPER_ADMIN") && canApprove,
  }).allowed;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${locale}/rentals` as never}
              className="text-xs font-semibold text-[#8A6420] hover:underline"
            >
              ← {tRentals("title")}
            </Link>
            <span className="text-[#CBD5E1]">/</span>
            <span className="font-mono text-xs font-semibold text-[#64748B]">
              {rental.agreementNumber}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
              {tRentals("agreementTitle", { number: rental.agreementNumber })}
            </h1>
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(rental.status)}`}
            >
              {translateStatus(tStatus, rental.status)}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {record.branch} · {tCommon("omanTimeFull")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {can(actor, "rentals", "print", rental.branchId) && (
            <Link
              href={`/${locale}/documents/agreement/${id}` as never}
              data-keep-light-text
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition hover:bg-[#846224] sm:text-sm"
            >
              <Printer className="h-4 w-4" />
              <span>{tRentals("printAgreementA4")}</span>
            </Link>
          )}
          {rental.status === "RETURNED" && can(actor, "rentals", "print", rental.branchId) && (
            <Link
              href={`/${locale}/documents/return/${id}` as never}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] transition hover:border-[#C89B4B] hover:bg-[#FDF9F0] sm:text-sm"
            >
              <Printer className="h-4 w-4 text-[#8A6830]" />
              <span>{tRentals("printReturnA4")}</span>
            </Link>
          )}
          {rental.status === "ACTIVE" && canUpdate && (
            <Link
              href={`/${locale}/transfers?booking=${id}` as never}
              className="inline-flex min-h-10 items-center rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] transition hover:border-[#C89B4B] hover:bg-[#FDF9F0] sm:text-sm"
            >
              ⇄ {tRentals("transferVehicle")}
            </Link>
          )}
          {can(actor, "finance", "read", rental.branchId) && (
            <Link
              href={`/${locale}/invoices?booking=${id}` as never}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] transition hover:border-[#C89B4B] hover:bg-[#FDF9F0] sm:text-sm"
            >
              <FileText className="h-4 w-4 text-[#8A6830]" />
              <span>{tRentals("invoice")}</span>
            </Link>
          )}
          {can(actor, "customers", "read") && can(actor, "finance", "read", rental.branchId) && (
            <Link
              href={`/${locale}/ledger?customerId=${rental.customerId}` as never}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] transition hover:border-[#C89B4B] hover:bg-[#FDF9F0] sm:text-sm"
            >
              <BookOpen className="h-4 w-4 text-[#8A6830]" />
              <span>{tCust("customerLedger")}</span>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#64748B]">{tCommon("total")}</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0F172A]">
            {formatOMR(rental.totalBaisa)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E6D5B8] bg-[#FDF9F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#7A5922]">{tRentals("invoiceBalance")}</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#8A6420]">
            {formatOMR(financial.balance)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-emerald-800">{tFinance("alreadyReturned")}</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700">
            {formatOMR(financial.returnedBaisa)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#64748B]">{tFinance("remaining")}</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0F172A]">
            {formatOMR(financial.remainingBaisa)}
          </p>
        </div>
      </section>

      {/* Agreement Details */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">{tFinance("bookingNumber")}</h2>
        </div>
        <dl className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [tFinance("bookingNumber"), rental.agreementNumber],
            [tOps("outDateTime"), date(rental.startsAt)],
            [tCommon("vehicle"), vehicle.vehicleNumber],
            [tOps("model"), record.model],
            [tCommon("registration"), vehicle.registrationNumber],
            [tCommon("customer"), customer.name],
            [tOps("mobile"), customer.mobile],
            [tCust("address"), customer.address],
            [tOps("expectedReturn"), date(rental.expectedReturnAt)],
            [tRentals("startingKm"), rental.pickupOdometerKm ?? vehicle.currentOdometerKm],
            [tRentals("endingKm"), rental.returnOdometerKm ?? "—"],
            [tCommon("total"), formatOMR(rental.totalBaisa)],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              className="min-w-0 rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] px-3.5 py-2.5"
            >
              <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                {label}
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-[#0F172A]">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {rental.status === "ACTIVE" && (
        <RentalLatePreview
          expectedReturnAt={rental.expectedReturnAt.toISOString()}
          initialNow={now.toISOString()}
          policy={{
            hourlyRateBaisa: rental.lateFeeBaisa,
            additionalDayRentBaisa: rental.additionalDayRentBaisa,
            overdueFinePerDayBaisa: rental.overdueFineBaisa,
            graceMinutes: rental.lateGraceMinutes,
            hourlyWindowHours: rental.lateWindowHours,
          }}
        />
      )}

      <RentalLifecycleForms
        cancellationDetails={{
          [tFinance("bookingNumber")]: rental.agreementNumber,
          [tOps("outDateTime")]: date(rental.startsAt),
          [tCommon("vehicle")]: vehicle.vehicleNumber,
          [tOps("model")]: record.model,
          [tCommon("registration")]: vehicle.registrationNumber,
          [tCommon("customer")]: customer.name,
          [tOps("mobile")]: customer.mobile,
          [tCust("address")]: customer.address,
        }}
        id={id}
        status={rental.status}
        period={rental.pricingPeriod}
        rate={rental.dailyRateBaisa}
        expectedReturnAt={rental.expectedReturnAt.toISOString()}
        startingKm={rental.pickupOdometerKm ?? vehicle.currentOdometerKm}
        canUpdate={canUpdate}
        canApprove={canApprove}
        canCancel={canCancel}
        initialNow={now.toISOString()}
      />

      {/* Financial Components */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[#0F172A]">
            {tRentals("financialComponents")}
          </h2>
          <span className="font-mono text-sm font-bold text-[#8A6420]">
            {tRentals("invoiceBalance")}: {formatOMR(financial.balance)}
          </span>
        </div>
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] px-3 py-1.5 text-[#334155]">
              {tFinance("amountDueBack")}:{" "}
              <strong className="font-mono">{formatOMR(financial.approvedBaisa)}</strong>
            </span>
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800">
              {tFinance("alreadyReturned")}:{" "}
              <strong className="font-mono">{formatOMR(financial.returnedBaisa)}</strong>
            </span>
            <span className="rounded-lg border border-[#E5D3AD] bg-[#FDF9F0] px-3 py-1.5 text-[#7A5922]">
              {tFinance("remaining")}:{" "}
              <strong className="font-mono">{formatOMR(financial.remainingBaisa)}</strong>
            </span>
          </div>
          {charges.length > 0 && (
            <div className="divide-y divide-[var(--edge)] rounded-xl border border-[var(--edge)]">
              {charges.map((charge) => (
                <div
                  key={charge.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <span className="me-2 inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {translateStatus(tStatus, charge.component)}
                    </span>
                    <span className="break-words text-[#334155]">{charge.description}</span>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                    {formatOMR(charge.amountBaisa)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Extension & Cancellation Histories */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
            <h2 className="text-base font-semibold text-[#0F172A]">
              {tRentals("extensionHistory")}
            </h2>
          </div>
          <div className="divide-y divide-[var(--edge)] p-5 pt-2">
            {!extensions.length && (
              <p className="py-4 text-sm text-[#64748B]">{tRentals("noExtensions")}</p>
            )}
            {extensions.map(({ history, user }) => (
              <div key={history.id} className="space-y-1 py-3 text-sm">
                <p className="font-mono text-xs font-semibold text-[#0F172A]">
                  {date(history.previousExpectedReturnAt)} → {date(history.newExpectedReturnAt)}
                </p>
                <p className="text-xs text-[#475569]">
                  {history.duration} {translateStatus(tStatus, history.period)} ·{" "}
                  <strong className="font-mono text-[#8A6420]">
                    {formatOMR(history.additionalRentBaisa)}
                  </strong>{" "}
                  · {user} · {date(history.approvedAt)}
                </p>
                <p className="break-words text-xs text-[#64748B]">{history.remarks}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
            <h2 className="text-base font-semibold text-[#0F172A]">
              {tRentals("cancellationHistory")}
            </h2>
          </div>
          <div className="divide-y divide-[var(--edge)] p-5 pt-2">
            {!cancellations.length && (
              <p className="py-4 text-sm text-[#64748B]">{tRentals("noCancellations")}</p>
            )}
            {cancellations.map(({ history, user }) => (
              <div key={history.id} className="space-y-1 py-3 text-sm">
                <p className="font-mono text-xs font-semibold text-[#0F172A]">
                  {date(history.cancelledAt)} · {user} ·{" "}
                  {translateStatus(tStatus, history.previousStatus)}
                </p>
                <p className="text-xs text-[#475569]">
                  {history.startingKm} → {history.endingKm} {tCommon("km")}
                </p>
                <p className="break-words text-xs text-[#64748B]">{history.remarks}</p>
                <p className="text-[11px] text-[#64748B]">{tRentals("cancelAllowedNote")}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Damage Evidence Galleries */}
      {(["BEFORE_RENTAL", "DURING_RENTAL", "AFTER_RETURN"] as const).map((phase) => {
        const items = evidence.filter(({ image }) => image.phase === phase);
        return (
          <section
            key={phase}
            id={!canUpdate && phase === "DURING_RENTAL" ? "damage" : undefined}
            className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
              <h2 className="text-base font-semibold text-[#0F172A]">
                {phase === "BEFORE_RENTAL"
                  ? tRentals("beforeRentalEvidence")
                  : phase === "DURING_RENTAL"
                    ? tRentals("duringRentalEvidence")
                    : tRentals("afterReturnEvidence")}
              </h2>
              <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#475569]">
                {items.length}
              </span>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map(({ image, user }) => (
                <article
                  key={image.id}
                  className="min-w-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FAFBFD]"
                >
                  <a
                    href={`/api/damage-evidence/${image.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="block bg-white p-2"
                  >
                    {/* biome-ignore lint/performance/noImgElement: protected damage photos require authenticated requests. */}
                    <img
                      src={`/api/damage-evidence/${image.id}`}
                      alt={`${image.location}: ${image.description}`}
                      className="h-44 w-full rounded-lg object-contain"
                    />
                  </a>
                  <div className="space-y-1 p-3.5 text-xs">
                    <p className="font-semibold text-[#0F172A]">{image.location}</p>
                    <p className="break-words text-[#334155]">{image.description}</p>
                    <p className="break-words text-[#64748B]">{image.remarks}</p>
                    <p className="pt-1 font-mono text-[11px] text-[#64748B]">
                      {date(image.recordedAt)} · {user}
                    </p>
                  </div>
                </article>
              ))}
              {!items.length && (
                <p className="text-xs text-[#64748B] sm:col-span-2 lg:col-span-3">
                  {tCommon("noRecords")}
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

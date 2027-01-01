import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  not,
  or,
  sql,
} from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BookingRowActions } from "@/components/booking-row-actions";
import { BookingsControls } from "@/components/bookings-controls";
import { OperationsLinks } from "@/components/operations-links";
import { RentalBookingForm } from "@/components/rental-booking-form";
import { db } from "@/db/client";
import {
  branches,
  customerBlacklist,
  customers,
  rentals,
  vehicleBrands,
  vehicleInsurance,
  vehicleModels,
  vehiclePricing,
  vehicleServiceSettings,
  vehicles,
} from "@/db/schema";
import { operationalBlocking } from "@/features/rentals/availability";
import { formatOmanDateTime, parseOmanDateTime } from "@/features/rentals/booking-calculations";
import { formatOMR } from "@/features/rentals/calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { escapeLikePattern, isValidIsoDateString } from "@/lib/validation";

const PAGE_SIZE = 15;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function RentalsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    vehicleId?: string;
    customerId?: string;
    q?: string;
    status?: string;
    branch?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const [identity, tRentals, tCommon, tStatus] = await Promise.all([
    requirePagePermission(locale, "rentals", "read"),
    getTranslations("rentals"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const scoped =
    identity.role === "SUPER_ADMIN"
      ? undefined
      : identity.branchIds.length
        ? inArray(vehicles.branchId, identity.branchIds)
        : sql`false`;
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const q = (query.q ?? "").trim().slice(0, 120);
  const statusFilter = ["RESERVED", "ACTIVE", "RETURNED", "CANCELLED"].includes(query.status ?? "")
    ? (query.status as "RESERVED" | "ACTIVE" | "RETURNED" | "CANCELLED")
    : undefined;
  const branchFilter = query.branch && UUID_RE.test(query.branch) ? query.branch : undefined;

  let fromStr = query.from && isValidIsoDateString(query.from) ? query.from : "";
  let toStr = query.to && isValidIsoDateString(query.to) ? query.to : "";
  if (fromStr && toStr && fromStr > toStr) [fromStr, toStr] = [toStr, fromStr];
  const parseDate = (value: string) => {
    try {
      return value ? parseOmanDateTime(`${value}T00:00`) : undefined;
    } catch {
      return undefined;
    }
  };
  const fromDate = parseDate(fromStr);
  const toDate = parseDate(toStr);
  const escapedQ = q ? `%${escapeLikePattern(q)}%` : "";

  const listWhere = and(
    identity.role === "SUPER_ADMIN"
      ? undefined
      : identity.branchIds.length
        ? inArray(rentals.branchId, identity.branchIds)
        : sql`false`,
    statusFilter ? eq(rentals.status, statusFilter) : undefined,
    branchFilter ? eq(rentals.branchId, branchFilter) : undefined,
    fromDate ? gte(rentals.startsAt, fromDate) : undefined,
    toDate ? lt(rentals.startsAt, new Date(toDate.getTime() + 86_400_000)) : undefined,
    escapedQ
      ? or(
          ilike(rentals.agreementNumber, escapedQ),
          ilike(customers.name, escapedQ),
          ilike(customers.mobile, escapedQ),
          ilike(vehicles.vehicleNumber, escapedQ),
          ilike(vehicles.registrationNumber, escapedQ),
        )
      : undefined,
  );

  const today = formatOmanDateTime(new Date()).slice(0, 10);

  const [
    vehicleRows,
    customerRows,
    preselectedCustomer,
    activeBlacklistRows,
    branchRows,
    recent,
    totalRows,
    reservedPeriods,
  ] = await Promise.all([
    db
      .select({
        id: vehicles.id,
        number: vehicles.vehicleNumber,
        registration: vehicles.registrationNumber,
        brand: vehicleBrands.name,
        model: vehicleModels.name,
        branchId: vehicles.branchId,
        branchName: branches.name,
        currentOdometerKm: vehicles.currentOdometerKm,
        nextEngineServiceKm: sql<
          number | null
        >`${vehicleServiceSettings.lastEngineServiceKm} + ${vehicleServiceSettings.engineServiceIntervalKm}`,
        nextGearOilKm: sql<
          number | null
        >`${vehicleServiceSettings.lastGearOilChangeKm} + ${vehicleServiceSettings.gearOilIntervalKm}`,
        insuranceExpiry: vehicleInsurance.validUntil,
      })
      .from(vehicles)
      .innerJoin(vehicleBrands, eq(vehicles.brandId, vehicleBrands.id))
      .innerJoin(vehicleModels, eq(vehicles.modelId, vehicleModels.id))
      .innerJoin(branches, eq(vehicles.branchId, branches.id))
      .leftJoin(vehicleInsurance, eq(vehicleInsurance.vehicleId, vehicles.id))
      .leftJoin(vehicleServiceSettings, eq(vehicleServiceSettings.vehicleId, vehicles.id))
      .where(
        and(
          eq(vehicles.isActive, true),
          eq(vehicles.status, "AVAILABLE"),
          not(operationalBlocking),
          scoped,
        ),
      )
      .orderBy(asc(vehicles.vehicleNumber)),
    db
      .select({
        id: customers.id,
        name: customers.name,
        mobile: customers.mobile,
        address: customers.address,
        civilIdNumber: customers.civilIdNumber,
        civilIdExpiry: customers.civilIdExpiry,
        passportNumber: customers.passportNumber,
        passportExpiry: customers.passportExpiry,
        drivingLicenceNumber: customers.drivingLicenceNumber,
        drivingLicenceExpiry: customers.drivingLicenceExpiry,
        visaNumber: customers.visaNumber,
        visaExpiry: customers.visaExpiry,
        sponsorDetails: customers.sponsorDetails,
      })
      .from(customers)
      .where(eq(customers.isActive, true))
      .orderBy(asc(customers.name))
      .limit(200),
    query.customerId && UUID_RE.test(query.customerId)
      ? db
          .select({
            id: customers.id,
            name: customers.name,
            mobile: customers.mobile,
            address: customers.address,
            civilIdNumber: customers.civilIdNumber,
            civilIdExpiry: customers.civilIdExpiry,
            passportNumber: customers.passportNumber,
            passportExpiry: customers.passportExpiry,
            drivingLicenceNumber: customers.drivingLicenceNumber,
            drivingLicenceExpiry: customers.drivingLicenceExpiry,
            visaNumber: customers.visaNumber,
            visaExpiry: customers.visaExpiry,
            sponsorDetails: customers.sponsorDetails,
          })
          .from(customers)
          .where(and(eq(customers.id, query.customerId), eq(customers.isActive, true)))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({
        customerId: customerBlacklist.customerId,
        reason: customerBlacklist.reason,
      })
      .from(customerBlacklist)
      .where(
        and(
          eq(customerBlacklist.isActive, true),
          or(isNull(customerBlacklist.startsAt), lte(customerBlacklist.startsAt, today)),
          or(isNull(customerBlacklist.endsAt), gte(customerBlacklist.endsAt, today)),
        ),
      ),
    db
      .select({ id: branches.id, name: branches.name, code: branches.code })
      .from(branches)
      .where(
        and(
          eq(branches.isActive, true),
          identity.role === "SUPER_ADMIN"
            ? undefined
            : identity.branchIds.length
              ? inArray(branches.id, identity.branchIds)
              : sql`false`,
        ),
      )
      .orderBy(asc(branches.name)),
    db
      .select({
        id: rentals.id,
        agreement: rentals.agreementNumber,
        status: rentals.status,
        branchId: rentals.branchId,
        pickupBranchId: rentals.pickupBranchId,
        returnBranchId: rentals.returnBranchId,
        branchName: branches.name,
        startsAt: rentals.startsAt,
        expectedReturnAt: rentals.expectedReturnAt,
        pricingPeriod: rentals.pricingPeriod,
        rentDuration: rentals.rentDuration,
        pickupOdometerKm: rentals.pickupOdometerKm,
        vehicleOdometerKm: vehicles.currentOdometerKm,
        freeKm: rentals.freeKm,
        openKm: rentals.openKm,
        notes: rentals.notes,
        total: rentals.totalBaisa,
        customer: customers.name,
        customerMobile: customers.mobile,
        vehicle: vehicles.vehicleNumber,
        registration: vehicles.registrationNumber,
      })
      .from(rentals)
      .innerJoin(customers, eq(rentals.customerId, customers.id))
      .innerJoin(vehicles, eq(rentals.vehicleId, vehicles.id))
      .innerJoin(branches, eq(rentals.branchId, branches.id))
      .where(listWhere)
      .orderBy(desc(rentals.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ count: count() })
      .from(rentals)
      .innerJoin(customers, eq(rentals.customerId, customers.id))
      .innerJoin(vehicles, eq(rentals.vehicleId, vehicles.id))
      .where(listWhere),
    db
      .select({
        vehicleId: rentals.vehicleId,
        startsAt: rentals.startsAt,
        expectedReturnAt: rentals.expectedReturnAt,
        status: rentals.status,
      })
      .from(rentals)
      .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
      .where(and(inArray(rentals.status, ["RESERVED", "ACTIVE"]), scoped)),
  ]);

  const vehicleIds = vehicleRows.map((v) => v.id);
  const pricingRows = vehicleIds.length
    ? await db
        .select({
          vehicleId: vehiclePricing.vehicleId,
          period: vehiclePricing.period,
          listRentBaisa: vehiclePricing.listRentBaisa,
          minimumRentBaisa: vehiclePricing.minimumRentBaisa,
          includedKm: vehiclePricing.includedKm,
          excessKmChargeBaisa: vehiclePricing.excessKmChargeBaisa,
          lateFeeBaisa: vehiclePricing.lateFeeBaisa,
        })
        .from(vehiclePricing)
        .where(inArray(vehiclePricing.vehicleId, vehicleIds))
    : [];

  const blacklistByCustomer = new Map<string, string>();
  for (const row of activeBlacklistRows) {
    if (!blacklistByCustomer.has(row.customerId)) {
      blacklistByCustomer.set(row.customerId, row.reason);
    }
  }

  const mergedCustomers = (
    preselectedCustomer[0] && !customerRows.some((c) => c.id === preselectedCustomer[0].id)
      ? [preselectedCustomer[0], ...customerRows]
      : customerRows
  ).map((c) => ({
    ...c,
    blacklistReason: blacklistByCustomer.get(c.id) ?? null,
  }));

  const canCreate = can(identity, "rentals", "create");
  const defaultBranch = branchRows[0]?.id ?? "";
  const total = totalRows[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (statusFilter) p.set("status", statusFilter);
    if (branchFilter) p.set("branch", branchFilter);
    if (fromStr) p.set("from", fromStr);
    if (toStr) p.set("to", toStr);
    p.set("page", String(nextPage));
    return `/${locale}/rentals?${p.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tRentals("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#161513] sm:text-3xl">
            {tRentals("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tRentals("subtitle")}</p>
        </div>
        {canCreate && (
          <div className="w-full shrink-0 sm:w-auto sm:pt-1">
            <RentalBookingForm
              locale={locale}
              vehicles={vehicleRows}
              prices={pricingRows}
              customers={mergedCustomers}
              branches={branchRows}
              defaultBranch={defaultBranch}
              initialVehicleId={query.vehicleId}
              initialCustomerId={query.customerId}
              canOverridePrice={
                (identity.role === "ADMIN" || identity.role === "SUPER_ADMIN") &&
                can(identity, "rentals", "override_price")
              }
              userName={identity.displayName}
              reservations={reservedPeriods.map((reservation) => ({
                ...reservation,
                startsAt: reservation.startsAt.toISOString(),
                expectedReturnAt: reservation.expectedReturnAt.toISOString(),
              }))}
              latestBookingKey={`${total}:${recent[0]?.id ?? ""}`}
            />
          </div>
        )}
      </div>
      <OperationsLinks locale={locale} />
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-[var(--surface)] shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--edge)] px-4 py-3.5 sm:px-5 sm:py-4">
          <h2 className="text-base font-semibold text-[#0F172A]">{tRentals("bookingsHeading")}</h2>
          <span className="rounded-full border border-[var(--edge)] bg-[var(--raised)] px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[#475569]">
            {total}
          </span>
        </div>
        <BookingsControls total={total} branches={branchRows} />

        {/* Mobile & Tablet Booking Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {recent.map((r) => {
            const statusStyle =
              r.status === "ACTIVE"
                ? {
                    pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
                    dot: "bg-emerald-600",
                    accent: "border-s-emerald-600",
                  }
                : r.status === "RESERVED"
                  ? {
                      pill: "border-sky-200 bg-sky-50 text-sky-800",
                      dot: "bg-sky-600",
                      accent: "border-s-sky-500",
                    }
                  : r.status === "RETURNED"
                    ? {
                        pill: "border-slate-200 bg-slate-100 text-slate-700",
                        dot: "bg-slate-500",
                        accent: "border-s-slate-400",
                      }
                    : {
                        pill: "border-red-200 bg-red-50 text-red-700",
                        dot: "bg-red-500",
                        accent: "border-s-red-500",
                      };
            const startLabel = r.startsAt.toLocaleString("en-GB", {
              timeZone: "Asia/Muscat",
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            });
            const endLabel = r.expectedReturnAt.toLocaleString("en-GB", {
              timeZone: "Asia/Muscat",
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            });
            return (
              <article
                key={r.id}
                className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${statusStyle.accent} bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/${locale}/rentals/${r.id}` as never}
                      className="block truncate font-mono text-xs font-bold text-[#8A6830] hover:underline"
                    >
                      {r.agreement}
                    </Link>
                    <p className="mt-0.5 truncate text-sm font-semibold text-[#0F172A]">
                      {r.customer}
                    </p>
                    <p className="truncate text-xs text-[var(--muted)]">{r.customerMobile}</p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle.pill}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`}
                    />
                    {translateStatus(tStatus, r.status)}
                  </span>
                </div>

                <div className="space-y-2 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-medium text-[var(--muted)]">
                        {tCommon("vehicle")}
                      </p>
                      <p className="mt-0.5 truncate font-semibold text-[#0F172A]">{r.vehicle}</p>
                      <p className="truncate font-mono text-[11px] text-[var(--muted)]">
                        {r.registration}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-medium text-[var(--muted)]">
                        {tCommon("branch")}
                      </p>
                      <p className="mt-0.5 truncate font-semibold text-[#0F172A]">{r.branchName}</p>
                    </div>
                  </div>
                  <div className="border-t border-[var(--edge)] pt-2">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tRentals("periodCol")}
                    </p>
                    <p className="mt-0.5 font-medium tabular-nums text-[#0F172A]">
                      {startLabel} <span className="text-[var(--muted)]">→</span> {endLabel}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--edge)] pt-2.5">
                  <div>
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tCommon("total")}
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                      {formatOMR(r.total)}
                    </p>
                  </div>
                  <BookingRowActions
                    locale={locale}
                    align="end"
                    booking={{
                      id: r.id,
                      agreement: r.agreement,
                      status: r.status,
                      startsAtIso: r.startsAt.toISOString(),
                      pricingPeriod: r.pricingPeriod,
                      rentDuration: r.rentDuration,
                      pickupBranchId: r.pickupBranchId,
                      returnBranchId: r.returnBranchId,
                      pickupOdometerKm: r.pickupOdometerKm ?? r.vehicleOdometerKm,
                      freeKm: r.freeKm,
                      openKm: r.openKm,
                      notes: r.notes ?? "",
                      vehicleLabel: `${r.vehicle} (${r.registration})`,
                      customerName: r.customer,
                    }}
                    branches={branchRows}
                    canUpdate={can(identity, "rentals", "update", r.branchId)}
                    canDelete={can(identity, "rentals", "delete", r.branchId)}
                    canPrint={can(identity, "rentals", "print", r.branchId)}
                  />
                </div>
              </article>
            );
          })}
          {recent.length === 0 && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tRentals("noBookings")}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[var(--raised)] text-[10.5px] font-bold uppercase tracking-[0.08em] text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tRentals("agreementCol")}</th>
                <th className="px-3 py-3 text-start">{tCommon("customer")}</th>
                <th className="px-3 py-3 text-start">{tCommon("vehicle")}</th>
                <th className="px-3 py-3 text-start">{tCommon("branch")}</th>
                <th className="px-3 py-3 text-start">{tRentals("periodCol")}</th>
                <th className="px-3 py-3 text-center">{tCommon("status")}</th>
                <th className="px-3 py-3 text-end">{tCommon("total")}</th>
                <th className="px-4 py-3 text-end">{tCommon("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {recent.map((r) => {
                const statusStyle =
                  r.status === "ACTIVE"
                    ? {
                        pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
                        dot: "bg-emerald-600",
                      }
                    : r.status === "RESERVED"
                      ? {
                          pill: "border-sky-200 bg-sky-50 text-sky-800",
                          dot: "bg-sky-600",
                        }
                      : r.status === "RETURNED"
                        ? {
                            pill: "border-slate-200 bg-slate-100 text-slate-700",
                            dot: "bg-slate-500",
                          }
                        : {
                            pill: "border-red-200 bg-red-50 text-red-700",
                            dot: "bg-red-500",
                          };
                const startLabel = r.startsAt.toLocaleString("en-GB", {
                  timeZone: "Asia/Muscat",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                });
                const endLabel = r.expectedReturnAt.toLocaleString("en-GB", {
                  timeZone: "Asia/Muscat",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                });
                return (
                  <tr key={r.id} className="transition-colors hover:bg-[#FAF8F4]">
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Link
                        href={`/${locale}/rentals/${r.id}` as never}
                        className="font-mono text-xs font-bold text-[#8A6830] hover:underline"
                      >
                        {r.agreement}
                      </Link>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="font-semibold text-[#0F172A]">{r.customer}</p>
                      <p className="text-xs text-[var(--muted)]">{r.customerMobile}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="font-medium text-[#0F172A]">{r.vehicle}</p>
                      <span className="mt-0.5 inline-block rounded bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[10.5px] text-[#475569]">
                        {r.registration}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs font-medium text-[#334155]">
                      {r.branchName}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums">
                      <p className="font-medium text-[#0F172A]">{startLabel}</p>
                      <p className="text-[11px] text-[var(--muted)]">→ {endLabel}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle.pill}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`}
                        />
                        {translateStatus(tStatus, r.status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-end font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                      {formatOMR(r.total)}
                    </td>
                    <td className="px-4 py-3.5">
                      <BookingRowActions
                        locale={locale}
                        align="end"
                        booking={{
                          id: r.id,
                          agreement: r.agreement,
                          status: r.status,
                          startsAtIso: r.startsAt.toISOString(),
                          pricingPeriod: r.pricingPeriod,
                          rentDuration: r.rentDuration,
                          pickupBranchId: r.pickupBranchId,
                          returnBranchId: r.returnBranchId,
                          pickupOdometerKm: r.pickupOdometerKm ?? r.vehicleOdometerKm,
                          freeKm: r.freeKm,
                          openKm: r.openKm,
                          notes: r.notes ?? "",
                          vehicleLabel: `${r.vehicle} (${r.registration})`,
                          customerName: r.customer,
                        }}
                        branches={branchRows}
                        canUpdate={can(identity, "rentals", "update", r.branchId)}
                        canDelete={can(identity, "rentals", "delete", r.branchId)}
                        canPrint={can(identity, "rentals", "print", r.branchId)}
                      />
                    </td>
                  </tr>
                );
              })}
              {recent.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-[var(--muted)]">
                    {tRentals("noBookings")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {total > PAGE_SIZE && (
          <nav
            aria-label={tRentals("bookingsHeading")}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm"
          >
            <span className="text-[var(--muted)]">
              {tCommon("pageOf", { page, total: totalPages })}
            </span>
            <div className="flex items-center gap-2">
              {page > 1 && (
                <Link
                  href={pageHref(page - 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3 font-medium text-[#1E293B] transition-colors hover:border-[#C89B4B]"
                >
                  {tCommon("previous")}
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={pageHref(page + 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3 font-medium text-[#1E293B] transition-colors hover:border-[#C89B4B]"
                >
                  {tCommon("next")}
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}

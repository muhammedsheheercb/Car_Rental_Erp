import { and, asc, count, desc, eq, ilike, inArray, lt, not, or, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  FleetControls,
  type FleetFilterCounts,
  FleetStatusPills,
} from "@/components/fleet-controls";
import { VehicleActionModalTrigger } from "@/components/vehicle-action-modal";
import { VehicleActions } from "@/components/vehicle-actions";
import { db } from "@/db/client";
import {
  branches,
  customers,
  rentals,
  vehicleBrands,
  vehicleImages,
  vehicleInsurance,
  vehicleModels,
  vehicleRegistrations,
  vehicleServiceSettings,
  vehicles,
} from "@/db/schema";
import {
  resolveVehicleOperationalStatus,
  type VehicleOperationalStatus,
} from "@/features/fleet/vehicle-actions";
import { fleetAlertSettings } from "@/features/maintenance/settings";
import {
  availableFleet,
  operationalBlocking,
  vehicleCommitmentStatus,
} from "@/features/rentals/availability";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { escapeLikePattern } from "@/lib/validation";

const PAGE_SIZE = 15;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const BADGE_STYLES: Record<VehicleOperationalStatus, { className: string; accent: string }> = {
  ON_RENT: {
    className: "border border-rose-200 bg-rose-50 text-rose-700 font-semibold",
    accent: "border-s-rose-500",
  },
  AVAILABLE: {
    className: "border border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold",
    accent: "border-s-emerald-600",
  },
  RESERVED: {
    className: "border border-amber-200 bg-amber-50 text-amber-800 font-semibold",
    accent: "border-s-amber-500",
  },
  SERVICE_OR_TRANSFER: {
    className: "border border-slate-300 bg-slate-100 text-slate-700 font-semibold",
    accent: "border-s-slate-400",
  },
  INACTIVE: {
    className: "border border-stone-200 bg-stone-100 text-stone-500 font-semibold",
    accent: "border-s-stone-300",
  },
};

function WarningTriangleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
    >
      <path d="M8.6 3.5 2.1 15a1.5 1.5 0 0 0 1.3 2.25h13.2a1.5 1.5 0 0 0 1.3-2.25L11.4 3.5a1.6 1.6 0 0 0-2.8 0Z" />
      <path d="M10 8v3.5M10 14h.01" />
    </svg>
  );
}

function CreateCarIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
    >
      <path d="M4 15l1.5-4.5A2 2 0 0 1 7.4 9h9.2a2 2 0 0 1 1.9 1.5L20 15" />
      <path d="M3 15h18v3a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3Z" />
      <circle cx="7" cy="15" r="1" />
      <circle cx="17" cy="15" r="1" />
    </svg>
  );
}

export default async function FleetPage({
  searchParams,
  params,
}: {
  searchParams: Promise<{
    q?: string;
    branch?: string;
    brand?: string;
    model?: string;
    registration?: string;
    page?: string;
    filter?: string;
  }>;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "fleet", "read");
  const [
    { q = "", branch, brand, model, registration, page = "1", filter = "all" },
    tFleet,
    tNav,
    tCommon,
    tStatus,
  ] = await Promise.all([
    searchParams,
    getTranslations("fleet"),
    getTranslations("nav"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const currentPage = Math.min(100000, Math.max(1, Number.parseInt(page, 10) || 1));
  const today = formatOmanDateTime(new Date()).slice(0, 10);
  const likeTerm = (raw?: string) => {
    const cleaned = (raw ?? "").trim().slice(0, 120);
    return cleaned ? `%${escapeLikePattern(cleaned)}%` : "";
  };
  const trimmedBranch = (branch ?? "").trim().slice(0, 120);
  const branchPattern = likeTerm(trimmedBranch);
  const regPattern = likeTerm(registration);
  const brandPattern = likeTerm(brand);
  const modelPattern = likeTerm(model);
  const qPattern = likeTerm(q);

  const filterWhere =
    filter === "available"
      ? availableFleet
      : filter === "on_rent"
        ? sql`(${vehicleCommitmentStatus}) = 'ACTIVE'`
        : filter === "reserved"
          ? sql`(${vehicleCommitmentStatus}) = 'RESERVED'`
          : filter === "blocked"
            ? and(
                eq(vehicles.isActive, true),
                sql`(${vehicleCommitmentStatus}) is null`,
                operationalBlocking,
              )
            : filter === "inactive"
              ? eq(vehicles.isActive, false)
              : filter === "unavailable"
                ? not(availableFleet)
                : filter === "mulkiya_expired"
                  ? lt(vehicleRegistrations.mulkiyaExpiryDate, today)
                  : filter === "insurance_expired"
                    ? lt(vehicleInsurance.validUntil, today)
                    : undefined;

  const branchWhere = trimmedBranch
    ? UUID_RE.test(trimmedBranch)
      ? eq(vehicles.branchId, trimmedBranch)
      : or(ilike(branches.name, branchPattern), ilike(branches.code, branchPattern))
    : undefined;

  const baseWhere = and(
    actor.role === "SUPER_ADMIN"
      ? undefined
      : actor.branchIds.length
        ? inArray(vehicles.branchId, actor.branchIds)
        : sql`false`,
    branchWhere,
    regPattern ? ilike(vehicles.registrationNumber, regPattern) : undefined,
    brandPattern ? ilike(vehicleBrands.name, brandPattern) : undefined,
    modelPattern ? ilike(vehicleModels.name, modelPattern) : undefined,
    qPattern
      ? or(
          ilike(vehicles.registrationNumber, qPattern),
          ilike(vehicles.vehicleNumber, qPattern),
          ilike(vehicleBrands.name, qPattern),
          ilike(vehicleModels.name, qPattern),
          ilike(branches.name, qPattern),
        )
      : undefined,
  );

  const where = and(baseWhere, filterWhere);

  const [policy, records, totalRows, pillCountRows, branchOptions, brandOptions, modelOptions] =
    await Promise.all([
      fleetAlertSettings(),
      db
        .select({
          id: vehicles.id,
          number: vehicles.vehicleNumber,
          registration: vehicles.registrationNumber,
          status: vehicles.status,
          isActive: vehicles.isActive,
          branchId: vehicles.branchId,
          branch: branches.name,
          brand: vehicleBrands.name,
          model: vehicleModels.name,
          odometer: vehicles.currentOdometerKm,
          mulkiyaExpiry: vehicleRegistrations.mulkiyaExpiryDate,
          insuranceExpiry: vehicleInsurance.validUntil,
          nextServiceKm: sql<
            number | null
          >`${vehicleServiceSettings.lastEngineServiceKm} + ${vehicleServiceSettings.engineServiceIntervalKm}`,
          rentalStatus: vehicleCommitmentStatus,
          operationallyBlocked: operationalBlocking,
          imageId: vehicleImages.id,
        })
        .from(vehicles)
        .innerJoin(vehicleBrands, eq(vehicles.brandId, vehicleBrands.id))
        .innerJoin(vehicleModels, eq(vehicles.modelId, vehicleModels.id))
        .innerJoin(branches, eq(vehicles.branchId, branches.id))
        .leftJoin(vehicleInsurance, eq(vehicleInsurance.vehicleId, vehicles.id))
        .leftJoin(vehicleRegistrations, eq(vehicleRegistrations.vehicleId, vehicles.id))
        .leftJoin(vehicleServiceSettings, eq(vehicleServiceSettings.vehicleId, vehicles.id))
        .leftJoin(
          vehicleImages,
          and(eq(vehicleImages.vehicleId, vehicles.id), eq(vehicleImages.isPrimary, true)),
        )
        .where(where)
        .orderBy(desc(vehicles.createdAt))
        .limit(PAGE_SIZE)
        .offset((currentPage - 1) * PAGE_SIZE),
      db
        .select({ count: count() })
        .from(vehicles)
        .innerJoin(vehicleBrands, eq(vehicles.brandId, vehicleBrands.id))
        .innerJoin(vehicleModels, eq(vehicles.modelId, vehicleModels.id))
        .innerJoin(branches, eq(vehicles.branchId, branches.id))
        .leftJoin(vehicleInsurance, eq(vehicleInsurance.vehicleId, vehicles.id))
        .leftJoin(vehicleRegistrations, eq(vehicleRegistrations.vehicleId, vehicles.id))
        .leftJoin(vehicleServiceSettings, eq(vehicleServiceSettings.vehicleId, vehicles.id))
        .where(where),
      db
        .select({
          all: count(),
          available: sql<number>`count(*) filter (where ${availableFleet})::int`,
          on_rent: sql<number>`count(*) filter (where (${vehicleCommitmentStatus}) = 'ACTIVE')::int`,
          reserved: sql<number>`count(*) filter (where (${vehicleCommitmentStatus}) = 'RESERVED')::int`,
          blocked: sql<number>`count(*) filter (where ${vehicles.isActive} = true and (${vehicleCommitmentStatus}) is null and ${operationalBlocking})::int`,
          inactive: sql<number>`count(*) filter (where ${vehicles.isActive} = false)::int`,
          mulkiya_expired: sql<number>`count(*) filter (where ${vehicleRegistrations.mulkiyaExpiryDate} < ${today})::int`,
          insurance_expired: sql<number>`count(*) filter (where ${vehicleInsurance.validUntil} < ${today})::int`,
        })
        .from(vehicles)
        .innerJoin(vehicleBrands, eq(vehicles.brandId, vehicleBrands.id))
        .innerJoin(vehicleModels, eq(vehicles.modelId, vehicleModels.id))
        .innerJoin(branches, eq(vehicles.branchId, branches.id))
        .leftJoin(vehicleInsurance, eq(vehicleInsurance.vehicleId, vehicles.id))
        .leftJoin(vehicleRegistrations, eq(vehicleRegistrations.vehicleId, vehicles.id))
        .where(baseWhere),
      db
        .select({ id: branches.id, name: branches.name, code: branches.code })
        .from(branches)
        .where(
          and(
            eq(branches.isActive, true),
            actor.role === "SUPER_ADMIN"
              ? undefined
              : actor.branchIds.length
                ? inArray(branches.id, actor.branchIds)
                : sql`false`,
          ),
        )
        .orderBy(asc(branches.name)),
      db
        .select({ id: vehicleBrands.id, name: vehicleBrands.name })
        .from(vehicleBrands)
        .where(eq(vehicleBrands.isActive, true))
        .orderBy(asc(vehicleBrands.name)),
      db
        .select({
          id: vehicleModels.id,
          brandId: vehicleModels.brandId,
          name: vehicleModels.name,
        })
        .from(vehicleModels)
        .where(eq(vehicleModels.isActive, true))
        .orderBy(asc(vehicleModels.name)),
    ]);

  const filterCounts: FleetFilterCounts = {
    all: Number(pillCountRows[0]?.all ?? 0),
    available: Number(pillCountRows[0]?.available ?? 0),
    on_rent: Number(pillCountRows[0]?.on_rent ?? 0),
    reserved: Number(pillCountRows[0]?.reserved ?? 0),
    blocked: Number(pillCountRows[0]?.blocked ?? 0),
    inactive: Number(pillCountRows[0]?.inactive ?? 0),
    mulkiya_expired: Number(pillCountRows[0]?.mulkiya_expired ?? 0),
    insurance_expired: Number(pillCountRows[0]?.insurance_expired ?? 0),
  };

  const vehicleIds = records.map((v) => v.id);
  const commitmentRows =
    vehicleIds.length && can(actor, "rentals", "read")
      ? await db
          .select({
            vehicleId: rentals.vehicleId,
            rentalId: rentals.id,
            agreementNumber: rentals.agreementNumber,
            status: rentals.status,
            customerName: customers.name,
          })
          .from(rentals)
          .innerJoin(customers, eq(customers.id, rentals.customerId))
          .where(
            and(
              inArray(rentals.vehicleId, vehicleIds),
              inArray(rentals.status, ["ACTIVE", "RESERVED"]),
            ),
          )
          .orderBy(
            sql`case when ${rentals.status} = 'ACTIVE' then 0 else 1 end`,
            asc(rentals.startsAt),
          )
      : [];

  const activeByVehicle = new Map<
    string,
    { rentalId: string; agreementNumber: string; customerName: string }
  >();
  for (const row of commitmentRows) {
    if (!activeByVehicle.has(row.vehicleId)) {
      activeByVehicle.set(row.vehicleId, {
        rentalId: row.rentalId,
        agreementNumber: row.agreementNumber,
        customerName: row.customerName,
      });
    }
  }

  const total = totalRows[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (branch) p.set("branch", branch);
    if (brand) p.set("brand", brand);
    if (model) p.set("model", model);
    if (registration) p.set("registration", registration);
    if (filter !== "all") p.set("filter", filter);
    p.set("page", String(nextPage));
    return `/${locale}/fleet?${p.toString()}`;
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tFleet("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tFleet("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tFleet("subtitle")}</p>
          <div className="mt-2.5 flex flex-wrap gap-3 text-xs font-medium text-[#64748B]">
            <Link
              href={`/${locale}/service` as never}
              className="transition-colors hover:text-[#8A6830] hover:underline"
            >
              {tNav("service")}
            </Link>
            <span aria-hidden="true" className="text-[#CBD5E1]">
              ·
            </span>
            <Link
              href={`/${locale}/near-to-service` as never}
              className="transition-colors hover:text-[#8A6830] hover:underline"
            >
              {tNav("nearToService")}
            </Link>
            <span aria-hidden="true" className="text-[#CBD5E1]">
              ·
            </span>
            <Link
              href={`/${locale}/expiry` as never}
              className="transition-colors hover:text-[#8A6830] hover:underline"
            >
              {tNav("expiry")}
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:shrink-0 sm:items-center">
          <Link
            href={`/${locale}/fleet/master`}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#1E293B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-sm"
          >
            {tFleet("vehicleMaster")}
          </Link>
          {can(actor, "fleet", "create") && (
            <Link
              href={`/${locale}/fleet/new`}
              data-keep-light-text
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:text-sm"
            >
              <CreateCarIcon />
              <span className="whitespace-nowrap">+ {tFleet("createVehicle")}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Live Status Filter Pills */}
      <FleetStatusPills counts={filterCounts} />

      {/* Unified Vehicles Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <FleetControls
          total={total}
          branches={branchOptions}
          brands={brandOptions}
          models={modelOptions}
        />

        {/* Mobile & Tablet Vehicle Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {records.map((vehicle) => {
            const operationalStatus = resolveVehicleOperationalStatus({
              rentalStatus: vehicle.rentalStatus,
              status: vehicle.status,
              isActive: vehicle.isActive,
              operationallyBlocked: Boolean(vehicle.operationallyBlocked),
            });
            const badge = BADGE_STYLES[operationalStatus];
            const mulkiyaExpired = Boolean(vehicle.mulkiyaExpiry && vehicle.mulkiyaExpiry < today);
            const insuranceExpired = Boolean(
              vehicle.insuranceExpiry && vehicle.insuranceExpiry < today,
            );
            const serviceState =
              vehicle.nextServiceKm === null
                ? "NORMAL"
                : vehicle.nextServiceKm <= vehicle.odometer
                  ? "OVERDUE"
                  : vehicle.nextServiceKm - vehicle.odometer <= policy.nearServiceKm
                    ? "NEAR"
                    : "NORMAL";
            const commitment = activeByVehicle.get(vehicle.id);

            return (
              <article
                key={vehicle.id}
                className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${badge.accent} bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <VehicleActionModalTrigger
                      locale={locale}
                      vehicle={{
                        id: vehicle.id,
                        number: vehicle.number,
                        registration: vehicle.registration,
                        brand: vehicle.brand,
                        model: vehicle.model,
                        branch: vehicle.branch,
                        odometer: vehicle.odometer,
                        operationalStatus,
                        imageId: vehicle.imageId,
                        activeRentalId: commitment?.rentalId ?? null,
                        activeAgreementNumber: commitment?.agreementNumber ?? null,
                        activeCustomerName: commitment?.customerName ?? null,
                      }}
                      permissions={{
                        canCreateRental: can(actor, "rentals", "create", vehicle.branchId),
                        canUpdateRental: can(actor, "rentals", "update", vehicle.branchId),
                        canApproveRental: can(actor, "rentals", "approve", vehicle.branchId),
                        canReadFinance: can(actor, "finance", "read", vehicle.branchId),
                        canCreateFinance: can(actor, "finance", "create", vehicle.branchId),
                        canManageService: can(actor, "fleet", "read", vehicle.branchId),
                      }}
                    />
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] ${badge.className}`}
                  >
                    {translateStatus(tStatus, operationalStatus)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tFleet("plateCol")}
                    </p>
                    <p className="mt-0.5 truncate font-mono font-bold text-[#0F172A]">
                      {vehicle.registration}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tCommon("branch")}
                    </p>
                    <p className="mt-0.5 truncate font-medium text-[#0F172A]">{vehicle.branch}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tFleet("odometerCol")}
                    </p>
                    <p className="mt-0.5 font-semibold tabular-nums text-[#0F172A]">
                      {vehicle.odometer.toLocaleString()} {tCommon("km")}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tFleet("nextServiceCol")}
                    </p>
                    <p
                      className={`mt-0.5 inline-flex items-center gap-1 tabular-nums ${
                        serviceState === "OVERDUE"
                          ? "font-semibold text-red-700"
                          : serviceState === "NEAR"
                            ? "font-semibold text-amber-700"
                            : "text-[#334155]"
                      }`}
                    >
                      {serviceState === "OVERDUE" && <WarningTriangleIcon />}
                      <span>
                        {vehicle.nextServiceKm
                          ? `${vehicle.nextServiceKm.toLocaleString()} · ${translateStatus(tStatus, serviceState)}`
                          : "—"}
                      </span>
                    </p>
                  </div>
                  <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--edge)] pt-2 text-[11px] tabular-nums">
                    <span
                      className={mulkiyaExpired ? "font-semibold text-red-700" : "text-[#475569]"}
                    >
                      <span className="font-semibold text-[#64748B]">M:</span>{" "}
                      {vehicle.mulkiyaExpiry ?? "—"}
                    </span>
                    <span
                      className={insuranceExpired ? "font-semibold text-red-700" : "text-[#475569]"}
                    >
                      <span className="font-semibold text-[#64748B]">I:</span>{" "}
                      {vehicle.insuranceExpiry ?? "—"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end border-t border-[var(--edge)] pt-2.5">
                  <VehicleActions
                    id={vehicle.id}
                    name={`${vehicle.brand} ${vehicle.model}`}
                    registration={vehicle.registration}
                    active={vehicle.isActive}
                    canUpdate={can(actor, "fleet", "update", vehicle.branchId)}
                    canDelete={can(actor, "fleet", "delete", vehicle.branchId)}
                  />
                </div>
              </article>
            );
          })}
          {!records.length && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tFleet("noVehicles")}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th scope="col" className="px-5 py-3 text-start">
                  {tFleet("vehicleCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tFleet("plateCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tCommon("branch")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tCommon("status")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tFleet("odometerCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tFleet("complianceCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tFleet("nextServiceCol")}
                </th>
                <th scope="col" className="px-5 py-3 text-end">
                  {tFleet("actionsCol")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {records.map((vehicle) => {
                const operationalStatus = resolveVehicleOperationalStatus({
                  rentalStatus: vehicle.rentalStatus,
                  status: vehicle.status,
                  isActive: vehicle.isActive,
                  operationallyBlocked: Boolean(vehicle.operationallyBlocked),
                });
                const badge = BADGE_STYLES[operationalStatus];
                const mulkiyaExpired = Boolean(
                  vehicle.mulkiyaExpiry && vehicle.mulkiyaExpiry < today,
                );
                const insuranceExpired = Boolean(
                  vehicle.insuranceExpiry && vehicle.insuranceExpiry < today,
                );
                const serviceState =
                  vehicle.nextServiceKm === null
                    ? "NORMAL"
                    : vehicle.nextServiceKm <= vehicle.odometer
                      ? "OVERDUE"
                      : vehicle.nextServiceKm - vehicle.odometer <= policy.nearServiceKm
                        ? "NEAR"
                        : "NORMAL";
                const commitment = activeByVehicle.get(vehicle.id);

                return (
                  <tr
                    key={vehicle.id}
                    className="align-middle transition-colors hover:bg-[#FAF8F4]"
                  >
                    <td className="px-5 py-3.5">
                      <VehicleActionModalTrigger
                        locale={locale}
                        vehicle={{
                          id: vehicle.id,
                          number: vehicle.number,
                          registration: vehicle.registration,
                          brand: vehicle.brand,
                          model: vehicle.model,
                          branch: vehicle.branch,
                          odometer: vehicle.odometer,
                          operationalStatus,
                          imageId: vehicle.imageId,
                          activeRentalId: commitment?.rentalId ?? null,
                          activeAgreementNumber: commitment?.agreementNumber ?? null,
                          activeCustomerName: commitment?.customerName ?? null,
                        }}
                        permissions={{
                          canCreateRental: can(actor, "rentals", "create", vehicle.branchId),
                          canUpdateRental: can(actor, "rentals", "update", vehicle.branchId),
                          canApproveRental: can(actor, "rentals", "approve", vehicle.branchId),
                          canReadFinance: can(actor, "finance", "read", vehicle.branchId),
                          canCreateFinance: can(actor, "finance", "create", vehicle.branchId),
                          canManageService: can(actor, "fleet", "read", vehicle.branchId),
                        }}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs font-bold text-[#0F172A]">
                      {vehicle.registration}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs font-medium text-[#334155]">
                      {vehicle.branch}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] ${badge.className}`}
                      >
                        {translateStatus(tStatus, operationalStatus)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs font-bold tabular-nums text-[#0F172A]">
                      {vehicle.odometer.toLocaleString()} {tCommon("km")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums">
                      <p
                        className={mulkiyaExpired ? "font-semibold text-red-700" : "text-[#334155]"}
                      >
                        <span className="font-medium text-[#94A3B8]">M:</span>{" "}
                        {vehicle.mulkiyaExpiry ?? "—"}
                      </p>
                      <p
                        className={
                          insuranceExpired ? "font-semibold text-red-700" : "text-[#334155]"
                        }
                      >
                        <span className="font-medium text-[#94A3B8]">I:</span>{" "}
                        {vehicle.insuranceExpiry ?? "—"}
                      </p>
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-3.5 text-xs tabular-nums ${
                        serviceState === "OVERDUE"
                          ? "font-semibold text-red-700"
                          : serviceState === "NEAR"
                            ? "font-semibold text-amber-700"
                            : "text-[#334155]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {serviceState === "OVERDUE" && <WarningTriangleIcon />}
                        <span>
                          {vehicle.nextServiceKm
                            ? `${vehicle.nextServiceKm.toLocaleString()} · ${translateStatus(tStatus, serviceState)}`
                            : "—"}
                        </span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      <VehicleActions
                        id={vehicle.id}
                        name={`${vehicle.brand} ${vehicle.model}`}
                        registration={vehicle.registration}
                        active={vehicle.isActive}
                        canUpdate={can(actor, "fleet", "update", vehicle.branchId)}
                        canDelete={can(actor, "fleet", "delete", vehicle.branchId)}
                      />
                    </td>
                  </tr>
                );
              })}
              {!records.length && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-[var(--muted)]">
                    {tFleet("noVehicles")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {total > PAGE_SIZE && (
          <nav
            aria-label={tFleet("title")}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm"
          >
            <span className="text-[var(--muted)]">
              {tCommon("pageOf", { page: currentPage, total: totalPages })}
            </span>
            <div className="flex items-center gap-2">
              {currentPage > 1 && (
                <Link
                  href={pageHref(currentPage - 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3 font-medium text-[#1E293B] transition-colors hover:border-[#C89B4B]"
                >
                  {tCommon("previous")}
                </Link>
              )}
              {currentPage < totalPages && (
                <Link
                  href={pageHref(currentPage + 1) as never}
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

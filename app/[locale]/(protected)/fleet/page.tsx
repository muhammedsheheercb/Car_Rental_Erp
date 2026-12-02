import { and, asc, count, desc, eq, ilike, inArray, lt, not, or, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { FleetControls } from "@/components/fleet-controls";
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

const ROW_STYLES: Record<VehicleOperationalStatus, string> = {
  ON_RENT: "bg-red-50/70 text-[#161513] hover:bg-red-50",
  AVAILABLE: "bg-white text-[#161513] hover:bg-[#FAF8F4]",
  RESERVED: "bg-amber-50/60 text-[#161513] hover:bg-amber-50",
  SERVICE_OR_TRANSFER: "bg-stone-100/70 text-[#44403C] hover:bg-stone-100",
  INACTIVE: "bg-[#F4F1EA]/80 text-[var(--muted)] hover:bg-[#EFECE4]",
};

const BADGE_STYLES: Record<VehicleOperationalStatus, { label: string; className: string }> = {
  ON_RENT: {
    label: "ON RENT",
    className: "border border-red-200 bg-red-50 text-red-700 font-medium",
  },
  AVAILABLE: {
    label: "AVAILABLE",
    className: "border border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold",
  },
  RESERVED: {
    label: "RESERVED",
    className: "border border-amber-200 bg-amber-50 text-amber-800 font-medium",
  },
  SERVICE_OR_TRANSFER: {
    label: "SERVICE / TRANSFER",
    className: "border border-stone-300 bg-stone-100 text-stone-700 font-medium",
  },
  INACTIVE: {
    label: "INACTIVE",
    className: "border border-stone-200 bg-stone-100 text-stone-500",
  },
};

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

  const where = and(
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
    filterWhere,
  );

  const [policy, records, totalRows, branchOptions, brandOptions, modelOptions] = await Promise.all(
    [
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
    ],
  );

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
    <>
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-[var(--accent)]">{tFleet("eyebrow")}</p>
          <h1 className="mt-2 text-3xl font-semibold">{tFleet("title")}</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{tFleet("subtitle")}</p>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <Link href={`/${locale}/service` as never} className="hover:text-[var(--accent)]">
              {tNav("service")}
            </Link>
            <Link
              href={`/${locale}/near-to-service` as never}
              className="hover:text-[var(--accent)]"
            >
              {tNav("nearToService")}
            </Link>
            <Link href={`/${locale}/expiry` as never} className="hover:text-[var(--accent)]">
              {tNav("expiry")}
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Link
            href={`/${locale}/fleet/master`}
            className="min-h-11 rounded-lg border border-[var(--edge)] px-3 py-3 text-center text-sm sm:px-4"
          >
            {tFleet("vehicleMaster")}
          </Link>
          {can(actor, "fleet", "create") && (
            <Link
              href={`/${locale}/fleet/new`}
              className="min-h-11 rounded-lg bg-[var(--accent)] px-3 py-3 text-center text-sm font-semibold text-black sm:px-4"
            >
              {tFleet("createVehicle")}
            </Link>
          )}
        </div>
      </div>

      <FleetControls
        total={total}
        branches={branchOptions}
        brands={brandOptions}
        models={modelOptions}
      />

      <div className="mt-4 max-w-full overflow-x-auto rounded-2xl border border-[var(--edge)] [overscroll-behavior-inline:contain]">
        <table className="w-full min-w-[78rem] table-fixed text-start text-sm">
          <colgroup>
            <col className="w-[4rem]" />
            <col className="w-[18rem]" />
            <col className="w-[10rem]" />
            <col className="w-[10rem]" />
            <col className="w-[7.5rem]" />
            <col className="w-[8rem]" />
            <col className="w-[8rem]" />
            <col className="w-[9.5rem]" />
            <col className="w-[14rem]" />
          </colgroup>
          <thead className="bg-[var(--raised)] text-[var(--muted)]">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wide"
              >
                {tFleet("siNo")}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wide"
              >
                {tFleet("vehicleBranch")}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-center text-xs font-medium uppercase tracking-wide"
              >
                {tCommon("registration")}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-center text-xs font-medium uppercase tracking-wide"
              >
                {tCommon("status")}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-end text-xs font-medium uppercase tracking-wide"
              >
                {tCommon("km")}
              </th>
              <th scope="col" className="px-4 py-3 text-xs font-medium uppercase tracking-wide">
                {tFleet("mulkiya")}
              </th>
              <th scope="col" className="px-4 py-3 text-xs font-medium uppercase tracking-wide">
                {tFleet("insurance")}
              </th>
              <th scope="col" className="px-4 py-3 text-xs font-medium uppercase tracking-wide">
                {tFleet("nextServiceKm")}
              </th>
              <th
                scope="col"
                className="px-2 py-3 text-center text-xs font-medium uppercase tracking-wide"
              >
                {tFleet("manage")}
              </th>
            </tr>
          </thead>
          <tbody>
            {records.map((vehicle, index) => {
              const operationalStatus = resolveVehicleOperationalStatus({
                rentalStatus: vehicle.rentalStatus,
                status: vehicle.status,
                isActive: vehicle.isActive,
                operationallyBlocked: Boolean(vehicle.operationallyBlocked),
              });
              const badge = BADGE_STYLES[operationalStatus];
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
                  className={`border-t border-[var(--edge)] align-middle transition-colors ${ROW_STYLES[operationalStatus]}`}
                >
                  <td className="px-4 py-3 text-[var(--muted)]">
                    {(currentPage - 1) * PAGE_SIZE + index + 1}
                  </td>
                  <td className="px-4 py-3 align-middle">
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
                  <td className="break-words px-4 py-3 text-center font-mono text-xs align-middle">
                    {vehicle.registration}
                  </td>
                  <td className="px-4 py-3 text-center align-middle">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs ${badge.className}`}
                    >
                      {translateStatus(tStatus, operationalStatus)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-end font-mono">
                    {vehicle.odometer.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs">{vehicle.mulkiyaExpiry ?? "—"}</td>
                  <td className="px-4 py-3 text-xs">{vehicle.insuranceExpiry ?? "—"}</td>
                  <td
                    className={`px-4 py-3 text-xs ${
                      serviceState === "OVERDUE"
                        ? "font-semibold text-red-200"
                        : serviceState === "NEAR"
                          ? "font-medium text-amber-100"
                          : "text-[var(--muted)]"
                    }`}
                  >
                    {vehicle.nextServiceKm
                      ? `${vehicle.nextServiceKm.toLocaleString()} · ${translateStatus(tStatus, serviceState)}`
                      : "—"}
                  </td>
                  <td className="px-2 py-2 align-middle">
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
          </tbody>
        </table>
        {!records.length && <p className="p-8 text-[var(--muted)]">{tFleet("noVehicles")}</p>}
      </div>

      {total > PAGE_SIZE && (
        <nav
          aria-label={tFleet("title")}
          className="mt-4 flex items-center justify-end gap-3 text-sm"
        >
          {currentPage > 1 && (
            <Link
              href={pageHref(currentPage - 1) as never}
              className="min-h-10 content-center rounded-lg border border-[var(--edge)] px-3"
            >
              {tCommon("previous")}
            </Link>
          )}
          <span className="px-2 text-[var(--muted)]">
            {tCommon("pageOf", { page: currentPage, total: totalPages })}
          </span>
          {currentPage < totalPages && (
            <Link
              href={pageHref(currentPage + 1) as never}
              className="min-h-10 content-center rounded-lg border border-[var(--edge)] px-3"
            >
              {tCommon("next")}
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

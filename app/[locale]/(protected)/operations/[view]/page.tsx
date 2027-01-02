import { and, asc, eq, gte, ilike, inArray, lt, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { OperationsBoard, type OperationsRow } from "@/components/operations-board";
import { OperationsLinks, operationViews } from "@/components/operations-links";
import { db } from "@/db/client";
import {
  branches,
  customers,
  rentals,
  users,
  vehicleBrands,
  vehicleModels,
  vehicles,
} from "@/db/schema";
import { availableFleet } from "@/features/rentals/availability";
import { omanDayBounds } from "@/features/rentals/operations-time";
import { requirePagePermission } from "@/lib/auth";
import { escapeLikePattern } from "@/lib/validation";

const likeTerm = (raw?: string) => {
  const cleaned = (raw ?? "").trim().slice(0, 120);
  return cleaned ? `%${escapeLikePattern(cleaned)}%` : "";
};

export default async function OperationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; view: string }>;
  searchParams: Promise<{
    registration?: string;
    branch?: string;
    user?: string;
    brand?: string;
    model?: string;
  }>;
}) {
  const { locale, view } = await params;
  if (!Object.hasOwn(operationViews, view)) notFound();
  const tOps = await getTranslations("operations");
  const title = tOps(view as keyof typeof operationViews);
  const actor = await requirePagePermission(
    locale,
    view === "available" ? "fleet" : "rentals",
    "read",
  );
  const filters = await searchParams;
  const now = new Date();
  const { start, end } = omanDayBounds(now);
  const regTerm = likeTerm(filters.registration);
  const branchTerm = likeTerm(filters.branch);
  const brandTerm = likeTerm(filters.brand);
  const modelTerm = likeTerm(filters.model);
  const userTerm = likeTerm(filters.user);
  const shared = [
    regTerm ? ilike(vehicles.registrationNumber, regTerm) : undefined,
    branchTerm ? ilike(branches.name, branchTerm) : undefined,
    brandTerm ? ilike(vehicleBrands.name, brandTerm) : undefined,
    modelTerm ? ilike(vehicleModels.name, modelTerm) : undefined,
  ];
  let rows: OperationsRow[];
  if (view === "available") {
    rows = await db
      .select({
        id: vehicles.id,
        vehicle: vehicles.vehicleNumber,
        registration: vehicles.registrationNumber,
        branch: branches.name,
        brand: vehicleBrands.name,
        model: vehicleModels.name,
      })
      .from(vehicles)
      .innerJoin(branches, eq(branches.id, vehicles.branchId))
      .innerJoin(vehicleBrands, eq(vehicleBrands.id, vehicles.brandId))
      .innerJoin(vehicleModels, eq(vehicleModels.id, vehicles.modelId))
      .where(
        and(
          availableFleet,
          actor.role === "SUPER_ADMIN"
            ? undefined
            : actor.branchIds.length
              ? inArray(vehicles.branchId, actor.branchIds)
              : sql`false`,
          ...shared,
        ),
      )
      .orderBy(asc(vehicles.vehicleNumber));
  } else {
    const records = await db
      .select({
        id: rentals.id,
        vehicle: vehicles.vehicleNumber,
        registration: vehicles.registrationNumber,
        customer: customers.name,
        mobile: customers.mobile,
        startsAt: rentals.startsAt,
        expectedReturnAt: rentals.expectedReturnAt,
        branch: branches.name,
        user: users.displayName,
        status: rentals.status,
      })
      .from(rentals)
      .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
      .innerJoin(customers, eq(customers.id, rentals.customerId))
      .innerJoin(branches, eq(branches.id, rentals.branchId))
      .innerJoin(users, eq(users.id, rentals.createdBy))
      .innerJoin(vehicleBrands, eq(vehicleBrands.id, vehicles.brandId))
      .innerJoin(vehicleModels, eq(vehicleModels.id, vehicles.modelId))
      .where(
        and(
          actor.role === "SUPER_ADMIN"
            ? undefined
            : actor.branchIds.length
              ? inArray(rentals.branchId, actor.branchIds)
              : sql`false`,
          ...shared,
          userTerm ? ilike(users.displayName, userTerm) : undefined,
          eq(rentals.status, view === "today-reserve" ? "RESERVED" : "ACTIVE"),
          view === "today-reserve"
            ? and(gte(rentals.startsAt, start), lt(rentals.startsAt, end))
            : undefined,
          view === "today-arrival"
            ? and(gte(rentals.expectedReturnAt, start), lt(rentals.expectedReturnAt, end))
            : undefined,
          view === "late-car" ? lt(rentals.expectedReturnAt, now) : undefined,
        ),
      )
      .orderBy(asc(view === "today-reserve" ? rentals.startsAt : rentals.expectedReturnAt));
    rows = records.map((record) => ({
      ...record,
      startsAt: record.startsAt.toISOString(),
      expectedReturnAt: record.expectedReturnAt.toISOString(),
    }));
  }
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
          {tOps("refreshNote")}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
          {title}
        </h1>
      </div>
      <OperationsLinks locale={locale} />
      <OperationsBoard view={view} rows={rows} initialNow={now.toISOString()} />
    </div>
  );
}

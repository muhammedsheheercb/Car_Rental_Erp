import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ServiceControls } from "@/components/service-controls";
import {
  ServiceHistoryDrawer,
  type ServiceHistoryEntry,
} from "@/components/service-history-drawer";
import { ServiceNewDrawer } from "@/components/service-new-drawer";
import { db } from "@/db/client";
import {
  branches,
  customers,
  rentals,
  serviceHistory,
  userBranches,
  users,
  vehicleBrands,
  vehicleServices,
  vehicles,
} from "@/db/schema";
import { omrInput } from "@/features/invoices/calculations";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { formatOMR } from "@/features/rentals/calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";

const PAGE_SIZE = 15;

function statusBadgeStyle(status: string): { pill: string; accent: string } {
  switch (status) {
    case "COMPLETED":
      return {
        pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
        accent: "border-s-emerald-600",
      };
    case "IN_PROGRESS":
      return {
        pill: "border-amber-200 bg-amber-50 text-amber-800",
        accent: "border-s-amber-500",
      };
    case "SCHEDULED":
      return {
        pill: "border-sky-200 bg-sky-50 text-sky-800",
        accent: "border-s-sky-500",
      };
    default:
      return {
        pill: "border-red-200 bg-red-50 text-red-700",
        accent: "border-s-red-500",
      };
  }
}

function classifyHistoryCategory(action: string, snapshot: Record<string, unknown>) {
  const lower = action.toLowerCase();
  const remarks = String(snapshot.remarks ?? "").toLowerCase();
  if (lower.includes("expense") || snapshot.costBaisa !== undefined || remarks.includes("invoice"))
    return "expense" as const;
  if (
    lower.includes("odometer") ||
    snapshot.serviceOdometerKm !== undefined ||
    snapshot.kmReading !== undefined
  )
    return "odometer" as const;
  if (
    remarks.includes("workshop") ||
    remarks.includes("bay") ||
    remarks.includes("inspection") ||
    remarks.includes("oil")
  )
    return "workshop" as const;
  return "status" as const;
}

function formatDisplayDate(d: Date): string {
  const raw = formatOmanDateTime(d);
  const [datePart, timePart] = raw.split("T");
  const [y, m, day] = (datePart ?? "").split("-");
  if (!y || !m || !day) return raw;
  return `${day}/${m}/${y}, ${timePart ?? ""}`;
}

export default async function ServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    status?: string;
    branch?: string;
    page?: string;
    serviceBy?: string;
    vehicleId?: string;
  }>;
}) {
  const { locale } = await params;
  const [actor, query, tService, tNav, tCommon, tStatus] = await Promise.all([
    requirePagePermission(locale, "fleet", "read"),
    searchParams,
    getTranslations("service"),
    getTranslations("nav"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const q = (query.q ?? "").trim().slice(0, 120);
  const statusFilter = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(
    query.status ?? "",
  )
    ? (query.status as string)
    : "";
  const branchFilter =
    query.branch && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(query.branch)
      ? query.branch
      : "";
  const initialVehicleId =
    query.vehicleId && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(query.vehicleId)
      ? query.vehicleId
      : "";

  const [fleet, staff, bookings, records] = await Promise.all([
    db
      .select({ v: vehicles, brand: vehicleBrands.name, branch: branches.name })
      .from(vehicles)
      .innerJoin(vehicleBrands, eq(vehicleBrands.id, vehicles.brandId))
      .innerJoin(branches, eq(branches.id, vehicles.branchId))
      .where(
        and(
          eq(vehicles.isActive, true),
          actor.role === "SUPER_ADMIN"
            ? undefined
            : actor.branchIds.length
              ? inArray(vehicles.branchId, actor.branchIds)
              : sql`false`,
        ),
      ),
    db
      .select({ id: users.id, name: users.displayName, branchId: userBranches.branchId })
      .from(users)
      .leftJoin(userBranches, eq(userBranches.userId, users.id))
      .where(
        and(
          eq(users.isActive, true),
          actor.role === "SUPER_ADMIN"
            ? undefined
            : actor.branchIds.length
              ? or(eq(users.id, actor.id), inArray(userBranches.branchId, actor.branchIds))
              : eq(users.id, actor.id),
        ),
      ),
    db
      .select({ r: rentals, customer: customers.name })
      .from(rentals)
      .innerJoin(customers, eq(customers.id, rentals.customerId))
      .where(
        and(
          inArray(rentals.status, ["ACTIVE", "RETURNED"]),
          actor.role === "SUPER_ADMIN"
            ? undefined
            : actor.branchIds.length
              ? inArray(rentals.branchId, actor.branchIds)
              : sql`false`,
        ),
      )
      .orderBy(desc(rentals.startsAt)),
    db
      .select({ s: vehicleServices, v: vehicles, branch: branches.name, staff: users.displayName })
      .from(vehicleServices)
      .innerJoin(vehicles, eq(vehicles.id, vehicleServices.vehicleId))
      .innerJoin(branches, eq(branches.id, vehicleServices.branchId))
      .leftJoin(users, eq(users.id, vehicleServices.staffId))
      .where(
        actor.role === "SUPER_ADMIN"
          ? undefined
          : actor.branchIds.length
            ? inArray(vehicleServices.branchId, actor.branchIds)
            : sql`false`,
      )
      .orderBy(desc(vehicleServices.createdAt)),
  ]);

  const branchOptions = [
    ...new Map(
      fleet.map(({ v, branch }) => [v.branchId, { id: v.branchId, name: branch }]),
    ).values(),
  ];

  // Live KPI metrics across permitted records
  const totalExpenseBaisa = records.reduce((sum, { s }) => sum + Number(s.costBaisa ?? 0), 0);
  const inProgressCount = records.filter(({ s }) => s.status === "IN_PROGRESS").length;
  const totalRecordsCount = records.length;

  const filtered = records.filter(({ s, v }) => {
    if (statusFilter && s.status !== statusFilter) return false;
    if (branchFilter && (s.branchId ?? v.branchId) !== branchFilter) return false;
    return `${v.vehicleNumber} ${v.registrationNumber} ${s.type} ${s.status} ${String(s.snapshot.customer ?? "")}`
      .toLowerCase()
      .includes(q.toLowerCase());
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * PAGE_SIZE;
  const shown = filtered.slice(offset, offset + PAGE_SIZE);

  const servicePageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (statusFilter) p.set("status", statusFilter);
    if (branchFilter) p.set("branch", branchFilter);
    p.set("page", String(nextPage));
    return `/${locale}/service?${p.toString()}`;
  };

  const historyRows = shown.length
    ? await db
        .select({
          id: serviceHistory.id,
          serviceId: serviceHistory.serviceId,
          action: serviceHistory.action,
          snapshot: serviceHistory.snapshot,
          createdAt: serviceHistory.createdAt,
          actorName: users.displayName,
        })
        .from(serviceHistory)
        .leftJoin(users, eq(users.id, serviceHistory.actorId))
        .where(
          inArray(
            serviceHistory.serviceId,
            shown.map((r) => r.s.id),
          ),
        )
        .orderBy(desc(serviceHistory.createdAt))
    : [];

  const historyByService = new Map<string, ServiceHistoryEntry[]>();
  for (const row of historyRows) {
    const snap = (row.snapshot ?? {}) as Record<string, unknown>;
    const list = historyByService.get(row.serviceId) ?? [];
    list.push({
      id: row.id,
      action: row.action,
      createdAtLabel: formatOmanDateTime(row.createdAt).replace("T", " "),
      actorName: row.actorName ?? String(snap.user ?? "—"),
      summary: translateStatus(tStatus, row.action),
      remarks: String(snap.remarks ?? ""),
      category: classifyHistoryCategory(row.action, snap),
    });
    historyByService.set(row.serviceId, list);
  }

  const now = formatOmanDateTime(new Date());
  const canCreate = can(actor, "fleet", "create");

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tService("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tService("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tService("subtitle")}</p>
        </div>

        {canCreate && (
          <div className="w-full shrink-0 sm:w-auto sm:pt-1">
            <ServiceNewDrawer
              latestServiceKey={`${records.length}:${records[0]?.s.id ?? ""}`}
              formProps={{
                actorId: actor.id,
                now,
                initialServiceBy: query.serviceBy === "CUSTOMER" ? "CUSTOMER" : "COMPANY",
                initialVehicleId,
                vehicles: fleet
                  .filter(({ v }) => can(actor, "fleet", "create", v.branchId))
                  .map(({ v, brand, branch }) => ({
                    id: v.id,
                    name: `${v.vehicleNumber} · ${v.registrationNumber}`,
                    registration: v.registrationNumber,
                    brand,
                    branch,
                    km: v.currentOdometerKm,
                    staff: [
                      ...new Map(
                        staff
                          .filter((s) => s.id === actor.id || s.branchId === v.branchId)
                          .map((s) => [s.id, { id: s.id, name: s.name }]),
                      ).values(),
                    ],
                    bookings: bookings
                      .filter(({ r }) => r.vehicleId === v.id)
                      .map(({ r, customer }) => ({
                        id: r.id,
                        name: `${r.agreementNumber} · ${customer}`,
                        customer,
                        out: formatOmanDateTime(r.startsAt),
                      })),
                  })),
              }}
            />
          </div>
        )}
      </div>

      {/* 3 Compact KPI Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE4EE] bg-[#F4F7FB] px-4 py-3.5">
          <span className="text-xs font-medium text-[#475569]">
            {tService("totalServiceExpense")}
          </span>
          <span className="whitespace-nowrap text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
            {formatOMR(totalExpenseBaisa)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F3DFA8] bg-[#FFFBEB] px-4 py-3.5">
          <span className="text-xs font-medium text-[#92620A]">{tStatus("IN_PROGRESS")}</span>
          <span className="whitespace-nowrap text-base font-bold tabular-nums text-[#92620A] sm:text-lg">
            {inProgressCount}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F5C6CE] bg-[#FFF1F3] px-4 py-3.5">
          <span className="text-xs font-medium text-[#B91C1C]">{tService("totalRecords")}</span>
          <span className="whitespace-nowrap text-base font-bold tabular-nums text-[#B91C1C] sm:text-lg">
            {totalRecordsCount}
          </span>
        </div>
      </div>

      {/* Quick Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/${locale}/service` as never}
          data-keep-light-text={!statusFilter ? "" : undefined}
          className={`inline-flex min-h-9 items-center rounded-full border px-4 text-xs font-semibold transition-colors sm:text-[13px] ${
            !statusFilter
              ? "border-[#9A742E] bg-[#9A742E] text-white shadow-[0_2px_8px_rgba(154,116,46,0.22)]"
              : "border-[var(--edge)] bg-white text-[#334155] hover:border-[#C89B4B]"
          }`}
        >
          {tService("allRecords")}
        </Link>
        <Link
          href={`/${locale}/service?status=IN_PROGRESS` as never}
          data-keep-light-text={statusFilter === "IN_PROGRESS" ? "" : undefined}
          className={`inline-flex min-h-9 items-center rounded-full border px-4 text-xs font-semibold transition-colors sm:text-[13px] ${
            statusFilter === "IN_PROGRESS"
              ? "border-[#9A742E] bg-[#9A742E] text-white shadow-[0_2px_8px_rgba(154,116,46,0.22)]"
              : "border-[var(--edge)] bg-white text-[#334155] hover:border-[#C89B4B]"
          }`}
        >
          {tStatus("IN_PROGRESS")}
        </Link>
        <Link
          href={`/${locale}/near-to-service` as never}
          className="inline-flex min-h-9 items-center rounded-full border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-[13px]"
        >
          {tNav("nearToService")}
        </Link>
        <Link
          href={`/${locale}/expiry` as never}
          className="inline-flex min-h-9 items-center rounded-full border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-[13px]"
        >
          {tNav("expiry")}
        </Link>
      </div>

      {/* Unified Service Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <ServiceControls total={filtered.length} branches={branchOptions} />

        {/* Mobile & Tablet Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {shown.map(({ s, v, branch }) => {
            const style = statusBadgeStyle(s.status);
            const entries = historyByService.get(s.id) ?? [];
            const customerName = String(s.snapshot.customer ?? "").trim();
            const bookingRef = String(s.snapshot.booking ?? "").trim();
            const serviceTypeLabel = translateStatus(tStatus, s.type);
            return (
              <article
                key={s.id}
                className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${style.accent} bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-bold text-[#0F172A]">
                      {v.vehicleNumber}
                    </p>
                    <p className="truncate text-xs text-[#64748B]">
                      {v.registrationNumber} · {branch}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
                  >
                    {translateStatus(tStatus, s.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tService("serviceType")}
                    </p>
                    <p className="mt-0.5 truncate font-semibold text-[#0F172A]">
                      {serviceTypeLabel}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tService("paidByCol")}
                    </p>
                    <p className="mt-0.5 truncate font-medium text-[#0F172A]">
                      {s.serviceBy === "CUSTOMER"
                        ? tService("customerShort")
                        : tService("companyShort")}
                    </p>
                    {(customerName || bookingRef) && (
                      <p className="truncate text-[10.5px] text-[#64748B]">
                        {[customerName, bookingRef].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tService("kmCol")}
                    </p>
                    <p className="mt-0.5 font-semibold tabular-nums text-[#0F172A]">
                      {(s.serviceOdometerKm ?? s.kmReading ?? 0).toLocaleString()} {tCommon("km")}
                    </p>
                    {s.dueOdometerKm && (
                      <p className="text-[10.5px] tabular-nums text-[#64748B]">
                        {tService("dueLabel")}: {s.dueOdometerKm.toLocaleString()} {tCommon("km")}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tService("expenseCol")}
                    </p>
                    <p className="mt-0.5 font-bold tabular-nums text-[#0F172A]">
                      {tCommon("omr")} {omrInput(s.costBaisa)}
                    </p>
                    <p className="truncate text-[10.5px] text-[#64748B]">
                      {s.paymentMode ? translateStatus(tStatus, s.paymentMode) : "—"}
                    </p>
                  </div>
                  <div className="col-span-2 border-t border-[var(--edge)] pt-2 text-[11px] tabular-nums text-[#475569]">
                    <p>
                      <span className="font-medium text-[#64748B]">{tService("outLabel")}:</span>{" "}
                      {s.outAt ? formatDisplayDate(s.outAt) : "—"}
                    </p>
                    {s.completedAt && (
                      <p>
                        <span className="font-medium text-[#64748B]">
                          {tService("completedLabel")}:
                        </span>{" "}
                        {formatDisplayDate(s.completedAt)}
                      </p>
                    )}
                  </div>
                </div>

                {s.note && <p className="text-xs leading-relaxed text-[#475569]">{s.note}</p>}

                <div className="flex items-center justify-end border-t border-[var(--edge)] pt-2.5">
                  <ServiceHistoryDrawer
                    serviceId={s.id}
                    vehicleNumber={v.vehicleNumber}
                    serviceTypeLabel={serviceTypeLabel}
                    entries={entries}
                    canUpdateStatus={can(actor, "fleet", "update", s.branchId ?? v.branchId)}
                    currentKm={Math.max(v.currentOdometerKm, s.kmReading ?? 0)}
                    outAtIso={(s.outAt ?? s.createdAt).toISOString()}
                    status={s.status}
                    now={now}
                  />
                </div>
              </article>
            );
          })}
          {!shown.length && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tService("noServices")}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th scope="col" className="px-5 py-3 text-start">
                  {tService("vehicleBranchCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tService("serviceType")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tService("paidByCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tService("datesOmanCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tService("kmCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tService("expenseCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tCommon("status")}
                </th>
                <th scope="col" className="px-5 py-3 text-end">
                  {tService("historyCol")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {shown.map(({ s, v, branch }) => {
                const style = statusBadgeStyle(s.status);
                const entries = historyByService.get(s.id) ?? [];
                const customerName = String(s.snapshot.customer ?? "").trim();
                const bookingRef = String(s.snapshot.booking ?? "").trim();
                const serviceTypeLabel = translateStatus(tStatus, s.type);
                return (
                  <tr key={s.id} className="align-middle transition-colors hover:bg-[#FAF8F4]">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-bold text-[#0F172A]">
                        {v.vehicleNumber}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {v.registrationNumber} · {branch}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs font-semibold text-[#0F172A]">
                      {serviceTypeLabel}
                    </td>
                    <td className="px-3 py-3.5 text-xs">
                      <p className="font-medium text-[#334155]">
                        {s.serviceBy === "CUSTOMER"
                          ? tService("customerShort")
                          : tService("companyShort")}
                      </p>
                      {(customerName || bookingRef) && (
                        <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-[#64748B]">
                          {[customerName, bookingRef].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums">
                      <p className="text-[#334155]">
                        <span className="font-medium text-[#64748B]">{tService("outLabel")}:</span>{" "}
                        {s.outAt ? formatDisplayDate(s.outAt) : "—"}
                      </p>
                      {s.completedAt && (
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          {tService("completedLabel")}: {formatDisplayDate(s.completedAt)}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums">
                      <p className="font-medium text-[#0F172A]">
                        {(s.serviceOdometerKm ?? s.kmReading ?? 0).toLocaleString()} {tCommon("km")}
                      </p>
                      {s.dueOdometerKm && (
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          {tService("dueLabel")}: {s.dueOdometerKm.toLocaleString()} {tCommon("km")}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs">
                      <p className="font-bold tabular-nums text-[#0F172A]">
                        {tCommon("omr")} {omrInput(s.costBaisa)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {s.paymentMode ? translateStatus(tStatus, s.paymentMode) : "—"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
                      >
                        {translateStatus(tStatus, s.status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      <ServiceHistoryDrawer
                        serviceId={s.id}
                        vehicleNumber={v.vehicleNumber}
                        serviceTypeLabel={serviceTypeLabel}
                        entries={entries}
                        canUpdateStatus={can(actor, "fleet", "update", s.branchId ?? v.branchId)}
                        currentKm={Math.max(v.currentOdometerKm, s.kmReading ?? 0)}
                        outAtIso={(s.outAt ?? s.createdAt).toISOString()}
                        status={s.status}
                        now={now}
                      />
                    </td>
                  </tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-[var(--muted)]">
                    {tService("noServices")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {filtered.length > 0 && (
          <nav
            aria-label={tService("title")}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm"
          >
            <span className="tabular-nums text-[var(--muted)]">
              {tCommon("pageOf", { page: safePage, total: totalPages })}
              <span className="ms-2 text-[11px] opacity-80">
                ({offset + 1}–{Math.min(offset + shown.length, filtered.length)} / {filtered.length}
                )
              </span>
            </span>
            <div className="flex items-center gap-2">
              {safePage > 1 ? (
                <Link
                  href={servicePageHref(safePage - 1) as never}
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
              {safePage < totalPages ? (
                <Link
                  href={servicePageHref(safePage + 1) as never}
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

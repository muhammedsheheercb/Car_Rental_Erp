import { and, asc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { NearServiceControls } from "@/components/near-service-controls";
import { db } from "@/db/client";
import { branches, vehicleServiceSettings, vehicles } from "@/db/schema";
import { serviceDue } from "@/features/maintenance/calculations";
import { fleetAlertSettings } from "@/features/maintenance/settings";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";

const PAGE_SIZE = 15;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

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

export default async function NearServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; branch?: string; status?: string; page?: string }>;
}) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "fleet", "read");
  const [query, tNear, tCommon, tStatus] = await Promise.all([
    searchParams,
    getTranslations("fleet.nearService"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const q = (query.q ?? "").trim().slice(0, 120);
  const branchFilter = query.branch && UUID_RE.test(query.branch) ? query.branch : "";
  const statusFilter = query.status === "overdue" || query.status === "near" ? query.status : "";
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));

  const [policy, rows, branchOptions] = await Promise.all([
    fleetAlertSettings(),
    db
      .select({ v: vehicles, s: vehicleServiceSettings, branch: branches.name })
      .from(vehicles)
      .innerJoin(vehicleServiceSettings, eq(vehicleServiceSettings.vehicleId, vehicles.id))
      .innerJoin(branches, eq(branches.id, vehicles.branchId))
      .where(
        and(
          eq(vehicles.isActive, true),
          actor.role === "SUPER_ADMIN"
            ? undefined
            : actor.branchIds.length
              ? inArray(vehicles.branchId, actor.branchIds)
              : sql`false`,
          branchFilter ? eq(vehicles.branchId, branchFilter) : undefined,
        ),
      ),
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
  ]);

  const allAlerts = rows
    .flatMap(({ v, s, branch }) =>
      [
        {
          type: "Engine",
          ...serviceDue(
            v.currentOdometerKm,
            s.lastEngineServiceKm,
            s.engineServiceIntervalKm,
            policy.nearServiceKm,
          ),
        },
        {
          type: "Gear Oil",
          ...serviceDue(
            v.currentOdometerKm,
            s.lastGearOilChangeKm,
            s.gearOilIntervalKm,
            policy.nearServiceKm,
          ),
        },
      ]
        .filter(
          (a) =>
            a.show &&
            `${v.vehicleNumber} ${v.registrationNumber} ${branch}`
              .toLowerCase()
              .includes(q.toLowerCase()),
        )
        .map((a) => ({ ...a, v, branch })),
    )
    .sort((a, b) => a.remainingKm - b.remainingKm);

  const overdueCount = allAlerts.filter((a) => a.status === "Due / Overdue").length;
  const nearCount = allAlerts.length - overdueCount;

  const alerts = statusFilter
    ? allAlerts.filter((a) =>
        statusFilter === "overdue" ? a.status === "Due / Overdue" : a.status !== "Due / Overdue",
      )
    : allAlerts;

  const total = alerts.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * PAGE_SIZE;
  const shown = alerts.slice(offset, offset + PAGE_SIZE);

  const buildHref = (overrides: { status?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (branchFilter) p.set("branch", branchFilter);
    const nextStatus = overrides.status !== undefined ? overrides.status : statusFilter;
    if (nextStatus) p.set("status", nextStatus);
    if (overrides.page && overrides.page > 1) p.set("page", String(overrides.page));
    return `/${locale}/near-to-service${p.size ? `?${p.toString()}` : ""}`;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tNear("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tNear("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {tNear("subtitle", { km: policy.nearServiceKm.toLocaleString() })}
          </p>
        </div>

        <Link
          href={`/${locale}/service` as never}
          className="inline-flex min-h-10 w-full shrink-0 items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#1E293B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:w-auto sm:text-sm"
        >
          {tNear("serviceRecords")}
        </Link>
      </div>

      {/* 3 Compact KPI Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE4EE] bg-[#F4F7FB] px-4 py-3.5">
          <span className="text-xs font-medium text-[#475569]">{tNear("totalAlerts")}</span>
          <span className="text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
            {allAlerts.length}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F5C6CE] bg-[#FFF1F3] px-4 py-3.5">
          <span className="text-xs font-medium text-[#B91C1C]">{tNear("dueOverdue")}</span>
          <span className="text-base font-bold tabular-nums text-[#B91C1C] sm:text-lg">
            {overdueCount}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F3DFA8] bg-[#FFFBEB] px-4 py-3.5">
          <span className="text-xs font-medium text-[#92620A]">{tNear("nearDue")}</span>
          <span className="text-base font-bold tabular-nums text-[#92620A] sm:text-lg">
            {nearCount}
          </span>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: "", label: tNear("filterAll"), count: allAlerts.length },
          { key: "overdue", label: tNear("dueOverdue"), count: overdueCount },
          { key: "near", label: tNear("nearDue"), count: nearCount },
        ].map((pill) => {
          const active = statusFilter === pill.key;
          return (
            <Link
              key={pill.key || "all"}
              href={buildHref({ status: pill.key, page: 1 }) as never}
              data-keep-light-text={active ? "" : undefined}
              className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                active
                  ? "border-[#9A742E] bg-[#9A742E] text-white shadow-[0_2px_8px_rgba(154,116,46,0.22)]"
                  : "border-[var(--edge)] bg-white text-[#334155] hover:border-[#C89B4B] hover:text-[#0F172A]"
              }`}
            >
              <span>{pill.label}</span>
              <span
                data-keep-light-text={active ? "" : undefined}
                className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none ${
                  active ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]"
                }`}
              >
                {pill.count}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Unified Alerts Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <NearServiceControls total={total} branches={branchOptions} />

        {/* Mobile & Tablet Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {shown.map((a) => {
            const isOverdue = a.status === "Due / Overdue";
            const canLogService = can(actor, "fleet", "create", a.v.branchId);
            return (
              <article
                key={`${a.v.id}-${a.type}`}
                className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${
                  isOverdue ? "border-s-rose-500" : "border-s-amber-500"
                } bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-bold text-[#0F172A]">
                      {a.v.vehicleNumber}
                    </p>
                    <p className="truncate text-xs text-[#64748B]">
                      {a.v.registrationNumber} · {a.branch}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      isOverdue
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {translateStatus(tStatus, a.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tNear("serviceTypeCol")}
                    </p>
                    <p className="mt-0.5 font-semibold text-[#0F172A]">
                      {translateStatus(tStatus, a.type)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tNear("kmRemainingCol")}
                    </p>
                    <p
                      className={`mt-0.5 inline-flex items-center gap-1 font-bold tabular-nums ${
                        isOverdue ? "text-rose-700" : "text-amber-800"
                      }`}
                    >
                      {isOverdue && <WarningTriangleIcon />}
                      <span>
                        {a.remainingKm.toLocaleString()} {tCommon("km")}
                      </span>
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tNear("currentKmCol")}
                    </p>
                    <p className="mt-0.5 font-medium tabular-nums text-[#0F172A]">
                      {a.v.currentOdometerKm.toLocaleString()} {tCommon("km")}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tNear("nextServiceKmCol")}
                    </p>
                    <p className="mt-0.5 font-medium tabular-nums text-[#0F172A]">
                      {a.nextServiceKm.toLocaleString()} {tCommon("km")}
                    </p>
                  </div>
                </div>

                {canLogService && (
                  <div className="flex justify-end border-t border-[var(--edge)] pt-2.5">
                    <Link
                      href={`/${locale}/service?vehicleId=${a.v.id}` as never}
                      className="inline-flex min-h-8 items-center rounded-lg border border-[#D8B467]/70 bg-[#FAF6EC] px-3 text-xs font-semibold text-[#8A6830] transition-colors hover:border-[#C89B4B] hover:bg-[#F3E9D2]"
                    >
                      {tNear("logService")} →
                    </Link>
                  </div>
                )}
              </article>
            );
          })}
          {!shown.length && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tNear("noAlerts")}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th scope="col" className="px-5 py-3 text-start">
                  {tCommon("vehicle")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tCommon("registration")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tNear("serviceTypeCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tCommon("branch")}
                </th>
                <th scope="col" className="px-3 py-3 text-end">
                  {tNear("currentKmCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-end">
                  {tNear("nextServiceKmCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-end">
                  {tNear("kmRemainingCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-center">
                  {tCommon("status")}
                </th>
                <th scope="col" className="px-5 py-3 text-end">
                  {tNear("actionCol")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {shown.map((a) => {
                const isOverdue = a.status === "Due / Overdue";
                const canLogService = can(actor, "fleet", "create", a.v.branchId);
                return (
                  <tr
                    key={`${a.v.id}-${a.type}`}
                    className="align-middle transition-colors hover:bg-[#FAF8F4]"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-[#0F172A]">
                      {a.v.vehicleNumber}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs text-[#475569]">
                      {a.v.registrationNumber}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs font-semibold text-[#0F172A]">
                      {translateStatus(tStatus, a.type)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-[#334155]">
                      {a.branch}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-end text-xs tabular-nums text-[#334155]">
                      {a.v.currentOdometerKm.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-end text-xs tabular-nums text-[#334155]">
                      {a.nextServiceKm.toLocaleString()}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-3.5 text-end text-xs font-bold tabular-nums ${
                        isOverdue ? "text-rose-700" : "text-amber-800"
                      }`}
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        {isOverdue && <WarningTriangleIcon />}
                        <span>{a.remainingKm.toLocaleString()}</span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-center">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          isOverdue
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {translateStatus(tStatus, a.status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-end">
                      {canLogService ? (
                        <Link
                          href={`/${locale}/service?vehicleId=${a.v.id}` as never}
                          className="inline-flex min-h-8 items-center rounded-lg border border-[#D8B467]/70 bg-[#FAF6EC] px-2.5 text-xs font-semibold text-[#8A6830] transition-colors hover:border-[#C89B4B] hover:bg-[#F3E9D2]"
                        >
                          {tNear("logService")}
                        </Link>
                      ) : (
                        <span className="text-xs text-[var(--muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-sm text-[var(--muted)]">
                    {tNear("noAlerts")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Consistent Pagination Footer */}
        {total > 0 && (
          <nav
            aria-label={tNear("title")}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm"
          >
            <span className="tabular-nums text-[var(--muted)]">
              {tCommon("pageOf", { page: safePage, total: totalPages })}
              <span className="ms-2 text-[11px] opacity-80">
                ({offset + 1}–{Math.min(offset + shown.length, total)} / {total})
              </span>
            </span>
            <div className="flex items-center gap-2">
              {safePage > 1 ? (
                <Link
                  href={buildHref({ page: safePage - 1 }) as never}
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
                  href={buildHref({ page: safePage + 1 }) as never}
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

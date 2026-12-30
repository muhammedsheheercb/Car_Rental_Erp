import { and, asc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ExpiryControls } from "@/components/expiry-controls";
import { db } from "@/db/client";
import { branches, vehicleInsurance, vehicleRegistrations, vehicles } from "@/db/schema";
import { expiryStatus } from "@/features/maintenance/calculations";
import { fleetAlertSettings } from "@/features/maintenance/settings";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { isValidIsoDateString } from "@/lib/validation";

const PAGE_SIZE = 15;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const EXPIRY_STATUSES = ["Expired", "Expiring Soon", "Valid", "Not configured"] as const;

function expiryBadgeStyle(status: string): { pill: string; accent: string; text: string } {
  switch (status) {
    case "Expired":
      return {
        pill: "border-rose-200 bg-rose-50 text-rose-700",
        accent: "border-s-rose-500",
        text: "text-rose-700",
      };
    case "Expiring Soon":
      return {
        pill: "border-amber-200 bg-amber-50 text-amber-800",
        accent: "border-s-amber-500",
        text: "text-amber-800",
      };
    case "Valid":
      return {
        pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
        accent: "border-s-emerald-600",
        text: "text-emerald-800",
      };
    default:
      return {
        pill: "border-slate-200 bg-slate-100 text-slate-600",
        accent: "border-s-slate-400",
        text: "text-[#64748B]",
      };
  }
}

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

export default async function ExpiryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    status?: string;
    branch?: string;
    docType?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "fleet", "read");
  const [query, tExpiry, tFleet, tCommon, tStatus] = await Promise.all([
    searchParams,
    getTranslations("fleet.expiry"),
    getTranslations("fleet"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const q = (query.q ?? "").trim().slice(0, 120);
  const status = EXPIRY_STATUSES.includes((query.status ?? "") as (typeof EXPIRY_STATUSES)[number])
    ? (query.status as (typeof EXPIRY_STATUSES)[number])
    : "";
  const branchFilter = query.branch && UUID_RE.test(query.branch) ? query.branch : "";
  const docType = ["all", "mulkiya", "insurance"].includes(query.docType ?? "")
    ? (query.docType as "all" | "mulkiya" | "insurance")
    : "all";
  let from = query.from && isValidIsoDateString(query.from) ? query.from : "";
  let to = query.to && isValidIsoDateString(query.to) ? query.to : "";
  if (from && to && from > to) [from, to] = [to, from];
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));

  const [policy, rows, branchOptions] = await Promise.all([
    fleetAlertSettings(),
    db
      .select({
        v: vehicles,
        branch: branches.name,
        insurance: vehicleInsurance.validUntil,
        mulkiya: vehicleRegistrations.mulkiyaExpiryDate,
      })
      .from(vehicles)
      .innerJoin(branches, eq(branches.id, vehicles.branchId))
      .leftJoin(vehicleInsurance, eq(vehicleInsurance.vehicleId, vehicles.id))
      .leftJoin(vehicleRegistrations, eq(vehicleRegistrations.vehicleId, vehicles.id))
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

  const now = new Date();
  const typesToShow =
    docType === "mulkiya"
      ? (["mulkiya"] as const)
      : docType === "insurance"
        ? (["insurance"] as const)
        : (["mulkiya", "insurance"] as const);

  const baseItems = rows
    .flatMap((r) =>
      typesToShow.map((type) => {
        const expiryDate = r[type];
        return {
          key: `${r.v.id}-${type}`,
          documentLabel: type === "mulkiya" ? "Mulkiya" : "Insurance",
          vehicleNumber: r.v.vehicleNumber,
          registrationNumber: r.v.registrationNumber,
          branch: r.branch,
          expiryDate,
          ...expiryStatus(expiryDate, now, policy.expirySoonDays),
        };
      }),
    )
    .filter((item) => {
      if (from && (!item.expiryDate || item.expiryDate < from)) return false;
      if (to && (!item.expiryDate || item.expiryDate > to)) return false;
      if (
        q &&
        !`${item.vehicleNumber} ${item.registrationNumber} ${item.branch} ${item.documentLabel}`
          .toLowerCase()
          .includes(q.toLowerCase())
      )
        return false;
      return true;
    })
    .sort((a, b) => (a.daysRemaining ?? Infinity) - (b.daysRemaining ?? Infinity));

  const expiredCount = baseItems.filter((i) => i.status === "Expired").length;
  const expiringSoonCount = baseItems.filter((i) => i.status === "Expiring Soon").length;
  const validCount = baseItems.filter((i) => i.status === "Valid").length;
  const notConfiguredCount = baseItems.filter((i) => i.status === "Not configured").length;

  const combined = status ? baseItems.filter((i) => i.status === status) : baseItems;
  const total = combined.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * PAGE_SIZE;
  const shown = combined.slice(offset, offset + PAGE_SIZE);

  const buildHref = (overrides: { status?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const nextStatus = overrides.status !== undefined ? overrides.status : status;
    if (nextStatus) p.set("status", nextStatus);
    if (branchFilter) p.set("branch", branchFilter);
    if (docType !== "all") p.set("docType", docType);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (overrides.page && overrides.page > 1) p.set("page", String(overrides.page));
    return `/${locale}/expiry${p.size ? `?${p.toString()}` : ""}`;
  };

  const statusPills = [
    { key: "", label: tExpiry("filterAll"), count: baseItems.length },
    { key: "Expired", label: translateStatus(tStatus, "Expired"), count: expiredCount },
    {
      key: "Expiring Soon",
      label: translateStatus(tStatus, "Expiring Soon"),
      count: expiringSoonCount,
    },
    { key: "Valid", label: translateStatus(tStatus, "Valid"), count: validCount },
    ...(notConfiguredCount > 0
      ? [
          {
            key: "Not configured",
            label: translateStatus(tStatus, "Not configured"),
            count: notConfiguredCount,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tExpiry("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tExpiry("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {tExpiry("subtitle", {
              today: formatOmanDateTime(now).slice(0, 10),
              days: policy.expirySoonDays,
            })}
          </p>
        </div>

        <Link
          href={`/${locale}/fleet` as never}
          className="inline-flex min-h-10 w-full shrink-0 items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#1E293B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:w-auto sm:text-sm"
        >
          {tFleet("title")}
        </Link>
      </div>

      {/* 4 Compact KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE4EE] bg-[#F4F7FB] px-3.5 py-3 sm:px-4 sm:py-3.5">
          <span className="text-xs font-medium text-[#475569]">{tExpiry("totalDocs")}</span>
          <span className="text-base font-bold tabular-nums text-[#0F172A] sm:text-lg">
            {baseItems.length}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#F5C6CE] bg-[#FFF1F3] px-3.5 py-3 sm:px-4 sm:py-3.5">
          <span className="text-xs font-medium text-[#B91C1C]">
            {translateStatus(tStatus, "Expired")}
          </span>
          <span className="text-base font-bold tabular-nums text-[#B91C1C] sm:text-lg">
            {expiredCount}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#F3DFA8] bg-[#FFFBEB] px-3.5 py-3 sm:px-4 sm:py-3.5">
          <span className="text-xs font-medium text-[#92620A]">
            {translateStatus(tStatus, "Expiring Soon")}
          </span>
          <span className="text-base font-bold tabular-nums text-[#92620A] sm:text-lg">
            {expiringSoonCount}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 sm:px-4 sm:py-3.5">
          <span className="text-xs font-medium text-emerald-800">
            {translateStatus(tStatus, "Valid")}
          </span>
          <span className="text-base font-bold tabular-nums text-emerald-800 sm:text-lg">
            {validCount}
          </span>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {statusPills.map((pill) => {
          const active = status === pill.key;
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

      {/* Unified Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <ExpiryControls total={total} branches={branchOptions} />

        {/* Mobile & Tablet Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {shown.map((r) => {
            const style = expiryBadgeStyle(r.status);
            const isExpired = r.status === "Expired";
            return (
              <article
                key={r.key}
                className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${style.accent} bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-bold text-[#0F172A]">
                      {r.vehicleNumber}
                    </p>
                    <p className="truncate text-xs text-[#64748B]">
                      {r.registrationNumber} · {r.branch}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
                  >
                    {translateStatus(tStatus, r.status)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tExpiry("documentCol")}
                    </p>
                    <p className="mt-0.5 truncate font-semibold text-[#0F172A]">
                      {r.documentLabel === "Mulkiya" ? tFleet("mulkiya") : tFleet("insurance")}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tExpiry("expiryDateCol")}
                    </p>
                    <p className="mt-0.5 font-medium tabular-nums text-[#0F172A]">
                      {r.expiryDate ?? "—"}
                    </p>
                  </div>
                  <div className="min-w-0 text-end">
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tExpiry("daysRemainingCol")}
                    </p>
                    <p
                      className={`mt-0.5 inline-flex items-center justify-end gap-1 font-bold tabular-nums ${style.text}`}
                    >
                      {isExpired && <WarningTriangleIcon />}
                      <span>{r.daysRemaining ?? "—"}</span>
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
          {!shown.length && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tExpiry("noMatching")}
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
                  {tExpiry("documentCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tExpiry("expiryDateCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-end">
                  {tExpiry("daysRemainingCol")}
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  {tCommon("branch")}
                </th>
                <th scope="col" className="px-5 py-3 text-center">
                  {tCommon("status")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {shown.map((r) => {
                const style = expiryBadgeStyle(r.status);
                const isExpired = r.status === "Expired";
                return (
                  <tr key={r.key} className="align-middle transition-colors hover:bg-[#FAF8F4]">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-[#0F172A]">
                      {r.vehicleNumber}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs text-[#475569]">
                      {r.registrationNumber}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs font-semibold text-[#0F172A]">
                      {r.documentLabel === "Mulkiya" ? tFleet("mulkiya") : tFleet("insurance")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs tabular-nums text-[#334155]">
                      {r.expiryDate ?? "—"}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-3.5 text-end text-xs font-bold tabular-nums ${style.text}`}
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        {isExpired && <WarningTriangleIcon />}
                        <span>{r.daysRemaining ?? "—"}</span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-[#334155]">
                      {r.branch}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-center">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
                      >
                        {translateStatus(tStatus, r.status)}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-sm text-[var(--muted)]">
                    {tExpiry("noMatching")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Consistent Pagination Footer */}
        {total > 0 && (
          <nav
            aria-label={tExpiry("title")}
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

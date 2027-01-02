import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BlacklistControls } from "@/components/blacklist-controls";
import { BlacklistPicker } from "@/components/blacklist-picker";
import { BlacklistRowActions } from "@/components/blacklist-row-actions";
import { Users } from "@/components/erp-icons";
import { db } from "@/db/client";
import { customerBlacklist, customers, users } from "@/db/schema";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { escapeLikePattern } from "@/lib/validation";

const PAGE_SIZE = 15;

export default async function BlacklistPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "customers", "read");
  const [query, tBl, tCust, tCommon, tStatus] = await Promise.all([
    searchParams,
    getTranslations("customers.blacklistPage"),
    getTranslations("customers"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const q = (query.q ?? "").trim().slice(0, 120);
  const escapedQ = q ? `%${escapeLikePattern(q)}%` : "";
  const status = ["all", "active", "removed"].includes(query.status ?? "")
    ? (query.status as "all" | "active" | "removed")
    : "all";
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));

  const searchWhere = escapedQ
    ? or(
        ilike(customers.name, escapedQ),
        ilike(customers.customerNumber, escapedQ),
        ilike(customers.mobile, escapedQ),
        ilike(customerBlacklist.reason, escapedQ),
        ilike(customerBlacklist.description, escapedQ),
      )
    : undefined;

  const statusWhere =
    status === "active"
      ? eq(customerBlacklist.isActive, true)
      : status === "removed"
        ? eq(customerBlacklist.isActive, false)
        : undefined;

  const where = and(searchWhere, statusWhere);

  const [rows, totalRows, activeCountRows, removedCountRows] = await Promise.all([
    db
      .select({
        id: customerBlacklist.id,
        customerId: customerBlacklist.customerId,
        reason: customerBlacklist.reason,
        description: customerBlacklist.description,
        isActive: customerBlacklist.isActive,
        startsAt: customerBlacklist.startsAt,
        endsAt: customerBlacklist.endsAt,
        createdAt: customerBlacklist.createdAt,
        deactivatedAt: customerBlacklist.deactivatedAt,
        customerName: customers.name,
        customerNumber: customers.customerNumber,
        customerMobile: customers.mobile,
        recordedBy: users.displayName,
      })
      .from(customerBlacklist)
      .innerJoin(customers, eq(customers.id, customerBlacklist.customerId))
      .leftJoin(users, eq(users.id, customerBlacklist.actorId))
      .where(where)
      .orderBy(desc(customerBlacklist.isActive), desc(customerBlacklist.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ count: count() })
      .from(customerBlacklist)
      .innerJoin(customers, eq(customers.id, customerBlacklist.customerId))
      .where(where),
    db
      .select({ count: count() })
      .from(customerBlacklist)
      .where(eq(customerBlacklist.isActive, true)),
    db
      .select({ count: count() })
      .from(customerBlacklist)
      .where(eq(customerBlacklist.isActive, false)),
  ]);

  const total = totalRows[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const startItem = total > 0 ? (page - 1) * PAGE_SIZE + 1 : 0;
  const endItem = Math.min(page * PAGE_SIZE, total);
  const canUpdate = can(actor, "customers", "update");

  const pageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (status !== "all") p.set("status", status);
    p.set("page", String(nextPage));
    return `/${locale}/customers/blacklist?${p.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tCust("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tBl("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tBl("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/${locale}/customers` as never}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
          >
            <Users aria-hidden="true" className="h-4 w-4 text-[#64748B]" />
            <span>{tBl("allCustomers")}</span>
          </Link>
          {canUpdate && <BlacklistPicker />}
        </div>
      </div>

      <BlacklistControls
        total={total}
        activeCount={activeCountRows[0]?.count ?? 0}
        removedCount={removedCountRows[0]?.count ?? 0}
      />

      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="min-w-[60rem] w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th className="px-5 py-3 text-start">{tCommon("customer")}</th>
                <th className="px-4 py-3 text-start">{tBl("reasonDescCol")}</th>
                <th className="px-4 py-3 text-start">{tBl("effectivePeriodCol")}</th>
                <th className="px-4 py-3 text-start">{tBl("recordedCol")}</th>
                <th className="px-4 py-3 text-center">{tCommon("status")}</th>
                <th className="px-5 py-3 text-start">{tCommon("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {rows.map((row) => (
                <tr key={row.id} className="align-middle transition-colors hover:bg-[#FAF8F4]">
                  <td className="px-5 py-3.5">
                    <p className="break-words font-semibold text-[#0F172A]">{row.customerName}</p>
                    <p className="font-mono text-xs text-[#64748B]">{row.customerNumber}</p>
                    <p className="text-xs text-[#475569]">{row.customerMobile}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="break-words font-semibold text-[#0F172A]">{row.reason}</p>
                    <p className="mt-1 line-clamp-2 break-words text-xs text-[#64748B]">
                      {row.description}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#334155]">
                    {row.startsAt || row.endsAt
                      ? `${row.startsAt ?? "—"} – ${row.endsAt ?? "—"}`
                      : tBl("indefinite")}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#64748B]">
                    <p className="font-medium text-[#0F172A]">
                      {formatOmanDateTime(row.createdAt).replace("T", " ")}
                    </p>
                    <p>{row.recordedBy ?? tCommon("system")}</p>
                    {row.deactivatedAt && (
                      <p className="mt-1">
                        {tBl("removedLabel")}:{" "}
                        {formatOmanDateTime(row.deactivatedAt).replace("T", " ")}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        row.isActive
                          ? "border-rose-200 bg-rose-50 text-rose-700"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {row.isActive ? tStatus("ACTIVE") : tStatus("REMOVED")}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-start">
                    <BlacklistRowActions
                      entry={{
                        id: row.id,
                        customerId: row.customerId,
                        customerName: row.customerName,
                        customerNumber: row.customerNumber,
                        reason: row.reason,
                        description: row.description,
                        startsAt: row.startsAt,
                        endsAt: row.endsAt,
                        isActive: row.isActive,
                      }}
                      canUpdate={canUpdate}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {rows.map((row) => (
            <div
              key={row.id}
              className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${
                row.isActive ? "border-s-rose-500" : "border-s-slate-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">
                    {row.customerName}
                  </p>
                  <p className="font-mono text-xs text-[#64748B]">
                    {row.customerNumber} · {row.customerMobile}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    row.isActive
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : "border-slate-200 bg-slate-100 text-slate-700"
                  }`}
                >
                  {row.isActive ? tStatus("ACTIVE") : tStatus("REMOVED")}
                </span>
              </div>
              <div className="mt-2.5 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs">
                <p className="font-semibold text-[#0F172A]">{row.reason}</p>
                <p className="mt-1 text-[#475569]">{row.description}</p>
                <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-[#EEF2F6] pt-2 text-[11px] text-[#64748B]">
                  <span>
                    {row.startsAt || row.endsAt
                      ? `${row.startsAt ?? "—"} – ${row.endsAt ?? "—"}`
                      : tBl("indefinite")}
                  </span>
                  <span>
                    {formatOmanDateTime(row.createdAt).replace("T", " ")} ·{" "}
                    {row.recordedBy ?? tCommon("system")}
                  </span>
                </div>
              </div>
              <div className="mt-3 overflow-x-auto">
                <BlacklistRowActions
                  entry={{
                    id: row.id,
                    customerId: row.customerId,
                    customerName: row.customerName,
                    customerNumber: row.customerNumber,
                    reason: row.reason,
                    description: row.description,
                    startsAt: row.startsAt,
                    endsAt: row.endsAt,
                    isActive: row.isActive,
                  }}
                  canUpdate={canUpdate}
                />
              </div>
            </div>
          ))}
        </div>

        {!rows.length && (
          <p className="p-8 text-center text-sm text-[#64748B]">{tBl("noRecords")}</p>
        )}

        {total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5 text-xs text-[#64748B] sm:flex-row">
            <span>
              {tCommon("pageOf", { page, total: totalPages })} ({startItem}–{endItem} / {total})
            </span>
            <nav aria-label={tBl("title")} className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={pageHref(page - 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                >
                  {tCommon("previous")}
                </Link>
              ) : (
                <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                  {tCommon("previous")}
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={pageHref(page + 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                >
                  {tCommon("next")}
                </Link>
              ) : (
                <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                  {tCommon("next")}
                </span>
              )}
            </nav>
          </div>
        )}
      </section>
    </div>
  );
}

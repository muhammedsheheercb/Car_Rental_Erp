import { and, count, desc, eq, ilike, isNotNull, or } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CustomerActions } from "@/components/customer-actions";
import { BookOpen, Plus, ShieldAlert } from "@/components/erp-icons";
import { MasterSearch } from "@/components/master-search";
import { db } from "@/db/client";
import { customerBlacklist, customers } from "@/db/schema";
import { can, requirePagePermission } from "@/lib/auth";
import { escapeLikePattern } from "@/lib/validation";

const PAGE_SIZE = 15;

export default async function CustomersPage({
  searchParams,
  params,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "customers", "read");
  const canViewLedger = can(actor, "finance", "read");
  const canCreate = can(actor, "customers", "create");
  const canUpdate = can(actor, "customers", "update");
  const canDelete = can(actor, "customers", "delete");
  const [{ q = "", status = "all", page = "1" }, tCust, tCommon, tStatus] = await Promise.all([
    searchParams,
    getTranslations("customers"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const currentPage = Math.max(1, Math.min(100000, Number.parseInt(page, 10) || 1));
  const statusFilter = ["all", "active", "inactive", "blacklisted"].includes(status)
    ? status
    : "all";
  const trimmedQ = q.trim().slice(0, 120);
  const escapedQ = trimmedQ ? escapeLikePattern(trimmedQ) : "";

  const where = and(
    escapedQ
      ? or(
          ilike(customers.name, `%${escapedQ}%`),
          ilike(customers.mobile, `%${escapedQ}%`),
          ilike(customers.customerNumber, `%${escapedQ}%`),
          ilike(customers.drivingLicenceNumber, `%${escapedQ}%`),
        )
      : undefined,
    statusFilter === "active"
      ? eq(customers.isActive, true)
      : statusFilter === "inactive"
        ? eq(customers.isActive, false)
        : statusFilter === "blacklisted"
          ? isNotNull(customerBlacklist.id)
          : undefined,
  );

  const [rows, totalRows] = await Promise.all([
    db
      .select({
        id: customers.id,
        name: customers.name,
        customerNumber: customers.customerNumber,
        mobile: customers.mobile,
        isActive: customers.isActive,
        blacklistId: customerBlacklist.id,
        blacklistReason: customerBlacklist.reason,
      })
      .from(customers)
      .leftJoin(
        customerBlacklist,
        and(eq(customerBlacklist.customerId, customers.id), eq(customerBlacklist.isActive, true)),
      )
      .where(where)
      .orderBy(desc(customers.createdAt))
      .limit(PAGE_SIZE)
      .offset((currentPage - 1) * PAGE_SIZE),
    db
      .select({ count: count() })
      .from(customers)
      .leftJoin(
        customerBlacklist,
        and(eq(customerBlacklist.customerId, customers.id), eq(customerBlacklist.isActive, true)),
      )
      .where(where),
  ]);

  const total = totalRows[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const startItem = total > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const endItem = Math.min(currentPage * PAGE_SIZE, total);

  const hrefWith = (overrides: { status?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const nextStatus = overrides.status ?? statusFilter;
    if (nextStatus !== "all") p.set("status", nextStatus);
    if (overrides.page && overrides.page > 1) p.set("page", String(overrides.page));
    return `/${locale}/customers${p.size ? `?${p.toString()}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tCust("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tCust("title")}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {canViewLedger && (
            <Link
              href={`/${locale}/ledger` as never}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
            >
              <BookOpen aria-hidden="true" className="h-4 w-4 text-[#64748B]" />
              <span>{tCust("customerLedger")}</span>
            </Link>
          )}
          <Link
            href={`/${locale}/customers/blacklist`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
          >
            <ShieldAlert aria-hidden="true" className="h-4 w-4 text-rose-600" />
            <span>{tCust("blacklist")}</span>
          </Link>
          {canCreate && (
            <Link
              href={`/${locale}/customers/new`}
              data-keep-light-text
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#9A742E] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#846224]"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{tCust("newCustomer")}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2 text-xs">
        {(
          [
            ["all", tCommon("all")],
            ["active", tStatus("ACTIVE")],
            ["inactive", tStatus("INACTIVE")],
            ["blacklisted", tStatus("BLACKLISTED")],
          ] as const
        ).map(([value, label]) => {
          const active = statusFilter === value;
          return (
            <Link
              key={value}
              href={hrefWith({ status: value, page: 1 }) as never}
              data-keep-light-text={active ? "" : undefined}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 font-medium transition ${
                active
                  ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-sm"
                  : "border-[#D8DEE8] bg-white text-[#334155] hover:border-[#9A742E]/50 hover:bg-[#FDF9F0]"
              }`}
            >
              <span>{label}</span>
              {active && (
                <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                  {total}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Unified Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 sm:max-w-md">
            <MasterSearch initialValue={q} placeholder={tCust("searchPlaceholder")} />
          </div>
          <p className="shrink-0 text-xs font-medium text-[#64748B]">
            {tCust("customersCount", { count: total })}
          </p>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-[44rem] w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th className="px-5 py-3 text-start">{tCommon("customer")}</th>
                <th className="px-4 py-3 text-start">{tCust("mobileCol")}</th>
                <th className="px-4 py-3 text-center">{tCommon("status")}</th>
                <th className="px-5 py-3 text-start">{tCommon("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {rows.map((customer) => (
                <tr key={customer.id} className="transition-colors hover:bg-[#FAF8F4]">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-[#0F172A]">{customer.name}</p>
                    <p className="font-mono text-xs text-[#64748B]">{customer.customerNumber}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-[#334155]">
                    {customer.mobile}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-center">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        customer.blacklistId
                          ? "border-rose-200 bg-rose-50 text-rose-700"
                          : customer.isActive
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {customer.blacklistId
                        ? tStatus("BLACKLISTED")
                        : customer.isActive
                          ? tStatus("ACTIVE")
                          : tStatus("INACTIVE")}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-start">
                    <CustomerActions
                      id={customer.id}
                      locale={locale}
                      canViewLedger={canViewLedger}
                      canUpdate={canUpdate}
                      canDelete={canDelete}
                      name={customer.name}
                      number={customer.customerNumber}
                      active={customer.isActive}
                      blacklistId={customer.blacklistId}
                      blacklistReason={customer.blacklistReason}
                      mobile={customer.mobile}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
          {rows.map((customer) => (
            <div
              key={customer.id}
              className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${
                customer.blacklistId
                  ? "border-s-rose-500"
                  : customer.isActive
                    ? "border-s-emerald-500"
                    : "border-s-slate-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">{customer.name}</p>
                  <p className="font-mono text-xs text-[#64748B]">{customer.customerNumber}</p>
                  <p className="mt-1 font-mono text-xs text-[#334155]">{customer.mobile}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    customer.blacklistId
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : customer.isActive
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-slate-100 text-slate-700"
                  }`}
                >
                  {customer.blacklistId
                    ? tStatus("BLACKLISTED")
                    : customer.isActive
                      ? tStatus("ACTIVE")
                      : tStatus("INACTIVE")}
                </span>
              </div>
              <div className="mt-3 overflow-x-auto border-t border-[#EEF2F6] pt-3">
                <CustomerActions
                  id={customer.id}
                  locale={locale}
                  canViewLedger={canViewLedger}
                  canUpdate={canUpdate}
                  canDelete={canDelete}
                  name={customer.name}
                  number={customer.customerNumber}
                  active={customer.isActive}
                  blacklistId={customer.blacklistId}
                  blacklistReason={customer.blacklistReason}
                  mobile={customer.mobile}
                  wrap
                />
              </div>
            </div>
          ))}
        </div>

        {!rows.length && (
          <p className="p-8 text-center text-sm text-[#64748B]">{tCust("noCustomers")}</p>
        )}

        {total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5 text-xs text-[#64748B] sm:flex-row">
            <span>
              {tCommon("pageOf", { page: currentPage, total: totalPages })} ({startItem}–{endItem} /{" "}
              {total})
            </span>
            <nav aria-label={tCust("title")} className="flex items-center gap-2">
              {currentPage > 1 ? (
                <Link
                  href={hrefWith({ page: currentPage - 1 }) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                >
                  {tCommon("previous")}
                </Link>
              ) : (
                <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                  {tCommon("previous")}
                </span>
              )}
              {currentPage < totalPages ? (
                <Link
                  href={hrefWith({ page: currentPage + 1 }) as never}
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

import { and, asc, desc, eq, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FinanceControls } from "@/components/finance-controls";
import { FinanceForm } from "@/components/finance-form";
import { FinanceDrawerButton } from "@/components/finance-new-drawer";
import { db } from "@/db/client";
import { branches, customers, financeFines, payments, rentals, users, vehicles } from "@/db/schema";
import { bookingOption, bookingRows, financeModules } from "@/features/finance/queries";
import { totalsBatch } from "@/features/finance/service";
import { formatOmanDateTime, parseOmanDateTime } from "@/features/rentals/booking-calculations";
import { formatOMR } from "@/features/rentals/calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateSafe, translateStatus } from "@/lib/i18n-helpers";
import { escapeLikePattern, isValidIsoDateString } from "@/lib/validation";

const PAGE_SIZE = 15;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const METHODS = ["CASH", "CARD", "BANK_TRANSFER", "ONLINE"] as const;

function kindBadgeStyle(kind: string): { pill: string; accent: string } {
  switch (kind) {
    case "RECEIPT":
    case "ADVANCE":
      return {
        pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
        accent: "border-s-emerald-600",
      };
    case "PAYBACK":
    case "REVERSAL":
      return {
        pill: "border-amber-200 bg-amber-50 text-amber-800",
        accent: "border-s-amber-500",
      };
    case "NORMAL":
    case "LEGAL":
      return {
        pill: "border-rose-200 bg-rose-50 text-rose-700",
        accent: "border-s-rose-500",
      };
    default:
      return {
        pill: "border-slate-200 bg-slate-100 text-slate-700",
        accent: "border-s-slate-400",
      };
  }
}

export default async function FinancePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; module: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale, module } = await params;
  const config = financeModules[module];
  if (!config) notFound();
  const [actor, query, tFinance, tCommon, tStatus, tRentals] = await Promise.all([
    requirePagePermission(locale, "finance", "read"),
    searchParams,
    getTranslations("finance"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("rentals"),
  ]);
  const moduleTitle = translateSafe(tFinance, `modules.${module}`, config.title);
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const fine = ["NORMAL", "LEGAL"].includes(config.kind);
  const rows = await bookingRows(actor);
  const table = fine ? financeFines : payments;
  const dateColumn = fine ? financeFines.dateFrom : payments.receivedAt;
  const q = (query.q ?? "").trim().slice(0, 120);
  let fromStr = query.from && isValidIsoDateString(query.from) ? query.from : "";
  let toStr = query.to && isValidIsoDateString(query.to) ? query.to : "";
  if (fromStr && toStr && fromStr > toStr) [fromStr, toStr] = [toStr, fromStr];
  const parseFilter = (value: string) => {
    try {
      return value ? parseOmanDateTime(`${value}T00:00`) : undefined;
    } catch {
      return undefined;
    }
  };
  const from = parseFilter(fromStr);
  const to = parseFilter(toStr);
  const branchFilter = query.branch && UUID_RE.test(query.branch) ? query.branch : undefined;
  const methodFilter =
    !fine && METHODS.includes((query.method ?? "") as (typeof METHODS)[number])
      ? (query.method as (typeof METHODS)[number])
      : undefined;
  const escapedQ = q ? `%${escapeLikePattern(q)}%` : "";
  const conditions = and(
    actor.role === "SUPER_ADMIN"
      ? undefined
      : actor.branchIds.length
        ? inArray(table.branchId, actor.branchIds)
        : sql`false`,
    branchFilter ? eq(table.branchId, branchFilter) : undefined,
    methodFilter ? eq(payments.method, methodFilter) : undefined,
    fine
      ? and(
          eq(financeFines.kind, config.kind as "NORMAL" | "LEGAL"),
          eq(financeFines.isDeleted, false),
        )
      : module === "receipts"
        ? inArray(payments.kind, ["RECEIPT", "ADVANCE", "REVERSAL"])
        : eq(payments.kind, config.kind as "ADVANCE" | "RECEIPT" | "PAYBACK"),
    escapedQ
      ? or(
          ilike(rentals.agreementNumber, escapedQ),
          ilike(customers.name, escapedQ),
          ilike(vehicles.registrationNumber, escapedQ),
          fine ? ilike(financeFines.details, escapedQ) : ilike(payments.receiptNumber, escapedQ),
        )
      : undefined,
    from ? gte(dateColumn, from) : undefined,
    to ? lt(dateColumn, new Date(to.getTime() + 86400000)) : undefined,
  );
  const [list, countRows, branchOptions] = await Promise.all([
    db
      .select({
        id: table.id,
        amount: table.amountBaisa,
        date: dateColumn,
        booking: rentals.agreementNumber,
        customer: customers.name,
        vehicle: vehicles.vehicleNumber,
        registration: vehicles.registrationNumber,
        branch: branches.name,
        user: users.displayName,
        method: fine ? sql<string>`'—'` : payments.method,
        kind: table.kind,
      })
      .from(table)
      .innerJoin(rentals, eq(table.rentalId, rentals.id))
      .innerJoin(customers, eq(table.customerId, customers.id))
      .innerJoin(vehicles, eq(rentals.vehicleId, vehicles.id))
      .innerJoin(branches, eq(table.branchId, branches.id))
      .innerJoin(users, eq(fine ? financeFines.createdBy : payments.recordedBy, users.id))
      .where(conditions)
      .orderBy(desc(dateColumn))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({
        total: sql<number>`count(*)::int`,
        sumBaisa: sql<string>`coalesce(sum(${table.amountBaisa}), 0)::bigint`,
      })
      .from(table)
      .innerJoin(rentals, eq(table.rentalId, rentals.id))
      .innerJoin(customers, eq(table.customerId, customers.id))
      .innerJoin(vehicles, eq(rentals.vehicleId, vehicles.id))
      .where(conditions),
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
  const total = Number(countRows[0]?.total ?? 0);
  const totalAmountBaisa = Number(countRows[0]?.sumBaisa ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * PAGE_SIZE;

  const previous =
    config.kind === "LEGAL"
      ? await db
          .select()
          .from(financeFines)
          .where(
            and(
              eq(financeFines.kind, "LEGAL"),
              eq(financeFines.isDeleted, false),
              actor.role === "SUPER_ADMIN"
                ? undefined
                : actor.branchIds.length
                  ? inArray(financeFines.branchId, actor.branchIds)
                  : sql`false`,
            ),
          )
      : [];
  const totalsMap = await totalsBatch(
    db,
    rows.map((r) => r.rental.id),
  );
  const payableRows =
    module === "payback"
      ? rows
          .map((row) => ({ row, summary: totalsMap.get(row.rental.id) }))
          .filter(
            (
              item,
            ): item is { row: (typeof rows)[number]; summary: NonNullable<typeof item.summary> } =>
              Boolean(item.summary),
          )
          .filter((p) => p.summary.approvedBaisa || p.summary.balance < 0)
      : [];
  const options = rows
    .filter(
      (row) =>
        can(actor, "finance", "create", row.rental.branchId) &&
        (module !== "advance" || ["RESERVED", "ACTIVE"].includes(row.rental.status)) &&
        (module !== "fine" || ["ACTIVE", "RETURNED"].includes(row.rental.status)),
    )
    .map((row) => bookingOption(row, totalsMap.get(row.rental.id)));
  const refundApprovalOptions =
    module === "payback" && can(actor, "finance", "approve")
      ? rows
          .filter((r) => can(actor, "finance", "approve", r.rental.branchId))
          .map((row) => bookingOption(row, totalsMap.get(row.rental.id)))
      : [];

  const href = (n: number) =>
    `/${locale}/finance/${module}?${new URLSearchParams({
      ...(q ? { q } : {}),
      ...(fromStr ? { from: fromStr } : {}),
      ...(toStr ? { to: toStr } : {}),
      ...(branchFilter ? { branch: branchFilter } : {}),
      ...(methodFilter ? { method: methodFilter } : {}),
      page: String(n),
    })}`;

  const addButtonLabel = fine
    ? tFinance("addFine", { title: moduleTitle })
    : tFinance("newPayment", { title: moduleTitle });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            FINANCE · {moduleTitle.toUpperCase()}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {moduleTitle}
          </h1>
          {fine && (
            <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
              {config.kind === "LEGAL" ? tFinance("legalFineNotice") : tFinance("normalFineNotice")}
            </p>
          )}
        </div>

        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:pt-1 print:hidden">
          {module === "payback" && can(actor, "finance", "approve") && (
            <FinanceDrawerButton
              label={tFinance("approveRefundSummary")}
              title={tFinance("approveRefundSummary")}
              subtitle={tFinance("approveRefundNote")}
              variant="secondary"
              closeLabel={tCommon("close")}
            >
              {refundApprovalOptions.length ? (
                <FinanceForm operation="refund" bookings={refundApprovalOptions} />
              ) : (
                <p className="text-sm text-[var(--muted)]">{tFinance("noPermittedBookings")}</p>
              )}
            </FinanceDrawerButton>
          )}
          <FinanceDrawerButton
            label={`+ ${addButtonLabel}`}
            title={addButtonLabel}
            closeLabel={tCommon("close")}
          >
            {options.length ? (
              <FinanceForm
                operation={fine ? "fine" : "payment"}
                kind={config.kind}
                bookings={options}
                previous={previous.map((p) => ({
                  id: p.id,
                  vehicleId: p.vehicleId,
                  date: formatOmanDateTime(p.dateFrom).replace("T", " "),
                  amount: formatOMR(p.amountBaisa),
                  details: p.details,
                }))}
              />
            ) : (
              <p className="text-sm text-[var(--muted)]">{tFinance("noPermittedBookings")}</p>
            )}
          </FinanceDrawerButton>
        </div>
      </div>

      {/* Finance Module Switcher Pills */}
      <nav className="flex flex-wrap gap-2 print:hidden">
        {Object.entries(financeModules).map(([key, c]) => {
          const active = key === module;
          return (
            <Link
              key={key}
              href={`/${locale}/finance/${key}`}
              aria-current={active ? "page" : undefined}
              data-keep-light-text={active ? "" : undefined}
              className={`inline-flex min-h-9 items-center rounded-full border px-4 text-xs font-semibold transition-colors sm:text-[13px] ${
                active
                  ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-[0_2px_8px_rgba(15,28,46,0.18)]"
                  : "border-[var(--edge)] bg-white text-[#334155] hover:border-[#C89B4B] hover:text-[#0F172A]"
              }`}
            >
              {translateSafe(tFinance, `modules.${key}`, c.title)}
            </Link>
          );
        })}
      </nav>

      {/* Compact KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:max-w-lg">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE4EE] bg-[#F4F7FB] px-4 py-3.5">
          <span className="text-xs font-medium text-[#475569]">{tCommon("amount")}</span>
          <span className="whitespace-nowrap text-base font-bold tabular-nums text-[#0F172A]">
            {formatOMR(totalAmountBaisa)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#F3DFA8] bg-[#FFFBEB] px-4 py-3.5">
          <span className="text-xs font-medium text-[#92620A]">{tFinance("recordCol")}</span>
          <span className="whitespace-nowrap text-base font-bold tabular-nums text-[#92620A]">
            {total}
          </span>
        </div>
      </div>

      {/* Payback Refund Entitlements Cards */}
      {module === "payback" && payableRows.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#64748B]">
            {tFinance("paybackBalances")}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {payableRows.map(({ row, summary: s }) => (
              <article
                key={row.rental.id}
                className="space-y-2 rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-bold text-[#8A6830]">
                      {row.rental.agreementNumber}
                    </p>
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {row.customer.name}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                    {formatOMR(s.remainingBaisa)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-[11px]">
                  <div>
                    <p className="text-[var(--muted)]">{tFinance("amountDueBack")}</p>
                    <p className="font-semibold tabular-nums text-[#0F172A]">
                      {formatOMR(s.approvedBaisa)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">{tFinance("alreadyReturned")}</p>
                    <p className="font-semibold tabular-nums text-[#0F172A]">
                      {formatOMR(s.returnedBaisa)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">{tFinance("availableToPay")}</p>
                    <p className="font-semibold tabular-nums text-emerald-700">
                      {formatOMR(s.payableBaisa)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">{tRentals("invoiceBalance")}</p>
                    <p className="font-semibold tabular-nums text-[#0F172A]">
                      {formatOMR(s.balance)}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Unified Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <FinanceControls total={total} branches={branchOptions} isFine={fine} />

        {/* Mobile Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {list.map((p) => {
            const style = kindBadgeStyle(p.kind);
            return (
              <article
                key={p.id}
                className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${style.accent} bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-bold text-[#8A6830]">
                      {p.booking}
                    </p>
                    <p className="truncate text-sm font-semibold text-[#0F172A]">{p.customer}</p>
                    <p className="truncate text-xs text-[#64748B]">
                      {p.vehicle} · {p.registration}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
                  >
                    {translateStatus(tStatus, p.kind)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5 text-xs">
                  <div>
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tCommon("paymentMode")}
                    </p>
                    <p className="mt-0.5 font-medium text-[#0F172A]">
                      {p.method === "—" ? "—" : translateStatus(tStatus, p.method)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-medium text-[var(--muted)]">
                      {tCommon("branch")}
                    </p>
                    <p className="mt-0.5 truncate font-medium text-[#0F172A]">{p.branch}</p>
                  </div>
                  <div className="col-span-2 border-t border-[var(--edge)] pt-1.5 text-[11px] tabular-nums text-[#64748B]">
                    {formatOmanDateTime(p.date).replace("T", " ")} · {p.user}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--edge)] pt-2.5">
                  <p className="font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                    {formatOMR(p.amount)}
                  </p>
                  <Link
                    href={`/${locale}/finance/${module}/${p.id}`}
                    className="inline-flex min-h-8 items-center rounded-lg border border-[var(--edge)] bg-white px-3 text-xs font-medium text-[#1E293B] hover:border-[#C89B4B]"
                  >
                    {tCommon("view")}
                  </Link>
                </div>
              </article>
            );
          })}
          {!list.length && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tCommon("noRecords")}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th className="px-5 py-3 text-start">{tFinance("bookingNumber")}</th>
                <th className="px-3 py-3 text-start">{tCommon("customer")}</th>
                <th className="px-3 py-3 text-start">{tCommon("vehicle")}</th>
                <th className="px-3 py-3 text-start">{tCommon("dateTimeOman")}</th>
                <th className="px-3 py-3 text-start">{tCommon("paymentMode")}</th>
                <th className="px-3 py-3 text-start">{tCommon("branch")}</th>
                <th className="px-3 py-3 text-end">{tCommon("amount")}</th>
                <th className="px-5 py-3 text-end">{tFinance("recordCol")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {list.map((p) => {
                const style = kindBadgeStyle(p.kind);
                return (
                  <tr key={p.id} className="align-middle transition-colors hover:bg-[#FAF8F4]">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-[#8A6830]">
                      {p.booking}
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="text-xs font-semibold text-[#0F172A]">{p.customer}</p>
                      <p className="text-[11px] text-[#64748B]">{p.user}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="text-xs font-medium text-[#0F172A]">{p.vehicle}</p>
                      <span className="mt-0.5 inline-block rounded bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[10.5px] text-[#475569]">
                        {p.registration}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs tabular-nums text-[#334155]">
                      {formatOmanDateTime(p.date).replace("T", " ")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-[#334155]">
                      {p.method === "—" ? "—" : translateStatus(tStatus, p.method)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-[#334155]">
                      {p.branch}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-end font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                      {formatOMR(p.amount)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-end">
                      <div className="inline-flex items-center gap-2">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${style.pill}`}
                        >
                          {translateStatus(tStatus, p.kind)}
                        </span>
                        <Link
                          href={`/${locale}/finance/${module}/${p.id}`}
                          className="inline-flex min-h-8 items-center rounded-lg border border-[var(--edge)] bg-white px-2.5 text-xs font-medium text-[#1E293B] hover:border-[#C89B4B]"
                        >
                          {tCommon("view")}
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!list.length && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-[var(--muted)]">
                    {tCommon("noRecords")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {total > 0 && (
          <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm print:hidden">
            <span className="tabular-nums text-[var(--muted)]">
              {tCommon("pageOf", { page: safePage, total: totalPages })}
              <span className="ms-2 text-[11px] opacity-80">
                ({offset + 1}–{Math.min(offset + list.length, total)} / {total})
              </span>
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={href(page - 1)}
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
              {page < totalPages ? (
                <Link
                  href={href(page + 1)}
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

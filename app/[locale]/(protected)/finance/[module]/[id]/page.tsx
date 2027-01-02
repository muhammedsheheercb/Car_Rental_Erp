import { and, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FinanceForm } from "@/components/finance-form";
import { db } from "@/db/client";
import { financeFines, legalFineHistory, paymentCorrections, payments, users } from "@/db/schema";
import { bookingOption, bookingRows, financeModules } from "@/features/finance/queries";
import { totals } from "@/features/finance/service";
import { omrInput } from "@/features/invoices/calculations";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { formatOMR } from "@/features/rentals/calculations";
import { can, requirePagePermission } from "@/lib/auth";
import { translateFieldLabel, translateSafe, translateStatus } from "@/lib/i18n-helpers";

export default async function RecordPage({
  params,
}: {
  params: Promise<{ locale: string; module: string; id: string }>;
}) {
  const { locale, module, id } = await params;
  const config = financeModules[module];
  if (!config || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const [actor, tFinance, tCommon, tStatus, tRentals, tFields] = await Promise.all([
    requirePagePermission(locale, "finance", "read"),
    getTranslations("finance"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("rentals"),
    getTranslations("fieldLabels"),
  ]);
  const moduleTitle = translateSafe(tFinance, `modules.${module}`, config.title);
  const fine = ["LEGAL", "NORMAL"].includes(config.kind);
  const [record] = fine
    ? await db
        .select()
        .from(financeFines)
        .where(
          and(
            eq(financeFines.id, id),
            eq(financeFines.kind, config.kind as "LEGAL" | "NORMAL"),
            actor.role === "SUPER_ADMIN"
              ? undefined
              : actor.branchIds.length
                ? inArray(financeFines.branchId, actor.branchIds)
                : sql`false`,
          ),
        )
    : await db
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.id, id),
            module === "receipts"
              ? inArray(payments.kind, ["RECEIPT", "ADVANCE", "REVERSAL"])
              : eq(payments.kind, config.kind as "ADVANCE" | "RECEIPT" | "PAYBACK"),
            actor.role === "SUPER_ADMIN"
              ? undefined
              : actor.branchIds.length
                ? inArray(payments.branchId, actor.branchIds)
                : sql`false`,
          ),
        );
  if (!record?.rentalId) notFound();
  const rows = await bookingRows(actor, { rentalId: record.rentalId });
  const row = rows[0];
  if (!row) notFound();
  const s = await totals(db, row.rental.id);
  const legal = fine && "bookingSnapshot" in record;
  const details = legal ? record.bookingSnapshot : bookingOption(row).snapshot;
  const [recorder] = await db
    .select({ name: users.displayName })
    .from(users)
    .where(eq(users.id, "recordedBy" in record ? record.recordedBy : record.createdBy));
  const history = legal
    ? await db
        .select()
        .from(legalFineHistory)
        .where(eq(legalFineHistory.fineId, id))
        .orderBy(desc(legalFineHistory.createdAt))
    : [];
  const [correction] = !fine
    ? await db.select().from(paymentCorrections).where(eq(paymentCorrections.originalPaymentId, id))
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            href={`/${locale}/finance/${module}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A6830] hover:underline print:hidden"
          >
            ← {moduleTitle}
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tFinance("recordTitle", { title: moduleTitle })}
          </h1>
        </div>
        {can(actor, "finance", "print", record.branchId) && (config.kind === "LEGAL" || !fine) && (
          <Link
            data-keep-light-text
            href={`/${locale}/documents/${fine ? "legal-fine" : "receipt"}/${id}` as never}
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:text-sm print:hidden"
          >
            {tCommon("printA4")}
          </Link>
        )}
      </div>

      {/* Key Amount Cards */}
      <div className={`grid gap-3 ${config.kind !== "LEGAL" ? "sm:grid-cols-2" : "sm:max-w-sm"}`}>
        <div className="rounded-2xl border border-[#DCE4EE] bg-[#F4F7FB] px-4 py-3.5">
          <p className="text-xs font-medium text-[#475569]">{tCommon("amount")}</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
            {formatOMR(record.amountBaisa)}
          </p>
        </div>
        {config.kind !== "LEGAL" && (
          <div className="rounded-2xl border border-[#F3DFA8] bg-[#FFFBEB] px-4 py-3.5">
            <p className="text-xs font-medium text-[#92620A]">{tRentals("invoiceBalance")}</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#92620A]">
              {formatOMR(s.balance)}
            </p>
          </div>
        )}
      </div>

      {/* Record Details Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">{moduleTitle}</h2>
        </div>
        <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          {Object.entries(details).map(([key, value]) => (
            <div
              key={key}
              className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3"
            >
              <dt className="text-[11px] font-medium text-[var(--muted)]">
                {translateFieldLabel(tFields, key)}
              </dt>
              <dd className="mt-0.5 break-words text-sm font-medium text-[#0F172A]">
                {value ?? "—"}
              </dd>
            </div>
          ))}
          <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
            <dt className="text-[11px] font-medium text-[var(--muted)]">
              {tFinance("recordedBy")}
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-[#0F172A]">{recorder?.name ?? "—"}</dd>
          </div>
          {"receiptNumber" in record && (
            <>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tFinance("receiptNumber")}
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[#8A6830]">
                  {record.receiptNumber}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tCommon("dateTimeOman")}
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-[#0F172A]">
                  {formatOmanDateTime(record.receivedAt).replace("T", " ")}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tCommon("paymentMode")}
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-[#0F172A]">
                  {translateStatus(tStatus, record.method)}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">{tFinance("type")}</dt>
                <dd className="mt-0.5 text-sm font-medium text-[#0F172A]">
                  {translateStatus(tStatus, record.kind)}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tCommon("reference")}
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-[#0F172A]">
                  {record.reference ?? "—"}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3 sm:col-span-2 lg:col-span-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tCommon("remarks")}
                </dt>
                <dd className="mt-0.5 text-sm text-[#0F172A]">{record.note ?? "—"}</dd>
              </div>
            </>
          )}
          {"details" in record && (
            <>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tFinance("dateFrom")}
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-[#0F172A]">
                  {formatOmanDateTime(record.dateFrom).replace("T", " ")}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tFinance("dateTo")}
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-[#0F172A]">
                  {formatOmanDateTime(record.dateTo).replace("T", " ")}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">{tCommon("status")}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                  {record.isDeleted ? tStatus("DELETED_HISTORY") : tStatus("CURRENT")}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3 sm:col-span-2 lg:col-span-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tFinance("details")}
                </dt>
                <dd className="mt-0.5 text-sm text-[#0F172A]">{record.details}</dd>
              </div>
              <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3 sm:col-span-2 lg:col-span-3">
                <dt className="text-[11px] font-medium text-[var(--muted)]">
                  {tCommon("remarks")}
                </dt>
                <dd className="mt-0.5 text-sm text-[#0F172A]">{record.remarks}</dd>
              </div>
            </>
          )}
        </dl>
      </section>

      {correction && (
        <div className="rounded-2xl border border-[#D8B467]/60 bg-[#FAF6EC] px-4 py-3 text-sm text-[#73551B]">
          {tFinance("correctedNotice", { reason: correction.reason })}{" "}
          <Link
            href={`/${locale}/finance/receipts/${correction.reversalPaymentId}`}
            className="font-semibold underline"
          >
            {tFinance("viewReversal")}
          </Link>
          {correction.replacementPaymentId && (
            <Link
              href={`/${locale}/finance/receipts/${correction.replacementPaymentId}`}
              className="ms-2 font-semibold underline"
            >
              · {tFinance("viewReplacement")}
            </Link>
          )}
        </div>
      )}

      {!fine &&
        !correction &&
        ["RECEIPT", "ADVANCE"].includes(record.kind) &&
        can(actor, "finance", "update", record.branchId) && (
          <details className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.03)] print:hidden">
            <summary className="cursor-pointer bg-[#FAFBFD] px-5 py-3.5 text-sm font-semibold text-[#0F172A]">
              {tFinance("correctReceipt")}
            </summary>
            <div className="p-4 sm:p-5">
              <FinanceForm
                operation="correction"
                record={{
                  id,
                  amount: omrInput(record.amountBaisa),
                  method: "method" in record ? record.method : undefined,
                }}
              />
            </div>
          </details>
        )}

      {legal && record.kind === "LEGAL" && !record.isDeleted && (
        <>
          {can(actor, "finance", "update", record.branchId) && (
            <details className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.03)] print:hidden">
              <summary className="cursor-pointer bg-[#FAFBFD] px-5 py-3.5 text-sm font-semibold text-[#0F172A]">
                {tFinance("editLegalFine")}
              </summary>
              <div className="p-4 sm:p-5">
                <FinanceForm
                  operation="edit"
                  kind="LEGAL"
                  record={{
                    id,
                    amount: omrInput(record.amountBaisa),
                    details: record.details,
                    remarks: record.remarks ?? "",
                    from: formatOmanDateTime(record.dateFrom),
                    to: formatOmanDateTime(record.dateTo),
                  }}
                />
              </div>
            </details>
          )}
          {can(actor, "finance", "delete", record.branchId) && (
            <details className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.03)] print:hidden">
              <summary className="cursor-pointer bg-rose-50/70 px-5 py-3.5 text-sm font-semibold text-rose-800">
                {tFinance("deleteLegalFine")}
              </summary>
              <div className="p-4 sm:p-5">
                <FinanceForm operation="delete" record={{ id, amount: "0" }} />
              </div>
            </details>
          )}
        </>
      )}

      {!!history.length && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-[#64748B]">
            {tFinance("legalFineHistory")}
          </h2>
          {history.map((h) => (
            <details
              key={h.id}
              className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_2px_8px_rgba(15,23,42,0.03)]"
            >
              <summary className="cursor-pointer bg-[#FAFBFD] px-4 py-3 text-xs font-semibold text-[#0F172A] sm:text-sm">
                {translateStatus(tStatus, h.action)} ·{" "}
                {formatOmanDateTime(h.createdAt).replace("T", " ")} · {h.reason}
              </summary>
              <pre className="overflow-auto whitespace-pre-wrap p-4 font-mono text-xs text-[#334155]">
                {JSON.stringify(h.snapshot, null, 2)}
              </pre>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

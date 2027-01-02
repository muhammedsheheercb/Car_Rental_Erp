import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ReportsControls } from "@/components/reports-controls";
import type { ReportBadgeTone, ReportSummaryCard } from "@/features/reports/definitions";
import { loadReport } from "@/features/reports/service";
import { can, requireIdentity } from "@/lib/auth";
import {
  translateReportColumn,
  translateReportSummary,
  translateSafe,
  translateStatus,
} from "@/lib/i18n-helpers";

function badgeClass(tone: ReportBadgeTone): string {
  switch (tone) {
    case "emerald":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "sky":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "amber":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "red":
      return "border-rose-200 bg-rose-50 text-rose-700";
    case "violet":
      return "border-violet-200 bg-violet-50 text-violet-800";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

function summaryValueClass(tone: ReportSummaryCard["tone"]): string {
  switch (tone) {
    case "accent":
      return "text-[#8A6830]";
    case "emerald":
      return "text-emerald-700";
    case "amber":
      return "text-amber-800";
    case "red":
      return "text-rose-700";
    default:
      return "text-[#0F172A]";
  }
}

function alignClass(align?: "start" | "center" | "end"): string {
  if (align === "end") return "text-end";
  if (align === "center") return "text-center";
  return "text-start";
}

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    report?: string;
    q?: string;
    branchId?: string;
    status?: string;
    paymentMode?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const [actor, { locale }, query, tReports, tCommon, tStatus, tActivity] = await Promise.all([
    requireIdentity(),
    params,
    searchParams,
    getTranslations("reports"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("activity"),
  ]);
  if (!can(actor, "reports", "read")) redirect(`/${locale}/forbidden`);

  const requestedPage = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const data = await loadReport(
    actor,
    locale,
    {
      report: query.report,
      q: query.q,
      branchId: query.branchId,
      status: query.status,
      paymentMode: query.paymentMode,
      from: query.from,
      to: query.to,
      page: requestedPage,
    },
    "page",
  );

  const canPrint = can(actor, "reports", "print");
  const canExport = can(actor, "reports", "export");
  const slug = data.definition.slug;
  const reportTitle = translateSafe(tReports, `catalog.${slug}.title`, data.definition.title);
  const reportDescription = translateSafe(
    tReports,
    `catalog.${slug}.description`,
    data.definition.description,
  );

  const translateSummaryValue = (card: ReportSummaryCard) => {
    if (card.label !== "Visibility Scope") return card.value;
    if (card.value === "Super Admin") return tStatus("SUPER_ADMIN");
    if (card.value === "All Branches") return tCommon("allBranches");
    if (card.value === "Permitted Branches" || card.value === "Permitted Scope") {
      return tActivity("scopeBranchTitle");
    }
    if (card.value === "Own Activity") return tActivity("scopeSelfTitle");
    return card.value;
  };

  const translateSummaryDetail = (detail: string) => {
    const voidMatch = detail.match(/^(\d+) void excluded from OMR totals$/);
    if (voidMatch) return tReports("summaryDetails.voidExcludedDetail", { count: voidMatch[1] });
    const retCancelMatch = detail.match(/^(\d+) returned · (\d+) cancelled$/);
    if (retCancelMatch) {
      return tReports("summaryDetails.returnedCancelledDetail", {
        returned: retCancelMatch[1],
        cancelled: retCancelMatch[2],
      });
    }
    const bookingsMatch = detail.match(/^(\d+) non-cancelled bookings$/);
    if (bookingsMatch) {
      return tReports("summaryDetails.nonCancelledBookingsDetail", { count: bookingsMatch[1] });
    }
    const paybackMatch = detail.match(/^Paybacks\/reversals: (.+)$/);
    if (paybackMatch) {
      return tReports("summaryDetails.paybacksReversalsDetail", { amount: paybackMatch[1] });
    }
    const modeMatch = detail.match(/^Mode: (.+)$/);
    if (modeMatch) {
      return tReports("summaryDetails.modeDetail", {
        mode: translateStatus(tStatus, modeMatch[1]),
      });
    }
    return translateSafe(tReports, `summaryDetails.${detail.replaceAll(".", "")}`, detail);
  };

  const translateCellValue = (colKey: string, text: string, isBadge: boolean) => {
    if (!text || text === "—") return text;
    if (
      isBadge ||
      colKey === "status" ||
      colKey === "mode" ||
      colKey === "paidBy" ||
      colKey === "type" ||
      colKey === "direction" ||
      colKey === "serviceType"
    ) {
      return translateStatus(tStatus, text);
    }
    return text;
  };

  const buildQueryParams = (overrides: { page?: number; includeLocale?: boolean } = {}) => {
    const p = new URLSearchParams();
    p.set("report", data.filters.report);
    if (overrides.includeLocale) p.set("locale", locale);
    if (data.filters.q) p.set("q", data.filters.q);
    if (data.filters.branchId) p.set("branchId", data.filters.branchId);
    if (data.filters.status !== "ALL") p.set("status", data.filters.status);
    if (data.filters.paymentMode !== "ALL") p.set("paymentMode", data.filters.paymentMode);
    if (data.filters.from) p.set("from", data.filters.from);
    if (data.filters.to) p.set("to", data.filters.to);
    if (overrides.page && overrides.page > 1) p.set("page", String(overrides.page));
    return p.toString();
  };

  const pageHref = (page: number) => `/${locale}/reports?${buildQueryParams({ page })}`;
  const printHref = `/${locale}/reports/print?${buildQueryParams()}`;
  const exportHref = `/api/reports/export?${buildQueryParams({ includeLocale: true })}`;

  const rangeStart = data.totalRows ? (data.page - 1) * data.pageSize + 1 : 0;
  const rangeEnd = Math.min(data.totalRows, data.page * data.pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tReports("eyebrow", { number: data.definition.number })}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {reportTitle}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{reportDescription}</p>
        </div>

        <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto sm:pt-1 print:hidden">
          {canExport && (
            <a
              href={exportHref}
              download
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#1E293B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:flex-initial sm:text-sm"
            >
              {tCommon("exportCsv")}
            </a>
          )}
          {canPrint && (
            <Link
              data-keep-light-text
              href={printHref as never}
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:flex-initial sm:text-sm"
            >
              {tReports("printReport")}
            </Link>
          )}
        </div>
      </div>

      <ReportsControls
        definition={data.definition}
        branches={data.branches}
        initialFilters={data.filters}
      />

      {/* Summary Totals */}
      <section
        aria-label={tReports("summaryTotals")}
        className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
      >
        {data.summary.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-4"
          >
            <p className="text-[11px] font-medium text-[var(--muted)] sm:text-xs">
              {translateReportSummary(tReports, card.label)}
            </p>
            <p
              className={`mt-1 font-mono text-base font-bold tabular-nums sm:text-xl ${summaryValueClass(card.tone)}`}
            >
              {translateSummaryValue(card)}
            </p>
            {card.detail && (
              <p className="mt-1 text-[11px] text-[var(--muted)]">
                {translateSummaryDetail(card.detail)}
              </p>
            )}
          </div>
        ))}
      </section>

      {/* Report Table */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-1 border-b border-[var(--edge)] bg-[#FAFBFD] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#0F172A]">{reportTitle}</h2>
            <p className="text-xs text-[var(--muted)]">
              {data.totalRows
                ? tReports("matchingCount", {
                    start: rangeStart,
                    end: rangeEnd,
                    total: data.totalRows,
                  })
                : tReports("zeroMatching")}{" "}
              · {tReports("allTimestampsOman")}
            </p>
          </div>
          <span className="shrink-0 text-xs font-medium tabular-nums text-[var(--muted)]">
            {tCommon("pageOf", { page: data.page, total: data.totalPages })} (
            {tCommon("perPage", { count: data.pageSize })})
          </span>
        </div>

        {/* Mobile Cards (Zero Horizontal Scroll) */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {data.rows.map((row) => (
            <article
              key={row.id}
              className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--edge)] bg-white p-3.5 text-xs shadow-[0_2px_8px_rgba(15,23,42,0.06)]"
            >
              {data.columns.map((col, colIdx) => {
                const cell = row.cells[col.key] ?? { text: "—" };
                const displayText = translateCellValue(col.key, cell.text, Boolean(cell.badgeTone));
                return (
                  <div
                    key={col.key}
                    className={`min-w-0 ${colIdx === 0 ? "col-span-2 border-b border-[var(--edge)] pb-2" : ""}`}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {translateReportColumn(tReports, col.label)}
                    </p>
                    <div
                      className={`mt-0.5 break-words ${col.mono ? "font-mono tabular-nums" : ""}`}
                    >
                      {cell.badgeTone ? (
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 font-sans text-[11px] font-semibold ${badgeClass(cell.badgeTone)}`}
                        >
                          {displayText}
                        </span>
                      ) : cell.href ? (
                        <Link
                          href={cell.href as never}
                          className="font-semibold text-[#8A6830] hover:underline"
                        >
                          {displayText}
                        </Link>
                      ) : (
                        <span className="font-medium text-[#0F172A]">{displayText}</span>
                      )}
                      {cell.subtext && (
                        <p className="mt-0.5 font-sans text-[10.5px] text-[var(--muted)]">
                          {cell.subtext}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </article>
          ))}
          {!data.rows.length && (
            <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tReports("noMatching", { title: reportTitle })}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="min-w-[60rem] w-full text-sm">
            <thead className="border-b border-[var(--edge)] bg-[var(--raised)] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                {data.columns.map((col) => (
                  <th key={col.key} className={`px-4 py-3 ${alignClass(col.align)}`}>
                    {translateReportColumn(tReports, col.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {data.rows.map((row) => (
                <tr key={row.id} className="align-top transition-colors hover:bg-[#FAF8F4]">
                  {data.columns.map((col) => {
                    const cell = row.cells[col.key] ?? { text: "—" };
                    const displayText = translateCellValue(
                      col.key,
                      cell.text,
                      Boolean(cell.badgeTone),
                    );
                    return (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-xs ${alignClass(col.align)} ${
                          col.mono ? "font-mono tabular-nums" : ""
                        }`}
                      >
                        {cell.badgeTone ? (
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-semibold ${badgeClass(cell.badgeTone)}`}
                          >
                            {displayText}
                          </span>
                        ) : cell.href ? (
                          <Link
                            href={cell.href as never}
                            className="font-semibold text-[#8A6830] hover:underline"
                          >
                            {displayText}
                          </Link>
                        ) : (
                          <span className="text-[#0F172A]">{displayText}</span>
                        )}
                        {cell.subtext && (
                          <p className="mt-0.5 font-sans text-[11px] text-[var(--muted)]">
                            {cell.subtext}
                          </p>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {!data.rows.length && (
            <p className="p-8 text-center text-sm text-[var(--muted)]">
              {tReports("noMatching", { title: reportTitle })}
            </p>
          )}
        </div>

        {/* Consistent Pagination Footer */}
        {data.totalRows > 0 && (
          <nav
            aria-label={reportTitle}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm"
          >
            <span className="tabular-nums text-[var(--muted)]">
              {tCommon("showingRange", {
                start: rangeStart,
                end: rangeEnd,
                total: data.totalRows,
              })}
            </span>
            <div className="flex items-center gap-2">
              {data.page > 1 ? (
                <Link
                  href={pageHref(data.page - 1) as never}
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
              <span className="px-1 tabular-nums text-[var(--muted)]">
                {tCommon("pageOf", { page: data.page, total: data.totalPages })}
              </span>
              {data.page < data.totalPages ? (
                <Link
                  href={pageHref(data.page + 1) as never}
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

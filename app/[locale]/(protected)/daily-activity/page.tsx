import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DailyActivityControls } from "@/components/daily-activity-controls";
import {
  type ActivityScopeMode,
  type ActivityTone,
  canAccessDailyActivity,
} from "@/features/daily-activity/calculations";
import { loadDailyActivity } from "@/features/daily-activity/service";
import { formatOmanDateTimeDisplay } from "@/features/ledger/calculations";
import { requireIdentity } from "@/lib/auth";
import { translateSafe } from "@/lib/i18n-helpers";

function toneBadgeClass(tone: ActivityTone): string {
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

function toneAccentClass(tone: ActivityTone): string {
  switch (tone) {
    case "emerald":
      return "border-s-emerald-500";
    case "sky":
      return "border-s-sky-500";
    case "amber":
      return "border-s-amber-500";
    case "red":
      return "border-s-rose-500";
    case "violet":
      return "border-s-violet-500";
    default:
      return "border-s-slate-300";
  }
}

export default async function DailyActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    branchId?: string;
    userId?: string;
    from?: string;
    to?: string;
    activityType?: string;
    page?: string;
  }>;
}) {
  const [actor, { locale }, query, tActivity, tCommon] = await Promise.all([
    requireIdentity(),
    params,
    searchParams,
    getTranslations("activity"),
    getTranslations("common"),
  ]);
  if (!canAccessDailyActivity(actor)) redirect(`/${locale}/forbidden`);

  const requestedPage = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const data = await loadDailyActivity(actor, locale, {
    q: query.q,
    branchId: query.branchId,
    userId: query.userId,
    from: query.from,
    to: query.to,
    activityType: query.activityType,
    page: requestedPage,
  });

  const scopeLabel = (scopeMode: ActivityScopeMode) => {
    switch (scopeMode) {
      case "ALL":
        return { title: tActivity("scopeAllTitle"), subtitle: tActivity("scopeAllSubtitle") };
      case "BRANCH_ADMIN":
        return { title: tActivity("scopeBranchTitle"), subtitle: tActivity("scopeBranchSubtitle") };
      case "SELF":
        return { title: tActivity("scopeSelfTitle"), subtitle: tActivity("scopeSelfSubtitle") };
    }
  };
  const scope = scopeLabel(data.scopeMode);
  const rangeStart = data.totalMatching ? (data.page - 1) * data.pageSize + 1 : 0;
  const rangeEnd = Math.min(data.totalMatching, data.page * data.pageSize);

  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (data.filters.q) p.set("q", data.filters.q);
    if (data.filters.branchId) p.set("branchId", data.filters.branchId);
    if (data.filters.userId) p.set("userId", data.filters.userId);
    if (data.filters.from) p.set("from", data.filters.from);
    if (data.filters.to) p.set("to", data.filters.to);
    if (data.filters.activityType && data.filters.activityType !== "ALL") {
      p.set("activityType", data.filters.activityType);
    }
    if (page > 1) p.set("page", String(page));
    return `/${locale}/daily-activity${p.size ? `?${p.toString()}` : ""}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tActivity("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tActivity("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tActivity("subtitle")}</p>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#64748B] shadow-sm">
          {data.totalMatching
            ? tActivity("matchingCount", {
                start: rangeStart,
                end: rangeEnd,
                total: data.totalMatching,
              })
            : tActivity("zeroMatching")}{" "}
          · {tCommon("pageOf", { page: data.page, total: data.totalPages })}
        </span>
      </div>

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#64748B]">{tActivity("matchingActivities")}</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
            {data.totalMatching}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {tCommon("perPage", { count: data.pageSize })} ·{" "}
            {tActivity("pagesCount", { count: data.totalPages })}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6D5B8] bg-[#FDF9F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#7A5922]">{tActivity("todayOman")}</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#8A6420]">
            {data.todayCount}
          </p>
          <p className="mt-1 text-xs text-[#7A5922]/80">{tActivity("todaySubtitle")}</p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-emerald-800">{tActivity("activeUsers")}</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {data.distinctActors}
          </p>
          <p className="mt-1 text-xs text-emerald-800/80">{tActivity("activeUsersSubtitle")}</p>
        </div>

        <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <p className="text-xs font-medium text-[#64748B]">{tActivity("visibilityScope")}</p>
          <p className="mt-1 text-sm font-bold text-[#0F172A] sm:text-base">{scope.title}</p>
          <p className="mt-1 text-xs text-[#64748B]">{scope.subtitle}</p>
        </div>
      </section>

      <DailyActivityControls
        scopeMode={data.scopeMode}
        allowedEvents={data.allowedEvents}
        branches={data.branches}
        users={data.users}
        initialFilters={data.filters}
      />

      {/* Chronological Activity Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-2 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] sm:text-lg">
              {tActivity("feedTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">{tActivity("feedSubtitle")}</p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#475569]">
            {tCommon("pageOf", { page: data.page, total: data.totalPages })}
          </span>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="min-w-[58rem] w-full text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th className="px-4 py-3 text-start">{tCommon("dateTimeOman")}</th>
                <th className="px-3 py-3 text-start">{tActivity("activityCol")}</th>
                <th className="px-3 py-3 text-start">{tActivity("actorCol")}</th>
                <th className="px-3 py-3 text-start">{tCommon("branch")}</th>
                <th className="px-4 py-3 text-start">{tActivity("entityDetailsCol")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {data.entries.map((entry) => (
                <tr key={entry.id} className="align-top transition-colors hover:bg-[#FAF8F4]">
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-[#64748B]">
                    {formatOmanDateTimeDisplay(entry.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneBadgeClass(entry.tone)}`}
                    >
                      {translateSafe(tActivity, `events.${entry.event}`, entry.label)}
                    </span>
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      {translateSafe(
                        tActivity,
                        `categories.${entry.category}`,
                        entry.categoryLabel,
                      )}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <p className="font-semibold text-[#0F172A]">
                      {entry.actorName === "System / Guest"
                        ? tCommon("systemGuest")
                        : entry.actorName === "Former user"
                          ? tCommon("formerUser")
                          : entry.actorName}
                    </p>
                    {entry.actorUsername && (
                      <p className="font-mono text-xs text-[#64748B]">@{entry.actorUsername}</p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    {entry.branchName ? (
                      <>
                        <p className="text-sm font-medium text-[#0F172A]">{entry.branchName}</p>
                        {entry.branchCode && (
                          <p className="font-mono text-xs text-[#64748B]">{entry.branchCode}</p>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-[#94A3B8]">{tCommon("globalSystem")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] font-medium text-[#475569]">
                        {translateSafe(
                          tActivity,
                          `entities.${entry.entityType}`,
                          entry.entityLabel,
                        )}
                      </span>
                      <span className="text-sm text-[#334155]">{entry.summary}</span>
                      {entry.href && (
                        <Link
                          href={entry.href as never}
                          className="text-xs font-semibold text-[#8A6420] hover:underline"
                        >
                          {tActivity("openLink")}
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 lg:hidden">
          {data.entries.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${toneAccentClass(entry.tone)}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${toneBadgeClass(entry.tone)}`}
                  >
                    {translateSafe(tActivity, `events.${entry.event}`, entry.label)}
                  </span>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {translateSafe(tActivity, `categories.${entry.category}`, entry.categoryLabel)}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                  {formatOmanDateTimeDisplay(entry.createdAt)}
                </span>
              </div>
              <p className="mt-2 text-sm text-[#0F172A]">{entry.summary}</p>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] px-2.5 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-[#0F172A]">
                    {entry.actorName === "System / Guest"
                      ? tCommon("systemGuest")
                      : entry.actorName === "Former user"
                        ? tCommon("formerUser")
                        : entry.actorName}
                  </span>
                  <span className="mx-1.5 text-[#CBD5E1]">·</span>
                  <span className="text-[#475569]">
                    {entry.branchName ?? tCommon("globalSystem")}
                  </span>
                </div>
                {entry.href && (
                  <Link
                    href={entry.href as never}
                    className="shrink-0 font-semibold text-[#8A6420] hover:underline"
                  >
                    {tActivity("openLink")} →
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>

        {!data.entries.length && (
          <p className="p-8 text-center text-sm text-[#64748B]">{tActivity("noEntries")}</p>
        )}

        {data.totalMatching > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5 text-xs text-[#64748B] sm:flex-row">
            <span>
              {tCommon("showingRange", {
                start: rangeStart,
                end: rangeEnd,
                total: data.totalMatching,
              })}
            </span>
            <nav aria-label={tActivity("title")} className="flex items-center gap-2">
              {data.page > 1 ? (
                <Link
                  href={pageHref(data.page - 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                >
                  {tCommon("previous")}
                </Link>
              ) : (
                <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                  {tCommon("previous")}
                </span>
              )}
              <span className="px-1 font-medium text-[#475569]">
                {tCommon("pageOf", { page: data.page, total: data.totalPages })}
              </span>
              {data.page < data.totalPages ? (
                <Link
                  href={pageHref(data.page + 1) as never}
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

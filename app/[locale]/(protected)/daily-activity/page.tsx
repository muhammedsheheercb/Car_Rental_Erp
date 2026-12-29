import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Fragment } from "react";
import { DailyActivityControls } from "@/components/daily-activity-controls";
import {
  type ActivityScopeMode,
  type ActivityTone,
  canAccessDailyActivity,
} from "@/features/daily-activity/calculations";
import { loadDailyActivity } from "@/features/daily-activity/service";
import { formatOmanDateTimeDisplay } from "@/features/ledger/calculations";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { requireIdentity } from "@/lib/auth";
import { translateSafe } from "@/lib/i18n-helpers";

function toneStyles(tone: ActivityTone): { badge: string; dot: string } {
  switch (tone) {
    case "emerald":
      return {
        badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
        dot: "bg-emerald-500",
      };
    case "sky":
      return {
        badge: "border-sky-200 bg-sky-50 text-sky-800",
        dot: "bg-sky-500",
      };
    case "amber":
      return {
        badge: "border-amber-200 bg-amber-50 text-amber-800",
        dot: "bg-amber-500",
      };
    case "red":
      return {
        badge: "border-rose-200 bg-rose-50 text-rose-800",
        dot: "bg-rose-500",
      };
    case "violet":
      return {
        badge: "border-violet-200 bg-violet-50 text-violet-800",
        dot: "bg-violet-500",
      };
    default:
      return {
        badge: "border-slate-200 bg-slate-100 text-slate-700",
        dot: "bg-slate-400",
      };
  }
}

function actorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatOmanDayHeading(dayKey: string, todayKey: string, yesterdayKey: string): string {
  const dateObj = new Date(`${dayKey}T12:00:00+04:00`);
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Muscat",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(dateObj);
  if (dayKey === todayKey) return `Today · ${formatted}`;
  if (dayKey === yesterdayKey) return `Yesterday · ${formatted}`;
  return formatted;
}

function formatOmanTimeOnly(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Muscat",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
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

  const now = new Date();
  const todayKey = formatOmanDateTime(now).slice(0, 10);
  const yesterdayKey = formatOmanDateTime(new Date(now.getTime() - 86_400_000)).slice(0, 10);

  // Group entries by Oman calendar day while preserving newest-first order
  const groupedDays: {
    dayKey: string;
    heading: string;
    items: typeof data.entries;
  }[] = [];
  for (const entry of data.entries) {
    const dayKey = formatOmanDateTime(entry.createdAt).slice(0, 10);
    const lastGroup = groupedDays[groupedDays.length - 1];
    if (lastGroup && lastGroup.dayKey === dayKey) {
      lastGroup.items.push(entry);
    } else {
      groupedDays.push({
        dayKey,
        heading: formatOmanDayHeading(dayKey, todayKey, yesterdayKey),
        items: [entry],
      });
    }
  }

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

  const resolveActorDisplay = (actorName: string) => {
    if (actorName === "System / Guest") return tCommon("systemGuest");
    if (actorName === "Former user") return tCommon("formerUser");
    return actorName;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-ink)]">
            {tActivity("eyebrow")}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            {tActivity("title")}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">{tActivity("subtitle")}</p>
        </div>
        <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-[var(--edge)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--muted)] shadow-2xs sm:self-auto">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
          <span>
            {data.totalMatching
              ? tActivity("matchingCount", {
                  start: rangeStart,
                  end: rangeEnd,
                  total: data.totalMatching,
                })
              : tActivity("zeroMatching")}
          </span>
        </div>
      </header>

      {/* KPI Summary Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              {tActivity("matchingActivities")}
            </p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <path
                  d="M4 5h12M4 10h12M4 15h8"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--ink)]">
            {data.totalMatching}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {tCommon("perPage", { count: data.pageSize })} ·{" "}
            {tActivity("pagesCount", { count: data.totalPages })}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              {tActivity("todayOman")}
            </p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.75" />
                <path
                  d="M10 6.5V10l2.5 1.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--accent-ink)]">
            {data.todayCount}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">{tActivity("todaySubtitle")}</p>
        </div>

        <div className="rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              {tActivity("activeUsers")}
            </p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <circle cx="10" cy="7" r="3" stroke="currentColor" strokeWidth="1.75" />
                <path
                  d="M4.5 16c.8-2.4 2.9-3.75 5.5-3.75s4.7 1.35 5.5 3.75"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--ink)]">
            {data.distinctActors}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">{tActivity("activeUsersSubtitle")}</p>
        </div>

        <div className="rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              {tActivity("visibilityScope")}
            </p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <path
                  d="M10 3l6 2.5v4.2c0 3.5-2.5 6.4-6 7.3-3.5-.9-6-3.8-6-7.3V5.5L10 3z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </div>
          <p className="mt-2 text-base font-bold text-[var(--ink)]">{scope.title}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">{scope.subtitle}</p>
        </div>
      </section>

      {/* Organized Filters */}
      <DailyActivityControls
        scopeMode={data.scopeMode}
        allowedEvents={data.allowedEvents}
        branches={data.branches}
        users={data.users}
        initialFilters={data.filters}
      />

      {/* Chronological Activity Feed (Grouped by Oman Day) */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-[var(--surface)] shadow-xs">
        <div className="flex flex-col gap-2 border-b border-[var(--edge)] bg-[var(--raised)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">{tActivity("feedTitle")}</h2>
            <p className="text-xs text-[var(--muted)]">{tActivity("feedSubtitle")}</p>
          </div>
          <span className="inline-flex self-start rounded-md border border-[var(--edge)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--muted)] sm:self-auto">
            {tCommon("pageOf", { page: data.page, total: data.totalPages })}
          </span>
        </div>

        {!data.entries.length ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
                <path
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <p className="mt-3 text-sm font-medium text-[var(--ink)]">{tActivity("noEntries")}</p>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table View */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[54rem] border-collapse text-sm">
                <thead className="border-b border-[var(--edge)] bg-white text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  <tr>
                    <th className="w-32 px-4 py-3 text-start">{tCommon("dateTimeOman")}</th>
                    <th className="w-52 px-4 py-3 text-start">{tActivity("activityCol")}</th>
                    <th className="w-48 px-4 py-3 text-start">{tActivity("actorCol")}</th>
                    <th className="w-40 px-4 py-3 text-start">{tCommon("branch")}</th>
                    <th className="px-4 py-3 text-start">{tActivity("entityDetailsCol")}</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedDays.map((group) => (
                    <Fragment key={group.dayKey}>
                      <tr className="border-y border-[var(--edge)] bg-slate-50/90">
                        <td colSpan={5} className="px-4 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                              {group.heading}
                            </span>
                            <span className="rounded-full border border-[var(--edge)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                              {group.items.length}
                            </span>
                          </div>
                        </td>
                      </tr>
                      {group.items.map((entry) => {
                        const tone = toneStyles(entry.tone);
                        const actorDisplay = resolveActorDisplay(entry.actorName);
                        return (
                          <tr
                            key={entry.id}
                            className="border-b border-[var(--edge)]/70 align-top transition-colors hover:bg-slate-50/70"
                          >
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <p className="font-mono text-sm font-semibold text-[var(--ink)]">
                                {formatOmanTimeOnly(entry.createdAt)}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                                {formatOmanDateTimeDisplay(entry.createdAt).split(" ")[0]}
                              </p>
                            </td>

                            <td className="whitespace-nowrap px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone.badge}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                                {translateSafe(tActivity, `events.${entry.event}`, entry.label)}
                              </span>
                              <p className="mt-1 text-[11px] font-medium text-[var(--muted)]">
                                {translateSafe(
                                  tActivity,
                                  `categories.${entry.category}`,
                                  entry.categoryLabel,
                                )}
                              </p>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-700">
                                  {actorInitials(actorDisplay)}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-[var(--ink)]">
                                    {actorDisplay}
                                  </p>
                                  {entry.actorUsername && (
                                    <p className="truncate font-mono text-[11px] text-[var(--muted)]">
                                      @{entry.actorUsername}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-4 py-3.5">
                              {entry.branchName ? (
                                <div>
                                  <p className="text-sm font-medium text-[var(--ink)]">
                                    {entry.branchName}
                                  </p>
                                  {entry.branchCode && (
                                    <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                                      {entry.branchCode}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-block rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-[var(--muted)]">
                                  {tCommon("globalSystem")}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                      {translateSafe(
                                        tActivity,
                                        `entities.${entry.entityType}`,
                                        entry.entityLabel,
                                      )}
                                    </span>
                                  </div>
                                  <p className="break-words text-sm leading-snug text-[var(--ink)]">
                                    {entry.summary}
                                  </p>
                                </div>
                                {entry.href && (
                                  <Link
                                    href={entry.href as never}
                                    className="inline-flex shrink-0 items-center rounded-lg border border-[var(--edge)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[#fdf8ed] hover:text-[var(--accent-ink)]"
                                  >
                                    {tActivity("openLink")}
                                  </Link>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Feed View */}
            <div className="divide-y divide-[var(--edge)] md:hidden">
              {groupedDays.map((group) => (
                <div key={group.dayKey}>
                  <div className="flex items-center justify-between gap-2 bg-slate-50 px-4 py-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                      <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                      {group.heading}
                    </span>
                    <span className="rounded-full border border-[var(--edge)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                      {group.items.length}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--edge)]/70">
                    {group.items.map((entry) => {
                      const tone = toneStyles(entry.tone);
                      const actorDisplay = resolveActorDisplay(entry.actorName);
                      return (
                        <article key={entry.id} className="space-y-2.5 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone.badge}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                                {translateSafe(tActivity, `events.${entry.event}`, entry.label)}
                              </span>
                              <p className="mt-1 text-[11px] font-medium text-[var(--muted)]">
                                {translateSafe(
                                  tActivity,
                                  `categories.${entry.category}`,
                                  entry.categoryLabel,
                                )}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold text-[var(--muted)]">
                              {formatOmanTimeOnly(entry.createdAt)}
                            </span>
                          </div>

                          <div className="rounded-xl border border-[var(--edge)]/80 bg-[var(--raised)] p-3">
                            <span className="inline-flex rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {translateSafe(
                                tActivity,
                                `entities.${entry.entityType}`,
                                entry.entityLabel,
                              )}
                            </span>
                            <p className="mt-1.5 break-words text-sm text-[var(--ink)]">
                              {entry.summary}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-[var(--ink)]">{actorDisplay}</span>
                              {entry.actorUsername && (
                                <span className="font-mono">@{entry.actorUsername}</span>
                              )}
                              <span>·</span>
                              <span>
                                {entry.branchName
                                  ? `${entry.branchName}${entry.branchCode ? ` (${entry.branchCode})` : ""}`
                                  : tCommon("globalSystem")}
                              </span>
                            </div>
                            {entry.href && (
                              <Link
                                href={entry.href as never}
                                className="inline-flex items-center rounded-lg border border-[var(--edge)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent-ink)]"
                              >
                                {tActivity("openLink")}
                              </Link>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination */}
        {data.totalPages > 1 && (
          <nav
            aria-label={tActivity("title")}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[var(--raised)] px-4 py-3 text-sm sm:px-5"
          >
            <span className="text-xs font-medium text-[var(--muted)]">
              {tCommon("showingRange", {
                start: rangeStart,
                end: rangeEnd,
                total: data.totalMatching,
              })}
            </span>
            <div className="flex items-center gap-2">
              {data.page > 1 && (
                <Link
                  href={pageHref(data.page - 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[#fdf8ed] hover:text-[var(--accent-ink)]"
                >
                  {tCommon("previous")}
                </Link>
              )}
              <span className="px-2 text-xs font-medium text-[var(--muted)]">
                {tCommon("pageOf", { page: data.page, total: data.totalPages })}
              </span>
              {data.page < data.totalPages && (
                <Link
                  href={pageHref(data.page + 1) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[#fdf8ed] hover:text-[var(--accent-ink)]"
                >
                  {tCommon("next")}
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}

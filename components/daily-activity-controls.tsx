"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Search } from "@/components/erp-icons";
import { InlineLoadingBar } from "@/components/loading-ui";
import { OmanDateTimePicker } from "@/components/oman-datetime-picker";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_EVENT_META,
  type ActivityCategory,
  type ActivityEvent,
  type ActivityScopeMode,
} from "@/features/daily-activity/calculations";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { translateSafe } from "@/lib/i18n-helpers";

type BranchOption = { id: string; name: string; code: string };
type UserOption = { id: string; displayName: string; username: string };

export function DailyActivityControls({
  scopeMode,
  allowedEvents,
  branches,
  users,
  initialFilters,
}: {
  scopeMode: ActivityScopeMode;
  allowedEvents: ActivityEvent[];
  branches: BranchOption[];
  users: UserOption[];
  initialFilters: {
    q: string;
    branchId: string;
    userId: string;
    from: string;
    to: string;
    activityType: string;
  };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const tActivity = useTranslations("activity");
  const tCommon = useTranslations("common");
  const [pending, startTransition] = useTransition();

  const [q, setQ] = useState(initialFilters.q);
  const [branchId, setBranchId] = useState(initialFilters.branchId);
  const [userId, setUserId] = useState(initialFilters.userId);
  const [from, setFrom] = useState(initialFilters.from);
  const [to, setTo] = useState(initialFilters.to);
  const [activityType, setActivityType] = useState(initialFilters.activityType);

  useEffect(() => {
    setQ(initialFilters.q);
    setBranchId(initialFilters.branchId);
    setUserId(initialFilters.userId);
    setFrom(initialFilters.from);
    setTo(initialFilters.to);
    setActivityType(initialFilters.activityType);
  }, [
    initialFilters.q,
    initialFilters.branchId,
    initialFilters.userId,
    initialFilters.from,
    initialFilters.to,
    initialFilters.activityType,
  ]);

  const availableCategories = useMemo(() => {
    const allowedCats = new Set(allowedEvents.map((e) => ACTIVITY_EVENT_META[e].category));
    return ACTIVITY_CATEGORIES.filter(
      (cat): cat is Exclude<ActivityCategory, "ALL"> => cat !== "ALL" && allowedCats.has(cat),
    );
  }, [allowedEvents]);

  const navigateWith = (nextState: {
    q: string;
    branchId: string;
    userId: string;
    from: string;
    to: string;
    activityType: string;
  }) => {
    const params = new URLSearchParams();
    const trimmedQ = nextState.q.trim();
    if (trimmedQ) params.set("q", trimmedQ);
    if (nextState.branchId) params.set("branchId", nextState.branchId);
    if (scopeMode !== "SELF" && nextState.userId) params.set("userId", nextState.userId);
    let nextFrom = nextState.from;
    let nextTo = nextState.to;
    if (nextFrom && nextTo && nextFrom > nextTo) {
      [nextFrom, nextTo] = [nextTo, nextFrom];
    }
    if (nextFrom) params.set("from", nextFrom);
    if (nextTo) params.set("to", nextTo);
    if (nextState.activityType && nextState.activityType !== "ALL") {
      params.set("activityType", nextState.activityType);
    }
    startTransition(() => {
      router.push(`${pathname}${params.size ? `?${params.toString()}` : ""}` as never);
    });
  };

  const apply = (event: React.FormEvent) => {
    event.preventDefault();
    navigateWith({ q, branchId, userId, from, to, activityType });
  };

  const clearAll = () => {
    setQ("");
    setBranchId("");
    setUserId("");
    setFrom("");
    setTo("");
    setActivityType("ALL");
    startTransition(() => {
      router.push(pathname as never);
    });
  };

  const applyDatePreset = (preset: "today" | "7d" | "month" | "all") => {
    if (preset === "all") {
      setFrom("");
      setTo("");
      navigateWith({ q, branchId, userId, from: "", to: "", activityType });
      return;
    }
    const now = new Date();
    const todayStr = formatOmanDateTime(now).slice(0, 10);
    let nextFrom = `${todayStr}T00:00`;
    const nextTo = `${todayStr}T23:59`;
    if (preset === "7d") {
      const start = new Date(now.getTime() - 6 * 86_400_000);
      nextFrom = `${formatOmanDateTime(start).slice(0, 10)}T00:00`;
    } else if (preset === "month") {
      nextFrom = `${todayStr.slice(0, 7)}-01T00:00`;
    }
    setFrom(nextFrom);
    setTo(nextTo);
    navigateWith({ q, branchId, userId, from: nextFrom, to: nextTo, activityType });
  };

  const hasFilters = Boolean(
    initialFilters.q ||
      initialFilters.branchId ||
      initialFilters.userId ||
      initialFilters.from ||
      initialFilters.to ||
      initialFilters.activityType !== "ALL",
  );

  const fieldClass =
    "min-h-10 min-w-0 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15";

  return (
    <form
      onSubmit={apply}
      aria-busy={pending}
      className="space-y-4 rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_6px_24px_rgba(15,23,42,0.04)] sm:p-5"
    >
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
          <span>{tActivity("keywordSearch")}</span>
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              name="q"
              maxLength={120}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tActivity("searchPlaceholder")}
              aria-label={tActivity("keywordSearch")}
              className={`${fieldClass} ps-9 placeholder:text-[#94A3B8]`}
            />
          </div>
        </label>

        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
          <span>{tCommon("branch")}</span>
          <select
            name="branchId"
            aria-label={tCommon("branch")}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className={fieldClass}
          >
            <option value="">
              {scopeMode === "ALL" ? tCommon("allBranches") : tCommon("allPermittedBranches")}
            </option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name} · {branch.code}
              </option>
            ))}
          </select>
        </label>

        <div className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
          <label htmlFor="activityUser">{tCommon("user")}</label>
          {scopeMode === "SELF" ? (
            <select
              id="activityUser"
              name="userId"
              aria-label={tCommon("user")}
              value={users[0]?.id ?? ""}
              disabled
              className="min-h-10 min-w-0 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#64748B]"
            >
              <option value={users[0]?.id ?? ""}>
                {users[0]
                  ? tActivity("ownActivityOption", { name: users[0].displayName })
                  : tActivity("scopeSelfTitle")}
              </option>
            </select>
          ) : (
            <select
              id="activityUser"
              name="userId"
              aria-label={tCommon("user")}
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className={fieldClass}
            >
              <option value="">
                {scopeMode === "ALL" ? tCommon("allUsers") : tCommon("allPermittedUsers")}
              </option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.displayName} (@{user.username})
                </option>
              ))}
            </select>
          )}
        </div>

        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[#475569]">
          <span>{tActivity("activityType")}</span>
          <select
            name="activityType"
            aria-label={tActivity("activityType")}
            value={activityType}
            onChange={(e) => setActivityType(e.target.value)}
            className={fieldClass}
          >
            <option value="ALL">{tActivity("allActivityTypes")}</option>
            {availableCategories.length > 0 && (
              <optgroup label={tActivity("byCategory")}>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {translateSafe(tActivity, `categories.${cat}`, ACTIVITY_CATEGORY_LABELS[cat])}
                  </option>
                ))}
              </optgroup>
            )}
            {allowedEvents.length > 0 && (
              <optgroup label={tActivity("byAction")}>
                {allowedEvents.map((ev) => (
                  <option key={ev} value={ev}>
                    {translateSafe(tActivity, `events.${ev}`, ACTIVITY_EVENT_META[ev].label)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
        <OmanDateTimePicker
          id="activityFrom"
          name="from"
          label={tCommon("fromDateTime")}
          value={from}
          onChange={(nextFrom) => {
            setFrom(nextFrom);
            if (nextFrom && to && nextFrom > to) setTo("");
          }}
        />

        <OmanDateTimePicker
          id="activityTo"
          name="to"
          label={tCommon("toDateTime")}
          value={to}
          onChange={setTo}
          min={from || undefined}
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={pending}
            data-keep-light-text
            className="min-h-10 flex-1 rounded-xl bg-[#9A742E] px-5 text-sm font-semibold text-white transition hover:bg-[#846224] disabled:opacity-60 sm:flex-none"
          >
            {pending ? tCommon("filtering") : tCommon("applyFilters")}
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              disabled={pending}
              className="min-h-10 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-medium text-[#475569] transition hover:bg-[#F8FAFC]"
            >
              {tCommon("clear")}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--edge)] pt-3 text-xs">
        <span className="font-medium text-[#64748B]">{tCommon("quickRange")}</span>
        <button
          type="button"
          onClick={() => applyDatePreset("today")}
          className="min-h-8 rounded-full border border-[#E2E8F0] bg-[#FAFBFD] px-3 font-medium text-[#475569] transition hover:border-[#9A742E]/50 hover:bg-[#FDF9F0] hover:text-[#7A5922]"
        >
          {tCommon("today")}
        </button>
        <button
          type="button"
          onClick={() => applyDatePreset("7d")}
          className="min-h-8 rounded-full border border-[#E2E8F0] bg-[#FAFBFD] px-3 font-medium text-[#475569] transition hover:border-[#9A742E]/50 hover:bg-[#FDF9F0] hover:text-[#7A5922]"
        >
          {tCommon("last7Days")}
        </button>
        <button
          type="button"
          onClick={() => applyDatePreset("month")}
          className="min-h-8 rounded-full border border-[#E2E8F0] bg-[#FAFBFD] px-3 font-medium text-[#475569] transition hover:border-[#9A742E]/50 hover:bg-[#FDF9F0] hover:text-[#7A5922]"
        >
          {tCommon("thisMonth")}
        </button>
        {(from || to) && (
          <button
            type="button"
            onClick={() => applyDatePreset("all")}
            className="min-h-8 rounded-full border border-[#E2E8F0] bg-white px-3 font-medium text-[#64748B] transition hover:border-[#94A3B8] hover:text-[#0F172A]"
          >
            {tCommon("allTime")}
          </button>
        )}
      </div>
      <InlineLoadingBar pending={pending} />
    </form>
  );
}

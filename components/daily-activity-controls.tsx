"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useTransition } from "react";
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

type FilterState = {
  q: string;
  branchId: string;
  userId: string;
  from: string;
  to: string;
  activityType: string;
};

function getDatePresetBounds(preset: "today" | "7d" | "month"): { from: string; to: string } {
  const now = new Date();
  const todayStr = formatOmanDateTime(now).slice(0, 10);
  const to = `${todayStr}T23:59`;
  if (preset === "7d") {
    const start = new Date(now.getTime() - 6 * 86_400_000);
    return { from: `${formatOmanDateTime(start).slice(0, 10)}T00:00`, to };
  }
  if (preset === "month") {
    return { from: `${todayStr.slice(0, 7)}-01T00:00`, to };
  }
  return { from: `${todayStr}T00:00`, to };
}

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
  initialFilters: FilterState;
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

  const activePreset = useMemo(() => {
    if (!from && !to) return "all";
    for (const preset of ["today", "7d", "month"] as const) {
      const bounds = getDatePresetBounds(preset);
      if (from === bounds.from && to === bounds.to) return preset;
    }
    return "custom";
  }, [from, to]);

  const navigateWith = (nextState: FilterState) => {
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
    const { from: nextFrom, to: nextTo } = getDatePresetBounds(preset);
    setFrom(nextFrom);
    setTo(nextTo);
    navigateWith({ q, branchId, userId, from: nextFrom, to: nextTo, activityType });
  };

  const selectCategory = (nextType: string) => {
    setActivityType(nextType);
    navigateWith({ q, branchId, userId, from, to, activityType: nextType });
  };

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (initialFilters.q) {
    activeChips.push({
      key: "q",
      label: `"${initialFilters.q}"`,
      onRemove: () => {
        setQ("");
        navigateWith({ ...initialFilters, q: "" });
      },
    });
  }
  if (initialFilters.branchId) {
    const branch = branches.find((b) => b.id === initialFilters.branchId);
    activeChips.push({
      key: "branch",
      label: branch ? `${branch.name} (${branch.code})` : initialFilters.branchId,
      onRemove: () => {
        setBranchId("");
        navigateWith({ ...initialFilters, branchId: "" });
      },
    });
  }
  if (scopeMode !== "SELF" && initialFilters.userId) {
    const user = users.find((u) => u.id === initialFilters.userId);
    activeChips.push({
      key: "user",
      label: user ? `${user.displayName} (@${user.username})` : initialFilters.userId,
      onRemove: () => {
        setUserId("");
        navigateWith({ ...initialFilters, userId: "" });
      },
    });
  }
  if (initialFilters.activityType && initialFilters.activityType !== "ALL") {
    const typeKey = initialFilters.activityType;
    const isCategory = (ACTIVITY_CATEGORIES as readonly string[]).includes(typeKey);
    const label = isCategory
      ? translateSafe(
          tActivity,
          `categories.${typeKey}`,
          ACTIVITY_CATEGORY_LABELS[typeKey as ActivityCategory] ?? typeKey,
        )
      : translateSafe(
          tActivity,
          `events.${typeKey}`,
          ACTIVITY_EVENT_META[typeKey as ActivityEvent]?.label ?? typeKey,
        );
    activeChips.push({
      key: "type",
      label,
      onRemove: () => {
        setActivityType("ALL");
        navigateWith({ ...initialFilters, activityType: "ALL" });
      },
    });
  }
  if (initialFilters.from || initialFilters.to) {
    const rangeText = [
      initialFilters.from ? initialFilters.from.replace("T", " ") : "…",
      initialFilters.to ? initialFilters.to.replace("T", " ") : "…",
    ].join(" → ");
    activeChips.push({
      key: "range",
      label: rangeText,
      onRemove: () => {
        setFrom("");
        setTo("");
        navigateWith({ ...initialFilters, from: "", to: "" });
      },
    });
  }

  const hasFilters = activeChips.length > 0;

  const presetButtonClass = (preset: "today" | "7d" | "month" | "all") =>
    `min-h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
      activePreset === preset
        ? "border-[var(--accent)] bg-[#fdf8ed] text-[var(--accent-ink)] shadow-2xs"
        : "border-[var(--edge)] bg-white text-[var(--muted)] hover:border-slate-300 hover:bg-slate-50 hover:text-[var(--ink)]"
    }`;

  return (
    <form
      onSubmit={apply}
      aria-busy={pending}
      className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-[var(--surface)] shadow-xs"
    >
      {/* Top Bar: Quick Date Presets & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--edge)] bg-[var(--raised)] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            className="h-4 w-4 text-[var(--accent-ink)]"
          >
            <path
              d="M3 5h14M5.5 10h9M8 15h4"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
          <span className="text-sm font-semibold text-[var(--ink)]">{tCommon("applyFilters")}</span>
          {hasFilters && (
            <span
              data-keep-light-text
              className="rounded-full bg-[#0f1c2e] px-2 py-0.5 text-[11px] font-semibold text-[#ffffff]"
            >
              {activeChips.length}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-xs font-medium text-[var(--muted)]">
            {tCommon("quickRange")}
          </span>
          <button
            type="button"
            onClick={() => applyDatePreset("today")}
            className={presetButtonClass("today")}
          >
            {tCommon("today")}
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset("7d")}
            className={presetButtonClass("7d")}
          >
            {tCommon("last7Days")}
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset("month")}
            className={presetButtonClass("month")}
          >
            {tCommon("thisMonth")}
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset("all")}
            className={presetButtonClass("all")}
          >
            {tCommon("allTime")}
          </button>
        </div>
      </div>

      {/* Quick Category Pills */}
      {availableCategories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--edge)] bg-white px-4 py-2.5 sm:flex-wrap sm:px-5">
          <button
            type="button"
            data-keep-light-text={activityType === "ALL" ? "" : undefined}
            onClick={() => selectCategory("ALL")}
            className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              activityType === "ALL"
                ? "border-[#0f1c2e] bg-[#0f1c2e] text-[#ffffff]"
                : "border-[var(--edge)] bg-[var(--raised)] text-[var(--muted)] hover:border-slate-300 hover:text-[var(--ink)]"
            }`}
          >
            {tActivity("allActivityTypes")}
          </button>
          {availableCategories.map((cat) => {
            const active = activityType === cat;
            return (
              <button
                key={cat}
                type="button"
                data-keep-light-text={active ? "" : undefined}
                onClick={() => selectCategory(cat)}
                className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#0f1c2e] bg-[#0f1c2e] text-[#ffffff]"
                    : "border-[var(--edge)] bg-[var(--raised)] text-[var(--muted)] hover:border-slate-300 hover:text-[var(--ink)]"
                }`}
              >
                {translateSafe(tActivity, `categories.${cat}`, ACTIVITY_CATEGORY_LABELS[cat])}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Filter Inputs */}
      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[var(--muted)]">
            <span>{tActivity("keywordSearch")}</span>
            <input
              type="search"
              name="q"
              maxLength={120}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tActivity("searchPlaceholder")}
              aria-label={tActivity("keywordSearch")}
              className="min-h-11 min-w-0 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)] transition-colors focus:border-[var(--accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
            />
          </label>

          <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[var(--muted)]">
            <span>{tCommon("branch")}</span>
            <select
              name="branchId"
              aria-label={tCommon("branch")}
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="min-h-11 min-w-0 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)] transition-colors focus:border-[var(--accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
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

          <div className="grid min-w-0 gap-1.5 text-xs font-medium text-[var(--muted)]">
            <label htmlFor="activityUser">{tCommon("user")}</label>
            {scopeMode === "SELF" ? (
              <select
                id="activityUser"
                name="userId"
                aria-label={tCommon("user")}
                value={users[0]?.id ?? ""}
                disabled
                className="min-h-11 min-w-0 w-full rounded-lg border border-[var(--edge)] bg-slate-100 px-3 text-sm text-[var(--muted)] opacity-85"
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
                className="min-h-11 min-w-0 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)] transition-colors focus:border-[var(--accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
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

          <label className="grid min-w-0 gap-1.5 text-xs font-medium text-[var(--muted)]">
            <span>{tActivity("activityType")}</span>
            <select
              name="activityType"
              aria-label={tActivity("activityType")}
              value={activityType}
              onChange={(e) => setActivityType(e.target.value)}
              className="min-h-11 min-w-0 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)] transition-colors focus:border-[var(--accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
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
              className="min-h-11 flex-1 cursor-pointer rounded-lg bg-[#0f1c2e] px-5 text-sm font-semibold text-[#ffffff] shadow-xs transition-colors hover:bg-[#1a2e4a] disabled:opacity-60 sm:flex-none"
            >
              {pending ? tCommon("filtering") : tCommon("applyFilters")}
            </button>
            {hasFilters && (
              <button
                type="button"
                onClick={clearAll}
                disabled={pending}
                className="min-h-11 cursor-pointer rounded-lg border border-[var(--edge)] bg-white px-4 text-sm font-medium text-[var(--muted)] transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-[var(--ink)] disabled:opacity-60"
              >
                {tCommon("clear")}
              </button>
            )}
          </div>
        </div>

        {/* Active Filter Summary Chips */}
        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--edge)] pt-3">
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[#fdf8ed] py-1 ps-3 pe-1.5 text-xs font-medium text-[var(--accent-ink)]"
              >
                <span className="max-w-[16rem] truncate">{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`${tCommon("clear")} ${chip.label}`}
                  className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent)]/20"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <InlineLoadingBar pending={pending} />
    </form>
  );
}

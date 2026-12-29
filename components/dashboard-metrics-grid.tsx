"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";

export type DashboardMetricCard = {
  label: string;
  value: string | number;
  tone?: "default" | "danger" | "warn" | "accent";
  href?: string;
};

const MOBILE_INITIAL_COUNT = 4;

export function DashboardMetricsGrid({ metrics }: { metrics: DashboardMetricCard[] }) {
  const t = useTranslations("dashboard");
  const [expanded, setExpanded] = useState(false);

  const hasOverflow = metrics.length > MOBILE_INITIAL_COUNT;
  const hiddenCount = Math.max(0, metrics.length - MOBILE_INITIAL_COUNT);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
        {metrics.map((item, idx) => {
          const hiddenOnMobile = hasOverflow && !expanded && idx >= MOBILE_INITIAL_COUNT;
          const cardTone =
            item.tone === "danger"
              ? "border-red-200 bg-red-50/70"
              : item.tone === "warn"
                ? "border-amber-200 bg-amber-50/60"
                : "border-[var(--edge)] bg-[var(--surface)]";
          const valueTone =
            item.tone === "danger"
              ? "text-red-700"
              : item.tone === "warn"
                ? "text-amber-800"
                : item.tone === "accent"
                  ? "text-[#8A6830]"
                  : "text-[#161513]";

          const visibilityCls = hiddenOnMobile ? "hidden md:flex" : "flex";

          const content = (
            <>
              <p className="text-[11px] font-medium leading-snug text-[var(--muted)] sm:text-xs">
                {item.label}
              </p>
              <p className={`mt-1.5 text-base font-semibold tabular-nums sm:text-lg ${valueTone}`}>
                {item.value}
              </p>
            </>
          );

          return item.href ? (
            <Link
              key={item.label}
              href={item.href as never}
              className={`${visibilityCls} min-h-[4.75rem] min-w-0 flex-col justify-between rounded-xl border p-3 shadow-[0_2px_10px_rgba(22,21,19,0.03)] transition-all hover:-translate-y-0.5 hover:border-[#CFA968] sm:min-h-[5.5rem] sm:rounded-2xl sm:p-3.5 ${cardTone}`}
            >
              {content}
            </Link>
          ) : (
            <div
              key={item.label}
              className={`${visibilityCls} min-h-[4.75rem] min-w-0 flex-col justify-between rounded-xl border p-3 shadow-[0_2px_10px_rgba(22,21,19,0.03)] sm:min-h-[5.5rem] sm:rounded-2xl sm:p-3.5 ${cardTone}`}
            >
              {content}
            </div>
          );
        })}
      </div>

      {hasOverflow && (
        <div className="md:hidden">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--edge)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[#161513] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#8A6830]"
          >
            <span>
              {expanded ? t("showLessMetrics") : t("seeMoreMetrics", { count: hiddenCount })}
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`}
            >
              <path d="m6 8 4 4 4-4" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

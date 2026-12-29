"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";

export type FeaturedFleetCard = {
  id: string;
  brand: string;
  model: string;
  registration: string;
  branch: string;
  number: string;
  imageId: string | null;
  priceLabel: string;
  statusLabel: string;
  statusColor: string;
  dotColor: string;
};

const MOBILE_INITIAL_CARDS = 2;

export function DashboardFeaturedFleet({
  locale,
  vehicles,
}: {
  locale: string;
  vehicles: FeaturedFleetCard[];
}) {
  const t = useTranslations("dashboard");
  const [expanded, setExpanded] = useState(false);

  const hasOverflow = vehicles.length > MOBILE_INITIAL_CARDS;
  const hiddenCount = Math.max(0, vehicles.length - MOBILE_INITIAL_CARDS);

  const gridClass =
    vehicles.length >= 4
      ? "grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      : vehicles.length === 3
        ? "grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
        : vehicles.length === 2
          ? "grid gap-3.5 sm:grid-cols-2"
          : "grid max-w-md gap-3.5";

  return (
    <section className="space-y-3">
      <div className={gridClass}>
        {vehicles.map((car, idx) => {
          const hiddenOnMobile = hasOverflow && !expanded && idx >= MOBILE_INITIAL_CARDS;
          return (
            <Link
              key={car.id}
              href={`/${locale}/fleet?q=${encodeURIComponent(car.registration)}` as never}
              className={`${
                hiddenOnMobile ? "hidden sm:block" : "block"
              } group min-w-0 overflow-hidden rounded-2xl border border-[var(--edge)] bg-[var(--surface)] shadow-[0_4px_18px_rgba(22,21,19,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#CFA968] hover:shadow-[0_10px_24px_rgba(22,21,19,0.08)]`}
            >
              <div className="relative h-32 w-full overflow-hidden bg-gradient-to-b from-[#EAE5DB] via-[#F3EFE7] to-[#FAF8F4] sm:h-36">
                {car.imageId ? (
                  /* biome-ignore lint/performance/noImgElement: authenticated private vehicle photo */
                  <img
                    src={`/api/vehicle-images/${car.imageId}`}
                    alt={`${car.brand} ${car.model}`}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 text-[#9A7B4F]">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 260 92"
                      className="h-16 w-full max-w-[190px]"
                      fill="none"
                    >
                      <path
                        d="M22 64 L36 44 L82 35 L114 21 L176 22 L206 37 L238 44 L242 64 Z"
                        stroke="#161513"
                        strokeOpacity="0.28"
                        strokeWidth="2"
                        fill="#161513"
                        fillOpacity="0.05"
                      />
                      <path
                        d="M88 37 L116 26 L170 26 L196 37 Z"
                        stroke="#9A7B4F"
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx="72"
                        cy="66"
                        r="13"
                        stroke="#161513"
                        strokeOpacity="0.35"
                        strokeWidth="2.2"
                        fill="#FAF8F4"
                      />
                      <circle
                        cx="194"
                        cy="66"
                        r="13"
                        stroke="#161513"
                        strokeOpacity="0.35"
                        strokeWidth="2.2"
                        fill="#FAF8F4"
                      />
                      <line
                        x1="12"
                        y1="80"
                        x2="248"
                        y2="80"
                        stroke="#9A7B4F"
                        strokeOpacity="0.3"
                        strokeWidth="1.2"
                      />
                    </svg>
                    <span className="max-w-full truncate font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A8479]">
                      {car.brand} · {car.registration}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1.5 px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-[#161513]">
                      {car.brand} {car.model}
                    </h2>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--muted)]">
                      {car.registration} · {car.branch}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap pt-0.5 text-[11px] font-semibold ${car.statusColor}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${car.dotColor}`}
                    />
                    {car.statusLabel}
                  </span>
                </div>
                <p className="truncate text-xs font-semibold tabular-nums text-[#161513]">
                  {car.priceLabel}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      {hasOverflow && (
        <div className="flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--edge)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[#161513] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#8A6830]"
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
          <Link
            href={`/${locale}/fleet` as never}
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-[#D8B467]/60 bg-[#FAF6EC] px-3.5 py-2 text-xs font-semibold text-[#8A6830] transition-colors hover:bg-[#F3E9D2]"
          >
            {t("viewFleet")} →
          </Link>
        </div>
      )}
    </section>
  );
}

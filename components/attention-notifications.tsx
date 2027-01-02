"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

export type AttentionAlertCounts = {
  lateVehicles: number;
  nearService: number;
  expiringDocs: number;
  canViewRentals: boolean;
  canViewFleet: boolean;
};

function BellIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function AlertTriangleIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  );
}

function CheckCircleIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </svg>
  );
}

export function AttentionNotifications({
  locale,
  counts,
  variant = "desktop",
}: {
  locale: string;
  counts: AttentionAlertCounts;
  variant?: "desktop" | "mobileHeader";
}) {
  const t = useTranslations("dashboard");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const late = counts.canViewRentals ? counts.lateVehicles : 0;
  const service = counts.canViewFleet ? counts.nearService : 0;
  const docs = counts.canViewFleet ? counts.expiringDocs : 0;
  const totalAlerts = late + service + docs;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!counts.canViewFleet && !counts.canViewRentals) return null;

  const items: Array<{
    key: string;
    label: string;
    count: number;
    href: string;
    tone: "danger" | "warn" | "ok";
  }> = [
    ...(counts.canViewRentals
      ? [
          {
            key: "late",
            label: t("lateVehiclesLink"),
            count: late,
            href: `/${locale}/operations/late-car`,
            tone: (late > 0 ? "danger" : "ok") as "danger" | "ok",
          },
        ]
      : []),
    ...(counts.canViewFleet
      ? [
          {
            key: "service",
            label: t("nearServiceLink"),
            count: service,
            href: `/${locale}/near-to-service`,
            tone: (service > 0 ? "warn" : "ok") as "warn" | "ok",
          },
          {
            key: "docs",
            label: t("expiringDocsLink"),
            count: docs,
            href: `/${locale}/expiry`,
            tone: (docs > 0 ? "warn" : "ok") as "warn" | "ok",
          },
        ]
      : []),
  ];

  const popoverPanel = (
    <div
      role="dialog"
      aria-label={t("attentionRequired")}
      className={
        variant === "mobileHeader"
          ? "fixed inset-x-3 top-[4.15rem] z-50 mx-auto max-w-sm rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-3.5 text-[var(--ink)] shadow-[0_18px_42px_rgba(15,23,42,0.28)]"
          : "absolute end-0 top-[calc(100%+8px)] z-40 w-[min(92vw,320px)] rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-3.5 text-[var(--ink)] shadow-[0_14px_36px_rgba(15,23,42,0.16)]"
      }
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--edge)] pb-2.5">
        <div className="flex items-center gap-2">
          {totalAlerts > 0 ? (
            <AlertTriangleIcon className="h-4 w-4 text-red-600" />
          ) : (
            <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
          )}
          <p className="text-sm font-semibold text-[#0F172A]">{t("attentionRequired")}</p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
            totalAlerts > 0 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
          }`}
        >
          {totalAlerts}
        </span>
      </div>

      {totalAlerts === 0 && (
        <p className="mb-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {t("allClearAlerts")}
        </p>
      )}

      <div className="space-y-1.5">
        {items.map((item) => (
          <Link
            key={item.key}
            href={item.href as never}
            onClick={() => setOpen(false)}
            className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
              item.tone === "danger"
                ? "border-red-200 bg-red-50/75 text-red-800 hover:bg-red-100/80"
                : item.tone === "warn"
                  ? "border-amber-200 bg-amber-50/75 text-amber-900 hover:bg-amber-100/80"
                  : "border-[var(--edge)] bg-[var(--raised)] text-[#334155] hover:border-[#C89B4B]"
            }`}
          >
            <span className="truncate">{item.label}</span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                item.tone === "danger"
                  ? "bg-red-200/80 text-red-900"
                  : item.tone === "warn"
                    ? "bg-amber-200/80 text-amber-950"
                    : "bg-white text-[var(--muted)]"
              }`}
            >
              {item.count}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );

  if (variant === "mobileHeader") {
    return (
      <div ref={containerRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={t("notifications")}
          title={
            totalAlerts > 0 ? t("attentionSummary", { late, service, docs }) : t("allClearAlerts")
          }
          className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#F8FAFC] transition-colors hover:border-[#D8B467]/50 hover:bg-white/12 hover:text-[#F0D394]"
        >
          <BellIcon className="h-[18px] w-[18px]" />
          {totalAlerts > 0 && (
            <span
              aria-hidden="true"
              className="absolute -end-1 -top-1 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[9.5px] font-bold leading-none text-white ring-2 ring-[#0F1C2E]"
            >
              {totalAlerts > 99 ? "99+" : totalAlerts}
            </span>
          )}
        </button>
        {open && popoverPanel}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative hidden shrink-0 lg:block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={t("attentionRequired")}
        className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-all sm:text-sm ${
          totalAlerts > 0
            ? "border-red-200 bg-red-50 text-red-800 hover:border-red-300 hover:bg-red-100/80"
            : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300"
        }`}
      >
        <span className="relative inline-flex items-center justify-center">
          <BellIcon className="h-4 w-4" />
          {totalAlerts > 0 && (
            <span
              aria-hidden="true"
              className="absolute -end-1 -top-1 h-2 w-2 rounded-full bg-red-600 ring-2 ring-red-50"
            />
          )}
        </span>
        <span className="whitespace-nowrap">
          {totalAlerts > 0 ? t("attentionRequired") : t("allClearShort")}
        </span>
        <span
          data-keep-light-text
          className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums leading-none ${
            totalAlerts > 0 ? "bg-red-600 text-white" : "bg-emerald-600 text-white"
          }`}
        >
          {totalAlerts}
        </span>
      </button>
      {open && popoverPanel}
    </div>
  );
}

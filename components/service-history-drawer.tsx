"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ServiceStatusForm } from "@/components/service-form";
import { translateStatus } from "@/lib/i18n-helpers";

export type ServiceHistoryEntry = {
  id: string;
  action: string;
  createdAtLabel: string;
  actorName: string;
  summary: string;
  remarks: string;
  category: "status" | "expense" | "odometer" | "workshop";
};

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      className="h-4 w-4"
    >
      <path d="M5 5l10 10M15 5 5 15" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#94A3B8]"
    >
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.5 13.5 3.5 3.5" />
    </svg>
  );
}

function escapeCsvCell(value: string): string {
  const safe = value.replaceAll('"', '""');
  return `"${safe}"`;
}

export function ServiceHistoryDrawer({
  serviceId,
  vehicleNumber,
  serviceTypeLabel,
  entries,
  canUpdateStatus,
  currentKm,
  outAtIso,
  status,
  now,
}: {
  serviceId: string;
  vehicleNumber: string;
  serviceTypeLabel: string;
  entries: ServiceHistoryEntry[];
  canUpdateStatus: boolean;
  currentKm: number;
  outAtIso: string;
  status: string;
  now: string;
}) {
  const tService = useTranslations("service");
  const tStatus = useTranslations("status");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | "status" | "expense" | "odometer" | "workshop">(
    "all",
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return `${item.action} ${item.summary} ${item.remarks} ${item.actorName} ${item.createdAtLabel}`
        .toLowerCase()
        .includes(q);
    });
  }, [category, entries, query]);

  const categoryLabel = (cat: ServiceHistoryEntry["category"]) => {
    switch (cat) {
      case "expense":
        return tService("catExpense");
      case "odometer":
        return tService("catOdometer");
      case "workshop":
        return tService("catWorkshop");
      default:
        return tService("catStatus");
    }
  };

  const categoryPillClass = (cat: ServiceHistoryEntry["category"]) => {
    switch (cat) {
      case "expense":
        return "border-amber-200 bg-amber-50 text-amber-800";
      case "odometer":
        return "border-sky-200 bg-sky-50 text-sky-800";
      case "workshop":
        return "border-emerald-200 bg-emerald-50 text-emerald-800";
      default:
        return "border-[var(--edge)] bg-[#F1F5F9] text-[#334155]";
    }
  };

  const handleExportCsv = () => {
    const header = ["Date (Oman)", "Category", "Action", "Summary", "Remarks", "User"];
    const rows = filtered.map((e) => [
      e.createdAtLabel,
      categoryLabel(e.category),
      e.action,
      e.summary,
      e.remarks,
      e.actorName,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `service-history-${vehicleNumber.replace(/[^a-zA-Z0-9_-]/g, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const categoryTabs: Array<["all" | ServiceHistoryEntry["category"], string]> = [
    ["all", tService("catAll")],
    ["status", tService("catStatus")],
    ["expense", tService("catExpense")],
    ["odometer", tService("catOdometer")],
    ["workshop", tService("catWorkshop")],
  ];

  const isActionable = canUpdateStatus && !["COMPLETED", "CANCELLED"].includes(status);

  const drawer = (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${tService("serviceHistory")} · ${vehicleNumber}`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={tService("closeDrawer")}
        onClick={() => setOpen(false)}
        className="flex-1 bg-[#0F1C2E]/40 backdrop-blur-[2px]"
      />

      <div className="relative z-10 flex h-dvh w-full max-w-[540px] flex-col border-s border-[var(--edge)] bg-[#F7F8FA] shadow-[-12px_0_40px_rgba(15,28,46,0.18)] rtl:shadow-[12px_0_40px_rgba(15,28,46,0.18)]">
        {/* Sticky Header */}
        <header className="shrink-0 space-y-3 border-b border-[var(--edge)] bg-white px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-[#0F172A] sm:text-lg">
                {tService("serviceHistory")} · {vehicleNumber}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                {serviceTypeLabel} · {tService("historyEntriesCount", { count: entries.length })}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-[var(--edge)] bg-white px-3 text-xs font-semibold text-[#1E293B] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
                >
                  {tService("exportCsv")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={tService("closeDrawer")}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--edge)] bg-white text-[#475569] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          {/* Search inside History */}
          <label className="relative block">
            <span className="sr-only">{tService("searchHistoryPlaceholder")}</span>
            <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center">
              <SearchIcon />
            </span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tService("searchHistoryPlaceholder")}
              className="min-h-9 w-full rounded-xl border border-[var(--edge)] bg-[#FAFBFD] pe-3 ps-9 text-xs text-[#0F172A] focus:border-[#C89B4B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
            />
          </label>

          {/* Category Filter Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {categoryTabs.map(([key, label]) => {
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    data-keep-light-text={active ? "" : undefined}
                    onClick={() => setCategory(key)}
                    aria-pressed={active}
                    className={`inline-flex min-h-8 cursor-pointer items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                      active
                        ? "border-[#0F1C2E] bg-[#0F1C2E] text-white"
                        : "border-[var(--edge)] bg-white text-[#475569] hover:border-[#C89B4B] hover:text-[#0F172A]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-medium tabular-nums text-[var(--muted)]">
              {tService("showingHistory", { shown: filtered.length, total: entries.length })}
            </span>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
          {isActionable && (
            <div className="rounded-2xl border border-[#E5D3AD] bg-[#FAF6EC]/60 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#8A6830]">
                {tService("manageStatus")}
              </p>
              <ServiceStatusForm
                key={`${serviceId}-${status}`}
                serviceId={serviceId}
                currentKm={currentKm}
                outAtIso={outAtIso}
                status={status}
                now={now}
              />
            </div>
          )}

          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.03)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${categoryPillClass(item.category)}`}
                >
                  {categoryLabel(item.category)}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                  {item.createdAtLabel}
                </span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-[#0F172A]">
                {item.summary || translateStatus(tStatus, item.action)}
              </p>
              {item.remarks && (
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">{item.remarks}</p>
              )}
              <p className="mt-2 text-[11.5px] text-[#64748B]">
                {tService("byPrefix")}:{" "}
                <span className="font-medium text-[#334155]">{item.actorName}</span>
              </p>
            </article>
          ))}

          {!filtered.length && (
            <div className="rounded-2xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
              {tService("noHistoryEntries")}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border px-3 py-1 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-[#C89B4B] ${
          isActionable
            ? "border-[#D8B467]/70 bg-[#FAF6EC] text-[#73551B]"
            : "border-[var(--edge)] bg-white text-[#1E293B]"
        }`}
      >
        <span>{tService("historyBtn")}</span>
        <span className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none text-[#475569]">
          {entries.length}
        </span>
      </button>
      {mounted && open ? createPortal(drawer, document.body) : null}
    </>
  );
}

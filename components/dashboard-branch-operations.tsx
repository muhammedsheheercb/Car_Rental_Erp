"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { formatOMR } from "@/features/rentals/calculations";

export type BranchOperationSummaryRow = {
  id: string;
  name: string;
  code: string;
  available: number;
  active: number;
  reserved: number;
  revenueBaisa: number;
};

function BranchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 text-[#8A6830]"
    >
      <path d="M4 20V6l8-3 8 3v14" />
      <path d="M9 10h2M13 10h2M9 14h2M13 14h2" />
      <path d="M10 20v-3h4v3" />
    </svg>
  );
}

export function DashboardBranchOperations({
  locale,
  rows,
  canViewFleet,
  canViewRentals,
  canViewFinance,
  showFilterLink,
}: {
  locale: string;
  rows: BranchOperationSummaryRow[];
  canViewFleet: boolean;
  canViewRentals: boolean;
  canViewFinance: boolean;
  showFilterLink: boolean;
}) {
  const t = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const [expandedId, setExpandedId] = useState<string | null>(rows[0]?.id ?? null);

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--edge)] bg-[var(--surface)] shadow-[0_8px_28px_rgba(22,21,19,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--edge)] px-4 py-3.5 sm:px-5 sm:py-4">
        <div>
          <h2 className="text-base font-semibold text-[#161513]">{t("branchOperations")}</h2>
          {rows.length > 0 && (
            <p className="mt-0.5 text-[11px] text-[var(--muted)] md:hidden">
              {t("branchDetailsHint")}
            </p>
          )}
        </div>
        <span className="shrink-0 text-xs font-semibold text-[#9A7B4F]">
          {t("activeBranchesBadge", { count: rows.length })}
        </span>
      </div>

      {/* Mobile Drill-Down Accordion List (Zero Horizontal Scroll) */}
      <div className="divide-y divide-[var(--edge)] md:hidden">
        {rows.map((branch) => {
          const isOpen = expandedId === branch.id;
          return (
            <div key={branch.id} className="min-w-0">
              <button
                type="button"
                onClick={() => setExpandedId((prev) => (prev === branch.id ? null : branch.id))}
                aria-expanded={isOpen}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors hover:bg-[#FAF8F4]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--edge)] bg-[var(--raised)]">
                    <BranchIcon />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-[#161513]">
                      {branch.name}
                    </span>
                    <span className="block truncate font-mono text-[10.5px] text-[var(--muted)]">
                      {branch.code}
                    </span>
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-2">
                  {canViewFinance ? (
                    <span className="text-xs font-semibold tabular-nums text-[#161513]">
                      {formatOMR(branch.revenueBaisa)}
                    </span>
                  ) : canViewFleet ? (
                    <span className="rounded-full bg-[#F4F1EA] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#475569]">
                      {branch.available}
                    </span>
                  ) : null}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  >
                    <path d="m6 8 4 4 4-4" />
                  </svg>
                </span>
              </button>

              {isOpen && (
                <div className="space-y-3 border-t border-[var(--edge)] bg-[#FAF9F6] px-4 py-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    {canViewFleet && (
                      <div className="rounded-xl border border-[var(--edge)] bg-[var(--surface)] px-3 py-2">
                        <p className="text-[10.5px] font-medium text-[var(--muted)]">
                          {t("available")}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-700">
                          {branch.available}
                        </p>
                      </div>
                    )}
                    {canViewRentals && (
                      <>
                        <div className="rounded-xl border border-[var(--edge)] bg-[var(--surface)] px-3 py-2">
                          <p className="text-[10.5px] font-medium text-[var(--muted)]">
                            {t("onRent")}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#161513]">
                            {branch.active}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[var(--edge)] bg-[var(--surface)] px-3 py-2">
                          <p className="text-[10.5px] font-medium text-[var(--muted)]">
                            {t("reserved")}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold tabular-nums text-sky-700">
                            {branch.reserved}
                          </p>
                        </div>
                      </>
                    )}
                    {canViewFinance && (
                      <div className="rounded-xl border border-[var(--edge)] bg-[var(--surface)] px-3 py-2">
                        <p className="text-[10.5px] font-medium text-[var(--muted)]">
                          {t("revenueCol")}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#8A6830]">
                          {formatOMR(branch.revenueBaisa)}
                        </p>
                      </div>
                    )}
                  </div>

                  {showFilterLink && (
                    <Link
                      href={`/${locale}/dashboard?branch=${encodeURIComponent(branch.id)}` as never}
                      className="inline-flex min-h-9 w-full items-center justify-center rounded-lg border border-[#D8B467]/60 bg-[#FAF6EC] px-3 py-1.5 text-xs font-semibold text-[#8A6830] transition-colors hover:bg-[#F3E9D2]"
                    >
                      {t("filterThisBranch")} →
                    </Link>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {!rows.length && (
          <div className="p-8 text-center text-sm text-[var(--muted)]">
            {t("noAssignedBranches")}
          </div>
        )}
      </div>

      {/* Tablet & Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-start text-xs sm:text-sm">
          <thead className="border-b border-[var(--edge)] bg-[var(--raised)] text-[10px] uppercase tracking-[0.07em] text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3 text-start font-semibold">{tCommon("branch")}</th>
              {canViewFleet && (
                <th className="px-2 py-3 text-center font-semibold">{t("available")}</th>
              )}
              {canViewRentals && (
                <>
                  <th className="px-2 py-3 text-center font-semibold">{t("onRent")}</th>
                  <th className="px-2 py-3 text-center font-semibold">{t("reserved")}</th>
                </>
              )}
              {canViewFinance && (
                <th className="px-4 py-3 text-end font-semibold">{t("revenueCol")}</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--edge)]">
            {rows.map((branch) => (
              <tr key={branch.id} className="transition-colors hover:bg-[#FAF8F4]">
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#161513]">
                  <span className="inline-flex items-center gap-2">
                    <BranchIcon />
                    <span>{branch.name}</span>
                    <span className="inline-block whitespace-nowrap rounded bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[10.5px] font-normal text-[var(--muted)]">
                      {branch.code}
                    </span>
                  </span>
                </td>
                {canViewFleet && (
                  <td className="px-2 py-3 text-center tabular-nums">{branch.available}</td>
                )}
                {canViewRentals && (
                  <>
                    <td className="px-2 py-3 text-center tabular-nums">{branch.active}</td>
                    <td className="px-2 py-3 text-center tabular-nums">{branch.reserved}</td>
                  </>
                )}
                {canViewFinance && (
                  <td className="whitespace-nowrap px-4 py-3 text-end font-semibold tabular-nums text-[#161513]">
                    {formatOMR(branch.revenueBaisa)}
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[var(--muted)]">
                  {t("noAssignedBranches")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

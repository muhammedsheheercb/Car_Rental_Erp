import Link from "next/link";
import { getTranslations } from "next-intl/server";

export const operationViews = {
  "today-reserve": "Today's Reservations",
  "today-arrival": "Today's Returns",
  "on-rent": "Active Rentals",
  available: "Available Vehicles",
  "late-car": "Overdue Returns",
} as const;

const dotColors: Record<keyof typeof operationViews, string> = {
  "today-reserve": "bg-[#0F1C2E]",
  "today-arrival": "bg-[#C89B4B]",
  "on-rent": "bg-sky-600",
  available: "bg-emerald-600",
  "late-car": "bg-red-600",
};

export async function OperationsLinks({
  locale,
  counts,
}: {
  locale: string;
  counts?: Partial<Record<keyof typeof operationViews, number>>;
}) {
  const t = await getTranslations("operations");
  return (
    <nav
      aria-label={t("navLabel")}
      className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-2 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
    >
      {(Object.keys(operationViews) as Array<keyof typeof operationViews>).map((view) => {
        const count = counts?.[view];
        const isOverdueAlert = view === "late-car" && (count ?? 0) > 0;
        return (
          <Link
            key={view}
            href={`/${locale}/operations/${view}` as never}
            className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:text-[13px] ${
              isOverdueAlert
                ? "border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100/70"
                : "border-[var(--edge)] bg-[var(--raised)] text-[#1E293B] hover:border-[#C89B4B] hover:bg-white hover:text-[#0F172A]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColors[view]}`}
            />
            <span className="whitespace-nowrap">{t(view)}</span>
            {count !== undefined && (
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none ${
                  isOverdueAlert
                    ? "bg-red-600 text-white"
                    : "border border-[var(--edge)] bg-white text-[#475569]"
                }`}
              >
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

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
  const views = Object.keys(operationViews) as Array<keyof typeof operationViews>;

  return (
    <nav
      aria-label={t("navLabel")}
      className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-2 shadow-[0_2px_10px_rgba(15,23,42,0.03)] md:flex md:flex-wrap md:items-center"
    >
      {views.map((view, idx) => {
        const count = counts?.[view];
        const isOverdueAlert = view === "late-car" && (count ?? 0) > 0;
        const isOddLast = views.length % 2 === 1 && idx === views.length - 1;
        return (
          <Link
            key={view}
            href={`/${locale}/operations/${view}` as never}
            className={`flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11.5px] font-medium leading-tight transition-colors sm:px-3 sm:text-xs md:min-h-9 md:justify-start md:py-1.5 md:text-[13px] ${
              isOddLast ? "col-span-2 md:col-span-1" : ""
            } ${
              isOverdueAlert
                ? "border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100/70"
                : "border-[var(--edge)] bg-[var(--raised)] text-[#1E293B] hover:border-[#C89B4B] hover:bg-white hover:text-[#0F172A]"
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColors[view]}`}
              />
              <span className="min-w-0 break-words md:whitespace-nowrap">{t(view)}</span>
            </span>
            {count !== undefined && (
              <span
                data-keep-light-text={isOverdueAlert ? "" : undefined}
                className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none ${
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

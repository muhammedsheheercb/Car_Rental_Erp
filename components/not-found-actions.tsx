"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export function NotFoundActions({
  dashboardHref,
  backToDashboardLabel,
  goBackLabel,
}: {
  dashboardHref: string;
  backToDashboardLabel: string;
  goBackLabel: string;
}) {
  const router = useRouter();

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(dashboardHref as never);
  };

  return (
    <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
      <Link
        href={dashboardHref as never}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#CFA968] px-6 py-3 text-sm font-semibold text-[#0D0C0B] shadow-[0_8px_24px_rgba(207,169,104,0.2)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#DEC083] active:translate-y-0"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 shrink-0"
        >
          <rect x="3" y="3" width="6" height="6" rx="1.2" />
          <rect x="11" y="3" width="6" height="6" rx="1.2" />
          <rect x="3" y="11" width="6" height="6" rx="1.2" />
          <rect x="11" y="11" width="6" height="6" rx="1.2" />
        </svg>
        <span>{backToDashboardLabel}</span>
      </Link>

      <button
        type="button"
        onClick={handleGoBack}
        className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-medium text-[#F6F3EC] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#CFA968]/50 hover:bg-[#CFA968]/10 hover:text-[#CFA968] active:translate-y-0"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 shrink-0 rtl:scale-x-[-1]"
        >
          <path d="M12.5 5 7.5 10l5 5" />
        </svg>
        <span>{goBackLabel}</span>
      </button>
    </div>
  );
}

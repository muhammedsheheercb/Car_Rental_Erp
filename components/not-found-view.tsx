import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { NotFoundActions } from "@/components/not-found-actions";

function UnmappedRouteIllustration() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 300 96"
      fill="none"
      className="h-20 w-full max-w-[270px] sm:h-24 sm:max-w-[300px] rtl:scale-x-[-1]"
    >
      {/* Minimal architectural sedan profile */}
      <g className="mc-car-glide">
        <ellipse cx="116" cy="74" rx="84" ry="4" fill="#CFA968" fillOpacity="0.1" />
        <path
          d="M28 63 L35 49 C38 45 45 42 54 41 L77 39 L101 28 C108 25 117 24 127 24 L151 25 C161 26 170 31 178 39 L202 44 C209 46 213 51 213 57 L213 63 C213 65 211 67 208 67 L189 67 C189 58 182 51 173 51 C164 51 157 58 157 67 L85 67 C85 58 78 51 69 51 C60 51 53 58 53 67 L33 67 C30 67 28 65 28 63 Z"
          fill="#CFA968"
          fillOpacity="0.06"
          stroke="#F6F3EC"
          strokeOpacity="0.72"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M83 39 L104 30 C110 28 117 28 125 28 L148 28 C156 29 163 33 170 39 Z"
          stroke="#CFA968"
          strokeOpacity="0.82"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line
          x1="125"
          y1="28.5"
          x2="122"
          y2="39"
          stroke="#CFA968"
          strokeOpacity="0.5"
          strokeWidth="1.1"
        />
        <line
          x1="199"
          y1="47"
          x2="209"
          y2="49"
          stroke="#CFA968"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle
          cx="69"
          cy="67"
          r="11.5"
          fill="#12110F"
          stroke="#F6F3EC"
          strokeOpacity="0.78"
          strokeWidth="2"
        />
        <circle cx="69" cy="67" r="5.5" stroke="#CFA968" strokeOpacity="0.75" strokeWidth="1.2" />
        <circle cx="69" cy="67" r="1.8" fill="#CFA968" />
        <circle
          cx="173"
          cy="67"
          r="11.5"
          fill="#12110F"
          stroke="#F6F3EC"
          strokeOpacity="0.78"
          strokeWidth="2"
        />
        <circle cx="173" cy="67" r="5.5" stroke="#CFA968" strokeOpacity="0.75" strokeWidth="1.2" />
        <circle cx="173" cy="67" r="1.8" fill="#CFA968" />
      </g>

      {/* Road baseline fading into unmapped route marker */}
      <line
        x1="16"
        y1="82"
        x2="226"
        y2="82"
        stroke="#CFA968"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />
      <line
        x1="228"
        y1="82"
        x2="254"
        y2="82"
        stroke="#CFA968"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeDasharray="4 4"
      />

      {/* Minimal gold route pin indicating unmapped destination */}
      <g>
        <path
          d="M266 36 C258.8 36 253 41.8 253 49 C253 58.5 266 72 266 72 C266 72 279 58.5 279 49 C279 41.8 273.2 36 266 36 Z"
          fill="#CFA968"
          fillOpacity="0.1"
          stroke="#CFA968"
          strokeOpacity="0.85"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle cx="266" cy="49" r="3.5" fill="#CFA968" />
        <ellipse cx="266" cy="82" rx="11" ry="2.2" fill="#CFA968" fillOpacity="0.22" />
      </g>
    </svg>
  );
}

export function NotFoundView({
  locale = "en",
  badge = "ERROR 404 · ROUTE NOT FOUND",
  code = "404",
  title = "Page Not Found",
  description = "The page you're looking for doesn't exist, may have been moved, or is temporarily unavailable.",
  backToDashboardLabel = "Back to Dashboard",
  goBackLabel = "Go Back",
  tagline = "OMAN FLEET ERP",
  showLanguageSwitcher = true,
}: {
  locale?: string;
  badge?: string;
  code?: string;
  title?: string;
  description?: string;
  backToDashboardLabel?: string;
  goBackLabel?: string;
  tagline?: string;
  showLanguageSwitcher?: boolean;
}) {
  const dashboardHref = `/${locale}/dashboard`;
  const switchPillClass =
    "inline-flex min-h-9 items-center rounded-full border border-[#CFA968]/35 px-3 py-1 text-xs font-medium text-[#CFA968] transition-colors hover:bg-[#CFA968]/15";

  return (
    <main
      data-dark-surface
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#0D0C0B] px-5 py-8 text-[#F6F3EC] sm:px-6 sm:py-12"
    >
      <section
        aria-labelledby="not-found-title"
        className="mc-brand-enter relative w-full max-w-xl rounded-3xl border border-[#CFA968]/20 bg-[#12110F] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.55)] sm:p-10"
      >
        {/* Top Brand & Language Bar */}
        <header className="flex items-center justify-between gap-3">
          <Link
            href={dashboardHref as never}
            className="inline-flex min-w-0 items-center gap-2.5 text-start transition-opacity hover:opacity-90"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#CFA968]/40 bg-[#181512] text-xs font-bold tracking-wider text-[#CFA968]"
            >
              MC
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold tracking-[0.18em] text-[#F6F3EC] rtl:tracking-normal">
                MUSCAT <span className="text-[#CFA968]">CARS</span>
              </span>
              <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9C968B] rtl:tracking-normal">
                {tagline}
              </span>
            </span>
          </Link>

          {showLanguageSwitcher ? (
            <LanguageSwitcher className={switchPillClass} />
          ) : (
            <Link href="/ar/dashboard" hrefLang="ar" className={switchPillClass}>
              العربية
            </Link>
          )}
        </header>

        {/* Hairline divider */}
        <div aria-hidden="true" className="my-7 h-px w-full bg-white/10" />

        {/* Main Centered 404 Content */}
        <div className="flex flex-col items-center text-center">
          <p className="inline-flex items-center rounded-full border border-[#CFA968]/25 bg-[#CFA968]/[0.08] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#CFA968] rtl:tracking-normal">
            {badge}
          </p>

          <p
            aria-hidden="true"
            className="mt-5 text-7xl font-bold leading-none tracking-tight tabular-nums text-[#CFA968] sm:text-8xl"
          >
            {code}
          </p>

          <div className="mt-5 flex w-full items-center justify-center">
            <UnmappedRouteIllustration />
          </div>

          <h1
            id="not-found-title"
            className="mt-5 text-2xl font-semibold tracking-tight text-[#F6F3EC] sm:text-3xl"
          >
            {title}
          </h1>

          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#A8A196] sm:text-base">
            {description}
          </p>

          <NotFoundActions
            dashboardHref={dashboardHref}
            backToDashboardLabel={backToDashboardLabel}
            goBackLabel={goBackLabel}
          />
        </div>
      </section>
    </main>
  );
}

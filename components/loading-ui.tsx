import { type ReactNode, useId } from "react";

const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"] as const;

function sliceKeys(count: number) {
  return SKELETON_KEYS.slice(0, Math.max(0, Math.min(count, SKELETON_KEYS.length)));
}

function SkeletonBlock({ className }: { className: string }) {
  return <div aria-hidden="true" className={`mc-shimmer rounded-lg ${className}`} />;
}

/**
 * Zero-layout-shift inline gold progress bar for search/filter transitions and route headers.
 */
export function InlineLoadingBar({
  pending,
  className = "",
}: {
  pending: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`mc-progress-track h-[2px] w-full transition-opacity duration-200 ${
        pending ? "bg-[#E5E0D6]/80 opacity-100" : "bg-transparent opacity-0"
      } ${className}`}
    >
      {pending && <div className="mc-progress-bar" />}
    </div>
  );
}

/**
 * Architectural luxury coupe silhouette matching MUSCAT CARS's showroom visual language.
 */
function MuscatCarSilhouette({ dark = true }: { dark?: boolean }) {
  const uid = useId();
  const bodyGlowId = `mc-car-glow-${uid}`;
  const roadFadeId = `mc-road-fade-${uid}`;
  const strokeMain = dark ? "#F6F3EC" : "#161513";
  const strokeGold = dark ? "#CFA968" : "#8A6830";
  const wheelFill = dark ? "#141210" : "#FAF8F4";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 280 96"
      fill="none"
      className="h-20 w-full max-w-[260px] sm:h-24 sm:max-w-[280px] rtl:scale-x-[-1]"
    >
      <defs>
        <linearGradient
          id={bodyGlowId}
          x1="20"
          y1="22"
          x2="255"
          y2="66"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={strokeGold} stopOpacity={dark ? "0.18" : "0.1"} />
          <stop offset="50%" stopColor={strokeMain} stopOpacity={dark ? "0.08" : "0.04"} />
          <stop offset="100%" stopColor={strokeGold} stopOpacity={dark ? "0.2" : "0.1"} />
        </linearGradient>
        <linearGradient
          id={roadFadeId}
          x1="8"
          y1="82"
          x2="272"
          y2="82"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={strokeGold} stopOpacity="0" />
          <stop offset="20%" stopColor={strokeGold} stopOpacity="0.55" />
          <stop offset="80%" stopColor={strokeGold} stopOpacity="0.55" />
          <stop offset="100%" stopColor={strokeGold} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Moving architectural sedan/coupe profile */}
      <g className="mc-car-glide">
        {/* Soft underbody showroom shadow */}
        <ellipse
          cx="140"
          cy="74"
          rx="106"
          ry="4.5"
          fill={strokeGold}
          fillOpacity={dark ? "0.12" : "0.1"}
        />

        {/* Sculpted body contour */}
        <path
          d="M28 63 L36 47 C40 42 48 39 58 38 L86 35 L117 22 C125 19 136 18 148 18 L178 19 C190 20 201 26 211 36 L241 42 C249 44 254 50 254 57 L254 63 C254 65 252 67 249 67 L225 67 C225 56 216 48 205 48 C194 48 185 56 185 67 L97 67 C97 56 88 48 77 48 C66 48 57 56 57 67 L33 67 C30 67 28 65 28 63 Z"
          fill={`url(#${bodyGlowId})`}
          stroke={strokeMain}
          strokeOpacity={dark ? "0.78" : "0.45"}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Gold beltline & greenhouse window trim */}
        <path
          d="M93 36 L120 25 C127 23 136 22 146 22 L174 23 C184 23 193 28 201 36 Z"
          stroke={strokeGold}
          strokeOpacity={dark ? "0.85" : "0.65"}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <line
          x1="146"
          y1="22.5"
          x2="142"
          y2="36"
          stroke={strokeGold}
          strokeOpacity={dark ? "0.55" : "0.4"}
          strokeWidth="1.2"
        />
        <path
          d="M42 49 L246 47"
          stroke={strokeGold}
          strokeOpacity={dark ? "0.35" : "0.28"}
          strokeWidth="1.1"
          strokeLinecap="round"
        />

        {/* Headlamp & tail accent */}
        <line
          x1="238"
          y1="45"
          x2="250"
          y2="47"
          stroke={strokeGold}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <line
          x1="31"
          y1="52"
          x2="40"
          y2="51"
          stroke={strokeGold}
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Front & rear alloy wheels */}
        <circle
          cx="77"
          cy="67"
          r="13"
          fill={wheelFill}
          stroke={strokeMain}
          strokeOpacity={dark ? "0.82" : "0.5"}
          strokeWidth="2.1"
        />
        <circle
          cx="77"
          cy="67"
          r="6.5"
          stroke={strokeGold}
          strokeOpacity="0.75"
          strokeWidth="1.3"
        />
        <circle cx="77" cy="67" r="2" fill={strokeGold} />

        <circle
          cx="205"
          cy="67"
          r="13"
          fill={wheelFill}
          stroke={strokeMain}
          strokeOpacity={dark ? "0.82" : "0.5"}
          strokeWidth="2.1"
        />
        <circle
          cx="205"
          cy="67"
          r="6.5"
          stroke={strokeGold}
          strokeOpacity="0.75"
          strokeWidth="1.3"
        />
        <circle cx="205" cy="67" r="2" fill={strokeGold} />
      </g>

      {/* Subtle gliding showroom horizon road track */}
      <line x1="12" y1="82" x2="268" y2="82" stroke={`url(#${roadFadeId})`} strokeWidth="1.2" />
      <line
        x1="28"
        y1="88"
        x2="252"
        y2="88"
        stroke={strokeGold}
        strokeOpacity={dark ? "0.35" : "0.28"}
        strokeWidth="1.2"
        strokeLinecap="round"
        className="mc-road-dash"
      />
    </svg>
  );
}

/**
 * Premium full-screen MUSCAT CARS branded loading screen for initial app & locale transitions.
 */
export function BrandedLoadingScreen({
  title = "Loading MUSCAT CARS...",
  subtitle = "Preparing your fleet workspace",
  tagline = "OMAN FLEET ERP",
}: {
  title?: string;
  subtitle?: string;
  tagline?: string;
}) {
  return (
    <div
      data-dark-surface
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-50 flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#0D0C0B] px-5 py-8 text-[#F6F3EC]"
    >
      {/* Subtle warm showroom ambient vignette (pure CSS, zero image/video payload) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(620px 380px at 50% 42%, rgba(207, 169, 104, 0.12) 0%, rgba(20, 18, 16, 0.28) 52%, rgba(13, 12, 11, 0) 100%)",
        }}
      />

      <div className="mc-brand-enter relative flex w-full max-w-md flex-col items-center rounded-3xl border border-[#CFA968]/20 bg-gradient-to-b from-[#151310]/95 via-[#12100E]/95 to-[#0F0E0C]/95 px-6 py-9 text-center shadow-[0_24px_70px_rgba(0,0,0,0.65)] sm:px-10 sm:py-11">
        {/* Crest & Brand Wordmark */}
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#CFA968]/40 bg-gradient-to-br from-[#CFA968]/20 to-[#141210] font-semibold tracking-wider text-[#CFA968] shadow-[0_0_24px_rgba(207,169,104,0.16)]"
          >
            MC
          </span>
          <div className="text-start">
            <p className="text-base font-bold tracking-[0.2em] text-[#F6F3EC] sm:text-lg rtl:tracking-normal">
              MUSCAT <span className="text-[#CFA968]">CARS</span>
            </p>
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9C968B] rtl:tracking-normal">
              {tagline}
            </p>
          </div>
        </div>

        {/* Hairline divider */}
        <div
          aria-hidden="true"
          className="my-6 h-px w-full bg-gradient-to-r from-transparent via-[#CFA968]/30 to-transparent"
        />

        {/* Animated architectural car silhouette */}
        <div className="flex w-full items-center justify-center py-1">
          <MuscatCarSilhouette dark />
        </div>

        {/* Precision gold progress rail */}
        <div
          aria-hidden="true"
          className="mc-progress-track mt-6 h-[2.5px] w-full max-w-[15rem] bg-white/10 sm:max-w-[17rem]"
        >
          <div className="mc-progress-bar" />
        </div>

        {/* Status copy */}
        <h1 className="mt-6 text-base font-semibold tracking-tight text-[#F6F3EC] sm:text-lg">
          {title}
        </h1>
        <p className="mt-1.5 text-xs text-[#9C968B] sm:text-sm">{subtitle}</p>
      </div>
    </div>
  );
}

function WorkspaceSkeletonFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} className="space-y-6">
      <InlineLoadingBar pending />
      {children}
      <span className="sr-only">{label}</span>
    </div>
  );
}

function PageHeaderSkeleton({
  actionCount = 2,
  showSubtitle = true,
}: {
  actionCount?: number;
  showSubtitle?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2.5">
        <SkeletonBlock className="h-3.5 w-32 rounded-full" />
        <SkeletonBlock className="h-8 w-56 max-w-full rounded-xl sm:h-9 sm:w-72" />
        {showSubtitle && <SkeletonBlock className="h-4 w-72 max-w-full rounded-md" />}
      </div>
      {actionCount > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          {sliceKeys(actionCount).map((key, index) => (
            <SkeletonBlock
              key={`hdr-action-${key}`}
              className={`h-11 rounded-full ${index === actionCount - 1 ? "w-36" : "w-28"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TableCardSkeleton({
  columns,
  rows,
  withThumb = false,
  headerBar = false,
}: {
  columns: number;
  rows: number;
  withThumb?: boolean;
  headerBar?: boolean;
}) {
  const headerKeys = sliceKeys(Math.min(columns, 6));
  const rowKeys = sliceKeys(rows);
  const cellKeys = sliceKeys(Math.max(1, Math.min(columns - 2, 4)));

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-[var(--surface)] shadow-[0_6px_24px_rgba(22,21,19,0.04)]">
      {headerBar && (
        <div className="flex items-center justify-between gap-3 border-b border-[var(--edge)] px-5 py-4">
          <SkeletonBlock className="h-5 w-44" />
          <SkeletonBlock className="h-4 w-24 rounded-full" />
        </div>
      )}
      <div className="border-b border-[var(--edge)] bg-[var(--raised)] px-4 py-3.5">
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: `repeat(${headerKeys.length}, minmax(0, 1fr))` }}
        >
          {headerKeys.map((colKey, colIndex) => (
            <SkeletonBlock
              key={`th-${colKey}`}
              className={`h-3 rounded-full ${colIndex === 0 ? "w-24" : "w-16"}`}
            />
          ))}
        </div>
      </div>
      <div className="divide-y divide-[var(--edge)]">
        {rowKeys.map((rowKey) => (
          <div
            key={`row-${rowKey}`}
            className="flex items-center justify-between gap-4 px-4 py-3.5"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {withThumb && <SkeletonBlock className="h-11 w-14 shrink-0 rounded-lg" />}
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonBlock className="h-4 w-40 max-w-full" />
                <SkeletonBlock className="h-3 w-24 max-w-full" />
              </div>
            </div>
            <div className="hidden flex-1 items-center justify-between gap-4 sm:flex">
              {cellKeys.map((cellKey, cellIndex) => (
                <SkeletonBlock
                  key={`cell-${rowKey}-${cellKey}`}
                  className={cellIndex === 0 ? "h-6 w-20 rounded-full" : "h-4 w-20"}
                />
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <SkeletonBlock className="h-8 w-14 rounded-lg" />
              <SkeletonBlock className="hidden h-8 w-14 rounded-lg md:block" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Mirrors app/[locale]/(protected)/dashboard/page.tsx to prevent layout shift on load.
 */
export function DashboardSkeleton({ label = "Loading fleet overview..." }: { label?: string }) {
  return (
    <WorkspaceSkeletonFrame label={label}>
      {/* Showroom Header */}
      <PageHeaderSkeleton actionCount={2} />

      {/* 2 Featured Showroom Vehicle Gallery Cards */}
      <section className="grid gap-5 md:grid-cols-2">
        {["card-1", "card-2"].map((key) => (
          <div
            key={key}
            className="overflow-hidden rounded-[22px] border border-[var(--edge)] bg-[var(--surface)] shadow-[0_8px_28px_rgba(22,21,19,0.05)]"
          >
            <div className="flex h-48 w-full flex-col items-center justify-center bg-gradient-to-b from-[#EAE5DB] via-[#F3EFE7] to-[#FAF8F4] px-8 sm:h-56">
              <MuscatCarSilhouette dark={false} />
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonBlock className="h-5 w-44 max-w-full" />
                <SkeletonBlock className="h-3.5 w-32 max-w-full" />
              </div>
              <div className="shrink-0 space-y-2 text-end">
                <SkeletonBlock className="ms-auto h-4 w-24" />
                <SkeletonBlock className="ms-auto h-3.5 w-16 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Quick Operations Pill Links */}
      <div className="flex flex-wrap gap-2">
        {["p1", "p2", "p3", "p4", "p5"].map((key) => (
          <SkeletonBlock key={key} className="h-10 w-32 rounded-full" />
        ))}
      </div>

      {/* Lower Split: Branch Operations Table + 6-Month Revenue Pace */}
      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <TableCardSkeleton columns={5} rows={4} headerBar />

        <div className="flex flex-col justify-between rounded-[22px] border border-[var(--edge)] bg-[var(--surface)] p-5 shadow-[0_8px_28px_rgba(22,21,19,0.04)] sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-5 w-32" />
            <SkeletonBlock className="h-6 w-16 rounded-full" />
          </div>
          <div className="my-4 space-y-3">
            <SkeletonBlock className="h-32 w-full rounded-xl" />
            <div className="flex justify-between gap-2 px-2">
              {["m1", "m2", "m3", "m4", "m5", "m6"].map((key) => (
                <SkeletonBlock key={key} className="h-3 w-7 rounded-full" />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[var(--edge)] pt-3">
            <SkeletonBlock className="h-3.5 w-44" />
            <SkeletonBlock className="h-4 w-20" />
          </div>
        </div>
      </div>

      {/* Operational Metrics Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-3.5 w-40 rounded-full" />
          <SkeletonBlock className="h-3.5 w-20 rounded-full" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {sliceKeys(8).map((key) => (
            <div
              key={`kpi-${key}`}
              className="flex min-h-[5.5rem] flex-col justify-between rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-3.5 shadow-[0_2px_10px_rgba(22,21,19,0.03)]"
            >
              <SkeletonBlock className="h-3.5 w-28" />
              <SkeletonBlock className="h-6 w-20" />
            </div>
          ))}
        </div>
      </section>
    </WorkspaceSkeletonFrame>
  );
}

/**
 * Mirrors app/[locale]/(protected)/fleet/page.tsx (5-column filters, status pills, 9-column table).
 */
export function FleetPageSkeleton({ label = "Loading fleet vehicles..." }: { label?: string }) {
  return (
    <WorkspaceSkeletonFrame label={label}>
      <PageHeaderSkeleton actionCount={2} />

      {/* FleetControls 5-column filter bar + status pills */}
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {["f1", "f2", "f3", "f4", "f5"].map((key) => (
            <div key={key} className="space-y-1.5">
              <SkeletonBlock className="h-3 w-20 rounded-full" />
              <SkeletonBlock className="h-11 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"].map((key) => (
            <SkeletonBlock key={key} className="h-10 w-24 rounded-full" />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <SkeletonBlock className="h-4 w-28" />
          <div className="flex gap-3">
            <SkeletonBlock className="h-3.5 w-20 rounded-full" />
            <SkeletonBlock className="h-3.5 w-24 rounded-full" />
            <SkeletonBlock className="h-3.5 w-20 rounded-full" />
          </div>
        </div>
      </div>

      {/* Fleet Vehicle Table */}
      <TableCardSkeleton columns={6} rows={6} withThumb />
    </WorkspaceSkeletonFrame>
  );
}

/**
 * Mirrors app/[locale]/(protected)/rentals/page.tsx (pills, booking form card, bookings table).
 */
export function RentalsPageSkeleton({
  label = "Loading bookings & rental agreements...",
}: {
  label?: string;
}) {
  return (
    <WorkspaceSkeletonFrame label={label}>
      <PageHeaderSkeleton actionCount={0} />

      {/* Quick Operations Pill Links */}
      <div className="flex flex-wrap gap-2">
        {["rp1", "rp2", "rp3", "rp4", "rp5"].map((key) => (
          <SkeletonBlock key={key} className="h-10 w-32 rounded-full" />
        ))}
      </div>

      {/* New Booking Form Card */}
      <section className="space-y-5 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5 shadow-[0_6px_24px_rgba(22,21,19,0.04)] sm:p-6">
        <SkeletonBlock className="h-6 w-60" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sliceKeys(9).map((key) => (
            <div key={`rf-${key}`} className="space-y-1.5">
              <SkeletonBlock className="h-3 w-28 rounded-full" />
              <SkeletonBlock className="h-11 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <div className="flex justify-end pt-2">
          <SkeletonBlock className="h-11 w-40 rounded-full" />
        </div>
      </section>

      {/* Bookings & Rental Agreements Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-[var(--surface)] shadow-[0_6px_24px_rgba(22,21,19,0.04)]">
        <div className="border-b border-[var(--edge)] p-4">
          <SkeletonBlock className="h-5 w-52" />
        </div>
        <div className="grid gap-3 border-b border-[var(--edge)] p-4 sm:grid-cols-2 lg:grid-cols-5">
          {["bf1", "bf2", "bf3", "bf4", "bf5"].map((key) => (
            <SkeletonBlock key={key} className="h-11 w-full rounded-lg" />
          ))}
        </div>
        <div className="divide-y divide-[var(--edge)]">
          {sliceKeys(5).map((key) => (
            <div
              key={`brow-${key}`}
              className="flex items-center justify-between gap-4 px-4 py-3.5"
            >
              <div className="space-y-1.5">
                <SkeletonBlock className="h-4 w-44" />
                <SkeletonBlock className="h-3 w-28" />
              </div>
              <SkeletonBlock className="hidden h-4 w-32 sm:block" />
              <SkeletonBlock className="hidden h-6 w-20 rounded-full md:block" />
              <SkeletonBlock className="h-4 w-20" />
            </div>
          ))}
        </div>
      </section>
    </WorkspaceSkeletonFrame>
  );
}

/**
 * Reusable workspace skeleton for Customers, Ledger, Finance, Invoices, Reports, and default protected routes.
 */
export function DataTablePageSkeleton({
  label = "Loading workspace...",
  showKpis = true,
  filterInputs = 3,
  statusPills = 4,
  actionButtons = 2,
  columns = 5,
  rows = 6,
}: {
  label?: string;
  showKpis?: boolean;
  filterInputs?: number;
  statusPills?: number;
  actionButtons?: number;
  columns?: number;
  rows?: number;
}) {
  return (
    <WorkspaceSkeletonFrame label={label}>
      <PageHeaderSkeleton actionCount={actionButtons} />

      {showKpis && (
        <div className="grid gap-4 md:grid-cols-3">
          {["k1", "k2", "k3"].map((key) => (
            <div
              key={key}
              className="flex min-h-[6.5rem] flex-col justify-between rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-[0_6px_24px_rgba(22,21,19,0.04)]"
            >
              <SkeletonBlock className="h-3.5 w-28 rounded-full" />
              <SkeletonBlock className="h-7 w-24" />
            </div>
          ))}
        </div>
      )}

      {(filterInputs > 0 || statusPills > 0) && (
        <div className="space-y-3 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-[0_4px_18px_rgba(22,21,19,0.03)]">
          {filterInputs > 0 && (
            <div
              className={`grid gap-3 ${
                filterInputs === 1
                  ? "max-w-xl grid-cols-1"
                  : filterInputs === 2
                    ? "sm:grid-cols-2"
                    : "sm:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {sliceKeys(filterInputs).map((key) => (
                <SkeletonBlock key={`fi-${key}`} className="h-11 w-full rounded-lg" />
              ))}
            </div>
          )}
          {statusPills > 0 && (
            <div className="flex flex-wrap gap-2">
              {sliceKeys(statusPills).map((key) => (
                <SkeletonBlock key={`sp-${key}`} className="h-9 w-24 rounded-full" />
              ))}
            </div>
          )}
        </div>
      )}

      <TableCardSkeleton columns={columns} rows={rows} />
    </WorkspaceSkeletonFrame>
  );
}

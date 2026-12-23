"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

function NavIcon({
  href,
  active,
  size = "sm",
}: {
  href: string;
  active: boolean;
  size?: "sm" | "md";
}) {
  const cls = `${size === "md" ? "h-5 w-5" : "h-4 w-4"} shrink-0 transition-colors ${
    active ? "text-[#F0D394]" : "text-[#94A9C4] group-hover:text-[#E2ECF8]"
  }`;

  const renderPaths = () => {
    if (href === "/dashboard") {
      return (
        <>
          <rect x="3" y="3" width="7.5" height="7.5" rx="1.8" />
          <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8" />
          <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8" />
          <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8" />
        </>
      );
    }
    if (href.startsWith("/rentals")) {
      return (
        <>
          <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
          <path d="M8 2.5v4M16 2.5v4M3.5 9.5h17" />
        </>
      );
    }
    if (href.startsWith("/operations")) {
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      );
    }
    if (href.startsWith("/transfers")) {
      return <path d="M7 7h11l-3-3M17 17H6l3 3" />;
    }
    if (href.startsWith("/fleet")) {
      return (
        <>
          <path d="M4 15l1.5-4.5A2 2 0 0 1 7.4 9h9.2a2 2 0 0 1 1.9 1.5L20 15" />
          <path d="M3 15h18v3a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3Z" />
          <circle cx="7" cy="15" r="1" />
          <circle cx="17" cy="15" r="1" />
        </>
      );
    }
    if (href.startsWith("/customers/blacklist")) {
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="m6 6 12 12" />
        </>
      );
    }
    if (href.startsWith("/customers")) {
      return (
        <>
          <circle cx="9.5" cy="8" r="3.2" />
          <path d="M3.5 19a6 6 0 0 1 12 0" />
          <path d="M16.5 10.5a2.5 2.5 0 1 0 0-5M20.5 19a4.5 4.5 0 0 0-3-4.2" />
        </>
      );
    }
    if (href.startsWith("/service") || href.startsWith("/near-to-service")) {
      return (
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2-2 2.3-2.3Z" />
      );
    }
    if (href.startsWith("/expiry")) {
      return (
        <>
          <path d="M12 3 3 19h18L12 3Z" />
          <path d="M12 9v4M12 16h.01" />
        </>
      );
    }
    if (href.startsWith("/finance")) {
      return (
        <>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      );
    }
    if (href.startsWith("/invoices")) {
      return (
        <>
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
          <path d="M9 8h6M9 12h6M9 16h4" />
        </>
      );
    }
    if (href.startsWith("/ledger")) {
      return (
        <>
          <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3V4Z" />
          <path d="M9 9h6M9 13h6" />
        </>
      );
    }
    if (href.startsWith("/daily-activity") || href.startsWith("/reports")) {
      return <path d="M4 19h16M7 15v-4M12 15V7M17 15v-6" />;
    }
    if (href.startsWith("/admin/branches")) {
      return <path d="M4 20V6l8-3 8 3v14M9 10h2M13 10h2M9 14h2M13 14h2M10 20v-3h4v3" />;
    }
    if (href.startsWith("/admin/users")) {
      return (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </>
      );
    }
    return (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3v2.2M12 18.8V21M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M3 12h2.2M18.8 12H21M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
      </>
    );
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cls}
    >
      {renderPaths()}
    </svg>
  );
}

function NavPendingIndicator({ active, mobile = false }: { active: boolean; mobile?: boolean }) {
  const { pending } = useLinkStatus();
  if (mobile) {
    return (
      <span
        aria-hidden="true"
        data-pending={pending ? "true" : undefined}
        className="mc-nav-pending absolute end-2.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#D8B467]"
      />
    );
  }
  if (active) {
    return (
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full bg-[#CFA968] shadow-[0_0_8px_rgba(207,169,104,0.85)]"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-pending={pending ? "true" : undefined}
      className="mc-nav-pending h-2 w-2 rounded-full bg-[#CFA968] shadow-[0_0_8px_rgba(207,169,104,0.85)]"
    />
  );
}

export type ConciergeNavItem = {
  href: string;
  label: string;
  group: "operations" | "fleet" | "finance" | "admin";
  badge?: number | string;
  badgeTone?: "default" | "gold" | "alert";
};

function isItemActive(pathname: string, locale: string, href: string) {
  const full = `/${locale}${href}`;
  if (href === "/dashboard") return pathname === full || pathname === `/${locale}`;
  if (href === "/finance/advance") return pathname.startsWith(`/${locale}/finance`);
  return pathname === full || pathname.startsWith(`${full}/`);
}

export function ConciergeSidebarNav({
  locale,
  groups,
}: {
  locale: string;
  groups: { key: string; label: string; items: ConciergeNavItem[] }[];
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={locale === "ar" ? "القائمة الرئيسية" : "Primary navigation"}
      className="space-y-5"
    >
      {groups.map((group, idx) => (
        <div key={group.key} className={idx > 0 ? "border-t border-white/[0.08] pt-4" : ""}>
          <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#8FA6C4] rtl:tracking-normal">
            {group.label}
          </p>
          <div className="space-y-1">
            {group.items.map((item) => {
              const active = isItemActive(pathname, locale, item.href);
              return (
                <Link
                  key={item.href}
                  href={`/${locale}${item.href}` as never}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex min-h-10 items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13.5px] leading-snug transition-all ${
                    active
                      ? "bg-gradient-to-r from-[#D8B467]/22 to-[#D8B467]/10 font-semibold text-[#FFFFFF] ring-1 ring-[#D8B467]/40 shadow-[0_2px_10px_rgba(7,14,24,0.3)]"
                      : "font-medium text-[#D8E2F0] hover:bg-white/[0.07] hover:text-[#FFFFFF]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <NavIcon href={item.href} active={active} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {item.badge !== undefined && item.badge !== 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                          item.badgeTone === "alert"
                            ? "bg-red-500/25 text-[#FCA5A5] ring-1 ring-red-400/25"
                            : item.badgeTone === "gold"
                              ? "bg-[#D8B467]/20 text-[#F0D394]"
                              : "bg-white/[0.1] text-[#DCE6F2]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    <NavPendingIndicator active={active} />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function ConciergeMobileNav({
  locale,
  items,
}: {
  locale: string;
  items: ConciergeNavItem[];
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={locale === "ar" ? "التنقل السريع" : "Mobile navigation"}
      data-app-ui
      data-dark-surface
      className="fixed inset-x-0 bottom-0 z-30 grid min-h-[4.25rem] w-full max-w-[100vw] grid-flow-col auto-cols-[minmax(4.6rem,1fr)] items-center gap-0.5 overflow-x-auto border-t border-white/12 bg-[#0F1C2E]/98 px-2 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(7,14,24,0.34)] backdrop-blur lg:hidden print:hidden"
    >
      {items.map((item) => {
        const active = isItemActive(pathname, locale, item.href);
        return (
          <Link
            key={item.href}
            href={`/${locale}${item.href}` as never}
            aria-current={active ? "page" : undefined}
            className={`group relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 px-1.5 py-1 text-center text-[11px] transition-transform duration-150 active:scale-95 sm:text-xs ${
              active
                ? "font-semibold text-[#F0D394]"
                : "font-medium text-[#94A9C4] hover:text-[#FFFFFF]"
            }`}
          >
            <NavPendingIndicator active={active} mobile />
            <span
              className={`inline-flex items-center justify-center rounded-full px-3.5 py-1 transition-colors ${
                active ? "bg-[#D8B467]/20" : "group-hover:bg-white/[0.08]"
              }`}
            >
              <NavIcon href={item.href} active={active} size="md" />
            </span>
            <span className="max-w-full truncate leading-tight">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

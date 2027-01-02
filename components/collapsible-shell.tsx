"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { Breadcrumbs } from "./breadcrumbs";
import { LanguageSwitcher } from "./language-switcher";
import { LogoutButton } from "./logout-button";
import { OperationalFilters } from "./operational-filters";

const SIDEBAR_COOKIE_NAME = "mc_sidebar_collapsed";
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function persistSidebarPreference(collapsed: boolean) {
  const value = collapsed ? "1" : "0";
  const maybeCookieStore = (
    window as unknown as {
      cookieStore?: {
        set: (opts: {
          name: string;
          value: string;
          path?: string;
          expires?: number;
          sameSite?: "lax" | "strict" | "none";
        }) => Promise<void>;
      };
    }
  ).cookieStore;

  if (maybeCookieStore?.set) {
    void maybeCookieStore
      .set({
        name: SIDEBAR_COOKIE_NAME,
        value,
        path: "/",
        expires: Date.now() + SIDEBAR_COOKIE_MAX_AGE * 1000,
        sameSite: "lax",
      })
      .catch(() => {
        // Fallback silently if the Cookie Store API rejects in restricted contexts.
      });
    return;
  }

  // biome-ignore lint/suspicious/noDocumentCookie: fallback for browsers without the Cookie Store API
  document.cookie = `${SIDEBAR_COOKIE_NAME}=${value}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}; SameSite=Lax`;
}

function SidebarToggleIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 rtl:scale-x-[-1]"
    >
      <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
      <line x1="7.5" y1="3.5" x2="7.5" y2="16.5" />
      {collapsed ? <path d="M11.2 8L13.5 10L11.2 12" /> : <path d="M13.5 8L11.2 10L13.5 12" />}
    </svg>
  );
}

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-5 w-6 flex-col items-end justify-between py-[1px]"
    >
      <span
        className={`block h-[2.5px] rounded-full bg-current transition-all duration-300 ease-in-out ${
          open ? "w-full translate-y-[7.5px] rotate-45" : "mc-menu-bar-1 w-full"
        }`}
      />
      <span
        className={`block h-[2.5px] rounded-full bg-current transition-all duration-300 ease-in-out ${
          open ? "w-0 opacity-0" : "mc-menu-bar-2 w-full"
        }`}
      />
      <span
        className={`block h-[2.5px] rounded-full bg-current transition-all duration-300 ease-in-out ${
          open ? "w-full -translate-y-[7.5px] -rotate-45" : "mc-menu-bar-3 w-full"
        }`}
      />
    </span>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      className="h-4 w-4"
    >
      <line x1="5" y1="5" x2="15" y2="15" />
      <line x1="15" y1="5" x2="5" y2="15" />
    </svg>
  );
}

export function CollapsibleAppShell({
  initialCollapsed,
  locale,
  sidebarBody,
  sidebarIdentity,
  mobileNotification,
  mobileNav,
  children,
}: {
  initialCollapsed: boolean;
  locale: string;
  sidebarBody: ReactNode;
  sidebarIdentity: ReactNode;
  mobileNotification?: ReactNode;
  mobileNav: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    void pathname;
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  function setSidebarCollapsed(next: boolean) {
    setCollapsed(next);
    persistSidebarPreference(next);
  }

  return (
    <div
      data-app-shell
      data-sidebar-collapsed={collapsed ? "true" : "false"}
      className="min-h-screen min-w-0 bg-[var(--canvas)] text-[var(--ink)] lg:flex"
    >
      {/* Desktop Executive Navy & Gold Sidebar (fixed to viewport so drawers never cause jumps) */}
      {!collapsed && (
        <aside
          id="concierge-sidebar"
          data-app-ui
          data-concierge-rail
          data-dark-surface
          className="hidden shrink-0 border-e border-white/10 bg-gradient-to-b from-[#0F1C2E] via-[#13243B] to-[#0D1828] text-[#F8FAFC] shadow-[4px_0_24px_rgba(15,28,46,0.16)] lg:fixed lg:inset-y-0 lg:start-0 lg:z-20 lg:flex lg:w-[276px] lg:flex-col xl:w-[288px] print:hidden"
        >
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5 xl:px-5 xl:py-6">
            {/* Brand Title, Language Pill & Collapse Button */}
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/${locale}` as never}
                className="shrink-0 text-[14px] font-bold tracking-[0.16em] text-[#FFFFFF] xl:text-[15px] xl:tracking-[0.2em]"
              >
                MUSCAT <span className="text-[#E0BD72]">CARS</span>
              </Link>
              <div className="flex shrink-0 items-center gap-1.5">
                <LanguageSwitcher className="rounded-lg border border-[#D8B467]/40 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-[#F0D394] transition-colors hover:bg-[#D8B467]/20" />
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  aria-expanded="true"
                  aria-controls="concierge-sidebar"
                  aria-label={t("hideSidebar")}
                  title={t("hideSidebar")}
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] text-[#CBD5E1] transition-colors hover:border-[#D8B467]/50 hover:bg-[#D8B467]/15 hover:text-[#F0D394]"
                >
                  <SidebarToggleIcon collapsed={false} />
                </button>
              </div>
            </div>

            {sidebarBody}
          </div>

          {/* Bottom Identity & Quick Controls */}
          <div className="border-t border-white/10 bg-[#0B1523]/70 px-4 py-3.5 xl:px-5">
            <div className="flex items-center justify-between gap-2">
              {sidebarIdentity}
              <div className="flex shrink-0 items-center gap-1.5">
                <OperationalFilters direction="up" variant="sidebar" />
                <LogoutButton variant="sidebar" />
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Mobile & Tablet Slide-Out Executive Navy Drawer (< 1024px) */}
      {mobileOpen && (
        <div
          data-app-ui
          className="fixed inset-0 z-50 flex justify-end lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t("menu")}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label={t("hideSidebar")}
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-[#070E18]/70 backdrop-blur-[2px]"
          />

          <aside
            id="mobile-concierge-drawer"
            data-concierge-rail
            data-dark-surface
            className="relative z-10 flex h-dvh w-[min(86vw,320px)] flex-col border-s border-white/12 bg-gradient-to-b from-[#0F1C2E] via-[#13243B] to-[#0D1828] text-[#F8FAFC] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B1523]/60 px-4 py-4">
              <Link
                href={`/${locale}` as never}
                onClick={() => setMobileOpen(false)}
                className="shrink-0 text-sm font-bold tracking-[0.16em] text-[#FFFFFF]"
              >
                MUSCAT <span className="text-[#E0BD72]">CARS</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={t("hideSidebar")}
                title={t("hideSidebar")}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#E2E8F0] transition-colors hover:border-[#D8B467]/50 hover:bg-[#D8B467]/15 hover:text-[#F0D394]"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
              {sidebarBody}
            </div>

            <div className="space-y-3 border-t border-white/10 bg-[#0B1523]/70 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <div className="flex items-center justify-between gap-2">
                {sidebarIdentity}
                <LanguageSwitcher className="shrink-0 rounded-lg border border-[#D8B467]/40 bg-white/[0.05] px-2.5 py-1.5 text-xs font-semibold text-[#F0D394] transition-colors hover:bg-[#D8B467]/20" />
              </div>
              <div className="flex justify-end border-t border-white/10 pt-2.5">
                <LogoutButton variant="drawer" />
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Right Column: Mobile/Tablet Header, Collapsed Desktop Top Bar, and Main Canvas */}
      <div
        className={`flex min-w-0 max-w-full flex-1 flex-col overflow-x-clip ${
          collapsed ? "" : "lg:ps-[276px] xl:ps-[288px]"
        }`}
      >
        {/* Mobile & Tablet Executive Navy Header (< 1024px) */}
        <header
          data-app-ui
          data-dark-surface
          className="sticky top-0 z-30 flex h-14 w-full max-w-[100vw] items-center justify-between gap-2 border-b border-white/10 bg-[#0F1C2E]/96 px-3 text-[#F8FAFC] shadow-[0_2px_12px_rgba(15,28,46,0.18)] backdrop-blur sm:h-15 sm:px-4 lg:hidden print:hidden"
        >
          <Link
            href={`/${locale}` as never}
            className="flex min-w-0 shrink items-center truncate text-[13px] font-bold tracking-[0.14em] text-[#FFFFFF] sm:text-sm sm:tracking-[0.18em]"
          >
            <span className="truncate">
              MUSCAT <span className="text-[#E0BD72]">CARS</span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {mobileNotification}
            <OperationalFilters direction="down" variant="mobileHeader" />
            <LanguageSwitcher className="inline-flex h-9 shrink-0 items-center rounded-lg border border-[#D8B467]/40 bg-white/[0.06] px-2.5 text-[11px] font-semibold text-[#F0D394] transition-colors hover:bg-[#D8B467]/20 sm:text-xs" />
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-concierge-drawer"
              aria-label={mobileOpen ? t("hideSidebar") : t("showSidebar")}
              title={mobileOpen ? t("hideSidebar") : t("showSidebar")}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#FFFFFF] transition active:scale-95 hover:border-[#D8B467]/50 hover:bg-white/12 hover:text-[#F0D394]"
            >
              <HamburgerIcon open={mobileOpen} />
            </button>
          </div>
        </header>

        {/* Slim Crisp Desktop Bar — shown ONLY when desktop left sidebar is hidden */}
        {collapsed && (
          <header
            data-app-ui
            data-collapsed-topbar
            className="sticky top-0 z-20 hidden h-14 items-center justify-between gap-4 border-b border-[#DDE3EC] bg-white/95 px-6 backdrop-blur lg:flex lg:px-10 print:hidden"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-expanded="false"
                aria-controls="concierge-sidebar"
                aria-label={t("showSidebar")}
                title={t("showSidebar")}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-[#D8DEE8] bg-white px-3.5 text-xs font-semibold text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#8A6420]"
              >
                <SidebarToggleIcon collapsed={true} />
                <span>{t("menu")}</span>
              </button>
              <span aria-hidden="true" className="h-4 w-px bg-[#DDE3EC]" />
              <Link
                href={`/${locale}` as never}
                className="shrink-0 text-[13px] font-bold tracking-[0.18em] text-[#0F172A]"
              >
                MUSCAT <span className="text-[#8A6420]">CARS</span>
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <OperationalFilters direction="down" />
              <LanguageSwitcher className="inline-flex h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#C89B4B] hover:text-[#8A6420]" />
              <LogoutButton />
            </div>
          </header>
        )}

        {/* Warm Ivory Gallery Main Canvas */}
        <main
          data-ivory-canvas
          className={`min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 md:px-8 lg:px-10 lg:pb-10 ${
            collapsed ? "lg:pt-6" : "lg:pt-8"
          }`}
        >
          <div className={`mx-auto min-w-0 ${collapsed ? "max-w-[1440px]" : "max-w-[1380px]"}`}>
            <header
              data-global-print-header
              className="mb-4 hidden items-center justify-between border-b-2 border-[#183953] pb-3 print:flex"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#183953] bg-[#eef3f8] text-sm font-extrabold text-[#183953]">
                  MC
                </div>
                <div>
                  <p className="text-lg font-extrabold tracking-wide text-[#183953]">
                    MUSCAT <span className="text-[#947026]">CARS</span>
                  </p>
                  <p className="text-xs font-semibold text-[#475569]" dir="rtl">
                    مسقط لتأجير السيارات · سلطنة عُمان
                  </p>
                </div>
              </div>
              <p className="text-xs font-semibold text-[#334155]">
                Muscat Cars Rent A Car · Sultanate of Oman (OMR)
              </p>
            </header>
            <Breadcrumbs locale={locale} />
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      {mobileNav}
    </div>
  );
}

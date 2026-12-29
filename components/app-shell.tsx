import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { canAccessDailyActivity } from "@/features/daily-activity/calculations";
import { getConciergeShellSummary } from "@/features/dashboard/shell-summary";
import { formatOMR } from "@/features/rentals/calculations";
import { can, getIdentity } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { AttentionNotifications } from "./attention-notifications";
import { CollapsibleAppShell } from "./collapsible-shell";
import { ConciergeMobileNav, type ConciergeNavItem, ConciergeSidebarNav } from "./concierge-nav";

const SIDEBAR_COOKIE_NAME = "mc_sidebar_collapsed";

export async function AppShell({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: string;
}) {
  const [cookieStore, identity, t, tDash, tStatus] = await Promise.all([
    cookies(),
    getIdentity(),
    getTranslations("nav"),
    getTranslations("dashboard"),
    getTranslations("status"),
  ]);

  const initialCollapsed = cookieStore.get(SIDEBAR_COOKIE_NAME)?.value === "1";

  const summary = identity
    ? await getConciergeShellSummary(identity).catch(() => ({
        monthlyRevenueBaisa: 0,
        outstandingBaisa: 0,
        totalVehicles: 0,
        availableVehicles: 0,
        openRentals: 0,
        activeCustomers: 0,
        lateVehicles: 0,
        nearService: 0,
        expiringDocs: 0,
        canViewFinance: can(identity, "finance", "read"),
        canViewFleet: can(identity, "fleet", "read"),
        canViewRentals: can(identity, "rentals", "read"),
      }))
    : null;

  const rawItems: Array<ConciergeNavItem & { module: string; alsoRequires?: string }> = [
    { href: "/dashboard", label: t("overview"), module: "dashboard", group: "operations" },
    {
      href: "/daily-activity",
      label: t("activity"),
      module: "daily-activity",
      group: "operations",
    },
    {
      href: "/rentals",
      label: t("rentals"),
      module: "rentals",
      group: "operations",
      badge: summary?.openRentals,
    },
    { href: "/transfers", label: t("transfer"), module: "rentals", group: "operations" },
    {
      href: "/fleet",
      label: t("fleet"),
      module: "fleet",
      group: "fleet",
      badge: summary?.totalVehicles,
    },
    {
      href: "/service",
      label: t("service"),
      module: "fleet",
      group: "fleet",
      badge: summary?.nearService,
      badgeTone: "alert",
    },
    {
      href: "/expiry",
      label: t("expiry"),
      module: "fleet",
      group: "fleet",
      badge: summary?.expiringDocs,
      badgeTone: "alert",
    },
    { href: "/finance/advance", label: t("finance"), module: "finance", group: "finance" },
    { href: "/invoices", label: t("invoices"), module: "finance", group: "finance" },
    {
      href: "/ledger",
      label: t("ledger"),
      module: "finance",
      alsoRequires: "customers",
      group: "finance",
    },
    { href: "/reports", label: t("reports"), module: "reports", group: "finance" },
    {
      href: "/customers",
      label: t("customers"),
      module: "customers",
      group: "admin",
      badge: summary?.activeCustomers,
    },
    { href: "/admin/branches", label: t("branches"), module: "branches", group: "admin" },
    { href: "/admin/users", label: t("users"), module: "users", group: "admin" },
    { href: "/settings", label: t("settings"), module: "settings", group: "admin" },
  ];

  const items: ConciergeNavItem[] = rawItems
    .filter(
      (x) =>
        identity &&
        (x.module === "daily-activity"
          ? canAccessDailyActivity(identity)
          : can(identity, x.module, "read")) &&
        (!x.alsoRequires || can(identity, x.alsoRequires, "read")),
    )
    .map(({ module: _m, alsoRequires: _a, ...item }) => item);

  const groups = [
    { key: "operations", label: t("groupOperations") },
    { key: "fleet", label: t("groupFleet") },
    { key: "finance", label: t("groupFinance") },
    { key: "admin", label: t("groupAdmin") },
  ]
    .map((group) => ({
      ...group,
      items: items.filter((item) => item.group === group.key),
    }))
    .filter((group) => group.items.length > 0);

  const sidebarBody = (
    <>
      {/* Live Executive Summary Card (only metrics the signed-in user is permitted to view) */}
      {summary && (summary.canViewFinance || summary.canViewFleet) && (
        <div className="rounded-2xl border border-[#D8B467]/30 bg-gradient-to-br from-[#1C385A]/80 via-[#162C47]/70 to-[#112238]/80 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          {summary.canViewFinance && (
            <>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#E6C67C]">
                {tDash("monthlyRevenue")}
              </p>
              <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-[#FFFFFF]">
                {formatOMR(summary.monthlyRevenueBaisa)}
              </p>
            </>
          )}
          <div
            className={`${summary.canViewFinance ? "mt-3.5 border-t border-white/12 pt-3" : ""} space-y-1.5 text-xs`}
          >
            {summary.canViewFinance && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#B8C7DC]">{tDash("outstandingShort")}</span>
                <span className="font-semibold tabular-nums text-[#F8FAFC]">
                  {formatOMR(summary.outstandingBaisa)}
                </span>
              </div>
            )}
            {summary.canViewFleet && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#B8C7DC]">{tDash("fleetAvailable")}</span>
                <span className="font-semibold tabular-nums text-[#6EE7B7]">
                  {tDash("readyCount", {
                    available: summary.availableVehicles,
                    total: summary.totalVehicles,
                  })}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Categorized Navigation */}
      <ConciergeSidebarNav locale={locale} groups={groups} />
    </>
  );

  const mobileNotification = summary ? (
    <AttentionNotifications
      locale={locale}
      variant="mobileHeader"
      counts={{
        lateVehicles: summary.lateVehicles,
        nearService: summary.nearService,
        expiringDocs: summary.expiringDocs,
        canViewRentals: summary.canViewRentals,
        canViewFleet: summary.canViewFleet,
      }}
    />
  ) : null;

  const initials = (identity?.displayName ?? "MC")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const sidebarIdentity = (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D8B467]/45 bg-[#183953] text-xs font-bold text-[#F0D394]"
      >
        {initials || "MC"}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-[#FFFFFF]">{identity?.displayName}</p>
        {identity?.role && (
          <p className="truncate text-[11px] font-medium text-[#B8C7DC]">
            {translateStatus(tStatus, identity.role)}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <CollapsibleAppShell
      initialCollapsed={initialCollapsed}
      locale={locale}
      sidebarBody={sidebarBody}
      sidebarIdentity={sidebarIdentity}
      mobileNotification={mobileNotification}
      mobileNav={<ConciergeMobileNav locale={locale} items={items} />}
    >
      {children}
    </CollapsibleAppShell>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Crumb = {
  label: string;
  href?: string;
};

export function Breadcrumbs({ locale }: { locale: string }) {
  const pathname = usePathname() ?? "";
  const tNav = useTranslations("nav");
  const tFinance = useTranslations("finance");
  const tCrumb = useTranslations("breadcrumbs");

  const cleanPath = pathname.replace(new RegExp(`^/${locale}(?=/|$)`), "") || "/dashboard";
  const segments = cleanPath.split("/").filter(Boolean);

  if (segments.length === 0 || (segments.length === 1 && segments[0] === "dashboard")) {
    return (
      <nav
        aria-label={tCrumb("ariaLabel")}
        data-app-ui
        className="mb-4 flex items-center gap-1.5 text-xs text-[var(--muted)] print:hidden"
      >
        <span aria-current="page" className="font-semibold text-[var(--ink)]">
          {tCrumb("home")}
        </span>
      </nav>
    );
  }

  const crumbs: Crumb[] = [{ label: tCrumb("home"), href: `/${locale}/dashboard` }];

  const first = segments[0];
  const second = segments[1];
  const third = segments[2];

  const financeLabel = (mod: string) => {
    switch (mod) {
      case "advance":
        return tFinance("modules.advance");
      case "payback":
        return tFinance("modules.payback");
      case "receipts":
        return tFinance("modules.receipts");
      case "fine":
      case "fines":
        return tFinance("modules.fine");
      case "legal-fine":
      case "legal-fines":
        return tFinance("modules.legal-fine");
      default:
        return mod;
    }
  };

  const docKindLabel = (kind: string) => {
    switch (kind) {
      case "agreement":
        return tCrumb("agreement");
      case "return":
        return tCrumb("return");
      case "invoice":
        return tCrumb("invoice");
      case "legal-fine":
        return tCrumb("legalFine");
      case "receipt":
        return tCrumb("receipt");
      default:
        return kind;
    }
  };

  const opViewLabel = (view: string) => {
    switch (view) {
      case "late-car":
        return tCrumb("lateCar");
      case "booked":
        return tCrumb("booked");
      case "available":
        return tCrumb("available");
      case "rented":
        return tCrumb("rented");
      default:
        return view.replaceAll("-", " ");
    }
  };

  if (first === "daily-activity") {
    crumbs.push({ label: tNav("activity") });
  } else if (first === "rentals") {
    crumbs.push({ label: tNav("rentals"), href: second ? `/${locale}/rentals` : undefined });
    if (second) {
      crumbs.push({ label: UUID_RE.test(second) ? tCrumb("details") : second });
    }
  } else if (first === "operations") {
    crumbs.push({ label: tCrumb("operations"), href: `/${locale}/rentals` });
    if (second) {
      crumbs.push({ label: opViewLabel(second) });
    }
  } else if (first === "transfers") {
    crumbs.push({ label: tNav("transfer") });
  } else if (first === "fleet") {
    crumbs.push({ label: tNav("fleet"), href: second ? `/${locale}/fleet` : undefined });
    if (second === "new") crumbs.push({ label: tCrumb("newVehicle") });
    else if (second === "master") crumbs.push({ label: tCrumb("vehicleMaster") });
    else if (second) crumbs.push({ label: UUID_RE.test(second) ? tCrumb("details") : second });
  } else if (first === "service") {
    crumbs.push({ label: tNav("fleet"), href: `/${locale}/fleet` });
    crumbs.push({ label: tNav("service") });
  } else if (first === "near-to-service") {
    crumbs.push({ label: tNav("fleet"), href: `/${locale}/fleet` });
    crumbs.push({ label: tNav("nearToService") });
  } else if (first === "expiry") {
    crumbs.push({ label: tNav("fleet"), href: `/${locale}/fleet` });
    crumbs.push({ label: tNav("expiry") });
  } else if (first === "finance") {
    crumbs.push({
      label: tNav("finance"),
      href: second ? `/${locale}/finance/advance` : undefined,
    });
    if (second) {
      crumbs.push({
        label: financeLabel(second),
        href: third ? `/${locale}/finance/${second}` : undefined,
      });
    }
    if (third) {
      crumbs.push({ label: UUID_RE.test(third) ? tCrumb("details") : third });
    }
  } else if (first === "invoices") {
    crumbs.push({ label: tNav("invoices"), href: second ? `/${locale}/invoices` : undefined });
    if (second) {
      crumbs.push({ label: UUID_RE.test(second) ? tCrumb("details") : second });
    }
  } else if (first === "ledger") {
    crumbs.push({ label: tNav("ledger"), href: second ? `/${locale}/ledger` : undefined });
    if (second === "print") crumbs.push({ label: tCrumb("print") });
  } else if (first === "reports") {
    crumbs.push({ label: tNav("reports"), href: second ? `/${locale}/reports` : undefined });
    if (second === "print") crumbs.push({ label: tCrumb("print") });
  } else if (first === "customers") {
    crumbs.push({ label: tNav("customers"), href: second ? `/${locale}/customers` : undefined });
    if (second === "new") crumbs.push({ label: tCrumb("newCustomer") });
    else if (second === "blacklist") crumbs.push({ label: tCrumb("blacklist") });
    else if (second) crumbs.push({ label: UUID_RE.test(second) ? tCrumb("details") : second });
  } else if (first === "admin") {
    crumbs.push({ label: tCrumb("administration") });
    if (second === "branches") crumbs.push({ label: tNav("branches") });
    else if (second === "users") crumbs.push({ label: tNav("users") });
    else if (second) crumbs.push({ label: second });
  } else if (first === "settings") {
    crumbs.push({ label: tNav("settings"), href: second ? `/${locale}/settings` : undefined });
    if (second === "signature") crumbs.push({ label: tCrumb("signature") });
  } else if (first === "documents") {
    crumbs.push({ label: tCrumb("documents") });
    if (second) crumbs.push({ label: docKindLabel(second) });
  } else {
    crumbs.push({ label: first.replaceAll("-", " ") });
  }

  return (
    <nav
      aria-label={tCrumb("ariaLabel")}
      data-app-ui
      className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)] print:hidden"
    >
      <ol className="flex flex-wrap items-center gap-1.5">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <li
              key={`${crumb.href ?? "current"}-${crumb.label}`}
              className="inline-flex items-center gap-1.5"
            >
              {index > 0 && (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5 shrink-0 text-[#94a3b8] rtl:rotate-180"
                >
                  <path d="M6 3.5 10.5 8 6 12.5" />
                </svg>
              )}
              {isLast || !crumb.href ? (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={isLast ? "font-semibold text-[var(--ink)]" : "text-[var(--muted)]"}
                >
                  {crumb.label}
                </span>
              ) : (
                <Link
                  href={crumb.href as never}
                  className="font-medium text-[var(--muted)] transition-colors hover:text-[var(--accent-ink)]"
                >
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

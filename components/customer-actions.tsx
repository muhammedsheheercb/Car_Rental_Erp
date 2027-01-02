"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  deleteCustomerAction,
  getCustomerDetailsAction,
  setCustomerActiveAction,
} from "@/app/[locale]/(protected)/customers/actions";
import { formatOMR } from "@/features/rentals/calculations";
import { translateValidation } from "@/lib/i18n-helpers";
import { BlacklistDialog } from "./blacklist-dialog";
import { ConfirmDialog } from "./confirm-dialog";
import { CustomerWizard } from "./customer-wizard";
import { useToast } from "./toast";
import { UnblacklistButton } from "./unblacklist-button";

type Details = Awaited<ReturnType<typeof getCustomerDetailsAction>>;
export function CustomerActions({
  id,
  locale = "en",
  canViewLedger = false,
  canUpdate = true,
  canDelete = true,
  name,
  number,
  active,
  blacklistId,
  mobile,
  blacklistReason,
  wrap = false,
}: {
  id: string;
  locale?: string;
  canViewLedger?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  name: string;
  number: string;
  active: boolean;
  blacklistId: string | null;
  mobile: string;
  blacklistReason: string | null;
  wrap?: boolean;
}) {
  const t = useTranslations();
  const tCust = useTranslations("customers");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tNav = useTranslations("nav");
  const [details, setDetails] = useState<Details | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [isActive, setIsActive] = useState(active);
  const [activeBlacklistId, setActiveBlacklistId] = useState(blacklistId);
  useEffect(() => {
    setIsActive(active);
  }, [active]);
  useEffect(() => {
    setActiveBlacklistId(blacklistId);
  }, [blacklistId]);
  const { show } = useToast();
  const router = useRouter();
  const view = async () => {
    setOpen(true);
    setLoading(true);
    setError("");
    try {
      setDetails(await getCustomerDetailsAction(id));
    } catch (e) {
      const raw = e instanceof Error ? e.message : "Could not load customer details.";
      setError(translateValidation(t, raw));
    } finally {
      setLoading(false);
    }
  };
  const edit = async () => {
    setEditing(true);
    setLoading(true);
    setError("");
    try {
      setDetails(await getCustomerDetailsAction(id));
    } catch (e) {
      const raw = e instanceof Error ? e.message : "Could not load customer details.";
      setError(translateValidation(t, raw));
    } finally {
      setLoading(false);
    }
  };
  const status = async () => {
    setLoading(true);
    try {
      const result = await setCustomerActiveAction(id, !isActive);
      if (!result.ok) {
        show(result.message, "error");
        return;
      }
      setIsActive(!isActive);
      show(result.message);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };
  const remove = async () => {
    setLoading(true);
    try {
      const result = await deleteCustomerAction(id);
      show(result.message, result.ok ? "success" : "error");
      if (result.ok) router.refresh();
    } finally {
      setLoading(false);
    }
  };
  return (
    <>
      <div
        className={`flex items-center justify-start gap-2 ${
          wrap ? "flex-wrap" : "min-w-max flex-nowrap whitespace-nowrap lg:gap-2.5"
        }`}
      >
        <button
          type="button"
          aria-label={`${tCommon("view")} ${name}`}
          title={tCommon("view")}
          onClick={view}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8DEE8] bg-white text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="mx-auto h-4 w-4 fill-none stroke-current"
          >
            <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" strokeWidth="1.8" />
            <circle cx="12" cy="12" r="2.5" strokeWidth="1.8" />
          </svg>
        </button>
        {canViewLedger && (
          <Link
            href={`/${locale}/ledger?customerId=${id}` as never}
            className="inline-flex h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-semibold text-[#183953] transition hover:border-[#183953]/40 hover:bg-[#F1F5F9]"
          >
            {tNav("ledger")}
          </Link>
        )}
        {canUpdate && (
          <button
            type="button"
            onClick={edit}
            className="inline-flex h-9 items-center rounded-lg border border-[#D8B467]/55 bg-[#FDF9F0] px-3 text-xs font-semibold text-[#7A5922] transition hover:border-[#B88A3B] hover:bg-[#F7EEDB]"
          >
            {tCommon("edit")}
          </button>
        )}
        {canUpdate && (
          <ConfirmDialog
            trigger={
              <button
                type="button"
                disabled={loading}
                className="inline-flex h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F1F5F9] disabled:opacity-50"
              >
                {loading
                  ? isActive
                    ? tCommon("deactivating")
                    : tCommon("activating")
                  : isActive
                    ? tCommon("deactivate")
                    : tCommon("activate")}
              </button>
            }
            title={isActive ? tCust("deactivateTitle", { name }) : tCust("activateTitle", { name })}
            description={`${tCust("customerId")}: ${number}`}
            confirmLabel={isActive ? tCommon("deactivate") : tCommon("activate")}
            processingLabel={isActive ? tCommon("deactivating") : tCommon("activating")}
            onConfirm={status}
          />
        )}
        {canDelete && (
          <ConfirmDialog
            trigger={
              <button
                type="button"
                disabled={loading}
                className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-100 disabled:opacity-50"
              >
                {tCommon("delete")}
              </button>
            }
            title={tCust("deleteTitle", { name })}
            description={tCust("deleteDesc", { number })}
            confirmLabel={tCommon("delete")}
            processingLabel={tCommon("deleting")}
            onConfirm={remove}
          />
        )}
        {canUpdate &&
          (activeBlacklistId ? (
            <UnblacklistButton
              id={activeBlacklistId}
              name={name}
              customerNumber={number}
              reason={blacklistReason}
              onSuccess={() => setActiveBlacklistId(null)}
            />
          ) : (
            <BlacklistDialog
              customerId={id}
              customerName={name}
              customerNumber={number}
              mobile={mobile}
              trigger={tCust("addToBlacklist")}
              onSuccess={setActiveBlacklistId}
            />
          ))}
      </div>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={name}
          onMouseDown={() => setOpen(false)}
          className="fixed inset-0 z-50 grid place-items-end bg-[#0B1523]/70 backdrop-blur-[2px] sm:place-items-center sm:p-4"
        >
          <section
            role="document"
            onMouseDown={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-[#DDE3EC] bg-white p-5 text-start shadow-2xl sm:max-w-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A6420]">
                  {tCust("eyebrow")}
                </p>
                <h2 className="mt-0.5 text-xl font-semibold text-[#0F172A]">{name}</h2>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-lg text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                ×
              </button>
            </div>
            {loading && <p className="mt-6 text-sm text-[#64748B]">{tCust("loadingDetails")}</p>}
            {error && (
              <div className="mt-6">
                <p role="alert" className="text-sm text-rose-700">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={view}
                  className="mt-3 min-h-10 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-medium text-[#334155]"
                >
                  {tCommon("retry")}
                </button>
              </div>
            )}
            {details && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  [tCust("customerId"), details.customerNumber],
                  [tCust("mobileCol"), details.mobile],
                  [tCust("email"), details.email ?? "—"],
                  [tCust("address"), details.address],
                  [tCust("civilId"), details.civilIdNumber ?? "—"],
                  [tCust("passport"), details.passportNumber ?? "—"],
                  [tCust("visa"), details.visaNumber ?? "—"],
                  [tCust("drivingLicence"), details.drivingLicenceNumber],
                  [tCust("sponsor"), details.sponsorDetails ?? "—"],
                  [tCust("account"), details.isActive ? tStatus("ACTIVE") : tStatus("INACTIVE")],
                  ...(canViewLedger ? [[tCust("balance"), formatOMR(details.balance)]] : []),
                  [tCust("activeRentals"), String(details.activeRentals.length)],
                  [
                    tCust("blacklist"),
                    details.blacklist.some((x) => x.isActive) ? tStatus("ACTIVE") : tCommon("none"),
                  ],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] px-3.5 py-2.5"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {label}
                    </p>
                    <p className="mt-0.5 break-words text-sm font-medium text-[#0F172A]">{value}</p>
                  </div>
                ))}
                {canViewLedger && (
                  <div className="mt-2 sm:col-span-2">
                    <Link
                      href={`/${locale}/ledger?customerId=${id}` as never}
                      onClick={() => setOpen(false)}
                      data-keep-light-text
                      className="inline-flex min-h-11 items-center rounded-xl bg-[#9A742E] px-5 text-sm font-semibold text-white transition hover:bg-[#846224]"
                    >
                      {tCust("openLedger")}
                    </Link>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={name}
          onMouseDown={() => !loading && setEditing(false)}
          className="fixed inset-0 z-50 grid place-items-end bg-[#0B1523]/70 backdrop-blur-[2px] sm:place-items-center sm:p-4"
        >
          <section
            role="document"
            onMouseDown={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-[#DDE3EC] bg-white p-5 text-start shadow-2xl sm:max-w-4xl sm:rounded-2xl sm:p-6"
          >
            <button
              type="button"
              aria-label={tCommon("close")}
              onClick={() => setEditing(false)}
              className="float-end inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-lg text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              ×
            </button>
            {loading && <p className="mt-6 text-sm text-[#64748B]">{tCust("loadingCustomer")}</p>}
            {error && (
              <div className="mt-6">
                <p role="alert" className="text-sm text-rose-700">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={edit}
                  className="mt-3 min-h-10 rounded-xl border border-[#D8DEE8] bg-white px-4 text-sm font-medium text-[#334155]"
                >
                  {tCommon("retry")}
                </button>
              </div>
            )}
            {details && (
              <CustomerWizard
                customerId={id}
                locale={locale}
                existingDocuments={details.documents}
                initialData={{
                  name: details.name,
                  mobile: details.mobile,
                  email: details.email ?? "",
                  address: details.address,
                  remarks: details.remarks ?? "",
                  civilIdNumber: details.civilIdNumber ?? "",
                  civilIdExpiry: details.civilIdExpiry ?? "",
                  passportNumber: details.passportNumber ?? "",
                  passportExpiry: details.passportExpiry ?? "",
                  visaNumber: details.visaNumber ?? "",
                  visaExpiry: details.visaExpiry ?? "",
                  drivingLicenceNumber: details.drivingLicenceNumber,
                  drivingLicenceExpiry: details.drivingLicenceExpiry,
                  sponsorDetails: details.sponsorDetails ?? "",
                }}
                onSuccess={(message) => {
                  setEditing(false);
                  show(message, "success", `customer-${id}`);
                  router.refresh();
                  if (open) view();
                }}
              />
            )}
          </section>
        </div>
      )}
    </>
  );
}

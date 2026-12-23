"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { blacklistCustomerAction } from "@/app/[locale]/(protected)/customers/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { blacklistCreateSchema } from "@/features/customers/schemas";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { CalendarInput } from "./calendar-input";
import { useToast } from "./toast";

export function BlacklistDialog({
  customerId,
  customerName,
  customerNumber,
  mobile,
  trigger,
  onSuccess,
}: {
  customerId: string;
  customerName: string;
  customerNumber: string;
  mobile: string;
  trigger?: string;
  onSuccess?: (blacklistId: string) => void;
}) {
  const t = useTranslations();
  const tCust = useTranslations("customers");
  const tBl = useTranslations("customers.blacklistPage");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [pending, start] = useTransition();
  const { show } = useToast();
  const router = useRouter();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  const resetForm = () => {
    setReason("");
    setDescription("");
    setStartsAt("");
    setEndsAt("");
    resetErrors();
  };
  const close = () => {
    if (!pending) {
      resetForm();
      setOpen(false);
    }
  };
  const save = (form: HTMLFormElement) => {
    const check = validate(
      blacklistCreateSchema,
      { customerId, reason, description, startsAt, endsAt },
      "Check the blacklist details.",
      form,
    );
    if (!check.ok) return;
    start(async () => {
      try {
        const result = await blacklistCustomerAction({
          customerId,
          reason,
          description,
          startsAt,
          endsAt,
        });
        if (!result.ok || !result.id) {
          setErrors(result.message, result.fieldErrors ?? {});
          show(result.message, "error", `blacklist-${customerId}-${Date.now()}`);
          return;
        }
        show(result.message, "success", `blacklist-${customerId}-${Date.now()}`);
        onSuccess?.(result.id);
        router.refresh();
        resetForm();
        setOpen(false);
      } catch {
        setErrors("We could not add this customer to the blacklist. Please retry.");
      }
    });
  };
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  return (
    <>
      <button
        type="button"
        onClick={() => {
          resetForm();
          setOpen(true);
        }}
        className="inline-flex h-9 items-center rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:border-amber-300 hover:bg-amber-100"
      >
        {trigger ?? tCust("addToBlacklist")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tCust("addToBlacklist")}
          onMouseDown={close}
          className="fixed inset-0 z-[60] grid place-items-end bg-[#0B1523]/70 backdrop-blur-[2px] sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              save(e.currentTarget);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-x-hidden overflow-y-auto rounded-t-2xl border border-[#DDE3EC] bg-white text-start shadow-2xl sm:max-h-[90vh] sm:max-w-xl sm:rounded-2xl"
          >
            <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                  >
                    <path d="M12 3 4 7v5c0 5 3.4 8.5 8 9 4.6-.5 8-4 8-9V7l-8-4Z" />
                    <path d="M12 8v4M12 16h.01" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A6420]">
                    {tBl("dialogEyebrow")}
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                    {tCust("addToBlacklist")}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={pending}
                onClick={close}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-lg text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
              >
                ×
              </button>
            </header>

            <div className="space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">{customerName}</p>
                  <p className="mt-0.5 text-xs text-[#475569]">
                    {customerNumber} · {mobile}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  {tBl("currentlyEligible")}
                </span>
              </div>

              <section className="space-y-3.5">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#475569]">
                  {tBl("blacklistReason")}
                </h3>
                <label className="grid gap-1.5 text-sm font-medium text-[#334155]">
                  <span>{tCommon("reason")}</span>
                  <input
                    name="reason"
                    required
                    value={reason}
                    maxLength={300}
                    onChange={(e) => {
                      setReason(e.target.value);
                      clearField("reason");
                    }}
                    aria-invalid={Boolean(fieldErrors.reason)}
                    aria-describedby={
                      fieldErrors.reason ? fieldErrorId("bldlg", "reason") : undefined
                    }
                    className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
                  />
                </label>
                <FieldError
                  id={fieldErrorId("bldlg", "reason")}
                  message={fieldErrors.reason}
                  className="text-xs font-medium text-red-600"
                />
                <label className="grid gap-1.5 text-sm font-medium text-[#334155]">
                  <span>{tCommon("description")}</span>
                  <textarea
                    name="description"
                    required
                    value={description}
                    maxLength={2000}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      clearField("description");
                    }}
                    aria-invalid={Boolean(fieldErrors.description)}
                    aria-describedby={
                      fieldErrors.description ? fieldErrorId("bldlg", "description") : undefined
                    }
                    className="min-h-24 w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F172A]"
                  />
                </label>
                <FieldError
                  id={fieldErrorId("bldlg", "description")}
                  message={fieldErrors.description}
                  className="text-xs font-medium text-red-600"
                />
              </section>

              <section className="border-t border-[#E2E8F0] pt-4">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#475569]">
                  {tBl("effectivePeriodCol")}{" "}
                  <span className="font-normal normal-case tracking-normal text-[#64748B]">
                    ({tCommon("optional")})
                  </span>
                </h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div className="text-sm">
                    <label htmlFor="blacklist-start" className="block font-medium text-[#334155]">
                      {tBl("startDate")}
                    </label>
                    <CalendarInput
                      id="blacklist-start"
                      value={startsAt}
                      ariaInvalid={Boolean(fieldErrors.startsAt)}
                      onChange={(val) => {
                        setStartsAt(val);
                        clearField("startsAt");
                        clearField("endsAt");
                      }}
                    />
                  </div>
                  <div className="text-sm">
                    <label htmlFor="blacklist-end" className="block font-medium text-[#334155]">
                      {tBl("endDate")}
                    </label>
                    <CalendarInput
                      id="blacklist-end"
                      value={endsAt}
                      min={startsAt || undefined}
                      ariaInvalid={Boolean(fieldErrors.endsAt)}
                      onChange={(val) => {
                        setEndsAt(val);
                        clearField("endsAt");
                      }}
                    />
                  </div>
                </div>
                <FieldError
                  id={fieldErrorId("bldlg", "startsAt")}
                  message={fieldErrors.startsAt}
                  className="mt-1 text-xs font-medium text-red-600"
                />
                <FieldError
                  id={fieldErrorId("bldlg", "endsAt")}
                  message={fieldErrors.endsAt}
                  className="mt-1 text-xs font-medium text-red-600"
                />
              </section>
              {showSummaryError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {translateValidation(t, formError)}
                </p>
              )}
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={pending}
                onClick={close}
                className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-4 text-sm font-medium text-[#334155] transition hover:bg-[#F1F5F9] disabled:opacity-50"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                aria-busy={pending || undefined}
                disabled={pending}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#B88A3B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending && <ButtonSpinner />}
                <span>{pending ? tBl("adding") : tCust("addToBlacklist")}</span>
              </button>
            </footer>
          </form>
        </div>
      )}
    </>
  );
}

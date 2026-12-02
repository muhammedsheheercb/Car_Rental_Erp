"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { blacklistCustomerAction } from "@/app/[locale]/(protected)/customers/actions";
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
        className="min-h-10 px-2 text-sm text-amber-200"
      >
        {trigger ?? tCust("addToBlacklist")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tCust("addToBlacklist")}
          onMouseDown={close}
          className="fixed inset-0 z-[60] grid place-items-end bg-black/70 sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              save(e.currentTarget);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] text-start sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-[var(--edge)] bg-[var(--raised)] p-5 sm:p-6">
              <div>
                <p className="text-sm text-[var(--accent)]">{tBl("dialogEyebrow")}</p>
                <h2 className="mt-1 text-xl font-semibold">{tCust("addToBlacklist")}</h2>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {customerName} · {customerNumber} · {mobile}
                </p>
                <span className="mt-2 inline-flex rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs text-emerald-200">
                  {tBl("currentlyEligible")}
                </span>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={pending}
                onClick={close}
                className="min-h-11 px-3"
              >
                ×
              </button>
            </header>
            <div className="space-y-5 p-5 sm:p-6">
              <section>
                <h3 className="font-medium">{tBl("blacklistReason")}</h3>
                <label className="mt-3 block text-sm">
                  {tCommon("reason")}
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
                    className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                  />
                </label>
                <FieldError
                  id={fieldErrorId("bldlg", "reason")}
                  message={fieldErrors.reason}
                  className="mt-1 text-sm text-red-400"
                />
                <label className="mt-4 block text-sm">
                  {tCommon("description")}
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
                    className="mt-2 min-h-28 w-full rounded-lg border border-[var(--edge)] bg-black/20 p-3"
                  />
                </label>
                <FieldError
                  id={fieldErrorId("bldlg", "description")}
                  message={fieldErrors.description}
                  className="mt-1 text-sm text-red-400"
                />
              </section>
              <section>
                <h3 className="font-medium">
                  {tBl("effectivePeriodCol")}{" "}
                  <span className="text-sm font-normal text-[var(--muted)]">
                    ({tCommon("optional")})
                  </span>
                </h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label htmlFor="blacklist-start" className="text-sm">
                    {tBl("startDate")}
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
                  </label>
                  <label htmlFor="blacklist-end" className="text-sm">
                    {tBl("endDate")}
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
                  </label>
                </div>
                <FieldError
                  id={fieldErrorId("bldlg", "startsAt")}
                  message={fieldErrors.startsAt}
                  className="mt-1 text-sm text-red-400"
                />
                <FieldError
                  id={fieldErrorId("bldlg", "endsAt")}
                  message={fieldErrors.endsAt}
                  className="mt-1 text-sm text-red-400"
                />
              </section>
              {showSummaryError && (
                <p role="alert" className="text-sm text-red-400">
                  {translateValidation(t, formError)}
                </p>
              )}
            </div>
            <footer className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-[var(--edge)] bg-[var(--raised)] p-5 sm:flex-row sm:justify-end sm:p-6">
              <button
                type="button"
                disabled={pending}
                onClick={close}
                className="min-h-11 rounded-lg px-4"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={pending}
                className="min-h-11 rounded-lg bg-[var(--accent)] px-4 font-semibold text-black"
              >
                {pending ? tBl("adding") : tCust("addToBlacklist")}
              </button>
            </footer>
          </form>
        </div>
      )}
    </>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import {
  blacklistCustomerAction,
  searchCustomersAction,
} from "@/app/[locale]/(protected)/customers/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { InlineLoadingBar } from "@/components/loading-ui";
import { blacklistCreateSchema } from "@/features/customers/schemas";
import { translateValidation } from "@/lib/i18n-helpers";
import { SEARCH_DEBOUNCE_MS, useDebouncedCallback } from "@/lib/use-debounced-callback";
import { useFormValidation } from "@/lib/use-form-validation";
import { CalendarInput } from "./calendar-input";
import { useToast } from "./toast";

export function BlacklistPicker() {
  const t = useTranslations();
  const tBl = useTranslations("customers.blacklistPage");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof searchCustomersAction>>>([]);
  const [selected, setSelected] = useState<{
    id: string;
    name: string;
    number: string;
    mobile: string;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [searching, setSearching] = useState(false);
  const [saving, startSave] = useTransition();
  const searchSeqRef = useRef(0);
  const lastCompletedQueryRef = useRef("");
  const { show } = useToast();
  const router = useRouter();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  const debouncedLookup = useDebouncedCallback(async (trimmed: string, seq: number) => {
    try {
      const result = await searchCustomersAction(trimmed);
      if (searchSeqRef.current === seq) {
        lastCompletedQueryRef.current = trimmed;
        setRows(result);
      }
    } catch {
      if (searchSeqRef.current === seq) {
        lastCompletedQueryRef.current = "";
        setRows([]);
        setErrors("Could not search customers. Please retry.");
      }
    } finally {
      if (searchSeqRef.current === seq) setSearching(false);
    }
  }, SEARCH_DEBOUNCE_MS);

  const search = (value: string) => {
    setQ(value);
    debouncedLookup.cancel();
    const trimmed = value.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      lastCompletedQueryRef.current = "";
      setRows([]);
      setSearching(false);
      return;
    }
    if (trimmed === lastCompletedQueryRef.current) {
      setSearching(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    setSearching(true);
    debouncedLookup.run(trimmed, seq);
  };

  const reset = () => {
    debouncedLookup.cancel();
    searchSeqRef.current += 1;
    lastCompletedQueryRef.current = "";
    setQ("");
    setRows([]);
    setSearching(false);
    setSelected(null);
    setReason("");
    setDescription("");
    setStartsAt("");
    setEndsAt("");
    resetErrors();
  };

  const closeDialog = () => {
    if (saving) return;
    reset();
    setOpen(false);
  };

  const save = (form: HTMLFormElement) => {
    const check = validate(
      blacklistCreateSchema,
      { customerId: selected?.id ?? "", reason, description, startsAt, endsAt },
      "Check the blacklist details.",
      form,
    );
    if (!check.ok || !selected) return;
    startSave(async () => {
      try {
        const result = await blacklistCustomerAction({
          customerId: selected.id,
          reason,
          description,
          startsAt,
          endsAt,
        });
        show(result.message, result.ok ? "success" : "error", `picker-bl-${Date.now()}`);
        if (!result.ok) {
          setErrors(result.message, result.fieldErrors ?? {});
          return;
        }
        reset();
        setOpen(false);
        router.refresh();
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
          reset();
          setOpen(true);
        }}
        data-keep-light-text
        className="min-h-11 rounded-xl bg-[#9A742E] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#846224]"
      >
        {tBl("addBlacklistCustomer")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tBl("addBlacklistCustomer")}
          onMouseDown={closeDialog}
          className="fixed inset-0 z-50 grid place-items-end bg-[#0B1523]/70 backdrop-blur-[2px] sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save(event.currentTarget);
            }}
            onMouseDown={(event) => event.stopPropagation()}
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
                    {tBl("addBlacklistCustomer")}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={saving}
                onClick={closeDialog}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-lg text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
              >
                ×
              </button>
            </header>

            <div className="space-y-4 p-5 sm:p-6">
              <div>
                <div className="flex gap-2">
                  <input
                    value={q}
                    maxLength={120}
                    aria-label={tBl("pickerPlaceholder")}
                    onChange={(e) => search(e.target.value)}
                    placeholder={tBl("pickerPlaceholder")}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
                  />
                  {(q || selected) && (
                    <button
                      type="button"
                      onClick={() => {
                        search("");
                        setSelected(null);
                      }}
                      className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      {tCommon("clear")}
                    </button>
                  )}
                </div>
                <InlineLoadingBar pending={searching} className="mt-2" />
                {searching && (
                  <p className="mt-1.5 text-xs text-[#64748B]">{tCommon("searching")}</p>
                )}
                {rows.length > 0 && (
                  <div className="mt-2 max-h-40 overflow-auto rounded-xl border border-[#DDE3EC] bg-white shadow-sm">
                    {rows.map((row) => (
                      <button
                        type="button"
                        key={row.id}
                        onClick={() => {
                          setSelected(row);
                          setRows([]);
                          lastCompletedQueryRef.current = "";
                          clearField("customerId");
                        }}
                        className="block w-full border-b border-[#F1F5F9] px-3.5 py-2.5 text-start text-sm text-[#0F172A] transition last:border-b-0 hover:bg-[#F8FAFC]"
                      >
                        <span className="font-semibold">{row.name}</span> ·{" "}
                        <span className="text-[#475569]">{row.number}</span> ·{" "}
                        <span className="text-[#64748B]">{row.mobile}</span>
                      </button>
                    ))}
                  </div>
                )}
                {selected && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#D8B467]/45 bg-[#FDF9F0] px-3.5 py-2.5 text-sm">
                    <span className="font-semibold text-[#7A5922]">
                      {tBl("selectedCustomer", { name: selected.name, number: selected.number })}
                    </span>
                    <span className="text-xs text-[#64748B]">{selected.mobile}</span>
                  </div>
                )}
                <FieldError
                  id={fieldErrorId("blpick", "customerId")}
                  message={fieldErrors.customerId}
                  className="mt-1 text-xs font-medium text-red-600"
                />
              </div>

              <label className="grid gap-1.5 text-sm font-medium text-[#334155]">
                <span>{tCommon("reason")}</span>
                <input
                  name="reason"
                  required
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    clearField("reason");
                  }}
                  maxLength={300}
                  aria-invalid={Boolean(fieldErrors.reason)}
                  aria-describedby={
                    fieldErrors.reason ? fieldErrorId("blpick", "reason") : undefined
                  }
                  className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
                />
                <FieldError
                  id={fieldErrorId("blpick", "reason")}
                  message={fieldErrors.reason}
                  className="text-xs font-medium text-red-600"
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-[#334155]">
                <span>{tCommon("description")}</span>
                <textarea
                  name="description"
                  required
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    clearField("description");
                  }}
                  maxLength={2000}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description ? fieldErrorId("blpick", "description") : undefined
                  }
                  className="min-h-24 w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F172A]"
                />
                <FieldError
                  id={fieldErrorId("blpick", "description")}
                  message={fieldErrors.description}
                  className="text-xs font-medium text-red-600"
                />
              </label>

              <div className="grid gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
                <div className="text-sm">
                  <label htmlFor="picker-bl-start" className="block font-medium text-[#334155]">
                    {tBl("startDateOptional")}
                  </label>
                  <CalendarInput
                    id="picker-bl-start"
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
                  <label htmlFor="picker-bl-end" className="block font-medium text-[#334155]">
                    {tBl("endDateOptional")}
                  </label>
                  <CalendarInput
                    id="picker-bl-end"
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
                id={fieldErrorId("blpick", "startsAt")}
                message={fieldErrors.startsAt}
                className="text-xs font-medium text-red-600"
              />
              <FieldError
                id={fieldErrorId("blpick", "endsAt")}
                message={fieldErrors.endsAt}
                className="text-xs font-medium text-red-600"
              />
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
                disabled={saving}
                onClick={closeDialog}
                className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-4 text-sm font-medium text-[#334155] transition hover:bg-[#F1F5F9] disabled:opacity-50"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                aria-busy={saving || undefined}
                disabled={saving}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#B88A3B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving && <ButtonSpinner />}
                <span>{saving ? tCommon("saving") : tCommon("save")}</span>
              </button>
            </footer>
          </form>
        </div>
      )}
    </>
  );
}

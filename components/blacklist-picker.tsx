"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import {
  blacklistCustomerAction,
  searchCustomersAction,
} from "@/app/[locale]/(protected)/customers/actions";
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
        className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black"
      >
        {tBl("addBlacklistCustomer")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tBl("addBlacklistCustomer")}
          onMouseDown={closeDialog}
          className="fixed inset-0 z-50 grid place-items-end bg-black/75 sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save(event.currentTarget);
            }}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] p-5 text-start sm:max-h-[90vh] sm:max-w-lg sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold">{tBl("addBlacklistCustomer")}</h2>
              <button
                type="button"
                aria-label={tCommon("close")}
                onClick={closeDialog}
                className="min-h-10 px-2 text-lg"
              >
                ×
              </button>
            </div>
            <div className="mt-4 flex gap-2">
              <input
                value={q}
                maxLength={120}
                aria-label={tBl("pickerPlaceholder")}
                onChange={(e) => search(e.target.value)}
                placeholder={tBl("pickerPlaceholder")}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--edge)] bg-black/20 px-3 text-sm"
              />
              {(q || selected) && (
                <button
                  type="button"
                  onClick={() => {
                    search("");
                    setSelected(null);
                  }}
                  className="min-h-11 rounded-lg border border-[var(--edge)] px-3 text-sm"
                >
                  {tCommon("clear")}
                </button>
              )}
            </div>
            <InlineLoadingBar pending={searching} className="mt-2" />
            {searching && (
              <p className="mt-1.5 text-xs text-[var(--muted)]">{tCommon("searching")}</p>
            )}
            <div className="mt-2 max-h-36 overflow-auto rounded-lg">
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
                  className="block w-full border-b border-[var(--edge)] bg-black/15 p-2.5 text-start text-sm hover:bg-white/10"
                >
                  {row.name} · {row.number} · {row.mobile}
                </button>
              ))}
            </div>
            {selected && (
              <p className="mt-2 text-sm text-[var(--accent)]">
                {tBl("selectedCustomer", { name: selected.name, number: selected.number })}
              </p>
            )}
            <FieldError
              id={fieldErrorId("blpick", "customerId")}
              message={fieldErrors.customerId}
              className="mt-1 text-sm text-red-400"
            />
            <label className="mt-3 block text-sm">
              {tCommon("reason")}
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
                aria-describedby={fieldErrors.reason ? fieldErrorId("blpick", "reason") : undefined}
                className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
              />
              <FieldError
                id={fieldErrorId("blpick", "reason")}
                message={fieldErrors.reason}
                className="mt-1 text-sm text-red-400"
              />
            </label>
            <label className="mt-3 block text-sm">
              {tCommon("description")}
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
                className="mt-2 min-h-24 w-full rounded-lg border border-[var(--edge)] bg-black/20 p-3"
              />
              <FieldError
                id={fieldErrorId("blpick", "description")}
                message={fieldErrors.description}
                className="mt-1 text-sm text-red-400"
              />
            </label>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label htmlFor="picker-bl-start" className="text-sm">
                {tBl("startDateOptional")}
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
              </label>
              <label htmlFor="picker-bl-end" className="text-sm">
                {tBl("endDateOptional")}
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
              </label>
            </div>
            <FieldError
              id={fieldErrorId("blpick", "startsAt")}
              message={fieldErrors.startsAt}
              className="mt-1 text-sm text-red-400"
            />
            <FieldError
              id={fieldErrorId("blpick", "endsAt")}
              message={fieldErrors.endsAt}
              className="mt-1 text-sm text-red-400"
            />
            {showSummaryError && (
              <p role="alert" className="mt-3 text-sm text-red-400">
                {translateValidation(t, formError)}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={closeDialog}
                className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black disabled:opacity-60"
              >
                {saving ? tCommon("saving") : tCommon("save")}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

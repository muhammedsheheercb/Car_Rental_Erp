"use client";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { financeAction } from "@/app/[locale]/(protected)/finance/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import {
  correctionSchema,
  financePaymentSchema,
  fineSchema,
  legalFineDeleteSchema,
  legalFineEditSchema,
  refundSchema,
} from "@/features/finance/schemas";
import { formDataToObject, INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateFieldLabel, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { SearchableCombobox } from "./searchable-combobox";

type FinanceBooking = {
  id: string;
  name: string;
  vehicleId: string;
  registration?: string;
  snapshot: Record<string, string | number | null>;
  from: string;
  to: string;
  financialSummary?: {
    totalOmr: string;
    paidOmr: string;
    balanceOmr: string;
    balanceBaisa: number;
    payableOmr: string;
    payableBaisa: number;
  };
};

type PreviousLegalFine = {
  id: string;
  vehicleId: string;
  date: string;
  amount: string;
  details: string;
};

function normalizeReg(value: string) {
  return value.toLowerCase().replace(/[\s-]+/g, "");
}

function schemaForOperation(operation: string): z.ZodType | null {
  switch (operation) {
    case "payment":
      return financePaymentSchema;
    case "refund":
      return refundSchema;
    case "correction":
      return correctionSchema;
    case "fine":
      return fineSchema;
    case "edit":
      return legalFineEditSchema;
    case "delete":
      return legalFineDeleteSchema;
    default:
      return null;
  }
}

export function FinanceForm({
  operation,
  kind,
  bookings = [],
  record,
  previous = [],
}: {
  operation: string;
  kind?: string;
  bookings?: FinanceBooking[];
  record?: {
    id: string;
    amount: string;
    method?: string;
    details?: string;
    remarks?: string;
    from?: string;
    to?: string;
  };
  previous?: PreviousLegalFine[];
}) {
  const tRoot = useTranslations();
  const tFinance = useTranslations("finance");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tFields = useTranslations("fieldLabels");
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const lastSuccessRef = useRef("");
  const [state, action, pending] = useActionState(financeAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [bookingId, setBookingId] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [lookupReg, setLookupReg] = useState("");
  const [lookupFrom, setLookupFrom] = useState("");
  const [lookupTo, setLookupTo] = useState("");
  const [lookupNotice, setLookupNotice] = useState<{
    type: "match" | "empty";
    text: string;
  } | null>(null);
  const [amount, setAmount] = useState(record?.amount ?? "");
  const [dateFrom, setDateFrom] = useState(record?.from ?? "");
  const [dateTo, setDateTo] = useState(record?.to ?? "");
  const [details, setDetails] = useState(record?.details ?? "");
  const [method, setMethod] = useState(record?.method ?? "CASH");
  const [reference, setReference] = useState("");
  const [remarks, setRemarks] = useState(record?.remarks ?? "");
  const [reason, setReason] = useState("");

  const { fieldErrors, formError, clearField, resetErrors, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );

  useEffect(() => {
    if (state.status === "success" && state.message && state.message !== lastSuccessRef.current) {
      lastSuccessRef.current = state.message;
      setRequestId(crypto.randomUUID());
      resetErrors();
      if (!record) {
        setAmount("");
        setDetails("");
        setReference("");
        setRemarks("");
        setReason("");
      }
    }
  }, [record, resetErrors, state.message, state.status]);

  const booking = bookings.find((b) => b.id === bookingId);
  const fine = operation === "fine" || operation === "edit";
  const showNormalFineLookup = operation === "fine" && kind === "NORMAL" && bookings.length > 0;
  const showLegalSidePanel = operation === "fine" && kind === "LEGAL";
  const vehiclePreviousFines = booking
    ? previous.filter((p) => p.vehicleId === booking.vehicleId)
    : [];

  const handleFindMatchingBooking = () => {
    const queryReg = normalizeReg(lookupReg.trim());
    if (!queryReg && !lookupFrom && !lookupTo) {
      setLookupNotice({ type: "empty", text: tFinance("noMatchingBooking") });
      return;
    }
    if (lookupFrom && lookupTo && lookupTo < lookupFrom) {
      setLookupNotice({
        type: "empty",
        text: translateValidation(tRoot, "Date To cannot be before Date From."),
      });
      return;
    }
    const candidates = bookings.filter((b) => {
      const regTarget = normalizeReg(b.registration ?? b.name);
      const nameTarget = normalizeReg(b.name);
      const regMatch = !queryReg || regTarget.includes(queryReg) || nameTarget.includes(queryReg);
      if (!regMatch) return false;
      if (lookupFrom && lookupTo) {
        return b.from <= lookupTo && b.to >= lookupFrom;
      }
      if (lookupFrom) {
        return b.from <= lookupFrom && b.to >= lookupFrom;
      }
      if (lookupTo) {
        return b.from <= lookupTo && b.to >= lookupTo;
      }
      return true;
    });
    const exactMatch = queryReg
      ? candidates.find((b) => normalizeReg(b.registration ?? "") === queryReg)
      : undefined;
    const matched = exactMatch ?? candidates[0];
    if (matched) {
      setBookingId(matched.id);
      setRequestId(crypto.randomUUID());
      setDateFrom(lookupFrom || matched.from);
      setDateTo(lookupTo || matched.to);
      clearField("rentalId");
      clearField("dateFrom");
      clearField("dateTo");
      setLookupNotice({
        type: "match",
        text: tFinance("matchedBookingNotice", { name: matched.name }),
      });
    } else {
      setLookupNotice({ type: "empty", text: tFinance("noMatchingBooking") });
    }
  };

  const runValidation = () => {
    const schema = schemaForOperation(operation);
    if (!schema || !formRef.current) return true;
    const raw = formDataToObject(new FormData(formRef.current));
    const check = validate(
      schema,
      raw,
      "Check the entered financial details and try again.",
      formRef.current,
    );
    return check.ok;
  };

  const validateFinanceSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (operation === "delete" && !confirmedRef.current) {
      event.preventDefault();
      return;
    }
    if (!runValidation()) {
      event.preventDefault();
      confirmedRef.current = false;
      return;
    }
    confirmedRef.current = false;
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  const formContent = (
    <form
      ref={formRef}
      noValidate
      action={action}
      onSubmit={validateFinanceSubmit}
      className="grid min-w-0 gap-4 rounded-xl border border-[var(--edge)] p-4 print:hidden"
    >
      <input type="hidden" name="operation" value={operation} />
      {kind && <input type="hidden" name="kind" value={kind} />}
      <input type="hidden" name="requestId" value={requestId} />
      {record && (
        <>
          <input type="hidden" name="paymentId" value={record.id} />
          <input type="hidden" name="fineId" value={record.id} />
        </>
      )}
      {showNormalFineLookup && (
        <div className="grid gap-3 rounded-lg border border-[var(--edge)] bg-black/20 p-3">
          <div>
            <h3 className="text-sm font-semibold">{tFinance("fineLookupHeading")}</h3>
            <p className="mt-0.5 text-xs text-[var(--muted)]">{tFinance("fineLookupHint")}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs text-[var(--muted)]">
              {tCommon("registration")}
              <input
                type="text"
                value={lookupReg}
                onChange={(e) => setLookupReg(e.target.value)}
                placeholder={tFinance("regSearchPlaceholder")}
                className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="grid gap-1 text-xs text-[var(--muted)]">
              {tFinance("dateFrom")}
              <input
                type="datetime-local"
                value={lookupFrom}
                onChange={(e) => setLookupFrom(e.target.value)}
                className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="grid gap-1 text-xs text-[var(--muted)]">
              {tFinance("dateTo")}
              <input
                type="datetime-local"
                value={lookupTo}
                onChange={(e) => setLookupTo(e.target.value)}
                className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleFindMatchingBooking}
              className="min-h-11 rounded-lg border border-[var(--accent)] px-4 text-sm font-medium text-[var(--accent)] hover:bg-[var(--accent)] hover:text-black"
            >
              {tFinance("findMatchingBooking")}
            </button>
            {lookupNotice && (
              <p
                role={lookupNotice.type === "empty" ? "alert" : "status"}
                className={`text-xs ${lookupNotice.type === "match" ? "text-[var(--accent)]" : "text-amber-300"}`}
              >
                {lookupNotice.text}
              </p>
            )}
          </div>
        </div>
      )}
      {!!bookings.length && (
        <div>
          <SearchableCombobox
            label={tFinance("bookingPickerLabel")}
            value={bookingId}
            options={bookings}
            onChange={(id) => {
              setBookingId(id);
              const next = bookings.find((b) => b.id === id);
              if (next) {
                setDateFrom(next.from);
                setDateTo(next.to);
              }
              setRequestId(crypto.randomUUID());
              clearField("rentalId");
            }}
          />
          <input type="hidden" name="rentalId" value={bookingId} />
          <FieldError id={fieldErrorId("fin", "rentalId")} message={fieldErrors.rentalId} />
        </div>
      )}
      {booking && (
        <div className="space-y-3">
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            {Object.entries(booking.snapshot).map(([k, v]) => (
              <p key={k}>
                {translateFieldLabel(tFields, k)}: {v ?? "—"}
              </p>
            ))}
          </div>
          {booking.financialSummary && (
            <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3.5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-medium text-[var(--muted)]">
                    {tFinance("bookingTotalLabel")}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {booking.financialSummary.totalOmr}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--muted)]">
                    {tFinance("totalPaidLabel")}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {booking.financialSummary.paidOmr}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--muted)]">
                    {kind === "PAYBACK"
                      ? tFinance("availableToPay")
                      : tFinance("remainingBalanceLabel")}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <p className="text-base font-bold tabular-nums text-[var(--accent)]">
                      {kind === "PAYBACK"
                        ? booking.financialSummary.payableOmr
                        : booking.financialSummary.balanceOmr}
                    </p>
                    {operation === "payment" &&
                      (() => {
                        const maxBaisa =
                          kind === "PAYBACK"
                            ? booking.financialSummary.payableBaisa
                            : Math.max(0, booking.financialSummary.balanceBaisa);
                        if (maxBaisa <= 0) {
                          return (
                            <span className="rounded-full border border-[var(--edge)] px-2 py-0.5 text-xs font-medium text-[var(--muted)]">
                              {tFinance("noRemainingDue")}
                            </span>
                          );
                        }
                        const fillValue = (maxBaisa / 1000).toFixed(3);
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setAmount(fillValue);
                              clearField("amount");
                            }}
                            className="rounded-md border border-[var(--accent)]/50 bg-[var(--accent)]/12 px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)]/20"
                          >
                            {tFinance("fillRemainingBalance")}
                          </button>
                        );
                      })()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {operation !== "delete" && (
        <label className="grid min-w-0 gap-1 text-sm">
          {tCommon("amountOmr")}
          <input
            name="amount"
            required
            type="text"
            inputMode="decimal"
            pattern="^\d+(\.\d{1,3})?$"
            placeholder="0.000"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              clearField("amount");
            }}
            aria-invalid={Boolean(fieldErrors.amount)}
            aria-describedby={fieldErrors.amount ? fieldErrorId("fin", "amount") : undefined}
            className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
          />
          <FieldError id={fieldErrorId("fin", "amount")} message={fieldErrors.amount} />
        </label>
      )}
      {fine && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm">
              {tFinance("dateFrom")}
              <input
                name="dateFrom"
                type="datetime-local"
                required
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  clearField("dateFrom");
                }}
                aria-invalid={Boolean(fieldErrors.dateFrom)}
                aria-describedby={
                  fieldErrors.dateFrom ? fieldErrorId("fin", "dateFrom") : undefined
                }
                className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
              />
              <FieldError id={fieldErrorId("fin", "dateFrom")} message={fieldErrors.dateFrom} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm">
              {tFinance("dateTo")}
              <input
                name="dateTo"
                type="datetime-local"
                required
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  clearField("dateTo");
                }}
                aria-invalid={Boolean(fieldErrors.dateTo)}
                aria-describedby={fieldErrors.dateTo ? fieldErrorId("fin", "dateTo") : undefined}
                className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
              />
              <FieldError id={fieldErrorId("fin", "dateTo")} message={fieldErrors.dateTo} />
            </label>
          </div>
          <label className="grid min-w-0 gap-1 text-sm">
            {tFinance("fineDetails")}
            <textarea
              name="details"
              required
              rows={3}
              maxLength={2000}
              value={details}
              onChange={(e) => {
                setDetails(e.target.value);
                clearField("details");
              }}
              aria-invalid={Boolean(fieldErrors.details)}
              aria-describedby={fieldErrors.details ? fieldErrorId("fin", "details") : undefined}
              className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] p-3 text-sm text-[var(--ink)]"
            />
            <FieldError id={fieldErrorId("fin", "details")} message={fieldErrors.details} />
          </label>
        </>
      )}
      {(operation === "payment" || operation === "correction") && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-sm">
            {tCommon("paymentMode")}
            <select
              name="method"
              value={method}
              onChange={(e) => {
                setMethod(e.target.value);
                clearField("method");
              }}
              aria-invalid={Boolean(fieldErrors.method)}
              className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
            >
              <option value="CASH">{tStatus("CASH")}</option>
              <option value="CARD">{tStatus("CARD")}</option>
              <option value="BANK_TRANSFER">{tStatus("BANK_TRANSFER")}</option>
            </select>
            <FieldError id={fieldErrorId("fin", "method")} message={fieldErrors.method} />
          </label>
          <label className="grid min-w-0 gap-1 text-sm">
            {tCommon("reference")}
            <input
              name="reference"
              maxLength={120}
              value={reference}
              onChange={(e) => {
                setReference(e.target.value);
                clearField("reference");
              }}
              aria-invalid={Boolean(fieldErrors.reference)}
              className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
            />
            <FieldError id={fieldErrorId("fin", "reference")} message={fieldErrors.reference} />
          </label>
        </div>
      )}
      {operation !== "delete" && (
        <label className="grid min-w-0 gap-1 text-sm">
          {operation === "correction" ? tFinance("correctionReason") : tCommon("remarks")}
          <textarea
            name="remarks"
            rows={2}
            maxLength={1000}
            required={operation === "correction" || operation === "refund"}
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value);
              clearField("remarks");
            }}
            aria-invalid={Boolean(fieldErrors.remarks)}
            aria-describedby={fieldErrors.remarks ? fieldErrorId("fin", "remarks") : undefined}
            className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] p-3 text-sm text-[var(--ink)]"
          />
          <FieldError id={fieldErrorId("fin", "remarks")} message={fieldErrors.remarks} />
        </label>
      )}
      {(operation === "edit" || operation === "delete") && (
        <label className="grid min-w-0 gap-1 text-sm">
          {tCommon("reason")}
          <input
            name="reason"
            required
            maxLength={1000}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clearField("reason");
            }}
            aria-invalid={Boolean(fieldErrors.reason)}
            aria-describedby={fieldErrors.reason ? fieldErrorId("fin", "reason") : undefined}
            className="min-h-11 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3 text-sm text-[var(--ink)]"
          />
          <FieldError id={fieldErrorId("fin", "reason")} message={fieldErrors.reason} />
        </label>
      )}
      {showSummaryError && (
        <p role="alert" className="text-red-400">
          {translateValidation(tRoot, formError)}
        </p>
      )}
      {!formError && state.message && (
        <p role="status">{translateValidation(tRoot, state.message)}</p>
      )}
      {operation === "delete" ? (
        <ConfirmDialog
          title={tFinance("deleteLegalFine")}
          description={tFinance("legalFineNotice")}
          confirmLabel={tFinance("deleteLegalFine")}
          pending={pending}
          processingLabel={tCommon("saving")}
          onConfirm={() => {
            confirmedRef.current = true;
            formRef.current?.requestSubmit();
          }}
          trigger={
            <button
              type="button"
              disabled={pending || !!state.message}
              onClick={(event) => {
                if (!runValidation()) {
                  event.preventDefault();
                }
              }}
              className="rounded-lg bg-[var(--accent)] px-4 py-3 text-black disabled:opacity-50"
            >
              {pending ? tCommon("saving") : tFinance("deleteLegalFine")}
            </button>
          }
        />
      ) : (
        <button
          type="submit"
          disabled={pending || (!!bookings.length && !bookingId)}
          aria-busy={pending || undefined}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-3 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && <ButtonSpinner />}
          <span>{pending ? tCommon("saving") : tCommon("save")}</span>
        </button>
      )}
    </form>
  );

  if (!showLegalSidePanel) return formContent;

  return (
    <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start print:hidden">
      {formContent}
      <aside className="rounded-xl border border-[var(--edge)] bg-[var(--surface)] p-4">
        <h3 className="text-base font-semibold">{tFinance("previousLegalFines")}</h3>
        {!booking ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{tFinance("bookingPickerLabel")}</p>
        ) : !vehiclePreviousFines.length ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{tFinance("noPreviousLegalFines")}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-[var(--edge)] text-xs text-[var(--muted)]">
                <tr>
                  <th className="px-2 py-2 text-start">{tCommon("date")}</th>
                  <th className="px-2 py-2 text-start">{tCommon("amount")}</th>
                  <th className="px-2 py-2 text-start">{tFinance("fineDetails")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--edge)]">
                {vehiclePreviousFines.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-2 py-2 font-mono text-xs">{p.date}</td>
                    <td className="whitespace-nowrap px-2 py-2 font-medium text-[var(--accent)]">
                      {p.amount}
                    </td>
                    <td className="break-words px-2 py-2">{p.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </aside>
    </div>
  );
}

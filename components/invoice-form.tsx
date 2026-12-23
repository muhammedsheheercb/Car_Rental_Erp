"use client";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { invoiceAction } from "@/app/[locale]/(protected)/invoices/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import { parseOMR } from "@/features/finance/calculations";
import { invoiceCalculation, omrInput } from "@/features/invoices/calculations";
import { invoiceSaveSchema, invoiceVoidSchema } from "@/features/invoices/schemas";
import { formDataToObject, INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateFieldLabel, translateStatus, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { SearchableCombobox } from "./searchable-combobox";

export type InvoiceBooking = {
  id: string;
  name: string;
  subtotal: number;
  deposit: number;
  advance: number;
  received: number;
  paybacks: number;
  ledgerBalance: number;
  transferBalance: number;
  snapshot: Record<string, string | number | null>;
  canFinalize: boolean;
  canApplyDiscount?: boolean;
};

export function InvoiceForm({
  bookings,
  initialBooking,
  record,
}: {
  bookings: InvoiceBooking[];
  initialBooking?: string;
  record?: { id: string; washing: string; petrol: string; discount: string; remarks: string };
}) {
  const tRoot = useTranslations();
  const tInvoices = useTranslations("invoices");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tFields = useTranslations("fieldLabels");
  const [state, action, pending] = useActionState(invoiceAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [bookingId, setBookingId] = useState(initialBooking ?? "");
  const [invoiceStatus, setInvoiceStatus] = useState<"DRAFT" | "FINALIZED">("DRAFT");
  const [method, setMethod] = useState<"CASH" | "CARD" | "BANK_TRANSFER">("CASH");
  const [remarks, setRemarks] = useState(record?.remarks ?? "");
  const [values, setValues] = useState({
    washing: record?.washing ?? "0",
    petrol: record?.petrol ?? "0",
    discount: record?.discount ?? "0",
    received: "0",
  });
  const { fieldErrors, formError, clearField, setErrors, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );
  const booking = bookings.find((b) => b.id === bookingId);
  useEffect(() => {
    if (!booking?.canFinalize && invoiceStatus === "FINALIZED") {
      setInvoiceStatus("DRAFT");
      setValues((old) => (old.received === "0" ? old : { ...old, received: "0" }));
      clearField("received");
    }
  }, [booking?.canFinalize, clearField, invoiceStatus]);
  useEffect(() => {
    if (booking?.canApplyDiscount === false && !record && values.discount !== "0") {
      setValues((old) => ({ ...old, discount: "0" }));
      clearField("discount");
    }
  }, [booking?.canApplyDiscount, clearField, record, values.discount]);
  useEffect(() => {
    if (state.status === "success" && state.message) setRequestId(crypto.randomUUID());
  }, [state.message, state.status]);
  const effectiveDiscountStr =
    booking?.canApplyDiscount === false && !record ? "0" : values.discount;
  const effectiveReceivedStr = invoiceStatus === "DRAFT" ? "0" : values.received;
  let calc: ReturnType<typeof invoiceCalculation> | undefined;
  let calcError = "";
  const liveFieldErrors: Partial<Record<"washing" | "petrol" | "discount" | "received", string>> =
    {};
  if (booking) {
    const parseField = (
      field: "washing" | "petrol" | "discount" | "received",
      raw: string,
    ): number | null => {
      try {
        return parseOMR(raw);
      } catch (e) {
        const msg =
          e instanceof Error ? e.message : "Enter an OMR amount with at most three decimals.";
        liveFieldErrors[field] = msg;
        if (!calcError) calcError = msg;
        return null;
      }
    };
    const washingBaisa = parseField("washing", values.washing);
    const petrolBaisa = parseField("petrol", values.petrol);
    const discountBaisa = parseField("discount", effectiveDiscountStr);
    const receivedBaisa = parseField("received", effectiveReceivedStr);
    if (
      washingBaisa !== null &&
      petrolBaisa !== null &&
      discountBaisa !== null &&
      receivedBaisa !== null
    ) {
      try {
        if (invoiceStatus === "DRAFT" && receivedBaisa > 0) {
          const msg =
            "Draft invoices cannot collect money. Use Advance or Receipts, or finalize the invoice.";
          liveFieldErrors.received = msg;
          throw new Error(msg);
        }
        calc = invoiceCalculation({
          subtotal: booking.subtotal,
          deposit: booking.deposit,
          washing: washingBaisa,
          petrol: petrolBaisa,
          discount: discountBaisa,
          advance: booking.advance,
          previouslyReceived: booking.received,
          paybacks: booking.paybacks,
          received: receivedBaisa,
        });
        if (
          receivedBaisa >
          Math.max(0, booking.ledgerBalance + washingBaisa + petrolBaisa - discountBaisa)
        ) {
          const msg = "Received amount exceeds the ledger outstanding amount.";
          liveFieldErrors.received = msg;
          throw new Error(msg);
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Invalid amounts.";
        calcError = msg;
        if (msg === "Discount cannot exceed invoice subtotal.") {
          liveFieldErrors.discount = msg;
        } else if (
          msg === "Received amount exceeds the valid outstanding amount." ||
          msg === "Received amount exceeds the ledger outstanding amount."
        ) {
          liveFieldErrors.received = msg;
        }
      }
    }
  }
  const inputLabels = {
    washing: tInvoices("washingOmr"),
    petrol: tInvoices("petrolOmr"),
    discount: tInvoices("discountOmr"),
    received: tInvoices("receivedAmountOmr"),
  } as const;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const raw = formDataToObject(new FormData(event.currentTarget));
    const check = validate(
      invoiceSaveSchema,
      raw,
      "Check the invoice fields and try again.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
      return;
    }
    if (booking) {
      if (
        booking.canApplyDiscount === false &&
        check.data.discount > 0 &&
        (!record || values.discount !== record.discount)
      ) {
        event.preventDefault();
        const msg = "Discount authorization permission is required.";
        setErrors(msg, { discount: msg });
        return;
      }
      const beforeDiscount = booking.subtotal + check.data.washing + check.data.petrol;
      if (check.data.discount > beforeDiscount) {
        event.preventDefault();
        const msg = "Discount cannot exceed invoice subtotal.";
        setErrors(msg, { discount: msg });
        return;
      }
      const outstanding = Math.max(
        0,
        beforeDiscount -
          check.data.discount +
          booking.deposit -
          booking.advance -
          booking.received +
          booking.paybacks,
      );
      if (check.data.received > outstanding) {
        event.preventDefault();
        const msg = "Received amount exceeds the valid outstanding amount.";
        setErrors(msg, { received: msg });
        return;
      }
      const maxCollectible = Math.max(
        0,
        booking.ledgerBalance + check.data.washing + check.data.petrol - check.data.discount,
      );
      if (check.data.received > maxCollectible) {
        event.preventDefault();
        const msg = "Received amount exceeds the ledger outstanding amount.";
        setErrors(msg, { received: msg });
      }
    }
  };

  const mergedFieldErrors = { ...liveFieldErrors, ...fieldErrors };
  const summaryError =
    calcError && !Object.values(mergedFieldErrors).includes(calcError)
      ? calcError
      : Object.values(mergedFieldErrors).includes(formError)
        ? ""
        : formError;

  return (
    <form
      noValidate
      action={action}
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-xl border border-[var(--edge)] p-4 print:hidden"
    >
      <input type="hidden" name="requestId" value={requestId} />
      {record && <input type="hidden" name="invoiceId" value={record.id} />}
      {record ? (
        <p>{tInvoices("bookingLabel", { name: booking?.name ?? "" })}</p>
      ) : (
        <div>
          <SearchableCombobox
            label={tInvoices("billBookingNumber")}
            options={bookings}
            value={bookingId}
            onChange={(id) => {
              setBookingId(id);
              clearField("rentalId");
            }}
          />
          <FieldError id={fieldErrorId("inv", "rentalId")} message={fieldErrors.rentalId} />
        </div>
      )}
      <input type="hidden" name="rentalId" value={bookingId} />
      {booking && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(booking.snapshot).map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-[var(--muted)]">{translateFieldLabel(tFields, k)}</dt>
                <dd>
                  {v == null
                    ? "—"
                    : k === "Status" || k === "Rental Type"
                      ? translateStatus(tStatus, String(v))
                      : v}
                </dd>
              </div>
            ))}
          </dl>
          <p>
            {tInvoices("transferBalanceCarried", { amount: omrInput(booking.transferBalance) })}
          </p>
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {(["washing", "petrol", "discount", "received"] as const).map((k) => {
          const fieldErr = mergedFieldErrors[k];
          return (
            <label key={k}>
              {inputLabels[k]}
              <input
                name={k}
                inputMode="decimal"
                pattern="\d+(\.\d{1,3})?"
                maxLength={14}
                required
                readOnly={
                  (k === "received" && invoiceStatus === "DRAFT") ||
                  (k === "discount" && booking?.canApplyDiscount === false)
                }
                aria-invalid={Boolean(fieldErr)}
                aria-describedby={fieldErr ? fieldErrorId("inv", k) : undefined}
                className="input mt-1"
                value={
                  k === "received"
                    ? effectiveReceivedStr
                    : k === "discount"
                      ? effectiveDiscountStr
                      : values[k]
                }
                onChange={(e) => {
                  setValues({ ...values, [k]: e.target.value });
                  clearField(k);
                }}
              />
              <FieldError id={fieldErrorId("inv", k)} message={fieldErr} />
            </label>
          );
        })}
        <label>
          {tCommon("paymentMode")}
          <select
            name="method"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value as "CASH" | "CARD" | "BANK_TRANSFER");
              clearField("method");
            }}
            className="input mt-1"
          >
            <option value="CASH">{tStatus("CASH")}</option>
            <option value="CARD">{tStatus("CARD")}</option>
            <option value="BANK_TRANSFER">{tStatus("BANK_TRANSFER")}</option>
          </select>
          <FieldError id={fieldErrorId("inv", "method")} message={fieldErrors.method} />
        </label>
        <label>
          {tCommon("status")}
          <select
            name="status"
            value={invoiceStatus}
            onChange={(e) => {
              const next = e.target.value === "FINALIZED" ? "FINALIZED" : "DRAFT";
              setInvoiceStatus(next);
              clearField("status");
              if (next === "DRAFT") {
                setValues((old) => ({ ...old, received: "0" }));
                clearField("received");
              }
            }}
            className="input mt-1"
          >
            <option value="DRAFT">{tStatus("DRAFT")}</option>
            {booking?.canFinalize && <option value="FINALIZED">{tInvoices("finalize")}</option>}
          </select>
          <FieldError id={fieldErrorId("inv", "status")} message={fieldErrors.status} />
        </label>
      </div>
      {calc && booking && (
        <dl className="grid gap-2 sm:grid-cols-2">
          {Object.entries({
            "Subtotal (OMR)": calc.subtotal,
            "Total Amount / Grand Total (OMR)": calc.grandTotal,
            "Advance Received (OMR)": booking.advance,
            "Previously Received (OMR)": booking.received,
            "Remaining Collectible (OMR)": Math.min(
              calc.outstanding,
              Math.max(
                0,
                booking.ledgerBalance +
                  parseOMR(values.washing) +
                  parseOMR(values.petrol) -
                  parseOMR(effectiveDiscountStr),
              ),
            ),
            "Balance (OMR)":
              booking.ledgerBalance +
              parseOMR(values.washing) +
              parseOMR(values.petrol) -
              parseOMR(effectiveDiscountStr) -
              parseOMR(effectiveReceivedStr),
          }).map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-1.5">
              <dt className="text-[var(--muted)]">{translateFieldLabel(tFields, k)}:</dt>
              <dd className="font-semibold">{omrInput(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-sm text-[var(--muted)]">{tInvoices("draftNote")}</p>
      <label>
        {tCommon("remarks")}
        <textarea
          name="remarks"
          className="input mt-1"
          maxLength={1000}
          value={remarks}
          onChange={(e) => {
            setRemarks(e.target.value);
            clearField("remarks");
          }}
          aria-invalid={Boolean(fieldErrors.remarks)}
          aria-describedby={fieldErrors.remarks ? fieldErrorId("inv", "remarks") : undefined}
        />
        <FieldError id={fieldErrorId("inv", "remarks")} message={fieldErrors.remarks} />
      </label>
      {summaryError && (
        <p role="alert" className="text-red-400">
          {translateValidation(tRoot, summaryError)}
        </p>
      )}
      {!calcError && !formError && state.message && (
        <p role="status">{translateValidation(tRoot, state.message)}</p>
      )}
      <button
        type="submit"
        className="btn inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
        aria-busy={pending || undefined}
        disabled={
          pending ||
          !booking ||
          !!calcError ||
          (!!state.message && (!record || invoiceStatus === "FINALIZED"))
        }
      >
        {pending && <ButtonSpinner />}
        <span>{pending ? tCommon("saving") : tInvoices("saveInvoice")}</span>
      </button>
    </form>
  );
}

export function VoidInvoiceForm({ invoiceId }: { invoiceId: string }) {
  const tRoot = useTranslations();
  const tInvoices = useTranslations("invoices");
  const tCommon = useTranslations("common");
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const [reason, setReason] = useState("");
  const [state, action, pending] = useActionState(invoiceAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const { fieldErrors, formError, clearField, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );
  const runValidation = () => {
    const check = validate(
      invoiceVoidSchema,
      { invoiceId, reason },
      "A void reason is required.",
      formRef.current,
    );
    return check.ok;
  };
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  return (
    <form
      ref={formRef}
      noValidate
      action={action}
      onSubmit={(event) => {
        if (!confirmedRef.current) {
          event.preventDefault();
          return;
        }
        if (!runValidation()) {
          event.preventDefault();
          confirmedRef.current = false;
          return;
        }
        confirmedRef.current = false;
      }}
      className="grid gap-3 rounded-xl border border-[var(--edge)] p-4 print:hidden"
    >
      <input type="hidden" name="operation" value="void" />
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <label>
        {tInvoices("voidReason")}
        <textarea
          name="reason"
          className="input mt-1"
          required
          maxLength={1000}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            clearField("reason");
          }}
          aria-invalid={Boolean(fieldErrors.reason)}
          aria-describedby={fieldErrors.reason ? fieldErrorId("void", "reason") : undefined}
        />
        <FieldError id={fieldErrorId("void", "reason")} message={fieldErrors.reason} />
      </label>
      <p>{tInvoices("voidNote")}</p>
      {showSummaryError && (
        <p role="alert" className="text-red-400">
          {translateValidation(tRoot, formError)}
        </p>
      )}
      {state.message && !formError && (
        <p role="status">{translateValidation(tRoot, state.message)}</p>
      )}
      <ConfirmDialog
        title={tInvoices("voidConfirmTitle")}
        description={tInvoices("voidConfirmDesc")}
        confirmLabel={tInvoices("voidInvoice")}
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
            className="btn"
          >
            {tInvoices("voidInvoice")}
          </button>
        }
      />
    </form>
  );
}

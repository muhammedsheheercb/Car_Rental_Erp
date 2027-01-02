"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { transferAction } from "@/app/[locale]/(protected)/transfers/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import { MAX_BAISA, parseOMR } from "@/features/finance/calculations";
import { omrInput } from "@/features/invoices/calculations";
import { transferBalance, transferMileage } from "@/features/transfers/calculations";
import { vehicleTransferSchema } from "@/features/transfers/schemas";
import { formDataToObject, INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateFieldLabel, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { parseStrictIntegerValue } from "@/lib/validation-primitives";
import { SearchableCombobox } from "./searchable-combobox";

type ReplacementOption = {
  id: string;
  name: string;
  details: Record<string, string | number | null>;
  startingKm: number;
};

export function TransferForm({
  rental,
  options,
  transferredAt,
}: {
  rental: {
    id: string;
    startingKm: number;
    maximumKm: number;
    freeKm: number;
    rate: number;
    openKm: boolean;
    balance: number;
  };
  options: ReplacementOption[];
  transferredAt: string;
}) {
  const tRoot = useTranslations();
  const tTransfers = useTranslations("transfers");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tFields = useTranslations("fieldLabels");
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const lastSuccessRef = useRef("");
  const [state, action, pending] = useActionState(transferAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [vehicleId, setVehicleId] = useState("");
  const [transferredAtValue, setTransferredAtValue] = useState(transferredAt);
  const [endingKm, setEndingKm] = useState(String(rental.startingKm));
  const [newStartingKm, setNewStartingKm] = useState("");
  const [method, setMethod] = useState<"CASH" | "CARD" | "BANK_TRANSFER">("CASH");
  const [remarks, setRemarks] = useState("");
  const [charges, setCharges] = useState({ damage: "0", washing: "0", petrol: "0", received: "0" });
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation(state.fieldErrors, state.error);
  const selected = options.find((o) => o.id === vehicleId);

  useEffect(() => {
    if (state.status === "success" && state.message && state.message !== lastSuccessRef.current) {
      lastSuccessRef.current = state.message;
      setRequestId(crypto.randomUUID());
      setVehicleId("");
      setTransferredAtValue(transferredAt);
      setEndingKm(String(rental.startingKm));
      setNewStartingKm("");
      setMethod("CASH");
      setRemarks("");
      setCharges({ damage: "0", washing: "0", petrol: "0", received: "0" });
      resetErrors();
    }
  }, [rental.startingKm, resetErrors, state.message, state.status, transferredAt]);

  let preview:
    | (ReturnType<typeof transferMileage> & ReturnType<typeof transferBalance>)
    | undefined;
  let calcError = "";
  type CalcErrorField =
    | "endingKm"
    | "newStartingKm"
    | "damage"
    | "washing"
    | "petrol"
    | "received"
    | null;
  let calcErrorField: CalcErrorField = null as CalcErrorField;
  try {
    const parsedEndingKm = parseStrictIntegerValue(endingKm, rental.startingKm, MAX_BAISA);
    if (parsedEndingKm === null) {
      calcErrorField = "endingKm";
      throw new Error("Ending KM cannot be below starting KM.");
    }
    if (selected) {
      const parsedNewStart = parseStrictIntegerValue(newStartingKm, selected.startingKm, MAX_BAISA);
      if (parsedNewStart === null) {
        calcErrorField = "newStartingKm";
        throw new Error("Replacement vehicle starting KM cannot be below its current odometer.");
      }
    }
    const mileage = transferMileage({
      startingKm: rental.startingKm,
      endingKm: parsedEndingKm,
      maximumKm: rental.maximumKm,
      freeKm: rental.freeKm,
      excessRateBaisa: rental.rate,
      openKm: rental.openKm,
    });
    let damageBaisa = 0;
    let washingBaisa = 0;
    let petrolBaisa = 0;
    let receivedBaisa = 0;
    try {
      damageBaisa = parseOMR(charges.damage);
    } catch (e) {
      calcErrorField = "damage";
      throw e;
    }
    try {
      washingBaisa = parseOMR(charges.washing);
    } catch (e) {
      calcErrorField = "washing";
      throw e;
    }
    try {
      petrolBaisa = parseOMR(charges.petrol);
    } catch (e) {
      calcErrorField = "petrol";
      throw e;
    }
    try {
      receivedBaisa = parseOMR(charges.received);
    } catch (e) {
      calcErrorField = "received";
      throw e;
    }
    try {
      preview = {
        ...mileage,
        ...transferBalance(
          rental.balance,
          mileage.extraBaisa + damageBaisa + washingBaisa + petrolBaisa,
          receivedBaisa,
        ),
      };
    } catch (e) {
      calcErrorField = "received";
      throw e;
    }
  } catch (e) {
    calcError = e instanceof Error ? e.message : "Invalid values.";
  }

  const runValidation = () => {
    if (!formRef.current) return true;
    const raw = formDataToObject(new FormData(formRef.current));
    const check = validate(
      vehicleTransferSchema,
      raw,
      "Check the transfer details and try again.",
      formRef.current,
    );
    if (!check.ok) return false;
    if (check.data.endingKm < rental.startingKm) {
      const msg = "Ending KM cannot be below starting KM.";
      setErrors(msg, { endingKm: msg });
      formRef.current.querySelector<HTMLElement>('[name="endingKm"]')?.focus();
      return false;
    }
    if (selected && check.data.newStartingKm < selected.startingKm) {
      const msg = "Replacement vehicle starting KM cannot be below its current odometer.";
      setErrors(msg, { newStartingKm: msg });
      formRef.current.querySelector<HTMLElement>('[name="newStartingKm"]')?.focus();
      return false;
    }
    return true;
  };

  const chargeLabels = {
    damage: tTransfers("damageOmr"),
    washing: tTransfers("washingOmr"),
    petrol: tTransfers("petrolOmr"),
    received: tTransfers("receivedOmr"),
  } as const;
  const summaryError =
    calcError || (Object.values(fieldErrors).includes(formError) ? "" : formError);

  const inputClass =
    "mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15";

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
      className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
        <div>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#9A7B4F]">
            {tTransfers("title")}
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-[#0F172A] sm:text-lg">
            {tTransfers("newTransferVehicle")}
          </h2>
        </div>
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E5D3AD] bg-[#FDF9F0] font-mono text-xs font-bold text-[#8A6420]">
          ⇄
        </span>
      </div>

      <input type="hidden" name="rentalId" value={rental.id} />
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="newVehicleId" value={vehicleId} />

      <div className="space-y-5 p-5">
        {/* Step 1: Replacement Vehicle Selection */}
        <div className="space-y-3 rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-4">
          <div className="flex items-center gap-2">
            <span
              data-keep-light-text
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F1C2E] text-[10px] font-bold text-white"
            >
              1
            </span>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#334155]">
              {tTransfers("newTransferVehicle")}
            </p>
          </div>
          <SearchableCombobox
            label={tTransfers("newTransferVehicle")}
            required
            options={options}
            value={vehicleId}
            onChange={(id) => {
              setVehicleId(id);
              const next = options.find((o) => o.id === id);
              setNewStartingKm(next ? String(next.startingKm) : "");
              clearField("newVehicleId");
              clearField("newStartingKm");
            }}
          />
          <FieldError
            id={fieldErrorId("transfer", "newVehicleId")}
            message={fieldErrors.newVehicleId}
            className="text-xs font-medium text-rose-600"
          />

          {selected && (
            <dl className="grid grid-cols-2 gap-2.5 border-t border-[#E2E8F0] pt-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
              {Object.entries(selected.details).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {translateFieldLabel(tFields, k)}
                  </dt>
                  <dd className="mt-0.5 truncate font-semibold text-[#0F172A]">{v ?? "—"}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {/* Step 2: Schedule & Odometer */}
        <div className="space-y-3 rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-4">
          <div className="flex items-center gap-2">
            <span
              data-keep-light-text
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F1C2E] text-[10px] font-bold text-white"
            >
              2
            </span>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#334155]">
              {tTransfers("transferDateTime")} & {tTransfers("kmCol")}
            </p>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-xs font-medium text-[#334155]">
              {tTransfers("transferDateTime")}
              <input
                name="transferredAt"
                type="datetime-local"
                value={transferredAtValue}
                onChange={(e) => {
                  setTransferredAtValue(e.target.value);
                  clearField("transferredAt");
                }}
                max={transferredAt}
                required
                aria-invalid={Boolean(fieldErrors.transferredAt)}
                aria-describedby={
                  fieldErrors.transferredAt ? fieldErrorId("transfer", "transferredAt") : undefined
                }
                className={inputClass}
              />
              <FieldError
                id={fieldErrorId("transfer", "transferredAt")}
                message={fieldErrors.transferredAt}
                className="mt-1 text-xs font-medium text-rose-600"
              />
            </label>
            <label className="block text-xs font-medium text-[#334155]">
              {tTransfers("currentEndingKm")}
              <input
                name="endingKm"
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={10}
                value={endingKm}
                onChange={(e) => {
                  setEndingKm(e.target.value);
                  clearField("endingKm");
                }}
                aria-invalid={Boolean(fieldErrors.endingKm) || calcErrorField === "endingKm"}
                aria-describedby={
                  fieldErrors.endingKm ? fieldErrorId("transfer", "endingKm") : undefined
                }
                required
                className={`${inputClass} font-mono`}
              />
              <FieldError
                id={fieldErrorId("transfer", "endingKm")}
                message={fieldErrors.endingKm}
                className="mt-1 text-xs font-medium text-rose-600"
              />
            </label>
            {selected && (
              <label className="block text-xs font-medium text-[#334155]">
                {tTransfers("newStartingKm")}
                <input
                  name="newStartingKm"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={10}
                  value={newStartingKm}
                  onChange={(e) => {
                    setNewStartingKm(e.target.value);
                    clearField("newStartingKm");
                  }}
                  aria-invalid={
                    Boolean(fieldErrors.newStartingKm) || calcErrorField === "newStartingKm"
                  }
                  aria-describedby={
                    fieldErrors.newStartingKm
                      ? fieldErrorId("transfer", "newStartingKm")
                      : undefined
                  }
                  required
                  className={`${inputClass} font-mono`}
                />
                <FieldError
                  id={fieldErrorId("transfer", "newStartingKm")}
                  message={fieldErrors.newStartingKm}
                  className="mt-1 text-xs font-medium text-rose-600"
                />
              </label>
            )}
          </div>
        </div>

        {/* Step 3: Charges & Settlement */}
        <div className="space-y-3 rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-4">
          <div className="flex items-center gap-2">
            <span
              data-keep-light-text
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F1C2E] text-[10px] font-bold text-white"
            >
              3
            </span>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#334155]">
              {tTransfers("chargesCol")} & {tCommon("paymentMode")}
            </p>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {(["damage", "washing", "petrol", "received"] as const).map((k) => (
              <label key={k} className="block text-xs font-medium text-[#334155]">
                {chargeLabels[k]}
                <input
                  name={k}
                  inputMode="decimal"
                  pattern="^\d+(\.\d{1,3})?$"
                  maxLength={14}
                  value={charges[k]}
                  onChange={(e) => {
                    setCharges({ ...charges, [k]: e.target.value });
                    clearField(k);
                  }}
                  aria-invalid={Boolean(fieldErrors[k]) || calcErrorField === k}
                  aria-describedby={fieldErrors[k] ? fieldErrorId("transfer", k) : undefined}
                  required
                  className={`${inputClass} font-mono`}
                />
                <FieldError
                  id={fieldErrorId("transfer", k)}
                  message={fieldErrors[k]}
                  className="mt-1 text-xs font-medium text-rose-600"
                />
              </label>
            ))}
            <label className="block text-xs font-medium text-[#334155]">
              {tCommon("paymentMode")}
              <select
                name="method"
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value as "CASH" | "CARD" | "BANK_TRANSFER");
                  clearField("method");
                }}
                className={inputClass}
              >
                <option value="CASH">{tStatus("CASH")}</option>
                <option value="CARD">{tStatus("CARD")}</option>
                <option value="BANK_TRANSFER">{tStatus("BANK_TRANSFER")}</option>
              </select>
            </label>
          </div>
        </div>

        {/* Live Calculation Summary */}
        {preview && (
          <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#E5D3AD] bg-[#FDF9F0] p-4 sm:grid-cols-4 lg:grid-cols-7">
            {Object.entries({
              "Total KM": preview.totalKm,
              "Extra KM": preview.extraKm,
              "Extra KM Charge (OMR)": omrInput(preview.extraBaisa),
              "KM Maximum To Transfer": preview.remainingMaximumKm,
              "Free KM Transfer": preview.remainingFreeKm,
              "Balance To Transfer (OMR)": omrInput(preview.balanceToTransfer),
              "New Balance (OMR)": omrInput(preview.newBalance),
            }).map(([k, v]) => (
              <div
                key={k}
                className={`rounded-lg px-2.5 py-2 ${
                  k === "New Balance (OMR)"
                    ? "border border-[#D8B467] bg-white shadow-sm"
                    : "bg-white/70"
                }`}
              >
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#7A5922]">
                  {translateFieldLabel(tFields, k)}
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {/* Remarks */}
        <label className="block text-xs font-medium text-[#334155]">
          {tCommon("remarks")} *
          <textarea
            name="remarks"
            required
            rows={3}
            maxLength={1000}
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value);
              clearField("remarks");
            }}
            aria-invalid={Boolean(fieldErrors.remarks)}
            aria-describedby={fieldErrors.remarks ? fieldErrorId("transfer", "remarks") : undefined}
            className={`${inputClass} min-h-20 p-3`}
          />
          <FieldError
            id={fieldErrorId("transfer", "remarks")}
            message={fieldErrors.remarks}
            className="mt-1 text-xs font-medium text-rose-600"
          />
        </label>

        {summaryError && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
          >
            {translateValidation(tRoot, summaryError)}
          </p>
        )}
        {!calcError && !formError && state.message && (
          <p
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
          >
            {translateValidation(tRoot, state.message)}
          </p>
        )}
      </div>

      <div className="flex justify-end border-t border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
        <ConfirmDialog
          title={tTransfers("confirmTitle")}
          description={tTransfers("confirmDesc")}
          confirmLabel={tTransfers("submit")}
          pending={pending}
          processingLabel={tTransfers("transferring")}
          onConfirm={() => {
            confirmedRef.current = true;
            formRef.current?.requestSubmit();
          }}
          trigger={
            <button
              type="button"
              data-keep-light-text
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#9A742E] px-6 text-sm font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              disabled={pending || !selected || !!calcError}
              onClick={(event) => {
                if (!runValidation()) {
                  event.preventDefault();
                }
              }}
            >
              {pending ? tTransfers("transferring") : tTransfers("submit")}
            </button>
          }
        />
      </div>
    </form>
  );
}

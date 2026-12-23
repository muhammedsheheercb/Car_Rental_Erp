"use client";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { rentalLifecycleAction } from "@/app/[locale]/(protected)/rentals/lifecycle-actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import type { RentalPeriod } from "@/features/rentals/booking-calculations";
import {
  calculateExpectedReturn,
  formatOmanDateTime,
} from "@/features/rentals/booking-calculations";
import {
  cancellationSchema,
  checkoutSchema,
  damageSchema,
  extensionSchema,
  returnSchema,
} from "@/features/rentals/schemas";
import { type FieldErrors, formDataToObject, INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateStatus, translateValidation } from "@/lib/i18n-helpers";
import { compressImageFile } from "@/lib/image-compress";
import { useFormValidation } from "@/lib/use-form-validation";
import { parseStrictIntegerValue } from "@/lib/validation-primitives";

const cls = "min-h-11 min-w-0 w-full rounded border border-[var(--edge)] bg-[var(--raised)] px-3";

type ActionFormRenderCtx = {
  fieldErrors: FieldErrors;
  clearField: (field: string) => void;
};

function ActionForm<TSchema extends z.ZodType>({
  id,
  anchorId,
  operation,
  title,
  schema,
  fallbackMessage,
  extraValidate,
  children,
  blocked = false,
  confirmDescription,
  onSuccess,
}: {
  id: string;
  anchorId?: string;
  operation: string;
  title: string;
  schema: TSchema;
  fallbackMessage: string;
  extraValidate?: (
    data: z.output<TSchema>,
  ) => { message: string; fieldErrors?: FieldErrors } | null;
  children: (ctx: ActionFormRenderCtx) => React.ReactNode;
  blocked?: boolean;
  confirmDescription?: string;
  onSuccess?: () => void;
}) {
  const t = useTranslations();
  const tCommon = useTranslations("common");
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const lastSuccessRef = useRef("");
  const [state, action, pending] = useActionState(rentalLifecycleAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation(state.fieldErrors, state.error);

  useEffect(() => {
    if (state.status === "success" && state.message && state.message !== lastSuccessRef.current) {
      lastSuccessRef.current = state.message;
      resetErrors();
      onSuccess?.();
    }
  }, [onSuccess, resetErrors, state.message, state.status]);

  const runValidation = () => {
    if (!formRef.current) return true;
    const raw = formDataToObject(new FormData(formRef.current));
    const check = validate(schema, raw, fallbackMessage, formRef.current);
    if (!check.ok) return false;
    if (extraValidate) {
      const extra = extraValidate(check.data);
      if (extra) {
        setErrors(extra.message, extra.fieldErrors ?? {});
        const firstKey = Object.keys(extra.fieldErrors ?? {})[0];
        if (firstKey) {
          formRef.current.querySelector<HTMLElement>(`[name="${CSS.escape(firstKey)}"]`)?.focus();
        }
        return false;
      }
    }
    return true;
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <form
      ref={formRef}
      id={anchorId}
      noValidate
      action={action}
      onSubmit={(event) => {
        if (confirmDescription && !confirmedRef.current) {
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
      className="grid min-w-0 gap-3 rounded-xl border border-[var(--edge)] p-4"
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      <input type="hidden" name="rentalId" value={id} />
      <input type="hidden" name="operation" value={operation} />
      {children({ fieldErrors, clearField })}
      {confirmDescription ? (
        <ConfirmDialog
          title={title}
          description={confirmDescription}
          confirmLabel={title}
          pending={pending}
          processingLabel={tCommon("saving")}
          onConfirm={() => {
            confirmedRef.current = true;
            formRef.current?.requestSubmit();
          }}
          trigger={
            <button
              disabled={pending || blocked}
              onClick={(event) => {
                if (!runValidation()) {
                  event.preventDefault();
                }
              }}
              className="min-h-11 rounded bg-[var(--accent)] px-4 text-black disabled:opacity-50"
              type="button"
            >
              {pending ? tCommon("saving") : title}
            </button>
          }
        />
      ) : (
        <button
          disabled={pending || blocked}
          aria-busy={pending || undefined}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded bg-[var(--accent)] px-4 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
          type="submit"
        >
          {pending && <ButtonSpinner />}
          <span>{pending ? tCommon("saving") : title}</span>
        </button>
      )}
      {showSummaryError && (
        <p role="alert" className="text-sm text-red-400">
          {translateValidation(t, formError)}
        </p>
      )}
      {state.message && !formError && (
        <p role="status" className="text-sm text-[var(--accent)]">
          {translateValidation(t, state.message)}
        </p>
      )}
    </form>
  );
}

export function RentalLifecycleForms({
  id,
  status,
  expectedReturnAt,
  period,
  rate,
  startingKm,
  canUpdate,
  canApprove,
  canCancel,
  initialNow,
  cancellationDetails = {},
}: {
  id: string;
  status: string;
  expectedReturnAt: string;
  period: RentalPeriod;
  rate: number;
  startingKm: number;
  canUpdate: boolean;
  canApprove: boolean;
  canCancel: boolean;
  initialNow: string;
  cancellationDetails?: Record<string, string>;
}) {
  const t = useTranslations();
  const tRentals = useTranslations("rentals");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");

  const [checkoutKm, setCheckoutKm] = useState(String(startingKm));
  const [duration, setDuration] = useState("1");
  const [extendRemarks, setExtendRemarks] = useState("");
  const [returnedAt, setReturnedAt] = useState(() => formatOmanDateTime(new Date(initialNow)));
  const [returnEndingKm, setReturnEndingKm] = useState("");
  const [cancelEndingKm, setCancelEndingKm] = useState(String(startingKm));
  const [cancelRemarks, setCancelRemarks] = useState("");
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [damageLocation, setDamageLocation] = useState("");
  const [damageDescription, setDamageDescription] = useState("");
  const [damageRemarks, setDamageRemarks] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoCompressing, setPhotoCompressing] = useState(false);
  const [photoError, setPhotoError] = useState("");

  useEffect(() => {
    if (!photo) {
      setPhotoPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const handleDamagePhoto = async (raw?: File) => {
    setPhotoError("");
    if (!raw) {
      setPhoto(null);
      return;
    }
    setPhotoCompressing(true);
    try {
      const optimized = await compressImageFile(raw, {
        maxDimension: 1800,
        quality: 0.82,
        maxInputBytes: 10 * 1024 * 1024,
        maxOutputBytes: 5 * 1024 * 1024,
        preserveTransparency: raw.type === "image/png",
      });
      setPhoto(optimized.file);
    } catch (cause) {
      setPhoto(null);
      const rawErr = cause instanceof Error ? cause.message : "Use a photo up to 5 MB.";
      setPhotoError(translateValidation(t, rawErr));
    } finally {
      setPhotoCompressing(false);
    }
  };

  const parsedDuration = parseStrictIntegerValue(duration, 1, 365);
  let deadline = "";
  if (parsedDuration !== null) {
    try {
      deadline = formatOmanDateTime(
        calculateExpectedReturn(new Date(expectedReturnAt), period, parsedDuration),
      );
    } catch {
      /* Incomplete duration */
    }
  }
  if (!canUpdate) return null;
  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
      {status === "RESERVED" && (
        <ActionForm
          id={id}
          operation="checkout"
          title={tRentals("checkoutVehicle")}
          schema={checkoutSchema}
          fallbackMessage="Enter a valid starting odometer reading."
          extraValidate={(data) =>
            data.startingKm < startingKm
              ? {
                  message: "Starting km cannot be less than vehicle odometer.",
                  fieldErrors: { startingKm: "Starting km cannot be less than vehicle odometer." },
                }
              : null
          }
        >
          {({ fieldErrors, clearField }) => (
            <label>
              {tRentals("startingKm")}
              <input
                name="startingKm"
                required
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={10}
                value={checkoutKm}
                onChange={(event) => {
                  setCheckoutKm(event.target.value);
                  clearField("startingKm");
                }}
                aria-invalid={Boolean(fieldErrors.startingKm)}
                aria-describedby={
                  fieldErrors.startingKm ? fieldErrorId("checkout", "startingKm") : undefined
                }
                className={cls}
              />
              <FieldError
                id={fieldErrorId("checkout", "startingKm")}
                message={fieldErrors.startingKm}
              />
            </label>
          )}
        </ActionForm>
      )}
      {status === "ACTIVE" && canApprove && (
        <ActionForm
          id={id}
          anchorId="extend"
          operation="extend"
          title={tRentals("approveExtension")}
          blocked={!deadline}
          schema={extensionSchema}
          fallbackMessage="Enter valid extension details."
          onSuccess={() => {
            setDuration("1");
            setExtendRemarks("");
          }}
        >
          {({ fieldErrors, clearField }) => (
            <>
              <p className="text-sm text-[var(--muted)]">
                {formatOmanDateTime(new Date(expectedReturnAt)).replace("T", " ")} (
                {tCommon("omanTime")})
              </p>
              <label>
                {tRentals("extensionDuration", { period: translateStatus(tStatus, period) })}
                <input
                  name="duration"
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={3}
                  aria-invalid={Boolean(fieldErrors.duration) || parsedDuration === null}
                  aria-describedby={
                    fieldErrors.duration ? fieldErrorId("extend", "duration") : undefined
                  }
                  value={duration}
                  onChange={(event) => {
                    setDuration(event.target.value);
                    clearField("duration");
                  }}
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("extend", "duration")}
                  message={fieldErrors.duration}
                />
              </label>
              <label>
                {tRentals("newExpectedReturn")}
                <input type="datetime-local" readOnly value={deadline} className={cls} />
              </label>
              <p>
                {tRentals("additionalRent")}:{" "}
                {parsedDuration !== null ? ((parsedDuration * rate) / 1000).toFixed(3) : "—"}{" "}
                {tCommon("omr")}
              </p>
              <label>
                {tCommon("remarks")}
                <textarea
                  name="remarks"
                  required
                  maxLength={1000}
                  value={extendRemarks}
                  onChange={(event) => {
                    setExtendRemarks(event.target.value);
                    clearField("remarks");
                  }}
                  aria-invalid={Boolean(fieldErrors.remarks)}
                  aria-describedby={
                    fieldErrors.remarks ? fieldErrorId("extend", "remarks") : undefined
                  }
                  className={cls}
                />
                <FieldError id={fieldErrorId("extend", "remarks")} message={fieldErrors.remarks} />
              </label>
            </>
          )}
        </ActionForm>
      )}
      {status === "ACTIVE" && (
        <ActionForm
          id={id}
          operation="return"
          title={tRentals("returnVehicle")}
          schema={returnSchema}
          fallbackMessage="Enter valid return details."
          extraValidate={(data) => {
            if (data.returnedAt.getTime() > Date.now() + 60_000) {
              return {
                message: "Return time cannot be in the future.",
                fieldErrors: { returnedAt: "Return time cannot be in the future." },
              };
            }
            if (data.endingKm < startingKm) {
              return {
                message: "Ending KM cannot be below starting KM.",
                fieldErrors: { endingKm: "Ending KM cannot be below starting KM." },
              };
            }
            return null;
          }}
        >
          {({ fieldErrors, clearField }) => (
            <>
              <label>
                {tRentals("actualReturnDateTime")}
                <input
                  name="returnedAt"
                  required
                  type="datetime-local"
                  value={returnedAt}
                  onChange={(event) => {
                    setReturnedAt(event.target.value);
                    clearField("returnedAt");
                  }}
                  aria-invalid={Boolean(fieldErrors.returnedAt)}
                  aria-describedby={
                    fieldErrors.returnedAt ? fieldErrorId("return", "returnedAt") : undefined
                  }
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("return", "returnedAt")}
                  message={fieldErrors.returnedAt}
                />
              </label>
              <label>
                {tRentals("endingKm")}
                <input
                  name="endingKm"
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={10}
                  value={returnEndingKm}
                  onChange={(event) => {
                    setReturnEndingKm(event.target.value);
                    clearField("endingKm");
                  }}
                  aria-invalid={Boolean(fieldErrors.endingKm)}
                  aria-describedby={
                    fieldErrors.endingKm ? fieldErrorId("return", "endingKm") : undefined
                  }
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("return", "endingKm")}
                  message={fieldErrors.endingKm}
                />
              </label>
            </>
          )}
        </ActionForm>
      )}
      {["RESERVED", "ACTIVE"].includes(status) && (
        <ActionForm
          id={id}
          anchorId="cancel"
          operation="cancel"
          title={tRentals("cancelAgreement")}
          blocked={!canCancel}
          confirmDescription={tRentals("cancelConfirmDesc")}
          schema={cancellationSchema}
          fallbackMessage="Check the cancellation details."
        >
          {({ fieldErrors, clearField }) => (
            <>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                {Object.entries(cancellationDetails).map(([label, value]) => (
                  <label key={label} className="min-w-0 text-sm">
                    {label}
                    <input readOnly value={value} className={cls} />
                  </label>
                ))}
              </div>
              <p className="text-sm text-[var(--muted)]">
                {canCancel ? tRentals("cancelAllowedNote") : tRentals("cancelExpiredNote")}
              </p>
              <label>
                {tRentals("startingKm")}
                <input readOnly name="startingKm" value={startingKm} className={cls} />
              </label>
              <label>
                {tRentals("endingKm")}
                <input
                  name="endingKm"
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={10}
                  value={cancelEndingKm}
                  onChange={(event) => {
                    setCancelEndingKm(event.target.value);
                    clearField("endingKm");
                  }}
                  aria-invalid={Boolean(fieldErrors.endingKm)}
                  aria-describedby={
                    fieldErrors.endingKm ? fieldErrorId("cancel", "endingKm") : undefined
                  }
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("cancel", "endingKm")}
                  message={fieldErrors.endingKm}
                />
              </label>
              <label>
                {tCommon("remarks")}
                <textarea
                  name="remarks"
                  required
                  maxLength={1000}
                  value={cancelRemarks}
                  onChange={(event) => {
                    setCancelRemarks(event.target.value);
                    clearField("remarks");
                  }}
                  aria-invalid={Boolean(fieldErrors.remarks)}
                  aria-describedby={
                    fieldErrors.remarks ? fieldErrorId("cancel", "remarks") : undefined
                  }
                  className={cls}
                />
                <FieldError id={fieldErrorId("cancel", "remarks")} message={fieldErrors.remarks} />
              </label>
              <div>
                <label className="flex items-center gap-2">
                  <input
                    name="confirmed"
                    type="checkbox"
                    required
                    checked={cancelConfirmed}
                    onChange={(event) => {
                      setCancelConfirmed(event.target.checked);
                      clearField("confirmed");
                    }}
                  />
                  {tRentals("confirmCancelCheckbox")}
                </label>
                <FieldError
                  id={fieldErrorId("cancel", "confirmed")}
                  message={fieldErrors.confirmed}
                />
              </div>
            </>
          )}
        </ActionForm>
      )}
      {["RESERVED", "ACTIVE", "RETURNED"].includes(status) && (
        <ActionForm
          id={id}
          anchorId="damage"
          operation="damage"
          title={tRentals("saveDamageEvidence")}
          blocked={photoCompressing || !photo || !!photoError}
          schema={damageSchema}
          fallbackMessage="Enter damage location and description."
          extraValidate={() =>
            !photo
              ? {
                  message: "Photo evidence is required.",
                  fieldErrors: { photo: "Photo evidence is required." },
                }
              : null
          }
          onSuccess={() => {
            setDamageLocation("");
            setDamageDescription("");
            setDamageRemarks("");
            setPhoto(null);
            setPhotoError("");
          }}
        >
          {({ fieldErrors, clearField }) => (
            <>
              <input
                name="phase"
                type="hidden"
                value={
                  status === "RESERVED"
                    ? "BEFORE_RENTAL"
                    : status === "ACTIVE"
                      ? "DURING_RENTAL"
                      : "AFTER_RETURN"
                }
              />
              <p className="font-medium">
                {status === "RESERVED"
                  ? tRentals("beforeRentalEvidence")
                  : status === "ACTIVE"
                    ? tRentals("duringRentalEvidence")
                    : tRentals("afterReturnEvidence")}
              </p>
              <label>
                {tRentals("damageLocation")}
                <input
                  required
                  name="location"
                  maxLength={120}
                  value={damageLocation}
                  onChange={(event) => {
                    setDamageLocation(event.target.value);
                    clearField("location");
                  }}
                  aria-invalid={Boolean(fieldErrors.location)}
                  aria-describedby={
                    fieldErrors.location ? fieldErrorId("damage", "location") : undefined
                  }
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("damage", "location")}
                  message={fieldErrors.location}
                />
              </label>
              <label>
                {tCommon("description")}
                <textarea
                  required
                  name="description"
                  maxLength={1000}
                  value={damageDescription}
                  onChange={(event) => {
                    setDamageDescription(event.target.value);
                    clearField("description");
                  }}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description ? fieldErrorId("damage", "description") : undefined
                  }
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("damage", "description")}
                  message={fieldErrors.description}
                />
              </label>
              <label>
                {tCommon("remarks")}
                <textarea
                  name="remarks"
                  maxLength={1000}
                  value={damageRemarks}
                  onChange={(event) => {
                    setDamageRemarks(event.target.value);
                    clearField("remarks");
                  }}
                  className={cls}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <label className="min-h-11 cursor-pointer rounded border border-[var(--edge)] px-3 py-3 text-sm">
                  {tCommon("takePhoto")}
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(event) => {
                      clearField("photo");
                      void handleDamagePhoto(event.target.files?.[0]);
                    }}
                  />
                </label>
                <label className="min-h-11 cursor-pointer rounded border border-[var(--edge)] px-3 py-3 text-sm">
                  {tRentals("uploadPhoto")}
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      clearField("photo");
                      void handleDamagePhoto(event.target.files?.[0]);
                    }}
                  />
                </label>
              </div>
              <input
                name="photo"
                required
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                ref={(element) => {
                  if (!element) return;
                  if (photo) {
                    const transfer = new DataTransfer();
                    transfer.items.add(photo);
                    element.files = transfer.files;
                  } else {
                    element.value = "";
                  }
                }}
              />
              <FieldError id={fieldErrorId("damage", "photo")} message={fieldErrors.photo} />
              {photoCompressing && (
                <p className="text-xs text-[var(--muted)]" role="status">
                  {tCommon("compressingImage")}
                </p>
              )}
              {photo && (
                <div className="flex items-center gap-3">
                  {photoPreview && (
                    /* biome-ignore lint/performance/noImgElement: local object URL preview for selected damage photo */
                    <img
                      src={photoPreview}
                      alt={tRentals("saveDamageEvidence")}
                      className="h-16 w-24 rounded-lg border border-[var(--edge)] object-cover"
                    />
                  )}
                  <div className="min-w-0 text-sm">
                    <p className="break-all">{photo.name}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {(photo.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
              )}
              {photoError && (
                <p role="alert" className="text-sm text-red-400">
                  {photoError}
                </p>
              )}
            </>
          )}
        </ActionForm>
      )}
    </div>
  );
}

"use client";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  saveCustomerAction,
  uploadCustomerDocumentAction,
} from "@/app/[locale]/(protected)/customers/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { queueFlashToast, useToast } from "@/components/toast";
import { customerSchema } from "@/features/customers/schemas";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { omanTodayIso } from "@/lib/validation-primitives";
import { CalendarInput } from "./calendar-input";
import { DocumentPicker } from "./document-picker";

const fields = [
  ["name", "name", true],
  ["mobile", "mobile", true],
  ["email", "email", true],
  ["address", "address", true],
  ["remarks", "remarks", true],
  ["civilIdNumber", "civilIdNumber", true],
  ["civilIdExpiry", "civilIdExpiry", true, "date"],
  ["passportNumber", "passportNumber", true],
  ["passportExpiry", "passportExpiry", true, "date"],
  ["visaNumber", "visaNumber", true],
  ["visaExpiry", "visaExpiry", true, "date"],
  ["drivingLicenceNumber", "drivingLicenceNumber", true],
  ["drivingLicenceExpiry", "drivingLicenceExpiry", true, "date"],
  ["sponsorDetails", "sponsorDetails", true],
] as const;
const MAX_LENGTHS: Record<string, number> = {
  name: 160,
  mobile: 15,
  email: 254,
  address: 500,
  remarks: 2000,
  civilIdNumber: 80,
  passportNumber: 80,
  visaNumber: 80,
  drivingLicenceNumber: 80,
  sponsorDetails: 500,
};
const documents = [
  ["LICENCE_FRONT", "licenceFront", true],
  ["LICENCE_BACK", "licenceBack", true],
  ["SIGNATURE", "signature", true],
] as const;
export function CustomerWizard({
  customerId,
  initialData,
  existingDocuments = [],
  locale = "en",
  returnTo,
  onSuccess,
}: {
  customerId?: string;
  initialData?: Record<string, string>;
  existingDocuments?: {
    id: string;
    type: string;
    objectKey?: string;
    contentType: string;
    sizeBytes: number;
  }[];
  locale?: string;
  returnTo?: string;
  onSuccess?: (message: string) => void;
}) {
  const t = useTranslations();
  const tWiz = useTranslations("customers.wizard");
  const tCommon = useTranslations("common");
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(1);
  const [data, setData] = useState<Record<string, string>>(() => {
    if (!initialData) return {};
    return {
      ...initialData,
      ...(initialData.mobile ? { mobile: initialData.mobile.replace(/\D/g, "").slice(0, 15) } : {}),
    };
  });
  const [dirtyDetails, setDirtyDetails] = useState(!customerId);
  const [pending, start] = useTransition();
  const { show } = useToast();
  const [savedCustomerId, setSavedCustomerId] = useState(customerId);
  const [documentFiles, setDocumentFiles] = useState<
    Record<string, { file: File; width: number; height: number }>
  >({});
  const [uploadedTypes, setUploadedTypes] = useState<Record<string, boolean>>({});
  const [compressingDocs, setCompressingDocs] = useState<Record<string, boolean>>({});
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();
  const todayIso = useMemo(() => omanTodayIso(), []);
  const anyCompressing = Object.values(compressingDocs).some(Boolean);

  const set = (key: string, value: string) => {
    setData((old) => ({ ...old, [key]: value }));
    setDirtyDetails(true);
    clearField(key);
    if (key.endsWith("Number")) clearField(key.replace(/Number$/, "Expiry"));
    if (key.endsWith("Expiry")) clearField(key.replace(/Expiry$/, "Number"));
  };

  const buildPayload = () => Object.fromEntries(fields.map(([key]) => [key, data[key] ?? ""]));

  const validateDetails = (): boolean => {
    const check = validate(
      customerSchema,
      buildPayload(),
      "Check the customer details.",
      formRef.current,
    );
    return check.ok;
  };

  const continueToDocuments = () => {
    if (!validateDetails()) return;
    resetErrors();
    setStep(2);
  };

  const submitDocuments = () => {
    resetErrors();
    if (!validateDetails()) {
      setStep(1);
      return;
    }
    const missing = documents.filter(
      ([type, , required]) =>
        required &&
        !documentFiles[type] &&
        !uploadedTypes[type] &&
        !existingDocuments.some((document) => document.type === type),
    );
    if (missing.length) {
      setErrors("Licence front, licence back, and signature are required.");
      return;
    }
    start(async () => {
      let currentId = savedCustomerId;
      if (!currentId || dirtyDetails) {
        const saved = await saveCustomerAction(buildPayload(), currentId);
        if (!saved.ok || !saved.id) {
          setErrors(saved.message, saved.fieldErrors ?? {});
          show(saved.message, "error", `cust-err-${Date.now()}`);
          setStep(1);
          return;
        }
        currentId = saved.id;
        setSavedCustomerId(saved.id);
        setDirtyDetails(false);
      }
      for (const [type, item] of Object.entries(documentFiles)) {
        if (uploadedTypes[type]) continue;
        const result = await uploadCustomerDocumentAction(
          currentId,
          type as "LICENCE_FRONT" | "LICENCE_BACK" | "SIGNATURE",
          item.file,
          item.width,
          item.height,
        );
        if (!result.ok) {
          setErrors(result.message);
          show(result.message, "error", `cust-doc-err-${Date.now()}`);
          return;
        }
        setUploadedTypes((old) => ({ ...old, [type]: true }));
      }
      const successMsg = customerId
        ? "Customer updated successfully."
        : "Customer saved with documents.";
      if (onSuccess) onSuccess(successMsg);
      else if (returnTo) {
        queueFlashToast(successMsg, "success");
        const target = new URL(returnTo, window.location.origin);
        target.searchParams.set("customerId", currentId);
        window.location.assign(`${target.pathname}${target.search}`);
      } else {
        queueFlashToast(successMsg, "success");
        window.location.assign(`/${locale}/customers`);
      }
    });
  };

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 1) continueToDocuments();
    else submitDocuments();
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-sm text-[var(--accent)]">
        {customerId ? tWiz("eyebrowEdit") : tWiz("eyebrowCreate")}
      </p>
      <h1 className="mt-2 text-3xl font-semibold">
        {customerId ? tWiz("editTitle") : tWiz("newTitle")}
      </h1>
      {returnTo && (
        <p className="mt-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-3 text-sm text-[var(--accent)]">
          {tWiz("bookingReturnHint")}
        </p>
      )}
      <p className="mt-3 text-sm text-[var(--muted)]">{tWiz("requirementNote")}</p>
      <div className="mt-6 grid grid-cols-2 gap-2 text-sm">
        <button
          type="button"
          onClick={() => {
            resetErrors();
            setStep(1);
          }}
          className={
            step === 1
              ? "border-b-2 border-[var(--accent)] pb-2"
              : "border-b border-[var(--edge)] pb-2"
          }
        >
          {tWiz("step1")}
        </button>
        <button
          type="button"
          onClick={() => {
            if (step === 1) {
              continueToDocuments();
            } else {
              resetErrors();
              setStep(2);
            }
          }}
          className={
            step === 2
              ? "border-b-2 border-[var(--accent)] pb-2"
              : "border-b border-[var(--edge)] pb-2"
          }
        >
          {tWiz("step2")}
        </button>
      </div>
      <form
        ref={formRef}
        method="post"
        noValidate
        onSubmit={handleFormSubmit}
        className="mt-6 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5"
      >
        {step === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map(([key, labelKey, required, type]) => (
              <label key={key} htmlFor={key} className="text-sm">
                {tWiz(labelKey)}
                {required ? " *" : ""}
                {type === "date" ? (
                  <CalendarInput
                    id={key}
                    required={required}
                    min={todayIso}
                    ariaInvalid={Boolean(fieldErrors[key])}
                    value={data[key] ?? ""}
                    onChange={(value) => set(key, value)}
                  />
                ) : (
                  <input
                    id={key}
                    name={key}
                    required={required}
                    type={key === "mobile" ? "tel" : (type ?? (key === "email" ? "email" : "text"))}
                    inputMode={key === "mobile" ? "numeric" : undefined}
                    pattern={key === "mobile" ? "[0-9]{8,15}" : undefined}
                    minLength={key === "mobile" ? 8 : undefined}
                    maxLength={MAX_LENGTHS[key]}
                    aria-invalid={Boolean(fieldErrors[key]) || undefined}
                    aria-describedby={fieldErrors[key] ? fieldErrorId("cust", key) : undefined}
                    value={data[key] ?? ""}
                    onKeyDown={
                      key === "mobile"
                        ? (e) => {
                            if (e.key === " ") e.preventDefault();
                          }
                        : undefined
                    }
                    onChange={(e) => {
                      const nextValue =
                        key === "mobile"
                          ? e.target.value.replace(/\D/g, "").slice(0, 15)
                          : e.target.value;
                      set(key, nextValue);
                    }}
                    className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                  />
                )}
                <FieldError
                  id={fieldErrorId("cust", key)}
                  message={fieldErrors[key]}
                  className="mt-1 text-xs text-red-300"
                />
              </label>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {documents.map(([key, labelKey, required]) => (
              <DocumentPicker
                key={key}
                label={tWiz(labelKey)}
                required={required}
                allowDrawSignature={key === "SIGNATURE"}
                existing={existingDocuments.find((document) => document.type === key)}
                onStatusChange={({ compressing }) =>
                  setCompressingDocs((old) => ({ ...old, [key]: compressing }))
                }
                onChange={(file, width, height) => {
                  setUploadedTypes((old) => ({ ...old, [key]: false }));
                  setDocumentFiles((old) => {
                    const next = { ...old };
                    if (file) next[key] = { file, width, height };
                    else delete next[key];
                    return next;
                  });
                }}
              />
            ))}
          </div>
        )}
        <div className="mt-7 flex justify-between">
          <button
            type="button"
            onClick={() => {
              resetErrors();
              setStep(1);
            }}
            disabled={step === 1}
            className="min-h-11 px-4"
          >
            {tCommon("back")}
          </button>
          {step === 1 ? (
            <button
              key="cust-continue"
              type="submit"
              disabled={pending}
              aria-busy={pending || undefined}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending && <ButtonSpinner />}
              <span>{pending ? tCommon("saving") : tCommon("continue")}</span>
            </button>
          ) : (
            <button
              key="cust-submit"
              type="submit"
              disabled={pending || anyCompressing}
              aria-busy={pending || undefined}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending && <ButtonSpinner />}
              <span>
                {pending
                  ? customerId
                    ? tCommon("updating")
                    : tCommon("saving")
                  : customerId
                    ? tWiz("updateCustomer")
                    : tWiz("createCustomer")}
              </span>
            </button>
          )}
        </div>
        {showSummaryError && (
          <p role="alert" className="mt-4 text-red-300">
            {translateValidation(t, formError)}
          </p>
        )}
      </form>
    </div>
  );
}

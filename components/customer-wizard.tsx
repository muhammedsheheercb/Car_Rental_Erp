"use client";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  saveCustomerAction,
  uploadCustomerDocumentAction,
} from "@/app/[locale]/(protected)/customers/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { queueFlashToast, useToast } from "@/components/toast";
import { customerSchema } from "@/features/customers/schemas";
import { zodErrorToResult } from "@/lib/action-state";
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

type FieldDef = (typeof fields)[number];

const STEP_FIELDS: Record<number, readonly string[]> = {
  1: ["name", "mobile", "email", "address"],
  2: [
    "civilIdNumber",
    "civilIdExpiry",
    "passportNumber",
    "passportExpiry",
    "visaNumber",
    "visaExpiry",
  ],
  3: ["drivingLicenceNumber", "drivingLicenceExpiry", "sponsorDetails", "remarks"],
};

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

function SectionBadge({ num, done = false }: { num: number; done?: boolean }) {
  return (
    <span
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold tabular-nums ${
        done
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-[#E5D3AD] bg-[#FAF4E6] text-[#8A6830]"
      }`}
    >
      {done ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3.5 w-3.5"
        >
          <path d="m3.5 8.5 3 3 6-6.5" />
        </svg>
      ) : (
        num
      )}
    </span>
  );
}

function UserIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#475569]"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

function IdCardIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#475569]"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="11" r="2" />
      <path d="M6.5 15.5a3 3 0 0 1 5 0M14 10h4M14 14h3" />
    </svg>
  );
}

function LicenceIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#475569]"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 10h10M7 14h6" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#475569]"
    >
      <path d="M12 16V4m0 0-4 4m4-4 4 4" />
      <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

function stepForFieldErrors(errs: Record<string, string | undefined>): number {
  const keys = Object.keys(errs).filter((k) => Boolean(errs[k]));
  for (const s of [1, 2, 3]) {
    if (keys.some((k) => STEP_FIELDS[s].includes(k))) return s;
  }
  return 1;
}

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
  const reqRef = useRef<HTMLDivElement>(null);
  const [reqOpen, setReqOpen] = useState(false);
  const [step, setStep] = useState(1);

  useEffect(() => {
    if (!reqOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (reqRef.current && !reqRef.current.contains(event.target as Node)) {
        setReqOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setReqOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [reqOpen]);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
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
  const { fieldErrors, formError, clearField, resetErrors, setErrors } = useFormValidation();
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

  const validateStep = (targetStep: number): boolean => {
    const stepKeys = STEP_FIELDS[targetStep];
    if (!stepKeys) return true;
    const parsed = customerSchema.safeParse(buildPayload());
    if (parsed.success) return true;
    const { fieldErrors: allFieldErrors } = zodErrorToResult(
      parsed.error,
      "Check the customer details.",
    );
    const scopedErrors: Record<string, string> = {};
    for (const key of stepKeys) {
      if (allFieldErrors[key]) scopedErrors[key] = allFieldErrors[key] as string;
    }
    const firstMsg = Object.values(scopedErrors)[0];
    if (!firstMsg) return true;
    setErrors(firstMsg, scopedErrors);
    return false;
  };

  const validateAllDetails = (): boolean => {
    const parsed = customerSchema.safeParse(buildPayload());
    if (parsed.success) return true;
    const { message, fieldErrors: allFieldErrors } = zodErrorToResult(
      parsed.error,
      "Check the customer details.",
    );
    setErrors(message, allFieldErrors);
    setStep(stepForFieldErrors(allFieldErrors));
    return false;
  };

  const goToStep = (target: number) => {
    if (target === step) return;
    if (target < step) {
      resetErrors();
      setStep(target);
      return;
    }
    // Validate each step sequentially before jumping forward.
    for (let s = step; s < target; s += 1) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
      setCompletedSteps((prev) => new Set(prev).add(s));
    }
    resetErrors();
    setStep(target);
  };

  const goNext = () => {
    if (step < 4) goToStep(step + 1);
  };

  const submitDocuments = () => {
    resetErrors();
    if (!validateAllDetails()) return;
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
          setStep(stepForFieldErrors(saved.fieldErrors ?? {}));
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
    if (step < 4) goNext();
    else submitDocuments();
  };

  const inputCls =
    "mt-1.5 min-h-10 w-full min-w-0 rounded-xl border border-[var(--edge)] bg-white px-3 text-sm text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20";

  const fieldMap = new Map<string, FieldDef>(fields.map((f) => [f[0], f]));

  const renderField = (key: string, spanClass = "") => {
    const def = fieldMap.get(key);
    if (!def) return null;
    const [, labelKey, required, type] = def;
    return (
      <label
        key={key}
        htmlFor={key}
        className={`block min-w-0 text-xs font-medium text-[#334155] ${spanClass}`}
      >
        <span>
          {tWiz(labelKey)}
          {required ? <span className="ms-0.5 text-red-600">*</span> : null}
        </span>
        {type === "date" ? (
          <div className="mt-1.5">
            <CalendarInput
              id={key}
              required={required}
              min={todayIso}
              ariaInvalid={Boolean(fieldErrors[key])}
              value={data[key] ?? ""}
              onChange={(value) => set(key, value)}
            />
          </div>
        ) : key === "remarks" ? (
          <textarea
            id={key}
            name={key}
            required={required}
            rows={2}
            maxLength={MAX_LENGTHS[key]}
            aria-invalid={Boolean(fieldErrors[key]) || undefined}
            aria-describedby={fieldErrors[key] ? fieldErrorId("cust", key) : undefined}
            value={data[key] ?? ""}
            onChange={(e) => set(key, e.target.value)}
            className={`${inputCls} py-2`}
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
                key === "mobile" ? e.target.value.replace(/\D/g, "").slice(0, 15) : e.target.value;
              set(key, nextValue);
            }}
            className={inputCls}
          />
        )}
        <FieldError
          id={fieldErrorId("cust", key)}
          message={fieldErrors[key]}
          className="mt-1 text-xs text-red-700"
        />
      </label>
    );
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  const stepTabs = [
    { num: 1, label: tWiz("step1") },
    { num: 2, label: tWiz("step2") },
    { num: 3, label: tWiz("step3") },
    { num: 4, label: tWiz("step4") },
  ] as const;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {customerId ? tWiz("eyebrowEdit") : tWiz("eyebrowCreate")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#161513] sm:text-3xl">
            {customerId ? tWiz("editTitle") : tWiz("newTitle")}
          </h1>
        </div>

        <div ref={reqRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setReqOpen((prev) => !prev)}
            aria-expanded={reqOpen}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#D8B467]/60 bg-[#FAF6EC] px-3 py-1.5 text-xs font-semibold text-[#73551B] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-[#C89B4B] hover:bg-[#F3E9D2]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5 shrink-0"
            >
              <circle cx="10" cy="10" r="8" />
              <path d="M10 9v4M10 6.5h.01" />
            </svg>
            <span>{tWiz("requirementsBadge")}</span>
          </button>

          {reqOpen && (
            <div
              role="dialog"
              aria-label={tWiz("requirementsBadge")}
              className="absolute end-0 top-[calc(100%+8px)] z-40 w-[min(90vw,340px)] space-y-2.5 rounded-2xl border border-[var(--edge)] bg-white p-4 text-xs leading-relaxed text-[#334155] shadow-[0_14px_36px_rgba(15,23,42,0.16)]"
            >
              <div>
                <p className="mb-1 text-xs font-semibold text-[#0F172A]">
                  {tWiz("requirementsBadge")}
                </p>
                <p>{tWiz("requirementNote")}</p>
              </div>
              {returnTo && (
                <p className="rounded-xl border border-[#D8B467]/60 bg-[#FAF6EC] px-3 py-2 text-[#73551B]">
                  {tWiz("bookingReturnHint")}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 4-Step Segmented Wizard Bar */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--edge)] bg-white p-1.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:grid-cols-4">
        {stepTabs.map((tab) => {
          const active = step === tab.num;
          const done = completedSteps.has(tab.num) && tab.num < step;
          return (
            <button
              key={tab.num}
              type="button"
              onClick={() => goToStep(tab.num)}
              aria-current={active ? "step" : undefined}
              className={`flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors sm:text-[13px] ${
                active
                  ? "bg-[#FAF6EC] text-[#0F172A] ring-1 ring-[#D8B467]/60"
                  : done
                    ? "bg-emerald-50/60 text-emerald-800 hover:bg-emerald-50"
                    : "text-[#475569] hover:bg-[var(--raised)]"
              }`}
            >
              {done && (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                >
                  <path d="m3.5 8.5 3 3 6-6.5" />
                </svg>
              )}
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Wizard Card */}
      <form
        ref={formRef}
        method="post"
        noValidate
        onSubmit={handleFormSubmit}
        className="space-y-4"
      >
        {step === 1 && (
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-6">
            <div className="mb-5 flex items-center gap-2.5">
              <SectionBadge num={1} />
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] sm:text-base">
                <UserIcon />
                <span>{tWiz("sectionContact")}</span>
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {renderField("name", "sm:col-span-2")}
              {renderField("mobile")}
              {renderField("email")}
              {renderField("address", "sm:col-span-2")}
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-6">
            <div className="mb-5 flex items-center gap-2.5">
              <SectionBadge num={2} />
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] sm:text-base">
                <IdCardIcon />
                <span>{tWiz("sectionIdentity")}</span>
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {renderField("civilIdNumber")}
              {renderField("civilIdExpiry")}
              {renderField("passportNumber")}
              {renderField("passportExpiry")}
              {renderField("visaNumber")}
              {renderField("visaExpiry")}
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-6">
            <div className="mb-5 flex items-center gap-2.5">
              <SectionBadge num={3} />
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] sm:text-base">
                <LicenceIcon />
                <span>{tWiz("sectionLicence")}</span>
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {renderField("drivingLicenceNumber")}
              {renderField("drivingLicenceExpiry")}
              {renderField("sponsorDetails", "sm:col-span-2")}
              {renderField("remarks", "sm:col-span-2")}
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-6">
            <div className="mb-5 flex items-center gap-2.5">
              <SectionBadge num={4} />
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] sm:text-base">
                <UploadIcon />
                <span>{tWiz("sectionDocuments")}</span>
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {documents.map(([key, labelKey, required]) => (
                <div key={key} className={key === "SIGNATURE" ? "sm:col-span-2" : ""}>
                  <DocumentPicker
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
                </div>
              ))}
            </div>
          </section>
        )}

        {showSummaryError && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 sm:text-sm"
          >
            {translateValidation(t, formError)}
          </p>
        )}

        {/* Action Bar */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--edge)] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:px-5">
          <button
            type="button"
            onClick={() => {
              if (step > 1) {
                resetErrors();
                setStep(step - 1);
              }
            }}
            disabled={step === 1}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
          >
            {tCommon("back")}
          </button>

          <span className="hidden text-xs font-medium tabular-nums text-[var(--muted)] sm:inline">
            {step} / 4
          </span>

          {step < 4 ? (
            <button
              key={`cust-continue-${step}`}
              type="submit"
              data-keep-light-text
              disabled={pending}
              aria-busy={pending || undefined}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            >
              {pending && <ButtonSpinner />}
              <span>{tCommon("continue")}</span>
            </button>
          ) : (
            <button
              key="cust-submit"
              type="submit"
              data-keep-light-text
              disabled={pending || anyCompressing}
              aria-busy={pending || undefined}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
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
      </form>
    </div>
  );
}

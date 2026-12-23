"use client";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import {
  createVehicleAction,
  updateVehicleAction,
  uploadVehicleImageAction,
} from "@/app/[locale]/(protected)/fleet/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { queueFlashToast, useToast } from "@/components/toast";
import { parseOMR } from "@/features/finance/calculations";
import { vehicleSchema } from "@/features/fleet/schemas";
import { type FieldErrors, validateWithSchema } from "@/lib/action-state";
import { translateStatus, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { omanTodayIso } from "@/lib/validation-primitives";
import { CalendarInput } from "./calendar-input";
import { DocumentPicker } from "./document-picker";
import { SearchableCombobox } from "./searchable-combobox";

type Option = { id: string; name: string };
type Model = Option & { brandId: string };
type Branch = Option & { code: string };
const fields: Record<number, [string, string, string?][]> = {
  1: [
    ["vehicleNumber", "vehicleNumber"],
    ["year", "year", "number"],
    ["cylinderCount", "cylinderCount", "number"],
    ["color", "color"],
    ["registrationNumber", "registrationNumber"],
    ["capacity", "capacity"],
    ["seatCount", "seatCount", "number"],
    ["engineNumber", "engineNumber"],
    ["chassisNumber", "chassisNumber"],
    ["purchaseDate", "purchaseDate", "date"],
    ["currentOdometerKm", "currentOdometerKm", "number"],
  ],
  2: [
    ["insuranceCompany", "insuranceCompany"],
    ["insuranceNumber", "insuranceNumber"],
    ["insuranceValidUntil", "insuranceValidUntil", "date"],
  ],
  3: [
    ["lastEngineServiceKm", "lastEngineServiceKm", "number"],
    ["lastGearOilChangeKm", "lastGearOilChangeKm", "number"],
    ["engineServiceIntervalKm", "engineServiceIntervalKm", "number"],
    ["gearOilIntervalKm", "gearOilIntervalKm", "number"],
    ["mulkiyaExpiryDate", "mulkiyaExpiryDate", "date"],
    ["mulkiyaIssuingDetail", "mulkiyaIssuingDetail"],
  ],
};
const STEP_FIELDS: Record<number, Set<string>> = {
  1: new Set(["brandId", "modelId", "fuelType", "gearbox", ...fields[1].map(([name]) => name)]),
  2: new Set(fields[2].map(([name]) => name)),
  3: new Set([...fields[3].map(([name]) => name), "branchId"]),
  4: new Set([
    "daily_listRentBaisa",
    "daily_minimumRentBaisa",
    "daily_includedKm",
    "daily_excessKmChargeBaisa",
    "weekly_listRentBaisa",
    "weekly_minimumRentBaisa",
    "weekly_includedKm",
    "weekly_excessKmChargeBaisa",
    "monthly_listRentBaisa",
    "monthly_minimumRentBaisa",
    "monthly_includedKm",
    "monthly_excessKmChargeBaisa",
    "lateFeeBaisa",
    "lateGraceMinutes",
    "lateWindowHours",
    "overdueFineBaisa",
    "overrideReason",
  ]),
};
const PLACEHOLDER_UUID = "00000000-0000-4000-8000-000000000000";
const PLACEHOLDER_TIER = {
  listRentBaisa: "0",
  minimumRentBaisa: "0",
  includedKm: "0",
  excessKmChargeBaisa: "0",
};
const MAX_LENGTHS: Record<string, number> = {
  vehicleNumber: 40,
  color: 60,
  registrationNumber: 40,
  capacity: 40,
  engineNumber: 80,
  chassisNumber: 80,
  insuranceCompany: 100,
  insuranceNumber: 80,
  mulkiyaIssuingDetail: 100,
  overrideReason: 500,
};
const OPTIONAL_FIELDS = new Set([
  "overrideReason",
  "lateGraceMinutes",
  "lateWindowHours",
  "overdueFineBaisa",
]);
const FIELD_PATTERNS: Record<string, string> = {
  insuranceCompany: "(?=.*\\p{L})[\\p{L}\\p{M}\\s.\\&\\-]+",
  insuranceNumber: "(?=.*[\\p{L}\\p{N}])[\\p{L}\\p{N}\\s.\\/_#\\-]+",
};
const LATE_DEFAULTS: Record<string, string> = {
  lateGraceMinutes: "60",
  lateWindowHours: "4",
  overdueFineBaisa: "5.000",
};
const cls = "mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3";

function omrFieldToBaisaString(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    return String(parseOMR(trimmed));
  } catch {
    return "INVALID_OMR";
  }
}

function flattenVehicleFieldErrors(raw: FieldErrors | undefined): FieldErrors {
  const flat: FieldErrors = {};
  if (!raw) return flat;
  const nestedGroups = new Set<string>();
  for (const key of Object.keys(raw)) {
    const match = key.match(/^(daily|weekly|monthly)\./);
    if (match) nestedGroups.add(match[1]);
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!value) continue;
    if (nestedGroups.has(key)) continue;
    const mapped = key.replace(/^(daily|weekly|monthly)\./, "$1_");
    if (!flat[mapped]) flat[mapped] = value;
  }
  return flat;
}

function stepForField(field: string): number {
  for (const stepNum of [1, 2, 3, 4]) {
    if (STEP_FIELDS[stepNum].has(field)) return stepNum;
  }
  return 4;
}

export function VehicleWizard({
  brands,
  models,
  branches,
  vehicleId,
  initialData,
  existingImage,
  onSuccess,
}: {
  brands: Option[];
  models: Model[];
  branches: Branch[];
  vehicleId?: string;
  initialData?: Record<string, string>;
  existingImage?: {
    id: string;
    objectKey?: string;
    contentType: string;
    sizeBytes: number;
  } | null;
  onSuccess?: (message: string) => void;
}) {
  const locale = useLocale();
  const t = useTranslations();
  const tWizard = useTranslations("fleet.wizard");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const [step, setStep] = useState(1);
  const [data, setData] = useState<Record<string, string>>({
    fuelType: "PETROL",
    gearbox: "AUTOMATIC",
    lateGraceMinutes: "60",
    lateWindowHours: "4",
    overdueFineBaisa: "5.000",
    ...initialData,
  });
  const [savedVehicleId, setSavedVehicleId] = useState(vehicleId);
  const [vehiclePhoto, setVehiclePhoto] = useState<{
    file: File;
    width: number;
    height: number;
  } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [pending, start] = useTransition();
  const { show } = useToast();
  const todayIso = useMemo(() => omanTodayIso(), []);
  const { fieldErrors, formError, clearField, resetErrors, setErrors } = useFormValidation();

  const fuelOptions = ["PETROL", "DIESEL", "HYBRID", "ELECTRIC"].map((id) => ({
    id,
    name: translateStatus(tStatus, id),
  }));
  const gearboxOptions = ["AUTOMATIC", "MANUAL"].map((id) => ({
    id,
    name: translateStatus(tStatus, id),
  }));
  const set = (name: string, value: string) => {
    setData((old) => ({ ...old, [name]: value }));
    clearField(name);
    if (/^(daily|weekly|monthly)_/.test(name)) clearField("overrideReason");
  };
  const visible = useMemo(
    () => models.filter((model) => model.brandId === data.brandId),
    [models, data.brandId],
  );
  const fieldValue = (name: string) => data[name] ?? LATE_DEFAULTS[name] ?? "";

  const buildPayload = () => {
    const prices = (period: string) => ({
      listRentBaisa: omrFieldToBaisaString(data[`${period}_listRentBaisa`] ?? ""),
      minimumRentBaisa: omrFieldToBaisaString(data[`${period}_minimumRentBaisa`] ?? ""),
      includedKm: (data[`${period}_includedKm`] ?? "").trim(),
      excessKmChargeBaisa: omrFieldToBaisaString(data[`${period}_excessKmChargeBaisa`] ?? ""),
    });
    return {
      ...data,
      vehicleNumber: (data.vehicleNumber ?? "").trim(),
      color: (data.color ?? "").trim(),
      registrationNumber: (data.registrationNumber ?? "").trim(),
      capacity: (data.capacity ?? "").trim(),
      engineNumber: (data.engineNumber ?? "").trim(),
      chassisNumber: (data.chassisNumber ?? "").trim(),
      insuranceCompany: (data.insuranceCompany ?? "").trim(),
      insuranceNumber: (data.insuranceNumber ?? "").trim(),
      mulkiyaIssuingDetail: (data.mulkiyaIssuingDetail ?? "").trim(),
      year: (data.year ?? "").trim(),
      cylinderCount: (data.cylinderCount ?? "").trim(),
      seatCount: (data.seatCount ?? "").trim(),
      currentOdometerKm: (data.currentOdometerKm ?? "").trim(),
      lastEngineServiceKm: (data.lastEngineServiceKm ?? "").trim(),
      lastGearOilChangeKm: (data.lastGearOilChangeKm ?? "").trim(),
      engineServiceIntervalKm: (data.engineServiceIntervalKm ?? "").trim(),
      gearOilIntervalKm: (data.gearOilIntervalKm ?? "").trim(),
      lateFeeBaisa: omrFieldToBaisaString(data.lateFeeBaisa ?? ""),
      lateGraceMinutes: fieldValue("lateGraceMinutes").trim(),
      lateWindowHours: fieldValue("lateWindowHours").trim(),
      overdueFineBaisa: omrFieldToBaisaString(fieldValue("overdueFineBaisa")),
      daily: prices("daily"),
      weekly: prices("weekly"),
      monthly: prices("monthly"),
    };
  };

  const validateStep = (targetStep: number): boolean => {
    const payload = buildPayload();
    const candidate =
      targetStep === 4
        ? payload
        : {
            ...payload,
            ...(targetStep < 2
              ? {
                  insuranceCompany: "Placeholder",
                  insuranceNumber: "PLACEHOLDER",
                  insuranceValidUntil: todayIso,
                }
              : {}),
            ...(targetStep < 3
              ? {
                  branchId: PLACEHOLDER_UUID,
                  lastEngineServiceKm: "0",
                  lastGearOilChangeKm: "0",
                  engineServiceIntervalKm: "10000",
                  gearOilIntervalKm: "50000",
                  mulkiyaExpiryDate: todayIso,
                  mulkiyaIssuingDetail: "Placeholder",
                }
              : {}),
            daily: PLACEHOLDER_TIER,
            weekly: PLACEHOLDER_TIER,
            monthly: PLACEHOLDER_TIER,
            lateFeeBaisa: "0",
            lateGraceMinutes: "60",
            lateWindowHours: "4",
            overdueFineBaisa: "5000",
          };
    const result = validateWithSchema(vehicleSchema, candidate, "Invalid values.");
    if (result.ok) {
      resetErrors();
      return true;
    }
    const flat = flattenVehicleFieldErrors(result.fieldErrors);
    const stepFiltered: FieldErrors = {};
    for (const [k, msg] of Object.entries(flat)) {
      if (STEP_FIELDS[targetStep].has(k)) {
        stepFiltered[k] = msg;
      }
    }
    if (Object.keys(stepFiltered).length === 0 && targetStep < 4) {
      resetErrors();
      return true;
    }
    const firstMsg = Object.values(stepFiltered)[0] ?? result.message;
    setErrors(firstMsg, Object.keys(stepFiltered).length ? stepFiltered : flat);
    return false;
  };

  const minInsuranceDate =
    data.purchaseDate && data.purchaseDate > todayIso ? data.purchaseDate : todayIso;

  const input = ([name, labelKey, type = "text"]: [string, string, string?]) => (
    <label key={name} htmlFor={name} className="block text-sm">
      {tWizard(labelKey)}
      {!OPTIONAL_FIELDS.has(name) ? " *" : ""}
      {type === "date" ? (
        <CalendarInput
          id={name}
          required={!OPTIONAL_FIELDS.has(name)}
          max={name === "purchaseDate" ? todayIso : undefined}
          min={
            name === "insuranceValidUntil"
              ? minInsuranceDate
              : name === "mulkiyaExpiryDate"
                ? data.purchaseDate || undefined
                : undefined
          }
          ariaInvalid={Boolean(fieldErrors[name])}
          value={fieldValue(name)}
          onChange={(value) => set(name, value)}
        />
      ) : (
        <input
          id={name}
          name={name}
          type={type === "number" || type === "omr" ? "text" : type}
          inputMode={type === "omr" ? "decimal" : type === "number" ? "numeric" : undefined}
          pattern={
            type === "omr"
              ? "[0-9]+(\\.[0-9]{1,3})?"
              : type === "number"
                ? "[0-9,٠-٩]+"
                : FIELD_PATTERNS[name]
          }
          placeholder={type === "omr" ? "0.000" : undefined}
          maxLength={type === "omr" ? 14 : type === "number" ? 13 : MAX_LENGTHS[name]}
          required={!OPTIONAL_FIELDS.has(name)}
          aria-invalid={Boolean(fieldErrors[name]) || undefined}
          aria-describedby={fieldErrors[name] ? fieldErrorId("veh", name) : undefined}
          value={fieldValue(name)}
          onChange={(e) => set(name, e.target.value)}
          className={cls}
        />
      )}
      <FieldError
        id={fieldErrorId("veh", name)}
        message={fieldErrors[name]}
        className="mt-1 text-xs text-red-300"
      />
    </label>
  );
  const pricing = (period: "DAILY" | "WEEKLY" | "MONTHLY") => (
    <div className="border-s-2 border-[var(--accent)] ps-4">
      <h3>{translateStatus(tStatus, period)}</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {(["listRentBaisa", "minimumRentBaisa", "includedKm", "excessKmChargeBaisa"] as const).map(
          (key) =>
            input([`${period.toLowerCase()}_${key}`, key, key === "includedKm" ? "number" : "omr"]),
        )}
      </div>
    </div>
  );
  const submit = () => {
    const payload = buildPayload();
    const check = validateWithSchema(vehicleSchema, payload, "Invalid values.");
    if (!check.ok) {
      const flat = flattenVehicleFieldErrors(check.fieldErrors);
      const firstField = Object.keys(flat)[0];
      setErrors(check.message, flat);
      if (firstField) setStep(stepForField(firstField));
      return;
    }
    resetErrors();
    start(async () => {
      try {
        const activeId = savedVehicleId;
        const result = activeId
          ? await updateVehicleAction(activeId, payload)
          : await createVehicleAction(payload);
        if (!result.ok || (!activeId && (!("id" in result) || !result.id))) {
          const flat = flattenVehicleFieldErrors(result.fieldErrors);
          setErrors(result.message, flat);
          show(result.message, "error", `veh-err-${Date.now()}`);
          const firstField = Object.keys(flat)[0];
          if (firstField) setStep(stepForField(firstField));
          return;
        }
        const resolvedId =
          activeId ?? ("id" in result && typeof result.id === "string" ? result.id : undefined);
        if (resolvedId && !savedVehicleId) setSavedVehicleId(resolvedId);
        if (vehiclePhoto && resolvedId) {
          const formData = new FormData();
          formData.set("file", vehiclePhoto.file);
          formData.set("width", String(vehiclePhoto.width));
          formData.set("height", String(vehiclePhoto.height));
          const uploadResult = await uploadVehicleImageAction(resolvedId, formData);
          if (!uploadResult.ok) {
            setErrors(uploadResult.message);
            show(uploadResult.message, "error", `veh-img-err-${Date.now()}`);
            return;
          }
        }
        if (onSuccess) onSuccess(result.message);
        else {
          queueFlashToast(result.message, "success");
          window.location.assign(`/${locale}/fleet`);
        }
      } catch {
        setErrors("Invalid values.");
      }
    });
  };
  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step < 4) {
      if (validateStep(step)) setStep(step + 1);
    } else {
      submit();
    }
  };
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  return (
    <div className="mx-auto min-w-0 max-w-4xl">
      <p className="text-sm text-[var(--accent)]">
        {vehicleId ? tWizard("eyebrowEdit") : tWizard("eyebrowCreate")}
      </p>
      <h1 className="mt-2 text-3xl font-semibold">
        {vehicleId ? tWizard("editTitle") : tWizard("newTitle")}
      </h1>
      <div className="mt-6 flex max-w-full gap-2 overflow-x-auto pb-1 text-xs [scrollbar-width:thin] sm:mt-7 sm:grid sm:grid-cols-4 sm:overflow-visible">
        {(["step1", "step2", "step3", "step4"] as const).map((stepKey, i) => (
          <div
            key={stepKey}
            className={`min-w-[7rem] sm:min-w-0 ${
              step === i + 1
                ? "border-b-2 border-[var(--accent)] pb-2"
                : "border-b border-[var(--edge)] pb-2 text-[var(--muted)]"
            }`}
          >
            {tWizard(stepKey)}
          </div>
        ))}
      </div>
      <form
        noValidate
        onSubmit={handleFormSubmit}
        className="mt-6 min-w-0 overflow-visible rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 sm:mt-7 sm:p-5"
      >
        {step === 1 && (
          <div className="space-y-4">
            <DocumentPicker
              label={tWizard("vehiclePhoto")}
              existing={existingImage ?? undefined}
              existingUrl={existingImage ? `/api/vehicle-images/${existingImage.id}` : undefined}
              hint={tWizard("vehiclePhotoHint")}
              onStatusChange={({ compressing }) => setPhotoBusy(compressing)}
              onChange={(file, width, height) =>
                setVehiclePhoto(file ? { file, width, height } : null)
              }
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <SearchableCombobox
                  label={tWizard("brand")}
                  required
                  ariaInvalid={Boolean(fieldErrors.brandId)}
                  value={data.brandId ?? ""}
                  options={brands}
                  onChange={(id) => {
                    set("brandId", id);
                    set("modelId", "");
                  }}
                />
                <FieldError
                  id={fieldErrorId("veh", "brandId")}
                  message={fieldErrors.brandId}
                  className="mt-1 text-xs text-red-300"
                />
              </div>
              <div>
                <SearchableCombobox
                  label={tWizard("model")}
                  required
                  ariaInvalid={Boolean(fieldErrors.modelId)}
                  value={data.modelId ?? ""}
                  options={visible}
                  disabled={!data.brandId}
                  onChange={(id) => set("modelId", id)}
                />
                <FieldError
                  id={fieldErrorId("veh", "modelId")}
                  message={fieldErrors.modelId}
                  className="mt-1 text-xs text-red-300"
                />
              </div>
              <div>
                <SearchableCombobox
                  label={tWizard("fuel")}
                  required
                  allowClear={false}
                  ariaInvalid={Boolean(fieldErrors.fuelType)}
                  value={data.fuelType}
                  options={fuelOptions}
                  onChange={(id) => set("fuelType", id)}
                />
                <FieldError
                  id={fieldErrorId("veh", "fuelType")}
                  message={fieldErrors.fuelType}
                  className="mt-1 text-xs text-red-300"
                />
              </div>
              <div>
                <SearchableCombobox
                  label={tWizard("gearbox")}
                  required
                  allowClear={false}
                  ariaInvalid={Boolean(fieldErrors.gearbox)}
                  value={data.gearbox}
                  options={gearboxOptions}
                  onChange={(id) => set("gearbox", id)}
                />
                <FieldError
                  id={fieldErrorId("veh", "gearbox")}
                  message={fieldErrors.gearbox}
                  className="mt-1 text-xs text-red-300"
                />
              </div>
              {fields[1].map(input)}
            </div>
          </div>
        )}
        {step === 2 && <div className="grid gap-4 sm:grid-cols-2">{fields[2].map(input)}</div>}
        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {fields[3].map(input)}
            <div>
              <SearchableCombobox
                label={tWizard("assignedBranch")}
                required
                ariaInvalid={Boolean(fieldErrors.branchId)}
                value={data.branchId ?? ""}
                options={branches.map((branch) => ({
                  id: branch.id,
                  name: `${branch.name} · ${branch.code}`,
                }))}
                onChange={(id) => set("branchId", id)}
              />
              <FieldError
                id={fieldErrorId("veh", "branchId")}
                message={fieldErrors.branchId}
                className="mt-1 text-xs text-red-300"
              />
            </div>
          </div>
        )}
        {step === 4 && (
          <div className="space-y-6">
            {pricing("DAILY")}
            {pricing("WEEKLY")}
            {pricing("MONTHLY")}
            {input(["lateFeeBaisa", "lateFeeBaisa", "omr"])}
            {input(["lateGraceMinutes", "lateGraceMinutes", "number"])}
            {input(["lateWindowHours", "lateWindowHours", "number"])}
            {input(["overdueFineBaisa", "overdueFineBaisa", "omr"])}
            {input(["overrideReason", "overrideReason"])}
          </div>
        )}
        <div className="mt-8 flex flex-col-reverse gap-3 min-[360px]:flex-row min-[360px]:justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => {
              resetErrors();
              setStep(step - 1);
            }}
            className="min-h-11 w-full rounded-lg border border-[var(--edge)] px-4 min-[360px]:w-auto"
          >
            {tCommon("back")}
          </button>
          {step < 4 ? (
            <button
              key="wizard-continue"
              type="submit"
              disabled={photoBusy}
              className="min-h-11 w-full rounded-lg bg-[var(--accent)] px-4 font-semibold text-black disabled:opacity-60 min-[360px]:w-auto"
            >
              {tCommon("continue")}
            </button>
          ) : (
            <button
              key="wizard-submit"
              type="submit"
              disabled={pending || photoBusy}
              aria-busy={pending || undefined}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60 min-[360px]:w-auto"
            >
              {pending && <ButtonSpinner />}
              <span>
                {pending
                  ? savedVehicleId
                    ? tCommon("updating")
                    : tCommon("saving")
                  : savedVehicleId
                    ? tWizard("updateVehicle")
                    : tWizard("createVehicle")}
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

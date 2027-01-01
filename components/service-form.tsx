"use client";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { serviceAction } from "@/app/[locale]/(protected)/service/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import { serviceCreateSchema, serviceUpdateSchema } from "@/features/maintenance/schemas";
import { formDataToObject, INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateFieldLabel, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { omanTodayIso } from "@/lib/validation-primitives";
import { SearchableCombobox } from "./searchable-combobox";

type ServiceVehicle = {
  id: string;
  name: string;
  brand: string;
  registration: string;
  branch: string;
  km: number;
  staff: { id: string; name: string }[];
  bookings: { id: string; name: string; customer: string; out: string }[];
};

export function ServiceForm({
  vehicles,
  actorId,
  now,
  initialServiceBy = "COMPANY",
  initialVehicleId = "",
  drawerMode = false,
  onCancel,
}: {
  vehicles: ServiceVehicle[];
  actorId: string;
  now: string;
  initialServiceBy?: "COMPANY" | "CUSTOMER";
  initialVehicleId?: string;
  drawerMode?: boolean;
  onCancel?: () => void;
}) {
  const tRoot = useTranslations();
  const tService = useTranslations("service");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tFields = useTranslations("fieldLabels");
  const [state, action, pending] = useActionState(serviceAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const initialVehicle = vehicles.find((item) => item.id === initialVehicleId);
  const [vehicleId, setVehicleId] = useState(initialVehicle?.id ?? "");
  const [rentalId, setRentalId] = useState(
    initialServiceBy === "CUSTOMER" ? (initialVehicle?.bookings[0]?.id ?? "") : "",
  );
  const [status, setStatus] = useState("COMPLETED");
  const [serviceBy, setServiceBy] = useState<string>(initialServiceBy);
  const [type, setType] = useState("ENGINE");
  const [staffId, setStaffId] = useState(
    initialVehicle
      ? initialVehicle.staff.some((s) => s.id === actorId)
        ? actorId
        : (initialVehicle.staff[0]?.id ?? "")
      : "",
  );
  const [kmReading, setKmReading] = useState(initialVehicle ? String(initialVehicle.km) : "");
  const [serviceOdometerKm, setServiceOdometerKm] = useState(
    initialVehicle ? String(initialVehicle.km) : "",
  );
  const [outAt, setOutAt] = useState(now);
  const [completedAt, setCompletedAt] = useState(now);
  const [dueDate, setDueDate] = useState("");
  const [dueOdometerKm, setDueOdometerKm] = useState("");
  const [cost, setCost] = useState("0");
  const [paymentMode, setPaymentMode] = useState<"CASH" | "CARD" | "BANK_TRANSFER">("CASH");
  const [remarks, setRemarks] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const lastSuccessRef = useRef("");
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation(state.fieldErrors, state.error);

  useEffect(() => {
    if (state.status === "success" && state.message && state.message !== lastSuccessRef.current) {
      lastSuccessRef.current = state.message;
      setRequestId(crypto.randomUUID());
      setRemarks("");
      setDueDate("");
      setDueOdometerKm("");
      setCost("0");
      resetErrors();
    }
  }, [resetErrors, state.message, state.status]);

  const v = vehicles.find((v) => v.id === vehicleId);
  const r = v?.bookings.find((r) => r.id === rentalId);
  const todayIso = omanTodayIso();

  const validateCreate = (event: React.FormEvent<HTMLFormElement>) => {
    const raw = formDataToObject(new FormData(event.currentTarget));
    const check = validate(
      serviceCreateSchema,
      raw,
      "Check the service details and try again.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
      return;
    }
    if (!v) {
      event.preventDefault();
      setErrors("Select a vehicle.", { vehicleId: "Select a vehicle." });
      return;
    }
    const nowDate = new Date();
    if (check.data.outAt > nowDate) {
      event.preventDefault();
      const msg = "Service out time cannot be in the future. Use Due Date to schedule future work.";
      setErrors(msg, { outAt: msg });
      return;
    }
    if (check.data.kmReading < v.km) {
      event.preventDefault();
      const msg = "KM reading cannot move the vehicle odometer backwards.";
      setErrors(msg, { kmReading: msg });
      return;
    }
    if (check.data.status === "COMPLETED") {
      if (
        check.data.serviceOdometerKm !== undefined &&
        check.data.serviceOdometerKm < check.data.kmReading
      ) {
        event.preventDefault();
        const msg = "Service odometer readings cannot move backwards.";
        setErrors(msg, { serviceOdometerKm: msg });
        return;
      }
      if (
        check.data.completedAt &&
        (check.data.completedAt < check.data.outAt || check.data.completedAt > nowDate)
      ) {
        event.preventDefault();
        const msg = "Completion must be between the service out time and now in Oman time.";
        setErrors(msg, { completedAt: msg });
        return;
      }
    }
    if (check.data.status === "SCHEDULED") {
      if (check.data.dueDate && check.data.dueDate < todayIso) {
        event.preventDefault();
        const msg = "Scheduled due date cannot be in the past.";
        setErrors(msg, { dueDate: msg });
        return;
      }
      if (
        check.data.dueOdometerKm !== undefined &&
        check.data.dueOdometerKm < Math.max(v.km, check.data.kmReading)
      ) {
        event.preventDefault();
        const msg = "Scheduled due KM cannot be below the current odometer reading.";
        setErrors(msg, { dueOdometerKm: msg });
      }
    }
  };

  const visibleFields = [
    "vehicleId",
    "outAt",
    "cost",
    "remarks",
    ...(v ? ["rentalId", "staffId", "kmReading"] : []),
    ...(v && status === "COMPLETED" ? ["serviceOdometerKm"] : []),
    ...(status === "COMPLETED" ? ["completedAt"] : []),
    ...(status === "SCHEDULED" ? ["dueDate", "dueOdometerKm"] : []),
  ];
  const visibleErrorMessages = visibleFields
    .map((field) => fieldErrors[field])
    .filter((msg): msg is string => Boolean(msg));
  const showSummaryError = Boolean(formError && !visibleErrorMessages.includes(formError));

  return (
    <form
      noValidate
      action={action}
      onSubmit={validateCreate}
      className={
        drawerMode ? "grid gap-4" : "grid gap-4 rounded-xl border border-[var(--edge)] p-4"
      }
    >
      {!drawerMode && <h2 className="text-xl font-semibold">{tService("newService")}</h2>}
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="operation" value="create" />
      <div>
        <SearchableCombobox
          label={tService("vehiclePickerLabel")}
          required
          options={vehicles}
          value={vehicleId}
          ariaInvalid={Boolean(fieldErrors.vehicleId)}
          ariaDescribedBy={fieldErrors.vehicleId ? fieldErrorId("svc", "vehicleId") : undefined}
          onChange={(id) => {
            setVehicleId(id);
            clearField("vehicleId");
            clearField("rentalId");
            clearField("staffId");
            clearField("kmReading");
            clearField("serviceOdometerKm");
            clearField("dueOdometerKm");
            const nextVehicle = vehicles.find((item) => item.id === id);
            setRentalId(serviceBy === "CUSTOMER" ? (nextVehicle?.bookings[0]?.id ?? "") : "");
            if (nextVehicle) {
              setStaffId(
                nextVehicle.staff.some((s) => s.id === actorId)
                  ? actorId
                  : (nextVehicle.staff[0]?.id ?? ""),
              );
              setKmReading(String(nextVehicle.km));
              setServiceOdometerKm(String(nextVehicle.km));
            } else {
              setStaffId("");
              setKmReading("");
              setServiceOdometerKm("");
            }
          }}
        />
        <FieldError id={fieldErrorId("svc", "vehicleId")} message={fieldErrors.vehicleId} />
      </div>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      {v && (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {Object.entries({
              "Vehicle Name": v.name,
              Brand: v.brand,
              "Registration Number": v.registration,
              Branch: v.branch,
              "KM Reading": v.km,
            }).map(([k, value]) => (
              <div key={k}>
                <dt className="text-sm text-[var(--muted)]">{translateFieldLabel(tFields, k)}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <label>
            {tService("customerBookingLabel")}
            {serviceBy === "CUSTOMER" ? " *" : ""}
            <select
              name="rentalId"
              value={rentalId}
              required={serviceBy === "CUSTOMER"}
              onChange={(e) => {
                setRentalId(e.target.value);
                clearField("rentalId");
              }}
              aria-invalid={Boolean(fieldErrors.rentalId)}
              aria-describedby={fieldErrors.rentalId ? fieldErrorId("svc", "rentalId") : undefined}
              className="input mt-1"
            >
              <option value="">{tService("companyVehicleNoCustomer")}</option>
              {v.bookings.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <FieldError id={fieldErrorId("svc", "rentalId")} message={fieldErrors.rentalId} />
          </label>
          {r && (
            <p>
              {tService("rentalOutSummary", {
                customer: r.customer,
                date: r.out.slice(0, 10),
                time: r.out.slice(11),
              })}
            </p>
          )}
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          {tService("serviceBy")}
          <select
            name="serviceBy"
            className="input mt-1"
            value={serviceBy}
            onChange={(e) => {
              const nextServiceBy = e.target.value;
              setServiceBy(nextServiceBy);
              clearField("serviceBy");
              clearField("rentalId");
              clearField("status");
              clearField("cost");
              clearField("serviceOdometerKm");
              clearField("completedAt");
              clearField("dueDate");
              clearField("dueOdometerKm");
              if (nextServiceBy === "CUSTOMER") {
                setStatus("COMPLETED");
                setDueDate("");
                setDueOdometerKm("");
                if (!rentalId && v?.bookings[0]) setRentalId(v.bookings[0].id);
              } else {
                setRentalId("");
              }
            }}
          >
            <option value="COMPANY">{tService("companyService")}</option>
            <option value="CUSTOMER">{tService("customerService")}</option>
          </select>
        </label>
        <label>
          {tCommon("status")}
          <select
            name="status"
            className="input mt-1"
            value={status}
            onChange={(e) => {
              const next = e.target.value;
              setStatus(next);
              clearField("status");
              clearField("cost");
              clearField("serviceOdometerKm");
              clearField("completedAt");
              clearField("dueDate");
              clearField("dueOdometerKm");
              clearField("rentalId");
              if (next !== "COMPLETED") setCost("0");
              if (next !== "SCHEDULED") {
                setDueDate("");
                setDueOdometerKm("");
              }
            }}
          >
            <option value="COMPLETED">{tStatus("COMPLETED")}</option>
            {serviceBy === "COMPANY" && (
              <>
                <option value="SCHEDULED">{tStatus("SCHEDULED")}</option>
                <option value="IN_PROGRESS">{tStatus("IN_PROGRESS")}</option>
              </>
            )}
          </select>
        </label>
        <label>
          {tService("serviceType")}
          <select
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="input mt-1"
          >
            <option value="ENGINE">{tStatus("ENGINE")}</option>
            <option value="GEAR_OIL">{tStatus("GEAR_OIL")}</option>
            <option value="OTHER">{tStatus("OTHER")}</option>
          </select>
        </label>
        {v && (
          <>
            <label>
              {tService("staff")} *
              <select
                name="staffId"
                value={staffId}
                onChange={(e) => {
                  setStaffId(e.target.value);
                  clearField("staffId");
                }}
                aria-invalid={Boolean(fieldErrors.staffId)}
                className="input mt-1"
                required
              >
                {v.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <FieldError id={fieldErrorId("svc", "staffId")} message={fieldErrors.staffId} />
            </label>
            <label>
              {tService("kmReading")} *
              <input
                name="kmReading"
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={10}
                className="input mt-1"
                value={kmReading}
                onChange={(e) => {
                  setKmReading(e.target.value);
                  clearField("kmReading");
                }}
                aria-invalid={Boolean(fieldErrors.kmReading)}
                aria-describedby={
                  fieldErrors.kmReading ? fieldErrorId("svc", "kmReading") : undefined
                }
                required
              />
              <FieldError id={fieldErrorId("svc", "kmReading")} message={fieldErrors.kmReading} />
            </label>
            {status === "COMPLETED" && (
              <label>
                {tService("serviceKmReading")} *
                <input
                  name="serviceOdometerKm"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={10}
                  className="input mt-1"
                  value={serviceOdometerKm}
                  onChange={(e) => {
                    setServiceOdometerKm(e.target.value);
                    clearField("serviceOdometerKm");
                  }}
                  aria-invalid={Boolean(fieldErrors.serviceOdometerKm)}
                  aria-describedby={
                    fieldErrors.serviceOdometerKm
                      ? fieldErrorId("svc", "serviceOdometerKm")
                      : undefined
                  }
                  required
                />
                <FieldError
                  id={fieldErrorId("svc", "serviceOdometerKm")}
                  message={fieldErrors.serviceOdometerKm}
                />
              </label>
            )}
          </>
        )}
        <label>
          {tService("serviceOutDateTime")} *
          <input
            name="outAt"
            type="datetime-local"
            value={outAt}
            onChange={(e) => {
              setOutAt(e.target.value);
              clearField("outAt");
            }}
            max={now}
            required
            aria-invalid={Boolean(fieldErrors.outAt)}
            aria-describedby={fieldErrors.outAt ? fieldErrorId("svc", "outAt") : undefined}
            className="input mt-1"
          />
          <FieldError id={fieldErrorId("svc", "outAt")} message={fieldErrors.outAt} />
        </label>
        {status === "COMPLETED" && (
          <label>
            {tService("completedDateTime")} *
            <input
              name="completedAt"
              type="datetime-local"
              value={completedAt}
              onChange={(e) => {
                setCompletedAt(e.target.value);
                clearField("completedAt");
              }}
              max={now}
              required
              aria-invalid={Boolean(fieldErrors.completedAt)}
              aria-describedby={
                fieldErrors.completedAt ? fieldErrorId("svc", "completedAt") : undefined
              }
              className="input mt-1"
            />
            <FieldError id={fieldErrorId("svc", "completedAt")} message={fieldErrors.completedAt} />
          </label>
        )}
        {status === "SCHEDULED" && (
          <>
            <label>
              {tService("dueDate")}
              <input
                name="dueDate"
                type="date"
                min={todayIso}
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  clearField("dueDate");
                }}
                aria-invalid={Boolean(fieldErrors.dueDate)}
                aria-describedby={fieldErrors.dueDate ? fieldErrorId("svc", "dueDate") : undefined}
                className="input mt-1"
              />
              <FieldError id={fieldErrorId("svc", "dueDate")} message={fieldErrors.dueDate} />
            </label>
            <label>
              {tService("dueKm")}
              <input
                name="dueOdometerKm"
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={10}
                value={dueOdometerKm}
                onChange={(e) => {
                  setDueOdometerKm(e.target.value);
                  clearField("dueOdometerKm");
                }}
                aria-invalid={Boolean(fieldErrors.dueOdometerKm)}
                aria-describedby={
                  fieldErrors.dueOdometerKm ? fieldErrorId("svc", "dueOdometerKm") : undefined
                }
                className="input mt-1"
              />
              <FieldError
                id={fieldErrorId("svc", "dueOdometerKm")}
                message={fieldErrors.dueOdometerKm}
              />
            </label>
          </>
        )}
        <label>
          {tService("expenseAmount")} *
          <input
            name="cost"
            inputMode="decimal"
            pattern="^\d+(\.\d{1,3})?$"
            maxLength={14}
            className="input mt-1"
            value={status === "COMPLETED" ? cost : "0"}
            onChange={(e) => {
              setCost(e.target.value);
              clearField("cost");
            }}
            aria-invalid={Boolean(fieldErrors.cost)}
            aria-describedby={fieldErrors.cost ? fieldErrorId("svc", "cost") : undefined}
            required
            readOnly={status !== "COMPLETED"}
          />
          <FieldError id={fieldErrorId("svc", "cost")} message={fieldErrors.cost} />
        </label>
        <label>
          {tCommon("paymentMode")}
          <select
            name="paymentMode"
            value={paymentMode}
            onChange={(e) => {
              setPaymentMode(e.target.value as "CASH" | "CARD" | "BANK_TRANSFER");
              clearField("paymentMode");
            }}
            className="input mt-1"
          >
            <option value="CASH">{tStatus("CASH")}</option>
            <option value="CARD">{tStatus("CARD")}</option>
            <option value="BANK_TRANSFER">{tStatus("BANK_TRANSFER")}</option>
          </select>
        </label>
      </div>
      <label>
        {tCommon("remarks")} *
        <textarea
          name="remarks"
          required
          maxLength={2000}
          value={remarks}
          onChange={(e) => {
            setRemarks(e.target.value);
            clearField("remarks");
          }}
          aria-invalid={Boolean(fieldErrors.remarks)}
          aria-describedby={fieldErrors.remarks ? fieldErrorId("svc", "remarks") : undefined}
          className="input mt-1"
        />
        <FieldError id={fieldErrorId("svc", "remarks")} message={fieldErrors.remarks} />
      </label>
      {showSummaryError && (
        <p role="alert" className="text-red-400">
          {translateValidation(tRoot, formError)}
        </p>
      )}
      {!formError && state.message && (
        <p role="status">{translateValidation(tRoot, state.message)}</p>
      )}
      <div className={drawerMode ? "flex items-center justify-end gap-2 pt-2" : "flex"}>
        {drawerMode && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-sm"
          >
            {tCommon("cancel")}
          </button>
        )}
        <button
          type="submit"
          data-keep-light-text
          className={
            drawerMode
              ? "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
              : "btn inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
          }
          aria-busy={pending || undefined}
          disabled={pending || !v}
        >
          {pending && <ButtonSpinner />}
          <span>{pending ? tCommon("saving") : tService("saveService")}</span>
        </button>
      </div>
    </form>
  );
}

export function ServiceStatusForm({
  serviceId,
  currentKm,
  outAtIso,
  now,
  status,
}: {
  serviceId: string;
  currentKm: number;
  outAtIso: string;
  now: string;
  status: string;
}) {
  const tRoot = useTranslations();
  const tService = useTranslations("service");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const [state, action, pending] = useActionState(serviceAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [nextStatus, setNextStatus] = useState("COMPLETED");
  const [serviceOdometerKm, setServiceOdometerKm] = useState(String(currentKm));
  const [completedAt, setCompletedAt] = useState(now);
  const [cost, setCost] = useState("0");
  const [paymentMode, setPaymentMode] = useState<"CASH" | "CARD" | "BANK_TRANSFER">("CASH");
  const [remarks, setRemarks] = useState("");
  const { fieldErrors, formError, clearField, setErrors, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );
  const isCompleting = nextStatus === "COMPLETED";

  const validateUpdate = (event: React.FormEvent<HTMLFormElement>) => {
    const raw = formDataToObject(new FormData(event.currentTarget));
    const check = validate(
      serviceUpdateSchema,
      raw,
      "Check the service update fields and try again.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
      return;
    }
    if (isCompleting) {
      if (check.data.serviceOdometerKm !== undefined && check.data.serviceOdometerKm < currentKm) {
        event.preventDefault();
        const msg = "Service KM cannot move the vehicle odometer backwards.";
        setErrors(msg, { serviceOdometerKm: msg });
        return;
      }
      const outAtTime = new Date(outAtIso).getTime();
      if (
        check.data.completedAt &&
        (check.data.completedAt.getTime() < outAtTime || check.data.completedAt > new Date())
      ) {
        event.preventDefault();
        const msg = "Completion must be between the service out time and now in Oman time.";
        setErrors(msg, { completedAt: msg });
      }
    }
  };

  const visibleFields = [
    "remarks",
    ...(isCompleting ? ["serviceOdometerKm", "completedAt", "cost", "paymentMode"] : []),
  ];
  const visibleErrorMessages = visibleFields
    .map((field) => fieldErrors[field])
    .filter((msg): msg is string => Boolean(msg));
  const showSummaryError = Boolean(formError && !visibleErrorMessages.includes(formError));

  return (
    <form
      noValidate
      action={action}
      onSubmit={validateUpdate}
      className="mt-3 grid gap-3 rounded-lg border border-[var(--edge)] p-3"
    >
      <input type="hidden" name="operation" value="update" />
      <input type="hidden" name="serviceId" value={serviceId} />
      <label>
        {tService("nextStatus")}
        <select
          name="status"
          value={nextStatus}
          onChange={(e) => {
            setNextStatus(e.target.value);
            clearField("status");
            clearField("serviceOdometerKm");
            clearField("completedAt");
            clearField("cost");
            clearField("paymentMode");
          }}
          className="input mt-1"
        >
          <option value="COMPLETED">{tService("completeService")}</option>
          {status === "SCHEDULED" && (
            <option value="IN_PROGRESS">{tService("startService")}</option>
          )}
          <option value="CANCELLED">{tService("cancelService")}</option>
        </select>
      </label>
      {isCompleting && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            {tService("serviceKmReading")} *
            <input
              name="serviceOdometerKm"
              inputMode="numeric"
              pattern="[0-9]+"
              maxLength={10}
              value={serviceOdometerKm}
              onChange={(e) => {
                setServiceOdometerKm(e.target.value);
                clearField("serviceOdometerKm");
              }}
              aria-invalid={Boolean(fieldErrors.serviceOdometerKm)}
              aria-describedby={
                fieldErrors.serviceOdometerKm
                  ? fieldErrorId(`svcu-${serviceId}`, "serviceOdometerKm")
                  : undefined
              }
              required
              className="input mt-1"
            />
            <FieldError
              id={fieldErrorId(`svcu-${serviceId}`, "serviceOdometerKm")}
              message={fieldErrors.serviceOdometerKm}
            />
          </label>
          <label>
            {tService("completedDateTime")} *
            <input
              name="completedAt"
              type="datetime-local"
              value={completedAt}
              onChange={(e) => {
                setCompletedAt(e.target.value);
                clearField("completedAt");
              }}
              max={now}
              required
              aria-invalid={Boolean(fieldErrors.completedAt)}
              aria-describedby={
                fieldErrors.completedAt
                  ? fieldErrorId(`svcu-${serviceId}`, "completedAt")
                  : undefined
              }
              className="input mt-1"
            />
            <FieldError
              id={fieldErrorId(`svcu-${serviceId}`, "completedAt")}
              message={fieldErrors.completedAt}
            />
          </label>
          <label>
            {tService("expenseAmount")} *
            <input
              name="cost"
              inputMode="decimal"
              pattern="^\d+(\.\d{1,3})?$"
              maxLength={14}
              value={cost}
              onChange={(e) => {
                setCost(e.target.value);
                clearField("cost");
              }}
              aria-invalid={Boolean(fieldErrors.cost)}
              aria-describedby={
                fieldErrors.cost ? fieldErrorId(`svcu-${serviceId}`, "cost") : undefined
              }
              required
              className="input mt-1"
            />
            <FieldError id={fieldErrorId(`svcu-${serviceId}`, "cost")} message={fieldErrors.cost} />
          </label>
          <label>
            {tCommon("paymentMode")} *
            <select
              name="paymentMode"
              value={paymentMode}
              onChange={(e) => {
                setPaymentMode(e.target.value as "CASH" | "CARD" | "BANK_TRANSFER");
                clearField("paymentMode");
              }}
              aria-invalid={Boolean(fieldErrors.paymentMode)}
              className="input mt-1"
            >
              <option value="CASH">{tStatus("CASH")}</option>
              <option value="CARD">{tStatus("CARD")}</option>
              <option value="BANK_TRANSFER">{tStatus("BANK_TRANSFER")}</option>
            </select>
            <FieldError
              id={fieldErrorId(`svcu-${serviceId}`, "paymentMode")}
              message={fieldErrors.paymentMode}
            />
          </label>
        </div>
      )}
      <label>
        {tService("remarksReason")} *
        <textarea
          name="remarks"
          required
          className="input mt-1"
          maxLength={2000}
          value={remarks}
          onChange={(e) => {
            setRemarks(e.target.value);
            clearField("remarks");
          }}
          aria-invalid={Boolean(fieldErrors.remarks)}
          aria-describedby={
            fieldErrors.remarks ? fieldErrorId(`svcu-${serviceId}`, "remarks") : undefined
          }
        />
        <FieldError
          id={fieldErrorId(`svcu-${serviceId}`, "remarks")}
          message={fieldErrors.remarks}
        />
      </label>
      {showSummaryError && (
        <p role="alert" className="text-red-400">
          {translateValidation(tRoot, formError)}
        </p>
      )}
      {!formError && state.message && (
        <p role="status">{translateValidation(tRoot, state.message)}</p>
      )}
      <button
        type="submit"
        className="btn inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
        aria-busy={pending || undefined}
        disabled={pending || !!state.message}
      >
        {pending && <ButtonSpinner />}
        <span>{pending ? tCommon("saving") : tService("updateService")}</span>
      </button>
    </form>
  );
}

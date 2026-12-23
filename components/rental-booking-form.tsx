"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useState } from "react";
import { createReservationAction } from "@/app/[locale]/(protected)/rentals/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import { parseOMR } from "@/features/finance/calculations";
import { omrInput } from "@/features/invoices/calculations";
import {
  calculateDurationFromReturn,
  calculateExpectedReturn,
  calculateIncludedKm,
  formatOmanDateTime,
  parseOmanDateTime,
  periodsOverlap,
} from "@/features/rentals/booking-calculations";
import { formatOMR } from "@/features/rentals/calculations";
import { reservationSchema } from "@/features/rentals/schemas";
import { formDataToObject, INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateStatus, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import {
  MAX_MONEY_BAISA,
  MAX_ODOMETER_KM,
  parseStrictIntegerValue,
} from "@/lib/validation-primitives";
import { OmanDateTimePicker } from "./oman-datetime-picker";

type Vehicle = {
  id: string;
  number: string;
  registration: string;
  brand: string;
  model: string;
  branchId: string;
  branchName: string;
  currentOdometerKm: number;
  nextEngineServiceKm: number | null;
  nextGearOilKm: number | null;
  insuranceExpiry: string | null;
};
type Price = {
  vehicleId: string;
  period: "DAILY" | "WEEKLY" | "MONTHLY";
  listRentBaisa: number;
  minimumRentBaisa: number;
  includedKm: number;
  excessKmChargeBaisa: number;
  lateFeeBaisa: number;
};
type Customer = {
  id: string;
  name: string;
  mobile: string;
  address: string;
  civilIdNumber: string | null;
  civilIdExpiry: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  drivingLicenceNumber: string;
  drivingLicenceExpiry: string;
  visaNumber: string | null;
  visaExpiry: string | null;
  sponsorDetails: string | null;
  blacklistReason?: string | null;
};
type Branch = { id: string; name: string; code: string };

export function RentalBookingForm({
  locale = "en",
  vehicles,
  prices,
  customers,
  branches,
  defaultBranch,
  initialVehicleId = "",
  initialCustomerId = "",
  canOverridePrice,
  userName,
  reservations,
}: {
  locale?: string;
  vehicles: Vehicle[];
  prices: Price[];
  customers: Customer[];
  branches: Branch[];
  defaultBranch: string;
  initialVehicleId?: string;
  initialCustomerId?: string;
  canOverridePrice: boolean;
  userName: string;
  reservations: { vehicleId: string; startsAt: string; expectedReturnAt: string; status: string }[];
}) {
  const t = useTranslations();
  const tRentals = useTranslations("rentals");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tCust = useTranslations("customers");
  const tFleet = useTranslations("fleet");
  const [vehicleId, setVehicleId] = useState(
    vehicles.some((v) => v.id === initialVehicleId) ? initialVehicleId : "",
  );
  const [selectedBranches, setSelectedBranches] = useState<Record<string, string>>({
    branchId: defaultBranch,
    pickupBranchId: defaultBranch,
    returnBranchId: defaultBranch,
  });
  const [customerId, setCustomerId] = useState(
    customers.some((c) => c.id === initialCustomerId) ? initialCustomerId : "",
  );
  const [period, setPeriod] = useState<Price["period"]>("DAILY");
  const [rate, setRate] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [duration, setDuration] = useState("1");
  const [freeKm, setFreeKm] = useState("0");
  const [startingKm, setStartingKm] = useState("0");
  const [openKm, setOpenKm] = useState(false);
  const [deposit, setDeposit] = useState("0");
  const [downPayment, setDownPayment] = useState("0");
  const [paymentMode, setPaymentMode] = useState<"CASH" | "CARD" | "BANK_TRANSFER">("CASH");
  const [notes, setNotes] = useState("");
  const [minStartsAt, setMinStartsAt] = useState<string | undefined>(undefined);
  const [state, action, pending] = useActionState(createReservationAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const { fieldErrors, formError, clearField, setErrors, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );
  useEffect(() => {
    setMinStartsAt(formatOmanDateTime(new Date(Date.now() - 15 * 60_000)));
  }, []);
  const parsedDuration = parseStrictIntegerValue(duration, 1, 365);
  let expectedReturn = "";
  if (parsedDuration !== null) {
    try {
      expectedReturn = formatOmanDateTime(
        calculateExpectedReturn(parseOmanDateTime(startsAt), period, parsedDuration),
      );
    } catch {
      /* Incomplete input */
    }
  }
  const availableVehicles = vehicles.filter(
    (vehicle) =>
      !reservations.some((reservation) => {
        if (reservation.vehicleId !== vehicle.id) return false;
        if (reservation.status === "ACTIVE") return true;
        if (!expectedReturn) return false;
        return periodsOverlap(
          parseOmanDateTime(startsAt),
          parseOmanDateTime(expectedReturn),
          new Date(reservation.startsAt),
          new Date(reservation.expectedReturnAt),
        );
      }),
  );
  const parseOmrSafe = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const baisa = parseOMR(trimmed);
      return baisa <= MAX_MONEY_BAISA ? baisa : null;
    } catch {
      return null;
    }
  };
  const selectedAvailable = availableVehicles.some((vehicle) => vehicle.id === vehicleId);
  const parsedRate = parseOmrSafe(rate);
  const parsedDeposit = parseOmrSafe(deposit);
  const parsedDownPayment = parseOmrSafe(downPayment);
  const parsedStartingKm = parseStrictIntegerValue(startingKm, 0, MAX_ODOMETER_KM);
  const parsedFreeKm = parseStrictIntegerValue(freeKm, 0, MAX_ODOMETER_KM);
  const total = parsedRate !== null && parsedDuration !== null ? parsedRate * parsedDuration : NaN;
  const maximumPayment =
    Number.isFinite(total) && parsedDeposit !== null ? total + parsedDeposit : NaN;
  const price = useMemo(
    () => prices.find((item) => item.vehicleId === vehicleId && item.period === period),
    [prices, vehicleId, period],
  );
  const customer = customers.find((item) => item.id === customerId);
  useEffect(() => setRate(omrInput(price?.listRentBaisa ?? 0)), [price]);
  const vehicle = vehicles.find((item) => item.id === vehicleId);
  useEffect(() => {
    setStartingKm(String(vehicle?.currentOdometerKm ?? 0));
    if (vehicle)
      setSelectedBranches({
        branchId: vehicle.branchId,
        pickupBranchId: vehicle.branchId,
        returnBranchId: vehicle.branchId,
      });
  }, [vehicle]);
  const addCustomerHref = `/${locale}/customers/new?returnTo=${encodeURIComponent(
    `/${locale}/rentals${vehicleId ? `?vehicleId=${vehicleId}` : ""}`,
  )}`;
  const handleExpectedReturnChange = (value: string) => {
    clearField("startsAt");
    clearField("rentDuration");
    try {
      const pickedReturn = parseOmanDateTime(value);
      if (startsAt) {
        const parsedStart = parseOmanDateTime(startsAt);
        if (pickedReturn > parsedStart) {
          setDuration(String(calculateDurationFromReturn(parsedStart, pickedReturn, period)));
        }
      } else {
        const stepDays = period === "WEEKLY" ? 7 : period === "MONTHLY" ? 30 : 1;
        const defaultStart = new Date(pickedReturn.getTime() - stepDays * 86_400_000);
        setStartsAt(formatOmanDateTime(defaultStart));
        setDuration("1");
      }
    } catch {
      /* Wait for complete datetime-local value */
    }
  };
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (customer?.blacklistReason) {
      event.preventDefault();
      return;
    }
    const raw = formDataToObject(new FormData(event.currentTarget));
    const check = validate(
      reservationSchema,
      raw,
      "Check the reservation fields and try again.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
      return;
    }
    if (!selectedAvailable) {
      event.preventDefault();
      const msg = "Vehicle is already reserved for part of this period.";
      setErrors(msg, { vehicleId: msg });
      return;
    }
    if (!price) {
      event.preventDefault();
      const msg = "Selected vehicle pricing is not configured.";
      setErrors(msg, { vehicleId: msg });
      return;
    }
    if (check.data.startsAt.getTime() < Date.now() - 15 * 60_000) {
      event.preventDefault();
      const msg = "Pickup date and time cannot be in the past.";
      setErrors(msg, { startsAt: msg });
      return;
    }
    if (vehicle && check.data.pickupOdometerKm < vehicle.currentOdometerKm) {
      event.preventDefault();
      const msg = "Starting km cannot be less than vehicle odometer.";
      setErrors(msg, { pickupOdometerKm: msg });
      return;
    }
    if (!canOverridePrice && check.data.dailyRateBaisa !== price.listRentBaisa) {
      event.preventDefault();
      const msg = "Only an authorized admin can override configured rent.";
      setErrors(msg, { dailyRateBaisa: msg });
      return;
    }
    if (check.data.dailyRateBaisa < price.minimumRentBaisa) {
      event.preventDefault();
      const msg = "Rent rate cannot be below the vehicle's configured minimum rent.";
      setErrors(msg, { dailyRateBaisa: msg });
      return;
    }
  };
  const cls =
    "min-h-11 min-w-0 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3";
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  return (
    <section className="rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{tRentals("newBookingTitle")}</h2>
      <form
        noValidate
        action={action}
        onSubmit={handleSubmit}
        className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        <input type="hidden" name="locale" value={locale} />
        <label className="grid min-w-0 gap-1 text-sm">
          {tCommon("customer")}
          <select
            required
            name="customerId"
            value={customerId}
            onChange={(event) => {
              setCustomerId(event.target.value);
              clearField("customerId");
            }}
            aria-invalid={Boolean(fieldErrors.customerId)}
            aria-describedby={
              fieldErrors.customerId ? fieldErrorId("booking", "customerId") : undefined
            }
            className={cls}
          >
            <option value="">{tRentals("selectCustomer")}</option>
            {customers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.mobile}
                {item.blacklistReason ? ` [${tStatus("BLACKLISTED")}]` : ""}
              </option>
            ))}
          </select>
          <FieldError id={fieldErrorId("booking", "customerId")} message={fieldErrors.customerId} />
        </label>
        <div className="grid content-end">
          <Link
            href={addCustomerHref as never}
            className="min-h-11 border border-[var(--edge)] px-3 py-3 text-center text-sm hover:border-[var(--accent)]"
          >
            {tRentals("addCustomer")}
          </Link>
        </div>
        <label className="grid min-w-0 gap-1 text-sm">
          {tCommon("vehicle")}
          <select
            required
            name="vehicleId"
            value={vehicleId}
            onChange={(event) => {
              setVehicleId(event.target.value);
              clearField("vehicleId");
            }}
            aria-invalid={Boolean(fieldErrors.vehicleId)}
            aria-describedby={
              fieldErrors.vehicleId ? fieldErrorId("booking", "vehicleId") : undefined
            }
            className={cls}
          >
            <option value="">{tRentals("selectVehicle")}</option>
            {availableVehicles.map((item) => (
              <option key={item.id} value={item.id}>
                {item.number} · {item.registration} · {item.brand} {item.model}
              </option>
            ))}
          </select>
          <FieldError id={fieldErrorId("booking", "vehicleId")} message={fieldErrors.vehicleId} />
        </label>
        {customer?.blacklistReason && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/50 bg-red-950/40 p-3 text-sm font-medium text-red-200 md:col-span-2 xl:col-span-3"
          >
            {tRentals("blacklistedCustomerAlert", { reason: customer.blacklistReason })}
          </div>
        )}
        {vehicle && (
          <div className="grid gap-2 rounded-xl border border-[var(--edge)] bg-black/20 p-3 text-xs sm:grid-cols-2 md:col-span-2 xl:col-span-3 xl:grid-cols-4">
            <div>
              <p className="text-[var(--muted)]">{tCommon("vehicle")}</p>
              <p className="mt-0.5 font-medium text-white">
                {vehicle.number} · {vehicle.brand} {vehicle.model}
              </p>
            </div>
            <div>
              <p className="text-[var(--muted)]">
                {tCommon("registration")} / {tCommon("branch")}
              </p>
              <p className="mt-0.5 font-mono text-white">
                {vehicle.registration} · {vehicle.branchName}
              </p>
            </div>
            <div>
              <p className="text-[var(--muted)]">{tFleet("nextServiceKm")}</p>
              <p className="mt-0.5 text-white">
                {vehicle.currentOdometerKm.toLocaleString()} {tCommon("km")} ·{" "}
                {vehicle.nextEngineServiceKm != null
                  ? `${vehicle.nextEngineServiceKm.toLocaleString()} ${tCommon("km")}`
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-[var(--muted)]">
                {tStatus("GEAR_OIL")} / {tFleet("insurance")}
              </p>
              <p className="mt-0.5 text-white">
                {vehicle.nextGearOilKm != null
                  ? `${vehicle.nextGearOilKm.toLocaleString()} ${tCommon("km")}`
                  : "—"}{" "}
                · {vehicle.insuranceExpiry ?? "—"}
              </p>
            </div>
          </div>
        )}
        <label className="grid min-w-0 gap-1 text-sm">
          {tRentals("rentalCategory")}
          <select
            name="pricingPeriod"
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value as Price["period"]);
              clearField("pricingPeriod");
            }}
            className={cls}
          >
            <option value="DAILY">{tStatus("DAILY")}</option>
            <option value="WEEKLY">{tStatus("WEEKLY")}</option>
            <option value="MONTHLY">{tStatus("MONTHLY")}</option>
          </select>
        </label>
        {[
          ["branchId", tRentals("operatingBranch")],
          ["pickupBranchId", tRentals("pickupBranch")],
          ["returnBranchId", tRentals("returnBranch")],
        ].map(([name, label]) => (
          <label key={name} className="grid min-w-0 gap-1 text-sm">
            {label}
            <select
              required
              name={name}
              value={selectedBranches[name]}
              onChange={(event) => {
                setSelectedBranches((previous) => ({ ...previous, [name]: event.target.value }));
                clearField(name);
              }}
              aria-invalid={Boolean(fieldErrors[name])}
              className={cls}
            >
              {branches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
            <FieldError id={fieldErrorId("booking", name)} message={fieldErrors[name]} />
          </label>
        ))}
        <div className="grid min-w-0 gap-1">
          <OmanDateTimePicker
            id="bookingStartsAt"
            name="startsAt"
            label={tRentals("pickupDateTime")}
            required
            min={minStartsAt}
            value={startsAt}
            onChange={(val) => {
              setStartsAt(val);
              clearField("startsAt");
            }}
          />
          <FieldError id={fieldErrorId("booking", "startsAt")} message={fieldErrors.startsAt} />
        </div>
        <OmanDateTimePicker
          id="expectedReturnAt"
          label={tRentals("expectedReturnDateTime")}
          min={startsAt || undefined}
          value={expectedReturn}
          onChange={handleExpectedReturnChange}
        />
        <label className="grid min-w-0 gap-1 text-sm">
          {tRentals("rentDuration", {
            unit:
              period === "DAILY"
                ? tCommon("days")
                : period === "WEEKLY"
                  ? tCommon("weeks")
                  : tCommon("calendarMonths"),
          })}
          <input
            required
            name="rentDuration"
            type="text"
            inputMode="numeric"
            pattern="[0-9]+"
            maxLength={3}
            aria-invalid={Boolean(fieldErrors.rentDuration) || parsedDuration === null}
            aria-describedby={
              fieldErrors.rentDuration ? fieldErrorId("booking", "rentDuration") : undefined
            }
            value={duration}
            onChange={(event) => {
              setDuration(event.target.value);
              clearField("rentDuration");
            }}
            className={cls}
          />
          <FieldError
            id={fieldErrorId("booking", "rentDuration")}
            message={fieldErrors.rentDuration}
          />
        </label>
        {[
          ["includedKm", tRentals("kmMaximum"), price?.includedKm ?? 0, false],
          [
            "excessKmChargeBaisa",
            tRentals("excessKmCharge"),
            price?.excessKmChargeBaisa ?? 0,
            true,
          ],
          ["lateFeeBaisa", tRentals("hourlyLateFee"), price?.lateFeeBaisa ?? 0, true],
        ].map(([name, label, value, isOmr]) => (
          <label key={String(name)} className="grid min-w-0 gap-1 text-sm">
            {label}
            {isOmr && <input type="hidden" name={String(name)} value={Number(value)} />}
            <input
              required
              name={isOmr ? undefined : String(name)}
              type="text"
              inputMode={isOmr ? "decimal" : "numeric"}
              readOnly
              value={isOmr ? omrInput(Number(value)) : Number(value)}
              className={cls}
            />
          </label>
        ))}
        {(
          [
            [
              "pickupOdometerKm",
              tRentals("startingKm"),
              startingKm,
              setStartingKm,
              parsedStartingKm === null ||
                (vehicle ? parsedStartingKm < vehicle.currentOdometerKm : false),
              false,
              null,
            ],
            [
              "freeKm",
              tRentals("additionalFreeKm"),
              freeKm,
              setFreeKm,
              parsedFreeKm === null,
              false,
              null,
            ],
            [
              "depositBaisa",
              tRentals("securityDeposit"),
              deposit,
              setDeposit,
              parsedDeposit === null,
              true,
              parsedDeposit,
            ],
            [
              "downPaymentBaisa",
              tRentals("downPayment"),
              downPayment,
              setDownPayment,
              parsedDownPayment === null ||
                (Number.isFinite(maximumPayment) && parsedDownPayment > maximumPayment),
              true,
              parsedDownPayment,
            ],
          ] as const
        ).map(([name, label, value, setValue, invalid, isOmr, baisaVal]) => (
          <label key={name} className="grid min-w-0 gap-1 text-sm">
            {label}
            {isOmr && (
              <input
                type="hidden"
                name={name}
                value={baisaVal !== null ? String(baisaVal) : value}
              />
            )}
            <input
              required
              name={isOmr ? undefined : name}
              type="text"
              inputMode={isOmr ? "decimal" : "numeric"}
              pattern={isOmr ? "[0-9]+(\\.[0-9]{1,3})?" : "[0-9]+"}
              placeholder={isOmr ? "0.000" : undefined}
              maxLength={isOmr ? 14 : 10}
              aria-invalid={Boolean(fieldErrors[name]) || invalid}
              aria-describedby={fieldErrors[name] ? fieldErrorId("booking", name) : undefined}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                clearField(name);
              }}
              className={cls}
            />
            <FieldError id={fieldErrorId("booking", name)} message={fieldErrors[name]} />
          </label>
        ))}
        <label className="grid min-w-0 gap-1 text-sm">
          {tRentals("rentAmountPer", { period: translateStatus(tStatus, period) })}
          <input
            type="hidden"
            name="dailyRateBaisa"
            value={parsedRate !== null ? String(parsedRate) : rate}
          />
          <input
            required
            type="text"
            inputMode="decimal"
            pattern="[0-9]+(\.[0-9]{1,3})?"
            placeholder="0.000"
            maxLength={14}
            aria-invalid={
              Boolean(fieldErrors.dailyRateBaisa) ||
              parsedRate === null ||
              (Boolean(price) && parsedRate < (price?.minimumRentBaisa ?? 0))
            }
            aria-describedby={
              fieldErrors.dailyRateBaisa ? fieldErrorId("booking", "dailyRateBaisa") : undefined
            }
            value={rate}
            onChange={(event) => {
              setRate(event.target.value);
              clearField("dailyRateBaisa");
            }}
            readOnly={!canOverridePrice}
            className={cls}
          />
          <FieldError
            id={fieldErrorId("booking", "dailyRateBaisa")}
            message={fieldErrors.dailyRateBaisa}
          />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            name="openKm"
            type="checkbox"
            checked={openKm}
            onChange={(event) => setOpenKm(event.target.checked)}
          />
          {tRentals("openKmLabel")}
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          {tCommon("paymentMode")}
          <select
            name="paymentMode"
            value={paymentMode}
            onChange={(event) => {
              setPaymentMode(event.target.value as "CASH" | "CARD" | "BANK_TRANSFER");
              clearField("paymentMode");
            }}
            className={cls}
          >
            <option value="CASH">{tStatus("CASH")}</option>
            <option value="CARD">{tStatus("CARD")}</option>
            <option value="BANK_TRANSFER">{tStatus("BANK_TRANSFER")}</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          {tCommon("user")}
          <input readOnly value={userName} className={cls} />
        </label>
        <p className="text-sm text-[var(--muted)] md:col-span-2">
          {tFleet("includedKm")}:{" "}
          {openKm
            ? tCommon("unlimited")
            : parsedFreeKm !== null
              ? calculateIncludedKm(price?.includedKm ?? 0, parsedFreeKm)
              : "—"}{" "}
          · {tCommon("total")}: {Number.isFinite(total) ? formatOMR(total) : "—"} ·{" "}
          {tRentals("downPayment")}:{" "}
          {Number.isFinite(maximumPayment) ? formatOMR(maximumPayment) : "—"} ·{" "}
          {tCommon("omanTimeFull")}
        </p>
        {vehicleId && !selectedAvailable && (
          <p role="alert" className="text-sm text-red-400">
            {tRentals("vehicleConflict")}
          </p>
        )}
        {vehicleId && selectedAvailable && !price && (
          <p role="alert" className="text-sm text-red-400">
            {translateValidation(t, "Selected vehicle pricing is not configured.")}
          </p>
        )}
        {showSummaryError && (
          <p role="alert" className="text-sm text-red-400 md:col-span-2">
            {translateValidation(t, formError)}
          </p>
        )}
        {price && (
          <p className="text-sm text-[var(--muted)]">
            {tRentals("lowestPermittedRate", { rate: omrInput(price.minimumRentBaisa) })}
            {canOverridePrice ? ` ${tRentals("overrideAudited")}` : ""}
          </p>
        )}
        {customer && (
          <div className="rounded border border-[var(--edge)] p-3 text-xs text-[var(--muted)] xl:col-span-3">
            {tCust("civilId")}: {customer.civilIdNumber ?? "—"} ({customer.civilIdExpiry ?? "—"}) ·{" "}
            {tCust("passport")}: {customer.passportNumber ?? "—"} ({customer.passportExpiry ?? "—"})
            · {tCust("drivingLicence")}: {customer.drivingLicenceNumber} (
            {customer.drivingLicenceExpiry}) · {tCust("visa")}: {customer.visaNumber ?? "—"} ·{" "}
            {tCust("sponsor")}: {customer.sponsorDetails ?? "—"} · {tCust("address")}:{" "}
            {customer.address}
          </div>
        )}
        <label className="grid min-w-0 gap-1 text-sm md:col-span-2">
          {tCommon("remarksNotes")}
          <textarea
            name="notes"
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value);
              clearField("notes");
            }}
            aria-invalid={Boolean(fieldErrors.notes)}
            className={cls}
          />
          <FieldError id={fieldErrorId("booking", "notes")} message={fieldErrors.notes} />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={
              pending ||
              Boolean(customer?.blacklistReason) ||
              (Boolean(vehicleId) && (!selectedAvailable || !price))
            }
            aria-busy={pending || undefined}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[var(--accent)] px-4 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending && <ButtonSpinner />}
            <span>{pending ? tRentals("savingReservation") : tRentals("createReservation")}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

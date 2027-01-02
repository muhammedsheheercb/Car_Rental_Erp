"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
import { IconSelect } from "./icon-select";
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

function SectionBadge({ num }: { num: number }) {
  return (
    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#E5D3AD] bg-[#FAF4E6] text-xs font-bold tabular-nums text-[#8A6830]">
      {num}
    </span>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      className="h-4 w-4"
    >
      <path d="M5 5l10 10M15 5 5 15" />
    </svg>
  );
}

function CarIcon() {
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
      <path d="M4 15l1.5-4.5A2 2 0 0 1 7.4 9h9.2a2 2 0 0 1 1.9 1.5L20 15" />
      <path d="M3 15h18v3a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3Z" />
      <circle cx="7" cy="15" r="1" />
      <circle cx="17" cy="15" r="1" />
    </svg>
  );
}

function BranchIcon({ className = "h-3.5 w-3.5 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M4 20V6l8-3 8 3v14" />
      <path d="M9 10h2M13 10h2M9 14h2M13 14h2" />
      <path d="M10 20v-3h4v3" />
    </svg>
  );
}

function PinIcon() {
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
      <path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function GaugeIcon() {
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
      <path d="M12 14l4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </svg>
  );
}

function WalletIcon() {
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
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

function UserPlusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
    >
      <circle cx="8" cy="6.5" r="3" />
      <path d="M2.5 16.5a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 7v5M13 9.5h5" />
    </svg>
  );
}

function UserIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

function BlockedUserIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="10" cy="8" r="3.5" />
      <path d="M3 20a7 7 0 0 1 11-5.8" />
      <circle cx="17.5" cy="17.5" r="3.5" />
      <path d="m15 20 5-5" />
    </svg>
  );
}

function DailyIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function WeeklyIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="4.5" width="18" height="16" rx="2" />
      <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
      <path d="M7.5 14h9" />
    </svg>
  );
}

function MonthlyIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="4.5" width="18" height="16" rx="2" />
      <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
      <circle cx="8" cy="13.5" r="1" fill="currentColor" />
      <circle cx="12" cy="13.5" r="1" fill="currentColor" />
      <circle cx="16" cy="13.5" r="1" fill="currentColor" />
      <circle cx="8" cy="17" r="1" fill="currentColor" />
      <circle cx="12" cy="17" r="1" fill="currentColor" />
      <circle cx="16" cy="17" r="1" fill="currentColor" />
    </svg>
  );
}

function CheckCircleIcon() {
  return (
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
      <path d="m6.5 10.2 2.3 2.3 4.7-4.8" />
    </svg>
  );
}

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
  latestBookingKey = "",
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
  latestBookingKey?: string;
}) {
  const t = useTranslations();
  const tRentals = useTranslations("rentals");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tCust = useTranslations("customers");
  const tFleet = useTranslations("fleet");

  const hasInitialPreselect = Boolean(
    (initialVehicleId && vehicles.some((v) => v.id === initialVehicleId)) ||
      (initialCustomerId && customers.some((c) => c.id === initialCustomerId)),
  );
  const [open, setOpen] = useState(hasInitialPreselect);
  const [mounted, setMounted] = useState(false);
  const formId = useId();
  const titleId = useId();
  const previousBookingKeyRef = useRef(latestBookingKey);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Automatically close the drawer once a newly submitted booking refreshes the server list.
  useEffect(() => {
    if (previousBookingKeyRef.current !== latestBookingKey) {
      previousBookingKeyRef.current = latestBookingKey;
      setOpen(false);
    }
  }, [latestBookingKey]);

  // Escape-key dismissal and body scroll lock while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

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
  const balanceDue =
    Number.isFinite(maximumPayment) && parsedDownPayment !== null
      ? Math.max(0, maximumPayment - parsedDownPayment)
      : NaN;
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
    "min-h-10 min-w-0 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-sm text-[#161513] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 read-only:bg-[var(--raised)] read-only:text-[#475569]";
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  const includedKmDisplay = openKm
    ? tCommon("unlimited")
    : parsedFreeKm !== null
      ? `${calculateIncludedKm(price?.includedKm ?? 0, parsedFreeKm)} KM`
      : "—";
  const submitDisabled =
    pending ||
    Boolean(customer?.blacklistReason) ||
    (Boolean(vehicleId) && (!selectedAvailable || !price));

  const drawerContent = (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Dimmed Backdrop */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={tRentals("closeDrawer")}
        onClick={() => setOpen(false)}
        className="flex-1 bg-[#0F1C2E]/40 backdrop-blur-[2px] transition-opacity"
      />

      {/* Right-side Slide-over Panel */}
      <div className="relative z-10 flex h-dvh w-full max-w-[760px] flex-col border-s border-[var(--edge)] bg-[#F7F8FA] shadow-[-12px_0_40px_rgba(15,28,46,0.18)] rtl:shadow-[12px_0_40px_rgba(15,28,46,0.18)]">
        {/* Sticky Drawer Header */}
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--edge)] bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-base font-semibold text-[#0F172A] sm:text-lg">
              {tRentals("newBookingTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">{tRentals("drawerHint")}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={tRentals("closeDrawer")}
            title={tRentals("closeDrawer")}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--edge)] bg-white text-[#475569] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
          >
            <CloseIcon />
          </button>
        </header>

        {/* Scrollable Form Body */}
        <form
          id={formId}
          noValidate
          action={action}
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
        >
          <input type="hidden" name="locale" value={locale} />

          {/* Section 1: Customer & Vehicle */}
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <SectionBadge num={1} />
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                <CarIcon />
                <span>{tRentals("sectionCustomerVehicle")}</span>
              </h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid min-w-0 gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`${formId}-customer`}
                    className="text-xs font-medium text-[#334155]"
                  >
                    {tCommon("customer")}
                  </label>
                  <Link
                    href={addCustomerHref as never}
                    title={tRentals("addCustomerLabel")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A6830] transition-colors hover:text-[#6E5222] hover:underline"
                  >
                    <UserPlusIcon />
                    <span>{tRentals("newShort")}</span>
                  </Link>
                </div>
                <IconSelect
                  id={`${formId}-customer`}
                  name="customerId"
                  value={customerId}
                  onChange={(val) => {
                    setCustomerId(val);
                    clearField("customerId");
                  }}
                  placeholder={tRentals("selectCustomer")}
                  placeholderIcon={<UserIcon className="h-4 w-4 shrink-0 text-[#94A3B8]" />}
                  searchable
                  ariaInvalid={Boolean(fieldErrors.customerId)}
                  ariaDescribedBy={
                    fieldErrors.customerId ? fieldErrorId("booking", "customerId") : undefined
                  }
                  options={customers.map((item) => ({
                    value: item.id,
                    label: item.name,
                    sublabel: item.mobile,
                    icon: item.blacklistReason ? (
                      <BlockedUserIcon className="h-3.5 w-3.5 shrink-0 text-red-600" />
                    ) : (
                      <UserIcon className="h-3.5 w-3.5 shrink-0" />
                    ),
                    badge: item.blacklistReason ? tStatus("BLACKLISTED") : undefined,
                    badgeTone: item.blacklistReason ? "danger" : "default",
                  }))}
                />
                <FieldError
                  id={fieldErrorId("booking", "customerId")}
                  message={fieldErrors.customerId}
                />
              </div>

              <div className="grid min-w-0 gap-1">
                <label htmlFor={`${formId}-vehicle`} className="text-xs font-medium text-[#334155]">
                  {tCommon("vehicle")}
                </label>
                <IconSelect
                  id={`${formId}-vehicle`}
                  name="vehicleId"
                  value={vehicleId}
                  onChange={(val) => {
                    setVehicleId(val);
                    clearField("vehicleId");
                  }}
                  placeholder={tRentals("selectVehicle")}
                  placeholderIcon={<CarIcon />}
                  searchable
                  ariaInvalid={Boolean(fieldErrors.vehicleId)}
                  ariaDescribedBy={
                    fieldErrors.vehicleId ? fieldErrorId("booking", "vehicleId") : undefined
                  }
                  options={availableVehicles.map((item) => ({
                    value: item.id,
                    label: `${item.number} · ${item.brand} ${item.model}`,
                    sublabel: `${item.registration} · ${item.branchName}`,
                    icon: <CarIcon />,
                  }))}
                />
                <FieldError
                  id={fieldErrorId("booking", "vehicleId")}
                  message={fieldErrors.vehicleId}
                />
                {vehicleId && selectedAvailable && price && (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircleIcon />
                    <span>{tRentals("noBookingConflict")}</span>
                  </p>
                )}
                {vehicleId && !selectedAvailable && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                    {tRentals("vehicleConflict")}
                  </p>
                )}
                {vehicleId && selectedAvailable && !price && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                    {translateValidation(t, "Selected vehicle pricing is not configured.")}
                  </p>
                )}
              </div>

              <div className="grid min-w-0 gap-1">
                <label htmlFor={`${formId}-period`} className="text-xs font-medium text-[#334155]">
                  {tRentals("rentalCategory")}
                </label>
                <IconSelect
                  id={`${formId}-period`}
                  name="pricingPeriod"
                  value={period}
                  onChange={(val) => {
                    setPeriod(val as Price["period"]);
                    clearField("pricingPeriod");
                  }}
                  placeholder={tRentals("rentalCategory")}
                  options={[
                    {
                      value: "DAILY",
                      label: tStatus("DAILY"),
                      icon: <DailyIcon className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      value: "WEEKLY",
                      label: tStatus("WEEKLY"),
                      icon: <WeeklyIcon className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      value: "MONTHLY",
                      label: tStatus("MONTHLY"),
                      icon: <MonthlyIcon className="h-3.5 w-3.5 shrink-0" />,
                    },
                  ]}
                />
              </div>

              {customer?.blacklistReason && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-800 sm:col-span-2"
                >
                  {tRentals("blacklistedCustomerAlert", { reason: customer.blacklistReason })}
                </div>
              )}

              {vehicle && (
                <div className="grid gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3 text-xs sm:col-span-2 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-medium text-[var(--muted)]">
                      {tCommon("vehicle")}
                    </p>
                    <p className="mt-0.5 font-semibold text-[#0F172A]">
                      {vehicle.number} · {vehicle.brand} {vehicle.model}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[var(--muted)]">
                      {tCommon("registration")} / {tCommon("branch")}
                    </p>
                    <p className="mt-0.5 font-mono font-medium text-[#0F172A]">
                      {vehicle.registration} · {vehicle.branchName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[var(--muted)]">
                      {tFleet("nextServiceKm")}
                    </p>
                    <p className="mt-0.5 tabular-nums text-[#0F172A]">
                      {vehicle.currentOdometerKm.toLocaleString()} {tCommon("km")} ·{" "}
                      {vehicle.nextEngineServiceKm != null
                        ? `${vehicle.nextEngineServiceKm.toLocaleString()} ${tCommon("km")}`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[var(--muted)]">
                      {tStatus("GEAR_OIL")} / {tFleet("insurance")}
                    </p>
                    <p className="mt-0.5 tabular-nums text-[#0F172A]">
                      {vehicle.nextGearOilKm != null
                        ? `${vehicle.nextGearOilKm.toLocaleString()} ${tCommon("km")}`
                        : "—"}{" "}
                      · {vehicle.insuranceExpiry ?? "—"}
                    </p>
                  </div>
                </div>
              )}

              {customer && (
                <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-3 text-xs leading-relaxed text-[var(--muted)] sm:col-span-2">
                  <span className="font-medium text-[#334155]">{tCust("civilId")}:</span>{" "}
                  {customer.civilIdNumber ?? "—"} ({customer.civilIdExpiry ?? "—"}) ·{" "}
                  <span className="font-medium text-[#334155]">{tCust("passport")}:</span>{" "}
                  {customer.passportNumber ?? "—"} ({customer.passportExpiry ?? "—"}) ·{" "}
                  <span className="font-medium text-[#334155]">{tCust("drivingLicence")}:</span>{" "}
                  {customer.drivingLicenceNumber} ({customer.drivingLicenceExpiry}) ·{" "}
                  <span className="font-medium text-[#334155]">{tCust("visa")}:</span>{" "}
                  {customer.visaNumber ?? "—"} ·{" "}
                  <span className="font-medium text-[#334155]">{tCust("sponsor")}:</span>{" "}
                  {customer.sponsorDetails ?? "—"} ·{" "}
                  <span className="font-medium text-[#334155]">{tCust("address")}:</span>{" "}
                  {customer.address}
                </div>
              )}
            </div>
          </section>

          {/* Section 2: Branch & Schedule */}
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <SectionBadge num={2} />
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                <PinIcon />
                <span>{tRentals("sectionBranchSchedule")}</span>
              </h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {[
                ["branchId", tRentals("operatingBranch")],
                ["pickupBranchId", tRentals("pickupBranch")],
                ["returnBranchId", tRentals("returnBranch")],
              ].map(([name, label]) => (
                <div key={name} className="grid min-w-0 gap-1">
                  <label
                    htmlFor={`${formId}-${name}`}
                    className="text-xs font-medium text-[#334155]"
                  >
                    {label}
                  </label>
                  <IconSelect
                    id={`${formId}-${name}`}
                    name={name}
                    value={selectedBranches[name]}
                    onChange={(val) => {
                      setSelectedBranches((previous) => ({
                        ...previous,
                        [name]: val,
                      }));
                      clearField(name);
                    }}
                    placeholder={label}
                    placeholderIcon={<BranchIcon className="h-4 w-4 shrink-0 text-[#94A3B8]" />}
                    searchable
                    ariaInvalid={Boolean(fieldErrors[name])}
                    ariaDescribedBy={fieldErrors[name] ? fieldErrorId("booking", name) : undefined}
                    options={branches.map((item) => ({
                      value: item.id,
                      label: item.name,
                      sublabel: item.code,
                      icon: <BranchIcon />,
                    }))}
                  />
                  <FieldError id={fieldErrorId("booking", name)} message={fieldErrors[name]} />
                </div>
              ))}
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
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
                <FieldError
                  id={fieldErrorId("booking", "startsAt")}
                  message={fieldErrors.startsAt}
                />
              </div>

              <OmanDateTimePicker
                id="expectedReturnAt"
                label={tRentals("expectedReturnDateTime")}
                min={startsAt || undefined}
                value={expectedReturn}
                onChange={handleExpectedReturnChange}
              />

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155] sm:max-w-[220px]">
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
            </div>
          </section>

          {/* Section 3: Mileage & Pricing */}
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <SectionBadge num={3} />
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                <GaugeIcon />
                <span>{tRentals("sectionMileagePricing")}</span>
              </h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tRentals("startingKm")}
                <input
                  required
                  name="pickupOdometerKm"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={10}
                  aria-invalid={
                    Boolean(fieldErrors.pickupOdometerKm) ||
                    parsedStartingKm === null ||
                    (vehicle ? parsedStartingKm < vehicle.currentOdometerKm : false)
                  }
                  aria-describedby={
                    fieldErrors.pickupOdometerKm
                      ? fieldErrorId("booking", "pickupOdometerKm")
                      : undefined
                  }
                  value={startingKm}
                  onChange={(event) => {
                    setStartingKm(event.target.value);
                    clearField("pickupOdometerKm");
                  }}
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("booking", "pickupOdometerKm")}
                  message={fieldErrors.pickupOdometerKm}
                />
              </label>

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tRentals("kmMaximum")}
                <input
                  required
                  name="includedKm"
                  type="text"
                  inputMode="numeric"
                  readOnly
                  value={price?.includedKm ?? 0}
                  className={cls}
                />
              </label>

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tRentals("additionalFreeKm")}
                <input
                  required
                  name="freeKm"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={10}
                  aria-invalid={Boolean(fieldErrors.freeKm) || parsedFreeKm === null}
                  aria-describedby={
                    fieldErrors.freeKm ? fieldErrorId("booking", "freeKm") : undefined
                  }
                  value={freeKm}
                  onChange={(event) => {
                    setFreeKm(event.target.value);
                    clearField("freeKm");
                  }}
                  className={cls}
                />
                <FieldError id={fieldErrorId("booking", "freeKm")} message={fieldErrors.freeKm} />
              </label>

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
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
                    fieldErrors.dailyRateBaisa
                      ? fieldErrorId("booking", "dailyRateBaisa")
                      : undefined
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

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tRentals("excessKmCharge")}
                <input
                  type="hidden"
                  name="excessKmChargeBaisa"
                  value={price?.excessKmChargeBaisa ?? 0}
                />
                <input
                  required
                  type="text"
                  inputMode="decimal"
                  readOnly
                  value={omrInput(price?.excessKmChargeBaisa ?? 0)}
                  className={cls}
                />
              </label>

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tRentals("hourlyLateFee")}
                <input type="hidden" name="lateFeeBaisa" value={price?.lateFeeBaisa ?? 0} />
                <input
                  required
                  type="text"
                  inputMode="decimal"
                  readOnly
                  value={omrInput(price?.lateFeeBaisa ?? 0)}
                  className={cls}
                />
              </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-[#334155]">
                <input
                  name="openKm"
                  type="checkbox"
                  checked={openKm}
                  onChange={(event) => setOpenKm(event.target.checked)}
                  className="h-4 w-4 rounded border-[var(--edge)] accent-[#8A6830]"
                />
                <span>{tRentals("openKmLabel")}</span>
              </label>
              {price && (
                <p className="text-[11.5px] text-[var(--muted)]">
                  {tRentals("lowestPermittedRate", { rate: omrInput(price.minimumRentBaisa) })}
                  {canOverridePrice ? ` ${tRentals("overrideAudited")}` : ""}
                </p>
              )}
            </div>
          </section>

          {/* Section 4: Payment & Notes */}
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
            <div className="mb-4 flex items-start gap-2.5">
              <SectionBadge num={4} />
              <div className="min-w-0">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                  <WalletIcon />
                  <span>{tRentals("sectionPaymentNotes")}</span>
                </h3>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {tRentals("sectionPaymentNotesHint")}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tRentals("securityDeposit")}
                <input
                  type="hidden"
                  name="depositBaisa"
                  value={parsedDeposit !== null ? String(parsedDeposit) : deposit}
                />
                <input
                  required
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]+(\.[0-9]{1,3})?"
                  placeholder="0.000"
                  maxLength={14}
                  aria-invalid={Boolean(fieldErrors.depositBaisa) || parsedDeposit === null}
                  aria-describedby={
                    fieldErrors.depositBaisa ? fieldErrorId("booking", "depositBaisa") : undefined
                  }
                  value={deposit}
                  onChange={(event) => {
                    setDeposit(event.target.value);
                    clearField("depositBaisa");
                  }}
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("booking", "depositBaisa")}
                  message={fieldErrors.depositBaisa}
                />
              </label>

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tRentals("downPayment")}
                <input
                  type="hidden"
                  name="downPaymentBaisa"
                  value={parsedDownPayment !== null ? String(parsedDownPayment) : downPayment}
                />
                <input
                  required
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]+(\.[0-9]{1,3})?"
                  placeholder="0.000"
                  maxLength={14}
                  aria-invalid={
                    Boolean(fieldErrors.downPaymentBaisa) ||
                    parsedDownPayment === null ||
                    (Number.isFinite(maximumPayment) && parsedDownPayment > maximumPayment)
                  }
                  aria-describedby={
                    fieldErrors.downPaymentBaisa
                      ? fieldErrorId("booking", "downPaymentBaisa")
                      : undefined
                  }
                  value={downPayment}
                  onChange={(event) => {
                    setDownPayment(event.target.value);
                    clearField("downPaymentBaisa");
                  }}
                  className={cls}
                />
                <FieldError
                  id={fieldErrorId("booking", "downPaymentBaisa")}
                  message={fieldErrors.downPaymentBaisa}
                />
              </label>

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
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

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155]">
                {tCommon("user")}
                <input readOnly value={userName} className={cls} />
              </label>

              <label className="grid min-w-0 gap-1 text-xs font-medium text-[#334155] sm:col-span-2">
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
                  className={`${cls} py-2`}
                />
                <FieldError id={fieldErrorId("booking", "notes")} message={fieldErrors.notes} />
              </label>

              <p className="text-[11.5px] text-[var(--muted)] sm:col-span-2">
                {tRentals("maxPaymentLabel")}:{" "}
                <strong className="tabular-nums text-[#334155]">
                  {Number.isFinite(maximumPayment) ? formatOMR(maximumPayment) : "—"}
                </strong>{" "}
                · {tCommon("omanTimeFull")}
              </p>
            </div>
          </section>

          {showSummaryError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {translateValidation(t, formError)}
            </p>
          )}
        </form>

        {/* Sticky Drawer Footer Summary & Actions */}
        <footer className="shrink-0 border-t border-[var(--edge)] bg-white px-4 py-3.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] sm:px-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[var(--muted)]">
              <span>
                {tRentals("includedKmShort")}:{" "}
                <strong className="tabular-nums text-[#0F172A]">{includedKmDisplay}</strong>
              </span>
              <span aria-hidden="true">•</span>
              <span>
                {tRentals("baseRent")}:{" "}
                <strong className="tabular-nums text-[#0F172A]">
                  {Number.isFinite(total) ? formatOMR(total) : "—"}
                </strong>
              </span>
              <span aria-hidden="true">•</span>
              <span>
                {tRentals("downLabel")}:{" "}
                <strong className="tabular-nums text-emerald-700">
                  {parsedDownPayment !== null && parsedDownPayment > 0
                    ? `-${formatOMR(parsedDownPayment)}`
                    : formatOMR(0)}
                </strong>
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--muted)]">
                {tRentals("balanceDue")}
              </span>
              <span className="text-base font-bold tabular-nums text-[#0F172A]">
                {Number.isFinite(balanceDue) ? formatOMR(balanceDue) : "—"}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-sm"
            >
              {tCommon("cancel")}
            </button>
            <button
              type="submit"
              form={formId}
              disabled={submitDisabled}
              aria-busy={pending || undefined}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            >
              {pending && <ButtonSpinner />}
              <span>{pending ? tRentals("savingReservation") : tRentals("createReservation")}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 w-full shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl bg-[#161513] px-4 text-xs font-semibold text-[#FAF8F5] shadow-[0_4px_14px_rgba(22,21,19,0.16)] transition-all hover:bg-[#292623] sm:w-auto sm:text-sm"
      >
        {tRentals("newBookingButton")}
      </button>
      {mounted && open ? createPortal(drawerContent, document.body) : null}
    </>
  );
}

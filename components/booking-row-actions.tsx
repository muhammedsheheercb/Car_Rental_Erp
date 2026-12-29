"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import {
  activateBookingAction,
  deleteBookingAction,
  updateBookingAction,
} from "@/app/[locale]/(protected)/rentals/actions";
import { FieldError, fieldErrorId } from "@/components/field-error";
import {
  calculateExpectedReturn,
  formatOmanDateTime,
  parseOmanDateTime,
  type RentalPeriod,
} from "@/features/rentals/booking-calculations";
import { bookingUpdateSchema, checkoutSchema } from "@/features/rentals/schemas";
import { translateStatus, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { parseStrictIntegerValue } from "@/lib/validation-primitives";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";

type BranchOption = { id: string; name: string; code: string };

export function BookingRowActions({
  locale,
  booking,
  branches,
  canUpdate,
  canDelete,
  canPrint,
  align = "center",
}: {
  locale: string;
  booking: {
    id: string;
    agreement: string;
    status: "RESERVED" | "ACTIVE" | "RETURNED" | "CANCELLED";
    startsAtIso: string;
    pricingPeriod: RentalPeriod;
    rentDuration: number;
    pickupBranchId: string;
    returnBranchId: string;
    pickupOdometerKm: number;
    freeKm: number;
    openKm: boolean;
    notes: string;
    vehicleLabel: string;
    customerName: string;
  };
  branches: BranchOption[];
  canUpdate: boolean;
  canDelete: boolean;
  canPrint: boolean;
  align?: "start" | "center" | "end";
}) {
  const t = useTranslations();
  const tRentals = useTranslations("rentals");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const [editing, setEditing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startKm, setStartKm] = useState(String(booking.pickupOdometerKm));
  const [startsAt, setStartsAt] = useState(formatOmanDateTime(new Date(booking.startsAtIso)));
  const [period, setPeriod] = useState<RentalPeriod>(booking.pricingPeriod);
  const [duration, setDuration] = useState(String(booking.rentDuration));
  const [pickupBranchId, setPickupBranchId] = useState(booking.pickupBranchId);
  const [returnBranchId, setReturnBranchId] = useState(booking.returnBranchId);
  const [pickupOdometerKm, setPickupOdometerKm] = useState(String(booking.pickupOdometerKm));
  const [freeKm, setFreeKm] = useState(String(booking.freeKm));
  const [openKm, setOpenKm] = useState(booking.openKm);
  const [notes, setNotes] = useState(booking.notes);
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{
    top: number;
    left: number;
    openUp: boolean;
  } | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { show } = useToast();
  const router = useRouter();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  useEffect(() => {
    if (!menuOpen) return;
    const positionMenu = () => {
      const rect = moreBtnRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuWidth = 164;
      const estimatedHeight = 148;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
      const rawLeft = rect.right - menuWidth;
      const clampedLeft = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));
      setMenuCoords({
        top: openUp ? rect.top - 6 : rect.bottom + 6,
        left: clampedLeft,
        openUp,
      });
    };
    positionMenu();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        moreBtnRef.current &&
        !moreBtnRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onScrollOrResize = () => positionMenu();
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [menuOpen]);

  const parsedDuration = parseStrictIntegerValue(duration, 1, 365);
  let previewExpectedReturn = "";
  if (parsedDuration !== null) {
    try {
      previewExpectedReturn = formatOmanDateTime(
        calculateExpectedReturn(parseOmanDateTime(startsAt), period, parsedDuration),
      );
    } catch {
      /* incomplete input */
    }
  }

  const openEdit = () => {
    setStartsAt(formatOmanDateTime(new Date(booking.startsAtIso)));
    setPeriod(booking.pricingPeriod);
    setDuration(String(booking.rentDuration));
    setPickupBranchId(booking.pickupBranchId);
    setReturnBranchId(booking.returnBranchId);
    setPickupOdometerKm(String(booking.pickupOdometerKm));
    setFreeKm(String(booking.freeKm));
    setOpenKm(booking.openKm);
    setNotes(booking.notes);
    resetErrors();
    setEditing(true);
  };

  const submitEdit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = {
      rentalId: booking.id,
      pickupBranchId,
      returnBranchId,
      freeKm,
      openKm: openKm ? "on" : undefined,
      notes,
      ...(booking.status === "RESERVED"
        ? {
            startsAt,
            pricingPeriod: period,
            rentDuration: duration,
            pickupOdometerKm,
          }
        : {}),
    };
    const check = validate(
      bookingUpdateSchema,
      raw,
      "Check the booking details and try again.",
      event.currentTarget,
    );
    if (!check.ok) return;

    if (booking.status === "RESERVED") {
      if (!check.data.startsAt) {
        const msg = "Pickup date and time is required.";
        setErrors(msg, { startsAt: msg });
        return;
      }
      const originalStart = formatOmanDateTime(new Date(booking.startsAtIso));
      if (startsAt !== originalStart && check.data.startsAt.getTime() < Date.now() - 15 * 60_000) {
        const msg = "Pickup date and time cannot be in the past.";
        setErrors(msg, { startsAt: msg });
        return;
      }
      if (check.data.rentDuration === undefined || !previewExpectedReturn) {
        const msg = "Duration must be between 1 and 365.";
        setErrors(msg, { rentDuration: msg });
        return;
      }
      if (check.data.pickupOdometerKm === undefined) {
        const msg = "Enter a valid starting odometer reading.";
        setErrors(msg, { pickupOdometerKm: msg });
        return;
      }
      if (check.data.pickupOdometerKm < booking.pickupOdometerKm) {
        const msg = "Starting km cannot be less than vehicle odometer.";
        setErrors(msg, { pickupOdometerKm: msg });
        return;
      }
    }

    const formData = new FormData();
    formData.set("rentalId", booking.id);
    formData.set("pickupBranchId", check.data.pickupBranchId);
    formData.set("returnBranchId", check.data.returnBranchId);
    formData.set("freeKm", String(check.data.freeKm));
    if (check.data.openKm) formData.set("openKm", "on");
    formData.set("notes", check.data.notes ?? "");
    if (booking.status === "RESERVED") {
      formData.set("startsAt", startsAt);
      formData.set("pricingPeriod", period);
      formData.set("rentDuration", String(check.data.rentDuration));
      formData.set("pickupOdometerKm", String(check.data.pickupOdometerKm));
    }
    startTransition(async () => {
      const result = await updateBookingAction(formData);
      if (!result.ok) {
        setErrors(result.message, result.fieldErrors ?? {});
        show(result.message, "error", `booking-edit-${booking.id}-${Date.now()}`);
        return;
      }
      show(result.message, "success", `booking-edit-${booking.id}-${Date.now()}`);
      resetErrors();
      setEditing(false);
      router.refresh();
    });
  };

  const submitStartRental = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = validate(
      checkoutSchema,
      { rentalId: booking.id, startingKm: startKm },
      "Enter a valid starting odometer reading.",
      event.currentTarget,
    );
    if (!check.ok) return;
    if (check.data.startingKm < booking.pickupOdometerKm) {
      const msg = "Starting km cannot be less than vehicle odometer.";
      setErrors(msg, { startingKm: msg });
      return;
    }
    startTransition(async () => {
      const result = await activateBookingAction(booking.id, check.data.startingKm);
      if (!result.ok) {
        setErrors(result.message, result.fieldErrors ?? {});
        show(result.message, "error", `booking-start-${booking.id}-${Date.now()}`);
        return;
      }
      show(result.message, "success", `booking-start-${booking.id}-${Date.now()}`);
      resetErrors();
      setStarting(false);
      router.refresh();
    });
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      const result = await deleteBookingAction(booking.id);
      show(result.message, result.ok ? "success" : "error", `booking-delete-${booking.id}`);
      if (result.ok) router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  const editable = canUpdate && ["RESERVED", "ACTIVE"].includes(booking.status);
  const canStart = canUpdate && booking.status === "RESERVED";
  const canRemove = canDelete && booking.status === "RESERVED";
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  // Keep at most 2 primary actions inline; put the rest inside the "⋯" overflow menu.
  const secondarySlot: "start" | "print" | "edit" | null = canStart
    ? "start"
    : canPrint
      ? "print"
      : editable
        ? "edit"
        : null;

  const overflowPrint = canPrint && secondarySlot !== "print";
  const overflowEdit = editable && secondarySlot !== "edit";
  const overflowDelete = canRemove;
  const hasOverflow = overflowPrint || overflowEdit || overflowDelete;

  const alignCls =
    align === "end" ? "justify-end" : align === "start" ? "justify-start" : "justify-center";

  return (
    <>
      <div className={`flex flex-nowrap items-center gap-1.5 text-xs ${alignCls}`}>
        <Link
          href={`/${locale}/rentals/${booking.id}` as never}
          className="inline-flex min-h-8 shrink-0 items-center rounded-lg border border-[var(--edge)] bg-white px-2.5 font-medium text-[#1E293B] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
        >
          {tCommon("view")}
        </Link>

        {secondarySlot === "start" && (
          <button
            type="button"
            data-keep-light-text
            onClick={() => {
              setStartKm(String(booking.pickupOdometerKm));
              resetErrors();
              setStarting(true);
            }}
            className="inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded-lg bg-emerald-800 px-2.5 font-semibold text-white transition-colors hover:bg-emerald-900"
          >
            {tRentals("start")}
          </button>
        )}

        {secondarySlot === "print" && (
          <Link
            href={`/${locale}/documents/agreement/${booking.id}` as never}
            className="inline-flex min-h-8 shrink-0 items-center rounded-lg border border-[var(--edge)] bg-white px-2.5 font-medium text-[#475569] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
          >
            {tCommon("print")}
          </Link>
        )}

        {secondarySlot === "edit" && (
          <button
            type="button"
            onClick={openEdit}
            className="inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded-lg border border-[#D8B467]/60 bg-[#FAF6EC] px-2.5 font-semibold text-[#8A6830] transition-colors hover:bg-[#F3E9D2]"
          >
            {tCommon("edit")}
          </button>
        )}

        {hasOverflow && (
          <button
            ref={moreBtnRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={tCommon("actions")}
            title={tCommon("actions")}
            className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
              menuOpen
                ? "border-[#C89B4B] bg-[#FAF6EC] text-[#8A6830]"
                : "border-[var(--edge)] bg-white text-[#475569] hover:border-[#C89B4B] hover:text-[#0F172A]"
            }`}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
              <circle cx="4.5" cy="10" r="1.4" />
              <circle cx="10" cy="10" r="1.4" />
              <circle cx="15.5" cy="10" r="1.4" />
            </svg>
          </button>
        )}
      </div>

      {menuOpen &&
        menuCoords &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: "fixed",
              top: menuCoords.top,
              left: menuCoords.left,
              transform: menuCoords.openUp ? "translateY(-100%)" : undefined,
            }}
            className="z-50 w-[164px] rounded-xl border border-[var(--edge)] bg-white p-1.5 text-xs shadow-[0_12px_32px_rgba(15,23,42,0.16)]"
          >
            {overflowPrint && (
              <Link
                role="menuitem"
                href={`/${locale}/documents/agreement/${booking.id}` as never}
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-[#334155] transition-colors hover:bg-[var(--raised)] hover:text-[#0F172A]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                >
                  <path d="M6 9V3h12v6" />
                  <rect x="6" y="14" width="12" height="7" rx="1" />
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                </svg>
                <span>{tCommon("print")}</span>
              </Link>
            )}
            {overflowEdit && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  openEdit();
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-start font-medium text-[#8A6830] transition-colors hover:bg-[#FAF6EC]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5 shrink-0"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
                </svg>
                <span>{tCommon("edit")}</span>
              </button>
            )}
            {overflowDelete && (
              <>
                {(overflowPrint || overflowEdit) && (
                  <div className="my-1 border-t border-[var(--edge)]" />
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={deleting}
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmDeleteOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-start font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5 shrink-0"
                  >
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  </svg>
                  <span>{tCommon("delete")}</span>
                </button>
              </>
            )}
          </div>,
          document.body,
        )}

      {canRemove && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          title={tRentals("deleteBookingTitle", { agreement: booking.agreement })}
          description={tRentals("deleteBookingDesc", {
            customer: booking.customerName,
            vehicle: booking.vehicleLabel,
          })}
          confirmLabel={tRentals("deleteBooking")}
          processingLabel={tCommon("deleting")}
          pending={deleting}
          onConfirm={handleDelete}
        />
      )}

      {starting && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={booking.agreement}
          onMouseDown={() => !pending && setStarting(false)}
          className="fixed inset-0 z-50 grid place-items-end bg-black/75 sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={submitStartRental}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] p-5 text-start sm:max-w-md sm:rounded-2xl sm:p-6"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              {tRentals("pickupEyebrow")}
            </p>
            <h2 className="mt-1 text-xl font-semibold">{booking.agreement}</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {booking.customerName} · {booking.vehicleLabel}
            </p>
            <label className="mt-4 block text-sm">
              {tRentals("startingOdometer")}
              <input
                name="startingKm"
                value={startKm}
                onChange={(e) => {
                  setStartKm(e.target.value);
                  clearField("startingKm");
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={10}
                aria-invalid={Boolean(fieldErrors.startingKm)}
                aria-describedby={
                  fieldErrors.startingKm
                    ? fieldErrorId(`start-${booking.id}`, "startingKm")
                    : undefined
                }
                required
                className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
              />
              <FieldError
                id={fieldErrorId(`start-${booking.id}`, "startingKm")}
                message={fieldErrors.startingKm}
              />
            </label>
            {showSummaryError && (
              <p role="alert" className="mt-3 text-sm text-red-400">
                {translateValidation(t, formError)}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setStarting(false)}
                className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={pending}
                className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black disabled:opacity-60"
              >
                {pending ? tRentals("starting") : tRentals("confirmPickup")}
              </button>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={booking.agreement}
          onMouseDown={() => !pending && setEditing(false)}
          className="fixed inset-0 z-50 grid place-items-end bg-black/75 sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={submitEdit}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] text-start sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-[var(--edge)] bg-[var(--raised)] p-5 sm:p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                  {tRentals("editBookingEyebrow", {
                    status: translateStatus(tStatus, booking.status),
                  })}
                </p>
                <h2 className="mt-1 text-xl font-semibold">{booking.agreement}</h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {booking.customerName} · {booking.vehicleLabel}
                </p>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={pending}
                onClick={() => setEditing(false)}
                className="min-h-11 px-3 text-lg"
              >
                ×
              </button>
            </header>

            <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
              {booking.status === "RESERVED" ? (
                <>
                  <label className="block text-sm">
                    {tRentals("pickupDateTime")}
                    <input
                      name="startsAt"
                      type="datetime-local"
                      value={startsAt}
                      onChange={(e) => {
                        setStartsAt(e.target.value);
                        clearField("startsAt");
                      }}
                      aria-invalid={Boolean(fieldErrors.startsAt)}
                      aria-describedby={
                        fieldErrors.startsAt
                          ? fieldErrorId(`bk-${booking.id}`, "startsAt")
                          : undefined
                      }
                      required
                      className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                    />
                    <FieldError
                      id={fieldErrorId(`bk-${booking.id}`, "startsAt")}
                      message={fieldErrors.startsAt}
                    />
                  </label>
                  <label className="block text-sm">
                    {tRentals("expectedReturnDateTime")}
                    <input
                      type="datetime-local"
                      readOnly
                      value={previewExpectedReturn}
                      className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/10 px-3 text-[var(--muted)]"
                    />
                  </label>
                  <label className="block text-sm">
                    {tRentals("rentalCategory")}
                    <select
                      name="pricingPeriod"
                      value={period}
                      onChange={(e) => {
                        setPeriod(e.target.value as RentalPeriod);
                        clearField("pricingPeriod");
                      }}
                      className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                    >
                      <option value="DAILY">{tStatus("DAILY")}</option>
                      <option value="WEEKLY">{tStatus("WEEKLY")}</option>
                      <option value="MONTHLY">{tStatus("MONTHLY")}</option>
                    </select>
                  </label>
                  <label className="block text-sm">
                    {tRentals("rentDuration", {
                      unit:
                        period === "DAILY"
                          ? tCommon("days")
                          : period === "WEEKLY"
                            ? tCommon("weeks")
                            : tCommon("calendarMonths"),
                    })}
                    <input
                      name="rentDuration"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]+"
                      maxLength={3}
                      aria-invalid={Boolean(fieldErrors.rentDuration) || parsedDuration === null}
                      aria-describedby={
                        fieldErrors.rentDuration
                          ? fieldErrorId(`bk-${booking.id}`, "rentDuration")
                          : undefined
                      }
                      value={duration}
                      onChange={(e) => {
                        setDuration(e.target.value);
                        clearField("rentDuration");
                      }}
                      required
                      className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                    />
                    <FieldError
                      id={fieldErrorId(`bk-${booking.id}`, "rentDuration")}
                      message={fieldErrors.rentDuration}
                    />
                  </label>
                  <label className="block text-sm">
                    {tRentals("pickupBranch")}
                    <select
                      name="pickupBranchId"
                      value={pickupBranchId}
                      onChange={(e) => {
                        setPickupBranchId(e.target.value);
                        clearField("pickupBranchId");
                      }}
                      aria-invalid={Boolean(fieldErrors.pickupBranchId)}
                      className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} · {b.name}
                        </option>
                      ))}
                    </select>
                    <FieldError
                      id={fieldErrorId(`bk-${booking.id}`, "pickupBranchId")}
                      message={fieldErrors.pickupBranchId}
                    />
                  </label>
                  <label className="block text-sm">
                    {tRentals("startingKm")}
                    <input
                      name="pickupOdometerKm"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]+"
                      maxLength={10}
                      value={pickupOdometerKm}
                      onChange={(e) => {
                        setPickupOdometerKm(e.target.value);
                        clearField("pickupOdometerKm");
                      }}
                      aria-invalid={Boolean(fieldErrors.pickupOdometerKm)}
                      aria-describedby={
                        fieldErrors.pickupOdometerKm
                          ? fieldErrorId(`bk-${booking.id}`, "pickupOdometerKm")
                          : undefined
                      }
                      required
                      className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                    />
                    <FieldError
                      id={fieldErrorId(`bk-${booking.id}`, "pickupOdometerKm")}
                      message={fieldErrors.pickupOdometerKm}
                    />
                  </label>
                </>
              ) : (
                <p className="rounded-lg border border-[var(--edge)] bg-black/20 p-3 text-xs text-[var(--muted)] sm:col-span-2">
                  {tRentals("activeEditNote")}
                </p>
              )}

              <label className="block text-sm">
                {tRentals("returnBranch")}
                <select
                  name="returnBranchId"
                  value={returnBranchId}
                  onChange={(e) => {
                    setReturnBranchId(e.target.value);
                    clearField("returnBranchId");
                  }}
                  aria-invalid={Boolean(fieldErrors.returnBranchId)}
                  className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name}
                    </option>
                  ))}
                </select>
                <FieldError
                  id={fieldErrorId(`bk-${booking.id}`, "returnBranchId")}
                  message={fieldErrors.returnBranchId}
                />
              </label>

              <label className="block text-sm">
                {tRentals("additionalFreeKm")}
                <input
                  name="freeKm"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  maxLength={10}
                  value={freeKm}
                  onChange={(e) => {
                    setFreeKm(e.target.value);
                    clearField("freeKm");
                  }}
                  aria-invalid={Boolean(fieldErrors.freeKm)}
                  aria-describedby={
                    fieldErrors.freeKm ? fieldErrorId(`bk-${booking.id}`, "freeKm") : undefined
                  }
                  required
                  className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                />
                <FieldError
                  id={fieldErrorId(`bk-${booking.id}`, "freeKm")}
                  message={fieldErrors.freeKm}
                />
              </label>

              <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={openKm}
                  onChange={(e) => setOpenKm(e.target.checked)}
                />
                {tRentals("openKmDisable")}
              </label>

              <label className="block text-sm sm:col-span-2">
                {tCommon("remarksNotes")}
                <textarea
                  name="notes"
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    clearField("notes");
                  }}
                  rows={2}
                  maxLength={1000}
                  aria-invalid={Boolean(fieldErrors.notes)}
                  className="mt-2 w-full rounded-lg border border-[var(--edge)] bg-black/20 p-3"
                />
                <FieldError
                  id={fieldErrorId(`bk-${booking.id}`, "notes")}
                  message={fieldErrors.notes}
                />
              </label>

              {showSummaryError && (
                <p role="alert" className="text-sm text-red-400 sm:col-span-2">
                  {translateValidation(t, formError)}
                </p>
              )}
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-[var(--edge)] bg-[var(--raised)] p-5 sm:flex-row sm:justify-end sm:p-6">
              <button
                type="button"
                disabled={pending}
                onClick={() => setEditing(false)}
                className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={pending || (booking.status === "RESERVED" && !previewExpectedReturn)}
                className="min-h-11 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-black disabled:opacity-60"
              >
                {pending ? tCommon("saving") : tRentals("saveBookingChanges")}
              </button>
            </footer>
          </form>
        </div>
      )}
    </>
  );
}

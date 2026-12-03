import type { FieldErrors } from "@/lib/action-state";

function dbErrorMeta(error: unknown): { code?: string; constraint?: string } {
  const cause =
    error && typeof error === "object" && "cause" in error
      ? (error.cause as
          | { code?: string; constraint?: string; constraint_name?: string }
          | undefined)
      : undefined;
  const code =
    cause?.code ??
    (error && typeof error === "object" && "code" in error ? String(error.code) : undefined);
  const constraint =
    cause?.constraint ??
    cause?.constraint_name ??
    (error && typeof error === "object" && "constraint" in error
      ? String(error.constraint)
      : error && typeof error === "object" && "constraint_name" in error
        ? String(error.constraint_name)
        : undefined);
  return { code, constraint };
}

export function financialErrorResult(
  error: unknown,
  fallback: string,
): { message: string; fieldErrors: FieldErrors } {
  const { code, constraint = "" } = dbErrorMeta(error);
  if (code === "23505") {
    if (constraint.includes("payment_corrections_original")) {
      return { message: "This receipt has already been corrected.", fieldErrors: {} };
    }
    if (constraint.includes("request")) {
      return {
        message: "Duplicate payment request detected. Refresh and try again.",
        fieldErrors: {},
      };
    }
    if (constraint.includes("invoice")) {
      return { message: "This booking already has a finalized invoice.", fieldErrors: {} };
    }
    return { message: fallback, fieldErrors: {} };
  }
  if (error instanceof Error && error.name !== "DrizzleQueryError") {
    const msg = error.message;
    if (
      msg === "Payment must be a positive valid amount." ||
      msg === "Payment exceeds the remaining permitted amount." ||
      msg === "Amount is too large." ||
      msg === "Invalid financial amount." ||
      msg === "Refund cannot be approved while the booking still has an unpaid balance." ||
      msg === "Approved refunds cannot exceed net payments collected for this booking." ||
      msg === "Refund adjustment is too large." ||
      msg === "Rental total is too large."
    ) {
      return { message: msg, fieldErrors: { amount: msg } };
    }
    if (
      msg === "Discount cannot exceed invoice subtotal." ||
      msg === "Discount authorization permission is required."
    ) {
      return { message: msg, fieldErrors: { discount: msg } };
    }
    if (
      msg === "Received amount exceeds the valid outstanding amount." ||
      msg === "Received amount exceeds the ledger outstanding amount." ||
      msg === "Received amount exceeds the outstanding balance." ||
      msg ===
        "Draft invoices cannot collect money. Use Advance or Receipts, or finalize the invoice." ||
      msg === "Finance create permission is required to collect payment during transfer."
    ) {
      return { message: msg, fieldErrors: { received: msg } };
    }
    if (
      msg === "Odometer readings cannot move backwards." ||
      msg === "Ending KM cannot be below starting KM." ||
      msg === "Excess KM charge is too large."
    ) {
      return { message: msg, fieldErrors: { endingKm: msg } };
    }
    if (
      msg === "Replacement vehicle is blocked or unavailable." ||
      msg === "Replacement conflicts with a rental or reservation." ||
      msg === "Replacement branch access denied." ||
      msg === "An active rental and a different replacement vehicle are required."
    ) {
      return { message: msg, fieldErrors: { newVehicleId: msg } };
    }
    if (
      msg === "Transfer must fall within the remaining rental period and cannot be in the future."
    ) {
      return { message: msg, fieldErrors: { transferredAt: msg } };
    }
    if (
      msg ===
      "Fine dates must fall within one vehicle's occupied rental period. Split fines that span a vehicle transfer."
    ) {
      return { message: msg, fieldErrors: { dateFrom: msg } };
    }
    return { message: msg, fieldErrors: {} };
  }
  return { message: fallback, fieldErrors: {} };
}

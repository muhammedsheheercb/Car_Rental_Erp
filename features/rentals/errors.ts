import type { FieldErrors } from "@/lib/action-state";

type RentalErrorOptions = {
  fallback: string;
  forbiddenMessage?: string;
  odometerField?: "pickupOdometerKm" | "startingKm";
};

function dbErrorMeta(error: unknown): { code?: string; constraint?: string } {
  const cause =
    error && typeof error === "object" && "cause" in error
      ? (error.cause as { code?: string; constraint?: string } | undefined)
      : undefined;
  const code =
    cause?.code ??
    (error && typeof error === "object" && "code" in error ? String(error.code) : undefined);
  const constraint =
    cause?.constraint ??
    (error && typeof error === "object" && "constraint" in error
      ? String(error.constraint)
      : undefined);
  return { code, constraint };
}

export function rentalErrorResult(
  error: unknown,
  { fallback, forbiddenMessage, odometerField = "pickupOdometerKm" }: RentalErrorOptions,
): { message: string; fieldErrors: FieldErrors } {
  const { code, constraint = "" } = dbErrorMeta(error);
  if (code === "23P01" || constraint.includes("rentals_no_vehicle_overlap")) {
    const message = "Vehicle is already reserved for part of this period.";
    return { message, fieldErrors: { vehicleId: message } };
  }
  if (code === "23505") {
    if (constraint.includes("rentals_one_active_vehicle")) {
      const message = "Vehicle is already on rent.";
      return { message, fieldErrors: { vehicleId: message } };
    }
    return { message: fallback, fieldErrors: {} };
  }
  if (error instanceof Error) {
    if (error.message === "FORBIDDEN") {
      return { message: forbiddenMessage ?? "Access denied.", fieldErrors: {} };
    }
    if (error.name !== "DrizzleQueryError") {
      const msg = error.message;
      if (msg.startsWith("Booking blocked: this vehicle")) {
        return { message: msg, fieldErrors: { vehicleId: msg } };
      }
      if (msg.startsWith("Booking blocked:")) {
        return { message: msg, fieldErrors: { customerId: msg } };
      }
      if (
        msg === "Vehicle is unavailable for booking." ||
        msg === "Vehicle is unavailable." ||
        msg === "Vehicle is already reserved for part of this period." ||
        msg === "Vehicle is already on rent." ||
        msg === "Cannot check out early: another reservation overlaps this period." ||
        msg === "Updated dates conflict with another booking for this vehicle." ||
        msg === "Selected vehicle has no rental configuration for this period." ||
        msg === "Vehicle pricing has changed. Reload its rental configuration."
      ) {
        return { message: msg, fieldErrors: { vehicleId: msg } };
      }
      if (msg === "Booking branch must match the vehicle's assigned branch.") {
        return { message: msg, fieldErrors: { branchId: msg } };
      }
      if (
        msg === "Starting KM cannot be below the current vehicle odometer." ||
        msg === "Pickup odometer is invalid."
      ) {
        return { message: msg, fieldErrors: { [odometerField]: msg } };
      }
      if (msg === "Starting KM must match the agreement.") {
        return { message: msg, fieldErrors: { startingKm: msg } };
      }
      if (
        msg === "Only an authorized admin can override configured rent." ||
        msg === "Rent rate cannot be below the vehicle's configured minimum rent." ||
        msg === "Booking total is too large."
      ) {
        return { message: msg, fieldErrors: { dailyRateBaisa: msg } };
      }
      if (msg === "Down payment cannot exceed rental total plus security deposit.") {
        return { message: msg, fieldErrors: { downPaymentBaisa: msg } };
      }
      if (msg === "Pickup date and time cannot be in the past.") {
        return { message: msg, fieldErrors: { startsAt: msg } };
      }
      if (
        msg === "The new return deadline must be in the future." ||
        msg === "Total rental duration cannot exceed 1,095 periods." ||
        msg === "Extension conflicts with another vehicle reservation."
      ) {
        return { message: msg, fieldErrors: { duration: msg } };
      }
      if (msg === "Return time must be between pickup and now in Oman time.") {
        return { message: msg, fieldErrors: { returnedAt: msg } };
      }
      if (
        msg === "Ending KM cannot be below the latest recorded vehicle KM." ||
        msg === "Ending KM cannot be below starting KM."
      ) {
        return { message: msg, fieldErrors: { endingKm: msg } };
      }
      if (
        msg === "Use a PNG, JPEG or WebP image up to 5 MB." ||
        msg === "The photo content does not match its image format."
      ) {
        return { message: msg, fieldErrors: { photo: msg } };
      }
      if (
        msg === "Before-rental evidence must be recorded before checkout." ||
        msg === "During-rental evidence requires an active rental." ||
        msg === "After-return evidence requires a returned rental."
      ) {
        return { message: msg, fieldErrors: { phase: msg } };
      }
      return { message: msg, fieldErrors: {} };
    }
  }
  return { message: fallback, fieldErrors: {} };
}

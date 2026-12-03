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

export function serviceErrorResult(
  error: unknown,
  fallback: string,
): { message: string; fieldErrors: FieldErrors } {
  const { code, constraint = "" } = dbErrorMeta(error);
  if (code === "23505" && constraint.includes("request")) {
    return {
      message: "Duplicate service request detected. Refresh and try again.",
      fieldErrors: {},
    };
  }
  if (code === "23505" && constraint.includes("in_progress")) {
    return {
      message: "This vehicle already has a service in progress.",
      fieldErrors: {},
    };
  }
  if (error instanceof Error && error.name !== "DrizzleQueryError") {
    const msg = error.message;
    if (msg === "Service out time cannot be in the future. Use Due Date to schedule future work.") {
      return { message: msg, fieldErrors: { outAt: msg } };
    }
    if (msg === "Completion must be between the service out time and now in Oman time.") {
      return { message: msg, fieldErrors: { completedAt: msg } };
    }
    if (msg === "KM reading cannot move the vehicle odometer backwards.") {
      return { message: msg, fieldErrors: { kmReading: msg } };
    }
    if (
      msg === "Service odometer readings cannot move backwards." ||
      msg === "Service KM cannot move the vehicle odometer backwards." ||
      msg === "Service reading cannot move service history backwards."
    ) {
      return { message: msg, fieldErrors: { serviceOdometerKm: msg } };
    }
    if (msg === "Select active staff assigned to this vehicle's branch.") {
      return { message: msg, fieldErrors: { staffId: msg } };
    }
    if (
      msg === "Customer booking must match this vehicle and its occupied rental period." ||
      msg === "Service By Customer requires an occupied booking and a completed service."
    ) {
      return { message: msg, fieldErrors: { rentalId: msg } };
    }
    if (msg === "Record the actual expense when service is completed.") {
      return { message: msg, fieldErrors: { cost: msg } };
    }
    if (
      msg === "Scheduled service requires a due date or due KM." ||
      msg === "Scheduled due date cannot be in the past."
    ) {
      return { message: msg, fieldErrors: { dueDate: msg } };
    }
    if (msg === "Scheduled due KM cannot be below the current odometer reading.") {
      return { message: msg, fieldErrors: { dueOdometerKm: msg } };
    }
    return { message: msg, fieldErrors: {} };
  }
  return { message: fallback, fieldErrors: {} };
}

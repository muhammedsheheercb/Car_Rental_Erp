"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rentalErrorResult } from "@/features/rentals/errors";
import { deleteBooking, updateBooking } from "@/features/rentals/lifecycle";
import { checkoutSchema, reservationSchema } from "@/features/rentals/schemas";
import { activateRental, createReservation } from "@/features/rentals/service";
import {
  type ActionState,
  actionError,
  formDataToObject,
  formDataToStringRecord,
  type MutationResult,
  zodErrorToResult,
} from "@/lib/action-state";
import { requireIdentity, requirePermission } from "@/lib/auth";

function revalidateRentalPaths(id?: string) {
  for (const locale of ["en", "ar"]) {
    for (const page of ["rentals", "fleet", "dashboard"]) revalidatePath(`/${locale}/${page}`);
    if (id) revalidatePath(`/${locale}/rentals/${id}`);
    revalidatePath(`/${locale}/operations`, "layout");
  }
}

export async function createReservationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const raw = formDataToObject(formData);
  const preserved = formDataToStringRecord(formData);
  const locale = raw.locale === "ar" ? "ar" : "en";
  try {
    const parsed = reservationSchema.safeParse(raw);
    if (!parsed.success) {
      const { message, fieldErrors } = zodErrorToResult(
        parsed.error,
        "Check the reservation details.",
      );
      return actionError(message, fieldErrors, preserved);
    }
    const actor = await requirePermission("rentals", "create", parsed.data.branchId);
    if (parsed.data.startsAt.getTime() < Date.now() - 15 * 60 * 1000) {
      return actionError(
        "Pickup date and time cannot be in the past.",
        { startsAt: "Pickup date and time cannot be in the past." },
        preserved,
      );
    }
    // Pass already-parsed DTO so reservationSchema is never parsed twice; service owns DB pricing/totals.
    await createReservation(parsed.data, actor);
  } catch (error) {
    if (error instanceof Error && "digest" in error) throw error;
    if (error instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(error, "Check the reservation details.");
      return actionError(message, fieldErrors, preserved);
    }
    const { message, fieldErrors } = rentalErrorResult(error, {
      fallback: "Could not create reservation.",
      odometerField: "pickupOdometerKm",
    });
    return actionError(message, fieldErrors, preserved);
  }
  revalidateRentalPaths();
  redirect(`/${locale}/rentals`);
}

export async function updateBookingAction(formData: FormData): Promise<MutationResult> {
  const actor = await requireIdentity();
  const raw = formDataToObject(formData);
  const id = typeof raw.rentalId === "string" ? raw.rentalId : "";
  try {
    await updateBooking(raw, actor);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(
        error,
        "Check the booking fields and try again.",
      );
      return { ok: false, message, fieldErrors };
    }
    const { message, fieldErrors } = rentalErrorResult(error, {
      fallback: "Could not update booking.",
      odometerField: "pickupOdometerKm",
    });
    return {
      ok: false,
      message,
      ...(Object.keys(fieldErrors).length ? { fieldErrors } : {}),
    };
  }
  revalidateRentalPaths(id);
  return { ok: true, message: "Booking updated successfully." };
}

export async function activateBookingAction(
  rentalId: string,
  startingKm: number,
): Promise<MutationResult> {
  const actor = await requireIdentity();
  const parsed = checkoutSchema.safeParse({ rentalId, startingKm });
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsed.error,
      "Enter a valid starting odometer reading.",
    );
    return { ok: false, message, fieldErrors };
  }
  try {
    await activateRental(parsed.data.rentalId, parsed.data.startingKm, actor);
  } catch (error) {
    const { message, fieldErrors } = rentalErrorResult(error, {
      fallback: "Could not start rental.",
      forbiddenMessage: "You do not have permission to start this rental.",
      odometerField: "startingKm",
    });
    return {
      ok: false,
      message,
      ...(Object.keys(fieldErrors).length ? { fieldErrors } : {}),
    };
  }
  revalidateRentalPaths(parsed.data.rentalId);
  return { ok: true, message: "Rental started (vehicle checked out)." };
}

export async function deleteBookingAction(rentalId: string): Promise<MutationResult> {
  const actor = await requireIdentity();
  try {
    await deleteBooking(rentalId, actor);
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error && error.message === "FORBIDDEN"
          ? "You do not have permission to delete this booking."
          : error instanceof Error && error.name !== "DrizzleQueryError"
            ? error.message
            : "Could not delete booking.",
    };
  }
  revalidateRentalPaths(rentalId);
  return { ok: true, message: "Booking deleted successfully." };
}

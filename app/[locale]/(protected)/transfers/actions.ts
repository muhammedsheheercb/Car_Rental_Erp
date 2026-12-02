"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { financialErrorResult } from "@/features/finance/errors";
import { swapVehicle } from "@/features/transfers/service";
import {
  type ActionState,
  actionError,
  actionSuccess,
  formDataToObject,
  formDataToStringRecord,
  zodErrorToResult,
} from "@/lib/action-state";
import { requireIdentity } from "@/lib/auth";

export async function transferAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireIdentity();
  const raw = formDataToObject(form);
  const preserved = formDataToStringRecord(form);
  try {
    await swapVehicle(raw, actor);
  } catch (e) {
    if (e instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(
        e,
        "Check the transfer fields and try again.",
      );
      return actionError(message, fieldErrors, preserved);
    }
    const { message, fieldErrors } = financialErrorResult(
      e,
      "Check the transfer fields and try again.",
    );
    return actionError(message, fieldErrors, preserved);
  }
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/transfers`);
    revalidatePath(`/${locale}/rentals`, "layout");
    revalidatePath(`/${locale}/fleet`);
    revalidatePath(`/${locale}/operations`, "layout");
    revalidatePath(`/${locale}/invoices`, "layout");
    revalidatePath(`/${locale}/ledger`, "layout");
  }
  return actionSuccess("Vehicle transferred. Booking and payment history retained.");
}

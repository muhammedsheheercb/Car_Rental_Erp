"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { financialErrorResult } from "@/features/finance/errors";
import {
  approveRefund,
  changeLegalFine,
  correctPayment,
  recordFine,
  recordPayment,
} from "@/features/finance/service";
import {
  type ActionState,
  actionError,
  actionSuccess,
  formDataToObject,
  formDataToStringRecord,
  zodErrorToResult,
} from "@/lib/action-state";
import { requireIdentity } from "@/lib/auth";

export async function financeAction(_previous: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireIdentity();
  const raw = formDataToObject(form);
  const preserved = formDataToStringRecord(form);
  try {
    switch (raw.operation) {
      case "payment":
        await recordPayment(raw, actor);
        break;
      case "refund":
        await approveRefund(raw, actor);
        break;
      case "correction":
        await correctPayment(raw, actor);
        break;
      case "fine":
        await recordFine(raw, actor);
        break;
      case "edit":
      case "delete":
        await changeLegalFine(raw, actor);
        break;
      default:
        return actionError("Unknown operation.");
    }
  } catch (e) {
    if (e instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(
        e,
        "Check required fields, amounts and dates.",
      );
      return actionError(message, fieldErrors, preserved);
    }
    const { message, fieldErrors } = financialErrorResult(e, "Unable to save this record.");
    return actionError(message, fieldErrors, preserved);
  }
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/finance`, "layout");
    revalidatePath(`/${locale}/rentals`, "layout");
    revalidatePath(`/${locale}/ledger`, "layout");
  }
  return actionSuccess("Saved successfully. History has been retained.");
}

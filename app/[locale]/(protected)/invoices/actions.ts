"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { financialErrorResult } from "@/features/finance/errors";
import { saveInvoice, voidInvoice } from "@/features/invoices/service";
import {
  type ActionState,
  actionError,
  actionSuccess,
  formDataToObject,
  formDataToStringRecord,
  zodErrorToResult,
} from "@/lib/action-state";
import { requireIdentity } from "@/lib/auth";

export async function invoiceAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireIdentity();
  const raw = formDataToObject(form);
  const preserved = formDataToStringRecord(form);
  const isVoid = raw.operation === "void";
  try {
    if (isVoid) await voidInvoice(raw, actor);
    else await saveInvoice(raw, actor);
  } catch (e) {
    if (e instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(
        e,
        "Check the invoice fields and try again.",
      );
      return actionError(message, fieldErrors, preserved);
    }
    const { message, fieldErrors } = financialErrorResult(
      e,
      "Check the invoice fields and try again.",
    );
    return actionError(message, fieldErrors, preserved);
  }
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/invoices`, "layout");
    revalidatePath(`/${locale}/rentals`, "layout");
    revalidatePath(`/${locale}/finance`, "layout");
    revalidatePath(`/${locale}/ledger`, "layout");
  }
  return actionSuccess(
    isVoid
      ? "Invoice voided. Financial history retained."
      : "Invoice saved. Financial history retained.",
  );
}

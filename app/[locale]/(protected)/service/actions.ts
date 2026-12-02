"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceErrorResult } from "@/features/maintenance/errors";
import { changeService, createService } from "@/features/maintenance/service";
import {
  type ActionState,
  actionError,
  actionSuccess,
  formDataToObject,
  formDataToStringRecord,
  zodErrorToResult,
} from "@/lib/action-state";
import { requireIdentity } from "@/lib/auth";

export async function serviceAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireIdentity();
  const raw = formDataToObject(form);
  const preserved = formDataToStringRecord(form);
  try {
    if (raw.operation === "update") await changeService(raw, actor);
    else await createService(raw, actor);
  } catch (e) {
    if (e instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(e, "Check service fields and try again.");
      return actionError(message, fieldErrors, preserved);
    }
    const { message, fieldErrors } = serviceErrorResult(e, "Check service fields and try again.");
    return actionError(message, fieldErrors, preserved);
  }
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/service`);
    revalidatePath(`/${locale}/near-to-service`);
    revalidatePath(`/${locale}/fleet`);
    revalidatePath(`/${locale}/operations`, "layout");
    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/transfers`);
  }
  return actionSuccess("Service saved. History retained.");
}

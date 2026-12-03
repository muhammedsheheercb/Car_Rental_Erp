"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rentalErrorResult } from "@/features/rentals/errors";
import {
  cancelAgreement,
  extendContract,
  recordDamage,
  returnContract,
} from "@/features/rentals/lifecycle";
import { checkoutSchema } from "@/features/rentals/schemas";
import { activateRental } from "@/features/rentals/service";
import {
  type ActionState,
  actionError,
  actionSuccess,
  formDataToObject,
  formDataToStringRecord,
  zodErrorToResult,
} from "@/lib/action-state";
import { requireIdentity } from "@/lib/auth";

async function refresh(id: string) {
  for (const locale of ["en", "ar"]) {
    for (const page of ["rentals", "fleet", "dashboard", `rentals/${id}`])
      revalidatePath(`/${locale}/${page}`);
    revalidatePath(`/${locale}/operations`, "layout");
  }
}

export async function rentalLifecycleAction(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await requireIdentity();
  const input = formDataToObject(form);
  const preserved = formDataToStringRecord(form);
  const id = typeof input.rentalId === "string" ? input.rentalId : "";
  try {
    switch (input.operation) {
      case "extend":
        await extendContract(input, actor);
        break;
      case "cancel":
        await cancelAgreement(input, actor);
        break;
      case "damage": {
        const file = form.get("photo");
        if (!(file instanceof File) || !file.size) {
          return actionError(
            "Photo evidence is required.",
            { photo: "Photo evidence is required." },
            preserved,
          );
        }
        await recordDamage(input, file, actor);
        break;
      }
      case "return":
        await returnContract(
          {
            rentalId: id,
            returnedAt: typeof input.returnedAt === "string" ? input.returnedAt : "",
            endingKm: typeof input.endingKm === "string" ? input.endingKm : "",
          },
          actor,
        );
        break;
      case "checkout": {
        const parsed = checkoutSchema.parse(input);
        await activateRental(parsed.rentalId, parsed.startingKm, actor);
        break;
      }
      default:
        return actionError("Unknown agreement action.");
    }
  } catch (error) {
    if (error instanceof Error && "digest" in error) throw error;
    if (error instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(
        error,
        "Check the required fields and values.",
      );
      return actionError(message, fieldErrors, preserved);
    }
    const { message, fieldErrors } = rentalErrorResult(error, {
      fallback: "Could not save the agreement change.",
      forbiddenMessage: "Access denied.",
      odometerField: "startingKm",
    });
    return actionError(message, fieldErrors, preserved);
  }
  await refresh(id);
  return actionSuccess("Agreement updated successfully.");
}

"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  passwordContainsUsername,
  settingsPasswordSchema,
  userPreferencesSchema,
} from "@/features/auth/schemas";
import { saveDocumentTerms } from "@/features/documents/settings";
import { saveFleetAlerts } from "@/features/maintenance/settings";
import { saveSignature } from "@/features/signatures/service";
import {
  type ActionState,
  actionError,
  actionSuccess,
  formDataToObject,
  formDataToStringRecord,
  zodErrorToResult,
} from "@/lib/action-state";
import { changePassword, requireIdentity } from "@/lib/auth";

const PREFS_COOKIE = "muscat_cars_prefs";

export async function settingsAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireIdentity();
  const raw = formDataToObject(form);
  const preserved = formDataToStringRecord(form, [
    "currentPassword",
    "newPassword",
    "confirmPassword",
  ]);
  const operation = raw.operation;
  let successMessage = "Settings saved.";
  try {
    if (operation === "signature") {
      const file = form.get("signature");
      if (!(file instanceof File) || !file.size) {
        return actionError("Draw a signature, take a photo, or upload a signature image.", {
          signature: "Draw a signature, take a photo, or upload a signature image.",
        });
      }
      await saveSignature(raw, file, actor);
      successMessage = "Signature saved.";
    } else if (operation === "alerts") {
      await saveFleetAlerts(raw, actor);
      successMessage = "Fleet alert thresholds saved.";
    } else if (operation === "document_terms") {
      await saveDocumentTerms(raw, actor);
      successMessage = "Receipt & document terms saved.";
    } else if (operation === "password") {
      const parsed = settingsPasswordSchema.safeParse(raw);
      if (!parsed.success) {
        const { message, fieldErrors } = zodErrorToResult(
          parsed.error,
          "Password must be at least 12 characters.",
        );
        return actionError(message, fieldErrors);
      }
      if (passwordContainsUsername(parsed.data.newPassword, actor.username)) {
        return actionError("Password cannot contain the username.", {
          newPassword: "Password cannot contain the username.",
        });
      }
      const updated = await changePassword(
        actor,
        parsed.data.currentPassword,
        parsed.data.newPassword,
      );
      if (!updated) {
        return actionError("Your current password is incorrect.", {
          currentPassword: "Your current password is incorrect.",
        });
      }
      successMessage = "Password updated successfully.";
    } else if (operation === "preferences") {
      const parsed = userPreferencesSchema.safeParse(raw);
      if (!parsed.success) {
        const { message, fieldErrors } = zodErrorToResult(
          parsed.error,
          "Select valid preference options.",
        );
        return actionError(message, fieldErrors, preserved);
      }
      const store = await cookies();
      store.set(PREFS_COOKIE, JSON.stringify(parsed.data), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 365 * 24 * 60 * 60,
      });
      successMessage = "Preferences saved.";
    } else {
      return actionError("Unknown settings operation.");
    }
  } catch (e) {
    if (e instanceof z.ZodError) {
      const { message, fieldErrors } = zodErrorToResult(
        e,
        "Check the settings fields and try again.",
      );
      return actionError(message, fieldErrors, preserved);
    }
    if (e instanceof Error && e.name !== "DrizzleQueryError") {
      const msg = e.message;
      if (
        operation === "signature" &&
        (msg === "Use a PNG, JPEG or WebP image up to 5 MB." ||
          msg === "The photo content does not match its image format.")
      ) {
        return actionError(msg, { signature: msg }, preserved);
      }
      if (
        msg === "FORBIDDEN" ||
        msg === "User not found." ||
        msg === "Select a valid signature image." ||
        msg === "You do not have permission to manage this signature." ||
        msg === "You do not have permission to update alert thresholds." ||
        msg === "You do not have permission to update document terms."
      ) {
        return actionError(
          msg === "FORBIDDEN" ? "You do not have permission to update these settings." : msg,
          {},
          preserved,
        );
      }
      return actionError("Could not save settings. Please try again.", {}, preserved);
    }
    return actionError("Check the settings fields and try again.", {}, preserved);
  }
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/settings`);
    revalidatePath(`/${locale}/settings/signature`);
    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/near-to-service`);
    revalidatePath(`/${locale}/expiry`);
    revalidatePath(`/${locale}/documents`, "layout");
  }
  return actionSuccess(successMessage);
}

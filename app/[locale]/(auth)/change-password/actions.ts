"use server";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { passwordContainsUsername, settingsPasswordSchema } from "@/features/auth/schemas";
import {
  type ActionState,
  actionError,
  formDataToObject,
  zodErrorToResult,
} from "@/lib/action-state";
import { changePassword, requireIdentity } from "@/lib/auth";

export async function changePasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const locale = (await getLocale()) === "ar" ? "ar" : "en";
  const user = await requireIdentity({ allowMustChangePassword: true, locale });
  const parsed = settingsPasswordSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsed.error,
      "Password must be at least 12 characters.",
    );
    return actionError(message, fieldErrors);
  }
  if (passwordContainsUsername(parsed.data.newPassword, user.username)) {
    return actionError("Password cannot contain the username.", {
      newPassword: "Password cannot contain the username.",
    });
  }
  if (!(await changePassword(user, parsed.data.currentPassword, parsed.data.newPassword))) {
    return actionError("Your current password is incorrect.", {
      currentPassword: "Your current password is incorrect.",
    });
  }
  redirect(`/${locale}/dashboard`);
}

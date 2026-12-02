"use server";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { loginSchema } from "@/features/auth/schemas";
import {
  type ActionState,
  actionError,
  formDataToObject,
  zodErrorToResult,
} from "@/lib/action-state";
import { login } from "@/lib/auth";

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const raw = formDataToObject(formData);
  const parsed = loginSchema.safeParse(raw);
  const preservedUsername = typeof raw.username === "string" ? raw.username : "";
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsed.error,
      "Enter a valid username and password.",
    );
    return actionError(message, fieldErrors, { username: preservedUsername });
  }
  const result = await login(parsed.data.username, parsed.data.password);
  if (!result.ok) {
    return actionError(result.error, {}, { username: preservedUsername });
  }
  const locale = (await getLocale()) === "ar" ? "ar" : "en";
  redirect(result.mustChangePassword ? `/${locale}/change-password` : `/${locale}/dashboard`);
}

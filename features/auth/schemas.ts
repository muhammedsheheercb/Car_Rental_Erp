import { z } from "zod";

const USERNAME_REGEX = /^[a-z0-9._-]{3,64}$/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters in credentials
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/;

export const usernameSchema = z
  .string({ error: "Username is required." })
  .trim()
  .min(1, "Username is required.")
  .toLowerCase()
  .regex(
    USERNAME_REGEX,
    "Username must be 3–64 lowercase letters, digits, dots, underscores, or hyphens.",
  );

export const strongPasswordSchema = z
  .string({ error: "Password must be at least 12 characters." })
  .min(1, "Password is required.")
  .refine((value) => value.trim().length > 0, "Password cannot be only spaces.")
  .refine((value) => value === value.trim(), "Password cannot start or end with spaces.")
  .refine(
    (value) => !CONTROL_CHARS_REGEX.test(value),
    "Password contains invalid control characters.",
  )
  .min(12, "Password must be at least 12 characters.")
  .max(128, "Password must be 128 characters or fewer.")
  .refine(
    (value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value),
    "Password must include uppercase, lowercase, and a number.",
  );

export function passwordContainsUsername(password: string, username: string): boolean {
  const normalized = username.trim().toLowerCase();
  return normalized.length >= 3 && password.toLowerCase().includes(normalized);
}

export const loginSchema = z.object({
  username: usernameSchema,
  password: z
    .string({ error: "Password is required." })
    .min(1, "Password is required.")
    .refine((value) => value.trim().length > 0, "Password cannot be only spaces.")
    .refine(
      (value) => !CONTROL_CHARS_REGEX.test(value),
      "Password contains invalid control characters.",
    )
    .max(128, "Password must be 128 characters or fewer."),
});

export const passwordSchema = z.object({
  currentPassword: z
    .string({ error: "Enter your current password." })
    .min(1, "Enter your current password.")
    .refine((value) => value.trim().length > 0, "Password cannot be only spaces.")
    .refine(
      (value) => !CONTROL_CHARS_REGEX.test(value),
      "Password contains invalid control characters.",
    )
    .max(128, "Password must be 128 characters or fewer."),
  newPassword: strongPasswordSchema,
});

export const settingsPasswordSchema = passwordSchema
  .extend({
    confirmPassword: z
      .string({ error: "Confirm your new password." })
      .min(1, "Confirm your new password.")
      .max(128, "Password must be 128 characters or fewer."),
  })
  .superRefine((value, ctx) => {
    if (value.newPassword !== value.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "New passwords do not match.",
      });
    }
    if (value.currentPassword === value.newPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "Choose a different password from your current password.",
      });
    }
  });

export const userPreferencesSchema = z.object({
  tableDensity: z.enum(["comfortable", "compact"]).default("comfortable"),
  dateFormat: z.enum(["DMY", "YMD"]).default("DMY"),
});

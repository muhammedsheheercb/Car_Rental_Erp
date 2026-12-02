import { z } from "zod";
import {
  passwordContainsUsername,
  strongPasswordSchema,
  usernameSchema,
} from "@/features/auth/schemas";
import {
  DIGIT_REGEX,
  HAS_AT_LEAST_TWO_LETTERS_REGEX,
  LOCATION_TEXT_REGEX,
  NAME_TEXT_REGEX,
  PERSON_NAME_REGEX,
  trimmed,
} from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters in display names
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/;

const PERMISSION_MODULES = new Set([
  "dashboard",
  "branches",
  "users",
  "fleet",
  "customers",
  "bookings",
  "rentals",
  "finance",
  "reports",
  "settings",
]);

const PERMISSION_ACTIONS = new Set([
  "create",
  "read",
  "update",
  "delete",
  "print",
  "export",
  "approve",
  "override_price",
]);

const permissionEntry = z.string().refine((value) => {
  const parts = value.split(":");
  if (parts.length !== 2) return false;
  const [mod, act] = parts;
  return PERMISSION_MODULES.has(mod) && PERMISSION_ACTIONS.has(act);
}, "Select valid module permissions.");

const displayNameField = trimmed("Display name is required.")
  .min(2, "Display name must be at least 2 characters.")
  .max(120, "Display name must be 120 characters or fewer.")
  .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Display name contains invalid characters.")
  .refine(
    (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
    "Display name must contain letters and cannot be numbers only.",
  )
  .refine(
    (value) => PERSON_NAME_REGEX.test(value),
    "Display name can only contain letters, spaces, dots, hyphens, and apostrophes.",
  );

export const branchCreateSchema = z.object({
  name: trimmed("Branch name is required.")
    .min(2, "Branch name must be at least 2 characters.")
    .max(120, "Branch name must be 120 characters or fewer.")
    .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Branch name contains invalid characters.")
    .refine(
      (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
      "Branch name must contain letters and cannot be numbers only.",
    )
    .refine((value) => NAME_TEXT_REGEX.test(value), "Branch name contains invalid characters."),
  location: trimmed("Branch location is required.")
    .min(2, "Branch location must be at least 2 characters.")
    .max(120, "Location must be 120 characters or fewer.")
    .refine(
      (value) => !CONTROL_CHARS_REGEX.test(value),
      "Branch location contains invalid characters.",
    )
    .refine(
      (value) => !DIGIT_REGEX.test(value) && HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
      "Branch location must contain letters only and cannot include numbers.",
    )
    .refine(
      (value) => LOCATION_TEXT_REGEX.test(value),
      "Branch location contains invalid characters.",
    ),
});

function refineRoleBranches(
  value: { role: "SUPER_ADMIN" | "ADMIN" | "USER"; branchIds: string[] },
  ctx: z.RefinementCtx,
) {
  if (value.role !== "SUPER_ADMIN" && value.branchIds.length === 0) {
    ctx.addIssue({
      code: "custom",
      path: ["branchIds"],
      message: "Assign at least one permitted branch.",
    });
  }
}

export const userSchema = z
  .object({
    username: usernameSchema,
    displayName: displayNameField,
    initialPassword: strongPasswordSchema,
    role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
    branchIds: z.array(z.uuid("Invalid record identifier.")).max(200),
    permissions: z.array(permissionEntry).max(100),
  })
  .superRefine((value, ctx) => {
    refineRoleBranches(value, ctx);
    if (passwordContainsUsername(value.initialPassword, value.username)) {
      ctx.addIssue({
        code: "custom",
        path: ["initialPassword"],
        message: "Password cannot contain the username.",
      });
    }
  });

export const userUpdateSchema = z
  .object({
    displayName: displayNameField,
    role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
    branchIds: z.array(z.uuid("Invalid record identifier.")).max(200),
    permissions: z.array(permissionEntry).max(100),
  })
  .superRefine(refineRoleBranches);

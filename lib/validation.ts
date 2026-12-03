export { userSchema, userUpdateSchema } from "@/features/admin/schemas";
export {
  loginSchema,
  passwordSchema,
  settingsPasswordSchema,
  userPreferencesSchema,
} from "@/features/auth/schemas";
export { blacklistEntrySchema, customerSchema } from "@/features/customers/schemas";
export { brandSchema, vehicleSchema } from "@/features/fleet/schemas";
export {
  bookingUpdateSchema,
  cancellationSchema,
  reservationSchema,
} from "@/features/rentals/schemas";
export {
  formatBranchBaseCode,
  isValidIsoDateString,
  MAX_MONEY_BAISA,
  normalizeMasterName,
  normalizeMobile,
  omanTodayIso,
  parseStrictDate,
  parseStrictIntegerValue,
  strictDefaultInt,
  strictInt,
  strictOptionalInt,
} from "@/lib/validation-primitives";

export function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

export function sanitizeReturnTo(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmedValue = raw.trim();
  if (!trimmedValue.startsWith("/") || trimmedValue.startsWith("//")) return undefined;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters and backslashes to prevent open redirects
  if (/[\u0000-\u001f\u007f\\]/.test(trimmedValue)) return undefined;
  try {
    const parsed = new URL(trimmedValue, "http://localhost");
    if (parsed.origin !== "http://localhost") return undefined;
    if (parsed.pathname.startsWith("//")) return undefined;
    if (!/^\/(en|ar)(\/|$)/.test(parsed.pathname)) return undefined;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return undefined;
  }
}

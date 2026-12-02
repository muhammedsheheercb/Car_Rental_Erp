import { z } from "zod";
import { parseOMR } from "@/features/finance/calculations";
import { formatOmanDateTime, parseOmanDateTime } from "@/features/rentals/booking-calculations";

export const MAX_MONEY_BAISA = 2_147_483_647;
export const MAX_ODOMETER_KM = 2_147_483_647;

export const HAS_LETTER_REGEX = /\p{L}/u;
export const HAS_AT_LEAST_TWO_LETTERS_REGEX = /\p{L}[\s\S]*\p{L}/u;
export const HAS_ALNUM_REGEX = /[\p{L}\p{N}]/u;
export const DIGIT_REGEX = /\p{N}/u;
export const NAME_TEXT_REGEX = /^[\p{L}\p{M}\p{N}\s.,،'&()/-]+$/u;
export const LOCATION_TEXT_REGEX = /^[\p{L}\p{M}\s.,،'&()/-]+$/u;
export const PERSON_NAME_REGEX = /^[\p{L}\p{M}\s.'-]+$/u;
export const COLOR_TEXT_REGEX = /^[\p{L}\p{M}\s/-]+$/u;
export const INSURANCE_COMPANY_REGEX = /^[\p{L}\p{M}\s.&-]+$/u;
export const INSURANCE_NUMBER_REGEX = /^[\p{L}\p{N}\s./_#-]+$/u;

const ARABIC_DIGIT_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

function normalizeIntegerString(raw: string): string | null {
  const ascii = raw.trim().replace(/[٠-٩۰-۹]/g, (digit) => ARABIC_DIGIT_MAP[digit] ?? digit);
  if (!ascii) return "";
  if (/^-?\d+$/.test(ascii)) return ascii;
  if (/^-?\d{1,3}(?:,\d{3})+$/.test(ascii)) return ascii.replaceAll(",", "");
  return null;
}

export const trimmed = (message = "This field is required.") => z.string().trim().min(1, message);

export function omanTodayIso(): string {
  return formatOmanDateTime(new Date()).slice(0, 10);
}

export function isValidIsoDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function parseStrictDate(value: unknown): Date | null {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return null;
    const year = value.getUTCFullYear();
    if (year < 1900 || year > 2100) return null;
    return value;
  }
  if (typeof value === "string") {
    const text = value.trim();
    if (!isValidIsoDateString(text)) return null;
    return new Date(`${text}T00:00:00.000Z`);
  }
  return null;
}

export function strictInt(
  min: number,
  max: number,
  message = "Enter a valid whole number within the allowed range.",
  requiredMessage = "This field is required.",
) {
  return z.preprocess(
    (value) => {
      if (typeof value === "number") return value;
      if (typeof value === "string") {
        const normalized = normalizeIntegerString(value);
        if (normalized === "") return undefined;
        if (normalized === null) return Number.NaN;
        return Number(normalized);
      }
      return value;
    },
    z
      .number({
        error: (issue) => (issue.input === undefined ? requiredMessage : message),
      })
      .int({ error: message })
      .min(min, message)
      .max(max, message),
  );
}

export function strictOptionalInt(
  min: number,
  max: number,
  message = "Enter a valid whole number within the allowed range.",
) {
  return z.preprocess(
    (value) =>
      value === undefined || value === null || (typeof value === "string" && value.trim() === "")
        ? undefined
        : value,
    strictInt(min, max, message).optional(),
  );
}

export function strictDefaultInt(
  min: number,
  max: number,
  defaultValue: number,
  message = "Enter a valid whole number within the allowed range.",
) {
  return z.preprocess(
    (value) =>
      value === undefined || value === null || (typeof value === "string" && value.trim() === "")
        ? defaultValue
        : value,
    strictInt(min, max, message),
  );
}

export function parseStrictIntegerValue(value: unknown, min: number, max: number): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= min && value <= max ? value : null;
  }
  if (typeof value === "string") {
    const normalized = normalizeIntegerString(value);
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
  }
  return null;
}

export const strictDate = z.unknown().transform((value, ctx) => {
  const parsed = parseStrictDate(value);
  if (!parsed) {
    ctx.addIssue({ code: "custom", message: "Enter a valid calendar date." });
    return z.NEVER;
  }
  return parsed;
});

export const optionalIsoDate = z
  .preprocess((v) => (v === null || v === undefined ? "" : v), z.string().trim())
  .refine((v) => v === "" || isValidIsoDateString(v), "Enter a valid calendar date.")
  .transform((v) => (v ? v : undefined));

export const optionalUuid = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.uuid("Invalid record identifier.").optional(),
);

export const omrAmount = z
  .string({ error: "Enter an OMR amount with at most three decimals." })
  .transform((value, ctx) => {
    try {
      return parseOMR(value);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message:
          error instanceof Error
            ? error.message
            : "Enter an OMR amount with at most three decimals.",
      });
      return z.NEVER;
    }
  });

export const optionalOmrAmount = z.preprocess(
  (value) =>
    value === undefined || value === null || (typeof value === "string" && value.trim() === "")
      ? undefined
      : value,
  omrAmount.optional(),
);

export function omanDateTime(message = "Enter a valid Oman date and time.") {
  return z
    .string({ error: message })
    .trim()
    .transform((value, ctx) => {
      try {
        return parseOmanDateTime(value);
      } catch {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
    });
}

export const optionalOmanDateTime = z.preprocess(
  (value) =>
    value === undefined || value === null || (typeof value === "string" && value.trim() === "")
      ? undefined
      : value,
  omanDateTime().optional(),
);

export const checkboxBoolean = z.preprocess(
  (value) => value === "on" || value === true || value === "true",
  z.boolean(),
);

export const paymentMethodSchema = z.enum(["CASH", "CARD", "BANK_TRANSFER"], {
  error: "Select a payment mode.",
});

export const pricingPeriodSchema = z.enum(["DAILY", "WEEKLY", "MONTHLY"], {
  error: "Invalid rental type.",
});

export function normalizeMobile(value: string): string {
  const trimmedValue = value.trim();
  const compact = trimmedValue.replace(/[\s-]+/g, "");
  if (/^[279]\d{7}$/.test(compact)) return `+968${compact}`;
  const omanPrefixed = compact.match(/^(?:\+968|00968)([279]\d{7})$/);
  if (omanPrefixed) return `+968${omanPrefixed[1]}`;
  return trimmedValue;
}

export function normalizeCodeIdentifier(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export const normalizeMasterName = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function formatBranchBaseCode(name: string): string {
  const stripped = name
    .toLocaleUpperCase()
    .trim()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 16);
  if (!stripped) return "BRANCH";
  if (stripped.length < 2) return `${stripped}-BR`;
  return stripped;
}

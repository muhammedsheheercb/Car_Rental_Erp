import { z } from "zod";
import {
  HAS_AT_LEAST_TWO_LETTERS_REGEX,
  NAME_TEXT_REGEX,
  normalizeCodeIdentifier,
  normalizeMobile,
  omanTodayIso,
  optionalIsoDate,
  strictDate,
  strictInt,
  trimmed,
} from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters in single-line customer fields
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: allow newlines/tabs in multi-line text while rejecting other ASCII control chars
const MULTILINE_CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const IDENTITY_CODE_REGEX = /^[A-Z0-9][A-Z0-9\s/-]{2,79}$/;

const requiredIdCode = (requiredMessage: string) =>
  trimmed(requiredMessage)
    .max(80)
    .transform(normalizeCodeIdentifier)
    .refine((value) => IDENTITY_CODE_REGEX.test(value), "Enter a valid identity document number.");

export const customerSchema = z
  .object({
    name: trimmed("Customer name is required.")
      .min(2, "Customer name must be at least 2 characters.")
      .max(160, "Customer name must be 160 characters or fewer.")
      .refine(
        (value) => !CONTROL_CHARS_REGEX.test(value),
        "Customer name contains invalid characters.",
      )
      .refine(
        (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
        "Customer name must contain letters and cannot be numbers only.",
      )
      .refine((value) => NAME_TEXT_REGEX.test(value), "Customer name contains invalid characters."),
    mobile: z
      .string({ error: "Mobile number is required." })
      .transform(normalizeMobile)
      .refine((v) => v.trim().length > 0, "Mobile number is required.")
      .refine((v) => !/\s/.test(v), "Mobile number cannot contain spaces.")
      .refine((v) => /^\d+$/.test(v), "Mobile number must contain digits only.")
      .refine(
        (v) => v.length >= 8 && v.length <= 15,
        "Mobile number must be between 8 and 15 digits.",
      ),
    email: trimmed("Email address is required.")
      .max(254, "Email address is too long.")
      .pipe(z.email("Enter a valid email address.")),
    address: trimmed("Address is required.")
      .min(2, "Address must be at least 2 characters.")
      .max(500, "Address must be 500 characters or fewer.")
      .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .refine(
        (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
        "Address must contain letters and cannot be numbers only.",
      ),
    remarks: trimmed("Remarks are required.")
      .max(2000)
      .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
    civilIdNumber: requiredIdCode("Civil ID number is required."),
    civilIdExpiry: strictDate,
    passportNumber: requiredIdCode("Passport number is required."),
    passportExpiry: strictDate,
    visaNumber: requiredIdCode("Visa number is required."),
    visaExpiry: strictDate,
    drivingLicenceNumber: trimmed("Driving licence number is required.")
      .max(80)
      .transform(normalizeCodeIdentifier)
      .refine((value) => IDENTITY_CODE_REGEX.test(value), "Enter a valid driving licence number."),
    drivingLicenceExpiry: strictDate,
    sponsorDetails: trimmed("Sponsor name/details are required.")
      .min(2, "Sponsor name/details must be at least 2 characters.")
      .max(500, "Sponsor name/details must be 500 characters or fewer.")
      .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .refine(
        (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
        "Sponsor name/details must contain letters and cannot be numbers only.",
      ),
  })
  .superRefine((value, ctx) => {
    const today = omanTodayIso();
    if (value.civilIdExpiry.toISOString().slice(0, 10) < today) {
      ctx.addIssue({
        code: "custom",
        path: ["civilIdExpiry"],
        message: "Civil ID expiry date cannot be in the past.",
      });
    }
    if (value.passportExpiry.toISOString().slice(0, 10) < today) {
      ctx.addIssue({
        code: "custom",
        path: ["passportExpiry"],
        message: "Passport expiry date cannot be in the past.",
      });
    }
    if (value.visaExpiry.toISOString().slice(0, 10) < today) {
      ctx.addIssue({
        code: "custom",
        path: ["visaExpiry"],
        message: "Visa expiry date cannot be in the past.",
      });
    }
    if (value.drivingLicenceExpiry.toISOString().slice(0, 10) < today) {
      ctx.addIssue({
        code: "custom",
        path: ["drivingLicenceExpiry"],
        message: "Driving licence expiry date cannot be in the past.",
      });
    }
  });

export const customerDocumentUploadSchema = z.object({
  customerId: z.uuid("Invalid customer identifier."),
  type: z.enum(["LICENCE_FRONT", "LICENCE_BACK", "SIGNATURE"], {
    error: "Invalid document type.",
  }),
  width: strictInt(1, 16384, "The document image is invalid."),
  height: strictInt(1, 16384, "The document image is invalid."),
});

const blacklistDatesShape = {
  reason: trimmed("Reason is required.")
    .max(300, "Reason must be 300 characters or fewer.")
    .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
  description: trimmed("Description is required.")
    .max(2000, "Description must be 2000 characters or fewer.")
    .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
  startsAt: optionalIsoDate,
  endsAt: optionalIsoDate,
};

function refineBlacklistDates(value: { startsAt?: string; endsAt?: string }, ctx: z.RefinementCtx) {
  if (value.startsAt && value.endsAt && value.endsAt < value.startsAt) {
    ctx.addIssue({
      code: "custom",
      path: ["endsAt"],
      message: "End date cannot be before start date.",
    });
  }
}

export const blacklistEntrySchema = z.object(blacklistDatesShape).superRefine(refineBlacklistDates);

export const blacklistCreateSchema = z
  .object({
    customerId: z.uuid("Search and select a customer first."),
    ...blacklistDatesShape,
  })
  .superRefine(refineBlacklistDates);

export const blacklistUpdateSchema = z
  .object({
    id: z.uuid("Invalid blacklist record."),
    ...blacklistDatesShape,
  })
  .superRefine(refineBlacklistDates);

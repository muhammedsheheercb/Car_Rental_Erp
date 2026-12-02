import { z } from "zod";
import { omanDateTime, omrAmount, paymentMethodSchema, trimmed } from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters in single-line financial fields
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: allow newlines/tabs in multi-line text while rejecting other ASCII control chars
const MULTILINE_CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const optionalReference = z
  .string()
  .trim()
  .max(120)
  .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
  .optional();

const optionalMultilineText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
    .optional();

const requiredMultilineText = (message: string, maxLength: number) =>
  trimmed(message)
    .max(maxLength)
    .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value.");

export const financePaymentSchema = z
  .object({
    rentalId: z.uuid("Invalid booking identifier."),
    requestId: z.uuid("Invalid record identifier."),
    kind: z.enum(["ADVANCE", "RECEIPT", "PAYBACK"]),
    amount: omrAmount,
    method: paymentMethodSchema,
    reference: optionalReference,
    remarks: optionalMultilineText(1000),
  })
  .refine((value) => value.amount > 0, {
    message: "Amount must be greater than zero.",
    path: ["amount"],
  });

export const refundSchema = z
  .object({
    rentalId: z.uuid("Invalid booking identifier."),
    requestId: z.uuid("Invalid record identifier."),
    amount: omrAmount,
    remarks: requiredMultilineText("Refund approval remarks are required.", 1000),
  })
  .refine((value) => value.amount > 0, {
    message: "Refund must be positive.",
    path: ["amount"],
  });

export const correctionSchema = z.object({
  paymentId: z.uuid("Invalid record identifier."),
  amount: omrAmount,
  method: paymentMethodSchema,
  remarks: requiredMultilineText("Correction reason is required.", 1000),
  reference: optionalReference,
});

export const fineSchema = z
  .object({
    rentalId: z.uuid("Invalid booking identifier."),
    requestId: z.uuid("Invalid record identifier."),
    kind: z.enum(["NORMAL", "LEGAL"]),
    dateFrom: omanDateTime("Enter a valid Oman date/time."),
    dateTo: omanDateTime("Enter a valid Oman date/time."),
    amount: omrAmount,
    details: requiredMultilineText("Fine details are required.", 2000),
    remarks: optionalMultilineText(1000),
  })
  .refine((value) => value.dateTo >= value.dateFrom, {
    message: "Date To cannot be before Date From.",
    path: ["dateTo"],
  })
  .refine((value) => value.amount > 0, {
    message: "Fine amount must be positive.",
    path: ["amount"],
  });

export const legalFineDeleteSchema = z.object({
  fineId: z.uuid("Invalid record identifier."),
  reason: requiredMultilineText("A correction/deletion reason is required.", 1000),
});

export const legalFineEditSchema = z
  .object({
    fineId: z.uuid("Invalid record identifier."),
    reason: requiredMultilineText("A correction/deletion reason is required.", 1000),
    dateFrom: omanDateTime("Enter a valid Oman date/time."),
    dateTo: omanDateTime("Enter a valid Oman date/time."),
    amount: omrAmount,
    details: requiredMultilineText("Fine details are required.", 2000),
    remarks: optionalMultilineText(1000),
  })
  .refine((value) => value.dateTo >= value.dateFrom, {
    message: "Date To cannot be before Date From.",
    path: ["dateTo"],
  })
  .refine((value) => value.amount > 0, {
    message: "Fine amount must be positive.",
    path: ["amount"],
  });

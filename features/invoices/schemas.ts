import { z } from "zod";
import { omrAmount, optionalUuid, paymentMethodSchema, trimmed } from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: allow newlines/tabs in multi-line text while rejecting other ASCII control chars
const MULTILINE_CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export const invoiceSaveSchema = z
  .object({
    rentalId: z.uuid("Invalid booking identifier."),
    requestId: z.uuid("Invalid record identifier."),
    invoiceId: optionalUuid,
    washing: omrAmount,
    petrol: omrAmount,
    discount: omrAmount,
    received: omrAmount,
    method: paymentMethodSchema,
    status: z.enum(["DRAFT", "FINALIZED"]),
    remarks: z
      .string()
      .trim()
      .max(1000)
      .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .default(""),
  })
  .superRefine((value, ctx) => {
    if (value.status === "DRAFT" && value.received > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["received"],
        message:
          "Draft invoices cannot collect money. Use Advance or Receipts, or finalize the invoice.",
      });
    }
  });

export const invoiceVoidSchema = z.object({
  invoiceId: z.uuid("Invalid record identifier."),
  reason: trimmed("A void reason is required.")
    .max(1000)
    .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
});

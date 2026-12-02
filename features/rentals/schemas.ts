import { z } from "zod";
import {
  checkboxBoolean,
  MAX_MONEY_BAISA,
  MAX_ODOMETER_KM,
  omanDateTime,
  optionalOmanDateTime,
  paymentMethodSchema,
  pricingPeriodSchema,
  strictInt,
  strictOptionalInt,
  trimmed,
} from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters in single-line rental fields
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: allow newlines/tabs in multi-line text while rejecting other ASCII control chars
const MULTILINE_CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const optionalMultilineText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
    .optional();

export const reservationSchema = z
  .object({
    customerId: z.uuid("Select a customer."),
    vehicleId: z.uuid("Select a vehicle."),
    branchId: z.uuid("Select an assigned branch."),
    pickupBranchId: z.uuid("Select an assigned branch."),
    returnBranchId: z.uuid("Select an assigned branch."),
    startsAt: omanDateTime("Enter a valid pickup date/time in Oman time."),
    rentDuration: strictInt(1, 365, "Duration must be between 1 and 365."),
    freeKm: strictInt(0, MAX_ODOMETER_KM, "Additional free km must be a whole number."),
    pickupOdometerKm: strictInt(0, MAX_ODOMETER_KM, "Enter a valid starting odometer reading."),
    openKm: checkboxBoolean,
    downPaymentBaisa: strictInt(0, MAX_MONEY_BAISA, "Down payment must be a valid whole amount."),
    paymentMode: paymentMethodSchema,
    pricingPeriod: pricingPeriodSchema,
    dailyRateBaisa: strictInt(0, MAX_MONEY_BAISA, "Rent amount must be a valid whole amount."),
    includedKm: strictInt(0, MAX_ODOMETER_KM),
    excessKmChargeBaisa: strictInt(0, MAX_MONEY_BAISA),
    lateFeeBaisa: strictInt(0, MAX_MONEY_BAISA),
    depositBaisa: strictInt(0, MAX_MONEY_BAISA, "Security deposit must be a valid whole amount."),
    notes: optionalMultilineText(1000),
  })
  .superRefine((value, ctx) => {
    const rentalTotal = value.dailyRateBaisa * value.rentDuration;
    const maxPayable = rentalTotal + value.depositBaisa;
    if (!Number.isSafeInteger(maxPayable) || maxPayable > MAX_MONEY_BAISA) {
      ctx.addIssue({
        code: "custom",
        path: ["dailyRateBaisa"],
        message: "Booking total is too large.",
      });
    } else if (value.downPaymentBaisa > maxPayable) {
      ctx.addIssue({
        code: "custom",
        path: ["downPaymentBaisa"],
        message: "Down payment cannot exceed rental total plus security deposit.",
      });
    }
    if (!value.openKm && value.includedKm + value.freeKm > MAX_ODOMETER_KM) {
      ctx.addIssue({
        code: "custom",
        path: ["freeKm"],
        message: "Additional free km must be a whole number.",
      });
    }
  });

export const bookingUpdateSchema = z.object({
  rentalId: z.uuid("Invalid booking identifier."),
  pickupBranchId: z.uuid("Select an assigned branch."),
  returnBranchId: z.uuid("Select an assigned branch."),
  startsAt: optionalOmanDateTime,
  pricingPeriod: pricingPeriodSchema.optional(),
  rentDuration: strictOptionalInt(1, 365, "Duration must be between 1 and 365."),
  pickupOdometerKm: strictOptionalInt(
    0,
    MAX_ODOMETER_KM,
    "Enter a valid starting odometer reading.",
  ),
  freeKm: strictInt(0, MAX_ODOMETER_KM, "Additional free km must be a whole number."),
  openKm: checkboxBoolean,
  notes: optionalMultilineText(1000),
});

export const checkoutSchema = z.object({
  rentalId: z.uuid("Invalid booking ID."),
  startingKm: strictInt(0, MAX_ODOMETER_KM, "Enter a valid starting odometer reading."),
});

export const extensionSchema = z.object({
  rentalId: z.uuid("Invalid booking ID."),
  duration: strictInt(1, 365, "Duration must be between 1 and 365."),
  remarks: trimmed("Remarks are required.")
    .max(1000)
    .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
});

export const returnSchema = z.object({
  rentalId: z.uuid("Invalid booking ID."),
  returnedAt: omanDateTime("Enter a valid Oman date and time."),
  endingKm: strictInt(0, MAX_ODOMETER_KM, "Enter a valid ending odometer reading."),
});

export const cancellationSchema = z
  .object({
    rentalId: z.uuid("Invalid booking ID."),
    confirmed: z.literal("on", { error: "Confirm Cancel Agreement." }),
    startingKm: strictInt(0, MAX_ODOMETER_KM, "Enter a valid starting odometer reading."),
    endingKm: strictInt(0, MAX_ODOMETER_KM, "Enter a valid ending odometer reading."),
    remarks: trimmed("Remarks are required.")
      .max(1000)
      .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
  })
  .refine((value) => value.endingKm >= value.startingKm, {
    message: "Ending KM cannot be below starting KM.",
    path: ["endingKm"],
  });

export const damageSchema = z.object({
  rentalId: z.uuid("Invalid booking ID."),
  phase: z.enum(["BEFORE_RENTAL", "DURING_RENTAL", "AFTER_RETURN"]),
  location: trimmed("Damage location is required.")
    .max(120)
    .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
  description: trimmed("Damage description is required.")
    .max(1000)
    .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
  remarks: optionalMultilineText(1000),
});

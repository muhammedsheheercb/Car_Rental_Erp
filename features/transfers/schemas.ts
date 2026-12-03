import { z } from "zod";
import {
  MAX_MONEY_BAISA,
  MAX_ODOMETER_KM,
  omanDateTime,
  omrAmount,
  paymentMethodSchema,
  strictInt,
  trimmed,
} from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: allow newlines/tabs in multi-line text while rejecting other ASCII control chars
const MULTILINE_CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const km = strictInt(0, MAX_ODOMETER_KM, "Enter a valid whole number within the allowed range.");

export const vehicleTransferSchema = z
  .object({
    rentalId: z.uuid("Invalid booking identifier."),
    newVehicleId: z.uuid("Select a vehicle."),
    requestId: z.uuid("Invalid record identifier."),
    transferredAt: omanDateTime("Enter a valid Oman date/time."),
    endingKm: km,
    newStartingKm: km,
    damage: omrAmount,
    washing: omrAmount,
    petrol: omrAmount,
    received: omrAmount,
    method: paymentMethodSchema,
    remarks: trimmed("Remarks are required.")
      .max(1000)
      .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
  })
  .superRefine((value, ctx) => {
    if (value.damage + value.washing + value.petrol > MAX_MONEY_BAISA) {
      ctx.addIssue({
        code: "custom",
        path: ["damage"],
        message: "Rental total is too large.",
      });
    }
  });

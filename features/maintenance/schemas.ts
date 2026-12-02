import { z } from "zod";
import {
  MAX_ODOMETER_KM,
  omanDateTime,
  optionalIsoDate,
  optionalOmanDateTime,
  optionalOmrAmount,
  optionalUuid,
  paymentMethodSchema,
  strictInt,
  strictOptionalInt,
  trimmed,
} from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: allow newlines/tabs in multi-line text while rejecting other ASCII control chars
const MULTILINE_CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const km = strictInt(0, MAX_ODOMETER_KM);
const optionalKm = strictOptionalInt(0, MAX_ODOMETER_KM);
const requiredRemarks = trimmed("Remarks are required.")
  .max(2000)
  .refine((value) => !MULTILINE_CONTROL_CHARS_REGEX.test(value), "Enter a valid value.");

export const serviceCreateSchema = z
  .object({
    vehicleId: z.uuid("Select a vehicle."),
    requestId: z.uuid("Invalid record identifier."),
    rentalId: optionalUuid,
    staffId: z.uuid("Select an active user."),
    serviceBy: z.enum(["COMPANY", "CUSTOMER"]),
    type: z.enum(["ENGINE", "GEAR_OIL", "OTHER"]),
    status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED"]),
    outAt: omanDateTime("Enter a valid Oman date/time."),
    completedAt: optionalOmanDateTime,
    kmReading: km,
    serviceOdometerKm: optionalKm,
    cost: optionalOmrAmount,
    paymentMode: paymentMethodSchema.default("CASH"),
    dueDate: optionalIsoDate,
    dueOdometerKm: optionalKm,
    remarks: requiredRemarks,
  })
  .superRefine((value, ctx) => {
    if (value.status === "COMPLETED") {
      if (value.serviceOdometerKm === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["serviceOdometerKm"],
          message: "Service completion odometer is required.",
        });
      } else if (value.serviceOdometerKm < value.kmReading) {
        ctx.addIssue({
          code: "custom",
          path: ["serviceOdometerKm"],
          message: "Service odometer readings cannot move backwards.",
        });
      }
      if (!value.completedAt) {
        ctx.addIssue({
          code: "custom",
          path: ["completedAt"],
          message: "Enter a valid completion date and time in Oman time.",
        });
      } else if (value.completedAt < value.outAt) {
        ctx.addIssue({
          code: "custom",
          path: ["completedAt"],
          message: "Completion must be between the service out time and now in Oman time.",
        });
      }
      if (value.cost === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["cost"],
          message: "Enter a valid service cost.",
        });
      }
    } else if (value.cost !== undefined && value.cost > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["cost"],
        message: "Record the actual expense when service is completed.",
      });
    }
    if (value.status === "SCHEDULED") {
      if (!value.dueDate && value.dueOdometerKm === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["dueDate"],
          message: "Scheduled service requires a due date or due KM.",
        });
      }
      if (value.dueOdometerKm !== undefined && value.dueOdometerKm < value.kmReading) {
        ctx.addIssue({
          code: "custom",
          path: ["dueOdometerKm"],
          message: "Scheduled due KM cannot be below the current odometer reading.",
        });
      }
    }
    if (value.serviceBy === "CUSTOMER" && (!value.rentalId || value.status !== "COMPLETED")) {
      ctx.addIssue({
        code: "custom",
        path: ["rentalId"],
        message: "Service By Customer requires an occupied booking and a completed service.",
      });
    }
  });

export const serviceUpdateSchema = z
  .object({
    serviceId: z.uuid("Invalid record identifier."),
    status: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"]),
    serviceOdometerKm: optionalKm,
    completedAt: optionalOmanDateTime,
    cost: optionalOmrAmount,
    paymentMode: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      paymentMethodSchema.optional(),
    ),
    remarks: requiredRemarks,
  })
  .superRefine((value, ctx) => {
    if (value.status === "COMPLETED") {
      if (value.serviceOdometerKm === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["serviceOdometerKm"],
          message: "Service completion odometer is required.",
        });
      }
      if (!value.completedAt) {
        ctx.addIssue({
          code: "custom",
          path: ["completedAt"],
          message: "Enter a valid completion date and time in Oman time.",
        });
      }
      if (value.cost === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["cost"],
          message: "Enter a valid service cost.",
        });
      }
      if (!value.paymentMode) {
        ctx.addIssue({
          code: "custom",
          path: ["paymentMode"],
          message: "Select a payment mode.",
        });
      }
    } else if (value.cost !== undefined && value.cost > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["cost"],
        message: "Record the actual expense when service is completed.",
      });
    }
  });

export const fleetAlertsSchema = z.object({
  nearServiceKm: strictInt(0, 100000, "Near service KM must be between 0 and 100,000."),
  expirySoonDays: strictInt(0, 3650, "Expiry warning days must be between 0 and 3,650."),
});

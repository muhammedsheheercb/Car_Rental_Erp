import { z } from "zod";
import {
  COLOR_TEXT_REGEX,
  HAS_ALNUM_REGEX,
  HAS_AT_LEAST_TWO_LETTERS_REGEX,
  HAS_LETTER_REGEX,
  INSURANCE_COMPANY_REGEX,
  INSURANCE_NUMBER_REGEX,
  MAX_MONEY_BAISA,
  MAX_ODOMETER_KM,
  NAME_TEXT_REGEX,
  normalizeCodeIdentifier,
  normalizeMasterName,
  omanTodayIso,
  strictDate,
  strictDefaultInt,
  strictInt,
  trimmed,
} from "@/lib/validation-primitives";

// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters in fleet text fields
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/;
const VEHICLE_CODE_REGEX = /^[A-Z0-9][A-Z0-9\s/-]{1,39}$/;
const SERIAL_CODE_REGEX = /^[A-Z0-9][A-Z0-9\s/-]{2,79}$/;

export const brandSchema = z
  .object({
    name: trimmed("This field is required.")
      .min(2, "Brand name must be at least 2 characters.")
      .max(100, "Brand name must be 100 characters or fewer.")
      .refine(
        (value) => !CONTROL_CHARS_REGEX.test(value),
        "Brand name contains invalid characters.",
      )
      .refine(
        (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
        "Brand name must contain letters and cannot be numbers only.",
      )
      .refine((value) => NAME_TEXT_REGEX.test(value), "Brand name contains invalid characters."),
    models: z
      .array(
        trimmed("This field is required.")
          .max(100, "Model name must be 100 characters or fewer.")
          .refine(
            (value) => !CONTROL_CHARS_REGEX.test(value),
            "Model name contains invalid characters.",
          ),
      )
      .min(1, "Enter at least one model.")
      .max(500, "Too many models in one request."),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    for (const [index, model] of value.models.entries()) {
      const normalized = normalizeMasterName(model);
      if (seen.has(normalized)) {
        ctx.addIssue({ code: "custom", path: ["models", index], message: "Duplicate model." });
      }
      seen.add(normalized);
    }
  });

const nonnegative = strictInt(0, MAX_ODOMETER_KM);
const nonnegativeBaisa = strictInt(0, MAX_MONEY_BAISA);

const vehiclePricingTierSchema = z.object({
  listRentBaisa: nonnegativeBaisa,
  minimumRentBaisa: nonnegativeBaisa,
  includedKm: nonnegative,
  excessKmChargeBaisa: nonnegativeBaisa,
});

export const vehicleSchema = z
  .object({
    vehicleNumber: z
      .string({ error: "Vehicle number must be at least 2 characters." })
      .trim()
      .min(2, "Vehicle number must be at least 2 characters.")
      .max(40, "Vehicle number must be 40 characters or fewer.")
      .transform(normalizeCodeIdentifier)
      .refine(
        (value) => VEHICLE_CODE_REGEX.test(value),
        "Vehicle number must contain valid letters or digits.",
      ),
    brandId: z.uuid("Select a vehicle brand."),
    modelId: z.uuid("Select a vehicle model."),
    branchId: z.uuid("Select an assigned branch."),
    year: strictInt(1980, 2100, "Year must be a whole number within the allowed range."),
    cylinderCount: strictInt(
      1,
      16,
      "Cylinder count must be a whole number within the allowed range.",
    ),
    color: trimmed()
      .min(2, "Vehicle color must be at least 2 characters.")
      .max(60)
      .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .refine(
        (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
        "Vehicle color must contain letters and cannot be numbers only.",
      )
      .refine(
        (value) => COLOR_TEXT_REGEX.test(value),
        "Vehicle color can only contain letters, spaces, hyphens, or slashes.",
      ),
    registrationNumber: trimmed()
      .max(40)
      .transform(normalizeCodeIdentifier)
      .refine((value) => VEHICLE_CODE_REGEX.test(value), "Enter a valid registration number."),
    fuelType: z.enum(["PETROL", "DIESEL", "HYBRID", "ELECTRIC"], {
      error: "Select a fuel type.",
    }),
    capacity: trimmed()
      .max(40)
      .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value."),
    gearbox: z.enum(["AUTOMATIC", "MANUAL"], { error: "Select a gearbox type." }),
    seatCount: strictInt(1, 80, "Seat count must be a whole number within the allowed range."),
    engineNumber: trimmed()
      .max(80)
      .transform(normalizeCodeIdentifier)
      .refine((value) => SERIAL_CODE_REGEX.test(value), "Enter a valid engine number."),
    chassisNumber: trimmed()
      .max(80)
      .transform(normalizeCodeIdentifier)
      .refine((value) => SERIAL_CODE_REGEX.test(value), "Enter a valid chassis number."),
    purchaseDate: strictDate,
    currentOdometerKm: strictInt(
      0,
      MAX_ODOMETER_KM,
      "Current odometer must be a whole number within the allowed range.",
    ),
    insuranceCompany: trimmed("Insurance company is required.")
      .max(100, "Insurance company must be 100 characters or fewer.")
      .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .refine(
        (value) => HAS_LETTER_REGEX.test(value),
        "Insurance company must contain at least one letter and cannot be numbers or symbols only.",
      )
      .refine(
        (value) => INSURANCE_COMPANY_REGEX.test(value),
        "Insurance company may only contain letters, spaces, dots, hyphens, and ampersands.",
      ),
    insuranceNumber: trimmed("Insurance number is required.")
      .max(80, "Insurance number must be 80 characters or fewer.")
      .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .refine(
        (value) => HAS_ALNUM_REGEX.test(value) && INSURANCE_NUMBER_REGEX.test(value),
        "Enter a valid insurance policy number.",
      ),
    insuranceValidUntil: strictDate,
    lastEngineServiceKm: strictInt(
      0,
      MAX_ODOMETER_KM,
      "Last engine service must be a whole number within the allowed range.",
    ),
    lastGearOilChangeKm: strictInt(
      0,
      MAX_ODOMETER_KM,
      "Last gear-oil change must be a whole number within the allowed range.",
    ),
    mulkiyaExpiryDate: strictDate,
    mulkiyaIssuingDetail: trimmed("Mulkiya issuing detail is required.")
      .min(2, "Mulkiya issuing detail must be at least 2 characters.")
      .max(100, "Mulkiya issuing detail must be 100 characters or fewer.")
      .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .refine(
        (value) => HAS_AT_LEAST_TWO_LETTERS_REGEX.test(value),
        "Mulkiya issuing detail must contain letters and cannot be numbers only.",
      ),
    engineServiceIntervalKm: strictInt(
      1,
      MAX_ODOMETER_KM,
      "Engine service interval must be a whole number within the allowed range.",
    ),
    gearOilIntervalKm: strictInt(
      1,
      MAX_ODOMETER_KM,
      "Gear-oil interval must be a whole number within the allowed range.",
    ),
    daily: vehiclePricingTierSchema,
    weekly: vehiclePricingTierSchema,
    monthly: vehiclePricingTierSchema,
    lateFeeBaisa: nonnegativeBaisa,
    lateGraceMinutes: strictDefaultInt(
      0,
      120,
      60,
      "Free late grace must be a whole number between 0 and 120 minutes.",
    ),
    lateWindowHours: strictDefaultInt(
      0,
      20,
      4,
      "Chargeable hourly window must be a whole number between 0 and 20 hours.",
    ),
    overdueFineBaisa: strictDefaultInt(0, MAX_MONEY_BAISA, 5000),
    overrideReason: z
      .string()
      .trim()
      .max(500)
      .refine((value) => !CONTROL_CHARS_REGEX.test(value), "Enter a valid value.")
      .optional(),
  })
  .superRefine((value, ctx) => {
    const today = omanTodayIso();
    const maxYear = Number(today.slice(0, 4)) + 1;
    if (value.year > maxYear) {
      ctx.addIssue({
        code: "custom",
        path: ["year"],
        message: "Vehicle year cannot exceed next calendar year.",
      });
    }
    if (value.purchaseDate.toISOString().slice(0, 10) > today) {
      ctx.addIssue({
        code: "custom",
        path: ["purchaseDate"],
        message: "Purchase date cannot be in the future.",
      });
    }
    if (value.insuranceValidUntil < value.purchaseDate) {
      ctx.addIssue({
        code: "custom",
        path: ["insuranceValidUntil"],
        message: "Insurance date must follow purchase date.",
      });
    } else if (value.insuranceValidUntil.toISOString().slice(0, 10) < today) {
      ctx.addIssue({
        code: "custom",
        path: ["insuranceValidUntil"],
        message: "Insurance valid until date cannot be in the past.",
      });
    }
    if (value.mulkiyaExpiryDate < value.purchaseDate) {
      ctx.addIssue({
        code: "custom",
        path: ["mulkiyaExpiryDate"],
        message: "Mulkiya expiry date must follow purchase date.",
      });
    }
    if (value.lastEngineServiceKm > value.currentOdometerKm) {
      ctx.addIssue({
        code: "custom",
        path: ["lastEngineServiceKm"],
        message: "Cannot exceed current odometer.",
      });
    }
    if (value.lastGearOilChangeKm > value.currentOdometerKm) {
      ctx.addIssue({
        code: "custom",
        path: ["lastGearOilChangeKm"],
        message: "Cannot exceed current odometer.",
      });
    }
    const belowMinimum = [value.daily, value.weekly, value.monthly].some(
      (price) => price.listRentBaisa < price.minimumRentBaisa,
    );
    if (belowMinimum && !value.overrideReason?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["overrideReason"],
        message: "A price override reason is required.",
      });
    }
  });

export const vehicleImageUploadSchema = z.object({
  vehicleId: z.uuid("Invalid vehicle."),
  width: strictInt(1, 16384, "The vehicle image dimensions are invalid."),
  height: strictInt(1, 16384, "The vehicle image dimensions are invalid."),
});

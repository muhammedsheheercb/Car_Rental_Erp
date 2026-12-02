import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { branchCreateSchema, userSchema, userUpdateSchema } from "@/features/admin/schemas";
import { loginSchema, settingsPasswordSchema } from "@/features/auth/schemas";
import { blacklistCreateSchema, blacklistUpdateSchema } from "@/features/customers/schemas";
import {
  correctionSchema,
  financePaymentSchema,
  fineSchema,
  legalFineDeleteSchema,
  legalFineEditSchema,
  refundSchema,
} from "@/features/finance/schemas";
import { brandSchema, vehicleSchema } from "@/features/fleet/schemas";
import { invoiceSaveSchema, invoiceVoidSchema } from "@/features/invoices/schemas";
import {
  fleetAlertsSchema,
  serviceCreateSchema,
  serviceUpdateSchema,
} from "@/features/maintenance/schemas";
import {
  actionError,
  actionSuccess,
  formDataToObject,
  formDataToStringRecord,
  INITIAL_ACTION_STATE,
  validateWithSchema,
  zodErrorToResult,
} from "@/lib/action-state";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";

describe("Validation Architecture — Helpers & Contracts", () => {
  it("extracts multi-value arrays and safely ignores File entries in formDataToObject", () => {
    const fd = new FormData();
    fd.append("username", "ops_user");
    fd.append("branchIds", UUID_1);
    fd.append("branchIds", UUID_2);
    fd.append("permissions", "rentals:read");
    fd.append("permissions", "rentals:create");
    fd.append("photo", new File(["abc"], "photo.png", { type: "image/png" }));

    const parsed = formDataToObject(fd, { arrays: ["branchIds", "permissions"] });
    expect(parsed).toEqual({
      username: "ops_user",
      branchIds: [UUID_1, UUID_2],
      permissions: ["rentals:read", "rentals:create"],
    });
    expect("photo" in parsed).toBe(false);
  });

  it("preserves string fields while stripping sensitive keys in formDataToStringRecord", () => {
    const fd = new FormData();
    fd.set("username", "manager");
    fd.set("password", "SuperSecret123!");
    fd.set("confirmPassword", "SuperSecret123!");
    fd.set("file", new File(["x"], "sig.png", { type: "image/png" }));

    const record = formDataToStringRecord(fd, ["password", "confirmPassword"]);
    expect(record).toEqual({ username: "manager" });
  });

  it("builds consistent ActionState helpers", () => {
    expect(INITIAL_ACTION_STATE).toEqual({
      status: "idle",
      error: "",
      message: "",
      fieldErrors: {},
    });
    expect(actionError("Bad input.", { name: "Required." }, { name: "" })).toEqual({
      status: "error",
      error: "Bad input.",
      message: "",
      fieldErrors: { name: "Required." },
      values: { name: "" },
    });
    expect(actionSuccess("Saved.", UUID_1)).toEqual({
      status: "success",
      error: "",
      message: "Saved.",
      fieldErrors: {},
      id: UUID_1,
    });
  });

  it("flattens flat and nested Zod v4 issues via zodErrorToResult", () => {
    const brandFail = brandSchema.safeParse({ name: "", models: ["Camry", "camry"] });
    expect(brandFail.success).toBe(false);
    if (!brandFail.success) {
      const res = zodErrorToResult(brandFail.error, "Fallback.");
      expect(res.fieldErrors.name).toBe("This field is required.");
      expect(res.fieldErrors["models.1"]).toBe("Duplicate model.");
    }

    const vehicleFail = vehicleSchema.safeParse({
      vehicleNumber: "A",
      brandId: "bad",
      modelId: "bad",
      branchId: "bad",
      year: "1800",
      cylinderCount: "0",
      color: "",
      registrationNumber: "",
      fuelType: "PETROL",
      capacity: "",
      gearbox: "AUTOMATIC",
      seatCount: "99",
      engineNumber: "",
      chassisNumber: "",
      purchaseDate: "2026-01-01",
      currentOdometerKm: "-5",
      insuranceCompany: "Test",
      insuranceNumber: "123",
      insuranceValidUntil: "2026-12-31",
      lastEngineServiceKm: "0",
      lastGearOilChangeKm: "0",
      mulkiyaExpiryDate: "2026-12-31",
      mulkiyaIssuingDetail: "ROP Muscat",
      engineServiceIntervalKm: "10000",
      gearOilIntervalKm: "50000",
      daily: {
        listRentBaisa: "abc",
        minimumRentBaisa: "0",
        includedKm: "0",
        excessKmChargeBaisa: "0",
      },
      weekly: {
        listRentBaisa: "0",
        minimumRentBaisa: "0",
        includedKm: "0",
        excessKmChargeBaisa: "0",
      },
      monthly: {
        listRentBaisa: "0",
        minimumRentBaisa: "0",
        includedKm: "0",
        excessKmChargeBaisa: "0",
      },
      lateFeeBaisa: "0",
    });
    expect(vehicleFail.success).toBe(false);
    if (!vehicleFail.success) {
      const res = zodErrorToResult(vehicleFail.error, "Invalid values.");
      expect(res.fieldErrors.vehicleNumber).toBe("Vehicle number must be at least 2 characters.");
      expect(res.fieldErrors.year).toBe("Year must be a whole number within the allowed range.");
      expect(res.fieldErrors.cylinderCount).toBe(
        "Cylinder count must be a whole number within the allowed range.",
      );
      expect(res.fieldErrors.seatCount).toBe(
        "Seat count must be a whole number within the allowed range.",
      );
      expect(res.fieldErrors.currentOdometerKm).toBe(
        "Current odometer must be a whole number within the allowed range.",
      );
      expect(res.fieldErrors["daily.listRentBaisa"]).toBe(
        "Enter a valid whole number within the allowed range.",
      );
    }
  });
});

describe("Validation Architecture — Client-Safety & Declarative Guarantees", () => {
  it("keeps all shared schema modules free of server-only and database imports", () => {
    const sharedModules = [
      "lib/validation-primitives.ts",
      "lib/action-state.ts",
      "features/auth/schemas.ts",
      "features/admin/schemas.ts",
      "features/fleet/schemas.ts",
      "features/customers/schemas.ts",
      "features/rentals/schemas.ts",
      "features/finance/schemas.ts",
      "features/invoices/schemas.ts",
      "features/transfers/schemas.ts",
      "features/maintenance/schemas.ts",
      "features/signatures/schemas.ts",
    ];
    for (const rel of sharedModules) {
      const src = readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(src, `${rel} must not import server-only`).not.toContain('"server-only"');
      expect(src, `${rel} must not import @/db`).not.toContain("@/db");
    }
  });

  it("ensures TrimmedForm uses declarative React state with zero imperative DOM creation", () => {
    const src = readFileSync(path.join(process.cwd(), "components/trimmed-form.tsx"), "utf8");
    expect(src).not.toContain("document.createElement");
    expect(src).not.toContain("parentElement");
    expect(src).not.toContain("appendChild");
    expect(src).not.toContain("data-validation-message");
  });
});

describe("Validation Architecture — Domain Schema Field Error Paths", () => {
  it("enforces field-level errors on auth & admin schemas including non-Super-Admin branches", () => {
    const loginRes = validateWithSchema(loginSchema, { username: "", password: "" });
    expect(loginRes.ok).toBe(false);
    if (!loginRes.ok) {
      expect(loginRes.fieldErrors.username).toBe("Username is required.");
      expect(loginRes.fieldErrors.password).toBe("Password is required.");
    }

    const pwRes = validateWithSchema(settingsPasswordSchema, {
      currentPassword: "SamePassword123!",
      newPassword: "SamePassword123!",
      confirmPassword: "DifferentPassword123!",
    });
    expect(pwRes.ok).toBe(false);
    if (!pwRes.ok) {
      expect(pwRes.fieldErrors.newPassword).toBe(
        "Choose a different password from your current password.",
      );
      expect(pwRes.fieldErrors.confirmPassword).toBe("New passwords do not match.");
    }

    const branchRes = validateWithSchema(branchCreateSchema, { name: "  ", location: " " });
    expect(branchRes.ok).toBe(false);
    if (!branchRes.ok) {
      expect(branchRes.fieldErrors.name).toBe("Branch name is required.");
      expect(branchRes.fieldErrors.location).toBe("Branch location is required.");
    }

    const userNoBranch = validateWithSchema(userSchema, {
      username: "branch_staff",
      displayName: "Staff Member",
      initialPassword: "StrongPassword123!",
      role: "USER",
      branchIds: [],
      permissions: [],
    });
    expect(userNoBranch.ok).toBe(false);
    if (!userNoBranch.ok) {
      expect(userNoBranch.fieldErrors.branchIds).toBe("Assign at least one permitted branch.");
    }

    const superAdminNoBranch = validateWithSchema(userUpdateSchema, {
      displayName: "Super Admin",
      role: "SUPER_ADMIN",
      branchIds: [],
      permissions: [],
    });
    expect(superAdminNoBranch.ok).toBe(true);
  });

  it("enforces field-level errors on invoices, finance, service, alerts, and blacklist schemas", () => {
    const draftInv = validateWithSchema(invoiceSaveSchema, {
      rentalId: UUID_1,
      requestId: UUID_2,
      washing: "0",
      petrol: "0",
      discount: "0",
      received: "10.000",
      method: "CASH",
      status: "DRAFT",
      remarks: "",
    });
    expect(draftInv.ok).toBe(false);
    if (!draftInv.ok) {
      expect(draftInv.fieldErrors.received).toBe(
        "Draft invoices cannot collect money. Use Advance or Receipts, or finalize the invoice.",
      );
    }

    const voidInv = validateWithSchema(invoiceVoidSchema, { invoiceId: UUID_1, reason: "  " });
    expect(voidInv.ok).toBe(false);
    if (!voidInv.ok) {
      expect(voidInv.fieldErrors.reason).toBe("A void reason is required.");
    }

    const payRes = validateWithSchema(financePaymentSchema, {
      rentalId: UUID_1,
      requestId: UUID_2,
      kind: "RECEIPT",
      amount: "0",
      method: "CASH",
    });
    expect(payRes.ok).toBe(false);
    if (!payRes.ok) expect(payRes.fieldErrors.amount).toBe("Amount must be greater than zero.");

    const refundRes = validateWithSchema(refundSchema, {
      rentalId: UUID_1,
      requestId: UUID_2,
      amount: "5",
      remarks: " ",
    });
    expect(refundRes.ok).toBe(false);
    if (!refundRes.ok) {
      expect(refundRes.fieldErrors.remarks).toBe("Refund approval remarks are required.");
    }

    const corrRes = validateWithSchema(correctionSchema, {
      paymentId: UUID_1,
      amount: "5",
      method: "CASH",
      remarks: "",
    });
    expect(corrRes.ok).toBe(false);
    if (!corrRes.ok) expect(corrRes.fieldErrors.remarks).toBe("Correction reason is required.");

    const fineRes = validateWithSchema(fineSchema, {
      rentalId: UUID_1,
      requestId: UUID_2,
      kind: "NORMAL",
      dateFrom: "2026-06-10T10:00",
      dateTo: "2026-06-09T10:00",
      amount: "10",
      details: "",
    });
    expect(fineRes.ok).toBe(false);
    if (!fineRes.ok) {
      expect(fineRes.fieldErrors.details).toBe("Fine details are required.");
    }

    const editFineRes = validateWithSchema(legalFineEditSchema, {
      fineId: UUID_1,
      reason: "",
      dateFrom: "2026-06-10T10:00",
      dateTo: "2026-06-10T12:00",
      amount: "10",
      details: "Speeding",
    });
    expect(editFineRes.ok).toBe(false);
    if (!editFineRes.ok) {
      expect(editFineRes.fieldErrors.reason).toBe("A correction/deletion reason is required.");
    }

    const delFineRes = validateWithSchema(legalFineDeleteSchema, { fineId: UUID_1, reason: "" });
    expect(delFineRes.ok).toBe(false);
    if (!delFineRes.ok) {
      expect(delFineRes.fieldErrors.reason).toBe("A correction/deletion reason is required.");
    }

    const svcRes = validateWithSchema(serviceCreateSchema, {
      vehicleId: UUID_1,
      requestId: UUID_2,
      staffId: UUID_3,
      serviceBy: "COMPANY",
      type: "ENGINE",
      status: "SCHEDULED",
      outAt: "2026-06-10T10:00",
      kmReading: "10000",
      remarks: "Scheduled oil change",
    });
    expect(svcRes.ok).toBe(false);
    if (!svcRes.ok) {
      expect(svcRes.fieldErrors.dueDate).toBe("Scheduled service requires a due date or due KM.");
    }

    const svcUpd = validateWithSchema(serviceUpdateSchema, {
      serviceId: UUID_1,
      status: "COMPLETED",
      remarks: "Done",
    });
    expect(svcUpd.ok).toBe(false);
    if (!svcUpd.ok) {
      expect(svcUpd.fieldErrors.serviceOdometerKm).toBe("Service completion odometer is required.");
      expect(svcUpd.fieldErrors.completedAt).toBe(
        "Enter a valid completion date and time in Oman time.",
      );
      expect(svcUpd.fieldErrors.cost).toBe("Enter a valid service cost.");
      expect(svcUpd.fieldErrors.paymentMode).toBe("Select a payment mode.");
    }

    const alertsRes = validateWithSchema(fleetAlertsSchema, {
      nearServiceKm: "200000",
      expirySoonDays: "4000",
    });
    expect(alertsRes.ok).toBe(false);
    if (!alertsRes.ok) {
      expect(alertsRes.fieldErrors.nearServiceKm).toBe(
        "Near service KM must be between 0 and 100,000.",
      );
      expect(alertsRes.fieldErrors.expirySoonDays).toBe(
        "Expiry warning days must be between 0 and 3,650.",
      );
    }

    const blCreate = validateWithSchema(blacklistCreateSchema, {
      customerId: "",
      reason: " ",
      description: " ",
      startsAt: "2026-06-10",
      endsAt: "2026-06-01",
    });
    expect(blCreate.ok).toBe(false);
    if (!blCreate.ok) {
      expect(blCreate.fieldErrors.customerId).toBe("Search and select a customer first.");
      expect(blCreate.fieldErrors.reason).toBe("Reason is required.");
      expect(blCreate.fieldErrors.description).toBe("Description is required.");
    }

    const blUpdate = validateWithSchema(blacklistUpdateSchema, {
      id: UUID_1,
      reason: "Unpaid",
      description: "Multiple invoices",
      startsAt: "2026-06-10",
      endsAt: "2026-06-01",
    });
    expect(blUpdate.ok).toBe(false);
    if (!blUpdate.ok) {
      expect(blUpdate.fieldErrors.endsAt).toBe("End date cannot be before start date.");
    }
  });
});

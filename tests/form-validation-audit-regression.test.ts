import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseOMR } from "@/features/finance/calculations";
import { REPORT_CATALOG } from "@/features/reports/definitions";
import type { Identity } from "@/lib/auth";
import { translateValidation } from "@/lib/i18n-helpers";
import { validateEvidencePhoto } from "@/lib/image-file";
import {
  bookingUpdateSchema,
  customerSchema,
  formatBranchBaseCode,
  isValidIsoDateString,
  MAX_MONEY_BAISA,
  normalizeMobile,
  omanTodayIso,
  parseStrictDate,
  parseStrictIntegerValue,
  sanitizeReturnTo,
  settingsPasswordSchema,
  strictDefaultInt,
  strictInt,
  strictOptionalInt,
  userSchema,
  vehicleSchema,
} from "@/lib/validation";
import arMessages from "@/messages/ar.json";

const fixture = vi.hoisted(() => ({
  reads: [] as unknown[][],
  writes: [] as { table: unknown; value: Record<string, unknown> }[],
  identity: null as Identity | null,
  truncatedReport: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  getIdentity: async () => fixture.identity,
  can: (actor: Identity, module: string, action: string, branchId?: string) =>
    actor.role === "SUPER_ADMIN" ||
    ((!branchId || actor.branchIds.includes(branchId)) &&
      actor.permissions.has(`${module}:${action}`)),
}));
vi.mock("@/features/reports/service", () => ({
  loadReport: async () => ({
    definition: REPORT_CATALOG["invoice-list"],
    columns: [
      { key: "invoice", label: "Invoice #" },
      { key: "customer", label: "Customer" },
      { key: "total", label: "Grand Total" },
    ],
    rows: [
      {
        id: "inv-1",
        cells: {
          invoice: { text: "INV-2026-001" },
          customer: { text: "Ahmed" },
          total: { text: "OMR 50.000" },
        },
      },
    ],
    summary: [],
    totalRows: fixture.truncatedReport ? 12_500 : 1,
    page: 1,
    totalPages: 1,
    pageSize: 15,
    truncated: fixture.truncatedReport,
    branches: [],
    filters: {
      report: "invoice-list",
      q: "",
      branchId: "",
      status: "ALL",
      paymentMode: "ALL",
      from: "",
      to: "",
    },
  }),
}));
vi.mock("@/db/client", () => {
  const select = () => {
    const rows = fixture.reads.shift() ?? [];
    const q = {
      from: () => q,
      innerJoin: () => q,
      leftJoin: () => q,
      where: () => q,
      orderBy: () => q,
      limit: () => q,
      for: () => Promise.resolve(rows),
      // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle query mock
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(rows).then(resolve),
    };
    return q;
  };
  return {
    db: {
      select,
      insert: (table: unknown) => ({
        values: (value: Record<string, unknown>) => ({
          onConflictDoUpdate: async () => {
            fixture.writes.push({ table, value });
          },
          returning: async () => {
            fixture.writes.push({ table, value });
            return [{ ...value, id: "00000000-0000-4000-8000-000000000999" }];
          },
        }),
      }),
      transaction: async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          select,
          update: (table: unknown) => ({
            set: (value: Record<string, unknown>) => ({
              where: () => ({
                returning: async () => {
                  fixture.writes.push({ table, value });
                  return [{ id: "00000000-0000-4000-8000-000000000501", ...value }];
                },
                // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle update mock
                then: (resolve: (v: unknown) => unknown) => {
                  fixture.writes.push({ table, value });
                  return Promise.resolve([{ id: "updated", ...value }]).then(resolve);
                },
              }),
            }),
          }),
          insert: (table: unknown) => ({
            values: (value: Record<string, unknown>) => ({
              returning: async () => {
                fixture.writes.push({ table, value });
                return [{ id: "00000000-0000-4000-8000-000000000999", ...value }];
              },
              // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle insert mock
              then: (resolve: (v: unknown) => unknown) => {
                fixture.writes.push({ table, value });
                return Promise.resolve([{ id: "inserted", ...value }]).then(resolve);
              },
            }),
          }),
        }),
    },
  };
});

import { GET as exportReportGet } from "@/app/api/reports/export/route";
import { changeService } from "@/features/maintenance/service";
import { saveFleetAlerts } from "@/features/maintenance/settings";

const ID1 = "00000000-0000-4000-8000-000000000001";
const ID2 = "00000000-0000-4000-8000-000000000002";
const BRANCH_A = "00000000-0000-4000-8000-000000000101";
const BRANCH_B = "00000000-0000-4000-8000-000000000102";

const superAdmin: Identity = {
  id: ID1,
  username: "owner",
  displayName: "Owner",
  role: "SUPER_ADMIN",
  branchIds: [],
  permissions: new Set(),
  mustChangePassword: false,
};

const validVehiclePayload = () => ({
  vehicleNumber: "VH-900",
  brandId: ID1,
  modelId: ID2,
  branchId: BRANCH_A,
  year: new Date().getUTCFullYear(),
  cylinderCount: 4,
  color: "Silver",
  registrationNumber: "OM-9988",
  fuelType: "PETROL" as const,
  capacity: "2.0L",
  gearbox: "AUTOMATIC" as const,
  seatCount: 5,
  engineNumber: "ENG-9988",
  chassisNumber: "CHS-9988",
  purchaseDate: "2024-05-10",
  currentOdometerKm: 15_000,
  insuranceCompany: "Dhofar Insurance",
  insuranceNumber: "POL-12345",
  insuranceValidUntil: "2027-05-10",
  lastEngineServiceKm: 10_000,
  lastGearOilChangeKm: 5_000,
  engineServiceIntervalKm: 10_000,
  gearOilIntervalKm: 40_000,
  mulkiyaExpiryDate: "2027-05-10",
  mulkiyaIssuingDetail: "ROP Muscat",
  daily: {
    listRentBaisa: 18_000,
    minimumRentBaisa: 15_000,
    includedKm: 250,
    excessKmChargeBaisa: 100,
  },
  weekly: {
    listRentBaisa: 110_000,
    minimumRentBaisa: 95_000,
    includedKm: 1_500,
    excessKmChargeBaisa: 100,
  },
  monthly: {
    listRentBaisa: 380_000,
    minimumRentBaisa: 340_000,
    includedKm: 5_000,
    excessKmChargeBaisa: 100,
  },
  lateFeeBaisa: 2_000,
});

const validCustomerPayload = () => ({
  name: "Salim Al-Harthy",
  mobile: "91234567",
  email: "salim@example.com",
  address: "Al Khuwair, Muscat",
  remarks: "Regular corporate customer",
  civilIdNumber: "12345678",
  civilIdExpiry: "2028-06-01",
  passportNumber: "P1234567",
  passportExpiry: "2028-06-01",
  visaNumber: "V1234567",
  visaExpiry: "2028-06-01",
  drivingLicenceNumber: "DL-998877",
  drivingLicenceExpiry: "2028-06-01",
  sponsorDetails: "Muscat Trading LLC",
});

beforeEach(() => {
  fixture.reads = [];
  fixture.writes = [];
  fixture.identity = null;
  fixture.truncatedReport = false;
});

describe("Form Validation Audit — Phase 1–5 Regression Suite", () => {
  it("blocks open-redirect path traversal and non-locale targets in sanitizeReturnTo", () => {
    expect(sanitizeReturnTo("/..//evil.com")).toBeUndefined();
    expect(sanitizeReturnTo("/.%2e//evil.com")).toBeUndefined();
    expect(sanitizeReturnTo("/en/..//evil.com")).toBeUndefined();
    expect(sanitizeReturnTo("//evil.com/en/rentals")).toBeUndefined();
    expect(sanitizeReturnTo("https://evil.com/en/rentals")).toBeUndefined();
    expect(sanitizeReturnTo("/api/reports/export?report=customer-list")).toBeUndefined();
    expect(sanitizeReturnTo("/en/rentals?vehicleId=123")).toBe("/en/rentals?vehicleId=123");
    expect(sanitizeReturnTo("/ar/customers")).toBe("/ar/customers");
  });

  it("rejects empty/boolean/null/fractional values in strict integer and date parsers", () => {
    const sInt = strictInt(0, 100);
    expect(sInt.safeParse("").success).toBe(false);
    expect(sInt.safeParse("   ").success).toBe(false);
    expect(sInt.safeParse(null).success).toBe(false);
    expect(sInt.safeParse(false).success).toBe(false);
    expect(sInt.safeParse("12.5").success).toBe(false);
    expect(sInt.safeParse("42")).toEqual({ success: true, data: 42 });

    const sOpt = strictOptionalInt(0, 100);
    expect(sOpt.safeParse("")).toEqual({ success: true, data: undefined });
    expect(sOpt.safeParse(undefined)).toEqual({ success: true, data: undefined });
    expect(sOpt.safeParse("abc").success).toBe(false);
    expect(sOpt.safeParse("-1").success).toBe(false);

    const sDef = strictDefaultInt(0, 100, 60);
    expect(sDef.safeParse("")).toEqual({ success: true, data: 60 });
    expect(sDef.safeParse("abc").success).toBe(false);

    expect(parseStrictIntegerValue(" 25 ", 0, 100)).toBe(25);
    expect(parseStrictIntegerValue("", 0, 100)).toBeNull();
    expect(parseStrictIntegerValue("101", 0, 100)).toBeNull();

    expect(isValidIsoDateString("2026-02-31")).toBe(false);
    expect(isValidIsoDateString("2025-02-29")).toBe(false);
    expect(isValidIsoDateString("2024-02-29")).toBe(true);
    expect(parseStrictDate("2026-04-31")).toBeNull();
    expect(parseStrictDate(null)).toBeNull();
    expect(parseStrictDate(new Date("2026-06-15T00:00:00Z"))?.toISOString().slice(0, 10)).toBe(
      "2026-06-15",
    );

    const parsedEdit = bookingUpdateSchema.safeParse({
      rentalId: ID1,
      pickupBranchId: BRANCH_A,
      returnBranchId: BRANCH_A,
      pickupOdometerKm: "",
      freeKm: "0",
      openKm: false,
    });
    expect(parsedEdit.success).toBe(true);
    if (parsedEdit.success) {
      expect(parsedEdit.data.pickupOdometerKm).toBeUndefined();
    }
  });

  it("enforces vehicleSchema unified money cap, dynamic year, Oman today purchase date, and strict calendar dates", () => {
    const okToday = vehicleSchema.safeParse({
      ...validVehiclePayload(),
      purchaseDate: omanTodayIso(),
      insuranceValidUntil: "2030-01-01",
    });
    expect(okToday.success).toBe(true);

    const badYear = vehicleSchema.safeParse({
      ...validVehiclePayload(),
      year: new Date().getUTCFullYear() + 2,
    });
    expect(badYear.success).toBe(false);

    const rolloverDate = vehicleSchema.safeParse({
      ...validVehiclePayload(),
      mulkiyaExpiryDate: "2026-02-31",
    });
    expect(rolloverDate.success).toBe(false);

    const overCap = vehicleSchema.safeParse({
      ...validVehiclePayload(),
      daily: { ...validVehiclePayload().daily, listRentBaisa: MAX_MONEY_BAISA + 1 },
    });
    expect(overCap.success).toBe(false);

    const emptyOdometer = vehicleSchema.safeParse({
      ...validVehiclePayload(),
      currentOdometerKm: "",
    });
    expect(emptyOdometer.success).toBe(false);
  });

  it("validates digits-only 8-15 mobile numbers without spaces, enforces >=1 ID doc, and attaches paired doc error paths in customerSchema", () => {
    expect(normalizeMobile("91234567")).toBe("91234567");
    expect(normalizeMobile("971501234567")).toBe("971501234567");

    const parsed = customerSchema.safeParse(validCustomerPayload());
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.mobile).toBe("91234567");

    const withSpace = customerSchema.safeParse({
      ...validCustomerPayload(),
      mobile: "9123 4567",
    });
    expect(withSpace.success).toBe(false);
    if (!withSpace.success) {
      expect(withSpace.error.issues[0]?.message).toBe("Mobile number cannot contain spaces.");
    }

    const noIdDoc = customerSchema.safeParse({
      ...validCustomerPayload(),
      civilIdNumber: "",
      civilIdExpiry: "",
    });
    expect(noIdDoc.success).toBe(false);
    if (!noIdDoc.success) {
      expect(noIdDoc.error.issues.some((i) => i.path.includes("civilIdNumber"))).toBe(true);
    }

    const unpairedPassport = customerSchema.safeParse({
      ...validCustomerPayload(),
      passportNumber: "P1234567",
      passportExpiry: "",
    });
    expect(unpairedPassport.success).toBe(false);
    if (!unpairedPassport.success) {
      expect(unpairedPassport.error.issues.some((i) => i.path.includes("passportExpiry"))).toBe(
        true,
      );
    }

    const badDate = customerSchema.safeParse({
      ...validCustomerPayload(),
      drivingLicenceExpiry: "2026-02-31",
    });
    expect(badDate.success).toBe(false);
  });

  it("enforces permission allowlists, safe branch codes, and password confirmation rules", () => {
    const forgedPerm = userSchema.safeParse({
      username: "staff_user",
      displayName: "Staff User",
      initialPassword: "ValidPassword123!",
      role: "USER",
      branchIds: [BRANCH_A],
      permissions: ["fake_module:delete"],
    });
    expect(forgedPerm.success).toBe(false);

    expect(formatBranchBaseCode("A")).toBe("A-BR");
    expect(formatBranchBaseCode("!!!")).toBe("BRANCH");
    expect(formatBranchBaseCode("Muscat Airport")).toBe("MUSCAT-AIRPORT");

    const spacePwd = settingsPasswordSchema.safeParse({
      currentPassword: "OldPassword123!",
      newPassword: "            ",
      confirmPassword: "            ",
    });
    expect(spacePwd.success).toBe(false);

    const mismatchPwd = settingsPasswordSchema.safeParse({
      currentPassword: "OldPassword123!",
      newPassword: "NewValidPassword123!",
      confirmPassword: "DifferentPassword123!",
    });
    expect(mismatchPwd.success).toBe(false);
    if (!mismatchPwd.success) {
      expect(mismatchPwd.error.issues[0]?.message).toBe("New passwords do not match.");
    }
  });

  it("guards parseOMR against oversized BigInt DoS strings and rejects truncated images", async () => {
    expect(() => parseOMR("9".repeat(80))).toThrow();
    expect(parseOMR("12.345")).toBe(12_345);
    expect(parseOMR("0")).toBe(0);

    const truncatedJpeg = new File([new Uint8Array([0xff, 0xd8, 0xff])], "tiny.jpg", {
      type: "image/jpeg",
    });
    await expect(validateEvidencePhoto(truncatedJpeg)).rejects.toThrow("format");

    const emptyFile = new File([], "empty.png", { type: "image/png" });
    await expect(validateEvidencePhoto(emptyFile)).rejects.toThrow(
      "Use a PNG, JPEG or WebP image up to 5 MB.",
    );

    const validJpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "ok.jpg", {
      type: "image/jpeg",
    });
    await expect(validateEvidencePhoto(validJpeg)).resolves.toBeUndefined();
  });

  it("allows starting and cancelling scheduled services without completion fields while still requiring them for COMPLETED", async () => {
    const scheduledService = {
      id: ID1,
      vehicleId: ID2,
      branchId: BRANCH_A,
      status: "SCHEDULED",
      type: "ENGINE",
      serviceBy: "COMPANY",
      outAt: new Date("2026-01-01T06:00:00Z"),
      kmReading: 10_000,
      costBaisa: 0,
      snapshot: {},
    };
    const vehicle = {
      id: ID2,
      branchId: BRANCH_A,
      currentOdometerKm: 10_000,
    };

    // SCHEDULED -> IN_PROGRESS with NO completion fields (was previously broken!)
    fixture.reads = [[scheduledService], [vehicle], [scheduledService], []];
    const started = await changeService(
      { serviceId: ID1, status: "IN_PROGRESS", remarks: "Vehicle entered workshop" },
      superAdmin,
    );
    expect(started.status).toBe("IN_PROGRESS");

    // SCHEDULED -> CANCELLED with NO completion fields
    fixture.reads = [[scheduledService], [vehicle], [scheduledService]];
    const cancelled = await changeService(
      { serviceId: ID1, status: "CANCELLED", remarks: "Rescheduled next week" },
      superAdmin,
    );
    expect(cancelled.status).toBe("CANCELLED");

    // IN_PROGRESS -> COMPLETED without completion fields MUST still fail
    const inProgress = { ...scheduledService, status: "IN_PROGRESS" };
    fixture.reads = [[inProgress], [vehicle], [inProgress]];
    await expect(
      changeService({ serviceId: ID1, status: "COMPLETED", remarks: "Done" }, superAdmin),
    ).rejects.toThrow("Service completion odometer is required.");
  });

  it("rejects empty alert threshold strings instead of silently coercing to 0", async () => {
    await expect(
      saveFleetAlerts({ nearServiceKm: "", expirySoonDays: "30" }, superAdmin),
    ).rejects.toThrow();
  });

  it("validates query params, enforces branch RBAC, localizes Arabic CSV headers, and reports truncation on /api/reports/export", async () => {
    fixture.identity = {
      id: ID1,
      username: "branch_reporter",
      displayName: "Reporter",
      role: "USER",
      branchIds: [BRANCH_A],
      permissions: new Set(["reports:read", "reports:export"]),
      mustChangePassword: false,
    };

    // Invalid report slug -> 400
    expect(
      (
        await exportReportGet(
          new Request("http://localhost:3000/api/reports/export?report=does-not-exist"),
        )
      ).status,
    ).toBe(400);

    // Malformed branchId -> 400
    expect(
      (
        await exportReportGet(
          new Request("http://localhost:3000/api/reports/export?report=invoice-list&branchId=bad"),
        )
      ).status,
    ).toBe(400);

    // Calendar-invalid date -> 400
    expect(
      (
        await exportReportGet(
          new Request(
            "http://localhost:3000/api/reports/export?report=invoice-list&from=2026-02-31",
          ),
        )
      ).status,
    ).toBe(400);

    // Unauthorized branch UUID -> 403
    expect(
      (
        await exportReportGet(
          new Request(
            `http://localhost:3000/api/reports/export?report=invoice-list&branchId=${BRANCH_B}`,
          ),
        )
      ).status,
    ).toBe(403);

    // Arabic locale + truncated header metadata -> 200 with Arabic column headers & X-Export-Truncated
    fixture.truncatedReport = true;
    const arRes = await exportReportGet(
      new Request(
        `http://localhost:3000/api/reports/export?report=invoice-list&locale=ar&branchId=${BRANCH_A}`,
      ),
    );
    expect(arRes.status).toBe(200);
    expect(arRes.headers.get("X-Export-Truncated")).toBe("true");
    expect(arRes.headers.get("X-Export-Total-Rows")).toBe("12500");
    const csv = await arRes.text();
    const headerLine = csv.replace(/^\uFEFF/, "").split("\r\n")[0];
    expect(/[\u0600-\u06FF]/.test(headerLine)).toBe(true);
  });

  it("translates new audit validation messages and dynamic blacklist reasons into Arabic", () => {
    const arVal = arMessages.validation as Record<string, string>;
    const tAr = Object.assign(
      (key: string) => {
        const clean = key.replace(/^validation\./, "");
        return arVal[clean] ?? key;
      },
      {
        has: (key: string) => key.replace(/^validation\./, "") in arVal,
      },
    ) as unknown as Parameters<typeof translateValidation>[0];

    const blacklistTranslated = translateValidation(
      tAr,
      "Booking blocked: this customer is blacklisted. Reason: Unpaid damage",
    );
    expect(/[\u0600-\u06FF]/.test(blacklistTranslated)).toBe(true);
    expect(blacklistTranslated).toContain("Unpaid damage");

    for (const msg of [
      "Service completion odometer is required.",
      "Scheduled due date cannot be in the past.",
      "Enter at least one identity document (Civil ID, passport, or visa).",
      "Civil ID number and expiry must be entered together.",
      "Removed blacklist entries cannot be edited.",
      "Invoice voided. Financial history retained.",
      "Down payment cannot exceed total rent and security deposit.",
    ]) {
      const translated = translateValidation(tAr, msg);
      expect(translated).not.toBe(msg);
      expect(/[\u0600-\u06FF]/.test(translated)).toBe(true);
    }
  });
});

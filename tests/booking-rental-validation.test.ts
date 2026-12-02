import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  auditLogs,
  customerLedger,
  payments,
  rentalCancellations,
  rentalCharges,
  rentalExtensions,
  rentals,
  vehicles,
} from "@/db/schema";
import {
  calculateExpectedReturn,
  formatOmanDateTime,
  parseOmanDateTime,
  periodsOverlap,
} from "@/features/rentals/booking-calculations";
import { rentalErrorResult } from "@/features/rentals/errors";
import {
  bookingUpdateSchema,
  cancellationSchema,
  damageSchema,
  extensionSchema,
  reservationSchema,
  returnSchema,
} from "@/features/rentals/schemas";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import type { Identity } from "@/lib/auth";
import { MAX_MONEY_BAISA, MAX_ODOMETER_KM } from "@/lib/validation-primitives";

const fixture = vi.hoisted(() => ({
  actor: null as Identity | null,
  reads: [] as unknown[][],
  insertErrors: [] as (Error | null)[],
  updateErrors: [] as (Error | null)[],
  writes: [] as { op: string; table: unknown; value?: Record<string, unknown> }[],
  forUpdateCalls: 0,
  eligibilityError: null as Error | null,
  revalidatePath: vi.fn(),
  redirect: vi.fn((url: string) => {
    const err = Object.assign(new Error(`NEXT_REDIRECT:${url}`), {
      digest: `NEXT_REDIRECT:${url}`,
    });
    throw err;
  }),
  r2Put: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: fixture.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: fixture.redirect }));
vi.mock("@/lib/r2", () => ({ putPrivateCustomerDocument: fixture.r2Put }));
vi.mock("@/features/customers/eligibility", async () => {
  const actual = await vi.importActual<typeof import("@/features/customers/eligibility")>(
    "@/features/customers/eligibility",
  );
  return {
    ...actual,
    assertCustomerCanBeBooked: async (customerId: string, executor?: unknown) => {
      if (fixture.eligibilityError) throw fixture.eligibilityError;
      if (executor && typeof executor === "object" && "__realEligibilityTest" in executor) {
        return actual.assertCustomerCanBeBooked(
          customerId,
          executor as unknown as Parameters<typeof actual.assertCustomerCanBeBooked>[1],
        );
      }
    },
  };
});
vi.mock("@/lib/auth", () => {
  const can = (actor: Identity, module: string, action: string, branchId?: string) =>
    actor.role === "SUPER_ADMIN" ||
    ((!branchId || actor.branchIds.includes(branchId)) &&
      actor.permissions.has(`${module}:${action}`));
  return {
    can,
    requireIdentity: async () => {
      if (!fixture.actor) throw new Error("UNAUTHORIZED");
      return fixture.actor;
    },
    requirePermission: async (module: string, action: string, branchId?: string) => {
      if (!fixture.actor) throw new Error("UNAUTHORIZED");
      if (!can(fixture.actor, module, action, branchId)) throw new Error("FORBIDDEN");
      return fixture.actor;
    },
  };
});
vi.mock("@/db/client", () => {
  const select = () => {
    const rows = fixture.reads.shift() ?? [];
    const q = {
      from: () => q,
      innerJoin: () => q,
      leftJoin: () => q,
      where: () => q,
      orderBy: () => q,
      limit: () => Promise.resolve(rows),
      for: () => {
        fixture.forUpdateCalls += 1;
        return Promise.resolve(rows);
      },
      // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle select fixture
      then: (resolveFn: (value: unknown) => unknown) => Promise.resolve(rows).then(resolveFn),
    };
    return q;
  };
  const insert = (table: unknown) => ({
    values: (value: Record<string, unknown>) => {
      const execute = async () => {
        const err = fixture.insertErrors.shift();
        if (err) throw err;
        fixture.writes.push({ op: "insert", table, value });
        return [{ id: "00000000-0000-4000-8000-000000000999", ...value }];
      };
      return {
        returning: execute,
        // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle insert fixture
        then: (resolveFn: (v: unknown) => unknown, rejectFn?: (e: unknown) => unknown) =>
          execute().then(resolveFn, rejectFn),
      };
    },
  });
  const update = (table: unknown) => ({
    set: (value: Record<string, unknown>) => ({
      where: () => {
        const execute = async () => {
          const err = fixture.updateErrors.shift();
          if (err) throw err;
          fixture.writes.push({ op: "update", table, value });
          return [{ id: "00000000-0000-4000-8000-000000000888", ...value }];
        };
        return {
          returning: execute,
          // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle update fixture
          then: (resolveFn: (v: unknown) => unknown, rejectFn?: (e: unknown) => unknown) =>
            execute().then(resolveFn, rejectFn),
        };
      },
    }),
  });
  const del = (table: unknown) => ({
    where: async () => {
      fixture.writes.push({ op: "delete", table });
    },
  });
  const tx = { select, insert, update, delete: del };
  return {
    db: {
      ...tx,
      transaction: async (cb: (t: typeof tx) => Promise<unknown>) => {
        const prior = [...fixture.writes];
        try {
          return await cb(tx);
        } catch (err) {
          fixture.writes = prior;
          throw err;
        }
      },
    },
  };
});

import {
  activateBookingAction,
  createReservationAction,
  updateBookingAction,
} from "@/app/[locale]/(protected)/rentals/actions";
import { rentalLifecycleAction } from "@/app/[locale]/(protected)/rentals/lifecycle-actions";
import { assertCustomerCanBeBooked } from "@/features/customers/eligibility";
import {
  cancelAgreement,
  extendContract,
  returnContract,
  updateBooking,
} from "@/features/rentals/lifecycle";
import { activateRental, createReservation } from "@/features/rentals/service";

const BRANCH_A = "00000000-0000-4000-8000-000000000101";
const BRANCH_B = "00000000-0000-4000-8000-000000000102";
const VEHICLE_ID = "00000000-0000-4000-8000-000000000201";
const CUSTOMER_ID = "00000000-0000-4000-8000-000000000301";
const RENTAL_ID = "00000000-0000-4000-8000-000000000401";
const ACTOR_ID = "00000000-0000-4000-8000-000000000501";

const NOW = new Date("2026-12-01T08:00:00Z"); // 2026-12-01 12:00 Oman

const superAdmin: Identity = {
  id: ACTOR_ID,
  username: "owner",
  displayName: "System Owner",
  role: "SUPER_ADMIN",
  branchIds: [],
  permissions: new Set(),
  mustChangePassword: false,
};

const branchAAdmin: Identity = {
  id: ACTOR_ID,
  username: "branch_admin",
  displayName: "Branch A Admin",
  role: "ADMIN",
  branchIds: [BRANCH_A],
  permissions: new Set([
    "rentals:create",
    "rentals:read",
    "rentals:update",
    "rentals:approve",
    "rentals:override_price",
  ]),
  mustChangePassword: false,
};

const branchAStaff: Identity = {
  id: ACTOR_ID,
  username: "branch_staff",
  displayName: "Branch A Staff",
  role: "USER",
  branchIds: [BRANCH_A],
  permissions: new Set(["rentals:create", "rentals:read", "rentals:update"]),
  mustChangePassword: false,
};

const configuredDailyPricing = {
  listRentBaisa: 25000,
  minimumRentBaisa: 20000,
  includedKm: 200,
  excessKmChargeBaisa: 100,
  lateFeeBaisa: 2000,
  lateGraceMinutes: 60,
  lateWindowHours: 4,
  overdueFineBaisa: 5000,
};

const availableVehicle = {
  id: VEHICLE_ID,
  branchId: BRANCH_A,
  isActive: true,
  status: "AVAILABLE" as const,
  currentOdometerKm: 10000,
  blocked: false,
};

const baseReservationPayload = (overrides: Record<string, unknown> = {}) => ({
  customerId: CUSTOMER_ID,
  vehicleId: VEHICLE_ID,
  branchId: BRANCH_A,
  pickupBranchId: BRANCH_A,
  returnBranchId: BRANCH_A,
  startsAt: "2026-12-01T13:00", // 1 hour after NOW (12:00 Oman)
  pricingPeriod: "DAILY",
  rentDuration: "3",
  dailyRateBaisa: "25000",
  includedKm: "200",
  freeKm: "50",
  pickupOdometerKm: "10000",
  openKm: false,
  excessKmChargeBaisa: "100",
  lateFeeBaisa: "2000",
  depositBaisa: "10000",
  downPaymentBaisa: "25000",
  paymentMode: "CASH",
  notes: "Standard booking",
  ...overrides,
});

const baseActiveRental = (overrides: Record<string, unknown> = {}) => ({
  id: RENTAL_ID,
  agreementNumber: "OMR-20261201-TEST0001",
  customerId: CUSTOMER_ID,
  vehicleId: VEHICLE_ID,
  branchId: BRANCH_A,
  pickupBranchId: BRANCH_A,
  returnBranchId: BRANCH_A,
  status: "ACTIVE" as const,
  startsAt: new Date("2026-11-30T08:00:00Z"), // 2026-11-30 12:00 Oman
  segmentStartedAt: null as Date | null,
  expectedReturnAt: new Date("2026-12-01T08:00:00Z"), // 2026-12-01 12:00 Oman (= NOW)
  createdAt: new Date(NOW.getTime() - 5 * 60_000), // 5 min ago (inside 15-min cancel window)
  pricingPeriod: "DAILY" as const,
  rentDuration: 1,
  dailyRateBaisa: 25000,
  additionalDayRentBaisa: 25000,
  cancellationWindowMinutes: 15,
  includedKm: 200,
  freeKm: 50,
  openKm: false,
  excessKmChargeBaisa: 100,
  lateFeeBaisa: 2000,
  lateGraceMinutes: 60,
  lateWindowHours: 4,
  overdueFineBaisa: 5000,
  pickupOdometerKm: 10000,
  depositBaisa: 10000,
  subtotalBaisa: 25000,
  taxBaisa: 0,
  totalBaisa: 25000,
  ...overrides,
});

const toFormData = (obj: Record<string, unknown>) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null || value === false) continue;
    fd.set(key, value === true ? "on" : String(value));
  }
  return fd;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  fixture.actor = null;
  fixture.reads = [];
  fixture.insertErrors = [];
  fixture.updateErrors = [];
  fixture.writes = [];
  fixture.forUpdateCalls = 0;
  fixture.eligibilityError = null;
  fixture.revalidatePath.mockReset();
  fixture.redirect.mockClear();
  fixture.r2Put.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Booking & Rental Zod v4 Schemas (Dates, Duration, Money, KM, Control Chars)", () => {
  it("validates reservation dates, durations, advance payment cap, KM overflow, and control chars", () => {
    expect(reservationSchema.safeParse(baseReservationPayload()).success).toBe(true);

    // Impossible calendar dates / invalid Oman times
    for (const badDate of [
      "2026-02-30T10:00",
      "2026-04-31T10:00",
      "2026-12-01T25:00",
      "2026-12-01",
    ]) {
      expect(
        reservationSchema.safeParse(baseReservationPayload({ startsAt: badDate })).success,
      ).toBe(false);
    }

    // Duration limits
    for (const badDur of ["0", "-2", "366", "1.5", ""]) {
      expect(
        reservationSchema.safeParse(baseReservationPayload({ rentDuration: badDur })).success,
      ).toBe(false);
    }

    // Down payment exceeding rental total (75,000) + deposit (10,000) = 85,000
    const overpay = reservationSchema.safeParse(
      baseReservationPayload({ downPaymentBaisa: "85001" }),
    );
    expect(overpay.success).toBe(false);
    if (!overpay.success) {
      expect(overpay.error.issues[0]?.path).toEqual(["downPaymentBaisa"]);
      expect(overpay.error.issues[0]?.message).toBe(
        "Down payment cannot exceed rental total plus security deposit.",
      );
    }

    // Total overflow (> MAX_MONEY_BAISA)
    const hugeTotal = reservationSchema.safeParse(
      baseReservationPayload({
        dailyRateBaisa: String(MAX_MONEY_BAISA),
        rentDuration: "2",
        downPaymentBaisa: "0",
      }),
    );
    expect(hugeTotal.success).toBe(false);

    // Included KM + Free KM overflow (non-open KM)
    const kmOverflow = reservationSchema.safeParse(
      baseReservationPayload({
        includedKm: String(MAX_ODOMETER_KM),
        freeKm: "1",
        openKm: false,
      }),
    );
    expect(kmOverflow.success).toBe(false);

    // Rejects ASCII control characters in notes/remarks/location while permitting newlines in multiline text
    expect(
      reservationSchema.safeParse(baseReservationPayload({ notes: "Line 1\nLine 2" })).success,
    ).toBe(true);
    expect(
      reservationSchema.safeParse(baseReservationPayload({ notes: "Bad\u0007Note" })).success,
    ).toBe(false);
    expect(
      bookingUpdateSchema.safeParse({
        rentalId: RENTAL_ID,
        pickupBranchId: BRANCH_A,
        returnBranchId: BRANCH_A,
        freeKm: "0",
        openKm: false,
        notes: "Bad\u0000Note",
      }).success,
    ).toBe(false);
    expect(
      extensionSchema.safeParse({ rentalId: RENTAL_ID, duration: "2", remarks: "Bad\u0007" })
        .success,
    ).toBe(false);
    expect(
      cancellationSchema.safeParse({
        rentalId: RENTAL_ID,
        confirmed: "on",
        startingKm: "10000",
        endingKm: "9999",
        remarks: "Valid",
      }).success,
    ).toBe(false);
    expect(
      damageSchema.safeParse({
        rentalId: RENTAL_ID,
        phase: "DURING_RENTAL",
        location: "Door\nLine2",
        description: "Scratch",
      }).success,
    ).toBe(false);
    expect(
      returnSchema.safeParse({
        rentalId: RENTAL_ID,
        returnedAt: "2026-02-31T10:00",
        endingKm: "10200",
      }).success,
    ).toBe(false);
  });

  it("never bypasses Zod validation when createReservation receives a Date object directly", async () => {
    await expect(
      createReservation(
        {
          ...baseReservationPayload({ rentDuration: -5 }),
          startsAt: new Date("2026-12-01T09:00:00Z"),
        },
        superAdmin,
      ),
    ).rejects.toThrow();
    await expect(
      createReservation(
        {
          ...baseReservationPayload(),
          startsAt: new Date("invalid"),
        },
        superAdmin,
      ),
    ).rejects.toThrow();
  });
});

describe("Vehicle Availability, Reservation Conflicts & Double-Booking Prevention", () => {
  it("enforces PostgreSQL EXCLUDE USING gist migration for overlapping RESERVED/ACTIVE rentals", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "db/migrations/0016_rental_overlap_exclusion.sql"),
      "utf8",
    );
    expect(sql).toContain("CREATE EXTENSION IF NOT EXISTS btree_gist");
    expect(sql).toContain("rentals_no_vehicle_overlap");
    expect(sql).toContain("EXCLUDE USING gist");
    expect(sql).toContain('tstzrange("starts_at", "expected_return_at", \'[)\') WITH &&');
    expect(sql).toContain("WHERE (\"status\" IN ('RESERVED', 'ACTIVE'))");

    const journal = JSON.parse(
      readFileSync(resolve(process.cwd(), "db/migrations/meta/_journal.json"), "utf8"),
    ) as { entries: { tag: string }[] };
    expect(journal.entries.some((e) => e.tag === "0016_rental_overlap_exclusion")).toBe(true);
  });

  it("serializes bookings with FOR UPDATE lock and blocks unavailable or operationally blocked vehicles", async () => {
    // Vehicle query returns [] when inactive, rented, or operationally blocked (service/transfer)
    fixture.reads = [[]];
    await expect(createReservation(baseReservationPayload(), superAdmin)).rejects.toThrow(
      "Vehicle is unavailable for booking.",
    );
    expect(fixture.forUpdateCalls).toBe(1);
    expect(fixture.writes).toHaveLength(0);

    // Vehicle branch mismatch rejected even when actor has access to both branches
    fixture.reads = [[{ ...availableVehicle, branchId: BRANCH_B }]];
    await expect(
      createReservation(baseReservationPayload({ branchId: BRANCH_A }), superAdmin),
    ).rejects.toThrow("Booking branch must match the vehicle's assigned branch.");

    // Operationally blocked vehicle cannot be edited on RESERVED booking
    const reserved = baseActiveRental({ status: "RESERVED" });
    fixture.reads = [[reserved], [{ ...availableVehicle, blocked: true }], [reserved]];
    await expect(
      updateBooking(
        {
          rentalId: RENTAL_ID,
          pickupBranchId: BRANCH_A,
          returnBranchId: BRANCH_A,
          startsAt: "2026-12-02T12:00",
          pricingPeriod: "DAILY",
          rentDuration: "2",
          pickupOdometerKm: "10000",
          freeKm: "0",
          openKm: false,
        },
        superAdmin,
      ),
    ).rejects.toThrow("Vehicle is unavailable for booking.");
  });

  it("allows adjacent periods, blocks overlapping periods, and maps PostgreSQL 23P01 / 23505 conflicts", async () => {
    const t = (iso: string) => parseOmanDateTime(iso);
    expect(
      periodsOverlap(
        t("2026-12-01T10:00"),
        t("2026-12-03T10:00"),
        t("2026-12-03T10:00"),
        t("2026-12-05T10:00"),
      ),
    ).toBe(false);
    expect(
      periodsOverlap(
        t("2026-12-01T10:00"),
        t("2026-12-03T10:00"),
        t("2026-12-03T09:59"),
        t("2026-12-05T10:00"),
      ),
    ).toBe(true);

    // PostgreSQL 23P01 exclusion violation maps cleanly to vehicleId fieldError
    const exclusionErr = Object.assign(new Error("conflicting key value violates exclusion"), {
      name: "DrizzleQueryError",
      cause: { code: "23P01", constraint: "rentals_no_vehicle_overlap" },
    });
    expect(rentalErrorResult(exclusionErr, { fallback: "Fallback." })).toEqual({
      message: "Vehicle is already reserved for part of this period.",
      fieldErrors: { vehicleId: "Vehicle is already reserved for part of this period." },
    });

    // Server Action createReservationAction surfaces 23P01 conflict cleanly
    fixture.actor = branchAAdmin;
    fixture.reads = [[availableVehicle], [configuredDailyPricing], [], [configuredDailyPricing]];
    fixture.insertErrors = [exclusionErr];
    const createRes = await createReservationAction(
      INITIAL_ACTION_STATE,
      toFormData(baseReservationPayload()),
    );
    expect(createRes.status).toBe("error");
    expect(createRes.fieldErrors?.vehicleId).toBe(
      "Vehicle is already reserved for part of this period.",
    );

    // Server Action activateBookingAction surfaces 23505 rentals_one_active_vehicle cleanly
    const activeConflictErr = Object.assign(new Error("duplicate key"), {
      name: "DrizzleQueryError",
      cause: { code: "23505", constraint: "rentals_one_active_vehicle" },
    });
    const reserved = baseActiveRental({
      status: "RESERVED",
      startsAt: new Date("2026-12-02T08:00:00Z"),
      expectedReturnAt: new Date("2026-12-05T08:00:00Z"),
    });
    fixture.reads = [[reserved], [availableVehicle], [reserved], []];
    fixture.updateErrors = [activeConflictErr];
    const activateRes = await activateBookingAction(RENTAL_ID, 10000);
    expect(activateRes.ok).toBe(false);
    expect(activateRes.message).toBe("Vehicle is already on rent.");
    expect(activateRes.fieldErrors?.vehicleId).toBe("Vehicle is already on rent.");
  });

  it("enforces branch permissions inside activateRental and records segmentStartedAt on early checkout", async () => {
    const reserved = baseActiveRental({
      status: "RESERVED",
      startsAt: new Date("2026-12-02T08:00:00Z"), // starts tomorrow
      expectedReturnAt: new Date("2026-12-05T08:00:00Z"),
      branchId: BRANCH_B,
    });

    // Staff from Branch A cannot check out a Branch B booking
    fixture.reads = [[reserved]];
    await expect(activateRental(RENTAL_ID, 10000, branchAStaff)).rejects.toThrow("FORBIDDEN");

    // Early checkout sets segmentStartedAt = NOW so same-day return is permitted
    const branchAReserved = { ...reserved, branchId: BRANCH_A };
    fixture.reads = [[branchAReserved], [availableVehicle], [branchAReserved], []];
    await activateRental(RENTAL_ID, 10050, branchAStaff);
    const rentalUpdate = fixture.writes.find((w) => w.op === "update" && w.table === rentals);
    expect(rentalUpdate?.value).toMatchObject({
      status: "ACTIVE",
      pickupOdometerKm: 10050,
      segmentStartedAt: NOW,
    });
    const vehicleUpdate = fixture.writes.find((w) => w.op === "update" && w.table === vehicles);
    expect(vehicleUpdate?.value).toMatchObject({
      status: "INACTIVE",
      currentOdometerKm: 10050,
    });
  });
});

describe("Customer Blacklist & Eligibility Restrictions", () => {
  const makeExecutor = (queues: unknown[][]) => ({
    __realEligibilityTest: true,
    select: () => {
      const rows = queues.shift() ?? [];
      const q = {
        from: () => q,
        where: () => q,
        limit: () => Promise.resolve(rows),
        // biome-ignore lint/suspicious/noThenProperty: awaitable executor mock
        then: (resolveFn: (v: unknown) => unknown) => Promise.resolve(rows).then(resolveFn),
      };
      return q;
    },
  });

  it("blocks inactive customers, expired licences/IDs, missing documents, and blacklisted customers", async () => {
    await expect(
      assertCustomerCanBeBooked(CUSTOMER_ID, makeExecutor([[]]) as never),
    ).rejects.toThrow("inactive or does not exist");

    await expect(
      assertCustomerCanBeBooked(
        CUSTOMER_ID,
        makeExecutor([
          [
            {
              licenceExpiry: "2026-11-30",
              civilExpiry: "2028-01-01",
              passportExpiry: null,
              visaExpiry: null,
            },
          ],
        ]) as never,
      ),
    ).rejects.toThrow("driving licence has expired");

    await expect(
      assertCustomerCanBeBooked(
        CUSTOMER_ID,
        makeExecutor([
          [
            {
              licenceExpiry: "2028-01-01",
              civilExpiry: "2026-01-01",
              passportExpiry: null,
              visaExpiry: null,
            },
          ],
        ]) as never,
      ),
    ).rejects.toThrow("current Civil ID, passport, or visa");

    await expect(
      assertCustomerCanBeBooked(
        CUSTOMER_ID,
        makeExecutor([
          [
            {
              licenceExpiry: "2028-01-01",
              civilExpiry: "2028-01-01",
              passportExpiry: null,
              visaExpiry: null,
            },
          ],
          [{ type: "LICENCE_FRONT" }, { type: "LICENCE_BACK" }], // missing SIGNATURE
        ]) as never,
      ),
    ).rejects.toThrow("licence front/back images and customer signature");

    await expect(
      assertCustomerCanBeBooked(
        CUSTOMER_ID,
        makeExecutor([
          [
            {
              licenceExpiry: "2028-01-01",
              civilExpiry: "2028-01-01",
              passportExpiry: null,
              visaExpiry: null,
            },
          ],
          [{ type: "LICENCE_FRONT" }, { type: "LICENCE_BACK" }, { type: "SIGNATURE" }],
          [{ reason: "Unpaid accident damage" }],
        ]) as never,
      ),
    ).rejects.toThrow(
      "Booking blocked: this customer is blacklisted. Reason: Unpaid accident damage",
    );

    // Clean eligible customer passes
    await expect(
      assertCustomerCanBeBooked(
        CUSTOMER_ID,
        makeExecutor([
          [
            {
              licenceExpiry: "2028-01-01",
              civilExpiry: "2028-01-01",
              passportExpiry: null,
              visaExpiry: null,
            },
          ],
          [{ type: "LICENCE_FRONT" }, { type: "LICENCE_BACK" }, { type: "SIGNATURE" }],
          [],
        ]) as never,
      ),
    ).resolves.toBeUndefined();
  });

  it("maps blacklisted customer rejection to fieldErrors.customerId in createReservationAction", async () => {
    fixture.actor = branchAAdmin;
    fixture.eligibilityError = new Error(
      "Booking blocked: this customer is blacklisted. Reason: Unpaid fines",
    );
    fixture.reads = [[availableVehicle]];
    const res = await createReservationAction(
      INITIAL_ACTION_STATE,
      toFormData(baseReservationPayload()),
    );
    expect(res.status).toBe("error");
    expect(res.fieldErrors?.customerId).toContain("blacklisted");
    expect(fixture.writes).toHaveLength(0);
  });
});

describe("Rates, Authorized Overrides, Dates, Advance Payments & Server Recalculation", () => {
  it("blocks past pickup dates (>15 min) on createReservationAction and updateBookingAction", async () => {
    fixture.actor = branchAAdmin;
    const pastStart = formatOmanDateTime(new Date(NOW.getTime() - 20 * 60_000));
    const res = await createReservationAction(
      INITIAL_ACTION_STATE,
      toFormData(baseReservationPayload({ startsAt: pastStart })),
    );
    expect(res.status).toBe("error");
    expect(res.fieldErrors?.startsAt).toBe("Pickup date and time cannot be in the past.");

    const reserved = baseActiveRental({
      status: "RESERVED",
      startsAt: new Date("2026-12-03T08:00:00Z"),
    });
    fixture.reads = [[reserved], [availableVehicle], [reserved]];
    const editRes = await updateBookingAction(
      toFormData({
        rentalId: RENTAL_ID,
        pickupBranchId: BRANCH_A,
        returnBranchId: BRANCH_A,
        startsAt: pastStart,
        pricingPeriod: "DAILY",
        rentDuration: "2",
        pickupOdometerKm: "10000",
        freeKm: "0",
        openKm: false,
      }),
    );
    expect(editRes.ok).toBe(false);
    expect(editRes.fieldErrors?.startsAt).toBe("Pickup date and time cannot be in the past.");
  });

  it("enforces authorized admin price overrides, minimum rent floor, and server-side total recalculation", async () => {
    // 1. Authorized admin can override list rate (25,000 -> 21,000 >= min 20,000) and gets PRICE_OVERRIDDEN audit
    fixture.reads = [[availableVehicle], [configuredDailyPricing], [], [configuredDailyPricing]];
    const created = await createReservation(
      baseReservationPayload({
        dailyRateBaisa: "21000",
        rentDuration: "3",
        downPaymentBaisa: "73000", // 63,000 total + 10,000 deposit = exact max
        subtotalBaisa: "1", // forged client total — must be ignored
        totalBaisa: "1", // forged client total — must be ignored
        expectedReturnAt: "2000-01-01T00:00", // forged return — must be ignored
      }),
      branchAAdmin,
    );
    expect(created.totalBaisa).toBe(63000);
    expect(created.expectedReturnAt).toEqual(
      calculateExpectedReturn(parseOmanDateTime("2026-12-01T13:00"), "DAILY", 3),
    );
    expect(
      fixture.writes.some((w) => w.table === auditLogs && w.value?.event === "PRICE_OVERRIDDEN"),
    ).toBe(true);
    expect(
      fixture.writes.some(
        (w) =>
          w.table === payments && w.value?.kind === "ADVANCE" && w.value?.amountBaisa === 73000,
      ),
    ).toBe(true);

    // 2. Even admin cannot go below configured minimumRentBaisa (20,000)
    fixture.actor = branchAAdmin;
    fixture.reads = [[availableVehicle], [configuredDailyPricing]];
    const belowMin = await createReservationAction(
      INITIAL_ACTION_STATE,
      toFormData(baseReservationPayload({ dailyRateBaisa: "19999", downPaymentBaisa: "0" })),
    );
    expect(belowMin.status).toBe("error");
    expect(belowMin.fieldErrors?.dailyRateBaisa).toBe(
      "Rent rate cannot be below the vehicle's configured minimum rent.",
    );

    // 3. Regular staff cannot override rate even above minimum
    fixture.actor = branchAStaff;
    fixture.reads = [[availableVehicle], [configuredDailyPricing]];
    const unauthOverride = await createReservationAction(
      INITIAL_ACTION_STATE,
      toFormData(baseReservationPayload({ dailyRateBaisa: "22000", downPaymentBaisa: "0" })),
    );
    expect(unauthOverride.status).toBe("error");
    expect(unauthOverride.fieldErrors?.dailyRateBaisa).toBe(
      "Only an authorized admin can override configured rent.",
    );

    // 4. Starting KM below vehicle odometer rejected with fieldErrors.pickupOdometerKm
    fixture.actor = branchAAdmin;
    fixture.reads = [[availableVehicle]];
    const lowOdo = await createReservationAction(
      INITIAL_ACTION_STATE,
      toFormData(baseReservationPayload({ pickupOdometerKm: "9999" })),
    );
    expect(lowOdo.status).toBe("error");
    expect(lowOdo.fieldErrors?.pickupOdometerKm).toBe(
      "Starting KM cannot be below the current vehicle odometer.",
    );
  });
});

describe("Rental Extensions, Cancellation Restrictions & Vehicle Return", () => {
  it("validates extension approval, cumulative duration cap, future deadline, conflicts, and server recalculation", async () => {
    // Cumulative duration > 1,095 periods rejected
    const longRental = baseActiveRental({ rentDuration: 1000 });
    fixture.reads = [[longRental], [availableVehicle], [longRental]];
    await expect(
      extendContract({ rentalId: RENTAL_ID, duration: 96, remarks: "Too long" }, branchAAdmin),
    ).rejects.toThrow("Total rental duration cannot exceed 1,095 periods.");

    // Extension whose new deadline is still in the past rejected
    const ancientOverdue = baseActiveRental({
      expectedReturnAt: new Date("2026-11-20T08:00:00Z"),
    });
    fixture.reads = [[ancientOverdue], [availableVehicle], [ancientOverdue]];
    await expect(
      extendContract({ rentalId: RENTAL_ID, duration: 2, remarks: "Still past" }, branchAAdmin),
    ).rejects.toThrow("The new return deadline must be in the future.");

    // Valid MONTHLY extension recalculates calendar deadline & additionalRent on server
    const monthlyActive = baseActiveRental({
      pricingPeriod: "MONTHLY",
      dailyRateBaisa: 400000,
      expectedReturnAt: parseOmanDateTime("2026-12-31T12:00"),
      subtotalBaisa: 400000,
      totalBaisa: 400000,
    });
    fixture.reads = [[monthlyActive], [availableVehicle], [monthlyActive], []];
    await extendContract(
      { rentalId: RENTAL_ID, duration: 2, remarks: "Two-month extension", additionalRentBaisa: 1 },
      branchAAdmin,
    );
    const extWrite = fixture.writes.find((w) => w.table === rentalExtensions)?.value;
    expect(extWrite?.newExpectedReturnAt).toEqual(parseOmanDateTime("2027-02-28T12:00"));
    expect(extWrite?.additionalRentBaisa).toBe(800000);
    expect(fixture.writes.find((w) => w.table === rentals)?.value).toMatchObject({
      rentDuration: 3,
      totalBaisa: 1200000,
    });
  });

  it("enforces cancellation window, admin override, KM integrity, and immutable financial history", async () => {
    // Expired 15-min window blocked for regular staff
    const expiredRental = baseActiveRental({ createdAt: new Date(NOW.getTime() - 20 * 60_000) });
    fixture.reads = [
      [expiredRental],
      [{ ...availableVehicle, status: "INACTIVE" }],
      [expiredRental],
    ];
    await expect(
      cancelAgreement(
        {
          rentalId: RENTAL_ID,
          confirmed: "on",
          startingKm: 10000,
          endingKm: 10020,
          remarks: "Late cancel",
        },
        branchAStaff,
      ),
    ).rejects.toThrow("15-minute cancellation window has expired");

    // Admin with rentals:approve overrides expired window, frees vehicle, keeps ledger intact
    fixture.reads = [
      [expiredRental],
      [{ ...availableVehicle, status: "INACTIVE" }],
      [expiredRental],
    ];
    await cancelAgreement(
      {
        rentalId: RENTAL_ID,
        confirmed: "on",
        startingKm: 10000,
        endingKm: 10020,
        remarks: "Admin approved cancel",
      },
      branchAAdmin,
    );
    expect(fixture.writes.find((w) => w.table === rentalCancellations)?.value).toMatchObject({
      overridden: true,
      endingKm: 10020,
    });
    expect(fixture.writes.find((w) => w.table === vehicles)?.value).toMatchObject({
      status: "AVAILABLE",
      currentOdometerKm: 10020,
    });
    expect(fixture.writes.some((w) => w.op === "delete")).toBe(false);
  });

  it("validates vehicle return time/odometer and recalculates grace, hourly, daily rollover, overdue fine & excess KM", async () => {
    // 1. Future return time rejected via lifecycle action with fieldErrors.returnedAt
    fixture.actor = branchAAdmin;
    const active = baseActiveRental();
    fixture.reads = [[active], [{ ...availableVehicle, status: "INACTIVE" }], [active]];
    const futureRes = await rentalLifecycleAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "return",
        rentalId: RENTAL_ID,
        returnedAt: "2026-12-01T13:00", // 1 hour after NOW
        endingKm: "10200",
      }),
    );
    expect(futureRes.status).toBe("error");
    expect(futureRes.fieldErrors?.returnedAt).toBe(
      "Return time must be between pickup and now in Oman time.",
    );

    // 2. Ending KM below starting KM rejected
    fixture.reads = [
      [active],
      [{ ...availableVehicle, currentOdometerKm: 9500, status: "INACTIVE" }],
      [active],
    ];
    await expect(
      returnContract(
        { rentalId: RENTAL_ID, returnedAt: "2026-12-01T12:00", endingKm: "9900" },
        branchAAdmin,
      ),
    ).rejects.toThrow("Ending KM cannot be below starting KM.");

    // 3. Within free 60-min grace period + within KM allowance (200 + 50 = 250 km): ZERO extra charges
    const graceRental = baseActiveRental({
      expectedReturnAt: new Date(NOW.getTime() - 45 * 60_000), // 45 min late <= 60 min grace
    });
    fixture.reads = [[graceRental], [{ ...availableVehicle, status: "INACTIVE" }], [graceRental]];
    await returnContract(
      { rentalId: RENTAL_ID, returnedAt: "2026-12-01T12:00", endingKm: "10250" },
      branchAAdmin,
    );
    expect(fixture.writes.filter((w) => w.table === rentalCharges)).toHaveLength(0);
    expect(fixture.writes.find((w) => w.table === rentals)?.value).toMatchObject({
      status: "RETURNED",
      totalBaisa: 25000,
    });

    // 4. Daily rollover (> 60 min grace + 4 hr window = 6 hrs late) replaces hourly fees + charges excess KM
    fixture.writes = [];
    const rolloverRental = baseActiveRental({
      expectedReturnAt: new Date(NOW.getTime() - 6 * 3_600_000), // 6 hrs late -> daily rollover
    });
    fixture.reads = [
      [rolloverRental],
      [{ ...availableVehicle, status: "INACTIVE" }],
      [rolloverRental],
    ];
    await returnContract(
      { rentalId: RENTAL_ID, returnedAt: "2026-12-01T12:00", endingKm: "10350" }, // 350 driven - 250 allowed = 100 excess km = 10,000 baisa
      branchAAdmin,
    );
    const rolloverCharges = fixture.writes
      .filter((w) => w.table === rentalCharges)
      .map((w) => [w.value?.component, w.value?.amountBaisa]);
    expect(rolloverCharges).toEqual([
      ["RENTAL", 25000],
      ["EXCESS_KM", 10000],
    ]);
    expect(fixture.writes.find((w) => w.table === rentals)?.value).toMatchObject({
      status: "RETURNED",
      returnOdometerKm: 10350,
      totalBaisa: 60000,
    });
    expect(fixture.writes.find((w) => w.table === vehicles)?.value).toMatchObject({
      status: "AVAILABLE",
      currentOdometerKm: 10350,
    });

    // 5. Open KM waives excess KM charge even when driven 5,000 km
    fixture.writes = [];
    const openKmRental = baseActiveRental({ openKm: true });
    fixture.reads = [[openKmRental], [{ ...availableVehicle, status: "INACTIVE" }], [openKmRental]];
    await returnContract(
      { rentalId: RENTAL_ID, returnedAt: "2026-12-01T12:00", endingKm: "15000" },
      branchAAdmin,
    );
    expect(fixture.writes.filter((w) => w.table === rentalCharges)).toHaveLength(0);
    expect(fixture.writes.filter((w) => w.table === customerLedger)).toHaveLength(0);
  });
});

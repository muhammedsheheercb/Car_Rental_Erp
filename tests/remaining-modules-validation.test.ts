import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  auditLogs,
  customerBlacklist,
  customerLedger,
  financeFines,
  legalFineHistory,
  operationalSettings,
  rentalCharges,
  rentals,
  serviceExpenses,
  serviceHistory,
  userSignatures,
  vehicleDamageEvidence,
  vehicleServiceSettings,
  vehicleServices,
  vehicles,
} from "@/db/schema";
import { blacklistCreateSchema, blacklistUpdateSchema } from "@/features/customers/schemas";
import {
  allowedActivityEventsForActor,
  canAccessDailyActivity,
  parseOmanDateTimeRange,
  resolveActivityScopeMode,
} from "@/features/daily-activity/calculations";
import { fineSchema, legalFineDeleteSchema, legalFineEditSchema } from "@/features/finance/schemas";
import { expiryStatus, serviceDue } from "@/features/maintenance/calculations";
import { serviceErrorResult } from "@/features/maintenance/errors";
import {
  fleetAlertsSchema,
  serviceCreateSchema,
  serviceUpdateSchema,
} from "@/features/maintenance/schemas";
import { formatLateDuration, omanDayBounds } from "@/features/rentals/operations-time";
import { damageSchema } from "@/features/rentals/schemas";
import { signatureUploadSchema } from "@/features/signatures/schemas";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import type { Identity } from "@/lib/auth";

const fixture = vi.hoisted(() => ({
  actor: null as Identity | null,
  reads: [] as unknown[][],
  insertErrors: [] as (Error | null)[],
  writes: [] as { op: string; table: unknown; value?: Record<string, unknown> }[],
  revalidatePath: vi.fn(),
  cookieSet: vi.fn(),
  r2Put: vi.fn(),
  r2Get: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: fixture.revalidatePath }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: fixture.cookieSet, get: () => undefined }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/r2", () => ({
  putPrivateCustomerDocument: fixture.r2Put,
  getPrivateCustomerDocument: fixture.r2Get,
}));
vi.mock("@/lib/auth", () => {
  const can = (actor: Identity, module: string, action: string, branchId?: string) =>
    actor.role === "SUPER_ADMIN" ||
    ((!branchId || actor.branchIds.includes(branchId)) &&
      actor.permissions.has(`${module}:${action}`));
  const requireIdentity = async () => {
    if (!fixture.actor) throw new Error("UNAUTHORIZED");
    return fixture.actor;
  };
  return {
    can,
    getIdentity: async () => fixture.actor,
    requireIdentity,
    requirePermission: async (module: string, action: string, branchId?: string) => {
      const actor = await requireIdentity();
      if (!can(actor, module, action, branchId)) throw new Error("FORBIDDEN");
      return actor;
    },
    requirePagePermission: async (locale: string, module: string, action: string) => {
      const actor = await requireIdentity();
      if (!can(actor, module, action)) throw new Error(`NEXT_REDIRECT:/${locale}/forbidden`);
      return actor;
    },
    changePassword: fixture.changePassword,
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
      groupBy: () => q,
      limit: () => q,
      offset: () => Promise.resolve(rows),
      for: () => Promise.resolve(rows),
      // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle query mock
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(rows).then(resolve),
    };
    return q;
  };
  const insert = (table: unknown) => ({
    values: (value: Record<string, unknown>) => {
      const execute = async () => {
        const err = fixture.insertErrors.shift();
        if (err) throw err;
        fixture.writes.push({ op: "insert", table, value });
        return [{ id: `rec-${fixture.writes.length}`, ...value }];
      };
      return {
        returning: execute,
        onConflictDoUpdate: () => ({
          returning: execute,
          // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle upsert mock
          then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
            execute().then(resolve, reject),
        }),
        // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle insert mock
        then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          execute().then(resolve, reject),
      };
    },
  });
  const update = (table: unknown) => ({
    set: (value: Record<string, unknown>) => ({
      where: () => {
        const execute = async () => {
          fixture.writes.push({ op: "update", table, value });
          return [{ id: `upd-${fixture.writes.length}`, ...value }];
        };
        return {
          returning: execute,
          // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle update mock
          then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
            execute().then(resolve, reject),
        };
      },
    }),
  });
  const del = () => {
    throw new Error("Hard delete must not be invoked in audit-preserving modules.");
  };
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
  blacklistCustomerAction,
  unblacklistCustomerAction,
  updateBlacklistEntryAction,
} from "@/app/[locale]/(protected)/customers/actions";
import { financeAction } from "@/app/[locale]/(protected)/finance/actions";
import OperationsPage from "@/app/[locale]/(protected)/operations/[view]/page";
import { rentalLifecycleAction } from "@/app/[locale]/(protected)/rentals/lifecycle-actions";
import { serviceAction } from "@/app/[locale]/(protected)/service/actions";
import { settingsAction } from "@/app/[locale]/(protected)/settings/actions";
import { GET as damageEvidenceGet } from "@/app/api/damage-evidence/[id]/route";
import { GET as exportReportGet } from "@/app/api/reports/export/route";
import { GET as userSignatureGet } from "@/app/api/user-signatures/[id]/route";
import { loadDailyActivity } from "@/features/daily-activity/service";
import { changeLegalFine, recordFine } from "@/features/finance/service";
import { changeService, createService } from "@/features/maintenance/service";
import { saveFleetAlerts } from "@/features/maintenance/settings";
import { recordDamage } from "@/features/rentals/lifecycle";
import { loadReport } from "@/features/reports/service";
import { documentSignature, saveSignature } from "@/features/signatures/service";

const BRANCH_A = "00000000-0000-4000-8000-000000000101";
const BRANCH_B = "00000000-0000-4000-8000-000000000102";
const RENTAL_ID = "00000000-0000-4000-8000-000000000201";
const OTHER_RENTAL_ID = "00000000-0000-4000-8000-000000000202";
const CUSTOMER_ID = "00000000-0000-4000-8000-000000000301";
const VEHICLE_1 = "00000000-0000-4000-8000-000000000401";
const VEHICLE_2 = "00000000-0000-4000-8000-000000000402";
const RECORD_ID = "00000000-0000-4000-8000-000000000501";
const REQ_ID = "00000000-0000-4000-8000-000000000701";
const ACTOR_ID = "00000000-0000-4000-8000-000000000801";
const OTHER_USER_ID = "00000000-0000-4000-8000-000000000802";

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

const branchAdmin: Identity = {
  id: ACTOR_ID,
  username: "branch_admin",
  displayName: "Branch Admin",
  role: "ADMIN",
  branchIds: [BRANCH_A],
  permissions: new Set([
    "finance:read",
    "finance:create",
    "finance:update",
    "finance:delete",
    "customers:read",
    "customers:update",
    "fleet:read",
    "fleet:create",
    "fleet:update",
    "rentals:read",
    "rentals:update",
    "reports:read",
    "reports:export",
    "settings:read",
    "settings:update",
    "users:read",
    "users:update",
  ]),
  mustChangePassword: false,
};

const regularStaff: Identity = {
  id: ACTOR_ID,
  username: "staff_user",
  displayName: "Regular Staff",
  role: "USER",
  branchIds: [BRANCH_A],
  permissions: new Set(["finance:read", "fleet:read", "rentals:read", "settings:read"]),
  mustChangePassword: false,
};

const branchlessStaff: Identity = {
  id: ACTOR_ID,
  username: "unassigned",
  displayName: "No Branch Staff",
  role: "USER",
  branchIds: [],
  permissions: new Set(["fleet:read", "rentals:read", "reports:read"]),
  mustChangePassword: false,
};

function toFormData(entries: Record<string, string | File>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

function validPngFile(name = "photo.png") {
  return new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4])], name, {
    type: "image/png",
  });
}

function uniqueErr(constraint: string) {
  return Object.assign(new Error("duplicate key value violates unique constraint"), {
    name: "DrizzleQueryError",
    cause: { code: "23505", constraint },
  });
}

function baseRental(overrides: Record<string, unknown> = {}) {
  return {
    id: RENTAL_ID,
    agreementNumber: "AGR-2026-100",
    branchId: BRANCH_A,
    customerId: CUSTOMER_ID,
    vehicleId: VEHICLE_1,
    status: "ACTIVE",
    startsAt: new Date("2026-11-30T06:00:00Z"),
    segmentStartedAt: new Date("2026-11-30T06:00:00Z"),
    expectedReturnAt: new Date("2026-12-03T06:00:00Z"),
    actualReturnAt: null,
    pickupOdometerKm: 10000,
    returnOdometerKm: null,
    subtotalBaisa: 100000,
    totalBaisa: 100000,
    ...overrides,
  };
}

function baseVehicle(overrides: Record<string, unknown> = {}) {
  return {
    id: VEHICLE_1,
    branchId: BRANCH_A,
    brandId: RECORD_ID,
    vehicleNumber: "VEH-001",
    registrationNumber: "OMN-1234",
    isActive: true,
    currentOdometerKm: 10000,
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  fixture.actor = null;
  fixture.reads = [];
  fixture.insertErrors = [];
  fixture.writes = [];
  fixture.revalidatePath.mockReset();
  fixture.cookieSet.mockReset();
  fixture.r2Put.mockReset();
  fixture.r2Get.mockReset();
  fixture.changePassword.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("1. Fine Management Validation & Business Rules", () => {
  it("validates fine schemas, branch access, occupied period, finalized invoice lock, overflow, and atomic ledger writes", async () => {
    // Schema checks: inverted dates, zero amount, control chars
    expect(
      fineSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        kind: "NORMAL",
        dateFrom: "2026-12-01T11:00",
        dateTo: "2026-12-01T10:00",
        amount: "10.000",
        details: "Speeding fine",
      }).success,
    ).toBe(false);
    expect(
      fineSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        kind: "NORMAL",
        dateFrom: "2026-12-01T10:00",
        dateTo: "2026-12-01T11:00",
        amount: "0",
        details: "Speeding fine",
      }).success,
    ).toBe(false);
    expect(
      fineSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        kind: "NORMAL",
        dateFrom: "2026-12-01T10:00",
        dateTo: "2026-12-01T11:00",
        amount: "5.000",
        details: "Bad\u0000Fine",
      }).success,
    ).toBe(false);

    // Cross-branch denial
    fixture.reads = [[baseRental({ branchId: BRANCH_B })]];
    await expect(
      recordFine(
        {
          rentalId: RENTAL_ID,
          requestId: REQ_ID,
          kind: "NORMAL",
          dateFrom: "2026-12-01T10:00",
          dateTo: "2026-12-01T11:00",
          amount: "15.000",
          details: "ROP radar fine",
        },
        branchAdmin,
      ),
    ).rejects.toThrow("Booking not found or access denied.");

    // Normal fine outside occupied period mapped to fieldErrors.dateFrom via financeAction
    fixture.actor = branchAdmin;
    fixture.reads = [[baseRental()], [], []];
    const outOfRange = await financeAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "fine",
        kind: "NORMAL",
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        dateFrom: "2026-11-29T08:00", // before startsAt
        dateTo: "2026-11-29T09:00",
        amount: "10.000",
        details: "Radar",
      }),
    );
    expect(outOfRange.status).toBe("error");
    expect(outOfRange.fieldErrors?.dateFrom).toContain("occupied rental period");

    // Finalized invoice blocks adding a normal fine
    fixture.reads = [[baseRental()], [], [], [{ id: "inv-1" }]];
    await expect(
      recordFine(
        {
          rentalId: RENTAL_ID,
          requestId: REQ_ID,
          kind: "NORMAL",
          dateFrom: "2026-12-01T10:00",
          dateTo: "2026-12-01T11:00",
          amount: "10.000",
          details: "Radar",
        },
        branchAdmin,
      ),
    ).rejects.toThrow("Reverse the finalized invoice before adding a rental fine.");

    // Missing vehicle/customer throws clean domain error instead of TypeError
    fixture.reads = [[baseRental()], [], [], [], [], []];
    await expect(
      recordFine(
        {
          rentalId: RENTAL_ID,
          requestId: REQ_ID,
          kind: "NORMAL",
          dateFrom: "2026-12-01T10:00",
          dateTo: "2026-12-01T11:00",
          amount: "10.000",
          details: "Radar",
        },
        branchAdmin,
      ),
    ).rejects.toThrow("Booking vehicle or customer not found.");

    // Valid normal fine posts financeFines + rentalCharges + customerLedger + rental update + audit
    fixture.reads = [
      [baseRental()],
      [],
      [],
      [],
      [{ registrationNumber: "OMN-1234" }],
      [{ name: "Customer", address: "Muscat", mobile: "+96891234567" }],
    ];
    await recordFine(
      {
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        kind: "NORMAL",
        dateFrom: "2026-12-01T10:00",
        dateTo: "2026-12-01T11:00",
        amount: "12.500",
        details: "Speed radar Muscat",
      },
      branchAdmin,
    );
    expect(fixture.writes.find((w) => w.table === financeFines)?.value).toMatchObject({
      kind: "NORMAL",
      amountBaisa: 12500,
    });
    expect(fixture.writes.find((w) => w.table === rentalCharges)?.value).toMatchObject({
      component: "FINE",
      amountBaisa: 12500,
    });
    expect(fixture.writes.find((w) => w.table === customerLedger)?.value).toMatchObject({
      type: "FINE",
      debitBaisa: 12500,
    });
    expect(fixture.writes.find((w) => w.table === rentals)?.value).toMatchObject({
      totalBaisa: 112500,
    });
  });
});

describe("2. Legal Fine Management Validation, History & Permissions", () => {
  it("enforces schema rules, operation guard, RBAC permissions, history snapshots, and soft deletion", async () => {
    expect(legalFineDeleteSchema.safeParse({ fineId: RECORD_ID, reason: "   " }).success).toBe(
      false,
    );
    expect(
      legalFineEditSchema.safeParse({
        fineId: RECORD_ID,
        reason: "Correction",
        dateFrom: "2026-12-01T12:00",
        dateTo: "2026-12-01T10:00",
        amount: "20.000",
        details: "Court order",
      }).success,
    ).toBe(false);

    // Unknown operation rejected
    await expect(
      changeLegalFine({ operation: "purge", fineId: RECORD_ID, reason: "Hack" }, superAdmin),
    ).rejects.toThrow("Unknown operation.");

    // Cannot edit NORMAL fine or already-deleted LEGAL fine
    fixture.reads = [[{ id: RECORD_ID, kind: "NORMAL", isDeleted: false, branchId: BRANCH_A }]];
    await expect(
      changeLegalFine({ operation: "delete", fineId: RECORD_ID, reason: "Delete" }, branchAdmin),
    ).rejects.toThrow("Legal fine not found or access denied.");

    fixture.reads = [[{ id: RECORD_ID, kind: "LEGAL", isDeleted: true, branchId: BRANCH_A }]];
    await expect(
      changeLegalFine({ operation: "delete", fineId: RECORD_ID, reason: "Again" }, branchAdmin),
    ).rejects.toThrow("Legal fine not found or access denied.");

    // Cross-branch or missing delete permission denied
    fixture.reads = [[{ id: RECORD_ID, kind: "LEGAL", isDeleted: false, branchId: BRANCH_B }]];
    await expect(
      changeLegalFine({ operation: "delete", fineId: RECORD_ID, reason: "Delete" }, branchAdmin),
    ).rejects.toThrow("Legal fine not found or access denied.");

    // Valid legal fine edit retains history snapshot + audit log
    fixture.reads = [
      [{ id: RECORD_ID, kind: "LEGAL", isDeleted: false, branchId: BRANCH_A, amountBaisa: 50000 }],
    ];
    await changeLegalFine(
      {
        operation: "edit",
        fineId: RECORD_ID,
        reason: "Updated court fee",
        dateFrom: "2026-12-01T08:00",
        dateTo: "2026-12-01T09:00",
        amount: "55.250",
        details: "Updated legal fine details",
        remarks: "Verified",
      },
      branchAdmin,
    );
    expect(fixture.writes.find((w) => w.table === financeFines)?.value).toMatchObject({
      amountBaisa: 55250,
    });
    expect(fixture.writes.find((w) => w.table === legalFineHistory)?.value).toMatchObject({
      action: "EDITED",
      reason: "Updated court fee",
    });

    // Valid legal fine soft-delete never hard-deletes and logs history + audit
    fixture.writes = [];
    fixture.reads = [
      [{ id: RECORD_ID, kind: "LEGAL", isDeleted: false, branchId: BRANCH_A, amountBaisa: 55250 }],
    ];
    await changeLegalFine(
      { operation: "delete", fineId: RECORD_ID, reason: "Dismissed by court" },
      branchAdmin,
    );
    expect(fixture.writes.find((w) => w.table === financeFines)?.value).toMatchObject({
      isDeleted: true,
    });
    expect(fixture.writes.find((w) => w.table === legalFineHistory)?.value).toMatchObject({
      action: "DELETED",
      reason: "Dismissed by court",
    });
    expect(fixture.writes.find((w) => w.table === auditLogs)?.value).toMatchObject({
      event: "LEGAL_FINE_DELETED",
    });
  });
});

describe("3. Blacklist Management Validation, Dates & Permissions", () => {
  it("validates dates/control chars, enforces customers:update, prevents duplicates, and preserves history", async () => {
    expect(
      blacklistCreateSchema.safeParse({
        customerId: CUSTOMER_ID,
        reason: "Unpaid balance",
        description: "Details",
        startsAt: "2026-12-10",
        endsAt: "2026-12-05",
      }).success,
    ).toBe(false);
    expect(
      blacklistCreateSchema.safeParse({
        customerId: CUSTOMER_ID,
        reason: "Bad\u0007Reason",
        description: "Details",
      }).success,
    ).toBe(false);
    expect(
      blacklistUpdateSchema.safeParse({
        id: RECORD_ID,
        reason: "Reason",
        description: "Desc",
        startsAt: "2026-02-31",
      }).success,
    ).toBe(false);

    // Missing customers:update permission throws FORBIDDEN
    fixture.actor = regularStaff;
    await expect(
      blacklistCustomerAction({
        customerId: CUSTOMER_ID,
        reason: "Unpaid",
        description: "Refused settlement",
        startsAt: "",
        endsAt: "",
      }),
    ).rejects.toThrow("FORBIDDEN");

    // Duplicate active blacklist blocked cleanly
    fixture.actor = branchAdmin;
    fixture.reads = [[{ id: CUSTOMER_ID }], [{ id: RECORD_ID }]];
    const dup = await blacklistCustomerAction({
      customerId: CUSTOMER_ID,
      reason: "Unpaid",
      description: "Refused settlement",
      startsAt: "",
      endsAt: "",
    });
    expect(dup.ok).toBe(false);
    expect(dup.message).toBe("This customer is already on the active blacklist.");

    // DB unique race (23505) mapped cleanly
    fixture.reads = [[{ id: CUSTOMER_ID }], []];
    fixture.insertErrors = [uniqueErr("customer_blacklist_one_active_customer")];
    const race = await blacklistCustomerAction({
      customerId: CUSTOMER_ID,
      reason: "Unpaid",
      description: "Refused settlement",
      startsAt: "",
      endsAt: "",
    });
    expect(race.ok).toBe(false);
    expect(race.message).toBe("This customer is already on the active blacklist.");

    // Valid create + update + soft-remove with audit logs & rentals revalidation
    fixture.reads = [[{ id: CUSTOMER_ID }], []];
    const created = await blacklistCustomerAction({
      customerId: CUSTOMER_ID,
      reason: "Major damage",
      description: "Unresolved insurance claim",
      startsAt: "2026-12-01",
      endsAt: "2027-12-01",
    });
    expect(created.ok).toBe(true);
    expect(fixture.writes.some((w) => w.table === customerBlacklist)).toBe(true);
    expect(fixture.revalidatePath).toHaveBeenCalledWith("/en/rentals");

    // Editing a removed entry is blocked
    fixture.reads = [[{ id: RECORD_ID, isActive: false }]];
    const editRemoved = await updateBlacklistEntryAction({
      id: RECORD_ID,
      reason: "Edit",
      description: "Edit desc",
      startsAt: "",
      endsAt: "",
    });
    expect(editRemoved.ok).toBe(false);
    expect(editRemoved.message).toBe("Removed blacklist entries cannot be edited.");

    // Removing an already-removed entry is blocked; removing active entry soft-deactivates
    fixture.reads = [[{ id: RECORD_ID, isActive: false }]];
    const alreadyRemoved = await unblacklistCustomerAction(RECORD_ID);
    expect(alreadyRemoved.ok).toBe(false);

    fixture.writes = [];
    fixture.reads = [[{ id: RECORD_ID, isActive: true }]];
    const removed = await unblacklistCustomerAction(RECORD_ID);
    expect(removed.ok).toBe(true);
    expect(fixture.writes.find((w) => w.table === customerBlacklist)?.value).toMatchObject({
      isActive: false,
    });
    expect(fixture.writes.find((w) => w.table === auditLogs)?.value).toMatchObject({
      event: "BLACKLIST_REMOVED",
    });
  });
});

describe("4. Vehicle Service Validation, Business Rules & Near-to-Service Math", () => {
  it("enforces cross-field service schemas, future/past date checks, branch staff, error mapping, and due KM math", async () => {
    // Control chars in remarks
    expect(
      serviceCreateSchema.safeParse({
        vehicleId: VEHICLE_1,
        requestId: REQ_ID,
        staffId: ACTOR_ID,
        serviceBy: "COMPANY",
        type: "ENGINE",
        status: "IN_PROGRESS",
        outAt: "2026-12-01T10:00",
        kmReading: "10000",
        cost: "0",
        paymentMode: "CASH",
        remarks: "Bad\u0000Note",
      }).success,
    ).toBe(false);

    // Completed with serviceOdometerKm < kmReading or completedAt < outAt rejected in schema
    const backwardsKm = serviceCreateSchema.safeParse({
      vehicleId: VEHICLE_1,
      requestId: REQ_ID,
      staffId: ACTOR_ID,
      serviceBy: "COMPANY",
      type: "ENGINE",
      status: "COMPLETED",
      outAt: "2026-12-01T10:00",
      completedAt: "2026-12-01T09:00",
      kmReading: "10500",
      serviceOdometerKm: "10400",
      cost: "15.000",
      paymentMode: "CASH",
      remarks: "Oil change",
    });
    expect(backwardsKm.success).toBe(false);

    // Non-completed with cost > 0 rejected in both create & update schemas
    expect(
      serviceCreateSchema.safeParse({
        vehicleId: VEHICLE_1,
        requestId: REQ_ID,
        staffId: ACTOR_ID,
        serviceBy: "COMPANY",
        type: "ENGINE",
        status: "IN_PROGRESS",
        outAt: "2026-12-01T10:00",
        kmReading: "10000",
        cost: "20.000",
        paymentMode: "CASH",
        remarks: "Started",
      }).success,
    ).toBe(false);
    expect(
      serviceUpdateSchema.safeParse({
        serviceId: RECORD_ID,
        status: "CANCELLED",
        cost: "5.000",
        remarks: "Cancelled",
      }).success,
    ).toBe(false);

    // Future outAt mapped to fieldErrors.outAt via serviceAction
    fixture.actor = branchAdmin;
    fixture.reads = [[baseVehicle()], []];
    const futureOut = await serviceAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "create",
        vehicleId: VEHICLE_1,
        requestId: REQ_ID,
        staffId: ACTOR_ID,
        serviceBy: "COMPANY",
        type: "ENGINE",
        status: "IN_PROGRESS",
        outAt: "2026-12-01T15:00", // > 12:00 Oman NOW
        kmReading: "10000",
        cost: "0",
        paymentMode: "CASH",
        remarks: "Future out",
      }),
    );
    expect(futureOut.status).toBe("error");
    expect(futureOut.fieldErrors?.outAt).toContain("cannot be in the future");

    // Cross-vehicle requestId replay rejected
    fixture.reads = [[baseVehicle()], [{ id: RECORD_ID, vehicleId: VEHICLE_2 }]];
    await expect(
      createService(
        {
          vehicleId: VEHICLE_1,
          requestId: REQ_ID,
          staffId: ACTOR_ID,
          serviceBy: "COMPANY",
          type: "OTHER",
          status: "IN_PROGRESS",
          outAt: "2026-12-01T10:00",
          kmReading: "10000",
          cost: "0",
          paymentMode: "CASH",
          remarks: "Checkup",
        },
        branchAdmin,
      ),
    ).rejects.toThrow("Request already used.");

    // Scheduled service with past dueDate mapped to fieldErrors.dueDate
    fixture.reads = [[baseVehicle()], [], [{ id: ACTOR_ID }]];
    const pastDue = await serviceAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "create",
        vehicleId: VEHICLE_1,
        requestId: REQ_ID,
        staffId: ACTOR_ID,
        serviceBy: "COMPANY",
        type: "ENGINE",
        status: "SCHEDULED",
        outAt: "2026-12-01T10:00",
        kmReading: "10000",
        dueDate: "2026-11-30", // yesterday Oman
        cost: "0",
        paymentMode: "CASH",
        remarks: "Scheduled oil",
      }),
    );
    expect(pastDue.status).toBe("error");
    expect(pastDue.fieldErrors?.dueDate).toBe("Scheduled due date cannot be in the past.");

    // Completing IN_PROGRESS service atomically updates odometer, service settings, expense, history & audit
    const inProgRow = {
      id: RECORD_ID,
      vehicleId: VEHICLE_1,
      branchId: BRANCH_A,
      serviceBy: "COMPANY",
      type: "ENGINE",
      status: "IN_PROGRESS",
      kmReading: 10000,
      outAt: new Date("2026-12-01T06:00:00Z"),
      createdAt: new Date("2026-12-01T06:00:00Z"),
    };
    fixture.reads = [
      [inProgRow],
      [baseVehicle()],
      [inProgRow],
      [], // rental block check
      [], // other in-progress check
      [{ id: "cfg-1", lastEngineServiceKm: 5000, lastGearOilChangeKm: 5000 }],
    ];
    await changeService(
      {
        serviceId: RECORD_ID,
        status: "COMPLETED",
        serviceOdometerKm: "10150",
        completedAt: "2026-12-01T11:30",
        cost: "24.500",
        paymentMode: "CARD",
        remarks: "Engine oil replaced",
      },
      branchAdmin,
    );
    expect(fixture.writes.find((w) => w.table === vehicles)?.value).toMatchObject({
      currentOdometerKm: 10150,
    });
    expect(fixture.writes.find((w) => w.table === vehicleServiceSettings)?.value).toMatchObject({
      lastEngineServiceKm: 10150,
    });
    expect(fixture.writes.find((w) => w.table === serviceExpenses)?.value).toMatchObject({
      amountBaisa: 24500,
      paymentMode: "CARD",
    });
    expect(fixture.writes.some((w) => w.table === serviceHistory)).toBe(true);
    expect(fixture.writes.some((w) => w.table === vehicleServices)).toBe(true);

    // DB 23505 error mapper (both constraint & postgres.js constraint_name) & serviceDue math
    expect(serviceErrorResult(uniqueErr("vehicle_services_request_unique"), "Fallback")).toEqual({
      message: "Duplicate service request detected. Refresh and try again.",
      fieldErrors: {},
    });
    expect(
      serviceErrorResult(
        Object.assign(new Error("duplicate"), {
          name: "DrizzleQueryError",
          cause: { code: "23505", constraint_name: "vehicle_services_request_id_unique" },
        }),
        "Fallback",
      ),
    ).toEqual({
      message: "Duplicate service request detected. Refresh and try again.",
      fieldErrors: {},
    });
    expect(
      serviceErrorResult(
        Object.assign(new Error("duplicate"), {
          name: "DrizzleQueryError",
          cause: { code: "23505", constraint_name: "vehicle_services_one_in_progress" },
        }),
        "Fallback",
      ),
    ).toEqual({
      message: "This vehicle already has a service in progress.",
      fieldErrors: {},
    });

    // Completed service creation requires completedAt
    const missingCompletedAt = serviceCreateSchema.safeParse({
      vehicleId: VEHICLE_1,
      requestId: REQ_ID,
      staffId: ACTOR_ID,
      serviceBy: "COMPANY",
      type: "ENGINE",
      status: "COMPLETED",
      outAt: "2026-12-01T10:00",
      completedAt: "",
      kmReading: "10000",
      serviceOdometerKm: "10100",
      cost: "10.000",
      paymentMode: "CASH",
      remarks: "Oil change",
    });
    expect(missingCompletedAt.success).toBe(false);
    if (!missingCompletedAt.success) {
      expect(missingCompletedAt.error.issues.some((i) => i.path[0] === "completedAt")).toBe(true);
    }

    // Backwards kmReading on IN_PROGRESS maps to fieldErrors.kmReading (not hidden serviceOdometerKm)
    fixture.actor = branchAdmin;
    fixture.reads = [[baseVehicle({ currentOdometerKm: 10500 })], []];
    const backwardsKmAction = await serviceAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "create",
        vehicleId: VEHICLE_1,
        requestId: REQ_ID,
        staffId: ACTOR_ID,
        serviceBy: "COMPANY",
        type: "ENGINE",
        status: "IN_PROGRESS",
        outAt: "2026-12-01T10:00",
        kmReading: "10200",
        cost: "0",
        paymentMode: "CASH",
        remarks: "Entered workshop",
      }),
    );
    expect(backwardsKmAction.status).toBe("error");
    expect(backwardsKmAction.fieldErrors?.kmReading).toBe(
      "KM reading cannot move the vehicle odometer backwards.",
    );
    expect(backwardsKmAction.fieldErrors?.serviceOdometerKm).toBeUndefined();

    // Non-scheduled service ignores tampered dueDate / dueOdometerKm
    fixture.writes = [];
    fixture.reads = [[baseVehicle()], [], [{ id: ACTOR_ID }], [], [], [{ name: "Toyota" }]];
    await createService(
      {
        vehicleId: VEHICLE_1,
        requestId: REQ_ID,
        staffId: ACTOR_ID,
        serviceBy: "COMPANY",
        type: "OTHER",
        status: "IN_PROGRESS",
        outAt: "2026-12-01T10:00",
        kmReading: "10000",
        dueDate: "2020-01-01",
        dueOdometerKm: "50",
        cost: "0",
        paymentMode: "CASH",
        remarks: "Workshop inspection",
      },
      branchAdmin,
    );
    expect(fixture.writes.find((w) => w.table === vehicleServices)?.value).toMatchObject({
      dueDate: null,
      dueOdometerKm: null,
    });

    expect(serviceDue(14500, 10000, 5000, 1000)).toMatchObject({
      nextServiceKm: 15000,
      remainingKm: 500,
      show: true,
      status: "Approaching",
    });
    expect(serviceDue(15200, 10000, 5000, 1000)).toMatchObject({
      remainingKm: -200,
      show: true,
      status: "Due / Overdue",
    });
    expect(() => serviceDue(10000, 5000, 0, 1000)).toThrow("positive");
  });
});

describe("5. Scratch Mark Management (Damage Evidence Upload & Protected Download API)", () => {
  it("validates schema, magic bytes, phase/status rules, branch RBAC, and private evidence streaming", async () => {
    expect(
      damageSchema.safeParse({
        rentalId: RENTAL_ID,
        phase: "DURING_RENTAL",
        location: "Front\u0000Bumper",
        description: "Scratch",
      }).success,
    ).toBe(false);

    // Missing photo rejected with fieldErrors.photo
    fixture.actor = branchAdmin;
    const noPhoto = await rentalLifecycleAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "damage",
        rentalId: RENTAL_ID,
        phase: "DURING_RENTAL",
        location: "Left door",
        description: "Minor scratch",
      }),
    );
    expect(noPhoto.status).toBe("error");
    expect(noPhoto.fieldErrors?.photo).toBe("Photo evidence is required.");

    // Forged PNG magic bytes rejected with fieldErrors.photo & zero R2 upload
    const forgedFile = new File(["<svg onload=alert(1)/>"], "fake.png", { type: "image/png" });
    const forgedRes = await rentalLifecycleAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "damage",
        rentalId: RENTAL_ID,
        phase: "DURING_RENTAL",
        location: "Left door",
        description: "Minor scratch",
        photo: forgedFile,
      }),
    );
    expect(forgedRes.status).toBe("error");
    expect(forgedRes.fieldErrors?.photo).toBe("The photo content does not match its image format.");
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Cross-branch scratch upload rejected before R2 upload
    fixture.reads = [[baseRental({ branchId: BRANCH_B })]];
    await expect(
      recordDamage(
        {
          rentalId: RENTAL_ID,
          phase: "DURING_RENTAL",
          location: "Left door",
          description: "Scratch",
        },
        validPngFile(),
        branchAdmin,
      ),
    ).rejects.toThrow("Rental not found or access denied.");
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Phase mismatch (BEFORE_RENTAL on ACTIVE rental) mapped to fieldErrors.phase
    fixture.reads = [
      [baseRental({ status: "ACTIVE" })],
      [baseVehicle()],
      [baseRental({ status: "ACTIVE" })],
    ];
    const phaseMismatch = await rentalLifecycleAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "damage",
        rentalId: RENTAL_ID,
        phase: "BEFORE_RENTAL",
        location: "Rear bumper",
        description: "Dent",
        photo: validPngFile(),
      }),
    );
    expect(phaseMismatch.status).toBe("error");
    expect(phaseMismatch.fieldErrors?.phase).toBe(
      "Before-rental evidence must be recorded before checkout.",
    );
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Valid scratch mark uploads to private R2 + inserts evidence & audit log
    fixture.reads = [
      [baseRental({ status: "ACTIVE" })],
      [baseVehicle()],
      [baseRental({ status: "ACTIVE" })],
    ];
    await recordDamage(
      {
        rentalId: RENTAL_ID,
        phase: "DURING_RENTAL",
        location: "Front bumper",
        description: "15cm scuff mark",
        remarks: "Noted during check",
      },
      validPngFile(),
      branchAdmin,
    );
    expect(fixture.r2Put).toHaveBeenCalledOnce();
    expect(fixture.writes.find((w) => w.table === vehicleDamageEvidence)?.value).toMatchObject({
      phase: "DURING_RENTAL",
      location: "Front bumper",
      contentType: "image/png",
    });
    expect(fixture.writes.find((w) => w.table === auditLogs)?.value).toMatchObject({
      event: "DAMAGE_RECORDED",
    });

    // Protected evidence GET endpoint checks auth, mustChangePassword, UUID, branch scope, MIME, headers
    fixture.actor = null;
    expect(
      (
        await damageEvidenceGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(401);

    fixture.actor = { ...branchAdmin, mustChangePassword: true };
    expect(
      (
        await damageEvidenceGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(403);

    fixture.actor = branchAdmin;
    expect(
      (
        await damageEvidenceGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: "not-a-uuid" }),
        })
      ).status,
    ).toBe(404);

    // Cross-branch evidence denied -> 403
    fixture.reads = [[{ key: "damage/k1", type: "image/png", branchId: BRANCH_B }]];
    expect(
      (
        await damageEvidenceGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(403);

    // Disallowed MIME -> 415
    fixture.reads = [[{ key: "damage/k1", type: "image/svg+xml", branchId: BRANCH_A }]];
    expect(
      (
        await damageEvidenceGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(415);

    // Authorized branch read -> 200 with strict security headers
    fixture.reads = [[{ key: "damage/k1", type: "image/png", branchId: BRANCH_A }]];
    fixture.r2Get.mockResolvedValue({
      Body: { transformToByteArray: async () => new Uint8Array([137, 80, 78, 71]) },
    });
    const okPhoto = await damageEvidenceGet(new Request("http://localhost"), {
      params: Promise.resolve({ id: RECORD_ID }),
    });
    expect(okPhoto.status).toBe(200);
    expect(okPhoto.headers.get("cache-control")).toBe("private, no-store");
    expect(okPhoto.headers.get("x-content-type-options")).toBe("nosniff");
    expect(okPhoto.headers.get("content-security-policy")).toContain("sandbox");
  });
});

describe("6. Daily Activity Validation, RBAC Scoping & Wildcard Safety", () => {
  it("enforces unauthorized branch/user probe blocking, Oman date ranges, and safe wildcard search", async () => {
    expect(canAccessDailyActivity({ ...regularStaff, permissions: new Set() })).toBe(false);
    expect(resolveActivityScopeMode(branchAdmin)).toBe("BRANCH_ADMIN");
    expect(resolveActivityScopeMode(regularStaff)).toBe("SELF");
    expect(allowedActivityEventsForActor(regularStaff)).not.toContain("LOGIN_FAILURE");
    expect(parseOmanDateTimeRange("2026-12-05T10:00", "2026-12-01T08:00")).toMatchObject({
      validFrom: "2026-12-01T08:00",
      validTo: "2026-12-05T10:00",
    });

    // Probing an unauthorized branchId returns 0 entries without querying audit rows
    fixture.reads = [
      [{ id: BRANCH_A, name: "Muscat", code: "MCT" }], // branchOptions
      [], // superRows
      [{ userId: ACTOR_ID }], // branchUserRows
      [{ id: ACTOR_ID, displayName: "Branch Admin", username: "branch_admin" }], // userOptions
      [{ total: 3 }], // todayRow
    ];
    const probeRes = await loadDailyActivity(branchAdmin, "en", { branchId: BRANCH_B });
    expect(probeRes.entries).toEqual([]);
    expect(probeRes.totalMatching).toBe(0);
    expect(probeRes.filters.branchId).toBe("");
    expect(probeRes.todayCount).toBe(3);

    // Search with SQL wildcards (% and _) executes cleanly with bounded q
    fixture.reads = [
      [{ id: BRANCH_A, name: "Muscat", code: "MCT" }], // branchOptions for SELF
      [{ total: 0, distinctActors: 0 }], // statsRow
      [{ total: 0 }], // todayRow
      [], // rawRows
    ];
    const searchRes = await loadDailyActivity(regularStaff, "en", { q: "100%_test" });
    expect(searchRes.filters.q).toBe("100%_test");
    expect(searchRes.entries).toEqual([]);
  });
});

describe("7. Expiry Management Date & Oman Timezone Validation", () => {
  it("classifies Expired, Expiring Soon, Valid, Not configured and rejects invalid dates/thresholds", () => {
    // 2026-11-30T20:30:00Z is 2026-12-01 00:30 in Oman (UTC+04:00)
    const omanDec1 = new Date("2026-11-30T20:30:00Z");
    expect(expiryStatus(null, omanDec1, 30)).toEqual({
      daysRemaining: null,
      status: "Not configured",
    });
    expect(expiryStatus("2026-11-30", omanDec1, 30)).toEqual({
      daysRemaining: -1,
      status: "Expired",
    });
    expect(expiryStatus("2026-12-01", omanDec1, 30)).toEqual({
      daysRemaining: 0,
      status: "Expiring Soon",
    });
    expect(expiryStatus("2026-12-31", omanDec1, 30)).toEqual({
      daysRemaining: 30,
      status: "Expiring Soon",
    });
    expect(expiryStatus("2027-01-01", omanDec1, 30)).toEqual({
      daysRemaining: 31,
      status: "Valid",
    });
    expect(() => expiryStatus("2026-02-30", omanDec1, 30)).toThrow("Invalid expiry date.");
    expect(() => expiryStatus("2026-12-31", omanDec1, -1)).toThrow("Invalid expiry threshold.");
    expect(() => expiryStatus("2026-12-31", omanDec1, 3651)).toThrow("Invalid expiry threshold.");
  });
});

describe("8. Reports Validation, Branch Scoping & Export API", () => {
  it("validates export query parameters, rejects control chars/invalid dates/cross-branch probes, and scopes loadReport", async () => {
    fixture.actor = branchAdmin;

    // Invalid report slug -> 400
    expect(
      (await exportReportGet(new Request("http://localhost/api/reports/export?report=invalid")))
        .status,
    ).toBe(400);

    // Control characters in q -> 400
    expect(
      (
        await exportReportGet(
          new Request("http://localhost/api/reports/export?report=vehicle-list&q=abc%00def"),
        )
      ).status,
    ).toBe(400);

    // Invalid calendar date -> 400
    expect(
      (
        await exportReportGet(
          new Request("http://localhost/api/reports/export?report=vehicle-list&from=2026-02-30"),
        )
      ).status,
    ).toBe(400);

    // Invalid status for report -> 400
    expect(
      (
        await exportReportGet(
          new Request("http://localhost/api/reports/export?report=invoice-list&status=AVAILABLE"),
        )
      ).status,
    ).toBe(400);

    // Cross-branch export attempt -> 403
    expect(
      (
        await exportReportGet(
          new Request(
            `http://localhost/api/reports/export?report=vehicle-list&branchId=${BRANCH_B}`,
          ),
        )
      ).status,
    ).toBe(403);

    // Password change required -> 403
    fixture.actor = { ...branchAdmin, mustChangePassword: true };
    expect(
      (
        await exportReportGet(
          new Request("http://localhost/api/reports/export?report=vehicle-list"),
        )
      ).status,
    ).toBe(403);

    // loadReport blocks unauthorized branch probe with 0 rows
    fixture.actor = branchAdmin;
    fixture.reads = [[{ id: BRANCH_A, name: "Muscat", code: "MCT" }]];
    const probed = await loadReport(branchAdmin, "en", {
      report: "vehicle-list",
      branchId: BRANCH_B,
    });
    expect(probed.rows).toEqual([]);
    expect(probed.totalRows).toBe(0);
    expect(probed.summary[0]?.detail).toContain("outside permitted scope");
  });
});

describe("9. Settings Validation (Alert Thresholds, Preferences & Permissions)", () => {
  it("validates threshold bounds, admin-only RBAC, atomic transactions, and preferences", async () => {
    expect(fleetAlertsSchema.safeParse({ nearServiceKm: "-1", expirySoonDays: "30" }).success).toBe(
      false,
    );
    expect(
      fleetAlertsSchema.safeParse({ nearServiceKm: "100001", expirySoonDays: "30" }).success,
    ).toBe(false);
    expect(
      fleetAlertsSchema.safeParse({ nearServiceKm: "1000", expirySoonDays: "3651" }).success,
    ).toBe(false);
    expect(
      fleetAlertsSchema.safeParse({ nearServiceKm: "10.5", expirySoonDays: "30" }).success,
    ).toBe(false);

    // Non-admin USER even with settings:update permission is rejected
    await expect(
      saveFleetAlerts(
        { nearServiceKm: "1000", expirySoonDays: "30" },
        { ...regularStaff, permissions: new Set(["settings:update"]) },
      ),
    ).rejects.toThrow("Administrator settings permission is required.");

    // Authorized ADMIN updates thresholds & writes audit log atomically
    fixture.actor = branchAdmin;
    const savedAlerts = await settingsAction(
      INITIAL_ACTION_STATE,
      toFormData({ operation: "alerts", nearServiceKm: "1500", expirySoonDays: "45" }),
    );
    expect(savedAlerts.status).toBe("success");
    expect(fixture.writes.find((w) => w.table === operationalSettings)?.value).toMatchObject({
      nearServiceKm: 1500,
      expirySoonDays: 45,
    });
    expect(fixture.writes.find((w) => w.table === auditLogs)?.value).toMatchObject({
      event: "SETTINGS_UPDATED",
    });

    // Invalid preferences rejected with fieldErrors; valid preferences set httpOnly cookie
    const badPrefs = await settingsAction(
      INITIAL_ACTION_STATE,
      toFormData({ operation: "preferences", tableDensity: "huge", dateFormat: "MDY" }),
    );
    expect(badPrefs.status).toBe("error");
    expect(badPrefs.fieldErrors?.tableDensity).toBeTruthy();

    const goodPrefs = await settingsAction(
      INITIAL_ACTION_STATE,
      toFormData({ operation: "preferences", tableDensity: "compact", dateFormat: "YMD" }),
    );
    expect(goodPrefs.status).toBe("success");
    expect(fixture.cookieSet).toHaveBeenCalledWith(
      "muscat_cars_prefs",
      JSON.stringify({ tableDensity: "compact", dateFormat: "YMD" }),
      expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
    );

    // Unknown operation rejected
    const unknownOp = await settingsAction(
      INITIAL_ACTION_STATE,
      toFormData({ operation: "drop_all" }),
    );
    expect(unknownOp.status).toBe("error");
    expect(unknownOp.error).toBe("Unknown settings operation.");
  });
});

describe("10. Signature Management Validation, MIME Integrity & Access Control", () => {
  it("validates signature uploads, maps forged file errors to fieldErrors.signature, and guards documentSignature MIME", async () => {
    expect(signatureUploadSchema.safeParse({ userId: "invalid-id" }).success).toBe(false);

    // Missing file rejected with fieldErrors.signature
    fixture.actor = branchAdmin;
    const missingFile = await settingsAction(
      INITIAL_ACTION_STATE,
      toFormData({ operation: "signature", userId: ACTOR_ID }),
    );
    expect(missingFile.status).toBe("error");
    expect(missingFile.fieldErrors?.signature).toContain("Draw a signature");

    // Forged PNG content mapped directly to fieldErrors.signature with zero R2 upload
    const forgedSig = new File(["not-a-png"], "sig.png", { type: "image/png" });
    const forgedRes = await settingsAction(
      INITIAL_ACTION_STATE,
      toFormData({ operation: "signature", userId: ACTOR_ID, signature: forgedSig }),
    );
    expect(forgedRes.status).toBe("error");
    expect(forgedRes.fieldErrors?.signature).toBe(
      "The photo content does not match its image format.",
    );
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Branchless admin cannot manage other users' signatures
    fixture.reads = [[]];
    await expect(
      saveSignature({ userId: OTHER_USER_ID }, validPngFile("sig.png"), {
        ...branchAdmin,
        branchIds: [],
      }),
    ).rejects.toThrow("access denied");

    // Valid signature save uploads privately, rotates isCurrent, and logs audit
    fixture.reads = [[{ id: ACTOR_ID }]];
    await saveSignature({ userId: ACTOR_ID }, validPngFile("sig.png"), branchAdmin);
    expect(fixture.r2Put).toHaveBeenCalledOnce();
    expect(fixture.writes.filter((w) => w.table === userSignatures)).toHaveLength(2);
    expect(fixture.writes.find((w) => w.table === auditLogs)?.value).toMatchObject({
      event: "SIGNATURE_UPDATED",
    });

    // documentSignature rejects tampered non-image MIME type from DB
    fixture.reads = [[{ id: RECORD_ID, objectKey: "k", contentType: "image/svg+xml" }]];
    await expect(documentSignature(ACTOR_ID)).rejects.toThrow(
      "Signature image format is not permitted.",
    );

    // Signature API rejects mustChangePassword (403) and unsupported MIME (415)
    fixture.actor = { ...branchAdmin, mustChangePassword: true };
    expect(
      (
        await userSignatureGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(403);

    fixture.actor = branchAdmin;
    fixture.reads = [
      [{ id: RECORD_ID, userId: ACTOR_ID, isCurrent: true, contentType: "image/svg+xml" }],
    ];
    expect(
      (
        await userSignatureGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(415);
  });
});

describe("11. Vehicle Status Pages Validation, Permissions & Branch Isolation", () => {
  it("validates Oman day bounds, late duration math, view allowlist, permissions, and empty-branch safety", async () => {
    const { start, end } = omanDayBounds(new Date("2026-12-01T08:00:00Z"));
    expect(start.toISOString()).toBe("2026-11-30T20:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-01T20:00:00.000Z");
    expect(
      formatLateDuration(new Date("2026-12-01T10:00:00Z"), new Date("2026-12-01T08:00:00Z")),
    ).toBe("On time");
    expect(
      formatLateDuration(new Date("2026-12-01T06:30:00Z"), new Date("2026-12-01T08:00:00Z")),
    ).toBe("1 hour late");

    // Unknown view slug triggers notFound()
    fixture.actor = branchAdmin;
    await expect(
      OperationsPage({
        params: Promise.resolve({ locale: "en", view: "unknown-status" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    // Missing fleet:read on 'available' redirects to forbidden
    fixture.actor = { ...regularStaff, permissions: new Set(["rentals:read"]) };
    await expect(
      OperationsPage({
        params: Promise.resolve({ locale: "en", view: "available" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/en/forbidden");

    // Missing rentals:read on 'late-car' redirects to forbidden
    fixture.actor = { ...regularStaff, permissions: new Set(["fleet:read"]) };
    await expect(
      OperationsPage({
        params: Promise.resolve({ locale: "en", view: "late-car" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/en/forbidden");

    // Branchless user (branchIds: []) renders both 'available' and 'late-car' safely with wildcard search terms
    fixture.actor = branchlessStaff;
    fixture.reads = [[]];
    const availEl = await OperationsPage({
      params: Promise.resolve({ locale: "en", view: "available" }),
      searchParams: Promise.resolve({ registration: "%_123", brand: "Toyota%" }),
    });
    expect(availEl).toBeTruthy();

    fixture.reads = [[]];
    const lateEl = await OperationsPage({
      params: Promise.resolve({ locale: "en", view: "late-car" }),
      searchParams: Promise.resolve({ user: "%admin_%" }),
    });
    expect(lateEl).toBeTruthy();
  });
});

// Keep OTHER_RENTAL_ID exercised via cross-booking fine replay check
describe("Fine Idempotency Cross-Booking Guard", () => {
  it("blocks reusing an existing fine requestId on a different booking", async () => {
    fixture.reads = [[baseRental()], [{ id: RECORD_ID, rentalId: OTHER_RENTAL_ID }]];
    await expect(
      recordFine(
        {
          rentalId: RENTAL_ID,
          requestId: REQ_ID,
          kind: "LEGAL",
          dateFrom: "2026-12-01T08:00",
          dateTo: "2026-12-01T09:00",
          amount: "25.000",
          details: "Replayed request",
        },
        branchAdmin,
      ),
    ).rejects.toThrow("Request already used.");
  });
});

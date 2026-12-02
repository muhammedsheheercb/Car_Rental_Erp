import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  auditLogs,
  customerLedger,
  invoices,
  paymentCorrections,
  payments,
  refundApprovals,
  rentalCharges,
  rentals,
  rentalVehicleSwaps,
  vehicles,
} from "@/db/schema";
import {
  assertPaymentAllowed,
  calculateBalance,
  calculatePayback,
  MAX_BAISA,
  parseOMR,
  refundApprovalCredit,
} from "@/features/finance/calculations";
import { financialErrorResult } from "@/features/finance/errors";
import {
  correctionSchema,
  financePaymentSchema,
  fineSchema,
  refundSchema,
} from "@/features/finance/schemas";
import { invoiceCalculation, omrInput } from "@/features/invoices/calculations";
import { invoiceSaveSchema, invoiceVoidSchema } from "@/features/invoices/schemas";
import { buildRunningLedger, summarizeCustomerFinancials } from "@/features/ledger/calculations";
import { transferBalance, transferMileage } from "@/features/transfers/calculations";
import { vehicleTransferSchema } from "@/features/transfers/schemas";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import type { Identity } from "@/lib/auth";

const fixture = vi.hoisted(() => ({
  actor: null as Identity | null,
  reads: [] as unknown[][],
  insertErrors: [] as (Error | null)[],
  updateErrors: [] as (Error | null)[],
  writes: [] as { op: string; table: unknown; value?: Record<string, unknown> }[],
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: fixture.revalidatePath }));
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
      limit: () => Promise.resolve(rows),
      for: () => Promise.resolve(rows),
      // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle query mock
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(rows).then(resolve),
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
          const err = fixture.updateErrors.shift();
          if (err) throw err;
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
    throw new Error("Destructive deletion is forbidden in financial transactions.");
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

import { financeAction } from "@/app/[locale]/(protected)/finance/actions";
import { invoiceAction } from "@/app/[locale]/(protected)/invoices/actions";
import { transferAction } from "@/app/[locale]/(protected)/transfers/actions";
import {
  approveRefund,
  correctPayment,
  recordFine,
  recordPayment,
} from "@/features/finance/service";
import { saveInvoice, voidInvoice } from "@/features/invoices/service";
import { loadCustomerLedger } from "@/features/ledger/service";
import { swapVehicle } from "@/features/transfers/service";

const BRANCH_A = "00000000-0000-4000-8000-000000000101";
const BRANCH_B = "00000000-0000-4000-8000-000000000102";
const RENTAL_ID = "00000000-0000-4000-8000-000000000201";
const OTHER_RENTAL_ID = "00000000-0000-4000-8000-000000000202";
const CUSTOMER_ID = "00000000-0000-4000-8000-000000000301";
const VEHICLE_1 = "00000000-0000-4000-8000-000000000401";
const VEHICLE_2 = "00000000-0000-4000-8000-000000000402";
const PAYMENT_ID = "00000000-0000-4000-8000-000000000501";
const INVOICE_ID = "00000000-0000-4000-8000-000000000601";
const REQ_ID = "00000000-0000-4000-8000-000000000701";
const ACTOR_ID = "00000000-0000-4000-8000-000000000801";

const NOW = new Date("2026-12-01T08:00:00Z");

const superAdmin: Identity = {
  id: ACTOR_ID,
  username: "owner",
  displayName: "System Owner",
  role: "SUPER_ADMIN",
  branchIds: [],
  permissions: new Set(),
  mustChangePassword: false,
};

const financeStaffBasic: Identity = {
  id: ACTOR_ID,
  username: "cashier",
  displayName: "Branch A Cashier",
  role: "USER",
  branchIds: [BRANCH_A],
  permissions: new Set(["finance:create", "finance:read", "finance:update", "rentals:update"]),
  mustChangePassword: false,
};

const financeManager: Identity = {
  id: ACTOR_ID,
  username: "fin_mgr",
  displayName: "Branch A Manager",
  role: "ADMIN",
  branchIds: [BRANCH_A],
  permissions: new Set([
    "finance:create",
    "finance:read",
    "finance:update",
    "finance:delete",
    "finance:approve",
    "finance:override_price",
    "rentals:update",
  ]),
  mustChangePassword: false,
};

const baseRental = (overrides: Record<string, unknown> = {}) => ({
  id: RENTAL_ID,
  agreementNumber: "OMR-20261201-FIN001",
  customerId: CUSTOMER_ID,
  vehicleId: VEHICLE_1,
  branchId: BRANCH_A,
  status: "ACTIVE" as const,
  startsAt: new Date("2026-11-28T06:00:00Z"),
  segmentStartedAt: null as Date | null,
  expectedReturnAt: new Date("2026-12-05T06:00:00Z"),
  actualReturnAt: null as Date | null,
  pickupOdometerKm: 10000,
  returnOdometerKm: null as number | null,
  includedKm: 500,
  freeKm: 50,
  openKm: false,
  excessKmChargeBaisa: 100,
  depositBaisa: 20000,
  subtotalBaisa: 100000,
  taxBaisa: 0,
  totalBaisa: 100000,
  ...overrides,
});

const toFormData = (obj: Record<string, unknown>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) fd.set(k, String(v));
  }
  return fd;
};

const uniqueConstraintErr = (constraint: string) =>
  Object.assign(new Error("duplicate key value violates unique constraint"), {
    name: "DrizzleQueryError",
    cause: { code: "23505", constraint },
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  fixture.actor = null;
  fixture.reads = [];
  fixture.insertErrors = [];
  fixture.updateErrors = [];
  fixture.writes = [];
  fixture.revalidatePath.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("OMR Exact Decimal Arithmetic (3 Decimal Places / Integer Baisa)", () => {
  it("parses and formats OMR decimals exactly using BigInt without floating-point drift", () => {
    // Classic IEEE-754 hazard: 0.1 + 0.2 === 0.30000000000000004 in floats, exact 300 baisa here
    expect(parseOMR("0.1") + parseOMR("0.2")).toBe(300);
    expect(omrInput(parseOMR("0.1") + parseOMR("0.2"))).toBe("0.300");
    expect(parseOMR("0.001")).toBe(1);
    expect(parseOMR("125.05")).toBe(125050);
    expect(parseOMR("2147483.647")).toBe(MAX_BAISA);
    expect(omrInput(MAX_BAISA)).toBe("2147483.647");
    expect(omrInput(-12345)).toBe("-12.345");
    expect(omrInput(0)).toBe("0.000");

    // Rejects >3 decimals, negatives, signs, commas, scientific notation, overflow, DoS lengths
    for (const bad of [
      "",
      "   ",
      "-1",
      "-0.001",
      "+5",
      "10.1234",
      "1,000.000",
      "1e3",
      "NaN",
      "2147483.648",
      "9".repeat(40),
    ]) {
      expect(() => parseOMR(bad)).toThrow();
    }

    expect(calculateBalance(125050, 75025)).toBe(50025);
    expect(calculatePayback(30000, 10000, -15000)).toEqual({
      approvedBaisa: 30000,
      returnedBaisa: 10000,
      remainingBaisa: 20000,
      payableBaisa: 15000,
    });
    expect(refundApprovalCredit(-5000, 0, 15000)).toBe(10000);
    expect(() => assertPaymentAllowed(0, 10000)).toThrow("positive");
    expect(() => assertPaymentAllowed(10001, 10000)).toThrow("exceeds");
  });

  it("rejects control characters and invalid amounts across financial, invoice, and transfer schemas", () => {
    expect(
      financePaymentSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        kind: "ADVANCE",
        amount: "0.000",
        method: "CASH",
      }).success,
    ).toBe(false);
    expect(
      financePaymentSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        kind: "ADVANCE",
        amount: "10.000",
        method: "CASH",
        reference: "REF\nINJECT",
      }).success,
    ).toBe(false);
    expect(
      refundSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        amount: "5",
        remarks: "Bad\u0007remark",
      }).success,
    ).toBe(false);
    expect(
      correctionSchema.safeParse({
        paymentId: PAYMENT_ID,
        amount: "10",
        method: "ONLINE",
        remarks: "Fix",
      }).success,
    ).toBe(false);
    expect(
      fineSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        kind: "NORMAL",
        dateFrom: "2026-12-01T10:00",
        dateTo: "2026-12-01T09:00",
        amount: "10",
        details: "Speeding",
      }).success,
    ).toBe(false);
    expect(
      invoiceSaveSchema.safeParse({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        washing: "0",
        petrol: "0",
        discount: "0",
        received: "1.000",
        method: "CASH",
        status: "DRAFT",
      }).success,
    ).toBe(false);
    expect(
      invoiceVoidSchema.safeParse({ invoiceId: INVOICE_ID, reason: "Bad\u0000Void" }).success,
    ).toBe(false);
    expect(
      vehicleTransferSchema.safeParse({
        rentalId: RENTAL_ID,
        newVehicleId: VEHICLE_2,
        requestId: REQ_ID,
        transferredAt: "2026-12-01T10:00",
        endingKm: "10200",
        newStartingKm: "5000",
        damage: "2000000.000",
        washing: "200000.000",
        petrol: "0",
        received: "0",
        method: "CASH",
        remarks: "Overflow check",
      }).success,
    ).toBe(false);
  });
});

describe("1 & 4 & 5. Advance Collection, Receipts & Payment Records (Idempotency & Corrections)", () => {
  it("enforces Advance status restriction, balance cap, cross-booking replay guard, and atomic rollback", async () => {
    fixture.actor = financeStaffBasic;

    // Cross-branch payment mutation rejected by server branch scope check
    fixture.reads = [[baseRental({ branchId: BRANCH_B })]];
    await expect(
      recordPayment(
        { rentalId: RENTAL_ID, requestId: REQ_ID, kind: "ADVANCE", amount: "10", method: "CASH" },
        financeStaffBasic,
      ),
    ).rejects.toThrow("Booking not found or access denied.");

    // Advance blocked on RETURNED rental
    fixture.reads = [[baseRental({ status: "RETURNED" })], [], [{ balance: 50000 }], [], []];
    const returnedRes = await financeAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "payment",
        kind: "ADVANCE",
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        amount: "10.000",
        method: "CASH",
      }),
    );
    expect(returnedRes.status).toBe("error");
    expect(returnedRes.error).toBe("Advances require a booked or rented vehicle.");

    // Cross-booking requestId replay rejected
    fixture.reads = [[baseRental()], [{ id: PAYMENT_ID, rentalId: OTHER_RENTAL_ID }]];
    await expect(
      recordPayment(
        { rentalId: RENTAL_ID, requestId: REQ_ID, kind: "ADVANCE", amount: "10", method: "CASH" },
        financeStaffBasic,
      ),
    ).rejects.toThrow("Request already used.");

    // Receipt exceeding server balance returns structured fieldErrors.amount
    fixture.reads = [[baseRental()], [], [{ balance: 25500 }], [], []];
    const overpayRes = await financeAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "payment",
        kind: "RECEIPT",
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        amount: "25.501",
        method: "CARD",
      }),
    );
    expect(overpayRes.status).toBe("error");
    expect(overpayRes.fieldErrors?.amount).toBe("Payment exceeds the remaining permitted amount.");

    // DB-level duplicate requestId (23505) mapped cleanly without leaking SQL error
    fixture.reads = [[baseRental()], [], [{ balance: 50000 }], [], []];
    fixture.insertErrors = [uniqueConstraintErr("payments_request_unique")];
    const dupRes = await financeAction(
      INITIAL_ACTION_STATE,
      toFormData({
        operation: "payment",
        kind: "RECEIPT",
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        amount: "10.000",
        method: "CASH",
      }),
    );
    expect(dupRes.status).toBe("error");
    expect(dupRes.error).toBe("Duplicate payment request detected. Refresh and try again.");

    // Transaction rollback if customerLedger write fails after payments insert
    fixture.reads = [[baseRental()], [], [{ balance: 50000 }], [], []];
    fixture.insertErrors = [null, new Error("Simulated ledger failure")];
    await expect(
      recordPayment(
        { rentalId: RENTAL_ID, requestId: REQ_ID, kind: "RECEIPT", amount: "10", method: "CASH" },
        financeStaffBasic,
      ),
    ).rejects.toThrow("Simulated ledger failure");
    expect(fixture.writes).toHaveLength(0);
  });

  it("enforces receipt correction rules, permissions, balance caps, and reversal/replacement integrity", async () => {
    const receiptRow = {
      id: PAYMENT_ID,
      rentalId: RENTAL_ID,
      customerId: CUSTOMER_ID,
      branchId: BRANCH_A,
      kind: "RECEIPT" as const,
      direction: "RECEIPT" as const,
      method: "CASH" as const,
      amountBaisa: 20000,
      receiptNumber: "RCT-ORIG",
    };

    // Cannot correct a PAYBACK record
    fixture.reads = [[{ ...receiptRow, kind: "PAYBACK" }], [baseRental()]];
    await expect(
      correctPayment(
        { paymentId: PAYMENT_ID, amount: "15", method: "CASH", remarks: "Wrong type" },
        financeManager,
      ),
    ).rejects.toThrow("Only receipts and advances");

    // Replacement exceeding (balance + original amount) rejected
    // Balance is 10,000 + original 20,000 = max 30,000; attempting 30.001 fails
    fixture.reads = [[receiptRow], [baseRental()], [], [], [{ balance: 10000 }], [], [receiptRow]];
    await expect(
      correctPayment(
        { paymentId: PAYMENT_ID, amount: "30.001", method: "CARD", remarks: "Over-replacement" },
        financeManager,
      ),
    ).rejects.toThrow("exceeds");
    expect(fixture.writes).toHaveLength(0);

    // Valid correction posts REVERSAL (CASH) + replacement RECEIPT (CARD) + paymentCorrections + audit
    fixture.reads = [[receiptRow], [baseRental()], [], [], [{ balance: 10000 }], [], [receiptRow]];
    await correctPayment(
      {
        paymentId: PAYMENT_ID,
        amount: "15.500",
        method: "CARD",
        remarks: "Paid OMR 15.500 by card",
      },
      financeManager,
    );
    const posted = fixture.writes.filter((w) => w.table === payments).map((w) => w.value);
    expect(posted).toHaveLength(2);
    expect(posted[0]).toMatchObject({
      kind: "REVERSAL",
      direction: "PAYBACK",
      method: "CASH",
      amountBaisa: 20000,
    });
    expect(posted[1]).toMatchObject({
      kind: "RECEIPT",
      direction: "RECEIPT",
      method: "CARD",
      amountBaisa: 15500,
    });
    expect(fixture.writes.some((w) => w.table === paymentCorrections)).toBe(true);
    expect(
      fixture.writes.some((w) => w.table === auditLogs && w.value?.event === "PAYMENT_CORRECTED"),
    ).toBe(true);
  });
});

describe("2. Payback & Refund Approval Validation", () => {
  it("enforces approval permissions, cross-booking requestId replay, net-collected cap, and payableBaisa limit", async () => {
    // Basic staff lacks finance:approve
    fixture.reads = [[baseRental()]];
    await expect(
      approveRefund(
        { rentalId: RENTAL_ID, requestId: REQ_ID, amount: "10", remarks: "Unauthorized refund" },
        financeStaffBasic,
      ),
    ).rejects.toThrow("access denied");

    // Cross-booking requestId replay on approveRefund and recordFine rejected
    fixture.reads = [[baseRental()], [{ id: "ref-1", rentalId: OTHER_RENTAL_ID }]];
    await expect(
      approveRefund(
        { rentalId: RENTAL_ID, requestId: REQ_ID, amount: "10", remarks: "Replay" },
        financeManager,
      ),
    ).rejects.toThrow("Request already used.");

    fixture.reads = [[baseRental()], [{ id: "fine-1", rentalId: OTHER_RENTAL_ID }]];
    await expect(
      recordFine(
        {
          rentalId: RENTAL_ID,
          requestId: REQ_ID,
          kind: "LEGAL",
          dateFrom: "2026-11-29T10:00",
          dateTo: "2026-11-29T11:00",
          amount: "10",
          details: "Replay fine",
        },
        financeManager,
      ),
    ).rejects.toThrow("Request already used.");

    // Valid refund approval when balance <= 0 and within netCollectedBaisa posts ledger credit
    fixture.reads = [
      [baseRental()],
      [],
      [{ balance: 0 }],
      [],
      [{ direction: "RECEIPT", kind: "ADVANCE", amountBaisa: 50000 }],
    ];
    await approveRefund(
      { rentalId: RENTAL_ID, requestId: REQ_ID, amount: "20.250", remarks: "Early return refund" },
      financeManager,
    );
    expect(fixture.writes.find((w) => w.table === refundApprovals)?.value).toMatchObject({
      amountBaisa: 20250,
      balanceCreditBaisa: 20250,
    });
    expect(fixture.writes.find((w) => w.table === customerLedger)?.value).toMatchObject({
      type: "ADJUSTMENT",
      creditBaisa: 20250,
    });

    // Valid PAYBACK within payableBaisa posts PAYBACK payment + ledger debit
    fixture.writes = [];
    fixture.reads = [
      [baseRental()],
      [],
      [{ balance: -20250 }],
      [{ amountBaisa: 20250 }],
      [{ direction: "RECEIPT", kind: "ADVANCE", amountBaisa: 50000 }],
    ];
    await recordPayment(
      { rentalId: RENTAL_ID, requestId: REQ_ID, kind: "PAYBACK", amount: "20.250", method: "CASH" },
      financeStaffBasic,
    );
    expect(fixture.writes.find((w) => w.table === payments)?.value).toMatchObject({
      kind: "PAYBACK",
      direction: "PAYBACK",
      amountBaisa: 20250,
    });
    expect(fixture.writes.find((w) => w.table === customerLedger)?.value).toMatchObject({
      type: "PAYBACK",
      debitBaisa: 20250,
    });
  });
});

describe("3. Invoice Management (Discount Authorization, Server Recalculation & Voiding)", () => {
  it("blocks unauthorized invoice discounts and excessive discounts with fieldErrors.discount", async () => {
    fixture.actor = financeStaffBasic; // has finance:create/update, NO override_price or approve

    // Unauthorized discount on draft invoice blocked on server and mapped to fieldErrors.discount
    fixture.reads = [[baseRental({ status: "RETURNED" })], []];
    const unauthDiscount = await invoiceAction(
      INITIAL_ACTION_STATE,
      toFormData({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        washing: "0",
        petrol: "0",
        discount: "5.000",
        received: "0",
        method: "CASH",
        status: "DRAFT",
        remarks: "Unauthorized discount attempt",
      }),
    );
    expect(unauthDiscount.status).toBe("error");
    expect(unauthDiscount.fieldErrors?.discount).toBe(
      "Discount authorization permission is required.",
    );
    expect(fixture.writes).toHaveLength(0);

    // Discount exceeding subtotal + washing + petrol rejected even for financeManager
    fixture.actor = financeManager;
    fixture.reads = [
      [baseRental({ status: "RETURNED", totalBaisa: 50000, depositBaisa: 10000 })],
      [],
      [], // no prior finalized invoice
      [], // invoicePayments payments
      [{ balance: 60000 }], // totals ledger
      [], // totals approvals
      [], // totals payments
    ];
    const excessiveDiscount = await invoiceAction(
      INITIAL_ACTION_STATE,
      toFormData({
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        washing: "2.000",
        petrol: "3.000",
        discount: "55.001", // > 50 + 2 + 3 = 55 OMR
        received: "0",
        method: "CASH",
        status: "FINALIZED",
        remarks: "Too large discount",
      }),
    );
    expect(excessiveDiscount.status).toBe("error");
    expect(excessiveDiscount.fieldErrors?.discount).toBe(
      "Discount cannot exceed invoice subtotal.",
    );
    expect(fixture.writes).toHaveLength(0);
  });

  it("allows authorized discounts, recalculates server totals accurately, and protects voiding", async () => {
    expect(
      invoiceCalculation({
        subtotal: 100000,
        deposit: 20000,
        washing: 2500,
        petrol: 7500,
        discount: 10000,
        advance: 30000,
        previouslyReceived: 10000,
        paybacks: 0,
        received: 80000,
      }),
    ).toEqual({
      subtotal: 110000,
      grandTotal: 120000,
      outstanding: 80000,
      balance: 0,
    });

    // Authorized manager finalizes invoice with washing + petrol + discount + exact remaining balance
    fixture.reads = [
      [baseRental({ status: "RETURNED", totalBaisa: 100000, depositBaisa: 20000 })],
      [], // duplicate request check
      [], // prior finalized check
      [{ id: PAYMENT_ID, kind: "ADVANCE", amountBaisa: 30000 }], // invoicePayments payments
      [], // invoicePayments corrections
      [{ balance: 90000 }], // totals ledger (100k + 20k - 30k)
      [], // totals approvals
      [{ direction: "RECEIPT", kind: "ADVANCE", amountBaisa: 30000 }], // totals payments
      [{ registrationNumber: "A-12345" }], // vehicle
      [{ name: "Customer" }], // customer
      [], // rentalCharges
      [], // rentalVehicleSwaps
    ];
    await saveInvoice(
      {
        rentalId: RENTAL_ID,
        requestId: REQ_ID,
        washing: "2.500",
        petrol: "7.500",
        discount: "10.000",
        received: "90.000",
        method: "CARD",
        status: "FINALIZED",
        remarks: "Final settlement",
      },
      financeManager,
    );
    expect(fixture.writes.find((w) => w.table === invoices)?.value).toMatchObject({
      grandTotalBaisa: 120000,
      discountBaisa: 10000,
      balanceBaisa: 0,
      status: "FINALIZED",
    });
    expect(fixture.writes.find((w) => w.table === payments)?.value).toMatchObject({
      kind: "RECEIPT",
      amountBaisa: 90000,
      method: "CARD",
    });
    expect(
      fixture.writes.find((w) => w.table === auditLogs && w.value?.event === "INVOICE_FINALIZED")
        ?.value?.metadata,
    ).toMatchObject({ discountBaisa: 10000, grandTotalBaisa: 120000 });

    // Voiding a FINALIZED invoice blocked for basic staff lacking delete/approve
    const finalizedInv = {
      id: INVOICE_ID,
      rentalId: RENTAL_ID,
      branchId: BRANCH_A,
      status: "FINALIZED" as const,
      washingBaisa: 2500,
      petrolBaisa: 7500,
      discountBaisa: 10000,
      adjustmentBaisa: 0,
      invoiceNumber: "INV-001",
    };
    fixture.reads = [[finalizedInv], [baseRental({ status: "RETURNED" })], [finalizedInv]];
    await expect(
      voidInvoice({ invoiceId: INVOICE_ID, reason: "Unauthorized void" }, financeStaffBasic),
    ).rejects.toThrow("Invoice reversal permission is required.");
  });
});

describe("6. Customer Ledger Calculations & Branch Scoping", () => {
  it("clamps corrupt negative ledger rows, computes exact running OMR balances, and guards branch scope", async () => {
    const ledger = buildRunningLedger([
      {
        id: "1",
        createdAt: new Date("2026-11-01T08:00:00Z"),
        type: "RENT_CHARGE",
        rentalId: RENTAL_ID,
        agreementNumber: "AGR-1",
        paymentId: null,
        receiptNumber: null,
        branchName: "Branch A",
        description: "Rent",
        debitBaisa: 50125,
        creditBaisa: -500, // corrupt negative credit must clamp to 0
      },
      {
        id: "2",
        createdAt: new Date("2026-11-02T08:00:00Z"),
        type: "PAYMENT",
        paymentKind: "ADVANCE",
        paymentMethod: "CASH",
        rentalId: RENTAL_ID,
        agreementNumber: "AGR-1",
        paymentId: PAYMENT_ID,
        receiptNumber: "RCT-1",
        branchName: "Branch A",
        description: "Advance",
        debitBaisa: 0,
        creditBaisa: 20125,
      },
    ]);
    expect(ledger.totalDebitBaisa).toBe(50125);
    expect(ledger.totalCreditBaisa).toBe(20125);
    expect(ledger.closingBalanceBaisa).toBe(30000);

    const summary = summarizeCustomerFinancials({
      totalDebitsBaisa: ledger.totalDebitBaisa,
      totalCreditsBaisa: ledger.totalCreditBaisa,
      payments: [{ kind: "ADVANCE", amountBaisa: 20125 }],
      invoices: [],
      fines: [],
      extraCharges: [],
    });
    expect(summary.outstandingBalanceBaisa).toBe(30000);
    expect(summary.balanceStatus).toBe("DUE");

    // Invalid customer UUID returns null without touching DB
    expect(await loadCustomerLedger("not-a-uuid", financeStaffBasic)).toBeNull();

    // Branchless non-super-admin safely loads empty scoped transactions without SQL error
    const noBranchReader: Identity = {
      ...financeStaffBasic,
      branchIds: [],
    };
    fixture.reads = [
      [
        {
          customer: {
            id: CUSTOMER_ID,
            customerNumber: "CU-1",
            name: "Salim",
            mobile: "+96891234567",
            address: "Muscat",
            drivingLicenceNumber: "DL-1",
            drivingLicenceExpiry: "2029-01-01",
            isActive: true,
          },
          blacklistId: null,
          blacklistReason: null,
          blacklistDescription: null,
          blacklistStartsAt: null,
          blacklistEndsAt: null,
        },
      ],
      [],
      [],
      [],
      [],
      [],
    ];
    const scopedData = await loadCustomerLedger(CUSTOMER_ID, noBranchReader);
    expect(scopedData?.ledger.closingBalanceBaisa).toBe(0);
    expect(scopedData?.bookings).toEqual([]);
  });
});

describe("7. Vehicle Transfer Balances, Mileage & Server Recalculation", () => {
  it("recalculates transfer mileage allowances, excess charges, and carried balances accurately", () => {
    const mileage = transferMileage({
      startingKm: 10000,
      endingKm: 10620, // 620 km driven vs 500 max + 50 free = 70 excess km -> 7,000 baisa
      maximumKm: 500,
      freeKm: 50,
      excessRateBaisa: 100,
      openKm: false,
    });
    expect(mileage).toEqual({
      totalKm: 620,
      extraKm: 70,
      extraBaisa: 7000,
      remainingMaximumKm: 0,
      remainingFreeKm: 0,
    });

    const bal = transferBalance(40000, 7000 + 3000, 20000);
    expect(bal).toEqual({ balanceToTransfer: 50000, newBalance: 30000 });
    expect(() => transferBalance(40000, 10000, 50001)).toThrow("exceeds");
    expect(() => transferBalance(-5000, 2000, 1)).toThrow("exceeds");
  });

  it("enforces transfer permissions, balance caps, DB duplicate protection, and atomic writes", async () => {
    const prevVeh = {
      id: VEHICLE_1,
      branchId: BRANCH_A,
      currentOdometerKm: 10000,
      registrationNumber: "A-1",
    };
    const nextVeh = {
      id: VEHICLE_2,
      branchId: BRANCH_A,
      currentOdometerKm: 5000,
      registrationNumber: "B-2",
    };

    // Overcollection at transfer mapped to fieldErrors.received via transferAction
    fixture.actor = financeManager;
    fixture.reads = [
      [baseRental()],
      [prevVeh, nextVeh],
      [baseRental()],
      [], // existing swap check
      [{ id: VEHICLE_2 }], // eligible replacement
      [], // conflict check
      [], // finalized invoice check
      [{ balance: 30000 }], // totals ledger
      [], // totals approvals
      [], // totals payments
    ];
    const overRes = await transferAction(
      INITIAL_ACTION_STATE,
      toFormData({
        rentalId: RENTAL_ID,
        newVehicleId: VEHICLE_2,
        requestId: REQ_ID,
        transferredAt: "2026-12-01T11:00",
        endingKm: "10200",
        newStartingKm: "5000",
        damage: "0",
        washing: "2.000",
        petrol: "0",
        received: "32.001", // > 30 + 2 = 32 OMR
        method: "CASH",
        remarks: "Swap overpay test",
      }),
    );
    expect(overRes.status).toBe("error");
    expect(overRes.fieldErrors?.received).toBe("Received amount exceeds the outstanding balance.");
    expect(fixture.writes).toHaveLength(0);

    // Cross-booking requestId replay rejected in swapVehicle
    fixture.reads = [
      [baseRental()],
      [prevVeh, nextVeh],
      [baseRental()],
      [{ id: "swap-1", rentalId: OTHER_RENTAL_ID }],
    ];
    await expect(
      swapVehicle(
        {
          rentalId: RENTAL_ID,
          newVehicleId: VEHICLE_2,
          requestId: REQ_ID,
          transferredAt: "2026-12-01T11:00",
          endingKm: "10200",
          newStartingKm: "5000",
          damage: "0",
          washing: "0",
          petrol: "0",
          received: "0",
          method: "CASH",
          remarks: "Replay",
        },
        superAdmin,
      ),
    ).rejects.toThrow("Request already used.");

    // Valid swap posts excess KM + washing charges, receipt, updated rental balance/KM, and swap snapshot
    fixture.reads = [
      [baseRental()],
      [prevVeh, nextVeh],
      [baseRental()],
      [],
      [{ id: VEHICLE_2 }],
      [],
      [],
      [{ balance: 40000 }],
      [],
      [],
      [{ id: CUSTOMER_ID, name: "Customer" }],
    ];
    await swapVehicle(
      {
        rentalId: RENTAL_ID,
        newVehicleId: VEHICLE_2,
        requestId: REQ_ID,
        transferredAt: "2026-12-01T11:00",
        endingKm: "10600", // 600 driven vs 500 + 50 = 50 excess km (5,000 baisa)
        newStartingKm: "5000",
        damage: "0",
        washing: "3.000",
        petrol: "0",
        received: "20.000",
        method: "CARD",
        remarks: "Mechanical swap",
      },
      financeManager,
    );
    const swapWrite = fixture.writes.find((w) => w.table === rentalVehicleSwaps)?.value;
    expect(swapWrite).toMatchObject({
      chargesBaisa: 8000, // 5,000 excess KM + 3,000 washing
      receivedBaisa: 20000,
      balanceBaisa: 28000, // 40,000 + 8,000 - 20,000
      remainingMaximumKm: 0,
      remainingFreeKm: 0,
    });
    expect(
      fixture.writes
        .filter((w) => w.table === rentalCharges)
        .map((w) => [w.value?.component, w.value?.amountBaisa]),
    ).toEqual([
      ["EXCESS_KM", 5000],
      ["WASHING", 3000],
    ]);
    expect(fixture.writes.find((w) => w.table === rentals)?.value).toMatchObject({
      vehicleId: VEHICLE_2,
      pickupOdometerKm: 5000,
      totalBaisa: 108000,
    });
    expect(
      fixture.writes
        .filter((w) => w.table === vehicles)
        .map((w) => [w.value?.status, w.value?.currentOdometerKm]),
    ).toEqual([
      ["AVAILABLE", 10600],
      ["INACTIVE", 5000],
    ]);

    // DB 23505 error mapper verification
    expect(
      financialErrorResult(uniqueConstraintErr("rental_vehicle_swaps_request_unique"), "Fallback"),
    ).toEqual({
      message: "Duplicate payment request detected. Refresh and try again.",
      fieldErrors: {},
    });
    expect(
      financialErrorResult(uniqueConstraintErr("payment_corrections_original_unique"), "Fallback"),
    ).toEqual({
      message: "This receipt has already been corrected.",
      fieldErrors: {},
    });
  });
});

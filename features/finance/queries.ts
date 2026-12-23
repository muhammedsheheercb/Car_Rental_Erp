import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { branches, customers, rentals, users, vehicles } from "@/db/schema";
import { formatOmanDateTime } from "@/features/rentals/booking-calculations";
import { formatOMR } from "@/features/rentals/calculations";
import type { Identity } from "@/lib/auth";

export type BookingFinancialSummary = {
  totalOmr: string;
  paidOmr: string;
  balanceOmr: string;
  balanceBaisa: number;
  payableOmr: string;
  payableBaisa: number;
};
export async function bookingRows(
  actor: Identity,
  filter?: {
    rentalId?: string;
    status?: "RESERVED" | "ACTIVE" | "RETURNED" | "CANCELLED";
  },
) {
  return db
    .select({
      rental: rentals,
      customer: customers,
      vehicle: vehicles,
      branch: branches.name,
      user: users.displayName,
    })
    .from(rentals)
    .innerJoin(customers, eq(customers.id, rentals.customerId))
    .innerJoin(vehicles, eq(vehicles.id, rentals.vehicleId))
    .innerJoin(branches, eq(branches.id, rentals.branchId))
    .innerJoin(users, eq(users.id, rentals.createdBy))
    .where(
      and(
        actor.role === "SUPER_ADMIN"
          ? undefined
          : actor.branchIds.length
            ? inArray(rentals.branchId, actor.branchIds)
            : sql`false`,
        filter?.rentalId ? eq(rentals.id, filter.rentalId) : undefined,
        filter?.status ? eq(rentals.status, filter.status) : undefined,
      ),
    );
}
export function bookingOption(
  row: Awaited<ReturnType<typeof bookingRows>>[number],
  summary?: { balance: number; netCollectedBaisa: number; payableBaisa: number },
) {
  const { rental: r, customer: c, vehicle: v } = row;
  const now = new Date();
  const cappedActiveTo =
    r.status === "ACTIVE"
      ? new Date(
          Math.max(r.startsAt.getTime(), Math.min(now.getTime(), r.expectedReturnAt.getTime())),
        )
      : r.expectedReturnAt;
  const effectiveTo = r.actualReturnAt ?? cappedActiveTo;
  const financialSummary: BookingFinancialSummary | undefined = summary
    ? {
        totalOmr: formatOMR(r.totalBaisa),
        paidOmr: formatOMR(summary.netCollectedBaisa),
        balanceOmr: formatOMR(summary.balance),
        balanceBaisa: summary.balance,
        payableOmr: formatOMR(summary.payableBaisa),
        payableBaisa: summary.payableBaisa,
      }
    : undefined;
  return {
    id: r.id,
    name: `${r.agreementNumber} · ${c.name} · ${v.vehicleNumber} · ${v.registrationNumber}`,
    vehicleId: v.id,
    registration: v.registrationNumber,
    from: formatOmanDateTime(r.startsAt),
    to: formatOmanDateTime(effectiveTo),
    financialSummary,
    snapshot: {
      "Booking Number": r.agreementNumber,
      "Out Date / Time (Oman)": formatOmanDateTime(r.startsAt),
      "Registration Number": v.registrationNumber,
      "Customer Name": c.name,
      Address: c.address,
      Mobile: c.mobile,
      "Starting KM": r.pickupOdometerKm,
      User: row.user,
      "Return Date (Oman)": formatOmanDateTime(r.actualReturnAt ?? r.expectedReturnAt),
      "Ending KM": r.returnOdometerKm,
      Branch: row.branch,
    },
  };
}
export const financeModules: Record<
  string,
  { title: string; kind: "ADVANCE" | "RECEIPT" | "PAYBACK" | "NORMAL" | "LEGAL" }
> = {
  advance: { title: "Advance", kind: "ADVANCE" },
  payback: { title: "Payback", kind: "PAYBACK" },
  receipts: { title: "Receipts", kind: "RECEIPT" },
  fine: { title: "Fine", kind: "NORMAL" },
  "legal-fine": { title: "Legal Fine", kind: "LEGAL" },
};

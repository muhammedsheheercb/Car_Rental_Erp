"use server";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import {
  auditLogs,
  customerBlacklist,
  customerDocuments,
  customerLedger,
  customers,
  financeFines,
  payments,
  rentals,
  users,
  vehicleDamageEvidence,
  vehicleServices,
} from "@/db/schema";
import {
  blacklistCreateSchema,
  blacklistUpdateSchema,
  customerDocumentUploadSchema,
  customerSchema,
} from "@/features/customers/schemas";
import { type FieldErrors, type MutationResult, zodErrorToResult } from "@/lib/action-state";
import { can, requireIdentity, requirePermission } from "@/lib/auth";
import { validateEvidencePhoto } from "@/lib/image-file";
import { putPrivateCustomerDocument } from "@/lib/r2";
import { escapeLikePattern } from "@/lib/validation";

const uuidSchema = z.uuid();

function customerUniqueErrorResult(error: unknown): { message: string; fieldErrors?: FieldErrors } {
  const cause =
    error && typeof error === "object" && "cause" in error
      ? (error.cause as
          | { code?: string; constraint?: string; constraint_name?: string }
          | undefined)
      : undefined;
  const code =
    cause?.code ??
    (error && typeof error === "object" && "code" in error ? String(error.code) : undefined);
  const constraint = cause?.constraint ?? cause?.constraint_name ?? "";
  if (code === "23505") {
    if (constraint.includes("mobile")) {
      const message = "A customer with that mobile number already exists.";
      return { message, fieldErrors: { mobile: message } };
    }
    if (constraint.includes("driving_licence")) {
      const message = "A customer with that driving licence number already exists.";
      return { message, fieldErrors: { drivingLicenceNumber: message } };
    }
    if (constraint.includes("civil_id")) {
      const message = "A customer with that Civil ID number already exists.";
      return { message, fieldErrors: { civilIdNumber: message } };
    }
    if (constraint.includes("passport")) {
      const message = "A customer with that passport number already exists.";
      return { message, fieldErrors: { passportNumber: message } };
    }
    return { message: "A customer with those unique details already exists." };
  }
  return { message: "Could not save customer." };
}

function revalidateCustomerPaths() {
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/customers`);
    revalidatePath(`/${locale}/customers/blacklist`);
    revalidatePath(`/${locale}/rentals`);
  }
}

export async function saveCustomerAction(input: unknown, id?: string): Promise<MutationResult> {
  const actor = await requirePermission("customers", id ? "update" : "create");
  if (id && !uuidSchema.safeParse(id).success)
    return { ok: false, message: "Invalid customer identifier." };
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Check the customer details.");
    return { ok: false, message, fieldErrors };
  }
  const value = parsed.data;
  const databaseValue = {
    ...value,
    email: value.email?.trim() || null,
    remarks: value.remarks?.trim() || null,
    civilIdNumber: value.civilIdNumber?.trim() || null,
    passportNumber: value.passportNumber?.trim() || null,
    visaNumber: value.visaNumber?.trim() || null,
    sponsorDetails: value.sponsorDetails?.trim() || null,
    civilIdExpiry: value.civilIdExpiry ? value.civilIdExpiry.toISOString().slice(0, 10) : null,
    passportExpiry: value.passportExpiry ? value.passportExpiry.toISOString().slice(0, 10) : null,
    visaExpiry: value.visaExpiry ? value.visaExpiry.toISOString().slice(0, 10) : null,
    drivingLicenceExpiry: value.drivingLicenceExpiry.toISOString().slice(0, 10),
  };
  try {
    if (id) {
      const updated = await db.transaction(async (tx) => {
        const rows = await tx
          .update(customers)
          .set({ ...databaseValue, updatedAt: new Date() })
          .where(eq(customers.id, id))
          .returning({ id: customers.id });
        if (!rows[0]) return null;
        await tx.insert(auditLogs).values({
          actorId: actor.id,
          event: "CUSTOMER_UPDATED",
          entityType: "customer",
          entityId: id,
          metadata: { name: value.name, mobile: value.mobile },
        });
        return rows[0];
      });
      if (!updated) return { ok: false, message: "Customer not found." };
      revalidateCustomerPaths();
      return { ok: true, id, message: "Customer updated successfully." };
    }
    const customerNumber = `CU-${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
    const [created] = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(customers)
        .values({ ...databaseValue, customerNumber })
        .returning({ id: customers.id });
      if (inserted[0])
        await tx.insert(auditLogs).values({
          actorId: actor.id,
          event: "CUSTOMER_CREATED",
          entityType: "customer",
          entityId: inserted[0].id,
          metadata: { name: value.name, mobile: value.mobile, customerNumber },
        });
      return inserted;
    });
    revalidateCustomerPaths();
    return {
      ok: true,
      id: created.id,
      message: "Customer details saved. Add the required documents.",
    };
  } catch (error) {
    return {
      ok: false,
      ...customerUniqueErrorResult(error),
    };
  }
}
export async function uploadCustomerDocumentAction(
  customerId: string,
  type: "LICENCE_FRONT" | "LICENCE_BACK" | "SIGNATURE",
  file: File,
  width: number,
  height: number,
) {
  const actor = await requireIdentity();
  if (!can(actor, "customers", "update") && !can(actor, "customers", "create"))
    throw new Error("FORBIDDEN");
  const parsedMeta = customerDocumentUploadSchema.safeParse({ customerId, type, width, height });
  if (!parsedMeta.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsedMeta.error,
      "The document image is invalid.",
    );
    return { ok: false, message, fieldErrors };
  }
  if (!(file instanceof File) || !file.size) {
    return { ok: false, message: "Use a PNG, JPEG or WebP image up to 5 MB." };
  }
  const [customerExists] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.id, parsedMeta.data.customerId))
    .limit(1);
  if (!customerExists) return { ok: false, message: "Customer not found." };
  try {
    await validateEvidencePhoto(file);
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Use a PNG, JPEG or WebP image up to 5 MB.",
    };
  }
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const key = `customers/${parsedMeta.data.customerId}/${parsedMeta.data.type.toLowerCase()}/${randomUUID()}.${extension}`;
  try {
    await putPrivateCustomerDocument(key, file);
    await db
      .insert(customerDocuments)
      .values({
        customerId: parsedMeta.data.customerId,
        type: parsedMeta.data.type,
        objectKey: key,
        contentType: file.type,
        sizeBytes: file.size,
        width: parsedMeta.data.width,
        height: parsedMeta.data.height,
      })
      .onConflictDoUpdate({
        target: [customerDocuments.customerId, customerDocuments.type],
        set: {
          objectKey: key,
          contentType: file.type,
          sizeBytes: file.size,
          width: parsedMeta.data.width,
          height: parsedMeta.data.height,
          updatedAt: new Date(),
        },
      });
    revalidateCustomerPaths();
    return { ok: true, message: "Document uploaded." };
  } catch {
    return {
      ok: false,
      message: "Could not upload document.",
    };
  }
}
export async function blacklistCustomerAction(
  input: z.input<typeof blacklistCreateSchema>,
): Promise<MutationResult> {
  const actor = await requirePermission("customers", "update");
  const parsed = blacklistCreateSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsed.error,
      "Enter a reason and description.",
    );
    return { ok: false, message, fieldErrors };
  }
  const value = parsed.data;
  try {
    const created = await db.transaction(async (tx) => {
      const [customer] = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(eq(customers.id, value.customerId))
        .for("update");
      if (!customer) throw new Error("Customer not found.");
      const [active] = await tx
        .select({ id: customerBlacklist.id })
        .from(customerBlacklist)
        .where(
          and(
            eq(customerBlacklist.customerId, value.customerId),
            eq(customerBlacklist.isActive, true),
          ),
        )
        .limit(1);
      if (active) throw new Error("This customer is already on the active blacklist.");
      const inserted = await tx
        .insert(customerBlacklist)
        .values({
          customerId: value.customerId,
          reason: value.reason,
          description: value.description,
          startsAt: value.startsAt ?? null,
          endsAt: value.endsAt ?? null,
          actorId: actor.id,
        })
        .returning({ id: customerBlacklist.id });
      if (inserted[0])
        await tx.insert(auditLogs).values({
          actorId: actor.id,
          event: "BLACKLIST_CREATED",
          entityType: "customer_blacklist",
          entityId: inserted[0].id,
          metadata: {
            action: "BLACKLIST_CREATED",
            customerId: value.customerId,
            reason: value.reason,
          },
        });
      return inserted[0];
    });
    revalidateCustomerPaths();
    return {
      ok: true,
      message: "Customer added to blacklist.",
      id: created?.id,
    };
  } catch (error) {
    const cause =
      error && typeof error === "object" && "cause" in error
        ? (error.cause as { code?: string } | undefined)
        : undefined;
    if (cause?.code === "23505") {
      return { ok: false, message: "This customer is already on the active blacklist." };
    }
    return {
      ok: false,
      message:
        error instanceof Error && error.name !== "DrizzleQueryError"
          ? error.message
          : "Could not add customer to blacklist.",
    };
  }
}
export async function updateBlacklistEntryAction(
  input: z.input<typeof blacklistUpdateSchema>,
): Promise<MutationResult> {
  const actor = await requirePermission("customers", "update");
  const parsed = blacklistUpdateSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsed.error,
      "Enter valid blacklist details.",
    );
    return { ok: false, message, fieldErrors };
  }
  const value = parsed.data;
  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(customerBlacklist)
        .where(eq(customerBlacklist.id, value.id))
        .for("update");
      if (!existing) throw new Error("Blacklist entry not found.");
      if (!existing.isActive) throw new Error("Removed blacklist entries cannot be edited.");
      await tx
        .update(customerBlacklist)
        .set({
          reason: value.reason,
          description: value.description,
          startsAt: value.startsAt ?? null,
          endsAt: value.endsAt ?? null,
          updatedAt: new Date(),
        })
        .where(eq(customerBlacklist.id, value.id));
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        event: "BLACKLIST_UPDATED",
        entityType: "customer_blacklist",
        entityId: value.id,
        metadata: {
          action: "BLACKLIST_UPDATED",
          before: {
            reason: existing.reason,
            description: existing.description,
            startsAt: existing.startsAt,
            endsAt: existing.endsAt,
          },
          after: {
            reason: value.reason,
            description: value.description,
            startsAt: value.startsAt ?? null,
            endsAt: value.endsAt ?? null,
          },
        },
      });
    });
    revalidateCustomerPaths();
    return { ok: true, message: "Blacklist entry updated successfully." };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error && error.name !== "DrizzleQueryError"
          ? error.message
          : "Could not update blacklist entry.",
    };
  }
}
export async function unblacklistCustomerAction(id: string) {
  const actor = await requirePermission("customers", "update");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid blacklist record." };
  try {
    await db.transaction(async (tx) => {
      const [entry] = await tx
        .select({ id: customerBlacklist.id, isActive: customerBlacklist.isActive })
        .from(customerBlacklist)
        .where(eq(customerBlacklist.id, id))
        .for("update");
      if (!entry) throw new Error("Blacklist entry not found.");
      if (!entry.isActive)
        throw new Error("This customer is already removed from the active blacklist.");
      await tx
        .update(customerBlacklist)
        .set({ isActive: false, deactivatedAt: new Date(), updatedAt: new Date() })
        .where(eq(customerBlacklist.id, id));
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        event: "BLACKLIST_REMOVED",
        entityType: "customer_blacklist",
        entityId: id,
        metadata: { action: "BLACKLIST_REMOVED", active: false },
      });
    });
    revalidateCustomerPaths();
    return { ok: true, message: "Customer removed from the active blacklist." };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error && error.name !== "DrizzleQueryError"
          ? error.message
          : "Could not update blacklist entry.",
    };
  }
}
export async function getCustomerBlacklistHistoryAction(customerId: string) {
  await requirePermission("customers", "read");
  if (!uuidSchema.safeParse(customerId).success) throw new Error("Invalid customer.");
  const [customer] = await db
    .select({
      id: customers.id,
      name: customers.name,
      customerNumber: customers.customerNumber,
      mobile: customers.mobile,
    })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  if (!customer) throw new Error("Customer not found.");
  const entries = await db
    .select({
      id: customerBlacklist.id,
      reason: customerBlacklist.reason,
      description: customerBlacklist.description,
      startsAt: customerBlacklist.startsAt,
      endsAt: customerBlacklist.endsAt,
      isActive: customerBlacklist.isActive,
      createdAt: customerBlacklist.createdAt,
      updatedAt: customerBlacklist.updatedAt,
      deactivatedAt: customerBlacklist.deactivatedAt,
      recordedBy: users.displayName,
    })
    .from(customerBlacklist)
    .leftJoin(users, eq(users.id, customerBlacklist.actorId))
    .where(eq(customerBlacklist.customerId, customerId))
    .orderBy(desc(customerBlacklist.createdAt));
  return {
    customer,
    entries: entries.map((entry) => ({
      ...entry,
      createdAt: entry.createdAt.toISOString(),
      updatedAt: entry.updatedAt.toISOString(),
      deactivatedAt: entry.deactivatedAt?.toISOString() ?? null,
    })),
  };
}
export async function getCustomerDetailsAction(id: string) {
  const actor = await requirePermission("customers", "read");
  if (!uuidSchema.safeParse(id).success) throw new Error("Invalid customer.");
  const [customer] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!customer) throw new Error("Customer not found.");
  const isSuper = actor.role === "SUPER_ADMIN";
  const ledgerBranchScope = isSuper
    ? undefined
    : actor.branchIds.length
      ? or(inArray(rentals.branchId, actor.branchIds), inArray(payments.branchId, actor.branchIds))
      : sql`false`;
  const canReadRentals = can(actor, "rentals", "read");
  const canReadFinance = can(actor, "finance", "read");
  const [documents, blacklist, activeRentals, ledgerSum] = await Promise.all([
    db
      .select({
        id: customerDocuments.id,
        type: customerDocuments.type,
        contentType: customerDocuments.contentType,
        sizeBytes: customerDocuments.sizeBytes,
        width: customerDocuments.width,
        height: customerDocuments.height,
      })
      .from(customerDocuments)
      .where(eq(customerDocuments.customerId, id)),
    db
      .select()
      .from(customerBlacklist)
      .where(eq(customerBlacklist.customerId, id))
      .orderBy(customerBlacklist.createdAt),
    canReadRentals
      ? db
          .select({
            id: rentals.id,
            agreementNumber: rentals.agreementNumber,
            expectedReturnAt: rentals.expectedReturnAt,
          })
          .from(rentals)
          .where(
            and(
              eq(rentals.customerId, id),
              eq(rentals.status, "ACTIVE"),
              isSuper
                ? undefined
                : actor.branchIds.length
                  ? inArray(rentals.branchId, actor.branchIds)
                  : sql`false`,
            ),
          )
      : Promise.resolve([]),
    canReadFinance
      ? db
          .select({
            balance: sql<number>`coalesce(sum(${customerLedger.debitBaisa}::bigint - ${customerLedger.creditBaisa}::bigint), 0)::bigint`,
          })
          .from(customerLedger)
          .leftJoin(rentals, eq(rentals.id, customerLedger.rentalId))
          .leftJoin(payments, eq(payments.id, customerLedger.paymentId))
          .where(and(eq(customerLedger.customerId, id), ledgerBranchScope))
      : Promise.resolve([{ balance: 0 }]),
  ]);
  return {
    ...customer,
    documents,
    blacklist,
    activeRentals: activeRentals.map((r) => ({
      ...r,
      expectedReturnAt: r.expectedReturnAt.toISOString(),
    })),
    balance: Number(ledgerSum[0]?.balance ?? 0),
  };
}
export async function setCustomerActiveAction(id: string, active: boolean) {
  const actor = await requirePermission("customers", "update");
  if (!uuidSchema.safeParse(id).success)
    return { ok: false, message: "Invalid customer identifier." };
  try {
    const outcome = await db.transaction(async (tx) => {
      const [customer] = await tx
        .select()
        .from(customers)
        .where(eq(customers.id, id))
        .for("update");
      if (!customer) return { ok: false as const, message: "Customer not found." };
      if (!active) {
        const [commitment] = await tx
          .select({ id: rentals.id })
          .from(rentals)
          .where(and(eq(rentals.customerId, id), inArray(rentals.status, ["ACTIVE", "RESERVED"])))
          .limit(1);
        if (commitment)
          return {
            ok: false as const,
            message:
              "Customer has an active rental or pending reservation and cannot be deactivated.",
          };
      }
      await tx
        .update(customers)
        .set({ isActive: active, deactivatedAt: active ? null : new Date(), updatedAt: new Date() })
        .where(eq(customers.id, id));
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        event: active ? "CUSTOMER_UPDATED" : "CUSTOMER_DEACTIVATED",
        entityType: "customer",
        entityId: id,
        metadata: { active, name: customer.name, customerNumber: customer.customerNumber },
      });
      return { ok: true as const };
    });
    if (!outcome.ok) return outcome;
    revalidateCustomerPaths();
    return {
      ok: true,
      message: active ? "Customer activated successfully." : "Customer deactivated successfully.",
    };
  } catch {
    return { ok: false, message: "We could not update the customer status." };
  }
}
export async function deleteCustomerAction(id: string) {
  const actor = await requirePermission("customers", "delete");
  if (!uuidSchema.safeParse(id).success)
    return { ok: false, message: "Invalid customer identifier." };
  const [customerRow] = await db
    .select({ name: customers.name, customerNumber: customers.customerNumber })
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  if (!customerRow) return { ok: false, message: "Customer not found." };
  const [
    documentCounts,
    blacklistCounts,
    rentalCounts,
    paymentCounts,
    ledgerCounts,
    fineCounts,
    serviceCounts,
    damageCounts,
  ] = await Promise.all([
    db.select({ n: count() }).from(customerDocuments).where(eq(customerDocuments.customerId, id)),
    db.select({ n: count() }).from(customerBlacklist).where(eq(customerBlacklist.customerId, id)),
    db.select({ n: count() }).from(rentals).where(eq(rentals.customerId, id)),
    db.select({ n: count() }).from(payments).where(eq(payments.customerId, id)),
    db.select({ n: count() }).from(customerLedger).where(eq(customerLedger.customerId, id)),
    db.select({ n: count() }).from(financeFines).where(eq(financeFines.customerId, id)),
    db.select({ n: count() }).from(vehicleServices).where(eq(vehicleServices.customerId, id)),
    db
      .select({ n: count() })
      .from(vehicleDamageEvidence)
      .where(eq(vehicleDamageEvidence.customerId, id)),
  ]);
  if (
    (documentCounts[0]?.n ?? 0) ||
    (blacklistCounts[0]?.n ?? 0) ||
    (rentalCounts[0]?.n ?? 0) ||
    (paymentCounts[0]?.n ?? 0) ||
    (ledgerCounts[0]?.n ?? 0) ||
    (fineCounts[0]?.n ?? 0) ||
    (serviceCounts[0]?.n ?? 0) ||
    (damageCounts[0]?.n ?? 0)
  )
    return {
      ok: false,
      message:
        "This customer has operational, financial, document, or blacklist history and cannot be deleted. Deactivate the customer instead.",
    };
  try {
    await db.transaction(async (tx) => {
      await tx.delete(customers).where(eq(customers.id, id));
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        event: "CUSTOMER_DELETED",
        entityType: "customer",
        entityId: id,
        metadata: { name: customerRow.name, customerNumber: customerRow.customerNumber },
      });
    });
  } catch {
    return {
      ok: false,
      message:
        "This customer has linked records and cannot be deleted. Deactivate the customer instead.",
    };
  }
  revalidateCustomerPaths();
  return { ok: true, message: "Customer deleted successfully." };
}
export async function searchCustomersAction(q: string) {
  await requirePermission("customers", "read");
  const term = typeof q === "string" ? q.trim().slice(0, 120) : "";
  if (!term) return [];
  const escaped = escapeLikePattern(term);
  return db
    .select({
      id: customers.id,
      name: customers.name,
      number: customers.customerNumber,
      mobile: customers.mobile,
    })
    .from(customers)
    .where(
      and(
        eq(customers.isActive, true),
        sql`not exists (select 1 from ${customerBlacklist} where ${customerBlacklist.customerId} = ${customers.id} and ${customerBlacklist.isActive} = true)`,
        or(
          ilike(customers.name, `%${escaped}%`),
          ilike(customers.customerNumber, `%${escaped}%`),
          ilike(customers.mobile, `%${escaped}%`),
          ilike(customers.civilIdNumber, `%${escaped}%`),
          ilike(customers.passportNumber, `%${escaped}%`),
          ilike(customers.drivingLicenceNumber, `%${escaped}%`),
        ),
      ),
    )
    .limit(10);
}

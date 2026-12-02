"use server";
import { and, count, eq, inArray, ne, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import {
  auditLogs,
  branches,
  financeFines,
  invoices,
  payments,
  rentals,
  roles,
  sessions,
  userBranches,
  userPermissions,
  userRoles,
  users,
  vehicleServices,
  vehicles,
  vehicleTransfers,
} from "@/db/schema";
import { branchCreateSchema, userSchema, userUpdateSchema } from "@/features/admin/schemas";
import {
  canManageUserTarget,
  diffPermissions,
  type UserRole,
  validateUserAssignment,
} from "@/features/admin/users";
import { formDataToObject, type MutationResult, zodErrorToResult } from "@/lib/action-state";
import { audit, passwordHash, requirePermission } from "@/lib/auth";
import { formatBranchBaseCode } from "@/lib/validation-primitives";

const uuidSchema = z.uuid();

function dbErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error && "cause" in error) {
    return (error.cause as { code?: string } | null)?.code;
  }
  return undefined;
}

function revalidateUsersPaths() {
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/admin/users`);
    revalidatePath(`/${locale}/settings`);
    revalidatePath(`/${locale}/settings/signature`);
  }
}

export async function createBranchAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission("branches", "create");
  if (actor.role !== "SUPER_ADMIN") throw new Error("FORBIDDEN");
  const parsed = branchCreateSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Enter valid branch details.");
    return { ok: false, message, fieldErrors };
  }
  const input = parsed.data;
  const baseCode = formatBranchBaseCode(input.name);
  let branch: typeof branches.$inferSelect | undefined;
  for (let attempt = 1; attempt <= 99; attempt++) {
    const code =
      attempt === 1 ? baseCode : `${baseCode.slice(0, 13)}-${String(attempt).padStart(2, "0")}`;
    try {
      [branch] = await db
        .insert(branches)
        .values({ ...input, code })
        .returning();
      break;
    } catch (error) {
      if (dbErrorCode(error) !== "23505") {
        return { ok: false, message: "We could not create this branch. Please try again." };
      }
    }
  }
  if (!branch)
    return { ok: false, message: "We could not generate a unique branch code. Please retry." };
  await audit("BRANCH_CREATED", "branch", branch.id, actor.id, branch.id, {
    name: branch.name,
    code: branch.code,
    location: branch.location,
  });
  for (const locale of ["en", "ar"]) revalidatePath(`/${locale}/admin/branches`);
  return { ok: true, message: "Branch created successfully." };
}
export async function deactivateBranchAction(id: string) {
  const actor = await requirePermission("branches", "delete");
  if (actor.role !== "SUPER_ADMIN") throw new Error("FORBIDDEN");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Branch not found." };
  try {
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(branches).where(eq(branches.id, id)).for("update");
      if (!target) throw new Error("Branch not found.");
      if (target.isActive) {
        const [activeCount] = await tx
          .select({ count: count() })
          .from(branches)
          .where(eq(branches.isActive, true));
        if ((activeCount?.count ?? 0) <= 1)
          throw new Error("The system must retain at least one active branch.");
      }
      await tx
        .update(branches)
        .set({ isActive: false, deactivatedAt: new Date(), updatedAt: new Date() })
        .where(eq(branches.id, id));
    });
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error && error.name !== "DrizzleQueryError"
          ? error.message
          : "We could not deactivate this branch.",
    };
  }
  await audit("BRANCH_DEACTIVATED", "branch", id, actor.id, id);
  for (const locale of ["en", "ar"]) revalidatePath(`/${locale}/admin/branches`);
  return { ok: true, message: "Branch deactivated successfully." };
}
export async function updateBranchAction(id: string, formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission("branches", "update");
  if (actor.role !== "SUPER_ADMIN") throw new Error("FORBIDDEN");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Branch not found." };
  const parsed = branchCreateSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Enter valid branch details.");
    return { ok: false, message, fieldErrors };
  }
  try {
    const [updated] = await db
      .update(branches)
      .set({ name: parsed.data.name, location: parsed.data.location, updatedAt: new Date() })
      .where(eq(branches.id, id))
      .returning({ id: branches.id });
    if (!updated) return { ok: false, message: "Branch not found." };
    await audit("BRANCH_UPDATED", "branch", id, actor.id, id, {
      name: parsed.data.name,
      location: parsed.data.location,
    });
    for (const locale of ["en", "ar"]) revalidatePath(`/${locale}/admin/branches`);
    return { ok: true, message: "Branch updated successfully." };
  } catch {
    return { ok: false, message: "We could not update this branch." };
  }
}
export async function deleteBranchAction(id: string) {
  const actor = await requirePermission("branches", "delete");
  if (actor.role !== "SUPER_ADMIN") throw new Error("FORBIDDEN");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Branch not found." };
  try {
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(branches).where(eq(branches.id, id)).for("update");
      if (!target) throw new Error("Branch not found.");
      const [
        [activeCount],
        userReference,
        vehicleReference,
        rentalReference,
        paymentReference,
        invoiceReference,
        fineReference,
        serviceReference,
        transferReference,
      ] = await Promise.all([
        tx.select({ count: count() }).from(branches).where(eq(branches.isActive, true)),
        tx
          .select({ id: userBranches.userId })
          .from(userBranches)
          .where(eq(userBranches.branchId, id))
          .limit(1),
        tx.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.branchId, id)).limit(1),
        tx
          .select({ id: rentals.id })
          .from(rentals)
          .where(
            or(
              eq(rentals.branchId, id),
              eq(rentals.pickupBranchId, id),
              eq(rentals.returnBranchId, id),
            ),
          )
          .limit(1),
        tx.select({ id: payments.id }).from(payments).where(eq(payments.branchId, id)).limit(1),
        tx.select({ id: invoices.id }).from(invoices).where(eq(invoices.branchId, id)).limit(1),
        tx
          .select({ id: financeFines.id })
          .from(financeFines)
          .where(eq(financeFines.branchId, id))
          .limit(1),
        tx
          .select({ id: vehicleServices.id })
          .from(vehicleServices)
          .where(eq(vehicleServices.branchId, id))
          .limit(1),
        tx
          .select({ id: vehicleTransfers.id })
          .from(vehicleTransfers)
          .where(or(eq(vehicleTransfers.fromBranchId, id), eq(vehicleTransfers.toBranchId, id)))
          .limit(1),
      ]);
      if (target.isActive && (activeCount?.count ?? 0) <= 1)
        throw new Error("The system must retain at least one active branch.");
      if (
        userReference.length ||
        vehicleReference.length ||
        rentalReference.length ||
        paymentReference.length ||
        invoiceReference.length ||
        fineReference.length ||
        serviceReference.length ||
        transferReference.length
      )
        throw new Error(
          "This branch is connected to existing records and cannot be deleted. Deactivate it instead.",
        );
      await tx.delete(branches).where(eq(branches.id, id));
    });
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error && error.name !== "DrizzleQueryError"
          ? error.message
          : "This branch is connected to existing records and cannot be deleted. Deactivate it instead.",
    };
  }
  await audit("BRANCH_DELETED", "branch", id, actor.id);
  for (const locale of ["en", "ar"]) revalidatePath(`/${locale}/admin/branches`);
  return { ok: true, message: "Branch deleted successfully." };
}
export async function createUserAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission("users", "create");
  const raw = formDataToObject(formData, { arrays: ["branchIds", "permissions"] });
  const parsed = userSchema.safeParse({
    ...raw,
    branchIds: [...new Set((raw.branchIds as string[]) ?? [])],
    permissions: [...new Set((raw.permissions as string[]) ?? [])],
  });
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Enter valid user details.");
    return { ok: false, message, fieldErrors };
  }
  const input = parsed.data;
  const scopeCheck = validateUserAssignment(actor, {
    role: input.role,
    branchIds: input.branchIds,
    permissions: input.permissions,
  });
  if (!scopeCheck.ok) {
    return {
      ok: false,
      message: scopeCheck.message,
      fieldErrors: { [scopeCheck.field]: scopeCheck.message },
    };
  }
  try {
    await db.transaction(async (tx) => {
      if (input.branchIds.length) {
        const validBranches = await tx
          .select({ id: branches.id })
          .from(branches)
          .where(and(inArray(branches.id, input.branchIds), eq(branches.isActive, true)));
        if (validBranches.length !== input.branchIds.length)
          throw new Error("One or more selected branches are invalid or inactive.");
      }
      const [user] = await tx
        .insert(users)
        .values({
          username: input.username,
          displayName: input.displayName,
          passwordHash: await passwordHash(input.initialPassword),
        })
        .returning();
      const [role] = await tx.select().from(roles).where(eq(roles.name, input.role));
      if (!role) throw new Error("Role configuration missing.");
      await tx.insert(userRoles).values({ userId: user.id, roleId: role.id });
      if (input.branchIds.length)
        await tx
          .insert(userBranches)
          .values(input.branchIds.map((branchId) => ({ userId: user.id, branchId })));
      if (input.permissions.length)
        await tx.insert(userPermissions).values(
          input.permissions.map((p) => {
            const [module, action] = p.split(":");
            return { userId: user.id, module, action };
          }),
        );
      await tx.insert(auditLogs).values([
        {
          actorId: actor.id,
          event: "USER_CREATED",
          entityType: "user",
          entityId: user.id,
          metadata: {
            username: user.username,
            displayName: user.displayName,
            role: input.role,
            branchIds: input.branchIds,
          },
        },
        {
          actorId: actor.id,
          event: "ROLE_CHANGED",
          entityType: "user",
          entityId: user.id,
          metadata: { to: input.role },
        },
        {
          actorId: actor.id,
          event: "PERMISSIONS_CHANGED",
          entityType: "user",
          entityId: user.id,
          metadata: { added: input.permissions, removed: [], total: input.permissions.length },
        },
      ]);
    });
  } catch (error) {
    const code =
      typeof error === "object" && error && "cause" in error
        ? (error.cause as { code?: string } | null)?.code
        : undefined;
    if (code === "23505") {
      const message = "That username is already in use. Choose another username.";
      return { ok: false, message, fieldErrors: { username: message } };
    }
    const message =
      error instanceof Error && error.name !== "DrizzleQueryError"
        ? error.message
        : "We could not create this user. Please try again.";
    return {
      ok: false,
      message,
      ...(message === "One or more selected branches are invalid or inactive."
        ? { fieldErrors: { branchIds: message } }
        : {}),
    };
  }
  revalidateUsersPaths();
  return { ok: true, message: "User created successfully." };
}

export async function updateUserAction(id: string, formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission("users", "update");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid user identifier." };
  const raw = formDataToObject(formData, { arrays: ["branchIds", "permissions"] });
  const parsed = userUpdateSchema.safeParse({
    ...raw,
    branchIds: [...new Set((raw.branchIds as string[]) ?? [])],
    permissions: [...new Set((raw.permissions as string[]) ?? [])],
  });
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Enter valid user details.");
    return { ok: false, message, fieldErrors };
  }
  const input = parsed.data;
  const scopeCheck = validateUserAssignment(actor, {
    role: input.role,
    branchIds: input.branchIds,
    permissions: input.permissions,
  });
  if (!scopeCheck.ok) {
    return {
      ok: false,
      message: scopeCheck.message,
      fieldErrors: { [scopeCheck.field]: scopeCheck.message },
    };
  }
  try {
    await db.transaction(async (tx) => {
      const [existingUser] = await tx.select().from(users).where(eq(users.id, id)).for("update");
      if (!existingUser) throw new Error("User not found.");
      const [currentRoleRow] = await tx
        .select({ name: roles.name })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, id))
        .limit(1);
      const currentRole: UserRole = currentRoleRow?.name ?? "USER";
      const currentBranches = await tx
        .select({ branchId: userBranches.branchId })
        .from(userBranches)
        .where(eq(userBranches.userId, id));
      const currentBranchIds = currentBranches.map((row) => row.branchId);
      if (!canManageUserTarget(actor, { id, role: currentRole, branchIds: currentBranchIds }))
        throw new Error("You do not have permission to edit this user.");
      if (currentRole === "SUPER_ADMIN" && input.role !== "SUPER_ADMIN") {
        const [otherSuperAdmins] = await tx
          .select({ count: count() })
          .from(users)
          .innerJoin(userRoles, eq(userRoles.userId, users.id))
          .innerJoin(roles, eq(roles.id, userRoles.roleId))
          .where(and(eq(roles.name, "SUPER_ADMIN"), eq(users.isActive, true), ne(users.id, id)));
        if ((otherSuperAdmins?.count ?? 0) < 1)
          throw new Error("The system must retain at least one active Super Admin.");
      }
      if (input.branchIds.length) {
        const validBranches = await tx
          .select({ id: branches.id })
          .from(branches)
          .where(and(inArray(branches.id, input.branchIds), eq(branches.isActive, true)));
        if (validBranches.length !== input.branchIds.length)
          throw new Error("One or more selected branches are invalid or inactive.");
      }
      const [newRole] = await tx.select().from(roles).where(eq(roles.name, input.role)).limit(1);
      if (!newRole) throw new Error("Role configuration missing.");
      const existingPerms = await tx
        .select({ module: userPermissions.module, action: userPermissions.action })
        .from(userPermissions)
        .where(and(eq(userPermissions.userId, id), eq(userPermissions.granted, true)));
      const beforePerms = existingPerms.map((p) => `${p.module}:${p.action}`);
      const preservedUneditablePerms =
        actor.role === "SUPER_ADMIN"
          ? []
          : beforePerms.filter((perm) => !actor.permissions.has(perm));
      const finalPermissions = [...new Set([...preservedUneditablePerms, ...input.permissions])];
      const permDiff = diffPermissions(beforePerms, finalPermissions);

      await tx
        .update(users)
        .set({ displayName: input.displayName, updatedAt: new Date() })
        .where(eq(users.id, id));
      await tx.delete(userRoles).where(eq(userRoles.userId, id));
      await tx.insert(userRoles).values({ userId: id, roleId: newRole.id });
      await tx.delete(userBranches).where(eq(userBranches.userId, id));
      if (input.branchIds.length)
        await tx
          .insert(userBranches)
          .values(input.branchIds.map((branchId) => ({ userId: id, branchId })));
      await tx.delete(userPermissions).where(eq(userPermissions.userId, id));
      if (finalPermissions.length)
        await tx.insert(userPermissions).values(
          finalPermissions.map((p) => {
            const [module, action] = p.split(":");
            return { userId: id, module, action };
          }),
        );

      const branchRemoved = currentBranchIds.some(
        (branchId) => !input.branchIds.includes(branchId),
      );
      if (
        id !== actor.id &&
        (currentRole !== input.role || branchRemoved || permDiff.removed.length > 0)
      ) {
        await tx.delete(sessions).where(eq(sessions.userId, id));
      }

      const logEntries: (typeof auditLogs.$inferInsert)[] = [
        {
          actorId: actor.id,
          event: "USER_UPDATED",
          entityType: "user",
          entityId: id,
          metadata: {
            previousDisplayName: existingUser.displayName,
            displayName: input.displayName,
            previousBranchIds: currentBranchIds,
            branchIds: input.branchIds,
          },
        },
      ];
      if (currentRole !== input.role)
        logEntries.push({
          actorId: actor.id,
          event: "ROLE_CHANGED",
          entityType: "user",
          entityId: id,
          metadata: { from: currentRole, to: input.role },
        });
      if (permDiff.changed)
        logEntries.push({
          actorId: actor.id,
          event: "PERMISSIONS_CHANGED",
          entityType: "user",
          entityId: id,
          metadata: {
            added: permDiff.added,
            removed: permDiff.removed,
            total: finalPermissions.length,
          },
        });
      await tx.insert(auditLogs).values(logEntries);
    });
  } catch (error) {
    const message =
      error instanceof Error && error.name !== "DrizzleQueryError"
        ? error.message
        : "We could not update this user. Please try again.";
    return {
      ok: false,
      message,
      ...(message === "One or more selected branches are invalid or inactive."
        ? { fieldErrors: { branchIds: message } }
        : {}),
    };
  }
  revalidateUsersPaths();
  return { ok: true, message: "User updated successfully." };
}

export async function setUserActiveAction(id: string, active: boolean) {
  const actor = await requirePermission("users", active ? "update" : "delete");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid user identifier." };
  if (!active && actor.id === id)
    return { ok: false, message: "You cannot deactivate your own account." };
  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(users).where(eq(users.id, id)).for("update");
      if (!existing) throw new Error("User not found.");
      const [roleRow] = await tx
        .select({ name: roles.name })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, id))
        .limit(1);
      const targetRole: UserRole = roleRow?.name ?? "USER";
      const targetBranches = await tx
        .select({ branchId: userBranches.branchId })
        .from(userBranches)
        .where(eq(userBranches.userId, id));
      if (
        !canManageUserTarget(actor, {
          id,
          role: targetRole,
          branchIds: targetBranches.map((b) => b.branchId),
        })
      )
        throw new Error("You do not have permission to change this user's status.");
      if (!active && targetRole === "SUPER_ADMIN") {
        const [otherSuperAdmins] = await tx
          .select({ count: count() })
          .from(users)
          .innerJoin(userRoles, eq(userRoles.userId, users.id))
          .innerJoin(roles, eq(roles.id, userRoles.roleId))
          .where(and(eq(roles.name, "SUPER_ADMIN"), eq(users.isActive, true), ne(users.id, id)));
        if ((otherSuperAdmins?.count ?? 0) < 1)
          throw new Error("The system must retain at least one active Super Admin.");
      }
      await tx
        .update(users)
        .set({
          isActive: active,
          deactivatedAt: active ? null : new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, id));
      if (!active) await tx.delete(sessions).where(eq(sessions.userId, id));
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        event: active ? "USER_UPDATED" : "USER_DEACTIVATED",
        entityType: "user",
        entityId: id,
        metadata: { active },
      });
    });
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error && error.name !== "DrizzleQueryError"
          ? error.message
          : "We could not update this user's status.",
    };
  }
  revalidateUsersPaths();
  return {
    ok: true,
    message: active ? "User activated successfully." : "User deactivated successfully.",
  };
}

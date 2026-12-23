import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import {
  auditLogs,
  branches,
  financeFines,
  rentals,
  rentalVehicleSwaps,
  vehicleBrands,
  vehicleDamageEvidence,
  vehicleImages,
  vehicleInsurance,
  vehicleModels,
  vehicleOdometerHistory,
  vehiclePricing,
  vehicleRegistrations,
  vehicleServiceSettings,
  vehicleServices,
  vehicles,
  vehicleTransfers,
} from "@/db/schema";
import { brandSchema, vehicleImageUploadSchema, vehicleSchema } from "@/features/fleet/schemas";
import { operationalBlocking } from "@/features/rentals/availability";
import { can, type Identity } from "@/lib/auth";
import { validateEvidencePhoto } from "@/lib/image-file";
import { putPrivateCustomerDocument } from "@/lib/r2";
import { normalizeMasterName } from "@/lib/validation";

export async function createBrand(input: unknown, actor: Identity) {
  if (!can(actor, "fleet", "create")) throw new Error("FORBIDDEN");
  const value = brandSchema.parse(input);
  return db.transaction(async (tx) => {
    const [brand] = await tx
      .insert(vehicleBrands)
      .values({ name: value.name.trim(), normalizedName: normalizeMasterName(value.name) })
      .returning();
    await tx.insert(vehicleModels).values(
      value.models.map((name) => ({
        brandId: brand.id,
        name: name.trim(),
        normalizedName: normalizeMasterName(name),
      })),
    );
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: "BRAND_CREATED",
      entityType: "vehicle_brand",
      entityId: brand.id,
    });
    return brand;
  });
}
export async function deleteBrand(id: string, actor: Identity, deactivate = false) {
  if (!can(actor, "fleet", deactivate ? "update" : "delete")) throw new Error("FORBIDDEN");
  if (!z.uuid().safeParse(id).success) throw new Error("Invalid brand.");
  const [existingBrand] = await db
    .select({ id: vehicleBrands.id, name: vehicleBrands.name })
    .from(vehicleBrands)
    .where(eq(vehicleBrands.id, id))
    .limit(1);
  if (!existingBrand) throw new Error("Brand not found.");
  const models = await db
    .select({ id: vehicleModels.id })
    .from(vehicleModels)
    .where(eq(vehicleModels.brandId, id));
  const [used] = models.length
    ? await db
        .select({ id: vehicles.id })
        .from(vehicles)
        .where(
          inArray(
            vehicles.modelId,
            models.map((model) => model.id),
          ),
        )
        .limit(1)
    : [];
  if (used && !deactivate)
    throw new Error("This brand is used by an existing vehicle. Deactivate it instead.");
  if (deactivate) {
    await db.transaction(async (tx) => {
      await tx
        .update(vehicleBrands)
        .set({ isActive: false, deactivatedAt: new Date(), updatedAt: new Date() })
        .where(eq(vehicleBrands.id, id));
      await tx
        .update(vehicleModels)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(vehicleModels.brandId, id));
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        event: "BRAND_DEACTIVATED",
        entityType: "vehicle_brand",
        entityId: id,
        metadata: { name: existingBrand.name, mode: "deactivated" },
      });
    });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.delete(vehicleModels).where(eq(vehicleModels.brandId, id));
    await tx.delete(vehicleBrands).where(eq(vehicleBrands.id, id));
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: "BRAND_DEACTIVATED",
      entityType: "vehicle_brand",
      entityId: id,
      metadata: { name: existingBrand.name, mode: "deleted" },
    });
  });
}
export async function updateBrand(id: string, input: unknown, actor: Identity) {
  if (!can(actor, "fleet", "update")) throw new Error("FORBIDDEN");
  if (!z.uuid().safeParse(id).success) throw new Error("Invalid brand.");
  const value = brandSchema.parse(input);
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(vehicleBrands)
      .set({
        name: value.name.trim(),
        normalizedName: normalizeMasterName(value.name),
        updatedAt: new Date(),
      })
      .where(eq(vehicleBrands.id, id))
      .returning({ id: vehicleBrands.id });
    if (!updated) throw new Error("Brand not found.");
    const current = await tx.select().from(vehicleModels).where(eq(vehicleModels.brandId, id));
    for (const name of value.models) {
      const normalizedName = normalizeMasterName(name);
      if (!current.some((model) => model.normalizedName === normalizedName))
        await tx.insert(vehicleModels).values({ brandId: id, name: name.trim(), normalizedName });
    }
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: "BRAND_UPDATED",
      entityType: "vehicle_brand",
      entityId: id,
    });
  });
}
export async function createVehicle(input: unknown, actor: Identity) {
  const value = vehicleSchema.parse(input);
  if (!can(actor, "fleet", "create", value.branchId)) throw new Error("FORBIDDEN");
  const [activeBranch] = await db
    .select({ id: branches.id })
    .from(branches)
    .where(and(eq(branches.id, value.branchId), eq(branches.isActive, true)))
    .limit(1);
  if (!activeBranch) throw new Error("Selected branch is invalid or inactive.");
  const [model] = await db
    .select({ id: vehicleModels.id })
    .from(vehicleModels)
    .innerJoin(vehicleBrands, eq(vehicleModels.brandId, vehicleBrands.id))
    .where(
      and(
        eq(vehicleModels.id, value.modelId),
        eq(vehicleModels.brandId, value.brandId),
        eq(vehicleModels.isActive, true),
        eq(vehicleBrands.isActive, true),
      ),
    )
    .limit(1);
  if (!model) throw new Error("Selected model does not belong to the brand.");
  for (const price of [value.daily, value.weekly, value.monthly])
    if (
      price.listRentBaisa < price.minimumRentBaisa &&
      !(
        (actor.role === "ADMIN" || actor.role === "SUPER_ADMIN") &&
        can(actor, "fleet", "override_price", value.branchId)
      )
    )
      throw new Error("Price cannot be below the configured minimum.");
  const belowMinimum = [value.daily, value.weekly, value.monthly].some(
    (price) => price.listRentBaisa < price.minimumRentBaisa,
  );
  if (belowMinimum && !value.overrideReason)
    throw new Error("A price override reason is required.");
  return db.transaction(async (tx) => {
    const [vehicle] = await tx
      .insert(vehicles)
      .values({
        vehicleNumber: value.vehicleNumber,
        brandId: value.brandId,
        modelId: value.modelId,
        branchId: value.branchId,
        year: value.year,
        cylinderCount: value.cylinderCount,
        color: value.color,
        registrationNumber: value.registrationNumber,
        fuelType: value.fuelType,
        capacity: value.capacity,
        gearbox: value.gearbox,
        seatCount: value.seatCount,
        engineNumber: value.engineNumber,
        chassisNumber: value.chassisNumber,
        purchaseDate: value.purchaseDate.toISOString().slice(0, 10),
        currentOdometerKm: value.currentOdometerKm,
      })
      .returning();
    await tx.insert(vehicleInsurance).values({
      vehicleId: vehicle.id,
      company: value.insuranceCompany,
      policyNumber: value.insuranceNumber,
      validUntil: value.insuranceValidUntil.toISOString().slice(0, 10),
    });
    await tx.insert(vehicleServiceSettings).values({
      vehicleId: vehicle.id,
      lastEngineServiceKm: value.lastEngineServiceKm,
      lastGearOilChangeKm: value.lastGearOilChangeKm,
      engineServiceIntervalKm: value.engineServiceIntervalKm,
      gearOilIntervalKm: value.gearOilIntervalKm,
    });
    await tx.insert(vehicleRegistrations).values({
      vehicleId: vehicle.id,
      mulkiyaExpiryDate: value.mulkiyaExpiryDate.toISOString().slice(0, 10),
      issuingDetail: value.mulkiyaIssuingDetail,
    });
    await tx.insert(vehiclePricing).values(
      [
        ["DAILY", value.daily],
        ["WEEKLY", value.weekly],
        ["MONTHLY", value.monthly],
      ].map(([period, price]) => ({
        vehicleId: vehicle.id,
        period: period as "DAILY" | "WEEKLY" | "MONTHLY",
        ...(price as {
          listRentBaisa: number;
          minimumRentBaisa: number;
          includedKm: number;
          excessKmChargeBaisa: number;
        }),
        lateFeeBaisa: value.lateFeeBaisa,
        lateGraceMinutes: value.lateGraceMinutes,
        lateWindowHours: value.lateWindowHours,
        overdueFineBaisa: value.overdueFineBaisa,
      })),
    );
    await tx.insert(vehicleOdometerHistory).values({
      vehicleId: vehicle.id,
      odometerKm: value.currentOdometerKm,
      recordedBy: actor.id,
      note: "Initial vehicle odometer",
    });
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: belowMinimum ? "PRICE_OVERRIDDEN" : "VEHICLE_CREATED",
      entityType: "vehicle",
      entityId: vehicle.id,
      branchId: vehicle.branchId,
      metadata: {
        vehicleNumber: vehicle.vehicleNumber,
        registrationNumber: vehicle.registrationNumber,
        ...(belowMinimum ? { reason: value.overrideReason } : {}),
      },
    });
    return vehicle;
  });
}

/** Update all vehicle-owned records together so a form submission cannot leave a partial vehicle. */
export async function updateVehicle(id: string, input: unknown, actor: Identity) {
  if (!z.uuid().safeParse(id).success) throw new Error("Invalid vehicle.");
  const value = vehicleSchema.parse(input);
  const [existing] = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
  if (!existing) throw new Error("Vehicle not found.");
  if (
    !can(actor, "fleet", "update", existing.branchId) ||
    !can(actor, "fleet", "update", value.branchId)
  )
    throw new Error("FORBIDDEN");
  const [activeBranch] = await db
    .select({ id: branches.id })
    .from(branches)
    .where(and(eq(branches.id, value.branchId), eq(branches.isActive, true)))
    .limit(1);
  if (!activeBranch) throw new Error("Selected branch is invalid or inactive.");
  const brandOrModelChanged =
    value.brandId !== existing.brandId || value.modelId !== existing.modelId;
  const [model] = await db
    .select({ id: vehicleModels.id })
    .from(vehicleModels)
    .innerJoin(vehicleBrands, eq(vehicleModels.brandId, vehicleBrands.id))
    .where(
      and(
        eq(vehicleModels.id, value.modelId),
        eq(vehicleModels.brandId, value.brandId),
        ...(brandOrModelChanged
          ? [eq(vehicleModels.isActive, true), eq(vehicleBrands.isActive, true)]
          : []),
      ),
    )
    .limit(1);
  if (!model) throw new Error("Selected model does not belong to the brand.");
  const prices = [value.daily, value.weekly, value.monthly];
  if (
    prices.some((price) => price.listRentBaisa < price.minimumRentBaisa) &&
    !(
      (actor.role === "ADMIN" || actor.role === "SUPER_ADMIN") &&
      can(actor, "fleet", "override_price", value.branchId)
    )
  )
    throw new Error("Price cannot be below the configured minimum.");
  const belowMinimum = prices.some((price) => price.listRentBaisa < price.minimumRentBaisa);
  if (belowMinimum && !value.overrideReason)
    throw new Error("A price override reason is required.");
  return db.transaction(async (tx) => {
    const [locked] = await tx.select().from(vehicles).where(eq(vehicles.id, id)).for("update");
    if (!locked) throw new Error("Vehicle not found.");
    const [activeRental] = await tx
      .select({ id: rentals.id })
      .from(rentals)
      .where(and(eq(rentals.vehicleId, id), eq(rentals.status, "ACTIVE")))
      .limit(1);
    if (activeRental) {
      if (value.currentOdometerKm < locked.currentOdometerKm)
        throw new Error("Odometer cannot be reduced while the vehicle has an active rental.");
      if (value.branchId !== locked.branchId)
        throw new Error("Vehicle branch cannot be changed while the vehicle has an active rental.");
    }
    await tx
      .update(vehicles)
      .set({
        vehicleNumber: value.vehicleNumber,
        brandId: value.brandId,
        modelId: value.modelId,
        branchId: value.branchId,
        year: value.year,
        cylinderCount: value.cylinderCount,
        color: value.color,
        registrationNumber: value.registrationNumber,
        fuelType: value.fuelType,
        capacity: value.capacity,
        gearbox: value.gearbox,
        seatCount: value.seatCount,
        engineNumber: value.engineNumber,
        chassisNumber: value.chassisNumber,
        purchaseDate: value.purchaseDate.toISOString().slice(0, 10),
        currentOdometerKm: value.currentOdometerKm,
        updatedAt: new Date(),
      })
      .where(eq(vehicles.id, id));
    await tx
      .update(vehicleInsurance)
      .set({
        company: value.insuranceCompany,
        policyNumber: value.insuranceNumber,
        validUntil: value.insuranceValidUntil.toISOString().slice(0, 10),
        updatedAt: new Date(),
      })
      .where(eq(vehicleInsurance.vehicleId, id));
    await tx
      .update(vehicleServiceSettings)
      .set({
        lastEngineServiceKm: value.lastEngineServiceKm,
        lastGearOilChangeKm: value.lastGearOilChangeKm,
        engineServiceIntervalKm: value.engineServiceIntervalKm,
        gearOilIntervalKm: value.gearOilIntervalKm,
        updatedAt: new Date(),
      })
      .where(eq(vehicleServiceSettings.vehicleId, id));
    await tx
      .update(vehicleRegistrations)
      .set({
        mulkiyaExpiryDate: value.mulkiyaExpiryDate.toISOString().slice(0, 10),
        issuingDetail: value.mulkiyaIssuingDetail || null,
        updatedAt: new Date(),
      })
      .where(eq(vehicleRegistrations.vehicleId, id));
    for (const [period, price] of [
      ["DAILY", value.daily],
      ["WEEKLY", value.weekly],
      ["MONTHLY", value.monthly],
    ] as const)
      await tx
        .update(vehiclePricing)
        .set({
          ...price,
          lateFeeBaisa: value.lateFeeBaisa,
          lateGraceMinutes: value.lateGraceMinutes,
          lateWindowHours: value.lateWindowHours,
          overdueFineBaisa: value.overdueFineBaisa,
          updatedAt: new Date(),
        })
        .where(and(eq(vehiclePricing.vehicleId, id), eq(vehiclePricing.period, period)));
    if (value.currentOdometerKm !== locked.currentOdometerKm)
      await tx.insert(vehicleOdometerHistory).values({
        vehicleId: id,
        odometerKm: value.currentOdometerKm,
        recordedBy: actor.id,
        note: "Vehicle updated",
      });
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: belowMinimum ? "PRICE_OVERRIDDEN" : "VEHICLE_UPDATED",
      entityType: "vehicle",
      entityId: id,
      branchId: value.branchId,
      metadata: {
        vehicleNumber: value.vehicleNumber,
        registrationNumber: value.registrationNumber,
        ...(belowMinimum ? { reason: value.overrideReason } : {}),
      },
    });
  });
}

export async function deleteVehicle(id: string, actor: Identity, deactivate = false) {
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
  if (!vehicle) throw new Error("Vehicle not found.");
  if (!can(actor, "fleet", deactivate ? "update" : "delete", vehicle.branchId))
    throw new Error("FORBIDDEN");
  if (vehicle.status !== "AVAILABLE")
    throw new Error("This vehicle is not available and cannot be deleted or deactivated.");
  if (deactivate) {
    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ id: vehicles.id, status: vehicles.status, blocked: operationalBlocking })
        .from(vehicles)
        .where(eq(vehicles.id, id))
        .for("update");
      if (locked?.status !== "AVAILABLE")
        throw new Error("This vehicle is not available and cannot be deleted or deactivated.");
      if (locked.blocked)
        throw new Error(
          "Vehicle is in active service or branch transfer and cannot be deactivated.",
        );
      const [commitment] = await tx
        .select({ id: rentals.id })
        .from(rentals)
        .where(and(eq(rentals.vehicleId, id), inArray(rentals.status, ["RESERVED", "ACTIVE"])))
        .limit(1);
      if (commitment) throw new Error("Vehicle has a pending reservation or active rental.");
      await tx
        .update(vehicles)
        .set({
          status: "INACTIVE",
          isActive: false,
          deactivatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, id));
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        event: "VEHICLE_DEACTIVATED",
        entityType: "vehicle",
        entityId: id,
        branchId: vehicle.branchId,
        metadata: {
          vehicleNumber: vehicle.vehicleNumber,
          registrationNumber: vehicle.registrationNumber,
        },
      });
    });
    return { deactivated: true };
  }
  const [odometerHistory] = await db
    .select({ total: count() })
    .from(vehicleOdometerHistory)
    .where(eq(vehicleOdometerHistory.vehicleId, id));
  if ((odometerHistory?.total ?? 0) > 1)
    throw new Error(
      "This vehicle has operational history and cannot be deleted. Deactivate it instead.",
    );
  await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ id: vehicles.id, status: vehicles.status, blocked: operationalBlocking })
      .from(vehicles)
      .where(eq(vehicles.id, id))
      .for("update");
    if (locked?.status !== "AVAILABLE" || locked.blocked)
      throw new Error("This vehicle is not available and cannot be deleted or deactivated.");
    const [rentalHist, transferHist, serviceHist, swapHist, fineHist, damageHist] =
      await Promise.all([
        tx.select({ id: rentals.id }).from(rentals).where(eq(rentals.vehicleId, id)).limit(1),
        tx
          .select({ id: vehicleTransfers.id })
          .from(vehicleTransfers)
          .where(eq(vehicleTransfers.vehicleId, id))
          .limit(1),
        tx
          .select({ id: vehicleServices.id })
          .from(vehicleServices)
          .where(eq(vehicleServices.vehicleId, id))
          .limit(1),
        tx
          .select({ id: rentalVehicleSwaps.id })
          .from(rentalVehicleSwaps)
          .where(
            or(
              eq(rentalVehicleSwaps.previousVehicleId, id),
              eq(rentalVehicleSwaps.newVehicleId, id),
            ),
          )
          .limit(1),
        tx
          .select({ id: financeFines.id })
          .from(financeFines)
          .where(eq(financeFines.vehicleId, id))
          .limit(1),
        tx
          .select({ id: vehicleDamageEvidence.id })
          .from(vehicleDamageEvidence)
          .where(eq(vehicleDamageEvidence.vehicleId, id))
          .limit(1),
      ]);
    if (
      rentalHist[0] ||
      transferHist[0] ||
      serviceHist[0] ||
      swapHist[0] ||
      fineHist[0] ||
      damageHist[0]
    )
      throw new Error(
        "This vehicle has operational history and cannot be deleted. Deactivate it instead.",
      );
    await tx.delete(vehicleImages).where(eq(vehicleImages.vehicleId, id));
    await tx.delete(vehiclePricing).where(eq(vehiclePricing.vehicleId, id));
    await tx.delete(vehicleRegistrations).where(eq(vehicleRegistrations.vehicleId, id));
    await tx.delete(vehicleServiceSettings).where(eq(vehicleServiceSettings.vehicleId, id));
    await tx.delete(vehicleInsurance).where(eq(vehicleInsurance.vehicleId, id));
    await tx.delete(vehicleOdometerHistory).where(eq(vehicleOdometerHistory.vehicleId, id));
    await tx.delete(vehicles).where(eq(vehicles.id, id));
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: "VEHICLE_DEACTIVATED",
      entityType: "vehicle",
      entityId: id,
      branchId: vehicle.branchId,
      metadata: {
        deleted: true,
        vehicleNumber: vehicle.vehicleNumber,
        registrationNumber: vehicle.registrationNumber,
      },
    });
  });
  return { deactivated: false };
}

export async function saveVehicleImage(
  vehicleId: string,
  file: File,
  width: number,
  height: number,
  actor: Identity,
) {
  const parsedMeta = vehicleImageUploadSchema.safeParse({ vehicleId, width, height });
  if (!parsedMeta.success) {
    throw new Error(
      parsedMeta.error.issues[0]?.message ?? "The vehicle image dimensions are invalid.",
    );
  }
  await validateEvidencePhoto(file);
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  return db.transaction(async (tx) => {
    const [vehicle] = await tx
      .select({ id: vehicles.id, branchId: vehicles.branchId })
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId))
      .for("update");
    if (!vehicle) throw new Error("Vehicle not found.");
    if (
      !can(actor, "fleet", "update", vehicle.branchId) &&
      !can(actor, "fleet", "create", vehicle.branchId)
    )
      throw new Error("FORBIDDEN");
    const objectKey = `vehicles/${vehicle.id}/${randomUUID()}.${extension}`;
    await putPrivateCustomerDocument(objectKey, file);
    await tx
      .update(vehicleImages)
      .set({ isPrimary: false })
      .where(and(eq(vehicleImages.vehicleId, vehicle.id), eq(vehicleImages.isPrimary, true)));
    const [image] = await tx
      .insert(vehicleImages)
      .values({
        vehicleId: vehicle.id,
        objectKey,
        contentType: file.type,
        sizeBytes: file.size,
        width,
        height,
        isPrimary: true,
        uploadedBy: actor.id,
      })
      .returning();
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: "VEHICLE_UPDATED",
      entityType: "vehicle",
      entityId: vehicle.id,
      branchId: vehicle.branchId,
      metadata: { imageUpdated: true, imageId: image.id },
    });
    return image;
  });
}

export async function setVehicleActive(id: string, active: boolean, actor: Identity) {
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
  if (!vehicle) throw new Error("Vehicle not found.");
  if (!can(actor, "fleet", "update", vehicle.branchId)) throw new Error("FORBIDDEN");
  if (!active && vehicle.status !== "AVAILABLE")
    throw new Error(
      "This vehicle is reserved, rented, overdue, transferred, in service, or otherwise unavailable and cannot be deactivated.",
    );
  if (active && vehicle.status !== "INACTIVE")
    throw new Error("Only an inactive vehicle can be activated.");
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ status: vehicles.status, blocked: operationalBlocking })
      .from(vehicles)
      .where(eq(vehicles.id, id))
      .for("update");
    const [commitment] = await tx
      .select({ id: rentals.id })
      .from(rentals)
      .where(and(eq(rentals.vehicleId, id), inArray(rentals.status, ["RESERVED", "ACTIVE"])))
      .limit(1);
    if (commitment) throw new Error("Vehicle has a pending reservation or active rental.");
    if (!active && current?.blocked)
      throw new Error("Vehicle is in active service or branch transfer and cannot be deactivated.");
    if (!current || (active ? current.status !== "INACTIVE" : current.status !== "AVAILABLE"))
      throw new Error("Vehicle status changed. Refresh the fleet page.");
    await tx
      .update(vehicles)
      .set({
        status: active ? "AVAILABLE" : "INACTIVE",
        isActive: active,
        deactivatedAt: active ? null : new Date(),
        updatedAt: new Date(),
      })
      .where(eq(vehicles.id, id));
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: active ? "VEHICLE_UPDATED" : "VEHICLE_DEACTIVATED",
      entityType: "vehicle",
      entityId: id,
      branchId: vehicle.branchId,
      metadata: {
        active,
        vehicleNumber: vehicle.vehicleNumber,
        registrationNumber: vehicle.registrationNumber,
      },
    });
  });
}

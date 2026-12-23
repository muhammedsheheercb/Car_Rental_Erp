"use server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import {
  branches,
  customers,
  rentals,
  vehicleBrands,
  vehicleImages,
  vehicleInsurance,
  vehicleModels,
  vehiclePricing,
  vehicleRegistrations,
  vehicleServiceSettings,
  vehicles,
} from "@/db/schema";
import { brandSchema, vehicleImageUploadSchema, vehicleSchema } from "@/features/fleet/schemas";
import {
  createBrand,
  createVehicle,
  deleteBrand,
  deleteVehicle,
  saveVehicleImage,
  setVehicleActive,
  updateBrand,
  updateVehicle,
} from "@/features/fleet/service";
import { type FieldErrors, type MutationResult, zodErrorToResult } from "@/lib/action-state";
import { can, requireIdentity, requirePermission } from "@/lib/auth";

const uuidSchema = z.uuid();

function fleetErrorResult(
  error: unknown,
  fallback: string,
): { message: string; fieldErrors?: FieldErrors } {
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
    if (constraint.includes("registration")) {
      const message = "A vehicle with this registration number already exists.";
      return { message, fieldErrors: { registrationNumber: message } };
    }
    if (constraint.includes("chassis")) {
      const message = "A vehicle with this chassis number already exists.";
      return { message, fieldErrors: { chassisNumber: message } };
    }
    if (constraint.includes("engine")) {
      const message = "A vehicle with this engine number already exists.";
      return { message, fieldErrors: { engineNumber: message } };
    }
    if (constraint.includes("number")) {
      const message = "A vehicle with this vehicle number already exists.";
      return { message, fieldErrors: { vehicleNumber: message } };
    }
    return { message: "A vehicle with these unique identifiers already exists." };
  }
  if (code === "23503") return { message: "Referenced record is in use or does not exist." };
  if (error instanceof Error) {
    if (error.message === "FORBIDDEN")
      return { message: "You do not have permission to change this vehicle." };
    if (error.name !== "DrizzleQueryError") {
      if (error.message === "Selected branch is invalid or inactive.") {
        return { message: error.message, fieldErrors: { branchId: error.message } };
      }
      if (error.message === "Selected model does not belong to the brand.") {
        return { message: error.message, fieldErrors: { modelId: error.message } };
      }
      if (error.message === "A price override reason is required.") {
        return { message: error.message, fieldErrors: { overrideReason: error.message } };
      }
      return { message: error.message };
    }
  }
  return { message: fallback };
}

function revalidateFleetPaths() {
  for (const locale of ["en", "ar"]) {
    revalidatePath(`/${locale}/fleet`);
    revalidatePath(`/${locale}/operations/available`);
    revalidatePath(`/${locale}/dashboard`);
  }
}

export async function createBrandAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission("fleet", "create");
  const models = formData
    .getAll("models")
    .flatMap((value) => (typeof value === "string" ? value.split("\n") : []))
    .map((value) => value.trim())
    .filter(Boolean);
  const rawName = formData.get("name");
  const input = { name: typeof rawName === "string" ? rawName.trim() : "", models };
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsed.error,
      "Enter a brand name and at least one model.",
    );
    return { ok: false, message, fieldErrors };
  }
  try {
    await createBrand(parsed.data, actor);
    revalidateFleetPaths();
    return { ok: true, message: "Vehicle brand created successfully." };
  } catch (error) {
    const cause =
      error && typeof error === "object" && "cause" in error
        ? (error.cause as { code?: string } | undefined)
        : undefined;
    if (cause?.code === "23505") {
      const message = "This brand or model already exists.";
      return { ok: false, message, fieldErrors: { name: message } };
    }
    return {
      ok: false,
      ...fleetErrorResult(error, "We could not create this brand."),
    };
  }
}
export async function createVehicleAction(input: unknown): Promise<MutationResult> {
  const actor = await requirePermission("fleet", "create");
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Check the vehicle details.");
    return { ok: false, message, fieldErrors };
  }
  try {
    const vehicle = await createVehicle(parsed.data, actor);
    revalidateFleetPaths();
    return { ok: true, message: "Vehicle created successfully.", id: vehicle.id };
  } catch (error) {
    return {
      ok: false,
      ...fleetErrorResult(error, "We could not create this vehicle."),
    };
  }
}
export async function uploadVehicleImageAction(vehicleId: string, formData: FormData) {
  const actor = await requireIdentity();
  const parsedMeta = vehicleImageUploadSchema.safeParse({
    vehicleId,
    width: formData.get("width"),
    height: formData.get("height"),
  });
  if (!parsedMeta.success) {
    const { message, fieldErrors } = zodErrorToResult(
      parsedMeta.error,
      "The vehicle image dimensions are invalid.",
    );
    return { ok: false, message, fieldErrors };
  }
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size)
    return { ok: false, message: "Select a vehicle image to upload." };
  try {
    const saved = await saveVehicleImage(
      parsedMeta.data.vehicleId,
      file,
      parsedMeta.data.width,
      parsedMeta.data.height,
      actor,
    );
    revalidateFleetPaths();
    return { ok: true, id: saved.id, message: "Vehicle image uploaded successfully." };
  } catch (error) {
    const allowedUploadErrors = new Set([
      "Vehicle not found.",
      "Use a PNG, JPEG or WebP image up to 5 MB.",
      "The photo content does not match its image format.",
    ]);
    return {
      ok: false,
      message:
        error instanceof Error && error.message === "FORBIDDEN"
          ? "You do not have permission to upload images for this vehicle."
          : error instanceof Error && allowedUploadErrors.has(error.message)
            ? error.message
            : "Could not upload vehicle image.",
    };
  }
}
export async function updateVehicleAction(id: string, input: unknown): Promise<MutationResult> {
  const actor = await requirePermission("fleet", "update");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid vehicle." };
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Check the vehicle details.");
    return { ok: false, message, fieldErrors };
  }
  try {
    await updateVehicle(id, parsed.data, actor);
    revalidateFleetPaths();
    return { ok: true, message: "Vehicle updated successfully." };
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return { ok: false, message: "You do not have permission to update this vehicle." };
    }
    return {
      ok: false,
      ...fleetErrorResult(error, "We could not update this vehicle."),
    };
  }
}
export async function deleteVehicleAction(id: string, deactivate = false) {
  const actor = await requirePermission("fleet", deactivate ? "update" : "delete");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid vehicle." };
  try {
    const result = await deleteVehicle(id, actor, deactivate);
    revalidateFleetPaths();
    return {
      ok: true,
      message: result.deactivated
        ? "Vehicle deactivated successfully."
        : "Vehicle deleted successfully.",
      deactivated: result.deactivated,
    };
  } catch (error) {
    return {
      ok: false,
      message: fleetErrorResult(error, "We could not delete this vehicle.").message,
    };
  }
}
export async function setVehicleActiveAction(id: string, active: boolean) {
  const actor = await requirePermission("fleet", "update");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid vehicle." };
  try {
    await setVehicleActive(id, active, actor);
    revalidateFleetPaths();
    return {
      ok: true,
      message: active ? "Vehicle activated successfully." : "Vehicle deactivated successfully.",
    };
  } catch (error) {
    return {
      ok: false,
      message: fleetErrorResult(error, "We could not change this vehicle status.").message,
    };
  }
}
export async function deleteBrandAction(id: string, deactivate = false) {
  const actor = await requirePermission("fleet", deactivate ? "update" : "delete");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid brand." };
  try {
    await deleteBrand(id, actor, deactivate);
    revalidateFleetPaths();
    return {
      ok: true,
      message: deactivate
        ? "Vehicle brand deactivated successfully."
        : "Vehicle brand deleted successfully.",
    };
  } catch (error) {
    return {
      ok: false,
      message: fleetErrorResult(error, "We could not delete this brand.").message,
    };
  }
}
export async function updateBrandAction(id: string, input: unknown): Promise<MutationResult> {
  const actor = await requirePermission("fleet", "update");
  if (!uuidSchema.safeParse(id).success) return { ok: false, message: "Invalid brand." };
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = zodErrorToResult(parsed.error, "Enter valid brand details.");
    return { ok: false, message, fieldErrors };
  }
  try {
    await updateBrand(id, parsed.data, actor);
    revalidateFleetPaths();
    return { ok: true, message: "Vehicle brand updated successfully." };
  } catch (error) {
    const cause =
      error && typeof error === "object" && "cause" in error
        ? (error.cause as { code?: string } | undefined)
        : undefined;
    if (cause?.code === "23505") {
      const message = "A matching brand or model already exists.";
      return { ok: false, message, fieldErrors: { name: message } };
    }
    return {
      ok: false,
      ...fleetErrorResult(error, "We could not update this brand."),
    };
  }
}
export async function getVehicleDetailsAction(id: string) {
  const actor = await requirePermission("fleet", "read");
  if (!uuidSchema.safeParse(id).success)
    throw new Error("Vehicle not found or access is restricted.");
  const [vehicle] = await db
    .select({
      id: vehicles.id,
      brandId: vehicles.brandId,
      modelId: vehicles.modelId,
      branchId: vehicles.branchId,
      number: vehicles.vehicleNumber,
      year: vehicles.year,
      cylinderCount: vehicles.cylinderCount,
      color: vehicles.color,
      fuelType: vehicles.fuelType,
      capacity: vehicles.capacity,
      gearbox: vehicles.gearbox,
      seatCount: vehicles.seatCount,
      purchaseDate: vehicles.purchaseDate,
      registration: vehicles.registrationNumber,
      chassis: vehicles.chassisNumber,
      engine: vehicles.engineNumber,
      odometer: vehicles.currentOdometerKm,
      status: vehicles.status,
      createdAt: vehicles.createdAt,
      updatedAt: vehicles.updatedAt,
      brand: vehicleBrands.name,
      model: vehicleModels.name,
      branch: branches.name,
      insuranceCompany: vehicleInsurance.company,
      insuranceUntil: vehicleInsurance.validUntil,
      insuranceNumber: vehicleInsurance.policyNumber,
      mulkiyaUntil: vehicleRegistrations.mulkiyaExpiryDate,
      issuingDetail: vehicleRegistrations.issuingDetail,
      engineInterval: vehicleServiceSettings.engineServiceIntervalKm,
      gearInterval: vehicleServiceSettings.gearOilIntervalKm,
      lastEngineServiceKm: vehicleServiceSettings.lastEngineServiceKm,
      lastGearOilChangeKm: vehicleServiceSettings.lastGearOilChangeKm,
    })
    .from(vehicles)
    .innerJoin(vehicleBrands, eq(vehicles.brandId, vehicleBrands.id))
    .innerJoin(vehicleModels, eq(vehicles.modelId, vehicleModels.id))
    .innerJoin(branches, eq(vehicles.branchId, branches.id))
    .leftJoin(vehicleInsurance, eq(vehicleInsurance.vehicleId, vehicles.id))
    .leftJoin(vehicleRegistrations, eq(vehicleRegistrations.vehicleId, vehicles.id))
    .leftJoin(vehicleServiceSettings, eq(vehicleServiceSettings.vehicleId, vehicles.id))
    .where(
      and(
        eq(vehicles.id, id),
        actor.role === "SUPER_ADMIN"
          ? undefined
          : actor.branchIds.length
            ? inArray(vehicles.branchId, actor.branchIds)
            : sql`false`,
      ),
    )
    .limit(1);
  if (!vehicle) throw new Error("Vehicle not found or access is restricted.");
  const [pricing, brandOptions, modelOptions, branchOptions, primaryImages, activeBookings] =
    await Promise.all([
      db.select().from(vehiclePricing).where(eq(vehiclePricing.vehicleId, id)),
      db
        .select({ id: vehicleBrands.id, name: vehicleBrands.name })
        .from(vehicleBrands)
        .where(eq(vehicleBrands.isActive, true))
        .orderBy(asc(vehicleBrands.name)),
      db
        .select({ id: vehicleModels.id, brandId: vehicleModels.brandId, name: vehicleModels.name })
        .from(vehicleModels)
        .where(eq(vehicleModels.isActive, true))
        .orderBy(asc(vehicleModels.name)),
      actor.role === "SUPER_ADMIN"
        ? db
            .select({ id: branches.id, name: branches.name, code: branches.code })
            .from(branches)
            .where(eq(branches.isActive, true))
        : actor.branchIds.length
          ? db
              .select({ id: branches.id, name: branches.name, code: branches.code })
              .from(branches)
              .where(and(inArray(branches.id, actor.branchIds), eq(branches.isActive, true)))
          : Promise.resolve([]),
      db
        .select({
          id: vehicleImages.id,
          contentType: vehicleImages.contentType,
          sizeBytes: vehicleImages.sizeBytes,
        })
        .from(vehicleImages)
        .where(and(eq(vehicleImages.vehicleId, id), eq(vehicleImages.isPrimary, true)))
        .limit(1),
      can(actor, "rentals", "read", vehicle.branchId)
        ? db
            .select({
              id: rentals.id,
              agreementNumber: rentals.agreementNumber,
              status: rentals.status,
              startsAt: rentals.startsAt,
              expectedReturnAt: rentals.expectedReturnAt,
              customerName: customers.name,
              customerMobile: customers.mobile,
            })
            .from(rentals)
            .innerJoin(customers, eq(customers.id, rentals.customerId))
            .where(and(eq(rentals.vehicleId, id), inArray(rentals.status, ["ACTIVE", "RESERVED"])))
            .orderBy(
              sql`case when ${rentals.status} = 'ACTIVE' then 0 else 1 end`,
              asc(rentals.startsAt),
            )
            .limit(1)
        : Promise.resolve([]),
    ]);
  const currentBooking = activeBookings[0]
    ? {
        ...activeBookings[0],
        startsAt: activeBookings[0].startsAt.toISOString(),
        expectedReturnAt: activeBookings[0].expectedReturnAt.toISOString(),
      }
    : null;
  return {
    ...vehicle,
    pricing,
    primaryImage: primaryImages[0] ?? null,
    activeBooking: currentBooking,
    formOptions: { brands: brandOptions, models: modelOptions, branches: branchOptions },
  };
}

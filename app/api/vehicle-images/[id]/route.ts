import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { vehicleImages, vehicles } from "@/db/schema";
import { can, getIdentity } from "@/lib/auth";
import { buildMediaResponse, isAllowedMediaType, isR2NotFoundError } from "@/lib/media-response";
import { getPrivateCustomerDocument } from "@/lib/r2";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getIdentity();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  if (actor.mustChangePassword) return new Response("Password change required", { status: 403 });
  if (!can(actor, "fleet", "read")) return new Response("Forbidden", { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const [image] = await db
    .select({
      objectKey: vehicleImages.objectKey,
      contentType: vehicleImages.contentType,
      branchId: vehicles.branchId,
    })
    .from(vehicleImages)
    .innerJoin(vehicles, eq(vehicles.id, vehicleImages.vehicleId))
    .where(eq(vehicleImages.id, id))
    .limit(1);
  if (!image) return new Response("Not found", { status: 404 });
  if (!can(actor, "fleet", "read", image.branchId))
    return new Response("Forbidden", { status: 403 });
  if (!isAllowedMediaType(image.contentType))
    return new Response("Unsupported media type", { status: 415 });
  try {
    const object = await getPrivateCustomerDocument(image.objectKey);
    if (!object.Body) return new Response("Not found", { status: 404 });
    return await buildMediaResponse(object.Body, image.contentType);
  } catch (error) {
    if (isR2NotFoundError(error)) return new Response("Not found", { status: 404 });
    return new Response("Vehicle image preview unavailable", { status: 502 });
  }
}

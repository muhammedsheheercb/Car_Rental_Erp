import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { rentals, vehicleDamageEvidence } from "@/db/schema";
import { can, getIdentity } from "@/lib/auth";
import { buildMediaResponse, isAllowedMediaType, isR2NotFoundError } from "@/lib/media-response";
import { getPrivateCustomerDocument } from "@/lib/r2";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getIdentity();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  if (actor.mustChangePassword) return new Response("Password change required", { status: 403 });
  if (!can(actor, "rentals", "read")) return new Response("Forbidden", { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const [evidence] = await db
    .select({
      key: vehicleDamageEvidence.objectKey,
      type: vehicleDamageEvidence.contentType,
      branchId: rentals.branchId,
    })
    .from(vehicleDamageEvidence)
    .innerJoin(rentals, eq(rentals.id, vehicleDamageEvidence.rentalId))
    .where(eq(vehicleDamageEvidence.id, id))
    .limit(1);
  if (!evidence) return new Response("Not found", { status: 404 });
  if (!can(actor, "rentals", "read", evidence.branchId))
    return new Response("Forbidden", { status: 403 });
  if (!isAllowedMediaType(evidence.type))
    return new Response("Unsupported media type", { status: 415 });
  try {
    const object = await getPrivateCustomerDocument(evidence.key);
    if (!object.Body) return new Response("Not found", { status: 404 });
    return await buildMediaResponse(object.Body, evidence.type);
  } catch (error) {
    if (isR2NotFoundError(error)) return new Response("Not found", { status: 404 });
    return new Response("Photo preview unavailable", { status: 502 });
  }
}

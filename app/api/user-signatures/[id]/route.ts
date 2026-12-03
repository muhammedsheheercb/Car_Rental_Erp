import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { userSignatures } from "@/db/schema";
import { mayAccessSignature } from "@/features/signatures/service";
import { getIdentity } from "@/lib/auth";
import { buildMediaResponse, isAllowedMediaType, isR2NotFoundError } from "@/lib/media-response";
import { getPrivateCustomerDocument } from "@/lib/r2";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getIdentity();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  if (actor.mustChangePassword) return new Response("Password change required", { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const [signature] = await db
    .select()
    .from(userSignatures)
    .where(and(eq(userSignatures.id, id), eq(userSignatures.isCurrent, true)));
  if (
    !signature ||
    signature.isCurrent === false ||
    !(await mayAccessSignature(actor, signature.userId))
  )
    return new Response("Not found", { status: 404 });
  if (!isAllowedMediaType(signature.contentType))
    return new Response("Unsupported media type", { status: 415 });
  try {
    const object = await getPrivateCustomerDocument(signature.objectKey);
    if (!object.Body) return new Response("Not found", { status: 404 });
    return await buildMediaResponse(object.Body, signature.contentType);
  } catch (error) {
    if (isR2NotFoundError(error)) return new Response("Not found", { status: 404 });
    return new Response("Signature preview unavailable", { status: 502 });
  }
}

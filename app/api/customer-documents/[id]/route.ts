import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { customerDocuments } from "@/db/schema";
import { can, getIdentity } from "@/lib/auth";
import { buildMediaResponse, isAllowedMediaType, isR2NotFoundError } from "@/lib/media-response";
import { getPrivateCustomerDocument } from "@/lib/r2";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await getIdentity();
  if (!identity) return new Response("Unauthorized", { status: 401 });
  if (identity.mustChangePassword) return new Response("Password change required", { status: 403 });
  if (!can(identity, "customers", "read")) return new Response("Forbidden", { status: 403 });
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return new Response("Document not found", { status: 404 });
  const [document] = await db
    .select()
    .from(customerDocuments)
    .where(eq(customerDocuments.id, id))
    .limit(1);
  if (!document) return new Response("Document not found", { status: 404 });
  if (!isAllowedMediaType(document.contentType))
    return new Response("Unsupported document", { status: 415 });
  try {
    const object = await getPrivateCustomerDocument(document.objectKey);
    if (!object.Body) return new Response("Document not found", { status: 404 });
    return await buildMediaResponse(object.Body, document.contentType);
  } catch (error) {
    if (isR2NotFoundError(error)) return new Response("Document not found", { status: 404 });
    return new Response("Document preview unavailable", { status: 502 });
  }
}

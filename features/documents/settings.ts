import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs, documentSettings } from "@/db/schema";
import { can, type Identity } from "@/lib/auth";
import { DEFAULT_DOCUMENT_TERMS, documentTermsSchema } from "./terms-schema";

const TERMS_KEY = "print-terms";

async function ensureDocumentSettingsTable() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "document_settings" (
      "key" text PRIMARY KEY NOT NULL,
      "terms_text" text NOT NULL,
      "updated_by" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    )
  `);
}

export async function documentTermsSettings(): Promise<{ termsText: string }> {
  try {
    const [row] = await db
      .select({ termsText: documentSettings.termsText })
      .from(documentSettings)
      .where(eq(documentSettings.key, TERMS_KEY))
      .limit(1);
    if (row?.termsText?.trim()) {
      return { termsText: row.termsText };
    }
  } catch {
    // Table may not be migrated yet; fall back cleanly to default terms.
  }
  return { termsText: DEFAULT_DOCUMENT_TERMS };
}

export async function saveDocumentTerms(raw: unknown, actor: Identity) {
  if (!["ADMIN", "SUPER_ADMIN"].includes(actor.role) || !can(actor, "settings", "update")) {
    throw new Error("You do not have permission to update document terms.");
  }
  const values = documentTermsSchema.parse(raw);
  await ensureDocumentSettingsTable();
  await db.transaction(async (tx) => {
    await tx
      .insert(documentSettings)
      .values({ key: TERMS_KEY, termsText: values.termsText, updatedBy: actor.id })
      .onConflictDoUpdate({
        target: documentSettings.key,
        set: { termsText: values.termsText, updatedBy: actor.id, updatedAt: new Date() },
      });
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: "SETTINGS_UPDATED",
      entityType: "settings",
      entityId: TERMS_KEY,
      metadata: { length: values.termsText.length },
    });
  });
}

import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs, operationalSettings } from "@/db/schema";
import { can, type Identity } from "@/lib/auth";
import { DEFAULT_FLEET_ALERTS } from "./calculations";
import { fleetAlertsSchema } from "./schemas";
export async function fleetAlertSettings() {
  const [row] = await db
    .select()
    .from(operationalSettings)
    .where(eq(operationalSettings.key, "fleet-alerts"));
  return row ?? DEFAULT_FLEET_ALERTS;
}
export async function saveFleetAlerts(raw: unknown, actor: Identity) {
  if (!["ADMIN", "SUPER_ADMIN"].includes(actor.role) || !can(actor, "settings", "update"))
    throw new Error("Administrator settings permission is required.");
  const values = fleetAlertsSchema.parse(raw);
  await db.transaction(async (tx) => {
    await tx
      .insert(operationalSettings)
      .values({ key: "fleet-alerts", ...values, updatedBy: actor.id })
      .onConflictDoUpdate({
        target: operationalSettings.key,
        set: { ...values, updatedBy: actor.id, updatedAt: new Date() },
      });
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      event: "SETTINGS_UPDATED",
      entityType: "settings",
      entityId: "fleet-alerts",
      metadata: values,
    });
  });
}

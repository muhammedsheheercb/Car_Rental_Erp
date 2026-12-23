-- Allow authorized admin/super-admin vehicle price overrides where list_rent_baisa < minimum_rent_baisa.
-- Service-layer validation enforces fleet:override_price permission and override_reason auditing.

ALTER TABLE "vehicle_pricing" DROP CONSTRAINT IF EXISTS "vehicle_pricing_amounts_check";
--> statement-breakpoint
ALTER TABLE "vehicle_pricing" ADD CONSTRAINT "vehicle_pricing_amounts_check"
  CHECK (list_rent_baisa >= 0 AND minimum_rent_baisa >= 0 AND included_km >= 0 AND excess_km_charge_baisa >= 0 AND late_fee_baisa >= 0);

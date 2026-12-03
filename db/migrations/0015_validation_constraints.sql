-- Additive validation CHECK constraints and partial unique indexes (Phase 4)
-- Non-destructive and idempotent: only creates constraints/indexes that do not yet exist.

CREATE UNIQUE INDEX IF NOT EXISTS "user_roles_one_per_user" ON "user_roles" ("user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "customer_blacklist_one_active" ON "customer_blacklist" ("customer_id") WHERE is_active;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "rentals_one_active_vehicle" ON "rentals" ("vehicle_id") WHERE status = 'ACTIVE';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "vehicle_transfers_one_open_vehicle" ON "vehicle_transfers" ("vehicle_id") WHERE received_at IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "vehicle_services_one_in_progress" ON "vehicle_services" ("vehicle_id") WHERE status = 'IN_PROGRESS';
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_permissions_allowlist_check') THEN
    ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_allowlist_check"
      CHECK (
        module IN ('dashboard','branches','users','fleet','customers','bookings','rentals','finance','reports','settings')
        AND action IN ('create','read','update','delete','print','export','approve','override_price')
      );
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sessions_expires_after_created_check') THEN
    ALTER TABLE "sessions" ADD CONSTRAINT "sessions_expires_after_created_check"
      CHECK (expires_at > created_at);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicles_domain_check') THEN
    ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_domain_check"
      CHECK (year >= 1980 AND cylinder_count BETWEEN 1 AND 16 AND seat_count BETWEEN 1 AND 80 AND current_odometer_km >= 0);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicle_service_settings_nonneg_check') THEN
    ALTER TABLE "vehicle_service_settings" ADD CONSTRAINT "vehicle_service_settings_nonneg_check"
      CHECK (last_engine_service_km >= 0 AND last_gear_oil_change_km >= 0 AND engine_service_interval_km > 0 AND gear_oil_interval_km > 0);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicle_pricing_amounts_check') THEN
    ALTER TABLE "vehicle_pricing" ADD CONSTRAINT "vehicle_pricing_amounts_check"
      CHECK (list_rent_baisa >= 0 AND minimum_rent_baisa >= 0 AND minimum_rent_baisa <= list_rent_baisa AND included_km >= 0 AND excess_km_charge_baisa >= 0 AND late_fee_baisa >= 0);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicle_odometer_history_nonneg_check') THEN
    ALTER TABLE "vehicle_odometer_history" ADD CONSTRAINT "vehicle_odometer_history_nonneg_check"
      CHECK (odometer_km >= 0);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_documents_media_check') THEN
    ALTER TABLE "customer_documents" ADD CONSTRAINT "customer_documents_media_check"
      CHECK (content_type IN ('image/png','image/jpeg','image/webp') AND size_bytes BETWEEN 1 AND 5242880 AND width BETWEEN 1 AND 16384 AND height BETWEEN 1 AND 16384);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_blacklist_dates_check') THEN
    ALTER TABLE "customer_blacklist" ADD CONSTRAINT "customer_blacklist_dates_check"
      CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at >= starts_at);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rentals_domain_check') THEN
    ALTER TABLE "rentals" ADD CONSTRAINT "rentals_domain_check"
      CHECK (
        rent_duration >= 1
        AND free_km >= 0
        AND included_km >= 0
        AND excess_km_charge_baisa >= 0
        AND late_fee_baisa >= 0
        AND subtotal_baisa >= 0
        AND tax_baisa >= 0
        AND total_baisa >= 0
        AND (pickup_odometer_km IS NULL OR pickup_odometer_km >= 0)
        AND (return_odometer_km IS NULL OR return_odometer_km >= 0)
        AND (pickup_odometer_km IS NULL OR return_odometer_km IS NULL OR return_odometer_km >= pickup_odometer_km)
      );
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicle_transfers_received_check') THEN
    ALTER TABLE "vehicle_transfers" ADD CONSTRAINT "vehicle_transfers_received_check"
      CHECK (received_at IS NULL OR received_at >= transferred_at);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicle_services_odometer_check') THEN
    ALTER TABLE "vehicle_services" ADD CONSTRAINT "vehicle_services_odometer_check"
      CHECK (
        (km_reading IS NULL OR km_reading >= 0)
        AND (service_odometer_km IS NULL OR service_odometer_km >= 0)
        AND (due_odometer_km IS NULL OR due_odometer_km >= 0)
      );
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rental_vehicle_swaps_odometer_check') THEN
    ALTER TABLE "rental_vehicle_swaps" ADD CONSTRAINT "rental_vehicle_swaps_odometer_check"
      CHECK (starting_km >= 0 AND new_starting_km >= 0);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_discount_bounds_check') THEN
    ALTER TABLE "invoices" ADD CONSTRAINT "invoices_discount_bounds_check"
      CHECK (discount_baisa <= subtotal_baisa + washing_baisa + petrol_baisa);
  END IF;
END $$;

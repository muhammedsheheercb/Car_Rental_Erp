-- Prevent overlapping RESERVED or ACTIVE bookings for the same vehicle at the PostgreSQL level.
-- Uses btree_gist + half-open tstzrange '[)' so back-to-back adjacent reservations are allowed
-- while any overlapping interval raises SQLSTATE 23P01 (exclusion_violation).

CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rentals_no_vehicle_overlap') THEN
    ALTER TABLE "rentals" ADD CONSTRAINT "rentals_no_vehicle_overlap"
      EXCLUDE USING gist (
        "vehicle_id" WITH =,
        tstzrange("starts_at", "expected_return_at", '[)') WITH &&
      )
      WHERE ("status" IN ('RESERVED', 'ACTIVE'));
  END IF;
END $$;

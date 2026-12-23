CREATE TABLE IF NOT EXISTS "document_settings" (
  "key" text PRIMARY KEY NOT NULL,
  "terms_text" text NOT NULL,
  "updated_by" uuid REFERENCES "users"("id") ON DELETE RESTRICT,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

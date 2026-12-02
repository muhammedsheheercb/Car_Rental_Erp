import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.url().refine((value) => /^postgres(?:ql)?:\/\//i.test(value), {
      message: "DATABASE_URL must be a PostgreSQL connection URL.",
    }),
    SESSION_SECRET: z.string().min(32),
    INITIAL_SUPER_ADMIN_USERNAME: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9._-]{3,64}$/)
      .optional(),
    INITIAL_SUPER_ADMIN_PASSWORD: z.string().min(12).max(128).optional(),
    R2_ACCOUNT_ID: z.string().min(1).optional(),
    R2_ACCESS_KEY_ID: z.string().min(1).optional(),
    R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    R2_BUCKET: z.string().min(1).optional(),
  },
  client: {},
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    SESSION_SECRET: process.env.SESSION_SECRET,
    INITIAL_SUPER_ADMIN_USERNAME: process.env.INITIAL_SUPER_ADMIN_USERNAME,
    INITIAL_SUPER_ADMIN_PASSWORD: process.env.INITIAL_SUPER_ADMIN_PASSWORD,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: process.env.R2_BUCKET,
  },
  emptyStringAsUndefined: true,
});

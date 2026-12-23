import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

const isCloudflareWorkers =
  typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !== "undefined" ||
  (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers");

function sanitizeConnectionUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("channel_binding");
    return parsed.toString();
  } catch {
    return url;
  }
}

type AppDb = ReturnType<typeof drizzlePostgres<typeof schema>>;

function createNodeDb(): AppDb {
  const globalForDb = globalThis as unknown as { sql?: postgres.Sql };
  const sql =
    globalForDb.sql ??
    postgres(env.DATABASE_URL, {
      prepare: false,
      max: 10,
      idle_timeout: 20,
      max_lifetime: 300,
      connect_timeout: 30,
      keep_alive: 30,
    });
  if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;
  return drizzlePostgres(sql, { schema });
}

function createWorkersDbProxy(): AppDb {
  neonConfig.poolQueryViaFetch = true;
  const connectionString = sanitizeConnectionUrl(env.DATABASE_URL);
  const makeInstance = () => {
    const pool = new Pool({ connectionString, max: 1 });
    return drizzleNeon(pool, { schema });
  };
  return new Proxy({} as AppDb, {
    get(_target, prop, receiver) {
      const instance = makeInstance() as unknown as Record<PropertyKey, unknown>;
      const value = Reflect.get(instance, prop, receiver);
      return typeof value === "function" ? value.bind(instance) : value;
    },
  });
}

export const db: AppDb = isCloudflareWorkers ? createWorkersDbProxy() : createNodeDb();

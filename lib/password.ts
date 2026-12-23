import { randomBytes, timingSafeEqual } from "node:crypto";
import { argon2idAsync } from "@noble/hashes/argon2.js";

export type Argon2Options = {
  memoryCost?: number;
  timeCost?: number;
  parallelism?: number;
  outputLen?: number;
};

const DEFAULT_MEMORY = 19456;
const DEFAULT_TIME = 2;
const DEFAULT_PARALLELISM = 1;
const DEFAULT_OUTPUT_LEN = 32;
const SALT_LEN = 16;

function toBase64NoPad(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64").replace(/=+$/, "");
}

function fromBase64NoPad(value: string): Uint8Array {
  const padded = value.padEnd(value.length + ((4 - (value.length % 4)) % 4), "=");
  return new Uint8Array(Buffer.from(padded, "base64"));
}

export async function hashPassword(password: string, opts: Argon2Options = {}): Promise<string> {
  const m = opts.memoryCost ?? DEFAULT_MEMORY;
  const t = opts.timeCost ?? DEFAULT_TIME;
  const p = opts.parallelism ?? DEFAULT_PARALLELISM;
  const dkLen = opts.outputLen ?? DEFAULT_OUTPUT_LEN;
  const salt = new Uint8Array(randomBytes(SALT_LEN));
  const derived = await argon2idAsync(password, salt, { m, t, p, dkLen });
  return `$argon2id$v=19$m=${m},t=${t},p=${p}$${toBase64NoPad(salt)}$${toBase64NoPad(derived)}`;
}

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  try {
    const parts = storedHash.split("$");
    // Expected: ["", "argon2id", "v=19", "m=...,t=...,p=...", "<salt>", "<hash>"]
    if (parts.length !== 6 || parts[1] !== "argon2id") return false;
    const paramMap = new Map(
      parts[3].split(",").map((kv) => {
        const [k, v] = kv.split("=");
        return [k, Number(v)] as const;
      }),
    );
    const m = paramMap.get("m");
    const t = paramMap.get("t");
    const p = paramMap.get("p");
    if (!m || !t || !p || !Number.isInteger(m) || !Number.isInteger(t) || !Number.isInteger(p)) {
      return false;
    }
    const salt = fromBase64NoPad(parts[4]);
    const expected = fromBase64NoPad(parts[5]);
    if (!salt.length || !expected.length) return false;
    const derived = await argon2idAsync(password, salt, { m, t, p, dkLen: expected.length });
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

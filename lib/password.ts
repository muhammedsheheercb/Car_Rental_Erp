import { randomBytes, timingSafeEqual } from "node:crypto";
import { argon2idAsync } from "@noble/hashes/argon2.js";

export type Argon2Options = {
  memoryCost?: number;
  timeCost?: number;
  parallelism?: number;
  outputLen?: number;
};

const PBKDF2_ITERATIONS = 100_000;
const DERIVED_KEY_LEN = 32;
const SALT_LEN = 16;

function toBase64NoPad(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64").replace(/=+$/, "");
}

function fromBase64NoPad(value: string): Uint8Array {
  const padded = value.padEnd(value.length + ((4 - (value.length % 4)) % 4), "=");
  return new Uint8Array(Buffer.from(padded, "base64"));
}

async function derivePbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number,
  keyLen: number,
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt as BufferSource,
      iterations,
    },
    keyMaterial,
    keyLen * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string, _opts: Argon2Options = {}): Promise<string> {
  const salt = new Uint8Array(randomBytes(SALT_LEN));
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS, DERIVED_KEY_LEN);
  return `$pbkdf2-sha256$i=${PBKDF2_ITERATIONS}$${toBase64NoPad(salt)}$${toBase64NoPad(derived)}`;
}

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  try {
    const parts = storedHash.split("$");
    if (parts[1] === "pbkdf2-sha256" && parts.length === 5) {
      const iterMatch = /^i=(\d+)$/.exec(parts[2]);
      if (!iterMatch) return false;
      const iterations = Number(iterMatch[1]);
      if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) {
        return false;
      }
      const salt = fromBase64NoPad(parts[3]);
      const expected = fromBase64NoPad(parts[4]);
      if (!salt.length || !expected.length) return false;
      const derived = await derivePbkdf2(password, salt, iterations, expected.length);
      if (derived.length !== expected.length) return false;
      return timingSafeEqual(derived, expected);
    }

    // Legacy Argon2id verification for existing database hashes
    if (parts[1] === "argon2id" && parts.length === 6) {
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
    }

    return false;
  } catch {
    return false;
  }
}

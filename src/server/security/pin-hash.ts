// Hash of the unlock PIN (doc 01 §11.3). Six digits are only 10^6
// combinations, so scrypt alone would fall in hours if the database leaked:
// its input is an HMAC under a pepper derived from BETTER_AUTH_SECRET, which
// never sits in the database, and it binds the hash to the user id (a hash
// copied to another row never matches). Stored as text:
//   v1$<keyId>$<N>$<r>$<p>$<salt>$<hash>   (base64url)
// `keyId` names the pepper: after BETTER_AUTH_SECRET changes, or with an
// unknown format, the hash is "stale" and the PIN counts as missing.
//
// No `server-only` and no env.ts: scripts/demo.ts (tsx) imports it, so the
// caller passes the secret (src/server/domain/session-pin.ts reads it).
import {
  createHmac,
  hkdfSync,
  randomBytes,
  type ScryptOptions,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

const VERSION = "v1";
const PARAMS = { N: 2 ** 15, r: 8, p: 1 } as const;
const KEY_LENGTH = 32;
const SALT_BYTES = 16;
// 128 · N · r = 32 MiB, exactly Node's default ceiling: give it room.
const MAX_MEMORY = 64 * 1024 * 1024;
/** Accepted when reading, so the parameters can go up later. */
const MAX_N = 2 ** 20;

function scryptAsync(
  input: Buffer,
  salt: Buffer,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(input, salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

function pepperKey(secret: string): Buffer {
  return Buffer.from(
    hkdfSync("sha256", secret, "meu-finan", "pin-pepper:v1", 32),
  );
}

function keyIdOf(pepper: Buffer): string {
  return createHmac("sha256", pepper)
    .update("key-id")
    .digest("hex")
    .slice(0, 8);
}

function peppered(pepper: Buffer, userId: string, pin: string): Buffer {
  return createHmac("sha256", pepper).update(`${userId}:${pin}`).digest();
}

/** The text to store for `pin` of `userId`. Never contains the PIN. */
export async function hashPin(
  userId: string,
  pin: string,
  secret: string,
): Promise<string> {
  const pepper = pepperKey(secret);
  const salt = randomBytes(SALT_BYTES);
  const hash = await scryptAsync(peppered(pepper, userId, pin), salt, {
    ...PARAMS,
    maxmem: MAX_MEMORY,
  });
  return [
    VERSION,
    keyIdOf(pepper),
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString("base64url"),
    hash.toString("base64url"),
  ].join("$");
}

type Parsed = {
  keyId: string;
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
};

function parse(stored: string): Parsed | null {
  const parts = stored.split("$");
  if (parts.length !== 7 || parts[0] !== VERSION) return null;
  const [, keyId = "", n, r, p, salt = "", hash = ""] = parts;
  const N = Number(n);
  const R = Number(r);
  const P = Number(p);
  const valid =
    /^[0-9a-f]{8}$/.test(keyId) &&
    Number.isInteger(N) &&
    N >= 2 &&
    N <= MAX_N &&
    (N & (N - 1)) === 0 &&
    Number.isInteger(R) &&
    R >= 1 &&
    R <= 32 &&
    Number.isInteger(P) &&
    P >= 1 &&
    P <= 16;
  if (!valid) return null;
  const saltBytes = Buffer.from(salt, "base64url");
  const hashBytes = Buffer.from(hash, "base64url");
  if (saltBytes.length < 8 || hashBytes.length !== KEY_LENGTH) return null;
  return { keyId, N, r: R, p: P, salt: saltBytes, hash: hashBytes };
}

/**
 * Whether `stored` is a hash this deployment can check (known format, same
 * pepper). Cheap: no scrypt.
 */
export function isCurrentPinHash(stored: string, secret: string): boolean {
  const parsed = parse(stored);
  return parsed !== null && parsed.keyId === keyIdOf(pepperKey(secret));
}

/**
 * Checks `pin` against `stored`: "stale" when the hash cannot be checked
 * here (another secret, unknown format), which callers treat as no PIN.
 */
export async function verifyPin(
  userId: string,
  pin: string,
  stored: string,
  secret: string,
): Promise<"match" | "mismatch" | "stale"> {
  const parsed = parse(stored);
  const pepper = pepperKey(secret);
  if (!parsed || parsed.keyId !== keyIdOf(pepper)) return "stale";
  const { N, r, p, salt, hash } = parsed;
  const candidate = await scryptAsync(peppered(pepper, userId, pin), salt, {
    N,
    r,
    p,
    maxmem: Math.max(MAX_MEMORY, 256 * N * r),
  });
  return timingSafeEqual(candidate, hash) ? "match" : "mismatch";
}

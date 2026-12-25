import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

function appSecret(): string {
  // APP_SECRET should be set explicitly; the fallback keeps values bound to this deployment.
  return process.env.APP_SECRET || sha256(`portolan:${process.env.DATABASE_URL ?? ""}`);
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, saltHex, keyHex] = stored.split("$");
  if (!saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  return timingSafeEqual(key, Buffer.from(keyHex, "hex"));
}

export const sign = (value: string) => createHmac("sha256", appSecret()).update(value).digest("base64url");

export function encrypt(plain: string): string {
  const key = createHash("sha256").update(`enc:${appSecret()}`).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url")).join(".");
}

export function decrypt(value: string): string {
  const key = createHash("sha256").update(`enc:${appSecret()}`).digest();
  const [iv, tag, body] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}

/* ── References ── */

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function randomCode(length: number): string {
  return Array.from(randomBytes(length), (byte) => ALPHABET[byte % 32]).join("");
}
/** 50 bits of randomness: not sequential and not guessable. */
export const newTrackingNumber = () => `PTL${randomCode(10)}`;
export const newReference = (prefix: string) => `${prefix}-${randomCode(8)}`;
export const TRACKING_PATTERN = /^PTL[0-9A-Z]{10}$/;
export const normaliseTracking = (value: string) => value.toUpperCase().replace(/[^0-9A-Z]/g, "");

/* ── TOTP (RFC 6238) ── */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const newTotpSecret = () => Array.from(randomBytes(32), (byte) => BASE32[byte % 32]).join("");

function base32Decode(value: string): Buffer {
  let bits = "";
  for (const char of value) bits += BASE32.indexOf(char).toString(2).padStart(5, "0");
  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => parseInt(byte, 2)));
}

export function totp(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0xf;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export function verifyTotp(secret: string, code: string): boolean {
  const step = Math.floor(Date.now() / 30_000);
  return [-1, 0, 1].some((drift) => safeEqual(totp(secret, step + drift), code.trim()));
}

"use client";

/**
 * Where the instant wallet's private key lives.
 *
 * Signing: a WebCrypto Ed25519 key created with `extractable: false`, kept in
 * IndexedDB. The browser signs with it but never hands the raw key out, so
 * trading stays one tap and nothing on the page can lift the key from it.
 *
 * Backup (so the key can be copied into Phantom): a second copy of the secret,
 * encrypted with AES-GCM under a key stretched from the user's PIN
 * (PBKDF2-SHA256, 600k rounds). Copying the key always asks for the PIN, and
 * repeated wrong PINs lock copying for a while. Until a PIN is set, the backup
 * is encrypted with a non-extractable key held by the browser, and the wallet
 * menu asks the user to set one.
 *
 * Browsers without WebCrypto Ed25519 sign with an in-memory keypair decrypted
 * from the browser-held copy; the PIN still guards copying.
 *
 * Wallets made before this existed (plain base58 in localStorage) are moved in
 * on first load, keep their address, and the plain copy is deleted.
 */
import { Keypair, PublicKey, type VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";

const DB = "hunch-vault";
const STORE = "keys";
const ID = "instant-wallet";
const LEGACY_KEY = "hunch:burner:v1";
const ITERATIONS = 600_000;
export const PIN_MIN = 6;
export const PIN_MAX = 12;
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60_000;

/** Encrypted with a non-extractable AES key the browser holds. */
interface DeviceBox {
  aes: CryptoKey;
  iv: Uint8Array;
  ct: ArrayBuffer;
}
/** Encrypted with a key stretched from the user's PIN. */
interface PinBox {
  salt: Uint8Array;
  iv: Uint8Array;
  ct: ArrayBuffer;
  iterations: number;
}
interface VaultRecord {
  mode: "locked" | "encrypted";
  pub: Uint8Array;
  /** Non-extractable signing key (mode "locked"). */
  key?: CryptoKey;
  /** Browser-held copy: the backup before a PIN is set, and the signing source in mode "encrypted". */
  device?: DeviceBox;
  pin?: PinBox;
  fails?: number;
  lockedUntil?: number;
}

export type Backup = "none" | "device" | "pin";

export interface VaultSigner {
  publicKey: PublicKey;
  /** "locked": non-extractable WebCrypto key. "encrypted": fallback for older browsers. */
  mode: "locked" | "encrypted";
  /** Add this wallet's signature to the transaction. */
  signTx(tx: VersionedTransaction): Promise<void>;
}

export class VaultError extends Error {
  constructor(
    message: string,
    readonly code: "wrong-pin" | "locked" | "no-backup" | "no-wallet" | "bad-pin",
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// IndexedDB

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const read = () => idb<VaultRecord | undefined>("readonly", (s) => s.get(ID));
const write = (r: VaultRecord) => idb<IDBValidKey>("readwrite", (s) => s.put(r, ID));

// ---------------------------------------------------------------------------
// Crypto helpers

const buf = (u: Uint8Array) => u.slice().buffer as ArrayBuffer;

let ed25519: Promise<boolean> | null = null;
/** Does this browser's WebCrypto do Ed25519? */
function hasEd25519(): Promise<boolean> {
  ed25519 ??= crypto.subtle
    .generateKey({ name: "Ed25519" }, false, ["sign", "verify"])
    .then(() => true)
    .catch(() => false);
  return ed25519;
}

/** PKCS#8 wrapper for a raw 32-byte Ed25519 seed (RFC 8410). */
function pkcs8(seed: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(48);
  out.set([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);
  out.set(seed, 16);
  return out.buffer;
}

/** A non-extractable signing key for this 64-byte Solana secret, checked against its address. */
async function signingKey(secret: Uint8Array): Promise<CryptoKey> {
  const seed = secret.slice(0, 32);
  const key = await crypto.subtle.importKey("pkcs8", pkcs8(seed), { name: "Ed25519" }, false, ["sign"]);
  seed.fill(0);
  const probe = crypto.getRandomValues(new Uint8Array(32));
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, key, probe);
  const pk = await crypto.subtle.importKey("raw", buf(secret.slice(32, 64)), { name: "Ed25519" }, true, ["verify"]);
  if (!(await crypto.subtle.verify({ name: "Ed25519" }, pk, sig, probe))) throw new Error("key check failed");
  return key;
}

async function deviceSeal(secret: Uint8Array): Promise<DeviceBox> {
  const aes = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { aes, iv, ct: await crypto.subtle.encrypt({ name: "AES-GCM", iv: buf(iv) }, aes, buf(secret)) };
}

async function deviceOpen(b: DeviceBox): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf(b.iv) }, b.aes, b.ct));
}

async function pinKey(pin: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: buf(salt), iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function pinSeal(secret: Uint8Array, pin: string): Promise<PinBox> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await pinKey(pin, salt, ITERATIONS);
  return { salt, iv, iterations: ITERATIONS, ct: await crypto.subtle.encrypt({ name: "AES-GCM", iv: buf(iv) }, key, buf(secret)) };
}

async function pinOpen(b: PinBox, pin: string): Promise<Uint8Array | null> {
  try {
    const key = await pinKey(pin, b.salt, b.iterations);
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf(b.iv) }, key, b.ct));
  } catch {
    return null; // AES-GCM authentication fails on a wrong PIN
  }
}

/** Build and save the record for a 64-byte Solana secret, then wipe the bytes. */
async function store(secret: Uint8Array): Promise<VaultRecord> {
  const pub = secret.slice(32, 64);
  const device = await deviceSeal(secret);
  const r: VaultRecord = (await hasEd25519()) ? { mode: "locked", pub, key: await signingKey(secret), device } : { mode: "encrypted", pub, device };
  secret.fill(0);
  await write(r);
  return r;
}

async function toSigner(r: VaultRecord): Promise<VaultSigner> {
  const publicKey = new PublicKey(r.pub);
  if (r.mode === "locked" && r.key) {
    const key = r.key;
    return {
      publicKey,
      mode: "locked",
      signTx: async (tx) => {
        const sig = await crypto.subtle.sign({ name: "Ed25519" }, key, buf(tx.message.serialize()));
        tx.addSignature(publicKey, new Uint8Array(sig));
      },
    };
  }
  if (!r.device) throw new Error("wallet can't sign");
  const secret = await deviceOpen(r.device);
  const kp = Keypair.fromSecretKey(secret);
  secret.fill(0);
  return { publicKey, mode: "encrypted", signTx: async (tx) => tx.sign([kp]) };
}

/** Move a pre-vault wallet out of localStorage, keeping its address. */
async function migrate(): Promise<VaultRecord | null> {
  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw) return null;
  try {
    const r = await store(bs58.decode(raw));
    localStorage.removeItem(LEGACY_KEY);
    return r;
  } catch {
    return null; // leave it in place rather than lose someone's wallet
  }
}

// ---------------------------------------------------------------------------
// Public API

/** The saved instant wallet, if this browser has one. */
export async function loadSigner(): Promise<VaultSigner | null> {
  try {
    const r = (await read()) ?? (await migrate());
    return r ? await toSigner(r) : null;
  } catch {
    return null;
  }
}

/** Make a new instant wallet. Its plain secret only exists for the moment it takes to lock it away. */
export async function createSigner(): Promise<VaultSigner> {
  return toSigner(await store(Keypair.generate().secretKey));
}

/** How the copyable backup is protected. */
export async function backupStatus(): Promise<{ backup: Backup; lockedUntil: number | null }> {
  const r = await read();
  const lockedUntil = r?.lockedUntil && r.lockedUntil > Date.now() ? r.lockedUntil : null;
  return { backup: r?.pin ? "pin" : r?.device ? "device" : "none", lockedUntil };
}

export function pinProblem(pin: string): string | null {
  if (!/^\d+$/.test(pin)) return "Use digits only.";
  if (pin.length < PIN_MIN) return `Use at least ${PIN_MIN} digits.`;
  if (pin.length > PIN_MAX) return `Use at most ${PIN_MAX} digits.`;
  if (/^(\d)\1+$/.test(pin) || "01234567890123".includes(pin) || "98765432109876".includes(pin)) return "Too easy to guess. Avoid repeats and runs.";
  return null;
}

/** Count a failed PIN; lock copying after too many in a row. */
async function fail(r: VaultRecord): Promise<never> {
  const fails = (r.fails ?? 0) + 1;
  const lock = fails >= MAX_FAILS;
  await write({ ...r, fails: lock ? 0 : fails, lockedUntil: lock ? Date.now() + LOCK_MS : r.lockedUntil });
  if (lock) throw new VaultError("Too many wrong PINs. Copying is locked for 5 minutes.", "locked");
  throw new VaultError(`Wrong PIN. ${MAX_FAILS - fails} ${MAX_FAILS - fails === 1 ? "try" : "tries"} left.`, "wrong-pin");
}

function checkLock(r: VaultRecord) {
  if (r.lockedUntil && r.lockedUntil > Date.now()) {
    const mins = Math.ceil((r.lockedUntil - Date.now()) / 60_000);
    throw new VaultError(`Too many wrong PINs. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`, "locked");
  }
}

/**
 * Set the PIN (first time) or change it (pass the current one). After this the
 * only copyable form of the key is the PIN-encrypted one.
 */
export async function setPin(pin: string, currentPin?: string): Promise<void> {
  const problem = pinProblem(pin);
  if (problem) throw new VaultError(problem, "bad-pin");
  const r = await read();
  if (!r) throw new VaultError("No instant wallet in this browser.", "no-wallet");
  let secret: Uint8Array | null;
  if (r.pin) {
    checkLock(r);
    secret = await pinOpen(r.pin, currentPin ?? "");
    if (!secret) return fail(r);
  } else if (r.device) {
    secret = await deviceOpen(r.device);
  } else {
    throw new VaultError("This wallet was created before backups existed, so its key can't be copied.", "no-backup");
  }
  const next: VaultRecord = { ...r, pin: await pinSeal(secret, pin), fails: 0, lockedUntil: undefined };
  // A locked wallet signs with its WebCrypto key, so the browser-held copy can go.
  if (r.mode === "locked") delete next.device;
  secret.fill(0);
  await write(next);
}

/** The private key in base58 (Phantom's import format). Always needs the PIN. */
export async function revealSecret(pin: string): Promise<string> {
  const r = await read();
  if (!r) throw new VaultError("No instant wallet in this browser.", "no-wallet");
  if (!r.pin) throw new VaultError("Set a PIN first.", "no-backup");
  checkLock(r);
  const secret = await pinOpen(r.pin, pin);
  if (!secret) return fail(r);
  if (r.fails) await write({ ...r, fails: 0 });
  const out = bs58.encode(secret);
  secret.fill(0);
  return out;
}

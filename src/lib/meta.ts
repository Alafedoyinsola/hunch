import { decodeAuto, encodeAuto, type AutoRule, type AutoWire } from "./auto";
import { MEMO_PREFIX } from "./config";

/**
 * Market metadata lives on-chain, in a Memo instruction of the transaction
 * that creates the market. No database: anyone can rebuild a Hunch market's
 * question, rules and source from the chain alone.
 *
 *   memo = "hunch:v1:" + JSON({ q, r, s?, c, a? })   (a = auto-resolve price rule)
 */
export const CATEGORIES = ["Crypto", "Tech", "Culture", "Sports", "Politics", "Science", "Internet", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface HunchMeta {
  /** Full question (the on-chain name is capped at 64 bytes). */
  question: string;
  /** How the creator will resolve it. */
  rules: string;
  /** Where the answer will come from. */
  source?: string;
  category: Category;
  /** Price rule Hunch's resolver settles by itself at close. */
  auto?: AutoRule;
}

export const LIMITS = {
  question: 140,
  rules: 280,
  source: 120,
  /** On-chain market name, bytes. */
  name: 64,
  /**
   * memo bytes + name bytes must stay under this so the create transaction
   * (init + seed deposit + memo) fits Solana's 1,232-byte packet. Measured:
   * the transaction without memo is ~746 bytes with a 13-byte name, plus 33
   * for the registry tag.
   */
  memoPlusName: 436,
} as const;

interface Wire {
  /** Omitted when the full question fits in the on-chain name. */
  q?: string;
  r: string;
  s?: string;
  c: string;
  a?: AutoWire;
}

export function encodeMeta(meta: HunchMeta, name?: string): string {
  const wire: Wire = { r: meta.rules, c: meta.category };
  if (meta.question !== name) wire.q = meta.question;
  if (meta.source) wire.s = meta.source;
  if (meta.auto) wire.a = encodeAuto(meta.auto);
  return MEMO_PREFIX + JSON.stringify(wire);
}

export function decodeMeta(memo: string, name: string): HunchMeta | null {
  // Memo program logs can wrap the text as `[len] text`; find the prefix anywhere.
  const at = memo.indexOf(MEMO_PREFIX);
  if (at < 0) return null;
  try {
    const w = JSON.parse(memo.slice(at + MEMO_PREFIX.length)) as Partial<Wire>;
    if (typeof w.r !== "string") return null;
    const question = typeof w.q === "string" && w.q.trim() ? w.q : name;
    const category = (CATEGORIES as readonly string[]).includes(w.c ?? "") ? (w.c as Category) : "Other";
    return {
      question: question.slice(0, LIMITS.question),
      rules: w.r.slice(0, LIMITS.rules),
      source: typeof w.s === "string" && isSafeUrl(w.s) ? w.s.slice(0, LIMITS.source) : undefined,
      category,
      auto: decodeAuto(w.a),
    };
  } catch {
    return null;
  }
}

/** Only http(s) links are rendered as links. */
export function isSafeUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** Truncate to a UTF-8 byte budget without splitting a character. */
export function truncateBytes(s: string, maxBytes: number): string {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= maxBytes) return s;
  let out = "";
  for (const ch of s) {
    if (enc.encode(out + ch + "…").length > maxBytes) break;
    out += ch;
  }
  return out.trimEnd() + "…";
}

export interface ValidatedCreate {
  meta: HunchMeta;
  name: string;
}

/** Validate user input for a new market. Throws a readable Error. */
export function validateCreate(input: {
  question?: unknown;
  rules?: unknown;
  source?: unknown;
  category?: unknown;
  auto?: AutoRule;
}): ValidatedCreate {
  const question = typeof input.question === "string" ? input.question.trim().replace(/\s+/g, " ") : "";
  const rules = typeof input.rules === "string" ? input.rules.trim() : "";
  const source = typeof input.source === "string" ? input.source.trim() : "";
  const category = (CATEGORIES as readonly string[]).includes(String(input.category)) ? (input.category as Category) : "Other";
  if (question.length < 8) throw new Error("Ask a question of at least 8 characters.");
  if (question.length > LIMITS.question) throw new Error(`Keep the question under ${LIMITS.question} characters.`);
  if (rules.length > LIMITS.rules) throw new Error(`Keep the rules under ${LIMITS.rules} characters.`);
  if (source && !isSafeUrl(source)) throw new Error("The source must be an http(s) link.");
  if (source.length > LIMITS.source) throw new Error(`Keep the source link under ${LIMITS.source} characters.`);
  const meta: HunchMeta = {
    question,
    rules: rules || "Resolves YES if the question's statement is true at close, per the creator's reading of public sources.",
    source: source || undefined,
    category,
    auto: input.auto,
  };
  const name = truncateBytes(question, LIMITS.name);
  const used = byteLength(encodeMeta(meta, name)) + byteLength(name);
  if (used > LIMITS.memoPlusName) {
    throw new Error(`That's ${used - LIMITS.memoPlusName} bytes too long to store on-chain. Shorten the rules or the source link.`);
  }
  return { meta, name };
}

export function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

/** Bytes left for the rules + source, for the live counter in the create form. */
export function bytesLeft(input: { question: string; rules: string; source: string; category: Category }): number {
  const question = input.question.trim().replace(/\s+/g, " ");
  const name = truncateBytes(question, LIMITS.name);
  const meta: HunchMeta = { question, rules: input.rules.trim(), source: input.source.trim() || undefined, category: input.category };
  return LIMITS.memoPlusName - byteLength(encodeMeta(meta, name)) - byteLength(name);
}

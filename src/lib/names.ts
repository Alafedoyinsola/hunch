/**
 * Usernames. A name is claimed by a memo the wallet itself signs
 * ("hunch:n:v1:alice"), tagged with the NAMES address so the whole list can be
 * rebuilt from chain. First claim wins: a name already held by another wallet
 * can't be taken, and claiming a new name frees your old one. An empty claim
 * clears your name. Shared by server and client (no transaction code here).
 */
export const NAME_PREFIX = "hunch:n:v1:";
export const NAME_MIN = 3;
export const NAME_MAX = 20;

const RESERVED = new Set([
  "admin", "administrator", "anthropic", "api", "claude", "creator", "dev", "devnet", "embed", "everyone", "help",
  "hunch", "hunchapp", "mod", "moderator", "no", "null", "official", "root", "solana", "staff", "support", "system",
  "team", "undefined", "you", "yes",
]);

export function normalizeName(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

/** Why this name can't be used, or null if the format is fine. */
export function nameProblem(name: string): string | null {
  if (name.length < NAME_MIN) return `At least ${NAME_MIN} characters.`;
  if (name.length > NAME_MAX) return `At most ${NAME_MAX} characters.`;
  if (!/^[a-z0-9_]+$/.test(name)) return "Letters, numbers and _ only.";
  if (/^_|_$/.test(name)) return "Can't start or end with _.";
  if (/^\d+$/.test(name)) return "Add at least one letter.";
  if (RESERVED.has(name) || name.startsWith("hunch")) return "That name is reserved.";
  return null;
}

/** address → name. */
export type NameMap = Record<string, string>;

/**
 * Replay claims oldest-first into the current name book. A name held by
 * someone else is skipped; a new claim frees the claimer's old name; "" clears.
 */
export function replayClaims(claims: { who: string; name: string }[]): { byAddr: NameMap; byName: NameMap } {
  const byAddr: NameMap = {};
  const byName: NameMap = {};
  for (const c of claims) {
    const name = normalizeName(c.name);
    if (!c.who) continue;
    if (name && (nameProblem(name) || (byName[name] && byName[name] !== c.who))) continue;
    const old = byAddr[c.who];
    if (old) delete byName[old];
    if (name) {
      byAddr[c.who] = name;
      byName[name] = c.who;
    } else delete byAddr[c.who];
  }
  return { byAddr, byName };
}

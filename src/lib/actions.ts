/**
 * Solana Actions (Blinks) spec, v2.4: the types and CORS headers we need.
 * https://solana.com/docs/advanced/actions
 */
import { PublicKey } from "@solana/web3.js";
import { ACTION_VERSION, BLOCKCHAIN_ID } from "./config";

export interface ActionParameter {
  type?: "text" | "number" | "select" | "radio" | "url" | "textarea" | "date" | "datetime-local";
  name: string;
  label?: string;
  required?: boolean;
  min?: number | string;
  max?: number | string;
  pattern?: string;
  patternDescription?: string;
  options?: { label: string; value: string; selected?: boolean }[];
}

export interface LinkedAction {
  type: "transaction" | "post" | "external-link";
  href: string;
  label: string;
  parameters?: ActionParameter[];
}

export interface ActionGetResponse {
  type: "action";
  icon: string;
  title: string;
  description: string;
  label: string;
  disabled?: boolean;
  error?: { message: string };
  links?: { actions: LinkedAction[] };
}

export interface CompletedAction {
  type: "completed";
  icon: string;
  title: string;
  description: string;
  label: string;
}

export interface ActionPostResponse {
  type: "transaction";
  transaction: string;
  message?: string;
  links?: { next: { type: "post"; href: string } | { type: "inline"; action: ActionGetResponse | CompletedAction } };
}

export const ACTIONS_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": ACTION_VERSION,
  "X-Blockchain-Ids": BLOCKCHAIN_ID,
  "Content-Type": "application/json",
};

export function actionJson(body: unknown, init: { status?: number; cache?: string } = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { ...ACTIONS_CORS_HEADERS, "Cache-Control": init.cache ?? "no-store" },
  });
}

/** Spec-shaped error: `{ message }` with a 4xx/5xx status. Wallets show it to the user. */
export function actionError(message: string, status = 400): Response {
  return actionJson({ message }, { status });
}

export function actionOptions(): Response {
  return new Response(null, { status: 204, headers: ACTIONS_CORS_HEADERS });
}

/** Parse `{ account }` from a POST body. */
export async function readAccount(req: Request): Promise<PublicKey> {
  let body: { account?: unknown };
  try {
    body = (await req.json()) as { account?: unknown };
  } catch {
    throw new Error("Invalid request body");
  }
  if (typeof body.account !== "string") throw new Error('Missing "account"');
  try {
    return new PublicKey(body.account);
  } catch {
    throw new Error('Invalid "account"');
  }
}

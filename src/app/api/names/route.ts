import { PublicKey } from "@solana/web3.js";
import { connection as requestTime } from "next/server";
import { invalidate } from "@/lib/server/cache";
import { connection, nameBook } from "@/lib/server/chain";
import { nameProblem, normalizeName } from "@/lib/names";
import { TxError, buildNameTx, encodeTx } from "@/lib/tx";

/** Every username, address → name, rebuilt from on-chain claims. ?check=name tells if it's free. */
export async function GET(req: Request) {
  await requestTime();
  const check = new URL(req.url).searchParams.get("check");
  try {
    const book = await nameBook();
    if (check !== null) {
      const name = normalizeName(check);
      const problem = nameProblem(name);
      return Response.json({ name, ok: !problem && !book.byName[name], owner: book.byName[name] ?? null, problem });
    }
    return Response.json({ names: book.byAddr }, { headers: { "Cache-Control": "public, max-age=5, s-maxage=10" } });
  } catch {
    return Response.json({ names: {} });
  }
}

/** Build the claim: a memo the wallet signs itself. Same flow as a trade. */
export async function POST(req: Request) {
  let account: PublicKey;
  let name = "";
  try {
    const body = (await req.json()) as { account?: string; name?: unknown };
    account = new PublicKey(body.account ?? "");
    name = normalizeName(typeof body.name === "string" ? body.name : "");
  } catch {
    return Response.json({ message: "Connect a wallet first." }, { status: 400 });
  }
  try {
    if (name) {
      const book = await nameBook();
      const owner = book.byName[name];
      if (owner && owner !== account.toBase58()) return Response.json({ message: `@${name} is taken.` }, { status: 409 });
      if (owner === account.toBase58()) return Response.json({ message: `You're already @${name}.` }, { status: 400 });
    }
    const tx = await buildNameTx(connection(), account, name);
    invalidate("names");
    return Response.json({ type: "transaction", transaction: encodeTx(tx), message: name ? `You're now @${name}.` : "Name cleared." });
  } catch (e) {
    const status = e instanceof TxError ? e.status : 500;
    return Response.json({ message: e instanceof TxError ? e.message : "Couldn't save your name right now. Try again." }, { status });
  }
}

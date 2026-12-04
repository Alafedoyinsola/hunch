// Seed demo markets through Hunch's own create Action, exactly like a user would.
//
//   node scripts/seed.mjs [--site http://localhost:3000] [--key .devnet/builder.json] [--dry-run]
//
// --dry-run builds every transaction and simulates it on devnet without
// signing or spending anything. Add --as <pubkey> to simulate as another
// (funded) wallet before your own key has test funds.
import { readFileSync } from "node:fs";
import { Connection, Keypair, VersionedTransaction } from "@solana/web3.js";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const site = arg("site", "http://localhost:3000").replace(/\/$/, "");
const dry = process.argv.includes("--dry-run");
const keypair = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(arg("key", ".devnet/builder.json"), "utf8"))));
const payer = dry && arg("as") ? arg("as") : keypair.publicKey.toBase58();
const markets = JSON.parse(readFileSync(new URL("./demo-markets.json", import.meta.url), "utf8"));
const rpc = process.env.SOLANA_RPC_URL ?? process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const conn = new Connection(rpc, "confirmed");

console.log(`${dry ? "Simulating" : "Creating"} ${markets.length} markets as ${payer} via ${site}\n`);
for (const m of markets) {
  const r = await fetch(`${site}/api/actions/create`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...m, account: payer }),
  });
  const action = await r.json();
  if (!r.ok) {
    console.log(`✗ ${m.question}\n  ${action.message}\n`);
    continue;
  }
  const tx = VersionedTransaction.deserialize(Buffer.from(action.transaction, "base64"));
  if (dry) {
    const sim = await conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
    console.log(`${sim.value.err ? "✗" : "✓"} ${m.question}\n  ${sim.value.err ? JSON.stringify(sim.value.err) : `ok · ${sim.value.unitsConsumed} CU`}\n`);
    continue;
  }
  tx.sign([keypair]);
  const sent = await fetch(`${site}/api/tx`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transaction: Buffer.from(tx.serialize()).toString("base64") }),
  }).then((x) => x.json());
  if (sent.error) {
    console.log(`✗ ${m.question}\n  ${sent.error}\n`);
    continue;
  }
  await fetch(`${site}${action.links.next.href}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: keypair.publicKey.toBase58(), signature: sent.signature }) });
  console.log(`✓ ${m.question}\n  ${site}/m/${action.marketId}\n`);
}

// Run any Hunch Action as a keypair, exactly like a Blink client:
// POST the Action → sign → relay via /api/tx → POST the `next` link.
//
//   node scripts/act.mjs <action-path> [--site URL] [--key path] [--body JSON]
//   node scripts/act.mjs "/api/actions/m/123?side=yes&amount=5"
import { readFileSync } from "node:fs";
import { Keypair, VersionedTransaction } from "@solana/web3.js";

const arg = (n, d) => (process.argv.indexOf(`--${n}`) > 0 ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const site = arg("site", "http://localhost:3000").replace(/\/$/, "");
const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(arg("key", ".devnet/builder.json"), "utf8"))));
const path = process.argv[2].replace(/^[A-Z]:.*?(?=\/api\/)/, ""); // undo Git Bash path rewriting
const account = kp.publicKey.toBase58();

const r = await fetch(site + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...JSON.parse(arg("body", "{}")), account }) });
const action = await r.json();
if (!r.ok) throw new Error(`Action refused (${r.status}): ${action.message}`);
const tx = VersionedTransaction.deserialize(Buffer.from(action.transaction, "base64"));
tx.sign([kp]);
const sent = await fetch(`${site}/api/tx`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ transaction: Buffer.from(tx.serialize()).toString("base64") }) }).then((x) => x.json());
if (sent.error) throw new Error(`Not confirmed: ${sent.error}`);
const next = action.links?.next?.href;
const done = next ? await fetch(site + next, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account, signature: sent.signature }) }).then((x) => x.json()) : null;
console.log(JSON.stringify({ message: action.message, signature: sent.signature, completed: done?.title }));

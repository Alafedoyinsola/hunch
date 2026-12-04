import { CATEGORIES, LIMITS, type Category } from "@/lib/meta";
import { marketCardImage } from "@/lib/og-market";

/**
 * Draft card for the create page: exactly the image the Blink will carry,
 * rendered before the market exists. ?q=&c=&p=(1-99)&d=(secs)&shape=
 */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const question = (q.get("q") ?? "").slice(0, LIMITS.question).trim() || "Will your question go here?";
  const cat = (CATEGORIES as readonly string[]).includes(q.get("c") ?? "") ? (q.get("c") as Category) : "Other";
  const p = Math.min(99, Math.max(1, Number(q.get("p")) || 50)) / 100;
  const secs = Math.min(366 * 86400, Math.max(300, Number(q.get("d")) || 7 * 86400));
  const now = Math.floor(Date.now() / 1000);
  return marketCardImage(
    {
      id: "preview",
      name: question,
      meta: { question, rules: "", category: cat },
      price: p,
      status: "open",
      endTs: now + secs,
      initialPriceBps: Math.round(p * 10_000),
      spark: [p, p],
    },
    q.get("shape") === "wide",
    "public, max-age=3600",
  );
}

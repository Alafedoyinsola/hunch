import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection as requestTime } from "next/server";
import { Suspense } from "react";
import { PublicKey } from "@solana/web3.js";
import { ProfileScreen } from "@/components/profile-screen";
import { nameBook } from "@/lib/server/chain";
import { nameProblem, normalizeName } from "@/lib/names";
import { shortAddr } from "@/lib/market";

type Props = { params: Promise<{ address: string }> };

function valid(address: string): boolean {
  try {
    return new PublicKey(address).toBase58() === address;
  } catch {
    return false;
  }
}

/** /u/<wallet> or /u/<username> (with or without @) → { address, name }. */
async function resolve(slug: string): Promise<{ address: string; name: string | null } | null> {
  await requestTime(); // names change live: read at request time
  const raw = decodeURIComponent(slug);
  const book = await nameBook().catch(() => ({ byAddr: {} as Record<string, string>, byName: {} as Record<string, string> }));
  if (valid(raw)) return { address: raw, name: book.byAddr[raw] ?? null };
  const name = normalizeName(raw);
  if (nameProblem(name) && !book.byName[name]) return null;
  const address = book.byName[name];
  return address ? { address, name } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  const who = await resolve(address);
  if (!who) return { title: "Trader not found" };
  const title = `${who.name ? "@" + who.name : shortAddr(who.address)} on Hunch`;
  return { title, description: "Trades, positions, markets created and opinions, rebuilt from Solana." };
}

export default function ProfilePage({ params }: Props) {
  return (
    <Suspense fallback={<div className="skeleton mt-10 h-[300px] w-full rounded-[28px]" aria-busy />}>
      <Profile params={params} />
    </Suspense>
  );
}

async function Profile({ params }: Props) {
  const { address } = await params;
  const who = await resolve(address);
  if (!who) notFound();
  return <ProfileScreen address={who.address} />;
}

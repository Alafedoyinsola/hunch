import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublicKey } from "@solana/web3.js";
import { ProfileScreen } from "@/components/profile-screen";
import { shortAddr } from "@/lib/market";

type Props = { params: Promise<{ address: string }> };

function valid(address: string): boolean {
  try {
    return new PublicKey(address).toBase58() === address;
  } catch {
    return false;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  if (!valid(address)) return { title: "Trader not found" };
  const title = `${shortAddr(address)} on Hunch`;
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
  if (!valid(address)) notFound();
  return <ProfileScreen address={address} />;
}

import type { Metadata } from "next";
import { HowScreen } from "@/components/how-screen";

export const metadata: Metadata = {
  title: "How it works",
  description: "How Hunch turns any take into a tradable Blink, priced by Paradigm's pm-AMM on Solana.",
};

export default function HowPage() {
  return <HowScreen />;
}

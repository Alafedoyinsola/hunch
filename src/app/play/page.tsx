import type { Metadata } from "next";
import { PlayScreen } from "@/components/play-screen";

export const metadata: Metadata = {
  title: "Swipe to call it",
  description: "Right for YES, left for NO. Every swipe is a real prediction-market trade on Solana.",
};

export default function PlayPage() {
  return <PlayScreen />;
}

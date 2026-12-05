import type { Metadata } from "next";
import { LeadersScreen } from "@/components/leaders-screen";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "Hunch traders ranked by profit, rebuilt from Solana.",
};

export default function LeadersPage() {
  return <LeadersScreen />;
}

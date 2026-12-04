import type { Metadata } from "next";
import { PortfolioScreen } from "@/components/portfolio-screen";

export const metadata: Metadata = { title: "Portfolio", description: "Your positions, winnings and markets on Hunch." };

export default function PortfolioPage() {
  return <PortfolioScreen />;
}

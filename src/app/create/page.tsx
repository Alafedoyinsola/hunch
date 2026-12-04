import type { Metadata } from "next";
import { CreateForm } from "@/components/create-form";

export const metadata: Metadata = {
  title: "Create a market",
  description: "Ask a yes/no question, set the odds, seed the pool. Get a Blink anyone can trade.",
};

export default function CreatePage() {
  return <CreateForm />;
}

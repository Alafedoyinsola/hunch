import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateForm } from "@/components/create-form";
import { PrefilledCreateForm } from "@/components/create-prefill";

export const metadata: Metadata = {
  title: "Create a market",
  description: "Ask a yes/no question, set the odds, seed the pool. Get a Blink anyone can trade.",
};

export default function CreatePage() {
  return (
    <Suspense fallback={<CreateForm />}>
      <PrefilledCreateForm />
    </Suspense>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { CreateForm } from "./create-form";

/** /create?q=… (from a search with no results) starts with that question filled in. */
export function PrefilledCreateForm() {
  const q = (useSearchParams().get("q") ?? "").slice(0, 120);
  return <CreateForm key={q} initialQuestion={q} />;
}

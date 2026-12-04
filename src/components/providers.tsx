"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { WalletLayer } from "@/lib/client/wallet";
import { Toaster } from "@/lib/client/toast";

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: true, retry: 1 } } }));
  return (
    <QueryClientProvider client={qc}>
      <WalletLayer>
        <Toaster>{children}</Toaster>
      </WalletLayer>
    </QueryClientProvider>
  );
}

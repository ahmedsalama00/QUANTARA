"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, ReactNode } from "react";
import { LangProvider } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme";
export default function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient());
  return <QueryClientProvider client={qc}><ThemeProvider><LangProvider>{children}</LangProvider></ThemeProvider></QueryClientProvider>;
}

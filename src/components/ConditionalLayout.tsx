"use client";

import { usePathname } from "next/navigation";
import Layout from "@/components/Layout";

interface ConditionalLayoutProps {
  children: React.ReactNode;
}

export default function ConditionalLayout({
  children,
}: ConditionalLayoutProps) {
  const pathname = usePathname();

  // O painel administrativo (/painel) usa o próprio layout, sem header/footer do site.
  if (pathname?.startsWith("/painel")) {
    return <>{children}</>;
  }

  return <Layout>{children}</Layout>;
}

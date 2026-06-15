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

  // O painel protegido (/painel/...) usa o próprio chrome de admin, sem header/footer do site.
  // A tela de login (/painel/login) é pública e mantém o header/nav do site.
  const isProtectedPanel =
    pathname?.startsWith("/painel") && pathname !== "/painel/login";

  if (isProtectedPanel) {
    return <>{children}</>;
  }

  return <Layout>{children}</Layout>;
}

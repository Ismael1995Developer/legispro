import Layout from "@/components/Layout";

interface ConditionalLayoutProps {
  children: React.ReactNode;
}

export default function ConditionalLayout({
  children,
}: ConditionalLayoutProps) {
  // Aplicar o Layout geral para todas as páginas
  return <Layout>{children}</Layout>;
}

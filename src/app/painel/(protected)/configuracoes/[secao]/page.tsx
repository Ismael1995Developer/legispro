import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ConfiguracaoSecao from "@/components/painel/ConfiguracaoSecao";
import { findSettingsItem, sectionSlugs } from "@/lib/config/settings-items";

export const dynamic = "force-dynamic";

export default async function ConfiguracaoSecaoPage({
  params,
}: {
  params: Promise<{ secao: string }>;
}) {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  const { secao } = await params;
  const item = findSettingsItem(secao);
  if (!item || !sectionSlugs().includes(secao)) notFound();
  return <ConfiguracaoSecao slug={item.slug} titulo={item.titulo} />;
}

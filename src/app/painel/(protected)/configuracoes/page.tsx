import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { readIaBridgeConfig } from "@/lib/ia/leadforge-client";
import ConfiguracoesGrade from "@/components/painel/ConfiguracoesGrade";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const user = await getCurrentUser();
  // Área administrativa: somente ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  // Feature-041: plano e extras vêm da LeadForge pela ponte; sem ela os
  // cartões não aparecem.
  return <ConfiguracoesGrade planoAtivo={readIaBridgeConfig() !== null} />;
}

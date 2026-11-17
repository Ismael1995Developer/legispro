import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ConfiguracoesGrade from "@/components/painel/ConfiguracoesGrade";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const user = await getCurrentUser();
  // Área administrativa: somente ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  // Feature-029.5: área do titular na LeadForge (plano, extras e serviços).
  const planoUrl = process.env.LEADFORGE_PLANO_URL?.trim();
  return (
    <ConfiguracoesGrade
      planoUrl={planoUrl && /^https?:\/\//i.test(planoUrl) ? planoUrl : null}
    />
  );
}

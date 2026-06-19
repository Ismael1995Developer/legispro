import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ConfiguracoesHome from "@/components/painel/ConfiguracoesHome";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const user = await getCurrentUser();
  // Área administrativa: somente ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <ConfiguracoesHome />;
}

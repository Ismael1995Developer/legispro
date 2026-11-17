import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import UpgradeExtrasPagina from "@/components/painel/UpgradeExtrasPagina";

export const dynamic = "force-dynamic";

export default async function UpgradeExtrasRoute() {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <UpgradeExtrasPagina />;
}

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ParceirosManager from "@/components/painel/ParceirosManager";

export const dynamic = "force-dynamic";

export default async function ParceirosPage() {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <ParceirosManager />;
}

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import UserManager from "@/components/painel/UserManager";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.role !== "ADMIN") {
    redirect("/painel");
  }

  return <UserManager currentUserId={user.id} />;
}

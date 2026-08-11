import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import DepartmentManager from "@/components/painel/DepartmentManager";

export const dynamic = "force-dynamic";

export default async function DepartamentosPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <DepartmentManager />;
}

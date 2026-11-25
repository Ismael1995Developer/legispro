import DashboardHome from "@/components/painel/DashboardHome";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const userName = user?.name?.trim().split(/\s+/)[0] ?? "";
  return <DashboardHome userName={userName} />;
}

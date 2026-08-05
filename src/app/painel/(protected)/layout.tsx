import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { cookies } from "next/headers";
import PanelShell from "@/components/painel/PanelShell";

export const dynamic = "force-dynamic";

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/painel/login");
  }
  const cookieStore = await cookies();
  const initialSidebarCollapsed =
    cookieStore.get("panel_sidebar_collapsed")?.value === "true";

  return (
    <PanelShell
      user={{
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar ?? null,
      }}
      initialSidebarCollapsed={initialSidebarCollapsed}
    >
      {children}
    </PanelShell>
  );
}

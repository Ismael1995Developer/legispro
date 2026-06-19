import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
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

  return (
    <PanelShell
      user={{
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar ?? null,
      }}
    >
      {children}
    </PanelShell>
  );
}

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import PanelNav from "@/components/painel/PanelNav";
import LogoutButton from "@/components/painel/LogoutButton";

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

  const isAdmin = user.role === "ADMIN";

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Topbar */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-primary-dark">
              Painel do Blog
            </span>
            <span className="hidden sm:inline text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
              Dra. Karine Paulino
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-gray-900 leading-tight">
                {user.name}
              </p>
              <p className="text-xs text-gray-500 leading-tight">
                {isAdmin ? "Administrador" : "Autor"}
              </p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
          {/* Sidebar */}
          <aside>
            <div className="bg-white rounded-xl border border-gray-200 p-4 sticky top-24">
              <PanelNav isAdmin={isAdmin} />
            </div>
          </aside>

          {/* Conteúdo */}
          <main className="min-w-0">{children}</main>
        </div>
      </div>
    </div>
  );
}

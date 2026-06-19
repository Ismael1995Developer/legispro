"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import PanelNav from "./PanelNav";
import UserMenu from "./UserMenu";

interface PanelShellProps {
  user: { name: string; email: string; role: string; avatar?: string | null };
  isAdmin: boolean;
  children: React.ReactNode;
}

function Brand() {
  return (
    <Link href="/painel" className="flex items-center gap-2.5">
      <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center shrink-0">
        <span className="text-white font-bold text-sm">KP</span>
      </span>
      <span className="leading-tight">
        <span className="block text-base font-bold text-primary-dark">
          Sistema
        </span>
        <span className="block text-xs text-gray-400">Karine Paulino</span>
      </span>
    </Link>
  );
}

export default function PanelShell({
  user,
  isAdmin,
  children,
}: PanelShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar (fixa no desktop, drawer no mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-200 flex flex-col transform transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-gray-200">
          <Brand />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          <PanelNav
            isAdmin={isAdmin}
            onNavigate={() => setSidebarOpen(false)}
          />
        </div>
      </aside>

      {/* Overlay do drawer no mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Coluna de conteúdo */}
      <div className="lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-gray-200 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 text-gray-600"
              aria-label="Abrir menu"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div className="lg:hidden">
              <Brand />
            </div>
          </div>
          <div className="ml-auto">
            <UserMenu
              name={user.name}
              email={user.email}
              role={user.role}
              avatar={user.avatar ?? null}
            />
          </div>
        </header>

        {/* Conteúdo (largura total) */}
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

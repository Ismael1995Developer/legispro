"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/config/brand";
import PanelNav from "./PanelNav";
import UserMenu from "./UserMenu";
import ReminderBell from "./reminders/ReminderBell";
import ReminderPopup from "./reminders/ReminderPopup";
import EscritorioInicial from "./EscritorioInicial";
import PermissoesNavegador from "./PermissoesNavegador";
import { ComunicacaoProvider } from "./comunicacao/ComunicacaoProvider";
import NovidadesBell from "./comunicacao/NovidadesBell";
import NotificacoesBell from "./notificacoes/NotificacoesBell";
import {
  AnnouncementOverlays,
  AnnouncementStrip,
} from "./comunicacao/PanelAnnouncements";
import {
  isPanelDesktopViewport,
  lockBodyScroll,
  restoreBodyOverflow,
} from "./panel-shell-behavior";

const SIDEBAR_STORAGE_KEY = "legispro-panel-sidebar-collapsed";

interface PanelShellProps {
  user: { name: string; email: string; role: string; avatar?: string | null };
  /** Chaves `resource:action` concedidas ao usuário (template do cargo +
   * overrides), usadas por `PanelNav` para decidir o que mostrar. */
  permissions: string[];
  /** Recursos fora do plano do tenant (escondidos do menu). */
  disabledResources?: string[];
  initialSidebarCollapsed?: boolean;
  children: React.ReactNode;
}

/**
 * Marca sobre a sidebar/topbar azul-marinho: o logo (fundo branco) vai num
 * bloco branco; o nome repete o logo — "Legis" claro, "Pro" dourado.
 * `text-neutral-white` em vez de `text-white`: o globals.css força sombra
 * preta em `.text-white` (exceto superfícies `data-surface="dark"`).
 */
function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link
      href="/painel"
      aria-label="Ir para o início do LegisPro"
      className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-secondary"
    >
      <span className="flex h-10 shrink-0 items-center rounded-lg bg-neutral-white px-1">
        <Image
          src={BRAND.logo}
          alt=""
          width={BRAND.logoWidth}
          height={BRAND.logoHeight}
          className="h-9 w-auto"
        />
      </span>
      <span className={collapsed ? "lg:hidden" : "min-w-0 leading-tight"}>
        <span className="block text-base font-bold text-neutral-white">
          Legis<span className="text-secondary">Pro</span>
        </span>
        <span className="block truncate text-xs text-legis-mist">
          Painel de gestão
        </span>
      </span>
    </Link>
  );
}

export default function PanelShell({
  user,
  permissions,
  disabledResources = [],
  initialSidebarCollapsed = false,
  children,
}: PanelShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialSidebarCollapsed);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const previousOverflowRef = useRef<string>("");

  useEffect(() => {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored === "true" || stored === "false") {
      setCollapsed(stored === "true");
    }
  }, []);

  // FQ-001: trava scroll só enquanto o drawer mobile está aberto; restaura
  // em Escape, unmount e ao cruzar o breakpoint lg (desktop).
  useEffect(() => {
    if (!mobileOpen) return;

    previousOverflowRef.current = lockBodyScroll();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };

    const closeOnDesktop = () => {
      if (isPanelDesktopViewport()) setMobileOpen(false);
    };

    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", closeOnDesktop);

    return () => {
      restoreBodyOverflow(previousOverflowRef.current);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", closeOnDesktop);
    };
  }, [mobileOpen]);

  // FQ-002: foco no primeiro link do nav ao abrir; retorno ao botão ao fechar.
  useEffect(() => {
    if (mobileOpen) {
      const firstFocusable = sidebarRef.current?.querySelector<HTMLElement>(
        "a[href], button:not([disabled])",
      );
      firstFocusable?.focus();
      return;
    }
    if (document.activeElement instanceof HTMLElement) {
      const insideSidebar = sidebarRef.current?.contains(
        document.activeElement,
      );
      if (insideSidebar) menuToggleRef.current?.focus();
    }
  }, [mobileOpen]);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      document.cookie = `panel_sidebar_collapsed=${next}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  };

  return (
    <ComunicacaoProvider>
      <div
        data-panel-shell
        data-preserve-flex-height
        className="flex min-h-[100dvh] min-h-[100vh] flex-col overflow-x-clip bg-legis-canvas"
      >
        <aside
          ref={sidebarRef}
          id="panel-sidebar"
          aria-label="Menu principal"
          data-surface="dark"
          data-compact-touch
          className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/10 bg-legis-navy transition-[width,transform] duration-200 ease-out lg:translate-x-0 ${
            collapsed ? "lg:w-20" : "lg:w-64"
          } ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div
            className={`relative flex h-16 shrink-0 items-center border-b border-white/10 px-4 ${
              collapsed ? "lg:justify-start lg:px-2" : "justify-between"
            }`}
          >
            <Brand collapsed={collapsed} />
            <Button
              type="button"
              variant="ghostInverse"
              size="icon"
              onClick={() => setMobileOpen(false)}
              className="ml-auto lg:hidden"
              aria-label="Fechar menu lateral"
            >
              <X className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              variant="ghostInverse"
              size="icon"
              onClick={toggleCollapsed}
              // Recolhida, a seta vira uma aba na borda da sidebar, ao lado do
              // logo: não cobre o logo nem exige sidebar mais larga.
              className={
                collapsed
                  ? "absolute -right-3 top-1/2 z-10 hidden h-7 min-h-7 w-7 -translate-y-1/2 rounded-full border border-secondary/60 bg-legis-navy shadow-md hover:bg-legis-navy-hover lg:inline-flex"
                  : "hidden lg:inline-flex"
              }
              aria-label={
                collapsed ? "Expandir menu lateral" : "Recolher menu lateral"
              }
              aria-expanded={!collapsed}
              aria-controls="panel-sidebar"
              title={collapsed ? "Expandir menu" : "Recolher menu"}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-5 w-5" />
              )}
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-5">
            <PanelNav
              role={user.role}
              permissions={permissions}
              disabledResources={disabledResources}
              collapsed={collapsed}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </aside>

        {mobileOpen && (
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/45 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu lateral"
          />
        )}

        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out ${
            collapsed ? "lg:pl-20" : "lg:pl-64"
          }`}
        >
          <header
            data-panel-header
            data-surface="dark"
            data-compact-touch
            className="sticky top-0 z-30 flex h-16 shrink-0 items-center border-b-2 border-secondary bg-legis-navy px-4 sm:px-6 lg:px-8"
          >
            <Button
              ref={menuToggleRef}
              type="button"
              variant="ghostInverse"
              size="icon"
              onClick={() => setMobileOpen(true)}
              className="mr-2 lg:hidden"
              aria-label="Abrir menu lateral"
              aria-expanded={mobileOpen}
              aria-controls="panel-sidebar"
            >
              <Menu className="h-6 w-6" />
            </Button>
            <div className="min-w-0 lg:hidden">
              <Brand collapsed={false} />
            </div>
            <AnnouncementStrip variant="header" />
            <div
              className="ml-auto flex items-center gap-1.5"
              data-compact-touch
            >
              <NovidadesBell />
              <NotificacoesBell />
              <ReminderBell />
              <UserMenu
                name={user.name}
                email={user.email}
                role={user.role}
                avatar={user.avatar ?? null}
              />
            </div>
          </header>

          {/* id: alvo do link "Pular para o conteúdo" do layout raiz.
              flex-col + min-h-0: páginas full-height (Kanban) preenchem a
              área útil sem calcular 100dvh por fora do shell (FQ-008). */}
          <main
            id="main-content"
            className="flex min-h-0 min-w-0 flex-1 flex-col p-4 sm:p-6 lg:p-8"
          >
            <AnnouncementStrip variant="inline" />
            {children}
          </main>
        </div>

        <ReminderPopup />
        <EscritorioInicial />
        <PermissoesNavegador />
        <AnnouncementOverlays />
      </div>
    </ComunicacaoProvider>
  );
}

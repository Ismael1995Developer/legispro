"use client";

import type { ComponentType, SVGProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  PlusCircle,
  Users,
  CalendarDays,
  Flame,
  ExternalLink,
  UserSquare2,
  Scale,
  Wallet,
  CalendarClock,
  FileSignature,
  LayoutDashboard,
  ClipboardList,
  Settings,
  Handshake,
  KanbanSquare,
  ShieldCheck,
  Building2,
} from "lucide-react";

// Tipo local do ícone — evita importar `LucideIcon` (um tipo) do pacote, o que
// quebra com o optimizePackageImports do Next (ele tenta resolver como ícone).
type IconType = ComponentType<SVGProps<SVGSVGElement>>;

interface PanelNavProps {
  /** Cargo do usuário: ADMIN | LAWYER | AUTHOR. Define o que aparece. */
  role: string;
  /** Chamado ao clicar em um link — usado para fechar o menu no mobile. */
  onNavigate?: () => void;
  /** Recolhe rótulos apenas no desktop; o drawer mobile permanece completo. */
  collapsed?: boolean;
}

interface NavItem {
  name: string;
  href: string;
  icon: IconType;
  exact?: boolean;
  adminOnly?: boolean;
  external?: boolean;
  soon?: boolean;
}

interface NavSection {
  label: string;
  /** Cargos que enxergam a seção. Ausente = todos. */
  roles?: string[];
  items: NavItem[];
}

const sections: NavSection[] = [
  {
    label: "Gestão",
    roles: ["ADMIN", "LAWYER"],
    items: [
      {
        name: "Dashboard",
        href: "/painel/dashboard",
        icon: LayoutDashboard,
      },
      {
        name: "Atendimentos",
        href: "/painel/atendimentos",
        icon: ClipboardList,
      },
      {
        name: "Clientes",
        href: "/painel/clientes",
        icon: UserSquare2,
      },
      { name: "Processos", href: "/painel/processos", icon: Scale },
      { name: "Ações", href: "/painel/acoes", icon: KanbanSquare },
      { name: "Acordos", href: "/painel/acordos", icon: Handshake },
      {
        name: "Financeiro",
        href: "/painel/financeiro",
        icon: Wallet,
      },
      {
        name: "Documentos",
        href: "/painel/documentos",
        icon: FileSignature,
      },
      {
        name: "Agenda",
        href: "/painel/agenda",
        icon: CalendarClock,
      },
    ],
  },
  {
    label: "Relacionamento",
    roles: ["ADMIN", "LAWYER"],
    items: [
      { name: "CRM · Leads", href: "/painel/crm", icon: Flame },
      {
        name: "Agendamentos",
        href: "/painel/agendamentos",
        icon: CalendarDays,
      },
    ],
  },
  {
    label: "Conteúdo",
    items: [
      { name: "Artigos", href: "/painel", icon: FileText, exact: true },
      { name: "Novo artigo", href: "/painel/posts/novo", icon: PlusCircle },
    ],
  },
  {
    label: "Administração",
    roles: ["ADMIN"],
    items: [
      {
        name: "Usuários",
        href: "/painel/usuarios",
        icon: Users,
        adminOnly: true,
      },
      {
        name: "Cargos",
        href: "/painel/cargos",
        icon: ShieldCheck,
        adminOnly: true,
      },
      {
        name: "Departamentos",
        href: "/painel/departamentos",
        icon: Building2,
        adminOnly: true,
      },
      {
        name: "Configurações",
        href: "/painel/configuracoes",
        icon: Settings,
        adminOnly: true,
      },
    ],
  },
];

const linkBase =
  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors";

export default function PanelNav({
  role,
  onNavigate,
  collapsed = false,
}: PanelNavProps) {
  const pathname = usePathname();
  const isAdmin = role === "ADMIN";

  const isActive = (href: string, exact = false) =>
    exact ? pathname === href : (pathname?.startsWith(href) ?? false);

  return (
    <nav className="space-y-6" aria-label="Módulos do sistema">
      {sections.map((section) => {
        // Seção restrita por cargo
        if (section.roles && !section.roles.includes(role)) return null;
        const items = section.items.filter((i) => !i.adminOnly || isAdmin);
        if (items.length === 0) return null;

        return (
          <div key={section.label}>
            <p
              className={`px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 ${
                collapsed ? "lg:sr-only" : ""
              }`}
            >
              {section.label}
            </p>
            <div className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;

                if (item.soon) {
                  return (
                    <span
                      key={item.name}
                      className={`${linkBase} text-gray-400 cursor-not-allowed select-none ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                      title="Em breve"
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className={collapsed ? "lg:sr-only" : "flex-1"}>
                        {item.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold uppercase bg-gray-100 text-gray-400 px-1.5 py-0.5 rounded ${collapsed ? "lg:hidden" : ""}`}
                      >
                        em breve
                      </span>
                    </span>
                  );
                }

                if (item.external) {
                  return (
                    <a
                      key={item.name}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onNavigate}
                      aria-label={item.name}
                      title={collapsed ? item.name : undefined}
                      className={`${linkBase} text-gray-700 hover:bg-gray-100 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className={collapsed ? "lg:sr-only" : ""}>
                        {item.name}
                      </span>
                    </a>
                  );
                }

                const active = isActive(item.href, item.exact);
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    aria-label={item.name}
                    title={collapsed ? item.name : undefined}
                    className={`${linkBase} ${
                      active
                        ? "bg-primary text-white"
                        : "text-gray-700 hover:bg-gray-100"
                    } ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className={collapsed ? "lg:sr-only" : ""}>
                      {item.name}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="pt-2 border-t border-gray-100">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
          aria-label="Ver site público"
          title={collapsed ? "Ver site" : undefined}
          className={`${linkBase} text-gray-700 hover:bg-gray-100 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
        >
          <ExternalLink className="w-5 h-5 shrink-0" />
          <span className={collapsed ? "lg:sr-only" : ""}>Ver site</span>
        </a>
      </div>
    </nav>
  );
}

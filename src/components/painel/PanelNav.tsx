"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  PlusCircle,
  Users,
  CalendarDays,
  Flame,
  ExternalLink,
} from "lucide-react";

interface PanelNavProps {
  isAdmin: boolean;
}

const linkBase =
  "flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors";

export default function PanelNav({ isAdmin }: PanelNavProps) {
  const pathname = usePathname();

  const isActive = (href: string, exact = false) =>
    exact ? pathname === href : pathname?.startsWith(href);

  const cls = (active?: boolean) =>
    `${linkBase} ${
      active ? "bg-primary text-white" : "text-gray-700 hover:bg-gray-100"
    }`;

  return (
    <nav className="space-y-1">
      <Link href="/painel" className={cls(isActive("/painel", true))}>
        <FileText className="w-5 h-5" />
        Meus artigos
      </Link>
      <Link
        href="/painel/posts/novo"
        className={cls(isActive("/painel/posts/novo"))}
      >
        <PlusCircle className="w-5 h-5" />
        Novo artigo
      </Link>
      <Link
        href="/painel/agendamentos"
        className={cls(isActive("/painel/agendamentos"))}
      >
        <CalendarDays className="w-5 h-5" />
        Agendamentos
      </Link>
      <Link href="/painel/crm" className={cls(isActive("/painel/crm"))}>
        <Flame className="w-5 h-5" />
        CRM · Leads
      </Link>
      {isAdmin && (
        <Link
          href="/painel/usuarios"
          className={cls(isActive("/painel/usuarios"))}
        >
          <Users className="w-5 h-5" />
          Usuários
        </Link>
      )}
      <a
        href="/blog"
        target="_blank"
        rel="noopener noreferrer"
        className={cls(false)}
      >
        <ExternalLink className="w-5 h-5" />
        Ver blog
      </a>
    </nav>
  );
}

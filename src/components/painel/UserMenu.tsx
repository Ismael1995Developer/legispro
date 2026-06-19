"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, LogOut, UserCog } from "lucide-react";

interface UserMenuProps {
  name: string;
  email: string;
  role: string;
  avatar?: string | null;
}

function roleLabel(role: string): string {
  switch (role) {
    case "ADMIN":
      return "Administrador";
    case "AUTHOR":
      return "Autor";
    case "LAWYER":
      return "Advogado(a)";
    default:
      return role;
  }
}

function Avatar({
  name,
  avatar,
  size,
}: {
  name: string;
  avatar?: string | null;
  size: number;
}) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join("");

  if (avatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatar}
        alt={name}
        className="rounded-full object-cover shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="rounded-full bg-primary/10 flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <span className="text-primary font-bold text-sm">{initials}</span>
    </span>
  );
}

export default function UserMenu({ name, email, role, avatar }: UserMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const handleLogout = async () => {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/painel/login");
    router.refresh();
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-gray-100 transition-colors"
      >
        <Avatar name={name} avatar={avatar} size={36} />
        <span className="hidden sm:block text-left leading-tight">
          <span className="block text-sm font-semibold text-gray-900">
            {name}
          </span>
          <span className="block text-xs text-gray-500">{roleLabel(role)}</span>
        </span>
        <ChevronDown
          className={`hidden sm:block w-4 h-4 text-gray-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-60 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-50"
        >
          <div className="px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <Avatar name={name} avatar={avatar} size={40} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">
                  {name}
                </p>
                <p className="text-xs text-gray-500 truncate">{email}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 mt-2 text-[11px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              {roleLabel(role)}
            </span>
          </div>

          <Link
            href="/painel/perfil"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <UserCog className="w-4 h-4" />
            Editar perfil
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            role="menuitem"
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-red-600 transition-colors disabled:opacity-60"
          >
            <LogOut className="w-4 h-4" />
            {loggingOut ? "Saindo..." : "Sair"}
          </button>
        </div>
      )}
    </div>
  );
}

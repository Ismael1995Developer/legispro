"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/config/brand";

export default function PainelLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  // Feature-048.6: contratação pendente ou conta suspensa levam à área de planos.
  const [planoUrl, setPlanoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Volta do "Entrar com LeadForge" com falha (link vencido ou já usado).
  useEffect(() => {
    const acesso = new URLSearchParams(window.location.search).get("acesso");
    if (acesso === "leadforge") {
      setError(
        "Não foi possível entrar pelo LeadForge (o link venceu ou já foi usado). Entre com seu e-mail e senha ou tente de novo.",
      );
    } else if (acesso === "indisponivel") {
      setError("O acesso pelo LeadForge ainda não está disponível.");
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setPlanoUrl(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível entrar.");
        if (
          typeof data.planoUrl === "string" &&
          /^https?:\/\//i.test(data.planoUrl)
        ) {
          setPlanoUrl(data.planoUrl);
        }
        return;
      }
      router.push("/painel");
      router.refresh();
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100vh] items-center justify-center bg-gradient-to-br from-legis-navy to-legis-blue px-4 py-16 md:py-24">
      <div className="w-full max-w-md">
        {/* bg-neutral-white (#fff), não bg-white: o globals.css força cinza em
            todo texto de `.bg-white.rounded-2xl`, apagando título e link. */}
        <div className="rounded-2xl border-t-4 border-secondary bg-neutral-white p-8 shadow-2xl">
          <div className="text-center mb-8">
            <Image
              src={BRAND.logo}
              alt="LegisPro — Sistema Jurídico"
              width={BRAND.logoWidth}
              height={BRAND.logoHeight}
              priority
              className="mx-auto mb-2 h-40 w-auto"
            />
            <h1 className="text-2xl font-bold text-primary">
              Entrar no LegisPro
            </h1>
            <p className="text-legis-muted text-sm mt-1">
              Acesso restrito à equipe do escritório
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
              {error}
              {planoUrl ? (
                <>
                  {" "}
                  <a href={planoUrl} className="font-medium underline">
                    Ver planos
                  </a>
                </>
              ) : null}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-secondary-dark focus:border-transparent"
                  placeholder="seu@email.com"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-secondary-dark focus:border-transparent"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <Button type="submit" size="lg" fullWidth loading={loading}>
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm">
            <a
              href="/painel/login/leadforge"
              className="font-medium text-secondary-dark underline underline-offset-2 hover:text-primary"
            >
              Entrar com LeadForge
            </a>
          </p>
          <p className="mt-2 text-center text-sm">
            {/* Dourado escuro: o dourado da marca não atinge 4,5:1 sobre branco. */}
            <Link
              href="/painel/recuperar-senha"
              className="font-medium text-secondary-dark underline underline-offset-2 hover:text-primary"
            >
              Esqueci minha senha
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

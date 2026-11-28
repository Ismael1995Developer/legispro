"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import Switch from "@/components/ui/switch";
import { BRAND } from "@/config/brand";

export default function LoginForm({
  clearOrphanSupport = false,
}: {
  /** Marca `lp_support` sem sessão de suporte válida: o logout apaga o cookie. */
  clearOrphanSupport?: boolean;
}) {
  const router = useRouter();
  const REMEMBER_EMAIL_KEY = "legispro.lembrar-email";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberLogin, setRememberLogin] = useState(false);
  const [stayLoggedIn, setStayLoggedIn] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [unlockCode, setUnlockCode] = useState("");
  const [error, setError] = useState("");
  // Feature-048.6: contratação pendente ou conta suspensa levam à área de planos.
  const [planoUrl, setPlanoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!clearOrphanSupport) return;
    void fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  }, [clearOrphanSupport]);

  useEffect(() => {
    const saved = window.localStorage.getItem(REMEMBER_EMAIL_KEY);
    if (saved) {
      setEmail(saved);
      setRememberLogin(true);
    }
    const acesso = new URLSearchParams(window.location.search).get("acesso");
    if (acesso === "indisponivel") {
      setError("Não foi possível entrar agora. Tente de novo em instantes.");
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
        body: JSON.stringify({
          email,
          password,
          stayLoggedIn,
          unlockCode: needsCode ? unlockCode : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.locked === true) setNeedsCode(true);
        setError(data.error || "Não foi possível entrar.");
        if (
          typeof data.planoUrl === "string" &&
          /^https?:\/\//i.test(data.planoUrl)
        ) {
          setPlanoUrl(data.planoUrl);
        }
        return;
      }
      if (rememberLogin) {
        window.localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
      } else {
        window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
      router.push("/painel");
      router.refresh();
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          stayLoggedIn,
          resendCode: true,
        }),
      });
      const data = await res.json();
      if (data.locked === true) setNeedsCode(true);
      setError(data.error || "Não foi possível reenviar o código.");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] min-h-[100vh] items-center justify-center bg-gradient-to-br from-legis-navy to-legis-blue px-4 py-10 sm:py-16 md:py-24">
      <div className="w-full max-w-md min-w-0">
        {/* bg-neutral-white (#fff), não bg-white: o globals.css força cinza em
            todo texto de `.bg-white.rounded-2xl`, apagando título e link. */}
        <div className="rounded-2xl border-t-4 border-secondary bg-neutral-white p-5 shadow-2xl sm:p-8">
          <div className="mb-6 text-center sm:mb-8">
            <Image
              src={BRAND.logo}
              alt="LegisPro — Sistema Jurídico"
              width={BRAND.logoWidth}
              height={BRAND.logoHeight}
              priority
              className="mx-auto mb-2 h-24 w-auto sm:h-32 md:h-40"
            />
            <h1 className="text-xl font-bold text-primary sm:text-2xl">
              Entrar no LegisPro
            </h1>
            <p className="mt-1 text-sm text-legis-muted">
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

            {needsCode ? (
              <div>
                <label
                  htmlFor="unlock-code"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Código do e-mail
                </label>
                <input
                  id="unlock-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={unlockCode}
                  onChange={(e) =>
                    setUnlockCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 tracking-[0.3em] focus:border-transparent focus:ring-2 focus:ring-secondary-dark"
                  placeholder="000000"
                />
              </div>
            ) : null}

            <LoginSwitch
              id="lembrar-login"
              checked={rememberLogin}
              onChange={setRememberLogin}
              label="Lembrar do login"
              hint="Guarda só o e-mail neste navegador."
            />
            <LoginSwitch
              id="permanecer-logado"
              checked={stayLoggedIn}
              onChange={setStayLoggedIn}
              label="Permanecer logado neste PC"
              hint="A sessão dura 10 dias. Depois disso, é preciso entrar de novo."
            />

            <Button type="submit" size="lg" fullWidth loading={loading}>
              {loading ? "Entrando..." : "Entrar"}
            </Button>
            {needsCode ? (
              <button
                type="button"
                className="w-full text-center text-sm font-medium text-secondary-dark underline underline-offset-2 hover:text-primary"
                onClick={() => void resendCode()}
              >
                Reenviar código
              </button>
            ) : null}
          </form>
          <p className="mt-4 text-center text-sm">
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

function LoginSwitch({
  id,
  checked,
  onChange,
  label,
  hint,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="block text-sm font-medium text-gray-800">
          {label}
        </label>
        <p className="mt-0.5 text-xs text-legis-muted">{hint}</p>
      </div>
      <Switch
        id={id}
        checked={checked}
        label={label}
        onCheckedChange={onChange}
      />
    </div>
  );
}

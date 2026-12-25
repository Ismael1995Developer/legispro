"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import Switch from "@/components/ui/switch";
import { BRAND } from "@/config/brand";
import {
  LoginHumanCheck,
  sendLoginRequest,
  type LoginSendResult,
} from "@/lib/security/login-human-check";
import { mountLoginTurnstile } from "@/lib/security/turnstile-client";
import type { LeadforgeSocialVia } from "@/lib/platform/leadforge-entry";

const TURNSTILE_SITE_KEY = (
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""
).trim();

const HUMAN_MISSING = "Confirme que você é uma pessoa antes de entrar.";
const HUMAN_RENEWING = "Aguarde a verificação humana e tente de novo.";

export default function LoginForm({
  clearOrphanSupport = false,
  socialVias = [],
}: {
  /** Marca `lp_support` sem sessão de suporte válida: o logout apaga o cookie. */
  clearOrphanSupport?: boolean;
  /**
   * Feature-076.8: provedores oferecidos pela LeadForge (só o titular entra
   * assim). Vazio: a tela fica como antes.
   */
  socialVias?: readonly LeadforgeSocialVia[];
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
  // Login travado depois de tentativas inválidas: o aviso traz o link de
  // recuperar a senha, não só o texto citando o link do rodapé.
  const [blocked, setBlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [openingGoogle, setOpeningGoogle] = useState(false);
  const turnstileHost = useRef<HTMLDivElement>(null);
  const humanCheck = useRef(new LoginHumanCheck(Boolean(TURNSTILE_SITE_KEY)));

  // Voltar do Google pelo histórico (página do cache) destrava o botão.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setOpeningGoogle(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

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
    const params = new URLSearchParams(window.location.search);
    if (params.get("acesso") === "indisponivel") {
      setError("Não foi possível entrar agora. Tente de novo em instantes.");
    }
    const erro = params.get("erro");
    if (erro === "humano") {
      setError("Confirme que você é uma pessoa antes de entrar.");
    } else if (erro === "bloqueado") {
      setBlocked(true);
      setError(
        "Por segurança, o login foi bloqueado depois de várias tentativas. Use “Esqueci minha senha”.",
      );
    } else if (erro === "credenciais") {
      setError("E-mail ou senha incorretos.");
    }
  }, []);

  useEffect(() => {
    const host = turnstileHost.current;
    if (!host || !TURNSTILE_SITE_KEY) return;
    const check = humanCheck.current;
    let remove = () => undefined as void;
    let alive = true;
    void mountLoginTurnstile(host, (token) => {
      if (alive) check.receive(token);
    }).then((widget) => {
      if (!alive) {
        widget.remove();
        return;
      }
      remove = widget.remove;
      check.attach(widget);
    });
    return () => {
      alive = false;
      check.attach(null);
      remove();
    };
  }, []);

  const readHiddenToken = () =>
    turnstileHost.current?.querySelector<HTMLInputElement>(
      "input[name='cf-turnstile-response']",
    )?.value;

  const sendFailureMessage = (
    result: Exclude<LoginSendResult, { kind: "response" }>,
  ) => {
    if (result.kind === "network") return "Erro de conexão. Tente novamente.";
    return result.block === "renewing" ? HUMAN_RENEWING : HUMAN_MISSING;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setPlanoUrl(null);
    setBlocked(false);
    setLoading(true);
    try {
      const result = await sendLoginRequest({
        check: humanCheck.current,
        readFallback: readHiddenToken,
        body: {
          email,
          password,
          stayLoggedIn,
          unlockCode: needsCode ? unlockCode : undefined,
        },
      });
      if (result.kind !== "response") {
        setError(sendFailureMessage(result));
        return;
      }
      const { data } = result;
      if (!result.ok) {
        if (data.locked === true) {
          setNeedsCode(true);
          setBlocked(true);
        }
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
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await sendLoginRequest({
        check: humanCheck.current,
        readFallback: readHiddenToken,
        renewAfter: "always",
        body: { email, password, stayLoggedIn, resendCode: true },
      });
      if (result.kind !== "response") {
        setError(sendFailureMessage(result));
        return;
      }
      if (result.data.locked === true) {
        setNeedsCode(true);
        setBlocked(true);
      }
      setError(result.data.error || "Não foi possível reenviar o código.");
    } finally {
      setLoading(false);
    }
  };

  return (
    // Feature-076.8: altura mínima, não fixa. Quando cabe (com o Google e a
    // verificação humana), fica como antes, sem rolagem; em tela baixa
    // (320×568) rola em vez de cortar o logo e o "Esqueci minha senha".
    <div className="flex min-h-dvh items-center justify-center overflow-x-hidden bg-gradient-to-br from-legis-navy to-legis-blue px-4 py-3">
      <div className="w-full max-w-md min-w-0">
        {/* bg-neutral-white (#fff), não bg-white: o globals.css força cinza em
            todo texto de `.bg-white.rounded-2xl`, apagando título e link. */}
        <div className="rounded-2xl border-t-4 border-secondary bg-neutral-white p-4 shadow-2xl sm:p-5">
          <div className="mb-3 text-center">
            <Image
              src={BRAND.logo}
              alt="LegisPro — Sistema Jurídico"
              width={BRAND.logoWidth}
              height={BRAND.logoHeight}
              priority
              className="mx-auto mb-1 h-14 w-auto sm:h-16"
            />
            <h1 className="text-lg font-bold text-primary sm:text-xl">
              Entrar no LegisPro
            </h1>
            <p className="text-xs text-legis-muted">
              Acesso restrito à equipe do escritório
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
              {blocked ? (
                <Link
                  href="/painel/recuperar-senha"
                  className="mt-1 flex min-h-11 items-center font-semibold text-red-800 underline underline-offset-2 hover:text-red-900"
                >
                  Esqueci minha senha
                </Link>
              ) : null}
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

          {socialVias.includes("google") ? (
            <div className="mb-3 space-y-2">
              {/* Feature-076.8: passa pela ponte "Entrar com LeadForge"; o
                  login com senha abaixo continua igual (Turnstile, trava). */}
              <a
                href="/painel/login/leadforge?via=google"
                onClick={() => setOpeningGoogle(true)}
                aria-busy={openingGoogle}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#747775] bg-neutral-white px-3 py-2 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark focus-visible:ring-offset-2"
              >
                <GoogleMark />
                {openingGoogle ? "Abrindo o Google…" : "Continuar com o Google"}
              </a>
              <div className="flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-gray-200" />
                <span className="text-xs text-legis-muted">ou com e-mail</span>
                <span className="h-px flex-1 bg-gray-200" />
              </div>
            </div>
          ) : null}

          <form
            method="post"
            action="/api/auth/login"
            onSubmit={handleSubmit}
            className="space-y-3"
          >
            <div>
              <label
                htmlFor="email"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 focus:border-transparent focus:ring-2 focus:ring-secondary-dark"
                  placeholder="seu@email.com"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Senha
              </label>
              <PasswordInput
                leadingIcon={
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                }
                id="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-gray-300 py-2 pl-10 focus:border-transparent focus:ring-2 focus:ring-secondary-dark"
                placeholder="••••••••"
              />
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
              label="Permanecer logado"
              hint="A sessão dura 10 dias. Depois disso, é preciso entrar de novo."
            />
            {stayLoggedIn ? (
              <input type="hidden" name="stayLoggedIn" value="1" />
            ) : null}

            <div
              className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden"
              aria-hidden="true"
            >
              <label htmlFor="website">Site</label>
              <input
                id="website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                defaultValue=""
              />
            </div>

            {TURNSTILE_SITE_KEY ? (
              <div ref={turnstileHost} className="h-[65px] overflow-hidden" />
            ) : null}

            <Button
              type="submit"
              size="md"
              fullWidth
              loading={loading}
              className="min-h-11"
            >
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
          <p className="mt-3 text-center text-sm">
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
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block text-sm font-medium leading-tight text-gray-800"
        >
          {label}
        </label>
        <p className="text-xs leading-tight text-legis-muted">{hint}</p>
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

/** "G" oficial do Google (diretrizes de marca), decorativo. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="h-5 w-5 shrink-0">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

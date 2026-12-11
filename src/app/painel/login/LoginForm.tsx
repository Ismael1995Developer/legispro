"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import Switch from "@/components/ui/switch";
import { BRAND } from "@/config/brand";
import {
  LoginHumanCheck,
  sendLoginRequest,
  type LoginSendResult,
} from "@/lib/security/login-human-check";
import { mountLoginTurnstile } from "@/lib/security/turnstile-client";

const TURNSTILE_SITE_KEY = (
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""
).trim();

const HUMAN_MISSING = "Confirme que você é uma pessoa antes de entrar.";
const HUMAN_RENEWING = "Aguarde a verificação humana e tente de novo.";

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
  const turnstileHost = useRef<HTMLDivElement>(null);
  const humanCheck = useRef(new LoginHumanCheck(Boolean(TURNSTILE_SITE_KEY)));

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
      if (result.data.locked === true) setNeedsCode(true);
      setError(result.data.error || "Não foi possível reenviar o código.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-dvh items-center justify-center overflow-hidden bg-gradient-to-br from-legis-navy to-legis-blue px-4 py-3">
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
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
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
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 focus:border-transparent focus:ring-2 focus:ring-secondary-dark"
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

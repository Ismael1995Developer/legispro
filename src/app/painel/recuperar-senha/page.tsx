"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { KeyRound, Loader2, Mail } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { BRAND } from "@/config/brand";

type Step = "email" | "code" | "done";

export default function RecuperarSenhaPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  async function post(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
    };
    return { ok: res.ok, data };
  }

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const { ok, data } = await post("/api/auth/password-reset/request", {
        email,
      });
      if (!ok) {
        setError(data.error || "Não foi possível enviar o código.");
        return;
      }
      setInfo(data.message || "Enviamos um código para o seu e-mail.");
      setStep("code");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("A nova senha deve ter ao menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As senhas não conferem.");
      return;
    }
    setLoading(true);
    try {
      const { ok, data } = await post("/api/auth/password-reset/confirm", {
        email,
        code,
        newPassword,
      });
      if (!ok) {
        setError(data.error || "Não foi possível redefinir a senha.");
        return;
      }
      setStep("done");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="flex min-h-[100vh] items-center justify-center bg-gradient-to-br from-legis-navy to-legis-blue px-4 py-16">
      {/* bg-neutral-white: ver o comentário na tela de login. */}
      <div className="w-full max-w-md rounded-2xl border-t-4 border-secondary bg-neutral-white p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <Image
            src={BRAND.logo}
            alt="Legispro — Sistema Jurídico"
            width={BRAND.logoWidth}
            height={BRAND.logoHeight}
            className="mx-auto mb-2 h-28 w-auto"
          />
          <h1 className="text-2xl font-bold text-gray-900">Recuperar senha</h1>
        </div>

        {step === "email" && (
          <form onSubmit={requestCode} className="space-y-4" noValidate>
            <p className="text-sm text-gray-600">
              Informe o e-mail da sua conta. Enviaremos um código de 6 dígitos
              para confirmar que ele é seu.
            </p>
            <label className="block text-sm font-medium text-gray-700">
              E-mail
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </div>
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading || !email}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-semibold text-white disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Enviar código
            </button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={confirm} className="space-y-4" noValidate>
            {info && <p className="text-sm text-gray-600">{info}</p>}
            <label className="block text-sm font-medium text-gray-700">
              Código recebido por e-mail
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className={`${inputClass} mt-1 text-center text-xl tracking-[0.4em]`}
              />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Nova senha
              <PasswordInput
                leadingIcon={
                  <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-gray-400" />
                }
                wrapperClassName="mt-1"
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={`${inputClass} pl-9`}
              />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Confirmar nova senha
              <PasswordInput
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputClass}
                wrapperClassName="mt-1"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-semibold text-white disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Redefinir senha
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setCode("");
                setError("");
              }}
              className="w-full text-sm text-gray-500 underline"
            >
              Pedir um novo código
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <p role="status" className="text-gray-700">
              Senha redefinida. Já pode entrar com a nova senha.
            </p>
            <Link
              href="/painel/login"
              className="inline-block rounded-lg bg-primary px-4 py-2.5 font-semibold text-white"
            >
              Ir para o login
            </Link>
          </div>
        )}

        {step !== "done" && (
          <p className="mt-6 text-center text-sm">
            <Link href="/painel/login" className="text-gray-500 underline">
              Voltar ao login
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

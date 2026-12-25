"use client";

/**
 * "Definir minha senha" — destino do botão do e-mail de boas-vindas do
 * titular. O token vem no fragmento (`#t=`), que o navegador não envia ao
 * servidor; a página o lê, apaga da barra de endereço e o manda só no corpo do
 * POST. Mesma API e mesmas garantias da recuperação de senha.
 */
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { KeyRound, Loader2 } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { BRAND } from "@/config/brand";

type Step = "loading" | "form" | "missing" | "done";

export default function DefinirSenhaPage() {
  const [step, setStep] = useState<Step>("loading");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get("t") ?? "";
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
    setToken(value);
    setStep(value ? "form" : "missing");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("A senha deve ter ao menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As senhas não conferem.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Não foi possível definir a senha.");
        return;
      }
      setToken("");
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
          <h1 className="text-2xl font-bold text-gray-900">
            Definir minha senha
          </h1>
        </div>

        {step === "loading" && (
          <p className="flex items-center justify-center gap-2 text-sm text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </p>
        )}

        {step === "missing" && (
          <div className="space-y-4 text-center">
            <p role="alert" className="text-sm text-gray-700">
              Este link está incompleto. Abra o botão “Definir minha senha” do
              e-mail de novo ou peça um código em “Esqueci minha senha”.
            </p>
            <Link
              href="/painel/recuperar-senha"
              className="inline-block rounded-lg bg-primary px-4 py-2.5 font-semibold text-white"
            >
              Esqueci minha senha
            </Link>
          </div>
        )}

        {step === "form" && (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <p className="text-sm text-gray-600">
              Crie a senha que você vai usar para entrar no LegisPro.
            </p>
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
              <span className="mt-1 block text-xs font-normal text-gray-500">
                Mínimo de 8 caracteres.
              </span>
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
              disabled={loading || !newPassword || !confirmPassword}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-semibold text-white disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Definir senha
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <p role="status" className="text-gray-700">
              Senha definida. Já pode entrar com o seu e-mail e a nova senha.
            </p>
            <Link
              href="/painel/login"
              className="inline-block rounded-lg bg-primary px-4 py-2.5 font-semibold text-white"
            >
              Ir para o login
            </Link>
          </div>
        )}

        {step !== "done" && step !== "missing" && (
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

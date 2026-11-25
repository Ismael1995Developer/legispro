/**
 * Mensagem de retorno (erro/sucesso) das telas de recorrência.
 * O erro usa borda rosa; o CSS global troca esse aviso para vermelho forte,
 * borda branca e texto branco.
 */
export function FeedbackMessage({
  tone,
  children,
  className = "",
}: {
  tone: "error" | "success";
  children: React.ReactNode;
  className?: string;
}) {
  const error = tone === "error";
  return (
    <p
      role={error ? "alert" : "status"}
      className={`rounded-lg border px-3 py-2 text-sm ${
        error
          ? "border-rose-200 bg-rose-50 text-rose-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      } ${className}`}
    >
      {children}
    </p>
  );
}

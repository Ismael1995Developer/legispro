"use client";

import { useEffect, useState } from "react";
import { Loader2, ExternalLink, FileText, Megaphone } from "lucide-react";
import type { Publicacao } from "@/lib/djen/client";

const WHATSAPP_ICON =
  "M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.86 9.86 0 001.51 5.26l-.999 3.648 3.488-.916zm5.812-4.815c-.075-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z";

function shareWhatsApp(p: Publicacao) {
  const msg =
    `*${p.tipo}* — Processo ${p.processo}\n` +
    `${p.tribunal}${p.orgao ? ` · ${p.orgao}` : ""}\n` +
    `Disponibilizado em ${p.dateLabel}\n\n` +
    `${p.text.slice(0, 600)}${p.text.length > 600 ? "…" : ""}` +
    (p.link ? `\n\n${p.link}` : "");
  window.open(
    `https://wa.me/?text=${encodeURIComponent(msg)}`,
    "_blank",
    "noopener,noreferrer",
  );
}

export default function AtualizacoesProcessuais() {
  const [tab, setTab] = useState<"mov" | "pub">("pub");
  const [pubs, setPubs] = useState<Publicacao[] | null>(null);

  useEffect(() => {
    if (tab !== "pub" || pubs !== null) return;
    fetch("/api/painel/publicacoes")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPubs(d?.publicacoes ?? []))
      .catch(() => setPubs([]));
  }, [tab, pubs]);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold text-gray-900">
          Atualizações processuais
        </h2>
        <div className="flex gap-1 text-xs">
          <button
            onClick={() => setTab("mov")}
            className={`px-3 py-1 rounded-lg font-medium ${
              tab === "mov"
                ? "bg-primary text-white"
                : "text-gray-500 hover:bg-gray-100"
            }`}
          >
            Movimentações
          </button>
          <button
            onClick={() => setTab("pub")}
            className={`px-3 py-1 rounded-lg font-medium ${
              tab === "pub"
                ? "bg-primary text-white"
                : "text-gray-500 hover:bg-gray-100"
            }`}
          >
            Publicações / Intimações
          </button>
        </div>
      </div>

      {tab === "mov" ? (
        <div className="text-sm text-gray-400 flex flex-col items-center gap-2 py-8 text-center">
          <Megaphone className="w-6 h-6" />
          <p>
            Acompanhamento de movimentações por processo requer um provedor de
            andamentos. Em breve.
          </p>
        </div>
      ) : pubs === null ? (
        <div className="flex items-center gap-2 text-gray-400 py-8 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Buscando no DJEN…
        </div>
      ) : pubs.length === 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">
          Nenhuma publicação encontrada para a OAB.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {pubs.map((p) => (
            <li key={p.id} className="py-3 flex items-start gap-3">
              <FileText className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800">
                  {p.tipo}
                  <span className="text-gray-400 font-normal">
                    {" "}
                    · {p.processo}
                  </span>
                </p>
                <p className="text-xs text-gray-400">
                  {p.tribunal}
                  {p.orgao ? ` · ${p.orgao}` : ""} · {p.dateLabel}
                </p>
                {p.text && (
                  <p className="text-xs text-gray-600 mt-1 line-clamp-2">
                    {p.text}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => shareWhatsApp(p)}
                  title="Compartilhar no WhatsApp"
                  className="p-1.5 text-gray-400 hover:text-emerald-600"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                    <path d={WHATSAPP_ICON} />
                  </svg>
                </button>
                {p.link && (
                  <a
                    href={p.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir no tribunal"
                    className="p-1.5 text-gray-400 hover:text-primary"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

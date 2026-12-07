"use client";

/**
 * Configurações → Documentos e identidade visual. Padrão do escritório para
 * todo documento gerado: dados do timbrado (que também alimentam
 * `{{nome_escritorio}}`, `{{oab}}`…), logotipo e identidade visual. A
 * prévia ao lado usa a mesma diagramação do PDF.
 */
import { useMemo, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MaskedInput, masks } from "@/components/ui/MaskedInput";
import { DEFAULT_FORMAT } from "@/lib/documentos/format-options";
import {
  DEFAULT_BRANDING,
  type DocumentBranding,
} from "@/lib/documentos/branding";
import {
  EMPTY_OFFICE_IDENTITY,
  type OfficeIdentity,
} from "@/lib/documentos/identidade";
import { LOGO_MAX_BYTES, LOGO_MIME_TYPES } from "@/lib/documentos/logo-image";
import DocumentBrandingSettings from "./DocumentBrandingSettings";
import DocumentPreview from "./DocumentPreview";
import {
  primeDocumentIdentity,
  useDocumentIdentity,
  type DocumentIdentityView,
} from "./document-identity-client";
import { useDocumentLayout } from "./use-document-layout";

const SOURCE_HINT: Record<string, string> = {
  escritorio: "nome do cadastro do escritório",
  oab: "primeira OAB cadastrada",
  unidade: "unidade principal",
};

type Field = {
  key: keyof OfficeIdentity;
  label: string;
  placeholder: string;
  className?: string;
};

const FIELDS: Field[] = [
  {
    key: "name",
    label: "Nome do escritório",
    placeholder: "Nome do escritório",
  },
  {
    key: "lawyerName",
    label: "Advogado(a) que assina por padrão",
    placeholder: "Nome de quem assina",
  },
  { key: "oab", label: "OAB", placeholder: "OAB/UF 000.000" },
  { key: "cnpj", label: "CNPJ", placeholder: "00.000.000/0000-00" },
  {
    key: "address",
    label: "Endereço",
    placeholder: "Rua, número, sala, bairro",
    className: "sm:col-span-2",
  },
  { key: "city", label: "Cidade", placeholder: "Cidade" },
  { key: "state", label: "UF", placeholder: "UF" },
  { key: "phone", label: "Telefone", placeholder: "(00) 00000-0000" },
  { key: "email", label: "E-mail", placeholder: "contato@escritorio.com.br" },
];

/** Texto fictício da prévia: mostra cabeçalho, corpo, assinatura e rodapé. */
const SAMPLE = `PROCURAÇÃO

OUTORGANTE: Nome do Cliente, nacionalidade, estado civil, profissão, inscrito(a) no CPF sob nº 000.000.000-00, residente e domiciliado(a) no endereço do cadastro.

OUTORGADO: {{nome_advogado}}, inscrito(a) na {{oab}}, com escritório profissional em {{endereco_escritorio}}.

PODERES: Texto de exemplo para mostrar como o corpo do documento ocupa a página, com alinhamento, margens e espaçamento definidos aqui. Os documentos de verdade usam o texto dos seus modelos, sem alteração.

{{local_data}}


_________________________________
Nome do Cliente
OUTORGANTE`;

type Message = { ok: boolean; text: string } | null;

export default function DocumentosIdentidadePagina() {
  const { identity: loaded, error } = useDocumentIdentity();
  const [view, setView] = useState<DocumentIdentityView | null>(null);
  const [form, setForm] = useState<OfficeIdentity | null>(null);
  const [branding, setBranding] = useState<DocumentBranding | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const current = view ?? loaded;
  const currentForm = form ?? current?.profile ?? EMPTY_OFFICE_IDENTITY;
  const currentBranding = branding ?? current?.branding ?? DEFAULT_BRANDING;

  const apply = (next: DocumentIdentityView) => {
    setView(next);
    setForm(next.profile);
    setBranding(next.branding);
    primeDocumentIdentity(next);
  };

  // Prévia: o que está no formulário; o deduzido onde estiver vazio.
  const previewIdentity = useMemo(() => {
    const out: OfficeIdentity = { ...currentForm };
    if (current) {
      for (const { key } of FIELDS) {
        if (!out[key] && current.resolved.sources[key] !== "perfil") {
          out[key] = current.resolved[key];
        }
      }
    }
    return out;
  }, [currentForm, current]);

  const sample = useMemo(() => {
    const city = previewIdentity.city || "Cidade";
    return SAMPLE.replace(
      "{{nome_advogado}}",
      previewIdentity.lawyerName || "Nome do(a) advogado(a)",
    )
      .replace("{{oab}}", previewIdentity.oab || "OAB/UF 000.000")
      .replace(
        "{{endereco_escritorio}}",
        [previewIdentity.address, previewIdentity.city, previewIdentity.state]
          .filter(Boolean)
          .join(", ") || "endereço do escritório",
      )
      .replace("{{local_data}}", `${city}, data da emissão`);
  }, [previewIdentity]);

  const layout = useDocumentLayout(
    current
      ? {
          title: "Prévia",
          content: sample,
          format: DEFAULT_FORMAT,
          branding: currentBranding,
          identity: previewIdentity,
          logo: current.logo,
        }
      : null,
  );

  async function send(
    url: string,
    init: RequestInit,
    okText: string,
    setBusy: (b: boolean) => void,
  ) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, init);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setMessage({
          ok: false,
          text: data?.error ?? "Não foi possível salvar.",
        });
        return;
      }
      apply(data as DocumentIdentityView);
      setMessage({ ok: true, text: okText });
    } catch {
      setMessage({ ok: false, text: "Erro de rede. Tente de novo." });
    } finally {
      setBusy(false);
    }
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    void send(
      "/api/painel/documentos/identidade",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity: currentForm,
          branding: currentBranding,
        }),
      },
      "Salvo. Os próximos documentos já saem com esta identidade; os já emitidos não mudam.",
      setSaving,
    );
  }

  function upload(file: File) {
    setMessage(null);
    if (!(LOGO_MIME_TYPES as readonly string[]).includes(file.type)) {
      setMessage({ ok: false, text: "Use um arquivo PNG ou JPG." });
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      setMessage({ ok: false, text: "Logotipo muito grande (máximo 1 MB)." });
      return;
    }
    const body = new FormData();
    body.append("file", file);
    void send(
      "/api/painel/documentos/identidade/logo",
      { method: "POST", body },
      "Logotipo atualizado.",
      setUploading,
    ).finally(() => {
      if (fileRef.current) fileRef.current.value = "";
    });
  }

  if (error && !current) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {error}
      </p>
    );
  }
  if (!current) return <p className="text-sm text-gray-600">Carregando…</p>;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
      <form onSubmit={save} className="min-w-0 space-y-6" noValidate>
        <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-gray-900">Logotipo</h2>
          <p className="mt-1 text-sm text-gray-600">
            PNG ou JPG, até 1 MB, de 32 a 4000 px. Sai proporcional, sem
            distorcer; fundo transparente fica melhor. Sem logotipo, o documento
            sai limpo.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="flex h-20 w-40 items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50">
              {current.logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- data: URL do banco do escritório
                <img
                  src={current.logo.dataUrl}
                  alt="Logotipo atual do escritório"
                  className="max-h-16 max-w-36 object-contain"
                />
              ) : (
                <span className="text-xs text-gray-500">Sem logotipo</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                id="documentos-logo"
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) upload(file);
                }}
              />
              <Button
                variant="outline"
                size="sm"
                loading={uploading}
                leftIcon={<ImagePlus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => fileRef.current?.click()}
              >
                {current.logo ? "Substituir logotipo" : "Enviar logotipo"}
              </Button>
              {current.logo && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={uploading}
                  leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                  onClick={() =>
                    void send(
                      "/api/painel/documentos/identidade/logo",
                      { method: "DELETE" },
                      "Logotipo removido. Os documentos saem sem imagem.",
                      setUploading,
                    )
                  }
                >
                  Remover
                </Button>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-gray-900">
            Dados do timbrado
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Preenchem o cabeçalho, o rodapé e as variáveis{" "}
            <code className="text-xs">{"{{nome_escritorio}}"}</code>,{" "}
            <code className="text-xs">{"{{endereco_escritorio}}"}</code> e
            afins. Campo vazio usa o que já está no cadastro, quando houver.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => {
              const id = `identidade-${field.key}`;
              const source = current.resolved.sources[field.key];
              const deduced =
                !currentForm[field.key] && source && source !== "perfil"
                  ? current.resolved[field.key]
                  : "";
              const hint = deduced
                ? `Em branco: usa "${deduced}" (${SOURCE_HINT[source] ?? "cadastro"}).`
                : undefined;
              const common = {
                id,
                label: field.label,
                placeholder: deduced || field.placeholder,
                value: currentForm[field.key],
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  setForm({ ...currentForm, [field.key]: e.target.value }),
              };
              return (
                <div key={field.key} className={field.className}>
                  {field.key === "cnpj" ? (
                    <MaskedInput {...common} mask={masks.cnpj} />
                  ) : (
                    <Input
                      {...common}
                      type={field.key === "email" ? "email" : "text"}
                      maxLength={field.key === "state" ? 2 : undefined}
                      autoComplete="off"
                      aria-describedby={hint ? `${id}-dica` : undefined}
                    />
                  )}
                  {hint && (
                    <p id={`${id}-dica`} className="mt-1 text-xs text-gray-600">
                      {hint}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-gray-900">
            Identidade visual padrão
          </h2>
          <p className="mt-1 mb-4 text-sm text-gray-600">
            Vale para todo documento novo. No gerador dá para ajustar um
            documento específico sem mudar este padrão.
          </p>
          <DocumentBrandingSettings
            value={currentBranding}
            onChange={setBranding}
            hasLogo={Boolean(current.logo)}
            idPrefix="padrao"
          />
        </section>

        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={`rounded-lg border px-3 py-2 text-sm ${
              message.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {message.text}
          </p>
        )}

        <Button type="submit" loading={saving}>
          Salvar identidade
        </Button>
      </form>

      <aside
        aria-labelledby="identidade-previa"
        className="min-w-0 xl:sticky xl:top-20 xl:self-start"
      >
        <h2
          id="identidade-previa"
          className="text-sm font-semibold text-gray-700"
        >
          Prévia (texto fictício)
        </h2>
        <p className="mb-2 text-xs text-gray-600">
          A mesma diagramação do PDF: o que aparece aqui é o que sai no papel.
        </p>
        {layout && (
          <DocumentPreview
            layout={layout}
            logoUrl={current.logo?.dataUrl ?? null}
            maxPages={1}
            label="Prévia da identidade visual"
          />
        )}
      </aside>
    </div>
  );
}

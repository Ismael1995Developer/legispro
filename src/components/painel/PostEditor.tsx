"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Loader2,
  ImagePlus,
  Eye,
  Pencil,
  Bold,
  Heading,
  List,
  Link as LinkIcon,
} from "lucide-react";
import { blogCategories } from "@/data/blogCategories";
import { Select } from "@/components/ui/Select";

export interface PostEditorData {
  id?: number;
  title: string;
  slug?: string;
  excerpt: string;
  content: string;
  coverImage?: string | null;
  category: string;
  tags: string[];
  status: string;
  featured: boolean;
  authorId?: number;
}

interface PostEditorProps {
  mode: "create" | "edit";
  initial?: PostEditorData;
  /** Só quem enxerga todos os artigos (escopo ALL) pode reatribuir autoria —
   * a API rejeita a troca vinda de quem tem escopo SELF, então o seletor nem
   * aparece nesse caso. */
  canChangeAuthor?: boolean;
}

interface AuthorOption {
  id: number;
  name: string;
  email: string;
}

const categoryOptions = blogCategories.filter((c) => c.id !== "todos");

export default function PostEditor({
  mode,
  initial,
  canChangeAuthor = false,
}: PostEditorProps) {
  const router = useRouter();
  const contentRef = useRef<HTMLTextAreaElement>(null);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [excerpt, setExcerpt] = useState(initial?.excerpt ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [coverImage, setCoverImage] = useState(initial?.coverImage ?? "");
  const [category, setCategory] = useState(
    initial?.category ?? categoryOptions[0]?.name ?? "",
  );
  const [tagsInput, setTagsInput] = useState((initial?.tags ?? []).join(", "));
  const [status, setStatus] = useState(initial?.status ?? "DRAFT");
  const [featured, setFeatured] = useState(initial?.featured ?? false);
  const [authorId, setAuthorId] = useState(
    initial?.authorId ? String(initial.authorId) : "",
  );
  const [authors, setAuthors] = useState<AuthorOption[]>([]);

  const [tab, setTab] = useState<"write" | "preview">("write");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canChangeAuthor) return;
    fetch("/api/painel/usuarios/basico")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAuthors(d?.users ?? []))
      .catch(() => {});
  }, [canChangeAuthor]);

  async function uploadFile(file: File): Promise<string | null> {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/painel/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Falha no upload da imagem.");
      return null;
    }
    return data.url as string;
  }

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingCover(true);
    const url = await uploadFile(file);
    setUploadingCover(false);
    if (url) setCoverImage(url);
  };

  const insertAtCursor = (text: string) => {
    const el = contentRef.current;
    if (!el) {
      setContent((c) => c + text);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = content.slice(0, start) + text + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + text.length;
    });
  };

  const handleInlineImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingInline(true);
    const url = await uploadFile(file);
    setUploadingInline(false);
    if (url) insertAtCursor(`\n\n![${file.name}](${url})\n\n`);
    e.target.value = "";
  };

  const wrapSelection = (before: string, after = before) => {
    const el = contentRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || "texto";
    const next =
      content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => el.focus());
  };

  const handleSubmit = async (publish?: boolean) => {
    setError("");
    if (!title.trim() || !content.trim()) {
      setError("Preencha ao menos o título e o conteúdo.");
      return;
    }
    setSaving(true);

    const finalStatus =
      publish === undefined ? status : publish ? "PUBLISHED" : "DRAFT";

    const payload = {
      title: title.trim(),
      slug: slug.trim() || undefined,
      excerpt: excerpt.trim(),
      content,
      coverImage: coverImage || null,
      category,
      tags: tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      status: finalStatus,
      featured,
      ...(canChangeAuthor && authorId ? { authorId: Number(authorId) } : {}),
    };

    const url =
      mode === "create"
        ? "/api/painel/posts"
        : `/api/painel/posts/${initial?.id}`;
    const method = mode === "create" ? "POST" : "PUT";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);

    if (res.ok) {
      router.push("/painel");
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Não foi possível salvar o artigo.");
    }
  };

  const inputCls =
    "w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          {mode === "create" ? "Novo artigo" : "Editar artigo"}
        </h1>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        {/* Coluna principal */}
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Título *
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputCls}
                placeholder="Ex.: Seus direitos na rescisão de contrato"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Resumo (aparece nos cards e no Google)
              </label>
              <textarea
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                rows={2}
                className={inputCls}
                placeholder="Uma ou duas frases resumindo o artigo."
              />
            </div>
          </div>

          {/* Editor de conteúdo */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => wrapSelection("**")}
                  title="Negrito"
                  className="p-2 text-gray-500 hover:bg-gray-100 rounded"
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertAtCursor("\n## Subtítulo\n")}
                  title="Título"
                  className="p-2 text-gray-500 hover:bg-gray-100 rounded"
                >
                  <Heading className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertAtCursor("\n- item\n")}
                  title="Lista"
                  className="p-2 text-gray-500 hover:bg-gray-100 rounded"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => wrapSelection("[", "](https://)")}
                  title="Link"
                  className="p-2 text-gray-500 hover:bg-gray-100 rounded"
                >
                  <LinkIcon className="w-4 h-4" />
                </button>
                <label
                  title="Inserir imagem no texto"
                  className="p-2 text-gray-500 hover:bg-gray-100 rounded cursor-pointer"
                >
                  {uploadingInline ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleInlineImage}
                  />
                </label>
              </div>

              <div className="flex items-center gap-1 text-sm">
                <button
                  type="button"
                  onClick={() => setTab("write")}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded ${
                    tab === "write"
                      ? "bg-gray-100 text-gray-900"
                      : "text-gray-500"
                  }`}
                >
                  <Pencil className="w-4 h-4" /> Escrever
                </button>
                <button
                  type="button"
                  onClick={() => setTab("preview")}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded ${
                    tab === "preview"
                      ? "bg-gray-100 text-gray-900"
                      : "text-gray-500"
                  }`}
                >
                  <Eye className="w-4 h-4" /> Pré-visualizar
                </button>
              </div>
            </div>

            {tab === "write" ? (
              <textarea
                ref={contentRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={20}
                className="w-full px-4 py-3 font-mono text-sm focus:outline-none resize-y"
                placeholder={
                  "Escreva o artigo usando Markdown.\n\n## Subtítulo\n\nParágrafo de texto. Use **negrito** e listas:\n\n- ponto 1\n- ponto 2"
                }
              />
            ) : (
              <div className="prose prose-lg max-w-none p-6 min-h-[200px]">
                {content.trim() ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {content}
                  </ReactMarkdown>
                ) : (
                  <p className="text-gray-400">Nada para pré-visualizar.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Coluna lateral — metadados */}
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Publicação</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Status
              </label>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                placeholder=""
              >
                <option value="DRAFT">Rascunho</option>
                <option value="PUBLISHED">Publicado</option>
              </Select>
            </div>

            {canChangeAuthor && mode === "edit" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Autor
                </label>
                <Select
                  value={authorId}
                  onChange={(e) => setAuthorId(e.target.value)}
                  placeholder="Selecione o autor…"
                >
                  {authors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-xs text-gray-400">
                  Aparece como assinatura do artigo no blog.
                </p>
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="rounded"
              />
              Destacar na página do blog
            </label>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                disabled={saving}
                className="w-full bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Publicar
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                disabled={saving}
                className="w-full border border-gray-300 text-gray-700 py-2.5 rounded-lg font-semibold hover:bg-gray-50 transition-colors disabled:opacity-60"
              >
                Salvar rascunho
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Imagem de capa</h2>
            {coverImage ? (
              <div className="relative w-full h-40 rounded-lg overflow-hidden bg-gray-100">
                <Image
                  src={coverImage}
                  alt="Capa"
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : (
              <div className="w-full h-40 rounded-lg border border-dashed border-gray-300 flex items-center justify-center text-gray-400 text-sm">
                Sem imagem
              </div>
            )}
            <label className="block">
              <span className="sr-only">Enviar imagem de capa</span>
              <div className="inline-flex items-center gap-2 text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 rounded-lg cursor-pointer">
                {uploadingCover ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4" />
                )}
                {uploadingCover ? "Enviando..." : "Enviar imagem"}
              </div>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleCoverChange}
              />
            </label>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Organização</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Categoria
              </label>
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder=""
              >
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tags (separadas por vírgula)
              </label>
              <input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className={inputCls}
                placeholder="rescisão, clt, direitos"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                URL personalizada (slug)
              </label>
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className={inputCls}
                placeholder="gerado automaticamente do título"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

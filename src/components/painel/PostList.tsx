"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Pencil,
  Trash2,
  ExternalLink,
  PlusCircle,
  FileText,
  CheckCircle2,
  FileEdit,
} from "lucide-react";

export interface PanelPost {
  id: number;
  title: string;
  slug: string;
  status: string;
  category: string;
  updatedAt: string;
  author: string;
}

function StatusBadge({ status }: { status: string }) {
  const published = status === "PUBLISHED";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
        published
          ? "bg-green-100 text-green-800"
          : "bg-yellow-100 text-yellow-800"
      }`}
    >
      {published ? "Publicado" : "Rascunho"}
    </span>
  );
}

function StatCard({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
      <div
        className={`w-10 h-10 rounded-lg flex items-center justify-center ${accent}`}
      >
        {icon}
      </div>
      <div className="leading-tight">
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-xs text-gray-500">{label}</p>
      </div>
    </div>
  );
}

export default function PostList({ posts }: { posts: PanelPost[] }) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const publishedCount = posts.filter((p) => p.status === "PUBLISHED").length;
  const draftCount = posts.length - publishedCount;

  const handleDelete = async (post: PanelPost) => {
    if (
      !confirm(
        `Excluir o artigo "${post.title}"? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }
    setDeletingId(post.id);
    const res = await fetch(`/api/painel/posts/${post.id}`, {
      method: "DELETE",
    });
    setDeletingId(null);
    if (res.ok) {
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Não foi possível excluir o artigo.");
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Meus artigos</h1>
          <p className="text-gray-500 text-sm">
            {posts.length} {posts.length === 1 ? "artigo" : "artigos"}
          </p>
        </div>
        <Link
          href="/painel/posts/novo"
          className="inline-flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors"
        >
          <PlusCircle className="w-5 h-5" />
          Novo artigo
        </Link>
      </div>

      {/* Estatísticas */}
      {posts.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          <StatCard
            icon={<FileText className="w-5 h-5 text-primary" />}
            label="Total de artigos"
            value={posts.length}
            accent="bg-primary/10"
          />
          <StatCard
            icon={<CheckCircle2 className="w-5 h-5 text-green-600" />}
            label="Publicados"
            value={publishedCount}
            accent="bg-green-100"
          />
          <StatCard
            icon={<FileEdit className="w-5 h-5 text-yellow-600" />}
            label="Rascunhos"
            value={draftCount}
            accent="bg-yellow-100"
          />
        </div>
      )}

      {posts.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-gray-300 p-12 text-center">
          <p className="text-gray-500 mb-4">
            Você ainda não criou nenhum artigo.
          </p>
          <Link
            href="/painel/posts/novo"
            className="inline-flex items-center gap-2 text-primary font-semibold hover:text-primary-dark"
          >
            <PlusCircle className="w-5 h-5" />
            Criar o primeiro artigo
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Título</th>
                <th className="px-4 py-3 font-medium hidden md:table-cell">
                  Categoria
                </th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {posts.map((post) => (
                <tr key={post.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900 line-clamp-1">
                      {post.title}
                    </p>
                    <p className="text-xs text-gray-400">por {post.author}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600 hidden md:table-cell">
                    {post.category}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={post.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {post.status === "PUBLISHED" && (
                        <a
                          href={`/blog/${post.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Ver no blog"
                          className="p-2 text-gray-400 hover:text-primary rounded-lg hover:bg-gray-100"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <Link
                        href={`/painel/posts/${post.id}/editar`}
                        title="Editar"
                        className="p-2 text-gray-400 hover:text-primary rounded-lg hover:bg-gray-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </Link>
                      <button
                        onClick={() => handleDelete(post)}
                        disabled={deletingId === post.id}
                        title="Excluir"
                        className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100 disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

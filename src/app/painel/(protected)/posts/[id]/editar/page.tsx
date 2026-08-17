import { notFound, redirect } from "next/navigation";
import { getCurrentUser, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PostEditor, {
  type PostEditorData,
} from "@/components/painel/PostEditor";

export const dynamic = "force-dynamic";

interface EditarArtigoPageProps {
  params: Promise<{ id: string }>;
}

function parseTags(tags: string): string[] {
  try {
    const parsed = JSON.parse(tags);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export default async function EditarArtigoPage({
  params,
}: EditarArtigoPageProps) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return null;

  let scope: string;
  try {
    ({ scope } = await requirePermission("articles", "EDIT"));
  } catch {
    redirect("/painel");
  }

  const post = await prisma.post.findUnique({ where: { id: Number(id) } });
  if (!post) notFound();
  if (scope !== "ALL" && post.authorId !== user.id) {
    redirect("/painel");
  }

  const initial: PostEditorData = {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    content: post.content,
    coverImage: post.coverImage,
    category: post.category,
    tags: parseTags(post.tags),
    status: post.status,
    featured: post.featured,
    authorId: post.authorId,
  };

  // Só escopo ALL pode reatribuir autoria — mesma regra que a API aplica no
  // PUT; aqui é só para não mostrar um campo que seria rejeitado.
  return (
    <PostEditor
      mode="edit"
      initial={initial}
      canChangeAuthor={scope === "ALL"}
    />
  );
}

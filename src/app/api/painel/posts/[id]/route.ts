import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { slugify, estimateReadTime } from "@/lib/blog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function getOwnedPost(id: number, userId: number, scope: string) {
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) return { error: "Artigo não encontrado.", status: 404 as const };
  if (scope !== "ALL" && post.authorId !== userId) {
    return {
      error: "Você não tem permissão sobre este artigo.",
      status: 403 as const,
    };
  }
  return { post };
}

async function uniqueSlug(base: string, ignoreId: number): Promise<string> {
  const root = slugify(base) || "artigo";
  let slug = root;
  let i = 2;
  while (true) {
    const existing = await prisma.post.findUnique({ where: { slug } });
    if (!existing || existing.id === ignoreId) return slug;
    slug = `${root}-${i++}`;
  }
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("articles", "VIEW");
    const { id } = await params;
    const result = await getOwnedPost(Number(id), user.id, scope);
    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }
    return NextResponse.json({ post: result.post });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("articles", "EDIT");
    const { id } = await params;
    const numId = Number(id);
    const result = await getOwnedPost(numId, user.id, scope);
    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }
    const current = result.post;
    const body = await req.json();

    const title = String(body.title ?? current.title).trim();
    const content = String(body.content ?? current.content).trim();
    if (!title || !content) {
      return NextResponse.json(
        { error: "Título e conteúdo são obrigatórios." },
        { status: 400 },
      );
    }

    const tags: string[] = Array.isArray(body.tags)
      ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : JSON.parse(current.tags || "[]");

    const status = body.status
      ? body.status === "PUBLISHED"
        ? "PUBLISHED"
        : "DRAFT"
      : current.status;

    // Recalcula slug somente se enviado explicitamente
    const slug = body.slug ? await uniqueSlug(body.slug, numId) : current.slug;

    // Troca de autor: só quem enxerga TODOS os artigos (scope ALL) pode
    // reatribuir. Com escopo SELF, permitir isso deixaria o autor "passar" o
    // próprio artigo para outra pessoa e perder o acesso a ele — ou pior,
    // assumir artigo alheio. Autor precisa existir e estar ativo.
    let authorId = current.authorId;
    if (body.authorId !== undefined && Number(body.authorId) !== authorId) {
      if (scope !== "ALL") {
        return NextResponse.json(
          { error: "Você não tem permissão para alterar o autor do artigo." },
          { status: 403 },
        );
      }
      const nextAuthor = await prisma.user.findUnique({
        where: { id: Number(body.authorId) },
        select: { id: true, active: true },
      });
      if (!nextAuthor || !nextAuthor.active) {
        return NextResponse.json(
          { error: "Autor inválido ou inativo." },
          { status: 400 },
        );
      }
      authorId = nextAuthor.id;
    }

    // Define publishedAt ao publicar pela primeira vez
    const publishedAt =
      status === "PUBLISHED" ? (current.publishedAt ?? new Date()) : null;

    const post = await prisma.post.update({
      where: { id: numId },
      data: {
        slug,
        title,
        excerpt: String(body.excerpt ?? current.excerpt),
        content,
        coverImage:
          body.coverImage !== undefined
            ? body.coverImage || null
            : current.coverImage,
        category: String(body.category ?? current.category),
        tags: JSON.stringify(tags),
        status,
        featured:
          body.featured !== undefined
            ? Boolean(body.featured)
            : current.featured,
        readTime: body.readTime
          ? String(body.readTime)
          : estimateReadTime(content),
        publishedAt,
        authorId,
      },
    });

    return NextResponse.json({ post });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("articles", "DELETE");
    const { id } = await params;
    const numId = Number(id);
    const result = await getOwnedPost(numId, user.id, scope);
    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }
    await prisma.post.delete({ where: { id: numId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

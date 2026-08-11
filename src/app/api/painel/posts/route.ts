import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { slugify, estimateReadTime } from "@/lib/blog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lista posts. Escopo ALL vê todos; senão, apenas os próprios. */
export async function GET() {
  try {
    const { user, scope } = await requirePermission("articles", "VIEW");
    const posts = await prisma.post.findMany({
      where: scope === "ALL" ? {} : { authorId: user.id },
      orderBy: { updatedAt: "desc" },
      include: { author: { select: { name: true } } },
    });
    return NextResponse.json({ posts });
  } catch (error) {
    return handleApiError(error);
  }
}

async function uniqueSlug(base: string, ignoreId?: number): Promise<string> {
  const root = slugify(base) || "artigo";
  let slug = root;
  let i = 2;
  // garante unicidade
  while (true) {
    const existing = await prisma.post.findUnique({ where: { slug } });
    if (!existing || existing.id === ignoreId) return slug;
    slug = `${root}-${i++}`;
  }
}

/** Cria um novo post. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("articles", "CREATE");
    const body = await req.json();

    const title = String(body.title || "").trim();
    const content = String(body.content || "").trim();
    if (!title || !content) {
      return NextResponse.json(
        { error: "Título e conteúdo são obrigatórios." },
        { status: 400 },
      );
    }

    const tags: string[] = Array.isArray(body.tags)
      ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : [];
    const status = body.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
    const slug = await uniqueSlug(body.slug || title);

    const post = await prisma.post.create({
      data: {
        slug,
        title,
        excerpt: String(body.excerpt || "").trim(),
        content,
        coverImage: body.coverImage ? String(body.coverImage) : null,
        category: String(body.category || "Atendimento Jurídico E Consultas"),
        tags: JSON.stringify(tags),
        status,
        featured: Boolean(body.featured),
        readTime: body.readTime
          ? String(body.readTime)
          : estimateReadTime(content),
        publishedAt: status === "PUBLISHED" ? new Date() : null,
        authorId: user.id,
      },
    });

    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PostList, { type PanelPost } from "@/components/painel/PostList";

export const dynamic = "force-dynamic";

export default async function PainelHomePage() {
  const user = await getCurrentUser();
  if (!user) return null; // o layout já redireciona

  const posts = await prisma.post.findMany({
    where: user.role === "ADMIN" ? {} : { authorId: user.id },
    orderBy: { updatedAt: "desc" },
    include: { author: { select: { name: true } } },
  });

  const data: PanelPost[] = posts.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    status: p.status,
    category: p.category,
    updatedAt: p.updatedAt.toISOString(),
    author: p.author.name,
  }));

  return <PostList posts={data} />;
}

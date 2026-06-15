import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import UserManager, { type PanelUser } from "@/components/painel/UserManager";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.role !== "ADMIN") {
    redirect("/painel");
  }

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      bookable: true,
      _count: { select: { posts: true } },
    },
  });

  const data: PanelUser[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    active: u.active,
    bookable: u.bookable,
    postCount: u._count.posts,
  }));

  return <UserManager users={data} currentUserId={user.id} />;
}

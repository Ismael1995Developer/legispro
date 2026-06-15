import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, hashPassword } from "@/lib/auth";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Conta administradores ativos (para impedir ficar sem nenhum admin). */
async function countActiveAdmins(): Promise<number> {
  return prisma.user.count({ where: { role: "ADMIN", active: true } });
}

/** Atualiza um usuário (somente ADMIN): nome, e-mail, perfil, status e senha. */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const numId = Number(id);

    const target = await prisma.user.findUnique({ where: { id: numId } });
    if (!target) {
      return NextResponse.json(
        { error: "Usuário não encontrado." },
        { status: 404 },
      );
    }

    const body = await req.json();
    const name = String(body.name ?? target.name).trim();
    const email = String(body.email ?? target.email)
      .trim()
      .toLowerCase();
    const role = body.role !== undefined ? body.role : target.role;
    const active =
      body.active !== undefined ? Boolean(body.active) : target.active;
    const password =
      body.password !== undefined ? String(body.password) : undefined;

    if (!name || !email) {
      return NextResponse.json(
        { error: "Nome e e-mail são obrigatórios." },
        { status: 400 },
      );
    }
    if (role !== "ADMIN" && role !== "AUTHOR" && role !== "LAWYER") {
      return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
    }

    // LAWYER sempre agendável; AUTHOR nunca; ADMIN conforme a opção marcada.
    const bookable =
      role === "LAWYER"
        ? true
        : role === "AUTHOR"
          ? false
          : body.bookable !== undefined
            ? Boolean(body.bookable)
            : target.bookable;
    if (password !== undefined && password.length > 0 && password.length < 8) {
      return NextResponse.json(
        { error: "A nova senha deve ter ao menos 8 caracteres." },
        { status: 400 },
      );
    }

    // E-mail único (se mudou)
    if (email !== target.email) {
      const exists = await prisma.user.findUnique({ where: { email } });
      if (exists && exists.id !== numId) {
        return NextResponse.json(
          { error: "Já existe um usuário com este e-mail." },
          { status: 409 },
        );
      }
    }

    // Proteções contra auto-bloqueio do admin logado
    const isSelf = admin.id === numId;
    if (isSelf && role !== "ADMIN") {
      return NextResponse.json(
        { error: "Você não pode rebaixar o seu próprio perfil." },
        { status: 400 },
      );
    }
    if (isSelf && !active) {
      return NextResponse.json(
        { error: "Você não pode desativar a si mesmo." },
        { status: 400 },
      );
    }

    // Não deixar o sistema sem nenhum admin ativo
    const losingAdmin =
      target.role === "ADMIN" && target.active && (role !== "ADMIN" || !active);
    if (losingAdmin && (await countActiveAdmins()) <= 1) {
      return NextResponse.json(
        {
          error:
            "Não é possível remover o último administrador ativo do sistema.",
        },
        { status: 400 },
      );
    }

    const user = await prisma.user.update({
      where: { id: numId },
      data: {
        name,
        email,
        role,
        active,
        bookable,
        ...(password && password.length >= 8
          ? { passwordHash: await hashPassword(password) }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        bookable: true,
      },
    });

    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Exclui um usuário (somente ADMIN). Bloqueia exclusões perigosas. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const numId = Number(id);

    if (admin.id === numId) {
      return NextResponse.json(
        { error: "Você não pode excluir a si mesmo." },
        { status: 400 },
      );
    }

    const target = await prisma.user.findUnique({
      where: { id: numId },
      include: { _count: { select: { posts: true } } },
    });
    if (!target) {
      return NextResponse.json(
        { error: "Usuário não encontrado." },
        { status: 404 },
      );
    }

    // Excluir um autor apaga os artigos dele (cascade). Bloqueia para evitar perda.
    if (target._count.posts > 0) {
      return NextResponse.json(
        {
          error: `Este usuário tem ${target._count.posts} artigo(s). Exclua/reatribua os artigos antes, ou apenas desative o usuário.`,
        },
        { status: 409 },
      );
    }

    if (
      target.role === "ADMIN" &&
      target.active &&
      (await countActiveAdmins()) <= 1
    ) {
      return NextResponse.json(
        {
          error:
            "Não é possível excluir o último administrador ativo do sistema.",
        },
        { status: 400 },
      );
    }

    await prisma.user.delete({ where: { id: numId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

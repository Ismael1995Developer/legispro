import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, hashPassword } from "@/lib/auth";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lista autores/administradores (somente ADMIN). */
export async function GET() {
  try {
    await requireAdmin();
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        _count: { select: { posts: true } },
      },
    });
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Cria um novo autor/administrador (somente ADMIN). */
export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();

    const name = String(body.name || "").trim();
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");
    const role =
      body.role === "ADMIN" || body.role === "LAWYER" ? body.role : "AUTHOR";
    // LAWYER sempre agendável; AUTHOR nunca; ADMIN conforme a opção marcada.
    const bookable =
      role === "LAWYER"
        ? true
        : role === "AUTHOR"
          ? false
          : Boolean(body.bookable);

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Nome, e-mail e senha são obrigatórios." },
        { status: 400 },
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "A senha deve ter ao menos 8 caracteres." },
        { status: 400 },
      );
    }

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      return NextResponse.json(
        { error: "Já existe um usuário com este e-mail." },
        { status: 409 },
      );
    }

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(password),
        role,
        bookable,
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

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

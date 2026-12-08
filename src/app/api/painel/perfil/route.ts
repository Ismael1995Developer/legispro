import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const userSelect = {
  id: true,
  name: true,
  email: true,
  bio: true,
  avatar: true,
} as const;

/** GET /api/painel/perfil — dados do usuário logado. */
export async function GET() {
  try {
    const auth = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: userSelect,
    });
    // PR 1B: papel no escritório ativo (vínculo), não o `User.role` global.
    return NextResponse.json({ user: user && { ...user, role: auth.role } });
  } catch (error) {
    return handleApiError(error);
  }
}

const updateProfileSchema = z.object({
  name: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().min(2, "Informe seu nome").max(120).optional(),
  ),
  bio: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().max(500).nullable().optional(),
  ),
  // URL do avatar (ex.: /uploads/xxx); null remove a foto.
  avatar: z.union([z.string().trim().max(300), z.null()]).optional(),
});

/** PATCH /api/painel/perfil — atualiza nome/bio/avatar do próprio usuário. */
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAuth();
    const body = await req.json();

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const data: { name?: string; bio?: string | null; avatar?: string | null } =
      {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name;
    if (parsed.data.bio !== undefined) data.bio = parsed.data.bio;
    if (parsed.data.avatar !== undefined) data.avatar = parsed.data.avatar;

    const user = await prisma.user.update({
      where: { id: auth.id },
      data,
      select: userSelect,
    });
    // PR 1B: papel no escritório ativo (vínculo), não o `User.role` global.
    return NextResponse.json({ user: user && { ...user, role: auth.role } });
  } catch (error) {
    return handleApiError(error);
  }
}

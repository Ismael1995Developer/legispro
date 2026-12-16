import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireAuth, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  OWNER_SETPW_COOKIE,
  verifyOwnerSetPassword,
} from "@/lib/auth/owner-set-password";
import {
  changeOwnPassword,
  setOwnPasswordAfterOwnerEntry,
} from "@/lib/users/repository";
import { isRateLimited } from "@/lib/rate-limit";

// SEC-015: tentativas da senha ATUAL por usuário (sessão aberta não pode
// virar força bruta da senha). Mesma janela do login.
const PASSWORD_CHANGE_WINDOW_MS = 10 * 60 * 1000;
const PASSWORD_CHANGE_MAX = 5;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Feature-074: sem `currentPassword` só com a marca da entrada pela
// LeadForge (titular com a senha provisória da ponte).
const changePasswordSchema = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: z.string().min(8, "A nova senha deve ter ao menos 8 caracteres"),
});

/**
 * POST /api/painel/perfil/senha — troca a própria senha (BUG-009).
 * Exige a senha atual (mesmo a temporária), salvo o titular que acabou de
 * entrar pela LeadForge com a senha provisória da ponte (Feature-074). Ao concluir, revoga
 * sessões antigas e reemite o cookie do dispositivo atual — sem isso, a
 * revogação derrubaria também quem acabou de trocar a senha agora.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (
      isRateLimited(
        `pwchange:user:${user.id}`,
        PASSWORD_CHANGE_WINDOW_MS,
        PASSWORD_CHANGE_MAX,
      )
    ) {
      return NextResponse.json(
        { error: "Muitas tentativas. Tente novamente mais tarde." },
        { status: 429 },
      );
    }
    const body = await req.json();

    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const current = parsed.data.currentPassword ?? "";
    let sessionsInvalidatedAt: Date;
    if (current) {
      sessionsInvalidatedAt = await changeOwnPassword(
        user.id,
        current,
        parsed.data.newPassword,
      );
    } else {
      // Feature-074: só com a marca da entrada pela LeadForge, do mesmo
      // usuário, enquanto a senha provisória não foi trocada.
      const cookieStore = user.mustChangePassword ? await cookies() : null;
      const marked =
        cookieStore !== null &&
        verifyOwnerSetPassword(
          cookieStore.get(OWNER_SETPW_COOKIE)?.value,
          user.id,
        );
      if (!marked) {
        return NextResponse.json(
          {
            error: user.mustChangePassword
              ? "Informe a senha atual. Se você entrou pela LeadForge, abra o LegisPro de novo por lá para definir a senha sem ela."
              : "Informe a senha atual.",
          },
          { status: 400 },
        );
      }
      sessionsInvalidatedAt = await setOwnPasswordAfterOwnerEntry(
        user.id,
        parsed.data.newPassword,
      );
      cookieStore?.delete(OWNER_SETPW_COOKIE);
    }

    // BUG-012: o cookie novo nasce DEPOIS da revogação (mesmo segundo).
    await setSessionCookie(
      { userId: user.id, email: user.email, role: user.role },
      { issuedAfter: sessionsInvalidatedAt },
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

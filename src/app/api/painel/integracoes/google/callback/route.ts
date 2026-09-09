import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { exchangeCode, verifyGoogleOAuthState } from "@/lib/integracoes/google";
import { env } from "@/config/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const base = env.SITE_URL;

/** GET — callback do OAuth Google: troca o code por refresh token. */
export async function GET(req: NextRequest) {
  try {
    const params = new URL(req.url).searchParams;
    const state = params.get("state");
    const verified = verifyGoogleOAuthState(state);

    // `state` é a ÚNICA fonte confiável do tenant neste fluxo (o Google não
    // sabe nada sobre tenants) — só cai para a sessão ativa do admin quando
    // o `state` não veio ou expirou (Google às vezes o descarta).
    let tenantId: string;
    if (verified.ok) {
      // Fase 1.2F (AUD-8) — o `state` prova QUEM iniciou e PARA QUAL tenant,
      // no momento em que o "Conectar" foi clicado — nunca que essa
      // membership continua ativa AGORA. Sem revalidar ao vivo, revogar o
      // admin (ou a membership) entre o clique e o retorno do Google não
      // impediria a conexão de completar no tenant antigo.
      const stillMember = await prisma.tenantMembership.findFirst({
        where: {
          userId: verified.userId,
          tenantId: verified.tenantId,
          active: true,
        },
        select: { id: true },
      });
      if (!stillMember) {
        return NextResponse.redirect(
          new URL("/painel/login?google=nao_autenticado", base),
        );
      }
      tenantId = verified.tenantId;
    } else {
      tenantId = (await resolveTenantContext((await requireAdmin()).id))
        .tenantId;
    }

    const code = params.get("code");
    if (!code) {
      return NextResponse.redirect(
        new URL("/painel/configuracoes?google=erro", base),
      );
    }
    const ok = await exchangeCode(code, tenantId);
    return NextResponse.redirect(
      new URL(`/painel/configuracoes?google=${ok ? "ok" : "erro"}`, base),
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.redirect(
        new URL("/painel/login?google=nao_autenticado", base),
      );
    }
    return handleApiError(error);
  }
}

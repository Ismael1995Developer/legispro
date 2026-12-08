import { NextRequest, NextResponse } from "next/server";
import { AuthError, getSupportContext, requireAdmin } from "@/lib/auth";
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

    // Feature-031.1 — este GET grava um token no escritório. Em sessão de
    // suporte (somente leitura) nunca grava, e sem `state` válido emitido
    // para o admin LOGADO agora ele também não grava: o fallback antigo
    // (tenant da sessão, sem `state`) deixava um terceiro ligar a agenda do
    // escritório à conta Google dele com um link forjado (OAuth CSRF).
    if (await getSupportContext()) {
      return NextResponse.redirect(
        new URL("/painel/configuracoes/google-agenda?google=erro", base),
      );
    }
    const admin = await requireAdmin();
    // PR 1B: `requireAdmin` prova ADMIN no escritório ATIVO; o `state` precisa
    // ser desse mesmo escritório (ADMIN em A não conecta a agenda de B).
    if (
      !verified.ok ||
      verified.userId !== admin.id ||
      verified.tenantId !== admin.tenantId
    ) {
      return NextResponse.redirect(
        new URL("/painel/configuracoes/google-agenda?google=erro", base),
      );
    }

    // `state` é a ÚNICA fonte confiável do tenant neste fluxo (o Google não
    // sabe nada sobre tenants).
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
    const tenantId = verified.tenantId;

    const code = params.get("code");
    if (!code) {
      return NextResponse.redirect(
        new URL("/painel/configuracoes/google-agenda?google=erro", base),
      );
    }
    const ok = await exchangeCode(code, tenantId);
    return NextResponse.redirect(
      new URL(
        `/painel/configuracoes/google-agenda?google=${ok ? "ok" : "erro"}`,
        base,
      ),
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

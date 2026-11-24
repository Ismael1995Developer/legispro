/**
 * Casca das rotas de notificações do painel (Feature-053.4): só ADMIN do
 * escritório (como as demais rotas da ponte) e o sujeito `lp:<id>` sai SEMPRE
 * da sessão, nunca da requisição. A organização é a do slug do escritório.
 */
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  type IaBridgeConfig,
  type IaBridgeResult,
} from "@/lib/ia/leadforge-client";
import { painelPonteRoute } from "@/lib/ia/plano-route";

export async function notificacoesRoute<T>(
  run: (
    config: IaBridgeConfig,
    tenantSlug: string,
    subject: string,
  ) => Promise<IaBridgeResult<T>>,
): Promise<NextResponse> {
  try {
    const user = await requireAdmin();
    const subject = `lp:${user.id}`;
    return await painelPonteRoute((config, slug) => run(config, slug, subject));
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Casca das rotas do painel que leem plano/extras na LeadForge (Feature-041):
 * só ADMIN do escritório, ponte configurada e erro sem detalhe. Devolve
 * `available: false` quando a ponte falta ou a LeadForge não responde, para a
 * tela mostrar "indisponível" em vez de quebrar.
 */
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import {
  readIaBridgeConfig,
  type IaBridgeConfig,
  type IaBridgeResult,
} from "@/lib/ia/leadforge-client";

/** Endereço da área do titular na LeadForge (só http/https), ou `null`. */
export function leadforgePlanoUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  const raw = env.LEADFORGE_PLANO_URL?.trim();
  return raw && /^https?:\/\//i.test(raw) ? raw : null;
}

export async function painelPonteRoute<T>(
  fetcher: (
    config: IaBridgeConfig,
    tenantSlug: string,
  ) => Promise<IaBridgeResult<T>>,
): Promise<NextResponse> {
  try {
    await requireAdmin();
    const { tenant } = await requireTenant();
    const planoUrl = leadforgePlanoUrl();
    const config = readIaBridgeConfig();
    if (!config) {
      return NextResponse.json({ available: false, planoUrl });
    }
    const result = await fetcher(config, tenant.tenantSlug);
    if (!result.ok) {
      return NextResponse.json({ available: false, planoUrl });
    }
    return NextResponse.json({ available: true, planoUrl, ...result.data });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Central de notificações do painel (Feature-053.4 + Etapa 3C/A5).
 *
 * Uma tela, duas fontes:
 * - avisos JURÍDICOS do próprio LegisPro (`LegalNotification`): Processos,
 *   Publicações judiciais e Monitoramento jurídico, para cada pessoa do
 *   escritório, com o acesso conferido de novo a cada leitura;
 * - avisos da LeadForge (Financeiro e Sistema): continuam só para
 *   administrador, pela mesma ponte de antes, com o sujeito `lp:<id>` tirado
 *   SEMPRE da sessão.
 * A LeadForge fora do ar não derruba os avisos jurídicos: a lista volta com
 * `remoteAvailable: false`.
 */
import { NextResponse } from "next/server";
import { AuthError, getSupportContext, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { resolveTenantContext } from "@/lib/tenant/context";
import {
  fetchNotifications,
  postNotificationAction,
  readIaBridgeConfig,
  type IaBridgeResult,
  type NotificationAction,
  type NotificationPreferenceView,
  type NotificationView,
} from "@/lib/ia/leadforge-client";
import {
  countUnreadLegal,
  getLegalPreferences,
  isLegalCategory,
  listLegalNotifications,
  LOCAL_ID_PREFIX,
  markAllLegalRead,
  setLegalPreference,
  updateLegalNotification,
  type LegalViewer,
} from "./juridicas";

interface Session {
  viewer: LegalViewer;
  isAdmin: boolean;
  tenantSlug: string;
  subject: string;
}

/** Pessoa logada, no escritório ativo, sem pendência de senha/cadastro. */
async function session(): Promise<Session> {
  const user = await requireAuth();
  if (user.mustChangePassword || user.adultPending) {
    throw new AuthError("Conclua seu acesso antes de continuar.", 403);
  }
  const tenant = await resolveTenantContext(user.id);
  return {
    viewer: {
      tenantId: tenant.tenantId,
      userId: user.id,
      role: user.role,
      modules: tenant.modules,
    },
    isAdmin: user.role === "ADMIN",
    tenantSlug: tenant.tenantSlug,
    subject: `lp:${user.id}`,
  };
}

/** Chama a LeadForge só para administrador e com ponte configurada. */
async function remote<T>(
  s: Session,
  run: (
    config: NonNullable<ReturnType<typeof readIaBridgeConfig>>,
  ) => Promise<IaBridgeResult<T>>,
): Promise<T | null> {
  if (!s.isAdmin) return null;
  const config = readIaBridgeConfig();
  if (!config) return null;
  const result = await run(config);
  return result.ok ? result.data : null;
}

export interface CentralQuery {
  modo: "lista" | "contagem" | "preferencias";
  categoria?: string;
  arquivadas?: boolean;
  limite?: number;
}

export async function centralGet(query: CentralQuery): Promise<NextResponse> {
  try {
    const s = await session();
    const params =
      (extra: Record<string, string>) =>
      (config: NonNullable<ReturnType<typeof readIaBridgeConfig>>) =>
        fetchNotifications<Record<string, unknown>>(
          config,
          s.tenantSlug,
          s.subject,
          { modo: query.modo, ...extra },
        );

    if (query.modo === "contagem") {
      const [local, lf] = await Promise.all([
        countUnreadLegal(s.viewer),
        remote(s, params({})),
      ]);
      const unread = typeof lf?.unread === "number" ? lf.unread : 0;
      return NextResponse.json({ available: true, unread: local + unread });
    }

    if (query.modo === "preferencias") {
      const [local, lf] = await Promise.all([
        getLegalPreferences(s.viewer),
        remote(s, params({})),
      ]);
      const remoteItems = Array.isArray(lf?.items)
        ? (lf.items as NotificationPreferenceView[]).filter(
            (p) => !isLegalCategory(p.category),
          )
        : [];
      return NextResponse.json({
        available: true,
        items: [...local, ...remoteItems],
      });
    }

    const limit = Math.min(100, Math.max(1, query.limite ?? 50));
    const categoria = query.categoria;
    const wantsLocal = !categoria || isLegalCategory(categoria);
    const wantsRemote = !categoria || !isLegalCategory(categoria);
    const extra: Record<string, string> = {};
    if (query.limite) extra.limite = String(query.limite);
    if (categoria) extra.categoria = categoria;
    if (query.arquivadas) extra.arquivadas = "1";

    const [local, lf] = await Promise.all([
      wantsLocal
        ? listLegalNotifications(s.viewer, {
            category:
              categoria && isLegalCategory(categoria) ? categoria : undefined,
            archived: query.arquivadas,
            limit,
          })
        : Promise.resolve([]),
      wantsRemote ? remote(s, params(extra)) : Promise.resolve(null),
    ]);
    const remoteAvailable = wantsRemote && s.isAdmin ? lf !== null : null;
    // Só aviso da LeadForge pedido e ela fora do ar: tela "indisponível".
    // Quem não é administrador não recebe esses avisos: lista vazia.
    if (!wantsLocal && remoteAvailable === false) {
      return NextResponse.json({ available: false });
    }
    const remoteItems = Array.isArray(lf?.items)
      ? (lf.items as NotificationView[])
      : [];
    const items = [...local, ...remoteItems]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
    return NextResponse.json({ available: true, remoteAvailable, items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function centralPost(
  action: NotificationAction,
): Promise<NextResponse> {
  try {
    const s = await session();
    // Modo suporte é somente leitura (o middleware também recusa).
    if (await getSupportContext()) {
      throw new AuthError("Modo suporte: somente leitura.", 403);
    }
    const viaBridge = () =>
      remote(s, (config) =>
        postNotificationAction<Record<string, unknown>>(
          config,
          s.tenantSlug,
          s.subject,
          action,
        ),
      );

    if (action.acao === "ler" || action.acao === "arquivar") {
      if (action.id.startsWith(LOCAL_ID_PREFIX)) {
        const ok = await updateLegalNotification(
          s.viewer,
          action.id,
          action.acao,
        );
        return ok
          ? NextResponse.json({ ok: true })
          : NextResponse.json({ error: "não encontrada" }, { status: 404 });
      }
      if (!s.isAdmin) {
        return NextResponse.json({ error: "não encontrada" }, { status: 404 });
      }
      return (await viaBridge())
        ? NextResponse.json({ ok: true })
        : NextResponse.json({ available: false }, { status: 503 });
    }

    if (action.acao === "ler-todas") {
      const [updated, lf] = await Promise.all([
        markAllLegalRead(s.viewer),
        viaBridge(),
      ]);
      return NextResponse.json({
        ok: true,
        updated,
        remoteAvailable: s.isAdmin ? lf !== null : null,
      });
    }

    if (action.acao !== "preferencia") {
      return NextResponse.json({ error: "dados inválidos" }, { status: 400 });
    }
    const { category, enabled } = action.preferencia;
    if (isLegalCategory(category)) {
      await setLegalPreference(s.viewer, category, enabled);
      return NextResponse.json({ ok: true });
    }
    if (!s.isAdmin) {
      return NextResponse.json(
        { error: "categoria inválida" },
        { status: 400 },
      );
    }
    return (await viaBridge())
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ available: false }, { status: 503 });
  } catch (error) {
    return handleApiError(error);
  }
}

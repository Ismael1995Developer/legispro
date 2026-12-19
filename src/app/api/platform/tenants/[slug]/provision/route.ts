/**
 * Ponte LeadForge → Legispro: cria (ou atualiza) o escritório do cliente que
 * assinou, com o titular e os módulos do plano.
 *
 * POST /api/platform/tenants/:slug/provision
 *   { "name": "...", "modules": ["processos"], "owner": { "name": "...", "email": "..." } }
 *
 * Autenticação de máquina (`x-platform-secret` == LEGISPRO_PLATFORM_SECRET); sem
 * o segredo a rota fica desativada (503). Idempotente. O titular novo recebe
 * por e-mail um link de uso único para definir a senha — nenhuma senha é
 * enviada, logada ou devolvida, e a resposta nunca contém o link.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { env } from "@/config/env";
import {
  isValidPlatformSecret,
  platformSecretConfigured,
} from "@/lib/modules/platform-secret";
import {
  normalizeFeatures,
  normalizeLimits,
  normalizeModuleList,
  parseEntitlements,
} from "@/lib/modules/entitlements";
import { parseSyncedAt } from "@/lib/modules/bridge-sync";
import { parseCommercialMode } from "@/lib/modules/read-only";
import { parseAccess } from "@/lib/platform/access-block";
import { parseTrialEndsAt } from "@/lib/platform/trial-end";
import { closeBirthDatePromptKnownByEmail } from "@/lib/auth/birth-date-prompt-repository";
import { applyAccessAndRegisterHiring } from "@/lib/aprendizado/hiring";
import { presentGuidesForNewModules } from "@/lib/aprendizado/repository";
import { provisionTenant } from "@/lib/platform/provision-tenant";
import { sendTemplatedEmail } from "@/lib/email/send-template";
import { OwnerWelcomeEmail } from "@/lib/email/templates/owner-welcome";
import { parseWelcomePlan } from "@/lib/email/welcome-plan";
import {
  SET_PASSWORD_LINK_TTL_MS,
  issueSetPasswordLink,
} from "@/lib/auth/password-reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const secret = platformSecretConfigured();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PLATFORM_BRIDGE_DISABLED" },
      { status: 503 },
    );
  }
  if (
    !isValidPlatformSecret(request.headers.get("x-platform-secret"), secret)
  ) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug)) {
    return NextResponse.json(
      { ok: false, error: "INVALID_SLUG" },
      { status: 400 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "INVALID_JSON" },
      { status: 400 },
    );
  }
  const owner = (body?.owner ?? {}) as Record<string, unknown>;
  const name = text(body?.name, 120);
  const ownerName = text(owner.name, 120);
  const ownerEmail = text(owner.email, 200);
  // Feature-049: momento da declaração de maioridade feita na LeadForge.
  // Inválido ou no futuro é ignorado (o titular declara na primeira entrada).
  const passwordless = owner.passwordless === true;
  const ownerAdult = parseOwnerAdultDeclaration(owner);
  const modules = normalizeModuleList(body?.modules);
  // Feature-037 (LeadForge): plano e oferta do boas-vindas. Opcional; inválido
  // vira "sem oferta", nunca recusa o provision.
  const plan = parseWelcomePlan(body?.plan);
  // Feature-042: limites do plano. Inválido vira "sem limite gravado" (1 OAB
  // inclusa): nunca libera a mais e nunca recusa o provision.
  const limits = normalizeLimits(body?.limits) ?? {};
  // Recursos avulsos (ex.: `ai_connect`). Ausente ou inválido = desligado.
  const features = normalizeFeatures(body?.features) ?? [];
  if (
    !name ||
    !ownerName ||
    !ownerEmail ||
    !EMAIL_PATTERN.test(ownerEmail) ||
    !modules
  ) {
    return NextResponse.json(
      { ok: false, error: "INVALID_BODY" },
      { status: 400 },
    );
  }

  try {
    // Upgrade (Guia Inteligente): módulos que o escritório já tinha, para saber
    // quais são NOVOS depois do provision. Escritório inexistente: nenhum.
    // Leitura auxiliar: se falhar, só não há reapresentação de orientações.
    let modulesBefore: ReturnType<typeof parseEntitlements> = null;
    try {
      const before = await prisma.tenant.findUnique({
        where: { slug },
        select: { entitlements: true },
      });
      modulesBefore = before ? parseEntitlements(before.entitlements) : null;
    } catch {
      modulesBefore = null;
    }
    const result = await provisionTenant(prisma, {
      slug,
      name,
      modules,
      owner: {
        name: ownerName,
        email: ownerEmail,
        ...(passwordless ? { passwordless } : {}),
        ...ownerAdult,
      },
      limits,
      features,
      syncedAt: parseSyncedAt(body?.syncedAt),
      mode: parseCommercialMode(body?.commercialMode) ?? "normal",
    });
    if (result.status === "OWNER_EMAIL_CONFLICT") {
      return NextResponse.json(
        { ok: false, error: "OWNER_EMAIL_CONFLICT" },
        { status: 409 },
      );
    }
    // Feature-048.6: acesso decidido pela LeadForge (campo opcional; valor
    // desconhecido ou ausente não muda nada).
    const access = parseAccess(body?.access);
    // A5.6: envio atrasado (mais antigo que o gravado) não muda acesso,
    // contratação nem orientações: só o estado mais novo vale.
    const fresh = result.status === "PROVISIONED" && !result.stale;
    if (access && fresh && result.status === "PROVISIONED") {
      // Guia Inteligente: só `hiring` (contratação confirmada: id estável e momento da confirmação,
      // opcional) pode reiniciar o aprendizado; a mudança de acesso, não.
      await applyAccessAndRegisterHiring(
        prisma,
        result.tenantId,
        access,
        body?.hiring,
      );
    }
    // Feature-074: fim do teste (informativo). Ausente = LeadForge antiga,
    // nada muda; `null` apaga o aviso. Envio atrasado não sobrescreve.
    const trialEndsAt = parseTrialEndsAt(body?.trialEndsAt);
    if (fresh && result.status === "PROVISIONED" && trialEndsAt !== undefined) {
      // Aviso informativo: falha aqui não derruba o provision (a próxima
      // sincronização grava de novo).
      await prisma.tenant
        .updateMany({ where: { id: result.tenantId }, data: { trialEndsAt } })
        .catch(() => undefined);
    }
    // Feature-074: a LeadForge já conhece a data do titular (só o booleano,
    // nunca a data): encerra os lembretes dele. Falha não derruba o provision.
    if (result.status === "PROVISIONED" && owner.birthDateKnown === true) {
      await closeBirthDatePromptKnownByEmail(
        ownerEmail.toLowerCase(),
        new Date(),
      ).catch(() => undefined);
    }
    if (fresh && result.status === "PROVISIONED" && modulesBefore) {
      const had = new Set<string>(modulesBefore ?? []);
      const gained = [...new Set(["essencial", ...modules])].filter(
        (m) => !had.has(m),
      );
      if (gained.length) {
        await presentGuidesForNewModules(result.tenantId, gained).catch(
          () => undefined,
        );
      }
    }
    if (result.status === "SLUG_TAKEN") {
      return NextResponse.json(
        { ok: false, error: "TENANT_NOT_ACTIVE" },
        { status: 409 },
      );
    }

    let ownerEmailSent: boolean | null = null;
    if (result.ownerCreated && result.ownerUserId) {
      const token = passwordless
        ? null
        : await issueSetPasswordLink(prisma, result.ownerUserId);
      // Token no fragmento: o navegador não o envia ao servidor (nem a logs
      // de proxy); a página o lê e o manda no corpo do POST.
      const sent = await sendTemplatedEmail({
        to: ownerEmail.toLowerCase(),
        subject: "Seu escritório no Legispro está pronto",
        template: OwnerWelcomeEmail({
          recipientName: ownerName,
          tenantName: name,
          email: ownerEmail.toLowerCase(),
          setPasswordUrl: token
            ? `${env.SITE_URL}/painel/definir-senha#t=${token}`
            : null,
          loginUrl: `${env.SITE_URL}/painel/login`,
          recoverUrl: `${env.SITE_URL}/painel/recuperar-senha`,
          linkValidHours: SET_PASSWORD_LINK_TTL_MS / 3_600_000,
          planLabel: plan?.label ?? null,
          upgrade: plan?.upgrade ?? null,
        }),
      });
      ownerEmailSent = sent.sent;
    }
    return NextResponse.json({
      ok: true,
      slug,
      tenantCreated: result.tenantCreated,
      ownerCreated: result.ownerCreated,
      ownerEmailSent,
      ...(result.stale ? { ignored: "STALE" } : {}),
    });
  } catch (error) {
    console.error("[platform/provision] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}

/** Feature-049: `owner.adultDeclaredAt` (ISO) e a versão, quando válidos. */
function parseOwnerAdultDeclaration(
  owner: Record<string, unknown>,
  now = new Date(),
): { adultDeclaredAt?: Date; adultDeclarationVersion?: string } {
  if (typeof owner.adultDeclaredAt !== "string") return {};
  const at = new Date(owner.adultDeclaredAt);
  if (Number.isNaN(at.getTime()) || at.getTime() > now.getTime() + 60_000) {
    return {};
  }
  const version =
    typeof owner.adultDeclarationVersion === "string" &&
    /^[0-9]{4}-[0-9]{2}$/.test(owner.adultDeclarationVersion)
      ? owner.adultDeclarationVersion
      : undefined;
  return {
    adultDeclaredAt: at,
    ...(version ? { adultDeclarationVersion: version } : {}),
  };
}

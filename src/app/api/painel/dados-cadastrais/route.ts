import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { saveOwnBirthDate } from "@/lib/auth/adult-declaration";
import { prisma } from "@/lib/prisma";
import {
  fetchRegistrationData,
  putRegistrationData,
  readIaBridgeConfig,
} from "@/lib/ia/leadforge-client";
import {
  REGISTRATION_PROMPT_COOKIE,
  REGISTRATION_PROMPT_SNOOZE_SECONDS,
  registrationPromptNeeded,
} from "@/lib/platform/registration-prompt";
import { registrationPromptTenant } from "@/lib/platform/registration-prompt-eligibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const HIDDEN = { show: false } as const;

/** Só forma e tamanho; o conteúdo (CPF, CEP, 18+...) a LeadForge valida. */
const saveSchema = z
  .object({
    contactName: z.string().max(120),
    personType: z.enum(["PF", "PJ"]),
    cpfCnpj: z.string().max(18).optional(),
    phone: z.string().max(20),
    birthDate: z.string().max(10).optional(),
    zipCode: z.string().max(9),
    streetName: z.string().max(120),
    streetNumber: z.string().max(20),
    complement: z.string().max(80).optional(),
    neighborhood: z.string().max(80),
    city: z.string().max(80),
    state: z.string().max(2),
  })
  .strict();

const postSchema = z.object({ op: z.literal("depois") }).strict();

/**
 * Feature-077: dados cadastrais do titular que entrou no teste pelo Google.
 * Os dados moram na LeadForge (servidor a servidor, pela ponte); aqui nada é
 * gravado além da data de nascimento local (se vazia) e nada é logado.
 *
 * GET  → `{ show: false }` ou `{ show: true, ...view }` (titular, fora do
 *        suporte, últimas 48 h do teste, sem "depois" ativo, conta do Google
 *        com dados faltando)
 * PUT  → envia à LeadForge; 400 com `fieldErrors` quando algo não confere
 * POST `{ op: "depois" }` → esconde por 12 h neste navegador
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (req.cookies.get(REGISTRATION_PROMPT_COOKIE)?.value) {
      return NextResponse.json(HIDDEN, { headers: NO_STORE });
    }
    const tenant = await registrationPromptTenant(user, new Date());
    const config = readIaBridgeConfig();
    if (!tenant || !config) {
      return NextResponse.json(HIDDEN, { headers: NO_STORE });
    }
    const result = await fetchRegistrationData(config, tenant.tenantSlug);
    if (!result.ok || !registrationPromptNeeded(result.data)) {
      return NextResponse.json(HIDDEN, { headers: NO_STORE });
    }
    const local = await prisma.user.findUnique({
      where: { id: user.id },
      select: { birthDate: true },
    });
    const view = result.data;
    return NextResponse.json(
      {
        show: true,
        missingFields: view.missingFields,
        values: {
          ...view.values,
          // A data já informada no LegisPro pré-preenche o campo.
          birthDate:
            view.values.birthDate ??
            local?.birthDate?.toISOString().slice(0, 10) ??
            null,
        },
        birthDateSet: view.values.birthDate !== null,
        suggestions: view.suggestions,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth();
    const tenant = await registrationPromptTenant(user, new Date());
    const config = readIaBridgeConfig();
    if (!tenant) {
      return NextResponse.json(
        { error: "Acesso restrito ao titular do escritório." },
        { status: 403, headers: NO_STORE },
      );
    }
    const parsed = saveSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos." },
        { status: 400, headers: NO_STORE },
      );
    }
    if (!config) {
      return NextResponse.json(
        { error: "Não foi possível salvar agora. Tente mais tarde." },
        { status: 503, headers: NO_STORE },
      );
    }
    const body = parsed.data;
    const result = await putRegistrationData(config, tenant.tenantSlug, {
      ...body,
      ...(body.cpfCnpj?.replace(/\D/g, "") ? {} : { cpfCnpj: undefined }),
    });
    if (!result.ok) {
      const invalid = result.status === 400;
      return NextResponse.json(
        {
          error: invalid
            ? "Revise os dados destacados."
            : "Não foi possível salvar agora. Tente mais tarde.",
          ...(invalid && result.fieldErrors
            ? { fieldErrors: result.fieldErrors }
            : {}),
        },
        { status: invalid ? 400 : 503, headers: NO_STORE },
      );
    }
    // A LeadForge já conferiu a maioridade; aqui só espelha a data local,
    // se ainda vazia (nunca troca uma já gravada).
    if (result.data.values.birthDate) {
      await saveOwnBirthDate({
        userId: user.id,
        birthDate: result.data.values.birthDate,
        now: new Date(),
      }).catch(() => undefined);
    }
    return NextResponse.json(
      {
        ok: true,
        profileComplete: result.data.profileComplete,
        missingFields: result.data.missingFields,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
    if (!postSchema.safeParse(await req.json().catch(() => null)).success) {
      return NextResponse.json(
        { error: "Dados inválidos." },
        { status: 400, headers: NO_STORE },
      );
    }
    const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
    res.cookies.set(REGISTRATION_PROMPT_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: REGISTRATION_PROMPT_SNOOZE_SECONDS,
    });
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}

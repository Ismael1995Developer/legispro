/**
 * Onboarding do monitoramento (passo 3 da primeira entrada, depois das áreas e
 * das formas de pagamento, que continuam iguais). Pode ser concluído depois:
 * sem OAB agora, nada é pedido.
 *
 * Reenviar o formulário é seguro: OAB já cadastrada é reaproveitada e o pedido
 * de ativação aberto é o mesmo (índice parcial + `requestSijActivation`).
 */
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizeOab } from "./oab";
import {
  addMonitoredOab,
  MonitoredOabError,
  setDjenEnabled,
} from "./monitored-oab";
import {
  ActivationError,
  getSijCommercialView,
  requestSijActivation,
  type ActivationView,
} from "./activation";

type Db = typeof prisma;
export const NOTIFY_PREFS_KEY = "sij_notify_prefs";

export const notifyPrefsSchema = z
  .object({
    email: z.boolean(),
    painel: z.boolean(),
    resumoDiario: z.boolean(),
  })
  .strict();
export type NotifyPrefs = z.infer<typeof notifyPrefsSchema>;
export const DEFAULT_NOTIFY_PREFS: NotifyPrefs = {
  email: true,
  painel: true,
  resumoDiario: false,
};

export const onboardingSchema = z
  .object({
    professionalName: z.string().trim().max(120).optional(),
    oabs: z
      .array(
        z
          .object({
            uf: z.string().trim().length(2),
            number: z.string().trim().min(1).max(12),
          })
          .strict(),
      )
      .max(5)
      .default([]),
    retro: z.boolean().default(false),
    notify: notifyPrefsSchema.default(DEFAULT_NOTIFY_PREFS),
  })
  .strict();
export type OnboardingInput = z.input<typeof onboardingSchema>;

export interface OnboardingOffer {
  code: "SIJ_NOT_IN_PLAN" | "SIJ_OAB_LIMIT" | "DJEN_LIMIT";
  oab?: string;
  href: string;
  message: string;
}

export async function readNotifyPrefs(
  tenantId: string,
  db: Db = prisma,
): Promise<NotifyPrefs> {
  const row = await db.setting.findFirst({
    where: { tenantId, key: NOTIFY_PREFS_KEY },
    select: { value: true },
  });
  try {
    const parsed = notifyPrefsSchema.safeParse(JSON.parse(row?.value ?? ""));
    return parsed.success ? parsed.data : DEFAULT_NOTIFY_PREFS;
  } catch {
    return DEFAULT_NOTIFY_PREFS;
  }
}

export async function completeMonitoringOnboarding(
  tenantId: string,
  actorId: number,
  raw: unknown,
  deps: { db?: Db; deliver?: boolean } = {},
): Promise<{
  oabIds: number[];
  activations: ActivationView[];
  offers: OnboardingOffer[];
}> {
  const db = deps.db ?? prisma;
  const input = onboardingSchema.parse(raw);
  const value = JSON.stringify(input.notify);
  await db.setting.upsert({
    where: { tenantId_key: { tenantId, key: NOTIFY_PREFS_KEY } },
    create: { tenantId, key: NOTIFY_PREFS_KEY, value },
    update: { value },
  });

  const offers: OnboardingOffer[] = [];
  const oabIds: number[] = [];
  for (const [index, oab] of input.oabs.entries()) {
    const key = normalizeOab(oab.uf, oab.number);
    if (!key) {
      throw new MonitoredOabError(
        `OAB inválida: ${oab.number}/${oab.uf}.`,
        400,
        "INVALID_OAB",
      );
    }
    const [uf, number] = key.split(":") as [string, string];
    const existing = await db.monitoredOab.findUnique({
      where: { tenantId_uf_number: { tenantId, uf, number } },
      select: { id: true, djenEnabled: true },
    });
    const row =
      existing ??
      (await addMonitoredOab(
        {
          tenantId,
          uf,
          number,
          label: index === 0 ? (input.professionalName ?? null) : null,
          actorId,
        },
        db,
      ));
    oabIds.push(row.id);
    if (!row.djenEnabled) {
      try {
        await setDjenEnabled(
          { tenantId, id: row.id, enabled: true, actorId },
          db,
        );
      } catch (error) {
        if (!(
          error instanceof MonitoredOabError && error.code === "OAB_LIMIT"
        )) {
          throw error;
        }
        offers.push({
          code: "DJEN_LIMIT",
          oab: key,
          href: "/painel/configuracoes/upgrade-extras",
          message: error.message,
        });
      }
    }
  }

  const activations: ActivationView[] = [];
  if (oabIds.length) {
    const commercial = await getSijCommercialView(tenantId, db);
    if (!commercial.entitled) {
      offers.push({
        code: "SIJ_NOT_IN_PLAN",
        href: commercial.offer,
        message:
          "O monitoramento jurídico avançado faz parte de outros planos. Suas OABs ficam cadastradas e a consulta de publicações judiciais, incluída no plano, já pode ser usada.",
      });
    } else {
      for (const id of oabIds) {
        try {
          activations.push(
            await requestSijActivation(
              { tenantId, monitoredOabId: id, actorId, retro: input.retro },
              { db, deliver: deps.deliver },
            ),
          );
        } catch (error) {
          if (
            error instanceof ActivationError &&
            error.code === "SIJ_OAB_LIMIT"
          ) {
            offers.push({
              code: "SIJ_OAB_LIMIT",
              href: commercial.offer,
              message: error.message,
            });
            continue;
          }
          if (
            error instanceof ActivationError &&
            error.code === "ALREADY_ACTIVE"
          ) {
            continue;
          }
          throw error;
        }
      }
    }
  }
  return { oabIds, activations, offers };
}

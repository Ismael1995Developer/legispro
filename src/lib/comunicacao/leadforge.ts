/**
 * Anúncios e novidades da LeadForge para o escritório (Bug-033).
 *
 * O conteúdo é publicado na Gestão SaaS da LeadForge, que escolhe o que este
 * escritório vê pelo plano DELE no LegisPro. Aqui só se busca, por
 * `GET {LEADFORGE_BRIDGE_URL}/api/platform/legispro/comunicacao?tenantSlug=…`
 * com `x-platform-secret` (mesma configuração da IA), se VALIDA e se guarda por
 * alguns minutos por escritório. Sem ponte configurada ou com erro, devolve
 * listas vazias: aviso nunca quebra o painel.
 */

import { z } from "zod";
import {
  readIaBridgeConfig,
  type IaBridgeConfig,
} from "@/lib/ia/leadforge-client";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const httpsUrl = z
  .string()
  .max(500)
  .refine((value) => /^https:\/\//i.test(value), "só https");

const announcementSchema = z.object({
  id,
  format: z.enum(["STRIP", "CORNER", "MODAL"]),
  title: z.string().min(1).max(200),
  body: z.string().max(2000),
  linkLabel: z.string().max(80).nullable(),
  linkUrl: httpsUrl.nullable(),
  /**
   * Feature-039: documento HTML isolado (já com CSP) montado pela LeadForge.
   * Sem a CSP no documento, descarta-se o HTML e fica o texto.
   */
  frameHtml: z
    .string()
    .max(30000)
    .nullable()
    .optional()
    .transform((value) =>
      value && value.includes("Content-Security-Policy") ? value : null,
    ),
  /**
   * Feature-038.4: caminho PÚBLICO da imagem na LeadForge. Só aceita o caminho
   * da rota de imagem de anúncio; qualquer outro valor é descartado. A URL
   * absoluta é montada com a base da ponte, nunca com texto vindo da resposta.
   */
  imageUrl: z
    .string()
    .regex(/^\/api\/public\/saas\/anuncio-imagem\/[A-Za-z0-9]{10,40}$/)
    .nullable()
    .optional()
    .catch(null),
});

const newsSchema = z.object({
  id,
  title: z.string().min(1).max(200),
  body: z.string().max(5000),
  linkLabel: z.string().max(80).nullable(),
  linkUrl: httpsUrl.nullable(),
  publishedAt: z.string().max(40),
});

const isoInstant = z.string().datetime({ offset: true });

/**
 * Aviso de manutenção programada (Feature-064): só texto e datas. A ciência de
 * cada usuário fica aqui (`AnnouncementReceipt`), nunca na LeadForge.
 */
export const maintenanceSchema = z.object({
  id,
  title: z.string().min(1).max(200),
  body: z.string().max(2000),
  startsAt: isoInstant,
  endsAt: isoInstant.nullable(),
  showPopup: z.boolean(),
  publishedAt: isoInstant,
  /**
   * true = vigente (pode abrir o pop-up); false = desativado ou expirado,
   * enviado só para o histórico. Sem o campo, vale como vigente.
   */
  live: z.boolean().default(true),
});

/**
 * Lista de avisos de manutenção. LeadForge sem a Feature-064 não manda a
 * chave (vira lista vazia); um item fora do formato é descartado sozinho, sem
 * levar junto os anúncios e as novidades.
 */
const maintenanceList = z
  .array(z.unknown())
  .max(20)
  .optional()
  .catch(undefined)
  .transform((items) =>
    (items ?? []).flatMap((item) => {
      const parsed = maintenanceSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  );

/** Forma devolvida pela LeadForge. Campo desconhecido é ignorado. */
export const communicationsSchema = z.object({
  announcements: z.array(announcementSchema).max(50),
  news: z.array(newsSchema).max(50),
  maintenance: maintenanceList,
});

export type Communications = z.infer<typeof communicationsSchema>;
export type Announcement = Communications["announcements"][number];
export type NewsItem = Communications["news"][number];
export type MaintenanceNotice = Communications["maintenance"][number];

export const EMPTY: Communications = {
  announcements: [],
  news: [],
  maintenance: [],
};

const SUCCESS_TTL_MS = 5 * 60_000;
const FAILURE_TTL_MS = 60_000;
const TIMEOUT_MS = 4_000;

const cache = new Map<
  string,
  { at: number; ttl: number; data: Communications }
>();

export function resetCommunicationsCache(): void {
  cache.clear();
}

async function fetchFresh(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch,
): Promise<Communications | null> {
  try {
    const res = await fetchImpl(
      `${config.baseUrl}/api/platform/legispro/comunicacao?tenantSlug=${encodeURIComponent(tenantSlug)}`,
      {
        headers: { "x-platform-secret": config.secret },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const parsed = communicationsSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    return {
      ...parsed.data,
      announcements: parsed.data.announcements.map((item) => ({
        ...item,
        imageUrl: item.imageUrl ? `${config.baseUrl}${item.imageUrl}` : null,
      })),
    };
  } catch {
    return null;
  }
}

/**
 * O que a LeadForge publicou para o escritório agora. Nunca lança; sem ponte
 * ou com falha, listas vazias (a falha fica em cache por 1 minuto para não
 * insistir a cada tela).
 */
export async function getCommunications(
  tenantSlug: string,
  options: {
    env?: Readonly<Record<string, string | undefined>>;
    fetchImpl?: typeof fetch;
    now?: number;
  } = {},
): Promise<Communications> {
  const config = readIaBridgeConfig(options.env);
  if (!config) return EMPTY;
  const now = options.now ?? Date.now();
  const hit = cache.get(tenantSlug);
  if (hit && now - hit.at < hit.ttl) return hit.data;
  const fresh = await fetchFresh(
    config,
    tenantSlug,
    options.fetchImpl ?? fetch,
  );
  // Falha passageira não apaga o que já se mostrava.
  const data = fresh ?? hit?.data ?? EMPTY;
  cache.set(tenantSlug, {
    at: now,
    ttl: fresh ? SUCCESS_TTL_MS : FAILURE_TTL_MS,
    data,
  });
  return data;
}

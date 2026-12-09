/**
 * Vídeos publicados da landing. Vêm da LeadForge. Sem resposta válida, a
 * seção não aparece: a página não inventa depoimento.
 */

import { z } from "zod";
import { readLeadforgeBase } from "./offer";

const videoSchema = z.object({
  slot: z.number().int().min(1).max(3),
  title: z.string().trim().min(1).max(120),
  caption: z.string().trim().max(240),
  url: z.string().trim().max(500),
});

export const landingVideosSchema = z
  .object({
    videos: z.array(videoSchema).max(3),
  })
  .transform((body) => ({
    videos: body.videos.filter((video) => isAllowedPublicVideoUrl(video.url)),
  }));

export type LandingVideo = z.infer<typeof videoSchema>;

export function isAllowedPublicVideoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.replace(/^www\./, "");
    if (
      host === "youtube.com" ||
      host === "youtube-nocookie.com" ||
      host.endsWith(".youtube.com") ||
      host === "vimeo.com" ||
      host === "player.vimeo.com"
    ) {
      return true;
    }
    return /\.(mp4|webm)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function isEmbedVideoUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.replace(/^www\./, "");
    return (
      host === "youtube.com" ||
      host === "youtube-nocookie.com" ||
      host.endsWith(".youtube.com") ||
      host === "vimeo.com" ||
      host === "player.vimeo.com"
    );
  } catch {
    return false;
  }
}

const SUCCESS_TTL_MS = 5 * 60_000;
let cache: { at: number; videos: LandingVideo[] } | null = null;

export function resetVideoCache(): void {
  cache = null;
}

export async function fetchLandingVideos(
  fetchImpl: typeof fetch = fetch,
  env: Readonly<Record<string, string | undefined>> = process.env,
  now: number = Date.now(),
): Promise<LandingVideo[]> {
  if (cache && now - cache.at < SUCCESS_TTL_MS) return cache.videos;
  const base = readLeadforgeBase(env);
  if (!base) return [];
  try {
    const res = await fetchImpl(`${base}/api/public/saas/legispro/videos`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return [];
    const parsed = landingVideosSchema.safeParse(await res.json());
    const videos = parsed.success ? parsed.data.videos : [];
    cache = { at: now, videos };
    return videos;
  } catch {
    return [];
  }
}

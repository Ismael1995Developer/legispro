"use client";

import { useEffect, useState } from "react";
import {
  isAllowedPublicVideoUrl,
  isEmbedVideoUrl,
  type LandingVideo,
} from "@/lib/landing/videos";
import {
  META_CONSENT_EVENT,
  readDocumentConsent,
  type MarketingConsent,
} from "@/lib/landing/meta-consent";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-dark";

/**
 * Prova em vídeo. Sem vídeo publicado, não renderiza seção, estrela nem
 * depoimento. O embed de terceiro só entra depois do clique e do aceite.
 */
export function LandingVideos() {
  const [videos, setVideos] = useState<LandingVideo[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [consent, setConsent] = useState<MarketingConsent | null>(null);

  useEffect(() => {
    setConsent(readDocumentConsent());
    const sync = () => setConsent(readDocumentConsent());
    window.addEventListener(META_CONSENT_EVENT, sync);
    return () => window.removeEventListener(META_CONSENT_EVENT, sync);
  }, []);

  useEffect(() => {
    let cancel = false;
    void fetch("/api/landing/videos")
      .then((response) => response.json())
      .then((body: { videos?: unknown }) => {
        if (cancel || !Array.isArray(body.videos)) return;
        const next = body.videos.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const video = item as LandingVideo;
          if (
            typeof video.title !== "string" ||
            typeof video.url !== "string" ||
            !isAllowedPublicVideoUrl(video.url)
          ) {
            return [];
          }
          return [video];
        });
        setVideos(next.slice(0, 3));
      })
      .catch(() => {
        if (!cancel) setVideos([]);
      });
    return () => {
      cancel = true;
    };
  }, []);

  if (!videos || videos.length === 0) return null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": videos.map((video) => ({
      "@type": "VideoObject",
      name: video.title,
      description: video.caption || video.title,
      embedUrl: video.url,
    })),
  };

  return (
    <section
      id="videos"
      className="scroll-mt-4 bg-neutral-white px-4 py-16 sm:px-6 sm:py-24"
      aria-labelledby="videos-titulo"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd)
            .replace(/</g, "\\u003c")
            .replace(/>/g, "\\u003e")
            .replace(/&/g, "\\u0026"),
        }}
      />
      <div className="mx-auto w-full max-w-6xl">
        <h2
          id="videos-titulo"
          className="text-3xl font-semibold tracking-tight text-legis-ink sm:text-4xl"
        >
          O LegisPro em uso
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-legis-muted">
          Demonstrações publicadas pela LeadForge. Os dados de tela são
          fictícios.
        </p>
        <ul className="mt-10 grid gap-6 lg:grid-cols-3">
          {videos.map((video) => {
            const playing = open === video.slot;
            const embed = isEmbedVideoUrl(video.url);
            const canEmbed = !embed || consent === "granted";
            return (
              <li
                key={video.slot}
                className="overflow-hidden rounded-2xl border border-neutral-light bg-legis-canvas"
              >
                <div className="flex aspect-video items-center justify-center bg-legis-navy">
                  {playing && canEmbed && embed ? (
                    <iframe
                      title={video.title}
                      src={video.url}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  ) : playing && canEmbed ? (
                    <video
                      className="h-full w-full"
                      controls
                      src={video.url}
                      title={video.title}
                    />
                  ) : (
                    <button
                      type="button"
                      className={`rounded-xl bg-legis-gold px-4 py-2 text-sm text-legis-navy-dark ${FOCUS}`}
                      onClick={() => {
                        if (!canEmbed) {
                          window.open(
                            video.url,
                            "_blank",
                            "noopener,noreferrer",
                          );
                          return;
                        }
                        setOpen(video.slot);
                      }}
                    >
                      {canEmbed ? "Reproduzir" : "Abrir vídeo"}
                    </button>
                  )}
                </div>
                <div className="p-4">
                  <h3 className="text-base font-semibold text-legis-ink">
                    {video.title}
                  </h3>
                  {video.caption ? (
                    <p className="mt-2 text-sm leading-relaxed text-legis-muted">
                      {video.caption}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

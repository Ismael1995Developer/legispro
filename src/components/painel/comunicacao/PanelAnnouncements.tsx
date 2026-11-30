"use client";

/**
 * Avisos da LeadForge no painel (Bug-033), com a mesma regra do LeadForge Flow:
 * no máximo um por formato, tudo se fecha (botão e Esc), e fechar vale para
 * quem clicou.
 *
 * - Faixa: no topo do conteúdo, em todas as telas.
 * - Cartão: canto inferior direito (faixa na base em tela estreita).
 * - Popup: só na tela inicial do painel (dashboard); fechar é dispensar.
 *
 * Texto sempre como texto; link só https (validado no servidor), em nova aba.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Megaphone, X } from "lucide-react";
import { useComunicacao, type PanelAnnouncement } from "./ComunicacaoProvider";
import { FRAME_HEIGHT, SandboxedHtmlFrame } from "./SandboxedHtmlFrame";
import { MaintenanceNotice } from "./MaintenanceNotice";

export function AnnouncementLink({
  item,
  className = "",
}: {
  item: Pick<PanelAnnouncement, "linkLabel" | "linkUrl">;
  className?: string;
}) {
  if (!item.linkUrl || !item.linkLabel) return null;
  return (
    <a
      href={item.linkUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`font-semibold text-secondary-dark underline underline-offset-2 hover:text-legis-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary ${className}`}
    >
      {item.linkLabel}
    </a>
  );
}

/** Imagem do anúncio (só raster, vinda da LeadForge); decorativa. */
function AnnouncementImage({
  item,
  className,
}: {
  item: Pick<PanelAnnouncement, "imageUrl">;
  className: string;
}) {
  if (!item.imageUrl) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- imagem externa da LeadForge, tamanho livre
    <img
      src={item.imageUrl}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}

function CloseButton({
  onClick,
  label,
  buttonRef,
}: {
  onClick: () => void;
  label: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-legis-muted hover:bg-neutral-light hover:text-legis-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

/**
 * Faixa de aviso. No desktop mora na faixa azul do topo (`variant="header"`,
 * texto em uma linha, o resto vai no `title`); em tela estreita o cabeçalho não
 * comporta texto, então a faixa vem logo abaixo dele (`variant="inline"`).
 */
export function AnnouncementStrip({
  variant,
}: {
  variant: "header" | "inline";
}) {
  const { announcements, dismiss } = useComunicacao();
  const strip = announcements.find((item) => item.format === "STRIP");
  if (!strip) return null;

  if (variant === "header") {
    if (strip.frameHtml) {
      return (
        <section
          aria-label="Aviso"
          className="mx-4 hidden min-w-0 flex-1 items-center gap-2 lg:flex"
        >
          <SandboxedHtmlFrame
            title={strip.title}
            doc={strip.frameHtml}
            height={FRAME_HEIGHT.STRIP}
            className="min-w-0 flex-1 overflow-hidden rounded-lg"
          />
          <button
            type="button"
            onClick={() => dismiss(strip.id)}
            aria-label="Fechar aviso"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/80 hover:bg-white/15 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      );
    }
    return (
      <section
        aria-label="Aviso"
        title={`${strip.title} ${strip.body}`}
        className="mx-4 hidden min-w-0 flex-1 items-center gap-3 rounded-lg border border-secondary/50 bg-white/10 px-3 py-1.5 text-sm text-white lg:flex"
      >
        <Megaphone
          className="h-4 w-4 shrink-0 text-secondary"
          aria-hidden="true"
        />
        <p className="min-w-0 flex-1 truncate">
          <strong className="font-semibold">{strip.title}</strong>{" "}
          <span className="text-white/80">{strip.body}</span>
        </p>
        {strip.linkUrl && strip.linkLabel ? (
          <a
            href={strip.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 font-semibold text-secondary underline underline-offset-2 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
          >
            {strip.linkLabel}
          </a>
        ) : null}
        <button
          type="button"
          onClick={() => dismiss(strip.id)}
          aria-label="Fechar aviso"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/80 hover:bg-white/15 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    );
  }

  if (strip.frameHtml) {
    return (
      <section
        aria-label="Aviso"
        className="mb-4 flex items-center gap-2 overflow-hidden rounded-xl sm:mb-6 lg:hidden"
      >
        <SandboxedHtmlFrame
          title={strip.title}
          doc={strip.frameHtml}
          height={FRAME_HEIGHT.STRIP}
          className="min-w-0 flex-1 overflow-hidden rounded-xl"
        />
        <CloseButton onClick={() => dismiss(strip.id)} label="Fechar aviso" />
      </section>
    );
  }
  return (
    <section
      aria-label="Aviso"
      className="mb-4 flex items-start gap-3 rounded-xl border border-secondary/40 border-l-4 border-l-secondary bg-neutral-white px-4 py-3 shadow-sm sm:mb-6 lg:hidden"
    >
      <Megaphone
        className="mt-0.5 h-5 w-5 shrink-0 text-secondary-dark"
        aria-hidden="true"
      />
      <AnnouncementImage item={strip} className="h-8 w-auto shrink-0 rounded" />
      <p className="min-w-0 flex-1 text-sm text-legis-ink">
        <strong className="font-semibold">{strip.title}</strong>{" "}
        <span className="whitespace-pre-line text-legis-muted">
          {strip.body}
        </span>{" "}
        <AnnouncementLink item={strip} />
      </p>
      <CloseButton onClick={() => dismiss(strip.id)} label="Fechar aviso" />
    </section>
  );
}

function AnnouncementModal({
  item,
  onClose,
}: {
  item: PanelAnnouncement;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Fechar"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-legis-navy-dark/60"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="legis-anuncio-titulo"
        aria-describedby={item.frameHtml ? undefined : "legis-anuncio-texto"}
        className="relative w-full max-w-md overflow-hidden rounded-2xl bg-neutral-white shadow-2xl"
      >
        <div className="h-1.5 bg-secondary" aria-hidden="true" />
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <h2
              id="legis-anuncio-titulo"
              className="text-lg font-bold text-legis-ink"
            >
              {item.title}
            </h2>
            <CloseButton
              onClick={onClose}
              label="Fechar anúncio"
              buttonRef={closeRef}
            />
          </div>
          {!item.frameHtml ? (
            <AnnouncementImage
              item={item}
              className="mt-3 max-h-48 w-full rounded-lg object-cover"
            />
          ) : null}
          {item.frameHtml ? (
            <SandboxedHtmlFrame
              title={item.title}
              doc={item.frameHtml}
              height={FRAME_HEIGHT.MODAL}
              className="mt-3 overflow-hidden rounded-lg"
            />
          ) : (
            <p
              id="legis-anuncio-texto"
              className="mt-2 whitespace-pre-line text-sm text-legis-muted"
            >
              {item.body}
            </p>
          )}
          {!item.frameHtml && item.linkUrl && item.linkLabel ? (
            <a
              href={item.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center rounded-lg bg-legis-navy px-4 py-2.5 text-sm font-semibold text-neutral-white hover:bg-legis-navy-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
            >
              {item.linkLabel}
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Tela inicial do painel (`/painel` redireciona para o dashboard). */
const HOME_PATHS = new Set(["/painel", "/painel/dashboard"]);

/** Cartão de canto e popup (fora do fluxo do conteúdo). */
export function AnnouncementOverlays() {
  const pathname = usePathname();
  const { announcements, dismiss } = useComunicacao();
  const corner = announcements.find((item) => item.format === "CORNER");
  const modal = announcements.find((item) => item.format === "MODAL");

  return (
    <>
      {corner ? (
        <aside
          aria-label="Novidade"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-secondary/40 bg-neutral-white p-4 shadow-lg sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-80 sm:rounded-xl sm:border"
        >
          <div className="flex items-start gap-2">
            {corner.frameHtml ? (
              <SandboxedHtmlFrame
                title={corner.title}
                doc={corner.frameHtml}
                height={FRAME_HEIGHT.CORNER}
                className="min-w-0 flex-1 overflow-hidden rounded-lg"
              />
            ) : (
              <p className="min-w-0 flex-1 text-sm text-legis-ink">
                <AnnouncementImage
                  item={corner}
                  className="mb-2 max-h-28 w-full rounded-lg object-cover"
                />
                <strong className="block font-semibold">{corner.title}</strong>
                <span className="mt-1 block whitespace-pre-line text-legis-muted">
                  {corner.body}
                </span>
                <AnnouncementLink item={corner} className="mt-2 inline-block" />
              </p>
            )}
            <CloseButton
              onClick={() => dismiss(corner.id)}
              label="Fechar novidade"
            />
          </div>
        </aside>
      ) : null}

      {modal && HOME_PATHS.has(pathname) ? (
        <AnnouncementModal item={modal} onClose={() => dismiss(modal.id)} />
      ) : null}

      {/* Feature-064: aviso de manutenção, em qualquer tela e sem bloquear. */}
      <MaintenanceNotice />
    </>
  );
}

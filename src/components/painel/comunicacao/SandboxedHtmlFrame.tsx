/**
 * Anúncio em HTML da LeadForge (Feature-039), isolado: `iframe srcDoc` com
 * `sandbox` SEM `allow-scripts` e SEM `allow-same-origin` — o HTML não entra no
 * DOM do painel nem executa código. `allow-popups` só serve para o link
 * (`target="_blank"`) abrir a nova aba. O documento, já com CSP, é montado pela
 * LeadForge e conferido em `lib/comunicacao/leadforge.ts`.
 */

/** Altura fixa por formato (combinada com a LeadForge). */
export const FRAME_HEIGHT = { STRIP: 44, CORNER: 180, MODAL: 320 } as const;

export function SandboxedHtmlFrame({
  doc,
  height,
  title,
  className = "",
}: {
  doc: string;
  height: number;
  title: string;
  className?: string;
}) {
  return (
    <iframe
      title={title}
      srcDoc={doc}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      loading="lazy"
      scrolling="no"
      style={{ height }}
      className={`block w-full border-0 bg-transparent ${className}`}
    />
  );
}

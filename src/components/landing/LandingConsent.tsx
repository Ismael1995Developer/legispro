"use client";

import { useEffect, useState } from "react";
import { Check, Cookie, Settings, X } from "lucide-react";
import {
  readDocumentConsent,
  writeDocumentConsent,
  META_CONSENT_EVENT,
  type MarketingConsent,
} from "@/lib/landing/meta-consent";

export const OPEN_CONSENT_EVENT = "lp-mkt-consent-open";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-dark";

const OUTLINE = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-neutral-light bg-neutral-white px-4 py-2 text-sm text-legis-ink ${FOCUS}`;
const PRIMARY = `inline-flex min-h-11 items-center justify-center rounded-xl bg-legis-navy px-4 py-2 text-sm text-neutral-white ${FOCUS}`;
const BANNER_CHOICE = `inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-neutral-light bg-neutral-white px-1.5 py-1.5 text-center text-[11px] leading-tight text-legis-ink sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${FOCUS}`;
const BANNER_PRIMARY = `inline-flex min-h-11 items-center justify-center rounded-xl bg-legis-navy px-1.5 py-1.5 text-center text-[11px] leading-tight text-neutral-white sm:px-4 sm:py-2 sm:text-sm ${FOCUS}`;

/**
 * Banner da landing, no mesmo formato do aviso da LeadForge.
 * Aceitar liga a medição. Recusar deixa Pixel e Google desligados.
 * Com decisão já gravada, o aviso some; o rodapé reabre as preferências.
 */
export function LandingConsent({
  initial,
  privacyHref,
}: {
  initial: MarketingConsent | null;
  privacyHref?: string | null;
}) {
  const [consent, setConsent] = useState<MarketingConsent | null>(initial);
  const [forced, setForced] = useState(false);
  const [preferences, setPreferences] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    setConsent(readDocumentConsent());
    const sync = () => setConsent(readDocumentConsent());
    const open = () => {
      setMarketing(readDocumentConsent() === "granted");
      setPreferences(true);
      setForced(true);
    };
    window.addEventListener(META_CONSENT_EVENT, sync);
    window.addEventListener(OPEN_CONSENT_EVENT, open);
    return () => {
      window.removeEventListener(META_CONSENT_EVENT, sync);
      window.removeEventListener(OPEN_CONSENT_EVENT, open);
    };
  }, []);

  if (!forced && consent !== null) return null;

  const acceptAll = () => {
    writeDocumentConsent("granted");
    setForced(false);
    setPreferences(false);
  };
  const rejectOptional = () => {
    writeDocumentConsent("denied");
    setForced(false);
    setPreferences(false);
  };
  const save = () => {
    writeDocumentConsent(marketing ? "granted" : "denied");
    setForced(false);
    setPreferences(false);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 p-2 sm:p-4">
      <section
        aria-label="Cookies de marketing"
        className={`mx-auto max-h-[calc(100vh-1rem)] max-w-6xl overflow-y-auto rounded-2xl border border-neutral-light bg-neutral-white shadow-2xl sm:max-h-[calc(100vh-2rem)] ${
          preferences ? "p-5 sm:p-6" : "p-3 sm:p-6"
        }`}
      >
        {preferences ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-legis-ink">
                Configurações de cookies
              </h2>
              <button
                type="button"
                className={OUTLINE}
                aria-label="Fechar"
                onClick={() => setPreferences(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <Category
              title="Cookies necessários"
              text="Essenciais para a página funcionar. Não podem ser desligados."
              locked
            />
            <Category
              title="Marketing"
              text="Mede a visita e o interesse em assinar, na Meta e no Google. Sem este aceite, nada é enviado."
              checked={marketing}
              onToggle={() => setMarketing((value) => !value)}
            />
            <div className="flex flex-col gap-3 border-t border-neutral-light pt-4 sm:flex-row">
              <button
                type="button"
                className={`${OUTLINE} sm:flex-1`}
                onClick={rejectOptional}
              >
                Rejeitar opcionais
              </button>
              <button
                type="button"
                className={`${PRIMARY} sm:flex-1`}
                onClick={save}
              >
                <Check className="mr-2 h-4 w-4" aria-hidden="true" />
                Salvar preferências
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:items-start sm:gap-4 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full bg-legis-navy sm:flex">
                <Cookie
                  className="h-6 w-6 text-legis-gold-light"
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold leading-tight text-legis-ink sm:text-lg">
                  Sua privacidade é importante para nós
                </h2>
                <p className="mt-1 hidden text-sm leading-relaxed text-legis-muted sm:block">
                  Utilizamos cookies e tecnologias semelhantes para medir a
                  visita e, mediante sua autorização, o interesse em assinar.
                  Você pode aceitar todos, rejeitar os opcionais ou configurar
                  as preferências.
                  {privacyHref ? (
                    <>
                      {" "}
                      Consulte também nossa{" "}
                      <a
                        href={privacyHref}
                        className={`font-medium text-legis-navy underline underline-offset-2 ${FOCUS}`}
                      >
                        Política de Privacidade
                      </a>
                      .
                    </>
                  ) : null}
                </p>
                {privacyHref ? (
                  <a
                    href={privacyHref}
                    className={`mt-1 inline-block text-sm font-medium text-legis-navy underline underline-offset-2 sm:hidden ${FOCUS}`}
                  >
                    Política de Privacidade
                  </a>
                ) : null}
              </div>
            </div>
            <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:flex-row sm:gap-3 lg:w-auto">
              <button
                type="button"
                className={BANNER_CHOICE}
                onClick={() => {
                  setMarketing(consent === "granted");
                  setPreferences(true);
                }}
              >
                <Settings
                  className="hidden h-4 w-4 sm:block"
                  aria-hidden="true"
                />
                Configurar preferências
              </button>
              <button
                type="button"
                className={BANNER_CHOICE}
                onClick={rejectOptional}
              >
                Rejeitar opcionais
              </button>
              <button
                type="button"
                className={BANNER_PRIMARY}
                onClick={acceptAll}
              >
                Aceitar todos
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Category({
  title,
  text,
  locked,
  checked,
  onToggle,
}: {
  title: string;
  text: string;
  locked?: boolean;
  checked?: boolean;
  onToggle?: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-neutral-light px-4 py-3">
      <span>
        <span className="block text-sm font-semibold text-legis-ink">
          {title}
        </span>
        <span className="mt-1 block text-sm text-legis-muted">{text}</span>
      </span>
      {locked ? (
        <span className="shrink-0 text-xs text-legis-muted">Sempre ativo</span>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          data-state={checked ? "on" : "off"}
          className={`legis-switch shrink-0 ${FOCUS}`}
          onClick={onToggle}
        >
          <span />
        </button>
      )}
    </div>
  );
}

/** Reabre o aviso a partir do rodapé, depois que a decisão já foi gravada. */
export function LandingCookieSettings() {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center rounded px-1 text-sm text-legis-mist hover:text-legis-gold-light hover:underline ${FOCUS}`}
      onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}
    >
      Preferências de cookies
    </button>
  );
}

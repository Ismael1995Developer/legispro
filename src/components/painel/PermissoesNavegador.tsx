"use client";

import { useEffect, useRef, useState } from "react";
import {
  GEO_ASKED_KEY,
  NOTIFY_ASKED_KEY,
  readAskedAt,
  shouldRequestPermission,
  type BrowserPermissionState,
} from "@/lib/browser/permissions";
import { hasOtherOpenModal } from "./panel-shell-behavior";

type Ask = { geo: boolean; notify: boolean };

/**
 * No primeiro acesso pede localização e notificação. Se o usuário adiar ou
 * o navegador recusar, só volta a pedir depois de 12 horas.
 *
 * Hotfix de layout: espera a tela ficar livre. Se a configuração inicial do
 * escritório (ou outro modal) estiver aberta, este pedido não abre por baixo
 * dela; aparece quando ela fechar.
 */
export default function PermissoesNavegador() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(true);
  const ownRef = useRef<HTMLDivElement>(null);

  const waiting = ask !== null || note !== null;
  useEffect(() => {
    if (!waiting) return;
    const check = () => setBlocked(hasOtherOpenModal(document, ownRef.current));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-modal"],
    });
    return () => observer.disconnect();
  }, [waiting]);

  useEffect(() => {
    let active = true;
    void Promise.all([geoState(), notifyState()]).then(([geo, notify]) => {
      if (!active) return;
      const now = Date.now();
      const next = {
        geo: shouldRequestPermission({
          state: geo,
          lastAskedAt: readAskedAt(localStorage, GEO_ASKED_KEY),
          now,
        }),
        notify: shouldRequestPermission({
          state: notify,
          lastAskedAt: readAskedAt(localStorage, NOTIFY_ASKED_KEY),
          now,
        }),
      };
      if (next.geo || next.notify) setAsk(next);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!ask) return null;

  function later() {
    const now = String(Date.now());
    if (ask?.geo) localStorage.setItem(GEO_ASKED_KEY, now);
    if (ask?.notify) localStorage.setItem(NOTIFY_ASKED_KEY, now);
    setAsk(null);
  }

  async function allowGeo() {
    localStorage.setItem(GEO_ASKED_KEY, String(Date.now()));
    const granted = await requestLocation();
    if (!granted) {
      setNote(
        "O navegador não liberou a localização. No cadeado da barra de endereço, permita o acesso para ver o clima.",
      );
    }
    setAsk((current) => {
      if (!current) return current;
      const next = { ...current, geo: false };
      if (!granted || next.notify) return next;
      return null;
    });
  }

  async function allowNotify() {
    localStorage.setItem(NOTIFY_ASKED_KEY, String(Date.now()));
    const granted = await requestNotifications();
    if (!granted) {
      setNote(
        "O navegador não liberou as notificações. No cadeado da barra de endereço, permita os avisos.",
      );
    }
    setAsk((current) => {
      if (!current) return current;
      const next = { ...current, notify: false };
      if (!granted || next.geo) return next;
      return null;
    });
  }

  const pending = ask.geo || ask.notify;
  if (!pending && !note) return null;
  if (blocked) return null;

  return (
    <div
      ref={ownRef}
      className="fixed inset-0 z-40 flex items-end justify-center bg-gray-900/30 p-4 sm:items-center"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="permissoes-navegador-titulo"
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2
          id="permissoes-navegador-titulo"
          className="text-lg font-semibold text-gray-900"
        >
          Permissões do navegador
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          A localização libera o clima na sua cidade. As notificações avisam
          prazos e compromissos neste computador.
        </p>
        {note ? <p className="mt-3 text-sm text-amber-800">{note}</p> : null}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700"
            onClick={later}
          >
            Agora não
          </button>
          {ask.notify ? (
            <button
              type="button"
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800"
              onClick={() => void allowNotify()}
            >
              Permitir notificações
            </button>
          ) : null}
          {ask.geo ? (
            <button
              type="button"
              className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
              onClick={() => void allowGeo()}
            >
              Permitir localização
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}

async function geoState(): Promise<BrowserPermissionState> {
  if (!navigator.geolocation) return "unsupported";
  return queryPermission("geolocation");
}

async function notifyState(): Promise<BrowserPermissionState> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return queryPermission("notifications");
}

async function queryPermission(
  name: "geolocation" | "notifications",
): Promise<BrowserPermissionState> {
  try {
    if (!navigator.permissions?.query) return "prompt";
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (status.state === "granted" || status.state === "denied") {
      return status.state;
    }
    return "prompt";
  } catch {
    return "prompt";
  }
}

function requestLocation(): Promise<boolean> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => {
        window.dispatchEvent(new Event("legispro-location-granted"));
        resolve(true);
      },
      () => resolve(false),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 },
    );
  });
}

async function requestNotifications(): Promise<boolean> {
  try {
    const result = await Notification.requestPermission();
    return result === "granted";
  } catch {
    return false;
  }
}

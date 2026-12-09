"use client";

import { useEffect } from "react";
import { sectionIdFromHref, urlWithoutHash } from "@/lib/landing/anchors";

function scrollToSection(id: string, smooth: boolean): boolean {
  const target = document.getElementById(id);
  if (!target) return false;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({
    behavior: smooth && !reduce ? "smooth" : "auto",
    block: "start",
  });
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  return true;
}

function clearHash() {
  const clean = urlWithoutHash(window.location.href);
  if (clean !== window.location.href) {
    window.history.replaceState(window.history.state, "", clean);
  }
}

/**
 * Links `#secao` da landing rolam até a seção sem deixar o `#` na barra.
 * O `href` continua no HTML: sem JavaScript, a âncora funciona igual.
 * Quem chega por `/#planos` (anúncio, página da agência) desce até a seção
 * e o endereço fica limpo. A seção pode descer enquanto blocos de cima
 * carregam: até o visitante mexer na página, a rolagem acompanha.
 */
export function LandingAnchors() {
  useEffect(() => {
    let stop = () => {};
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const id = sectionIdFromHref(link.getAttribute("href"));
      if (!id || !document.getElementById(id)) return;
      event.preventDefault();
      stop();
      scrollToSection(id, true);
      clearHash();
    };
    document.addEventListener("click", onClick);

    const initial = sectionIdFromHref(window.location.hash);
    if (initial) {
      clearHash();
      let userMoved = false;
      const markMoved = () => {
        userMoved = true;
      };
      const follow = () => {
        if (!userMoved) scrollToSection(initial, false);
      };
      follow();
      const observer = new ResizeObserver(follow);
      observer.observe(document.body);
      const timer = window.setTimeout(() => stop(), 4000);
      const events = ["wheel", "touchstart", "keydown", "mousedown"] as const;
      events.forEach((name) =>
        window.addEventListener(name, markMoved, { passive: true }),
      );
      stop = () => {
        observer.disconnect();
        window.clearTimeout(timer);
        events.forEach((name) => window.removeEventListener(name, markMoved));
      };
    }

    return () => {
      document.removeEventListener("click", onClick);
      stop();
    };
  }, []);

  return null;
}

"use client";

import { useEffect } from "react";

const SELECTOR = ".land-reveal";
const STEP_MS = 90;
const MAX_DELAY_MS = 450;

/**
 * Entrada suave dos blocos ao rolar, em qualquer navegador. O conteúdo só
 * fica escondido depois que esta classe liga no `<html>`: sem JavaScript, ou
 * com movimento reduzido, tudo aparece de uma vez. Blocos que chegam depois
 * (demonstração, planos atualizados) entram no mesmo efeito.
 */
export function LandingReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;

    const root = document.documentElement;
    const intersection = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-visible");
          intersection.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );

    const watch = (el: Element) => {
      if (!(el instanceof HTMLElement) || el.dataset.landReveal) return;
      el.dataset.landReveal = "1";
      const siblings = el.parentElement
        ? [...el.parentElement.children].filter((child) =>
            child.matches(SELECTOR),
          )
        : [];
      const index = Math.max(0, siblings.indexOf(el));
      el.style.setProperty(
        "--land-delay",
        `${Math.min(index * STEP_MS, MAX_DELAY_MS)}ms`,
      );
      intersection.observe(el);
    };

    document.querySelectorAll(SELECTOR).forEach(watch);
    root.classList.add("land-js");

    const mutation = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches(SELECTOR)) watch(node);
          node.querySelectorAll(SELECTOR).forEach(watch);
        });
      }
    });
    mutation.observe(document.body, { childList: true, subtree: true });

    return () => {
      intersection.disconnect();
      mutation.disconnect();
      root.classList.remove("land-js");
    };
  }, []);

  return null;
}

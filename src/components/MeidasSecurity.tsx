"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";

const STORAGE_KEY = "security-warning-viewed";

export default function MeidasSecurity() {
  const [showModal, setShowModal] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(
    null,
  );

  useEffect(() => {
    // Só roda no cliente
    const overlayRoot = document.getElementById("overlay-root");
    setPortalContainer(overlayRoot || document.body);

    // Verificar se o usuário já viu o aviso
    const hasViewed = localStorage.getItem(STORAGE_KEY);
    if (hasViewed) return;

    // Pequeno delay para melhor UX
    const timer = setTimeout(() => {
      setShowModal(true);
      // Pequeno delay para animação CSS
      setTimeout(() => setIsVisible(true), 10);
    }, 1000);

    return () => clearTimeout(timer);
  }, []);

  // Bloquear scroll do body quando modal estiver aberto
  useEffect(() => {
    if (showModal) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      if (typeof window !== "undefined") {
        document.body.style.overflow = "unset";
      }
    };
  }, [showModal]);

  const handleClose = useCallback(() => {
    setIsVisible(false);
    // Aguardar animação antes de remover do DOM
    setTimeout(() => {
      setShowModal(false);
    }, 300);
    // Marcar como visualizado no localStorage
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, "true");
    }
  }, []);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) {
        handleClose();
      }
    },
    [handleClose],
  );

  const modal = useMemo(() => {
    if (!portalContainer || !showModal) return null;

    return (
      <>
        {/* Backdrop */}
        <div
          className={`fixed inset-0 bg-black/50 z-[100] backdrop-blur-sm transition-opacity duration-200 ${
            isVisible ? "opacity-100" : "opacity-0"
          }`}
          onClick={handleBackdropClick}
          aria-hidden="true"
        />

        {/* Modal */}
        <div
          className={`fixed inset-0 z-[101] flex items-center justify-center p-4 transition-all duration-300 ${
            isVisible
              ? "opacity-100 scale-100 translate-y-0"
              : "opacity-0 scale-95 translate-y-5"
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="security-warning-title"
          aria-describedby="security-warning-description"
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="bg-amber-300 text-[#1B1306] border-b-2 border-amber-400 rounded-t-2xl px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="text-3xl leading-none">
                    ⚠️
                  </span>
                  <h2
                    id="security-warning-title"
                    className="text-xl font-bold uppercase tracking-wide"
                  >
                    Aviso Importante
                  </h2>
                </div>
                <button
                  onClick={handleClose}
                  className="text-[#1B1306] hover:text-[#7A0A0A] transition-colors p-2 rounded-lg hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A0A0A] focus-visible:ring-offset-2"
                  aria-label="Fechar aviso"
                >
                  <span className="text-2xl leading-none">×</span>
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6">
              <div id="security-warning-description">
                <p className="text-gray-800 text-lg leading-relaxed mb-4">
                  <strong className="text-[#7A0A0A]">
                    Golpistas estão usando a imagem da Dra. Karine para
                    solicitar PIX.
                  </strong>
                </p>
                <p className="text-gray-700 leading-relaxed">
                  O escritório <strong>não faz cobranças</strong> por WhatsApp
                  ou mensagens sem contato formal. Sempre verifique os contatos
                  oficiais antes de realizar qualquer pagamento.
                </p>
              </div>

              {/* Contatos Oficiais */}
              <div className="bg-gray-50 rounded-lg p-5 border-2 border-amber-200">
                <h3 className="font-bold text-[#1B1306] mb-4 text-sm uppercase tracking-wide">
                  📞 Contatos Oficiais
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl" aria-hidden="true">
                      📞
                    </span>
                    <div>
                      <p className="text-sm text-gray-600">Telefone/WhatsApp</p>
                      <a
                        href="https://wa.me/5554992143922"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-lg font-semibold text-[#7A0A0A] hover:underline"
                      >
                        (54) 99214-3922
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-2xl" aria-hidden="true">
                      📧
                    </span>
                    <div>
                      <p className="text-sm text-gray-600">Email</p>
                      <a
                        href="mailto:advkarinecorreia@gmail.com"
                        className="text-lg font-semibold text-[#7A0A0A] hover:underline break-all"
                      >
                        advkarinecorreia@gmail.com
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Link para mais informações */}
              <div className="pt-4 border-t border-gray-200">
                <Link
                  href="/alerta-de-golpes"
                  onClick={handleClose}
                  className="inline-flex items-center text-[#7A0A0A] font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A0A0A] focus-visible:ring-offset-2 rounded"
                >
                  Saiba mais sobre como se proteger de golpes →
                </Link>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-gray-50 rounded-b-2xl px-6 py-4 border-t border-gray-200">
              <button
                onClick={handleClose}
                className="w-full bg-[#7A0A0A] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[#5A0808] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A0A0A] focus-visible:ring-offset-2 min-h-[44px]"
              >
                Entendi, obrigado
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }, [handleBackdropClick, handleClose, isVisible, portalContainer, showModal]);

  // Render estável no SSR/hidratação (placeholder), e o modal via portal no client.
  return (
    <>
      <div aria-hidden="true" data-security-popup-placeholder />
      {modal ? createPortal(modal, portalContainer!) : null}
    </>
  );
}

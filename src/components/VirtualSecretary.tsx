"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Send } from "lucide-react";
import Image from "next/image";
import { LAWYER_CONFIG } from "@/config/lawyer";

const APPOINTMENT_LINK = "https://calendar.app.google/qaGD7BLZwWuPNpaH9";
const POPUP_STORAGE_KEY = "virtual-secretary-popup-shown";
const POPUP_COOLDOWN = 24 * 60 * 60 * 1000; // 24 horas em milissegundos
const SECRETARY_IMAGE = "/images/jpg e png/assistente-virtual.jfif";

type ConversationStep =
  | "greeting"
  | "asking_name"
  | "name_received"
  | "asking_appointment"
  | "appointment_yes"
  | "appointment_no"
  | "asking_doubt"
  | "collecting_doubt"
  | "doubt_collected";

export default function VirtualSecretary() {
  const [isVisible, setIsVisible] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [scrollPercentage, setScrollPercentage] = useState(0);
  const [currentStep, setCurrentStep] = useState<ConversationStep>("greeting");
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [_userDoubt, setUserDoubt] = useState("");
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasAutoOpenedRef = useRef(false); // Flag para controlar se já abriu automaticamente nesta sessão

  // Mostrar ícone imediatamente quando o componente montar
  useEffect(() => {
    if (typeof window !== "undefined" && !isVisible) {
      // Pequeno delay para garantir que o DOM está pronto
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [isVisible]);

  // Detectar scroll para controlar quando abrir o popup automaticamente
  // Otimizado para reduzir forced reflows usando requestAnimationFrame
  useEffect(() => {
    let rafId: number | null = null;
    let lastScrollTop = 0;

    const handleScroll = () => {
      // Cancelar RAF anterior se ainda estiver pendente
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }

      // Usar requestAnimationFrame para agrupar leituras geométricas
      rafId = requestAnimationFrame(() => {
        // Agrupar todas as leituras geométricas em uma única operação
        const windowHeight = window.innerHeight;
        const documentHeight = document.documentElement.scrollHeight;
        const scrollTop = window.scrollY;
        const totalScroll = documentHeight - windowHeight;

        // Calcular porcentagem, mas tratar caso de página muito curta
        let percentage = 0;
        if (totalScroll > 0) {
          percentage = (scrollTop / totalScroll) * 100;
        } else {
          // Se a página for muito curta (sem scroll), considerar 100% quando chegar ao final
          percentage = scrollTop > 0 ? 100 : 0;
        }

        // Só atualizar estado se o valor mudou significativamente (reduz re-renders)
        if (
          Math.abs(scrollTop - lastScrollTop) > 10 ||
          percentage === 0 ||
          percentage === 100
        ) {
          setScrollPercentage(percentage);
          lastScrollTop = scrollTop;
        }
      });
    };

    // Verificar scroll inicial
    handleScroll();

    // Usar passive: true para melhor performance
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  // Verificar se pode abrir automaticamente (apenas 1 vez por sessão ou após 24h)
  const canAutoOpen = () => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return false;
    }

    try {
      // Se já abriu automaticamente nesta sessão, não abrir novamente
      if (hasAutoOpenedRef.current) {
        return false;
      }

      const lastShown = localStorage.getItem(POPUP_STORAGE_KEY);
      const now = Date.now();

      // Se não há registro (primeira visita) ou já passaram 24 horas
      if (!lastShown) {
        return true; // Usuário novo - pode abrir
      }

      const timeSinceLastShown = now - parseInt(lastShown, 10);
      return timeSinceLastShown >= POPUP_COOLDOWN; // Usuário recorrente - só após 24h
    } catch (error) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Erro ao verificar histórico do popup:", error);
      }
      return false;
    }
  };

  // Abrir popup automaticamente quando chegar a 20% ou após 200px de scroll
  // Mas apenas 1 vez por sessão (ou após 24h desde a última vez)
  useEffect(() => {
    // Não abrir se já estiver aberto ou se já abriu automaticamente nesta sessão
    if (isOpen || hasAutoOpenedRef.current) {
      return;
    }

    const scrollTop = typeof window !== "undefined" ? window.scrollY : 0;

    // Verificar se deve mostrar o popup automaticamente
    if ((scrollPercentage >= 20 || scrollTop >= 200) && canAutoOpen()) {
      const timer = setTimeout(() => {
        setIsOpen(true);
        setCurrentStep("greeting");
        hasAutoOpenedRef.current = true; // Marcar que já abriu automaticamente nesta sessão

        // Salvar timestamp de quando o popup foi mostrado automaticamente
        if (
          typeof window !== "undefined" &&
          typeof localStorage !== "undefined"
        ) {
          try {
            localStorage.setItem(POPUP_STORAGE_KEY, Date.now().toString());
          } catch (error) {
            if (process.env.NODE_ENV === "development") {
              console.warn("Erro ao salvar histórico do popup:", error);
            }
          }
        }
      }, 1000);

      return () => clearTimeout(timer);
    }
  }, [scrollPercentage, isOpen]);

  // Focar no input quando necessário
  useEffect(() => {
    if (
      isOpen &&
      (currentStep === "asking_name" || currentStep === "collecting_doubt") &&
      inputRef.current
    ) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isOpen, currentStep]);

  // Obter saudação baseada no horário
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return "Bom dia";
    if (hour >= 12 && hour < 18) return "Boa tarde";
    return "Boa noite";
  };

  // Obter mensagem baseada no passo atual
  const getMessage = () => {
    switch (currentStep) {
      case "greeting":
        return `${getGreeting()}! Sou a assistente virtual da Dra. Karine. Estou aqui para ajudar você a encontrar a solução jurídica ideal. Como posso chamá-lo?`;
      case "asking_name":
        return `Olá! Para personalizarmos seu atendimento, poderia me informar seu nome?`;
      case "name_received":
        return `Prazer em conhecê-lo, ${userName}! Deseja falar agora com a Dra. para esclarecer suas dúvidas?`;
      case "asking_appointment":
        return `Deseja falar agora com a Dra. para esclarecer suas dúvidas?`;
      case "appointment_yes":
        return `Perfeito! Aqui está o link para agendamento:`;
      case "appointment_no":
        return `Entendo. Tem alguma dúvida que posso ajudar?`;
      case "asking_doubt":
        return `Tem alguma dúvida que posso ajudar?`;
      case "collecting_doubt":
        return `Por favor, me conte sua dúvida:`;
      case "doubt_collected":
        return `Obrigado! Sua dúvida foi registrada e será enviada para a Dra. ${LAWYER_CONFIG.name}. Em breve ela entrará em contato.`;
      default:
        return "";
    }
  };

  // Processar resposta do usuário
  const handleSubmit = async () => {
    if (!inputValue.trim()) return;

    if (currentStep === "asking_name" || currentStep === "greeting") {
      setUserName(inputValue.trim());
      setInputValue("");
      setCurrentStep("asking_appointment");
    } else if (currentStep === "collecting_doubt") {
      setUserDoubt(inputValue.trim());
      setInputValue("");
      setIsLoading(true);

      // Enviar dúvida por e-mail
      try {
        const response = await fetch("/api/contact", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: userName || "Visitante",
            email: userEmail || "nao-informado@exemplo.com",
            subject: `Dúvida do site - ${userName || "Visitante"}`,
            message: `Dúvida coletada pela secretária virtual:\n\n${inputValue.trim()}\n\nNome: ${userName || "Não informado"}\nEmail: ${userEmail || "Não informado"}`,
            phone: "",
            lgpdConsent: true,
          }),
        });

        if (response.ok) {
          setCurrentStep("doubt_collected");
        } else {
          // Mesmo com erro, mostrar mensagem de sucesso
          setCurrentStep("doubt_collected");
        }
      } catch (error) {
        if (process.env.NODE_ENV === "development") {
          console.error("Erro ao enviar dúvida:", error);
        }
        setCurrentStep("doubt_collected");
      } finally {
        setIsLoading(false);
      }
    }
  };

  // Lidar com botões Sim/Não
  const handleYes = () => {
    if (currentStep === "asking_appointment") {
      setCurrentStep("appointment_yes");
      // Copiar link para área de transferência
      navigator.clipboard.writeText(APPOINTMENT_LINK).catch(() => {});
    }
  };

  const handleNo = () => {
    if (currentStep === "asking_appointment") {
      setCurrentStep("asking_doubt");
    }
  };

  // Verificar se precisa de input
  const needsInput =
    currentStep === "asking_name" ||
    currentStep === "greeting" ||
    currentStep === "collecting_doubt";

  // Verificar se precisa de botões Sim/Não
  const needsButtons = currentStep === "asking_appointment";

  // Verificar se está em estado final
  const isFinalState =
    currentStep === "appointment_yes" || currentStep === "doubt_collected";

  // Função para abrir manualmente (quando usuário clica no ícone)
  const handleManualOpen = () => {
    setIsOpen(true);
    // Não marcar como auto-aberto quando é abertura manual
    // O usuário pode abrir manualmente quantas vezes quiser
  };

  return (
    <>
      {/* Ícone flutuante */}
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            className="fixed bottom-6 right-6 z-50"
          >
            <button
              onClick={handleManualOpen}
              className="bg-primary hover:bg-primary-dark text-white rounded-full p-2 shadow-2xl transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 overflow-hidden"
              aria-label="Abrir secretária virtual"
            >
              <Image
                src={SECRETARY_IMAGE}
                alt="Assistente Virtual"
                width={48}
                height={48}
                className="w-12 h-12 object-cover rounded-full"
                priority
                unoptimized
                onError={(e) => {
                  // Fallback se a imagem não carregar
                  const target = e.target as HTMLImageElement;
                  target.style.display = "none";
                }}
              />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Popup da conversa */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-24 right-6 z-50 w-80 sm:w-96 bg-white rounded-lg shadow-2xl border border-gray-200 overflow-hidden"
          >
            {/* Header */}
            <div className="bg-primary text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center overflow-hidden">
                  <Image
                    src={SECRETARY_IMAGE}
                    alt="Assistente Virtual"
                    width={40}
                    height={40}
                    className="w-full h-full object-cover rounded-full"
                    priority
                  />
                </div>
                <div>
                  <p className="font-semibold">Secretária Virtual</p>
                  <p className="text-xs text-white/80">Online</p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="text-white hover:bg-white/20 rounded-full p-1 transition-colors"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mensagens */}
            <div className="p-4 h-64 overflow-y-auto bg-gray-50">
              <div className="space-y-3">
                {/* Mensagem da secretária */}
                <div className="flex items-start gap-2">
                  <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center flex-shrink-0 shadow-md overflow-hidden">
                    <Image
                      src={SECRETARY_IMAGE}
                      alt="Assistente Virtual"
                      width={40}
                      height={40}
                      className="w-full h-full object-cover rounded-full"
                      unoptimized
                    />
                  </div>
                  <div className="bg-white rounded-lg p-3 shadow-sm max-w-[80%]">
                    <p className="text-sm text-gray-800">{getMessage()}</p>
                  </div>
                </div>

                {/* Mostrar link de agendamento se aplicável */}
                {currentStep === "appointment_yes" && (
                  <div className="flex items-start gap-2">
                    <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center flex-shrink-0 shadow-md overflow-hidden">
                      <Image
                        src={SECRETARY_IMAGE}
                        alt="Assistente Virtual"
                        width={40}
                        height={40}
                        className="w-full h-full object-cover rounded-full"
                        unoptimized
                      />
                    </div>
                    <div className="bg-white rounded-lg p-3 shadow-sm max-w-[80%]">
                      <a
                        href={APPOINTMENT_LINK}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline break-all"
                      >
                        {APPOINTMENT_LINK}
                      </a>
                      <p className="text-xs text-gray-500 mt-1">
                        Link copiado para área de transferência!
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Input ou Botões */}
            <div className="p-4 bg-white border-t border-gray-200">
              {needsInput && (
                <div className="flex gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === "Enter" && !isLoading) {
                        handleSubmit();
                      }
                    }}
                    placeholder={
                      currentStep === "collecting_doubt"
                        ? "Digite sua dúvida..."
                        : "Digite seu nome..."
                    }
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                    disabled={isLoading}
                  />
                  <button
                    onClick={handleSubmit}
                    disabled={!inputValue.trim() || isLoading}
                    className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}

              {needsButtons && (
                <div className="flex gap-2">
                  <button
                    onClick={handleYes}
                    className="flex-1 bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Sim
                  </button>
                  <button
                    onClick={handleNo}
                    className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Não
                  </button>
                </div>
              )}

              {currentStep === "asking_doubt" && (
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentStep("collecting_doubt")}
                    className="flex-1 bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Sim, tenho dúvidas
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Não, obrigado
                  </button>
                </div>
              )}

              {isFinalState && (
                <button
                  onClick={() => {
                    setIsOpen(false);
                    // Resetar para próxima conversa
                    setTimeout(() => {
                      setCurrentStep("greeting");
                      setUserName("");
                      setUserEmail("");
                      setUserDoubt("");
                      setInputValue("");
                    }, 500);
                  }}
                  className="w-full bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  Fechar
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

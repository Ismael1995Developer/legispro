/**
 * Textos persuasivos para botões de agendamento
 * Variados para aumentar conversão e evitar repetição
 */

export const APPOINTMENT_BUTTON_TEXTS = {
  // Textos mais suaves e acolhedores
  gentle: [
    "Falar com Advogada",
    "Solicitar Atendimento",
    "Quero Orientação",
    "Analisar Meu Caso",
    "Preciso de Ajuda",
    "Consulta Jurídica",
    "Avaliar Meu Direito",
    "Iniciar Atendimento",
    "Atendimento Agora",
    "Tirar Minha Dúvida",
  ],

  // Textos mais fortes (maior conversão)
  strong: [
    "Resolver Meu Caso",
    "Quero Me Defender",
    "Buscar Meus Direitos",
    "Receber Orientação",
    "Agendar Consulta",
    "Defender Meus Direitos",
    "Proteger Meus Interesses",
    "Garantir Meus Direitos",
    "Solicitar Defesa",
    "Iniciar Minha Defesa",
  ],

  // Textos por contexto
  byContext: {
    hero: [
      "Quero Orientação",
      "Analisar Meu Caso",
      "Resolver Meu Caso",
      "Buscar Meus Direitos",
      "Falar com Advogada",
    ],
    header: [
      "Agendar Consulta",
      "Solicitar Atendimento",
      "Consulta Jurídica",
      "Atendimento Agora",
    ],
    cta: [
      "Resolver Meu Caso",
      "Quero Me Defender",
      "Defender Meus Direitos",
      "Garantir Meus Direitos",
    ],
    service: [
      "Analisar Meu Caso",
      "Preciso de Ajuda",
      "Avaliar Meu Direito",
      "Receber Orientação",
    ],
    cidade: [
      "Atendimento Agora",
      "Solicitar Atendimento",
      "Consulta Jurídica",
      "Falar com Advogada",
    ],
    footer: ["Agendar Consulta", "Solicitar Atendimento"],
    etapas: ["Iniciar Atendimento", "Resolver Meu Caso", "Quero Me Defender"],
    about: ["Quero Orientação", "Analisar Meu Caso", "Solicitar Atendimento"],
    default: [
      "Agendar Consulta",
      "Solicitar Atendimento",
      "Quero Orientação",
      "Analisar Meu Caso",
    ],
  },
};

/**
 * Seleciona um texto persuasivo baseado no contexto
 * Usa hash determinístico para manter consistência na mesma página
 */
export function getAppointmentButtonText(
  context: string = "default",
  position?: string,
): string {
  const contextKey = context as keyof typeof APPOINTMENT_BUTTON_TEXTS.byContext;
  const texts =
    APPOINTMENT_BUTTON_TEXTS.byContext[contextKey] ||
    APPOINTMENT_BUTTON_TEXTS.byContext.default;

  // Criar hash determinístico baseado em contexto + posição
  const hash = `${context}-${position || "default"}`;
  let hashValue = 0;
  for (let i = 0; i < hash.length; i++) {
    hashValue = (hashValue << 5) - hashValue + hash.charCodeAt(i);
    hashValue = hashValue & hashValue; // Convert to 32bit integer
  }

  const index = Math.abs(hashValue) % texts.length;
  return texts[index];
}

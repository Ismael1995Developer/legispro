// Exemplo de como o website pode enviar dados de agendamento para o ERP
// Este arquivo serve como documentação e exemplo de implementação

import { WebsiteBookingRequest } from "@/types/website-booking";

// Exemplo de dados que o website enviaria
const exampleBookingData: WebsiteBookingRequest = {
  client: {
    name: "João Silva",
    email: "joao.silva@email.com",
    phone: "(11) 99999-9999",
    document: "123.456.789-00",
    document_type: "cpf",
  },
  appointment: {
    date: "2024-02-15",
    time: "14:30",
    duration: 60,
    type: "initial_consultation",
    location: "office",
    notes: "Cliente interessado em consulta sobre direito trabalhista",
  },
  case_info: {
    case_type: "trabalhista",
    description: "Problemas com rescisão de contrato de trabalho",
    urgency: "media",
    has_documents: true,
    documents_description: "Possui carteira de trabalho e contrato",
  },
  metadata: {
    source: "website",
    ip_address: "192.168.1.100",
    user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    referrer: "https://www.google.com",
    timestamp: new Date().toISOString(),
  },
};

// Função para enviar dados do website para o ERP
export async function sendBookingToERP(bookingData: WebsiteBookingRequest) {
  try {
    const response = await fetch("/api/website/booking", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bookingData),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Erro ao enviar agendamento");
    }

    if (!result.success) {
      throw new Error(result.message || "Falha ao processar agendamento");
    }

    return result;
  } catch (error) {
    console.error("Erro ao enviar agendamento:", error);
    throw error;
  }
}

// Exemplo de uso no website
export function handleWebsiteBookingForm(formData: FormData) {
  // Converter dados do formulário para o formato esperado
  const bookingData: WebsiteBookingRequest = {
    client: {
      name: formData.get("client_name") as string,
      email: formData.get("client_email") as string,
      phone: formData.get("client_phone") as string,
      document: (formData.get("client_document") as string) || undefined,
      document_type:
        (formData.get("client_document_type") as "cpf" | "cnpj") || "cpf",
    },
    appointment: {
      date: formData.get("appointment_date") as string,
      time: formData.get("appointment_time") as string,
      duration: parseInt(formData.get("appointment_duration") as string) || 60,
      type: ((formData.get("appointment_type") as string) ||
        "initial_consultation") as
        | "initial_consultation"
        | "follow_up"
        | "case_analysis"
        | "document_review",
      location: ((formData.get("appointment_location") as string) ||
        "office") as "office" | "online" | "client_location",
      notes: (formData.get("appointment_notes") as string) || undefined,
    },
    case_info: formData.get("case_type")
      ? {
          case_type: formData.get("case_type") as string as
            | "trabalhista"
            | "familia"
            | "criminal"
            | "civil"
            | "tributario"
            | "outros",
          description: formData.get("case_description") as string,
          urgency: ((formData.get("case_urgency") as string) || "media") as
            | "baixa"
            | "media"
            | "alta"
            | "urgente",
          has_documents: formData.get("has_documents") === "true",
          documents_description:
            (formData.get("documents_description") as string) || undefined,
        }
      : undefined,
    metadata: {
      source: "website",
      ip_address: (formData.get("ip_address") as string) || undefined,
      user_agent: (formData.get("user_agent") as string) || undefined,
      referrer: (formData.get("referrer") as string) || undefined,
      timestamp: new Date().toISOString(),
    },
  };

  return sendBookingToERP(bookingData);
}

// Exemplo de validação no frontend do website
export function validateBookingForm(data: Record<string, unknown>): {
  isValid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  // Type guards
  const client = data.client as Record<string, unknown> | undefined;
  const appointment = data.appointment as Record<string, unknown> | undefined;

  if (
    !client?.name ||
    typeof client.name !== "string" ||
    client.name.trim().length < 2
  ) {
    errors.push("Nome é obrigatório e deve ter pelo menos 2 caracteres");
  }

  if (
    !client?.email ||
    typeof client.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(client.email)
  ) {
    errors.push("Email válido é obrigatório");
  }

  if (
    !client?.phone ||
    typeof client.phone !== "string" ||
    client.phone.trim().length < 10
  ) {
    errors.push("Telefone válido é obrigatório");
  }

  if (!appointment?.date || typeof appointment.date !== "string") {
    errors.push("Data do agendamento é obrigatória");
  }

  if (!appointment?.time || typeof appointment.time !== "string") {
    errors.push("Horário do agendamento é obrigatório");
  }

  if (appointment?.date && appointment?.time) {
    const appointmentDate = new Date(`${appointment.date}T${appointment.time}`);
    if (appointmentDate < new Date()) {
      errors.push("Data do agendamento não pode ser no passado");
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

// Exemplo de formulário HTML que o website usaria
export const exampleHTMLForm = `
<form id="booking-form" onsubmit="handleBookingSubmit(event)">
  <h2>Agendar Consulta</h2>
  
  <div>
    <label for="client_name">Nome Completo *</label>
    <input type="text" id="client_name" name="client_name" required>
  </div>
  
  <div>
    <label for="client_email">Email *</label>
    <input type="email" id="client_email" name="client_email" required>
  </div>
  
  <div>
    <label for="client_phone">Telefone *</label>
    <input type="tel" id="client_phone" name="client_phone" required>
  </div>
  
  <div>
    <label for="client_document">CPF/CNPJ</label>
    <input type="text" id="client_document" name="client_document">
  </div>
  
  <div>
    <label for="appointment_date">Data da Consulta *</label>
    <input type="date" id="appointment_date" name="appointment_date" required>
  </div>
  
  <div>
    <label for="appointment_time">Horário *</label>
    <input type="time" id="appointment_time" name="appointment_time" required>
  </div>
  
  <div>
    <label for="appointment_type">Tipo de Consulta</label>
    <select id="appointment_type" name="appointment_type">
      <option value="initial_consultation">Consulta Inicial</option>
      <option value="follow_up">Acompanhamento</option>
      <option value="case_analysis">Análise de Caso</option>
      <option value="document_review">Revisão de Documentos</option>
    </select>
  </div>
  
  <div>
    <label for="appointment_location">Local</label>
    <select id="appointment_location" name="appointment_location">
      <option value="office">Escritório</option>
      <option value="online">Online</option>
      <option value="client_location">Local do Cliente</option>
    </select>
  </div>
  
  <div>
    <label for="case_type">Tipo de Caso</label>
    <select id="case_type" name="case_type">
      <option value="">Selecione...</option>
      <option value="trabalhista">Trabalhista</option>
      <option value="criminal">Criminal</option>
      <option value="civil">Civil</option>
      <option value="familia">Família</option>
      <option value="tributario">Tributário</option>
      <option value="outros">Outros</option>
    </select>
  </div>
  
  <div>
    <label for="case_description">Descrição do Caso</label>
    <textarea id="case_description" name="case_description" rows="4"></textarea>
  </div>
  
  <div>
    <label for="case_urgency">Urgência</label>
    <select id="case_urgency" name="case_urgency">
      <option value="baixa">Baixa</option>
      <option value="media" selected>Média</option>
      <option value="alta">Alta</option>
      <option value="urgente">Urgente</option>
    </select>
  </div>
  
  <div>
    <label for="appointment_notes">Observações</label>
    <textarea id="appointment_notes" name="appointment_notes" rows="3"></textarea>
  </div>
  
  <button type="submit">Agendar Consulta</button>
</form>

<script>
async function handleBookingSubmit(event) {
  event.preventDefault();
  
  const formData = new FormData(event.target);
  
  // Adicionar metadados
  formData.append('ip_address', await getClientIP());
  formData.append('user_agent', navigator.userAgent);
  formData.append('referrer', document.referrer);
  
  try {
    const response = await fetch('/api/website/booking', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(Object.fromEntries(formData)),
    });
    
    const result = await response.json();
    
    if (result.success) {
      alert('Consulta agendada com sucesso! Você receberá um email de confirmação.');
      event.target.reset();
    } else {
      alert('Erro ao agendar consulta: ' + result.message);
    }
  } catch (error) {
    alert('Erro ao enviar agendamento. Tente novamente.');
  }
}

async function getClientIP() {
  try {
    const response = await fetch('https://api.ipify.org?format=json');
    const data = await response.json();
    return data.ip;
  } catch {
    return 'unknown';
  }
}
</script>
`;

const websiteBookingExamples = {
  exampleBookingData,
  sendBookingToERP,
  handleWebsiteBookingForm,
  validateBookingForm,
  exampleHTMLForm,
};

export default websiteBookingExamples;

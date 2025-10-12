// Função para enviar dados do formulário para o webhook do Make
// Esta função será executada no cliente (browser)

export interface AppointmentData {
  name: string;
  email: string;
  phone: string;
  type: "presencial" | "online";
  area: string;
  description: string;
  preferredDate: string;
  preferredTime: string;
  lgpdConsent: boolean;
}

export async function submitAppointment(
  data: AppointmentData,
): Promise<{ success: boolean; error?: string }> {
  try {
    // Enviar para o webhook do Make
    const webhookUrl =
      "https://hook.us2.make.com/74uys39s2xm562nxch84tvhxr8ch5j2q";

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Advogada-Karine-Website/1.0",
      },
      body: JSON.stringify({
        name: data.name,
        email: data.email,
        phone: data.phone,
        type: data.type,
        area: data.area,
        description: data.description,
        preferredDate: data.preferredDate,
        preferredTime: data.preferredTime,
        lgpdConsent: data.lgpdConsent,
        timestamp: new Date().toISOString(),
        source: "website-static",
      }),
    });

    if (!response.ok) {
      throw new Error(`Webhook falhou: ${response.status}`);
    }

    // Enviar email usando EmailJS (serviço gratuito)
    await sendEmailNotification(data);

    return { success: true };
  } catch (error) {
    console.error("Erro ao enviar agendamento:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    };
  }
}

// Função para enviar email usando EmailJS
async function sendEmailNotification(data: AppointmentData) {
  // Configurações do EmailJS - SUBSTITUA PELAS SUAS CONFIGURAÇÕES
  const serviceId = "service_ejtmhnu"; // Service ID do EmailJS
  const templateId = "karine paulino"; // Substitua pelo seu Template ID
  const publicKey = "RKfyseCr2ciskuPTY"; // Substitua pela sua Public Key

  const formattedDate = new Date(data.preferredDate).toLocaleDateString(
    "pt-BR",
    {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    },
  );

  const emailData = {
    to_email: "advkarinecorreia@gmail.com",
    from_name: data.name,
    from_email: data.email,
    phone: data.phone,
    appointment_type:
      data.type === "presencial" ? "Consulta Presencial" : "Consulta Online",
    area: data.area,
    description: data.description,
    preferred_date: data.preferredDate,
    preferred_time: data.preferredTime,
    formatted_date: formattedDate,
    timestamp: new Date().toLocaleString("pt-BR"),
  };

  try {
    const response = await fetch(
      `https://api.emailjs.com/api/v1.0/email/send`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          template_params: emailData,
        }),
      },
    );

    if (!response.ok) {
      console.warn(
        "Falha ao enviar email via EmailJS, mas webhook foi enviado com sucesso",
      );
    } else {
      console.log("Email enviado com sucesso via EmailJS");
    }
  } catch (error) {
    console.warn("Erro ao enviar email via EmailJS:", error);
  }
}

"use client";

import { Lawyer, LawyerSpecialization } from "@/types/lawyers";

interface BookingConfirmationProps {
  bookingData: Record<string, unknown>;
  selectedLawyer: Lawyer | null;
  selectedSpecialization: LawyerSpecialization | null;
  onNewBooking: () => void;
  onContactWhatsApp: () => void;
  className?: string;
}

export default function BookingConfirmation({
  bookingData,
  selectedLawyer,
  selectedSpecialization,
  onNewBooking,
  onContactWhatsApp,
  className = "",
}: BookingConfirmationProps) {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("pt-BR", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatTime = (timeString: string) => {
    const [hours, minutes] = timeString.split(":");
    return `${hours}:${minutes}`;
  };

  const getUrgencyText = (urgency: string) => {
    switch (urgency) {
      case "low":
        return "Baixa";
      case "medium":
        return "Média";
      case "high":
        return "Alta";
      default:
        return "Média";
    }
  };

  const getUrgencyColor = (urgency: string) => {
    switch (urgency) {
      case "low":
        return "text-green-600 bg-green-100";
      case "medium":
        return "text-yellow-600 bg-yellow-100";
      case "high":
        return "text-red-600 bg-red-100";
      default:
        return "text-yellow-600 bg-yellow-100";
    }
  };

  return (
    <div className={`bg-white rounded-lg shadow-md p-8 ${className}`}>
      {/* Ícone de Sucesso */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
          <svg
            className="w-8 h-8 text-green-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Solicitação Enviada com Sucesso!
        </h2>
        <p className="text-gray-600">
          Sua solicitação de consulta foi enviada e será analisada por nossa
          equipe.
        </p>
      </div>

      {/* Detalhes da Solicitação */}
      <div className="bg-gray-50 rounded-lg p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Detalhes da Solicitação
        </h3>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <h4 className="font-medium text-gray-700 mb-2">
              Informações do Cliente
            </h4>
            <div className="space-y-1 text-sm text-gray-600">
              <p>
                <strong>Nome:</strong> {String(bookingData.client_name || "")}
              </p>
              <p>
                <strong>Email:</strong> {String(bookingData.client_email || "")}
              </p>
              <p>
                <strong>Telefone:</strong>{" "}
                {String(bookingData.client_phone || "")}
              </p>
            </div>
          </div>

          <div>
            <h4 className="font-medium text-gray-700 mb-2">
              Informações da Consulta
            </h4>
            <div className="space-y-1 text-gray-600">
              <p>
                <strong>Advogado:</strong> {selectedLawyer?.name}
              </p>
              <p>
                <strong>Área:</strong> {selectedSpecialization?.name}
              </p>
              <p>
                <strong>Data:</strong>{" "}
                {formatDate(bookingData.preferred_date as string)}
              </p>
              <p>
                <strong>Horário:</strong>{" "}
                {formatTime(bookingData.preferred_time as string)}
              </p>
              <p>
                <strong>Urgência:</strong>{" "}
                <span
                  className={`px-2 py-1 rounded-full text-xs font-medium ${getUrgencyColor(bookingData.urgency_level as string)}`}
                >
                  {getUrgencyText(bookingData.urgency_level as string)}
                </span>
              </p>
            </div>
          </div>
        </div>

        {Boolean(bookingData.case_description) && (
          <div className="mt-4">
            <h4 className="font-medium text-gray-700 mb-2">
              Descrição do Caso
            </h4>
            <p className="text-sm text-gray-600 bg-white p-3 rounded border">
              {String(bookingData.case_description)}
            </p>
          </div>
        )}

        {Boolean(bookingData.notes) && (
          <div className="mt-4">
            <h4 className="font-medium text-gray-700 mb-2">Observações</h4>
            <p className="text-sm text-gray-600 bg-white p-3 rounded border">
              {String(bookingData.notes)}
            </p>
          </div>
        )}
      </div>

      {/* Status e Próximos Passos */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
        <h4 className="font-semibold text-blue-900 mb-2">
          Status da Solicitação
        </h4>
        <div className="flex items-center space-x-2 mb-3">
          <div className="w-3 h-3 bg-yellow-400 rounded-full"></div>
          <span className="text-sm text-blue-800 font-medium">
            Aguardando confirmação
          </span>
        </div>
        <p className="text-sm text-blue-700">
          Nossa equipe entrará em contato em até 24 horas para confirmar o
          agendamento e fornecer mais detalhes sobre a consulta.
        </p>
      </div>

      {/* Ações */}
      <div className="flex flex-col sm:flex-row gap-4">
        <button
          onClick={onNewBooking}
          className="flex-1 px-6 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Fazer Nova Solicitação
        </button>

        <button
          onClick={onContactWhatsApp}
          className="flex-1 px-6 py-3 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors focus:outline-none focus:ring-2 focus:ring-green-500 flex items-center justify-center"
        >
          <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488" />
          </svg>
          Contatar via WhatsApp
        </button>
      </div>

      {/* Informações de Contato */}
      <div className="mt-6 pt-6 border-t border-gray-200">
        <h4 className="font-semibold text-gray-900 mb-2">
          Informações de Contato
        </h4>
        <div className="grid md:grid-cols-2 gap-4 text-sm text-gray-600">
          <div>
            <p>
              <strong>Telefone:</strong> (54) 99999-9999
            </p>
            <p>
              <strong>Email:</strong> contato@karinepaulino.com.br
            </p>
          </div>
          <div>
            <p>
              <strong>Endereço:</strong> Rua Marquês do Herval, 1439 - Sala 303
              - Centro Caxias do Sul - RS 95020-261 Brasil
            </p>
            <p>
              <strong>Horário de Atendimento:</strong> Segunda a Sexta, 8h às
              18h
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

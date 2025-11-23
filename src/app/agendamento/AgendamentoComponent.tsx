"use client";

import { useState } from "react";
import LawyerSelector from "@/components/booking/LawyerSelector";
import BookingForm from "@/components/booking/BookingForm";
import { Lawyer, LawyerSpecialization, BookingRequest } from "@/types/lawyers";
import { bookingService, BookingResponse } from "@/services/booking";
import type { WebsiteBookingRequest } from "@/types/website-booking";

export default function AgendamentoComponent() {
  const [selectedLawyer, setSelectedLawyer] = useState<Lawyer | null>(null);
  const [selectedSpecialization, setSelectedSpecialization] =
    useState<LawyerSpecialization | null>(null);
  const [step, setStep] = useState<"lawyer" | "form" | "confirmation">(
    "lawyer",
  );
  const [bookingResult, setBookingResult] = useState<BookingResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);

  // Função para limpar e formatar telefone (remover caracteres não numéricos)
  const cleanPhone = (phone: string): string => {
    return phone.replace(/\D/g, "");
  };

  const handleBookingSubmit = async (bookingData: BookingRequest) => {
    if (!selectedLawyer) {
      alert("Por favor, selecione um advogado.");
      return;
    }

    setLoading(true);

    try {
      // Validar campos obrigatórios antes de enviar
      if (!bookingData.client_name?.trim()) {
        alert("Por favor, preencha o nome do cliente.");
        setLoading(false);
        return;
      }

      if (!bookingData.client_email?.trim()) {
        alert("Por favor, preencha o email do cliente.");
        setLoading(false);
        return;
      }

      if (!bookingData.client_phone?.trim()) {
        alert("Por favor, preencha o telefone do cliente.");
        setLoading(false);
        return;
      }

      if (!bookingData.preferred_date) {
        alert("Por favor, selecione uma data para o agendamento.");
        setLoading(false);
        return;
      }

      if (!bookingData.preferred_time) {
        alert("Por favor, selecione um horário para o agendamento.");
        setLoading(false);
        return;
      }

      // Converter BookingRequest local para formato WebsiteBookingRequest da API
      const apiBooking: WebsiteBookingRequest = {
        client: {
          name: bookingData.client_name.trim(),
          email: bookingData.client_email.trim().toLowerCase(),
          phone: cleanPhone(bookingData.client_phone),
          document: bookingData.client_cpf?.trim() || undefined,
          document_type: bookingData.client_cpf?.trim() ? "cpf" : undefined,
        },
        appointment: {
          date: bookingData.preferred_date,
          time: bookingData.preferred_time,
          duration: 60, // Duração padrão de 60 minutos
          type: "initial_consultation", // Tipo padrão para consulta inicial
          location:
            bookingData.consultation_type === "presencial"
              ? "office"
              : bookingData.consultation_type === "online"
                ? "online"
                : "office",
          notes: bookingData.case_description
            ? `${bookingData.case_description}${
                bookingData.additional_notes
                  ? `\n\nObservações: ${bookingData.additional_notes}`
                  : ""
              }`
            : bookingData.additional_notes || undefined,
        },
        case_info: bookingData.case_description
          ? {
              case_type: "outros", // Tipo padrão, pode ser ajustado se houver campo específico
              description: bookingData.case_description,
              urgency: "media", // Urgência padrão, pode ser ajustado se houver campo específico
              has_documents: false,
            }
          : undefined,
        metadata: {
          source: "website",
          timestamp: new Date().toISOString(),
        },
      };

      console.log(
        "📤 Enviando agendamento:",
        JSON.stringify(apiBooking, null, 2),
      );

      const result = await bookingService.createBooking(
        apiBooking as unknown as Record<string, unknown>,
      );

      if (result.success && result.data) {
        setBookingResult(result.data);
        setStep("confirmation");
      } else {
        // Tratar erros de validação
        let errorMessage = result.message || "Erro ao enviar solicitação";

        // Se houver erro detalhado, usar ele
        if (result.error) {
          if (typeof result.error === "string") {
            errorMessage = result.error;
          } else {
            errorMessage = result.message || "Erro ao enviar solicitação";
          }
        }

        console.error("❌ Erro no agendamento:", {
          message: result.message,
          error: result.error,
          fullResult: result,
        });

        // Mostrar mensagem de erro mais clara
        alert(
          `${errorMessage}\n\nPor favor, verifique os campos obrigatórios e tente novamente.`,
        );
      }
    } catch (error) {
      console.error("Erro ao enviar agendamento:", error);
      alert("Erro ao conectar com o servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleLawyerSelect = (lawyer: Lawyer | null) => {
    setSelectedLawyer(lawyer);
    if (lawyer) {
      setStep("form");
    }
  };

  const handleSpecializationSelect = (
    specialization: LawyerSpecialization | null,
  ) => {
    setSelectedSpecialization(specialization);
  };

  const resetSelection = () => {
    setSelectedLawyer(null);
    setSelectedSpecialization(null);
    setStep("lawyer");
    setBookingResult(null);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="w-full max-w-4xl mx-auto px-2 sm:px-4 lg:px-6 py-4 sm:py-6 lg:py-8">
        {/* Progress Steps */}
        <div className="flex flex-row items-center justify-center space-x-1 sm:space-x-2 lg:space-x-4 w-full max-w-lg mx-auto overflow-x-auto pb-3 sm:pb-4 mb-4 sm:mb-6 lg:mb-8">
          <div
            className={`flex items-center space-x-1 sm:space-x-2 flex-shrink-0 ${step === "lawyer" ? "text-blue-600" : step === "form" || step === "confirmation" ? "text-green-600" : "text-gray-400"}`}
          >
            <div
              className={`w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                step === "lawyer"
                  ? "bg-blue-600 text-white"
                  : step === "form" || step === "confirmation"
                    ? "bg-green-600 text-white"
                    : "bg-gray-300 text-gray-600"
              }`}
            >
              1
            </div>
            <span className="font-medium text-xs sm:text-sm whitespace-nowrap hidden sm:inline text-gray-800">
              Escolher Advogado
            </span>
            <span className="font-medium text-xs whitespace-nowrap sm:hidden">
              Advogado
            </span>
          </div>

          <div
            className={`w-1 sm:w-2 md:w-4 h-0.5 flex-shrink-0 ${step === "form" || step === "confirmation" ? "bg-green-600" : "bg-gray-300"}`}
          ></div>

          <div
            className={`flex items-center space-x-1 sm:space-x-2 flex-shrink-0 ${step === "form" ? "text-blue-600" : step === "confirmation" ? "text-green-600" : "text-gray-400"}`}
          >
            <div
              className={`w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                step === "form"
                  ? "bg-blue-600 text-white"
                  : step === "confirmation"
                    ? "bg-green-600 text-white"
                    : "bg-gray-300 text-gray-600"
              }`}
            >
              2
            </div>
            <span className="font-medium text-xs sm:text-sm whitespace-nowrap hidden sm:inline text-gray-800">
              Preencher Dados
            </span>
            <span className="font-medium text-xs whitespace-nowrap sm:hidden">
              Dados
            </span>
          </div>

          <div
            className={`w-1 sm:w-2 md:w-4 h-0.5 flex-shrink-0 ${step === "confirmation" ? "bg-green-600" : "bg-gray-300"}`}
          ></div>

          <div
            className={`flex items-center space-x-1 sm:space-x-2 flex-shrink-0 ${step === "confirmation" ? "text-green-600" : "text-gray-400"}`}
          >
            <div
              className={`w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                step === "confirmation"
                  ? "bg-green-600 text-white"
                  : "bg-gray-300 text-gray-600"
              }`}
            >
              3
            </div>
            <span className="font-medium text-xs sm:text-sm whitespace-nowrap hidden sm:inline text-gray-800">
              Confirmação
            </span>
            <span className="font-medium text-xs whitespace-nowrap sm:hidden">
              Confirma
            </span>
          </div>
        </div>

        {/* Step 1: Seleção de Advogado */}
        {step === "lawyer" && (
          <div>
            <LawyerSelector
              selectedLawyer={selectedLawyer}
              onLawyerSelect={handleLawyerSelect}
              selectedSpecialization={selectedSpecialization}
              onSpecializationSelect={handleSpecializationSelect}
            />
          </div>
        )}

        {/* Step 2: Formulário de Agendamento */}
        {step === "form" && (
          <div className="w-full">
            <div className="mb-3 sm:mb-4 lg:mb-6">
              <button
                type="button"
                onClick={() => setStep("lawyer")}
                className="text-blue-600 hover:text-blue-800 text-xs sm:text-sm lg:text-base underline mb-3 sm:mb-4 w-full sm:w-auto text-left sm:text-center"
              >
                ← Voltar para seleção de advogado
              </button>
            </div>

            <BookingForm
              selectedLawyer={selectedLawyer}
              selectedSpecialization={selectedSpecialization}
              onBookingSubmit={handleBookingSubmit}
            />
            {loading && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                <div className="bg-white rounded-lg p-6 text-center">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
                  <p className="text-gray-700">Enviando agendamento...</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Confirmação */}
        {step === "confirmation" && bookingResult && (
          <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 lg:p-8 text-center">
            <div className="text-green-600 text-4xl sm:text-5xl lg:text-6xl mb-3 sm:mb-4">
              ✅
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-3 sm:mb-4">
              Agendamento Criado com Sucesso!
            </h2>
            <p className="text-sm sm:text-base text-gray-600 mb-4 sm:mb-6">
              Seu agendamento foi criado e sincronizado com o calendário do
              escritório. Você receberá um email de confirmação em breve.
            </p>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 sm:p-4 mb-4 sm:mb-6 text-left">
              <h3 className="font-semibold text-blue-900 mb-2 text-sm sm:text-base">
                Detalhes do Agendamento:
              </h3>
              <div className="space-y-1 text-xs sm:text-sm text-blue-800">
                <p>
                  <strong>Advogado:</strong> {selectedLawyer?.name}
                </p>
                {selectedSpecialization && (
                  <p>
                    <strong>Área:</strong> {selectedSpecialization.name}
                  </p>
                )}
                <p>
                  <strong>ID do Agendamento:</strong>{" "}
                  {bookingResult.appointment_id}
                </p>
                <p>
                  <strong>Status:</strong>{" "}
                  {bookingResult.crm_status === "novo"
                    ? "Novo - Aguardando confirmação"
                    : bookingResult.crm_status}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
              <button
                onClick={resetSelection}
                className="px-4 sm:px-6 py-2.5 sm:py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors text-sm sm:text-base"
              >
                Fazer Nova Solicitação
              </button>
              <a
                href="https://wa.me/5551999999999"
                className="px-4 sm:px-6 py-2.5 sm:py-3 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors text-sm sm:text-base"
              >
                Contatar via WhatsApp
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

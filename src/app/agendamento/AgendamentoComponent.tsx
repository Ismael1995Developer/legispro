"use client";

import { useState } from "react";
import LawyerSelector from "@/components/booking/LawyerSelector";
import BookingForm from "@/components/booking/BookingForm";
import { Lawyer, LawyerSpecialization, BookingRequest } from "@/types/lawyers";

export default function AgendamentoComponent() {
  const [selectedLawyer, setSelectedLawyer] = useState<Lawyer | null>(null);
  const [selectedSpecialization, setSelectedSpecialization] =
    useState<LawyerSpecialization | null>(null);
  const [step, setStep] = useState<"lawyer" | "form" | "confirmation">(
    "lawyer",
  );
  const [bookingResult, setBookingResult] = useState<BookingRequest | null>(
    null,
  );

  const handleBookingSubmit = async (bookingData: BookingRequest) => {
    try {
      const response = await fetch("/api/lawyers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bookingData),
      });

      const result = await response.json();

      if (result.success) {
        setBookingResult(result.data);
        setStep("confirmation");
      } else {
        alert("Erro ao enviar solicitação: " + result.error);
      }
    } catch (error) {
      console.error("Erro ao enviar agendamento:", error);
      alert("Erro ao enviar solicitação. Tente novamente.");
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
          </div>
        )}

        {/* Step 3: Confirmação */}
        {step === "confirmation" && bookingResult && (
          <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 lg:p-8 text-center">
            <div className="text-green-600 text-4xl sm:text-5xl lg:text-6xl mb-3 sm:mb-4">
              ✅
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-3 sm:mb-4">
              Solicitação Enviada com Sucesso!
            </h2>
            <p className="text-sm sm:text-base text-gray-600 mb-4 sm:mb-6">
              Sua solicitação de consulta foi enviada e será analisada por nossa
              equipe. Entraremos em contato em breve para confirmar o
              agendamento.
            </p>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 sm:p-4 mb-4 sm:mb-6 text-left">
              <h3 className="font-semibold text-blue-900 mb-2 text-sm sm:text-base">
                Detalhes da Solicitação:
              </h3>
              <div className="space-y-1 text-xs sm:text-sm text-blue-800">
                <p>
                  <strong>Advogado:</strong> {selectedLawyer?.name}
                </p>
                <p>
                  <strong>Área:</strong> {selectedSpecialization?.name}
                </p>
                <p>
                  <strong>Data:</strong> {bookingResult.preferred_date}
                </p>
                <p>
                  <strong>Horário:</strong> {bookingResult.preferred_time}
                </p>
                <p>
                  <strong>Status:</strong> Aguardando confirmação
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

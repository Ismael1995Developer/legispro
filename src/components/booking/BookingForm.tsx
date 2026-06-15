"use client";

import { useState } from "react";
import { Lawyer, LawyerSpecialization, BookingRequest } from "@/types/lawyers";
import { UserIcon, EnvelopeIcon, PhoneIcon } from "@heroicons/react/24/outline";
import CalendarPicker from "./CalendarPicker";
import TimeSlotPicker from "./TimeSlotPicker";

interface BookingFormProps {
  selectedLawyer: Lawyer | null;
  selectedSpecialization: LawyerSpecialization | null;
  onBookingSubmit: (booking: BookingRequest) => void;
  className?: string;
}

export default function BookingForm({
  selectedLawyer,
  selectedSpecialization,
  onBookingSubmit,
  className = "",
}: BookingFormProps) {
  const [formData, setFormData] = useState({
    client_name: "",
    client_email: "",
    client_phone: "",
    client_cpf: "",
    preferred_date: "",
    preferred_time: "",
    case_description: "",
    urgency_level: "medium" as "low" | "medium" | "high",
    estimated_duration: 30,
    notes: "",
    consultation_type: "presencial" as "presencial" | "online",
    additional_notes: "",
    lgpd_consent: false,
  });

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Limpar erro quando usuário começar a digitar
    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }
  };

  const handleRadioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.client_name.trim()) {
      newErrors.client_name = "Nome é obrigatório";
    }

    if (!formData.client_email.trim()) {
      newErrors.client_email = "Email é obrigatório";
    } else if (!/\S+@\S+\.\S+/.test(formData.client_email)) {
      newErrors.client_email = "Email inválido";
    }

    if (!formData.client_phone.trim()) {
      newErrors.client_phone = "Telefone é obrigatório";
    }

    if (!formData.preferred_date.trim()) {
      newErrors.preferred_date = "Data é obrigatória";
    }

    if (!formData.preferred_time.trim()) {
      newErrors.preferred_time = "Horário é obrigatório";
    }

    if (!formData.case_description.trim()) {
      newErrors.case_description = "Descrição do caso é obrigatória";
    }

    if (!formData.lgpd_consent) {
      newErrors.lgpd_consent =
        "É necessário concordar com o tratamento dos dados pessoais";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const bookingData: BookingRequest = {
        ...formData,
        lawyer_id: selectedLawyer?.id || 0,
        specialization_id: selectedSpecialization?.id || 0,
        lawyer_name: selectedLawyer?.name || "",
        specialization_name: selectedSpecialization?.name || "",
        status: "pending",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await onBookingSubmit(bookingData);
    } catch (error) {
      console.error("Erro ao enviar agendamento:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`space-y-3 sm:space-y-4 lg:space-y-6 w-full max-w-full ${className}`}
    >
      {/* Informações do Advogado Selecionado */}
      <div className="bg-white rounded-lg shadow-md p-3 sm:p-4 lg:p-6 w-full">
        <h3 className="text-sm sm:text-base lg:text-lg font-semibold text-gray-900 mb-3 sm:mb-4">
          Advogado Selecionado
        </h3>
        <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-2 sm:space-y-0 sm:space-x-3 lg:space-x-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
            <UserIcon className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600" />
          </div>
          <div className="w-full min-w-0">
            <p className="font-semibold text-gray-900 text-xs sm:text-sm lg:text-base truncate">
              {selectedLawyer?.name}
            </p>
            <p className="text-xs sm:text-sm text-gray-600 truncate">
              {selectedSpecialization?.name}
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 sm:space-y-4 lg:space-y-6 w-full"
      >
        {/* Layout em Cards - Data e Horário */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 sm:gap-4 lg:gap-6 w-full">
          {/* Card 1: Selecione a Data */}
          <div className="w-full">
            <CalendarPicker
              selectedDate={formData.preferred_date}
              onDateSelect={(date) => {
                setFormData((prev) => ({ ...prev, preferred_date: date }));
                // Limpar horário quando mudar a data
                if (formData.preferred_time) {
                  setFormData((prev) => ({ ...prev, preferred_time: "" }));
                }
              }}
              minDate={new Date()}
              maxDate={new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)} // 90 dias no futuro
            />
          </div>

          {/* Card 2: Selecione o Horário */}
          <div className="w-full">
            <TimeSlotPicker
              selectedTime={formData.preferred_time}
              onTimeSelect={(time) => {
                setFormData((prev) => ({ ...prev, preferred_time: time }));
              }}
              selectedDate={formData.preferred_date}
              lawyerId={selectedLawyer?.id}
            />
          </div>
        </div>

        {/* Mensagens de erro */}
        {errors.preferred_date && (
          <div className="text-red-600 text-sm text-center">
            {errors.preferred_date}
          </div>
        )}
        {errors.preferred_time && (
          <div className="text-red-600 text-sm text-center">
            {errors.preferred_time}
          </div>
        )}

        {/* Card 3: Informações do Cliente */}
        <div className="bg-white rounded-lg shadow-md p-3 sm:p-4 lg:p-6 w-full">
          <h3 className="text-sm sm:text-base lg:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 lg:mb-6">
            Informações do Cliente
          </h3>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 lg:gap-6 w-full">
            {/* Nome Completo */}
            <div className="w-full">
              <label
                htmlFor="client_name"
                className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2"
              >
                Nome Completo *
              </label>
              <div className="relative">
                <UserIcon className="absolute left-2 sm:left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-400" />
                <input
                  type="text"
                  id="client_name"
                  name="client_name"
                  value={formData.client_name}
                  onChange={handleInputChange}
                  placeholder="Seu nome completo"
                  className={`w-full pl-8 sm:pl-10 pr-2 sm:pr-3 py-2 sm:py-3 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm lg:text-base ${
                    errors.client_name ? "border-red-500" : "border-gray-300"
                  }`}
                />
              </div>
              {errors.client_name && (
                <p className="mt-1 text-sm text-red-600">
                  {errors.client_name}
                </p>
              )}
            </div>

            {/* Email */}
            <div className="w-full">
              <label
                htmlFor="client_email"
                className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2"
              >
                E-mail *
              </label>
              <div className="relative">
                <EnvelopeIcon className="absolute left-2 sm:left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-400" />
                <input
                  type="email"
                  id="client_email"
                  name="client_email"
                  value={formData.client_email}
                  onChange={handleInputChange}
                  placeholder="seu@email.com"
                  className={`w-full pl-8 sm:pl-10 pr-2 sm:pr-3 py-2 sm:py-3 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm lg:text-base ${
                    errors.client_email ? "border-red-500" : "border-gray-300"
                  }`}
                />
              </div>
              {errors.client_email && (
                <p className="mt-1 text-sm text-red-600">
                  {errors.client_email}
                </p>
              )}
            </div>

            {/* Telefone */}
            <div className="w-full">
              <label
                htmlFor="client_phone"
                className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2"
              >
                Telefone/WhatsApp *
              </label>
              <div className="relative">
                <PhoneIcon className="absolute left-2 sm:left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-400" />
                <input
                  type="tel"
                  id="client_phone"
                  name="client_phone"
                  value={formData.client_phone}
                  onChange={handleInputChange}
                  placeholder="(54) 99999-9999"
                  className={`w-full pl-8 sm:pl-10 pr-2 sm:pr-3 py-2 sm:py-3 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm lg:text-base ${
                    errors.client_phone ? "border-red-500" : "border-gray-300"
                  }`}
                />
              </div>
              {errors.client_phone && (
                <p className="mt-1 text-sm text-red-600">
                  {errors.client_phone}
                </p>
              )}
            </div>

            {/* CPF (opcional) */}
            <div className="w-full">
              <label
                htmlFor="client_cpf"
                className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2"
              >
                CPF (opcional)
              </label>
              <input
                type="text"
                id="client_cpf"
                name="client_cpf"
                value={formData.client_cpf}
                onChange={handleInputChange}
                placeholder="000.000.000-00"
                className="w-full px-2 sm:px-3 py-2 sm:py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm lg:text-base"
              />
            </div>

            {/* Urgência */}
            <div className="w-full">
              <label
                htmlFor="urgency_level"
                className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2"
              >
                Urgência
              </label>
              <select
                id="urgency_level"
                name="urgency_level"
                value={formData.urgency_level}
                onChange={handleInputChange}
                className="w-full px-2 sm:px-3 py-2 sm:py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm lg:text-base"
              >
                <option value="low">Baixa</option>
                <option value="medium">Média</option>
                <option value="high">Alta</option>
              </select>
            </div>

            {/* Tipo de Consulta */}
            <div className="lg:col-span-2 w-full">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2 sm:mb-3">
                Tipo de Consulta *
              </label>
              <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4 lg:space-x-6">
                <label className="flex items-start">
                  <input
                    type="radio"
                    name="consultation_type"
                    value="presencial"
                    checked={formData.consultation_type === "presencial"}
                    onChange={handleRadioChange}
                    className="h-3 w-3 sm:h-4 sm:w-4 text-blue-600 focus:ring-blue-500 border-gray-300 mt-1"
                  />
                  <span className="ml-2 text-xs sm:text-sm text-gray-700">
                    Presencial
                    <span className="block text-xs text-gray-500">
                      No escritório
                    </span>
                  </span>
                </label>
                <label className="flex items-start">
                  <input
                    type="radio"
                    name="consultation_type"
                    value="online"
                    checked={formData.consultation_type === "online"}
                    onChange={handleRadioChange}
                    className="h-3 w-3 sm:h-4 sm:w-4 text-blue-600 focus:ring-blue-500 border-gray-300 mt-1"
                  />
                  <span className="ml-2 text-xs sm:text-sm text-gray-700">
                    Online
                    <span className="block text-xs text-gray-500">
                      Por videoconferência
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Card 4: Descrição do Caso */}
        <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 w-full">
          <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-4">
            Descrição do Caso
          </h3>

          <div className="w-full">
            <label
              htmlFor="case_description"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              Detalhe seu Caso *
            </label>
            <textarea
              id="case_description"
              name="case_description"
              value={formData.case_description}
              onChange={handleInputChange}
              rows={4}
              placeholder="Descreva brevemente seu caso ou situação jurídica..."
              className={`w-full px-3 py-2 sm:py-3 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 resize-vertical text-sm sm:text-base ${
                errors.case_description ? "border-red-500" : "border-gray-300"
              }`}
            />
            {errors.case_description && (
              <p className="mt-1 text-sm text-red-600">
                {errors.case_description}
              </p>
            )}
          </div>
        </div>

        {/* Card 5: Observações Adicionais */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Observações Adicionais
          </h3>

          <div>
            <label
              htmlFor="additional_notes"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              Resumo da Consulta
            </label>
            <textarea
              id="additional_notes"
              name="additional_notes"
              value={formData.additional_notes}
              onChange={handleInputChange}
              rows={4}
              placeholder="Informações adicionais, documentos que pretende levar, questões específicas que gostaria de esclarecer..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 resize-vertical"
            />
          </div>
        </div>

        {/* Consentimento LGPD */}
        <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 w-full">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              name="lgpd_consent"
              checked={formData.lgpd_consent}
              onChange={(e) => {
                setFormData((prev) => ({
                  ...prev,
                  lgpd_consent: e.target.checked,
                }));
                if (errors.lgpd_consent) {
                  setErrors((prev) => ({ ...prev, lgpd_consent: "" }));
                }
              }}
              className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded flex-shrink-0"
            />
            <span className="text-xs sm:text-sm text-gray-700">
              Autorizo o tratamento dos meus dados pessoais para fins de contato
              e agendamento, conforme a{" "}
              <a
                href="/politicas/privacidade"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 underline"
              >
                Política de Privacidade
              </a>{" "}
              (LGPD). *
            </span>
          </label>
          {errors.lgpd_consent && (
            <p className="mt-2 text-sm text-red-600">{errors.lgpd_consent}</p>
          )}
        </div>

        {/* Botão de Envio */}
        <div className="flex justify-center sm:justify-end w-full">
          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-6 sm:px-8 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm sm:text-base"
          >
            {loading ? "Enviando..." : "Enviar Solicitação"}
          </button>
        </div>
      </form>
    </div>
  );
}

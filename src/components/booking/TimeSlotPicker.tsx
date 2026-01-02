"use client";

import { useState, useEffect, useCallback } from "react";
import { ClockIcon } from "@heroicons/react/24/outline";
import { bookingService } from "@/services/booking";

// Horários padrão (todos os possíveis)
const ALL_TIME_SLOTS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
  "17:30",
  "18:00",
] as const;

interface TimeSlotPickerProps {
  selectedTime: string;
  onTimeSelect: (time: string) => void;
  selectedDate?: string;
  lawyerId?: number;
  className?: string;
}

export default function TimeSlotPicker({
  selectedTime,
  onTimeSelect,
  selectedDate,
  lawyerId,
  className = "",
}: TimeSlotPickerProps) {
  const [hoveredTime, setHoveredTime] = useState<string | null>(null);
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDateUnavailable, setIsDateUnavailable] = useState(false);

  const fetchAvailability = useCallback(async () => {
    if (!selectedDate) return;

    try {
      setLoading(true);
      setError(null);
      setIsDateUnavailable(false);

      const response = await bookingService.getAvailability({
        date: selectedDate,
        lawyer_id: lawyerId,
      });

      if (response.success && response.data) {
        if (response.data.available) {
          setAvailableSlots(response.data.availableSlots || []);
          setBookedSlots(response.data.bookedSlots || []);
          setIsDateUnavailable(false);
        } else {
          // Data indisponível (feriado ou bloqueio)
          setIsDateUnavailable(true);
          setAvailableSlots([]);
          setBookedSlots([]);
          setError(response.data.reason || "Data indisponível");
        }
      } else {
        setError(response.message || "Erro ao verificar disponibilidade");
        setAvailableSlots([]);
        setBookedSlots([]);
      }
    } catch (err) {
      console.error("Erro ao buscar disponibilidade:", err);
      setError("Erro ao verificar disponibilidade");
      // Em caso de erro, mostrar todos os horários como disponíveis
      setAvailableSlots([...ALL_TIME_SLOTS]);
      setBookedSlots([]);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, lawyerId]);

  // Buscar disponibilidade quando a data ou lawyerId mudar
  useEffect(() => {
    if (selectedDate && lawyerId) {
      fetchAvailability();
    } else if (selectedDate) {
      // Se não tiver lawyerId, ainda busca (a API pode retornar disponibilidade geral)
      fetchAvailability();
    } else {
      // Reset quando não houver data selecionada
      setAvailableSlots([]);
      setBookedSlots([]);
      setIsDateUnavailable(false);
    }
  }, [selectedDate, lawyerId, fetchAvailability]);

  // Verificar se um horário está selecionado
  const isTimeSelected = (time: string) => {
    return selectedTime === time;
  };

  // Verificar se um horário está sendo hovered
  const isTimeHovered = (time: string) => {
    return hoveredTime === time;
  };

  // Selecionar horário
  const handleTimeClick = (time: string) => {
    onTimeSelect(time);
  };

  // Formatar horário para exibição
  const formatTime = (time: string) => {
    const [hours] = time.split(":");
    const hour = parseInt(hours);

    if (hour < 12) {
      return `${time}h (Manhã)`;
    } else if (hour < 18) {
      return `${time}h (Tarde)`;
    } else {
      return `${time}h (Noite)`;
    }
  };

  return (
    <div
      className={`bg-white rounded-lg shadow-md p-4 sm:p-6 w-full max-w-full ${className}`}
    >
      <div className="flex items-center mb-4">
        <ClockIcon className="w-5 h-5 text-red-600 mr-2 flex-shrink-0" />
        <h3 className="text-base sm:text-lg font-semibold text-gray-900 truncate">
          Selecione o Horário
        </h3>
      </div>

      {selectedDate ? (
        <div className="space-y-4">
          {/* Loading state */}
          {loading && (
            <div className="text-center py-4">
              <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-red-600"></div>
              <p className="mt-2 text-sm text-gray-500">
                Verificando disponibilidade...
              </p>
            </div>
          )}

          {/* Error state */}
          {error && !loading && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          {/* Date unavailable */}
          {isDateUnavailable && !loading && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-center">
              <p className="text-sm text-amber-800">
                Esta data não está disponível para agendamento.
              </p>
              <p className="text-xs text-amber-600 mt-1">
                Por favor, selecione outra data.
              </p>
            </div>
          )}

          {/* Horários disponíveis */}
          {!loading && !isDateUnavailable && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3">
              {ALL_TIME_SLOTS.map((time) => {
                const isSelected = isTimeSelected(time);
                const isHovered = isTimeHovered(time);
                const isAvailable = availableSlots.includes(time);
                const isBooked = bookedSlots.includes(time);
                const isDisabled = !isAvailable || isBooked;

                return (
                  <button
                    key={time}
                    onClick={() => !isDisabled && handleTimeClick(time)}
                    onMouseEnter={() => !isDisabled && setHoveredTime(time)}
                    onMouseLeave={() => setHoveredTime(null)}
                    disabled={isDisabled}
                    className={`
                      px-3 sm:px-4 py-2 sm:py-3 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200
                      border-2 text-center min-h-[40px] sm:min-h-[48px] flex items-center justify-center
                      ${
                        isSelected
                          ? "bg-red-600 text-white border-red-600 shadow-md"
                          : isDisabled
                            ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                            : isHovered
                              ? "bg-red-50 text-red-600 border-red-200"
                              : "text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
                      }
                    `}
                    title={
                      isBooked
                        ? "Horário já agendado"
                        : !isAvailable
                          ? "Horário indisponível"
                          : ""
                    }
                  >
                    {time}
                    {isBooked && (
                      <span className="ml-1 text-xs" aria-label="Ocupado">
                        ✕
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Horário selecionado */}
          {selectedTime && (
            <div className="text-center text-xs sm:text-sm text-gray-600 bg-gray-50 rounded-lg py-2 px-2">
              <span className="block sm:inline">Horário selecionado: </span>
              <span className="font-medium">{formatTime(selectedTime)}</span>
            </div>
          )}

          {/* Informações adicionais */}
          {!loading && !isDateUnavailable && (
            <div className="text-xs text-gray-500 text-center space-y-1">
              <p>• Horários de atendimento: 8h às 18h</p>
              <p>• Intervalo de almoço: 12h às 14h</p>
              <p>• Consultas de 60 minutos de duração</p>
              {availableSlots.length > 0 && (
                <p className="text-green-600 font-medium mt-2">
                  {availableSlots.length} horário(s) disponível(is) nesta data
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-6 sm:py-8">
          <ClockIcon className="w-10 h-10 sm:w-12 sm:h-12 text-gray-300 mx-auto mb-2" />
          <p className="text-sm text-gray-500">Selecione uma data primeiro</p>
        </div>
      )}
    </div>
  );
}

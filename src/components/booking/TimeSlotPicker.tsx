"use client";

import { useState } from "react";
import { ClockIcon } from "@heroicons/react/24/outline";

// Horários comerciais oferecidos. Como não há mais checagem de disponibilidade
// em tempo real (ERP desativado), o cliente sugere e o escritório confirma.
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
  // Mantido por compatibilidade com o formulário (não há mais filtro por advogado).
  lawyerId?: number;
  className?: string;
}

export default function TimeSlotPicker({
  selectedTime,
  onTimeSelect,
  selectedDate,
  className = "",
}: TimeSlotPickerProps) {
  const [hoveredTime, setHoveredTime] = useState<string | null>(null);

  const formatTime = (time: string) => {
    const hour = parseInt(time.split(":")[0]);
    if (hour < 12) return `${time}h (Manhã)`;
    if (hour < 18) return `${time}h (Tarde)`;
    return `${time}h (Noite)`;
  };

  return (
    <div
      className={`bg-white rounded-lg shadow-md p-4 sm:p-6 w-full max-w-full ${className}`}
    >
      <div className="flex items-center mb-4">
        <ClockIcon className="w-5 h-5 text-primary mr-2 flex-shrink-0" />
        <h3 className="text-base sm:text-lg font-semibold text-gray-900 truncate">
          Selecione o Horário
        </h3>
      </div>

      {selectedDate ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3">
            {ALL_TIME_SLOTS.map((time) => {
              const isSelected = selectedTime === time;
              const isHovered = hoveredTime === time;
              return (
                <button
                  key={time}
                  type="button"
                  onClick={() => onTimeSelect(time)}
                  onMouseEnter={() => setHoveredTime(time)}
                  onMouseLeave={() => setHoveredTime(null)}
                  className={`
                    px-3 sm:px-4 py-2 sm:py-3 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200
                    border-2 text-center min-h-[40px] sm:min-h-[48px] flex items-center justify-center
                    ${
                      isSelected
                        ? "bg-primary text-white border-primary shadow-md"
                        : isHovered
                          ? "bg-primary/10 text-primary border-primary/30"
                          : "text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-gray-300"
                    }
                  `}
                >
                  {time}
                </button>
              );
            })}
          </div>

          {selectedTime && (
            <div className="text-center text-xs sm:text-sm text-gray-600 bg-gray-50 rounded-lg py-2 px-2">
              <span className="block sm:inline">Horário selecionado: </span>
              <span className="font-medium">{formatTime(selectedTime)}</span>
            </div>
          )}

          <div className="text-xs text-gray-500 text-center space-y-1">
            <p>• Horários de atendimento: 8h às 18h</p>
            <p>• Intervalo de almoço: 12h às 14h</p>
            <p>• Consultas de 60 minutos de duração</p>
            <p className="text-amber-600 mt-2">
              O horário escolhido é uma <strong>preferência</strong>. O
              escritório confirmará a disponibilidade por e-mail/WhatsApp.
            </p>
          </div>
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

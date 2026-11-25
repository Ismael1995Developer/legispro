"use client";

import { useState } from "react";
import { CalendarIcon } from "@heroicons/react/24/outline";

interface CalendarPickerProps {
  selectedDate: string;
  onDateSelect: (date: string) => void;
  minDate?: Date;
  maxDate?: Date;
  className?: string;
}

export default function CalendarPicker({
  selectedDate,
  onDateSelect,
  minDate = new Date(),
  maxDate,
  className = "",
}: CalendarPickerProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  // Calcular o último dia do mês
  const getLastDayOfMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  };

  // Calcular o primeiro dia da semana do mês
  const getFirstDayOfMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  };

  // Verificar se uma data está disponível
  const isDateAvailable = (date: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (date < today) return false;
    if (minDate && date < minDate) return false;
    if (maxDate && date > maxDate) return false;

    // Excluir fins de semana (opcional - você pode remover se quiser permitir)
    const dayOfWeek = date.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) return false;

    return true;
  };

  // Verificar se uma data está selecionada
  const isDateSelected = (date: Date) => {
    if (!selectedDate) return false;
    const selected = new Date(selectedDate);
    return (
      date.getDate() === selected.getDate() &&
      date.getMonth() === selected.getMonth() &&
      date.getFullYear() === selected.getFullYear()
    );
  };

  // Verificar se uma data está sendo hovered
  const isDateHovered = (date: Date) => {
    if (!hoveredDate) return false;
    const hovered = new Date(hoveredDate);
    return (
      date.getDate() === hovered.getDate() &&
      date.getMonth() === hovered.getMonth() &&
      date.getFullYear() === hovered.getFullYear()
    );
  };

  // Gerar array de dias do mês
  const generateDays = () => {
    const days = [];
    const lastDay = getLastDayOfMonth(currentMonth);
    const firstDay = getFirstDayOfMonth(currentMonth);

    // Dias vazios do início do mês
    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    // Dias do mês
    for (let day = 1; day <= lastDay; day++) {
      const date = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth(),
        day,
      );
      days.push(date);
    }

    return days;
  };

  // Navegar para o mês anterior
  const goToPreviousMonth = () => {
    setCurrentMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
    );
  };

  // Navegar para o próximo mês
  const goToNextMonth = () => {
    setCurrentMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
    );
  };

  // Selecionar data
  const handleDateClick = (date: Date) => {
    if (isDateAvailable(date)) {
      const dateString = date.toISOString().split("T")[0];
      onDateSelect(dateString);
    }
  };

  // Nomes dos dias da semana
  const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  // Nomes dos meses
  const monthNames = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];

  const days = generateDays();

  return (
    <div
      className={`bg-white rounded-lg shadow-md p-4 sm:p-6 w-full max-w-full ${className}`}
    >
      <div className="flex items-center mb-4">
        <CalendarIcon className="w-5 h-5 text-primary mr-2 flex-shrink-0" />
        <h3 className="text-base sm:text-lg font-semibold text-gray-900 truncate">
          Selecione a Data
        </h3>
      </div>

      <div className="space-y-4">
        {/* Header do calendário */}
        <div className="flex items-center justify-between">
          <button
            onClick={goToPreviousMonth}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors flex-shrink-0"
            disabled={currentMonth <= minDate}
          >
            <svg
              className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>

          <h4 className="text-sm sm:text-lg font-semibold text-gray-900 text-center px-2 truncate">
            {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </h4>

          <button
            onClick={goToNextMonth}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors flex-shrink-0"
            disabled={maxDate && currentMonth >= maxDate}
          >
            <svg
              className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        </div>

        {/* Grid do calendário */}
        <div className="grid grid-cols-7 gap-1 w-full">
          {/* Cabeçalho dos dias da semana */}
          {weekDays.map((day) => (
            <div
              key={day}
              className="text-center text-xs sm:text-sm font-medium text-gray-500 py-2"
            >
              {day}
            </div>
          ))}

          {/* Dias do mês */}
          {days.map((date, index) => {
            if (!date) {
              return <div key={index} className="h-8 sm:h-10" />;
            }

            const isAvailable = isDateAvailable(date);
            const isSelected = isDateSelected(date);
            const isHovered = isDateHovered(date);

            return (
              <button
                key={index}
                onClick={() => handleDateClick(date)}
                onMouseEnter={() =>
                  setHoveredDate(date.toISOString().split("T")[0])
                }
                onMouseLeave={() => setHoveredDate(null)}
                disabled={!isAvailable}
                className={`
                  h-8 sm:h-10 w-8 sm:w-10 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 flex items-center justify-center
                  ${
                    isAvailable
                      ? isSelected
                        ? "bg-primary text-white shadow-md"
                        : isHovered
                          ? "bg-primary/10 text-primary border border-primary/30"
                          : "text-gray-700 hover:bg-gray-100"
                      : "text-gray-300 cursor-not-allowed"
                  }
                `}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>

        {/* Data selecionada */}
        {selectedDate && (
          <div className="text-center text-xs sm:text-sm text-gray-600 bg-gray-50 rounded-lg py-2 px-2">
            <span className="block sm:inline">Data selecionada: </span>
            <span className="font-medium">
              {new Date(selectedDate).toLocaleDateString("pt-BR")}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

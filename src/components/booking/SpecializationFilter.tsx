"use client";

import { useState, useEffect } from "react";
import { LawyerSpecialization } from "@/types/lawyers";

interface SpecializationFilterProps {
  onFilterChange: (specializationIds: number[]) => void;
  className?: string;
}

export default function SpecializationFilter({
  onFilterChange,
  className = "",
}: SpecializationFilterProps) {
  const [specializations, setSpecializations] = useState<
    LawyerSpecialization[]
  >([]);
  const [selectedSpecializations, setSelectedSpecializations] = useState<
    number[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSpecializations();
  }, []);

  useEffect(() => {
    onFilterChange(selectedSpecializations);
  }, [selectedSpecializations, onFilterChange]);

  const fetchSpecializations = async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/specializations?is_active=true");
      const data = await response.json();

      if (data.success) {
        setSpecializations(data.data.specializations);
      }
    } catch (error) {
      console.error("Erro ao carregar especializações:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSpecializationToggle = (specializationId: number) => {
    setSelectedSpecializations((prev) => {
      if (prev.includes(specializationId)) {
        return prev.filter((id) => id !== specializationId);
      } else {
        return [...prev, specializationId];
      }
    });
  };

  const clearFilters = () => {
    setSelectedSpecializations([]);
  };

  if (loading) {
    return (
      <div className={`space-y-4 ${className}`}>
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-16 bg-gray-200 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">
          Filtrar por Especialização
        </h3>
        {selectedSpecializations.length > 0 && (
          <button
            onClick={clearFilters}
            className="text-sm text-blue-600 hover:text-blue-800 underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {specializations.map((specialization) => (
          <div
            key={specialization.id}
            className={`border-2 rounded-lg p-3 cursor-pointer transition-all duration-200 ${
              selectedSpecializations.includes(specialization.id)
                ? "border-blue-500 bg-blue-50"
                : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
            }`}
            onClick={() => handleSpecializationToggle(specialization.id)}
          >
            <div className="text-center">
              <div className="text-2xl mb-2">{specialization.icon}</div>
              <div className="text-sm font-medium text-gray-900">
                {specialization.name}
              </div>
              <div className="text-xs text-gray-600 mt-1">
                {specialization.lawyers_count} advogado(s)
              </div>
            </div>
          </div>
        ))}
      </div>

      {selectedSpecializations.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <div className="flex flex-wrap gap-2">
            <span className="text-sm text-blue-800 font-medium">
              Filtros ativos:
            </span>
            {selectedSpecializations.map((specId) => {
              const spec = specializations.find((s) => s.id === specId);
              return spec ? (
                <span
                  key={specId}
                  className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
                >
                  <span className="mr-1">{spec.icon}</span>
                  {spec.name}
                </span>
              ) : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

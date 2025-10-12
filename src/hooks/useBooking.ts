import { useState, useEffect } from "react";
import { Lawyer, LawyerSpecialization, BookingRequest } from "@/types/lawyers";

interface UseBookingReturn {
  lawyers: Lawyer[];
  specializations: LawyerSpecialization[];
  loading: boolean;
  error: string | null;
  selectedLawyer: Lawyer | null;
  selectedSpecialization: LawyerSpecialization | null;
  setSelectedLawyer: (lawyer: Lawyer | null) => void;
  setSelectedSpecialization: (
    specialization: LawyerSpecialization | null,
  ) => void;
  submitBooking: (bookingData: BookingRequest) => Promise<unknown>;
  clearSelection: () => void;
}

export function useBooking(): UseBookingReturn {
  const [lawyers, setLawyers] = useState<Lawyer[]>([]);
  const [specializations, setSpecializations] = useState<
    LawyerSpecialization[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLawyer, setSelectedLawyer] = useState<Lawyer | null>(null);
  const [selectedSpecialization, setSelectedSpecialization] =
    useState<LawyerSpecialization | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Buscar advogados e especializações em paralelo
      const [lawyersResponse, specializationsResponse] = await Promise.all([
        fetch("/api/lawyers?is_active=true"),
        fetch("/api/specializations?is_active=true"),
      ]);

      const [lawyersData, specializationsData] = await Promise.all([
        lawyersResponse.json(),
        specializationsResponse.json(),
      ]);

      if (lawyersData.success) {
        setLawyers(lawyersData.data.lawyers);
      } else {
        throw new Error("Erro ao carregar advogados");
      }

      if (specializationsData.success) {
        setSpecializations(specializationsData.data.specializations);
      } else {
        throw new Error("Erro ao carregar especializações");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro desconhecido");
      console.error("Erro ao carregar dados:", err);
    } finally {
      setLoading(false);
    }
  };

  const submitBooking = async (bookingData: BookingRequest) => {
    try {
      const response = await fetch("/api/lawyers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bookingData),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error || "Erro ao enviar solicitação");
      }

      return result.data;
    } catch (err) {
      console.error("Erro ao enviar agendamento:", err);
      throw err;
    }
  };

  const clearSelection = () => {
    setSelectedLawyer(null);
    setSelectedSpecialization(null);
  };

  return {
    lawyers,
    specializations,
    loading,
    error,
    selectedLawyer,
    selectedSpecialization,
    setSelectedLawyer,
    setSelectedSpecialization,
    submitBooking,
    clearSelection,
  };
}

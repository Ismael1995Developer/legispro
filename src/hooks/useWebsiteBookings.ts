import { useState, useEffect } from "react";
import {
  WebsiteBookingRequest,
  ProcessedBooking,
} from "@/types/website-booking";

export function useWebsiteBookings() {
  const [bookings, setBookings] = useState<ProcessedBooking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Simular carregamento de agendamentos
  useEffect(() => {
    const mockBookings: ProcessedBooking[] = [
      {
        id: "booking-1",
        client_id: "client-1",
        appointment_id: "appointment-1",
        calendar_event_id: "event-1",
        crm_status: "novo",
        created_at: new Date(
          Date.now() - 2 * 24 * 60 * 60 * 1000,
        ).toISOString(), // 2 dias atrás
        processed_at: new Date(
          Date.now() - 2 * 24 * 60 * 60 * 1000,
        ).toISOString(),
        status: "processed",
      },
      {
        id: "booking-2",
        client_id: "client-2",
        appointment_id: "appointment-2",
        calendar_event_id: "event-2",
        crm_status: "novo",
        created_at: new Date(
          Date.now() - 1 * 24 * 60 * 60 * 1000,
        ).toISOString(), // 1 dia atrás
        processed_at: new Date(
          Date.now() - 1 * 24 * 60 * 60 * 1000,
        ).toISOString(),
        status: "processed",
      },
      {
        id: "booking-3",
        client_id: "client-3",
        appointment_id: "appointment-3",
        calendar_event_id: "event-3",
        crm_status: "novo",
        created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(), // 3 horas atrás
        processed_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        status: "processed",
      },
    ];

    setBookings(mockBookings);
  }, []);

  const createBooking = async (
    bookingData: WebsiteBookingRequest,
  ): Promise<ProcessedBooking> => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/website/booking", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bookingData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Erro ao criar agendamento");
      }

      if (!result.success) {
        throw new Error(result.message || "Falha ao processar agendamento");
      }

      // Criar objeto ProcessedBooking
      const newBooking: ProcessedBooking = {
        id: `booking-${Date.now()}`,
        client_id: result.data.client_id,
        appointment_id: result.data.appointment_id,
        calendar_event_id: result.data.calendar_event_id,
        crm_status: result.data.crm_status,
        created_at: new Date().toISOString(),
        processed_at: new Date().toISOString(),
        status: "processed",
      };

      // Adicionar à lista local
      setBookings((prev) => [newBooking, ...prev]);

      return newBooking;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Erro desconhecido";
      setError(errorMessage);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const getBookingById = (id: string): ProcessedBooking | undefined => {
    return bookings.find((booking) => booking.id === id);
  };

  const getBookingsByStatus = (
    status: "pending" | "processed" | "failed",
  ): ProcessedBooking[] => {
    return bookings.filter((booking) => booking.status === status);
  };

  const getRecentBookings = (hours: number = 24): ProcessedBooking[] => {
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    return bookings.filter(
      (booking) => new Date(booking.created_at) >= cutoffTime,
    );
  };

  const getBookingStatistics = () => {
    const total = bookings.length;
    const processed = bookings.filter((b) => b.status === "processed").length;
    const pending = bookings.filter((b) => b.status === "pending").length;
    const failed = bookings.filter((b) => b.status === "failed").length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayBookings = bookings.filter(
      (b) => new Date(b.created_at) >= today,
    ).length;

    const thisWeek = new Date();
    thisWeek.setDate(thisWeek.getDate() - thisWeek.getDay());
    thisWeek.setHours(0, 0, 0, 0);
    const weekBookings = bookings.filter(
      (b) => new Date(b.created_at) >= thisWeek,
    ).length;

    return {
      total,
      processed,
      pending,
      failed,
      today: todayBookings,
      thisWeek: weekBookings,
      successRate: total > 0 ? (processed / total) * 100 : 0,
    };
  };

  const refreshBookings = async () => {
    setLoading(true);
    setError(null);

    try {
      // Simular refresh - em produção, faria uma chamada para a API
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Aqui você faria uma chamada real para buscar os agendamentos
      // const response = await fetch('/api/website/bookings');
      // const data = await response.json();
      // setBookings(data.bookings);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Erro ao atualizar agendamentos";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return {
    bookings,
    loading,
    error,
    createBooking,
    getBookingById,
    getBookingsByStatus,
    getRecentBookings,
    getBookingStatistics,
    refreshBookings,
  };
}

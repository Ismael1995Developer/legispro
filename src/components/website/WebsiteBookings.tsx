"use client";

import React, { useState } from "react";
import { clsx } from "clsx";
import { useWebsiteBookings } from "@/hooks/useWebsiteBookings";
import { ProcessedBooking } from "@/types/website-booking";
import {
  CalendarIcon,
  ClockIcon,
  UserIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  XCircleIcon,
  ArrowPathIcon,
  EyeIcon,
} from "@heroicons/react/24/outline";

interface WebsiteBookingsProps {
  maxItems?: number;
  showActions?: boolean;
}

export function WebsiteBookings({
  maxItems = 5,
  showActions = true,
}: WebsiteBookingsProps) {
  const { bookings, loading, error, getBookingStatistics, refreshBookings } =
    useWebsiteBookings();

  const [selectedBooking, setSelectedBooking] =
    useState<ProcessedBooking | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const statistics = getBookingStatistics();
  const displayBookings = maxItems ? bookings.slice(0, maxItems) : bookings;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "processed":
        return <CheckCircleIcon className="h-5 w-5 text-green-500" />;
      case "pending":
        return <ClockIcon className="h-5 w-5 text-yellow-500" />;
      case "failed":
        return <XCircleIcon className="h-5 w-5 text-red-500" />;
      default:
        return <ClockIcon className="h-5 w-5 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "processed":
        return "bg-green-100 text-green-800";
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "failed":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleViewDetails = (booking: ProcessedBooking) => {
    setSelectedBooking(booking);
    setShowDetails(true);
  };

  if (loading) {
    return (
      <div className="bg-white shadow rounded-lg p-6">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex items-center space-x-3">
                <div className="h-10 w-10 bg-gray-200 rounded-full"></div>
                <div className="flex-1">
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                  <div className="h-3 bg-gray-200 rounded w-1/2"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white shadow rounded-lg p-6">
        <div className="text-center">
          <ExclamationTriangleIcon className="mx-auto h-12 w-12 text-red-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">
            Erro ao carregar agendamentos
          </h3>
          <p className="mt-1 text-sm text-gray-500">{error}</p>
          <button
            onClick={refreshBookings}
            className="mt-4 inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md text-blue-600 bg-blue-100 hover:bg-blue-200"
          >
            <ArrowPathIcon className="h-4 w-4 mr-2" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="bg-white shadow rounded-lg">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium text-gray-900">
                Agendamentos do Website
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                {statistics.total} agendamentos • {statistics.today} hoje
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <div className="text-sm text-gray-500">
                Taxa de sucesso: {statistics.successRate.toFixed(1)}%
              </div>
              <button
                onClick={refreshBookings}
                className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
                title="Atualizar"
              >
                <ArrowPathIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="divide-y divide-gray-200">
          {displayBookings.length === 0 ? (
            <div className="text-center py-8">
              <CalendarIcon className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">
                Nenhum agendamento encontrado
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                Agendamentos do website aparecerão aqui
              </p>
            </div>
          ) : (
            displayBookings.map((booking) => (
              <div
                key={booking.id}
                className="p-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="flex-shrink-0">
                      <div className="h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center">
                        <UserIcon className="h-5 w-5 text-blue-600" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <h4 className="text-sm font-medium text-gray-900 truncate">
                          Cliente #{booking.client_id.slice(-8)}
                        </h4>
                        <span
                          className={clsx(
                            "px-2 py-1 text-xs rounded-full",
                            getStatusColor(booking.status),
                          )}
                        >
                          {booking.status}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600">
                        Criado em {formatDate(booking.created_at)}
                      </p>
                      <p className="text-xs text-gray-500">
                        CRM: {booking.crm_status} • Evento:{" "}
                        {booking.calendar_event_id.slice(-8)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    {getStatusIcon(booking.status)}
                    {showActions && (
                      <button
                        onClick={() => handleViewDetails(booking)}
                        className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
                        title="Ver detalhes"
                      >
                        <EyeIcon className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {maxItems && bookings.length > maxItems && (
          <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
            <div className="text-center">
              <span className="text-sm text-gray-500">
                Mostrando {maxItems} de {bookings.length} agendamentos
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Modal de Detalhes */}
      {selectedBooking && showDetails && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium text-gray-900">
                  Detalhes do Agendamento
                </h3>
                <button
                  onClick={() => setShowDetails(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <span className="sr-only">Fechar</span>
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>

            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  ID do Agendamento
                </label>
                <p className="text-sm text-gray-900">{selectedBooking.id}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Cliente
                </label>
                <p className="text-sm text-gray-900">
                  {selectedBooking.client_id}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Status
                </label>
                <span
                  className={clsx(
                    "inline-flex px-2 py-1 text-xs rounded-full",
                    getStatusColor(selectedBooking.status),
                  )}
                >
                  {selectedBooking.status}
                </span>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Status CRM
                </label>
                <p className="text-sm text-gray-900">
                  {selectedBooking.crm_status}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Criado em
                </label>
                <p className="text-sm text-gray-900">
                  {formatDate(selectedBooking.created_at)}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Processado em
                </label>
                <p className="text-sm text-gray-900">
                  {formatDate(selectedBooking.processed_at)}
                </p>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
              <button
                onClick={() => setShowDetails(false)}
                className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

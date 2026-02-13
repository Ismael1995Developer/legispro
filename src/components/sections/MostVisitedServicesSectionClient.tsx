"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

// Dynamic import com SSR desabilitado para evitar problemas de hydration
const MostVisitedServicesSection = dynamic(
  () => import("./MostVisitedServicesSection"),
  {
    ssr: false,
    loading: () => (
      <div className="py-24 bg-gradient-to-br from-gray-50 to-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="animate-pulse">
              <div className="h-8 bg-gray-200 rounded w-64 mx-auto mb-4"></div>
              <div className="h-4 bg-gray-200 rounded w-96 mx-auto"></div>
            </div>
          </div>
        </div>
      </div>
    ),
  },
);

export default function MostVisitedServicesSectionClient() {
  return (
    <ErrorBoundary
      fallback={
        <div className="py-24 bg-gradient-to-br from-gray-50 to-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center text-gray-500">
              <p>Não foi possível carregar os serviços mais visitados.</p>
            </div>
          </div>
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="py-24 bg-gradient-to-br from-gray-50 to-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center">
                <div className="animate-pulse">
                  <div className="h-8 bg-gray-200 rounded w-64 mx-auto mb-4"></div>
                  <div className="h-4 bg-gray-200 rounded w-96 mx-auto"></div>
                </div>
              </div>
            </div>
          </div>
        }
      >
        <MostVisitedServicesSection />
      </Suspense>
    </ErrorBoundary>
  );
}

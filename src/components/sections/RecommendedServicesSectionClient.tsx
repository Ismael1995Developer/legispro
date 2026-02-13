"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

// Dynamic import com SSR desabilitado para evitar problemas de hydration
const RecommendedServicesSection = dynamic(
  () => import("./RecommendedServicesSection"),
  {
    ssr: false,
    loading: () => (
      <div className="py-24 bg-white">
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

export default function RecommendedServicesSectionClient() {
  return (
    <ErrorBoundary
      fallback={
        <div className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center text-gray-500">
              <p>Não foi possível carregar as recomendações de serviços.</p>
            </div>
          </div>
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="py-24 bg-white">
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
        <RecommendedServicesSection />
      </Suspense>
    </ErrorBoundary>
  );
}

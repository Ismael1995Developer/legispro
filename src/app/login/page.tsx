"use client";

import { useEffect } from "react";

export default function LoginRedirectPage() {
  useEffect(() => {
    // Redirecionar para o ERP Frontend
    const erpUrl =
      process.env.NEXT_PUBLIC_ERP_FRONTEND_URL ||
      "https://erp-frontend.vercel.app";
    window.location.href = `${erpUrl}/login`;
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full bg-white shadow-lg rounded-lg p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Redirecionando...
          </h2>
          <p className="text-gray-600">
            Você está sendo redirecionado para o sistema de login.
          </p>
          <p className="text-sm text-gray-500 mt-4">
            Se não for redirecionado automaticamente,{" "}
            <a
              href={
                process.env.NEXT_PUBLIC_ERP_FRONTEND_URL ||
                "https://erp-frontend.vercel.app/login"
              }
              className="text-blue-600 hover:text-blue-800 underline"
            >
              clique aqui
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { getAppointmentButtonText } from "@/lib/appointment-button-texts";

interface NavigationItem {
  name: string;
  href: string;
  submenu?: Array<{
    name: string;
    href: string;
  }>;
}

interface MobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
  navigation: NavigationItem[];
}

export default function MobileMenu({
  isOpen,
  onClose,
  navigation,
}: MobileMenuProps) {
  if (!isOpen) return null;

  return (
    <div
      className="md:hidden fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Menu de navegação"
    >
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black bg-opacity-50"
        onClick={onClose}
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Menu Panel */}
      <div className="absolute right-0 top-0 h-full w-80 max-w-[90vw] sm:max-w-[85vw] bg-white shadow-xl">
        <div className="flex flex-col h-full overflow-hidden">
          {/* Header do menu mobile */}
          <div className="flex items-center justify-between p-3 sm:p-4 border-b border-gray-200">
            <h2 className="text-base sm:text-lg font-semibold text-gray-900">
              Menu
            </h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Fechar menu"
            >
              <svg
                className="w-5 h-5 sm:w-6 sm:h-6 text-gray-700"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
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

          {/* Links de navegação */}
          <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 sm:py-4 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100">
            <div className="space-y-1 pr-1 sm:pr-2">
              {navigation.map((item) => (
                <div key={item.name}>
                  <Link
                    href={item.href}
                    className="text-gray-900 hover:text-primary-dark block px-2 sm:px-3 py-2 sm:py-3 text-sm sm:text-base font-medium rounded-lg hover:bg-gray-50 transition-colors"
                    onClick={onClose}
                  >
                    {item.name}
                  </Link>
                  {item.submenu && (
                    <div className="pl-3 sm:pl-4 space-y-1 mt-1">
                      {item.submenu.map((subItem) => (
                        <Link
                          key={subItem.name}
                          href={subItem.href}
                          className="text-gray-700 hover:text-primary-dark block px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm rounded-lg hover:bg-gray-50 transition-colors"
                          onClick={onClose}
                        >
                          {subItem.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* CTA Button */}
          <div className="p-3 sm:p-4 border-t border-gray-200 flex-shrink-0">
            <a
              href="https://calendar.app.google/qaGD7BLZwWuPNpaH9"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-primary text-white px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg text-sm sm:text-base font-semibold hover:bg-primary-dark shadow-md text-center transition-colors min-h-[44px] flex items-center justify-center"
              onClick={onClose}
            >
              {getAppointmentButtonText("header", "mobile-menu")}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

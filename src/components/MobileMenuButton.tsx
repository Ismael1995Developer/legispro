"use client";

interface MobileMenuButtonProps {
  isMenuOpen: boolean;
  onToggle: () => void;
}

export default function MobileMenuButton({
  isMenuOpen,
  onToggle,
}: MobileMenuButtonProps) {
  return (
    <button
      onClick={onToggle}
      className={`text-gray-700 hover:text-primary-dark focus:outline-none focus:text-primary-dark p-1.5 rounded-md transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
        isMenuOpen ? "bg-gray-100" : ""
      }`}
      aria-label={
        isMenuOpen ? "Fechar menu de navegação" : "Abrir menu de navegação"
      }
      aria-expanded={isMenuOpen}
    >
      <svg
        className="h-5 w-5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        {isMenuOpen ? (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        ) : (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 6h16M4 12h16M4 18h16"
          />
        )}
      </svg>
    </button>
  );
}

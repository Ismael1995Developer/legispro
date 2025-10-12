import React, { useState } from "react";
import { useDevice } from "@/hooks/useDevice";
import { cn } from "@/lib/utils";
import { Menu, X } from "lucide-react";

interface NavigationItem {
  name: string;
  href: string;
  submenu?: NavigationItem[];
}

interface ResponsiveNavigationProps {
  items: NavigationItem[];
  className?: string;
  logo?: React.ReactNode;
}

export function ResponsiveNavigation({
  items,
  className,
  logo,
}: ResponsiveNavigationProps) {
  const { isMobile } = useDevice();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const toggleMenu = () => setIsMenuOpen(!isMenuOpen);

  if (isMobile) {
    return (
      <nav className={cn("relative", className)}>
        {/* Header Mobile */}
        <div className="flex items-center justify-between p-4 bg-white shadow-sm">
          {logo}
          <button
            onClick={toggleMenu}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Abrir menu"
          >
            {isMenuOpen ? (
              <X className="w-6 h-6 text-gray-700" />
            ) : (
              <Menu className="w-6 h-6 text-gray-700" />
            )}
          </button>
        </div>

        {/* Menu Mobile */}
        {isMenuOpen && (
          <div className="absolute top-full left-0 right-0 bg-white shadow-lg border-t border-gray-200 z-50">
            <div className="px-4 py-2 space-y-1">
              {items.map((item, index) => (
                <a
                  key={index}
                  href={item.href}
                  className="block px-4 py-3 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                  onClick={() => setIsMenuOpen(false)}
                >
                  {item.name}
                </a>
              ))}
            </div>
          </div>
        )}
      </nav>
    );
  }

  // Desktop Navigation
  return (
    <nav className={cn("flex items-center space-x-8", className)}>
      {items.map((item, index) => (
        <div key={index} className="relative group">
          <a
            href={item.href}
            className="text-gray-700 hover:text-primary-dark px-3 py-2 text-sm font-medium transition-colors duration-200"
          >
            {item.name}
          </a>

          {/* Submenu */}
          {item.submenu && (
            <div className="absolute left-0 mt-2 w-64 bg-white rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 border border-gray-200">
              <div className="py-1">
                {item.submenu.map((subItem, subIndex) => (
                  <a
                    key={subIndex}
                    href={subItem.href}
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 hover:text-primary-dark"
                  >
                    {subItem.name}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}

// Componente para cards responsivos
interface ResponsiveCardProps {
  children: React.ReactNode;
  className?: string;
  padding?: "sm" | "md" | "lg";
  shadow?: "sm" | "md" | "lg";
  hover?: boolean;
}

export function ResponsiveCard({
  children,
  className,
  padding = "md",
  shadow = "md",
  hover = false,
}: ResponsiveCardProps) {
  const { isMobile } = useDevice();

  const paddingClasses = {
    sm: isMobile ? "p-3" : "p-4",
    md: isMobile ? "p-4" : "p-6",
    lg: isMobile ? "p-6" : "p-8",
  };

  const shadowClasses = {
    sm: "shadow-sm",
    md: "shadow-md",
    lg: "shadow-lg",
  };

  return (
    <div
      className={cn(
        "bg-white rounded-lg border border-gray-200",
        paddingClasses[padding],
        shadowClasses[shadow],
        hover && "hover:shadow-lg transition-shadow duration-200",
        className,
      )}
    >
      {children}
    </div>
  );
}

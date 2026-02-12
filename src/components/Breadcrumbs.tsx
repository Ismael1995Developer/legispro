"use client";

import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { generateBreadcrumbData } from "@/lib/structured-data";

interface BreadcrumbItem {
  name: string;
  url: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export default function Breadcrumbs({
  items,
  className = "",
}: BreadcrumbsProps) {
  // Gerar structured data
  const breadcrumbSchema = generateBreadcrumbData(items);

  return (
    <>
      {/* Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      {/* Breadcrumb Visual */}
      <nav
        className={`bg-white border-b border-gray-200 ${className}`}
        aria-label="Breadcrumb"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <ol
            className="flex items-center space-x-2 text-sm"
            itemScope
            itemType="https://schema.org/BreadcrumbList"
          >
            {items.map((item, index) => (
              <li
                key={item.url}
                className="flex items-center"
                itemProp="itemListElement"
                itemScope
                itemType="https://schema.org/ListItem"
              >
                {index === 0 ? (
                  <Link
                    href={item.url}
                    className="text-gray-600 hover:text-primary transition-colors flex items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark rounded"
                    itemProp="item"
                  >
                    <Home className="w-4 h-4 mr-1" aria-hidden="true" />
                    <span itemProp="name">{item.name}</span>
                  </Link>
                ) : index === items.length - 1 ? (
                  <>
                    <ChevronRight
                      className="w-4 h-4 text-gray-400 mx-2"
                      aria-hidden="true"
                    />
                    <span
                      className="text-gray-900 font-medium"
                      itemProp="name"
                      aria-current="page"
                    >
                      {item.name}
                    </span>
                  </>
                ) : (
                  <>
                    <ChevronRight
                      className="w-4 h-4 text-gray-400 mx-2"
                      aria-hidden="true"
                    />
                    <Link
                      href={item.url}
                      className="text-gray-600 hover:text-primary transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark rounded"
                      itemProp="item"
                    >
                      <span itemProp="name">{item.name}</span>
                    </Link>
                  </>
                )}
                <meta itemProp="position" content={String(index + 1)} />
              </li>
            ))}
          </ol>
        </div>
      </nav>
    </>
  );
}

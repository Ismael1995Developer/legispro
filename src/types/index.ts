// Tipos específicos do website

export interface Lawyer {
  id: number;
  name: string;
  specializations: LawyerSpecialization[];
  email?: string;
  phone?: string;
  whatsapp?: string;
  oab_number?: string;
  oab_state?: string;
  bio?: string;
  avatar?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LawyerSpecialization {
  id: number;
  name: string;
  description?: string;
  lawyer_id: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BookingRequest {
  id?: number;
  lawyer_id: number;
  lawyer_name: string;
  specialization_id: number;
  specialization_name: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  client_cpf?: string; // CPF opcional
  preferred_date: string;
  preferred_time: string;
  case_description: string;
  urgency_level: "low" | "medium" | "high";
  estimated_duration: number;
  notes?: string;
  consultation_type: "presencial" | "online";
  additional_notes?: string;
  status: "pending" | "confirmed" | "cancelled" | "completed";
  created_at: string;
  updated_at: string;
}

// Tipos para MDX
export interface MDXPost {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  publishedAt: string;
  updatedAt?: string;
  tags: string[];
  category: string;
  author: string;
  featured?: boolean;
  readingTime: number;
}

// Tipos para SEO
export interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string[];
  canonical?: string;
  ogImage?: string;
  ogType?: string;
  articleAuthor?: string;
  articlePublishedTime?: string;
  articleModifiedTime?: string;
  noIndex?: boolean;
}

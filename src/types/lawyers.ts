export interface Lawyer {
  id: number;
  name: string;
  // Sem e-mail — o DTO público de /api/lawyers não expõe (BUG-024); o
  // booking resolve o destinatário real no servidor pelo id.
  phone: string;
  whatsapp: string;
  oab_number: string;
  oab_state: string;
  profile_image?: string;
  bio?: string;
  experience_years: number;
  is_active: boolean;
  specializations: LawyerSpecialization[];
  availability: LawyerAvailability;
  rating: number;
  total_cases: number;
  success_rate: number;
  created_at: string;
  updated_at: string;
}

export interface LawyerSpecialization {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon?: string;
  color: string;
  is_active: boolean;
  lawyers_count?: number;
}

export interface LawyerAvailability {
  id: number;
  lawyer_id: number;
  day_of_week: number; // 0-6 (domingo-sábado)
  start_time: string; // HH:MM format
  end_time: string; // HH:MM format
  is_available: boolean;
  max_appointments_per_day: number;
  appointment_duration_minutes: number;
}

export interface BookingRequest {
  lawyer_id: number;
  specialization_id: number;
  lawyer_name: string;
  specialization_name: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  client_cpf?: string; // CPF opcional
  preferred_date: string;
  preferred_time: string;
  case_description: string;
  urgency_level: "low" | "medium" | "high";
  estimated_duration: number; // in minutes
  notes?: string;
  consultation_type: "presencial" | "online";
  additional_notes?: string;
  lgpd_consent: boolean;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface AvailableTimeSlot {
  date: string;
  time: string;
  duration: number;
  is_available: boolean;
}

export interface LawyerFilters {
  specializations?: number[];
  availability?: {
    day_of_week?: number;
    time_range?: {
      start: string;
      end: string;
    };
  };
  experience_min?: number;
  rating_min?: number;
  is_active?: boolean;
}

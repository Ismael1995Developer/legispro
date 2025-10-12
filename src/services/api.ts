// Serviço de API para comunicação com o backend ERP
import { env } from "@/lib/env";

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  turnstileToken?: string;
}

export interface LoginResponse {
  user: {
    id: number;
    name: string;
    email: string;
    role: string;
    oab_number?: string;
    phone?: string;
  };
  token: string;
  refreshToken?: string;
}

class ApiService {
  private baseURL: string;

  constructor() {
    this.baseURL = env.API_URL || "http://localhost:3001";
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<ApiResponse<T>> {
    try {
      const url = `${this.baseURL}/api${endpoint}`;

      console.log(`🌐 API Request: ${options.method || "GET"} ${url}`);

      const response = await fetch(url, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        console.error(`❌ API Error (${response.status}):`, data);
        return {
          success: false,
          error: data.message || "Erro na requisição",
          message: data.message,
        };
      }

      console.log("✅ API Success:", data);
      return data;
    } catch (error) {
      console.error("❌ API Request Failed:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Erro desconhecido",
        message: "Erro ao conectar com o servidor",
      };
    }
  }

  // Autenticação
  async login(
    credentials: LoginCredentials,
  ): Promise<ApiResponse<LoginResponse>> {
    return this.request<LoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
  }

  async logout(token: string): Promise<ApiResponse> {
    return this.request("/auth/logout", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  async getProfile(token: string): Promise<ApiResponse> {
    return this.request("/auth/profile", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  async refreshToken(refreshToken: string): Promise<ApiResponse> {
    return this.request("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
  }

  // Health check
  async healthCheck(): Promise<ApiResponse> {
    return this.request("/health", {
      method: "GET",
    });
  }
}

// Exportar instância única
export const apiService = new ApiService();

// Exportar classe para testes
export default ApiService;

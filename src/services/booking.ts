// Serviço de API para agendamentos do site

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string | { code?: string; details?: unknown };
}

export interface Lawyer {
  id: number;
  name: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  oab_number?: string;
  oab_state?: string;
  specialization?: string;
  is_active: boolean;
  role?: string;
}

export interface AvailabilityResponse {
  date: string;
  available: boolean;
  availableSlots: string[];
  bookedSlots: string[];
  reason?: string;
}

export interface BookingRequest {
  client: {
    name: string;
    email: string;
    phone: string;
    cpf?: string;
  };
  appointment: {
    date: string; // YYYY-MM-DD
    time: string; // HH:MM
    type?: "consultation" | "follow_up" | "document_signing" | "other";
    location?: "presencial" | "online" | "telefone";
    notes?: string;
  };
  lawyer_id: number;
}

export interface BookingResponse {
  client_id: string;
  appointment_id: string;
  calendar_event_id: string;
  crm_status: string;
}

class BookingService {
  private baseURL: string;
  private useLocalApi: boolean;
  private fallbackToLocal: boolean;

  constructor() {
    // Usar a URL da API do backend (ERP)
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;

    // Se não houver URL configurada, usar as rotas Next.js locais
    this.useLocalApi = !apiUrl;
    this.fallbackToLocal = false; // Será ativado se houver erro 404 no backend

    if (this.useLocalApi) {
      // Usar rotas Next.js locais (relativas)
      this.baseURL = "";
    } else {
      // Usar backend externo
      this.baseURL = apiUrl || "http://localhost:3001";
    }

    console.log(`🔧 BookingService configurado:`, {
      baseURL: this.baseURL || "rotas Next.js locais",
      useLocalApi: this.useLocalApi,
      apiUrl: apiUrl || "não configurada",
    });
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<ApiResponse<T>> {
    try {
      // Garantir que o endpoint comece com /
      const cleanEndpoint = endpoint.startsWith("/")
        ? endpoint
        : `/${endpoint}`;

      // Construir URL
      let url: string;

      if (this.useLocalApi) {
        // Usar rotas Next.js locais (ex: /api/lawyers)
        url = `/api${cleanEndpoint}`;
      } else {
        // Usar backend externo
        // Se baseURL já tem /api, não adicionar novamente
        if (this.baseURL.includes("/api")) {
          url = `${this.baseURL}${cleanEndpoint}`;
        } else {
          url = `${this.baseURL}/api${cleanEndpoint}`;
        }
      }

      console.log(`🌐 Booking API Request: ${options.method || "GET"} ${url}`);
      console.log(`📍 Base URL: ${this.baseURL || "rotas Next.js locais"}`);

      // Preparar headers - garantir que Content-Type está sempre presente para POST/PUT
      const headers: Record<string, string> = {
        ...(options.headers as Record<string, string>),
      };

      // Se houver body e for POST/PUT, garantir Content-Type
      if (
        options.body &&
        (options.method === "POST" || options.method === "PUT")
      ) {
        headers["Content-Type"] = "application/json";
      } else if (!options.body) {
        // Para GET, não precisa de Content-Type
        delete headers["Content-Type"];
      } else {
        // Para outros métodos com body, garantir Content-Type
        headers["Content-Type"] = "application/json";
      }

      console.log("📤 Headers sendo enviados:", headers);
      if (options.body) {
        console.log(
          "📤 Body sendo enviado:",
          typeof options.body === "string"
            ? options.body.substring(0, 200)
            : options.body,
        );
      }

      const response = await fetch(url, {
        ...options,
        headers,
      });

      // Verificar se a resposta tem conteúdo antes de fazer parse
      const contentType = response.headers.get("content-type");
      let data: Record<string, unknown> = {};
      let responseText = "";

      // Ler o texto da resposta primeiro
      try {
        responseText = await response.text();
      } catch (textError) {
        console.error("❌ Erro ao ler resposta:", textError);
        responseText = "";
      }

      if (contentType && contentType.includes("application/json")) {
        if (responseText) {
          try {
            data = JSON.parse(responseText);
          } catch (parseError) {
            console.error("❌ Erro ao fazer parse do JSON:", parseError);
            console.error("📄 Texto recebido:", responseText.substring(0, 500));
            data = {
              message: "Resposta inválida do servidor",
              error: "JSON_PARSE_ERROR",
            };
          }
        } else {
          data = {
            message: "Resposta vazia do servidor",
            error: "EMPTY_RESPONSE",
          };
        }
      } else {
        // Se não for JSON, usar o texto como mensagem
        data = {
          message:
            responseText || `Erro ${response.status}: ${response.statusText}`,
          error: "NON_JSON_RESPONSE",
        };
      }

      // Log detalhado para debug
      if (!response.ok) {
        console.error("📋 Resposta completa da API:", {
          status: response.status,
          statusText: response.statusText,
          contentType,
          data,
          responseText: responseText.substring(0, 500),
        });
      }

      if (!response.ok) {
        // Se for 404 e estiver usando backend externo, tentar usar rotas locais como fallback
        if (
          response.status === 404 &&
          !this.useLocalApi &&
          !this.fallbackToLocal
        ) {
          console.warn(
            `⚠️ Endpoint não encontrado no backend externo. Tentando usar rotas Next.js locais...`,
          );
          this.fallbackToLocal = true;

          // Tentar novamente com rota local
          const localUrl = `/api${cleanEndpoint}`;
          console.log(`🔄 Tentando rota local: ${localUrl}`);

          try {
            const localResponse = await fetch(localUrl, {
              ...options,
              headers: {
                "Content-Type": "application/json",
                ...options.headers,
              },
            });

            if (localResponse.ok) {
              const localContentType =
                localResponse.headers.get("content-type");
              let localData: Record<string, unknown> = {};

              if (
                localContentType &&
                localContentType.includes("application/json")
              ) {
                const localText = await localResponse.text();
                if (localText) {
                  try {
                    localData = JSON.parse(localText);
                    console.log(
                      "✅ Booking API Success (fallback local):",
                      localData,
                    );
                    return localData as unknown as ApiResponse<T>;
                  } catch (parseError) {
                    console.error(
                      "❌ Erro ao fazer parse do JSON (fallback):",
                      parseError,
                    );
                  }
                }
              }
            }
          } catch (fallbackError) {
            console.error(
              "❌ Erro no fallback para rota local:",
              fallbackError,
            );
          }
        }

        // Só logar erros que não são 404 (404 é esperado quando não há backend externo)
        // Mas ainda tentar fallback para rotas locais
        if (
          response.status === 404 &&
          !this.useLocalApi &&
          !this.fallbackToLocal
        ) {
          // Tentar fallback silenciosamente
        } else if (response.status !== 404) {
          console.error(`❌ Booking API Error (${response.status}):`, data);
          console.error(`📍 URL que falhou: ${url}`);
          console.error(
            `📍 Response status: ${response.status} ${response.statusText}`,
          );
        }

        // Extrair mensagem de erro mais detalhada
        let errorMessage = `Erro ${response.status}: ${response.statusText}`;

        // Se data estiver vazio, tentar usar responseText
        if (Object.keys(data).length === 0 && responseText) {
          try {
            const parsedText = JSON.parse(responseText);
            if (parsedText.message) {
              errorMessage = parsedText.message;
            } else if (parsedText.error) {
              if (typeof parsedText.error === "string") {
                errorMessage = parsedText.error;
              } else if (parsedText.error.message) {
                errorMessage = parsedText.error.message;
              } else if (parsedText.error.details) {
                errorMessage = String(parsedText.error.details);
              }
            }
            data = parsedText;
          } catch {
            // Se não for JSON, usar o texto como mensagem
            errorMessage = responseText.substring(0, 200);
          }
        } else if (data.message) {
          errorMessage = data.message as string;
        } else if (data.error) {
          if (typeof data.error === "string") {
            errorMessage = data.error;
          } else if (typeof data.error === "object" && data.error !== null) {
            if ("message" in data.error && data.error.message) {
              errorMessage = String(data.error.message);
            } else if ("details" in data.error) {
              const errorDetails = data.error.details;
              if (Array.isArray(errorDetails)) {
                // Se for array de erros de validação
                const validationErrors = errorDetails
                  .map((err: { message?: string; field?: string }) => {
                    if (err.message)
                      return `${err.field || ""}: ${err.message}`;
                    return JSON.stringify(err);
                  })
                  .join("\n");
                errorMessage = `Erros de validação:\n${validationErrors}`;
              } else {
                errorMessage = String(errorDetails);
              }
            }
          }
        }

        return {
          success: false,
          error: errorMessage,
          message: errorMessage,
        };
      }

      console.log("✅ Booking API Success:", data);
      return data as unknown as ApiResponse<T>;
    } catch (error) {
      console.error("❌ Booking API Request Failed:", error);
      console.error(`📍 Base URL: ${this.baseURL || "rotas Next.js locais"}`);

      if (error instanceof TypeError && error.message.includes("fetch")) {
        return {
          success: false,
          error: "Erro de conexão",
          message:
            "Não foi possível conectar ao servidor. Verifique sua conexão e se a URL da API está configurada corretamente.",
        } as ApiResponse<T>;
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : "Erro desconhecido",
        message:
          "Erro ao conectar com o servidor. Verifique se a URL da API está configurada corretamente.",
      } as ApiResponse<T>;
    }
  }

  /**
   * Lista advogados disponíveis para agendamento
   * GET /api/lawyers
   */
  async getLawyers(params?: {
    id?: number;
    active?: boolean;
  }): Promise<ApiResponse<Lawyer[]>> {
    const queryParams = new URLSearchParams();
    if (params?.id) queryParams.append("id", params.id.toString());
    if (params?.active !== undefined)
      queryParams.append("active", params.active.toString());

    const query = queryParams.toString();
    return this.request<Lawyer[]>(`/lawyers${query ? `?${query}` : ""}`);
  }

  /**
   * Verifica disponibilidade de horários para uma data
   * GET /api/website/availability
   */
  async getAvailability(params: {
    date: string; // YYYY-MM-DD
    lawyer_id?: number;
    userId?: number;
    duration?: number;
  }): Promise<ApiResponse<AvailabilityResponse>> {
    const queryParams = new URLSearchParams();
    queryParams.append("date", params.date);
    if (params.lawyer_id)
      queryParams.append("lawyer_id", params.lawyer_id.toString());
    if (params.userId) queryParams.append("userId", params.userId.toString());
    if (params.duration)
      queryParams.append("duration", params.duration.toString());

    return this.request<AvailabilityResponse>(
      `/website/availability?${queryParams.toString()}`,
    );
  }

  /**
   * Cria um novo agendamento
   * POST /api/website/booking
   */
  async createBooking(
    booking: BookingRequest | Record<string, unknown>,
  ): Promise<ApiResponse<BookingResponse>> {
    return this.request<BookingResponse>("/website/booking", {
      method: "POST",
      body: JSON.stringify(booking),
    });
  }
}

// Exportar instância única
export const bookingService = new BookingService();

// Exportar classe para testes
export default BookingService;

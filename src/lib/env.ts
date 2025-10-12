// Configurações de ambiente para o frontend

export const env = {
  // API
  API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001',

  // ERP System
  ERP_URL: process.env.NEXT_PUBLIC_ERP_URL || 'http://localhost:3002',

  // App
  APP_NAME: 'ERP Jurídico',
  APP_VERSION: '1.0.0',

  // Environment
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_DEVELOPMENT: process.env.NODE_ENV === 'development',
  IS_PRODUCTION: process.env.NODE_ENV === 'production',

  // Features
  ENABLE_DEBUG: process.env.NEXT_PUBLIC_ENABLE_DEBUG === 'true',
  ENABLE_ANALYTICS: process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === 'true',
} as const;

// Validação das variáveis obrigatórias
const requiredEnvVars = ['NEXT_PUBLIC_API_URL'] as const;

if (env.IS_PRODUCTION) {
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`Missing required environment variable: ${envVar}`);
    }
  }
}

export default env;

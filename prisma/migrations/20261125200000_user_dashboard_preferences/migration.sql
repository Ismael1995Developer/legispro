-- Preferência individual da aba Dashboard (módulos visíveis e modo inicial).
ALTER TABLE "User" ADD COLUMN "dashboardPreferences" JSONB;

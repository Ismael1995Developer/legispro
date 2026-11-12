-- Feature-025.4: índices sem escritório substituídos pelos de (tenantId, ...).
DROP INDEX IF EXISTS "ProcessValue_processId_status_idx";
DROP INDEX IF EXISTS "PublicationSuggestion_status_idx";

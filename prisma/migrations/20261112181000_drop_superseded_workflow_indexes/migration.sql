-- Feature-025.3: índice sem escritório substituído por (tenantId, status).
DROP INDEX IF EXISTS "JudicialEvent_status_idx";

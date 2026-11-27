-- SEC-011 (docs/reliability/SECURITY.md) — quantos refresh tokens do Google
-- ainda estão em TEXTO PURO na tabela "Setting" (legado anterior à cifra
-- `enc:v1:`; `decryptSecret` ainda aceita esse formato). SOMENTE LEITURA:
-- mostra só o escritório e o formato, nunca o valor.
--
-- Uso (na VPS):
--   docker exec -i legispro_postgres psql -U legispro -d legispro \
--     -v ON_ERROR_STOP=1 < verificar-tokens-google-texto-puro.sql

BEGIN TRANSACTION READ ONLY;

SELECT s."tenantId",
       CASE WHEN s.value LIKE 'enc:v1:%' THEN 'cifrado (enc:v1)'
            WHEN s.value = '' THEN 'vazio'
            ELSE 'TEXTO PURO' END AS formato,
       s."updatedAt"
FROM "Setting" s
WHERE s.key = 'google_refresh_token'
ORDER BY formato DESC, s."tenantId";

ROLLBACK;

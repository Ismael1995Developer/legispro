-- BUG-007 / BUG-001 (docs/reliability/BUGS.md) — duplicatas JÁ gravadas,
-- antes das correções. Pré-requisito de qualquer UNIQUE novo: uma migration
-- com UNIQUE falha no deploy se houver duplicata, e o entrypoint do app
-- (`migrate deploy && node server.js`) ficaria reiniciando.
-- SOMENTE LEITURA; mostra só ids e contagens.
--
--   docker exec -i legispro_postgres psql -U legispro -d legispro \
--     -v ON_ERROR_STOP=1 < detectar-duplicatas.sql

BEGIN TRANSACTION READ ONLY;

-- 1) Mais de um cliente convertido do mesmo lead (BUG-007).
SELECT 'cliente_por_lead' AS tipo, c."tenantId", c."convertedFromLeadId" AS origem_id,
       count(*) AS qtd, array_agg(c.id ORDER BY c.id) AS clientes
FROM "Client" c
WHERE c."convertedFromLeadId" IS NOT NULL
GROUP BY c."tenantId", c."convertedFromLeadId"
HAVING count(*) > 1;

-- 2) Contratos possivelmente duplicados por duplo clique (BUG-001, antes da
--    requestKey): mesmo escritório, cliente, área e data de assinatura,
--    criados com menos de 1 minuto de diferença.
SELECT 'contrato_suspeito' AS tipo, a."tenantId", a."clientId" AS origem_id,
       a.id AS contrato_a, b.id AS contrato_b,
       EXTRACT(EPOCH FROM (b."createdAt" - a."createdAt"))::int AS segundos
FROM "Contract" a
JOIN "Contract" b
  ON b."tenantId" IS NOT DISTINCT FROM a."tenantId"
 AND b."clientId" = a."clientId"
 AND b.area = a.area
 AND b."signedAt" = a."signedAt"
 AND b.id > a.id
 AND b."createdAt" - a."createdAt" < interval '1 minute';

ROLLBACK;

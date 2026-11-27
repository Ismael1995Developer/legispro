-- SEC-003 / SEC-022 / SEC-013 (docs/reliability/SECURITY.md)
--
-- Detecta vínculos com usuário ou departamento de OUTRO escritório gravados
-- ANTES da correção (a validação nova impede vínculos novos, mas não apaga os
-- antigos). SOMENTE LEITURA: a transação é READ ONLY, nada é alterado.
--
-- Mostra só ids e o escritório; nunca nome, e-mail ou outro dado pessoal.
-- A limpeza, se houver resultado, é uma decisão à parte (ver RUNBOOK.md).
--
-- Uso (na VPS, sem copiar o resultado para fora dela):
--   docker exec -i legispro_postgres psql -U legispro -d legispro \
--     -v ON_ERROR_STOP=1 < detectar-vinculos-cross-tenant.sql

BEGIN TRANSACTION READ ONLY;

-- 1) Participantes de evento sem vínculo ativo com o escritório do evento.
SELECT 'agenda_participante' AS tipo, e."tenantId", e.id AS registro_id,
       p."B" AS usuario_id
FROM "AgendaEvent" e
JOIN "_AgendaEventParticipants" p ON p."A" = e.id
WHERE NOT EXISTS (
  SELECT 1 FROM "TenantMembership" m
  WHERE m."userId" = p."B" AND m."tenantId" = e."tenantId" AND m.active
);

-- 2) Responsável de evento sem vínculo ativo com o escritório do evento.
SELECT 'agenda_responsavel' AS tipo, e."tenantId", e.id AS registro_id,
       e."responsibleId" AS usuario_id
FROM "AgendaEvent" e
WHERE e."responsibleId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "TenantMembership" m
    WHERE m."userId" = e."responsibleId" AND m."tenantId" = e."tenantId"
      AND m.active
  );

-- 3) Responsável de acordo sem vínculo ativo com o escritório do acordo.
SELECT 'acordo_responsavel' AS tipo, a."tenantId", a.id AS registro_id,
       a."responsibleId" AS usuario_id
FROM "Agreement" a
WHERE a."responsibleId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "TenantMembership" m
    WHERE m."userId" = a."responsibleId" AND m."tenantId" = a."tenantId"
      AND m.active
  );

-- 4) Gestor que não compartilha nenhum escritório com o usuário gerido.
SELECT 'usuario_gestor' AS tipo, mu."tenantId", u.id AS registro_id,
       u."managerId" AS usuario_id
FROM "User" u
JOIN "TenantMembership" mu ON mu."userId" = u.id
WHERE u."managerId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "TenantMembership" mm
    WHERE mm."userId" = u."managerId" AND mm."tenantId" = mu."tenantId"
  );

-- 5) Departamento (principal ou adicional) de outro escritório.
SELECT 'usuario_departamento' AS tipo, mu."tenantId", u.id AS registro_id,
       d.id AS departamento_id, d."tenantId" AS tenant_do_departamento
FROM "User" u
JOIN "TenantMembership" mu ON mu."userId" = u.id
JOIN "Department" d
  ON d.id = u."primaryDepartmentId"
  OR d.id IN (SELECT ud."departmentId" FROM "UserDepartment" ud
              WHERE ud."userId" = u.id)
WHERE d."tenantId" IS DISTINCT FROM mu."tenantId";

ROLLBACK;

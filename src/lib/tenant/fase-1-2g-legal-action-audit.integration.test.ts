/**
 * Fase 1.2G — fechamento residual da auditoria multi-tenant: revalida as
 * relações de LegalAction (`documentIds`, `responsibleId`) contra o banco
 * paralelo real. `GeneratedDocument` é tenant-HERDADO (não tem coluna
 * própria de tenantId — ver document-repository.ts), então a validação
 * precisa passar pela relação `client: { tenantId }`, nunca assumir que
 * clientId/processId/UI já tornam o documento seguro.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/fase-1-2g-legal-action-audit.integration.test.ts
 */
import { createTestStage } from "@/lib/test-support/stages";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { PrismaClient } from "@prisma/client";
import {
  createLegalAction,
  updateLegalAction,
  getLegalAction,
  LegalActionError,
} from "@/lib/acoes/repository";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = isSafeTestDatabase(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.2G — LegalAction.documents/responsible cross-tenant (banco paralelo)",
  () => {
    const prisma = new PrismaClient();

    const T_A = "aud2-tenant-a";
    const T_B = "aud2-tenant-b";

    let clientA: { id: number };
    let clientB: { id: number };
    let stageA: { id: number };
    let userA: { id: number };
    let userB: { id: number };
    let multiAB: { id: number };
    let docA: { id: number };
    let docB: { id: number };

    const baseInput = (overrides: Record<string, unknown> = {}) => ({
      title: "Ação 1.2G",
      actionType: "Cobrança",
      clientId: clientA.id,
      processId: undefined,
      responsibleId: undefined,
      stageId: stageA.id,
      priority: "normal" as const,
      contractSignedAt: undefined,
      dueDate: undefined,
      description: undefined,
      notes: undefined,
      checklist: [],
      documentIds: [] as number[],
      ...overrides,
    });

    beforeAll(async () => {
      if (!isSafeTestDatabase(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      for (const [id, name] of [
        [T_A, "Tenant A (1.2G)"],
        [T_B, "Tenant B (1.2G)"],
      ] as const) {
        await prisma.tenant.upsert({
          where: { id },
          update: {},
          create: { id, slug: id, name },
        });
      }

      clientA = await prisma.client.create({
        data: { type: "PF", name: "Cliente A (1.2G)", tenantId: T_A },
      });
      clientB = await prisma.client.create({
        data: { type: "PF", name: "Cliente B (1.2G)", tenantId: T_B },
      });

      stageA = await createTestStage(prisma, {
        tenantId: T_A,
        key: "NOVA_1_2G",
        name: "Nova (1.2G)",
      });

      userA = await prisma.user.create({
        data: {
          name: "User A (1.2G)",
          email: `user-a-1-2g-${Date.now()}@teste-audit.local`,
          passwordHash: "x",
          status: "ACTIVE",
        },
      });
      userB = await prisma.user.create({
        data: {
          name: "User B (1.2G)",
          email: `user-b-1-2g-${Date.now()}@teste-audit.local`,
          passwordHash: "x",
          status: "ACTIVE",
        },
      });
      multiAB = await prisma.user.create({
        data: {
          name: "MultiUser AB (1.2G)",
          email: `multi-ab-1-2g-${Date.now()}@teste-audit.local`,
          passwordHash: "x",
          status: "ACTIVE",
        },
      });

      await prisma.tenantMembership.create({
        data: { tenantId: T_A, userId: userA.id, role: "member" },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: T_B, userId: userB.id, role: "member" },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: T_A, userId: multiAB.id, role: "member" },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: T_B, userId: multiAB.id, role: "member" },
      });

      docA = await prisma.generatedDocument.create({
        data: {
          title: "Doc A (1.2G)",
          type: "peticao",
          content: "conteúdo do documento A",
          clientId: clientA.id,
        },
      });
      docB = await prisma.generatedDocument.create({
        data: {
          title: "Doc B (1.2G)",
          type: "peticao",
          content: "conteúdo do documento B",
          clientId: clientB.id,
        },
      });
    });

    afterAll(async () => {
      await prisma.legalAction.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.generatedDocument.deleteMany({
        where: { id: { in: [docA.id, docB.id] } },
      });
      await prisma.legalActionStage.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.tenantMembership.deleteMany({
        where: { userId: { in: [userA.id, userB.id, multiAB.id] } },
      });
      await prisma.client.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.user
        .deleteMany({
          where: { id: { in: [userA.id, userB.id, multiAB.id] } },
        })
        .catch(() => {});
      await prisma.tenant
        .deleteMany({ where: { id: { in: [T_A, T_B] } } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    describe("Achado 1 — documentIds cross-tenant", () => {
      it("create com Document A → PASS (relação válida continua funcionando)", async () => {
        const action = await createLegalAction(
          baseInput({ documentIds: [docA.id] }),
          T_A,
          userA.id,
        );
        expect(action.documents.map((d) => d.id)).toEqual([docA.id]);
      });

      it("create com Document B (de outro tenant) → BLOCK", async () => {
        await expect(
          createLegalAction(
            baseInput({ documentIds: [docB.id] }),
            T_A,
            userA.id,
          ),
        ).rejects.toBeInstanceOf(LegalActionError);
      });

      it("create com lista mista [Document A, Document B] → BLOCK COMPLETO (não aceita parcialmente)", async () => {
        const before = await prisma.legalAction.count({
          where: { tenantId: T_A },
        });
        await expect(
          createLegalAction(
            baseInput({ documentIds: [docA.id, docB.id] }),
            T_A,
            userA.id,
          ),
        ).rejects.toBeInstanceOf(LegalActionError);
        const after = await prisma.legalAction.count({
          where: { tenantId: T_A },
        });
        expect(after).toBe(before);
      });

      it("update: Action A com Document A, PATCH documentIds:[Document B] → BLOCK, Document A permanece intacto (atômico)", async () => {
        const action = await createLegalAction(
          baseInput({ documentIds: [docA.id] }),
          T_A,
          userA.id,
        );
        await expect(
          updateLegalAction(
            action.id,
            { documentIds: [docB.id] },
            T_A,
            userA.id,
          ),
        ).rejects.toBeInstanceOf(LegalActionError);

        const stillIntact = await getLegalAction(action.id, T_A);
        expect(stillIntact?.documents.map((d) => d.id)).toEqual([docA.id]);
      });
    });

    describe("Achado 2 — responsibleId cross-tenant", () => {
      it("User A como responsável de Action A → PASS", async () => {
        const action = await createLegalAction(
          baseInput({ responsibleId: userA.id }),
          T_A,
          userA.id,
        );
        expect(action.responsibleId).toBe(userA.id);
      });

      it("User B (sem membership em A) como responsável de Action A → BLOCK", async () => {
        await expect(
          createLegalAction(
            baseInput({ responsibleId: userB.id }),
            T_A,
            userA.id,
          ),
        ).rejects.toBeInstanceOf(LegalActionError);
      });

      it("MultiUser AB com membership ativa em A → PASS como responsável de Action A", async () => {
        const action = await createLegalAction(
          baseInput({ responsibleId: multiAB.id }),
          T_A,
          userA.id,
        );
        expect(action.responsibleId).toBe(multiAB.id);
      });

      it("membership revogada (active:false) → BLOCK mesmo com o User existindo no tenant", async () => {
        const membership = await prisma.tenantMembership.findFirstOrThrow({
          where: { tenantId: T_A, userId: userA.id },
        });
        await prisma.tenantMembership.update({
          where: { id: membership.id },
          data: { active: false },
        });
        try {
          await expect(
            createLegalAction(
              baseInput({ responsibleId: userA.id }),
              T_A,
              multiAB.id,
            ),
          ).rejects.toBeInstanceOf(LegalActionError);
        } finally {
          await prisma.tenantMembership.update({
            where: { id: membership.id },
            data: { active: true },
          });
        }
      });

      it("update: trocar responsável para User B → BLOCK", async () => {
        const action = await createLegalAction(
          baseInput({ responsibleId: userA.id }),
          T_A,
          userA.id,
        );
        await expect(
          updateLegalAction(
            action.id,
            { responsibleId: userB.id },
            T_A,
            userA.id,
          ),
        ).rejects.toBeInstanceOf(LegalActionError);
      });
    });

    describe("Achado 3 — leitura não vaza relação cross-tenant inconsistente já gravada", () => {
      it("relação Action A ↔ Document B criada diretamente no banco (dado legado) não aparece em getLegalAction", async () => {
        const action = await createLegalAction(
          baseInput({ documentIds: [docA.id] }),
          T_A,
          userA.id,
        );
        // Simula dado legado/inconsistente: conecta Document B direto via
        // Prisma, ignorando toda a validação de `assertRelations` — o app
        // nunca faria isso, mas um dado assim pode existir por importação
        // manual, migração antiga, ou bug já corrigido. A leitura precisa
        // se proteger sozinha, sem depender de o write ter sido validado.
        await prisma.legalAction.update({
          where: { id: action.id },
          data: { documents: { connect: { id: docB.id } } },
        });

        const read = await getLegalAction(action.id, T_A);
        const ids = read?.documents.map((d) => d.id) ?? [];
        expect(ids).toContain(docA.id);
        expect(ids).not.toContain(docB.id);
      });
    });

    describe("Achado 4 — outras relações continuam corretas (sanity, sem reabrir a auditoria)", () => {
      it("create/update com clientId, processId, stageId, responsibleId e documentIds todos válidos → PASS", async () => {
        const action = await createLegalAction(
          baseInput({ responsibleId: userA.id, documentIds: [docA.id] }),
          T_A,
          userA.id,
        );
        expect(action.clientId).toBe(clientA.id);
        expect(action.responsibleId).toBe(userA.id);
        expect(action.documents.map((d) => d.id)).toEqual([docA.id]);

        const updated = await updateLegalAction(
          action.id,
          { title: "Ação 1.2G (atualizada)" },
          T_A,
          userA.id,
        );
        expect(updated.title).toBe("Ação 1.2G (atualizada)");
      });

      it("createdById/changedById gravados vêm do parâmetro actorId (sessão) — LegalActionCreateInput/UpdateInput (validation.ts) não têm esses campos, então não há como o body sobrescrevê-los", async () => {
        const action = await createLegalAction(baseInput(), T_A, userA.id);
        const row = await prisma.legalAction.findUniqueOrThrow({
          where: { id: action.id },
        });
        expect(row.createdById).toBe(userA.id);

        const history = await prisma.legalActionStageHistory.findFirstOrThrow({
          where: { actionId: action.id },
        });
        expect(history.changedById).toBe(userA.id);
      });
    });
  },
);

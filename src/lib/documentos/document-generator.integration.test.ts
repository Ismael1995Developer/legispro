/**
 * Gerador de documentos contra o banco de TESTE (descartável): identidade
 * visual por escritório, cota de armazenamento com o logotipo, emissão
 * bloqueada por campo obrigatório, snapshot do layout e escopo do cliente.
 * Dados 100% fictícios.
 *
 *   DATABASE_URL=postgresql://…@localhost:<porta>/<nome>_test \
 *     npx vitest run src/lib/documentos/document-generator.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { makePng } from "@/lib/test-support/images";
import { QuotaError, usedStorageBytes } from "@/lib/modules/quotas";
import {
  readDocumentIdentity,
  removeOfficeLogo,
  saveDocumentBranding,
  saveOfficeIdentity,
  saveOfficeLogo,
} from "./branding-repository";
import { generateDocument } from "./document-repository";
import { LOGO_SETTING_KEY } from "./logo-image";
import { readLayoutSnapshot } from "./snapshot";
import { normalizeBranding } from "./branding";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "Gerador de documentos — banco de teste",
  () => {
    const prisma = new PrismaClient();
    const suffix = `docgen-${Date.now()}`;
    const T_A = `test-a-${suffix}`;
    const T_B = `test-b-${suffix}`;
    const T_FULL = `test-full-${suffix}`;
    const ALL_TENANTS = [T_A, T_B, T_FULL];
    let actor: { id: number };
    let clientA: { id: number };
    let clientB: { id: number };
    let templateA: { id: number };

    const plan = (storageGb: number) => ({
      modules: ["essencial"],
      limits: { storageGb },
    });
    const allScope = (userId: number) => ({
      scope: "ALL" as const,
      scopeCtx: { userId, departmentPeerIds: [userId] },
    });

    beforeAll(async () => {
      for (const [id, gb] of [
        [T_A, 1],
        [T_B, 1],
        [T_FULL, 0],
      ] as const) {
        await prisma.tenant.create({
          data: {
            id,
            slug: id,
            name: `Escritório ${id}`,
            entitlements: plan(gb),
          },
        });
      }
      actor = await prisma.user.create({
        data: {
          name: "Pessoa Teste",
          email: `actor-${suffix}@example.test`,
          passwordHash: "x",
          role: "ADMIN",
        },
        select: { id: true },
      });
      clientA = await prisma.client.create({
        data: {
          tenantId: T_A,
          type: "PF",
          name: "Cliente Fictício A",
          cpf: "52998224725",
        },
      });
      clientB = await prisma.client.create({
        data: { tenantId: T_B, type: "PF", name: "Cliente Fictício B" },
      });
      templateA = await prisma.documentTemplate.create({
        data: {
          tenantId: T_A,
          name: "Declaração de teste",
          type: "declaracao",
          content:
            "DECLARAÇÃO\n\nEu, {{nome_cliente}}, CPF {{cpf}}, declaro {{objeto_servico}}.\n\n{{nome_advogado}} — {{oab}}",
          variables: [
            "nome_cliente",
            "cpf",
            "objeto_servico",
            "nome_advogado",
            "oab",
          ],
        },
      });
    });

    afterAll(async () => {
      const tenantId = { in: ALL_TENANTS };
      await prisma.generatedDocument.deleteMany({
        where: { client: { tenantId } },
      });
      await prisma.documentTemplate.deleteMany({ where: { tenantId } });
      await prisma.client.deleteMany({ where: { tenantId } });
      await prisma.setting.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { actorId: actor.id } });
      await prisma.department.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.user.deleteMany({ where: { id: actor.id } });
      await prisma.$disconnect();
    });

    it("logotipo fica só no escritório que enviou e entra na cota dele", async () => {
      const beforeA = await usedStorageBytes(T_A);
      const beforeB = await usedStorageBytes(T_B);
      const png = makePng(600, 200);
      const view = await saveOfficeLogo(T_A, actor.id, new Uint8Array(png));
      expect(view.logo).toMatchObject({ width: 600, height: 200 });

      expect((await readDocumentIdentity(T_B)).logo).toBeNull();
      expect(await usedStorageBytes(T_B)).toBe(beforeB);
      // base64 + metadados: no mínimo o tamanho do arquivo.
      expect((await usedStorageBytes(T_A)) - beforeA).toBeGreaterThan(
        png.length,
      );

      const audit = await prisma.auditLog.findFirst({
        where: { tenantId: T_A, action: "OFFICE_LOGO_UPDATE" },
      });
      expect(audit).not.toBeNull();
      // A auditoria registra metadados, nunca a imagem.
      expect(JSON.stringify(audit?.changes ?? {})).not.toMatch(/base64|iVBOR/);
    });

    it("escritório sem espaço: logotipo recusado e nada gravado", async () => {
      await expect(
        saveOfficeLogo(T_FULL, actor.id, new Uint8Array(makePng(300, 300))),
      ).rejects.toBeInstanceOf(QuotaError);
      expect(
        await prisma.setting.count({
          where: { tenantId: T_FULL, key: LOGO_SETTING_KEY },
        }),
      ).toBe(0);
    });

    it("emissão recusa (422) quando falta obrigatório e diz quais", async () => {
      const err = await generateDocument(
        { templateId: templateA.id, clientId: clientA.id },
        {
          tenantId: T_A,
          userId: actor.id,
          clients: allScope(actor.id),
          processes: null,
        },
      ).catch((e) => e);
      expect(err.status).toBe(422);
      expect(err.payload.missingRequired).toEqual(
        expect.arrayContaining(["objeto_servico", "nome_advogado", "oab"]),
      );
      expect(err.payload.missingRequired).not.toContain("cpf");
      expect(
        await prisma.generatedDocument.count({
          where: { clientId: clientA.id },
        }),
      ).toBe(0);
    });

    it("com dados do escritório + campo completado: emite com snapshot do layout", async () => {
      await saveOfficeIdentity(T_A, actor.id, {
        name: "Escritório Exemplo Advocacia",
        lawyerName: "Dra. Exemplo",
        oab: "OAB/SP 111.111",
        city: "Campinas",
        state: "SP",
      });
      // A tela envia o objeto inteiro (o schema não aceita parcial).
      await saveDocumentBranding(
        T_A,
        actor.id,
        normalizeBranding({ logoAlign: "right" }),
      );

      const doc = await generateDocument(
        {
          templateId: templateA.id,
          clientId: clientA.id,
          values: { objeto_servico: "a prestação de serviço fictício" },
          branding: (await readDocumentIdentity(T_A)).branding,
        },
        {
          tenantId: T_A,
          userId: actor.id,
          clients: allScope(actor.id),
          processes: null,
        },
      );
      expect(doc.content).not.toMatch(/\{\{/);
      expect(doc.content).toContain("529.982.247-25");
      expect(doc.content).toContain("Dra. Exemplo — OAB/SP 111.111");

      const row = await prisma.generatedDocument.findUniqueOrThrow({
        where: { id: doc.id },
      });
      const snap = readLayoutSnapshot(row.data);
      expect(snap?.branding.logoAlign).toBe("right");
      expect(snap?.identity.name).toBe("Escritório Exemplo Advocacia");
      // O logotipo não é copiado para cada documento.
      expect(JSON.stringify(row.data)).not.toMatch(/base64|iVBOR/);
    });

    it("cliente de outro escritório: 404 (nunca vaza que existe)", async () => {
      const err = await generateDocument(
        { templateId: templateA.id, clientId: clientB.id, values: {} },
        {
          tenantId: T_A,
          userId: actor.id,
          clients: allScope(actor.id),
          processes: null,
        },
      ).catch((e) => e);
      expect(err.status).toBe(404);
    });

    it("cliente fora do escopo da pessoa: 403", async () => {
      await prisma.client.update({
        where: { id: clientA.id },
        data: { responsibleLawyerId: actor.id },
      });
      const err = await generateDocument(
        {
          templateId: templateA.id,
          clientId: clientA.id,
          values: { objeto_servico: "x" },
        },
        {
          tenantId: T_A,
          userId: actor.id + 1,
          clients: {
            scope: "ASSIGNED",
            scopeCtx: { userId: actor.id + 1, departmentPeerIds: [] },
          },
          processes: null,
        },
      ).catch((e) => e);
      expect(err.status).toBe(403);
    });

    it("remover o logotipo devolve o documento limpo e libera a cota", async () => {
      const before = await usedStorageBytes(T_A);
      const view = await removeOfficeLogo(T_A, actor.id);
      expect(view.logo).toBeNull();
      expect(await usedStorageBytes(T_A)).toBeLessThan(before);
    });
  },
);

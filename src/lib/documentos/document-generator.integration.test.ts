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
import { generateDocument, getGeneratedDoc } from "./document-repository";
import { LOGO_SETTING_KEY } from "./logo-image";
import { readLayoutSnapshot } from "./snapshot";
import { listLawyerOptions } from "./variable-sources";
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
    const extraUsers: number[] = [];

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
      await prisma.monitoredOab.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.user.deleteMany({
        where: { id: { in: [actor.id, ...extraUsers] } },
      });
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

    describe("escritório com vários profissionais", () => {
      const lawyer = (name: string, n: string) =>
        prisma.user.create({
          data: {
            name,
            email: `oab-${n}-${suffix}@example.test`,
            passwordHash: "x",
            oabState: "SP",
            oabNumber: n,
          },
          select: { id: true },
        });
      const member = (tenantId: string, userId: number, active = true) =>
        prisma.tenantMembership.create({ data: { tenantId, userId, active } });
      const emit = (lawyerKey: string) =>
        generateDocument(
          {
            templateId: templateA.id,
            clientId: clientA.id,
            lawyerKey,
            values: { objeto_servico: "a prestação de serviço fictício" },
          },
          {
            tenantId: T_A,
            userId: actor.id,
            clients: allScope(actor.id),
            processes: null,
          },
        );

      let first: { id: number };
      let second: { id: number };
      let otherOffice: { id: number };
      let inactive: { id: number };
      let registered: { id: number };
      let unnamed: { id: number };
      let registeredOtherOffice: { id: number };
      let registeredInactive: { id: number };

      beforeAll(async () => {
        first = await lawyer("Dra. Primeira Exemplo", "222222");
        second = await lawyer("Dr. Segundo Exemplo", "333333");
        otherOffice = await lawyer("Dra. Outro Escritório", "444444");
        inactive = await lawyer("Dr. Inativo Exemplo", "555555");
        extraUsers.push(first.id, second.id, otherOffice.id, inactive.id);
        await member(T_A, first.id);
        await member(T_A, second.id);
        await member(T_B, otherOffice.id);
        await member(T_A, inactive.id, false);
        // OABs cadastradas em Configurações → OABs e publicações.
        const oab = (
          tenantId: string,
          number: string,
          label: string | null,
          userId: number | null = null,
        ) =>
          prisma.monitoredOab.create({
            data: {
              tenantId,
              uf: "SP",
              number,
              label,
              userId,
              source: "MANUAL",
            },
            select: { id: true },
          });
        registered = await oab(T_A, "666666", "Dra. Cadastrada Exemplo");
        unnamed = await oab(T_A, "777777", null);
        registeredOtherOffice = await oab(T_B, "888888", "Dr. Alheio Exemplo");
        registeredInactive = await oab(T_A, "999999", null, inactive.id);
      });

      it("lista quem pode assinar: membros com OAB e OABs cadastradas com nome", async () => {
        const options = await listLawyerOptions(T_A);
        const byOab = new Map(options.map((o) => [o.oab, o]));
        expect(byOab.get("OAB/SP 222.222")?.name).toBe("Dra. Primeira Exemplo");
        expect(byOab.get("OAB/SP 333.333")?.name).toBe("Dr. Segundo Exemplo");
        expect(byOab.get("OAB/SP 666.666")).toMatchObject({
          key: `oab:${registered.id}`,
          name: "Dra. Cadastrada Exemplo",
          userId: null,
        });
        // Sem nome, de outro escritório ou de membro inativo: fora.
        for (const n of [
          "777.777",
          "888.888",
          "999.999",
          "555.555",
          "444.444",
        ]) {
          expect(byOab.has(`OAB/SP ${n}`), n).toBe(false);
        }
      });

      it("emite com o(a) escolhido(a): nome e OAB do mesmo cadastro, também no timbrado", async () => {
        const doc = await emit(`usuario:${second.id}`);
        expect(doc.content).toContain("Dr. Segundo Exemplo — OAB/SP 333.333");
        expect(doc.content).not.toContain("Dra. Primeira Exemplo");
        expect(doc.layout?.identity.lawyerName).toBe("Dr. Segundo Exemplo");
        expect(doc.layout?.identity.oab).toBe("OAB/SP 333.333");

        const other = await emit(`usuario:${first.id}`);
        expect(other.content).toContain(
          "Dra. Primeira Exemplo — OAB/SP 222.222",
        );

        const fromRegistry = await emit(`oab:${registered.id}`);
        expect(fromRegistry.content).toContain(
          "Dra. Cadastrada Exemplo — OAB/SP 666.666",
        );
        expect(fromRegistry.layout?.identity.oab).toBe("OAB/SP 666.666");
      });

      it("advogado(a) de outro escritório ou inativo(a): 400 e nada é gravado", async () => {
        const before = await prisma.generatedDocument.count({
          where: { clientId: clientA.id },
        });
        for (const key of [
          `usuario:${otherOffice.id}`,
          `usuario:${inactive.id}`,
          `oab:${unnamed.id}`,
          `oab:${registeredOtherOffice.id}`,
          `oab:${registeredInactive.id}`,
        ]) {
          const err = await emit(key).catch((e) => e);
          expect(err.status, key).toBe(400);
        }
        expect(
          await prisma.generatedDocument.count({
            where: { clientId: clientA.id },
          }),
        ).toBe(before);
      });
    });

    it("documento histórico (sem snapshot) não é alterado por mudança de identidade", async () => {
      const legacyContent =
        "DECLARAÇÃO\n\nTexto emitido antes do gerador novo — Cliente Fictício A.";
      const legacyData = { nome_cliente: "Cliente Fictício A" };
      const legacy = await prisma.generatedDocument.create({
        data: {
          title: "Documento antigo",
          type: "declaracao",
          content: legacyContent,
          data: legacyData,
          clientId: clientA.id,
        },
      });

      await saveOfficeIdentity(T_A, actor.id, {
        name: "Escritório Renomeado",
        lawyerName: "Dra. Exemplo",
        oab: "OAB/SP 111.111",
      });
      await saveOfficeLogo(T_A, actor.id, makePng(600, 200));

      const row = await prisma.generatedDocument.findUniqueOrThrow({
        where: { id: legacy.id },
      });
      expect(row.content).toBe(legacyContent);
      expect(row.data).toEqual(legacyData);
      expect(row.updatedAt.getTime()).toBe(legacy.updatedAt.getTime());

      const dto = await getGeneratedDoc(legacy.id, T_A);
      expect(dto?.content).toBe(legacyContent);
      // Sem snapshot: o padrão atual do escritório só DESENHA o PDF.
      expect(dto?.layout).toBeNull();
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

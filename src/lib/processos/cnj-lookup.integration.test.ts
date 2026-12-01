/**
 * Etapa 3A — cadastro de processo pelo CNJ contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 * Foco: isolamento entre escritórios, duplicidade (inclusive simultânea),
 * dígito verificador, sigiloso, dados incompletos, origem dos campos e
 * vínculo das comunicações sem criar prazo. Nenhuma chamada externa.
 */
import { randomUUID, createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.TEST_DATABASE_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});
// Garante que nada aqui fala com fornecedor.
vi.mock("@/lib/sij/client", () => ({
  fetchSijCases: vi.fn(() => {
    throw new Error("chamada ao fornecedor proibida neste teste");
  }),
}));

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import {
  linkReceivedCommunications,
  lookupProcessByCnj,
  resolveFieldSources,
} from "./cnj-lookup";
import { createProcess, updateProcess } from "./process-repository";
import { parseFieldSources } from "./field-sources";

// CNJs sintéticos com dígito verificador correto.
const CNJ_TRT4 = "10001233820255040011";
const CNJ_TJSP = "00012340320268260100";
const CNJ_TJMG = "07108026720248130024";
const CNJ_TRF4 = "50001232720254047100";

describe.skipIf(!isLocalDb)(
  "Etapa 3A — cadastro pelo CNJ (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `e3a-a-${suffix}`;
    const B = `e3a-b-${suffix}`;
    let userA = 0;
    let clientA = 0;
    let clientB = 0;
    const pub: Record<string, number> = {};

    async function publication(
      tenantId: string,
      key: string,
      data: {
        processNumber: string;
        day: string;
        tribunal?: string | null;
        orgao?: string | null;
        classe?: string | null;
        category?: string;
        status?: string;
        text?: string;
      },
    ) {
      const text = data.text ?? "Fica a parte intimada do despacho.";
      const row = await prisma.courtPublication.create({
        data: {
          tenantId,
          provider: "SIJ",
          externalId: `${key}-${suffix}`,
          processNumber: data.processNumber,
          availableAt: new Date(`${data.day}T15:00:00.000Z`),
          tribunal: data.tribunal ?? null,
          orgao: data.orgao ?? null,
          classe: data.classe ?? null,
          tipoComunicacao: "Intimação",
          text,
          textHash: createHash("sha256").update(text).digest("hex"),
          payload: { sintetico: true },
          category: data.category ?? "INTIMACAO",
          status: data.status ?? "NOVA",
        },
      });
      pub[key] = row.id;
    }

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}` },
        });
      }
      userA = (
        await prisma.user.create({
          data: {
            name: "Advogada A",
            email: `e3a-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: "ADMIN",
            status: "ACTIVE",
            active: true,
            tenantMemberships: {
              create: { tenantId: A, role: "owner", active: true },
            },
          },
        })
      ).id;
      clientA = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente A", tenantId: A },
        })
      ).id;
      clientB = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente B", tenantId: B },
        })
      ).id;

      // Escritório A, CNJ do TRT4: três comunicações.
      await publication(A, "a-antiga", {
        processNumber: CNJ_TRT4,
        day: "2026-11-03",
        tribunal: "TRT4",
        orgao: "1ª Vara do Trabalho de Porto Alegre",
        classe: "AÇÃO TRABALHISTA - RITO ORDINÁRIO",
        text: "Fica a parte intimada. Valor da causa: R$ 25.000,00.",
      });
      await publication(A, "a-tratada", {
        processNumber: CNJ_TRT4,
        day: "2026-11-05",
        tribunal: "TRT4",
        classe: "AÇÃO TRABALHISTA - RITO SUMARÍSSIMO",
        status: "TRATADA",
      });
      await publication(A, "a-sigilosa", {
        processNumber: CNJ_TRT4,
        day: "2026-11-10",
        tribunal: "TRT4",
        orgao: "Vara reservada",
        classe: "Classe reservada",
        category: "SIGILOSO",
        text: "Processo sigiloso. Trecho reservado sintético.",
      });
      // Escritório B, mesmo CNJ: nunca aparece para A.
      await publication(B, "b-mesmo-cnj", {
        processNumber: CNJ_TRT4,
        day: "2026-11-20",
        orgao: "Vara do escritório B",
        classe: "Classe do escritório B",
      });
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.publicationSuggestion.deleteMany({
          where: { tenantId: id },
        });
        await prisma.processValue.deleteMany({ where: { tenantId: id } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: id } });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.deadline.deleteMany({
          where: { process: { tenantId: id } },
        });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
        // A5.1A: cadastros garantem o departamento principal do escritório
        // (com auditoria da criação).
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.department.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.auditLog.deleteMany({ where: { actorId: userA } });
      await prisma.user.deleteMany({ where: { id: userA } });
      await prisma.$disconnect();
    });

    it("preenche só com comunicações do próprio escritório; sigilosa não fornece nada", async () => {
      const r = await lookupProcessByCnj(
        A,
        "1000123-38.2025.5.04.0011",
        undefined,
      );
      expect(r.existing).toBeNull();
      expect(r.communicationsTotal).toBe(3);
      expect(r.hasSigilosa).toBe(true);
      expect(r.suggestions.classe).toMatchObject({
        value: "AÇÃO TRABALHISTA - RITO SUMARÍSSIMO",
        source: { origem: "MONITORAMENTO", publicacaoId: pub["a-tratada"] },
      });
      expect(r.suggestions.court).toMatchObject({
        value: "1ª Vara do Trabalho de Porto Alegre",
        source: {
          publicacaoId: pub["a-antiga"],
          disponibilizadaEm: "2026-11-03",
        },
      });
      expect(r.suggestions.claimValue).toMatchObject({
        value: "25000.00",
        requiresConfirmation: true,
      });
      expect(r.missing).toEqual(
        expect.arrayContaining([
          "Assunto",
          "Instância",
          "Partes",
          "Data de distribuição",
        ]),
      );
      const sigilosa = r.communications.find((c) => c.sigilosa);
      expect(sigilosa).toMatchObject({ orgao: null, tipoComunicacao: null });
      const json = JSON.stringify(r);
      expect(json).not.toMatch(
        /escritório B|Vara reservada|Classe reservada|Trecho reservado/,
      );
    });

    it("dados incompletos: sem comunicação, só o que o número informa", async () => {
      const r = await lookupProcessByCnj(A, CNJ_TJMG, undefined);
      expect(r.communications).toEqual([]);
      expect(r.suggestions).toEqual({
        tribunal: { value: "TJMG", source: { origem: "NUMERO_CNJ" } },
        state: { value: "MG", source: { origem: "NUMERO_CNJ" } },
      });
      expect(r.missing).toEqual(
        expect.arrayContaining([
          "Classe processual",
          "Órgão julgador",
          "Valor da causa",
        ]),
      );
    });

    it("CNJ com dígito verificador errado é recusado na consulta e no cadastro", async () => {
      await expect(
        lookupProcessByCnj(A, "0001234-04.2026.8.26.0100", undefined),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        createProcess(
          {
            clientId: clientA,
            area: "civil",
            processNumber: "00012340420268260100",
          } as never,
          A,
          userA,
        ),
      ).rejects.toMatchObject({ status: 400 });
      expect(
        await prisma.process.count({
          where: { tenantId: A, processNumber: "00012340420268260100" },
        }),
      ).toBe(0);
    });

    it("duplicidade é por escritório: recusa no mesmo, aceita em outro", async () => {
      const first = await createProcess(
        { clientId: clientA, area: "civil", processNumber: CNJ_TJSP } as never,
        A,
        userA,
      );
      await expect(
        createProcess(
          {
            clientId: clientA,
            area: "civil",
            processNumber: CNJ_TJSP,
            status: "arquivado",
          } as never,
          A,
          userA,
        ),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        createProcess(
          {
            clientId: clientB,
            area: "civil",
            processNumber: CNJ_TJSP,
          } as never,
          B,
        ),
      ).resolves.toMatchObject({ processNumber: CNJ_TJSP });

      const visible = await lookupProcessByCnj(A, CNJ_TJSP, undefined);
      expect(visible).toMatchObject({
        existing: { id: first.id },
        suggestions: {},
      });
      // Fora do escopo de quem consulta: avisa sem entregar o link.
      const hidden = await lookupProcessByCnj(A, CNJ_TJSP, {
        responsibleLawyerId: -1,
      });
      expect(hidden.existing).toEqual({ id: null });
    });

    it("editar outro processo para um CNJ já usado no escritório é recusado", async () => {
      const other = await createProcess(
        { clientId: clientA, area: "civil", status: "pre_protocolo" } as never,
        A,
        userA,
      );
      await expect(
        updateProcess(other.id, A, {
          processNumber: CNJ_TJSP,
          status: "em_andamento",
        }),
      ).rejects.toMatchObject({ status: 409 });
    });

    it("cadastros simultâneos do mesmo CNJ: só um passa", async () => {
      const results = await Promise.allSettled(
        ["em_andamento", "arquivado", "em_andamento", "arquivado"].map(
          (status) =>
            createProcess(
              {
                clientId: clientA,
                area: "civil",
                processNumber: CNJ_TRF4,
                status,
              } as never,
              A,
              userA,
            ),
        ),
      );
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(
        await prisma.process.count({
          where: { tenantId: A, processNumber: CNJ_TRF4 },
        }),
      ).toBe(1);
    });

    let processTrt = 0;

    it("origem: só o campo aceito e igual à fonte é registrado", async () => {
      const sources = await resolveFieldSources(
        A,
        CNJ_TRT4,
        {
          court: "1ª Vara do Trabalho de Porto Alegre",
          classe: "Classe digitada à mão",
          tribunal: "TRT4",
          state: "RS",
        },
        ["court", "classe", "tribunal"],
      );
      expect(Object.keys(sources ?? {}).sort()).toEqual(["court", "tribunal"]);
      expect(sources?.court).toMatchObject({
        origem: "MONITORAMENTO",
        provedor: "SIJ",
        publicacaoId: pub["a-antiga"],
      });

      const created = await createProcess(
        {
          clientId: clientA,
          area: "trabalhista",
          processNumber: CNJ_TRT4,
          court: "1ª Vara do Trabalho de Porto Alegre",
          tribunal: "TRT4",
          classe: "Classe digitada à mão",
          fieldSources: sources ?? undefined,
        } as never,
        A,
        userA,
      );
      processTrt = created.id;
      expect(
        Object.keys(parseFieldSources(created.fieldSources)).sort(),
      ).toEqual(["court", "tribunal"]);
    });

    it("editar um campo com origem torna o valor manual; os outros ficam", async () => {
      const same = await updateProcess(processTrt, A, { tribunal: "trt4" });
      expect(Object.keys(parseFieldSources(same.fieldSources)).sort()).toEqual([
        "court",
        "tribunal",
      ]);
      const edited = await updateProcess(processTrt, A, {
        court: "2ª Vara do Trabalho",
      });
      expect(Object.keys(parseFieldSources(edited.fieldSources))).toEqual([
        "tribunal",
      ]);
      const cleared = await updateProcess(processTrt, A, {
        tribunal: "TRT 4ª Região",
      });
      expect(cleared.fieldSources).toBeNull();
    });

    it("vincula só comunicações abertas e sem processo, sem criar prazo", async () => {
      const linked = await linkReceivedCommunications(
        A,
        processTrt,
        CNJ_TRT4,
        userA,
      );
      expect(linked).toBe(2);
      const rows = await prisma.courtPublication.findMany({
        where: { id: { in: Object.values(pub) } },
        select: { id: true, processId: true, status: true },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      expect(byId.get(pub["a-antiga"])).toMatchObject({
        processId: processTrt,
        status: "VINCULADA",
      });
      expect(byId.get(pub["a-sigilosa"])).toMatchObject({
        processId: processTrt,
        status: "VINCULADA",
      });
      // Triagem já feita não muda; outro escritório não é tocado.
      expect(byId.get(pub["a-tratada"])).toMatchObject({
        processId: null,
        status: "TRATADA",
      });
      expect(byId.get(pub["b-mesmo-cnj"])).toMatchObject({
        processId: null,
        status: "NOVA",
      });
      expect(
        await prisma.deadline.count({ where: { processId: processTrt } }),
      ).toBe(0);
      // Valor da causa vira valor a conferir, nunca confirmado sozinho.
      const values = await prisma.processValue.findMany({
        where: { processId: processTrt },
      });
      expect(values.every((v) => v.status === "A_CONFERIR")).toBe(true);
    });
  },
);

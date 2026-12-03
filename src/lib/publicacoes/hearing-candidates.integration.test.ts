/**
 * Audiências a confirmar contra PostgreSQL REAL (TEST_DATABASE_URL, banco
 * descartável; sem a variável a suíte é pulada).
 *
 * Cobre a cadeia comunicação → sugestão → audiência registrada:
 * - a sugestão sai do texto, com fonte e trecho, independente da categoria;
 * - nada é criado sozinho (nem audiência, nem prazo) e o fornecedor não é chamado;
 * - some quando registrada, quando há audiência no mesmo dia, quando a
 *   comunicação é tratada/descartada, quando a data já passou;
 * - isolamento por escritório e escopo do processo;
 * - a confirmação grava a origem e recusa comunicação de outro processo,
 *   de outro escritório e a segunda confirmação da mesma comunicação.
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
const supplier = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/lib/sij/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/sij/client")>();
  return {
    ...original,
    fetchSijCases: vi.fn(() => {
      supplier.calls++;
      throw new Error("chamada ao fornecedor proibida neste teste");
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import {
  hearingCandidateScope,
  listHearingCandidates,
} from "./hearing-candidates";
import { getPublication } from "./repository";
import { addHearing } from "@/lib/processos/process-repository";

// Datas fixas: "hoje" é 02/12/2026 em São Paulo.
const NOW = new Date("2026-12-02T15:00:00.000Z");
const CNJ_1 = "10001233820255040011";
const CNJ_2 = "00012340320268260100";

const HEARING_TEXT =
  "Fica V. Sa. notificado para comparecer à audiência de instrução que será realizada em 10/03/2027 às 09h30, na sala 2.";

describe.skipIf(!isLocalDb)(
  "Audiências a confirmar (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `aud-a-${suffix}`;
    const B = `aud-b-${suffix}`;
    let owner = 0;
    let other = 0;
    let process1 = 0; // responsável: owner
    let process2 = 0; // responsável: other
    let processB = 0;
    let seq = 0;
    const ids: Record<string, number> = {};

    async function publication(
      tenantId: string,
      data: {
        processId: number | null;
        text: string;
        day?: string;
        category?: string;
        status?: string;
        processNumber?: string;
      },
    ) {
      const created = await prisma.courtPublication.create({
        data: {
          tenantId,
          provider: "SIJ",
          externalId: `aud-${suffix}-${++seq}`,
          processNumber: data.processNumber ?? CNJ_1,
          processId: data.processId,
          status: data.status ?? (data.processId ? "VINCULADA" : "NOVA"),
          availableAt: new Date(`${data.day ?? "2026-11-25"}T15:00:00.000Z`),
          tribunal: "TRT4",
          orgao: "1ª Vara do Trabalho de Cidade Exemplo",
          tipoComunicacao: "Intimação",
          link: "https://tribunal.exemplo/processo",
          text: data.text,
          textHash: createHash("sha256").update(data.text).digest("hex"),
          payload: { sintetico: true },
          category: data.category ?? "INTIMACAO",
        },
      });
      return created.id;
    }

    const list = (
      tenantId: string,
      extra: Parameters<typeof listHearingCandidates>[1] = {},
    ) => listHearingCandidates(tenantId, { now: NOW, ...extra });

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}` },
        });
      }
      const user = (name: string, tenantId: string) =>
        prisma.user.create({
          data: {
            name,
            email: `${name.toLowerCase()}-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: "LAWYER",
            status: "ACTIVE",
            active: true,
            tenantMemberships: {
              create: { tenantId, role: "member", active: true },
            },
          },
        });
      owner = (await user("Dona", A)).id;
      other = (await user("Outra", A)).id;
      const clientA = await prisma.client.create({
        data: { type: "PF", name: "Cliente A", tenantId: A },
      });
      const clientB = await prisma.client.create({
        data: { type: "PF", name: "Cliente B", tenantId: B },
      });
      process1 = (
        await prisma.process.create({
          data: {
            clientId: clientA.id,
            tenantId: A,
            area: "trabalhista",
            processNumber: CNJ_1,
            responsibleLawyerId: owner,
          },
        })
      ).id;
      process2 = (
        await prisma.process.create({
          data: {
            clientId: clientA.id,
            tenantId: A,
            area: "trabalhista",
            processNumber: CNJ_2,
            responsibleLawyerId: other,
          },
        })
      ).id;
      processB = (
        await prisma.process.create({
          data: {
            clientId: clientB.id,
            tenantId: B,
            area: "trabalhista",
            processNumber: CNJ_1,
          },
        })
      ).id;

      // Processo 1 (A): a sugestão principal.
      ids.main = await publication(A, {
        processId: process1,
        text: HEARING_TEXT,
      });
      // Mesmo processo e dia, comunicação mais antiga: não duplica.
      ids.olderSameDay = await publication(A, {
        processId: process1,
        day: "2026-11-01",
        text: "Designada audiência para o dia 10/03/2027 às 9h30.",
      });
      // Classificada como RECURSO: a audiência citada aparece mesmo assim.
      ids.recurso = await publication(A, {
        processId: process1,
        category: "RECURSO",
        text: "Recebo o recurso ordinário interposto pela reclamada. Mantida a audiência de conciliação do dia 20/04/2027 às 14h.",
      });
      // Não aparecem: data passada, sem processo, tratada, descartada, sigilosa.
      ids.past = await publication(A, {
        processId: process1,
        text: "Designada audiência para o dia 01/12/2026 às 10h.",
      });
      ids.unlinked = await publication(A, {
        processId: null,
        text: "Designada audiência para o dia 11/03/2027 às 10h.",
      });
      ids.handled = await publication(A, {
        processId: process1,
        status: "TRATADA",
        text: "Designada audiência para o dia 12/03/2027 às 10h.",
      });
      ids.dismissed = await publication(A, {
        processId: process1,
        status: "DESCARTADA",
        text: "Designada audiência para o dia 13/03/2027 às 10h.",
      });
      ids.sigilosa = await publication(A, {
        processId: process1,
        category: "SIGILOSO",
        text: "Processo sigiloso. Designada audiência para o dia 14/03/2027 às 10h.",
      });
      // Sem indicação de audiência: não vira sugestão.
      ids.noHint = await publication(A, {
        processId: process1,
        text: "Audiência a ser designada oportunamente.",
      });
      // Processo 2 (A, outra responsável): já há audiência no mesmo dia.
      ids.sameDayRegistered = await publication(A, {
        processId: process2,
        processNumber: CNJ_2,
        text: "Designada audiência UNA para o dia 15/03/2027 às 10h.",
      });
      await prisma.hearing.create({
        data: {
          processId: process2,
          date: new Date("2027-03-15T16:00:00.000Z"),
          type: "UNA",
        },
      });
      ids.process2Other = await publication(A, {
        processId: process2,
        processNumber: CNJ_2,
        text: "Redesignada a audiência para 22/03/2027 às 11h.",
      });
      // Escritório B, mesmo CNJ: nunca aparece para A.
      ids.tenantB = await publication(B, {
        processId: processB,
        text: "Designada audiência para o dia 16/03/2027 às 10h.",
      });
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.hearing.deleteMany({
          where: { process: { tenantId: id } },
        });
        await prisma.courtPublication.deleteMany({ where: { tenantId: id } });
        await prisma.deadline.deleteMany({
          where: { process: { tenantId: id } },
        });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
      }
      await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } });
      await prisma.tenant.deleteMany({ where: { id: { in: [A, B] } } });
      await prisma.$disconnect();
    });

    it("lista só o que o texto indica, com fonte e trecho, sem criar nada", async () => {
      const hearingsBefore = await prisma.hearing.count({
        where: { process: { tenantId: A } },
      });
      const { items, total } = await list(A);

      expect(items.map((c) => c.publicationId).sort()).toEqual(
        [ids.main, ids.recurso, ids.process2Other].sort(),
      );
      expect(total).toBe(3);
      const main = items.find((c) => c.publicationId === ids.main)!;
      expect(main).toMatchObject({
        status: "AGUARDANDO_CONFIRMACAO",
        processId: process1,
        date: "2027-03-10",
        time: "09:30",
        type: "Instrução",
        clientName: "Cliente A",
        source: {
          availableAt: "2026-11-25",
          tribunal: "TRT4",
          orgao: "1ª Vara do Trabalho de Cidade Exemplo",
          tipoComunicacao: "Intimação",
          link: "https://tribunal.exemplo/processo",
        },
        otherScheduledAt: null,
      });
      expect(main.evidence).toContain("audiência de instrução");
      // Ordem cronológica da audiência.
      expect(items.map((c) => c.date)).toEqual([
        "2027-03-10",
        "2027-03-22",
        "2027-04-20",
      ]);
      // Possível redesignação: avisa a outra audiência agendada.
      expect(
        items.find((c) => c.publicationId === ids.process2Other)
          ?.otherScheduledAt,
      ).toBe("2027-03-15T16:00:00.000Z");

      expect(
        await prisma.hearing.count({ where: { process: { tenantId: A } } }),
      ).toBe(hearingsBefore);
      expect(
        await prisma.deadline.count({ where: { process: { tenantId: A } } }),
      ).toBe(0);
      expect(supplier.calls).toBe(0);
    });

    it("isola escritórios e respeita o escopo do processo", async () => {
      const { items: itemsB } = await list(B);
      expect(itemsB.map((c) => c.publicationId)).toEqual([ids.tenantB]);

      const ownCtx = { userId: owner, departmentPeerIds: [owner] };
      const own = hearingCandidateScope(
        { scope: "ASSIGNED", ctx: ownCtx },
        { scope: "ALL", ctx: ownCtx },
      );
      const { items: mine } = await list(A, { scopeWhere: own ?? undefined });
      expect(new Set(mine.map((c) => c.processId))).toEqual(
        new Set([process1]),
      );

      // Escopo de audiências também recorta (responsável do processo).
      const viaHearings = hearingCandidateScope(
        { scope: "ALL", ctx: ownCtx },
        { scope: "SELF", ctx: ownCtx },
      );
      const { items: mine2 } = await list(A, {
        scopeWhere: viaHearings ?? undefined,
      });
      expect(new Set(mine2.map((c) => c.processId))).toEqual(
        new Set([process1]),
      );

      // Sem ver audiências ou processos: nada.
      expect(hearingCandidateScope(null, { scope: "ALL", ctx: ownCtx })).toBe(
        null,
      );
      expect(hearingCandidateScope({ scope: "ALL", ctx: ownCtx }, null)).toBe(
        null,
      );
      expect(
        hearingCandidateScope(
          { scope: "ALL", ctx: ownCtx },
          { scope: "ALL", ctx: ownCtx },
        ),
      ).toBeUndefined();
    });

    it("escopo por departamento: só os processos do departamento", async () => {
      const ctx = (peers: number[]) => ({
        userId: peers[0],
        departmentPeerIds: peers,
      });
      const dept = (peers: number[]) =>
        hearingCandidateScope(
          { scope: "DEPARTMENT", ctx: ctx(peers) },
          { scope: "DEPARTMENT", ctx: ctx(peers) },
        ) ?? undefined;
      const a = await list(A, { scopeWhere: dept([owner]) });
      expect(new Set(a.items.map((c) => c.processId))).toEqual(
        new Set([process1]),
      );
      const b = await list(A, { scopeWhere: dept([other]) });
      expect(new Set(b.items.map((c) => c.processId))).toEqual(
        new Set([process2]),
      );
      const both = await list(A, { scopeWhere: dept([owner, other]) });
      expect(new Set(both.items.map((c) => c.processId))).toEqual(
        new Set([process1, process2]),
      );
      // Sem ninguém do departamento: nada (e nunca o escritório B).
      expect((await list(A, { scopeWhere: dept([999999]) })).total).toBe(0);
    });

    it("cliente: nome só com clients:VIEW no escopo; restrito não vaza o nome", async () => {
      const ctxAll = { userId: owner, departmentPeerIds: [owner] };
      const all = await list(A, {
        clientGrant: { scope: "ALL", ctx: ctxAll },
      });
      expect(all.items[0]).toMatchObject({
        clientName: "Cliente A",
        clientAccess: "ok",
      });
      // Cliente sem responsável fora do escopo SELF de outra pessoa.
      const self = await list(A, {
        clientGrant: {
          scope: "SELF",
          ctx: { userId: other, departmentPeerIds: [other] },
        },
      });
      expect(self.items.length).toBeGreaterThan(0);
      for (const c of self.items) {
        expect(c.clientAccess).toBe("restricted");
        expect(c.clientName).toBeNull();
      }
      // Sem permissão de clientes: restrito para todos.
      const none = await list(A, { clientGrant: null });
      expect(none.items.every((c) => c.clientAccess === "restricted")).toBe(
        true,
      );
      expect(JSON.stringify(none)).not.toContain("Cliente A");
    });

    it("a caixa mostra a indicação mesmo em comunicação de outra categoria", async () => {
      const dto = await getPublication(ids.recurso, A);
      expect(dto?.category).toBe("RECURSO");
      expect(dto?.hearingHint).toEqual({
        date: "2027-04-20",
        time: "14:00",
        type: "Conciliação",
      });
      expect(dto?.registeredHearingId).toBeNull();
    });

    it("comunicação sigilosa não oferece nem sugere audiência", async () => {
      const dto = await getPublication(ids.sigilosa, A);
      expect(dto?.category).toBe("SIGILOSO");
      expect(dto?.hearingHint).toBeNull();
      const { items } = await list(A);
      expect(items.map((c) => c.publicationId)).not.toContain(ids.sigilosa);
    });

    it("confirmar grava a origem e tira a sugestão da lista", async () => {
      const hearing = await addHearing(process1, A, {
        date: "2027-03-10T09:30",
        type: "Instrução",
        sourcePublicationId: ids.main,
      });
      expect(hearing.origin).toBe("API");
      expect(hearing.sourcePublicationId).toBe(ids.main);
      // Hora de São Paulo (09:30 = 12:30Z).
      expect(hearing.date).toBe("2027-03-10T12:30:00.000Z");

      const { items } = await list(A);
      // A comunicação mais antiga do mesmo dia também some (mesmo dia).
      expect(items.map((c) => c.publicationId)).not.toContain(ids.main);
      expect(items.map((c) => c.publicationId)).not.toContain(ids.olderSameDay);
      expect((await getPublication(ids.main, A))?.registeredHearingId).toBe(
        hearing.id,
      );
      // A triagem da comunicação não muda sozinha.
      expect(
        (
          await prisma.courtPublication.findUnique({
            where: { id: ids.main },
          })
        )?.status,
      ).toBe("VINCULADA");
    });

    it("recusa segunda confirmação, outro processo e outro escritório", async () => {
      await expect(
        addHearing(process1, A, {
          date: "2027-03-10T09:30",
          type: "Instrução",
          sourcePublicationId: ids.main,
        }),
      ).rejects.toMatchObject({ status: 409 });

      // Comunicação do processo 2 usada no processo 1.
      await expect(
        addHearing(process1, A, {
          date: "2027-03-22T11:00",
          type: "Outra",
          sourcePublicationId: ids.process2Other,
        }),
      ).rejects.toMatchObject({ status: 400 });

      // Comunicação do escritório B usada no escritório A.
      await expect(
        addHearing(process1, A, {
          date: "2027-03-16T10:00",
          type: "Outra",
          sourcePublicationId: ids.tenantB,
        }),
      ).rejects.toMatchObject({ status: 400 });

      // Cadastro manual continua igual (sem origem).
      const manual = await addHearing(process1, A, {
        date: "2027-05-05T10:00",
        type: "Outra",
      });
      expect(manual.origin).toBe("MANUAL");
      expect(manual.sourcePublicationId).toBeNull();
      expect(supplier.calls).toBe(0);
    });
  },
);

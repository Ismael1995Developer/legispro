/**
 * Feature-064 — aviso de manutenção contra o banco `_test`, pelas rotas reais:
 *
 *  - aparece uma vez por usuário; atualizar, outra tela, novo login e outro
 *    dispositivo não reabrem (a marca está no banco, não no navegador);
 *  - "Entendi"/X grava a ciência e vale em todos os dispositivos;
 *  - a ciência é da pessoa: quem confirmou no escritório A não vê de novo no B;
 *  - escritório que não recebeu o aviso não consegue gravar marca dele;
 *  - a LeadForge fora do ar não quebra o painel;
 *  - a rota de máquina devolve só números e exige o segredo.
 *
 *   TEST_DATABASE_URL=postgresql://legispro:<senha>@localhost:5434/legispro_test?schema=public \
 *     node node_modules/vitest/vitest.mjs run src/lib/comunicacao/maintenance.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";

const session = vi.hoisted(() => ({
  user: { id: 0 },
  tenant: { tenantId: "", tenantSlug: "" },
}));
vi.mock("@/lib/tenant/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/tenant/context")>()),
  requireTenant: vi.fn(async () => ({
    user: { ...session.user },
    tenant: { ...session.tenant },
  })),
}));

/** O que a LeadForge publica para cada escritório (slug → avisos). */
const published = vi.hoisted(() => ({
  bySlug: new Map<string, unknown[]>(),
  down: false,
}));
vi.mock("@/lib/comunicacao/leadforge", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("@/lib/comunicacao/leadforge")>();
  return {
    ...real,
    getCommunications: vi.fn(async (slug: string) =>
      published.down
        ? real.EMPTY
        : real.communicationsSchema.parse({
            announcements: [],
            news: [],
            maintenance: published.bySlug.get(slug) ?? [],
          }),
    ),
  };
});

const { PrismaClient } = await import("@prisma/client");
const { GET, POST } = await import("@/app/api/painel/comunicacao/route");
const { GET: RECIBOS } = await import(
  "@/app/api/platform/comunicacao/recibos/route"
);

const dbUrl = process.env.DATABASE_URL ?? "";

describe.skipIf(!isSafeTestDatabase(dbUrl))(
  "Feature-064 — aviso de manutenção (banco _test)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `f064-${Date.now()}`;
    const A = { id: `t-a-${suffix}`, slug: `t-a-${suffix}` };
    const B = { id: `t-b-${suffix}`, slug: `t-b-${suffix}` };
    const M1 = `m1${suffix.replace(/-/g, "")}`;
    const SO_A = `ma${suffix.replace(/-/g, "")}`;
    const SECRET = "segredo-ponte-teste-legispro-0123456789";
    let multi = 0; // advogado nos dois escritórios
    let colegaA = 0;
    let soB = 0;

    const avisoDe = (id: string, over: object = {}) => ({
      id,
      title: `Manutenção ${id}`,
      body: "Fora do ar das 22h às 23h.",
      startsAt: "2026-12-02T01:00:00.000Z",
      endsAt: "2026-12-02T02:00:00.000Z",
      showPopup: true,
      publishedAt: "2026-11-30T12:00:00.000Z",
      live: true,
      ...over,
    });

    async function makeUser(tag: string, tenants: string[]) {
      const user = await prisma.user.create({
        data: {
          name: `Usuário ${tag}`,
          email: `${tag}-${suffix}@example.test`,
          passwordHash: "x",
        },
        select: { id: true },
      });
      for (const tenantId of tenants) {
        await prisma.tenantMembership.create({
          data: { tenantId, userId: user.id, role: "member", active: true },
        });
      }
      return user.id;
    }

    function as(userId: number, tenant: { id: string; slug: string }) {
      session.user = { id: userId };
      session.tenant = { tenantId: tenant.id, tenantSlug: tenant.slug };
    }

    /** Uma carga do painel (atualizar, trocar de tela, novo login…). */
    async function load(userId: number, tenant: { id: string; slug: string }) {
      as(userId, tenant);
      const res = await GET();
      expect(res.status).toBe(200);
      return (await res.json()) as {
        maintenancePopup: { id: string } | null;
        maintenance: { id: string; seen: boolean; acknowledged: boolean }[];
      };
    }

    async function act(
      userId: number,
      tenant: { id: string; slug: string },
      action: "maintenance_seen" | "maintenance_ack",
      id: string,
    ) {
      as(userId, tenant);
      const res = await POST(
        new NextRequest("http://localhost/api/painel/comunicacao", {
          method: "POST",
          body: JSON.stringify({ action, id }),
          headers: { "content-type": "application/json" },
        }),
      );
      expect(res.status).toBe(200);
      return ((await res.json()) as { saved: number }).saved;
    }

    function recibos(ids: string, secret: string | null) {
      const headers = new Headers();
      if (secret) headers.set("x-platform-secret", secret);
      return RECIBOS(
        new NextRequest(
          `http://localhost/api/platform/comunicacao/recibos?ids=${ids}`,
          { headers },
        ),
      );
    }

    beforeAll(async () => {
      for (const t of [A, B]) {
        await prisma.tenant.create({
          data: { id: t.id, slug: t.slug, name: t.slug },
        });
      }
      multi = await makeUser("multi", [A.id, B.id]);
      colegaA = await makeUser("colega-a", [A.id]);
      soB = await makeUser("so-b", [B.id]);
      published.bySlug.set(A.slug, [avisoDe(M1), avisoDe(SO_A)]);
      published.bySlug.set(B.slug, [avisoDe(M1)]);
    });

    afterAll(async () => {
      const users = [multi, colegaA, soB];
      await prisma.announcementReceipt.deleteMany({
        where: { userId: { in: users } },
      });
      await prisma.tenantMembership.deleteMany({
        where: { userId: { in: users } },
      });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
      await prisma.tenant.deleteMany({ where: { id: { in: [A.id, B.id] } } });
      await prisma.$disconnect();
      vi.unstubAllEnvs();
    });

    it("aparece uma vez; atualizar, trocar de tela e novo login não reabrem", async () => {
      const first = await load(multi, A);
      expect(first.maintenancePopup?.id).toBe(M1);
      expect(await act(multi, A, "maintenance_seen", M1)).toBe(1);
      // Cada carga abaixo é uma visita nova ao painel (mesma regra para
      // F5, outra rota e login novo: a marca está no banco).
      for (let i = 0; i < 3; i++) {
        const again = await load(multi, A);
        expect(again.maintenancePopup?.id).not.toBe(M1);
      }
      // O próximo aviso pendente aparece na carga seguinte, um por vez.
      expect((await load(multi, A)).maintenancePopup?.id).toBe(SO_A);
    });

    it("visto e não confirmado fica no histórico como pendente; o 'Entendi' grava a ciência", async () => {
      const before = await load(multi, A);
      expect(before.maintenance.find((m) => m.id === M1)).toMatchObject({
        seen: true,
        acknowledged: false,
      });
      expect(await act(multi, A, "maintenance_ack", M1)).toBe(1);
      // Repetir (duplo clique, outro dispositivo) não muda nada.
      expect(await act(multi, A, "maintenance_ack", M1)).toBe(0);
      expect(await act(multi, A, "maintenance_seen", M1)).toBe(0);
      const rows = await prisma.announcementReceipt.findMany({
        where: { userId: multi, announcementId: M1 },
      });
      expect(rows.map((r) => r.kind)).toEqual(["acknowledged"]);
    });

    it("outro dispositivo e o outro escritório da mesma pessoa veem a ciência e não reabrem", async () => {
      const otherDevice = await load(multi, A);
      expect(otherDevice.maintenance.find((m) => m.id === M1)).toMatchObject({
        acknowledged: true,
      });
      const inB = await load(multi, B);
      expect(inB.maintenancePopup).toBeNull();
      expect(inB.maintenance.find((m) => m.id === M1)?.acknowledged).toBe(true);
    });

    it("é por usuário: o colega do mesmo escritório ainda recebe o aviso", async () => {
      expect((await load(colegaA, A)).maintenancePopup?.id).toBe(M1);
      // Fechar no X sem ter registrado 'visto' grava a ciência direto.
      expect(await act(colegaA, A, "maintenance_ack", M1)).toBe(1);
      expect((await load(colegaA, A)).maintenancePopup?.id).toBe(SO_A);
    });

    it("escritório que não recebeu o aviso não grava marca dele", async () => {
      expect(await act(soB, B, "maintenance_ack", SO_A)).toBe(0);
      expect(
        await prisma.announcementReceipt.count({
          where: { userId: soB, announcementId: SO_A },
        }),
      ).toBe(0);
      // Id malformado é 400, sem tocar no banco.
      as(soB, B);
      const bad = await POST(
        new NextRequest("http://localhost/api/painel/comunicacao", {
          method: "POST",
          body: JSON.stringify({ action: "maintenance_ack", id: "a b<c>" }),
        }),
      );
      expect(bad.status).toBe(400);
    });

    it("desativado ou expirado (live false) não abre para quem ainda não viu", async () => {
      published.bySlug.set(B.slug, [avisoDe(M1, { live: false })]);
      try {
        const out = await load(soB, B);
        expect(out.maintenancePopup).toBeNull();
        expect(out.maintenance.map((m) => m.id)).toEqual([M1]);
      } finally {
        published.bySlug.set(B.slug, [avisoDe(M1)]);
      }
    });

    it("LeadForge fora do ar: o painel segue (200, sem aviso) e nada é gravado", async () => {
      published.down = true;
      try {
        const out = await load(soB, B);
        expect(out.maintenancePopup).toBeNull();
        expect(out.maintenance).toEqual([]);
        expect(await act(soB, B, "maintenance_ack", M1)).toBe(0);
      } finally {
        published.down = false;
      }
    });

    it("rota de máquina: só com o segredo, só números somados entre escritórios", async () => {
      vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "");
      expect((await recibos(M1, SECRET)).status).toBe(503);
      vi.stubEnv("LEGISPRO_PLATFORM_SECRET", SECRET);
      expect((await recibos(M1, null)).status).toBe(401);
      expect((await recibos(M1, "errado")).status).toBe(401);
      expect((await recibos("", SECRET)).status).toBe(400);
      expect((await recibos("a%20b", SECRET)).status).toBe(400);

      // soB viu sem confirmar: alcançado e pendente.
      await act(soB, B, "maintenance_seen", M1);
      const res = await recibos(`${M1},${SO_A},nada${suffix.length}`, SECRET);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        items: { id: string; reached: number; acknowledged: number }[];
      };
      // M1: multi (ciência), colegaA (ciência), soB (visto) → 3 e 2.
      expect(body.items.find((i) => i.id === M1)).toEqual({
        id: M1,
        reached: 3,
        acknowledged: 2,
      });
      expect(body.items.find((i) => i.id === SO_A)).toEqual({
        id: SO_A,
        reached: 0,
        acknowledged: 0,
      });
      expect(JSON.stringify(body)).not.toMatch(
        /email|userId|tenantId|example\.test|t-a-|t-b-/,
      );
    });
  },
);

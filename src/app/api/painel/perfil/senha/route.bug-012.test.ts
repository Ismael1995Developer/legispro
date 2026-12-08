/**
 * BUG-012 (docs/reliability/BUGS.md) — trocar a própria senha revoga as
 * OUTRAS sessões e mantém a do dispositivo atual (intenção documentada na
 * rota). Antes, o cookie novo nascia com `iat` no mesmo segundo da revogação
 * e era recusado na requisição seguinte (`sessionsInvalidatedAt` em ms >
 * `iat * 1000`). A revogação continua estrita: token antigo do MESMO
 * segundo, emitido antes da troca, segue recusado.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const SECRET = "segredo-de-teste-bug-012-32-bytes-ou-mais";
// Meio de um segundo: o caso que quebrava (ms da revogação > iat * 1000).
const NOW = Date.UTC(2026, 10, 26, 15, 0, 0) + 400;

const state = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  invalidatedAt: null as Date | null,
}));

const cookieStore = vi.hoisted(() => ({
  get: vi.fn((name: string) =>
    name === "blog_session" && state.cookie
      ? { value: state.cookie }
      : undefined,
  ),
  set: vi.fn((name: string, value: string) => {
    if (name === "blog_session") state.cookie = value;
  }),
  delete: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStore),
}));

const userRow = () => ({
  id: 1,
  name: "Fulano",
  email: "u@x.test",
  bio: null,
  avatar: null,
  active: true,
  status: "ACTIVE",
  mustChangePassword: false,
  sessionsInvalidatedAt: state.invalidatedAt,
  kind: "HUMAN",
  adultDeclaredAt: new Date("2026-01-01T00:00:00Z"),
  // PR 1B: o papel vem do vínculo; sem vínculo, a sessão vale sem escritório.
  tenantMemberships: [],
});
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: vi.fn(async () => userRow()) } },
}));
vi.mock("@/lib/platform/access-block", () => ({
  accessBlockForUser: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/lib/permissions/repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/permissions/repository")>()),
  getEffectivePermissions: vi.fn(),
  countActiveUsersManagers: vi.fn(),
}));

// A troca de senha em si (bcrypt, banco) não é o foco: ela grava o instante
// da revogação, como o repositório real faz.
vi.mock("@/lib/users/repository", () => ({
  changeOwnPassword: vi.fn(async () => {
    state.invalidatedAt = new Date(Date.now());
    return state.invalidatedAt;
  }),
}));

const auth = await import("@/lib/auth");
vi.spyOn(auth, "requireAuth");
const { POST } = await import("./route");

function post() {
  return POST(
    new NextRequest("http://localhost/api/painel/perfil/senha", {
      method: "POST",
      body: JSON.stringify({
        currentPassword: "antiga123",
        newPassword: "nova12345",
      }),
    }),
  );
}

describe("BUG-012 — trocar a própria senha mantém o dispositivo atual", () => {
  const original = process.env.JWT_SECRET;
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    state.invalidatedAt = null;
    // Sessão do dispositivo atual, emitida neste mesmo segundo.
    state.cookie = auth.signToken({
      userId: 1,
      email: "u@x.test",
      role: "ADMIN",
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    process.env.JWT_SECRET = original;
  });

  it("depois da troca, o cookie novo continua valendo", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(state.invalidatedAt?.getTime()).toBe(NOW);

    expect(await auth.getCurrentUser()).toMatchObject({ id: 1 });
  });

  it("a revogação continua estrita: token antigo do mesmo segundo é recusado", async () => {
    const oldToken = state.cookie!;
    await post();

    state.cookie = oldToken;
    expect(await auth.getCurrentUser()).toBeNull();
  });
});

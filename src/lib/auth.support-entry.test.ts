import { beforeEach, describe, expect, it, vi } from "vitest";

const userFindUnique = vi.hoisted(() => vi.fn());
const entryFindUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: userFindUnique },
    supportEntry: { findUnique: entryFindUnique },
  },
}));

// getSession()/getCurrentUser() leem o cookie via next/headers (sem request-scope no teste).
const cookieStore = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStore),
}));
vi.mock("@/lib/platform/admins", () => ({ isPlatformAdmin: () => true }));
vi.mock("@/lib/permissions/repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/permissions/repository")>()),
}));

process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
const { signToken, getCurrentUser } = await import("./auth");

const MASTER = {
  id: 1,
  name: "Master",
  email: "m@x.com",
  bio: null,
  avatar: null,
  active: true,
  status: "ACTIVE",
  mustChangePassword: false,
  sessionsInvalidatedAt: null,
  // PR 1B: o modo suporte ignora os vínculos.
  tenantMemberships: [],
};

async function withSupportSession() {
  const token = signToken({
    userId: 1,
    email: "m@x.com",
    role: "ADMIN",
    support: { tenantId: "t1", entryId: "entry-1" },
  } as never);
  cookieStore.get.mockImplementation((name: string) =>
    name === "lp_support"
      ? { value: "1" }
      : name === "blog_session"
        ? { value: token }
        : undefined,
  );
}

describe("sessão de suporte depende do registro da trilha (Feature-031.7)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    userFindUnique.mockResolvedValue(MASTER);
    await withSupportSession();
  });

  /** Registro de suporte válido (Feature-047.5: com tipo e usuário). */
  const entry = (over: Record<string, unknown> = {}) => ({
    kind: "SUPPORT",
    userId: 1,
    expiresAt: new Date(Date.now() + 600_000),
    tenantId: "t1",
    tenant: { slug: "t1" },
    user: { email: "m@x.com" },
    ...over,
  });

  it("registro existente e dentro do prazo: a sessão vale", async () => {
    entryFindUnique.mockResolvedValue(entry());
    await expect(getCurrentUser()).resolves.toMatchObject({ id: 1 });
  });

  it("registro de OUTRO usuário: não vale (047.5)", async () => {
    entryFindUnique.mockResolvedValue(entry({ userId: 2 }));
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("registro de DEMONSTRAÇÃO não vale para quem não é o visitante dela (047.5)", async () => {
    vi.stubEnv("LEGISPRO_DEMO_TENANT_SLUG", "t1");
    entryFindUnique.mockResolvedValue(entry({ kind: "DEMO" }));
    await expect(getCurrentUser()).resolves.toBeNull();
    vi.unstubAllEnvs();
  });

  it("registro apagado (sessão revogada): não vale, mesmo com o JWT ainda válido", async () => {
    entryFindUnique.mockResolvedValue(null);
    await expect(getCurrentUser()).resolves.toBeNull();
    expect(userFindUnique).not.toHaveBeenCalled();
  });

  it("registro vencido: não vale", async () => {
    entryFindUnique.mockResolvedValue(
      entry({ expiresAt: new Date(Date.now() - 1_000) }),
    );
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("registro de OUTRO escritório (token reaproveitado): não vale", async () => {
    entryFindUnique.mockResolvedValue(entry({ tenantId: "outro" }));
    await expect(getCurrentUser()).resolves.toBeNull();
  });
});

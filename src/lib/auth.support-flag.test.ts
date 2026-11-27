import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    supportEntry: { findUnique: vi.fn() },
  },
}));
vi.mock("@/lib/permissions/repository", () => ({}));

const cookieStore = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore,
}));

process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
const { getSession, signToken, SUPPORT_FLAG_COOKIE } = await import("./auth");

const SECRET = process.env.JWT_SECRET;

function jar(flag: string | undefined, token: string | undefined) {
  cookieStore.get.mockImplementation((name: string) => {
    if (name === SUPPORT_FLAG_COOKIE && flag !== undefined)
      return { value: flag };
    if (name === "blog_session" && token !== undefined) return { value: token };
    return undefined;
  });
}

describe("marca lp_support órfã", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sessão de suporte válida não apaga a marca", async () => {
    const token = signToken({
      userId: 1,
      email: "m@x.com",
      role: "ADMIN",
      support: { tenantId: "t1", entryId: "e1" },
    });
    jar("1", token);
    const session = await getSession();
    expect(session?.support).toEqual({ tenantId: "t1", entryId: "e1" });
    expect(cookieStore.delete).not.toHaveBeenCalled();
  });

  it("sem sessão, token comum, inválido ou expirado: apaga a marca", async () => {
    jar("1", undefined);
    expect(await getSession()).toBeNull();
    expect(cookieStore.delete).toHaveBeenCalledWith("lp_support");

    cookieStore.delete.mockClear();
    jar("1", signToken({ userId: 2, email: "a@b.c", role: "ADMIN" }));
    expect((await getSession())?.support).toBeUndefined();
    expect(cookieStore.delete).toHaveBeenCalledWith("lp_support");

    cookieStore.delete.mockClear();
    jar("1", "nao-e-jwt");
    expect(await getSession()).toBeNull();
    expect(cookieStore.delete).toHaveBeenCalledWith("lp_support");

    cookieStore.delete.mockClear();
    const now = Math.floor(Date.now() / 1000);
    const expired = jwt.sign(
      {
        userId: 1,
        email: "m@x.com",
        role: "ADMIN",
        typ: "session",
        iat: now - 120,
        exp: now - 60,
        support: { tenantId: "t1", entryId: "e1" },
      },
      SECRET,
      { algorithm: "HS256" },
    );
    jar("1", expired);
    expect(await getSession()).toBeNull();
    expect(cookieStore.delete).toHaveBeenCalledWith("lp_support");
  });

  it("sem a marca, não mexe no cookie", async () => {
    jar(undefined, signToken({ userId: 2, email: "a@b.c", role: "ADMIN" }));
    expect(await getSession()).toMatchObject({ userId: 2 });
    expect(cookieStore.delete).not.toHaveBeenCalled();
  });
});

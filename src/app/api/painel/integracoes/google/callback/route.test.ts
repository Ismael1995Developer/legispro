import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getSupportContext = vi.hoisted(() => vi.fn());
const requireAdmin = vi.hoisted(() => vi.fn());
const exchangeCode = vi.hoisted(() => vi.fn());
const verifyGoogleOAuthState = vi.hoisted(() => vi.fn());
const membershipFindFirst = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth", () => ({
  AuthError: class AuthError extends Error {},
  getSupportContext,
  requireAdmin,
}));
vi.mock("@/lib/integracoes/google", () => ({
  exchangeCode,
  verifyGoogleOAuthState,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { tenantMembership: { findFirst: membershipFindFirst } },
}));
vi.mock("@/config/env", () => ({ env: { SITE_URL: "https://app.test" } }));
vi.mock("@/lib/api", () => ({ handleApiError: vi.fn() }));

import { GET } from "./route";

function call(query: string) {
  return GET(
    new NextRequest(
      `https://app.test/api/painel/integracoes/google/callback${query}`,
    ),
  );
}

describe("GET /api/painel/integracoes/google/callback — Feature-031.1", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSupportContext.mockResolvedValue(null);
    requireAdmin.mockResolvedValue({ id: 5, role: "ADMIN", tenantId: "t1" });
    membershipFindFirst.mockResolvedValue({ id: "m1" });
    exchangeCode.mockResolvedValue(true);
  });

  it("sem `state` válido não grava o token (link forjado / OAuth CSRF)", async () => {
    verifyGoogleOAuthState.mockReturnValue({ ok: false });

    const res = await call("?code=abc");

    expect(exchangeCode).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toContain("google=erro");
  });

  it("`state` emitido para OUTRO usuário não grava o token", async () => {
    verifyGoogleOAuthState.mockReturnValue({
      ok: true,
      userId: 99,
      tenantId: "t1",
    });

    await call("?code=abc&state=x");

    expect(exchangeCode).not.toHaveBeenCalled();
  });

  it("PR 1B: `state` de OUTRO escritório do mesmo admin não grava o token", async () => {
    verifyGoogleOAuthState.mockReturnValue({
      ok: true,
      userId: 5,
      tenantId: "t2",
    });

    const res = await call("?code=abc&state=x");

    expect(exchangeCode).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toContain("google=erro");
  });

  it("em sessão de suporte (somente leitura) não grava o token", async () => {
    getSupportContext.mockResolvedValue({ tenantId: "t1", entryId: "e1" });
    verifyGoogleOAuthState.mockReturnValue({
      ok: true,
      userId: 5,
      tenantId: "t1",
    });

    await call("?code=abc&state=x");

    expect(exchangeCode).not.toHaveBeenCalled();
    expect(requireAdmin).not.toHaveBeenCalled();
  });

  it("`state` do admin logado, com vínculo ativo, grava o token no escritório do `state`", async () => {
    verifyGoogleOAuthState.mockReturnValue({
      ok: true,
      userId: 5,
      tenantId: "t1",
    });

    const res = await call("?code=abc&state=x");

    expect(exchangeCode).toHaveBeenCalledWith("abc", "t1");
    expect(res.headers.get("location")).toContain("google=ok");
  });
});

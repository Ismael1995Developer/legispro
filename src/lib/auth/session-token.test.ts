/**
 * SEC-002 (docs/reliability/SECURITY.md) — regressão: token de finalidade
 * errada nunca vale como sessão, e sessão nunca vale como state do OAuth.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

const userMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: userMock } }));
vi.mock("@/lib/permissions/repository", () => ({
  getEffectivePermissions: vi.fn(),
  countActiveUsersManagers: vi.fn(),
}));
const cookieStoreMock = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStoreMock),
}));

const SECRET = "segredo-de-teste-sec-002-32-bytes-ou-mais";

const {
  signSessionJwt,
  verifySessionJwt,
  LEGACY_SESSION_SUNSET,
  LEGACY_SESSION_MAX_LIFETIME_S,
} = await import("./session-token");
const { getPurposeKey } = await import("@/lib/jwt-secret");
const { signToken, verifyToken, getSession, getCurrentUser } = await import(
  "@/lib/auth"
);
const { signGoogleOAuthState, verifyGoogleOAuthState } = await import(
  "@/lib/integracoes/google"
);
const { readSupportClaim } = await import("@/lib/platform/support-session");

const SESSION = { userId: 7, email: "admin@a.test", role: "ADMIN" };

function useCookie(value: string | undefined) {
  cookieStoreMock.get.mockImplementation((name: string) =>
    name === "blog_session" && value !== undefined ? { value } : undefined,
  );
}

describe("SEC-002 — token de sessão com finalidade explícita", () => {
  const ORIGINAL = process.env.JWT_SECRET;
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    vi.clearAllMocks();
  });
  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL;
  });

  it("sessão nova sai com typ=session, HS256 e exp, e é aceita", () => {
    const token = signToken(SESSION);
    const header = JSON.parse(
      Buffer.from(token.split(".")[0], "base64url").toString(),
    );
    expect(header.alg).toBe("HS256");
    const payload = verifyToken(token);
    expect(payload).toMatchObject({ ...SESSION, typ: "session" });
    expect(typeof payload?.exp).toBe("number");
  });

  it("o state do OAuth do Google NÃO é aceito como sessão (núcleo do SEC-002)", async () => {
    const state = signGoogleOAuthState({ id: 7, role: "ADMIN" }, "tenant-a");
    expect(verifySessionJwt(state)).toBeNull();
    expect(verifyToken(state)).toBeNull();

    useCookie(state);
    expect(await getSession()).toBeNull();
    expect(await getCurrentUser()).toBeNull();
    // Nem chega a consultar o usuário: o token cai antes.
    expect(userMock.findUnique).not.toHaveBeenCalled();
  });

  it("state no formato ANTIGO (assinado com o segredo de sessão) também é recusado", async () => {
    const legacyState = jwt.sign(
      {
        purpose: "google_calendar_oauth",
        userId: 7,
        role: "ADMIN",
        tenantId: "tenant-a",
      },
      SECRET,
      { expiresIn: 600 },
    );
    expect(verifyToken(legacyState)).toBeNull();
    useCookie(legacyState);
    expect(await getCurrentUser()).toBeNull();
  });

  it("qualquer token com `purpose` é recusado, mesmo com os campos de sessão", () => {
    const tricky = jwt.sign({ ...SESSION, purpose: "x" }, SECRET, {
      expiresIn: 600,
    });
    expect(verifyToken(tricky)).toBeNull();
  });

  it("typ diferente de session é recusado", () => {
    const other = jwt.sign({ ...SESSION, typ: "oauth_state" }, SECRET, {
      expiresIn: 600,
    });
    expect(verifyToken(other)).toBeNull();
  });

  describe("ramo LEGADO (Fase 2.1): só sessão antiga, curta e antes da data limite", () => {
    // Relógio fixo antes da data limite: o teste não quebra com o calendário.
    const BEFORE = LEGACY_SESSION_SUNSET - 7 * 86_400_000;
    const sec = (ms: number) => Math.floor(ms / 1000);
    const legacy = (lifetimeS: number, iatMs = BEFORE - 60_000) =>
      jwt.sign(
        { ...SESSION, iat: sec(iatMs), exp: sec(iatMs) + lifetimeS },
        SECRET,
      );

    it("sessão antiga (sem typ, formato completo, ≤ 10 dias) é aceita", () => {
      expect(verifySessionJwt(legacy(600), BEFORE)).toMatchObject(SESSION);
      expect(
        verifySessionJwt(legacy(LEGACY_SESSION_MAX_LIFETIME_S), BEFORE),
      ).toMatchObject(SESSION);
    });

    it("sessão antiga com vida útil acima de 10 dias é recusada", () => {
      expect(
        verifySessionJwt(legacy(LEGACY_SESSION_MAX_LIFETIME_S + 1), BEFORE),
      ).toBeNull();
    });

    it("depois da data limite nenhuma sessão antiga vale; a nova continua valendo", () => {
      const after = LEGACY_SESSION_SUNSET + 60_000;
      const stillAlive = legacy(
        LEGACY_SESSION_MAX_LIFETIME_S,
        after - 3_600_000,
      );
      expect(verifySessionJwt(stillAlive, after)).toBeNull();

      const fresh = jwt.sign(
        { ...SESSION, typ: "session", iat: sec(after), exp: sec(after) + 600 },
        SECRET,
      );
      expect(verifySessionJwt(fresh, after)).toMatchObject(SESSION);
    });

    it("state OAuth antigo é recusado mesmo dentro da janela do ramo legado", () => {
      const iat = sec(BEFORE - 60_000);
      const oldState = jwt.sign(
        {
          purpose: "google_calendar_oauth",
          userId: 7,
          role: "ADMIN",
          tenantId: "tenant-a",
          iat,
          exp: iat + 600,
        },
        SECRET,
      );
      expect(verifySessionJwt(oldState, BEFORE)).toBeNull();
      // Mesmo um state forjado COM email (formato que nunca existiu) cai
      // pelo `purpose`.
      const withEmail = jwt.sign(
        {
          purpose: "google_calendar_oauth",
          ...SESSION,
          iat,
          exp: iat + 600,
        },
        SECRET,
      );
      expect(verifySessionJwt(withEmail, BEFORE)).toBeNull();
    });
  });

  it("algoritmo diferente de HS256 é recusado (mesmo segredo)", () => {
    const hs512 = jwt.sign(SESSION, SECRET, {
      algorithm: "HS512",
      expiresIn: 600,
    });
    expect(verifyToken(hs512)).toBeNull();

    const unsigned = jwt.sign(SESSION, "", {
      algorithm: "none",
      expiresIn: 600,
    } as jwt.SignOptions);
    expect(verifyToken(unsigned)).toBeNull();
  });

  it("token sem exp é recusado; token expirado é recusado", () => {
    expect(verifyToken(jwt.sign(SESSION, SECRET))).toBeNull();
    const expired = jwt.sign(
      { ...SESSION, exp: Math.floor(Date.now() / 1000) - 10 },
      SECRET,
    );
    expect(verifyToken(expired)).toBeNull();
  });

  it("campos de sessão com tipo errado são recusados", () => {
    for (const bad of [
      { ...SESSION, userId: "7" },
      { ...SESSION, userId: 0 },
      { ...SESSION, userId: 1.5 },
      { userId: 7, role: "ADMIN" }, // sem email (formato do state antigo)
    ]) {
      expect(verifyToken(jwt.sign(bad, SECRET, { expiresIn: 600 }))).toBeNull();
    }
  });

  it("o payload de entrada não consegue trocar o typ", () => {
    const token = signSessionJwt(
      { ...SESSION, typ: "oauth_state" } as never,
      600,
    );
    expect(verifySessionJwt(token)?.typ).toBe("session");
  });
});

describe("SEC-002 — state do OAuth com chave e finalidade próprias", () => {
  const ORIGINAL = process.env.JWT_SECRET;
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
  });
  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL;
  });

  it("a chave do state é derivada e diferente do segredo de sessão", () => {
    const key = getPurposeKey("google_oauth_state");
    expect(key).not.toBe(SECRET);
    expect(getPurposeKey("google_oauth_state")).toBe(key);
  });

  it("state válido é aceito e devolve usuário e escritório", () => {
    const state = signGoogleOAuthState({ id: 7, role: "ADMIN" }, "tenant-a");
    expect(verifyGoogleOAuthState(state)).toEqual({
      ok: true,
      tenantId: "tenant-a",
      userId: 7,
    });
  });

  it("um token de SESSÃO não é aceito como state (direção inversa)", () => {
    expect(verifyGoogleOAuthState(signToken(SESSION))).toEqual({ ok: false });
  });

  it("state no formato antigo (segredo de sessão) é recusado", () => {
    const legacy = jwt.sign(
      {
        purpose: "google_calendar_oauth",
        userId: 7,
        role: "ADMIN",
        tenantId: "tenant-a",
      },
      SECRET,
      { expiresIn: 600 },
    );
    expect(verifyGoogleOAuthState(legacy)).toEqual({ ok: false });
  });

  it("state com aud, typ ou role errados, ou expirado, é recusado", () => {
    const key = getPurposeKey("google_oauth_state");
    const base = {
      purpose: "google_calendar_oauth",
      typ: "oauth_state",
      userId: 7,
      role: "ADMIN",
      tenantId: "tenant-a",
    };
    const aud = "legispro:google_calendar_oauth";
    const cases = [
      jwt.sign(base, key, { expiresIn: 600, audience: "outro" }),
      jwt.sign({ ...base, typ: "session" }, key, {
        expiresIn: 600,
        audience: aud,
      }),
      jwt.sign({ ...base, role: "AUTHOR" }, key, {
        expiresIn: 600,
        audience: aud,
      }),
      jwt.sign({ ...base, exp: Math.floor(Date.now() / 1000) - 10 }, key, {
        audience: aud,
      }),
    ];
    for (const c of cases) {
      expect(verifyGoogleOAuthState(c)).toEqual({ ok: false });
    }
  });
});

describe("SEC-002 — claim de suporte só vem de token de sessão", () => {
  const ORIGINAL = process.env.JWT_SECRET;
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
  });
  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL;
  });

  it("sessão de suporte válida devolve o claim", async () => {
    useCookie(
      signSessionJwt(
        { ...SESSION, support: { tenantId: "tenant-a", entryId: "e1" } },
        600,
      ),
    );
    expect(await readSupportClaim()).toEqual({
      tenantId: "tenant-a",
      entryId: "e1",
      demo: false,
    });
  });

  it("token de outra finalidade com `support` não vira claim de suporte", async () => {
    useCookie(
      jwt.sign(
        {
          purpose: "google_calendar_oauth",
          support: { tenantId: "tenant-a", entryId: "e1" },
        },
        SECRET,
        { expiresIn: 600 },
      ),
    );
    expect(await readSupportClaim()).toBeNull();
  });
});

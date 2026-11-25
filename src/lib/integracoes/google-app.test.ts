import { afterEach, describe, expect, it } from "vitest";
import { buildAuthUrl, googleAppCredentials } from "./google";

describe("credenciais do Google Agenda", () => {
  const prevId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const prevSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;

  afterEach(() => {
    if (prevId === undefined) delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    else process.env.GOOGLE_OAUTH_CLIENT_ID = prevId;
    if (prevSecret === undefined) delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    else process.env.GOOGLE_OAUTH_CLIENT_SECRET = prevSecret;
  });

  it("sem Client ID e Secret no ambiente, o escritório não abre o Google", () => {
    delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    expect(googleAppCredentials()).toBeNull();
    expect(buildAuthUrl("estado")).toBeNull();
  });

  it("com as duas variáveis, a autorização usa o aplicativo da plataforma", () => {
    process.env.GOOGLE_OAUTH_CLIENT_ID = "id.apps.googleusercontent.com";
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = "segredo-da-plataforma";
    const url = buildAuthUrl("estado");
    expect(url).toContain("client_id=id.apps.googleusercontent.com");
    expect(url).toContain("state=estado");
    expect(decodeURIComponent(url ?? "")).toContain(
      "/api/painel/integracoes/google/callback",
    );
    expect(url).not.toContain("segredo-da-plataforma");
  });
});

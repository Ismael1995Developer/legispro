import { describe, expect, it, vi } from "vitest";
import {
  applySubscribeInterest,
  attributionCookieScope,
  attributionSetCookie,
  buildAttributionRecord,
  buildViewContentParams,
  META_ATTRIBUTION_COOKIE,
  shouldDelaySubscribeNavigation,
  withCampaignParams,
} from "./meta-attribution";

const FBP = "fb.1.1710000000000.AbCdEf123";
const FBC = "fb.1.1710000000001.IwAR0click";

describe("atribuição do clique em Assinar", () => {
  it("guarda só UTM, fbclid e cookies reais da Meta", () => {
    const record = buildAttributionRecord({
      search:
        "?utm_source=meta&utm_medium=cpc&utm_campaign=escritorios&fbclid=IwAR0abc&cpf=529.982.247-25&token=segredo&email=ana@example.com&plano=plus",
      fbp: FBP,
      fbc: FBC,
    });
    expect(record).toEqual({
      utm_source: "meta",
      utm_medium: "cpc",
      utm_campaign: "escritorios",
      fbclid: "IwAR0abc",
      fbp: FBP,
      fbc: FBC,
    });
    expect(record).not.toHaveProperty("cpf");
    expect(record).not.toHaveProperty("token");
    expect(record).not.toHaveProperty("email");
    expect(JSON.stringify(record)).not.toContain("529");
    expect(JSON.stringify(record)).not.toContain("ana@");
  });

  it("descarta fbp inventado, CPF dentro do UTM e URL de painel", () => {
    const record = buildAttributionRecord({
      search:
        "?utm_source=52998224725&utm_content=https://legispro.test/painel/processos",
      fbp: "nao-e-cookie",
      fbc: "fb.1.1.curto",
    });
    expect(record).toEqual({});
  });

  it("no domínio autorizado o cookie é de sessão no domínio pai", () => {
    const scope = attributionCookieScope(
      "legispro.leadforgedigital.com.br",
      "production",
    );
    const cookie = attributionSetCookie(
      { utm_source: "meta", fbp: FBP },
      scope,
      true,
    );
    expect(cookie).toContain(`${META_ATTRIBUTION_COOKIE}=`);
    expect(cookie).toContain("Domain=.leadforgedigital.com.br");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain("Max-Age");
    expect(cookie).not.toContain("Expires");
    const raw = cookie!.split(";")[0].slice(META_ATTRIBUTION_COOKIE.length + 1);
    expect(JSON.parse(decodeURIComponent(raw))).toEqual({
      utm_source: "meta",
      fbp: FBP,
    });
  });

  it("host parecido não autorizado não grava em produção; em dev grava sem Domain", () => {
    expect(
      attributionCookieScope("notleadforgedigital.com.br", "production").write,
    ).toBe(false);
    expect(
      attributionSetCookie(
        { utm_source: "meta" },
        attributionCookieScope("evil.test", "production"),
        true,
      ),
    ).toBeNull();
    const dev = attributionSetCookie(
      { utm_source: "meta" },
      attributionCookieScope("localhost", "development"),
      false,
    );
    expect(dev).toContain("utm_source");
    expect(dev).not.toContain("Domain=");
  });
});

describe("ViewContent no clique", () => {
  it("sem consentimento não grava cookie e não chama a Meta", () => {
    const fbq = vi.fn();
    const result = applySubscribeInterest(
      { plano: "plus", ciclo: "monthly" },
      {
        consent: null,
        search: "?utm_source=meta",
        fbp: FBP,
        fbc: null,
        hostname: "legispro.leadforgedigital.com.br",
        nodeEnv: "production",
        secure: true,
        fbq,
      },
    );
    expect(result).toEqual({
      cookie: null,
      tracked: false,
      params: null,
      eventId: null,
    });
    expect(fbq).not.toHaveBeenCalled();
  });

  it("com consentimento mede interesse, sem valor e sem Purchase", () => {
    const fbq = vi.fn();
    const result = applySubscribeInterest(
      { plano: "basic", ciclo: "yearly" },
      {
        consent: "granted",
        search: "?utm_source=meta&cpf=52998224725",
        fbp: FBP,
        fbc: null,
        hostname: "legispro.leadforgedigital.com.br",
        nodeEnv: "production",
        secure: true,
        fbq,
      },
    );
    expect(result.tracked).toBe(true);
    expect(result.params).toEqual({
      content_name: "basic",
      content_category: "yearly",
    });
    expect(result.params).not.toHaveProperty("value");
    expect(result.params).not.toHaveProperty("currency");
    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq).toHaveBeenCalledWith("track", "ViewContent", result.params, {
      eventID: result.eventId,
    });
    expect(result.eventId).toEqual(expect.any(String));
    expect(JSON.stringify(fbq.mock.calls)).not.toContain("Purchase");
    expect(result.cookie).not.toContain("52998224725");
    expect(result.cookie).not.toContain("/assinar");
    expect(result.cookie).toContain("utm_source");
  });

  it("recusa plano ou ciclo fora da lista", () => {
    expect(
      buildViewContentParams({ plano: "free", ciclo: "monthly" }),
    ).toBeNull();
    expect(
      buildViewContentParams({ plano: "plus", ciclo: "weekly" }),
    ).toBeNull();
  });
});

describe("navegação do Assinar", () => {
  const plain = {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    target: null,
  };

  it("espera só o clique primário na mesma aba", () => {
    expect(shouldDelaySubscribeNavigation(plain)).toBe(true);
  });

  it("abre na hora com nova aba, meio, Ctrl, Cmd ou Shift", () => {
    expect(shouldDelaySubscribeNavigation({ ...plain, target: "_blank" })).toBe(
      false,
    );
    expect(shouldDelaySubscribeNavigation({ ...plain, button: 1 })).toBe(false);
    expect(shouldDelaySubscribeNavigation({ ...plain, ctrlKey: true })).toBe(
      false,
    );
    expect(shouldDelaySubscribeNavigation({ ...plain, metaKey: true })).toBe(
      false,
    );
    expect(shouldDelaySubscribeNavigation({ ...plain, shiftKey: true })).toBe(
      false,
    );
  });
});

describe("UTMs nos links de saída", () => {
  const search =
    "?utm_source=google&utm_medium=cpc&utm_campaign=oab&utm_content=a1&fbclid=IwAR0abc&email=ana@example.com";

  it("completa /testar e /assinar sem perder os parâmetros do link", () => {
    const url = new URL(
      withCampaignParams(
        "https://lf.test/assinar?produto=erp_juridico&plano=plus&ciclo=monthly",
        search,
      ),
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      produto: "erp_juridico",
      plano: "plus",
      ciclo: "monthly",
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "oab",
      utm_content: "a1",
    });
  });

  it("mantém caminho interno com âncora e não mexe no link sem campanha", () => {
    expect(withCampaignParams("/#planos", "?utm_source=google")).toBe(
      "/?utm_source=google#planos",
    );
    expect(withCampaignParams("/#planos", "?x=1")).toBe("/#planos");
    expect(withCampaignParams("/", "?utm_source=52998224725")).toBe("/");
  });
});

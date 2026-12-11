import { describe, expect, it } from "vitest";
import ruleFile from "../../../prisma/tax-rules/simples-anexo-iv.json";
import {
  parsePublishArg,
  planRuleSync,
  validateRuleFile,
  type StoredRule,
} from "./rules-sync";

const rules = validateRuleFile(ruleFile);
const v1 = rules.find((r) => r.version === 1)!;
const stored = (over: Partial<StoredRule> = {}): StoredRule => ({
  code: v1.code,
  version: v1.version,
  status: "validado",
  brackets: v1.brackets,
  validFrom: v1.validFrom,
  validTo: v1.validTo,
  legalSource: v1.legalSource,
  ...over,
});

describe("validateRuleFile", () => {
  it("aceita o arquivo versionado (v1 32,9% e v2 33%)", () => {
    expect(rules.map((r) => `${r.code}@${r.version}`)).toEqual([
      "simples_anexo_iv@1",
      "simples_anexo_iv@2",
    ]);
    expect(v1.brackets.at(-1)!.rate).toBe(32.9);
    expect(rules[1]!.brackets.at(-1)!.rate).toBe(33);
  });

  it("recusa status publicado no arquivo e versão repetida", () => {
    expect(() =>
      validateRuleFile({ rules: [{ ...v1, status: "publicado" }] }),
    ).toThrow(/publicar é outro passo/);
    expect(() => validateRuleFile({ rules: [v1, v1] })).toThrow(/repetida/);
  });

  it("recusa regra sem fonte legal ou com fim antes do início", () => {
    expect(() =>
      validateRuleFile({ rules: [{ ...v1, legalSource: " " }] }),
    ).toThrow(/fonte legal/);
    expect(() =>
      validateRuleFile({ rules: [{ ...v1, validTo: "2026-01-01" }] }),
    ).toThrow(/Fim antes/);
  });
});

describe("planRuleSync", () => {
  it("cria o que não existe e mantém o que é igual", () => {
    expect(planRuleSync([v1], [])[0]!.kind).toBe("create");
    expect(planRuleSync([v1], [stored()])[0]!.kind).toBe("unchanged");
  });

  it("atualiza versão não publicada que mudou", () => {
    expect(
      planRuleSync([v1], [stored({ legalSource: "antiga" })])[0]!.kind,
    ).toBe("update");
  });

  it("versão publicada diferente do arquivo é conflito (nunca sobrescreve)", () => {
    const changed = {
      ...v1,
      brackets: v1.brackets.map((b, i) => (i === 0 ? { ...b, rate: 5 } : b)),
    };
    const [action] = planRuleSync([changed], [stored({ status: "publicado" })]);
    expect(action!.kind).toBe("conflict");
  });

  it("versão publicada igual ao arquivo (status validado no arquivo) não muda", () => {
    expect(planRuleSync([v1], [stored({ status: "publicado" })])[0]!.kind).toBe(
      "unchanged",
    );
  });
});

describe("parsePublishArg", () => {
  it("lê código@versão", () => {
    expect(parsePublishArg("simples_anexo_iv@2")).toEqual({
      code: "simples_anexo_iv",
      version: 2,
    });
    expect(parsePublishArg("simples")).toBeNull();
    expect(parsePublishArg(undefined)).toBeNull();
  });
});

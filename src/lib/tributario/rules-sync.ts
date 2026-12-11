/**
 * Sincronização do arquivo de regras (prisma/tax-rules/*.json) com
 * TaxRuleSet — plano puro, sem banco. Versão PUBLICADA nunca muda: se o
 * arquivo divergir dela, é conflito (corrija criando nova versão).
 * Publicar exige versão já `validado`.
 */
import { parseBrackets, type TaxBracket } from "./simples";

export interface RuleFileItem {
  code: string;
  version: number;
  regime: string;
  annex?: string | null;
  tax: string;
  uf?: string | null;
  municipality?: string | null;
  base: string;
  legalSource: string;
  validFrom: string;
  validTo: string | null;
  status: "rascunho" | "validado";
  apportionment?: unknown;
  brackets: TaxBracket[];
  notes?: string | null;
}

export interface StoredRule {
  code: string;
  version: number;
  status: string;
  brackets: unknown;
  validFrom: string;
  validTo: string | null;
  legalSource: string;
}

export type SyncAction =
  | { kind: "create"; rule: RuleFileItem }
  | { kind: "update"; rule: RuleFileItem }
  | { kind: "unchanged"; code: string; version: number }
  | { kind: "conflict"; code: string; version: number; reason: string };

const sameRule = (a: RuleFileItem, b: StoredRule) =>
  JSON.stringify(parseBrackets(a.brackets)) === JSON.stringify(b.brackets) &&
  a.validFrom === b.validFrom &&
  (a.validTo ?? null) === (b.validTo ?? null) &&
  a.legalSource === b.legalSource;

export function validateRuleFile(raw: unknown): RuleFileItem[] {
  const rules = (raw as { rules?: unknown })?.rules;
  if (!Array.isArray(rules)) throw new Error("Arquivo sem lista `rules`");
  const seen = new Set<string>();
  return rules.map((item) => {
    const r = item as RuleFileItem;
    const key = `${r.code}@${r.version}`;
    if (!r.code || !Number.isInteger(r.version) || r.version < 1)
      throw new Error(`Regra sem código/versão: ${key}`);
    if (seen.has(key)) throw new Error(`Regra repetida no arquivo: ${key}`);
    seen.add(key);
    if (!r.legalSource?.trim())
      throw new Error(`Regra sem fonte legal: ${key}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.validFrom))
      throw new Error(`Vigência inválida: ${key}`);
    if (r.validTo && r.validTo < r.validFrom)
      throw new Error(`Fim antes do início: ${key}`);
    if (r.status !== "rascunho" && r.status !== "validado")
      throw new Error(
        `Status do arquivo deve ser rascunho ou validado (publicar é outro passo): ${key}`,
      );
    return { ...r, brackets: parseBrackets(r.brackets) };
  });
}

export function planRuleSync(
  file: readonly RuleFileItem[],
  stored: readonly StoredRule[],
): SyncAction[] {
  const byKey = new Map(stored.map((s) => [`${s.code}@${s.version}`, s]));
  return file.map((rule): SyncAction => {
    const current = byKey.get(`${rule.code}@${rule.version}`);
    if (!current) return { kind: "create", rule };
    if (
      sameRule(rule, current) &&
      (current.status === "publicado" || current.status === rule.status)
    )
      return { kind: "unchanged", code: rule.code, version: rule.version };
    if (current.status === "publicado")
      return {
        kind: "conflict",
        code: rule.code,
        version: rule.version,
        reason: "Versão publicada difere do arquivo: crie uma nova versão.",
      };
    return { kind: "update", rule };
  });
}

export function parsePublishArg(
  value: string | undefined,
): { code: string; version: number } | null {
  const match = /^([a-z0-9_]+)@(\d+)$/.exec(value ?? "");
  return match ? { code: match[1]!, version: Number(match[2]) } : null;
}

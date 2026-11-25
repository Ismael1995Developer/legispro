/**
 * Modelos de checklist da ação. Os três primeiros são sugestão do produto.
 * Os criados no escritório ficam só neste navegador até existir a API
 * descrita em docs/acoes-ia-e-checklist.md.
 */

export interface ChecklistModel {
  id: string;
  name: string;
  items: readonly string[];
}

export const CHECKLIST_PRESETS: readonly ChecklistModel[] = [
  {
    id: "preset-peticao-inicial",
    name: "Petição inicial",
    items: [
      "Conferir documentos e qualificação do cliente",
      "Montar o relato dos fatos",
      "Juntar provas e cálculos dos pedidos",
      "Revisar a peça antes do protocolo",
      "Protocolar e guardar o comprovante",
    ],
  },
  {
    id: "preset-audiencia",
    name: "Audiência",
    items: [
      "Confirmar data, hora e local da pauta",
      "Preparar o cliente e as testemunhas",
      "Organizar provas e a procuração",
      "Registrar o que foi decidido na audiência",
    ],
  },
  {
    id: "preset-acordo",
    name: "Acordo",
    items: [
      "Conferir valores e condições",
      "Redigir a minuta e colher a ciência das partes",
      "Lançar o acordo no financeiro",
      "Acompanhar o pagamento",
    ],
  },
];

const STORAGE_KEY = "legispro.acao.checklist-models";

export function loadCustomChecklistModels(): ChecklistModel[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const model = entry as { id?: unknown; name?: unknown; items?: unknown };
      if (typeof model.id !== "string" || typeof model.name !== "string") {
        return [];
      }
      const items = Array.isArray(model.items)
        ? model.items.filter((item): item is string => typeof item === "string")
        : [];
      if (!model.name.trim() || items.length === 0) return [];
      return [{ id: model.id, name: model.name.trim(), items }];
    });
  } catch {
    return [];
  }
}

export function saveCustomChecklistModel(
  name: string,
  items: readonly string[],
): ChecklistModel[] {
  const next: ChecklistModel = {
    id: `custom-${Date.now()}`,
    name: name.trim(),
    items: items.map((item) => item.trim()).filter(Boolean),
  };
  const models = [...loadCustomChecklistModels(), next];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(models));
  return models;
}

export function removeCustomChecklistModel(id: string): ChecklistModel[] {
  const models = loadCustomChecklistModels().filter((model) => model.id !== id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(models));
  return models;
}

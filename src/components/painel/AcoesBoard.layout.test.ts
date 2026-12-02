import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const board = readFileSync(
  join(process.cwd(), "src/components/painel/AcoesBoard.tsx"),
  "utf8",
);
const shell = readFileSync(
  join(process.cwd(), "src/components/painel/PanelShell.tsx"),
  "utf8",
);
const processos = readFileSync(
  join(process.cwd(), "src/components/painel/ProcessosList.tsx"),
  "utf8",
);
const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("FQ-008 — AcoesBoard altura via shell", () => {
  it("não calcula altura com 100dvh na página do quadro", () => {
    expect(board).not.toMatch(/h-\[calc\(100dvh/);
    expect(board).toContain("flex-1");
    expect(board).toContain("data-preserve-flex-height");
  });

  it("main do PanelShell propaga altura com flex-col", () => {
    expect(shell).toMatch(/id="main-content"[\s\S]*flex-col/);
  });
});

describe("A5.1C — quadro preso à janela, sem esticar a página", () => {
  it("o quadro marca a tela e o CSS prende o shell à altura da janela", () => {
    expect(board).toContain("data-board-viewport");
    expect(css).toMatch(
      /\[data-panel-shell\]\[data-preserve-flex-height\]\.flex\.flex-col:has\(\s*\[data-board-viewport\]\s*\)\s*\{[^}]*height:\s*100dvh !important/,
    );
    expect(css).toMatch(
      /\[data-panel-shell\]:has\(\[data-board-viewport\]\) #main-content\s*\{[^}]*overflow-y:\s*auto/,
    );
  });

  it("só a lista de cards rola: o cabeçalho da etapa fica fora dela", () => {
    const column = readFileSync(
      join(process.cwd(), "src/components/painel/acoes/KanbanStageColumn.tsx"),
      "utf8",
    );
    expect(column).toMatch(
      /<StageColumnHeader[\s\S]*<ul[\s\S]*overflow-y-auto/,
    );
    expect(column).not.toMatch(/<section[^>]*overflow-y-auto/);
  });
});

describe("FQ-009 — ProcessosList overflow local", () => {
  it("filtros e tabela usam min-w-0 e scroll horizontal local", () => {
    expect(processos).toContain("min-w-0");
    expect(processos).toContain("overflow-x-auto");
    expect(processos).toContain("overscroll-x-contain");
    expect(processos).toContain("min-w-[40rem]");
  });
});

describe("FQ-007 — overflow-x no mobile", () => {
  it("usa clip em vez de hidden no html/body", () => {
    expect(css).toMatch(/overflow-x:\s*clip/);
    expect(css).not.toMatch(/html,\s*body\s*\{\s*overflow-x:\s*hidden/);
  });
});

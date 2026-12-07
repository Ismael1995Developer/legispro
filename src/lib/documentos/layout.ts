/**
 * Diagramação do documento: transforma o texto já resolvido + formatação +
 * identidade visual em páginas A4 com elementos posicionados (texto, imagem,
 * fio). É a FONTE ÚNICA da prévia e do PDF:
 *
 *  - `pdf.ts` desenha estes elementos com o jsPDF;
 *  - `DocumentPreview` desenha os MESMOS elementos em SVG.
 *
 * Quebra de linha, quebra de página, cabeçalho, rodapé e assinaturas são
 * decididos aqui, uma vez, com a métrica de fonte do próprio jsPDF (passada
 * como `TextMeasurer`). Por isso a prévia não "acha" onde a página quebra:
 * ela mostra exatamente onde o PDF vai quebrar.
 *
 * Coordenadas em pontos (1/72"), origem no canto superior esquerdo; `y` de
 * texto é a linha de base (igual no jsPDF e no SVG).
 */
import type { PdfFontFamily, DocumentFormatOptions } from "./format-options";
import {
  LOGO_MAX_HEIGHT_PT,
  LOGO_MAX_WIDTH_RATIO,
  MM_TO_PT,
  type DocumentBranding,
} from "./branding";
import { fullAddress, type OfficeIdentity } from "./identidade";
import { fitInBox } from "./logo-image";
import { toPdfSafeText } from "./pdf-text";

export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

export type FontStyle = "normal" | "bold";

export interface TextMeasurer {
  /** Largura em pt do texto (já seguro para PDF) na fonte/tamanho dados. */
  width(
    text: string,
    font: PdfFontFamily,
    style: FontStyle,
    size: number,
  ): number;
}

export interface TextElement {
  kind: "text";
  text: string;
  /** Início do texto (o alinhamento já foi resolvido aqui). */
  x: number;
  /** Linha de base. */
  y: number;
  /** Largura medida — a prévia força o SVG a ocupar exatamente isto. */
  width: number;
  font: PdfFontFamily;
  style: FontStyle;
  size: number;
  /** Cinza 0–255. */
  gray: number;
  /** Trecho `{{variavel}}` sem valor: destacado na prévia. */
  pending?: boolean;
  /** Aviso de minuta (vermelho). */
  warning?: boolean;
}

export interface ImageElement {
  kind: "image";
  role: "logo" | "watermark";
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

export interface RuleElement {
  kind: "rule";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  gray: number;
  thickness: number;
}

export type LayoutElement = TextElement | ImageElement | RuleElement;

export interface LayoutPage {
  number: number;
  /** Marca-d'água (por baixo de tudo). */
  watermark: ImageElement[];
  /** Timbrado: logotipo, nome, detalhes, fio e aviso de minuta. */
  header: LayoutElement[];
  /** Texto do documento. */
  content: LayoutElement[];
  /** Contato e numeração. */
  footer: LayoutElement[];
  /** Área do corpo (para teste: nada do conteúdo pode sair dela). */
  body: { top: number; bottom: number; left: number; right: number };
}

/** Todos os elementos da página na ordem de desenho (PDF e SVG). */
export function pageElements(page: LayoutPage): LayoutElement[] {
  return [...page.watermark, ...page.header, ...page.content, ...page.footer];
}

export interface DocumentLayout {
  width: number;
  height: number;
  pages: LayoutPage[];
}

export interface LayoutInput {
  /** Texto final (ou de prévia, com `{{marcadores}}` pendentes). */
  content: string;
  format: DocumentFormatOptions;
  branding: DocumentBranding;
  /** Identidade usada no cabeçalho e no rodapé. */
  identity: OfficeIdentity;
  /** Dimensões intrínsecas do logotipo do escritório (px), se houver. */
  logo: { width: number; height: number } | null;
  /** Minuta: marca "MINUTA" em toda página. */
  draft?: boolean;
}

const PLACEHOLDER = /\{\{\s*\w+\s*\}\}/g;
const SIGNATURE_LINE = /^\s*_{8,}\s*$/;
const BODY_GRAY = 20;
const MUTED_GRAY = 95;
const RULE_GRAY = 200;

/* ------------------------------------------------------------------ */
/* Classificação das linhas do conteúdo                                */
/* ------------------------------------------------------------------ */

type BlockKind = "title" | "heading" | "paragraph" | "signature" | "blank";

interface Block {
  kind: BlockKind;
  /** Uma linha do conteúdo (parágrafo) ou várias (assinatura). */
  lines: string[];
}

/** Linha toda em maiúsculas e curta: título de cláusula/seção. */
export function isHeadingLine(line: string): boolean {
  const t = line.trim();
  if (t.length < 3 || t.length > 90) return false;
  if (t.replace(PLACEHOLDER, "") !== t) return false;
  if (!/\p{Lu}/u.test(t) || /\p{Ll}/u.test(t)) return false;
  return !/[.;,]$/.test(t);
}

/**
 * Quebra o conteúdo em blocos. Cada linha do texto é um parágrafo (regra
 * histórica dos modelos); linha em branco dá espaço; uma linha de
 * sublinhados abre um bloco de assinatura que leva junto as linhas seguintes
 * (nome, OAB, papel) e NUNCA é dividido entre páginas.
 */
export function splitBlocks(content: string): Block[] {
  const lines = content.split("\n");
  const blocks: Block[] = [];
  let seenText = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+$/, "");
    if (line.trim() === "") {
      blocks.push({ kind: "blank", lines: [] });
      continue;
    }
    if (SIGNATURE_LINE.test(line)) {
      const sig = [line.trim()];
      while (
        i + 1 < lines.length &&
        lines[i + 1].trim() !== "" &&
        !SIGNATURE_LINE.test(lines[i + 1]) &&
        sig.length < 5
      ) {
        i++;
        sig.push(lines[i].trim());
      }
      blocks.push({ kind: "signature", lines: sig });
      seenText = true;
      continue;
    }
    const heading = isHeadingLine(line);
    blocks.push({
      kind: heading ? (seenText ? "heading" : "title") : "paragraph",
      lines: [line],
    });
    seenText = true;
  }
  return blocks;
}

/* ------------------------------------------------------------------ */
/* Quebra de linha                                                     */
/* ------------------------------------------------------------------ */

/** Quebra gulosa por palavra; palavra maior que a linha é partida. */
export function wrapText(
  text: string,
  measure: (s: string) => number,
  firstWidth: number,
  width: number,
): string[] {
  const words = text.trim().split(/ +/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  const limit = () => (lines.length === 0 ? firstWidth : width);

  const pushWord = (word: string) => {
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= limit()) {
      current = candidate;
      return;
    }
    if (current) {
      lines.push(current);
      current = "";
    }
    if (measure(word) <= limit()) {
      current = word;
      return;
    }
    // Palavra sozinha não cabe (URL, sequência de sublinhados): parte.
    let chunk = "";
    for (const ch of word) {
      if (chunk && measure(chunk + ch) > limit()) {
        lines.push(chunk);
        chunk = "";
      }
      chunk += ch;
    }
    current = chunk;
  };

  for (const word of words) pushWord(word);
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

/* ------------------------------------------------------------------ */
/* Diagramação                                                         */
/* ------------------------------------------------------------------ */

interface VisualLine {
  text: string;
  style: FontStyle;
  size: number;
  align: "left" | "center" | "justify" | "right";
  /** Recuo da linha (pt). */
  indent: number;
  /** Última linha do parágrafo (não justifica). */
  last: boolean;
  lineHeight: number;
}

interface VisualBlock {
  kind: BlockKind;
  lines: VisualLine[];
  /** Espaço depois do bloco. */
  after: number;
}

/**
 * Fecho do documento: a sequência final de blocos de assinatura e, antes
 * dela, até dois parágrafos (fórmula de encerramento e "local, data"), sem
 * atravessar títulos. `null` quando o documento não termina em assinaturas.
 */
function closingGroup(
  visual: VisualBlock[],
  linesHeight: (lines: VisualLine[]) => number,
): {
  start: number;
  firstSignature: number;
  height: number;
  signaturesHeight: number;
} | null {
  let last = visual.length - 1;
  while (last >= 0 && visual[last].kind === "blank") last--;
  if (last < 0 || visual[last].kind !== "signature") return null;
  let firstSignature = last;
  for (let i = last - 1; i >= 0; i--) {
    if (visual[i].kind === "signature") firstSignature = i;
    else if (visual[i].kind !== "blank") break;
  }
  let start = firstSignature;
  let paragraphs = 0;
  for (let i = firstSignature - 1; i >= 0 && paragraphs < 2; i--) {
    if (visual[i].kind === "blank") continue;
    if (visual[i].kind !== "paragraph") break;
    start = i;
    paragraphs++;
  }
  const span = (from: number) =>
    visual
      .slice(from, last + 1)
      .reduce((sum, v) => sum + linesHeight(v.lines) + v.after, 0);
  return {
    start,
    firstSignature,
    height: span(start),
    signaturesHeight: span(firstSignature),
  };
}

export function layoutDocument(
  input: LayoutInput,
  measurer: TextMeasurer,
): DocumentLayout {
  const { format, branding } = input;
  const font = format.fontFamily;
  const W = A4_WIDTH_PT;
  const H = A4_HEIGHT_PT;
  const left = branding.margins.left * MM_TO_PT;
  const right = W - branding.margins.right * MM_TO_PT;
  const top = branding.margins.top * MM_TO_PT;
  const bottom = H - branding.margins.bottom * MM_TO_PT;
  const contentWidth = right - left;

  const measure = (text: string, style: FontStyle, size: number) =>
    measurer.width(text, font, style, size);

  const header = buildHeader(input, measurer, left, right, top);
  const footerReserve = footerHeight(input, measurer, contentWidth);

  const bodyTopFor = (pageNumber: number) =>
    header && (pageNumber === 1 || branding.header.allPages)
      ? header.bottom + 20
      : top + (input.draft ? 12 : 0);
  const bodyBottom = footerReserve > 0 ? bottom - footerReserve - 14 : bottom;

  const bodyLH = format.bodyFontSize * format.lineHeight;
  const paragraphExtra = bodyLH * format.paragraphSpacing;

  /* ---- blocos visuais ---- */
  const content = toPdfSafeText(input.content);
  const visual: VisualBlock[] = [];
  for (const block of splitBlocks(content)) {
    if (block.kind === "blank") {
      visual.push({ kind: "blank", lines: [], after: bodyLH + paragraphExtra });
      continue;
    }
    if (block.kind === "signature") {
      const lines: VisualLine[] = block.lines.map((t, i) => ({
        text: t,
        style: "normal",
        size: format.bodyFontSize,
        align: "left",
        indent: 0,
        last: true,
        lineHeight: i === 0 ? bodyLH * 1.1 : bodyLH,
      }));
      // Linha longa (nome + OAB) quebra dentro do próprio bloco.
      const wrapped: VisualLine[] = [];
      for (const l of lines) {
        for (const piece of wrapText(
          l.text,
          (s) => measure(s, "normal", l.size),
          contentWidth,
          contentWidth,
        )) {
          wrapped.push({ ...l, text: piece });
        }
      }
      visual.push({ kind: "signature", lines: wrapped, after: paragraphExtra });
      continue;
    }
    const isTitle = block.kind === "title";
    const isHeading = block.kind === "heading";
    const size = isTitle ? format.titleFontSize : format.bodyFontSize;
    const style: FontStyle = isTitle
      ? format.boldTitle
        ? "bold"
        : "normal"
      : isHeading
        ? "bold"
        : "normal";
    const align: VisualLine["align"] = isTitle
      ? "center"
      : isHeading
        ? format.textAlign === "center"
          ? "center"
          : "left"
        : format.textAlign;
    const indent =
      !isTitle && !isHeading && format.textAlign !== "center"
        ? format.firstLineIndent
        : 0;
    const lh = isTitle ? size * 1.35 : bodyLH;
    const pieces = wrapText(
      block.lines[0],
      (s) => measure(s, style, size),
      contentWidth - indent,
      contentWidth,
    );
    visual.push({
      kind: block.kind,
      lines: pieces.map((text, i) => ({
        text,
        style,
        size,
        align,
        indent: i === 0 ? indent : 0,
        last: i === pieces.length - 1,
        lineHeight: lh,
      })),
      after: isTitle ? bodyLH * 0.9 : paragraphExtra,
    });
  }

  /* ---- paginação ---- */
  const pages: LayoutPage[] = [];
  let page: LayoutPage;
  let y = 0;
  let bodyTop = 0;
  let pageHasBody = false;

  const newPage = () => {
    const number = pages.length + 1;
    bodyTop = bodyTopFor(number);
    page = {
      number,
      watermark: [],
      header: [],
      content: [],
      footer: [],
      body: { top: bodyTop, bottom: bodyBottom, left, right },
    };
    pages.push(page);
    y = bodyTop;
    pageHasBody = false;
  };
  newPage();

  const roomFor = (h: number) => y + h <= bodyBottom + 0.01;
  const linesHeight = (lines: VisualLine[]) =>
    lines.reduce((sum, l) => sum + l.lineHeight, 0);

  const drawLine = (line: VisualLine) => {
    const baseline = y + line.size * 0.8 + (line.lineHeight - line.size) / 2;
    emitLine(page!.content, line, baseline, left, contentWidth, font, measure);
    y += line.lineHeight;
    pageHasBody = true;
  };

  const closing = closingGroup(visual, linesHeight);

  for (let b = 0; b < visual.length; b++) {
    const block = visual[b];
    if (closing) {
      // Fecho (fórmula final, local/data e assinaturas) junto: página só com
      // assinatura poderia ser anexada a outro texto. Se o fecho inteiro for
      // grande demais, ao menos as assinaturas ficam juntas.
      const fullPage = bodyBottom - bodyTopFor(pages.length + 1);
      const keep =
        b === closing.start && closing.height <= fullPage * 0.6
          ? closing.height
          : b === closing.firstSignature
            ? closing.signaturesHeight
            : 0;
      if (keep > 0 && !roomFor(keep) && pageHasBody && keep <= fullPage) {
        newPage();
      }
    }
    if (block.kind === "blank") {
      // Espaço no topo da página não faz sentido: some.
      if (pageHasBody) y = Math.min(y + block.after, bodyBottom);
      continue;
    }

    const total = linesHeight(block.lines);
    const fullPage = bodyBottom - bodyTopFor(pages.length + 1);

    if (block.kind === "signature") {
      // Inteiro na mesma página: nunca uma linha de assinatura sozinha.
      if (!roomFor(total) && pageHasBody && total <= fullPage) newPage();
    } else if (block.kind === "heading" || block.kind === "title") {
      // Título (do documento ou de cláusula) vai inteiro e leva junto pelo
      // menos 2 linhas do texto seguinte, contando o espaço entre eles.
      let gap = block.after;
      let next: VisualBlock | undefined;
      for (let n = b + 1; n < visual.length; n++) {
        if (visual[n].kind !== "blank") {
          next = visual[n];
          break;
        }
        gap += visual[n].after;
      }
      const nextLines = next ? next.lines.slice(0, 2) : [];
      const need = total + gap + linesHeight(nextLines);
      if (!roomFor(need) && pageHasBody && need <= fullPage) newPage();
    } else if (block.lines.length > 1) {
      // Órfã: não deixa só a 1ª linha do parágrafo no pé da página.
      const firstTwo = linesHeight(block.lines.slice(0, 2));
      if (!roomFor(firstTwo) && pageHasBody) newPage();
    }

    for (let i = 0; i < block.lines.length; i++) {
      const line = block.lines[i];
      const remaining = block.lines.length - i;
      if (!roomFor(line.lineHeight)) {
        newPage();
      } else if (
        block.kind === "paragraph" &&
        remaining === 2 &&
        i > 0 &&
        !roomFor(line.lineHeight + block.lines[i + 1].lineHeight)
      ) {
        // Viúva: não deixa a última linha sozinha na página seguinte.
        newPage();
      }
      drawLine(line);
    }
    y += block.after;
  }

  /* ---- cabeçalho, rodapé, marca-d'água e minuta ---- */
  const total = pages.length;
  for (const p of pages) {
    const watermark = buildWatermark(
      input,
      left,
      right,
      p.body.top,
      p.body.bottom,
    );
    if (watermark) p.watermark.push(watermark);
    if (header && (p.number === 1 || branding.header.allPages)) {
      p.header.push(...header.elements);
    }
    if (input.draft) {
      const label = "MINUTA — revise os campos pendentes antes de emitir";
      const size = 7.5;
      const width = measurer.width(label, "helvetica", "bold", size);
      p.header.push({
        kind: "text",
        text: label,
        x: right - width,
        y: Math.max(14, top - 8),
        width,
        font: "helvetica",
        style: "bold",
        size,
        gray: 0,
        warning: true,
      });
    }
    p.footer.push(
      ...buildFooter(input, measurer, left, right, bottom, p.number, total),
    );
  }

  return { width: W, height: H, pages };
}

/** Emite uma linha do corpo, resolvendo alinhamento e justificação. */
function emitLine(
  out: LayoutElement[],
  line: VisualLine,
  baseline: number,
  left: number,
  contentWidth: number,
  font: PdfFontFamily,
  measure: (text: string, style: FontStyle, size: number) => number,
) {
  const m = (s: string) => measure(s, line.style, line.size);
  const usable = contentWidth - line.indent;
  const startX = left + line.indent;
  const base = {
    kind: "text" as const,
    y: baseline,
    font,
    style: line.style,
    size: line.size,
    gray: BODY_GRAY,
  };

  const words = line.text.split(/ +/).filter(Boolean);
  if (line.align === "justify" && !line.last && words.length > 1) {
    const widths = words.map(m);
    const gap =
      (usable - widths.reduce((a, b) => a + b, 0)) / (words.length - 1);
    // Linha "frouxa" demais (palavra longa empurrou a próxima): não estica.
    if (gap <= m(" ") * 4) {
      let x = startX;
      words.forEach((word, i) => {
        out.push({
          ...base,
          text: word,
          x,
          width: widths[i],
          pending: hasPlaceholder(word),
        });
        x += widths[i] + gap;
      });
      return;
    }
  }

  const width = m(line.text);
  const x =
    line.align === "center"
      ? left + (contentWidth - width) / 2
      : line.align === "right"
        ? left + contentWidth - width
        : startX;
  pushRuns(out, line.text, x, base, m);
}

function hasPlaceholder(text: string): boolean {
  return /\{\{\s*\w+\s*\}\}/.test(text);
}

/** Separa `{{pendente}}` do texto ao redor, para a prévia destacar. */
function pushRuns(
  out: LayoutElement[],
  text: string,
  x: number,
  base: Omit<TextElement, "text" | "x" | "width">,
  m: (s: string) => number,
) {
  if (!hasPlaceholder(text)) {
    out.push({ ...base, text, x, width: m(text) });
    return;
  }
  const parts = text.split(/(\{\{\s*\w+\s*\}\})/);
  let cursor = x;
  for (const part of parts) {
    if (!part) continue;
    const w = m(part);
    out.push({
      ...base,
      text: part,
      x: cursor,
      width: w,
      pending: hasPlaceholder(part),
    });
    cursor += w;
  }
}

/* ------------------------------------------------------------------ */
/* Cabeçalho                                                           */
/* ------------------------------------------------------------------ */

interface HeaderBox {
  elements: LayoutElement[];
  bottom: number;
}

/** Linhas de texto do cabeçalho (nome e detalhes), já filtradas. */
export function headerTexts(
  identity: OfficeIdentity,
  branding: DocumentBranding,
): { name: string; details: string } {
  const name = branding.header.showOfficeName ? identity.name.trim() : "";
  const details = branding.header.showDetails
    ? [
        identity.lawyerName,
        identity.oab,
        identity.cnpj ? `CNPJ ${identity.cnpj}` : "",
      ]
        .map((s) => s.trim())
        .filter(Boolean)
        .join("  •  ")
    : "";
  return { name, details };
}

function buildHeader(
  input: LayoutInput,
  measurer: TextMeasurer,
  left: number,
  right: number,
  top: number,
): HeaderBox | null {
  const { branding } = input;
  const width = right - left;
  const texts = headerTexts(input.identity, branding);
  const name = toPdfSafeText(texts.name);
  const details = toPdfSafeText(texts.details);
  const logo = branding.showLogo && input.logo ? input.logo : null;
  if (!logo && !name && !details) return null; // documento limpo

  const nameSize = 12;
  const detailSize = 8.5;
  const nameLH = nameSize * 1.25;
  const detailLH = detailSize * 1.35;

  const logoBox = logo
    ? fitInBox(
        logo.width,
        logo.height,
        width * LOGO_MAX_WIDTH_RATIO,
        LOGO_MAX_HEIGHT_PT[branding.logoSize],
      )
    : null;

  const align = branding.logoAlign;
  const sideBySide = Boolean(logoBox) && align !== "center";
  const gap = 14;
  const textWidth = sideBySide ? width - logoBox!.width - gap : width;

  const wrapMax = (text: string, style: FontStyle, size: number) =>
    text
      ? wrapText(
          text,
          (s) => measurer.width(s, "helvetica", style, size),
          textWidth,
          textWidth,
        ).slice(0, 2)
      : [];
  const nameLines = wrapMax(name, "bold", nameSize);
  const detailLines = wrapMax(details, "normal", detailSize);
  const textHeight = nameLines.length * nameLH + detailLines.length * detailLH;

  const elements: LayoutElement[] = [];
  let blockHeight: number;
  let textTop: number;
  let textLeft = left;
  let textAlign: "left" | "center" | "right" = align;

  if (logoBox && sideBySide) {
    blockHeight = Math.max(logoBox.height, textHeight);
    const logoX = align === "left" ? left : right - logoBox.width;
    elements.push({
      kind: "image",
      role: "logo",
      x: logoX,
      y: top + (blockHeight - logoBox.height) / 2,
      width: logoBox.width,
      height: logoBox.height,
      opacity: 1,
    });
    textTop = top + (blockHeight - textHeight) / 2;
    textLeft = align === "left" ? left + logoBox.width + gap : left;
    // Texto encostado no logotipo: à esquerda dele quando o logo está à direita.
    textAlign = align === "left" ? "left" : "right";
  } else if (logoBox) {
    elements.push({
      kind: "image",
      role: "logo",
      x: left + (width - logoBox.width) / 2,
      y: top,
      width: logoBox.width,
      height: logoBox.height,
      opacity: 1,
    });
    textTop = top + logoBox.height + (textHeight > 0 ? 8 : 0);
    blockHeight = textTop - top + textHeight;
    textAlign = "center";
  } else {
    textTop = top;
    blockHeight = textHeight;
  }

  let ty = textTop;
  const pushHeaderLine = (
    text: string,
    style: FontStyle,
    size: number,
    lh: number,
    gray: number,
  ) => {
    const w = measurer.width(text, "helvetica", style, size);
    const x =
      textAlign === "center"
        ? textLeft + (textWidth - w) / 2
        : textAlign === "right"
          ? textLeft + textWidth - w
          : textLeft;
    elements.push({
      kind: "text",
      text,
      x,
      y: ty + size * 0.8 + (lh - size) / 2,
      width: w,
      font: "helvetica",
      style,
      size,
      gray,
    });
    ty += lh;
  };
  for (const l of nameLines) pushHeaderLine(l, "bold", nameSize, nameLH, 25);
  for (const l of detailLines)
    pushHeaderLine(l, "normal", detailSize, detailLH, MUTED_GRAY);

  const ruleY = top + blockHeight + 8;
  elements.push({
    kind: "rule",
    x1: left,
    y1: ruleY,
    x2: right,
    y2: ruleY,
    gray: RULE_GRAY,
    thickness: 0.6,
  });
  return { elements, bottom: ruleY };
}

/* ------------------------------------------------------------------ */
/* Rodapé                                                              */
/* ------------------------------------------------------------------ */

const FOOTER_SIZE = 7.5;
const FOOTER_LH = FOOTER_SIZE * 1.4;

/** Texto de contato do rodapé (endereço, telefone, e-mail). */
export function footerContact(
  identity: OfficeIdentity,
  branding: DocumentBranding,
): string {
  if (!branding.footer.showContact) return "";
  return [fullAddress(identity), identity.phone, identity.email]
    .map((s) => s.trim())
    .filter(Boolean)
    .join("  •  ");
}

function contactLines(
  input: LayoutInput,
  measurer: TextMeasurer,
  width: number,
): string[] {
  const contact = toPdfSafeText(footerContact(input.identity, input.branding));
  if (!contact) return [];
  return wrapText(
    contact,
    (s) => measurer.width(s, "helvetica", "normal", FOOTER_SIZE),
    width,
    width,
  ).slice(0, 2);
}

/** Altura reservada ao rodapé (0 = sem rodapé). Igual em toda página. */
function footerHeight(
  input: LayoutInput,
  measurer: TextMeasurer,
  width: number,
): number {
  const lines = contactLines(input, measurer, width - 70).length;
  // O número de página ocupa uma linha só quando não há contato.
  const rows =
    lines > 0 ? lines : input.branding.footer.showPageNumbers ? 1 : 0;
  return rows > 0 ? rows * FOOTER_LH + 8 : 0;
}

function buildFooter(
  input: LayoutInput,
  measurer: TextMeasurer,
  left: number,
  right: number,
  bottom: number,
  pageNumber: number,
  totalPages: number,
): LayoutElement[] {
  const width = right - left;
  const lines = contactLines(input, measurer, width - 70);
  const showNumber = input.branding.footer.showPageNumbers && totalPages > 1;
  const rows = lines.length > 0 ? lines.length : showNumber ? 1 : 0;
  if (rows === 0) return [];

  const elements: LayoutElement[] = [];
  const blockTop = bottom - rows * FOOTER_LH;
  if (lines.length > 0) {
    elements.push({
      kind: "rule",
      x1: left,
      y1: blockTop - 8,
      x2: right,
      y2: blockTop - 8,
      gray: RULE_GRAY,
      thickness: 0.6,
    });
  }
  lines.forEach((text, i) => {
    const w = measurer.width(text, "helvetica", "normal", FOOTER_SIZE);
    elements.push({
      kind: "text",
      text,
      x: left,
      y: blockTop + i * FOOTER_LH + FOOTER_SIZE,
      width: w,
      font: "helvetica",
      style: "normal",
      size: FOOTER_SIZE,
      gray: MUTED_GRAY,
    });
  });
  if (showNumber) {
    const label = `Página ${pageNumber} de ${totalPages}`;
    const w = measurer.width(label, "helvetica", "normal", FOOTER_SIZE);
    elements.push({
      kind: "text",
      text: label,
      x: right - w,
      y: blockTop + (rows - 1) * FOOTER_LH + FOOTER_SIZE,
      width: w,
      font: "helvetica",
      style: "normal",
      size: FOOTER_SIZE,
      gray: MUTED_GRAY,
    });
  }
  return elements;
}

/* ------------------------------------------------------------------ */
/* Marca-d'água                                                        */
/* ------------------------------------------------------------------ */

function buildWatermark(
  input: LayoutInput,
  left: number,
  right: number,
  bodyTop: number,
  bodyBottom: number,
): ImageElement | null {
  const { branding, logo } = input;
  if (!branding.watermark.enabled || !logo) return null;
  const areaW = right - left;
  const areaH = bodyBottom - bodyTop;
  const box = fitInBox(logo.width, logo.height, areaW * 0.6, areaH * 0.45);
  if (box.width === 0) return null;
  return {
    kind: "image",
    role: "watermark",
    x: left + (areaW - box.width) / 2,
    y: bodyTop + (areaH - box.height) / 2,
    width: box.width,
    height: box.height,
    opacity: branding.watermark.opacity,
  };
}

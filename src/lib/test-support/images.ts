/**
 * Imagens sintéticas e válidas para teste (logotipo do escritório): PNG de
 * verdade (decodificável pelo jsPDF e reconhecido pelo `file-type`) e um
 * cabeçalho de JPEG suficiente para ler as dimensões. Nada de imagem real.
 */
import { crc32, deflateSync } from "node:zlib";

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/**
 * PNG RGBA `width`×`height`: moldura azul-marinho, miolo dourado e uma faixa
 * diagonal — o bastante para enxergar distorção e corte na imagem renderizada.
 */
export function makePng(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  const border = Math.max(1, Math.round(Math.min(width, height) * 0.08));
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4);
    for (let x = 0; x < width; x++) {
      const edge =
        x < border || y < border || x >= width - border || y >= height - border;
      const diagonal = Math.abs(x / width - y / height) < 0.06;
      const rgba = edge
        ? [20, 40, 90, 255]
        : diagonal
          ? [20, 40, 90, 255]
          : [200, 160, 60, 255];
      row.set(rgba, 1 + x * 4);
    }
    rows.push(row);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Início de um JPEG (SOI + APP0 JFIF + SOF0) com as dimensões pedidas. */
export function makeJpegHeader(width: number, height: number): Buffer {
  const app0 = Buffer.from([
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00,
    0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  ]);
  const sof0 = Buffer.from([
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
  ]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof0]);
}

/** PNG com cabeçalho válido e dados corrompidos (não decodifica). */
export function makeCorruptPng(width: number, height: number): Buffer {
  const ok = makePng(width, height);
  const out = Buffer.from(ok);
  // Estraga o meio do IDAT, preservando assinatura e IHDR.
  for (let i = 40; i < Math.min(out.length - 12, 80); i++) out[i] = 0x00;
  return out;
}

/**
 * JPEG completo e decodificável de 64×48 (faixa azul-marinho sobre dourado),
 * gerado sinteticamente uma vez — o repositório não tem codificador JPEG.
 */
export const SYNTHETIC_JPEG_64x48 = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wgARCAAwAEADAREAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAUG/8QAFwEBAQEBAAAAAAAAAAAAAAAAAAIEBf/aAAwDAQACEAMQAAABkVIAAA0nG2gAAAAAAAAAAAAAAAAAAD//xAAXEAADAQAAAAAAAAAAAAAAAAADFABQ/9oACAEBAAEFAlDyh5Q8oeUPKHlDyh8n/8QAFxEAAwEAAAAAAAAAAAAAAAAAAhMAUP/aAAgBAwEBPwFRyjlHKOUco5Ryjyf/xAAYEQADAQEAAAAAAAAAAAAAAAADFFEAUP/aAAgBAgEBPwFoVzQrmhXNCuaFc0K5oVzQryf/xAAXEAADAQAAAAAAAAAAAAAAAAAyoQBQ/9oACAEBAAY/AgcDgcDgcDgcDyf/xAAXEAADAQAAAAAAAAAAAAAAAAAB8ABQ/9oACAEBAAE/IUhJCSEkJISQkhJDJ//aAAwDAQACAAMAAAAQbbbbAAAAAAAAAAAAAAAAAAAA/8QAFxEAAwEAAAAAAAAAAAAAAAAAYbEAUP/aAAgBAwEBPxACgKAoCgKAoCgLJ//EABgRAQADAQAAAAAAAAAAAAAAAAHR8ABQ/9oACAECAQE/EKxjVjGrGNWMasY1YxqxjVjHJ//EABcQAAMBAAAAAAAAAAAAAAAAANHwAFD/2gAIAQEAAT8QQeQeQeQeQeQeQeQfJ//Z",
  "base64",
);

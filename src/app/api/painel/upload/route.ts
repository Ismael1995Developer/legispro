import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { requireStaff } from "@/lib/auth";
import { assertActiveTenantWritable } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { rejectOversizedUpload } from "@/lib/uploads/body-limit";
import {
  checkAllowedFileType,
  IMAGE_UPLOAD_ALLOWLIST,
} from "@/lib/uploads/file-type-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["image/avif", "avif"],
]);

// Diretório de uploads (volume em produção). Relativo ao cwd do processo.
const UPLOAD_DIR = process.env.BLOG_UPLOAD_DIR || "public/uploads";

/**
 * Rodada RBAC AÇÃO+ESCOPO — upload de imagem genérico, usado antes de saber
 * o destino final (blog, e possivelmente outros módulos) — sem recurso de
 * catálogo próprio, então não dá pra checar `<recurso>:CREATE` aqui. Subiu
 * de `requireAuth()` (qualquer conta autenticada, inclusive sem NENHUM
 * cargo/permissão) para `requireStaff()` — a "permissão mínima coerente"
 * pedida pelo prompt: fecha acesso de fora da equipe interna, sem inventar
 * uma permissão de catálogo pra um recurso que não é bem uma entidade de
 * negócio. A autorização definitiva já é revalidada no destino: associar a
 * imagem a um Post exige `articles:CREATE/EDIT` (rotas de blog), por
 * exemplo — este endpoint só grava o arquivo, não associa a nada sozinho.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireStaff();
    await assertActiveTenantWritable(user.id);

    const tooLarge = rejectOversizedUpload(
      req,
      MAX_BYTES,
      "Imagem muito grande (máximo 5 MB).",
    );
    if (tooLarge) return tooLarge;

    const form = await req.formData();
    const file = form.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { error: "Nenhum arquivo enviado." },
        { status: 400 },
      );
    }

    // Content-Type do FormData é só metadado que o browser escolhe — rejeição
    // rápida e barata antes de ler os bytes, nunca a validação de verdade.
    if (!ALLOWED.has(file.type)) {
      return NextResponse.json(
        { error: "Formato inválido. Use JPG, PNG, WEBP, AVIF ou GIF." },
        { status: 400 },
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Imagem muito grande (máximo 5 MB)." },
        { status: 400 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    // Validação de verdade: tipo real pelos bytes (OSS-A2), nunca só
    // extensão/Content-Type alegado pelo cliente — ver
    // docs/legispro/oss/OSS_GROUP_A_ADOPTION.md.
    const typeCheck = await checkAllowedFileType(bytes, IMAGE_UPLOAD_ALLOWLIST);
    if (!typeCheck.ok) {
      return NextResponse.json(
        { error: "Formato inválido. Use JPG, PNG, WEBP, AVIF ou GIF." },
        { status: 400 },
      );
    }

    const ext = typeCheck.detected.ext;
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;

    const absDir = path.isAbsolute(UPLOAD_DIR)
      ? UPLOAD_DIR
      : path.join(process.cwd(), UPLOAD_DIR);
    await fs.mkdir(absDir, { recursive: true });
    await fs.writeFile(path.join(absDir, fileName), bytes);

    // URL pública servida a partir de /uploads
    return NextResponse.json({ url: `/uploads/${fileName}` }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

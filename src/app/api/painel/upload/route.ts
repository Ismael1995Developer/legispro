import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";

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

export async function POST(req: NextRequest) {
  try {
    await requireAuth();

    const form = await req.formData();
    const file = form.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { error: "Nenhum arquivo enviado." },
        { status: 400 },
      );
    }

    const ext = ALLOWED.get(file.type);
    if (!ext) {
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

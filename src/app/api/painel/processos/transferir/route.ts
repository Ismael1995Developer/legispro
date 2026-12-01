import type { NextRequest } from "next/server";
import { transferRoute } from "@/lib/organizacao/transfer-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/painel/processos/transferir — A5.1A: transferência de departamento
 * e/ou responsável, individual ou em lote, com auditoria. */
export function POST(req: NextRequest) {
  return transferRoute(req, "processes");
}

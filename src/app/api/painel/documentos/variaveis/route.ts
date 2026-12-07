import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { readDocumentIdentity } from "@/lib/documentos/branding-repository";
import { collectAutoValues } from "@/lib/documentos/document-variable-resolver";
import { identityFields } from "@/lib/documentos/identidade";
import { documentScopeGrants } from "@/lib/documentos/scope-grants";
import { loadVariableSources } from "@/lib/documentos/variable-sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const optionalId = (value: string | null): number | null => {
  if (!value) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * GET /api/painel/documentos/variaveis?clientId&processId&lawyerKey — valores
 * já cadastrados (e autorizados) para as variáveis, com a origem de cada um,
 * e a lista de advogados(as) que podem assinar. A prévia cruza isso com o
 * modelo e com o que a pessoa completou usando o MESMO resolvedor do
 * servidor. Só ids na URL: valores digitados nunca vão para a query string.
 * Leitura: funciona também em modo somente leitura.
 */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("documents", "VIEW");
    const { searchParams } = new URL(req.url);
    const clientId = optionalId(searchParams.get("clientId"));
    const processId = optionalId(searchParams.get("processId"));
    // Chave fora do formato → 400 em `loadVariableSources` (não existe).
    const lawyerKey = searchParams.get("lawyerKey") || null;

    const grants = await documentScopeGrants({
      client: clientId !== null,
      process: processId !== null,
    });
    const identity = await readDocumentIdentity(tenant.tenantId);
    const loaded = await loadVariableSources({
      tenantId: tenant.tenantId,
      clientId,
      processId,
      lawyerKey,
      office: identityFields(identity.resolved),
      ...grants,
    });

    return NextResponse.json({
      auto: collectAutoValues(loaded.sources),
      clientType: loaded.clientType,
      lawyers: loaded.lawyers,
      lawyer: loaded.sources.lawyer,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import { notFound } from "next/navigation";
import ImpostosPanel from "@/components/painel/impostos/ImpostosPanel";
import { getFinanceUiPermissions } from "@/lib/financeiro/recurrence/ui-permissions";

export const dynamic = "force-dynamic";

/** Apuração tributária mensal. A API é a autoridade de permissão; aqui só
 * escondemos ações. */
export default async function ImpostosPage() {
  const permissions = await getFinanceUiPermissions();
  if (!permissions.canView) notFound();
  return <ImpostosPanel permissions={permissions} />;
}

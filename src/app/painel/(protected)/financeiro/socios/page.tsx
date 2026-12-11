import { notFound } from "next/navigation";
import SociosPanel from "@/components/painel/socios/SociosPanel";
import { getFinanceUiPermissions } from "@/lib/financeiro/recurrence/ui-permissions";

export const dynamic = "force-dynamic";

/** Sócios, pró-labore e distribuição de lucros. A API é a autoridade de
 * permissão; aqui só escondemos ações. */
export default async function SociosPage() {
  const permissions = await getFinanceUiPermissions();
  if (!permissions.canView) notFound();
  return <SociosPanel permissions={permissions} />;
}

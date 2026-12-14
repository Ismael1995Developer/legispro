import { NextRequest, NextResponse } from "next/server";
import { assertCanGrantAll } from "@/lib/auth";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { agentSchema, createUserSchema } from "@/lib/users/validation";
import { isAgentKind } from "@/lib/permissions/agent-policy";
import { agentCapability, createAgent } from "@/lib/users/agents";
import { createUser, listUsers } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lista usuários (cargo/departamento/status novos) e diz se o escritório
 * pode cadastrar agentes de IA. */
export async function GET() {
  try {
    const { user, tenant } = await requireTenantPermission("users", "VIEW");
    const [users, agents] = await Promise.all([
      listUsers(tenant.tenantId),
      agentCapability(tenant.tenantId, user.role),
    ]);
    return NextResponse.json({ users, agents });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Cria um usuário com cargo, departamento, superior e permissões (Épicos
 * 02-05/33-36) ou, com `kind: "AI"`, um agente de IA. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const body = await req.json();
    if (isAgentKind(body?.kind)) {
      const agent = agentSchema.safeParse(body);
      if (!agent.success) {
        return NextResponse.json(
          { error: agent.error.issues[0]?.message ?? "Dados inválidos" },
          { status: 400 },
        );
      }
      const created = await createAgent(agent.data, user, tenant.tenantId);
      return NextResponse.json(created, { status: 201 });
    }
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }

    // Épico 50 — não conceder a um usuário uma permissão que quem está
    // criando não possui.
    await assertCanGrantAll(
      user,
      tenant.tenantId,
      parsed.data.permissions.filter((g) => g.granted),
    );

    const result = await createUser(
      parsed.data,
      user.id,
      tenant.tenantId,
      user.role,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

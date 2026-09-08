import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { LEAD_STATUSES } from "@/lib/crm/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function buildScopeContext(
  userId: number,
  scope: string,
): Promise<ScopeContext> {
  return {
    userId,
    departmentPeerIds:
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(userId) : [],
  };
}

/** GET /api/painel/crm/[id] — lead completo + linha do tempo + anotações. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("crm", "VIEW");
    const { id } = await params;

    const lead = await prisma.lead.findUnique({
      where: { id: Number(id) },
      include: {
        events: { orderBy: { occurredAt: "desc" }, take: 100 },
        notes: {
          orderBy: { createdAt: "desc" },
          include: { author: { select: { name: true } } },
        },
        assignedTo: { select: { id: true, name: true } },
      },
    });

    if (!lead) {
      return NextResponse.json(
        { error: "Lead não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, lead.assignedToId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este lead." },
        { status: 403 },
      );
    }

    return NextResponse.json({
      lead: {
        ...lead,
        consentAt: lead.consentAt?.toISOString() ?? null,
        firstSeenAt: lead.firstSeenAt.toISOString(),
        lastSeenAt: lead.lastSeenAt.toISOString(),
        createdAt: lead.createdAt.toISOString(),
        updatedAt: lead.updatedAt.toISOString(),
        events: lead.events.map((e) => ({
          ...e,
          occurredAt: e.occurredAt.toISOString(),
          createdAt: e.createdAt.toISOString(),
        })),
        notes: lead.notes.map((n) => ({
          id: n.id,
          body: n.body,
          author: n.author?.name ?? "—",
          createdAt: n.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/crm/[id] — atualiza status e/ou responsável. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("crm", "EDIT");
    const { id } = await params;

    const existing = await prisma.lead.findUnique({
      where: { id: Number(id) },
      select: { assignedToId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Lead não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.assignedToId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este lead." },
        { status: 403 },
      );
    }

    const body = await req.json().catch(() => ({}));

    const data: { status?: string; assignedToId?: number | null } = {};

    if (body.status !== undefined) {
      const status = String(body.status).toUpperCase();
      if (!LEAD_STATUSES.includes(status as (typeof LEAD_STATUSES)[number])) {
        return NextResponse.json(
          { error: "Status inválido." },
          { status: 400 },
        );
      }
      data.status = status;
    }

    if (body.assignedToId !== undefined) {
      data.assignedToId =
        body.assignedToId === null ? null : Number(body.assignedToId);
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "Nada para atualizar." },
        { status: 400 },
      );
    }

    const lead = await prisma.lead.update({
      where: { id: Number(id) },
      data,
    });

    return NextResponse.json({ ok: true, status: lead.status });
  } catch (error) {
    return handleApiError(error);
  }
}

import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import CrmLeadDetail, {
  type LeadDetailData,
} from "@/components/painel/CrmLeadDetail";

export const dynamic = "force-dynamic";

export default async function CrmLeadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  const lead = await prisma.lead.findUnique({
    where: { id: numId },
    include: {
      events: { orderBy: { occurredAt: "desc" }, take: 100 },
      notes: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true } } },
      },
    },
  });

  if (!lead) notFound();

  const users = await prisma.user.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const data: LeadDetailData = {
    ...lead,
    temperature: lead.temperature as LeadDetailData["temperature"],
    consentAt: lead.consentAt?.toISOString() ?? null,
    firstSeenAt: lead.firstSeenAt.toISOString(),
    lastSeenAt: lead.lastSeenAt.toISOString(),
    events: lead.events.map((e) => ({
      id: e.id,
      type: e.type,
      page: e.page,
      payload: e.payload,
      occurredAt: e.occurredAt.toISOString(),
    })),
    notes: lead.notes.map((n) => ({
      id: n.id,
      body: n.body,
      author: n.author?.name ?? "—",
      createdAt: n.createdAt.toISOString(),
    })),
  };

  return <CrmLeadDetail lead={data} users={users} />;
}

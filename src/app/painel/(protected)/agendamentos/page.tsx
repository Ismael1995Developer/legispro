import { prisma } from "@/lib/prisma";
import BookingManager, {
  type PanelBooking,
} from "@/components/painel/BookingManager";

export const dynamic = "force-dynamic";

export default async function AgendamentosPage() {
  const rows = await prisma.booking.findMany({
    orderBy: { createdAt: "desc" },
  });

  const bookings: PanelBooking[] = rows.map((b) => ({
    id: b.id,
    clientName: b.clientName,
    clientEmail: b.clientEmail,
    clientPhone: b.clientPhone,
    clientCpf: b.clientCpf,
    lawyerName: b.lawyerName,
    lawyerEmail: b.lawyerEmail,
    area: b.area,
    caseDescription: b.caseDescription,
    notes: b.notes,
    urgency: b.urgency,
    preferredDate: b.preferredDate,
    preferredTime: b.preferredTime,
    consultationType: b.consultationType,
    status: b.status,
    createdAt: b.createdAt.toISOString(),
  }));

  return <BookingManager bookings={bookings} />;
}

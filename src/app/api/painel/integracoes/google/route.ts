import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  getGoogleStatus,
  redirectUri,
  GOOGLE_KEYS,
} from "@/lib/integracoes/google";
import { setSetting } from "@/lib/integracoes/settings";
import { encryptSecret } from "@/lib/integracoes/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — status da integração Google Agenda (admin). */
export async function GET() {
  try {
    await requireAdmin();
    const status = await getGoogleStatus();
    return NextResponse.json({ ...status, redirectUri: redirectUri() });
  } catch (error) {
    return handleApiError(error);
  }
}

const schema = z.object({
  clientId: z.string().trim().optional(),
  clientSecret: z.string().trim().optional(),
  calendarId: z.string().trim().optional(),
});

/** PATCH — salva Client ID/Secret/Calendar ID (admin). */
export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const { clientId, clientSecret, calendarId } = parsed.data;
    if (clientId !== undefined)
      await setSetting(GOOGLE_KEYS.clientId, clientId);
    if (clientSecret)
      await setSetting(GOOGLE_KEYS.clientSecret, encryptSecret(clientSecret));
    if (calendarId !== undefined)
      await setSetting(GOOGLE_KEYS.calendarId, calendarId);
    const status = await getGoogleStatus();
    return NextResponse.json({ ...status, redirectUri: redirectUri() });
  } catch (error) {
    return handleApiError(error);
  }
}

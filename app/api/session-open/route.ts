import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import {
  errorResponse,
  getSessionOr404,
  parseBody,
  presenterTokenField,
  requireModerator,
} from "@/lib/server";

const bodySchema = z.object({
  sessionId: z.number().int().positive(),
  open: z.boolean(),
  presenterToken: presenterTokenField,
});

// Ported `setSessionOpen` action (presenter token required).
export async function POST(request: Request) {
  try {
    const args = await parseBody(request, bodySchema);
    const session = await getSessionOr404(args.sessionId);
    await requireModerator(session, args.presenterToken);
    const db = getDb();
    await db
      .update(schema.sessions)
      .set({ isOpen: args.open })
      .where(eq(schema.sessions.id, args.sessionId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

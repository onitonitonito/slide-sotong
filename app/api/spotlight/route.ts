import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import {
  errorResponse,
  getSessionOr404,
  HttpError,
  parseBody,
  presenterTokenField,
  requireModerator,
} from "@/lib/server";

const bodySchema = z.object({
  sessionId: z.number().int().positive(),
  questionId: z.number().int().positive().nullable(),
  presenterToken: presenterTokenField,
});

// Ported `setSpotlight` action (presenter token required), now verifying the
// question actually belongs to this session.
export async function POST(request: Request) {
  try {
    const args = await parseBody(request, bodySchema);
    const session = await getSessionOr404(args.sessionId);
    await requireModerator(session, args.presenterToken);
    if (args.questionId !== null) {
      const db = getDb();
      const [question] = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.id, args.questionId));
      if (!question || question.sessionId !== args.sessionId) {
        throw new HttpError(404, "이 세션의 글을 찾을 수 없어요.");
      }
    }
    const db = getDb();
    await db
      .update(schema.sessions)
      .set({ spotlightQuestionId: args.questionId })
      .where(eq(schema.sessions.id, args.sessionId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

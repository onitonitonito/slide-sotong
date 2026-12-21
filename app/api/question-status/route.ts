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
  questionId: z.number().int().positive(),
  status: z.enum(["open", "answered", "hidden"]),
  presenterToken: presenterTokenField,
});

// Ported `setQuestionStatus` action (presenter token required).
export async function POST(request: Request) {
  try {
    const args = await parseBody(request, bodySchema);
    const db = getDb();
    const [question] = await db
      .select()
      .from(schema.questions)
      .where(eq(schema.questions.id, args.questionId));
    if (!question) throw new HttpError(404, "글을 찾을 수 없어요.");
    const session = await getSessionOr404(question.sessionId);
    await requireModerator(session, args.presenterToken);
    await db
      .update(schema.questions)
      .set({ status: args.status })
      .where(eq(schema.questions.id, args.questionId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

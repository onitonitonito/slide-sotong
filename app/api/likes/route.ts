import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import {
  errorResponse,
  getSessionOr404,
  HttpError,
  parseBody,
} from "@/lib/server";

const bodySchema = z.object({
  questionId: z.number().int().positive(),
  voterKey: z.string().min(1).max(64),
});

// Ported `toggleLike` action, now validating that the question exists, is
// not hidden, and belongs to a session that is still open.
export async function POST(request: Request) {
  try {
    const args = await parseBody(request, bodySchema);
    const db = getDb();
    const [question] = await db
      .select()
      .from(schema.questions)
      .where(eq(schema.questions.id, args.questionId));
    if (!question || question.status === "hidden") {
      throw new HttpError(404, "글을 찾을 수 없어요.");
    }
    const session = await getSessionOr404(question.sessionId);
    if (!session.isOpen) {
      throw new HttpError(409, "이미 마감된 세션이에요.");
    }
    const [mine] = await db
      .select()
      .from(schema.likes)
      .where(
        and(
          eq(schema.likes.questionId, args.questionId),
          eq(schema.likes.voterKey, args.voterKey),
        ),
      );
    if (mine) {
      await db.delete(schema.likes).where(eq(schema.likes.id, mine.id));
      return NextResponse.json({ liked: false });
    }
    await db
      .insert(schema.likes)
      .values({ questionId: args.questionId, voterKey: args.voterKey })
      .onConflictDoNothing();
    return NextResponse.json({ liked: true });
  } catch (error) {
    return errorResponse(error);
  }
}

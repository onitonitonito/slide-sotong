import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import {
  clientIp,
  errorResponse,
  getSessionOr404,
  HttpError,
  parseBody,
  rateLimit,
} from "@/lib/server";

const bodySchema = z.object({
  sessionId: z.number().int().positive(),
  nickname: z.string().trim().min(1, "닉네임을 입력해 주세요.").max(24),
  emoji: z.string().min(1).max(16),
  kind: z.enum(["question", "opinion"]),
  body: z.string().trim().min(1, "내용을 입력해 주세요.").max(500),
});

// Ported `postQuestion` action, with a per-IP rate limit for the public link.
export async function POST(request: Request) {
  try {
    rateLimit(`post:${clientIp(request)}`, 20, 60 * 1000);
    const args = await parseBody(request, bodySchema);
    const session = await getSessionOr404(args.sessionId);
    if (!session.isOpen) {
      throw new HttpError(
        409,
        "이미 마감된 세션이에요. 발표자가 다시 열면 남길 수 있어요.",
      );
    }
    const db = getDb();
    const [inserted] = await db
      .insert(schema.questions)
      .values({
        sessionId: args.sessionId,
        nickname: args.nickname,
        emoji: args.emoji,
        kind: args.kind,
        body: args.body,
      })
      .returning();
    if (!inserted) throw new Error("글을 남기지 못했어요.");
    return NextResponse.json({ id: inserted.id });
  } catch (error) {
    return errorResponse(error);
  }
}

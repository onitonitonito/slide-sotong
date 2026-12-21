import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import {
  clientIp,
  errorResponse,
  hashToken,
  parseBody,
  rateLimit,
} from "@/lib/server";

const bodySchema = z.object({
  title: z.string().trim().min(1, "세션 제목을 입력해 주세요.").max(80),
  prompt: z.string().trim().max(160).default(""),
});

// Ported `createSession` action. The Muse owner check is gone: anyone may
// open a session and is issued a 128-bit presenter token (only its hash is
// stored) that authorizes moderation for that session.
export async function POST(request: Request) {
  try {
    rateLimit(`create-session:${clientIp(request)}`, 10, 60 * 60 * 1000);
    const args = await parseBody(request, bodySchema);
    const db = getDb();
    const presenterToken = [...crypto.getRandomValues(new Uint8Array(16))]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const [inserted] = await db
      .insert(schema.sessions)
      .values({
        title: args.title,
        prompt: args.prompt || null,
        presenterTokenHash: await hashToken(presenterToken),
      })
      .returning();
    if (!inserted) throw new Error("세션을 만들지 못했어요.");
    return NextResponse.json({ id: inserted.id, presenterToken });
  } catch (error) {
    return errorResponse(error);
  }
}

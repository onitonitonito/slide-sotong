import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { asc, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import {
  errorResponse,
  hashToken,
  parseBody,
  presenterTokenField,
} from "@/lib/server";

const bodySchema = z.object({
  sessionId: z.number().int().positive().nullable().default(null),
  voterKey: z.string().min(1).max(64),
  presenterToken: presenterTokenField,
});

function requestOrigin(request: Request): string | null {
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return null;
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}/`;
}

// Ported `getState` action: sessions + questions of the selected (or newest
// open) session with empathy counts. Like counts are aggregated in SQL
// (GROUP BY) instead of loading the whole likes table.
export async function POST(request: Request) {
  try {
    const args = await parseBody(request, bodySchema);
    const db = getDb();
    const sessionRows = await db
      .select()
      .from(schema.sessions)
      .orderBy(desc(schema.sessions.id));
    const active =
      sessionRows.find((s) => s.id === args.sessionId) ??
      sessionRows.find((s) => s.isOpen) ??
      sessionRows[0] ??
      null;

    const tokenHash = args.presenterToken
      ? await hashToken(args.presenterToken)
      : null;
    const canModerate = active
      ? tokenHash !== null && active.presenterTokenHash === tokenHash
      : false;

    let questions: unknown[] = [];
    if (active) {
      const rows = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.sessionId, active.id))
        .orderBy(asc(schema.questions.id));
      const visible = rows.filter(
        (row) => canModerate || row.status !== "hidden",
      );
      const ids = visible.map((row) => row.id);
      const counts = new Map<number, number>();
      const mine = new Set<number>();
      if (ids.length > 0) {
        const countRows = await db
          .select({
            questionId: schema.likes.questionId,
            value: count(),
          })
          .from(schema.likes)
          .where(inArray(schema.likes.questionId, ids))
          .groupBy(schema.likes.questionId);
        for (const row of countRows) counts.set(row.questionId, row.value);
        const myRows = await db
          .select({ questionId: schema.likes.questionId })
          .from(schema.likes)
          .where(eq(schema.likes.voterKey, args.voterKey));
        for (const row of myRows) mine.add(row.questionId);
      }
      questions = visible.map((row) => ({
        id: row.id,
        sessionId: row.sessionId,
        nickname: row.nickname,
        emoji: row.emoji,
        kind: row.kind,
        body: row.body,
        status: row.status,
        likeCount: counts.get(row.id) ?? 0,
        likedByMe: mine.has(row.id),
        createdAt: row.createdAt.toISOString(),
      }));
    }

    const [shareRow] = await db
      .select()
      .from(schema.settings)
      .where(eq(schema.settings.key, "share_url"));

    return NextResponse.json({
      // No platform owner concept after the port: anyone may open a session
      // and receives a presenter token; moderation needs that token.
      isOwner: false,
      canModerate,
      canCreateSession: true,
      // Default to this deployment's own public origin so the QR invite
      // works immediately after deploying, with no paste step. A presenter
      // may still override it via /api/share-url (e.g. a custom domain).
      shareUrl: shareRow?.value ?? requestOrigin(request),
      sessions: sessionRows.map((s) => ({
        id: s.id,
        title: s.title,
        prompt: s.prompt,
        isOpen: s.isOpen,
        spotlightQuestionId: s.spotlightQuestionId,
        createdAt: s.createdAt.toISOString(),
      })),
      activeSessionId: active?.id ?? null,
      questions,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

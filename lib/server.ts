import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "./db";

// Shared helpers for the API route handlers (the ported server actions).

export const presenterTokenField = z
  .string()
  .min(16)
  .max(64)
  .nullable()
  .default(null);

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`qa-presenter:${token}`),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type SessionRow = typeof schema.sessions.$inferSelect;

export async function canModerate(
  session: SessionRow,
  presenterToken: string | null,
): Promise<boolean> {
  if (!presenterToken || !session.presenterTokenHash) return false;
  return (await hashToken(presenterToken)) === session.presenterTokenHash;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requireModerator(
  session: SessionRow,
  presenterToken: string | null,
) {
  if (!(await canModerate(session, presenterToken))) {
    throw new HttpError(
      403,
      "발표자 토큰이 필요해요. 발표자 모드에서 토큰을 입력해 주세요.",
    );
  }
}

export async function getSessionOr404(sessionId: number): Promise<SessionRow> {
  const db = getDb();
  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, sessionId));
  if (!session) throw new HttpError(404, "세션을 찾을 수 없어요.");
  return session;
}

// Parse + validate a JSON body, mapping failures to a 400 with a Korean
// message the client can show directly.
export async function parseBody<T extends z.ZodTypeAny>(
  request: Request,
  schemaDef: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new HttpError(400, "요청 형식이 맞지 않아요.");
  }
  const parsed = schemaDef.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new HttpError(400, first?.message ?? "입력값을 확인해 주세요.");
  }
  return parsed.data;
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof Error && error.message.includes("DATABASE_URL")) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.error(error);
  return NextResponse.json(
    { error: "서버에서 문제가 생겼어요. 잠시 후 다시 시도해 주세요." },
    { status: 500 },
  );
}

// Best-effort in-memory rate limit per serverless instance. Enough to blunt
// casual spam on a public link; not a hard guarantee across instances.
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    throw new HttpError(
      429,
      "너무 빠르게 남기고 있어요. 잠시 쉬었다가 다시 남겨 주세요.",
    );
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) buckets.clear();
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}

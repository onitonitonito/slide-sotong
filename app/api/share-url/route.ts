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
  sessionId: z.number().int().positive().nullable().default(null),
  url: z.string().trim().max(2048).nullable(),
  presenterToken: presenterTokenField,
});

// Ported `setShareUrl` action. After the port this stores the deployment's
// public URL for the QR invite panel; changing it requires the presenter
// token of the session being moderated.
export async function POST(request: Request) {
  try {
    const args = await parseBody(request, bodySchema);
    if (!args.sessionId) {
      throw new HttpError(
        403,
        "세션을 먼저 열고 발표자 모드에서 초대 링크를 바꿀 수 있어요.",
      );
    }
    const session = await getSessionOr404(args.sessionId);
    await requireModerator(session, args.presenterToken);

    let shareUrl: string | null = null;
    if (args.url) {
      let parsed: URL;
      try {
        parsed = new URL(args.url);
      } catch {
        throw new HttpError(
          400,
          "링크 형식이 맞지 않아요. 공개 주소 전체를 붙여넣어 주세요.",
        );
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new HttpError(
          400,
          "http 또는 https로 시작하는 공개 주소를 붙여넣어 주세요.",
        );
      }
      shareUrl = parsed.toString();
    }

    const db = getDb();
    if (shareUrl) {
      await db
        .insert(schema.settings)
        .values({ key: "share_url", value: shareUrl })
        .onConflictDoUpdate({
          target: schema.settings.key,
          set: { value: shareUrl },
        });
    } else {
      await db
        .delete(schema.settings)
        .where(eq(schema.settings.key, "share_url"));
    }
    return NextResponse.json({ ok: true, shareUrl });
  } catch (error) {
    return errorResponse(error);
  }
}

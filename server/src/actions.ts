// Actions for the post-presentation live Q&A page.
//
// Audience members arrive from a QR code with no login: they post questions
// and opinions under a playful nickname and tap empathy (like) on others'.
// The presenter moderates (spotlight big, mark answered, hide, close) either
// as the artifact owner or by entering the long random presenter token issued when
// the session was created, so moderation also works from the shared QR link
// on a presentation laptop. Every write invalidates client queries and the
// client also polls, so the wall updates in near real time.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const sessionShape = z.object({
  id: z.number(),
  title: z.string(),
  prompt: z.string().nullable(),
  isOpen: z.boolean(),
  spotlightQuestionId: z.number().nullable(),
  createdAt: z.string(),
});

const questionShape = z.object({
  id: z.number(),
  sessionId: z.number(),
  nickname: z.string(),
  emoji: z.string(),
  kind: z.enum(["question", "opinion"]),
  body: z.string(),
  status: z.enum(["open", "answered", "hidden"]),
  likeCount: z.number(),
  likedByMe: z.boolean(),
  createdAt: z.string(),
});

// The presenter token is 128 bits of server-side randomness, issued once to
// the owner when a session is created; only its hash is stored.
const presenterTokenField = z.string().min(16).max(64).nullable().default(null);

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`qa-presenter:${token}`),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

type SessionRow = typeof schema.sessions.$inferSelect;

async function canModerate(
  ctx: Ctx,
  session: SessionRow,
  presenterToken: string | null,
): Promise<boolean> {
  if (ctx.viewer?.isOwner) return true;
  if (!presenterToken || !session.presenterTokenHash) return false;
  return (await hashToken(presenterToken)) === session.presenterTokenHash;
}

async function requireModerator(
  ctx: Ctx,
  session: SessionRow,
  presenterToken: string | null,
) {
  if (!(await canModerate(ctx, session, presenterToken))) {
    throw new Error("발표자 토큰이 필요해요. 발표자 모드에서 토큰을 입력해 주세요.");
  }
}

export const Actions = {
  getState: defineAction({
    description:
      "Lists presentation sessions and the questions of the selected (or newest open) session with empathy counts.",
    request: z.object({
      sessionId: z.number().int().positive().nullable().default(null),
      voterKey: z.string().min(1).max(64),
      presenterToken: presenterTokenField,
    }),
    response: z.object({
      isOwner: z.boolean(),
      canModerate: z.boolean(),
      canCreateSession: z.boolean(),
      sessions: z.array(sessionShape),
      activeSessionId: z.number().nullable(),
      questions: z.array(questionShape),
      // The presenter-pasted public share link for the audience QR panel,
      // or null until the presenter saves one.
      shareUrl: z.string().nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const isOwner = ctx.viewer?.isOwner ?? false;
      const sessionRows = await db
        .select()
        .from(schema.sessions)
        .orderBy(desc(schema.sessions.id));
      const active =
        sessionRows.find((s) => s.id === args.sessionId) ??
        sessionRows.find((s) => s.isOpen === 1) ??
        sessionRows[0] ??
        null;

      const tokenHash = args.presenterToken
        ? await hashToken(args.presenterToken)
        : null;
      const moderateActive = active
        ? isOwner ||
          (tokenHash !== null && active.presenterTokenHash === tokenHash)
        : false;

      let questions: z.infer<typeof questionShape>[] = [];
      if (active) {
        const rows = await db
          .select()
          .from(schema.questions)
          .where(eq(schema.questions.sessionId, active.id))
          .orderBy(asc(schema.questions.id));
        const likeRows = await db.select().from(schema.likes);
        const counts = new Map<number, number>();
        const mine = new Set<number>();
        for (const like of likeRows) {
          counts.set(like.questionId, (counts.get(like.questionId) ?? 0) + 1);
          if (like.voterKey === args.voterKey) mine.add(like.questionId);
        }
        questions = rows
          .filter((row) => moderateActive || row.status !== "hidden")
          .map((row) => ({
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

      return {
        isOwner,
        canModerate: moderateActive,
        shareUrl: shareRow?.value ?? null,
        canCreateSession: isOwner,
        sessions: sessionRows.map((s) => ({
          id: s.id,
          title: s.title,
          prompt: s.prompt,
          isOpen: s.isOpen === 1,
          spotlightQuestionId: s.spotlightQuestionId,
          createdAt: s.createdAt.toISOString(),
        })),
        activeSessionId: active?.id ?? null,
        questions,
      };
    },
  }),

  createSession: defineAction({
    description:
      "Opens a new presentation session room (owner only) and issues the presenter token for moderating from another device.",
    request: z.object({
      title: z.string().trim().min(1, "세션 제목을 입력해 주세요.").max(80),
      prompt: z.string().trim().max(160).default(""),
    }),
    response: z.object({ id: z.number(), presenterToken: z.string() }),
    async handler(ctx, args) {
      if (!ctx.viewer?.isOwner) {
        throw new Error("세션은 발표자(소유자)만 열 수 있어요.");
      }
      const db = ctx.db<typeof schema>();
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
      ctx.invalidateQueries();
      return { id: inserted.id, presenterToken };
    },
  }),

  setSessionOpen: defineAction({
    description: "Closes or reopens a session for new questions (presenter only).",
    request: z.object({
      sessionId: z.number().int().positive(),
      open: z.boolean(),
      presenterToken: presenterTokenField,
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [session] = await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.id, args.sessionId));
      if (!session) throw new Error("세션을 찾을 수 없어요.");
      await requireModerator(ctx, session, args.presenterToken);
      await db
        .update(schema.sessions)
        .set({ isOpen: args.open ? 1 : 0 })
        .where(eq(schema.sessions.id, args.sessionId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  postQuestion: defineAction({
    description: "Posts a question or opinion under the sender's nickname and emoji.",
    request: z.object({
      sessionId: z.number().int().positive(),
      nickname: z.string().trim().min(1, "닉네임을 입력해 주세요.").max(24),
      emoji: z.string().min(1).max(16),
      kind: z.enum(["question", "opinion"]),
      body: z.string().trim().min(1, "내용을 입력해 주세요.").max(500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [session] = await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.id, args.sessionId));
      if (!session) throw new Error("세션을 찾을 수 없어요.");
      if (session.isOpen !== 1) {
        throw new Error("이미 마감된 세션이에요. 발표자가 다시 열면 남길 수 있어요.");
      }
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
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  toggleLike: defineAction({
    description: "Toggles the sender's empathy vote on a question.",
    request: z.object({
      questionId: z.number().int().positive(),
      voterKey: z.string().min(1).max(64),
    }),
    response: z.object({ liked: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.likes)
        .where(eq(schema.likes.questionId, args.questionId));
      const mine = existing.find((like) => like.voterKey === args.voterKey);
      if (mine) {
        await db.delete(schema.likes).where(eq(schema.likes.id, mine.id));
        ctx.invalidateQueries();
        return { liked: false };
      }
      await db
        .insert(schema.likes)
        .values({ questionId: args.questionId, voterKey: args.voterKey });
      ctx.invalidateQueries();
      return { liked: true };
    },
  }),

  setQuestionStatus: defineAction({
    description:
      "Marks a question answered, back to open, or hidden (presenter only).",
    request: z.object({
      questionId: z.number().int().positive(),
      status: z.enum(["open", "answered", "hidden"]),
      presenterToken: presenterTokenField,
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [question] = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.id, args.questionId));
      if (!question) throw new Error("글을 찾을 수 없어요.");
      const [session] = await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.id, question.sessionId));
      if (!session) throw new Error("세션을 찾을 수 없어요.");
      await requireModerator(ctx, session, args.presenterToken);
      await db
        .update(schema.questions)
        .set({ status: args.status })
        .where(eq(schema.questions.id, args.questionId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setSpotlight: defineAction({
    description:
      "Pins one question big at the top of the wall for everyone, or clears it (presenter only).",
    request: z.object({
      sessionId: z.number().int().positive(),
      questionId: z.number().int().positive().nullable(),
      presenterToken: presenterTokenField,
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [session] = await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.id, args.sessionId));
      if (!session) throw new Error("세션을 찾을 수 없어요.");
      await requireModerator(ctx, session, args.presenterToken);
      await db
        .update(schema.sessions)
        .set({ spotlightQuestionId: args.questionId })
        .where(eq(schema.sessions.id, args.sessionId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setShareUrl: defineAction({
    description:
      "Saves (or clears, with null) the public share link the presenter pasted from the app's share sheet, so the invite panel can show its QR code (presenter only).",
    request: z.object({
      sessionId: z.number().int().positive().nullable().default(null),
      url: z.string().trim().max(2048).nullable(),
      presenterToken: presenterTokenField,
    }),
    response: z.object({ ok: z.boolean(), shareUrl: z.string().nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // The owner may set it any time; a presenter on another device must
      // hold the token of the session they are moderating.
      if (!ctx.viewer?.isOwner) {
        const [session] = args.sessionId
          ? await db
              .select()
              .from(schema.sessions)
              .where(eq(schema.sessions.id, args.sessionId))
          : [undefined];
        if (!session) {
          throw new Error("발표자 모드에서만 공유 링크를 바꿀 수 있어요.");
        }
        await requireModerator(ctx, session, args.presenterToken);
      }
      let shareUrl: string | null = null;
      if (args.url) {
        let parsed: URL;
        try {
          parsed = new URL(args.url);
        } catch {
          throw new Error("링크 형식이 맞지 않아요. 공유 링크 전체를 붙여넣어 주세요.");
        }
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          throw new Error("http 또는 https로 시작하는 공유 링크를 붙여넣어 주세요.");
        }
        shareUrl = parsed.toString();
      }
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
      ctx.invalidateQueries();
      return { ok: true, shareUrl };
    },
  }),
} satisfies ActionsModule;

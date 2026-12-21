import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// One room per presentation, so questions from a previous talk never mix in.
export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  prompt: text("prompt"),
  isOpen: integer("is_open").notNull().default(1),
  spotlightQuestionId: integer("spotlight_question_id"),
  // SHA-256 of the long random presenter token, so the presenter can moderate
  // from any device (including the shared QR link) by entering the code.
  presenterTokenHash: text("presenter_code_hash"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const questions = sqliteTable("questions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull(),
  nickname: text("nickname").notNull(),
  emoji: text("emoji").notNull(),
  kind: text("kind", { enum: ["question", "opinion"] }).notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["open", "answered", "hidden"] })
    .notNull()
    .default("open"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Key/value settings for the whole page. Currently holds `share_url`: the
// public share link the presenter pasted from the Muse app's share sheet, so
// the invite panel can draw its QR code on any device. The page never reads
// its own address (inside the app that is an internal gateway URL).
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// One empathy vote per browser identity per question; toggling deletes the row.
export const likes = sqliteTable(
  "likes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    questionId: integer("question_id").notNull(),
    voterKey: text("voter_key").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("likes_question_voter").on(table.questionId, table.voterKey)],
);

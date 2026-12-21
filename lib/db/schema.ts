import {
  boolean,
  index,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  integer,
} from "drizzle-orm/pg-core";

// One room per presentation, so questions from a previous talk never mix in.
export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  prompt: text("prompt"),
  isOpen: boolean("is_open").notNull().default(true),
  spotlightQuestionId: integer("spotlight_question_id"),
  // SHA-256 of the long random presenter token, so the presenter can moderate
  // from any device (including the shared QR link) by entering the token.
  presenterTokenHash: text("presenter_code_hash"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const questions = pgTable(
  "questions",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id").notNull(),
    nickname: text("nickname").notNull(),
    emoji: text("emoji").notNull(),
    kind: text("kind", { enum: ["question", "opinion"] }).notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: ["open", "answered", "hidden"] })
      .notNull()
      .default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("questions_session_idx").on(table.sessionId)],
);

// Key/value settings for the whole page. Currently holds `share_url`: the
// public URL of this deployment, saved by the presenter so the invite panel
// can draw its QR code on any device.
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// One empathy vote per browser identity per question; toggling deletes the row.
export const likes = pgTable(
  "likes",
  {
    id: serial("id").primaryKey(),
    questionId: integer("question_id").notNull(),
    voterKey: text("voter_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("likes_question_voter").on(table.questionId, table.voterKey),
  ],
);

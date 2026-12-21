CREATE TABLE IF NOT EXISTS "sessions" (
  "id" serial PRIMARY KEY,
  "title" text NOT NULL,
  "prompt" text,
  "is_open" boolean NOT NULL DEFAULT true,
  "spotlight_question_id" integer,
  "presenter_code_hash" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "questions" (
  "id" serial PRIMARY KEY,
  "session_id" integer NOT NULL,
  "nickname" text NOT NULL,
  "emoji" text NOT NULL,
  "kind" text NOT NULL,
  "body" text NOT NULL,
  "status" text NOT NULL DEFAULT 'open',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "questions_session_idx" ON "questions" ("session_id");
CREATE TABLE IF NOT EXISTS "settings" (
  "key" text PRIMARY KEY,
  "value" text NOT NULL
);
CREATE TABLE IF NOT EXISTS "likes" (
  "id" serial PRIMARY KEY,
  "question_id" integer NOT NULL,
  "voter_key" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "likes_question_voter" ON "likes" ("question_id", "voter_key");

import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let cached: NeonHttpDatabase<typeof schema> | null = null;

// Lazily create the client so importing this module (e.g. during `next build`
// without DATABASE_URL) never fails; the error surfaces on first real query.
export function getDb(): NeonHttpDatabase<typeof schema> {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL이 설정되지 않았어요. Vercel에서 Neon 데이터베이스를 연결하거나 .env.local에 DATABASE_URL을 넣어 주세요.",
    );
  }
  cached = drizzle(neon(url), { schema });
  return cached;
}

export { schema };

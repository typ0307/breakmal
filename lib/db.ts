import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let client: NeonQueryFunction<false, false> | null = null;
let ensured: Promise<void> | null = null;

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function sql(): NeonQueryFunction<false, false> | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!client) client = neon(url);
  return client;
}

export async function ensureTables(): Promise<boolean> {
  const db = sql();
  if (!db) return false;
  if (!ensured) {
    ensured = (async () => {
      await db`CREATE TABLE IF NOT EXISTS attempts (
        id SERIAL PRIMARY KEY,
        owner_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        category TEXT NOT NULL,
        correct BOOLEAN NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await db`CREATE TABLE IF NOT EXISTS records (
        id SERIAL PRIMARY KEY,
        owner_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await db`CREATE TABLE IF NOT EXISTS writings (
        id SERIAL PRIMARY KEY,
        owner_id TEXT NOT NULL,
        prompt_id TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await db`CREATE TABLE IF NOT EXISTS review_state (
        owner_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        category TEXT NOT NULL,
        streak INT NOT NULL DEFAULT 0,
        due_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (owner_id, item_id)
      )`;
      await db`CREATE TABLE IF NOT EXISTS ai_cache (
        cache_key TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        picked TEXT NOT NULL,
        answer_text TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await db`CREATE TABLE IF NOT EXISTS ai_usage (
        owner_id TEXT NOT NULL,
        day DATE NOT NULL,
        count INT NOT NULL DEFAULT 0,
        PRIMARY KEY (owner_id, day)
      )`;
    })();
  }
  await ensured;
  return true;
}

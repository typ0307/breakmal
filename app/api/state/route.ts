import { NextResponse } from "next/server";
import { requireDb } from "@/lib/api";

export async function GET() {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  const [records, writings, attempts, review] = await Promise.all([
    db`SELECT id, kind, title, body, created_at FROM records WHERE owner_id = ${ownerId} ORDER BY created_at DESC LIMIT 500`,
    db`SELECT id, prompt_id, title, body, created_at FROM writings WHERE owner_id = ${ownerId} ORDER BY created_at DESC LIMIT 500`,
    db`SELECT id, item_id, category, correct, created_at FROM attempts WHERE owner_id = ${ownerId} ORDER BY created_at DESC LIMIT 1000`,
    db`SELECT item_id, category, streak, due_at, updated_at FROM review_state WHERE owner_id = ${ownerId} ORDER BY due_at ASC`,
  ]);
  return NextResponse.json({ records, writings, attempts, review });
}

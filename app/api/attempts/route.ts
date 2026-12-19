import { NextResponse } from "next/server";
import { cleanText, rateLimited, requireDb, tooMany } from "@/lib/api";

export async function POST(req: Request) {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  if (rateLimited(ownerId, "attempts", 120)) return tooMany();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const itemId = cleanText(body.itemId, 64);
  const category = cleanText(body.category, 64);
  if (!itemId || !category || typeof body.correct !== "boolean") {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const correct = body.correct;
  await db`INSERT INTO attempts (owner_id, item_id, category, correct) VALUES (${ownerId}, ${itemId}, ${category}, ${correct})`;
  const rows = await db`SELECT streak FROM review_state WHERE owner_id = ${ownerId} AND item_id = ${itemId}`;
  const prev = rows.length ? Number(rows[0].streak) : 0;
  const streak = correct ? prev + 1 : 0;
  const days = correct ? [1, 3, 7][Math.min(streak - 1, 2)] : 1;
  await db`INSERT INTO review_state (owner_id, item_id, category, streak, due_at, updated_at)
    VALUES (${ownerId}, ${itemId}, ${category}, ${streak}, now() + (${days} || ' days')::interval, now())
    ON CONFLICT (owner_id, item_id) DO UPDATE SET category = EXCLUDED.category, streak = EXCLUDED.streak,
      due_at = EXCLUDED.due_at, updated_at = now()`;
  return NextResponse.json({ ok: true, streak, dueInDays: days });
}

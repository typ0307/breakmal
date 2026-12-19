import { NextResponse } from "next/server";
import { capReached, cleanText, rateLimited, requireDb, tooMany } from "@/lib/api";

export async function POST(req: Request) {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  if (rateLimited(ownerId, "writings", 30)) return tooMany();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const text = cleanText(body.body, 8000);
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const promptId = typeof body.promptId === "string" ? body.promptId.trim().slice(0, 64) : "";
  if (!text) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const cnt = await db`SELECT count(*)::int AS n FROM writings WHERE owner_id = ${ownerId}`;
  if (Number(cnt[0].n) >= 500) return capReached();
  const rows = await db`INSERT INTO writings (owner_id, prompt_id, title, body) VALUES (${ownerId}, ${promptId}, ${title}, ${text})
    RETURNING id, prompt_id, title, body, created_at`;
  return NextResponse.json({ writing: rows[0] });
}

export async function DELETE(req: Request) {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  await db`DELETE FROM writings WHERE id = ${id} AND owner_id = ${ownerId}`;
  return NextResponse.json({ ok: true });
}

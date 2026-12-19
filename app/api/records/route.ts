import { NextResponse } from "next/server";
import { capReached, cleanText, rateLimited, requireDb, tooMany } from "@/lib/api";

const KINDS = ["막힌 표현", "좋은 문장", "헷갈림"];

export async function POST(req: Request) {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  if (rateLimited(ownerId, "records", 30)) return tooMany();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const kind = cleanText(body.kind, 32);
  const title = cleanText(body.title, 300);
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 4000) : "";
  if (!kind || !KINDS.includes(kind) || !title) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const cnt = await db`SELECT count(*)::int AS n FROM records WHERE owner_id = ${ownerId}`;
  if (Number(cnt[0].n) >= 500) return capReached();
  const rows = await db`INSERT INTO records (owner_id, kind, title, body) VALUES (${ownerId}, ${kind}, ${title}, ${text})
    RETURNING id, kind, title, body, created_at`;
  return NextResponse.json({ record: rows[0] });
}

export async function DELETE(req: Request) {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  await db`DELETE FROM records WHERE id = ${id} AND owner_id = ${ownerId}`;
  return NextResponse.json({ ok: true });
}

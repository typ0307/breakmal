import { NextResponse } from "next/server";
import { requireDb } from "@/lib/api";

/** 내 데이터 전체 삭제 */
export async function DELETE() {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  await db`DELETE FROM attempts WHERE owner_id = ${ownerId}`;
  await db`DELETE FROM records WHERE owner_id = ${ownerId}`;
  await db`DELETE FROM writings WHERE owner_id = ${ownerId}`;
  await db`DELETE FROM review_state WHERE owner_id = ${ownerId}`;
  await db`DELETE FROM ai_usage WHERE owner_id = ${ownerId}`;
  return NextResponse.json({ ok: true });
}

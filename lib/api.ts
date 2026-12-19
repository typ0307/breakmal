import { NextResponse } from "next/server";
import { currentOwnerId } from "@/lib/auth";
import { dbConfigured, ensureTables, sql } from "@/lib/db";

/** 구글 로그인 세션 사용자 본인의 DB 접근만 허용 (owner_id 일치 검사로 IDOR 방지) */
export async function requireDb() {
  const ownerId = await currentOwnerId();
  if (!ownerId) {
    return { error: NextResponse.json({ error: "unauthorized", message: "구글 로그인이 필요합니다." }, { status: 401 }) };
  }
  if (!dbConfigured()) {
    return {
      error: NextResponse.json(
        { error: "db_not_configured", message: "DATABASE_URL이 설정되지 않았습니다. localStorage 폴백을 사용하세요." },
        { status: 503 }
      ),
    };
  }
  await ensureTables();
  const db = sql();
  if (!db) return { error: NextResponse.json({ error: "db_not_configured" }, { status: 503 }) };
  return { db, ownerId };
}

export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > max) return null;
  return text;
}

// 간단한 인메모리 rate limit (사용자·라우트별 분당 제한)
const buckets = new Map<string, { count: number; resetAt: number }>();
export function rateLimited(ownerId: string, route: string, limitPerMinute = 60): boolean {
  const key = `${ownerId}:${route}`;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + 60000 });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limitPerMinute;
}

export const tooMany = () =>
  NextResponse.json({ error: "rate_limited", message: "요청이 너무 많습니다. 잠시 후 다시 시도하세요." }, { status: 429 });
export const capReached = () =>
  NextResponse.json({ error: "cap_reached", message: "저장 상한에 도달했습니다. 오래된 기록을 삭제하세요." }, { status: 409 });

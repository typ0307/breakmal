import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { cleanText, rateLimited, requireDb, tooMany } from "@/lib/api";

/**
 * "AI에게 왜 틀렸는지 묻기" — OpenRouter free 모델 호출.
 * - 로그인 사용자만 (requireDb의 owner 검사 재사용)
 * - 같은 문제+같은 오답 첫 설명은 ai_cache에 캐시해 무료 한도를 아낌
 * - 사용자별 하루 20회 제한 (캐시 히트 제외, 한국 시간 기준)
 * - 이름·이메일 등 개인정보는 프롬프트에 넣지 않음
 */

const DAILY_LIMIT = 20;
// OpenRouter models 배열은 최대 3개까지만 허용됨
const MODELS = [
  "z-ai/glm-5.3:free",
  "google/gemma-4-31b-it:free",
  "openrouter/free",
];

const SYSTEM_PROMPT = [
  "당신은 한국어 맞춤법·어휘 선생님입니다. 존댓말로 짧고 명확하게 설명하세요.",
  "학습자가 왜 틀렸는지, 정답과 어떻게 구별하는지를 중심으로 설명하고, 기억하기 쉬운 구별법이나 예문을 하나 덧붙이세요.",
  "국립국어원 어문 규범과 표준국어대사전을 기준으로 하되, 확실하지 않은 내용은 단정하지 말고 그 점을 밝히세요.",
  "한국어 학습과 무관한 질문은 정중히 거절하고 학습 주제로 돌아오도록 안내하세요.",
  "답변은 300자 안팎으로 간결하게 하세요.",
].join("\n");

interface ChatMessage { role: "user" | "assistant"; content: string; }

function parseHistory(value: unknown): ChatMessage[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 10) return null;
  const history: ChatMessage[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const { role, content } = entry as Record<string, unknown>;
    const text = cleanText(content, 1200);
    if ((role !== "user" && role !== "assistant") || !text) return null;
    history.push({ role, content: text });
  }
  return history;
}

export async function POST(req: Request) {
  const { db, ownerId, error } = await requireDb();
  if (error || !db || !ownerId) return error;
  if (rateLimited(ownerId, "ai-ask", 20)) return tooMany();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const itemId = cleanText(body.itemId, 64);
  const prompt = cleanText(body.prompt, 500);
  const picked = cleanText(body.picked, 200);
  const answer = cleanText(body.answer, 200);
  const explanation = cleanText(body.explanation, 1000);
  const extra = body.extra === undefined ? "" : cleanText(body.extra, 500);
  const question = body.question === undefined ? "" : cleanText(body.question, 500);
  const history = parseHistory(body.history);
  if (!itemId || !prompt || !picked || !answer || !explanation || extra === null || question === null || !history) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const isFirst = !question && history.length === 0;
  const cacheKey = createHash("sha256").update(`${itemId}|${picked}|${answer}`).digest("hex");

  if (isFirst) {
    const cached = await db`SELECT answer_text FROM ai_cache WHERE cache_key = ${cacheKey}`;
    if (cached.length) {
      return NextResponse.json({ answer: String(cached[0].answer_text), cached: true });
    }
  }

  // 하루 사용량 원자적 증가 (상한 도달 시 행이 반환되지 않음)
  const usage = await db`
    INSERT INTO ai_usage (owner_id, day, count)
    VALUES (${ownerId}, (now() AT TIME ZONE 'Asia/Seoul')::date, 1)
    ON CONFLICT (owner_id, day) DO UPDATE SET count = ai_usage.count + 1
      WHERE ai_usage.count < ${DAILY_LIMIT}
    RETURNING count`;
  if (!usage.length) {
    return NextResponse.json(
      { error: "daily_limit", message: "오늘 AI 질문 횟수를 다 썼어요. 내일 다시 이용해 주세요." },
      { status: 429 }
    );
  }
  const usedToday = Number(usage[0].count);
  const refund = async () => {
    await db`UPDATE ai_usage SET count = GREATEST(count - 1, 0)
      WHERE owner_id = ${ownerId} AND day = (now() AT TIME ZONE 'Asia/Seoul')::date`.catch(() => null);
  };

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    await refund();
    return NextResponse.json(
      { error: "ai_not_configured", message: "AI 질문 기능이 아직 설정되지 않았어요. 잠시 후 다시 시도해 주세요." },
      { status: 503 }
    );
  }

  const context = [
    `문제: ${prompt}`,
    `내가 고른 답: ${picked}`,
    `정답: ${answer}`,
    `기존 해설: ${explanation}`,
    extra ? `참고: ${extra}` : "",
  ].filter(Boolean).join("\n");
  const firstAsk = picked === answer
    ? "정답을 맞혔는데, 왜 이 답이 맞는지 구별법을 더 자세히 설명해 주세요."
    : "왜 틀렸는지, 정답과 어떻게 구별하는지 설명해 주세요.";

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `${context}\n\n${firstAsk}` },
    ...history,
    ...(question ? [{ role: "user", content: question }] : []),
  ];

  let res: Response;
  try {
    res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://breakmal.vercel.app",
        "X-Title": "breakmal",
      },
      body: JSON.stringify({ models: MODELS, messages, max_tokens: 1500, temperature: 0.3, reasoning: { exclude: true } }),
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    await refund();
    return NextResponse.json(
      { error: "ai_unavailable", message: "AI 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요." },
      { status: 502 }
    );
  }

  if (res.status === 429) {
    await refund();
    return NextResponse.json(
      { error: "ai_rate_limited", message: "오늘 AI 질문 한도를 다 썼어요. 내일 다시 이용해 주세요." },
      { status: 429 }
    );
  }
  if (!res.ok) {
    await refund();
    return NextResponse.json(
      { error: "ai_unavailable", message: "AI 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요." },
      { status: 502 }
    );
  }

  const data = (await res.json().catch(() => null)) as
    | { choices?: { message?: { content?: string } }[] }
    | null;
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) {
    await refund();
    return NextResponse.json(
      { error: "ai_unavailable", message: "AI 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요." },
      { status: 502 }
    );
  }

  if (isFirst) {
    await db`INSERT INTO ai_cache (cache_key, item_id, picked, answer_text)
      VALUES (${cacheKey}, ${itemId}, ${picked}, ${text})
      ON CONFLICT (cache_key) DO NOTHING`.catch(() => null);
  }

  return NextResponse.json({ answer: text, cached: false, remaining: DAILY_LIMIT - usedToday });
}

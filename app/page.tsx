"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import confusionsData from "@/data/confusions.json";
import vocabData from "@/data/vocab.json";
import writingData from "@/data/writing.json";
import { ZONES, type Zone } from "@/lib/zones";
import { signIn, signOut } from "next-auth/react";

interface Confusion { id: string; category: string; title: string; rule: string; correct: string; wrong: string; example: string; choices: string[]; answer: string; explanation: string; }
interface Vocab { id: string; category: string; prompt: string; choices: string[]; answer: string; explanation: string; example: string; }
interface WritingPrompt { id: string; title: string; prompt: string; starter: string; model: string; }
interface QuizItem { id: string; category: string; prompt: string; choices: string[]; answer: string; explanation: string; extra?: string; }
interface Attempt { itemId: string; category: string; correct: boolean; at: string; synced?: boolean; }
interface RecordItem { id: string; kind: string; title: string; body: string; at: string; synced?: boolean; serverId?: number; }
interface WritingItem { id: string; promptId: string; title: string; body: string; at: string; synced?: boolean; serverId?: number; }
interface LocalState {
  attempts: Attempt[]; records: RecordItem[]; writings: WritingItem[];
  review: Record<string, { category: string; streak: number; due: string }>;
}

const confusions = confusionsData as Confusion[];
const vocab = vocabData as Vocab[];
const writingPrompts = writingData as WritingPrompt[];
const LS_KEY = "breakmal-v1";
const emptyLocal: LocalState = { attempts: [], records: [], writings: [], review: {} };

const confusionQuiz = (c: Confusion): QuizItem => ({
  id: c.id, category: c.category, prompt: c.example, choices: c.choices, answer: c.answer,
  explanation: c.explanation, extra: c.rule,
});
const vocabQuiz = (v: Vocab): QuizItem => ({
  id: v.id, category: v.category, prompt: v.prompt, choices: v.choices, answer: v.answer,
  explanation: v.explanation, extra: v.example,
});
const allQuiz: QuizItem[] = [...confusions.map(confusionQuiz), ...vocab.map(vocabQuiz)];

function seededPick<T>(items: T[], count: number, seedText: string): T[] {
  let seed = 0;
  for (const ch of seedText) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

// AI 답변의 **굵게** 표기만 실제 굵은 글씨로 렌더링
function renderBold(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4
      ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part
  );
}

interface AiMessage { role: "user" | "assistant"; content: string; }
const AI_MAX_TURNS = 5; // 첫 설명 + 후속 질문 4회

function AiAsk({ item, picked, authenticated }: { item: QuizItem; picked: string; authenticated: boolean }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const userTurns = messages.filter((m) => m.role === "user").length;
  const inFlight = useRef(false);

  const ask = async (question?: string) => {
    if (inFlight.current) return; // 설명 준비 중 연속 질문 방지
    inFlight.current = true;
    setLoading(true);
    setError("");
    const history = messages;
    if (question) setMessages((prev) => [...prev, { role: "user", content: question }]);
    try {
      const res = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: item.id, prompt: item.prompt, picked, answer: item.answer,
          explanation: item.explanation, extra: item.extra, question, history,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? "AI 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.");
        if (question) setMessages(history);
        return;
      }
      setMessages((prev) => [...prev, { role: "assistant", content: String(data.answer) }]);
    } catch {
      setError("AI 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.");
      if (question) setMessages(history);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <div style={{ marginTop: 10 }}>
        <button className="btn ghost small" onClick={() => { setOpen(true); if (authenticated) void ask(); }}>
          {picked === item.answer ? "AI에게 왜 정답인지 묻기" : "AI에게 왜 틀렸는지 묻기"}
        </button>
      </div>
    );
  }

  return (
    <div className="ai-chat">
      {!authenticated ? (
        <>
          <p style={{ margin: "0 0 10px" }}>AI 질문은 로그인한 분만 쓸 수 있어요. 로그인하면 바로 물어볼 수 있습니다.</p>
          <button className="btn small" onClick={() => void signIn("google")}>구글로 로그인</button>
        </>
      ) : (
        <>
          {messages.map((m, i) => (
            <div key={i} className={`ai-msg ${m.role}`}>{renderBold(m.content)}</div>
          ))}
          {loading && <div className="ai-msg assistant muted">AI가 설명을 준비하고 있어요…</div>}
          {error && <div className="ai-error" role="alert">{error}</div>}
          {messages.length > 0 && userTurns < AI_MAX_TURNS - 1 ? (
            <div className="ai-input-row">
              <input type="text" value={input} maxLength={500} disabled={loading} placeholder={loading ? "AI가 설명을 준비하고 있어요…" : "이어서 궁금한 점을 물어보세요"}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && input.trim() && !loading) {
                    const q = input.trim(); setInput(""); void ask(q);
                  }
                }} />
              <button className="btn small" disabled={loading || !input.trim()}
                onClick={() => { const q = input.trim(); setInput(""); void ask(q); }}>
                보내기
              </button>
            </div>
          ) : messages.length > 0 && (
            <p className="muted" style={{ margin: "8px 0 0" }}>이 문제에 대한 AI 질문은 여기까지예요. 다른 문제에서도 물어보세요.</p>
          )}
          <p className="ai-note">질문 내용은 AI 답변을 위해 OpenRouter로 전송돼요. 하루 20회까지 쓸 수 있습니다.</p>
        </>
      )}
    </div>
  );
}

function QuizCard({ item, onAttempt, authenticated }: {
  item: QuizItem;
  onAttempt: (item: QuizItem, correct: boolean) => void;
  authenticated: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const choose = (choice: string) => {
    if (picked) return;
    setPicked(choice);
    onAttempt(item, choice === item.answer);
  };
  return (
    <div className="card">
      <span className="tag">{item.category}</span>
      <p style={{ fontSize: 17, margin: "10px 0 0" }}>{item.prompt}</p>
      <div className="choices">
        {item.choices.map((choice) => (
          <button key={choice} className={`choice ${picked ? (choice === item.answer ? "correct" : choice === picked ? "wrong" : "") : ""}`}
            disabled={Boolean(picked)} onClick={() => choose(choice)}>
            {choice}
          </button>
        ))}
      </div>
      {picked && (
        <div className={`feedback ${picked === item.answer ? "good" : "bad"}`}>
          <b>{picked === item.answer ? "정답이에요." : `아쉬워요. 정답은 “${item.answer}”예요.`}</b>
          <div>{item.explanation}</div>
          {item.extra && <div className="muted" style={{ marginTop: 6 }}>{item.extra}</div>}
          <AiAsk item={item} picked={picked} authenticated={authenticated} />
        </div>
      )}
    </div>
  );
}

type Tab = "today" | "confusions" | "vocab" | "records";

export default function Home() {
  const [tab, setTab] = useState<Tab>("today");
  const [local, setLocal] = useState<LocalState>(emptyLocal);
  const [auth, setAuth] = useState<{ authenticated: boolean; googleConfigured: boolean; dbConfigured: boolean } | null>(null);
  const [serverAttempts, setServerAttempts] = useState<Attempt[]>([]);
  const [notice, setNotice] = useState("");
  const loaded = useRef(false);

  const [confCat, setConfCat] = useState("전체");
  const [confQuery, setConfQuery] = useState("");
  const [vocabCat, setVocabCat] = useState("전체");
  const [vocabSeed, setVocabSeed] = useState(0);
  const [openConf, setOpenConf] = useState<string | null>(null);
  const [writingIdx, setWritingIdx] = useState(0);
  const [writingText, setWritingText] = useState("");
  const [showModel, setShowModel] = useState(false);
  const [guestPromptDismissed, setGuestPromptDismissed] = useState(false);
  const [recKind, setRecKind] = useState("막힌 표현");
  const [recTitle, setRecTitle] = useState("");
  const [recBody, setRecBody] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) setLocal({ ...emptyLocal, ...JSON.parse(raw) });
    } catch { /* 폴백 무시 */ }
    loaded.current = true;
    fetch("/api/me").then((r) => r.json()).then(setAuth).catch(() => setAuth(null));
  }, []);

  useEffect(() => {
    if (loaded.current) localStorage.setItem(LS_KEY, JSON.stringify(local));
  }, [local]);

  const fetchState = async () => {
    const res = await fetch("/api/state");
    if (!res.ok) return;
    const data = await res.json();
    setServerAttempts((data.attempts ?? []).map((a: Record<string, unknown>) => ({
      itemId: String(a.item_id), category: String(a.category), correct: Boolean(a.correct),
      at: String(a.created_at), synced: true,
    })));
    setLocal((prev) => {
      const recKey = (r: { kind: string; title: string; body: string }) => `${r.kind}|${r.title}|${r.body}`;
      const serverRecords: RecordItem[] = (data.records ?? []).map((r: Record<string, unknown>) => ({
        id: `s${r.id}`, serverId: Number(r.id), kind: String(r.kind), title: String(r.title),
        body: String(r.body ?? ""), at: String(r.created_at), synced: true,
      }));
      const serverKeys = new Set(serverRecords.map(recKey));
      const records = [...serverRecords, ...prev.records.filter((r) => !r.synced && !serverKeys.has(recKey(r)))];
      const serverWritings: WritingItem[] = (data.writings ?? []).map((w: Record<string, unknown>) => ({
        id: `s${w.id}`, serverId: Number(w.id), promptId: String(w.prompt_id ?? ""), title: String(w.title ?? ""),
        body: String(w.body), at: String(w.created_at), synced: true,
      }));
      const wKeys = new Set(serverWritings.map((w) => w.body));
      const writings = [...serverWritings, ...prev.writings.filter((w) => !w.synced && !wKeys.has(w.body))];
      const review = { ...prev.review };
      for (const r of data.review ?? []) {
        review[String(r.item_id)] = { category: String(r.category), streak: Number(r.streak), due: String(r.due_at) };
      }
      return { ...prev, records, writings, review };
    });
  };

  const syncedOnce = useRef(false);
  useEffect(() => {
    if (auth?.authenticated && auth.dbConfigured && loaded.current && !syncedOnce.current) {
      syncedOnce.current = true;
      // 비로그인 때 localStorage에 쌓인 임시 진도를 로그인 후 DB로 병합
      void syncLocal(local);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.authenticated, auth?.dbConfigured]);

  const syncLocal = async (state: LocalState) => {
    for (const r of state.records.filter((x) => !x.synced)) {
      await fetch("/api/records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) }).catch(() => null);
    }
    for (const w of state.writings.filter((x) => !x.synced)) {
      await fetch("/api/writings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(w) }).catch(() => null);
    }
    for (const a of state.attempts.filter((x) => !x.synced)) {
      await fetch("/api/attempts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) }).catch(() => null);
    }
    setLocal((prev) => ({
      ...prev,
      records: prev.records.map((r) => ({ ...r, synced: true })),
      writings: prev.writings.map((w) => ({ ...w, synced: true })),
      attempts: prev.attempts.map((a) => ({ ...a, synced: true })),
    }));
    await fetchState();
  };

  const attempts = useMemo(
    () => [...serverAttempts, ...local.attempts.filter((a) => !a.synced)],
    [serverAttempts, local.attempts]
  );

  const zoneProgress = (zone: Zone): number => {
    if (zone.tab === "writing") return local.writings.length;
    const correctIds = new Set(attempts.filter((a) => a.correct && a.category === zone.category).map((a) => a.itemId));
    return correctIds.size;
  };


  const onAttempt = (item: QuizItem, correct: boolean) => {
    const attempt: Attempt = { itemId: item.id, category: item.category, correct, at: new Date().toISOString() };
    setLocal((prev) => {
      const prevReview = prev.review[item.id];
      const streak = correct ? (prevReview?.streak ?? 0) + 1 : 0;
      const days = correct ? [1, 3, 7][Math.min(streak - 1, 2)] : 1;
      const due = new Date(Date.now() + days * 86400000).toISOString();
      return {
        ...prev,
        attempts: [...prev.attempts, attempt],
        review: { ...prev.review, [item.id]: { category: item.category, streak, due } },
      };
    });
    if (auth?.authenticated && auth.dbConfigured) {
      void fetch("/api/attempts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id, category: item.category, correct }),
      }).then(() => setLocal((prev) => ({
        ...prev,
        attempts: prev.attempts.map((a) => (a.at === attempt.at ? { ...a, synced: true } : a)),
      }))).catch(() => null);
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  const dueItems = useMemo(() => {
    const now = Date.now();
    return Object.entries(local.review)
      .filter(([, r]) => new Date(r.due).getTime() <= now)
      .map(([id]) => allQuiz.find((q) => q.id === id))
      .filter((q): q is QuizItem => Boolean(q))
      .slice(0, 4);
  }, [local.review]);
  const todayQuiz = useMemo(() => {
    const dueIds = new Set(dueItems.map((q) => q.id));
    const conf = seededPick(confusions.filter((c) => !dueIds.has(c.id)), 5, `${today}-c`).map(confusionQuiz);
    const voc = seededPick(vocab.filter((v) => !dueIds.has(v.id)), 5, `${today}-v`).map(vocabQuiz);
    return [...dueItems, ...conf, ...voc].slice(0, 10);
  }, [today, dueItems]);
  const todayQuizIds = new Set(todayQuiz.map((q) => q.id));
  const todayAttempts = attempts.filter((a) => a.at.slice(0, 10) === today && todayQuizIds.has(a.itemId));
  const todayAnswered = new Set(todayAttempts.map((a) => a.itemId)).size;
  const todayCorrect = new Set(todayAttempts.filter((a) => a.correct).map((a) => a.itemId)).size;
  const todayDone = todayQuiz.length > 0 && todayAnswered >= todayQuiz.length;
  const todayWriting = writingPrompts[seededPick(writingPrompts.map((_, i) => i), 1, `${today}-w`)[0] ?? 0];
  const currentWriting = writingPrompts[writingIdx % writingPrompts.length];

  const saveWriting = async (prompt: WritingPrompt, text: string) => {
    if (!text.trim()) return;
    const item: WritingItem = {
      id: `l${Date.now()}`, promptId: prompt.id, title: prompt.title,
      body: text.trim(), at: new Date().toISOString(),
    };
    setLocal((prev) => ({ ...prev, writings: [item, ...prev.writings] }));
    setWritingText("");
    setNotice("글쓰기를 저장했어요.");
    if (auth?.authenticated && auth.dbConfigured) {
      const res = await fetch("/api/writings", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item),
      }).catch(() => null);
      if (res?.ok) setLocal((prev) => ({
        ...prev, writings: prev.writings.map((w) => (w.id === item.id ? { ...w, synced: true } : w)),
      }));
    }
  };

  const addRecord = async () => {
    if (!recTitle.trim()) return;
    const item: RecordItem = {
      id: `l${Date.now()}`, kind: recKind, title: recTitle.trim(), body: recBody.trim(),
      at: new Date().toISOString(),
    };
    setLocal((prev) => ({ ...prev, records: [item, ...prev.records] }));
    setRecTitle(""); setRecBody("");
    if (auth?.authenticated && auth.dbConfigured) {
      const res = await fetch("/api/records", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item),
      }).catch(() => null);
      if (res?.ok) setLocal((prev) => ({
        ...prev, records: prev.records.map((r) => (r.id === item.id ? { ...r, synced: true } : r)),
      }));
    }
  };

  const deleteRecord = async (item: RecordItem) => {
    setLocal((prev) => ({ ...prev, records: prev.records.filter((r) => r.id !== item.id) }));
    if (item.serverId && auth?.authenticated) {
      await fetch(`/api/records?id=${item.serverId}`, { method: "DELETE" }).catch(() => null);
    }
  };

  const deleteAllData = async () => {
    if (!window.confirm("서버와 이 기기에 저장된 내 학습기록을 모두 삭제할까요? 되돌릴 수 없어요.")) return;
    if (auth?.authenticated && auth.dbConfigured) {
      await fetch("/api/me/data", { method: "DELETE" }).catch(() => null);
    }
    setLocal(emptyLocal);
    setServerAttempts([]);
    setNotice("내 데이터를 모두 삭제했어요.");
  };

  const stats = useMemo(() => {
    const byCat = new Map<string, { total: number; correct: number }>();
    for (const a of attempts) {
      const s = byCat.get(a.category) ?? { total: 0, correct: 0 };
      s.total += 1; if (a.correct) s.correct += 1;
      byCat.set(a.category, s);
    }
    return [...byCat.entries()].sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total);
  }, [attempts]);

  const wrongItems = useMemo(() => {
    const latest = new Map<string, Attempt>();
    for (const a of attempts) latest.set(a.itemId, a);
    return [...latest.values()].filter((a) => !a.correct)
      .map((a) => allQuiz.find((q) => q.id === a.itemId)).filter((q): q is QuizItem => Boolean(q));
  }, [attempts]);

  const confCats = ["전체", ...Array.from(new Set(confusions.map((c) => c.category)))];
  const vocabCats = ["전체", ...Array.from(new Set(vocab.map((v) => v.category)))];
  const filteredConf = confusions.filter((c) =>
    (confCat === "전체" || c.category === confCat) &&
    (!confQuery || `${c.title} ${c.rule} ${c.correct} ${c.example}`.includes(confQuery)));
  const filteredVocab = seededPick(
    vocab.filter((v) => vocabCat === "전체" || v.category === vocabCat),
    10, `vocab-${vocabCat}-${vocabSeed}`);

  return (
    <div className="wrap">
      <header className="hero">
        <div className="spread">
          <div className="en">BREAKMAL</div>
          {auth?.authenticated ? (
            <button className="btn light-ghost small" onClick={() => void signOut()}>로그아웃</button>
          ) : (
            <button className="btn light small" onClick={() => void signIn("google")}>구글 로그인</button>
          )}
        </div>
        <h1>말뽀</h1>
        <p>헷갈리는 표현과 어휘를 매일 조금씩. 오늘도 한 구역씩 클리어해요.</p>
      </header>

      {notice && <div className="card" role="status">{notice}</div>}

      {tab === "today" && (
        <>
          {auth && !auth.authenticated && (
            <div className="card guest-banner">
              <b>게스트로 푸는 중이에요</b>
              <p className="muted" style={{ margin: "6px 0 12px" }}>
                로그인하면 오답·기록이 폰과 맥에서 동기화돼요. 게스트 기록도 로그인하면 계정으로 병합됩니다.
              </p>
              <button className="btn" onClick={() => void signIn("google")}>구글로 로그인</button>
            </div>
          )}
          {auth?.authenticated && (
            <div className="card sync-line">구글 로그인됨 · 기록 동기화 중</div>
          )}
          <div className="card">
            <h2>오늘의 훈련</h2>
            <p className="muted">
              맞춤법 5 + 어휘 5{dueItems.length ? `, 복습 예정 ${dueItems.length}개 포함` : ""}.
              구역마다 5개 이상 맞히면 클리어예요.
            </p>
            <div className="stat-grid">
              <div className="stat"><b>{attempts.length}</b>푼 문제</div>
              <div className="stat"><b>{attempts.filter((a) => a.correct).length}</b>맞힌 문제</div>
              <div className="stat"><b>{ZONES.filter((z) => zoneProgress(z) >= z.clearAt).length}</b>클리어한 구역</div>
            </div>
          </div>
          {todayQuiz.map((item) => <QuizCard key={`${today}-${item.id}`} item={item} onAttempt={onAttempt} authenticated={Boolean(auth?.authenticated)} />)}
          {todayDone && auth && !auth.authenticated && !guestPromptDismissed && (
            <div className="card guest-banner">
              <h2>오늘의 훈련 완료</h2>
              <p className="muted">{todayQuiz.length}문제 중 {todayCorrect}문제 정답. 이 기록을 계정에 저장할까요?</p>
              <div className="row">
                <button className="btn" onClick={() => void signIn("google")}>구글로 로그인하고 저장</button>
                <button className="btn ghost" onClick={() => setGuestPromptDismissed(true)}>게스트로 계속하기</button>
              </div>
            </div>
          )}
          <div className="card">
            <span className="tag">오늘의 글쓰기</span>
            <h3 style={{ marginTop: 8 }}>{todayWriting.title}</h3>
            <p>{todayWriting.prompt}</p>
            <p className="muted">시작 문장: {todayWriting.starter}</p>
            <textarea value={writingText} onChange={(e) => setWritingText(e.target.value)}
              placeholder="세 문장으로 풀어 써 보세요." />
            <div className="row">
              <button className="btn" onClick={() => void saveWriting(todayWriting, writingText)}>저장</button>
              <button className="btn ghost" onClick={() => setShowModel(!showModel)}>모범 예시 {showModel ? "숨기기" : "보기"}</button>
            </div>
            {showModel && <div className="rule">{todayWriting.model}</div>}
          </div>
        </>
      )}

      {tab === "confusions" && (
        <>
          <div className="card">
            <h2>헷갈림</h2>
            <p className="muted">단어쌍·띄어쓰기·어미·표기 {confusions.length}항목. 글 쓰다 막히면 검색하세요.</p>
            <input type="search" placeholder="검색: 되, 띄어쓰기, 며칠…" value={confQuery}
              onChange={(e) => setConfQuery(e.target.value)} />
            <div className="chips">
              {confCats.map((cat) => (
                <button key={cat} className={`chip ${confCat === cat ? "on" : ""}`} onClick={() => setConfCat(cat)}>{cat}</button>
              ))}
            </div>
          </div>
          {filteredConf.map((c) => (
            <div className="card" key={c.id}>
              <div className="spread">
                <div><span className="tag">{c.category}</span><b>{c.title}</b></div>
                <button className="btn ghost small" onClick={() => setOpenConf(openConf === c.id ? null : c.id)}>
                  {openConf === c.id ? "접기" : "퀴즈"}
                </button>
              </div>
              <div className="rule">{c.rule}</div>
              <p style={{ margin: "4px 0" }}>○ {c.correct}</p>
              <p className="muted" style={{ margin: "4px 0" }}>✕ {c.wrong}</p>
              {openConf === c.id && <QuizCard item={confusionQuiz(c)} onAttempt={onAttempt} authenticated={Boolean(auth?.authenticated)} />}
            </div>
          ))}
          {filteredConf.length === 0 && <div className="card">검색 결과가 없어요.</div>}
        </>
      )}

      {tab === "vocab" && (
        <>
          <div className="card">
            <h2>어휘</h2>
            <p className="muted">뜻 암기가 아니라, 문장 속에서 고르고 떠올리는 훈련이에요. 전체 {vocab.length}항목.</p>
            <div className="chips">
              {vocabCats.map((cat) => (
                <button key={cat} className={`chip ${vocabCat === cat ? "on" : ""}`} onClick={() => setVocabCat(cat)}>{cat}</button>
              ))}
              <button className="chip" onClick={() => setVocabSeed(vocabSeed + 1)}>새 문제 섞기</button>
            </div>
          </div>
          {filteredVocab.map((v) => <QuizCard key={`${vocabSeed}-${v.id}`} item={vocabQuiz(v)} onAttempt={onAttempt} authenticated={Boolean(auth?.authenticated)} />)}
          <div className="card">
            <span className="tag">문장 구역 · 글쓰기 훈련</span>
            <h3 style={{ marginTop: 8 }}>{currentWriting.title}</h3>
            <p>{currentWriting.prompt}</p>
            <p className="muted">시작 문장: {currentWriting.starter}</p>
            <textarea value={writingText} onChange={(e) => setWritingText(e.target.value)}
              placeholder="한 문장을 세 문장으로 풀어 써 보세요." />
            <div className="row">
              <button className="btn" onClick={() => void saveWriting(currentWriting, writingText)}>저장</button>
              <button className="btn ghost" onClick={() => setShowModel(!showModel)}>모범 예시 {showModel ? "숨기기" : "보기"}</button>
              <button className="btn ghost" onClick={() => { setWritingIdx(writingIdx + 1); setShowModel(false); }}>다른 주제</button>
            </div>
            {showModel && <div className="rule">{currentWriting.model}</div>}
          </div>
        </>
      )}

      {tab === "records" && (
        <>
          <div className="card">
            <h2>구역 진행도</h2>
            {ZONES.map((zone) => {
              const progress = zoneProgress(zone);
              return (
                <div className="list-item" key={zone.id}>
                  <div className="spread">
                    <b>{zone.name}</b>
                    <span className="muted">{progress} / {zone.clearAt} 클리어</span>
                  </div>
                  <div className="muted">{zone.desc}</div>
                  <div className="bar"><div style={{ width: `${Math.min(100, (progress / zone.clearAt) * 100)}%` }} /></div>
                </div>
              );
            })}
          </div>

          <div className="retro">
            <h2>▶ 내 기록</h2>
            {auth?.authenticated ? (
              <>
                <p className="muted">
                  구글 로그인됨. {auth.dbConfigured ? "기록이 사용자별로 분리돼 DB에 동기화됩니다." : "DB 미연결 상태라 이 기기에만 저장됩니다."}
                </p>
                <div className="row">
                  <button className="btn" onClick={() => void signOut()}>로그아웃</button>
                  <button className="btn ghost" onClick={() => void deleteAllData()}>내 데이터 전체 삭제</button>
                </div>
              </>
            ) : (
              <>
                <p className="muted">
                  {auth && !auth.googleConfigured
                    ? "구글 로그인이 아직 설정되지 않았어요. 그전까지 기록은 이 기기에만 저장되고, 로그인하면 병합됩니다."
                    : "학습 콘텐츠와 퀴즈는 로그인 없이 쓸 수 있어요. 기록을 기기 간에 동기화하려면 구글 로그인하세요. 이름·이메일은 저장하지 않습니다."}
                </p>
                <button className="btn" onClick={() => void signIn("google")}>▶ 구글로 로그인</button>
              </>
            )}
            <p className="muted" style={{ marginTop: 12 }}>
              <a href="/privacy" style={{ color: "#93c5fd" }}>개인정보 안내</a>
            </p>
          </div>

          <div className="card">
            <h2>기록 추가</h2>
            <p className="muted">살면서 막힌 표현, 좋은 문장을 그때그때 모아 두세요.</p>
            <select value={recKind} onChange={(e) => setRecKind(e.target.value)}>
              <option>막힌 표현</option><option>좋은 문장</option><option>헷갈림</option>
            </select>
            <input type="text" value={recTitle} placeholder="표현이나 문장" onChange={(e) => setRecTitle(e.target.value)} />
            <textarea value={recBody} placeholder="어떤 상황에서 막혔는지, 왜 좋은지 메모" onChange={(e) => setRecBody(e.target.value)} />
            <button className="btn" onClick={() => void addRecord()}>기록 저장</button>
          </div>

          <div className="card">
            <h2>내 기록 ({local.records.length})</h2>
            {local.records.length === 0 && <p className="muted">아직 기록이 없어요.</p>}
            {local.records.map((r) => (
              <div className="list-item" key={r.id}>
                <div className="spread">
                  <div><span className="tag">{r.kind}</span><b>{r.title}</b></div>
                  <button className="btn ghost small" onClick={() => void deleteRecord(r)}>삭제</button>
                </div>
                {r.body && <p className="muted" style={{ margin: "4px 0" }}>{r.body}</p>}
                <div className="muted">{new Date(r.at).toLocaleString("ko-KR")}{r.synced ? " · DB 동기화됨" : " · 이 기기에만 저장"}</div>
              </div>
            ))}
          </div>

          <div className="card">
            <h2>약점 통계</h2>
            {stats.length === 0 && <p className="muted">퀴즈를 풀면 카테고리별 정답률이 나와요.</p>}
            {stats.map(([cat, s]) => (
              <div className="list-item" key={cat}>
                <div className="spread"><b>{cat}</b><span className="muted">{s.correct}/{s.total} · {Math.round((s.correct / s.total) * 100)}%</span></div>
                <div className="bar"><div style={{ width: `${(s.correct / s.total) * 100}%` }} /></div>
              </div>
            ))}
          </div>

          <div className="card">
            <h2>오답노트 ({wrongItems.length})</h2>
            {wrongItems.length === 0 && <p className="muted">최근에 틀린 문제가 없어요.</p>}
            {wrongItems.slice(0, 10).map((item) => (
              <div className="list-item" key={item.id}>
                <span className="tag">{item.category}</span>
                <p style={{ margin: "6px 0" }}>{item.prompt}</p>
                <p className="muted" style={{ margin: 0 }}>정답: {item.answer} — {item.explanation}</p>
              </div>
            ))}
          </div>

          <div className="card">
            <h2>글쓰기 기록 ({local.writings.length})</h2>
            {local.writings.length === 0 && <p className="muted">아직 쓴 글이 없어요. 오늘 탭에서 한 문장부터 풀어 보세요.</p>}
            {local.writings.map((w) => (
              <div className="list-item" key={w.id}>
                <b>{w.title || "글쓰기"}</b>
                <p style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{w.body}</p>
                <div className="muted">{new Date(w.at).toLocaleString("ko-KR")}{w.synced ? " · DB 동기화됨" : " · 이 기기에만 저장"}</div>
              </div>
            ))}
          </div>
        </>
      )}

      <nav className="bottom">
        <div className="inner">
          {([["today", "오늘"], ["confusions", "헷갈림"], ["vocab", "어휘"], ["records", "내 기록"]] as [Tab, string][]).map(([key, label]) => (
            <button key={key} className={tab === key ? "on" : ""} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
      </nav>
    </div>
  );
}

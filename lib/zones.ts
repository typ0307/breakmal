export interface Zone {
  id: string;
  name: string;
  tab: "confusions" | "vocab" | "writing";
  category: string;
  clearAt: number;
  desc: string;
}

export const ZONES: Zone[] = [
  { id: "pair", name: "단어쌍 구역", tab: "confusions", category: "단어쌍", clearAt: 5, desc: "되/돼, 안/않처럼 짝으로 헷갈리는 말" },
  { id: "spacing", name: "띄어쓰기 구역", tab: "confusions", category: "띄어쓰기", clearAt: 5, desc: "붙일까 띄울까, 그 경계" },
  { id: "ending", name: "어미·조사 구역", tab: "confusions", category: "어미·조사", clearAt: 5, desc: "-든지/-던지, -데/-대 같은 끝맺음" },
  { id: "spelling", name: "표기 구역", tab: "confusions", category: "자주 틀리는 표기", clearAt: 5, desc: "며칠, 금세처럼 외워 두면 끝나는 표기" },
  { id: "rephrase", name: "바꿔 말하기 구역", tab: "vocab", category: "바꿔 말하기", clearAt: 5, desc: "뭉뚱그린 표현을 정확하게 세분화" },
  { id: "situation", name: "상황별 표현 구역", tab: "vocab", category: "상황별 표현", clearAt: 5, desc: "거절·사과·요청·위로의 단계 조절" },
  { id: "collocation", name: "단어 호응 구역", tab: "vocab", category: "단어 호응", clearAt: 5, desc: "같이 쓰는 짝을 익히기" },
  { id: "recall", name: "떠올리기 구역", tab: "vocab", category: "떠올리기", clearAt: 5, desc: "상황을 보고 단어를 먼저 떠올리기" },
  { id: "sentence", name: "문장 구역", tab: "writing", category: "글쓰기", clearAt: 2, desc: "한 문장을 세 문장으로 풀어 쓰기" },
];

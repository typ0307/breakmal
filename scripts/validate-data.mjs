import { readFileSync } from "fs";

function load(name) {
  return JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));
}
const confusions = load("confusions.json");
const vocab = load("vocab.json");
const writing = load("writing.json");
const errors = [];

function checkQuiz(items, label, min) {
  if (items.length < min) errors.push(`${label}: ${items.length}개 < 최소 ${min}개`);
  const ids = new Set();
  for (const item of items) {
    if (ids.has(item.id)) errors.push(`${label}: id 중복 ${item.id}`);
    ids.add(item.id);
    if (!item.choices?.includes(item.answer)) errors.push(`${label} ${item.id}: answer가 choices에 없음`);
    if (new Set(item.choices).size !== item.choices.length) errors.push(`${label} ${item.id}: choices 중복`);
  }
  const dist = {};
  for (const i of items) dist[i.category] = (dist[i.category] ?? 0) + 1;
  console.log(label, items.length, dist);
}
checkQuiz(confusions, "confusions", 80);
checkQuiz(vocab, "vocab", 80);
for (const c of confusions) {
  if (!c.example?.includes("___")) errors.push(`confusions ${c.id}: example에 ___ 없음`);
  if (!c.rule || !c.correct || !c.wrong) errors.push(`confusions ${c.id}: rule/correct/wrong 누락`);
}
if (writing.length < 30) errors.push(`writing: ${writing.length}개 < 최소 30개`);
console.log("writing", writing.length);

if (errors.length) {
  console.error("검증 실패:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("데이터 검증 통과");

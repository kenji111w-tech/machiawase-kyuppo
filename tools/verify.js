#!/usr/bin/env node
/* まちあわせキュッポ：問題の 検証（作る前の 関門）
 *   node tools/verify.js            手作り 10面（解ける・目標の拍・しくみが 要るか）＋ 今日の1問 400日（解ける・答えが 決まりに 合う）＋ golden と くらべる
 *   node tools/verify.js --golden   tests/daily_golden.json を 書き直す（公開後は やらない）
 *   node tools/verify.js --days N   日数を かえる */
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../js/engine.js'), STAGES = require('../js/stages.js'), D = require('../js/daily.js');
const args = process.argv.slice(2), GOLD = path.join(__dirname, '..', 'tests', 'daily_golden.json');
const days = +(args[args.indexOf('--days') + 1] || 0) || 400;
let bad = 0;
function ng(msg) { bad++; console.log('  NG  ' + msg); }

console.log('== 手作り ステージ');
function solveMap(def, edit) {
  const d = Object.assign({}, def, { map: def.map.map(edit) });
  return E.solve(E.parse(d), { maxT: 30, cap: 1e6 });
}
const NEED = { s04: ['b', '.'], s06: ['m', '.'], s07: ['=', '.'], s09: ['v', '#'] };   // そのしくみを 消すと 解けない／目標が かわる
STAGES.forEach(st => {
  const S = E.parse(st), t0 = Date.now(), r = E.solve(S, { maxT: 30, cap: 1e6 });
  if (!r) return ng(st.id + ' 解けない');
  const c = E.check(S, r.paths);
  if (!c.ok) ng(st.id + ' 答えが 決まりに 合わない');
  if (r.T !== st.target) ng(st.id + ' 目標 ' + st.target + ' ≠ ソルバー ' + r.T);
  let need = '';
  if (NEED[st.id]) { const w = solveMap(st, row => row.split(NEED[st.id][0]).join(NEED[st.id][1])); need = w ? ('（なしだと ' + w.T + '拍）') : '（なしだと 解けない）'; if (w && w.T === r.T) ng(st.id + ' しくみが 要らない'); }
  const ear = S.agents.map(a => E.earliest(S, a));
  console.log(`  OK  ${st.id} ${st.name}  目標 ${r.T}拍  答えの数 ${r.count}  それぞれ最短 ${ear.join('/')} ${need} ${Date.now() - t0}ms`);
});

console.log('== 今日の1問 ' + days + '日');
const start = D.dateOf(1), gold = {};
let maxMs = 0, sumMs = 0;
const byWd = [[], [], [], [], [], [], []];
for (let k = 0; k < days; k++) {
  const date = D.addDays(start, k), t0 = Date.now();
  let p;
  try { p = D.puzzle(date); } catch (e) { ng(date + ' 作れない ' + e.message); continue; }
  const ms = Date.now() - t0; maxMs = Math.max(maxMs, ms); sumMs += ms;
  const S = E.parse(p);
  const c = E.check(S, p.answer);
  if (!c.ok || c.T !== p.target) ng(date + ' 答えが 合わない');
  // もう1度 ソルバーで（目標の 拍が いちばん 早いか）
  const r = E.solve(S, { maxT: p.target, cap: 10 });
  if (!r || r.T !== p.target) ng(date + ' 目標が ちがう');
  byWd[p.wd].push(p.count);
  if (k < 28 || k % 50 === 0) gold[date] = { map: p.map, slow: p.slow, target: p.target };
}
const med = a => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
console.log('  曜日ごとの 答えの数（中央）：' + byWd.map((a, i) => D.WD[i] + ' ' + med(a)).join(' / '));
console.log(`  作る時間：平均 ${(sumMs / days).toFixed(0)}ms  最大 ${maxMs}ms`);
if (args.includes('--golden')) { fs.writeFileSync(GOLD, JSON.stringify(gold, null, 1) + '\n'); console.log('  golden を 書きました（' + Object.keys(gold).length + '日）'); }
else if (fs.existsSync(GOLD)) {
  const g = JSON.parse(fs.readFileSync(GOLD, 'utf8'));
  Object.keys(g).forEach(d => { const p = D.puzzle(d); if (JSON.stringify({ map: p.map, slow: p.slow, target: p.target }) !== JSON.stringify(g[d])) ng(d + ' golden と ちがう'); });
  console.log('  golden ' + Object.keys(g).length + '日 くらべた');
} else ng('golden が ない（--golden で 作る）');
console.log(bad ? `NG ${bad}` : '関門 OK：ぜんぶ 解ける');
process.exit(bad ? 1 : 0);

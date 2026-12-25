/* まちあわせキュッポ：今日の1問（日付だけで 決まる。サーバーなし・みんな 同じ問題）
 * - 日は 端末の 時刻で 0:00 に かわる。番号 #1 = 2026-12-21（月）。
 * - 庭（大きさ・木・ゴール・スタートの 場所・ベンチ）は 1週間（月〜日）同じ。毎日 少しだけ かわる：門（さく）と 水たまり（ぬかるみ）。
 * - 月 やさしい → 日 むずかしい（人数・のんびり・答えの 数）。
 * - 作り方は「答えが 先」：まず 庭で 同じ拍に 着く ぶつからない 道を 作る → その道に かからない ところに 門・水たまりを 足す
 *   → ソルバーで いちばん 早い 拍（目標）と 答えの 数を 出す。候補を いくつか 作り、曜日の むずかしさに 近い ものを えらぶ。
 * ブラウザと node の 両方で 動く（tools/verify.js が 400日ぶん 確かめ、tests/daily_golden.json と くらべる）。 */
(function (root) {
  'use strict';
  var E = typeof module === 'object' && module.exports ? require('./engine.js') : root.MachiEngine;
  var EPOCH = Date.UTC(2026, 11, 21);   // #1（月曜日）

  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function rng(seed) {
    var a = seed >>> 0;
    var f = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.int = function (n) { return Math.floor(f() * n); };
    f.pick = function (arr) { return arr[f.int(arr.length)]; };
    f.shuffle = function (arr) { for (var i = arr.length - 1; i > 0; i--) { var j = f.int(i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
    return f;
  }
  function localDate(ms) {   // 端末の 時刻での 'YYYY-MM-DD'
    var d = new Date(ms == null ? Date.now() : ms);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function dayNum(date) { var p = date.split('-'); return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - EPOCH) / 864e5) + 1; }
  function dateOf(num) { var d = new Date(EPOCH + (num - 1) * 864e5); return d.toISOString().slice(0, 10); }
  function addDays(date, k) { return dateOf(dayNum(date) + k); }
  function weekday(date) { return ((dayNum(date) - 1) % 7 + 7) % 7; }   // 0=月 … 6=日
  var WD = ['月', '火', '水', '木', '金', '土', '日'];

  // 曜日ごとの 決まり：n 人数 / slow のんびりの 数 / gates 門 / mud 水たまり / want 答えの 数の めやす（少ないほど むずかしい）
  var LEVEL = [
    { n: 2, slow: 0, gates: 2, mud: 0, slack: 2, want: 12 },
    { n: 2, slow: 0, gates: 3, mud: 1, slack: 2, want: 8 },
    { n: 3, slow: 0, gates: 3, mud: 1, slack: 2, want: 6 },
    { n: 3, slow: 1, gates: 5, mud: 0, slack: 1, want: 5 },
    { n: 3, slow: 1, gates: 4, mud: 1, slack: 2, want: 4 },
    { n: 3, slow: 1, gates: 5, mud: 2, slack: 2, want: 3 },
    { n: 4, slow: 1, gates: 6, mud: 1, slack: 1, want: 2 }
  ];

  /* ---- 1週間の 庭 ---- */
  var gardenCache = {};
  function garden(week) {
    if (gardenCache[week]) return gardenCache[week];
    var r = rng(hash('machiawase-garden-' + week));
    for (var tries = 0; tries < 200; tries++) {
      var W = 6 + r.int(2), H = 6 + r.int(2), N = W * H, g = [];
      for (var i = 0; i < N; i++) g.push('.');
      var gx = 2 + r.int(W - 4), gy = 2 + r.int(H - 4), goal = gy * W + gx;
      g[goal] = 'G';
      // スタート：4すみ の 近く（すみ か その となり）
      var corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(function (c) {
        var opts = [[c[0], c[1]], [c[0] + (c[0] ? -1 : 1), c[1]], [c[0], c[1] + (c[1] ? -1 : 1)]];
        opts = opts.filter(function (o) { return (o[0] + o[1] + gx + gy) % 2 === 0; });   // ゴールまでの 歩数が 偶数（のんびりの 子とも 合わせやすい）
        var o = r.pick(opts); return o[1] * W + o[0];
      });
      var starts = r.shuffle(corners.slice());
      // 木：まわり（スタート・ゴールの となり）を あけて 14% くらい
      var keep = {}; keep[goal] = 1;
      nbXY(W, H, goal).forEach(function (c) { keep[c] = 1; });
      starts.forEach(function (s) { keep[s] = 1; nbXY(W, H, s).forEach(function (c) { keep[c] = 1; }); });
      var trees = Math.round(N * (0.12 + r() * 0.06));
      for (var k = 0, guard = 0; k < trees && guard < 500; guard++) {
        var c = r.int(N); if (keep[c] || g[c] !== '.') continue;
        g[c] = r() < 0.75 ? '#' : 'R'; k++;
      }
      // ベンチ 1つ（ゴールから 2〜3 はなれた 草）
      var cand = [];
      for (c = 0; c < N; c++) if (g[c] === '.' && !keep[c]) { var dd = Math.abs(c % W - gx) + Math.abs(((c / W) | 0) - gy); if (dd >= 2 && dd <= 3) cand.push(c); }
      if (cand.length) g[r.pick(cand)] = 'b';
      if (!connected(W, H, g)) continue;
      var G = { week: week, W: W, H: H, cells: g, goal: goal, starts: starts };
      gardenCache[week] = G;
      return G;
    }
    throw new Error('garden');
  }
  function nbXY(W, H, c) {
    var x = c % W, y = (c / W) | 0, out = [];
    if (y > 0) out.push(c - W); if (x < W - 1) out.push(c + 1); if (y < H - 1) out.push(c + W); if (x > 0) out.push(c - 1);
    return out;
  }
  function connected(W, H, g) {
    var N = W * H, open = function (c) { return g[c] !== '#' && g[c] !== 'R' && g[c] !== 'F'; }, first = -1, cnt = 0;
    for (var c = 0; c < N; c++) if (open(c)) { cnt++; if (first < 0) first = c; }
    var seen = {}, st = [first], n = 0; seen[first] = 1;
    while (st.length) { var a = st.pop(); n++; nbXY(W, H, a).forEach(function (b) { if (!seen[b] && open(b)) { seen[b] = 1; st.push(b); } }); }
    return n === cnt;
  }
  function toMap(W, H, g) { var rows = []; for (var y = 0; y < H; y++) rows.push(g.slice(y * W, y * W + W).join('')); return rows; }

  // ちょうど T 拍で 着く 道を 1本 ランダムに（ほかの子は 見ない）
  function randomPath(L, r) {
    if (!L) return null;
    var keys = Object.keys(L[0]), k = keys[0], row = [L[0][k].s];
    for (var t = 0; t < L.length - 1; t++) { var nx = L[t][k].nx; k = nx[r.int(nx.length)]; row.push(L[t + 1][k].s); }
    return E.toPath(row);
  }

  /* ---- その日の 問題 ---- */
  var cache = {};
  function puzzle(date) {
    if (cache[date]) return cache[date];
    var num = dayNum(date), wd = weekday(date), week = Math.floor((num - 1) / 7), G = garden(week), L = LEVEL[wd];
    var r = rng(hash('machiawase-day-' + date)), best = null;
    var tries = 8 + wd * 2;
    for (var cand = 0; cand < tries + 30; cand++) {
      if (cand >= tries && best) break;
      // 作れないときの 予備：1つ やさしい 曜日の 決まりで（人数を へらす）
      var c = make(G, cand < tries + 15 ? L : LEVEL[Math.max(0, wd - 1)], r, date);
      if (!c) continue;
      c.score = Math.abs(Math.log((c.count + 1) / (L.want + 1))) - (wd >= 4 ? 0.05 * Math.min(c.near, 6) : 0);
      if (!best || c.score < best.score) best = c;
      if (best.score < 0.2) break;
    }
    if (!best) throw new Error('daily ' + date);
    var out = { date: date, num: num, wd: wd, wdName: WD[wd], week: week, id: 'd' + num, name: '今日の1問 #' + num,
      map: best.map, slow: best.slow, target: best.T, count: best.count, answer: best.answer, ansT: best.ansT, level: wd };
    cache[date] = out;
    return out;
  }
  function make(G, L, r, date) {
    var W = G.W, H = G.H, g = G.cells.slice(), n = L.n;
    var who = G.starts.slice(0, n);
    who.forEach(function (c, i) { g[c] = String(i + 1); });
    var slow = [];
    var order = r.shuffle([1, 2, 3, 4].slice(0, n));
    for (var i = 0; i < L.slow; i++) slow.push(order[i]);
    // 水たまり（ぬかるみ）は 先に 置く（答えが 通っても よい）
    var grass = []; for (var c0 = 0; c0 < W * H; c0++) if (g[c0] === '.' && !E.adjacent({ W: W }, c0, G.goal) && G.starts.indexOf(c0) < 0) grass.push(c0);
    r.shuffle(grass);
    for (i = 0; i < L.mud && i < grass.length; i++) g[grass[i]] = 'm';
    var S0 = E.parse({ id: 'x', map: toMap(W, H, g), slow: slow });
    var lo = 0;
    for (var a = 0; a < n; a++) { var e = E.earliest(S0, S0.agents[a]); if (e < 0) return null; lo = Math.max(lo, e); }
    // 答えを 先に：lo から lo+slack の どこかで、ぶつからない 道を さがす
    var T0 = lo + r.int(L.slack + 1), ans = null, T;
    for (T = T0; T <= T0 + 4 && !ans; T++) {
      var ok = true, AL = [];
      for (a = 0; a < n; a++) { AL[a] = E._alive(S0, S0.agents[a], T); if (!AL[a]) { ok = false; break; } }
      if (!ok) continue;
      for (var tr = 0; tr < 40; tr++) {
        var ps = []; for (a = 0; a < n; a++) ps.push(randomPath(AL[a], r));
        if (E.check(S0, ps).ok) { ans = ps; break; }
      }
      if (ans) break;
    }
    if (!ans) return null;
    // 答えに かからない ところに 門・水たまり（答えが そのまま 通る＝かならず 解ける）
    var used = {}; ans.forEach(function (p) { p.path.forEach(function (c) { used[c] = 1; }); });
    var free = []; for (var c = 0; c < W * H; c++) if (g[c] === '.' && !used[c]) free.push(c);
    r.shuffle(free);
    var gates = 0;
    for (i = 0; i < free.length && gates < L.gates; i++) {
      var cell = free[i];
      g[cell] = 'F'; if (!connected(W, H, g)) { g[cell] = '.'; continue; } gates++;
    }
    var map = toMap(W, H, g), S = E.parse({ id: 'x', map: map, slow: slow });
    if (!E.check(S, ans).ok) return null;
    var sol;
    try { sol = E.solve(S, { maxT: T, cap: 100000, limit: n >= 3 ? 6000 : 30000 }); } catch (err) { return null; }
    if (!sol) return null;
    return { map: map, slow: slow, T: sol.T, count: sol.count, answer: sol.paths, ansT: T, near: E.nearMisses(S, sol.paths) };
  }

  var api = { EPOCH: EPOCH, localDate: localDate, dayNum: dayNum, dateOf: dateOf, addDays: addDays, weekday: weekday, WD: WD,
    garden: garden, puzzle: puzzle, hash: hash, rng: rng, LEVEL: LEVEL };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MachiDaily = api;
})(this);

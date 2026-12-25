/* まちあわせキュッポ：ルールの心臓部（ブラウザと node の両方で動く。画面には さわらない）
 *
 * 時間は「拍」（整数）。ふつう＝1拍で1ます、のんびり＝2拍で1ます。ぬかるみ に入る 1歩は 2倍。
 * すべり台：上の ます から 下向きに 2ます の すべり台を こえて、3ます先へ 1拍で（のぼれない）。
 * ベンチ：その ます で 1〜3拍 まつ。細い橋：つながった 橋の ます には 同じ拍に 1体だけ。
 * ぶつかる＝同じ拍に 同じ ます（ゴールは べつ）／となり同士で 入れかわる／橋に 2体。
 * 道の 決まり：となりの ます へ 1歩ずつ。すぐ前の ます へ もどる＝消す（描くときの やり直し）なので、道には 出てこない。
 *              前に 通った ます を もう1度 通るのは よい（ぐるっと 回る）。ゴールに 入ったら 道は おわり。
 * 「いる ます」（ぶつかりの 判定）：動いている 間は 出発した ます に いる。着いた 拍から 次の ます。
 */
(function (root) {
  'use strict';
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];       // 上 右 下 左
  var SLIDE_CH = { '^': 0, '>': 1, 'v': 2, '<': 3 };
  var BLOCK = { '#': 'tree', '~': 'pond', 'R': 'rock', 'F': 'fence' };

  /* ---------- 面（ステージ）を 読む ---------- */
  // def = { id, name, map: [文字列…], slow: [番号…], target?, lead? }
  //  . 草  # 木  ~ 池  R 岩  F さく（今日の1問の 門）  G ゴール  1〜4 キュッポ  b ベンチ  m ぬかるみ  = 細い橋  ^>v< すべり台（2ます）
  function parse(def) {
    var rows = def.map, H = rows.length, W = rows[0].length, N = W * H;
    var S = { id: def.id, name: def.name, W: W, H: H, N: N, kind: [], goal: [], bench: [], mud: [], bridge: [], slideDir: [], agents: [], def: def };
    var starts = {};
    for (var y = 0; y < H; y++) {
      if (rows[y].length !== W) throw new Error(def.id + ': 行の長さが ちがう ' + y);
      for (var x = 0; x < W; x++) {
        var ch = rows[y][x], i = y * W + x, k = 'grass';
        if (BLOCK[ch]) k = BLOCK[ch];
        else if (ch === 'G') k = 'goal';
        else if (ch === 'b') k = 'bench';
        else if (ch === 'm') k = 'mud';
        else if (ch === '=') k = 'bridge';
        else if (SLIDE_CH[ch] != null) k = 'slide';
        else if (ch >= '1' && ch <= '4') starts[ch] = i;
        else if (ch !== '.') throw new Error(def.id + ': 知らない文字 ' + ch);
        S.kind[i] = k;
        S.goal[i] = k === 'goal'; S.bench[i] = k === 'bench'; S.mud[i] = k === 'mud'; S.bridge[i] = k === 'bridge';
        S.slideDir[i] = k === 'slide' ? SLIDE_CH[ch] : -1;
      }
    }
    var slow = def.slow || [];
    for (var n = 1; n <= 4; n++) if (starts[n] != null) S.agents.push({ n: n, start: starts[n], slow: slow.indexOf(n) >= 0 });
    // 橋の まとまり
    S.bridgeId = []; var bid = 0;
    for (var c = 0; c < N; c++) S.bridgeId[c] = -1;
    for (c = 0; c < N; c++) if (S.bridge[c] && S.bridgeId[c] < 0) {
      var st = [c]; S.bridgeId[c] = bid;
      while (st.length) { var a = st.pop(); nb(S, a).forEach(function (b) { if (S.bridge[b] && S.bridgeId[b] < 0) { S.bridgeId[b] = bid; st.push(b); } }); }
      bid++;
    }
    // すべり台：上の ます（入口）→ 下の ます（出口）
    S.slideFrom = {};
    for (c = 0; c < N; c++) if (S.slideDir[c] >= 0) {
      var d = DIRS[S.slideDir[c]], cx = c % W, cy = (c / W) | 0;
      var px = cx - d[0], py = cy - d[1];
      if (inside(S, px, py) && S.slideDir[py * W + px] !== S.slideDir[c]) {        // 2ます の 頭
        var ex = cx + 2 * d[0], ey = cy + 2 * d[1], mid = (cy + d[1]) * W + cx + d[0];
        if (!inside(S, ex, ey) || S.slideDir[mid] !== S.slideDir[c]) throw new Error(def.id + ': すべり台は 2ます');
        S.slideFrom[py * W + px] = { dir: S.slideDir[c], entry: c, to: ey * W + ex };
      }
    }
    S.goalCells = []; for (c = 0; c < N; c++) if (S.goal[c]) S.goalCells.push(c);
    if (!S.goalCells.length) throw new Error(def.id + ': ゴールが ない');
    return S;
  }
  function inside(S, x, y) { return x >= 0 && y >= 0 && x < S.W && y < S.H; }
  function nb(S, c) {
    var x = c % S.W, y = (c / S.W) | 0, out = [];
    for (var k = 0; k < 4; k++) { var nx = x + DIRS[k][0], ny = y + DIRS[k][1]; if (inside(S, nx, ny)) out.push(ny * S.W + nx); }
    return out;
  }
  function walkable(S, c) { var k = S.kind[c]; return k === 'grass' || k === 'goal' || k === 'bench' || k === 'mud' || k === 'bridge'; }
  function adjacent(S, a, b) { var ax = a % S.W, ay = (a / S.W) | 0, bx = b % S.W, by = (b / S.W) | 0; return Math.abs(ax - bx) + Math.abs(ay - by) === 1; }

  // 1歩：a から となりの ます b（指が 入った ます）へ。→ { to, cost, slide } か null
  function step(S, a, b, slow) {
    if (!adjacent(S, a, b) || S.goal[a]) return null;
    var sl = S.slideFrom[a];
    if (sl && sl.entry === b) return walkable(S, sl.to) ? { to: sl.to, cost: 1, slide: true } : null;
    if (!walkable(S, b)) return null;
    return { to: b, cost: (slow ? 2 : 1) * (S.mud[b] ? 2 : 1), slide: false };
  }
  function steps(S, a, slow) {   // a から 行ける 全部
    var out = [];
    nb(S, a).forEach(function (b) { var s = step(S, a, b, slow); if (s) out.push(s); });
    return out;
  }

  /* ---------- 道 → 1拍ごとの 位置 ---------- */
  // path = [ます…]（path[0] は スタート）、waits = { 道の番号: 1〜3 }（ベンチの ます だけ）
  // 返す：{ pos:[拍→いる ます], seg:[{t0,t1,from,to,slide,wait}], arrive: ゴールに 入った拍 か -1, ok, bad: 道の番号, ticks:[{t, x, y}] }
  function timeline(S, ag, path, waits) {
    waits = waits || {};
    var pos = [path[0]], seg = [], t = 0, bad = -1, waitSum = 0;
    for (var i = 0; i < path.length; i++) {
      var w = S.bench[path[i]] ? Math.min(3, waits[i] | 0) : 0;
      if (w) { seg.push({ t0: t, t1: t + w, from: path[i], to: path[i], wait: true, i: i }); for (var k = 0; k < w; k++) pos.push(path[i]); t += w; waitSum += w; }
      if (i === path.length - 1) break;
      var s = step(S, path[i], path[i + 1], ag.slow);
      if (!s && S.slideFrom[path[i]] && S.slideFrom[path[i]].to === path[i + 1] && walkable(S, path[i + 1])) s = { to: path[i + 1], cost: 1, slide: true };
      if (!s || s.to !== path[i + 1] || (i > 0 && path[i + 1] === path[i - 1])) { bad = i + 1; break; }
      seg.push({ t0: t, t1: t + s.cost, from: path[i], to: path[i + 1], slide: s.slide, i: i });
      for (k = 1; k < s.cost; k++) pos.push(path[i]);
      pos.push(path[i + 1]); t += s.cost;
    }
    var last = path[bad >= 0 ? bad - 1 : path.length - 1];
    return { pos: pos, seg: seg, len: t, arrive: bad < 0 && S.goal[last] && path.length > 1 ? t : -1, ok: bad < 0, bad: bad, wait: waitSum };
  }
  // 拍 t（小数も）の 見た目の 位置 { x, y }（ますの 中心＝整数）
  function where(S, tl, t) {
    var c = tl.pos[0];
    if (!tl.seg.length || t <= 0) return xy(S, c);
    for (var i = 0; i < tl.seg.length; i++) {
      var g = tl.seg[i];
      if (t < g.t1) {
        var a = xy(S, g.from), b = xy(S, g.to), u = (t - g.t0) / (g.t1 - g.t0);
        if (u < 0) u = 0;
        return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
      }
    }
    return xy(S, tl.seg[tl.seg.length - 1].to);
  }
  function xy(S, c) { return { x: c % S.W, y: (c / S.W) | 0 }; }
  // 1拍ごとの 点（のんびり・ぬかるみ は 1ます に 点が ふえる）。ベンチの まちは 点を 重ねない
  function ticks(S, tl) {
    var out = [];
    for (var t = 1; t <= tl.len; t++) {
      var p = where(S, tl, t), wait = false;
      for (var i = 0; i < tl.seg.length; i++) if (tl.seg[i].wait && t > tl.seg[i].t0 && t <= tl.seg[i].t1) wait = true;
      out.push({ t: t, x: p.x, y: p.y, wait: wait });
    }
    return out;
  }

  /* ---------- ぶつかり ---------- */
  // tls：キュッポごとの timeline（null は まだ 道なし＝スタートに 立っている）。full=true のとき 道の 先が 足りない子は その場に 立つ。
  // 返す：[{ t, kind:'same'|'swap'|'bridge', a, b, cells:[…], x, y }]（拍の 早い順）
  function collisions(S, tls, opt) {
    opt = opt || {};
    var n = tls.length, maxT = 0, out = [];
    for (var a = 0; a < n; a++) if (tls[a]) maxT = Math.max(maxT, tls[a].len);
    function at(a, t) {   // その拍に いる ます（ゴールに 入った後は -1＝数えない／道の 先が ない 子は 立っている か 数えない）
      var tl = tls[a];
      if (!tl) return opt.full ? S.agents[a].start : (t === 0 ? S.agents[a].start : -2);
      if (t < tl.pos.length) { var c = tl.pos[t]; return S.goal[c] ? -1 : c; }
      var last = tl.pos[tl.pos.length - 1];
      if (S.goal[last]) return -1;
      return opt.full ? last : -2;
    }
    for (var t = 0; t <= maxT; t++) {
      var cur = [], nxt = [];
      for (a = 0; a < n; a++) { cur.push(at(a, t)); nxt.push(at(a, t + 1)); }
      for (a = 0; a < n; a++) for (var b = a + 1; b < n; b++) {
        if (cur[a] >= 0 && cur[a] === cur[b]) out.push(hit(S, t, 'same', a, b, [cur[a]]));
        else if (t < maxT && cur[a] >= 0 && cur[b] >= 0 && nxt[a] >= 0 && nxt[b] >= 0 && cur[a] === nxt[b] && cur[b] === nxt[a] && cur[a] !== cur[b])
          out.push(hit(S, t + 0.5, 'swap', a, b, [cur[a], cur[b]]));
        else if (cur[a] >= 0 && cur[b] >= 0 && S.bridge[cur[a]] && S.bridge[cur[b]] && S.bridgeId[cur[a]] === S.bridgeId[cur[b]])
          out.push(hit(S, t, 'bridge', a, b, [cur[a], cur[b]]));
      }
    }
    out.sort(function (p, q) { return p.t - q.t; });
    return out;
  }
  function hit(S, t, kind, a, b, cells) {
    var p = xy(S, cells[0]), q = xy(S, cells[cells.length - 1]);
    return { t: t, kind: kind, a: a, b: b, cells: cells, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  }

  /* ---------- 解く（時間を ひろげた 探索：ます × 拍） ---------- */
  // 1体の 状態（1拍ごと）：c いる ます / p 前の ます（もどれない）/ n 向かう ます / r あと何拍 / w この ベンチで まった拍 / d ゴール
  function skey(s) { return s.d ? 'D' : s.c + ',' + s.p + ',' + s.n + ',' + s.r + ',' + s.w; }
  function succ(S, ag, s) {
    var out = [];
    if (s.d) return out;
    if (s.r > 0) {
      if (s.r === 1) out.push(arrive(S, s.n, s.c));
      else out.push({ c: s.c, p: s.p, n: s.n, r: s.r - 1, w: s.w, mv: s.mv });
      return out;
    }
    if (S.bench[s.c] && s.w < 3) out.push({ c: s.c, p: s.p, n: -1, r: 0, w: s.w + 1, wt: 1 });
    steps(S, s.c, ag.slow).forEach(function (m) {
      if (m.to === s.p) return;
      if (m.cost === 1) out.push(arrive(S, m.to, s.c));
      else out.push({ c: s.c, p: s.p, n: m.to, r: m.cost - 1, w: 0, mv: 1 });
    });
    return out;
  }
  function arrive(S, c, from) { return S.goal[c] ? { d: 1, c: c, p: from, n: -1, r: 0, w: 0 } : { c: c, p: from, n: -1, r: 0, w: 0 }; }
  function posOf(s) { return s.d ? -1 : s.c; }

  // ゴールまでの 最短の 拍（ほかの子を 気にしない）
  function earliest(S, ag) {
    var start = { c: ag.start, p: -1, n: -1, r: 0, w: 0 }, seen = {}, layer = [start], t = 0;
    seen[skey(start)] = 1;
    while (layer.length && t < 80) {
      var nx = [];
      for (var i = 0; i < layer.length; i++) {
        var ss = succ(S, ag, layer[i]);
        for (var j = 0; j < ss.length; j++) { if (ss[j].d) return t + 1; var k = skey(ss[j]); if (!seen[k]) { seen[k] = 1; nx.push(ss[j]); } }
      }
      layer = nx; t++;
    }
    return -1;
  }

  // 1体ぶん：ちょうど T 拍で ゴールに 入れる 状態だけを 拍ごとに 残す（前から 行ける ∩ うしろから もどれる）
  function aliveLayers(S, ag, T) {
    var L = [], start = { c: ag.start, p: -1, n: -1, r: 0, w: 0 };
    L[0] = {}; L[0][skey(start)] = { s: start, nx: null };
    for (var t = 0; t < T; t++) {
      L[t + 1] = {};
      for (var k in L[t]) {
        var e = L[t][k], ss = succ(S, ag, e.s); e.nx = [];
        for (var j = 0; j < ss.length; j++) {
          if (ss[j].d && t + 1 < T) continue;   // 早く 着く 道は ちがう
          var kk = skey(ss[j]);
          if (!L[t + 1][kk]) L[t + 1][kk] = { s: ss[j], nx: null };
          e.nx.push(kk);
        }
      }
    }
    // うしろから：T で ゴール
    var alive = []; alive[T] = {};
    if (L[T].D) alive[T].D = L[T].D; else return null;
    for (t = T - 1; t >= 0; t--) {
      alive[t] = {};
      for (k in L[t]) {
        var e2 = L[t][k], ok = [];
        for (j = 0; j < e2.nx.length; j++) if (alive[t + 1][e2.nx[j]]) ok.push(e2.nx[j]);
        if (ok.length) { alive[t][k] = { s: e2.s, nx: ok }; }
      }
      if (!Object.keys(alive[t]).length) return null;
    }
    return alive;
  }

  // 全員が ちょうど T 拍で 着く、ぶつからない 組み合わせ。→ null か { T, count（cap まで）, sol:[[状態…]…] }
  function solveAt(S, T, opt) {
    opt = opt || {};
    var cap = opt.cap || 1e9, limit = opt.limit || 400000, n = S.agents.length, A = [];
    for (var a = 0; a < n; a++) { var al = aliveLayers(S, S.agents[a], T); if (!al) return null; A.push(al); }
    var startKey = [], layer = {};
    for (a = 0; a < n; a++) startKey.push(Object.keys(A[a][0])[0]);
    layer[startKey.join('|')] = { ks: startKey, cnt: 1, par: null };
    var hist = [layer];
    for (var t = 0; t < T; t++) {
      var nl = {}, size = 0;
      for (var jk in layer) {
        var J = layer[jk], opts = [];
        for (a = 0; a < n; a++) opts.push(A[a][t][J.ks[a]].nx);
        var cur = [];
        for (a = 0; a < n; a++) cur.push(posOf(A[a][t][J.ks[a]].s));
        // 組み合わせを 1体ずつ のばし、その場で ぶつかりを 見る
        (function rec(a, picked, nxtPos) {
          if (a === n) {
            var key = picked.join('|'), e = nl[key];
            if (e) { e.cnt = Math.min(cap, e.cnt + J.cnt); }
            else { nl[key] = { ks: picked.slice(), cnt: J.cnt, par: jk }; size++; }
            return;
          }
          var list = opts[a];
          for (var i = 0; i < list.length; i++) {
            var s = A[a][t + 1][list[i]].s, p = posOf(s), bad = false;
            for (var b = 0; b < a && !bad; b++) {
              var q = nxtPos[b];
              if (p >= 0 && p === q) bad = true;
              else if (p >= 0 && q >= 0 && cur[a] >= 0 && cur[b] >= 0 && p === cur[b] && q === cur[a] && p !== q) bad = true;
              else if (p >= 0 && q >= 0 && S.bridge[p] && S.bridge[q] && S.bridgeId[p] === S.bridgeId[q]) bad = true;
            }
            if (bad) continue;
            picked.push(list[i]); nxtPos.push(p);
            rec(a + 1, picked, nxtPos);
            picked.pop(); nxtPos.pop();
          }
        })(0, [], []);
        if (size > limit) throw new Error('too-big');
      }
      layer = nl; hist.push(layer);
      if (!size) return null;
    }
    var endKey = Object.keys(layer)[0], count = 0;
    for (var ek in layer) count = Math.min(cap, count + layer[ek].cnt);
    // 1つの 答えを たどる
    var keys = [], k2 = endKey;
    for (t = T; t >= 0; t--) { keys[t] = hist[t][k2].ks; k2 = hist[t][k2].par; }
    var sol = [];
    for (a = 0; a < n; a++) { var row = []; for (t = 0; t <= T; t++) row.push(A[a][t][keys[t][a]].s); sol.push(row); }
    return { T: T, count: count, sol: sol, joint: size };
  }
  // 状態の 列 → 描く 道（path, waits）
  function toPath(row) {
    var path = [row[0].c], waits = {};
    for (var t = 1; t < row.length; t++) {
      var s = row[t];
      if (s.wt) { waits[path.length - 1] = (waits[path.length - 1] || 0) + 1; continue; }
      if (s.r > 0 || s.mv) continue;
      if (s.c !== path[path.length - 1]) path.push(s.c);
    }
    return { path: path, waits: waits };
  }
  // いちばん 早い まちあわせ（目標の 拍）。→ { T, count, paths:[{path,waits}], lower } か null
  function solve(S, opt) {
    opt = opt || {};
    var lo = 0, maxT = opt.maxT || 40;
    for (var a = 0; a < S.agents.length; a++) { var e = earliest(S, S.agents[a]); if (e < 0) return null; lo = Math.max(lo, e); }
    for (var T = lo; T <= maxT; T++) {
      var r = solveAt(S, T, opt);
      if (r) { r.paths = r.sol.map(toPath); r.lower = lo; delete r.sol; return r; }
    }
    return null;
  }

  // 答えの 道が 決まりに 合っているか（全員 着く・同じ拍・ぶつからない）
  function check(S, paths) {
    var tls = paths.map(function (p, a) { return timeline(S, S.agents[a], p.path, p.waits); });
    var arr = tls.map(function (t) { return t.arrive; });
    var col = collisions(S, tls, { full: true });
    var same = arr.every(function (x) { return x >= 0 && x === arr[0]; });
    return { ok: same && !col.length, T: arr[0], arrive: arr, col: col, wait: tls.reduce(function (s, t) { return s + t.wait; }, 0) };
  }

  // 近い すれちがい（となりの ます に 同じ拍）の 数：むずかしさの めやす
  function nearMisses(S, paths) {
    var tls = paths.map(function (p, a) { return timeline(S, S.agents[a], p.path, p.waits); }), n = 0, T = 0;
    tls.forEach(function (t) { T = Math.max(T, t.len); });
    for (var t = 1; t < T; t++) for (var a = 0; a < tls.length; a++) for (var b = a + 1; b < tls.length; b++) {
      var p = tls[a].pos[Math.min(t, tls[a].pos.length - 1)], q = tls[b].pos[Math.min(t, tls[b].pos.length - 1)];
      if (!S.goal[p] && !S.goal[q] && (p === q || adjacent(S, p, q))) n++;
    }
    return n;
  }

  var api = {
    DIRS: DIRS, parse: parse, nb: nb, step: step, steps: steps, walkable: walkable, adjacent: adjacent,
    timeline: timeline, where: where, ticks: ticks, xy: xy, collisions: collisions,
    earliest: earliest, _alive: aliveLayers, solveAt: solveAt, solve: solve, toPath: toPath, check: check, nearMisses: nearMisses
  };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MachiEngine = api;
})(this);

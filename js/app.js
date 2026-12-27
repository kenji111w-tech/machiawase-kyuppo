/* まちあわせキュッポ：画面と 進行 */
(function () {
  'use strict';
  var E = window.MachiEngine, ST = window.MACHI_STAGES, D = window.MachiDaily, A = window.MachiArt, Rig = window.KyuppoRig, SND = window.MachiSound;
  var KEY = 'machiawase.v1', URL_GAME = 'https://kenji111w-tech.github.io/machiawase-kyuppo/';
  var BEAT = 0.42;   // 試し走り：1拍の 秒（2倍速の 見本）
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 記録 ---------- */
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!s || typeof s !== 'object') s = {};
    s.v = 1; s.stages = s.stages || {}; s.daily = s.daily || {}; s.set = s.set || { sound: true, bgm: true, motion: 'auto' };
    return s;
  }
  var store = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }

  /* ---------- 動きを へらす ---------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { var m = store.set.motion; return m === 'reduce' || (m !== 'full' && !!(mq && mq.matches)); }
  function applyMotion() { document.documentElement.classList.toggle('reduce-motion', reduced()); }
  if (mq && mq.addEventListener) mq.addEventListener('change', applyMotion);

  /* ---------- 画面 ---------- */
  var screens = ['title', 'stages', 'play', 'clear', 'album', 'settings'], curScr = 'title';
  function show(name) {
    curScr = name;
    screens.forEach(function (n) { $('scr-' + n).hidden = n !== name; });
    if (name !== 'play') { $('tut-hand').hidden = true; $('learn-tip').hidden = true; }
    syncHistory();
    window.scrollTo(0, 0);
    if (name === 'title') renderTitle();
    if (name === 'stages') renderStages();
    if (name === 'album') renderAlbum();
    if (name === 'settings') renderSettings();
    if (name === 'play') requestAnimationFrame(layout);
    renderBenchCtl();
  }
  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.tm); toast.tm = setTimeout(function () { t.hidden = true; }, ms || 2200);
  }

  /* ---------- タイトル ---------- */
  function today() { return D.localDate(); }
  function renderTitle() {
    var d = today(), num = D.dayNum(d), rec = store.daily[d];
    $('daily-sub').textContent = '#' + num + '・' + D.WD[D.weekday(d)] + '曜日・' + (rec ? 'クリア ' + starStr(rec.stars) : (D.weekday(d) < 2 ? 'やさしめ' : D.weekday(d) < 5 ? 'ふつう' : 'むずかしめ'));
    var tot = 0; ST.forEach(function (s) { tot += (store.stages[s.id] || {}).stars || 0; });
    $('stage-sub').textContent = '★ ' + tot + ' / ' + ST.length * 3;
  }
  function starStr(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }
  // タイトルの 絵：キュッポが 1列に 歩く
  var hero = { cv: $('hero-cv'), t0: performance.now() };
  function drawHero(now) {
    var cv = hero.cv, w = cv.clientWidth || 300, h = cv.clientHeight || 150, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    var t = reduced() ? 1.2 : (now - hero.t0) / 1000;
    // 道（1拍ごとの 点）
    g.fillStyle = '#CDEBB3'; A.rr(g, 0, h * 0.62, w, h * 0.3, h * 0.15); g.fill();
    for (var i = 0; i < 14; i++) { var x = ((i * 34 - t * 34) % (w + 34) + w + 34) % (w + 34) - 17; A.E(g, x, h * 0.77, 3, 3, '#fff', '#B5D69A', 1); }
    A.camera(g, w - 26, h * 0.3, 18);
    var R = Math.min(26, h * 0.18);
    for (var k = 0; k < 4; k++) {
      var span = w + R * 4, px = ((t * 34 + k * R * 2.6) % span) - R * 2, beat = (t * 1.6 + k * 0.5) % 1;
      var bob = reduced() ? 0 : -Math.abs(Math.sin(beat * Math.PI)) * 0.12;
      A.kyuppo(g, px, h * 0.62, R, { a: k, slow: k === 3, expr: k === 3 ? 'sleepy' : (k === 0 ? 'happy' : 'normal'), bob: bob, rot: reduced() ? 0 : Math.sin(beat * Math.PI * 2) * 0.05 });
    }
  }

  /* ---------- ステージえらび ---------- */
  function renderStages() {
    var html = '', tot = 0;
    ST.forEach(function (s, i) {
      var r = store.stages[s.id] || {}, open = i === 0 || !!(store.stages[ST[i - 1].id] || {}).stars;
      tot += r.stars || 0;
      var stars = '★★★'.slice(0, r.stars || 0) + '<i>' + '★★★'.slice(0, 3 - (r.stars || 0)) + '</i>';
      html += '<button class="btn st' + (r.stars ? ' done' : '') + (open ? '' : ' lock') + '" data-i="' + i + '"' + (open ? '' : ' disabled aria-disabled="true"') + '>' +
        '<span class="no">' + (i + 1) + '</span><b>' + s.name + '</b><span class="ss">' + stars + '</span></button>';
    });
    $('st-grid').innerHTML = html;
    $('st-stars').textContent = '★ ' + tot;
  }
  $('st-grid').addEventListener('click', function (e) {
    var b = e.target.closest('.st'); if (!b || b.disabled) return;
    SND.tap(); backTo = 'stages';
    if (needTutorial()) startTutorial('stages', { kind: 'stage', i: +b.dataset.i }); else startStage(+b.dataset.i);
  });

  /* ---------- 遊ぶ ---------- */
  var cur = null, cv = $('board'), g = cv.getContext('2d'), geo = { s: 40, ox: 0, oy: 0, dpr: 1 };
  function startStage(i) {
    var def = ST[i];
    if (needBenchIntro(def)) { startBenchIntro('stages', { kind: 'stage', i: i }); return; }
    begin({ mode: 'stage', idx: i, def: def, title: 'ステージ ' + (i + 1) + '　' + def.name, lead: def.lead });
  }
  function startDaily(date) {
    date = date || today();
    var p;
    try { p = D.puzzle(date); } catch (e) { toast('今日の1問を 作れませんでした'); return; }
    var ghost = null, gtxt = '';
    if (p.wd > 0) {   // 2日め から：きのうの 道（同じ 週の 庭）
      var y = D.addDays(date, -1), yr = store.daily[y];
      if (yr && yr.paths) { ghost = yr.paths; gtxt = 'うすい線は きのうの あなたの 道。'; }
      else { try { ghost = D.puzzle(y).answer; gtxt = 'うすい線は きのうの 見本の 道。'; } catch (e) {} }
    }
    var L = p.wd < 2 ? 'やさしめ' : p.wd < 5 ? 'ふつう' : 'むずかしめ';
    begin({ mode: 'daily', date: date, def: p, title: '今日の1問 #' + p.num, lead: D.WD[p.wd] + '曜日（' + L + '）。同じ庭で 1週間、門と 水たまりが 毎日 かわる。' + gtxt, ghost: ghost, ghostKind: gtxt ? (store.daily[D.addDays(date, -1)] ? 'own' : 'sample') : '' });
  }
  function begin(o) {
    var S = E.parse(o.def);
    cur = { mode: o.mode, idx: o.idx, date: o.date, def: o.def, S: S, title: o.title, ghost: o.ghost || null, ghostKind: o.ghostKind || '',
      paths: S.agents.map(function (a) { return { path: [a.start], waits: {} }; }),
      tls: null, sel: -1, redraws: 0, phase: 'edit', run: null, msg: '', drag: null, lastMatch: false, fx: [] };
    $('p-name').textContent = o.title;
    $('p-sub').textContent = o.mode === 'tut' ? 'れんしゅう' : S.agents.length + '人・目標 ' + o.def.target + '拍で ★3';
    $('p-lead').textContent = o.lead || '';
    $('btn-run').disabled = false; $('btn-run').hidden = false;
    var play = $('scr-play');
    play.classList.toggle('tut', o.mode === 'tut'); play.removeAttribute('data-tut');
    $('coach').hidden = o.mode !== 'tut'; $('tut-hand').hidden = true;
    // はじめて 出る しくみ：まだ クリアして いない 面で 1行（盤に さわると 消える）
    var lt = $('learn-tip'), learn = o.mode === 'stage' && o.def.learn && !(store.stages[o.def.id] || {}).stars ? o.def.learn : '';
    lt.textContent = learn; lt.hidden = !learn;
    setMsg('');
    recompute();
    show('play');
    layout();
  }
  function setMsg(t, cls) { var m = $('p-msg'); m.textContent = t; m.className = 'p-msg' + (cls ? ' ' + cls : ''); }

  // 道 → タイムライン・到着・ぶつかり
  function recompute() {
    var S = cur.S;
    cur.tls = cur.paths.map(function (p, a) { return E.timeline(S, S.agents[a], p.path, p.waits); });
    cur.cols = E.collisions(S, cur.tls);
    cur.arr = cur.tls.map(function (t) { return t.arrive; });
    var all = cur.arr.every(function (x) { return x >= 0; });
    cur.match = all && cur.arr.every(function (x) { return x === cur.arr[0]; });
    renderBar();
    if (cur.phase === 'edit') {
      if (cur.cols.length) setMsg('赤い ところで ぶつかる（' + Math.ceil(cur.cols[0].t) + '拍め）', 'bad');
      else if (cur.match) setMsg('そろった！ ▶ スタートで たしかめよう', 'good');
      else if (all) setMsg('着く拍が ちがう：' + cur.arr.map(function (x, a) { return A.AG[a].name + ' ' + x; }).join('・'));
      else setMsg('');
    }
    if (cur.match && !cur.lastMatch && !cur.cols.length) SND.match();
    cur.lastMatch = cur.match && !cur.cols.length;
    renderBenchCtl();
  }
  function renderBar() {
    var S = cur.S, arr = cur.arr, max = Math.max(cur.def.target + 2, 8);
    cur.tls.forEach(function (t) { max = Math.max(max, t.len + 1); });
    var html = '<div class="ax"></div>', step = max > 16 ? 4 : 2;
    for (var b = 0; b <= max; b += step) html += '<div class="tk" style="left:' + (b / max * 100) + '%"></div><div class="tl" style="left:' + (b / max * 100) + '%">' + b + '</div>';
    var stack = {};
    S.agents.forEach(function (ag, a) {
      var done = arr[a] >= 0, at = done ? arr[a] : cur.tls[a].len, k = stack[at] = (stack[at] || 0) + 1;
      html += '<div class="mk' + (done ? '' : ' no') + '" data-a="' + a + '" style="left:calc(' + (at / max * 100) + '% + ' + ((k - 1) * 8) + 'px);background:' + A.AG[a].hood + ';top:' + (4 - (k - 1) * 3) + 'px;z-index:' + (10 - k) + '" title="' + A.AG[a].name + (ag.slow ? '（のんびり）' : '') + '">' + ag.n + '</div>';
    });
    $('abar-track').innerHTML = html;
    var glow = cur.match && !cur.cols.length;
    $('abar').classList.toggle('glow', glow);
    $('abar-msg').textContent = glow ? '★ ' + arr[0] + '拍で みんな そろう！' : arr.every(function (x) { return x >= 0; }) ? '着く拍：' + arr.join(' / ') : 'ゴール 📷 まで 道を 描こう';
  }

  /* ---- 盤の 大きさ ---- */
  function layout() {
    if (!cur || curScr !== 'play') return;
    var wrap = $('board-wrap'), w = wrap.clientWidth, h = wrap.clientHeight, S = cur.S;
    var s = Math.max(20, Math.floor(Math.min(w / S.W, h / (S.H + 0.3), 76)));
    var dpr = Math.min(2, window.devicePixelRatio || 1), oy = Math.round(s * 0.3);   // 上の 段の 耳が 切れないように
    geo = { s: s, dpr: dpr, oy: oy, W: S.W * s, H: S.H * s + oy };
    cv.style.width = geo.W + 'px'; cv.style.height = geo.H + 'px';
    cv.width = Math.round(geo.W * dpr); cv.height = Math.round(geo.H * dpr);
    renderBenchCtl();
  }
  window.addEventListener('resize', function () { layout(); });
  function cellAt(e) {
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / geo.s, y = (e.clientY - r.top - geo.oy) / geo.s;
    if (x < 0 || y < 0 || x >= cur.S.W || y >= cur.S.H) return -1;
    return (y | 0) * cur.S.W + (x | 0);
  }

  /* ---- 描く（指・マウス） ---- */
  var LONG = 450;
  cv.addEventListener('pointerdown', function (e) {
    if (!cur || cur.phase === 'run' || cur.phase === 'clear') return;
    e.preventDefault();
    var c = cellAt(e); if (c < 0) return;
    if (cur.phase === 'stopped') { cur.phase = 'edit'; cur.run = null; recompute(); }
    $('learn-tip').hidden = true;
    var S = cur.S, a = -1, mode = '';
    if (cur.tut && cur.tut.allow < 0) {   // あそびかた：見る だけの 手順（ベンチの 手順は ベンチを タップできる）
      if (cur.tut.step === 'g' && S.bench[c]) { benchWait(c, 'tap'); tutCheck(); }
      return;
    }
    for (var i = 0; i < S.agents.length; i++) if (S.agents[i].start === c) { a = i; mode = 'new'; }
    if (a < 0) for (i = 0; i < cur.paths.length; i++) { var p = cur.paths[i].path; if (p.length > 1 && p[p.length - 1] === c && cur.arr[i] < 0) { a = i; mode = 'cont'; } }
    if (cur.tut) { if (a !== cur.tut.allow) { a = -1; mode = ''; } else { cur.tut.demo = false; $('tut-hand').hidden = true; } }
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    var d = cur.drag = { id: e.pointerId, a: a, mode: mode, start: c, moved: false, type: e.pointerType, x: e.clientX, y: e.clientY, bench: S.bench[c] ? c : -1, changed: false };
    if (d.bench >= 0 && e.pointerType !== 'mouse') {
      d.timer = setTimeout(function () { if (cur && cur.drag === d && !d.moved) { d.longDone = true; benchWait(c, 'tap'); } }, LONG);
    }
    if (a >= 0) { cur.sel = a; SND.tap(); showTip(e); }
  });
  cv.addEventListener('pointermove', function (e) {
    var d = cur && cur.drag; if (!d || d.id !== e.pointerId) return;
    e.preventDefault();
    var c = cellAt(e);
    if (c !== d.start && c >= 0) d.moved = true;
    if (d.a < 0) return;
    if (c >= 0 && d.moved) {
      if (d.mode === 'new' && !d.changed) {   // 描きなおし：前の 道を 消して はじめから
        var old = cur.paths[d.a];
        if (old.path.length > 1) cur.redraws++;
        cur.paths[d.a] = { path: [cur.S.agents[d.a].start], waits: {} };
        d.changed = true;
      }
      if (extendTo(d.a, c)) recompute();
    }
    showTip(e);
  });
  function endDrag(e) {
    var d = cur && cur.drag; if (!d || d.id !== e.pointerId) return;
    clearTimeout(d.timer);
    cur.drag = null; $('beat-tip').hidden = true;
    if (!d.moved && d.bench >= 0 && !d.longDone) benchWait(d.bench, 'tap');   // ベンチを タップ（指・マウス）＝ ＋1
    if (cur.tut) tutCheck();
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // 道を 指の ます まで のばす（とばした ますは まっすぐ うめる）。もどると 消える
  function extendTo(a, c) {
    var S = cur.S, P = cur.paths[a], path = P.path, ag = S.agents[a], changed = false;
    for (var guard = 0; guard < 24; guard++) {
      var last = path[path.length - 1];
      if (last === c) break;
      if (path.length >= 2 && c === path[path.length - 2]) { pop(P); changed = true; SND.undo(); continue; }
      var lx = last % S.W, ly = (last / S.W) | 0, cx = c % S.W, cy = (c / S.W) | 0, dx = cx - lx, dy = cy - ly;
      var tries = Math.abs(dx) >= Math.abs(dy) ? [[Math.sign(dx), 0], [0, Math.sign(dy)]] : [[0, Math.sign(dy)], [Math.sign(dx), 0]];
      var moved = false;
      for (var k = 0; k < 2 && !moved; k++) {
        if (!tries[k][0] && !tries[k][1]) continue;
        var nbc = (ly + tries[k][1]) * S.W + lx + tries[k][0];
        if (path.length >= 2 && nbc === path[path.length - 2]) { pop(P); moved = true; SND.undo(); break; }
        if (S.goal[last] || path.length > 60) break;
        var st = E.step(S, last, nbc, ag.slow);
        if (st) { path.push(st.to); moved = true; SND.draw(path.length); }
      }
      if (!moved) break;
      changed = true;
    }
    return changed;
  }
  function pop(P) {
    P.path.pop();
    for (var k in P.waits) if (+k >= P.path.length) delete P.waits[k];
  }
  // ベンチの ます を 通る 子（えらんでいる子 が 通れば その子）。{ a: 子, i: 道の番号 } か null
  function benchOwner(c) {
    var best = -1, idx = -1;
    cur.paths.forEach(function (p, a) {
      var j = p.path.indexOf(c);
      if (j >= 1 && (best < 0 || a === cur.sel)) { best = a; idx = j; }
    });
    return best < 0 ? null : { a: best, i: idx };
  }
  // ベンチで まつ 拍を かえる。how：'+'（3まで）／'-'（0まで）／'tap'（ベンチ・札を タップ・長押し＝ ＋1、3の 次は 0）
  function benchWait(c, how) {
    if (!cur || cur.phase === 'run' || cur.phase === 'clear') return;
    if (cur.tut && cur.tut.step !== 'g') return;
    var o = benchOwner(c);
    if (!o) { toast('ベンチを 通る 道を 描いてから'); return; }
    var w = cur.paths[o.a].waits, old = w[o.i] | 0, n;
    if (how === '+' && old >= 3) { toast('ベンチで まてるのは 3拍まで'); return; }
    if (how === '+') n = old + 1; else if (how === '-') n = Math.max(0, old - 1); else n = (old + 1) % 4;
    if (n === old) return;
    if (cur.phase === 'stopped') { cur.phase = 'edit'; cur.run = null; }
    $('learn-tip').hidden = true;
    if (n) w[o.i] = n; else delete w[o.i];
    SND.wait(n);
    cur.fx.push({ kind: 'wait', c: c, a: o.a, n: n, t0: performance.now() });
    recompute();
    benchTip(o.a, c);
  }
  // まつ 拍を かえたら「あと◯拍」を 札の 上に 少し 出す
  function benchTip(a, c) {
    var tip = $('beat-tip'), el = $('bench-ctls').querySelector('.bctl[data-c="' + c + '"]');
    var t = tipText(a), r = $('board-wrap').getBoundingClientRect(), x, y;
    if (el) { var q = el.getBoundingClientRect(); x = q.left + q.width / 2 - r.left; y = q.top - r.top - 4; if (y < 34) y = q.bottom - r.top + 34; }
    else { var p = cellPoint(c); x = p.x - r.left; y = p.y - r.top - 40; }
    tip.textContent = t.txt; tip.className = 'beat-tip' + (t.cls ? ' ' + t.cls : '');
    tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.hidden = false;
    clearTimeout(benchTip.tm);
    benchTip.tm = setTimeout(function () { if (!(cur && cur.drag) && !(cur && cur.tut && cur.tut.step === 'b')) tip.hidden = true; }, 1600);
  }
  /* ---- ベンチの 札「まつ ◯拍」と −／＋（道が ベンチを 通る ときだけ。ベンチの となりに、道と キュッポを なるべく かくさない 向きへ） ---- */
  function renderBenchCtl() {
    var box = $('bench-ctls');
    var on = cur && curScr === 'play' && cur.phase !== 'run' && cur.phase !== 'clear' && !(cur.tut && cur.tut.kind !== 'bench');
    var S = on ? cur.S : null, list = [];
    if (on) for (var c = 0; c < S.N; c++) if (S.bench[c]) { var o = benchOwner(c); if (o) list.push({ c: c, a: o.a, n: cur.paths[o.a].waits[o.i] | 0 }); }
    var lock = !!(cur && cur.tut && cur.tut.step !== 'g');
    var wr = $('board-wrap').getBoundingClientRect(), cr = cv.getBoundingClientRect();
    var sig = on && list.length ? JSON.stringify([list, lock, geo.s, Math.round(cr.left - wr.left), Math.round(cr.top - wr.top), Math.round(wr.width), Math.round(wr.height), cur.paths.map(function (p) { return p.path.join('.'); })]) : '';
    if (sig === box._sig) return;
    box._sig = sig;
    if (!sig) { box.innerHTML = ''; return; }
    box.innerHTML = list.map(function (b) {
      return '<div class="bctl" data-c="' + b.c + '" data-a="' + b.a + '" style="--c:' + A.AG[b.a].path + '">' +
        '<button type="button" class="bpm bminus" data-act="-" aria-label="ベンチで まつ 拍を へらす"' + (b.n <= 0 || lock ? ' disabled' : '') + '>−</button>' +
        '<button type="button" class="blab" data-act="tap" aria-label="ベンチで まつ ' + b.n + '拍（タップで ＋1）"' + (lock ? ' disabled' : '') + '><small>ベンチで</small><span>まつ <b>' + b.n + '</b>拍</span></button>' +
        '<button type="button" class="bpm bplus" data-act="+" aria-label="ベンチで まつ 拍を ふやす"' + (b.n >= 3 || lock ? ' disabled' : '') + '>＋</button></div>';
    }).join('');
    // おく 場所：上・下（まん中／左よせ／右よせ）・右・左 から、道・キュッポ・ほかの 札と 重なりの すくない ところ
    var s = geo.s, ox = cr.left - wr.left, oy = cr.top - wr.top + geo.oy, W = wr.width, H = wr.height, taken = [];
    var busy = {};   // ます → 重ねたくない おもさ
    function addBusy(cc, k) { busy[cc] = Math.max(busy[cc] || 0, k); }
    cur.paths.forEach(function (p) { p.path.forEach(function (cc) { addBusy(cc, 3); }); });
    S.goalCells.forEach(function (cc) { addBusy(cc, 4); });
    for (var cc = 0; cc < S.N; cc++) if (S.bench[cc]) addBusy(cc, 6);
    S.agents.forEach(function (ag) { addBusy(ag.start, 8); });
    Array.prototype.forEach.call(box.children, function (el) {
      var c = +el.dataset.c, w = el.offsetWidth, h = el.offsetHeight, bx = ox + (c % S.W) * s, by = oy + ((c / S.W) | 0) * s, gap = 3;
      var cands = [[bx + s / 2 - w / 2, by - h - gap], [bx, by - h - gap], [bx + s - w, by - h - gap],
        [bx + s / 2 - w / 2, by + s + gap], [bx, by + s + gap], [bx + s - w, by + s + gap],
        [bx + s + gap, by + s / 2 - h / 2], [bx - w - gap, by + s / 2 - h / 2]];
      var best = null;
      cands.forEach(function (p, k) {
        var x = Math.max(2, Math.min(W - w - 2, p[0])), y = Math.max(2, Math.min(H - h - 2, p[1]));
        var pen = k * 0.01 + (Math.abs(x - p[0]) + Math.abs(y - p[1])) / s * 0.3;
        var x0 = Math.floor((x - ox) / s), x1 = Math.floor((x + w - ox - 0.01) / s), y0 = Math.floor((y - oy) / s), y1 = Math.floor((y + h - oy - 0.01) / s);
        for (var gy = Math.max(0, y0); gy <= Math.min(S.H - 1, y1); gy++) for (var gx = Math.max(0, x0); gx <= Math.min(S.W - 1, x1); gx++) {
          var q = gy * S.W + gx, ix = Math.min(x + w, ox + (gx + 1) * s) - Math.max(x, ox + gx * s), iy = Math.min(y + h, oy + (gy + 1) * s) - Math.max(y, oy + gy * s);
          if (ix <= 0 || iy <= 0) continue;
          var f = ix * iy / (s * s);
          pen += f * (q === c ? 1000 : (busy[q] || 0.2));
        }
        taken.forEach(function (t) { var ix = Math.min(x + w, t[0] + t[2]) - Math.max(x, t[0]), iy = Math.min(y + h, t[1] + t[3]) - Math.max(y, t[1]); if (ix > 0 && iy > 0) pen += 50 * ix * iy / (s * s); });
        if (!best || pen < best.pen) best = { pen: pen, x: x, y: y, k: k };
      });
      taken.push([best.x, best.y, w, h]);
      el.style.left = Math.round(best.x) + 'px'; el.style.top = Math.round(best.y) + 'px';
      el.dataset.side = best.k < 3 ? 'up' : best.k < 6 ? 'down' : best.k === 6 ? 'right' : 'left';
    });
  }
  $('bench-ctls').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled || !cur) return;
    var el = b.closest('.bctl'), c = +el.dataset.c;
    if (cur.sel < 0 || cur.paths[cur.sel].path.indexOf(c) < 1) cur.sel = +el.dataset.a;
    benchWait(c, b.dataset.act);
    if (cur && cur.tut) tutCheck();
  });
  // ふれても 盤の 描く 操作が はじまらないように
  $('bench-ctls').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  // 「あと◯拍」：指の 40px 上
  function showTip(e) {
    var d = cur.drag, tip = $('beat-tip');
    if (!d || d.a < 0) { tip.hidden = true; return; }
    var t = tipText(d.a), r = $('board-wrap').getBoundingClientRect();
    clearTimeout(benchTip.tm);
    tip.textContent = t.txt; tip.className = 'beat-tip' + (t.cls ? ' ' + t.cls : '');
    tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top - 40) + 'px';
    tip.hidden = false;
  }

  function tipText(a) {
    var tl = cur.tls[a], ref = -1;
    cur.arr.forEach(function (x, b) { if (b !== a && x >= 0) ref = Math.max(ref, x); });
    var txt, cls = '';
    if (tl.arrive >= 0) {
      if (ref < 0) txt = tl.arrive + '拍で とうちゃく';
      else if (tl.arrive === ref) { txt = 'ぴったり！ ' + ref + '拍'; cls = 'good'; }
      else if (tl.arrive < ref) txt = (ref - tl.arrive) + '拍 はやい';
      else { txt = (tl.arrive - ref) + '拍 おそい'; cls = 'over'; }
    } else if (ref >= 0) {
      var left = ref - tl.len;
      if (left >= 0) txt = 'あと' + left + '拍'; else { txt = (-left) + '拍 オーバー'; cls = 'over'; }
    } else txt = tl.len + '拍め';
    return { txt: txt, cls: cls };
  }

  /* ---- ボタン・キー ---- */
  function resetAll() {
    if (!cur || cur.phase === 'run' || cur.phase === 'clear') return;
    if (cur.tut) {   // あそびかた：いま 描く子 だけ 消す
      var ta = cur.tut.allow; if (ta < 0) return;
      cur.paths[ta] = { path: [cur.S.agents[ta].start], waits: {} };
      cur.phase = 'edit'; cur.run = null; SND.undo(); recompute(); return;
    }
    if (cur.paths.some(function (p) { return p.path.length > 1; })) cur.redraws++;
    cur.paths = cur.S.agents.map(function (a) { return { path: [a.start], waits: {} }; });
    cur.phase = 'edit'; cur.run = null;
    SND.undo(); recompute();
  }
  $('btn-reset').addEventListener('click', resetAll);
  $('btn-reset2').addEventListener('click', resetAll);
  $('btn-run').addEventListener('click', startRun);
  $('btn-quit').addEventListener('click', function () { SND.tap(); goBack(); });
  var backTo = 'title';
  document.addEventListener('keydown', function (e) {
    if (curScr !== 'play' || !cur) return;
    if (cur.tut && cur.tut.step !== 'e' && cur.tut.step !== 'h') return;
    if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); startRun(); }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); resetAll(); }
  });

  /* ---- 試し走り ---- */
  function startRun() {
    if (!cur || cur.phase === 'run' || cur.phase === 'clear') return;
    if (cur.tut && cur.tut.step !== 'e' && cur.tut.step !== 'h') return;
    if (cur.phase === 'stopped') { cur.phase = 'edit'; recompute(); }
    if (!cur.arr.every(function (x) { return x >= 0; })) { setMsg('まだ ゴールまで 道が とどいていない子が いるよ', 'bad'); SND.miss(); return; }
    var cols = E.collisions(cur.S, cur.tls, { full: true }), end = Math.max.apply(null, cur.arr);
    cur.phase = 'run';
    cur.run = { t0: performance.now(), col: cols[0] || null, end: end, lastBeat: -1, done: false };
    setMsg('');
    $('btn-run').disabled = true;
    $('beat-tip').hidden = true;
    renderBenchCtl();
  }
  function runTime(now) { return (now - cur.run.t0) / 1000 / BEAT; }
  function tickRun(now) {
    var R = cur.run, t = runTime(now);
    if (reduced()) t = Math.floor(t);   // 動きを へらす：1拍ずつ とぶ
    var bi = Math.floor(t);
    if (bi !== R.lastBeat && bi >= 1 && bi <= R.end) { R.lastBeat = bi; SND.beat(bi % 4 === 0); }
    if (R.col && t >= R.col.t) {
      R.t = R.col.t; cur.phase = 'stopped'; R.stopAt = now;
      SND.bump();
      if (!reduced()) burst(R.col.x, R.col.y, '#FFD23F');
      setMsg('ぶつかった！（' + Math.ceil(R.col.t) + '拍め）道を 描きなおそう', 'bad');
      $('btn-run').disabled = false;
      renderBenchCtl();
      return;
    }
    R.t = Math.min(t, R.end);
    if (t >= R.end && !R.done) {
      R.done = true;
      if (cur.match) {
        SND.high5();
        if (!reduced()) burst(cur.S.goalCells[0] % cur.S.W, (cur.S.goalCells[0] / cur.S.W) | 0, '#FF8AA0');
        R.cheerAt = now;
        setTimeout(function () { if (cur && cur.run === R) { if (cur.tut) tutStep(cur.tut.kind === 'bench' ? 'i' : 'f'); else finishClear(); } }, reduced() ? 500 : 1300);
      } else {
        cur.phase = 'stopped';
        SND.miss();
        setMsg('そろわなかった… ' + cur.arr.map(function (x, a) { return A.AG[a].name + ' ' + x + '拍'; }).join('・'), 'bad');
        $('btn-run').disabled = false;
        renderBenchCtl();
      }
    }
  }
  function burst(x, y, col) {
    var now = performance.now();
    for (var i = 0; i < 10; i++) { var ang = i / 10 * Math.PI * 2; cur.fx.push({ kind: 'star', x: x, y: y, vx: Math.cos(ang), vy: Math.sin(ang), col: col, t0: now }); }
  }

  /* ---- 描く（盤） ---- */
  function cx(x) { return (x + 0.5) * geo.s; }
  function draw(now) {
    if (!cur || curScr !== 'play') return;
    var S = cur.S, s = geo.s, T = now / 1000;
    g.setTransform(geo.dpr, 0, 0, geo.dpr, 0, 0);
    g.clearRect(0, 0, geo.W, geo.H);
    g.translate(0, geo.oy);
    for (var c = 0; c < S.N; c++) A.tile(g, S, c, (c % S.W) * s, ((c / S.W) | 0) * s, s, reduced() ? 0 : T);
    // ぶつかる ところ（試し走りの 前に 赤く）
    var cols = cur.phase === 'edit' ? cur.cols : (cur.run && cur.phase === 'stopped' && cur.run.col ? [cur.run.col] : []);
    var pulse = reduced() ? 0.55 : 0.55 + 0.15 * Math.sin(T * 6);
    cols.forEach(function (h) {
      h.cells.forEach(function (cc) {
        var x = (cc % S.W) * s, y = ((cc / S.W) | 0) * s;
        g.fillStyle = 'rgba(226,59,59,' + pulse + ')'; A.rr(g, x + 2, y + 2, s - 4, s - 4, s * 0.16); g.fill();
        g.strokeStyle = 'rgba(226,59,59,.95)'; g.lineWidth = Math.max(2, s * 0.06); g.stroke();
      });
      g.fillStyle = '#fff'; g.strokeStyle = '#E23B3B'; g.lineWidth = 2;
      var mx = cx(h.x), my = (h.y + 0.5) * s - s * 0.38;
      A.E(g, mx, my, s * 0.16, s * 0.16, '#E23B3B', '#fff', 2);
      g.fillStyle = '#fff'; g.font = '900 ' + Math.round(s * 0.24) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', mx, my + 1);
    });
    // 道が 通る ベンチ：子の 色の 点線の わく（となりの 札「まつ ◯拍」と おなじ 色）
    if (cur.phase === 'edit' || cur.phase === 'stopped') {
      for (var bc = 0; bc < S.N; bc++) if (S.bench[bc]) {
        var bo = benchOwner(bc); if (!bo) continue;
        g.save(); g.strokeStyle = A.AG[bo.a].path; g.lineWidth = Math.max(2, s * 0.06); g.setLineDash([s * 0.12, s * 0.08]);
        if (!reduced()) g.lineDashOffset = -T * s * 0.3;
        A.rr(g, (bc % S.W) * s + 2, ((bc / S.W) | 0) * s + 2, s - 4, s - 4, s * 0.16); g.stroke(); g.restore();
      }
    }
    // きのうの 道（うすく）
    if (cur.ghost) {
      g.save(); g.globalAlpha = 0.28; g.setLineDash([s * 0.12, s * 0.1]); g.lineCap = 'round'; g.lineJoin = 'round';
      cur.ghost.forEach(function (gp, a) {
        if (!gp || !gp.path) return;
        g.strokeStyle = A.AG[a % 4].path; g.lineWidth = Math.max(3, s * 0.13); g.beginPath();
        gp.path.forEach(function (cc, i) { var x = cx(cc % S.W), y = cx((cc / S.W) | 0); i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.stroke();
      });
      g.restore();
    }
    // 道と 1拍ごとの 点
    cur.paths.forEach(function (P, a) {
      if (P.path.length < 2) return;
      var col = A.AG[a].path, tl = cur.tls[a];
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = col; g.globalAlpha = 0.75; g.lineWidth = Math.max(3, s * 0.1);
      var off = (a - (S.agents.length - 1) / 2) * s * 0.05;
      g.beginPath();
      P.path.forEach(function (cc, i) { var x = cx(cc % S.W) + off, y = cx((cc / S.W) | 0) + off; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke(); g.restore();
      var hl = cur.tut && cur.tut.step === 'b' && a === 0;
      E.ticks(S, tl).forEach(function (tk) {
        if (tk.wait) return;
        var x = cx(tk.x) + off, y = cx(tk.y) + off, big = tk.t === tl.arrive;
        if (hl) {   // あそびかた：点＝拍 を 光らせて 番号
          var pr = s * (0.2 + (reduced() ? 0 : 0.04 * Math.sin(T * 5)));
          A.E(g, x, y, pr, pr, 'rgba(255,210,63,.55)', '#E0A900', 2);
          g.fillStyle = '#3A2630'; g.font = '900 ' + Math.round(s * 0.22) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(tk.t), x, y - s * 0.3);
        }
        A.E(g, x, y, s * (big ? 0.1 : 0.065), s * (big ? 0.1 : 0.065), '#fff', col, Math.max(1.5, s * 0.035));
      });
      // ベンチで まつ 拍：ベンチの 上に 点を つみあげる（1点＝1拍）＋ Zz
      for (var k in P.waits) {
        var cc = P.path[+k]; if (cc == null || !S.bench[cc]) continue;
        var nW = Math.min(3, P.waits[k] | 0), bx = (cc % S.W) * s + s * 0.18 + off, by = ((cc / S.W) | 0) * s + s * 0.8;
        for (var q = 0; q < nW; q++) A.E(g, bx, by - q * s * 0.21, s * 0.105, s * 0.105, col, '#fff', Math.max(1.5, s * 0.04));
        zz(g, bx + s * 0.3, by - (nW - 1) * s * 0.21 - s * 0.08, s * 0.17, col);
      }
      if (tl.arrive < 0 && !tl.ok) {}   // 描けない 道は 来ない
    });
    // キュッポ
    var t = cur.run && cur.phase !== 'edit' ? cur.run.t : 0;
    cur.sitInfo = [];
    var goal = S.goalCells[0], gx = goal % S.W, gy = (goal / S.W) | 0, nA = S.agents.length;
    S.agents.forEach(function (ag, a) {
      var tl = cur.tls[a], p = cur.run && cur.phase !== 'edit' ? E.where(S, tl, Math.min(t, tl.len)) : E.xy(S, ag.start);
      // ゴールでは ならぶ
      var dg = Math.abs(p.x - gx) + Math.abs(p.y - gy);
      if (dg < 1) { var ang = (a / nA) * Math.PI * 2 - Math.PI * 3 / 4, rr = (nA > 2 ? 0.36 : 0.28) * (1 - dg); p = { x: p.x + Math.cos(ang) * rr, y: p.y + Math.sin(ang) * rr }; }
      // ぶつかった 2人は 少し はなして 見せる
      var hc = cur.phase === 'stopped' && cur.run && cur.run.col;
      if (hc && (hc.a === a || hc.b === a) && hc.kind === 'same') p = { x: p.x + (hc.a === a ? -0.2 : 0.2), y: p.y };
      var o = { a: a, n: ag.n, slow: ag.slow, expr: face(a, t, now) };
      // ベンチで まっている 間：すわる（つぶれた 形・ねむい 顔）＋ Zz ＋ のこりの 拍
      var sit = null;
      if (cur.run && cur.phase !== 'edit') tl.seg.forEach(function (sg) { if (sg.wait && t >= sg.t0 && t < sg.t1) sit = sg; });
      if (sit) { o.expr = 'sleepy'; cur.sitInfo.push({ a: a, c: sit.from, left: Math.ceil(sit.t1 - t - 1e-6) }); }
      if (!reduced()) {
        if (cur.phase === 'run' && !(tl.arrive >= 0 && t >= tl.arrive)) { var bb = (t * (ag.slow ? 0.5 : 1)) % 1; o.bob = -Math.abs(Math.sin(bb * Math.PI)) * 0.1; }
        else if (cur.run && cur.run.cheerAt) { var ps = Rig.pose('cheer', (now - cur.run.cheerAt) / 1000 + a * 0.12); o.bob = ps.dy; o.rot = ps.rot; o.sx = ps.sx; o.sy = ps.sy; o.earUp = true; }
        else if (o.expr === 'sleepy' && cur.phase === 'run') o.rot = Math.sin(now / 160 + a) * 0.08;   // そわそわ
        else { var id = Rig.pose('idle', now / 1000 + a * 0.6); o.bob = id.dy; o.sx = id.sx; o.sy = id.sy; }
        if (o.expr === 'normal' && (now / 1000 + a * 1.3) % 3.4 < 0.14) o.expr = 'blink';
      }
      var R = s * (nA > 3 ? 0.36 : 0.4) * (dg < 1 ? (nA > 2 ? 0.7 : 0.82) : 1);
      if (cur.sel === a && cur.drag) { A.E(g, cx(p.x), cx(p.y) + R * 0.2, R * 1.15, R * 1.15, 'rgba(255,255,255,.55)', A.AG[a].path, 2.5); }
      if (sit) {
        o.bob = 0; o.rot = 0; o.sx = 1.12; o.sy = 0.84;
        if (!reduced()) { var br = Math.sin(now / 500 + a); o.sy += br * 0.02; o.sx -= br * 0.015; }   // すう・はく
        A.kyuppo(g, cx(p.x), cx(p.y) - R * 0.05 + s * 0.06, R, o);
        var left = Math.ceil(sit.t1 - t - 1e-6), zt = reduced() ? 0.4 : (now / 1000) % 1.6 / 1.6;
        for (var zi = 0; zi < 2; zi++) {
          var zu = (zt + zi * 0.5) % 1;
          g.save(); g.globalAlpha = reduced() ? 1 : Math.min(1, (1 - zu) * 1.6);
          zz(g, cx(p.x) + R * (0.75 + zu * 0.35) + zi * R * 0.1, cx(p.y) - R * (0.9 + zu * 0.7), R * (0.32 + zi * 0.08 + zu * 0.12), '#5A6FB0');
          g.restore();
          if (reduced()) break;
        }
        // のこりの 拍（小さな 札）
        var px = cx(p.x) - R * 0.95, py = cx(p.y) - R * 1.05, pw = s * 0.62, ph = s * 0.3;
        A.rr(g, px - pw / 2, py - ph / 2, pw, ph, ph / 2); g.fillStyle = '#3A2630'; g.fill();
        g.fillStyle = '#fff'; g.font = '900 ' + Math.round(s * 0.19) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('あと' + left, px, py + 1);
      } else A.kyuppo(g, cx(p.x), cx(p.y) - R * 0.05, R, o);
    });
    // こうか（星・まつ）
    cur.fx = cur.fx.filter(function (f) {
      var age = (now - f.t0) / 1000;
      if (f.kind === 'star') {
        if (age > 0.9) return false;
        var d = age * s * 1.3; A.star(g, cx(f.x) + f.vx * d, cx(f.y) + f.vy * d - age * s * 0.3, s * 0.13 * (1 - age * 0.6), f.col, '#5A3E2B');
        return true;
      }
      if (f.kind === 'wait') {
        if (age > 0.8) return false;
        g.save(); g.globalAlpha = 1 - age / 0.8; g.fillStyle = A.AG[f.a].path; g.font = '900 ' + Math.round(s * 0.32) + 'px sans-serif'; g.textAlign = 'center';
        g.fillText(f.n ? 'まつ ' + f.n + '拍' : 'またない', cx(f.c % S.W), cx((f.c / S.W) | 0) - s * 0.5 - age * s * 0.4); g.restore();
        return true;
      }
      return false;
    });
    // ぶつかった 子の 上に 星（止まっている 間）
    if (cur.phase === 'stopped' && cur.run && cur.run.col) {
      var h = cur.run.col, sp = reduced() ? 0 : now / 400;
      for (var i = 0; i < 3; i++) A.star(g, cx(h.x) + Math.cos(sp + i * 2.1) * s * 0.42, cx(h.y) - s * 0.55 + Math.sin(sp + i * 2.1) * s * 0.12, s * 0.12, '#FFD23F', '#5A3E2B');
    }
  }
  // ねむっている しるし（Z を 線で 描く。絵文字は 使わない）
  function zz(g, x, y, sz, col) {
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass ? col : '#fff'; g.lineWidth = Math.max(1.5, sz * (pass ? 0.16 : 0.34));
      g.beginPath(); g.moveTo(x - sz / 2, y - sz / 2); g.lineTo(x + sz / 2, y - sz / 2); g.lineTo(x - sz / 2, y + sz / 2); g.lineTo(x + sz / 2, y + sz / 2); g.stroke();
    }
    g.restore();
  }
  // 表情：早く着いた＝たいくつ（ねむい）／おくれ＝あせ（こまった）／もうすぐ そろう＝わくわく／ぶつかる＝びっくり／ゴールで ハイタッチ＝うれしい
  function face(a, t, now) {
    var arr = cur.arr, tl = cur.tls[a], all = arr.every(function (x) { return x >= 0; });
    var mx = Math.max.apply(null, arr), mn = Math.min.apply(null, arr);
    if (cur.phase === 'stopped' && cur.run && cur.run.col && (cur.run.col.a === a || cur.run.col.b === a)) return 'surprised';
    if (cur.run && cur.run.cheerAt) return a % 2 ? 'excited' : 'happy';
    if (cur.phase === 'run' || cur.phase === 'stopped') {
      if (cur.match && arr[0] - t <= 2.2 && arr[0] - t > 0) return 'excited';
      if (tl.arrive >= 0 && t >= tl.arrive && mx > tl.arrive) return 'sleepy';
      if (tl.arrive > mn && t >= mn) return 'worried';
      return 'focused';
    }
    if (cur.drag && cur.drag.a === a) return 'focused';
    if (cur.cols.some(function (h) { return h.a === a || h.b === a; })) return 'worried';
    if (all && cur.match) return 'excited';
    if (all && arr[a] < mx) return 'sleepy';
    if (all && arr[a] > mn) return 'worried';
    return 'normal';
  }

  /* ---- クリア ---- */
  function result() {
    var T = cur.arr[0], wait = cur.tls.reduce(function (s, t) { return s + t.wait; }, 0), target = cur.def.target;
    var st = [true, cur.redraws <= 3, T <= target];
    var stars = st.filter(Boolean).length;
    return { T: T, wait: wait, wait0: wait === 0, short: T <= target, stars: stars, why: st, redraws: cur.redraws, target: target,
      face: wait === 0 ? 'kime' : T <= target ? 'smile' : 'relief',
      agents: cur.S.agents.map(function (ag, a) { return { a: a, n: ag.n, slow: ag.slow }; }) };
  }
  var lastPhoto = null;
  function finishClear() {
    var r = result(); cur.phase = 'clear'; cur.result = r;
    // 記録（写真より 先に。写真が うまく いかなくても クリアは 消えない）
    if (cur.mode === 'stage') {
      var id = cur.def.id, o = store.stages[id] || {};
      store.stages[id] = { stars: Math.max(o.stars || 0, r.stars), best: o.best ? Math.min(o.best, r.T) : r.T, wait0: !!(o.wait0 || r.wait0), short: !!(o.short || r.short) };
    } else {
      var old = store.daily[cur.date];
      if (!old || r.stars > old.stars) {
        store.daily[cur.date] = { num: cur.def.num, T: r.T, target: r.target, stars: r.stars, wait0: r.wait0, short: r.short, face: r.face, agents: r.agents,
          paths: cur.paths.map(function (p) { return { path: p.path.slice(), waits: p.waits }; }) };
      }
    }
    save();
    show('clear');
    var p = photoData(r);
    lastPhoto = { data: p, rec: r, mode: cur.mode, num: cur.def.num, idx: cur.idx };
    try {
      A.photo($('photo-cv').getContext('2d'), 720, 540, p);
      SND.shutter();
      if (!reduced()) { $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on'); $('photo-box').classList.remove('pop'); void $('photo-box').offsetWidth; $('photo-box').classList.add('pop'); }
    } catch (e) { $('c-note').textContent = '写真は うまく とれなかったけれど、クリアは 記録したよ'; }
    $('c-stars').innerHTML = '★★★'.slice(0, r.stars) + '<i>' + '★★★'.slice(0, 3 - r.stars) + '</i>';
    $('c-stars').setAttribute('aria-label', 'ほし ' + r.stars);
    $('c-line').textContent = (cur.mode === 'daily' ? '#' + cur.def.num + '　' : '') + r.T + '拍で まちあわせ！';
    $('c-badges').innerHTML = '<span class="badge' + (r.wait0 ? '' : ' off') + '">待ち0</span><span class="badge' + (r.short ? '' : ' off') + '">最短</span>';
    var miss = [];
    if (!r.why[1]) miss.push('★ 描きなおし 3回までで（今回 ' + r.redraws + '回）');
    if (!r.why[2]) miss.push('★ ' + r.target + '拍で まちあわせ できる（今回 ' + r.T + '拍）');
    $('c-miss').innerHTML = miss.map(function (m) { return '<li>' + m + '</li>'; }).join('');
    $('btn-next').textContent = cur.mode === 'daily' ? 'アルバムへ' : (cur.idx < ST.length - 1 ? '次の ステージへ' : 'ステージ一覧へ');
    $('btn-cl-back').setAttribute('aria-label', cur.mode === 'daily' ? 'タイトルへ もどる' : 'ステージ一覧へ もどる');
    $('c-note').textContent = cur.mode === 'daily' ? '写真を アルバムに はったよ。明日は 同じ庭に きのうの 道が うすく 出るよ。' : '';
    SND.clear();
    for (var i = 0; i < r.stars; i++) setTimeout(SND.star.bind(null, i), 500 + i * 160);
  }
  function photoData(r, num, mode, idx) {
    var title = (mode || cur.mode) === 'daily' ? 'まちあわせ #' + (num || cur.def.num) : 'ステージ ' + ((idx != null ? idx : cur.idx) + 1);
    return { agents: r.agents, face: r.face, title: title, sub: r.T + '拍' + (r.wait0 ? '・待ち0' : ''), caption: 'はい、チーズ！' };
  }
  $('btn-next').addEventListener('click', function () {
    SND.tap();
    if (!lastPhoto) return show('title');
    if (lastPhoto.mode === 'daily') { backTo = 'title'; show('album'); }
    else if (lastPhoto.idx < ST.length - 1) { backTo = 'stages'; startStage(lastPhoto.idx + 1); }
    else show('stages');
  });
  $('btn-again').addEventListener('click', function () {
    SND.tap();
    if (!lastPhoto) return;
    if (lastPhoto.mode === 'daily') startDaily(cur && cur.date); else startStage(lastPhoto.idx);
  });
  $('btn-share').addEventListener('click', function () { if (lastPhoto) share(lastPhoto.rec, lastPhoto.mode, lastPhoto.num, lastPhoto.idx, $('photo-cv')); });

  /* ---- 共有（地図・道は のせない） ---- */
  function shareText(r, mode, num, idx) {
    var dots = r.agents.map(function (x) { return A.AG[x.a].emoji; }).join('');
    var head = mode === 'daily' ? 'まちあわせ #' + num : 'まちあわせ ステージ' + (idx + 1);
    return head + ' ' + dots + r.T + '拍' + (r.wait0 ? '・待ち0' : '') + (r.short ? '・最短' : '') + ' 📸' + '✨'.repeat(r.stars) + '\n' + URL_GAME;
  }
  function share(r, mode, num, idx, canvas) {
    var text = shareText(r, mode, num, idx);
    window.__lastShare = text;
    var done = function (how) { toast(how); };
    var fallback = function () {
      try { navigator.clipboard.writeText(text).then(function () { done('文を コピーしました'); }, function () { done(text); }); } catch (e) { done(text); }
      try { var a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = 'machiawase-' + (num || 'stage' + (idx + 1)) + '.png'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
    };
    if (!canvas.toBlob) return fallback();
    canvas.toBlob(function (blob) {
      var file = null;
      try { file = new File([blob], 'machiawase.png', { type: 'image/png' }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        navigator.share({ text: text, files: [file] }).catch(function () {});
      } else if (navigator.share) navigator.share({ text: text }).catch(function () {});
      else fallback();
    }, 'image/png');
  }

  /* ---------- アルバム ---------- */
  var calMonth = null;
  function renderAlbum() {
    var d = today();
    if (!calMonth) calMonth = d.slice(0, 7);
    var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7);
    $('cal-title').textContent = y + '年' + m + '月';
    var first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = (first.getDay() + 6) % 7;
    var html = '月火水木金土日'.split('').map(function (w) { return '<div class="wd">' + w + '</div>'; }).join('');
    for (var i = 0; i < lead; i++) html += '<div class="day empty"></div>';
    for (var k = 1; k <= days; k++) {
      var ds = calMonth + '-' + ('0' + k).slice(-2), rec = store.daily[ds];
      html += '<button class="btn day' + (rec ? ' has-photo' : '') + (ds === d ? ' today' : '') + '" data-d="' + ds + '"' + (rec ? '' : ' tabindex="-1"') + ' aria-label="' + m + '月' + k + '日' + (rec ? '・写真あり' : '') + '"><span class="dn">' + k + '</span>' + (rec ? '<canvas width="120" height="120"></canvas>' : '') + '</button>';
    }
    $('cal').innerHTML = html;
    Array.prototype.forEach.call($('cal').querySelectorAll('.has-photo canvas'), function (c) {
      var rec = store.daily[c.parentNode.dataset.d], gg = c.getContext('2d');
      gg.save(); gg.translate(-30, 0); A.photo(gg, 180, 120, photoData(rec, rec.num, 'daily'), { text: false }); gg.restore();
    });
    $('al-count').textContent = Object.keys(store.daily).length + ' まい';
  }
  $('cal-prev').addEventListener('click', function () { var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7) - 1; if (m < 1) { m = 12; y--; } calMonth = y + '-' + ('0' + m).slice(-2); renderAlbum(); });
  $('cal-next').addEventListener('click', function () { var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7) + 1; if (m > 12) { m = 1; y++; } calMonth = y + '-' + ('0' + m).slice(-2); renderAlbum(); });
  var modalRec = null;
  $('cal').addEventListener('click', function (e) {
    var b = e.target.closest('.has-photo'); if (!b) return;
    var rec = store.daily[b.dataset.d]; modalRec = rec;
    A.photo($('ph-big').getContext('2d'), 720, 540, photoData(rec, rec.num, 'daily'));
    $('ph-cap').textContent = b.dataset.d.replace(/-/g, '/') + '　#' + rec.num + '　' + starStr(rec.stars);
    $('ph-modal').hidden = false;
  });
  $('ph-close').addEventListener('click', function () { $('ph-modal').hidden = true; });
  $('ph-share').addEventListener('click', function () { if (modalRec) share(modalRec, 'daily', modalRec.num, 0, $('ph-big')); });

  /* ---------- 設定 ---------- */
  function renderSettings() {
    var s = store.set;
    $('set-sound').setAttribute('aria-pressed', String(!!s.sound)); $('set-sound').textContent = s.sound ? 'オン' : 'オフ';
    $('set-bgm').setAttribute('aria-pressed', String(!!s.bgm)); $('set-bgm').textContent = s.bgm ? 'オン' : 'オフ';
    Array.prototype.forEach.call(document.querySelectorAll('[data-motion]'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.motion === (s.motion || 'auto'))); });
  }
  function volOf(k) { var v = +store.set[k]; return store.set[k] != null && isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 100; }
  function applySound() {   // 効果音 OFF＝ぜんぶ 消す／音楽 OFF＝曲だけ。大きさ（0〜100）は 別々に 保存
    SND.setMuted(!store.set.sound); SND.setBgm(!!store.set.bgm);
    SND.setBgmVolume(volOf('bgmVol') / 100); SND.setVolume(volOf('sfxVol') / 100);
    $('vol-bgm').value = volOf('bgmVol'); $('vol-sfx').value = volOf('sfxVol');
  }
  ['bgm', 'sfx'].forEach(function (k) {
    var el = $('vol-' + k);
    el.addEventListener('input', function () { store.set[k + 'Vol'] = +el.value; applySound(); });
    el.addEventListener('change', function () { save(); if (k === 'sfx') SND.tap(); });
  });
  $('set-sound').addEventListener('click', function () { store.set.sound = !store.set.sound; save(); applySound(); renderSettings(); SND.tap(); });
  $('set-bgm').addEventListener('click', function () { store.set.bgm = !store.set.bgm; save(); applySound(); renderSettings(); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-motion]'), function (b) {
    b.addEventListener('click', function () { store.set.motion = b.dataset.motion; save(); applyMotion(); renderSettings(); SND.tap(); });
  });
  $('set-records').addEventListener('click', function () {
    var K = window.KyuppoBrand;
    if (K && K.openRecords) K.openRecords();
    else toast('記録の ひきつぎは ネットに つながって いるときに 使えます');
  });

  /* ---------- 画面の つなぎ ---------- */
  $('btn-daily').addEventListener('click', function () { SND.tap(); backTo = 'title'; if (needTutorial()) startTutorial('title', { kind: 'daily' }); else startDaily(); });
  $('btn-stages').addEventListener('click', function () { SND.tap(); backTo = 'stages'; show('stages'); });
  $('btn-album').addEventListener('click', function () { SND.tap(); calMonth = null; show('album'); });
  $('btn-settings').addEventListener('click', function () { SND.tap(); show('settings'); });
  ['btn-st-back', 'btn-al-back', 'btn-se-back', 'btn-cl-back'].forEach(function (id) { $(id).addEventListener('click', function () { SND.tap(); goBack(); }); });
  $('btn-cl-title').addEventListener('click', function () { SND.tap(); cur = null; show('title'); });
  $('btn-howto').addEventListener('click', function () { SND.tap(); startTutorial('title', null); });
  $('set-tutorial').addEventListener('click', function () { SND.tap(); startTutorial('settings', null); });
  $('set-bench').addEventListener('click', function () { SND.tap(); startBenchIntro('settings', null); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (curScr !== 'title' || !$('ph-modal').hidden) { e.preventDefault(); goBack(); } } });

  /* ---------- もどる（画面の ボタン・Android の 戻る・ブラウザの 戻る は ぜんぶ ここ） ---------- */
  // どこからでも 1つ前へ。タイトル より 前は ない（タイトルで 戻る＝ページを 出る）
  function goBack() {
    if (!$('ph-modal').hidden) { $('ph-modal').hidden = true; return true; }
    if (curScr === 'play') {
      if (cur && cur.tut) { tutLeave(); return true; }
      var m = cur ? cur.mode : 'daily'; cur = null;
      show(m === 'stage' ? 'stages' : 'title'); return true;
    }
    if (curScr === 'clear') { var lm = lastPhoto ? lastPhoto.mode : 'daily'; cur = null; show(lm === 'stage' ? 'stages' : 'title'); return true; }
    if (curScr !== 'title') { show('title'); return true; }
    return false;
  }
  // 履歴：タイトル 以外に いる 間は「番人」の 履歴を 1つ 積む。戻る が 押されたら goBack() して 積みなおす
  var guarded = false, skipPop = 0;
  function syncHistory() {
    if (!window.history || !history.pushState) return;
    var need = curScr !== 'title' || !$('ph-modal').hidden;
    try {
      if (need && !guarded) { history.pushState({ mk: 1 }, ''); guarded = true; }
      else if (!need && guarded) { guarded = false; skipPop++; history.back(); }
    } catch (e) {}
  }
  window.addEventListener('popstate', function () {
    if (skipPop > 0) { skipPop--; return; }
    guarded = false;
    if (curScr !== 'title' || !$('ph-modal').hidden) { SND.tap(); goBack(); }
    syncHistory();
  });

  /* ---------- あそびかた（さわって おぼえる チュートリアル） ---------- */
  // 小さな 庭：1 は 5拍、2 は まっすぐだと 3拍 → 遠回りで 5拍に そろえる
  var TUT = { id: 'tut', name: 'あそびかた', target: 5, map: ['1...', '.#..', '2..G', '....'] };
  var TUT_A = [0, 1, 2, 3, 7, 11], TUT_B = [8, 9, 10, 11], TUT_D = [8, 12, 13, 14, 15, 11];
  var TUT_ORDER = ['a', 'b', 'c', 'd', 'e', 'f'];
  // ベンチの つかいかた：1 は ベンチを 通って 5拍、2 は 6拍 → ベンチの ＋で 1拍 まって 6拍に そろえる
  var TUTB = { id: 'tutb', name: 'ベンチ', target: 6, map: ['1b...', '....G', '.....', '2....'] };
  var TUTB_1 = [0, 1, 2, 3, 4, 9], TUTB_2 = [15, 16, 17, 18, 19, 14, 9], TUTB_ORDER = ['g', 'h', 'i'];
  function needBenchIntro(def) {   // 4面（はじめての ベンチ）を はじめて ひらく とき 1回だけ
    return def.id === 's04' && !store.tutB && !(store.stages[def.id] || {}).stars;
  }
  function startBenchIntro(origin, pending) {
    begin({ mode: 'tut', def: TUTB, title: 'ベンチの つかいかた', lead: '' });
    cur.tut = { kind: 'bench', origin: origin || 'title', pending: pending || null, step: '', allow: -1, demo: false, t0: 0 };
    cur.paths = [{ path: TUTB_1.slice(), waits: {} }, { path: TUTB_2.slice(), waits: {} }];
    recompute();
    tutStep('g');
  }
  function needTutorial() {
    return !store.tut && !Object.keys(store.stages).length && !Object.keys(store.daily).length;
  }
  function startTutorial(origin, pending) {
    begin({ mode: 'tut', def: TUT, title: 'あそびかた', lead: '' });
    cur.tut = { origin: origin || 'title', pending: pending || null, step: '', allow: -1, demo: false, t0: 0 };
    tutStep('a');
  }
  function tutCaption(st) {
    var arr = cur.arr, A0 = arr[0], A1 = arr[1];
    switch (st) {
      case 'a': return ['キュッポから 📷まで', '指で なぞって 道を 描こう'];
      case 'b': return ['道の 点 1つ ＝ 1拍', '2人目は「あと◯拍」で 合わせるよ'];
      case 'c': return ['到着バー：' + A1 + '拍 と ' + A0 + '拍 で ずれてる', '早く 着いた 2の子は たいくつ…'];
      case 'd': return ['2の子を 遠回り させて', '1の子と 同じ ' + A0 + '拍に しよう'];
      case 'e': return ['そろった！ バーが 光ったね', '▶ スタートで 歩かせよう'];
      case 'f': return ['いっしょに 着いて ハイタッチ！', 'ぶつからないように 気をつけてね'];
      case 'g': return ['ベンチで まてる！ ＋で 1拍 まつ', '1の子が 1拍 はやい。ベンチの ＋を おそう'];
      case 'h': return ['ぴったり！ バーの 印も そろった', '▶ スタートで 見てみよう'];
      case 'i': return ['ベンチに すわって 1拍 まったね', 'ステージでも ＋で まてるよ'];
    }
    return ['', ''];
  }
  function tutStep(st) {
    if (!cur || !cur.tut) return;
    var T = cur.tut; T.step = st; T.t0 = performance.now(); T.demo = false; T.point = st === 'g' ? '.bctl .bplus' : '';
    T.allow = st === 'a' ? 0 : st === 'd' ? 1 : -1;
    cur.ghost = null;
    if (st === 'a') { cur.ghost = [{ path: TUT_A }]; T.demo = TUT_A; }
    if (st === 'c' && cur.paths[1].path.length < 2) { cur.paths[1] = { path: TUT_B.slice(), waits: {} }; recompute(); }
    if (st === 'd' && cur.arr[0] === 5) { cur.ghost = [null, { path: TUT_D }]; T.demo = TUT_D; }
    var lines = tutCaption(st);
    $('coach-txt').innerHTML = lines.map(function (l) { return '<span>' + l + '</span>'; }).join('');
    var ORD = T.kind === 'bench' ? TUTB_ORDER : TUT_ORDER;
    $('coach-step').textContent = (ORD.indexOf(st) + 1) + ' / ' + ORD.length;
    $('scr-play').setAttribute('data-tut', st);
    var nx = $('btn-tut-next'), sk = $('btn-tut-skip');
    nx.hidden = !(st === 'b' || st === 'c' || st === 'f' || st === 'i');
    // おわり：あそびかたから 見た ときは「つぎ：ベンチ」（短い ベンチの れんしゅう）も えらべる
    var toBench = st === 'f' && !T.pending;
    nx.textContent = st === 'f' || st === 'i' ? (T.pending ? 'あそぶ！' : toBench ? 'つぎ：ベンチ' : 'おわる') : 'つぎへ';
    sk.hidden = (st === 'f' && !toBench) || st === 'i';
    sk.textContent = toBench ? 'おわる' : 'スキップ';
    $('btn-run').hidden = st !== 'e' && st !== 'h'; $('btn-run').disabled = st !== 'e' && st !== 'h';
    $('tut-hand').hidden = !T.demo && !T.point;
    renderBenchCtl();
    var tip = $('beat-tip');
    if (st === 'b') {   // 道の 先に 吹き出し（描いているときと 同じ 形）
      requestAnimationFrame(function () {
        if (!cur || !cur.tut || cur.tut.step !== 'b') return;
        var p = cur.paths[0].path, q = cellPoint(p[p.length - 1]), r = $('board-wrap').getBoundingClientRect();
        tip.textContent = cur.arr[0] + '拍で とうちゃく'; tip.className = 'beat-tip';
        tip.style.left = (q.x - r.left) + 'px'; tip.style.top = (q.y - r.top - 52) + 'px'; tip.hidden = false;
      });
    } else tip.hidden = true;
    if (st === 'f') { store.tut = 'done'; save(); }
    if (st === 'i') { store.tutB = 'done'; save(); }
  }
  // 描き おわった ときに 次の 手順へ
  function tutCheck() {
    var T = cur.tut;
    if (T.step === 'a' && cur.arr[0] >= 0) setTimeout(function () { if (cur && cur.tut === T && T.step === 'a') tutStep('b'); }, 250);
    if (T.step === 'd' && cur.match && !cur.cols.length) setTimeout(function () { if (cur && cur.tut === T && T.step === 'd' && cur.match && !cur.cols.length) tutStep('e'); }, 450);
    if (T.step === 'g' && cur.match && !cur.cols.length) setTimeout(function () { if (cur && cur.tut === T && T.step === 'g' && cur.match && !cur.cols.length) tutStep('h'); }, 600);
  }
  function tutEnd(how) {
    var T = cur && cur.tut; if (!T) return;
    if (T.kind === 'bench') { if (store.tutB !== 'done') { store.tutB = how; save(); } }
    else if (store.tut !== 'done') { store.tut = how; save(); }
    $('beat-tip').hidden = true; $('btn-run').hidden = false; $('btn-tut-skip').textContent = 'スキップ';
    var p = how === 'leave' ? null : T.pending; cur = null;
    if (p && p.kind === 'stage') { backTo = 'stages'; startStage(p.i); }
    else if (p && p.kind === 'daily') { backTo = 'title'; startDaily(); }
    else show(how === 'leave' && T.pending && T.pending.kind === 'stage' ? 'stages' : T.origin);
  }
  function tutLeave() { tutEnd('leave'); }
  $('btn-tut-skip').addEventListener('click', function () { SND.tap(); tutEnd(cur && cur.tut && cur.tut.step === 'f' ? 'done' : 'skip'); });
  $('btn-tut-next').addEventListener('click', function () {
    if (!cur || !cur.tut) return;
    SND.tap();
    var st = cur.tut.step;
    if (st === 'b') tutStep('c'); else if (st === 'c') tutStep('d');
    else if (st === 'f' && !cur.tut.pending) startBenchIntro(cur.tut.origin, null);
    else if (st === 'f' || st === 'i') tutEnd('done');
  });
  // お手本の 指：道に そって なぞる（動きを へらす：はじめの ますで 止まった まま）
  function cellPoint(c) { var r = cv.getBoundingClientRect(); return { x: r.left + ((c % cur.S.W) + 0.5) * geo.s, y: r.top + geo.oy + (((c / cur.S.W) | 0) + 0.5) * geo.s }; }
  function tickHand(now) {
    var T = cur.tut, h = $('tut-hand');
    if (T.point) {   // ボタンを さす 指：とん、とん と おす（動きを へらす：止まった 絵）
      var el = document.querySelector(T.point), wr = $('board-wrap').getBoundingClientRect();
      if (!el) { h.hidden = true; return; }
      var q = el.getBoundingClientRect(), tap = reduced() ? 0 : Math.max(0, Math.sin((now - T.t0) / 1000 * Math.PI * 1.6)) * 8;
      h.style.transform = 'translate(' + (q.left + q.width / 2 - wr.left - 15) + 'px,' + (q.top + q.height * 0.55 - wr.top - 4 + tap) + 'px)';
      h.hidden = false; return;
    }
    if (!T.demo) { h.hidden = true; return; }
    var path = T.demo, per = 0.38, hold = 0.9, n = path.length - 1, f = 0;
    if (!reduced()) { var t = ((now - T.t0) / 1000) % (n * per + hold * 2); f = Math.max(0, Math.min(n, (t - hold * 0.5) / per)); }
    var i = Math.min(n - 1, Math.floor(f)), u = f - i, p0 = cellPoint(path[i]), p1 = cellPoint(path[i + 1]), r = $('board-wrap').getBoundingClientRect();
    var x = p0.x + (p1.x - p0.x) * u - r.left, y = p0.y + (p1.y - p0.y) * u - r.top;
    h.style.transform = 'translate(' + (x - 15) + 'px,' + (y - 4) + 'px)';
    h.hidden = false;
  }

  /* ---------- まわす ---------- */
  function frame(now) {
    if (curScr === 'title') drawHero(now);
    if (curScr === 'play' && cur) {
      if (cur.phase === 'run') tickRun(now);
      draw(now);
      if (cur && cur.tut) tickHand(now);
    }
    requestAnimationFrame(frame);
  }
  applyMotion(); applySound();
  if (window.KyuppoBrand) window.KyuppoBrand.onTutorial = function () { startTutorial('title', null); };
  else window.KyuppoBrand = { onTutorial: function () { startTutorial('title', null); } };
  show('title');
  requestAnimationFrame(frame);

  // テスト・確かめ用（遊びには 使わない）
  window.MACHI = {
    key: KEY, store: function () { return store; }, cur: function () { return cur; },
    cellPoint: function (c) { var r = cv.getBoundingClientRect(); return { x: r.left + ((c % cur.S.W) + 0.5) * geo.s, y: r.top + geo.oy + (((c / cur.S.W) | 0) + 0.5) * geo.s }; },
    startStage: startStage, startDaily: startDaily, shareText: shareText, reduced: reduced, geo: function () { return geo; },
    startTutorial: startTutorial, startBenchIntro: startBenchIntro, goBack: goBack, screen: function () { return curScr; },
    face: function (a) { return face(a, 0, performance.now()); },
    setBeat: function (sec) { BEAT = sec; }
  };
})();

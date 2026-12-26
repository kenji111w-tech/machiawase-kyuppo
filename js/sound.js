/* まちあわせキュッポ：効果音（WebAudio で その場で 作る）＋ BGM（FM 音源「ひろばの 時計」・js/fm-songs.js・KYUPPO WORKS kyu-fm.js）
   BGM は 読みこみのあと 空いた時間に OfflineAudioContext で 1回だけ 書き出す（音は 最初の タップの あと）→ 切れ目なく ループ（77.1 秒）。
   書き出せない ブラウザは 音楽なしで 遊べる（効果音は 鳴る）
   効果音は FM の BGM と はっきり ちがうように 矩形波（大きさは 前と 同じくらいに 合わせる）。ノイズは そのまま
   音の出口：効果音（master）と BGM → リミッター（音割れ止め）→ スピーカー。大きさは 別々（setVolume・setBgmVolume。0〜1）
   家族：①UI（tap・draw）②拍（beat：試し走りの 1拍ごとに ぽく）③こまる（bump：ぶつかる）④ほめる（match・clear・shutter・star）
   音 OFF＝ぜんぶ 消す／音楽 OFF＝曲だけ 消す */
(function () {
  'use strict';
  var ctx = null, master = null, out = null, muted = false, bgmOn = true, duckUntil = 0, duckT = 0, vol = 1, BASE = 0.5;
  var SQ = { sine: 0.42, triangle: 0.5, sawtooth: 0.7, square: 1 };   // 矩形波にしたときの 大きさ合わせ
  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
        ctx = new AC();
        var lim = window.KyuFM ? window.KyuFM.limiter(ctx) : null;   // 音割れ止め（BGM も ここに つなぐ）
        out = lim ? lim.input : ctx.destination; if (lim) lim.output.connect(ctx.destination);
        master = ctx.createGain(); master.gain.value = BASE * vol; master.connect(out);
      } catch (e) { ctx = null; return null; }
    }
    return ctx;
  }
  function unlock() { var c = ensure(); if (c && c.state !== 'running' && !document.hidden) { try { c.resume(); } catch (e) {} } }
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { window.addEventListener(ev, unlock, { capture: true, passive: true }); });
  function tone(freq, dur, type, vol, delay, freq2) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    var t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; vol = (vol || 0.2) * (SQ[type || 'sine'] || 1); o.frequency.setValueAtTime(freq, t0);   // 矩形波
    if (freq2) o.frequency.exponentialRampToValueAtTime(freq2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noise(dur, vol, f, delay, q) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    var t0 = c.currentTime + (delay || 0), n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = f || 900; bp.Q.value = q || 0.9; g.gain.value = vol || 0.05;
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t0);
  }
  var MUS = window.KyuFM && window.KYU_FM_SONGS ? window.KyuFM.create({ songs: window.KYU_FM_SONGS, vol: 0.15, ctx: ensure, dest: function () { ensure(); return out; }, prerender: ['plaza'] }) : null;
  function bgmSync() { if (!MUS) return; MUS.setEnabled(!muted && bgmOn); MUS.duck(performance.now() < duckUntil); }
  function fanfare(sec) { duckUntil = performance.now() + sec * 1000; bgmSync(); clearTimeout(duckT); duckT = setTimeout(bgmSync, sec * 1000 + 30); }
  if (MUS) MUS.setTrack('plaza');

  window.MachiSound = {
    unlock: unlock, ctx: function () { return ensure(); },
    setMuted: function (m) { muted = !!m; bgmSync(); }, isMuted: function () { return muted; },
    setBgm: function (on) { bgmOn = !!on; bgmSync(); }, bgmOn: function () { return bgmOn; },
    music: function () { return MUS ? MUS.info() : {}; },
    dest: function () { ensure(); return out; }, master: function () { return master; },
    setVolume: function (v) {   // 効果音の 大きさ（0〜1）
      vol = Math.max(0, Math.min(1, +v || 0));
      if (master && ctx) { var t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(BASE * vol, t + 0.08); }
      return vol;
    },
    setBgmVolume: function (v) { if (MUS) MUS.setVolume(v); },   // BGM の 大きさ（0〜1）
    tap: function () { tone(660, 0.05, 'sine', 0.07); },
    draw: function (k) { tone(520 + (k % 8) * 40, 0.035, 'triangle', 0.035); },                          // 道を 1ます のばす
    undo: function () { tone(420, 0.04, 'sine', 0.04, 0, 360); },
    wait: function (n) { tone(392 + n * 98, 0.09, 'triangle', 0.09); tone(784 + n * 196, 0.06, 'sine', 0.03, 0.03); },
    beat: function (strong) { noise(0.05, strong ? 0.12 : 0.07, strong ? 1800 : 2600, 0, 4); tone(strong ? 880 : 1175, 0.04, 'sine', 0.03); },
    match: function () { tone(784, 0.1, 'sine', 0.09); tone(1047, 0.16, 'sine', 0.08, 0.08); },        // 到着バーが そろった
    bump: function () { tone(330, 0.22, 'triangle', 0.16, 0, 160); noise(0.12, 0.08, 500); tone(1568, 0.08, 'sine', 0.04, 0.12); fanfare(0.6); },
    miss: function () { tone(392, 0.16, 'triangle', 0.1); tone(330, 0.24, 'triangle', 0.09, 0.14); },
    high5: function () { noise(0.08, 0.2, 2400, 0, 1.4); tone(988, 0.12, 'sine', 0.08, 0.02); fanfare(2.6); },
    shutter: function () { noise(0.03, 0.25, 3200, 0, 2); noise(0.05, 0.2, 1500, 0.07, 2); },
    clear: function () {
      [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.36]].forEach(function (a) { tone(a[0], 0.22, 'triangle', 0.11, a[1]); });
      [659, 784, 1047].forEach(function (f) { tone(f, 0.9, 'sine', 0.04, 0.48); });
      fanfare(2.4);
    },
    star: function (i) { tone(1047 * Math.pow(1.19, i || 0), 0.16, 'sine', 0.09); tone(2093 * Math.pow(1.19, i || 0), 0.1, 'sine', 0.025); }
  };
})();

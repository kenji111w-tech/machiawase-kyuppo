/* まちあわせキュッポ：効果音（WebAudio で その場で 作る）＋ BGM（audio/machi.m4a「まちあわせの 広場」・kyu-music.js）
   家族：①UI（tap・draw）②拍（beat：試し走りの 1拍ごとに ぽく）③こまる（bump：ぶつかる）④ほめる（match・clear・shutter・star）
   音 OFF＝ぜんぶ 消す／音楽 OFF＝曲だけ 消す */
(function () {
  'use strict';
  var ctx = null, master = null, muted = false, bgmOn = true, duckUntil = 0, duckT = 0;
  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
        ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      } catch (e) { ctx = null; return null; }
    }
    return ctx;
  }
  function unlock() { var c = ensure(); if (c && c.state !== 'running' && !document.hidden) { try { c.resume(); } catch (e) {} } }
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { window.addEventListener(ev, unlock, { capture: true, passive: true }); });
  function tone(freq, dur, type, vol, delay, freq2) {
    var c = ctx; if (!c || muted || c.state !== 'running') return;
    var t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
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
  var MUS = window.KyuMusic ? window.KyuMusic.create({ tracks: { plaza: { url: 'audio/machi.m4a', len: 61.714286 } }, vol: 0.16, ctx: ensure }) : null;
  function bgmSync() { if (!MUS) return; MUS.setEnabled(!muted && bgmOn); MUS.duck(performance.now() < duckUntil); }
  function fanfare(sec) { duckUntil = performance.now() + sec * 1000; bgmSync(); clearTimeout(duckT); duckT = setTimeout(bgmSync, sec * 1000 + 30); }
  if (MUS) MUS.setTrack('plaza');

  window.MachiSound = {
    unlock: unlock, ctx: function () { return ensure(); },
    setMuted: function (m) { muted = !!m; bgmSync(); }, isMuted: function () { return muted; },
    setBgm: function (on) { bgmOn = !!on; bgmSync(); }, bgmOn: function () { return bgmOn; },
    music: function () { return MUS ? MUS.info() : {}; },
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

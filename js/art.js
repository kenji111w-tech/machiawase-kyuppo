/* まちあわせキュッポ：絵（Canvas。画像ファイルなし・ぜんぶ オリジナル）
 * キュッポは 共通リグ（kyuppo-rig.js）の 顔＋ フードの 色だけ 子ごとに かえる（設定書の「きせかえフード」）。 */
(function (root) {
  'use strict';
  var Rig = root.KyuppoRig;
  var AG = [   // 子ごとの 色（フード・道・絵文字）
    { hood: '#F5C21B', hi: '#FFE9A6', path: '#D79A00', emoji: '🟡', name: 'きいろ' },
    { hood: '#62B8F2', hi: '#CDEBFF', path: '#1F7FD6', emoji: '🔵', name: 'あお' },
    { hood: '#F28C9E', hi: '#FFD6DE', path: '#D9405E', emoji: '🔴', name: 'ピンク' },
    { hood: '#78C56E', hi: '#D6F2CF', path: '#2F9440', emoji: '🟢', name: 'みどり' }
  ];
  var LINE = '#5A3E2B';

  function E(g, x, y, rx, ry, fill, stroke, lw, rot) {
    g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); }
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /* キュッポ 1人。x,y＝体の まん中、R＝体の 半径。o = { a: 子の番号(0〜3), expr, slow, bob, rot, sx, sy, n, alpha, earUp } */
  function kyuppo(g, x, y, R, o) {
    o = o || {};
    var c = AG[o.a || 0], k = R / 45, L = LINE, lw = Math.max(1.2, 3.2 * k);
    g.save();
    if (o.alpha != null) g.globalAlpha = o.alpha;
    // かげ
    E(g, x, y + R * 0.98, R * 0.78, R * 0.18, 'rgba(58,38,48,.18)');
    g.translate(x, y + R); g.rotate(o.rot || 0); g.scale(o.sx || 1, o.sy || 1); g.translate(0, -R + (o.bob || 0) * R);
    g.lineJoin = 'round'; g.lineCap = 'round';
    var up = o.earUp ? -4 : 0;
    function tri(p, fill, st) { g.beginPath(); g.moveTo(p[0] * k, p[1] * k); g.lineTo(p[2] * k, p[3] * k); g.lineTo(p[4] * k, p[5] * k); g.closePath(); g.fillStyle = fill; g.fill(); if (st) { g.strokeStyle = L; g.lineWidth = lw; g.stroke(); } }
    tri([-38, -13, -44, -55 + up, -10, -37], c.hood, true); tri([38, -13, 44, -55 + up, 10, -37], c.hood, true);
    tri([-34, -24, -37, -46 + up, -18, -36], c.hi); tri([34, -24, 37, -46 + up, 18, -36], c.hi);
    E(g, 0, 0, R, R, c.hood, L, lw);
    E(g, 0, 9 * k, 38 * k, 32 * k, '#FFFBF2', L, lw);
    E(g, -28 * k, -23 * k, 8 * k, 4.5 * k, 'rgba(255,255,255,.55)', null, 0, -0.66);
    E(g, 0, -37 * k, 9 * k, 9 * k, '#fff', L, lw * 0.8);
    g.fillStyle = '#3A2A1E'; g.font = '900 ' + Math.round(12 * k) + 'px Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(o.n != null ? o.n : (o.a || 0) + 1), 0, -36.5 * k);
    E(g, -26 * k, 18 * k, 7 * k, 4.2 * k, '#F7A9B5'); E(g, 26 * k, 18 * k, 7 * k, 4.2 * k, '#F7A9B5');
    if (R > 18) {
      g.strokeStyle = L; g.lineWidth = Math.max(1, 1.8 * k); g.beginPath();
      g.moveTo(-46 * k, 11 * k); g.lineTo(-31 * k, 13 * k); g.moveTo(-46 * k, 19 * k); g.lineTo(-31 * k, 18 * k);
      g.moveTo(46 * k, 11 * k); g.lineTo(31 * k, 13 * k); g.moveTo(46 * k, 19 * k); g.lineTo(31 * k, 18 * k); g.stroke();
    }
    if (Rig) Rig.face(g, o.expr || 'normal', { x: 0, y: 7 * k, s: 0.68 * k, skipExtra: R < 16 && !o.extra });
    if (o.slow) shell(g, 36 * k, 26 * k, 13 * k);
    g.restore();
  }
  // のんびりの しるし：小さな うずまきの からを せおう
  function shell(g, x, y, r) {
    E(g, x, y, r, r * 0.9, '#E9B872', LINE, Math.max(1, r * 0.16));
    g.strokeStyle = LINE; g.lineWidth = Math.max(1, r * 0.13); g.beginPath();
    for (var i = 0; i <= 26; i++) { var a = i * 0.5, rad = r * 0.8 * (1 - i / 30); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad * 0.9, y + Math.sin(a) * rad * 0.8); }
    g.stroke();
  }

  /* ---- 地面 ---- */
  function tile(g, S, c, x, y, s, t) {
    var k = S.kind[c], gx = c % S.W, gy = (c / S.W) | 0;
    g.fillStyle = (gx + gy) % 2 ? '#B9E19B' : '#C6E8A9';
    g.fillRect(x, y, s, s);
    if (k === 'tree') {
      E(g, x + s * 0.5, y + s * 0.84, s * 0.3, s * 0.09, 'rgba(40,70,30,.22)');
      g.fillStyle = '#8A5A35'; g.fillRect(x + s * 0.45, y + s * 0.55, s * 0.1, s * 0.28);
      E(g, x + s * 0.5, y + s * 0.42, s * 0.34, s * 0.3, '#4F9E55', '#2F6B36', Math.max(1, s * 0.035));
      E(g, x + s * 0.4, y + s * 0.34, s * 0.1, s * 0.07, 'rgba(255,255,255,.25)');
    } else if (k === 'rock') {
      E(g, x + s * 0.5, y + s * 0.78, s * 0.34, s * 0.08, 'rgba(40,50,30,.2)');
      g.beginPath(); g.moveTo(x + s * 0.18, y + s * 0.76); g.quadraticCurveTo(x + s * 0.2, y + s * 0.3, x + s * 0.5, y + s * 0.26);
      g.quadraticCurveTo(x + s * 0.84, y + s * 0.3, x + s * 0.82, y + s * 0.76); g.closePath();
      g.fillStyle = '#A9A9B4'; g.fill(); g.strokeStyle = '#6E6E7A'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
      E(g, x + s * 0.4, y + s * 0.42, s * 0.1, s * 0.05, 'rgba(255,255,255,.4)');
    } else if (k === 'pond' || k === 'bridge') {
      g.fillStyle = '#7CC7F0'; g.fillRect(x, y, s, s);
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.03);
      var w = Math.sin((t || 0) * 1.6 + c) * s * 0.03;
      g.beginPath(); g.moveTo(x + s * 0.2, y + s * 0.3 + w); g.quadraticCurveTo(x + s * 0.3, y + s * 0.24 + w, x + s * 0.4, y + s * 0.3 + w);
      g.moveTo(x + s * 0.55, y + s * 0.7 - w); g.quadraticCurveTo(x + s * 0.65, y + s * 0.64 - w, x + s * 0.75, y + s * 0.7 - w); g.stroke();
      if (k === 'bridge') {
        var horiz = isH(S, c);
        g.fillStyle = '#C9935B'; g.strokeStyle = '#8A5A35'; g.lineWidth = Math.max(1, s * 0.03);
        for (var i = 0; i < 4; i++) {
          if (horiz) { g.fillRect(x + i * s / 4 + 1, y + s * 0.3, s / 4 - 2, s * 0.4); g.strokeRect(x + i * s / 4 + 1, y + s * 0.3, s / 4 - 2, s * 0.4); }
          else { g.fillRect(x + s * 0.3, y + i * s / 4 + 1, s * 0.4, s / 4 - 2); g.strokeRect(x + s * 0.3, y + i * s / 4 + 1, s * 0.4, s / 4 - 2); }
        }
        g.strokeStyle = '#6B4226'; g.lineWidth = Math.max(1, s * 0.04); g.beginPath();
        if (horiz) { g.moveTo(x, y + s * 0.27); g.lineTo(x + s, y + s * 0.27); g.moveTo(x, y + s * 0.73); g.lineTo(x + s, y + s * 0.73); }
        else { g.moveTo(x + s * 0.27, y); g.lineTo(x + s * 0.27, y + s); g.moveTo(x + s * 0.73, y); g.lineTo(x + s * 0.73, y + s); }
        g.stroke();
      }
    } else if (k === 'fence') {
      g.fillStyle = '#D9A86C'; g.strokeStyle = '#8A5A35'; g.lineWidth = Math.max(1, s * 0.035);
      [0.22, 0.5, 0.78].forEach(function (fx) { rr(g, x + s * fx - s * 0.07, y + s * 0.22, s * 0.14, s * 0.6, s * 0.04); g.fill(); g.stroke(); });
      g.fillRect(x + s * 0.1, y + s * 0.36, s * 0.8, s * 0.1); g.strokeRect(x + s * 0.1, y + s * 0.36, s * 0.8, s * 0.1);
      g.fillRect(x + s * 0.1, y + s * 0.6, s * 0.8, s * 0.1); g.strokeRect(x + s * 0.1, y + s * 0.6, s * 0.8, s * 0.1);
    } else if (k === 'mud') {
      g.beginPath(); g.moveTo(x + s * 0.12, y + s * 0.5);
      g.bezierCurveTo(x + s * 0.1, y + s * 0.15, x + s * 0.6, y + s * 0.08, x + s * 0.86, y + s * 0.3);
      g.bezierCurveTo(x + s * 0.98, y + s * 0.55, x + s * 0.8, y + s * 0.92, x + s * 0.45, y + s * 0.88);
      g.bezierCurveTo(x + s * 0.2, y + s * 0.86, x + s * 0.14, y + s * 0.72, x + s * 0.12, y + s * 0.5); g.closePath();
      g.fillStyle = '#9A6B45'; g.fill(); g.strokeStyle = '#6E4A2E'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
      E(g, x + s * 0.4, y + s * 0.4, s * 0.12, s * 0.05, 'rgba(255,255,255,.22)');
      E(g, x + s * 0.62, y + s * 0.62, s * 0.06, s * 0.04, '#7D5434');
    } else if (k === 'bench') {
      g.fillStyle = '#B5793F'; g.strokeStyle = '#6B4226'; g.lineWidth = Math.max(1, s * 0.03);
      rr(g, x + s * 0.12, y + s * 0.28, s * 0.76, s * 0.16, s * 0.04); g.fill(); g.stroke();
      rr(g, x + s * 0.1, y + s * 0.5, s * 0.8, s * 0.14, s * 0.04); g.fill(); g.stroke();
      g.fillRect(x + s * 0.18, y + s * 0.64, s * 0.07, s * 0.2); g.fillRect(x + s * 0.75, y + s * 0.64, s * 0.07, s * 0.2);
    } else if (k === 'slide') {
      var d = S.slideDir[c];
      g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(d * Math.PI / 2);
      g.fillStyle = '#FFCF4A'; g.strokeStyle = '#C98A00'; g.lineWidth = Math.max(1, s * 0.04);
      rr(g, -s * 0.3, -s * 0.5, s * 0.6, s, s * 0.06); g.fill(); g.stroke();
      g.fillStyle = '#E25A3C';
      g.beginPath(); g.moveTo(-s * 0.15, -s * 0.12); g.lineTo(0, -s * 0.28); g.lineTo(s * 0.15, -s * 0.12); g.closePath();
      g.beginPath(); g.moveTo(-s * 0.16, -s * 0.05); g.lineTo(0, -s * 0.24 + s * 0.42); g.lineTo(s * 0.16, -s * 0.05); g.closePath();
      g.restore();
      // 矢印（すべる 向き）
      g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(d * Math.PI / 2);
      g.fillStyle = '#E25A3C'; g.beginPath(); g.moveTo(-s * 0.16, s * 0.02); g.lineTo(0, -s * 0.2); g.lineTo(s * 0.16, s * 0.02); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(-s * 0.16, s * 0.24); g.lineTo(0, s * 0.02); g.lineTo(s * 0.16, s * 0.24); g.closePath(); g.fill();
      g.restore();
    } else if (k === 'goal') {
      g.fillStyle = '#FFF4D6'; rr(g, x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.84, s * 0.14); g.fill();
      g.strokeStyle = '#E8606E'; g.lineWidth = Math.max(1.5, s * 0.05); g.setLineDash([s * 0.09, s * 0.06]); g.stroke(); g.setLineDash([]);
      camera(g, x + s * 0.5, y + s * 0.5, s * 0.36);
    }
  }
  function isH(S, c) { var x = c % S.W; return (x > 0 && S.kind[c - 1] === 'bridge') || (x < S.W - 1 && S.kind[c + 1] === 'bridge') || !((c >= S.W && S.kind[c - S.W] === 'bridge') || (c + S.W < S.N && S.kind[c + S.W] === 'bridge')); }
  function camera(g, x, y, r) {
    g.fillStyle = '#3A3F55'; rr(g, x - r * 0.62, y - r * 0.35, r * 1.24, r * 0.8, r * 0.14); g.fill();
    g.fillRect(x - r * 0.25, y - r * 0.5, r * 0.4, r * 0.2);
    E(g, x, y + r * 0.05, r * 0.3, r * 0.3, '#9ED8FF', '#fff', Math.max(1, r * 0.1));
    E(g, x + r * 0.42, y - r * 0.2, r * 0.07, r * 0.07, '#FFD23F');
  }
  function star(g, x, y, r, fill, stroke) {
    g.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    g.closePath(); g.fillStyle = fill || '#FFD23F'; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(1, r * 0.14); g.stroke(); }
  }

  /* ---- 記念写真（共有の 画像にも。地図・道は 入れない） ----
   * p = { agents:[{a, slow}], face:'kime'|'smile'|'relief', T, title, sub, date } */
  var FACE = { kime: ['proud', 'wink', 'proud', 'wink'], smile: ['happy', 'excited', 'happy', 'excited'], relief: ['blink', 'happy', 'blink', 'happy'] };
  function photo(g, W, H, p, opt) {
    opt = opt || {};
    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#9FD8F7'); sky.addColorStop(0.62, '#FFF8E6'); sky.addColorStop(1, '#FFF8E6');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // 遠くの 丘と 木
    g.fillStyle = '#A8DB8A'; g.beginPath(); g.moveTo(0, H * 0.62); g.quadraticCurveTo(W * 0.3, H * 0.48, W * 0.6, H * 0.6); g.quadraticCurveTo(W * 0.85, H * 0.52, W, H * 0.58); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    g.fillStyle = '#8FCF73'; g.fillRect(0, H * 0.74, W, H * 0.26);
    var u = W / 100;
    [[10, 54], [88, 52], [74, 58]].forEach(function (t) { E(g, t[0] * u, t[1] * H / 100, 6 * u, 5.4 * u, '#5FAE5E'); });
    E(g, 18 * u, 16 * H / 100, 7 * u, 3.4 * u, 'rgba(255,255,255,.85)'); E(g, 24 * u, 14 * H / 100, 5 * u, 3 * u, 'rgba(255,255,255,.85)');
    E(g, 80 * u, 22 * H / 100, 6 * u, 3 * u, 'rgba(255,255,255,.8)');
    // 旗の かざり（まちあわせ成功の おいわい）
    var fl = ['#F5C21B', '#62B8F2', '#F28C9E', '#78C56E'];
    g.strokeStyle = '#8A5A35'; g.lineWidth = Math.max(1.5, W * 0.004); g.beginPath(); g.moveTo(0, H * 0.24); g.quadraticCurveTo(W / 2, H * 0.36, W, H * 0.24); g.stroke();
    for (var f = 0; f < 11; f++) {
      var u0 = (f + 0.5) / 11, fx = u0 * W, fy = H * 0.24 + Math.sin(u0 * Math.PI) * H * 0.06, fw = W * 0.032;
      g.beginPath(); g.moveTo(fx - fw, fy); g.lineTo(fx + fw, fy); g.lineTo(fx, fy + fw * 2.1); g.closePath(); g.fillStyle = fl[f % 4]; g.fill();
    }
    // 草の 花
    for (var q = 0; q < 9; q++) { var qx = ((q * 37 + 11) % 100) * u, qy = H * (0.8 + ((q * 53) % 17) / 100); E(g, qx, qy, W * 0.008, W * 0.008, q % 2 ? '#FFFFFF' : '#FFD23F'); }
    var list = p.agents, n = list.length, R = Math.min(W / (n * 2.35 + 0.6), H * 0.19);
    var faces = FACE[p.face] || FACE.smile;
    for (var i = 0; i < n; i++) {
      var x = W / 2 + (i - (n - 1) / 2) * R * 2.3, y = H * 0.6 - (i % 2 ? R * 0.08 : 0);
      kyuppo(g, x, y, R, { a: list[i].a, n: list[i].n, slow: list[i].slow, expr: faces[i % 4], earUp: p.face !== 'relief', extra: true });
      if (p.face === 'relief') { g.save(); g.translate(x + R * 0.62, y - R * 0.5); E(g, 0, 0, R * 0.09, R * 0.14, '#8FD8FF', LINE, Math.max(1, R * 0.03)); g.restore(); }
    }
    if (p.face !== 'relief') { var sp = [[0.12, 0.42], [0.88, 0.4], [0.2, 0.7], [0.82, 0.72]]; sp.forEach(function (z, i) { star(g, z[0] * W, z[1] * H, W * (i % 2 ? 0.018 : 0.026), '#FFD23F', '#E0A900'); }); }
    // フレーム
    g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(6, W * 0.025); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
    if (opt.text !== false) {
      g.fillStyle = 'rgba(255,255,255,.9)'; rr(g, W * 0.05, H * 0.05, W * 0.9, H * 0.13, H * 0.04); g.fill();
      g.fillStyle = '#3A2630'; g.font = '800 ' + Math.round(H * 0.065) + 'px "Hiragino Sans","Noto Sans JP",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(p.title || '', W * 0.08, H * 0.115);
      g.textAlign = 'right'; g.fillStyle = '#D9405E'; g.fillText(p.sub || '', W * 0.92, H * 0.115);
      g.fillStyle = '#3A2630'; g.font = '700 ' + Math.round(H * 0.05) + 'px "Hiragino Sans","Noto Sans JP",sans-serif'; g.textAlign = 'center';
      g.fillText(p.caption || 'はい、チーズ！', W / 2, H * 0.93);
    }
  }

  root.MachiArt = { AG: AG, LINE: LINE, kyuppo: kyuppo, tile: tile, star: star, photo: photo, camera: camera, E: E, rr: rr, FACE: FACE };
})(this);

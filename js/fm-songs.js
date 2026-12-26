/* まちあわせキュッポ：FM 音源の曲（KYUPPO WORKS kyu-fm.js 用）。新しく作ったオリジナル（既存の曲のメロディ・進行は使っていない）
   書き方は /home/claude/brand/fm/README.md の「曲のデータ」。1曲 1分〜1分半で 切れ目なく ループ。
   plaza：ひろばの 時計   E♭ メジャー 112 BPM・36小節＝77.1 秒
          … 待ち合わせの 広場を のんびり 歩く。ジャズっぽい maj7 の和音・4分で 歩く ベース・時計の チクタク（ハット）。
          前奏 4（時計だけ）・A 8・A' 8・B 8（ひろがる）・C 8（もどり道）
   どの画面でも 同じ曲（今までと同じ 1曲） */
(function (root) {
  'use strict';
  function fill(x, n) { var o = []; for (var i = 0; i < n; i++) o.push(x); return o; }   // 同じものを n 小節
  function withFills(rows, at, pat) { rows = rows.slice(); at.forEach(function (b) { rows[b] = pat; }); return rows; }   // 区切りの前の小節だけ フィル

  var SONGS = {};

  var WALK = 'R---3---5---7---';   // 4分で 歩く ベース（根音 → 3度 → 5度 → 7度）
  SONGS.plaza = {
    name: 'ひろばの 時計', bpm: 112, bars: 36,
    chords: [
      // 前奏
      'Ebmaj7', 'Cm7', 'Abmaj7', 'Bb',
      // A
      'Ebmaj7', 'Gm7', 'Abmaj7', 'Bb', 'Ebmaj7', 'Cm7', 'Fm7', 'Bb',
      // A'
      'Ebmaj7', 'Gm7', 'Abmaj7', 'Gm7,C7', 'Fm7', 'Bb', 'Eb', 'Eb,Eb7',
      // B
      'Abmaj7', 'Bb', 'Gm7', 'Cm7', 'Fm7', 'Bb', 'Gm,Cm', 'F7,Bb',
      // C
      'Abmaj7', 'Bb/Ab', 'Gm7', 'C7', 'Fm7', 'Bb7', 'Ebmaj7,Cm7', 'Fm7,Bb7'],
    mel: [].concat(
      fill(null, 4),
      ['G5 - Bb5 - D6 - - Bb5', 'Bb5 - - - F5 - G5 -', 'C6 - Eb6 - G5 - - Ab5', 'Bb5 - - - . . F5 G5',
       'G5 - Bb5 - D6 - Eb6 D6', 'C6 - Bb5 - G5 - Eb5 -', 'F5 - Ab5 - C6 - Bb5 Ab5', 'G5 - - - - - . .'],
      ['G5 - Bb5 - D6 - - Bb5', 'Bb5 - - - F5 - G5 -', 'C6 - Eb6 - D6 - C6 Bb5', 'Bb5 - G5 - E5 - G5 -',
       'Ab5 - - G5 F5 - C5 -', 'D5 - F5 - Bb5 - Ab5 -', 'G5 - - - - - . .', '. . G5 - Bb5 - Db6 -'],
      ['C6 - - - - - Bb5 Ab5', 'Bb5 - - - F5 - - -', 'G5 - - Bb5 D6 - - F5', 'G5 - - - Eb5 - - -',
       'Ab5 - - C6 Eb6 - - C6', 'D6 - - - Bb5 - - -', 'D6 - Bb5 - C6 - G5 -', 'A5 - - - Bb5 - . .'],
      ['Eb6 - C6 - Ab5 - G5 -', 'F5 - - - D5 - Bb4 -', 'D5 - F5 - Bb5 - D6 -', 'Bb5 - - G5 E5 - G5 -',
       'Ab5 - - - C6 - Bb5 Ab5', 'G5 - F5 - D5 - F5 -', 'Eb5 - - - - - . .', null]),
    // ベル：時計の 鐘のような 合いの手（前奏と C）
    counter: [].concat(['. . . . G6 - - -', '. . . . Eb6 - - -', '. . . . C6 - - -', '. . . . D6 - F6 -'],
      fill(null, 24), fill(null, 6), ['. . . . G6 - - -', '. . . . F6 - D6 -']),
    counterPart: 'bell',
    bass: [].concat(
      fill('R-------5-------', 4),
      fill(WALK, 3), ['R---5---R---O---'], fill(WALK, 3), ['R---5---R---5---'],
      fill(WALK, 3), ['R---5---R---5---', WALK, 'R---5---O---5---', 'R---5---R---3---', 'R---5---R---5---'],
      fill('R-------5---3---', 6), ['R---5---R---5---', 'R---5---R---5---'],
      fill(WALK, 6), ['R---5---R---5---', 'R---5---R---5---']),
    pad: [].concat(fill('p---------------', 4), fill('p-------p-------', 16), fill('P---------------', 8), fill('p-------p-------', 8)),
    padCenter: 56,
    arp: [].concat(fill(null, 4), fill('..0...1...2...1.', 16), fill('0..1..2.3..2..1.', 8), fill(null, 6), fill('..0...1...2...1.', 2)),
    drums: withFills([].concat(
      fill('h...h...h...h...', 4),
      fill('k.h.s.hhk.h.s.h.', 16),
      fill('k.h.s.h.k.hks.h.', 8),
      fill('k.h.s.hhk.h.s.h.', 8)),
      [11, 19, 27, 35], 'k.h.s.h.t.t.T.T.'),
    crashAt: [4, 20, 28]
  };

  root.KYU_FM_SONGS = SONGS;
})(typeof window !== 'undefined' ? window : this);

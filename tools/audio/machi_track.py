# まちあわせキュッポ の オリジナル曲「まちあわせの 広場」（作曲・編曲・音づくり：このファイルと synth.py。サンプル素材なし）
# F メジャー 126 BPM 32小節（60.95 秒）。前奏なしで 頭から 切れ目なく ループ（余韻を ループの頭に 重ねる＝Song.mix）
# 1拍ごとに 木の「コッ」：みんなで 拍を そろえて 歩く。ピチカートの 歩く ベース・ウクレレふうの きざみ・マリンバ／口笛／グロッケン
# 使い方：python3 tools/audio/machi_track.py → /tmp/machi.wav → ffmpeg で audio/machi.m4a（README の 手順）
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from synth import Song, midi, master, write_wav, SR

QUAL = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10]}
def chord(name, octave=3):
    r = name[0]; i = 1
    if len(name) > 1 and name[1] in '#b': r += name[1]; i = 2
    root = midi(r + str(octave))
    return root, [root + iv for iv in QUAL[name[i:]]]
def beats(text): return sum(float(t.split('/')[1]) for t in text.split())

def track():
    S = Song(126, 32 * 4)
    prog = ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C',
            'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'C',
            'Bb', 'C', 'Am', 'Dm', 'Gm', 'C', 'F', 'F',
            'Bb', 'C', 'Dm', 'Bb', 'Gm', 'C', 'F', 'C7']
    for bar, c in enumerate(prog):
        b0 = bar * 4; sec = bar // 8
        root, tones = chord(c)
        if root > midi('E3'): root -= 12; tones = [t - 12 for t in tones]
        nxt = chord(prog[(bar + 1) % 32])[0]
        walk = [root, root + 7, root + 12, (nxt if nxt <= root + 12 else nxt - 12) - 1]   # 歩く ベース
        for k, m in enumerate(walk):
            S.note('bass', 'pizz', b0 + k, 0.5, m - 12 + (12 if root < midi('C3') else 0), 0.9 if k == 0 else 0.6)
        hi = sorted(t + 12 for t in tones[:3])
        for k in range(4):
            for j, m in enumerate(hi):
                S.note('uke', 'pluck', b0 + k + 0.5 + j * 0.012, 0.22, m + 12, 0.36 if k % 2 else 0.44)
        if sec in (1, 3):
            for m in hi: S.note('pad', 'strings', b0, 4.0, m, 0.2, bright=0.25, att=0.5)
        for k in range(4):                      # 1拍ごとの コッ（拍を そろえる）
            S.hit('blk', 'tick', b0 + k, 0.55 if k == 0 else 0.38)
        S.hit('drm', 'softkick', b0, 0.8); S.hit('drm', 'softkick', b0 + 2, 0.55)
        if sec >= 1: S.hit('drm', 'clap', b0 + 1, 0.3); S.hit('drm', 'clap', b0 + 3, 0.36)
        if sec >= 2:
            for k in range(8): S.hit('shk', 'shaker', b0 + k * 0.5, 0.45 if k % 2 else 0.22)
        if bar % 8 == 7:   # みんな そろう 合図（ぽん・ぽん・ぽん）
            S.line('up', 'glock', b0 + 2, 'C6/.33 E6/.33 G6/.34 C7/1', 0.32)
    A = ('C5/1 F5/.5 G5/.5 A5/1 C6/1 G5/1.5 E5/.5 C5/2 D5/.5 F5/.5 A5/1 D6/1 C6/1 Bb5/1.5 A5/.5 F5/2 '
         'A5/1 G5/.5 F5/.5 C5/1 F5/1 G5/1 E5/1 C5/2 D5/1 F5/1 Bb5/1 A5/1 G5/3 r/1')
    B = ('A5/1.5 F5/.5 D5/1 F5/1 D6/1.5 C6/.5 Bb5/2 A5/.5 C6/.5 F6/1 C6/1 A5/1 G5/2 E5/1 G5/1 '
         'F5/1.5 A5/.5 D6/2 Bb5/1 D6/1 F6/1 D6/1 Bb5/1.5 A5/.5 G5/1 Bb5/1 C6/2 E5/1 G5/1')
    C = ('D5/.5 F5/.5 Bb5/1 D6/1 C6/1 C6/.5 E5/.5 G5/1 C6/1 Bb5/1 A5/1 C6/1 E6/1 C6/1 D6/1.5 A5/.5 F5/2 '
         'G5/.5 Bb5/.5 D6/1 Bb5/1 G5/1 E5/1 G5/1 C6/1 E6/1 F6/2 C6/1 A5/1 F5/3 r/1')
    Dd = ('F5/1 Bb5/1 D6/1.5 C6/.5 C6/1 G5/1 E5/1 G5/1 A5/1.5 F5/.5 D5/1 A5/1 Bb5/2 D6/2 '
          'G5/1 Bb5/1 D6/1 G6/1 E6/1.5 D6/.5 C6/2 A5/.5 C6/.5 F6/1 E6/1 C6/1 Bb5/1 G5/1 E5/1 C5/1')
    for t in (A, B, C, Dd): assert beats(t) == 32, beats(t)
    S.line('lead', 'marimba', 0, A, 0.85, legato=0.9)
    S.line('lead2', 'whistle', 0, A, 0.22, transpose=-12, legato=0.85)
    S.line('wh', 'whistle', 32, B, 0.7, legato=0.93)
    S.line('lead2', 'marimba', 32, B, 0.3, transpose=-12, legato=0.9)
    S.line('lead', 'marimba', 64, C, 0.85, legato=0.9)
    S.line('glk', 'glock', 64, C, 0.22, transpose=12)
    S.line('wh', 'reed', 96, Dd, 0.62, legato=0.93, kind='flute')
    S.line('lead2', 'marimba', 96, Dd, 0.34, legato=0.9)
    x = S.mix({'bass': 0.72, 'uke': 0.4, 'pad': 0.4, 'drm': 0.48, 'blk': 0.5, 'shk': 0.9, 'up': 0.6, 'lead': 1.0, 'lead2': 0.6, 'wh': 0.85, 'glk': 0.7},
              {'bass': 0.08, 'uke': 0.2, 'pad': 0.4, 'drm': 0.1, 'blk': 0.12, 'shk': 0.1, 'up': 0.4, 'lead': 0.3, 'lead2': 0.3, 'wh': 0.35, 'glk': 0.45},
              rev_time=1.8, rev_gain=0.32)
    return master(x, drive=1.4)

if __name__ == '__main__':
    t0 = time.time(); x = track()
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/machi.wav'
    write_wav(out, x); print('%.6fs' % (len(x) / SR), 'render %.1fs' % (time.time() - t0))

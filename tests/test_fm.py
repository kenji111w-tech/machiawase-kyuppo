#!/usr/bin/env python3
"""BGM を FM 音源に（KYUPPO WORKS kyu-fm.js・js/fm-songs.js「ひろばの 時計」）の 確かめ。
使い方: python3 tests/test_fm.py
  1  エンジンが読める（KyuFM v1・曲 1つ・1周 60〜90 秒・声 6）。m4a・kyu-music.js は もう ない
  2  タップの前は 音を出さない（AudioContext を作らない）。曲は 前もって 書き出すだけ（OfflineAudioContext）
  3  タップのあと：曲が 切れ目なく ループ（loop・ループの長さ＝バッファの長さ・128 サンプルの倍数）・ピーク ≤ -1 dBFS・リミッターを通る
  4  音量：BGM と 効果音が 別（つまみ・端末に保存・読みなおしても同じ）。音 オフ＝ぜんぶ 消す／BGM オフ＝曲だけ
  5  画面が変わる：同じ曲は 切らずに 続ける。止める・もどすは 0.5 秒で 小さく／大きく（ブツッと 切らない）
  6  ループのつなぎ目：1周の書き出しと「2周つづけて書き出したもの」のまん中が 同じ
  7  同時に鳴る FM の声は 6 まで。上限を 3 にすると 3 まで
  8  効果音は 矩形波（BGM とちがう音）。ノイズは そのまま
  9  書き出せない ブラウザ（OfflineAudioContext なし）：音楽なしで 遊べる・効果音は 鳴る・エラー 0
"""
import functools, http.server, os, pathlib, socketserver, sys, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SONG = 'plaza'
fails = []
def ok(cond, msg, info=''):
    print(('  OK  ' if cond else '  NG  ') + msg + (('  … ' + str(info)[:400]) if info and not cond else ''), flush=True)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO))); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
COUNT = """(()=>{ window.__acNew = 0; for (const k of ['AudioContext','webkitAudioContext']) { const A = window[k]; if (!A) continue;
  window[k] = new Proxy(A, { construct(t, a) { window.__acNew++; return Reflect.construct(t, a); } }); } })();"""
NO_OAC = "delete window.OfflineAudioContext; delete window.webkitOfflineAudioContext;"
MI = 'MachiSound.music()'

def open_page(b, settings='{sound:true,bgm:true,motion:"auto"}', extra=''):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route('https://kenji111w-tech.github.io/**', lambda r: r.abort())   # キットなしでも 音は 同じ
    ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('machiawase.v1', JSON.stringify({v:1,stages:{},daily:{},set:%s})); sessionStorage.setItem('__seed','1'); } }catch(e){}" % settings)
    ctx.add_init_script(COUNT)
    if extra: ctx.add_init_script(extra)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(300)
    return ctx, pg, errs

def tap(pg): pg.mouse.click(3, 600); pg.wait_for_timeout(150)

with sync_playwright() as p:
    b = p.chromium.launch()
    print('[1] エンジン')
    ok(not (REPO / 'audio').exists() and not (REPO / 'js' / 'kyu-music.js').exists(), 'm4a・kyu-music.js は もう ない')
    brand = pathlib.Path('/home/claude/brand/fm/kyu-fm.js')
    if brand.exists(): ok((REPO / 'js' / 'kyu-fm.js').read_bytes() == brand.read_bytes(), 'js/kyu-fm.js は 共通エンジン（brand/fm）と 同じ')
    ctx, pg, errs = open_page(b)
    r = pg.evaluate("""()=>({ v: KyuFM.version, ids: Object.keys(KYU_FM_SONGS), maxV: KyuFM.CONFIG.maxVoices,
      len: Object.fromEntries(Object.entries(KYU_FM_SONGS).map(([k,s])=>[k, KyuFM.sequence(s).len])) })""")
    ok(r['v'] == 1 and r['ids'] == [SONG] and r['maxV'] == 6, 'KyuFM v1・曲 1つ・声 6', r)
    ok(all(60 <= x <= 90 for x in r['len'].values()), '1周 60〜90 秒', r['len'])

    print('[2] タップの前')
    pg.wait_for_function("()=>!!(KyuFM.cache.%s)" % SONG, timeout=15000)
    pg.evaluate("()=>KyuFM.cache.%s" % SONG)   # 書き出しが 終わるまで 待つ
    r = pg.evaluate("()=>({ ac: window.__acNew, info: %s })" % MI)
    ok(r['ac'] == 0 and not r['info'].get('unlocked') and r['info'].get('playing') is None, 'タップの前は AudioContext を作らない（音を出さない）', r)
    ok(SONG in r['info'].get('cached', []), '曲は 前もって 書き出しておく（音は出さない）', r)

    print('[3] タップのあと')
    tap(pg)
    pg.wait_for_function("()=>%s.playing===%r" % (MI, SONG), timeout=10000)
    r = pg.evaluate("""()=>{ const M=%s, ac=MachiSound.ctx(); return { ac: window.__acNew, info: M, dest: MachiSound.dest().constructor.name }; }""" % MI)
    ok(r['ac'] == 1 and r['info']['loop']['loop'], 'タップで 1つだけ AudioContext を作り 曲が 鳴る', r)
    ok(r['dest'] == 'DynamicsCompressorNode', '効果音と BGM は リミッター（音割れ止め）を 通る', r)
    r = pg.evaluate("""async ()=>{ const res = await KyuFM.cache.%s, bf=res.buffer, d=bf.getChannelData(0); let pk=0; for (let i=0;i<d.length;i++) pk=Math.max(pk,Math.abs(d[i]));
      const I=%s; return { end: I.loop.end, dur: bf.duration, frames: bf.length, peakDb: 20*Math.log10(pk) }; }""" % (SONG, MI))
    ok(abs(r['end'] - r['dur']) < 1e-9 and r['frames'] % 128 == 0 and 60 <= r['dur'] <= 90, 'バッファを そのまま 切れ目なく ループ（128 サンプルの倍数）', r)
    ok(r['peakDb'] <= -1, 'ピーク ≤ -1 dBFS', r)

    print('[4] 音量・ON/OFF')
    pg.click('#btn-settings'); pg.wait_for_timeout(100)
    def setr(id_, v): pg.evaluate("([id,v])=>{ const e=document.getElementById(id); e.value=v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }", [id_, v]); pg.wait_for_timeout(250)
    setr('vol-bgm', 30)
    a = pg.evaluate("()=>({ bgm: %s.volume, bgmT: %s.target, sfx: MachiSound.master().gain.value })" % (MI, MI))
    setr('vol-sfx', 50)
    c = pg.evaluate("()=>({ bgm: %s.volume, sfx: MachiSound.master().gain.value, st: JSON.parse(localStorage.getItem('machiawase.v1')).set })" % MI)
    ok(abs(a['bgm'] - 0.3) < 1e-6 and abs(a['sfx'] - 0.5) < 0.01, 'BGM の つまみ：BGM だけ 変わる', a)
    ok(abs(c['bgm'] - 0.3) < 1e-6 and abs(c['sfx'] - 0.25) < 0.01, '効果音の つまみ：効果音だけ 変わる', c)
    ok(c['st']['bgmVol'] == 30 and c['st']['sfxVol'] == 50, '端末に 保存', c['st'])
    pg.click('#set-sound'); pg.wait_for_timeout(100)
    r = pg.evaluate("()=>({ en: %s.enabled, muted: MachiSound.isMuted() })" % MI)
    ok(not r['en'] and r['muted'], '効果音 オフ：効果音も BGM も 消える（今までどおり）', r)
    pg.click('#set-sound'); pg.click('#set-bgm'); pg.wait_for_timeout(100)
    r = pg.evaluate("()=>({ en: %s.enabled, muted: MachiSound.isMuted() })" % MI)
    ok(not r['en'] and not r['muted'], '音楽 オフ：曲だけ 消える（効果音は 鳴る）', r)
    pg.click('#set-bgm'); pg.wait_for_function("()=>%s.playing===%r" % (MI, SONG), timeout=8000)
    ok(True, 'BGM オン：もどる')

    print('[5] 画面が変わる・フェード')
    r = pg.evaluate("""async ()=>{ const s0=%s; document.getElementById('btn-se-back').click(); await new Promise(r=>setTimeout(r,100)); MACHI.startStage(0); await new Promise(r=>setTimeout(r,400)); const s1=%s; return { s0: s0.playing, s1: s1.playing, g0: s0.gain, g1: s1.gain }; }""" % (MI, MI))
    ok(r['s0'] == r['s1'] == SONG and r['g1'] > 0, '設定 → タイトル → 面：同じ曲を 切らずに 続ける', r)
    r = pg.evaluate("""async ()=>{ MachiSound.setBgm(false); await new Promise(r=>setTimeout(r,200)); const mid=%s; await new Promise(r=>setTimeout(r,600)); const end=%s;
      MachiSound.setBgm(true); await new Promise(r=>setTimeout(r,800)); const back=%s; return { mid: mid.gain, end: end.gain, playEnd: end.playing, back: back.gain, playBack: back.playing, target: back.target }; }""" % (MI, MI, MI))
    ok(r['playEnd'] is None and r['back'] > 0 and r['playBack'] == SONG, '止める → もどす：0.5 秒で 消してから・もどると また 鳴る', r)

    print('[6・7] ループのつなぎ目・声の数')
    r = pg.evaluate("""async (id)=>{ const out={}; const S=KYU_FM_SONGS[id], q=KyuFM.sequence(S); out.max=KyuFM.maxOverlap(KyuFM.allocate(q.events,q.len).notes,-1e9,1e9);
      const keep=KyuFM.CONFIG.maxVoices; KyuFM.CONFIG.maxVoices=3; out.cap3=KyuFM.maxOverlap(KyuFM.allocate(q.events,q.len).notes,-1e9,1e9); KyuFM.CONFIG.maxVoices=keep;
      const B=S.bars, dbl=v=>Array.isArray(v)&&v.length===B?v.concat(v):v, S2=Object.assign({},S,{bars:2*B});
      ['chords','mel','counter','bass','pad','arp','drums'].forEach(k=>{ if (S[k]!==undefined) S2[k]=dbl(S[k]); }); if (S.crashAt) S2.crashAt=S.crashAt.concat(S.crashAt.map(x=>x+B));
      const a=await KyuFM.render(S,{fixedNoise:true}), n=a.buffer.length, c=await KyuFM.render(S2,{fixedNoise:true,loopFrames:2*n}), d=a.buffer.getChannelData(0), e=c.buffer.getChannelData(0);
      let m=0; for (let j=-3000;j<3000;j++) m=Math.max(m,Math.abs(d[(j+n)%n]-e[n+j])); out.seam={maxDiff:m, voices:a.stats.maxVoices}; return out; }""", SONG)
    ok(r['max'] <= 6 and r['seam']['voices'] <= 6, 'FM の声は 同時に 6 まで', r)
    ok(r['cap3'] <= 3, '上限を 3 にすると 3 まで（うばう しくみ）', r['cap3'])
    ok(r['seam']['maxDiff'] < 1e-3, 'ループのつなぎ目 = 2周つづけて鳴らしたときと同じ（切れ目なし）', r['seam'])

    print('[8] 効果音は 矩形波')
    r = pg.evaluate("""()=>{ const P=OscillatorNode.prototype, d=Object.getOwnPropertyDescriptor(P,'type'), seen=[]; let noise=0;
      Object.defineProperty(P,'type',{configurable:true,get(){return d.get.call(this);},set(v){seen.push(v); d.set.call(this,v);}});
      const AB=AudioBufferSourceNode.prototype, st=AB.start; AB.start=function(){ noise++; return st.apply(this, arguments); };
      const S=MachiSound; S.tap(); S.draw(3); S.undo(); S.wait(1); S.beat(true); S.match(); S.bump(); S.miss(); S.high5(); S.shutter(); S.clear(); S.star(1);
      Object.defineProperty(P,'type',d); AB.start=st; return { types: seen, noise }; }""")
    ok(len(r['types']) > 20 and set(r['types']) == {'square'}, '効果音の音色は ぜんぶ square', sorted(set(r['types'])))
    ok(r['noise'] >= 3, 'ノイズの音は そのまま', r['noise'])
    ok(not errs, 'エラー 0', errs); ctx.close()

    print('[4b] 読みなおしても 音量は 同じ')
    ctx, pg, errs = open_page(b, '{sound:true,bgm:true,motion:"auto",bgmVol:40,sfxVol:70}')
    tap(pg); pg.wait_for_function("()=>%s.playing===%r" % (MI, SONG), timeout=10000)
    r = pg.evaluate("()=>({ ui: [document.getElementById('vol-bgm').value, document.getElementById('vol-sfx').value], bgm: %s.volume, sfx: MachiSound.master().gain.value })" % MI)
    ok(r['ui'] == ['40', '70'] and abs(r['bgm'] - 0.4) < 1e-6 and abs(r['sfx'] - 0.35) < 0.01, '保存した 音量で 始まる', r)
    ok(not errs, 'エラー 0', errs); ctx.close()

    print('[9] 書き出せない ブラウザ')
    ctx, pg, errs = open_page(b, extra=NO_OAC)
    tap(pg); pg.wait_for_timeout(600)
    r = pg.evaluate("""()=>{ const P=OscillatorNode.prototype, d=Object.getOwnPropertyDescriptor(P,'type'), seen=[];
      Object.defineProperty(P,'type',{configurable:true,get(){return d.get.call(this);},set(v){seen.push(v); d.set.call(this,v);}}); MachiSound.tap(); Object.defineProperty(P,'type',d);
      return { supported: KyuFM.supported, playing: %s.playing, sfx: seen.length, st: MachiSound.ctx().state }; }""" % MI)
    ok(r['supported'] is False and r['playing'] is None and r['sfx'] > 0 and r['st'] == 'running', '音楽なしで 遊べる・効果音は 鳴る', r)
    pg.evaluate("MACHI.startStage(0)"); pg.wait_for_timeout(300)
    ok(pg.evaluate("!document.getElementById('scr-play').hidden") and not errs, 'ゲームは ふつうに 始まる・エラー 0', errs)
    ctx.close()
    b.close()

print('\n' + ('すべて OK' if not fails else 'NG %d 件: ' % len(fails) + ' / '.join(fails)))
sys.exit(1 if fails else 0)

#!/usr/bin/env python3
"""まちあわせキュッポ の テスト（Playwright）。 python3 tests/test_machi.py [--no-shots] [--only 名前,名前]
自分で 127.0.0.1 に サーバーを立て、終わったら それだけ 止める。キットは 手元の kenji111w-tech.github.io/kit を使う
（手元の キットに "machiawase." が まだ なければ、テストの 中だけ 足して 読む）。"""
import functools, http.server, json, os, re, socketserver, subprocess, sys, threading

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw
kyuppo_kit_pw.install()
from playwright.sync_api import sync_playwright

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PARENT = os.path.dirname(REPO)
NAME = os.path.basename(REPO)
SHOTS = os.path.join(REPO, "shots")
TAKE = "--no-shots" not in sys.argv
ONLY = None
if "--only" in sys.argv:
    ONLY = set(sys.argv[sys.argv.index("--only") + 1].split(","))
KEY = "machiawase.v1"
results, page_errors = [], []


def ok(cond, name, detail=""):
    results.append((name, bool(cond)))
    print(("  OK  " if cond else "  NG  ") + name + (("  … " + str(detail)) if detail and not cond else ""), flush=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()


def start_server():
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=PARENT))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://127.0.0.1:%d/%s/" % (srv.server_address[1], NAME)


def clock(iso):  # 端末の 時計を その時刻に（Date.now と new Date() だけ ずらす）
    return """(()=>{const t=Date.parse(%s), n=Date.now.bind(Date), off=t-n(), D=Date;
      function F(...a){ return a.length? new D(...a) : new D(n()+off); } F.prototype=D.prototype; F.now=()=>n()+off; F.UTC=D.UTC; F.parse=D.parse; window.Date=F;})();""" % json.dumps(iso)


KIT_PATCH = "{ id: 'ten-puzzle', name: 'メイクテン', prefix: ['ten-puzzle.'] }"
def kit_route(route):
    p = kyuppo_kit_pw._local_path(route.request.url)
    if p and p.name == "kyuppo-brand.js":
        body = p.read_text(encoding="utf-8")
        if "'machiawase-kyuppo'" not in body:   # ポータルの キットに もう 入っていれば そのまま（2026-12-27 から 入っている）
            body = body.replace(KIT_PATCH, KIT_PATCH + ",\n    { id: 'machiawase-kyuppo', name: 'まちあわせキュッポ', prefix: ['machiawase.'] }")
        route.fulfill(body=body, content_type="application/javascript")
    elif p:
        route.fulfill(path=str(p))
    else:
        route.abort()


def page(b, base, w=390, h=844, storage=None, init=None, reduced=False, iso=None, kit=True, tut=True):
    # tut=True：あそびかた・ベンチの つかいかた を 見た あと（tut=False：はじめての 起動）
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=True, locale="ja-JP", timezone_id="Asia/Tokyo",
                        accept_downloads=True, reduced_motion="reduce" if reduced else "no-preference")
    ctx.route(kyuppo_kit_pw.PATTERN, kit_route if kit else (lambda r: r.abort()))
    if storage is not None:
        ctx.add_init_script("try{ if(!sessionStorage.getItem('__s')){ localStorage.setItem(%s,%s); sessionStorage.setItem('__s','1'); } }catch(e){}" % (json.dumps(KEY), json.dumps(json.dumps(storage))))
    if tut:   # ふだんの テストは あそびかたを 見た あと（はじめての 起動の テストは tut=False）
        ctx.add_init_script("try{ if(!localStorage.getItem(%s)) localStorage.setItem(%s,%s); }catch(e){}" % (json.dumps(KEY), json.dumps(KEY), json.dumps(json.dumps({"v": 1, "stages": {}, "daily": {}, "set": {"sound": True, "bgm": True, "motion": "auto"}, "tut": "done", "tutB": "done"}))))
    if iso: ctx.add_init_script(clock(iso))
    if init: ctx.add_init_script(init)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: page_errors.append("%s: %s" % (pg.url, e)))
    pg.on("console", lambda m: m.type == "error" and (kit or "kenji111w-tech.github.io/kit" not in ((m.location or {}).get("url", ""))) and page_errors.append("console: " + m.text))
    pg.goto(base); pg.wait_for_selector("#scr-title:not([hidden])"); pg.wait_for_timeout(300)
    pg.evaluate("MACHI.setBeat(0.06)")
    return ctx, pg


def shot(pg, name):
    if TAKE:
        os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name))


def pt(pg, c):
    return pg.evaluate("c=>MACHI.cellPoint(c)", c)


def mouse_draw(pg, cells, hold=False):
    p0 = pt(pg, cells[0]); pg.mouse.move(p0["x"], p0["y"]); pg.mouse.down()
    for c in cells[1:]:
        q = pt(pg, c); pg.mouse.move(q["x"], q["y"], steps=2)
    if not hold: pg.mouse.up()


def touch_draw(pg, cells, cdp):
    p0 = pt(pg, cells[0])
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": p0["x"], "y": p0["y"]}]})
    for c in cells[1:]:
        q = pt(pg, c)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": q["x"], "y": q["y"]}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(50)


def touch_hold(pg, c, cdp, ms=650):
    p0 = pt(pg, c)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": p0["x"], "y": p0["y"]}]})
    pg.wait_for_timeout(ms)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(50)


def cur(pg, expr):
    return pg.evaluate("()=>{const c=MACHI.cur(); return %s}" % expr)


def solution(pg, T=None):
    """ソルバーの 答え（T を 決めると その拍で）"""
    return pg.evaluate("""T=>{const c=MACHI.cur(); let r;
      if(T){ r=MachiEngine.solveAt(c.S,T,{cap:10}); if(!r) return null; return r.sol.map(MachiEngine.toPath); }
      r=MachiEngine.solve(c.S,{cap:10}); return r? r.paths : null }""", T)


def draw_solution(pg, paths, bench_by_click=True):
    for p in paths:
        mouse_draw(pg, p["path"])
        for k, w in (p.get("waits") or {}).items():
            c = p["path"][int(k)]
            for _ in range(w):
                q = pt(pg, c); pg.mouse.click(q["x"], q["y"]); pg.wait_for_timeout(20)


def wait_clear(pg, timeout=8000):
    try:
        pg.wait_for_selector("#scr-clear:not([hidden])", timeout=timeout); return True
    except Exception:
        return False


def run_tests(b, base):
    def want(name): return ONLY is None or name in ONLY

    # ---------- タイトル ----------
    if want("title"):
        ctx, pg = page(b, base)
        ok(pg.is_visible("#btn-daily") and pg.is_visible("#btn-stages") and pg.is_visible("#btn-album") and pg.is_visible("#btn-settings"), "タイトル：今日の1問／ステージ／アルバム／設定")
        pg.wait_for_timeout(500)
        moving = pg.evaluate("()=>{const c=document.getElementById('hero-cv'); return c.width>0 && c.toDataURL().length>3000}")
        ok(moving, "タイトル：キュッポが 1列に 歩く 絵")
        shot(pg, "title.png")
        pg.click("#btn-stages")
        ok(pg.is_visible("#scr-stages") and pg.locator(".st").count() == 10, "ステージえらび：10面")
        ok(not pg.locator(".st").nth(0).is_disabled() and pg.locator(".st").nth(1).is_disabled(), "ステージえらび：はじめは 1面だけ ひらく")
        ctx.close()

    # ---------- 描く：マウス・指、点の こまかさ、あと◯拍、到着バー ----------
    if want("draw"):
        ctx, pg = page(b, base)
        pg.evaluate("MACHI.startStage(0)"); pg.wait_for_timeout(150)
        # 1面：1=(0,0) 2=(0,2) ゴール(4,2)。W=5
        mouse_draw(pg, [0, 1, 2, 3], hold=True)
        pg.wait_for_timeout(60)
        tip = pg.evaluate("()=>{const t=document.getElementById('beat-tip'); return {hidden:t.hidden, text:t.textContent, top:t.getBoundingClientRect().bottom}}")
        p3 = pt(pg, 3)
        ok(not tip["hidden"] and "拍" in tip["text"], "描いている 間 拍の 吹き出し", tip)
        ok(abs((p3["y"] - tip["top"]) - 40) <= 3, "吹き出しは 指の 40px 上", (p3["y"], tip["top"]))
        shot(pg, "stage1_draw.png")
        pg.mouse.up()
        ok(cur(pg, "c.paths[0].path.join(',')") == "0,1,2,3", "マウスで 描ける")
        # もどると 消える
        mouse_draw(pg, [3, 2])
        ok(cur(pg, "c.paths[0].path.join(',')") == "0,1,2", "もどると 消える（ドラッグで 戻す）")
        # 途中から つづける → ゴール
        mouse_draw(pg, [2, 3, 8, 13, 14])
        ok(cur(pg, "c.arr[0]") == 6, "道の 先から つづけて ゴール（6拍）")
        # 指で（touch）
        cdp = ctx.new_cdp_session(pg)
        touch_draw(pg, [10, 11, 12, 13], cdp)
        ok(cur(pg, "c.paths[1].path.join(',')") == "10,11,12,13", "指（タッチ）で 描ける")
        # 2人目の 吹き出し：1人目が 6拍 → あと◯拍
        p0 = pt(pg, 13); pg.mouse.move(p0["x"], p0["y"]); pg.mouse.down()
        q = pt(pg, 18); pg.mouse.move(q["x"], q["y"], steps=2); pg.wait_for_timeout(40)
        t2 = pg.evaluate("document.getElementById('beat-tip').textContent")
        ok(t2 == "あと2拍", "あと◯拍（ほかの子に 合わせる）", t2)
        q = pt(pg, 19); pg.mouse.move(q["x"], q["y"], steps=2); q = pt(pg, 14); pg.mouse.move(q["x"], q["y"], steps=2); pg.wait_for_timeout(40)
        t3 = pg.evaluate("document.getElementById('beat-tip').textContent")
        pg.mouse.up()
        ok(t3.startswith("ぴったり"), "ぴったり の 表示", t3)
        ok(pg.evaluate("document.getElementById('abar').classList.contains('glow')"), "到着バー：そろうと 光る")
        ok(pg.locator("#abar-track .mk").count() == 2, "到着バー：印が 人数ぶん")
        # 点の こまかさ：ふつう＝1ます 1点
        n = cur(pg, "MachiEngine.ticks(c.S,c.tls[0]).length")
        ok(n == 6, "点：ふつうは 1ます 1点（6ます → 6点）", n)
        # 描きなおし：キュッポから もう1度 → 前の 道が 消える・回数が ふえる
        mouse_draw(pg, [0, 5])
        ok(cur(pg, "c.paths[0].path.join(',')") == "0,5" and cur(pg, "c.redraws") == 1, "キュッポから 描きなおし（回数 1）")
        # ↺（R キー）
        pg.keyboard.press("r")
        ok(cur(pg, "c.paths.every(p=>p.path.length===1)") and cur(pg, "c.redraws") == 2, "R で ぜんぶ 消す")
        ok(not pg.evaluate("document.getElementById('abar').classList.contains('glow')"), "そろっていないと 光らない")
        ctx.close()

        # のんびり：1ます 2点
        ctx, pg = page(b, base)
        pg.evaluate("MACHI.startStage(2)"); pg.wait_for_timeout(150)
        # 3面：2（のんびり）=(5,2) W=6 → 左へ 3ます
        mouse_draw(pg, [17, 16, 15, 14])
        ticks = cur(pg, "MachiEngine.ticks(c.S,c.tls[1]).length")
        ok(ticks == 6 and cur(pg, "c.arr[1]") == 6, "点：のんびりは 2倍 こまかい（3ます → 6点・6拍）", ticks)
        ctx.close()

    # ---------- ぶつかり：赤い 予告・止まる・描きなおし ----------
    if want("collide"):
        ctx, pg = page(b, base)
        pg.evaluate("MACHI.startStage(4)"); pg.wait_for_timeout(150)
        # 5面 W=5：1=(2,0) 2=(0,2) ゴール(4,4)。2人とも (2,2) を 2拍めに 通る
        mouse_draw(pg, [2, 7, 12, 13, 14, 19, 24])
        mouse_draw(pg, [10, 11, 12, 17, 22, 23, 24])
        cols = cur(pg, "c.cols.map(h=>h.kind+':'+h.cells.join('/')+'@'+h.t)")
        ok(any(x.startswith("same:12@2") for x in cols), "同じ拍・同じ ます を 予告", cols)
        pg.wait_for_timeout(100)
        red = pg.evaluate("""()=>{const c=document.getElementById('board'), g=c.getContext('2d'), s=MACHI.geo().s*MACHI.geo().dpr;
           const oy=MACHI.geo().oy*MACHI.geo().dpr, d=g.getImageData(Math.round(2*s+s*0.15), Math.round(oy+2*s+s*0.15), 1, 1).data; return [d[0],d[1],d[2]]}""")
        ok(red[0] > red[1] + 40, "ぶつかる ますが 赤く 光る（走る前）", red)
        ok("ぶつかる" in pg.text_content("#p-msg"), "ぶつかる 案内")
        shot(pg, "collision_preview.png")
        pg.click("#btn-run"); pg.wait_for_timeout(600)
        ok(cur(pg, "c.phase") == "stopped" and cur(pg, "c.run.col.t") == 2, "試し走り：ぶつかった ところで 止まる")
        ok(cur(pg, "c.paths[0].path.length") == 7 and cur(pg, "c.paths[1].path.length") == 7, "止まっても 道は のこる")
        ok(pg.evaluate("()=>{const c=MACHI.cur(); return c.phase==='stopped' && !document.getElementById('scr-clear').offsetParent}"), "失敗画面は 出ない")
        ok("ぶつかった" in pg.text_content("#p-msg"), "ぶつかった 案内")
        # 入れかわり（となり同士）
        sw = pg.evaluate("""()=>{const E=MachiEngine,S=E.parse({id:'t',map:['1..2','....','...G']});
           const a=E.timeline(S,S.agents[0],[0,1,2]), b=E.timeline(S,S.agents[1],[3,2,1]); return E.collisions(S,[a,b]).map(h=>h.kind)}""")
        ok("swap" in sw, "となり同士の 入れかわりも ぶつかり", sw)
        # 描きなおして クリア
        mouse_draw(pg, [10, 11, 12, 13, 14, 19, 24])   # 2 は 上の 道（(2,2)を 2拍め）→ 1 を かえる
        mouse_draw(pg, [2, 3, 4, 9, 14, 19, 24])
        okc = cur(pg, "c.cols.length===0 && c.match")
        if not okc:   # 念のため ソルバーの 答えで
            draw_solution(pg, solution(pg))
        pg.click("#btn-run")
        ok(wait_clear(pg), "描きなおして クリア")
        ctx.close()

    # ---------- 走る・クリア・写真・★ ----------
    if want("clear"):
        ctx, pg = page(b, base)
        pg.evaluate("MACHI.startStage(0)"); pg.wait_for_timeout(150)
        draw_solution(pg, solution(pg))
        pg.keyboard.press("Space")
        ok(cur(pg, "c.phase") in ("run", "clear"), "スペースで スタート")
        ok(wait_clear(pg), "そろって ゴール → クリア画面")
        ok(pg.evaluate("document.getElementById('c-stars').getAttribute('aria-label')") == "ほし 3", "★3（描きなおし 0・最短）")
        ok(pg.locator(".badge:not(.off)").count() == 2, "バッジ：待ち0・最短")
        ok(pg.evaluate("MACHI.store().stages.s01.stars") == 3, "記録に ★ が のこる")
        photo = pg.evaluate("()=>{const g=document.getElementById('photo-cv').getContext('2d'); const d=g.getImageData(360,300,1,1).data; return d[3]}")
        ok(photo == 255, "記念写真が 描かれる")
        pg.wait_for_timeout(800)
        shot(pg, "clear_photo.png")
        pg.click("#btn-next"); pg.wait_for_timeout(150)
        ok(cur(pg, "c.def.id") == "s02", "次へ → 2面")
        # ★：描きなおし 4回・遠い 拍 → ★1
        pg.evaluate("MACHI.startStage(0)"); pg.wait_for_timeout(100)
        for _ in range(4):
            mouse_draw(pg, [0, 1]); mouse_draw(pg, [0, 5])
        slow_sol = solution(pg, 8)
        ok(slow_sol is not None, "1面は 8拍でも そろえられる")
        draw_solution(pg, slow_sol)
        pg.click("#btn-run"); wait_clear(pg)
        st = pg.evaluate("document.getElementById('c-stars').getAttribute('aria-label')")
        ok(st == "ほし 1", "★：描きなおし 4回＋目標より おそい → ★1", st)
        ok(pg.locator(".badge.off").count() == 1 and pg.locator("#c-miss li").count() == 2, "とれなかった ★の 理由を 出す")
        ok(pg.evaluate("MACHI.store().stages.s01.stars") == 3, "★は いちばん よい 記録を のこす")
        face = pg.evaluate("MACHI.cur().result.face")
        ok(face == "kime", "写真の 顔：待ち0 → キメ顔", face)
        ctx.close()

    # ---------- しくみ ----------
    if want("gimmick"):
        ctx, pg = page(b, base)
        cdp = ctx.new_cdp_session(pg)
        # ベンチ（4面）：マウスは クリック、指は 長押し
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(100)
        mouse_draw(pg, [0, 1, 2, 3, 4])   # (4,0)=ベンチ
        q = pt(pg, 4); pg.mouse.click(q["x"], q["y"])
        ok(cur(pg, "c.paths[0].waits[4]") == 1 and cur(pg, "c.tls[0].len") == 5, "ベンチ：クリックで まつ +1")
        touch_hold(pg, 4, cdp)
        ok(cur(pg, "c.paths[0].waits[4]") == 2, "ベンチ：長押しで +1（指）")
        touch_hold(pg, 4, cdp); touch_hold(pg, 4, cdp)
        ok(not cur(pg, "c.paths[0].waits[4]"), "ベンチ：3拍の 次は 0 に もどる")
        pg.keyboard.press("r")
        draw_solution(pg, solution(pg))
        ok(cur(pg, "c.tls.reduce((s,t)=>s+t.wait,0)") > 0, "ベンチの 面は まって そろえる")
        pg.click("#btn-run"); ok(wait_clear(pg), "ベンチの 面を クリア")
        ok(pg.evaluate("MACHI.cur().result.face") in ("smile", "relief") and pg.locator(".badge.off").count() >= 1, "まった ときは 待ち0 なし・顔は にっこり")
        # ぬかるみ（6面）：入る 1歩が 2拍
        pg.evaluate("MACHI.startStage(5)"); pg.wait_for_timeout(100)
        mud = pg.evaluate("()=>{const c=MACHI.cur(),E=MachiEngine; let m=-1; for(let i=0;i<c.S.N;i++) if(c.S.mud[i]){m=i;break} const a=m-1; return E.step(c.S,a,m,false).cost}")
        ok(mud == 2, "ぬかるみ：入る 1歩は 2拍")
        draw_solution(pg, solution(pg)); pg.click("#btn-run"); ok(wait_clear(pg), "ぬかるみの 面を クリア")
        # 細い橋（7面）：同じ拍に 2人 → ぶつかり
        pg.evaluate("MACHI.startStage(6)"); pg.wait_for_timeout(100)
        br = pg.evaluate("""()=>{const E=MachiEngine,S=MACHI.cur().S; // (2,2)(3,2)(4,2) が 橋 W=7
           const a=E.timeline(S,S.agents[0],[0,7,14,15,16,17,18]), b=E.timeline(S,S.agents[1],[28,35,36,29,22,15,16]);
           return E.collisions(S,[a,b]).map(h=>h.kind)}""")
        ok("bridge" in br, "細い橋：同じ拍に 2人は ぶつかり", br)
        draw_solution(pg, solution(pg)); pg.click("#btn-run"); ok(wait_clear(pg), "細い橋の 面を クリア")
        # すべり台（9面）：上から 3ます先へ 1拍
        pg.evaluate("MACHI.startStage(8)"); pg.wait_for_timeout(100)
        mouse_draw(pg, [0, 1, 7])   # 1=(0,0) のんびり → (1,0) → すべり台 (1,1)
        sl = cur(pg, "[c.paths[0].path.join(','), c.tls[0].len]")
        ok(sl[0] == "0,1,19" and sl[1] == 3, "すべり台：3ます先へ 1拍（のんびりも）", sl)
        mouse_draw(pg, [19, 13])
        ok(cur(pg, "c.paths[0].path.join(',')") == "0,1,19", "すべり台は のぼれない")
        draw_solution(pg, solution(pg)); pg.click("#btn-run"); ok(wait_clear(pg), "すべり台の 面を クリア")
        # 木・池は 通れない
        blk = pg.evaluate("()=>{const S=MachiEngine.parse({id:'t',map:['1#~G']}); return [MachiEngine.step(S,0,1,false), MachiEngine.walkable(S,2)]}")
        ok(blk[0] is None and blk[1] is False, "木・池は 通れない")
        ctx.close()

    # ---------- 10面 ぜんぶ（ソルバー＋画面で クリア） ----------
    if want("stages"):
        r = subprocess.run(["node", os.path.join(REPO, "tools", "verify.js"), "--days", "400"], capture_output=True, text=True, timeout=900)
        ok(r.returncode == 0 and "関門 OK" in r.stdout, "検証：10面 解ける・目標の拍・今日の1問 400日・golden", r.stdout[-400:])
        ctx, pg = page(b, base)
        cleared = 0
        for i in range(10):
            pg.evaluate("i=>MACHI.startStage(i)", i); pg.wait_for_timeout(80)
            sol = solution(pg)
            tgt = cur(pg, "c.def.target")
            if not sol: ok(False, "%d面 ソルバー" % (i + 1)); continue
            draw_solution(pg, sol)
            if not cur(pg, "c.match && c.cols.length===0"):
                ok(False, "%d面 答えを 描けた" % (i + 1), cur(pg, "c.arr")); continue
            pg.click("#btn-run")
            if wait_clear(pg) and pg.evaluate("MACHI.cur().result.T") == tgt: cleared += 1
            else: ok(False, "%d面 クリア" % (i + 1))
        ok(cleared == 10, "10面 ぜんぶ 画面で クリア（目標の拍で）", cleared)
        shot(pg, "stage10_photo.png")
        pg.click("#btn-next"); pg.wait_for_timeout(100)
        ok(pg.is_visible("#scr-stages") and pg.locator(".st.done").count() == 10, "ステージ一覧に ★")
        ctx.close()

    # ---------- 今日の1問：日付で 決まる・解ける・きのうの 道 ----------
    if want("daily"):
        gold = json.load(open(os.path.join(REPO, "tests", "daily_golden.json")))
        ctx, pg = page(b, base, iso="2026-12-29T09:30:00+09:00")   # 火曜（2日め）
        same = pg.evaluate("g=>Object.keys(g).slice(0,12).every(d=>{const p=MachiDaily.puzzle(d); return JSON.stringify({map:p.map,slow:p.slow,target:p.target})===JSON.stringify(g[d])})", gold)
        ok(same, "今日の1問：ブラウザでも golden と 同じ（日付で 決まる）")
        solv = pg.evaluate("()=>{let ok=0; for(let k=0;k<21;k++){const d=MachiDaily.addDays('2026-12-28',k),p=MachiDaily.puzzle(d),S=MachiEngine.parse(p); if(MachiEngine.check(S,p.answer).ok) ok++} return ok}")
        ok(solv == 21, "今日の1問：3週間ぶん 答えが 決まりに 合う（ブラウザ）", solv)
        wk = pg.evaluate("()=>{const a=MachiDaily.puzzle('2026-12-28'), b=MachiDaily.puzzle('2026-12-29'), c=MachiDaily.puzzle('2027-01-04'); const strip=m=>m.join('').replace(/[F m1-4]/g,'.'); return [strip(a.map)===strip(b.map), strip(a.map)!==strip(c.map)]}")
        ok(wk[0] and wk[1], "同じ週は 同じ庭（門・水たまり・人だけ かわる）、次の週は 新しい庭", wk)
        dif = pg.evaluate("()=>[MachiDaily.puzzle('2026-12-28').map.join('').replace(/[^1-4]/g,'').length, MachiDaily.puzzle('2027-01-03').map.join('').replace(/[^1-4]/g,'').length]")
        ok(dif[0] < dif[1], "月曜は やさしく 日曜は むずかしく（人数）", dif)
        pg.click("#btn-daily"); pg.wait_for_timeout(150)
        ok(cur(pg, "c.mode") == "daily" and cur(pg, "c.date") == "2026-12-29", "今日の1問は 端末の 日付")
        ok(cur(pg, "c.ghostKind") == "sample" and cur(pg, "!!c.ghost"), "2日め：遊んでいないので 見本の 道が うすく 出る")
        pg.wait_for_timeout(120)
        shot(pg, "daily_ghost.png")
        draw_solution(pg, solution(pg))
        pg.click("#btn-run"); ok(wait_clear(pg), "今日の1問を クリア")
        txt = pg.evaluate("()=>{const r=MACHI.cur().result; return MACHI.shareText(r,'daily',MACHI.cur().def.num,0)}")
        rows = cur(pg, "c.def.map")
        ok(re.match(r"^まちあわせ #\d+ [🟡🔵🔴🟢]+\d+拍(・待ち0)?(・最短)? 📸✨{1,3}\n", txt) is not None, "共有の 文：まちあわせ #… ◯拍 📸", txt)
        ok(not any(r[:4] in txt for r in rows) and "G" not in txt.split("\n")[0], "共有の 文に 地図・道は のらない")
        ok(pg.evaluate("!!MACHI.store().daily['2026-12-29']"), "クリアの 写真を アルバムに 保存")
        pg.click("#btn-next"); pg.wait_for_timeout(150)
        ok(pg.is_visible("#scr-album") and pg.locator('.day.has-photo[data-d="2026-12-29"]').count() == 1, "アルバム：カレンダーに 写真")
        pg.click('.day.has-photo[data-d="2026-12-29"]')
        ok(pg.is_visible("#ph-modal"), "アルバムの 写真を 大きく 見る")
        pg.click("#ph-close")
        ctx.close()
        # 次の日：自分の きのうの 道
        st = {"v": 1, "stages": {}, "daily": {}, "set": {"sound": True, "bgm": True, "motion": "auto"}}
        st["daily"]["2026-12-29"] = {"num": 9, "T": 9, "target": 9, "stars": 3, "wait0": True, "short": True, "face": "kime", "agents": [{"a": 0, "n": 1, "slow": False}], "paths": [{"path": [0, 1, 2], "waits": {}}]}
        ctx, pg = page(b, base, iso="2026-12-30T08:00:00+09:00", storage=st)
        pg.click("#btn-daily"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.ghostKind") == "own" and cur(pg, "c.ghost[0].path.join(',')") == "0,1,2", "3日め：きのうの 自分の 道が うすく 出る")
        ctx.close()
        ctx, pg = page(b, base, iso="2027-01-04T08:00:00+09:00")   # 月曜
        pg.click("#btn-daily"); pg.wait_for_timeout(100)
        ok(not cur(pg, "c.ghost"), "月曜（1日め）は うすい 道なし")
        ctx.close()
        # 0:00 で かわる
        ctx, pg = page(b, base, iso="2026-12-29T23:59:30+09:00")
        a = pg.evaluate("MachiDaily.localDate()")
        ctx.close()
        ctx, pg = page(b, base, iso="2026-12-30T00:00:10+09:00")
        bb = pg.evaluate("MachiDaily.localDate()")
        ok(a == "2026-12-29" and bb == "2026-12-30", "日は 端末の 0:00 で かわる", (a, bb))
        ctx.close()

    # ---------- 動きを へらす・設定・記録 ----------
    if want("settings"):
        ctx, pg = page(b, base, reduced=True)
        ok(pg.evaluate("document.documentElement.classList.contains('reduce-motion') && MACHI.reduced()"), "端末の「動きを へらす」に したがう")
        pg.evaluate("MACHI.startStage(0)"); pg.wait_for_timeout(100)
        draw_solution(pg, solution(pg)); pg.click("#btn-run")
        ok(wait_clear(pg), "動きを へらしても クリアできる（写真の フラッシュなし）")
        ok(not pg.evaluate("document.getElementById('flash').classList.contains('on')"), "動きを へらす：フラッシュしない")
        ctx.close()
        ctx, pg = page(b, base)
        pg.click("#btn-settings")
        pg.click('[data-motion="reduce"]')
        ok(pg.evaluate("MACHI.reduced() && MACHI.store().set.motion==='reduce'"), "設定で 動きを へらす")
        pg.click('[data-motion="full"]')
        pg.click("#set-sound")
        ok(pg.evaluate("MachiSound.isMuted() && JSON.parse(localStorage.getItem('machiawase.v1')).set.sound===false"), "効果音 オフ（保存）")
        keys = pg.evaluate("Object.keys(localStorage).filter(k=>!k.startsWith('machiawase.') && !k.startsWith('kyuppo'))")
        ok(keys == [], "保存の キーは machiawase. だけ", keys)
        pg.wait_for_function("!!(window.KyuppoBrand && window.KyuppoBrand.openRecords)", timeout=5000)
        pg.click("#set-records"); pg.wait_for_timeout(300)
        ok(pg.locator(".kyb-panel").count() == 1, "記録（KW1）：キットの パネルが 開く")
        ctx.close()

        # キットが 読めなくても 遊べる
        ctx, pg = page(b, base, kit=False)
        pg.evaluate("MACHI.startStage(0)"); pg.wait_for_timeout(100)
        draw_solution(pg, solution(pg)); pg.click("#btn-run")
        ok(wait_clear(pg), "キットが 読めなくても 遊べる")
        pg.evaluate("document.getElementById('btn-again').click()"); pg.evaluate("MACHI.cur() && 0")
        ctx.close()

    # ---------- もどる：どの 画面からも タイトルへ 帰れる（ボタン・ブラウザ／Android の 戻る） ----------
    if want("nav"):
        def scr(pg): return pg.evaluate("MACHI.screen()")
        def clear_now(pg):
            draw_solution(pg, solution(pg)); pg.click("#btn-run"); return wait_clear(pg)
        def back(pg):
            pg.evaluate("history.back()"); pg.wait_for_timeout(200)
        ctx, pg = page(b, base, iso="2026-12-29T09:30:00+09:00")
        url0 = pg.url
        walk = []
        for btn, sc, bk in (("#btn-stages", "stages", "#btn-st-back"), ("#btn-album", "album", "#btn-al-back"), ("#btn-settings", "settings", "#btn-se-back")):
            pg.click(btn); a = scr(pg); pg.click(bk); walk.append((sc, a == sc and scr(pg) == "title"))
        ok(all(x[1] for x in walk), "もどる：ステージえらび・アルバム・設定 → タイトル", walk)
        pg.click("#btn-daily"); pg.wait_for_timeout(100)
        ok(scr(pg) == "play" and pg.is_visible("#btn-quit") and "もどる" in pg.text_content("#btn-quit"), "今日の1問：ゲーム中に「もどる」ボタン")
        pg.click("#btn-quit"); ok(scr(pg) == "title", "今日の1問：もどる → タイトル")
        pg.click("#btn-daily"); pg.wait_for_timeout(100)
        ok(clear_now(pg), "今日の1問を クリア（もどるの テスト）")
        ok(pg.is_visible("#btn-cl-back") and pg.is_visible("#btn-cl-title"), "クリア画面に「もどる」「タイトルへ」")
        pg.click("#btn-cl-back"); ok(scr(pg) == "title", "今日の1問の クリア画面：もどる → タイトル")
        pg.click("#btn-daily"); pg.wait_for_timeout(100)
        ok(scr(pg) == "play" and pg.is_visible("#btn-quit"), "クリアずみの 今日の1問を ひらいても もどる が ある")
        pg.click("#btn-quit"); ok(scr(pg) == "title", "クリアずみの 今日の1問：もどる → タイトル")
        pg.click("#btn-daily"); pg.wait_for_timeout(100); clear_now(pg)
        pg.click("#btn-cl-title"); ok(scr(pg) == "title", "クリア画面：タイトルへ")
        pg.click("#btn-daily"); pg.wait_for_timeout(100); clear_now(pg)
        pg.click("#btn-next"); ok(scr(pg) == "album", "クリア → アルバム")
        pg.click("#btn-al-back"); ok(scr(pg) == "title", "アルバム → タイトル")
        # ステージ
        pg.click("#btn-stages"); pg.click(".st >> nth=0"); pg.wait_for_timeout(100)
        ok(scr(pg) == "play", "ステージ 1 を ひらく")
        pg.click("#btn-quit"); ok(scr(pg) == "stages", "ステージ：もどる → ステージえらび")
        pg.click(".st >> nth=0"); pg.wait_for_timeout(100); clear_now(pg)
        pg.click("#btn-cl-back"); ok(scr(pg) == "stages", "ステージの クリア画面：もどる → ステージえらび")
        pg.click("#btn-st-back"); ok(scr(pg) == "title", "ステージえらび → タイトル")
        # ブラウザ／Android の 戻る（popstate）
        pg.click("#btn-stages"); back(pg)
        ok(scr(pg) == "title" and pg.url == url0, "戻る：ステージえらび → タイトル（ページを 出ない）", (scr(pg), pg.url))
        pg.click("#btn-stages"); pg.click(".st >> nth=1"); pg.wait_for_timeout(100)
        back(pg); a = scr(pg); back(pg)
        ok(a == "stages" and scr(pg) == "title" and pg.url == url0, "戻る：ゲーム → ステージえらび → タイトル", a)
        pg.click("#btn-stages"); pg.click(".st >> nth=0"); pg.wait_for_timeout(100); clear_now(pg)
        back(pg); a = scr(pg); back(pg)
        ok(a == "stages" and scr(pg) == "title", "戻る：クリア画面 → ステージえらび → タイトル", a)
        pg.click("#btn-daily"); pg.wait_for_timeout(100); back(pg)
        ok(scr(pg) == "title", "戻る：今日の1問 → タイトル")
        pg.click("#btn-album"); pg.click('.day.has-photo >> nth=0'); pg.wait_for_timeout(100)
        back(pg); a = (pg.is_visible("#ph-modal"), scr(pg)); back(pg)
        ok(a == (False, "album") and scr(pg) == "title", "戻る：写真 → アルバム → タイトル", a)
        pg.click("#btn-settings"); back(pg); ok(scr(pg) == "title", "戻る：設定 → タイトル")
        pg.click("#btn-howto"); pg.wait_for_timeout(100); back(pg); ok(scr(pg) == "title", "戻る：あそびかた → タイトル")
        # 画面の ボタンで タイトルに 帰ったあと、履歴が たまらない（番人は 1つだけ）
        n0 = pg.evaluate("history.length")
        for _ in range(3):
            pg.click("#btn-stages"); pg.click("#btn-st-back"); pg.wait_for_timeout(120)
        ok(pg.evaluate("history.length") <= n0 + 1, "履歴が ふえつづけない", (n0, pg.evaluate("history.length")))
        pg.keyboard.press("Escape"); pg.click("#btn-settings"); pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
        ok(scr(pg) == "title", "Esc キーでも もどる")
        ctx.close()

    # ---------- あそびかた（はじめての 起動）----------
    if want("tutorial"):
        def step(pg): return pg.evaluate("(MACHI.cur()&&MACHI.cur().tut)? MACHI.cur().tut.step : null")
        def caption_ok(pg): return pg.evaluate("[...document.querySelectorAll('#coach-txt span')].every(s=>s.textContent.length<=25 && s.textContent.length>0)")
        ctx, pg = page(b, base, tut=False, iso="2026-12-29T09:30:00+09:00")
        pg.click("#btn-daily"); pg.wait_for_timeout(500)
        ok(step(pg) == "a" and pg.is_visible("#coach") and pg.is_visible("#btn-tut-skip"), "はじめての 今日の1問の 前に あそびかたが 出る")
        ok(pg.is_visible("#tut-hand"), "(a) お手本の 指が 出る")
        h1 = pg.evaluate("document.getElementById('tut-hand').style.transform"); pg.wait_for_timeout(400)
        h2 = pg.evaluate("document.getElementById('tut-hand').style.transform")
        ok(h1 != h2, "(a) 指が 道を なぞって 動く", (h1, h2))
        caps = [caption_ok(pg)]
        shot(pg, "tut_1_draw_demo.png")
        mouse_draw(pg, [8, 9])
        ok(cur(pg, "c.paths[1].path.length") == 1, "(a) いまは 1の子 だけ 描ける")
        mouse_draw(pg, [0, 1, 2, 3, 7, 11]); pg.wait_for_timeout(450)
        ok(step(pg) == "b" and not pg.is_visible("#tut-hand"), "(a) 自分で 描けたら 次へ")
        caps.append(caption_ok(pg))
        ok(pg.is_visible("#beat-tip") and "拍" in pg.text_content("#beat-tip"), "(b) 点＝拍 と 拍の 吹き出し")
        shot(pg, "tut_2_beats.png")
        pg.click("#btn-tut-next"); pg.wait_for_timeout(200)
        ok(step(pg) == "c" and cur(pg, "c.arr.join(',')") == "5,3", "(c) 2の子の 道（3拍）が 出る", cur(pg, "c.arr"))
        ok(pg.evaluate("getComputedStyle(document.getElementById('abar')).boxShadow") != "none" and not pg.evaluate("document.getElementById('abar').classList.contains('glow')"), "(c) 到着バーを 目立たせる・まだ 光らない")
        ok(pg.evaluate("MACHI.face(1)") == "sleepy", "(c) 早く 着く子は たいくつ顔", pg.evaluate("MACHI.face(1)"))
        caps.append(caption_ok(pg))
        shot(pg, "tut_3_bar.png")
        pg.click("#btn-tut-next"); pg.wait_for_timeout(500)
        ok(step(pg) == "d" and pg.is_visible("#tut-hand") and pg.is_hidden("#btn-tut-next"), "(d) 遠回りの お手本")
        caps.append(caption_ok(pg))
        shot(pg, "tut_4_detour.png")
        mouse_draw(pg, [8, 12, 13, 14, 15, 11]); pg.wait_for_timeout(700)
        ok(step(pg) == "e" and pg.evaluate("document.getElementById('abar').classList.contains('glow')"), "(d) 拍が そろうと バーが 光る → 次へ")
        ok(pg.is_visible("#btn-run"), "(e) ▶ スタートが 出る")
        caps.append(caption_ok(pg))
        shot(pg, "tut_5_start.png")
        pg.click("#btn-run")
        pg.wait_for_function("MACHI.cur() && MACHI.cur().tut && MACHI.cur().tut.step==='f'", timeout=8000)
        ok(cur(pg, "!!c.run.cheerAt") and pg.evaluate("MACHI.face(0)") in ("happy", "excited"), "(e) いっしょに 着いて ハイタッチ")
        ok(pg.evaluate("MACHI.store().tut") == "done" and pg.evaluate("JSON.parse(localStorage.getItem('machiawase.v1')).tut") == "done", "おわったことを machiawase.v1 に 保存")
        caps.append(caption_ok(pg))
        ok(all(caps) and len(caps) == 6, "せつめいは 1行 25字まで", caps)
        pg.wait_for_timeout(300)
        shot(pg, "tut_6_highfive.png")
        ok("あそぶ" in pg.text_content("#btn-tut-next"), "おわり：あそぶ！")
        pg.click("#btn-tut-next"); pg.wait_for_timeout(150)
        ok(cur(pg, "c.mode") == "daily" and pg.is_visible("#btn-run") and pg.is_hidden("#coach"), "あそびかたの あと 今日の1問へ")
        pg.click("#btn-quit"); pg.click("#btn-daily"); pg.wait_for_timeout(150)
        ok(cur(pg, "c.mode") == "daily", "2回めからは 出ない")
        pg.reload(); pg.wait_for_selector("#scr-title:not([hidden])"); pg.click("#btn-daily"); pg.wait_for_timeout(150)
        ok(cur(pg, "c.mode") == "daily", "開きなおしても 出ない（1回だけ）")
        pg.click("#btn-quit")
        # タイトル・設定から もう一度
        pg.click("#btn-howto"); pg.wait_for_timeout(100)
        ok(step(pg) == "a", "タイトルの「あそびかた」で もう一度")
        pg.click("#btn-quit"); ok(pg.evaluate("MACHI.screen()") == "title", "あそびかた：もどる → タイトル")
        pg.click("#btn-settings"); pg.click("#set-tutorial"); pg.wait_for_timeout(100)
        ok(step(pg) == "a", "設定から もう一度")
        pg.click("#btn-tut-skip"); ok(pg.evaluate("MACHI.screen()") == "settings" and pg.evaluate("MACHI.store().tut") == "done", "設定から：スキップ → 設定（おわった 記録は のこる）")
        ctx.close()
        # スキップ（ステージから）
        ctx, pg = page(b, base, tut=False)
        pg.click("#btn-stages"); pg.click(".st >> nth=0"); pg.wait_for_timeout(100)
        ok(step(pg) == "a", "はじめての ステージ1 の 前にも 出る")
        pg.click("#btn-tut-skip"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.mode") == "stage" and cur(pg, "c.idx") == 0 and pg.evaluate("MACHI.store().tut") == "skip", "スキップ → ステージ1（記録は skip）")
        pg.click("#btn-quit"); pg.click(".st >> nth=0"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.mode") == "stage", "スキップの あとは 出ない")
        ctx.close()
        # 前から 遊んでいる人（記録あり）には 出さない・記録は こわさない
        st = {"v": 1, "stages": {"s01": {"stars": 3, "best": 6, "wait0": True, "short": True}}, "daily": {}, "set": {"sound": True, "bgm": True, "motion": "auto", "bgmVol": 40}}
        ctx, pg = page(b, base, tut=False, storage=st)
        pg.click("#btn-daily"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.mode") == "daily", "記録の ある人には 自動で 出ない")
        pg.click("#btn-quit"); pg.click("#btn-howto"); pg.wait_for_timeout(100); pg.click("#btn-tut-skip")
        sv = pg.evaluate("JSON.parse(localStorage.getItem('machiawase.v1'))")
        ok(sv["stages"]["s01"]["stars"] == 3 and sv["set"]["bgmVol"] == 40 and sv["v"] == 1, "あそびかたの 記録で 前の 記録は こわれない")
        ctx.close()
        # 動きを へらす：指は 止まった まま（手順は 同じ）
        ctx, pg = page(b, base, tut=False, reduced=True)
        pg.click("#btn-howto"); pg.wait_for_timeout(200)
        h1 = pg.evaluate("document.getElementById('tut-hand').style.transform"); pg.wait_for_timeout(500)
        h2 = pg.evaluate("document.getElementById('tut-hand').style.transform")
        ok(pg.is_visible("#tut-hand") and h1 == h2 and h1 != "", "動きを へらす：お手本の 指は 動かない（止まった 絵）", (h1, h2))
        mouse_draw(pg, [0, 1, 2, 3, 7, 11]); pg.wait_for_timeout(400); pg.click("#btn-tut-next"); pg.click("#btn-tut-next"); pg.wait_for_timeout(100)
        mouse_draw(pg, [8, 12, 13, 14, 15, 11]); pg.wait_for_timeout(600); pg.click("#btn-run")
        try:
            pg.wait_for_function("MACHI.cur().tut.step==='f'", timeout=8000); fin = True
        except Exception: fin = False
        ok(fin, "動きを へらしても 最後まで できる")
        ctx.close()
        # 360×740
        ctx, pg = page(b, base, w=360, h=740, tut=False)
        bad = []
        pg.click("#btn-howto"); pg.wait_for_timeout(150)
        for stp in ("a", "c", "e"):
            pg.evaluate("s=>{const c=MACHI.cur(); if(s==='c'){c.paths[0]={path:[0,1,2,3,7,11],waits:{}};} }", stp)
            if stp == "c": pg.click("#btn-quit"); pg.click("#btn-howto"); pg.wait_for_timeout(100); mouse_draw(pg, [0, 1, 2, 3, 7, 11]); pg.wait_for_timeout(400); pg.click("#btn-tut-next"); pg.wait_for_timeout(100)
            if stp == "e": pg.click("#btn-tut-next"); pg.wait_for_timeout(100); mouse_draw(pg, [8, 12, 13, 14, 15, 11]); pg.wait_for_timeout(600)
            r = pg.evaluate("""()=>{const R=id=>document.getElementById(id).getBoundingClientRect(); const vis=id=>!document.getElementById(id).hidden;
              return {board:R('board'), coach:R('coach'), bar:R('abar'), skip:R('btn-tut-skip'), next:vis('btn-tut-next')?R('btn-tut-next'):null, run:vis('btn-run')?R('btn-run'):null, quit:R('btn-quit'), W:innerWidth, H:innerHeight}}""")
            over = lambda a, c: c is not None and not (a["right"] <= c["left"] or c["right"] <= a["left"] or a["bottom"] <= c["top"] or c["bottom"] <= a["top"])
            bd = r["board"]
            if over(bd, r["coach"]) or over(bd, r["bar"]) or over(bd, r["skip"]) or over(bd, r["next"]) or over(bd, r["run"]) or bd["right"] > r["W"] or r["skip"]["bottom"] > r["H"] or r["skip"]["height"] < 48 or (r["run"] and r["run"]["bottom"] > r["H"]):
                bad.append((stp, r))
            if stp == "e": shot(pg, "tut_layout_360.png")
        ok(not bad and step(pg) == "e", "360×740：あそびかたの 盤・せつめい・ボタンが 重ならない", bad[:1])
        ctx.close()

    # ---------- ベンチ：札「まつ ◯拍」と −／＋・すわる・はじめての ベンチの れんしゅう ----------
    if want("bench"):
        BR = """sel=>{const e=document.querySelector(sel); if(!e) return null; const r=e.getBoundingClientRect(); return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}}"""
        def rect(pg, sel): return pg.evaluate(BR, sel)
        def cellrect(pg, c): return pg.evaluate("""c=>{const g=MACHI.geo(), r=document.getElementById('board').getBoundingClientRect(), W=MACHI.cur().S.W;
            const x=r.left+(c%W)*g.s, y=r.top+g.oy+Math.floor(c/W)*g.s; return {left:x,top:y,right:x+g.s,bottom:y+g.s}}""", c)
        over = lambda a, c: a is not None and c is not None and not (a["right"] <= c["left"] + 0.5 or c["right"] <= a["left"] + 0.5 or a["bottom"] <= c["top"] + 0.5 or c["bottom"] <= a["top"] + 0.5)
        lab = lambda pg: pg.evaluate("(document.querySelector('.bctl .blab b')||{}).textContent")
        PA = [0, 1, 2, 3, 4, 5, 11, 17, 16, 15]   # 4面 W=6：ベンチ(4,0)=4 を 通って ゴール(3,2)=15・9拍
        ctx, pg = page(b, base)
        cdp = ctx.new_cdp_session(pg)
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(120)
        ok(cur(pg, "c.mode") == "stage" and pg.text_content("#learn-tip") == "NEW ベンチ：＋で その場で まてる", "4面の NEW：＋で その場で まてる")
        mouse_draw(pg, [0, 1, 2, 3]); pg.wait_for_timeout(50)
        ok(pg.locator(".bctl").count() == 0, "札は 道が ベンチを 通る ときだけ（まだ 通らない → なし）")
        mouse_draw(pg, PA[3:]); pg.wait_for_timeout(50)
        ok(pg.locator(".bctl").count() == 1 and "まつ" in pg.text_content(".bctl") and lab(pg) == "0", "ベンチを 通ると 札「まつ 0拍」が 出る", pg.text_content(".bctl") if pg.locator(".bctl").count() else None)
        sz = [rect(pg, s_) for s_ in (".bctl .bminus", ".bctl .blab", ".bctl .bplus")]
        ok(all(r["width"] >= 44 and r["height"] >= 44 for r in sz), "−・まつ・＋ は 44px 以上", [(r["width"], r["height"]) for r in sz])
        ok(cur(pg, "c.arr[0]") == 9, "ベンチを 通る 道：9拍")
        mk0 = pg.evaluate("document.querySelector('#abar-track .mk[data-a=\"0\"]').style.left")
        pg.click(".bctl .bplus"); pg.wait_for_timeout(60)
        mk1 = pg.evaluate("document.querySelector('#abar-track .mk[data-a=\"0\"]').style.left")
        tip = pg.evaluate("()=>{const t=document.getElementById('beat-tip'); return t.hidden?null:t.textContent}")
        ok(cur(pg, "c.paths[0].waits[4]") == 1 and cur(pg, "c.arr[0]") == 10 and lab(pg) == "1", "＋：まつ 1拍・着く拍が 10 に")
        ok(mk0 != mk1, "＋で 到着バーの 印が すぐ うごく", (mk0, mk1))
        ok(tip is not None and "拍" in tip, "＋の あと「あと◯拍／◯拍で とうちゃく」を 出す", tip)
        pg.wait_for_timeout(120); shot(pg, "bench_badge.png")
        pg.click(".bctl .bminus"); pg.wait_for_timeout(40)
        ok(not cur(pg, "c.paths[0].waits[4]") and cur(pg, "c.arr[0]") == 9 and pg.is_disabled(".bctl .bminus"), "−：0 に もどる（0 で − は おせない）")
        for _ in range(3): pg.click(".bctl .bplus"); pg.wait_for_timeout(30)
        ok(cur(pg, "c.paths[0].waits[4]") == 3 and pg.is_disabled(".bctl .bplus") and cur(pg, "c.arr[0]") == 12, "＋は 3拍まで（3 で ＋は おせない）")
        pg.click(".bctl .blab"); pg.wait_for_timeout(40)
        ok(not cur(pg, "c.paths[0].waits[4]"), "札を タップ：＋1（3 の 次は 0）")
        pg.click(".bctl .blab"); pg.wait_for_timeout(40)
        ok(cur(pg, "c.paths[0].waits[4]") == 1, "札を タップ：0 → 1")
        p4 = pt(pg, 4)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": p4["x"], "y": p4["y"]}]}); pg.wait_for_timeout(60)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); pg.wait_for_timeout(60)
        ok(cur(pg, "c.paths[0].waits[4]") == 2, "ベンチを 指で タップ：＋1")
        touch_hold(pg, 4, cdp)
        ok(cur(pg, "c.paths[0].waits[4]") == 3, "ベンチを 長押し：＋1")
        pg.mouse.click(p4["x"], p4["y"]); pg.wait_for_timeout(40)
        ok(not cur(pg, "c.paths[0].waits[4]"), "ベンチを クリック：＋1（3 の 次は 0）")
        # 札は ベンチ・キュッポ・盤の 外に はみ出さない
        bc, wrap = rect(pg, ".bctl"), rect(pg, "#board-wrap")
        starts = cur(pg, "c.S.agents.map(a=>a.start)")
        ok(not over(bc, cellrect(pg, 4)) and not any(over(bc, cellrect(pg, s_)) for s_ in starts) and bc["left"] >= wrap["left"] and bc["right"] <= wrap["right"] and bc["top"] >= wrap["top"], "札は ベンチ・キュッポに 重ならない（はしでは 向きを かえる）", (bc, wrap))
        # 試し走り：ベンチで すわる・のこりの 拍
        pg.keyboard.press("r")
        sol = solution(pg)
        draw_solution(pg, sol)
        wt = cur(pg, "c.tls.map(t=>t.wait)")
        pg.evaluate("MACHI.setBeat(0.45)")
        pg.click("#btn-run")
        sat = None
        for _ in range(60):
            pg.wait_for_timeout(50)
            si = cur(pg, "c.sitInfo||[]")
            if si: sat = si[0]; break
        ok(cur(pg, "c.phase") == "run" and pg.locator(".bctl").count() == 0, "走って いる 間は 札を かくす")
        ok(sat is not None and sat["c"] == 4 and 1 <= sat["left"] <= 3, "走る：ベンチで すわって まつ（のこりの 拍）", (wt, sat))
        if sat: shot(pg, "bench_run_sit.png")
        lefts = set()
        for _ in range(40):
            pg.wait_for_timeout(40)
            si = cur(pg, "c.sitInfo||[]")
            if si: lefts.add(si[0]["left"])
            elif lefts: break
        ok(len(lefts) >= 1 and (max(wt) < 2 or len(lefts) >= 2), "のこりの 拍が へっていく", (wt, sorted(lefts)))
        ok(wait_clear(pg, 12000), "ベンチで まって クリア")
        ctx.close()
        # 動きを へらす：すわる・のこりの 拍は 出る（Zz は 止まった 絵）
        ctx, pg = page(b, base, reduced=True)
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(100)
        draw_solution(pg, solution(pg)); pg.evaluate("MACHI.setBeat(0.45)"); pg.click("#btn-run")
        got = None
        for _ in range(80):
            pg.wait_for_timeout(40); si = cur(pg, "c.sitInfo||[]")
            if si: got = si[0]; break
        ok(got is not None and pg.evaluate("MACHI.reduced()"), "動きを へらす：ベンチで すわる・のこりの 拍", got)
        ctx.close()

        # はじめての ベンチ（4面）：れんしゅうが 1回だけ
        base_st = {"v": 1, "stages": {"s01": {"stars": 3, "best": 6, "wait0": True, "short": True}}, "daily": {}, "set": {"sound": True, "bgm": True, "motion": "auto", "bgmVol": 30}, "tut": "done"}
        step = lambda pg: pg.evaluate("(MACHI.cur()&&MACHI.cur().tut)? MACHI.cur().tut.kind+':'+MACHI.cur().tut.step : null")
        ctx, pg = page(b, base, storage=base_st)
        pg.evaluate("MACHI.setBeat(0.3)")
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(250)
        ok(step(pg) == "bench:g" and "ベンチで まてる！ ＋で 1拍 まつ" in pg.text_content("#coach"), "4面の 前に ベンチの れんしゅう（＋で 1拍 まつ）")
        ok(pg.is_visible("#tut-hand") and pg.locator(".bctl").count() == 1 and pg.is_visible("#btn-tut-skip"), "指が ＋を さす・スキップ できる")
        hr, pr = rect(pg, "#tut-hand"), rect(pg, ".bctl .bplus")
        ok(abs((hr["left"] + 15) - (pr["left"] + pr["width"] / 2)) < 6 and hr["top"] >= pr["top"] - 2 and hr["top"] <= pr["bottom"] + 12, "指は ＋の 上", (hr, pr))
        arr0 = cur(pg, "c.arr.join(',')")
        shot(pg, "bench_intro_1.png")
        pg.click(".bctl .bplus"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.arr.join(',')") == "6,6" and arr0 == "5,6", "＋で 1拍 まつ → 印が そろう", (arr0, cur(pg, "c.arr.join(',')")))
        ok(pg.evaluate("document.getElementById('abar').classList.contains('glow')"), "到着バーが 光る")
        pg.wait_for_timeout(800)
        ok(step(pg) == "bench:h" and pg.is_visible("#btn-run") and pg.is_disabled(".bctl .bplus"), "そろったら ▶ スタートへ（札は もう さわれない）")
        shot(pg, "bench_intro_2.png")
        pg.click("#btn-run")
        sat = None
        for _ in range(80):
            pg.wait_for_timeout(40); si = cur(pg, "c.sitInfo||[]")
            if si: sat = si[0]; break
        ok(sat is not None and sat["a"] == 0 and sat["c"] == 1, "れんしゅう：ベンチに すわって まつ", sat)
        pg.wait_for_function("MACHI.cur() && MACHI.cur().tut && MACHI.cur().tut.step==='i'", timeout=8000)
        ok(pg.evaluate("JSON.parse(localStorage.getItem('machiawase.v1')).tutB") == "done", "おわったことを machiawase.v1（tutB）に 保存")
        shot(pg, "bench_intro_3.png")
        ok("あそぶ" in pg.text_content("#btn-tut-next") and pg.is_hidden("#btn-tut-skip"), "おわり：あそぶ！")
        pg.click("#btn-tut-next"); pg.wait_for_timeout(150)
        ok(cur(pg, "c.mode") == "stage" and cur(pg, "c.idx") == 3 and pg.is_hidden("#coach"), "れんしゅうの あと 4面へ")
        pg.click("#btn-quit"); pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.mode") == "stage", "2回めからは 出ない")
        sv = pg.evaluate("JSON.parse(localStorage.getItem('machiawase.v1'))")
        ok(sv["stages"]["s01"]["stars"] == 3 and sv["set"]["bgmVol"] == 30 and sv["tut"] == "done" and sv["v"] == 1, "前の 記録は こわれない", sv)
        # あそびかた・設定から もう一度
        pg.click("#btn-quit"); pg.click("#btn-st-back"); pg.click("#btn-settings"); pg.click("#set-bench"); pg.wait_for_timeout(150)
        ok(step(pg) == "bench:g", "設定から ベンチの れんしゅう")
        pg.click("#btn-tut-skip"); pg.wait_for_timeout(100)
        ok(pg.evaluate("MACHI.screen()") == "settings" and pg.evaluate("MACHI.store().tutB") == "done", "スキップ → 設定（done は のこる）")
        pg.click("#btn-se-back"); pg.click("#btn-howto"); pg.wait_for_timeout(150)
        mouse_draw(pg, [0, 1, 2, 3, 7, 11]); pg.wait_for_timeout(400); pg.click("#btn-tut-next"); pg.click("#btn-tut-next"); pg.wait_for_timeout(100)
        mouse_draw(pg, [8, 12, 13, 14, 15, 11]); pg.wait_for_timeout(700); pg.click("#btn-run")
        pg.wait_for_function("MACHI.cur() && MACHI.cur().tut && MACHI.cur().tut.step==='f'", timeout=8000)
        ok("ベンチ" in pg.text_content("#btn-tut-next") and pg.is_visible("#btn-tut-skip") and "おわる" in pg.text_content("#btn-tut-skip"), "あそびかたの 最後に「つぎ：ベンチ」")
        pg.click("#btn-tut-next"); pg.wait_for_timeout(150)
        ok(step(pg) == "bench:g", "あそびかた → ベンチの れんしゅう")
        pg.click("#btn-quit"); pg.wait_for_timeout(100)
        ok(pg.evaluate("MACHI.screen()") == "title" and pg.text_content("#btn-tut-skip") == "スキップ", "もどる → タイトル")
        ctx.close()
        # スキップ → 4面（記録は skip・もう 出ない）／クリアずみの 人には 出ない
        ctx, pg = page(b, base, storage=base_st)
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(150)
        pg.click("#btn-tut-skip"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.mode") == "stage" and cur(pg, "c.idx") == 3 and pg.evaluate("MACHI.store().tutB") == "skip", "スキップ → 4面（記録は skip）")
        pg.click("#btn-quit"); pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.mode") == "stage", "スキップの あとは 出ない")
        ctx.close()
        st2 = dict(base_st); st2["stages"] = {"s04": {"stars": 2, "best": 8, "wait0": False, "short": False}}
        ctx, pg = page(b, base, storage=st2)
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(100)
        ok(cur(pg, "c.mode") == "stage", "4面を クリアずみなら 出ない")
        ctx.close()
        # 動きを へらす：指は 止まった 絵
        ctx, pg = page(b, base, storage=base_st, reduced=True)
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(200)
        h1 = pg.evaluate("document.getElementById('tut-hand').style.transform"); pg.wait_for_timeout(450)
        h2 = pg.evaluate("document.getElementById('tut-hand').style.transform")
        ok(pg.is_visible("#tut-hand") and h1 == h2 and h1 != "", "動きを へらす：＋を さす 指は 止まった まま", (h1, h2))
        ctx.close()
        # 360×740：れんしゅうと 4面で 札・盤・ボタンが 重ならない
        ctx, pg = page(b, base, w=360, h=740, storage=base_st)
        bad = []
        pg.evaluate("MACHI.startStage(3)"); pg.wait_for_timeout(200)
        def chk(tag):
            r = {k: rect(pg, s_) for k, s_ in (("board", "#board"), ("coach", "#coach:not([hidden])"), ("bar", "#abar"), ("pbar", ".p-bar"), ("bctl", ".bctl"), ("hud", ".hud"), ("lead", "#p-lead"))}
            W, H = pg.evaluate("[innerWidth, innerHeight]")
            bct = r["bctl"]
            if bct is None or over(bct, r["bar"]) or over(bct, r["pbar"]) or over(bct, r["coach"]) or over(bct, r["hud"]) or bct["left"] < 0 or bct["right"] > W or bct["bottom"] > H: bad.append((tag, r))
            if over(r["board"], r["coach"]) or over(r["board"], r["pbar"]) or over(r["board"], r["bar"]): bad.append((tag, "board", r))
            starts = cur(pg, "c.S.agents.map(a=>a.start)")
            bcells = cur(pg, "c.S.bench.map((x,i)=>x?i:-1).filter(i=>i>=0)")
            if any(over(bct, cellrect(pg, c_)) for c_ in starts + bcells): bad.append((tag, "cell"))
        chk("intro")
        shot(pg, "bench_layout_360_intro.png")
        pg.click("#btn-tut-skip"); pg.wait_for_timeout(100)
        mouse_draw(pg, PA); pg.wait_for_timeout(60)
        pg.click(".bctl .bplus"); pg.wait_for_timeout(60)
        chk("stage4")
        shot(pg, "bench_layout_360.png")
        # 8面・10面・今日の1問（ベンチの ある 庭）も 答えを 描いて 札を たしかめる
        for i in (7, 9):
            pg.evaluate("i=>MACHI.startStage(i)", i); pg.wait_for_timeout(100)
            sol = solution(pg)
            for p_ in sol: mouse_draw(pg, p_["path"])
            if pg.locator(".bctl").count(): chk("stage%d" % (i + 1))
        ok(not bad, "360×740：札が 盤の 外・ボタン・到着バー・キュッポ・ベンチに 重ならない", bad[:2])
        ctx.close()

    # ---------- はじめての しくみの 1行 ----------
    if want("learn"):
        ctx, pg = page(b, base)
        got = {}
        for i in (2, 3, 5, 6, 8):
            pg.evaluate("i=>MACHI.startStage(i)", i); pg.wait_for_timeout(80)
            got[i + 1] = pg.is_visible("#learn-tip") and pg.text_content("#learn-tip")
        ok(all(got.values()), "3・4・6・7・9面：はじめての しくみを 1行で", got)
        pg.evaluate("MACHI.startStage(0)"); pg.wait_for_timeout(80)
        ok(pg.is_hidden("#learn-tip"), "しくみの ない 面は 出ない")
        pg.evaluate("MACHI.startStage(5)"); pg.wait_for_timeout(80)
        shot(pg, "learn_hint_stage6.png")
        p0 = pt(pg, 0); pg.mouse.click(p0["x"], p0["y"])
        ok(pg.is_hidden("#learn-tip"), "盤に さわると 消える")
        ctx.close()

    # ---------- 360×740：盤と ボタンが 重ならない ----------
    if want("layout"):
        ctx, pg = page(b, base, w=360, h=740, iso="2027-01-03T09:00:00+09:00")
        bad = []
        for i in list(range(10)) + ["daily"]:
            if i == "daily": pg.evaluate("MACHI.startDaily()")
            else: pg.evaluate("i=>MACHI.startStage(i)", i)
            pg.wait_for_timeout(120)
            r = pg.evaluate("""()=>{const R=id=>document.getElementById(id).getBoundingClientRect();
              return {board:R('board'), run:R('btn-run'), reset:R('btn-reset2'), bar:R('abar'), lead:R('p-lead'), quit:R('btn-quit'), W:innerWidth, H:innerHeight, s:MACHI.geo().s}}""")
            b_ = r["board"]
            over = lambda a, c: not (a["right"] <= c["left"] or c["right"] <= a["left"] or a["bottom"] <= c["top"] or c["bottom"] <= a["top"])
            if over(b_, r["run"]) or over(b_, r["reset"]) or over(b_, r["bar"]) or over(b_, r["lead"]) or b_["left"] < 0 or b_["right"] > r["W"] or r["run"]["bottom"] > r["H"] or r["s"] < 36:
                bad.append((i, r["s"]))
        ok(not bad, "360×740：盤・ボタン・到着バーが 重ならない（ます 36px 以上）", bad)
        shot(pg, "layout_360_daily.png")
        ctx.close()


def main():
    srv, base = start_server()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            run_tests(b, base)
            b.close()
    finally:
        srv.shutdown()
    errs = [e for e in page_errors if "favicon" not in e]
    ok(not errs, "ページの エラーなし", errs[:5])
    n = sum(1 for _, c in results if c)
    print("%d / %d OK" % (n, len(results)))
    sys.exit(0 if n == len(results) else 1)


if __name__ == "__main__":
    main()

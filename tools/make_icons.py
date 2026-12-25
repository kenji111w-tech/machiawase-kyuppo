#!/usr/bin/env python3
"""アイコンを 作る：python3 tools/make_icons.py （tools/icon.html を Playwright で 描いて icons/ に）"""
import os, pathlib
from playwright.sync_api import sync_playwright
REPO = pathlib.Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 512, "height": 512})
    pg.goto((REPO / "tools" / "icon.html").as_uri()); pg.wait_for_timeout(300)
    for n in (512, 192, 180):
        url = pg.evaluate("n=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(document.getElementById('c'),0,0,n,n);return c.toDataURL('image/png')}", n)
        import base64
        (REPO / "icons" / ("icon-%d.png" % n)).write_bytes(base64.b64decode(url.split(",")[1]))
    b.close()
print("ok")

# 公開の 手順（ディレクター向け）

1. GitHub に 空の リポジトリ `kenji111w-tech/machiawase-kyuppo`（public）を 作る（README なし）。
2. 手元で：
   ```
   cd /home/claude/machiawase-kyuppo
   git remote add origin https://github.com/kenji111w-tech/machiawase-kyuppo.git
   git push -u origin main
   ```
3. Settings → Pages → Source「Deploy from a branch」・Branch `main` / `(root)` → Save。
   数分で https://kenji111w-tech.github.io/machiawase-kyuppo/ に 出る。
4. ポータル（`kenji111w-tech.github.io`）側：
   - `kit/kyuppo-brand.js` の `KEYS`（KYUPPO_KEYS）の 最後に 1行 足す（これが ないと 帯の「記録」KW1 で この ゲームの 記録が 出し入れ できない）：
     ```js
     { id: 'machiawase-kyuppo', name: 'まちあわせキュッポ', prefix: ['machiawase.'] }
     ```
   - `catalog.json` に 1件（画像 `img/games/machiawase-kyuppo.webp` は shots/clear_photo.png などから 作る）：
     ```json
     {
       "id": "machiawase-kyuppo",
       "name": "まちあわせキュッポ",
       "genres": ["パズル"],
       "label": "時間を そろえる 道描きパズル",
       "desc": "キュッポたちの 道を 指で 描いて、みんな 同じ拍に ゴールへ。のんびりさん・ベンチ・ぬかるみ・細い橋・すべり台で 時間を 合わせ、ぶつからないように。手作り10ステージと 毎日かわる 今日の1問。そろったら 記念写真を アルバムに。",
       "howto": "キュッポから なぞって 道を 描く → 到着バーで 着く拍を そろえる → ▶ スタート",
       "url": "https://kenji111w-tech.github.io/machiawase-kyuppo/",
       "image": "img/games/machiawase-kyuppo.webp"
     }
     ```
5. 公開後は `js/daily.js` の 生成を 変えない（`tests/daily_golden.json` が 守る）。

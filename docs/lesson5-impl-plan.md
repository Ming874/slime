# 第 5 堂「空島、弓與風暴王、夢想博物館」多 agent 實作計畫書

> 對象：實作第 5 堂的各個 agent 與主控。讀完這份就能開工，不必再回頭讀全部草稿；數字與玩法細節仍以各段草稿為準（每節都標了出處）。
> 基準：worktree `/Users/ming/GitHub/slime-sky`（分支 `lesson5-sky`，HEAD 6d768ed）。本文所有 `game.js:行號` 都在這個 worktree 用 grep 重新核對過（2026-11-30）。
> 草稿：`$SP/drafts/{map,move,slimes,boss,boss-p1,boss-p2,quest,tech}.md`；調查：`$SP/facts/{tech,world,move,econ,prog,critique}.md`。`$SP`＝`/private/tmp/claude-501/-Users-ming-GitHub-slime/607eff5b-f8d9-4c90-b8b6-68bd7ef346dc/scratchpad`。`drafts/ui.md` 還沒有；介面規格以本文第 1.3、2.16 節與各段草稿裡的介面描述為準。

---

## 0. 先讀這裡

### 0.1 共同規則（所有 agent）
1. **只改** `/Users/ming/GitHub/slime-sky`；不要動 `/Users/ming/GitHub/slime`（main，別的流程在讀行號）。**不要 git commit**（主控統一提交）。
2. **每個檔案只有一個負責的 agent**（第 1 節的表）。要改別人的檔案：寫成需求交給主控轉給負責人，不要自己動手。
3. **game.js 只在 M0（基礎建設）改。** M0 之後的功能 agent 一律只透過 sky.js 的 API；真的缺掛勾時走 5.4 的「追加掛勾流程」。
4. 全域名稱一律 `ISLE`／`ISLE_*`／`isle*` 開頭；著色器的 `customProgramCacheKey` 一律 `'isle…'` 開頭。`SKY`、`skyH`、`skyEnv`、`cloud`、`glide*`、`balloons` 已被占用（facts/tech §0-3）。
5. 程式碼註解用台灣繁體中文，風格照 caves.js／story.js：**檔頭一段長註解**說明這個檔案的設計、圖層、效能、和 game.js／sky.js 的掛勾；**每個常數都有中文註解**（單位、理由、出處的段號）。
6. 代入感（使用者固定偏好）：不在畫面中央跳 2D 卡片；轉場不硬切（換場一律用 3D 雲殼，D3）；牌子上的字不能被擋或裁切（一律 `textSprite`，不要用會擠扁的 `artText`）；介面從世界裡的東西出來（拿起來、走過去、對著它按 E）；筆記本類介面用手寫字型 `"Slime Hand"`。不懲罰（不扣錢、不扣東西、失敗就被雲接住重來）。
7. 手機 LOW 要跑得動：每個模組都要守第 2.18 節的配額，**LOW 的驗收和桌機一樣重要**。
8. 「30 秒一個地點」：島上的路線上，相鄰兩個值得停下來的地方步行 ≤ 30 秒（map.md 2.11 已驗算，實作不要把 ★ 點做空）。
9. 測試照 `$SP/tools/README-agents.md`：共用測試伺服器 `http://localhost:8812/`、自己開無頭 Brave（埠號見 4.0）、`nice`、整台 CPU > 80% 就減組、**用完關掉**；不要跑 `next build`、不要開第二個 next dev。
10. UI agent（A8）改 TSX 前，先照 `AGENTS.md` 讀 `node_modules/next/dist/docs/` 裡相關的指南（這版 Next.js 有破壞性改動）。

### 0.2 主筆裁定（照抄，不得違反）
- **D1** 存檔根一律 `S.sky`；全域名稱用 `ISLE`／`isle` 開頭。
- **D2** 多人訊息：`isle` 可轉發、經 `isleClean` 清洗；`isleH` 只給房主。
- **D3** 穿雲換場用 **3D 雲殼**（世界裡的物件，不用 `#introFade` 2D 遮罩）；換場條件「雲殼不透明度 ≥ 0.98 連續 ≥ 2 格」。
- **D4** 空島效能總預算：一般 ≤ 120 次繪製、LOW ≤ 70 次（地面世界在空島模式整個不畫，換成俯瞰貼圖平面）；空島史萊姆全場 ≤ 8 隻（LOW 5）、身體 32×22（LOW 24×16）、不投影；風暴戰 ≤ 12（LOW ≤ 10）次。
- **D5** `GOAL.species = SPECIES.length`（含空島種）。
- **D6** 弓是第 6 步必要條件但門檻低（雲港也買得到、手機大輔助瞄準、陪伴模式、朋友打贏也算）。
- **D8** 雲港有「氣球師傅」NPC（兼雲朵商店店長，用既有 `npcMesh` 站立版）。

### 0.3 架構師裁定（草稿之間的矛盾，在這裡定案）
| # | 矛盾 | 定案 | 理由 |
|---|---|---|---|
| A1 | 存檔根：quest.md 用 `S.isle`、tech 用 `S.sky` | `S.sky`；quest.md 的 `S.isle.*` 全部改成 `S.sky.*`，slimes.md 的 `S.isle.sl` 改成 `S.sky.sl` | D1 |
| A2 | 空島種的 `zone`：slimes.md 用 `'sky'` | **`zone: 'forest'`、`w: 0`、另加 `sky: '島代號'`**（照洞穴種）；`unlockedSpecies`、週末市集、自家工廠一律用 `!s.sky` 排除 | 任務指定照洞穴種；`'forest'` 永遠在 `S.zones` 裡、`ZONES.find` 不會當機（game.js:8919 的崩潰點自然消失）；`moonKey` 對 `'forest'` 回 −1，空島捏捏不會點亮石柱 |
| A3 | 空島種 id：tech 用 `cloudy`、slimes 用 `cloud` | `cloud`、`rainbow`、`chime`（slimes.md 表 5-1），一律接在 SPECIES 最後 | 多人 `sl` 用 `SPECIES.indexOf` 傳種類（game.js:6925），插中間會錯位 |
| A4 | 「全場 ≤ 8 隻」的意思 | **同一時間畫出來（`s.m.visible`）的空島史萊姆 ≤ 8／LOW 5**；物件可以先生好（每座島的上限照 slimes.md 表 5-3），看不到的不跑 AI、不繪製 | D4；slimes.md 原本寫「最多 16 隻」改成 8 |
| A5 | 雲朵傘價格：move.md ¥600、slimes.md（經濟）¥300＋先借 | **¥300，錢不夠店長先借**（`S.sky.shop.owe`） | 經濟屬於 slimes.md；不懲罰。數字放在 `ISLE_OWN.umb.cost`，主筆要改只改一處 |
| A6 | 弓 | 雲杉獵弓 ¥1,500，大城市武器店與雲港雲朵商店同價；`S.sky.st ≥ 1` 才能結帳（武器店先看得到、鐵伯說 later） | boss-p1.md 5.2；D6 |
| A7 | 「沒有弓的放晴方法」（quest.md 6.3.6） | **沒有**。第 6 步一定要打贏風暴王（D6）；在台上的人只要有朋友打贏也算（每人各自存） | D6 |
| A8 | 雲殼放 sky-ride | **雲殼與換場狀態機放 sky.js 核心**；熱氣球、傘、開場、傳送都只是「請求不透明度」的人 | 至少 5 個地方要用同一個雲殼（熱氣球、撐傘穿雲海、開發者傳送、減少動態的跳過、開機在島上）；換場只能有一套 |
| A9 | 分段載入的工作佇列 | 佇列（`isleJob`）放核心；上升時間表與閘門放 sky-ride；精細度（L2 開關）放 sky-world | 佇列是通用設施；時間表跟著熱氣球 |
| A10 | 雲橋②的材料與 `br` 格式 | 雲橋② = 雲朵 6 份＋風鈴 6 份（12 段）；`S.sky.br = [b1 0～10, b2雲朵 0～6, b2風鈴 0～6]` | quest.md 6.2、6.12（任務線段負責這個機制） |
| A11 | 多人訊息三份草稿名字不同 | 統一成第 2.15 節的表（`brick`、`rack`、`note`、`bell`、`breset`、`sign`、`cut`、`arw`、`boss`、`bev`；`isleH`：`hit`、`ouch`） | D2 |
| A12 | 手帳上限 | 40 → **64**（`PAPER_MAX`），game.js 四處一起改 | 現有的紙已 39～40 張（prog §3.3） |
| A13 | 空島解鎖條件 | `S.own.coat && S.cave.seen.ice`（quest.md 6.0 預設），由 sky-quest 判斷並寫 `S.sky.ul` | — |
| A14 | 「今天」的日子 | 執行期一律 `localDay()`（game.js:599）；**sanitize 裡不准呼叫** | 暫時死區 |
| A15 | 博物館展台 | `S.sky.mus`（9 格：0～7 台座、8 月光台）；tech 的 `ex` 廢除 | quest.md 負責博物館 |
| A16 | 風暴戰繪製配額（boss.md 寫 18／17） | **≤ 12／LOW ≤ 10，含弓、箭、泡泡**；雷雲結的身體用低面數史萊姆身體（`slimeMesh(sp, true)`） | D4；合併方式見 2.18 |
| A17 | 島的座標表放哪 | 新檔 **`public/game/sky-map.js`**（純資料 `ISLE_MAP`）：M0 由 A0 從 map.md 抄第一版，之後所有權移交 A1（世界） | 「每個檔案一個負責人」；座標表會被 A1 依實測微調 |
| A18 | 熱氣球的 `RIDE.safe` | 穿雲前＝站台南側 (16.0, 21.5, 0.55)、穿雲後＝雲港碼頭頭 (17.0, 31.5, 120.4) | move.md 3.10（熱氣球是移動段的機制） |
| A19 | `ISLE_LIVE`（一般玩家看不看得到） | 核心常數，M3 整合驗收通過前一律 `false`：熱氣球站不開張、Codex 照舊；開發者工具不受影響 | tech 8.13 |
| A20 | 地面流星彩蛋 | 人在空島時地面的 `starStep` 不觸發；空島的流星許願由 sky-quest 自己做 | 只看 xz 的彩蛋會在島上誤觸發 |

### 0.4 名詞
- **空島模式**：`ISLE.on === true`。鏡頭 mask 112，地面整個不畫。
- **上升帶**：還在地面模式、但鏡頭已經高到要畫真的島（熱氣球、開場、撐傘），鏡頭 mask 17。由模組逐格請求（`isleBand`）。
- **雲殼**：核心擁有的 3D 物件（`IcosahedronGeometry(5, 2)`、BackSide、跟著鏡頭），不透明度＝這一格所有請求的最大值。
- **L0／L1／L2**：剪影（地面看）／基底（大東西、永遠一致）／細節（腳下＋最近一座）。tech 8.5。
- **安全落點**：map.md 2.8 的表，`ISLE_MAP.isles[id].safe`。

---

## 1. 檔案切分與所有權

### 1.1 Agent 一覽
| 代號 | 名稱 | 負責 | 主要依據 |
|---|---|---|---|
| **A0** | 基礎 | sky.js 核心、**所有** game.js／caves.js／map.js／story.js 掛勾、載入、CI、測試骨架、開發者工具、測試平台 | facts/tech §9～12、drafts/tech |
| **A1** | 世界 | 島的幾何、小高度圖與表面、雲橋、瀑布、霧與彩虹、雲海、遠雲、剪影、L0/L1/L2 與精細度、牌子、★小地點、島上碰撞 | drafts/map、tech 8.5～8.7 |
| **A2** | 熱氣球 | 熱氣球站（帆布、開張演出、光柱、降落花圈）、熱氣球、上升／下降演出、上升時間表與閘門、俯瞰貼圖（拍照＋LOW 畫布＋低模地形平面）、開場 `'sky'` 路線、島上「回到中央平地」 | drafts/move 3.x、tech 8.4、8.6、8.8 |
| **A3** | 移動 | 上升氣流（物理＋光柱＋光點）、雲朵傘（物理＋第一人稱傘＋手機操作）、掉落被雲接住、雲海以下的邊界風、從島邊滑翔回地面、穿過舊雲 | drafts/move 4.x |
| **A4** | 史萊姆 | 3 種空島史萊姆（雲朵、彩虹、風鈴）＋月光之巔的月光史萊姆個體、捏法、雲圈、七色瓶、風鈴謎題、每日上限、虹片與零件、加工個性 | drafts/slimes |
| **A5** | 弓 | 弓（拿出、拉弓、放箭、輔助瞄準）、箭池、靶場與練習弓、店裡的弓模型、手機弓鍵 | drafts/boss-p1 5.2～5.5（＋boss.md 5.3、5.4） |
| **A6** | 風暴王 | 風暴台上的風暴王、風暴鈴、三階段、核心外露、泡泡、被接住、陪伴模式、放晴演出、多人同步 | drafts/boss-p2、boss.md 5.13～5.20 |
| **A7** | 任務 | 主線 8 步、交材料（雲朵磚模、材料架）、目標列與引導、博物館工程與建築長出來、氣球師傅（雲朵商店）、手帳的紙、夜晚（月亮、雲海月光、流星許願）、月光祭／開館典禮、開館後玩法、多人社交（一起交、留言簿、剪綵） | drafts/quest |
| **A8** | 介面 | React 介面：筆記本空島頁、任務板、展台、留言簿、圖鑑空島組與博物館工程、手帳裝備／新紙、操作說明、裝飾虹片存量、網購篩選、`app/sky.css` | 各段草稿的介面描述、本文 2.16 |

### 1.2 檔案所有權表
| 檔案 | 負責人 | 內容 | 預估行數 |
|---|---|---|---|
| `public/game/sky.js`（新） | A0 | `ISLE` 命名空間、登記 API（模組、資料、島、物件）、空島模式進出與圖層、雲殼與換場、天色與霧、地面隱藏、玩家物理掛勾分派、史萊姆／輸入／熱氣球掛勾分派、存檔 `isleFresh`／`isleSan`、多人 `isleClean`／`isleHost`／`isleNet`／`isleSend`、目標 `isleObjective`／`isleRoute` 分派、工作佇列、開發者工具 `isleDev`／`ISLE.dev`、測試平台、效能統計、空島頁的走過格子 | ≤ 1,400 |
| `public/game/sky-map.js`（新） | A0 建第一版 → **M0 後移交 A1** | 純資料 `ISLE_MAP`（附錄 A） | ≤ 250 |
| `public/game/sky-world.js`（新） | A1（A0 只建空殼） | 2.6、2.7 的島與物件 | ≤ 1,800 |
| `public/game/sky-ride.js`（新） | A2（A0 只建空殼） | 熱氣球全部、俯瞰貼圖、開場路線 | ≤ 1,200 |
| `public/game/sky-move.js`（新） | A3（A0 只建空殼） | 氣流、傘、接住、邊界風、滑回地面 | ≤ 1,000 |
| `public/game/sky-slimes.js`（新） | A4（A0 只建空殼） | 空島史萊姆與經濟 | ≤ 1,400 |
| `public/game/sky-bow.js`（新） | A5（A0 只建空殼） | 弓、箭、靶場 | ≤ 900 |
| `public/game/sky-boss.js`（新） | A6（A0 只建空殼） | 風暴王 | ≤ 1,400 |
| `public/game/sky-quest.js`（新） | A7（A0 只建空殼） | 任務線、博物館、氣球師傅、夜晚、典禮、社交 | ≤ 1,800 |
| `public/game/game.js` | A0 | 第 3 節全部掛勾 | +約 140 行 |
| `public/game/caves.js` | A0 | C1～C4 | +5 行 |
| `public/game/map.js` | A0 | M1 | +1 行 |
| `public/game/story.js` | A0 | S1、S2（光點、檔頭第三幕說明） | +3 行 |
| `app/page.tsx` | A0 | scripts 陣列、`import './sky.css'` | +2 行 |
| `app/sky.css`（新） | A0 建空殼（只有檔頭）→ **移交 A8** | 空島所有新 DOM 的樣式（2.16 的 class 合約） | — |
| `.github/workflows/ci.yml` | A0 | 語法檢查全部 game 檔、`node --test scripts/sky-*.test.mjs` | +2 行 |
| `package.json` | A0 | `"test:sky": "node --test scripts/"`（只加這一行） | +1 行 |
| `scripts/sky-vm.mjs`（新） | A0 | 在 `node:vm` 裡載入全部 sky 檔的共用載入器（假 THREE、假 regionBuild…） | ≤ 120 |
| `scripts/sky-core.test.mjs`（新） | A0 | `isleSan`、`isleClean`、登記 API 的單元測試 | ≤ 250 |
| `scripts/sky-<模組>.test.mjs`（新） | 各模組自己（`sky-world.test.mjs` 歸 A1…） | 自己的 `save.san`、`net` 綱要、純函式 | — |
| `components/stations/Pause.tsx` | A0 | 「回到中央平地」按鈕文字、開發者工具的空島區塊 | +40 行 |
| `components/stations/game.ts` | A0 | `State.sky`、`Game` 的 `isle*` 型別（照 2.14、2.16） | +40 行 |
| `components/stations/IslePages.tsx`（新） | A8 | 筆記本空島頁、任務板、展台、留言簿 | — |
| `components/stations/Codex.tsx`、`NotePages.tsx`、`NoteMap.tsx`、`Inventory.tsx`、`Paper.tsx`、`Panels.tsx`、`Decor.tsx`、`Shop.tsx`、`Museum.tsx` | A8 | 2.16 | — |
| `scripts/hand-font.py`、`public/fonts/hand.woff2` | 主控（M3） | 新字的手寫字型子集重跑（要下載字型，先問使用者） | — |

**空殼檔**（A0 在 M0 建好，之後移交）：每個 `sky-*.js` 先只有檔頭與 `isleModule('<名>', { order })`。`app/page.tsx` 用 `fs.readFileSync` 讀每個 script 算雜湊，**檔案不存在整頁會掛**，所以空殼一定要先在。

### 1.3 載入順序與時間點
`app/page.tsx` 的 scripts：
```
'vendor/three.min.js', 'vendor/peerjs.min.js', 'game/caves.js', 'game/talk.js', 'game/regions.js', 'game/region-plain.js', 'game/region-coast.js',
'game/region-volcano.js', 'game/region-snow.js', 'game/map.js', 'game/story.js',
'game/sky.js', 'game/sky-map.js', 'game/sky-world.js', 'game/sky-ride.js', 'game/sky-move.js', 'game/sky-slimes.js',
'game/sky-bow.js', 'game/sky-boss.js', 'game/sky-quest.js', 'game/game.js'
```
| 時間點 | 誰在跑 | 可以用的東西 | 不可以用 |
|---|---|---|---|
| 載入 sky*.js（最上層、IIFE 立刻執行） | 各模組的資料登記與 `isleModule` | `THREE`、`regionBuild`／`regionStep`／`regionWalk`、sky.js 的登記函式與常數、`ISLE_MAP` | `LOW`、`K`、`W`、`S`、`H`、`SP`、`SPECIES`、`RELAY`、`OWN`、`PAPERS`…（game.js 還沒跑） |
| game.js 第 40 行起（SPECIES、DECO、PACKS 字面值） | game.js 展開 `ISLE_SPECIES`、`ISLE_DECO`、`ISLE_PACKS` | 上面登記好的資料 | — |
| game.js:244 `let S = load()` → `sanitize` → `isleSan` | 各模組的 `save.san`／`save.fix` | 自己的常數、`clamp`（game.js:14）、`SP`（game.js:60）、`nmSan`（map.js:49）、`ctx` 傳進來的東西 | `OWN`、`PAPERS`、`nStr`、`RELAY`、`localDay`、`W`（**暫時死區：一碰就丟例外，玩家整份存檔被當壞檔**） |
| `initWorld` → `buildRegions` → 核心的 `regionBuild` | 核心依 `order` 呼叫各模組 `build()`，再補測試平台、讀檔落點修正 | `W`（場景、地形、`W.chunks`）、`S`、`LOW`、`K`、`H`、`G`、`addCol`、`addInter`、`textSprite`、`mergeParts`、`scatter`、`RELAY`、`SONGS`、`ZSK`、`regEgg` | **還沒有**：`P`、`W.goo`、`W.clouds`、`VM`（手）、`W.slimes` 裡的史萊姆 |
| `W.ready` 之後第一格 | 各模組 `late()` | 全部 | — |
| 每格 | 2.4 的掛勾順序表 | — | — |

---

## 2. sky.js 核心 API 合約

所有 game.js 會呼叫的 `isle*` 函式都由核心包 `try { … } catch (e) { isleErr(e) }`，出錯時回傳「不在空島」的預設值（`null`／`false`／`undefined`），同一個錯誤訊息只印一次；`isleSan` 出錯回 `isleFresh()`，**絕不把例外丟回 sanitize**。

### 2.1 常數
```js
const ISLE_LIVE = false;               // 一般玩家看不看得到空島（M3 通過才改 true；開發者工具不看這個）
const ISLE_IDS = ['P', 'R', 'W', 'B', 'S', 'M']; // 島代號：雲港、雲朵牧場、彩虹瀑布島、風鈴島、風暴台、月光之巔（seen 的位元順序，永遠不要改順序）
const ISLE_LAYER = { SKY: 4, HEAVEN: 5, BIRD: 6 }; // 第 4 層＝空島本體、5＝空島模式的天（雲海、遠雲、月亮）、6＝俯瞰地形（雲海下面那張地面）
const ISLE_MASK = { ground: 1, band: 17, sky: 112, scope: 49 }; // 鏡頭 mask：地面、上升帶（0＋4）、空島模式（4＋5＋6）、望遠鏡（0＋4＋5）
const ISLE_SHELL = { r: 5, det: 2, white: .98, need: 2 }; // 雲殼：半徑 5 m、細分 2 次（320 三角形）；不透明度 ≥ 0.98 連續 ≥ 2 格才換場（D3）
const ISLE_SKYC = { day: ['#dcecf6', '#5aa8e6'], dusk: ['#f3c9a8', '#6a5aa8'], night: ['#1b2552', '#0a1132'], dawn: ['#f6d6c4', '#7fa6d8'] }; // 空島模式的 [霧色＝天空球 bot、天頂 top]（tech 8.6）
const ISLE_FOG = { near: 170, far: 600, nearLow: 160, farLow: 420 }; // 空島模式的霧（公尺）：島與島最遠視距 153 m 不會被霧糊；遠端蓋住雲海邊緣
const ISLE_BUDGET = { calls: 120, callsLow: 70, tris: 120000, trisLow: 50000, pts: 300, ptsLow: 100, prog: 16 }; // D4（三角形、粒子、程式數是本文的次要目標）
```
`ISLE_MAP`（sky-map.js）：附錄 A。

### 2.2 執行期狀態 `ISLE`（核心宣告；標「寫」的欄位只有那個人能寫）
| 欄位 | 型別 | 寫 | 意義 |
|---|---|---|---|
| `on` | bool | 核心（`isleSwap`） | 空島模式 |
| `hideGround` | bool | 核心 | `cullChunks` 把整片山谷藏起來（H35） |
| `high` | bool | 核心（`isleMoveBegin`） | 腳離地形 > 30 m（`P.y − H(P.x, P.z) > 30`）：tryMove 跳過沒 `yr` 的柱子、計程車、regionOK、寒氣 |
| `air` | bool | A3（移動） | 撐傘回地面的途中／從空島掉到雲海以下還在飛（地面模式但物理照空島） |
| `cur` | id\|null | 核心 | 腳下這座島（站在表面上時看 `P.surf.isle`；在空中維持上一座） |
| `at` | id | 核心 | 最後站穩 ≥ 0.5 s 的島（同步寫 `S.sky.at`） |
| `safe` | {x,z,y,yaw}\|null | 核心 | 最後站穩 ≥ 0.5 s 的位置（空中存檔用） |
| `near` | id\|null | A1 | 最近的另一座 L2 島 |
| `lod` | `{P:0..2,…}` | A1 | 每座島目前的精細度（0 只有 L1、2＝L2 開著；1 保留給「建好但藏著」） |
| `shell` | `{o, white, req, mesh}` | 核心 | 雲殼：`o`＝上一格畫出去的不透明度、`white`＝連續幾格 ≥ 0.98 |
| `swapN` | int | 核心 | 換場次數（每換一次 +1；請求者用它判斷「換過了沒」） |
| `mv` | object | 核心建、模組改 | 2.9 的物理參數（每格重設） |
| `fovAdd` | number | A5（弓）／A3 | 視角加減（弓拉滿縮小、傘開著放大） |
| `busy` | bool | 由 `isleBusy()` 算 | 戰鬥中、演出中：手帳不能拿出來（H73） |
| `mod` | `{name: def}` | 核心 | 已登記的模組（`ISLE.mod.world.api…`） |
| `isles` | `{id: def}` | 核心 | 已登記的島（2.6） |
| `dev` | object | 核心 | 主控台用的開發者函式（2.17） |
| `stats` | object | 核心 | 每格 ms、換場記錄、拍照次數（2.17 的 `stats()`） |

### 2.3 每格的順序（game.js 的 `worldStep`）
| 順序 | 位置 | 核心做什麼 | 呼叫模組的哪個掛勾 |
|---|---|---|---|
| 1 | `simMove` → `playerStep` 開頭（H36） | `isleMoveBegin(dt)`：算 `ISLE.high`；`ISLE.on \|\| ISLE.air` 時重設 `ISLE.mv` | `move(mv, dt)` |
| 2 | `playerStep` 結尾（H41） | `isleMoveEnd(dt, vy0)`：落地、`cur`／`at`／`safe` | `moved(info, dt)` |
| 3 | `showStep` → `W.anim` → `regionStep`（核心的） | 統計計時、工作佇列（2.13）、每 12 格把鏡頭子物件開第 4 層、每 60 格頭像開第 4 層、保險檢查（2.8 末） | `step(dt, t)` |
| 4 | `envStep` 的 `caveEnv` 之後（H28） | `isleEnv(dt)`：換場判斷（2.8）→ 霧、天色、太陽強度、半球光 → 鏡頭 mask | `env(dt)` |
| 5 | `introStep`／`rideStep`（H44）／`cameraStep` | 熱氣球時 `rideStep` 直接交給 `isleRideStep` | A2 的 `ride.step(dt)` |
| 6 | 主鏡頭畫之前（`W.scene.onBeforeRender`，`camera === W.cam` 才做） | 雲殼移到鏡頭、定案這一格的不透明度、mask 保險 | `draw()`（跟著鏡頭的東西，例如雲海中心） |

> r158 的 `render()` 先 `scene.updateMatrixWorld()`、再呼叫 `scene.onBeforeRender(renderer, scene, camera, target)`（vendor 已確認：`isScene&&t.onBeforeRender(S,t,e,w)`）。所以在 `draw()` 裡移動的物件**要自己呼叫 `o.updateMatrixWorld()`**，不然這一格畫的還是舊位置。

### 2.4 模組登記 `isleModule(name, def)`
在自己檔案的 IIFE 裡呼叫一次（載入時）。`name` ∈ `world`、`ride`、`move`、`slimes`、`bow`、`boss`、`quest`。

| 鍵 | 簽名 | 呼叫時機 | 規則 |
|---|---|---|---|
| `order` | number | — | world 10、ride 20、move 30、slimes 40、bow 50、boss 60、quest 70；小的先跑 |
| `build` | `() => void` | regionBuild（1.3 表） | 登記島與表面（**開機就全部登記**）、建剪影與暖機材質；重的網格丟進工作佇列 |
| `late` | `() => void` | `W.ready` 後第一格 | 要 `P`、`W.goo`、`W.clouds`、`VM` 的事 |
| `step` | `(dt, t) => void` | 每格（2.3-3） | 空島模式以外也會叫：自己先 return |
| `env` | `(dt) => void` | 每格（2.3-4 的最後） | 改自己的 uniform；**不要改 `W.scene.fog`、鏡頭 mask**（核心管） |
| `draw` | `() => void` | 主鏡頭畫之前 | 只做跟著鏡頭的小事（< 0.05 ms） |
| `move` | `(mv, dt) => void` | `ISLE.on \|\| ISLE.air` 時，playerStep 開頭 | 只改 `mv` 的欄位（2.9） |
| `moved` | `(info, dt) => void` | 同上，playerStep 結尾 | `info = { landed, vy0, surf, y0 }` |
| `enter` / `exit` | `(how) => void` | `isleSwap('sky'/'ground')` 裡（雲殼全白） | `how` ∈ `'ride'`、`'umb'`、`'tp'`、`'boot'`、`'intro'`、`'safety'` |
| `save` | `{ keys: [...], fresh() => {…}, san(o, ctx) => {…}, fix?(sky, ctx) }` | `isleFresh`／`isleSan`（**game.js:244 讀檔時**） | 只回傳 `keys` 裡的欄位；只能用 1.3 表允許的東西；`fix` 只能依賴 `sky.st` 與自己的欄位 |
| `net` | `{ [k]: { f: 綱要, to?: 'all'\|'host', from?: 'host', rate?: 秒, recv?(m, pl), host?(id, m, pl) } }` | 2.15 | 一個 `k` 只能一個模組登記 |
| `dev` | `{ [cmd]: (...args) => any }` | `isleDev(cmd, …)`（已檢查 `isDev()`） | — |
| `ui` | `{ [k]: () => 純 JSON }` | `SlimeGame.isle(k)`（2.16） | — |
| `cmd` | `{ [k]: (arg) => void }` | React 的 `data-act="isle" data-k="<name>:<k>:<arg>"` | — |
| `objective` | `(early) => obj\|null` | game.js `objective()`（H70、H71） | 格式見 2.12 |
| `route` | `(o, tx, tz) => rt\|null` | `renderObjective`（H72） | 同上 |
| `topics` | `(add, who) => void` | 城市居民的話題（H26） | 只給 quest |
| `slime` | 2.10 的物件 | 史萊姆的掛勾 | **只有 slimes 能登記** |
| `input` | 2.11 的物件 | 輸入掛勾 | **只有 bow 能登記**（boss 用 `busy`） |
| `ride` | `{ step(dt), abort(), home(), introKind(), introRoute(ctx) }` | 熱氣球、開場、回家 | **只有 ride 能登記** |
| `busy` | `() => bool` | `isleBusy()`（H73） | 任何模組都可以；任一個 true 就 true |
| `api` | object | 其他模組呼叫 | 2.4.1 |

範例（sky-move.js）：
```js
(() => {
  const UP = { acc: 30, topBand: 1.5 }; // 上升氣流：往 +u 逼近的加速度（m/s²）、頂端減速帶（m）（move.md 4.1）
  isleModule('move', {
    order: 30,
    build() { /* 光柱、光點的網格；用 isleObj 掛圖層 */ },
    move(mv, dt) { const d = inDraft(); if (d) { mv.gk = .3; mv.noHold = true; /* … */ } },
    save: { keys: ['mv'], fresh: () => ({ mv: { tut: 0, glide: 0 } }), san: (o, c) => ({ mv: { tut: c.int(c.obj(o.mv).tut, 0, 255), glide: c.int(c.obj(o.mv).glide, 0, 9999) } }) },
    api: { inDraft: () => inDraft(), umbOpen: () => !!ST.umb },
  });
})();
```

#### 2.4.1 跨模組 API（呼叫方一律容忍對方還沒做好：`ISLE.mod.move?.api?.inDraft?.()`）
| 提供者 | 函式 | 回傳 | 誰用 |
|---|---|---|---|
| world | `bridgeGrow(b, n)` | 長出第 n 段的演出（b＝'b1'、'b2'） | quest |
| world | `stepRebuild()` | 依 `S.sky.st` 重建步數網格、剪影 `uStep` | quest、核心的 `isleRefresh()` |
| world | `mouth(id)` | 那座島的「入口牌坊」座標（目標列用） | quest |
| ride | `board()`／`riding()`／`dir()` | 上車／是否搭乘中／'up'\|'down'\|'' | quest、核心開發者工具 |
| ride | `shotReady()` | 俯瞰貼圖拍好了沒 | 核心 stats |
| move | `inDraft()` | 風柱代號或 null | slimes（雲朵的「湊近」）、boss |
| move | `umbOpen()` | 傘開著 | bow（傘開著不能拉弓） |
| move | `catchNow(why)` | 立刻演一次被雲接住（泡泡用完） | boss |
| slimes | `give(sp, n, why)` | 把凝膠給玩家（走每日上限的規則） | quest（信箱）、boss（獎勵） |
| bow | `holding()`／`drawK()` | 拿著弓／蓄力 0～1 | boss、slimes（拿弓時不能捏） |
| bow | `addTarget(t)`／`dropTarget(t)` | 登記被箭打的東西：`{ c: Vector3, r, isle, hit(arrow) }` | boss（核心、小雲）、quest（彩蛋） |
| boss | `active()`／`beaten()` | 戰鬥中／打贏過 | quest、move（戰鬥中被接住改送回台緣）、核心 `busy` |
| quest | `step()` | `S.sky.st` | 所有人（也可以直接讀 `S.sky.st`） |
| quest（M2 補記） | `advance(n, why)`／`need()`／`needLeft(sp)`／`shop()`／`shopAct(k)`／`mailAdd(sp, n)`／`gui(kind, title, prop)` | **只有 sky-quest 寫 `S.sky.st`**（熱氣球抵達、風暴王放晴、典禮結束都呼叫 advance） | ride、boss、museum、move（櫃台）、bow（後牆的弓） |
| museum（A7b，M2 補記） | `stage()`／`festOn()`／`objective(early)`／`gUp()`；`dev.st(n)` | 博物館蓋到哪 0～4、月光祭、st ≥ 7 的目標列 | quest、slimes |
| move（M2 補記） | `catchNow(why, to)` | `to = { x, z, y, id }` 指定落點 | boss |
| bow（M2 補記） | `raise(on)`／`tip(v)`／`arrows()`／`owned()` | 箭 `{ p, full, pos, dir, ghost }`；`hit` 回 true＝插住、'gone'＝化成光、'drop'＝彈開 | boss、slimes |

### 2.5 資料登記（**載入時**呼叫；game.js 在宣告字面值時展開）
| 函式 | 寫進 | game.js 在哪展開 | 規則與範例 |
|---|---|---|---|
| `isleAddSpecies(list)` | `ISLE_SPECIES` | SPECIES 最後（H08） | `{ id:'cloud', name:'雲朵史萊姆', zone:'forest', sky:'R', color:'#f8fafc', color2:'#c7d2fe', rar:2, price:34, w:0, look:'cloud', wear:.5 }`；`zone` 一律 `'forest'`、`w` 一律 0、`rar` 只能 1～4 |
| `isleAddLook(k, look)` | `ISLE_LOOK` | SLOOK 最後（H15） | 欄位照 SLOOK 現有的（`c2`、`deep`、`iris`、`rim`、`core`、`pat`） |
| `isleAddDeco(k, d)` | `ISLE_DECO` | DECO 最後（H10） | `{ n:'紅虹片', v:.08, pack:'hue', c:'#f87171', glow:1, isle:1 }`；`isle:1` 表示用掉要扣存量（H23） |
| `isleAddPack(k, p)` | `ISLE_PACKS` | PACKS 最後（H11） | `{ name:'雲朵零件包', cost:2400, isle:1 }`；`isle:1` 不進網購、不進市集 |
| `isleAddQuirk(k, q)` | `ISLE_QUIRK` | QUIRK 最後（H19） | 只用現有參數（slimes.md 表 5-10b） |
| `isleAddOwn(k, o)` | `ISLE_OWN` | OWN、OWN_KEYS、WARE_DESC、wareGo、SHOPS、KP_LINES、wareState、wareParts、PAPERS.arms（H03、H25） | 見下 |
| `isleAddPaper(id, spec)` | `ISLE_PAPERS` | PAPERS（H07） | `id` 必須符合 `/^(pc_sky\|sk_sky\|fest\|isle_[a-z0-9_]{1,16})$/`；`spec` 格式同 `MOON_PAGE` |

`isleAddOwn` 的物件（A3 登記 `umb`、A5 登記 `bow`）：
```js
isleAddOwn('bow', {
  name: '雲杉獵弓', cost: 1500, shop: 'arms', desc: '輕巧的雲杉獵弓，配晴天箭。拉滿了箭飛得又直又遠。只在空島上拉得開。',
  city: 'arms',                 // 大城市哪一間店的大件牆要掛（沒有＝只在雲朵商店賣）
  cloud: 1,                     // 雲朵商店（氣球師傅）也賣
  go: 'bag',                    // 帶走方式：'bag'｜'wear'（不走氣球木箱）
  tag: '晴天箭：射得到天上的雲',  // 吊牌第二行（≤ 18 字，WARE_DESC）
  pick: { 'own:bow': '拉滿再放，別急。天上那團雲，要用這個。' }, // 店員拿起來時說（KP_LINES[city].pick）
  later: ['這把是給要上天的人用的。等你上去過再說。'],             // why＝'later' 的台詞
  why: () => (S.sky && S.sky.st >= 1 ? '' : 'later'),             // 執行期才呼叫：還不能買的理由（'' ＝可以）
  parts: () => [ /* wareParts 的零件清單（同 game.js:7817 的格式） */ ],
  flyer: () => (S.sky && S.sky.st >= 1 ? `雲杉獵弓 ${fmt(1500)}｜上了空島才用得到` : ''), // 武器店傳單（PAPERS.arms）多一行
});
isleAddOwn('umb', { name: '雲朵傘', cost: 300, shop: 'isle', desc: '…', cloud: 1, go: 'wear', tag: '跳起來按住，就撐開了' });
```
雲朵商店的流程（氣球師傅、對話卡、先借）在 A7；商品清單＝`ISLE_OWN` 裡 `cloud: 1` 的＋`ISLE_PACKS`。付錢一律用 game.js 的 `purchase('own', k, 'isle')`（花錢只能按數字或點卡，talk.js:9）。

### 2.6 島與表面（`build()` 裡呼叫）
```js
isleIsland(id, def)       // 登記一座島（只能 A1；核心的測試平台例外）
isleSurface(tag, fn, box, kind, bot)                        // regionWalk 的包裝：登記完把那一筆標上 .isle = tag
isleStrip(tag, ax, az, bx, bz, hw, yAt, kind, botAt)        // regionWalkStrip 的包裝（橋、步道、石階）
isleG(x, z, yf) → number|null   // 那一點空島表面的高度（帶腳的 G，表面不是空島的回 null）
isleAt(x, z, y) → id|null       // 那一點（腳在 y）站在哪座島上
isleCol(x, z, r, y0, y1, o)     // addCol 的包裝：一定要給高度範圍（沒給 yr 的柱子在 tryMove 被當成無限高，H34）
isleSafe(id) → {x, z, y}        // 安全落點（ISLE_MAP.isles[id].safe）
```
`isleIsland(id, def)` 的 `def`：
| 欄位 | 型別 | 說明 |
|---|---|---|
| `top(x, z)` | fn → y\|null | 主面高度（32×32 小高度圖，map.md 2.1「外形」）；不在可走面上回 null |
| `bot(x, z, top)` | fn → y | 島底（給 regionWalk 的 bot：**一定要給**，不然地面上的人走到島底下會被擋，regions.js:13） |
| `box` | `[x0, z0, x1, z1]` | 可走面包圍盒（世界座標）；預設取 `ISLE_MAP.isles[id].box` |
| `kind` | string | 腳步聲（`'rock'`、`'wood'`、`'grass'`、`'cloud'`；`'cloud'` 由 A0 在 H-x 加進腳步聲表） |
| `lod` | `{ l1: Object3D[], l2: () => Generator }` | L1 網格（建好就掛）、L2 的建模 generator（交給工作佇列） |

標記規則：`tag` 是島代號（`'P'`…）或橋代號（`'b1'`、`'b2'`、`'b3'`、`'rb'`、`'sw'`、`'stair'`、`'cliff'`）。核心更新 `ISLE.cur` 只認島代號；站在橋上 `cur` 維持上一座。`'n'`（展望浮石）登記成 `'P'` 的一部分。

**測試平台**（核心，M0）：`build()` 全跑完之後，`ISLE_IDS` 裡沒有被 `isleIsland` 登記的島，核心用 `ISLE_MAP.isles[id]` 的中心、半軸、主面 y 自動建一塊平的橢圓板（第 4 層、1 次繪製、`bot = y − 2`）。A1 登記了真的島，那座的測試平台就不建。所以 **M0 之後所有 agent 都可以立刻在任何一座島上測自己的東西**，不必等 A1。

### 2.7 物件、圖層、精細度
```js
isleObj(o, opt) → o      // 把物件掛進場景並設圖層；opt = { layer, isle, lod, far, shadow }
isleSign(text, x, z, y, faceAz, opt) → Sprite // textSprite 包裝：第 4 層、算進那座島的 L2；字面朝 faceAz（方位角，0＝北）
isleInter(hit, id, name, extra, isle) → it    // addInter(hit, 'station', id, name, extra) 包裝：hit 開第 4 層（RAY 已開第 4 層）；extra = { act(it), label }
isleBand()               // 這一格要上升帶（鏡頭 mask 17）：熱氣球、開場、撐傘時每格呼叫
isleScope(on)            // 望遠鏡（mask 49）
islePrewarm(mat)         // 開機暖機：材質掛在一個看不見的小網格上進場景，introPrewarm 的 compileAsync 會一起編
```
**圖層規則（一定要照）：**
| 東西 | `opt.layer` | 實際圖層 | 理由 |
|---|---|---|---|
| 島的 L1、L2、雲橋、瀑布、霧、氣流柱、島上的牌子 | `'sky'` | 4 | 只在上升帶、空島模式畫 |
| 雲海、遠雲、月亮貼片 | `'heaven'` | 5 | 只在空島模式畫（從地面不畫整片雲海，map.md 2.4） |
| 俯瞰地形平面 | `'bird'` | 6 | 和真的地面同高，不能同時畫（望遠鏡、上升帶） |
| 剪影 L0 | `'ground'` | 0 | 地面看；鏡頭 mask 有 16 時核心自動 `visible = false` |
| 碼頭雲 | `'both5'` | 0＋5 | 從地面看得到熱氣球鑽進去 |
| 通天風柱 U6、熱氣球本體、熱氣球站 | `'both'` | 0＋4 | 兩種模式都畫 |
| 空島史萊姆整隻（`traverse`）、島上的互動 hitBox | `'pick'` | 0＋4（mask 17） | 射線只測第 0 層（game.js:5793 註解）；地面模式靠 H56 藏 |
| 光源、天空球、手、手上的東西、`W.goo.im`、朋友頭像、`NK.star`、表情泡泡 | — | 核心自己開第 4 層 | 光源沒開到鏡頭看的層，材質會整批重編（caves.js:588） |

- **不加光源**；發光用 `emissive`、`MeshBasicMaterial({ toneMapped: false })`、加法混色；雙面透明用 `forceSinglePass`。
- 低多邊形材質一律 `MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 })`（和地面共用 program）。
- 合併：一種東西一次繪製（`mergeParts`，game.js:695；`instances`，706；`nookKit`，2321）。
- 新著色器的 key 表（每個模組只用自己的）：world `isleSil`、`isleSea`、`isleFall`、`isleMist`、`isleBridge`；move `isleUp`、`isleUpP`；bow `isleBow`；boss `isleStorm`、`isleBub`、`isleBolt`；quest `isleDome`；核心 0 個（雲殼用 `MeshBasicMaterial`）。合計 ≤ 12 個新 program＋標準材質的新組合，**全部開機暖機**（`islePrewarm`），上島後不能再增加（驗收 B-4）。

**精細度（A1 擁有，tech 8.5）：** L1 永遠在（不換）、L2 疊上去；L2 開關＝腳下那座永遠開＋最近一座（外框距離 ≤ 60 m 開、> 75 m 關；LOW 40／50 m）、同時最多 2 座、`QL.lvl ≥ 2` 只開腳下那座、每 10 格判斷一次、同一座兩次開關至少隔 2 s。結果寫 `ISLE.lod`、`ISLE.near`。其他模組（史萊姆、任務的博物館內部）只在 `ISLE.lod[id] === 2` 的島上畫。

### 2.8 模式切換與雲殼（D3）
```js
isleCover(who, o)            // 這一格我要雲殼至少這麼白（0～1）；每格都要叫，不叫就當 0
isleWant(to, how, cb) → tok  // 預約換場：雲殼畫出去的不透明度 ≥ .98 連續 ≥ 2 格時，核心在 isleEnv 裡 isleSwap(to, how)，然後 cb()；to＝'sky'|'ground'|null（取消）
isleFlash(to, how, at, opt)  // 傳送用的整套：雲殼 0.2 s 升滿 → 白 ≥ 2 格 → isleSwap → at()（放人）→ 再白 1 格 → 0.35 s 散開
isleSwap(to, how)            // 內部；只有核心在雲殼全白時、開機黑幕底下、標題底下呼叫
isleRefresh()                // 存檔狀態被改（跳步、讀檔）之後：通知各模組重建步數網格、橋段數、objSig = ''
```
**時序規則：**
1. 請求者在 `step`、`ride.step`、`env` 任何時候呼叫 `isleCover`；核心在主鏡頭畫之前（2.3-6）取這一格的最大值當雲殼不透明度並記下「畫出去的值」。
2. 核心在**下一格**的 `isleEnv` 檢查「最近畫出去的 2 格都 ≥ 0.98」→ 才 `isleSwap`。所以換場那一格的前一格一定是全白的。
3. 請求者在看到 `ISLE.swapN` 變了之後，至少再維持 ≥ 0.98 一格（熱氣球的雲帶本來就有 0.74 s 全白，自然滿足）。
4. 雲殼裡 5 m 內的東西（吊籃、手、傘）照常看得到：雲殼有深度測試、`depthWrite: false`、`renderOrder` 比雲海與雲大。顏色＝`ipMaskCol('cloud')`（caves.js:1633）。同時核心把霧往雲色拉（`k = 雲殼不透明度`）：霧色→雲色、near／far 往 0.5／8 m，看起來是一路鑽進雲裡。

`isleSwap('sky', how)` 的固定步驟：(1) 各模組 `enter(how)`（A1 在這裡同步補完腳下那座的 L1＋L2；A2 第一次在這裡拍俯瞰貼圖）→ (2) `ISLE.on = true; ISLE.hideGround = true; W.cam.layers.mask = 112` → (3) 光源、天空球、手、`W.goo.im`、頭像、`NK.star` `layers.enable(4)` → (4) `cullChunks(P)`、`W.r.shadowMap.needsUpdate = true` → (5) 記下地面的霧 `ISLE.f0 = [near, far]` → (6) `DRS.skip = Math.max(DRS.skip, 1.5); QL.frames = QL.acc = QL.lowT = 0` → (7) `ISLE.swapN++`。
`isleSwap('ground', how)`：倒過來；mask 回 1（或上升帶 17）；霧回 `ISLE.f0` 再 `applyQuality()`（照 caves.js:987）；各模組 `exit(how)`。

**保險（每秒一次）：** 地面模式、不在搭乘、`isleAt(P)` 有值（站在島上）→ `isleFlash('sky', 'safety')`；空島模式、`P.y < 90` 而且不是 `ISLE.air` → `isleFlash('ground', 'safety')`。標題畫面（`TITLE.on`）時 `ISLE.on` → 直接 `isleSwap('ground', 'title')`（標題底下看不到）。
**mask 保險：** `W.scene.onBeforeRender` 包一層（r158 每次 `render()` 開頭會呼叫，vendor 已確認），只在 `camera === W.cam` 而且 `ISLE.on \|\| bandReq \|\| scopeReq` 時把 mask 設回該有的值（`rideEnd` 等地方會寫死 `mask = 1`，game.js:9339）。核心**不碰**山洞（`CV.c`）、計程車隧道（`RIDE.on && RIDE.dir !== 'isle'`）、開場（`INTRO.on` 而且路線不是 `'sky'`）時的 mask。

### 2.9 玩家物理掛勾（給 A3、A5、A6）
`isleMoveBegin(dt)` 回傳 `ISLE.mv`（不在空島、也不是 `ISLE.air` 時回 `null`，game.js 照舊）。每格先重設成預設值，再依 `order` 呼叫各模組的 `move(mv, dt)`。

| 欄位 | 預設 | 用在 game.js | 說明 |
|---|---|---|---|
| `gk` | 1 | H40 | 重力倍率（22 × gk） |
| `ay` | 0 | H40 | 額外垂直加速度（m/s²，氣流往上托用；正＝往上） |
| `vmin` | −20 | H40 | 下墜速度上限（終端速度，move.md 4.0 `vTerm: 20`） |
| `vmax` | +∞ | H40 | 上升速度上限 |
| `jv` | 0 | H39 | 跳躍初速（0＝照舊 7.2／5.6） |
| `noJump` | false | H39 | 這一格不准跳（傘開著、拉弓中） |
| `noHold` | false | H35 | 按住空白鍵不連跳（傘、氣流） |
| `airAcc` | 7 | H38 | 空中加速度（傘 10） |
| `spd` | null | H37 | 水平目標速度的絕對值（傘：6 m/s；null＝照舊） |
| `spdK` | 1 | H37 | 水平速度倍率（拉弓 0.55） |
| `ax`, `az` | 0 | H38 | 外力水平加速度（風暴王第三階段的橫風、邊界風） |

範例（A3 的傘）：`move(mv) { if (!umbOpen) return; mv.spd = 6; mv.airAcc = 10; mv.gk = P.vy > 0 ? .4 : 1; mv.vmin = -1.5; mv.noHold = mv.noJump = true; }`
`isleMoveEnd(dt, vy0)`：核心先更新 `cur`／`at`／`safe`、`S.sky.seen`，再呼叫各模組 `moved({ landed, vy0, surf: P.surf, y0 }, dt)`。
**按住跳：** `IN.jumpHold`（H42：手機跳躍鍵按著）或 `KEYS.has('Space')`。

### 2.10 史萊姆掛勾（只有 A4 登記 `slime`）
核心把下表的全域函式轉給 `ISLE.mod.slimes.slime.<鍵>`；沒登記時回預設值。
| 全域（game.js 呼叫） | 轉給 | 回傳／預設 | game.js 位置 |
|---|---|---|---|
| `isleSpawnSlimes()` | `spawn()` | — | H54（spawnAllSlimes 最後；**必須冪等**：看 `W.slimes` 裡已經有哪些 `s.sky` 再補，不另外記數，因為離開多人房間時 game.js 會整批丟掉重生，game.js:6785） |
| `isleSlimeMove(s, dx, dz)` | `move` | bool／`false` | H55 |
| `isleSlimeVis(s, dist)` | `vis` | bool／`false` | H56（**同時可見 ≤ 8／LOW 5**：A4 每 15 格依距離排名，`vis` 只查表；只在 `ISLE.on` 而且 `ISLE.lod[s.sky] === 2` 的島） |
| `isleSlimeSteer(s, dt, dist, cool)` | `steer` | `[wx, wz, spd]`\|null | H57（回 null＝不動） |
| `isleSlimeY(s)` | `y` | number／`G(s.x, s.z)` | H58 |
| `isleHit(sl, pt)` | `hit` | bool（true＝處理掉了） | H59 |
| `isleLabel(s, key)` | `label` | string\|null（null＝照 game.js 的） | H61 |
| `isleHoldT(target)` | `holdT` | 秒／0（0＝照舊 0.55） | H62 |
| `isleFeat(sp, F, ud)` | `feat` | bool | H16 |
| `isleJelly(J, sp)` | `jelly` | bool | H14（彩虹的 7 段漸層） |
| `isleSlice(sp, q)` | `slice` | — | H63（風鈴：每一刀多一個音） |
| `isleDecoUse(k, d)` | `decoUse` | bool（`d = −1` 扣、`+1` 還；false＝沒有存量不能放） | H23 |

- 空島史萊姆的個體欄位：`s.sky = '島代號'`（字串）；`s.pick = false` 時準心選不到（彩虹若隱若現）。
- 生法：`const m = slimeMesh(sp, true)`（第二個參數＝低面數身體 32×22／LOW 24×16、不投影，H17、H18）→ `newSlime(sp, m, { id: ++W.sid, sky: 'R', zid: 'sky:R', pers: 'calm', … })` → 整隻 `traverse` 設 mask 17 → `W.scene.add(m); W.slimes.push(sl)`。照 `caveSpawnSlimes`（caves.js:1085）。
- 只在本機：H64 讓多人的 `sl` 不送、不被鏡像丟掉（照洞穴種）。

### 2.11 輸入掛勾（只有 A5 登記 `input`）
| 全域 | 轉給 | 回傳 | game.js 位置 |
|---|---|---|---|
| `isleKey(k, e)` | `key` | bool（true＝吃掉，game.js 不再處理） | H75（keydown，`KEYS.add` 之前；只用 `KeyR`，game.js 沒人用） |
| `isleDown(btn, e)` | `down` | bool（true 時 game.js **不設** `IN.hold`） | H76 |
| `isleUp(e)` | `up` | — | H77 |
| `isleBtnAct(e)` | `btn` | bool | H78（手機手掌鍵：拿弓時變成拉弓鍵） |
| `isleActKn(kn)` | `kn` | bool | H79（拿弓時不在手上捏） |
| `isleBusy()` | 所有模組的 `busy` | bool | H73 |

### 2.12 目標列與引導
`isleObjective(early)`：A7 回傳和 game.js `objective()` 同格式的物件，另外可以帶 `y`（目標的高度，引導星標用）：
```js
{ t: '修好雲橋①', d: '在雲港東北的雲朵磚模放 10 份雲朵凝膠（3/10）。', x: 23.5, z: 33.0, y: 120.4, c: '#c4b5fd', n: '雲朵磚模', here: '對準磚模按 E，放一份。' }
```
- `early === true`：在 game.js 的凍僵、轉捩點的信、夢想開幕之後、`coatObjective` 之前問（H70）；A7 只在 `ISLE.on`（人在空島）時回非 null。
- `early === false`：在最後一行「開設夢想捏捏博物館」之前問（H71）；`ISLE_LIVE` 而且主線還沒完成時回空島的下一步。
- `track: 'slime'` 的目標：game.js 只追 `!!s.sky === ISLE.on` 的史萊姆（H50、H51）。

`isleRoute(o, tx, tz)`：A7 回傳要先去哪裡，**和目標物件合併**（H72）：`{ x, z, y, n, d, here }`。人在地面、目標在島上（`o.y > 100`）→ 熱氣球站 (17.7, 17.7)；人在島上、目標在地面 → 雲港碼頭 (17.7, 24.2, 120.4)；目標在還沒走得到的島 → 那條橋的橋頭。抵達判斷只比水平距離 8 m，所以 `isleRoute` 一定要把目標換成同一層的點。

### 2.13 工作佇列與分段載入（核心提供、A1／A2 使用）
```js
isleJob(name, gen, pri) // gen：generator（function*）；每建完一小塊就 yield；pri 越小越先
isleJobs() → { n, left: [name…], ms }  // 給閘門與 stats
```
- 核心在 `step` 裡跑到這一格的預算用完：**一般每格 ≤ 4 ms、LOW ≤ 3 ms**（`performance.now()`）；雲殼全白的格子不限（被遮住）。
- 有工作在跑的每一格：`DRS.skip = Math.max(DRS.skip, .2); QL.frames = QL.acc = QL.lowT = 0;`（自動畫質只降不升，game.js:10565）。
- 暫存的 `Matrix4`／`Vector3` 重複用，不要每次 `new`（GC 停頓）。
- 時間表與閘門由 A2 定（move.md 3.6 表 3-3、tech 8.8 表 8-6）：A1 把每座島的 L1、L2、雲橋、牌子拆成工作丟進佇列；A2 在吊籃到 y 95 m 時檢查閘門，沒好就在雲裡多飄（最多 6 s），**不出現載入畫面**。

### 2.14 存檔 `S.sky` 的完整欄位總表
`isleFresh()`＝核心欄位＋各模組 `save.fresh()` 合起來；`isleSan(o, s, okP, fixP)`：`o` 不是物件（含陣列、字串）當 `{}` → 核心欄位 → 各模組 `san(o, ctx)`（每個包 try/catch，錯了用自己的 `fresh()`）→ 各模組 `fix(sky, ctx)`（依 `order`）→ 核心 `fix`（最後）。**`keys` 以外的欄位一律丟掉**；同一個鍵兩個模組都登記＝載入時 `isleErr` 並以 `order` 小的為準。

`ctx`：`{ s（已經清好的其他欄位）, okP, fixP, int(v, a, b, d), num(v, a, b, d), bool(v), str(v, n)（去掉控制字元與 < >）, obj(v), arr(v, n), day(v)（整數 ≥ 0）, bits(v, n), sp(v)（SP 裡有的種類 id 或 null）, col(v)（#rrggbb） }`。

| 欄位 | 負責 | 合法值（不合法＝預設） | 跨欄位修正（`fix`） | 用途 |
|---|---|---|---|---|
| `v` | 核心 | 1 | — | 結構版本；以後升版在 `isleSan` 開頭遷移 |
| `at` | 核心 | `ISLE_IDS` 之一 | 那座島在 `st` 時還沒開（`ISLE_MAP.isles[at].open > max(st, 1)`）→ `'P'` | 掉落接住、讀檔落點 |
| `seen` | 核心 | 整數 0～63 | — | 到過哪些島（位元，`ISLE_IDS` 順序） |
| `map` | 核心 | `nmSan(o.map)` | — | 筆記本空島頁走過的格子（32×32 位元、base64；範圍 x、z ∈ [−72, 72] m，一格 4.5 m） |
| `fx` | 核心 | 0～65535 | — | 核心自己的一次性提示（位元 0：讀檔落點被修正過的那張便條） |
| `ul` | A7 | 0／1 | `st ≥ 1` → 1 | 熱氣球站開張了沒 |
| `st` | A7 | 整數 0～8 | — | 主線完成到第幾步（**整個空島的真相來源**） |
| `br` | A7 | `[0～10, 0～6, 0～6]` | `st ≥ 2` → br[0] = 10；`st ≥ 3` → br[1] = br[2] = 6 | 雲橋①、雲橋②雲朵、雲橋②風鈴已放幾份 |
| `plan`、`paid` | A7 | 0／1 | `st ≥ 4` → 1 | 找到藍圖、地基訂料付過 |
| `rack` | A7 | `[0～5 ×4, 0～1]` | `st ≥ 5` → 前 3 格 5；`st ≥ 7` → 全滿 | 材料架：雲朵、風鈴、彩虹、月光、風暴核心 |
| `fest`、`gUp` | A7b（sky-museum） | 0～3、0／1 | `st === 8` → fest = 3；`st < 7` → 0 | 月光祭進度、賓客上山了沒 |
| `guests` | A7 | ≤ 6 個 `NPC_IDS` 裡的 id、不重複 | — | 賓客 |
| `mus` | A7b（sky-museum；同一模組另有 `sh` 演到第幾個單位 0～55、`photo` 大合照） | 長度 9 的陣列，每格 `null` 或 `okP` 過、`fixP` 修過、id 不和 `s.stock`／`s.web`／`s.show` 重複的作品 | — | 博物館 9 格（0～7 台座、8 月光台） |
| `ph` | A7 | 1～12 不重複，≤ 12 | — | 博物館照片牆 |
| `book` | A7 | ≤ 24 筆 `{ n: str 12, c: col, w: 0～7, d: day }` | — | 留言簿（句子從 8 句固定的挑，不開放自由輸入） |
| `col`、`wk`、`wish`、`vis`、`board` | A7 | quest.md 6.12；`board = { d, k: ≤ 3 個 /^[a-z0-9_]{1,16}$/, f: 0～7 }` | — | 收藏家、輪展、流星（今天給過幾份 0～5）、參觀、任務板 |
| `mail` | A7 | ≤ 10 筆 `{ sp, n: 1～5 }` | — | 雲港信箱 |
| `shop` | A7 | `{ owe: 0 或 300 }` | — | 雲朵傘先借（A5 裁定） |
| `qfx` | A7 | 0～2²⁴−1 | — | 任務線一次性演出看過了沒（**不靠 `hasPaper`**，手帳會擠掉舊紙） |
| `ride` | A2 | `{ n: 0～9999, fx: 0～255 }` | `st ≥ 1` → n ≥ 1 | 搭過幾次（第一次不能快轉）、站台開張演出等 |
| `mv` | A3 | `{ tut: 0～255, glide: 0～9999 }` | — | 傘的教學位元、滑回地面的次數 |
| `sl` | A4 | slimes.md 5.17（`d`、`n{cloud,rainbow,bell}`、`hue[7]`、`vial`、`bell`、`song`、`pen`；**`owe` 移到 `shop`**） | — | 每日上限、虹片存量、七色瓶、風鈴 |
| `bow` | A5 | `{ aim: −1～2, tog: 0／1, tut: 0～3, trail: 0／1 }` | — | 輔助瞄準、按住／點兩下、教學、箭的光痕 |
| `range` | A5 | `{ bull: 0～7, d: day, n: 0～3 }` | — | 靶場三個紅心、今天掉了幾份 |
| `boss` | A6 | `{ seen, done, pf: 0／1, wins, tries: 0～9999, ph: 0～2, lose: 0～99, comp: 0～2 }` | `st ≥ 6` → done = 1；done → ph = 0 | 風暴王 |
| `core` | A6 | 0～2（2＝放上穹頂托座，quest.md 的寫法） | `rack[4]` 有了 → 0；`done` 但 `core` 0 而且 `rack[4]` 0 → 1 | 手上有沒有風暴核心（放上材料架就交給 A7 的 `rack[4]`） |

**存檔以外的欄位：** `S.own.umb`、`S.own.bow`（H03）；`S.gel.cloud／rainbow／chime`（SP 過濾，自動）；`S.papers` 的新 id（H01、H07）；`S.pos` **不另存**（照舊存 `{x, z, yaw, y}`；空中存 `ISLE.safe`，撐傘回地面途中存站台南側，H06）。**不把 `'sky'` 加進 `ZONES`／`S.zones`**（lib/cloud.ts:46 的「區域 n/4」、`spawnZone` 都會壞）。
**舊存檔：** 沒有 `S.sky` → `isleFresh()`；`S.done = true` 的老玩家不做遷移（quest.md 6.9.2）；回退到舊版程式時 `S.sky` 原樣留著（game.js:166 的 `Object.assign`），只有 `umb`、`bow` 會被舊版丟掉。塞滿時 `JSON.stringify(S.sky).length ≤ 6,000`。

### 2.15 多人：訊息總表
- 傳送一律用核心的 `isleSend(k, data, opt)`：`opt.host`＝送 `isleH`（只給房主）；`opt.rt`＝房主廣播時塞住就跳過（`bcast(m, null, true)`）。核心自己補 `t`、`k`。
- 房主收到（H65）：`isleHost(id, m, pl, remote)`：(1) 每位發送者 `isle`＋`isleH` 合計每秒 ≤ 20 則，超過丟掉；(2) `isleH` 交給登記了 `host` 的模組，**不轉發**；(3) 遠端送來的 `from: 'host'` 類（`boss`、`bev`、`bell`）直接丟掉；(4) 其他回 false，game.js 照舊走 `netClean`（`RELAY.isle = isleClean`）→ 蓋上 `from`、`name` → 轉發。
- 收到（H66）：`isleNet(m)`：`from: 'host'` 類檢查 `m.from === 'squishlab-' + NET.room.toLowerCase()`；再依 `rate` 限速（每位發送者、每個 k）→ `recv(m, pl)`，`pl = NET.players.get(m.from)`（**位置一律用房主轉發的 `ps` 狀態，不信訊息自己帶的座標**）。
- `isleClean(m)`：只留 `t`、`k` 與那個 `k` 的綱要欄位；`k` 不認得回 null（整則丟掉）。綱要語法：`['i', a, b]` 整數夾住、`['n', a, b]` 數字夾住、`['s', n]` 字串截斷（去控制字元與 `< >`）、`'sp'` 種類 id、`['e', [...]]` 列舉、`['v3', a, b]` 三個數字、`['pts', n, a, b]` ≤ n 個 `[x, z]`、`'b'` 布林。

| t | k | 方向 | 欄位（清洗後） | 速率（每位發送者） | 模組 | 收到的人做什麼 |
|---|---|---|---|---|---|---|
| isle | `brick` | 任何人→全部 | `a: ['i',1,2]`、`sp` | 0.35 s | A7 | 發送者離那個磚模 ≤ 8 m、自己 ≤ 12 m、自己正在修這座橋 → 自己的 `S.sky.br` +1（自己的凝膠不少） |
| isle | `rack` | 任何人→全部 | `a: ['i',0,4]`、`sp` | 0.35 s | A7 | 同上，材料架 |
| isle | `note` | 任何人→全部 | `a: ['i',0,7]` | 0.4 s | A4 | 風鈴合奏：排進同一條音列（差 < 0.5 s 兩種順序都算對） |
| isle | `bell` | **房主**→全部 | `sd: ['i',0,2147483647]` | 換題時 | A4 | 同一座島的人改用房主的題目 |
| isle | `breset` | 任何人→全部 | — | 1 s | A4 | 一起重來 |
| isle | `sign` | 任何人→全部 | `to: ['s',64]`、`a: ['i',0,7]` | 60 s | A7 | `to === NET.me`、發送者離留言簿 ≤ 10 m → 自己的 `S.sky.book` 加一筆（同一人同一天 1 筆） |
| isle | `cut` | 任何人→全部 | — | 一次 | A7 | 自己也符合開館條件 → 自己的典禮同一刻開始 |
| isle | `arw` | 射的人→全部 | `o: ['v3',-1e4,1e4]`、`d: ['v3',-1,1]`、`p: ['n',0,1]` | 0.5 s | A5 | 只重播外觀，**不判定命中** |
| isle | `boss` | **房主**→全部（rt） | `on: 'b'`、`ph: ['i',0,2]`、`hp`、`hm: ['i',0,999]`、`a: ['n',-3.15,3.15]`、`r: ['n',0,40]`、`y: ['n',100,260]`、`ex: ['i',0,8000]`、`sd`、`n: ['i',1,8]` | 10 Hz | A6 | 更新本機的風暴王；投射物照 `sd` 在本機算 |
| isle | `bev` | **房主**→全部 | `e: ['e',['rain','bolt','gust','phase','win','reset']]`、`sd`、`dt: ['i',0,3000]`、`at: ['pts',3,-1e4,1e4]` | 每個事件 | A6 | `win`：自己在台心 16 m 內 → 各自存 `boss.done`、拿核心（照 `giantWin`） |
| isleH | `hit` | 射中的人→房主 | `part: ['e',['core','mini','body']]`、`i: ['i',0,3]`、`p: ['n',0,1]`、`s` | 0.5 s | A6 | 房主檢查發送者在台上（`ps` 的位置）、核心外露中（+300 ms 寬限）；傷害由房主依 `p` 算 |
| isleH | `ouch` | 被打的人→房主 | `b: ['i',0,3]` | 事件 | A6 | 房主記「全部人都被接住」才重置階段 |
| isleH | `sbell` | 客人搖風暴鈴→房主 | `ok`、`bow` | 事件 | A6 | M2 補記：客人搖鈴，由房主開打 |

- `mreq`／`mus`（看朋友博物館的 9 件）是第二期，不做；朋友的展櫃用現有 `st` 的 `show`（quest.md 7.7）。
- 頭像在島上：核心每 60 格把 `AV` 的頭像開第 4 層；合併後（H67）每位 ≤ 4 次繪製；島上最多畫最近 3 位（LOW 2 位），由核心依距離設 `a.g.visible`（在 `avatarsStep` 之後的 `draw`）。

### 2.16 介面資料（A8 用）
- `SlimeGame` 新增（H33）：`get isle()`（`ISLE.on`）、`get isleAir()`、`get isleLive()`、`get isleSt()`（`S.sky.st`）、`isle: k => isleUi(k)`、`ISLE_IDS`。
- `isleUi(k)` → 模組 `ui[k]()` 的回傳（純 JSON，`<模組>:<鍵>`，例如 `'quest:board'`）。A8 只讀這些，不直接讀 `S.sky`（存檔格式改了不會壞介面）。

| 鍵 | 提供 | 內容 | 給哪個介面 |
|---|---|---|---|
| `core:map` | A0 | `{ bits, isles: [{ id, name, c, a, open, seen }], bridges: [{ id, pts, done }], me: { x, z, yaw, on } }` | 筆記本空島頁（手寫字、"Slime Hand"） |
| `quest:project` | A7 | `{ live, rows: [{ k: 'base'\|'hall'\|'dome'\|'open', name, done, need: [{ t, ok, n, of }] }] }` | Codex 的「博物館工程」（`isleLive` 時取代夢想清單與「完成夢想」按鈕） |
| `quest:board` | A7 | `{ d, tasks: [{ k, t, ok, sub }] }` | 雲港任務板（從板子拿起來的介面，GX 'board' 面） |
| `museum:mus`（原 `quest:mus`） | A7b | `{ slots: [{ i, p: 作品\|null, name }], pick: [可以放的作品] }` | 展台（對著台座按 E） |
| `museum:book`（原 `quest:book`） | A7b | `{ list: [{ n, c, w, d }], lines: [8 句] }` | 留言簿（攤開的手帳頁） |
| `slimes:hue` | A4 | `[7 個存量]` | Decor.tsx 虹片按鈕的存量 |
| `move:help`、`bow:help` | A3、A5 | `[{ k: '按住空白鍵', t: '撐傘' }…]`（有那件裝備才回） | NotePages.tsx 操作說明 |
| `core:equip` | A0 | `[{ k: 'umb'\|'bow', has, where }]`（`st ≥ 1` 或擁有才列） | Inventory.tsx 裝備 |

- 點擊：`<button data-act="isle" data-k="quest:mus:put:3:1024">`→ game.js 分派（H69）→ `isleCmd('quest:mus:put:3:1024')` → A7 的 `cmd.mus('put:3:1024')`。
- 新的 GUI 種類（`openGui('isleBoard')`、`'isleMus'`、`'isleBook'`）：A7 在世界裡呼叫 `openGui`，A8 在 Panels.tsx 登記對應的元件；推近鏡頭照現有的 `FOCUS`／`SURF`。
- `app/sky.css` 的 class 合約（A8 寫樣式，其他人只用 class）：`.isle-btn`（觸控圓鈕，同 `#btnJump` 的尺寸）、`#isleBtnBow`、`#isleBtnBowX`（A5 動態建）、`#btnAct[data-mode="bow"]`、`#islePerf`（開發者效能框）、`.isle-note`（世界裡的手寫便條）。動態建的元素先放 `#hud` 裡，樣式沒到之前 A5 可以先 inline 最少的定位。
- Pause.tsx（A0）：「回到中央平地」在 `g.isle` 時寫「搭熱氣球回中央平地」、`g.isleAir` 時寫「正在滑翔回去」並 disabled；開發者工具空島區塊（2.17）。

### 2.17 開發者工具
`isleDev(cmd, ...args)`：先 `isDev()`，不是就 `toast('只有開發測試帳號可以使用')`。暫停選單按鈕 `data-act="devSky" data-k="tp:P"` → H68 把 `k` 用 `:` 拆開呼叫。核心內建：
| 指令 | 參數 | 做什麼 |
|---|---|---|
| `tp` | `P\|R\|W\|B\|S\|M\|G`、可選 `x, z, y` | `isleFlash` 到安全落點（`G`＝回地面熱氣球站南側 (16.0, 21.5)） |
| `st` | 0～8 | 照 A7 提供的 `dev.st(n)` 寫狀態（A7 沒做好前核心只寫 `st` 與 2.14 的 fix），`isleRefresh()`、`save()` |
| `time` | `day\|dusk\|night\|dawn` | `W.dnOff`（前例 story.js:388） |
| `perf` | — | 開關 `#islePerf`：每 0.5 s 更新 `calls`、`triangles`、`points`、`programs`、`DRS.k`、`QL.lvl`、FPS、核心每格 ms、`ISLE.lod` |
| `reset` | — | `S.sky = isleFresh()`、回地面、存檔 |
| `own` | `umb\|bow` | 直接給裝備 |
| `gel` | 種類、份數 | 直接給凝膠 |
| `pad` | `on\|off` | 強制開關測試平台（看 A1 的島和平台差多少） |
| 其他 | — | 轉給模組的 `dev`（例：`isleDev('boss', 1)`→A6、`isleDev('bow')`→A5） |

主控台 `ISLE.dev`（無頭測試用，**不檢查 isDev**，因為只在主控台）：
| 函式 | 回傳 |
|---|---|
| `ISLE.dev.stats()` | `{ calls, tris, points, programs, drsK, qlLvl, fps, on, mask, lod, near, cur, ms: { step, env, jobs, jobMax }, cap: { n }, jobs: { n, left }, slimesVis, shell: { o, white }, swapN }` |
| `ISLE.dev.log(on)` | `log(true)` 開始每格記 `{ t, y: 鏡頭 y, mask, o: 雲殼, swap: 這格換場了沒, l2: L2 島數, jobMs }`；`log(false)` 停止並回傳陣列 |
| `ISLE.dev.sweep(id)` | 在那座島的可走面上每 1 m 一點、往 8 個方向試 `tryMove` 0.3 m，回傳被擋的點 `[[x, z, 方向]…]` |
| `ISLE.dev.isolate(id)` | 只開這座的 L2（`null` 還原）；給 A1 的 D-3 驗收 |
| `ISLE.dev.shot(name)` | 跳到預設的截圖位置與視角（`dock`、`ranch`、`rainbow`、`chime`、`storm`、`ribbon`、`pillar`、`glide`、`sign:<牌子>:<3\|6\|12>`；位置表由各模組用 `dev.shots` 補） |
| `ISLE.dev.wait(pred, ms)` | 等到 `pred()` 為真（測試用，回 Promise） |

### 2.18 效能預算分配表
數字＝`W.r.info.render.calls／triangles`（**含陰影那一趟**，讀的是上一格）。一般＝非 LOW；LOW＝game.js:29。

| 模組 | 內容（同時出現的最大值） | 一般：繪製／三角形 | LOW：繪製／三角形 |
|---|---|---|---|
| 核心 | 天空球（沿用）1、雲殼（只在變白時）1；測試平台只在沒有真島時 | 2／1,300 | 2／1,300 |
| A1 世界 | L1 基底 1、步數網格 1、雲橋（全部段）1、雲海 1、遠雲＋碼頭雲 1、瀑布 1、霧＋彩虹 1、L2 腳下 ≤ 16、L2 最近 ≤ 16（**含該島的牌子與互動物件**） | 39／38,000 | 23（L2 各 ≤ 8）／17,000 |
| A2 熱氣球 | 俯瞰地形 1、熱氣球 2（在站台或碼頭） | 3／9,700 | 3／2,850 |
| A3 移動 | 氣流柱 1、光點 1（120／LOW 70 點）、傘 1、落點影子 1、接人的雲 1（被接住時） | 5／3,700 | 5／2,000 |
| A4 史萊姆 | ≤ 8 隻 ×（身體＋配件＋圓影）＋表情泡泡 ≤ 2 | 26／13,000 | 16（5 隻＋1）／4,500 |
| A5 弓（平常） | 第一人稱弓 1、箭池＋光痕 1、靶（靶場附近）1 | 3／700 | 3／600 |
| A6 風暴王（戰鬥中，**含弓、箭、泡泡**） | 雲團 1、核心＋臉 1、閃電紋＋閃電（同一個 LineSegments）1、小雲 1、雨滴彈 1、預警圈＋光柱（同一個 InstancedMesh）1、箭＋光痕 1、第一人稱弓＋弦＋箭 1、泡泡＋泡泡殼 1、飄帶 1、水窪 1（LOW 不畫）、預留 1；雲絲用 `W.goo` | **12**／9,000 | **10**／4,000 |
| A6 風暴王（平常） | 風暴台上的灰雲 1 | 1／800 | 1／400 |
| A7 任務 | 氣球師傅 ≤ 4、月亮 1、空島流星 1、博物館內部（只在圓廳裡）≤ 14、典禮賓客 ≤ 6 位 × 4（LOW 3 位）、燈籠 1、彩紙 Points 1（120／LOW 30 點） | 依情境（下表） | 依情境 |
| game.js 既有 | 手與手上的東西 ≤ 3（暫估 6,000）、朋友頭像合併後每位 ≤ 4、島上最多 3 位（LOW 2 位） | 15／10,500 | 11／9,000 |
| 陰影那一趟 | L1 基底、L2 會投影的網格、熱氣球、賓客（15 m 內）；**史萊姆不投影** | ≤ 16／26,000 | 0 |

**情境驗算（M3 的 F-1 就量這五個，加總要 ≤ 上限）：**
| 情境 | 一般：繪製 | 一般：三角形 | LOW：繪製 | LOW：三角形 |
|---|---|---|---|---|
| ① 雲港碼頭（最近風鈴島，8 隻風鈴可見；氣球師傅；2 位朋友） | 1+39+3+3+24+5+3+8+16＝**102** | 約 9.6 萬 | 1+23+3+3+16+5+3+8＝**62** | 約 3.7 萬 |
| ② 牧場矮風柱群（8 隻雲朵；靶場；2 位朋友） | 1+39+3+5+26+3+1+3+8+16＝**105** | 約 10.3 萬 | 1+23+3+5+16+3+1+3+8＝**63** | 約 3.7 萬 |
| ③ 風暴戰第二階段（夜裡，月光草地 4 隻可見；2 位朋友） | 1+39+3+3+13+12+1+3+8+16＝**99** | 約 9.6 萬 | 1+23+3+3+10+10+1+3+8＝**62** | 約 3.9 萬 |
| ④ 開館典禮（剪綵廣場夜裡，6 位賓客、燈籠、彩紙；2 位朋友） | 1+39+3+3+13+27+3+8+16＝**113** | 約 11.2 萬 | 1+23+3+3+10+15+3+8＝**66** | 約 4.2 萬 |
| ⑤ 博物館圓廳裡 | 1+39+3+3+13+15+3+8+16＝**101** | 約 9.8 萬 | 1+23+3+3+10+11+3+8＝**62** | 約 3.8 萬 |

- 粒子（點）：一般 ≤ 300（氣流 120＋風暴雲絲 120 或彩紙 120）、LOW ≤ 100（氣流 70＋雲絲 30 或彩紙 30）。
- 新 program ≤ 16、上島後 0；記憶體：幾何 ≤ 10 MB／LOW 5 MB、貼圖 ≤ 12 MB／LOW 4 MB；sky*.js 每格 CPU（不含載入）≤ 1.0 ms／LOW 2.5 ms；載入每格 ≤ 4／3 ms。
- `QL.lvl ≥ 1`：光點減半；`≥ 2`：只開腳下那座的 L2；`3`：霧 ×0.75、大瀑布底的霧關掉、遠雲減半（tech 8.12）。
- 超出配額時的處理順序：先砍自己模組的（合併、縮距離、LOW 少放），**不能拿別人的配額**；真的不夠找主控重分。

---

## 3. game.js（與其他既有檔）掛勾清單

行號＝worktree 現在的行號（2026-11-30 用 grep 核對）。A0 實作時**由下往上改**（行號才不會跑掉），每改完一項就 `node --check public/game/game.js`。每個掛勾都是「一行把事情交給 sky.js」，sky.js 是必載檔，所以 game.js 直接呼叫、不寫 `typeof` 防呆（核心函式自己包 try/catch）。

### 3.A 載入（其他檔）
| # | 檔案:行 | 改法 |
|---|---|---|
| A1 | app/page.tsx:22 | scripts 陣列照 1.3 的順序加 9 個檔；`import './sky.css';`（在 `./talk.css` 後面） |
| A2 | .github/workflows/ci.yml:31 | `node --check` 改成 `for f in public/game/*.js server/server.js; do node --check "$f" \|\| exit 1; done`；新增一步 `node --test scripts/sky-*.test.mjs` |
| A3 | package.json | `"test:sky": "node --test scripts/"` |

### 3.B 存檔與資料表
| # | 行 | 函式 | 改法（片段） |
|---|---|---|---|
| H01 | 136 | `PAPER_IDS` | `pc_(coast\|volcano\|snow\|sky)`、`sk_(…\|city\|sky)`、加 `fest\|isle_[a-z0-9_]{1,16}`、`mural_(sea\|lava\|ice\|moon)`（`mural_moon` 是現有 bug）；同一行後面加 `PAPER_MAX = 64` |
| H02 | 161 | `fresh()` | `moon:` 那行後加 `sky: isleFresh(), // 第 5 堂空島（sky.js）：存檔根 S.sky` |
| H03 | 194 | `sanitize` 的 `OWN_KEYS` | `const OWN_KEYS = ['slicer', 'coater', 'dryer', 'decor', 'live', 'coat', 'sword', ...Object.keys(ISLE_OWN)]` |
| H04 | 226、227、5466、5546 | 手帳上限 | 四處的 `40` 改 `PAPER_MAX`（226 的 `.slice(-40)`、227 的 `< 40`、5466 與 5546 的 `> 40`／`- 40`）；222 的註解跟著改 |
| H05 | 237 | `sanitize` | 後面加 `s.sky = isleSan(o.sky, s, okP, fixP); // 空島：其他欄位清好之後才清（展台作品要和 stock／web／show 比 id）` |
| H06 | 257 | `save()` | `if (P) { const ip = RIDE.on && RIDE.safe ? null : isleSavePos(); S.pos = RIDE.on && RIDE.safe ? RIDE.safe : ip \|\| { x: P.x, z: P.z, yaw: P.yaw, y: +P.y.toFixed(2) }; }` |
| H07 | 5372（`Object.keys(PAPERS).forEach` 之前） | `PAPERS` | `Object.assign(PAPERS, ISLE_PAPERS); // 空島的紙（文案在各 sky-*.js；前例 moon: MOON_PAGE）` |
| H08 | 58 | `SPECIES` | `moonl` 那行後加 `...ISLE_SPECIES, // 空島種（sky-slimes.js）：一律接在最後（多人 sl 用索引傳種類）` |
| H09 | 71 | `wearOf` | `… CUTS[p.cut].wear : 1) * ((SP[p.sp] && SP[p.sp].wear) \|\| 1)`（雲朵輕盈） |
| H10 | 82 | `DECO` | `moss:` 後加 `...ISLE_DECO,` |
| H11 | 84 | `PACKS` | 字面值最後加 `...ISLE_PACKS` |
| H12 | 86 | `UPS.net.desc` | 後面加「（空島的史萊姆是雲、光和聲音做的，吸不起來）」 |
| H13 | 287 | `unlockedSpecies` | `SPECIES.filter(s => S.zones.includes(s.zone) && !s.sky)`（養殖槽、巨型史萊姆、流行色、週訂單、咖啡館一起排除） |
| H14 | 794 | `jellyColors` | `J.sp = sp.id;` 後加 `if (sp.grad && isleJelly(J, sp)) return;` |
| H15 | 3885 | `SLOOK` 結尾 | `};` 前加 `...ISLE_LOOK` |
| H16 | 4144 | `slimeFeat` | 第一行 `if (sp.sky && isleFeat(sp, F, ud)) return;` |
| H17 | 3857 | `slimeGeo` | 拆成 `slimeBody(w, h)`（原本的迴圈）＋快取兩份：`function slimeGeo(lo) { if (lo) return SLIME_GEO_LO \|\| (SLIME_GEO_LO = slimeBody(LOW ? 24 : 32, LOW ? 16 : 22)); return SLIME_GEO \|\| (SLIME_GEO = slimeBody(LOW ? 40 : 64, LOW ? 28 : 44)); }`（先確認 3859～3871 沒有依分段數的自訂屬性；tech 8.15 待確認 10） |
| H18 | 4195、4206 | `slimeMesh(sp, lo)` | `const body = new THREE.Mesh(slimeGeo(lo), slimeMat(U)); body.castShadow = body.receiveShadow = !LOW && !lo; if (!LOW && !lo) body.customDepthMaterial = slimeDepthMat(U);`（D4：空島身體不投影） |
| H19 | 5839 | `QUIRK` 結尾 | `...ISLE_QUIRK` |
| H20 | 6197 | `reqMatch` | `'sp'` 那一支改 `p.sp === L.req.sp \|\| !!(SP[p.sp] && SP[p.sp].wild)` |
| H21 | 6201 | 直播賣出 | `S.fans += (1 + L.hype / 30) * ((SP[p.sp] && SP[p.sp].fanK) \|\| 1);` |
| H22 | 6308 | 自家工廠 | `.filter(k => S.gel[k] >= 2 && !(SP[k] && SP[k].sky))` |
| H23 | 6426、6427 | 裝飾放／拿 | 6426 的苔光判斷後加 `else if (DECO[k] && DECO[k].isle && !isleDecoUse(k, -1)) return;`；6427 的還苔光後加 `if (gone && DECO[gone.k] && DECO[gone.k].isle) isleDecoUse(gone.k, 1);` |
| H24 | 8919 | 週末市集 | `rares = SPECIES.filter(s => s.rar >= 3 && !s.sky)`；`pk = Object.keys(PACKS).filter(k => !S.packs.includes(k) && !PACKS[k].isle)[0]` |
| H25 | 7041、7054、7056、7061、7079、7084、7817、5330 | 商品 | 見下面的片段 |
| H26 | 8664（`npcTopics` 的 `return out;` 前） | 城市居民話題 | `isleTopics(add, who);` |

H25 片段：
```js
// 7041 OWN 字面值之後
for (const [k, o] of Object.entries(ISLE_OWN)) OWN[k] = { name: o.name, cost: o.cost, shop: o.shop, desc: o.desc }; // 空島的裝備（雲朵傘、雲杉獵弓）
// 7054 SHOPS 字面值之後
for (const [k, o] of Object.entries(ISLE_OWN)) if (o.city && SHOPS[o.city]) SHOPS[o.city].big.push('own:' + k); // 弓掛在武器店西牆大件位
// 7056 WARE_DESC 之後
for (const [k, o] of Object.entries(ISLE_OWN)) if (o.tag) WARE_DESC['own:' + k] = o.tag;
// 7061 wareGo：最前面
const wareGo = (t, k) => t === 'own' && ISLE_OWN[k] ? ISLE_OWN[k].go || 'bag' : /* 原本的判斷 */ …;
// 7079 KP_LINES 字面值之後
for (const o of Object.values(ISLE_OWN)) if (o.city && KP_LINES[o.city]) { Object.assign(KP_LINES[o.city].pick, o.pick || {}); if (o.later) KP_LINES[o.city].later = o.later; }
// 7084 wareState
if (t === 'own') { if (S.own[k]) st.why = 'has'; else if (ISLE_OWN[k] && ISLE_OWN[k].why) st.why = ISLE_OWN[k].why() || ''; }
// 7817 wareParts 第一行
{ const o = id.startsWith('own:') && ISLE_OWN[id.slice(4)]; if (o && o.parts) return o.parts(); }
// 5330 PAPERS.arms 的 b getter
get b() { return [`保暖衣 …`, `長劍 …`, ...Object.values(ISLE_OWN).map(o => o.flyer ? o.flyer() : '').filter(Boolean)]; }
```
A0 要確認：店員台詞是不是用 `KP_LINES[shop][st.why]` 取（`'later'` 要能取到）；Title.tsx:100 的「設備 n／N」分母會從 7 變 9（接受，boss-p1.md 5.2）。

### 3.C 世界、天色、圖層
| # | 行 | 函式 | 改法 |
|---|---|---|---|
| H27 | 10350 | `envStep` 換區 | `const zid = CV.c \|\| (RIDE.on && (RIDE.dir === 'isle' \|\| RIDE.ph === 'fly' \|\| (RIDE.ph === 'drive' && !RIDE.out))) ? W.zoneNow : inCity() ? 'city' : ISLE.on ? 'sky' : domBiome(P.x, P.z);`（配樂、環境音、地名字卡、story.js 的 `valley()` 都看 `W.zoneNow`；核心在 build 設好 `SONGS.sky`、`ZSK.sky`） |
| H28 | 10352 | `envStep` | `caveEnv(dt);` 後加 `isleEnv(dt); // 空島的霧、天色、太陽強度、鏡頭 mask：要在 caveEnv 之後（太陽強度在 10341 是直接指定的）` |
| H29 | 1866 | `buildClouds` | `W.scene.add(im);` 後加 `W.clouds = im;`（拍俯瞰貼圖要藏、穿過舊雲要查位置） |
| H30 | 10357 | `cullChunks` | `city = inCity(at.x) \|\| ISLE.hideGround` |
| H31 | 2239 | 飄浮粒子 | `key = b === 'city' \|\| b === 'sky' \|\| inCity() ? '' : …`（**不改會當機**：`K['sky']` 是 undefined） |
| H32 | 2566 | `starStep` | `NK.look = r < 42 && !ISLE.on && …`（A20） |
| H33 | 10671 | `window.SlimeGame` | 加 `get isle() { return ISLE.on; }, get isleAir() { return ISLE.air; }, get isleLive() { return ISLE_LIVE; }, get isleSt() { return S.sky ? S.sky.st : 0; }, isle: k => isleUi(k), ISLE_IDS,` |

### 3.D 移動與碰撞
| # | 行 | 函式 | 改法 |
|---|---|---|---|
| H34 | 4720～4737 | `tryMove` | 見下面片段（坡度基準、regionOK、寒氣、沒 `yr` 的柱子、計程車） |
| H35 | 4748 | `playerStep` 按住空白 | `if (KEYS.has('Space') && !(IM && IM.noHold)) P.jb = …` |
| H36 | 4742 | `playerStep` 開頭 | `const IM = isleMoveBegin(dt); // 空島：這一格的物理參數（不在空島回 null，照舊）` |
| H37 | 4754 | 水平速度 | `const spd = IM && IM.spd != null ? IM.spd : (P.sneak ? 2.2 : run ? 7.5 : 4.3) * (1 + .1 * S.up.boots) * (S.frozen ? .5 : 1) * caveSpeed(run) * (IM ? IM.spdK : 1);` |
| H38 | 4757、4758 | 空中加速度、外力 | `: (IM ? IM.airAcc : 7)) * dt`；4758 的 `P.vx += ex; P.vz += ez;` 後加 `if (IM && (IM.ax \|\| IM.az)) { P.vx += IM.ax * dt; P.vz += IM.az * dt; }` |
| H39 | 4761 | 跳躍 | `if (P.jb > 0 && P.coy > 0 && !(IM && IM.noJump)) { P.vy = IM && IM.jv ? IM.jv : (P.sneak ? 5.6 : 7.2); …` |
| H40 | 4762 | 重力 | `P.vy -= 22 * (IM ? IM.gk : 1) * dt; if (IM) { P.vy += IM.ay * dt; P.vy = clamp(P.vy, IM.vmin, IM.vmax); } P.y += P.vy * dt;` |
| H41 | 4771 | `playerStep` 結尾 | `if (IM) isleMoveEnd(dt, vy0);` |
| H42 | 4618 | `#btnJump` | pointerdown 裡加 `IN.jumpHold = true;`；再加 `['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('#btnJump').addEventListener(ev, () => { IN.jumpHold = false; }));`（手機：按住跳＝撐傘） |
| H43 | 4843 | 視角 | `const fov = (W.fov0 \|\| 72) + … + (ISLE.fovAdd \|\| 0);` |
| H44 | 9248 | `rideStep` | 第一行 `if (RIDE.dir === 'isle') return isleRideStep(dt); // 熱氣球（sky-ride.js）自己管鏡頭與時間` |
| H45 | 9349 | `rideAbort` | `if (!R.on) return;` 後面插 `if (R.dir === 'isle') return isleRideAbort();`（原本會用 `G(x, z)` 放回地面、動計程車） |
| H46 | 9435 | `rideLand` | `P.y = G(P.x, P.z, F.E.y - 1.62);`（滑翔終點在表面上時不被放回地面） |
| H47 | 6476 | `'home'` | `case 'home': if (RIDE.on) break; if (ISLE.on \|\| ISLE.air) { isleHome(); break; } if (inCity()) …`（現成的 `homeGlide` 從 150 m 高會幾乎垂直往下掉） |

H34 片段（4720 之後）：
```js
let nx = P.x + dx, nz = P.z + dz; const hi = ISLE.high, h0 = G(P.x, P.z, P.y), ov0 = WALK_OV, … // hi：腳離地形 > 30 m（島上、島間空中、撐傘回地面途中）
// 4727～4728：坡度的基準在空中改用腳的高度（從空中滑向島邊時 h0 是 120 m 下面的地形，人會被擋在島邊）
const ux = dx / d, uz = dz / d, ha = G(P.x + ux * .7, P.z + uz * .7, P.y), hb = ISLE.on && !P.ground ? Math.max(h0, P.y - STEP_UP) : h0;
if ((ha - hb) / .7 > 1.1) { … }
if (!hi && !inCity(nx) && !regionOK(nx, nz) && regionOK(P.x, P.z)) { … }   // 4729：高空靠邊界風（sky-move）推回來
if (!hi && coldBlocked(nx, nz) && !coldBlocked(P.x, P.z)) { … }            // 4730
for (const c of colsNear(nx, nz)) { if (c.yr ? (P.y < c.yr[0] || P.y > c.yr[1]) : hi) continue; …  // 4732：沒有 yr＝無限高的樹、路燈、小屋，在高空跳過
if (!hi) { const b = cabBlock(nx, nz, P.r); nx = b[0]; nz = b[1]; }        // 4737：計程車只看 x、z
```

### 3.E 只看 x、z 的判斷
| # | 檔:行 | 改法 |
|---|---|---|
| H48 | game.js:3408 `nearBase` | `!!P && !inCity() && !CV.c && !ISLE.on && Math.hypot(…)`（雲港、月光之巔、通天風柱都在工作電腦 45 m 內：出貨箱、電腦、養殖槽、小店營業） |
| H49 | game.js:3466 `stageStep` | 條件加 `\|\| ISLE.on` |
| H50 | game.js:4994 目標追史萊姆 | `W.slimes.forEach(sl => { if (sl.cool > 0 \|\| !!sl.sky !== ISLE.on) return; …` |
| H51 | game.js:5035 引導星標追史萊姆 | 同上的過濾；記下 `ty = s.m.position.y` |
| H52 | game.js:5039 星標高度 | 前面 `let ty = o && o.track !== 'slime' && o.y != null ? o.y : null;`（追史萊姆時用 H51 的 `ty`）；`WPV.set(tx, ty != null ? ty + 1.8 : G(tx, tz) + 1.8, tz)` |
| C1 | caves.js:892 `caveMove` | `if (!CAVES.length \|\| ISLE.on \|\| ISLE.high) return undefined;` |
| C2 | caves.js:968 `caveEnv` 掃描 | `if (!INTRO.on && !CV.c && !ISLE.on && !ISLE.high && (…))` |
| M1 | map.js:104 `nmStep` | 條件加 `\|\| ISLE.on \|\| ISLE.high`（空島的走過格子由核心記在 `S.sky.map`） |
| S1 | story.js:210 `light` | 條件加 `&& !ISLE.on`（在空島做好稀有捏捏：不飛光點，柱子直接亮，quest.md 6.9.1） |
| S2 | story.js:27～30 檔頭 | 第三幕的說明改成「開始＝穹頂完成＋`S.moon.b`；實作在 sky-quest.js（第 5 堂）；存檔 `S.sky.fest`」 |
| — | game.js:1117（月光隧道特例） | **不改**：島都避開了（map.md 2.1） |

### 3.F 史萊姆
| # | 行 | 改法 |
|---|---|---|
| H53 | 4232 `emote` | `if (s.cave) sp.layers.mask = 3; else if (s.sky) sp.layers.mask = 17;` |
| H54 | 4314 `spawnAllSlimes` | 最後加 `isleSpawnSlimes();` |
| H55 | 4334 `moveSlime` | 第一行前加 `if (s.sky) return isleSlimeMove(s, dx, dz);` |
| H56 | 4348 可見 | 條件最後加 `&& (s.sky ? isleSlimeVis(s, dist) : !ISLE.on)`（地面模式不畫空島的、空島模式不畫地面的；看不到的不跑 AI） |
| H57 | 4360 AI | `if (s.sky) { const r = isleSlimeSteer(s, dt, dist, cool); if (r) { wx = r[0]; wz = r[1]; spd = r[2]; } } else if (!s.mirror) {` |
| H58 | 4419、4420 | 4419 `if (!s.cave && !s.sky && !s.mirror)`；4420 `gy = s.cave ? caveSlimeY(s) : s.sky ? isleSlimeY(s) : G(s.x, s.z)` |
| H59 | 4463 `hitSlime` | 第一行 `if (sl.sky && isleHit(sl, pt)) return;` |
| H60 | 4852 `pickAt` | `if (s.m.visible && s.pick !== false && Math.hypot(…) < 9)` |
| H61 | 4864（`const s = t.sl, sneakKey…` 那行之後） | `if (s.sky) { const l = isleLabel(s, key); if (l != null) return l; }` |
| H62 | 10601 | `IN.holdT = isleHoldT(TARGET) \|\| .55;` |
| H63 | 5976（`sliceFx` 的 `sfx.crunch` 那行之後） | `isleSlice(sp, q);` |
| H64 | 6788、6925、6942、6954 | 四處的 `s.cave` 改成 `(s.cave \|\| s.sky)`（6942：`if (!s.cave && !s.sky) dropSlime(s); }); W.slimes = W.slimes.filter(s => s.cave \|\| s.sky);`） |

### 3.G 多人
| # | 行 | 改法 |
|---|---|---|
| H65 | 6823（`const out = netClean(m)` 之前） | `if ((m.t === 'isle' \|\| m.t === 'isleH') && isleHost(id, m, pl, remote)) return; // isleH 只給房主、房主才能發的 isle 小類從遠端來的丟掉、限速` |
| H66 | 6909 之後（`onNet` 的 switch 最後） | `default: if (m.t === 'isle') isleNet(m); break;` |
| H67 | 6959 `avatarMesh` | 15 個網格依材質用 `mergeParts`（game.js:695）合成：不透明的身體、頭、帽子、絨球、腳、手、眼睛、臉頰（臉頰改成不透明的淡粉，頂點色）→ 1 個 `MeshStandardMaterial({ vertexColors: true, roughness: .5 })`；胸前的透明盒子 → 1 個；加圓形影子（名牌照舊）。**每位 ≤ 4 次繪製**、外觀截圖和改前比對（G-1） |
| — | `RELAY.isle` | 不改 game.js：核心在 build 設 `RELAY.isle = isleClean` |

### 3.H 開發者工具、目標、介面
| # | 行 | 改法 |
|---|---|---|
| H68 | 6468 後 | `case 'devSky': isleDev(...String(k \|\| '').split(':')); break;` |
| H69 | 同一個 switch | `case 'isle': isleCmd(k); break;`（React 的 `data-act="isle"`） |
| H70 | 4974（`const co = coatObjective()` 之前） | `{ const so = isleObjective(true); if (so) return so; }` |
| H71 | 4989（最後的 return 之前） | `{ const so = isleObjective(false); if (so) return so; }` |
| H72 | 4995 | `else { const ir = isleRoute(o, tx, tz); if (ir) { o = Object.assign({}, o, ir); tx = ir.x; tz = ir.z; } else { const rt = caveRoute(tx, tz); if (rt) { …原本… } } }` |
| H73 | 5380 `paperBusy` | 最後加 `\|\| isleBusy()` |
| H74 | 3346 展示場招牌 | `textSprite(S.done && !(ISLE_LIVE && S.sky && S.sky.fest >= 3) ? '夢想捏捏博物館' : '展示場', '#fbbf24')`（開館後舊存檔的地面招牌改回「展示場」，quest.md 6.9.1） |

### 3.I 輸入（弓）
| # | 行 | 改法 |
|---|---|---|
| H75 | 4566 | `KEYS.add(k);` 之前 `if (isleKey(k, e)) return;` |
| H76 | 4595 | `if (locked()) { if (isleDown(e.button, e)) return; if (e.button === 0 \|\| …` |
| H77 | 4610 `up` | 第一行 `isleUp(e);` |
| H78 | 4619 `#btnAct` | `try { audio(); } catch (_) { }` 之後 `if (isleBtnAct(e)) return;` |
| H79 | 4912 `act` | `if (RIDE.on \|\| GUI.kind \|\| !W.ready) return; kn = isleActKn(kn);` |

### 3.J 其他檔
| # | 檔 | 改法 |
|---|---|---|
| C3 | caves.js:1446 `introResolve` | `else { CV.c = null; kind = isleIntroKind() \|\| caveRegion(P.x, P.z); if (kind === 'south') kind = 'plain'; }` |
| C4 | caves.js:1571 之後（`introPlan` 的路線分派） | `else if (kind === 'sky') push(isleIntroRoute({ st, eye, rm, hold, route, land, finish, from }));`（A2 回傳路線或 null；null 時開場直接開始，核心的保險在 2.8 會用雲殼換到空島） |
| P1 | components/stations/Pause.tsx:32 | 按鈕文字：`g.isle` →「搭熱氣球回中央平地」、`g.isleAir` →「正在滑翔回去」（disabled） |
| P2 | components/stations/Pause.tsx:112 後 | 開發者工具空島區塊：傳送 7 顆（`tp:P`…`tp:M`、`tp:G`）、跳步 9 顆（`st:0`～`st:8`）、風暴王 4 顆（`boss:0`～`boss:2`、`bwin`）、時間 3 顆、效能數字、重設 |
| T1 | components/stations/game.ts | `State.sky?: SkyState`（2.14）、`Game.isle`、`isleAir`、`isleLive`、`isleSt`、`isle(k: string): unknown`、`ISLE_IDS` |

**合計：** game.js 79 項（約 90 處、多半一行）、caves.js 4 處、map.js 1、story.js 2、page.tsx 2、ci.yml 2、package.json 1、Pause.tsx 2、game.ts 1。

---

## 4. 里程碑與驗收

### 4.0 測試環境（每個 agent 都一樣）
```sh
T=/private/tmp/claude-501/-Users-ming-GitHub-slime/607eff5b-f8d9-4c90-b8b6-68bd7ef346dc/scratchpad/tools
PORT=93xx; NAME=<名字>          # A0 9300、A1 9301、A2 9302、A3 9303、A4 9304、A5 9305、A6 9306、A7 9307、A8 9308（多人測試的第二台用 +10）
$T/brave.sh $PORT $NAME          # 會先等 CPU 降下來；nice 15
node $T/cdp.mjs $PORT nav http://localhost:8812/      # 桌機；手機用 navlow
node $T/cdp.mjs $PORT evalf <測試檔.js>               # 測試檔＝async 函式本體，最後 return 結果
node $T/cdp.mjs $PORT shot $SP/shots/$NAME/<名>.jpg   # 用 Read 看圖
pkill -f -- "--user-data-dir=$SP/brave-$NAME"         # 用完一定關
```
基準（main、含陰影）：桌機出生點 477 次／68.2 萬三角形；LOW 出生點 400 次／32 萬（`$SP/baseline-perf.txt`）。**無頭的 WebGL 是軟體算的，FPS 不算數**，只量次數、三角形、程式數、記憶體與 sky 檔的毫秒。

**共用前導**（每個測試檔都貼在最前面）：
```js
const sl = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 60 && !(typeof W !== 'undefined' && W.ready); i++) { document.querySelector('.lpick')?.click(); await sl(1000); }
if (typeof W === 'undefined' || !W.ready) return { err: 'not ready', errs: window.__errs };
if (TITLE.on) startPlay();
for (let i = 0; i < 60 && (INTRO.on || TITLE.on); i++) { if (INTRO.on && INTRO.t > .4) INTRO.skip = true; await sl(500); }
const meter = async (ms = 2000) => { let n = 0, c = 0, t = 0, cm = 0; const t0 = performance.now();
  await new Promise(res => { const f = () => { const i = W.r.info.render; c += i.calls; t += i.triangles; cm = Math.max(cm, i.calls); n++; performance.now() - t0 < ms ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
  return { calls: Math.round(c / n), callsMax: cm, tris: Math.round(t / n), progs: W.r.info.programs.length }; };
const tp = async (id) => { const n0 = ISLE.swapN; isleDev('tp', id); for (let i = 0; i < 60 && (ISLE.swapN === n0 || ISLE.shell.o > .02); i++) await sl(100); await sl(800); };
const errs = () => (window.__errs || []).slice(0, 8);
```

### 4.1 M0 基礎建設（A0 單獨做，其他人等它）
**交付：** 第 1.2 節 A0 的全部檔案；第 3 節全部掛勾；sky.js 的全部 API（模組沒做的部分回預設值）；測試平台；`isleDev`／`ISLE.dev`；雲殼與換場；`isleSan`、`isleClean`；`scripts/sky-vm.mjs`＋`sky-core.test.mjs`；空殼 `sky-*.js`；`sky-map.js` v1；`app/sky.css` 空殼。

**驗收（全部要過才算 M0 完成）：**
| # | 檢查 | 通過條件 |
|---|---|---|
| M0-1 | 語法 | `for f in public/game/*.js; do node --check $f; done` 全過；`npx tsc --noEmit`（nice）全過 |
| M0-2 | 單元測試 | `node --test scripts/` 全過：`isleSan` 吃 14 種壞資料（tech 8.14 A-2 的清單）不丟例外、結果在 2.14 的範圍內、沒有未知鍵、字串沒有 `< >`；`isleClean` 吃 30 種壞訊息（缺欄位、型別錯、超範圍、多的欄位、超長字串、不認得的 k）不丟例外 |
| M0-3 | 地面不變 | 桌機與 LOW 各跑一次 `$T/baseline.js`：六個點的繪製次數、三角形和基準差 ≤ 2%；`window.__errs` 為空 |
| M0-4 | 傳送上去 | `isleDev('tp', 'P')`：3 s 內 `ISLE.on === true`、`W.cam.layers.mask === 112`、`W.chunks.filter(c => c.visible).length === 0`、`P.ground === true`、`Math.abs(P.y − 120.4) < 0.05`、`W.zoneNow === 'sky'`、霧 near／far ＝ 170／600（LOW 160／420） |
| M0-5 | 站得住、走得動 | 按住 W 1 s：水平移動 ≥ 3 m、`P.y` 還是 120.4、`P.ground`；`ISLE.dev.sweep('P')` 回傳空陣列（測試平台上沒有看不見的牆） |
| M0-6 | 沒有硬切 | `ISLE.dev.log` 記傳送全程：mask 只在 `o ≥ .98` 的格子變；換場那格的前 2 格 `o ≥ .98`；`document.elementFromPoint(畫面中心)` 全程沒有新的 DOM（`#introFade` 也不准出現） |
| M0-7 | 空島模式的預算 | 測試平台上站著 2 s：繪製 ≤ 15、程式數比傳送前多 ≤ 3 |
| M0-8 | 回到地面 | `isleDev('tp', 'G')`：`ISLE.on === false`、mask 1、可見區塊 > 0、霧回 70／260（LOW 170）、2 s 後繪製次數和 M0-3 的同一點差 ≤ 3% |
| M0-9 | 島上存讀檔 | 在 P 上 `save()` → 重新整理（nav）→ 開場結束：`ISLE.on === true`、`Math.abs(P.y − 120.4) < 0.3`、水平差 ≤ 0.5 m；`S.sky` 深等於存檔前 |
| M0-10 | 半空存檔 | 把 `S.pos` 設成 (30, 0, y 130)（雲海上空、沒有表面）再重新整理 → 落在 `S.sky.at` 的安全落點 |
| M0-11 | 舊存檔 | localStorage 放一份沒有 `sky` 的現行存檔 → 載入：`S.sky` 深等於 `isleFresh()`、其他欄位和原 JSON 相同（忽略 `last`）、0 錯誤 |
| M0-12 | 白名單 | `S.papers` 加 `isle_test`、`mural_moon`、`S.own.umb = S.own.bow = true`（`ISLE_OWN` 有登記時）→ 存、讀：都還在；手帳可以放 64 張 |
| M0-13 | 只看 x、z 的系統 | 在 P 上站 60 s：`nearBase(45, BASE.pc[0], BASE.pc[1]) === false`、`S.map` 不變、舞台沒開播、`CV.c === null`、地面的流星不觸發 |
| M0-14 | 多人不壞 | 單人時 `RELAY.isle` 存在；`isleHost`、`isleNet` 吃壞訊息不丟例外（主控台直接呼叫） |
| M0-15 | LOW | M0-4～M0-10 用 `navlow` 再跑一次 |
| M0-16 | 權限 | 非 dev（把 `SlimeCloud.user.dev = admin = false`）呼叫 `isleDev('tp','P')`：人沒動、跳那句 toast |

**M0 測試範本**（`m0.js`）：
```js
// …共用前導…
const out = { LOW, base: await meter() };
ISLE.dev.log(true); await tp('P');
const lg = ISLE.dev.log(false), sw = lg.findIndex(e => e.swap);
out.swap = { at: sw, pre: lg.slice(Math.max(0, sw - 2), sw).map(e => e.o), maskChangesOutsideWhite: lg.filter((e, i) => i && e.mask !== lg[i - 1].mask && e.o < .98).length };
out.sky = { on: ISLE.on, mask: W.cam.layers.mask, vis: W.chunks.filter(c => c.visible).length, y: +P.y.toFixed(2), ground: P.ground, zone: W.zoneNow, fog: [W.scene.fog.near, W.scene.fog.far] };
const x0 = P.x, z0 = P.z; KEYS.add('KeyW'); await sl(1000); KEYS.delete('KeyW'); await sl(400);
out.walk = { d: +Math.hypot(P.x - x0, P.z - z0).toFixed(2), y: +P.y.toFixed(2), ground: P.ground, blocked: ISLE.dev.sweep('P').length };
out.skyM = await meter();
await tp('G'); await sl(2000);
out.back = { on: ISLE.on, mask: W.cam.layers.mask, vis: W.chunks.filter(c => c.visible).length, fog: [W.scene.fog.near, W.scene.fog.far], m: await meter() };
out.errs = errs(); return out;
```
存讀檔分兩段：`m0-save.js`（`await tp('P'); save(); return S.sky;`）→ 再 `nav` 一次 → `m0-load.js`（前導後 `return { on: ISLE.on, y: P.y, sky: S.sky, errs: errs() }`），比對兩次的 `S.sky`。

### 4.2 M1 功能模組（M0 之後 A1～A8 同時開工）
每個模組都要過：**語法、自己的單元測試、桌機＋LOW 各一次無頭測試、`window.__errs` 為空、自己的繪製配額（2.18）**。下面是各模組額外的驗收與測試範本。

#### A1 世界（sky-world.js、sky-map.js）
| # | 檢查 | 通過條件 |
|---|---|---|
| W-1 | 六座島＋展望浮石的表面 | 每座 `tp` 之後 `P.ground`、`ISLE.cur === id`；`ISLE.dev.sweep(id)` 被擋的點都在障礙物（欄杆、掩體、建築）0.5 m 內 |
| W-2 | 橋 | 照 `S.sky.br` 長段數；壞掉的段走不過去、修好的段坡度 ≤ 0.42（石階 ≤ 0.54）、兩側雲邊 +0.5 m 擋得住走、跳得過；`bot` 都有給（地面的人走到橋正下方不會被擋） |
| W-3 | 精細度 | 照 map.md 2.11 東線、西線傳送序列走一遍：L2 同時 ≤ 2、同一座兩次開關間隔 ≥ 2 s；`ISLE.dev.isolate(id)` 量每座 L2 ≤ 16 次（LOW 8）／10,000（LOW 5,000）三角形 |
| W-4 | 剪影 | 地面模式：1 次繪製、≤ 600 三角形、`fog === false`；從出生點抬頭（pitch 1.0）、火山口緣、燈塔前、冰晶塔前各截一張（一般、LOW）都看得出島的形狀 |
| W-5 | 雲海 | 剪綵廣場平視每 45° 截一張：看不到圓盤邊緣；薄雲區看得到地面（俯瞰貼圖由 A2 給，先用測試色） |
| W-6 | 牌子 | map.md 2.13 每一塊在 3／6／12 m 各截一張（`ISLE.dev.shot('sign:<名>:<距離>')`）：字完整、沒被擋、沒被擠扁 |
| W-7 | 30 秒一個地點 | 東線、西線每個 ★ 都有東西（看得到的、按得到的或會動的） |
| W-8 | 彩虹 | 白天從觀虹台 (−42, −10) 往 306° 看霧池截圖：看得到彩虹（一般、LOW） |
| W-9 | 預算 | ①～⑤ 情境裡 A1 自己的部分 ≤ 39／23 次 |
```js
// w1.js：每座島的表面、精細度、預算
const r = {};
for (const id of ['P', 'R', 'W', 'B', 'S', 'M']) { await tp(id); r[id] = { y: +P.y.toFixed(2), ground: P.ground, cur: ISLE.cur, lod: Object.assign({}, ISLE.lod), near: ISLE.near, blocked: ISLE.dev.sweep(id).length, m: await meter(1500) }; }
return { r, errs: errs() };
```

#### A2 熱氣球（sky-ride.js）
| # | 檢查 | 通過條件 |
|---|---|---|
| R-1 | 開張 | `S.sky.ul = 1`、人站在站台 30 m 內看著它：帆布掀開、光柱立起來，不跳 toast；`ISLE_LIVE === false` 時一般帳號看不到開張 |
| R-2 | 上升 | 第一次約 20 s、不能快轉；`ISLE.dev.log` 全程：mask 1 → 17（y ≥ 60）→ 112（只在雲殼 ≥ .98 連續 2 格之後）；換場那格吊籃底 y 在 95～99 m |
| R-3 | 分段載入 | 上升期間每格 `jobMs ≤ 4`（LOW 3，雲殼全白的格子除外）；上升前後 `QL.lvl` 不變、`DRS.k ≥ 上升前 × 0.85`；`W.r.info.programs.length` 抵達後 10 s 和開機後比 ≤ +16，第二次上升 +0 |
| R-4 | 閘門 | 人為把佇列塞滿（`isleJob('slow', function* () { for (;;) yield; })` 5 s）：熱氣球在雲裡停住、燃燒器點火，沒有載入畫面；拿掉後繼續 |
| R-5 | 俯瞰貼圖 | 一般版一局拍 1 次（`stats().cap.n === 1`）；`WEBGL_lose_context` 掉了再恢復 → 2 次、雲海下的地面恢復；LOW 用頂點色畫布（不拍） |
| R-6 | 下降與回家 | 島上按「搭熱氣球回中央平地」：鏡頭飛進吊籃、約 11 s 下降、落地後 mask 1、霧回地面、可見區塊 > 0 |
| R-7 | 中途重新整理 | 吊籃 y 50 m 時重新整理 → 站台南側 (16.0, 21.5)；y 110 m 時 → 碼頭頭 (17.0, 31.5, 120.4) |
| R-8 | 開場 | 存在島上重新整理：開場走 `'sky'` 路線（穿雲時用雲殼、`#introFade` 不出現）、終點殘差 `INTRO.res.deg < 0.1` |
| R-9 | 減少動態 | `RM()` 時按住跳過：雲殼 0.3 s 包住 → 抵達前 1 s → 散開 |
| R-10 | 畫面中央 | 上升、抵達、下降全程 `elementFromPoint(畫面中心)` 沒有新 DOM（`#rideFF` 圓鈕不在中央） |
```js
// r2.js：上升全程記錄
S.sky.ul = 1; P.x = 17.7; P.z = 20.5; P.y = G(P.x, P.z, 1); P.vy = 0; await sl(500);
ISLE.dev.log(true); ISLE.mod.ride.api.board();
await ISLE.dev.wait(() => !RIDE.on && ISLE.on, 60000);
const lg = ISLE.dev.log(false), sw = lg.findIndex(e => e.swap);
return { n: lg.length, swapY: sw >= 0 ? lg[sw].y : null, pre: lg.slice(sw - 2, sw).map(e => e.o), jobMax: Math.max(...lg.filter(e => e.o < .98).map(e => e.jobMs || 0)), ql: QL.lvl, drs: DRS.k, progs: W.r.info.programs.length, errs: errs() };
```

#### A3 移動（sky-move.js）
| # | 檢查 | 通過條件 |
|---|---|---|
| V-1 | 上升氣流 | U1 從底托到頂約 4.0 s、U2 約 2.2 s；頂端起跳最高 +3.9～4.2 m（≤ 9 m 硬限制）；按住空白鍵不連跳 |
| V-2 | 雲朵傘 | 平飛滑翔比 3.9～4.1（量 10 s）、**任何情況 ≤ 5.0**；低頭俯衝滑翔比約 1.75；傘開著不能捏、不能拉弓；第一人稱的傘平視時不擋任何牌子 |
| V-3 | 終端速度 | 沒開傘從 y 200 掉 3 s：`P.vy` 從不小於 −20 |
| V-4 | 被雲接住 | 沒開傘、腳低於 y 100 → 演出（看得到、可以轉頭、不能走）→ 回 `S.sky.at` 的安全落點；在氣流裡永遠不觸發；開著傘穿過雲海＝回地面（雲殼換場） |
| V-5 | 守關 | map.md 2.8 表 A 每一列到得了、表 B 每一列到不了（用實際參數重跑 `$SP/mapcalc/extra.py`，再用步 1、步 2 的存檔實機各試一次） |
| V-6 | 邊界風 | 雲海上方往外飛：切比雪夫 84 m 起被推回、98 m 全力；雲海以下 50～70 m；不會落到山脊或還沒解鎖的區 |
| V-7 | 滑回地面 | 從下山跳台起跳低頭 30° 一路飛：約 33 s 落在中央平地；途中 `ISLE.air`、存檔位置是站台南側；空的熱氣球從身旁降下去 |
| V-8 | 手機 | `navlow`：按住跳躍鍵＝撐傘（`IN.jumpHold`）、放開收傘；拖曳轉視角不受影響 |
```js
// v1.js：氣流與傘的手感數字
await tp('P'); isleDev('own', 'umb');
P.x = 30; P.z = 42; P.y = G(30, 42, 121); P.vy = 0; const t0 = performance.now(); let top = 0;
await ISLE.dev.wait(() => { top = Math.max(top, P.y); return P.y > 135; }, 8000);
const rise = (performance.now() - t0) / 1000;
// 從頂端往東飛 10 s 量滑翔比
P.yaw = -Math.PI / 2; KEYS.add('KeyW'); KEYS.add('Space'); const a = { x: P.x, y: P.y }; await sl(10000); KEYS.clear();
return { rise, gr: +(Math.hypot(P.x - a.x) / Math.max(.01, a.y - P.y)).toFixed(2), vmin: ISLE.mv.vmin, errs: errs() };
```

#### A4 史萊姆（sky-slimes.js）
| # | 檢查 | 通過條件 |
|---|---|---|
| L-1 | 種類 | `SPECIES.indexOf(SP.moonl) === 14`、`cloud`／`rainbow`／`chime` 在 15～17；`GOAL.species === 18`；`unlockedSpecies()` 沒有空島種；週末市集的稀有凝膠不輪到空島種 |
| L-2 | 數量 | 每座島的上限照 slimes.md 表 5-3；任何時候 `W.slimes.filter(s => s.sky && s.m.visible).length ≤ 8`（LOW 5）；身體三角形 1,344（LOW 720）、`castShadow === false` |
| L-3 | 只在本機 | 開房間（房主）60 s 內攔截 `sl` 訊息：沒有任何 `s.sky` 的 id；客戶端變鏡像時空島史萊姆不被丟掉 |
| L-4 | 捏法 | 雲朵（風柱裡慢慢捏）、雲圈、彩虹（背對太陽、站對位置）、風鈴（從長到短）、月光（站著別動）各走一次，凝膠數照表 5-9a；吸取器不加成 |
| L-5 | 每日上限 | 雲朵 30、彩虹 12、風鈴 3 題；任務還缺的份數不受上限；換日用 `localDay()` |
| L-6 | 經濟 | 售價照表 5-10c；虹片放上裝飾桌扣存量、拿下來還；`S.sky.sl` 讀檔範圍正確 |
| L-7 | 合奏 | 兩個分頁（見 4.4）在風鈴島：一人捏上半、一人捏下半，兩邊都拿到凝膠 |
```js
// l2.js：同時可見與面數
await tp('R'); await sl(3000);
const v = W.slimes.filter(s => s.sky && s.m.visible), b = v[0] && v[0].m.userData.body;
return { vis: v.length, all: W.slimes.filter(s => s.sky).length, tris: b ? b.geometry.attributes.position.count / 3 : 0, shadow: b ? b.castShadow : null, idx: SPECIES.indexOf(SP.moonl), goal: GOAL.species, m: await meter(), errs: errs() };
```

#### A5 弓（sky-bow.js）
| # | 檢查 | 通過條件 |
|---|---|---|
| B-1 | 取得 | `S.sky.st = 0` 時武器店看得到弓（不是空格）、結帳時鐵伯說 later；`st ≥ 1` 後城市與雲朵商店都買得到、同價 ¥1,500；買了重新整理還在；不走氣球木箱 |
| B-2 | 操作 | 桌機：R 拿出／收起、按住左鍵拉、放開射、右鍵取消；手機：弓鍵、手掌鍵按住拉、拖曳瞄準、放開射；沒買弓時 R、弓鍵都不出現（練習弓除外） |
| B-3 | 彈道 | 照 boss-p1.md 5.4.1 的常數：拉滿 12 m、24 m、40 m 的靶各射 10 箭，命中率符合 5.5 的目標；箭池 24（LOW 10）支循環、不新建網格 |
| B-4 | 輔助瞄準 | 手機預設「大」、桌機預設「小」；設定能改 |
| B-5 | 預算 | 平常 ≤ 3 次；拉弓中 `ISLE.fovAdd` 變小、放開回來 |
| B-6 | 限制 | 傘開著、捏東西、介面開著不能拉弓；地面不能拉弓 |

#### A6 風暴王（sky-boss.js）
| # | 檢查 | 通過條件 |
|---|---|---|
| K-1 | 召喚 | `isleDev('boss', 1)`：3 s 內人在台心、第二階段開打；平常搖風暴鈴召喚（沒有弓時鈴不響、氣球師傅的提示出現在世界裡） |
| K-2 | 預算 | 戰鬥中 A6＋A5 的部分 ≤ 12（LOW ≤ 10）次；同場攻擊物件 ≤ 6（單人）／8（多人）；粒子 ≤ 120（LOW 30） |
| K-3 | 時長 | 照 boss-p2.md 5.12.4 的目標值（單人一般型平均時長、陪伴模式時長）用 `isleDev('boss', …)` 的記錄核對 |
| K-4 | 不懲罰 | 泡泡用完 → 被雲接住送回台緣、從存檔點的階段重來；連輸 2 次自動開陪伴模式；不扣錢、不扣東西 |
| K-5 | 打贏 | 放晴演出 8 s 不搶鏡頭；`S.sky.boss.done = 1`、`core = 1`；雲橋③從玩家面向的那側一段一段接上（A1 的 `stepRebuild`） |
| K-6 | 多人 | 兩個分頁：房主與客人的 `hp`、`ph` 不一致連續 ≤ 0.5 s；客人偽造 `{t:'isle', k:'boss', hp:0}` 不影響；客人 1 s 送 10 次 `isleH hit` 房主最多算 2 次；兩人都在台上打贏，兩邊重新整理都有 `done` 與核心（朋友打贏也算，D6） |

#### A7 任務（sky-quest.js）
| # | 檢查 | 通過條件 |
|---|---|---|
| Q-1 | 跳步 | `isleDev('st', n)`，n＝0～8，各重新整理一次：狀態等於 quest.md 的狀態表；重新整理後一樣；0 錯誤 |
| Q-2 | 交材料 | 雲朵磚模放 1 份長 1 段（`A1.bridgeGrow`）；交材料只能按數字或點卡（E 不交出東西）；第 10 段接上的演出 |
| Q-3 | 目標列 | 每個步驟的目標文字、指向（quest.md 6.4）；人在地面、目標在島上 → 星標指熱氣球站；人在島上 → 星標高度跟著島（不在地面） |
| Q-4 | 氣球師傅 | 站在雲朵商店；賣傘（錢不夠先借）、弓、雲朵零件包；對話卡照 `hospitalAct`（game.js:10387）；不跳卡片 |
| Q-5 | 博物館 | 每一階段的建築「看見才演」；展台放作品（9 格）、照片牆、留言簿（8 句固定）；圓廳外不畫內部 |
| Q-6 | 夜晚 | 月亮貼片在 SUN_D 方向、剪綵廣場 pitch 0.65 時月亮在穹頂上方；空島的流星許願、雲港信箱；地面的流星彩蛋在島上不觸發 |
| Q-7 | 開館典禮 | 步 7＋`S.moon.b` → 下一個黃昏開始；剪綵、大合照；結束時同時設 `S.done`、`S.dreamSeen = 1`（dreamPump 不再演一次）；舊存檔的地面招牌改回「展示場」 |
| Q-8 | 多人 | 兩個分頁：一起修橋各放 5 份兩邊都修好；留言簿簽名；一起剪綵 |
| Q-9 | 預算 | 情境 ④、⑤ ≤ 上限 |

#### A8 介面
| # | 檢查 | 通過條件 |
|---|---|---|
| U-1 | 型別與語法 | `npx tsc --noEmit`（nice）全過 |
| U-2 | 筆記本空島頁 | 手寫字型 `"Slime Hand"`；走過的格子、島名、橋、自己的位置；截圖（桌機、手機）字沒被擋、沒擠扁 |
| U-3 | 圖鑑 | `isleLive` 時多一組「空島」（3 種＋月光沿用）、夢想清單換成「博物館工程」唯讀四行、沒有「完成夢想」按鈕；`isleLive === false` 時和現在一模一樣 |
| U-4 | 任務板、展台、留言簿 | 從世界裡的物件打開（鏡頭推近那個面）、不在畫面中央跳卡片；別人寫的字一律 `textContent` |
| U-5 | 手帳 | 裝備多傘、弓兩行（`st ≥ 1` 或擁有才出現）；新紙（`pc_sky`、`isle_plan`、`isle_storm`、`fest`、`sk_sky`）畫得出來；操作說明有傘、弓（有才出現） |
| U-6 | 裝飾與網購 | 虹片按鈕顯示存量；網購看不到雲朵零件包 |
| U-7 | 世界照動 | 打開每一頁，間隔 3 s 截兩張：介面外的區域（氣流光柱、雲海）有變化 |

### 4.3 M2 整合（主控）
1. 依 5.2 的順序把各模組的成果合在同一個 worktree（本來就是同一個資料夾，不用搬檔；只要確認沒有人動了別人的檔案：`git status` ＋ `git diff --stat` 對照 1.2 的表）。
2. 每合一個模組，跑一次 M0-3、M0-4、M0-8、M0-9（回歸）。
3. 全部合完：2.18 的五個情境（一般、LOW）各量 120 格，平均與最大值都 ≤ 上限；`ISLE.dev.stats().mem` 幾何 ≤ 10／5 MB、貼圖 ≤ 12／4 MB；sky 檔每格 ≤ 1.0／2.5 ms。

### 4.4 M3 總驗收與上線前
1. tech 8.14 的 A～I 全部（本文 4.1、4.2 已涵蓋的不重複）。
2. 多人兩分頁（PeerJS 公共伺服器能不能用**待確認**；不能用就標手動）：
```sh
$T/brave.sh 9400 host; $T/brave.sh 9410 guest
node $T/cdp.mjs 9400 nav http://localhost:8812/; node $T/cdp.mjs 9410 nav http://localhost:8812/
node $T/cdp.mjs 9400 evalf mp-host.js   # 前導 → 開房間 → return NET.room
node $T/cdp.mjs 9410 evalf mp-guest.js  # 前導 → 用房號加入 → 傳送到雲港 → 等 5 s → return { y: P.y }
node $T/cdp.mjs 9400 eval "const a=[...AV.values()][0]; return a && a.g.position.y"   # 和客人的 P.y 差 ≤ 0.2 m（G-1）
```
3. 代入感：上升、抵達、換場、傳送、典禮各錄一次 10 fps 截圖，人工確認沒有硬切、沒有中央卡片、牌子字完整。
4. 手寫字型子集重跑（`scripts/hand-font.py`，要先下載字型，**先問使用者**）。
5. `ISLE_LIVE = true`（A0 改一行）→ 一般帳號從新存檔玩到步 1（解鎖條件、站台開張、第一次上升）。
6. 主控提交（commit 訊息照「第 5 堂 <題號> <內容>」的格式）。

---

## 5. 風險與順序

### 5.1 相依關係
```
M0（A0：sky.js 核心＋全部掛勾＋測試平台＋sky-map.js v1）
 │
 ├─ A1 世界 ──────────┐（真的島取代測試平台；其他人不用等，測試平台照樣能測）
 ├─ A2 熱氣球 ────────┤（需要 A1 的工作佇列項目才看得出分段載入；先用假工作測閘門）
 ├─ A3 移動 ──────────┤
 ├─ A4 史萊姆 ────────┤（月光之巔的個體要 A1 的月光草地座標：先用 ISLE_MAP）
 ├─ A5 弓 ────────────┼─ A6 風暴王（要 A5 的 addTarget；A5 沒好前用主控台假箭測）
 ├─ A7 任務 ──────────┤（要 A1.bridgeGrow、A2.board、A4.give：都用 ?. 容忍缺席）
 └─ A8 介面 ──────────┘（只吃 isleUi 的 JSON：先用 A0 在 2.16 給的範例資料畫）
 │
M2 整合 → M3 總驗收
```
- **必須先有：** M0（全部人等它）。M0 內部的順序：sky-map.js v1 → sky.js 常數與登記 → 存檔（H01～H05、isleSan）→ 載入（page.tsx、空殼）→ 世界與圖層（H27～H31、雲殼、isleSwap、測試平台）→ 移動（H34～H47）→ 只看 xz（H48～H52、C1、C2、M1、S1）→ 史萊姆（H53～H64）→ 多人（H65～H67）→ 開發者與目標（H68～H74、P1、P2）→ 輸入（H75～H79）→ 開場（C3、C4）→ 測試。
- **可以完全平行：** A1、A2、A3、A4、A5、A7、A8 在 M0 之後同時開工；A6 可以同時開工，但「被箭打」的部分要等 A5 的 `addTarget`（先做浮著、核心外露、泡泡、被接住）。
- **合併順序（M2）：** A1 → A3 → A2 → A4 → A5 → A6 → A7 → A8。理由：世界先到位，其他模組的截圖才有意義；移動先於熱氣球（傘穿雲海也會換場）；任務線最後（它依賴所有人）。

### 5.2 共用資料放哪裡
| 資料 | 放哪 | 負責 | 規則 |
|---|---|---|---|
| 島的座標、大小、高度、橋、氣流、風暴台、熱氣球站、雲海、安全落點、邊界風 | `sky-map.js` 的 `ISLE_MAP`（附錄 A） | M0：A0 照抄 map.md 表 2-1、2-4、2-5、2-6、2.4、2.5、2.8；之後 A1 | 其他模組**只讀**；要改座標寫需求給 A1；改了任何座標要重跑 `$SP/mapcalc/layout.py` 與 `extra.py`（map.md 檔頭） |
| 每座島內部的點（P1～P12、R1～R6…）、牌子表 | `sky-map.js` 的 `ISLE_MAP.spots`、`ISLE_MAP.signs` | A1 | M0 先放空物件；A1 照 map.md 2.9、2.13 補；A7 讀 `spots`（磚模、材料架、任務板的位置） |
| 移動常數 `ISLE_MOVE` | sky-move.js | A3 | 別人不讀（要的值用 API） |
| 弓常數、風暴王常數 | sky-bow.js、sky-boss.js | A5、A6 | 同上 |
| 任務的材料表 `ISLE_REQ`、目標文案 | sky-quest.js | A7 | 同上 |
| 存檔欄位 | 各模組 `save.keys` | 2.14 的負責人 | 欄位語意以負責機制的那一段為準 |

### 5.3 風險表
| 風險 | 影響 | 對策 | 誰 |
|---|---|---|---|
| sanitize 暫時死區（`isleSan` 碰到 game.js 後面才宣告的東西） | **玩家整份存檔被當壞檔、開新遊戲** | 1.3 的表；`isleSan` 整段 try/catch；M0-2 的單元測試在 `node:vm` 裡**不給** `OWN`、`PAPERS`、`nStr`、`localDay` 跑，用到就失敗 | A0、各模組的 `save.san` |
| 新的空殼檔沒建、page.tsx 讀不到 | 整頁掛掉 | M0 先建空殼；M0-1 跑 `tsc` | A0 |
| 自動畫質只降不升（game.js:10565） | 建島那幾秒掉幀，這一局永久降一級 | 工作佇列每格清 `QL`、設 `DRS.skip`；R-3 驗收 | A0、A2 |
| 光源沒開第 4～6 層 | 材質整批重編、上島卡一下 | 核心 build 與每次 isleSwap 都 `enable`；B-4（程式數）驗收 | A0 |
| `compile()` 不編陰影深度著色器 | 第一次看到島的陰影卡一下 | 換場那格（雲殼全白）真的畫一格含島陰影的畫面（照 taxiWarm，game.js:9092） | A2 |
| 只看 x、z 的判斷漏掉（33＋21 處 `Math.hypot(P.x …)`） | 島上誤觸發地面的事 | 島放在安全區（切比雪夫 ≤ 66 m、避開洞口與月光隧道）；M0-13、B-7（不被吸進山洞）；新發現的走 5.4 | A0、A1 |
| 雲殼與霧不夠白 | 換場那格看得到兩個世界疊在一起 | D3 條件；M0-6、R-2 用記錄驗證 | A0、A2 |
| 牌子被擋或裁切 | 使用者固定要求 | 只用 `textSprite`；W-6 每塊三個距離截圖 | A1 |
| 頭像 15 個網格 | 7 位朋友就 119 次繪製 | H67 合併；島上最多畫 3／2 位 | A0 |
| 空島種 zone 用 forest 的副作用 | 進養殖槽、巨型史萊姆、流行色、訂單、市集、工廠 | H13、H22、H24；L-1 驗收 | A0、A4 |
| 多人訊息被偽造或灌爆 | 風暴王血量被改、房主卡住 | `isleClean` 綱要、房主才能發的小類、每人每秒 20 則；K-6 | A0、A6 |
| 預算超出 | 手機掉幀 | 2.18 的配額；每個模組自己的驗收先過，M2 再量情境 | 各模組 |
| 讀檔時人在島上、開場路線怪 | 開場飛到 150 m 高的眼睛 | C3、C4＋A2 的 `'sky'` 路線；沒有路線時核心用雲殼保險 | A0、A2 |
| PeerJS 公共伺服器在無頭測試裡連不上 | 多人自動測試做不了 | 標手動；單元測試先保證 `isleClean`／`isleHost` 的邏輯 | 各模組 |
| 行號跑掉 | 掛勾貼錯位置 | A0 由下往上改、每項 `node --check`；M0 之後 game.js 凍結 | A0 |

### 5.4 追加掛勾流程（M0 之後）
1. 功能 agent 寫需求給主控：要在哪個函式、為什麼、建議的一行片段、不加會怎樣。
2. 主控交給 A0（或主控自己做）在 game.js 加，**仍然只是一行轉給 sky.js 的新 `isle*` 函式**；A0 在 sky.js 加對應的分派與預設值；跑 M0-1、M0-3、M0-4 回歸。
3. 通知所有 agent 新掛勾的名字與時機（更新本文第 3 節）。

---

## 附錄 A　`sky-map.js` v1（A0 照抄，之後歸 A1）
出處：map.md 表 2-1（島）、2-4（橋）、2-5（氣流）、2-6（風暴台）、2.4（雲海）、2.5（熱氣球站）、2.8（安全落點）、move.md 4.0（邊界風）。座標是世界公尺；y 是絕對高度（中央平地地面 0.4 m）。
```js
'use strict';
/* ============================================================
   第 5 堂空島：地圖資料（只有資料，沒有程式）。座標照 map.md 的 v6 配置（離線腳本驗算過：
   $SP/mapcalc/layout.py v6.json、extra.py）；改任何座標要重跑兩支腳本，確認滑翔守關表（map.md 2.8 表 B）還成立。
   負責：A1 世界（M0 由 A0 建第一版）。其他檔案只讀。
   ============================================================ */
const ISLE_MAP = {
  v: 1, // 資料版本
  sea: { y: 100, thick: 6, r: 640, rLow: 460, // 雲海頂面 y、厚度、圓盤半徑（tech 附錄 A-1：690 會超過鏡頭 far）
    thin: { c: [2, 12], r: 30, op: .35, edge: 8 },   // 薄雲區：望遠鏡看工坊的視線從這裡穿過
    hole: { c: [17.7, 17.7], r: 10 },                 // 厚雲區：熱氣球上升軸（不透明度 1、優先）
    dock: { c: [17.7, 20.0], r: 9, y0: 92, y1: 104 } }, // 碼頭雲：從地面看得到熱氣球鑽進去（0＋5 層）
  isles: { // 中心、外框半軸、主面 y、底尖 y、可走包圍盒 [x0, z0, x1, z1]、第幾步開放、安全落點 [x, z, y]
    P: { name: '雲港', c: [16, 42], a: [15, 12], y: 120.4, tip: 106.4, box: [1, 30, 31, 54], open: 1, safe: [17.0, 31.5, 120.4] },
    n: { name: '展望浮石', of: 'P', c: [36, 50], a: [3, 3], y: 131.4, tip: 127.4, box: [33, 47, 39, 53], open: 1 },
    R: { name: '雲朵牧場', c: [-42, 34], a: [21, 17], y: 140.4, tip: 124.4, box: [-63, 17, -21, 51], open: 1, safe: [-26, 36, 134.3], east: 132.4, hill: [-52, 26, 142.4] },
    W: { name: '彩虹瀑布島', c: [-48, -16], a: [15, 14], y: 150.4, tip: 134.4, box: [-63, -30, -33, -2], open: 3, safe: [-47, -3.5, 150.4], pool: [-51.7, -17.1, 149.4, 6], view: [-42, -10, 154.4], spring: [-45, -25, 158.4], cave: [-57.5, -23.0, 146.4] },
    B: { name: '風鈴島', c: [47, -10], a: [14, 13], y: 160.4, tip: 132.4, box: [33, -23, 61, 3], open: 2, safe: [47.5, 1.0, 138.4], foot: 138.4, maxY: 163.0 },
    S: { name: '風暴台', c: [40, -52], a: [14, 14], y: 160.4, tip: 152.4, box: [26, -66, 54, -38], open: 2, safe: [43.0, -41.0, 160.4] },
    M: { name: '月光之巔', c: [-4, -38], a: [22, 22], topA: [18, 14], topRot: 36, y: 210.4, tip: 140.4, box: [-26, -60, 18, -16], open: 3, safe: [-11.0, -43.1, 210.4], foot: 164.4, moonDeck: [-9.8, -19.1, 187.4], dome: [2.0, -33.6, 224.4] },
  },
  bridges: { // 中心線轉折點 [x, z, y]（Catmull-Rom 平滑）、可走寬、壞掉時的段數（0＝一開始就通）、第幾步通
    rb:    { name: '牧場橋', from: 'P', to: 'R', w: 3.2, seg: 0, open: 1, pts: [[1.0, 43, 120.4], [-5, 48, 123.5], [-12, 47.5, 126.4], [-18, 42, 129.6], [-21.2, 36, 132.4]] },
    b1:    { name: '雲橋①', from: 'P', to: 'B', w: 3.2, seg: 10, open: 2, pier: [42, 24, 127.8, 3], pts: [[26, 33, 120.4], [34, 29, 124.0], [42, 24, 127.8], [48.5, 17, 131.8], [51, 9, 135.2], [48, 2, 138.4]] },
    b2:    { name: '雲橋②', from: 'R', to: 'W', w: 3.2, seg: 12, open: 3, pts: [[-42, 17, 140.4], [-38, 11, 143.3], [-37, 4, 146.1], [-41, -1, 148.6], [-47, -2, 150.4]] },
    sw:    { name: '風暴台步道', from: 'B', to: 'S', w: 4.0, seg: 0, open: 2, pts: [[46.5, -22.9, 160.4], [43.6, -38.5, 160.4]] },
    b3:    { name: '雲橋③', from: 'S', to: 'M', w: 3.2, seg: 0, open: 6, pts: [[26.6, -47.8, 160.4], [16.5, -44.5, 164.4]] },
    cliff: { name: '崖壁步道', from: 'B', to: 'B', w: 2.0, seg: 0, open: 2, pts: [[48, 2.0, 138.4], [57, -1.0, 142.0], [38, -3.5, 149.4], [56, -7.0, 156.6], [46, -12.0, 160.4]] },
    stair: { name: '登頂石階', from: 'M', to: 'M', w: 2.2, seg: 0, open: 3, pts: [[16.5, -44.5, 164.4], [16.5, -33.1, 170.2], [10.7, -23.5, 175.9], [0.9, -18.4, 181.7], [-9.8, -19.1, 187.4], [-18.4, -25.2, 193.2], [-22.6, -34.6, 198.9], [-21.2, -44.5, 204.7], [-15.1, -52.2, 210.4]] },
  },
  drafts: { // 上升氣流：中心、觸發半徑（觸控 +0.8）、底 y、頂 y、上升速度 m/s、第幾步開放
    U1: { c: [30, 42], r: 3.5, y0: 120.4, y1: 135.4, u: 4, open: 1 },
    U2: { c: [-44, 46], r: 3.0, y0: 140.4, y1: 148.4, u: 4, open: 1 },
    U3: { c: [-54, 42], r: 3.0, y0: 140.4, y1: 148.4, u: 4, open: 1 },
    U4: { c: [-50, 30], r: 3.0, y0: 140.4, y1: 148.4, u: 4, open: 1 },
    U5: { c: [-59, -8], r: 3.5, y0: 150.4, y1: 165.4, u: 4, open: 3 },
    U6: { c: [-14, 2], r: 5.0, y0: 110.0, y1: 222.4, u: 6, open: 3, both: 1 }, // 通天風柱：步 3 前睡著（細白絲、不托人）；0＋4 層
  },
  storm: { c: [40, -52], r: 14, y: 160.4, wall: [1.2, 1.0], // 風暴台：台心、半徑、台面、軟雲牆（高、厚）
    south: { az: 165, w: 4, c: [43.6, -38.5] }, west: { az: 252.5, w: 3.2, c: [26.6, -47.8] }, // 南入口、西口（打贏前是牆）
    cover: [[44.9, -56.9], [44.9, -47.1], [35.1, -47.1], [35.1, -56.9]], coverR: 1.6, coverH: 2.4, // 4 個雲丘掩體
    bell: [44.9, -40.5], arc: { r: [24, 30], az: [300, 120], y: [170.4, 173.4] } },               // 風暴鈴、風暴王的空域（經過北、東的 180°）
  station: { c: [17.7, 17.7], y: 0.4, r: 4.5, clear: 8, wreath: 7, sign: [14.0, 20.6], // 熱氣球站：中心、地面、平台半徑、清空植被、降落花圈、站牌
    dock: [17.7, 22.4, 120.6], pier: [[17.4, 30.0], [17.7, 24.2]],                        // 吊籃停靠點、碼頭棧橋
    safeG: [16.0, 21.5, 0.55], safeS: [17.0, 31.5, 120.4] },                              // RIDE.safe：穿雲前／後（A18）
  wall: { sea: [84, 98, 9], valley: [50, 70, 10] }, // 邊界風 [開始, 全力, m/s]，切比雪夫距離（move.md 4.0）
  lim: { cheb: 66, gr: 5.0, jumpExtra: 9 },          // 硬限制：可走面切比雪夫上限、滑翔比上限、氣流裡起跳額外高度上限（map.md 2.8）
  spots: {},  // 每座島內部的點（map.md 2.9）：A1 補
  signs: [],  // 牌子（map.md 2.13）：A1 補
};
```

## 附錄 B　sky.js 骨架（A0 的起點）
```js
'use strict';
/* ============================================================
   第 5 堂：空島（核心）。圖層：4＝空島本體、5＝空島模式的天（雲海、遠雲、月亮）、6＝俯瞰地形。
   （A0 寫完整的檔頭：模式切換、雲殼換場的條件（D3）、存檔的暫時死區、每格順序、效能預算、和各模組的分工）
   最上層只放常數、登記表與函式；isleFresh／isleSan 在 game.js:244 讀檔時就會被呼叫，只能用自己的常數、clamp、SP、nmSan。
   game.js 呼叫的 isle* 都自己包 try/catch：出錯時回「不在空島」的預設值，不讓整格停掉、不讓存檔被當壞檔。
   ============================================================ */
const ISLE_SPECIES = [], ISLE_LOOK = {}, ISLE_DECO = {}, ISLE_PACKS = {}, ISLE_QUIRK = {}, ISLE_OWN = {}, ISLE_PAPERS = {}; // 載入時各模組登記，game.js 宣告字面值時展開
const ISLE_MODS = [];                                     // 已登記的模組（依 order 排序）
const ISLE = { on: false, hideGround: false, high: false, air: false, cur: null, at: 'P', safe: null, near: null, lod: {}, shell: { o: 0, white: 0 }, swapN: 0, mv: null, fovAdd: 0, mod: {}, isles: {}, dev: {}, stats: {} };
function isleModule(name, def) { /* 登記、依 order 排序、檢查 slime/input/ride 只能一個 */ }
function isleAddSpecies(list) { /* … */ } // isleAddLook／isleAddDeco／isleAddPack／isleAddQuirk／isleAddOwn／isleAddPaper 同
function isleFresh() { /* 核心欄位＋各模組 save.fresh() */ }
function isleSan(o, s, okP, fixP) { try { /* 2.14 */ } catch (e) { console.warn('空島存檔修正失敗，改用預設', e); return isleFresh(); } }
// isleEnv／isleMoveBegin／isleMoveEnd／isleSavePos／isleSlime*／isleHit／isleLabel／isleHoldT／isleFeat／isleJelly／isleSlice／isleDecoUse／isleSpawnSlimes／
// isleKey／isleDown／isleUp／isleBtnAct／isleActKn／isleBusy／isleObjective／isleRoute／isleTopics／isleRideStep／isleRideAbort／isleHome／isleIntroKind／isleIntroRoute／
// isleHost／isleNet／isleClean／isleSend／isleDev／isleCmd／isleUi／isleCover／isleWant／isleFlash／isleSwap／isleRefresh／isleBand／isleScope／isleJob／
// isleIsland／isleSurface／isleStrip／isleG／isleAt／isleCol／isleSafe／isleObj／isleSign／isleInter／islePrewarm／isleErr
(() => {
  regionBuild(() => isleBoot());   // 光源開第 4～6 層、RAY.layers.enable(4)、RELAY.isle、SONGS.sky、ZSK.sky、各模組 build、測試平台、讀檔落點修正、暖機
  regionStep((dt, t) => { try { isleStep(dt, t); } catch (e) { isleErr(e); } });
})();
```

---

## 附錄 C　M0 實作紀錄（2026-11-30，主控親手做；M1 的 agent 先讀這裡）

**基底改變：** 開工後才發現遠端 main 已經有一版空島（a278c31「第 5 堂 1～2」，以下稱 **v0**：單檔 `sky.js`，約 46 KB，已上 production）。分支 `lesson5-sky` 已 rebase 到 origin/main，**v0 的 `sky.js` 被本計畫的核心取代**；v0 的玩法程式（熱氣球走 RIDE 的 fly 階段、雲朵傘、上升氣流、掉落被接住、雲海貼圖、俯瞰貼圖、熱氣球模型、氣流著色器）完整留在 `$SP/ref/sky-v0.js`（game.js 的 v0 掛勾在 `$SP/ref/sky-v0-gamejs.diff`）——**A1、A2、A3 可以直接參考或搬用其中好的部分，但座標、換場方式（v0 用 2D 白閃，違反 D3）、檔案切分一律照本計畫**。v0 的座標（例如月光之巔在 (0, −118)）不安全，不要沿用。

**和計畫書不同的地方：**
| 項目 | 計畫書 | 實作 | 原因 |
|---|---|---|---|
| `SlimeGame.isle(k)` | 方法叫 `isle` | **`SlimeGame.isleUi(k)`**；`SlimeGame.isle` 是 getter（在不在空島） | 同一個物件字面值裡兩個同名鍵，後面的會蓋掉前面的 |
| v0 存檔 | — | `isleSan` 開頭偵測 v0（沒有 `v`、有 `arr`／`bridge`／`museum`）→ `isleFromV0`：上過空島＝st 1、雲橋①＝2、雲橋②＝3、打贏風暴王＝6；`boss.done/tries/perfect` 換成 `boss: { done, tries, wins, pf }`（交給 A6 的 `save.san` 讀）。`museum` 不換算 | v0 讀檔時把完成夢想的存檔一律設 museum 4，換算會讓老玩家跳過整條主線 |
| `OWN_KEYS` | `...Object.keys(ISLE_OWN)` | 另外固定留 `'bow', 'umb'` | v0 已經賣過弓和傘，模組登記前讀檔也不能丟 |
| `OWN` 字面值 | — | v0 留下的 `bow`（¥1,000）、`umb`（¥600、shop 'cloud'）還在；A3／A5 用 `isleAddOwn` 登記後由 H25 的迴圈覆蓋（價格照本計畫 A5、A6） | 保留 v0 存檔相容 |
| `SHIP_KEYS` | — | v0 加了 `'bow'`；`wareGo` 先看 `ISLE_OWN[k].go`，所以 A5 登記 `go: 'bag'` 就不會走氣球木箱 | — |
| `PAPER_IDS` | — | 另外留 v0 的 `storm_hint|storm|range_note|sky_[a-z]{1,10}` | v0 玩家手帳裡的紙不能讀檔就消失 |
| 管理員傳送（v0 的 `ADM_TP.sky`） | — | 改成 `isleFlash('sky', 'tp', …)` 送到雲港安全落點 | v0 讀 `SK_DATA` |
| H67 頭像合併 | M0 | **還沒做**（列為 M1 之後的待辦） | 和空島核心無關、風險高，單獨做比較好驗 |
| `isleTpTo(x, z, y, yaw)` | — | 核心新增：放人＋清速度；落點高度對不上表面時落在那一點最上面的空島表面 | 測試平台只有一層 |
| 雲殼 | 2.8 | 照做；`ISLE.dev.log` 記每格 `{ t, y, mask, o, swap, l2, jobMs }` | — |

**M0 驗收結果（無頭 Brave）：** 桌機與 LOW 都通過 M0-4～M0-11、M0-13、M0-15：換場在第 13 格、前 2 格雲殼 1.0、沒有任何 mask 在非全白時改變、`#introFade` 一直 0；空島模式 5 次繪製（桌機 2.0 萬、LOW 1.3 萬三角形）；1 s 走 4.38 m、跳 1.12 m、測試平台 sweep 0；六座島都傳送得到；島上、半空、沒有 sky 的舊存檔、v0 存檔讀檔都正確；0 錯誤。M0-3（地面不變）：和 origin/main 比，出生點／抬頭／工坊 ±2.3%；海岸、雪原多約 20～36 次、火山少 35 次，三輪一致——差異來自拿掉 v0（v0 在載入時登記島的表面，地面花草會避開那些位置；v0 的月光之巔從火山看得到），不是掛勾造成的。單元測試 `node --test scripts/` 5 項全過。

**M1 開工時的共用測試前導：** `$SP/tests/prelude.js`（進遊戲、跳過開場、`meter`、`tp`、`errs`）。

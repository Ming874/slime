'use strict';
/* ============================================================
   第 5 堂空島：A4 史萊姆（sky-slimes.js）：雲朵、彩虹、風鈴三種空島史萊姆，月光之巔的月光史萊姆個體，各自的捏法、每日上限、虹片與七色瓶、
   風鈴的題目與合奏、做成捏捏之後的特殊效果（加工個性、漸層、會響）、雲朵商店要賣的零件包資料。
   設計出處：drafts/slimes.md 5.1～5.18（下面每個常數都標段號）；計畫書 docs/lesson5-impl-plan.md 2.5、2.10、2.14、2.15、2.18、4.2 A4。

   怎麼接到遊戲裡（不改 game.js，全走 sky.js 的掛勾）：
   - 資料（載入時）：isleAddSpecies 登記 cloud／rainbow／chime（核心把 zone 改成 'forest'、w 改成 0，種類物件帶 sky：島代號；A2、A3 裁定），
     game.js 在 SPECIES 最後展開（多人 sl 用索引傳種類，所以一定接在最後；SPECIES.indexOf(SP.moonl) 還是 14）。
     isleAddLook（配色）、isleAddQuirk（加工個性，表 5-10b）、isleAddDeco（虹片 hue0～hue6：isle:1＝用掉扣存量；雲朵零件包的 3 種零件）、
     isleAddPack（雲朵零件包 ¥2,400，isle:1 不進網購與市集；open：第幾步起雲朵商店才賣，商店流程歸 sky-quest）、isleAddPaper（雲圈的便條 isle_pen）。
   - 個體（isleModule 的 slime 掛勾，計畫書 2.10）：spawn 在 spawnAllSlimes 最後被叫（冪等：看 W.slimes 裡已經有哪些 skyK 再補；離開多人房間時
     game.js 會整批丟掉重生）。每隻 = slimeMesh(sp, true)（低面數身體 32×22／LOW 24×16、不投影）＋自己的身體材質 isleSlime（slimeMat 多一個 uFade：
     彩虹若隱若現、新的一座島淡入、雲朵吹散都靠它，不硬跳出來）。個體欄位：s.sky＝島代號、s.skyK＝'R3' 之類、s.k＝島上第幾隻、s.pick＝false 時準心選不到。
     game.js 的 slimeStep 只處理「看得到的」史萊姆；漂、掛、換色、睏雲這些在這個模組的 step（每格）裡算，看不到的照樣在動（5.6「藏起來的時候也要動」）。
     雲朵、彩虹、風鈴不跳（steer 回 null，位置由這裡改 s.x／s.z、高度由 y() 給）；月光照一般史萊姆的跳法（steer 回方向與速度、move 把牠夾在草地裡）。
   - 同時可見（A4 裁定）：只在 ISLE.on 而且 ISLE.lod[島] === 2 的島；每 15 格依和鏡頭的距離排名，最近的 8 隻（LOW 5）才畫；vis() 只查表。
   - 捏法（hit 掛勾，全部自己處理、回 true）：
     雲朵（5.4）＝傘收著、腳離島面 ≥ 1.5 m（通常在矮風柱裡浮著）才捏得到；站在地上捏，雲往上躲 1.5 m；兩下間隔 < 0.6 s 吹散成霧 3 s；0.7～1.1 s 算完美。
       按住連捏改成每 0.62 s 一下（holdT），按住送來太早的那一下直接忽略。玩家在風柱裡時，6 m 內的雲會湊到眼前 2.2 m。
     雲圈（5.5）＝雲偶爾變睏、降到離地 1 m 左右亂飄；人在地上走近就往反方向飄（趕羊），按 E 撥一下；3 隻（LOW 2）進圈合成大雲朵，站在地上就能捏，一次 3（2）份。
     彩虹（5.6）＝真的彩虹幾何：史萊姆只有落在你眼中那一圈彩虹上（和反日點夾 38°～46°）才看得到、0.5 以上才捏得到；你一走，彩虹跟著滑，露出另一隻。
       漂移與聚回的點只從「預算好、至少從一個岸點看得到」的點裡挑（開機丟工作佇列算一次）。每 2 s 換一色，第 3 下落下那一刻的顏色＝拿到哪一色的虹片。
       夜裡在月虹裡睡覺：看得到、頭上 zz、捏不到（第一次看到＝彩蛋 sky_moonbow）。七色瓶：第一次拿到某色就裝滿那一支，七支都滿送每色 3 片＋彩蛋 sky_vials。
     風鈴（5.7）＝捏一下＝響一次；從最長（最低音）敲到最短（最高音）。音高同時用看得到的長短表示（身體與繩子都是越低越長），敲對的亮起來、肚子上亮排名點；
       敲錯就一起暗掉重來（開頭敲錯不算重來）；解開 6 份、一次就對 +2；之後 30 s 自由彈，一陣風吹過換下一題（敲崖頂大風鈴或崖腳「今天的鈴」小模型立刻換）。
       題目用 seed（S.sky.sl.seed，每題開始那一刻存，過午夜不換掉做到一半的題）＋ Kendall τ ≤ 0.5（高低不等於音高）。解過 3 題後崖頂譜架翻頁＝奶奶的旋律（彩蛋 sky_song）。
       回音洞：剛解開一題時對著洞口按 E，洞裡把整段音階唱回來（彩蛋 sky_echo）。
       弓：每隻的鈴舌登記成 bow.api.addTarget 的靶（射中＝敲一下）；箭不碰任何史萊姆（5.14：不登記身體）。
     月光（5.8）＝夜裡在月光草地；在草地 6.5 m 內站著不動 2.5 s，牠們會自己跳到你面前 2.7 m；沒潛行走過去會逃，但永遠夾在草地中心 5.5 m 內。
   - 每日上限（5.9）：現實的日子 localDay()，只在第一次用到時換日（sanitize 裡不准叫）；每天的量＝上限（雲朵 30、彩虹 12、風鈴 3 題）＋換日那一刻任務還缺的份數，
     所有給了凝膠的收成都算進當天；到了上限照樣能捏，只是只散霧、頭上「今天累了，過了午夜再來」，第一次記一行在手帳「今天」。月光不設上限。吸取器一律不加成。
     api.give(sp, n, why)：信箱、風暴王獎勵這種「其他來源」，不算進上限、也不被上限擋（5.9）。
   - 多人（2.15、5.15）：空島史萊姆只在自己的電腦上（game.js H64）；風鈴合奏用 note（敲第幾個架）、bell（房主的題目，sd＝seed×2＋是否 8 隻）、breset（一起暗掉）。
     共用題目只在房主也在風鈴島時生效；各自判斷、各自拿凝膠、各自存檔。
   - 世界裡的回饋：一律是史萊姆的動作、頭上的 fx3、想法雲與彩蛋章；不跳 toast（除了裝飾桌沒有虹片）、不在畫面中央跳卡片。排名點與顏色點是跟著史萊姆的小 DOM 標籤（12 m 內）。

   圖層（2.7）：史萊姆整隻 0＋4 層（mask 17，準心射線測第 0 層）；風鈴島的架子手臂＋小模型框、繩子、鈴舌＋小模型木管、譜架的紙；彩虹島的七色瓶；牧場雲圈便條：第 4 層。
   效能（2.18，A4 配額一般 26／LOW 16 次繪製）：同時畫的史萊姆 ≤ 8（LOW 5）；雲朵 3 次（身體＋配件＋圓影）、彩虹與風鈴 2 次（不畫圓影）、月光 5 次（LOW 把環繞光點與光環藏起來＝3 次）。
     牧場 8×3＋便條 1＝25（LOW 16）；霧池 7×2＋瓶 1＝15（LOW 11）；風鈴島 8×2＋手臂 1＋繩 1＋鈴舌 1＋譜 1＝20（LOW 14）；月光之巔 4×5＝20（LOW 9）。
     每格的工作只算腳下那幾座島（lod 2）；熱路徑不 new 東西（暫存向量、陣列重複用）。新著色器 key：isleSlime（開機暖機）；其他材質沿用標準材質、MeshBasic、Line、Instanced。
   和核心的掛勾：isleModule('slimes', { build, late, step, env, draw, enter, exit, refresh, slime, save: sl, net: note／bell／breset, ui: hue, dev, api: give }）。
   ============================================================ */
(() => {
  const TAU = Math.PI * 2, D2R = Math.PI / 180, IDS = ['R', 'W', 'B', 'M'];
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; // 和 game.js 的 smooth 一樣（a > b 是遞減）；自己寫一份，單元測試才跑得了

  /* ---------- 種類與外觀（5.1 表 5-1；A2、A3 裁定） ---------- */
  const HUE = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#60a5fa', '#818cf8', '#c084fc']; // 虹片與彩虹的 7 色：紅橙黃綠藍靛紫（5.6、5.10 grad）
  const HUE_N = ['紅', '橙', '黃', '綠', '藍', '靛', '紫'];                                  // 顏色名（看不出顏色的人另外有 1～7 個點，5.6）
  const SPEC = [ // 基價：雲朵 34（冰晶 ×1.13）、彩虹 54、風鈴 50（5.1）；wear 輕盈、wild 符合任何指定、fanK 粉絲 ×2（5.10 表 5-10a）
    { id: 'cloud', name: '雲朵史萊姆', sky: 'R', color: '#f8fafc', color2: '#c7d2fe', rar: 2, price: 34, look: 'cloud', wear: .5 },
    { id: 'rainbow', name: '彩虹史萊姆', sky: 'W', color: '#fda4af', color2: '#93c5fd', rar: 3, price: 54, look: 'rainbow', day: true, wild: 1, grad: HUE },
    { id: 'chime', name: '風鈴史萊姆', sky: 'B', color: '#99f6e4', color2: '#fde68a', rar: 3, price: 50, look: 'chime', fanK: 2 },
  ];
  const LOOK = { // SLOOK 的欄位（5.1 外觀）。彩虹改用 pat 2（細碎亮點）：pat 7 的極光條紋會把「現在是什麼顏色」混掉，換色玩法要一眼看得出顏色
    cloud: { pat: 2, c2: '#ffffff', deep: '#94a3b8', iris: '#334155', rim: '#ffffff', core: '#f8fafc' },
    rainbow: { pat: 2, c2: '#ffffff', deep: '#7c3aed', iris: '#4c1d95', rim: '#fef9c3', core: '#ffffff' },
    chime: { pat: 6, c2: '#fde68a', deep: '#0f766e', iris: '#134e4a', rim: '#ecfeff', core: '#ffffff' },
  };
  const QK = { // 加工個性（表 5-10b；只用現有參數：m 0 切片、1 裹糖、2 乾燥）
    cloud: { m: 1, tag: '輕飄飄', lag: .7, w: .9, t: '雲朵輕輕的：指針跟著滾筒慢慢浮、慢慢落；可是它太輕，綠區窄一點，要穩穩地抓住。' },
    rainbow: { m: 2, tag: '七色輪流', jump: 2.5, t: '彩虹每 2.5 秒換一個顏色，溫度就跳到另一邊；換色前會先閃一下，剛換好那一下不算你的。' },
    chime: { m: 0, tag: '切下去會響', dur: .9, pf: 1.35, t: '風鈴的身體很脆，輸送帶跑快一點；每一刀都「叮」一聲，切得漂亮，整面會亮。' },
  };
  const PACK = { name: '雲朵零件包', cost: 2400, isle: 1, cloud: 1, open: 3, desc: '雲團、小虹、鈴鐺三種空島零件，放滿 6 個最多 +54%。' }; // 5.11：步 3（雲橋②修好）以後雲朵商店才賣
  const PACK_DECO = { skypuff: { n: '雲團', v: .09, pack: 'sky', c: '#f8fafc' }, skybow: { n: '小虹', v: .09, pack: 'sky', c: '#f9a8d4', glow: 1 }, skybell: { n: '鈴鐺', v: .09, pack: 'sky', c: '#fcd34d', metal: 1 } }; // 5.11（v .09：比稜鏡包 .10 少一點）
  const PEN_NOTE = { v: 'note', name: '雲圈的便條', b: ['雲朵不喜歡從地上被抓。', '進風柱裡慢慢捏，一下、兩下、三下。', '睏的雲，請牠回圈裡睡。'] }; // 5.5（39 字，≤ 40 字）
  const EGG = { // 本模組負責的彩蛋（表 5-13b）：[名稱, 提示（手帳）, 想法雲]
    sky_cloudlamp: ['雲朵燈', '聽說夜裡把睏的雲趕回雲圈，牠們會變成一盞燈。', '三朵睏雲擠成一朵大雲，在夜裡亮起來，像一盞雲朵燈。'],
    sky_moonbow: ['月虹', '夜裡的霧池也有彩虹，白白的，彩虹史萊姆就睡在上面。', '霧池上有一道白白的月虹，彩虹史萊姆就睡在上面。'],
    sky_vials: ['七色泉', '彩虹島泉台上那七支空瓶子，聽說是要裝七種顏色的。', '七支瓶子都裝滿了，瓶架上亮起一道小彩虹。'],
    sky_song: ['風鈴的歌', '風鈴島崖頂的譜架，聽說會翻頁，翻過去是一首老歌。', '風鈴們一起唱起奶奶譜上的那首歌。'],
    sky_echo: ['回音洞', '風鈴島的回音洞，剛解開一串風鈴時去喊喊看。', '洞裡把整串音階又唱了一遍。'],
  };

  /* ---------- 數量與可見（表 5-3；A4 裁定） ---------- */
  const NUM = { R: [8, 5], W: [7, 5], B: [8, 5], M: [4, 3] };   // 每座島的隻數 [一般, LOW]（表 5-3；雲港、風暴台不放）
  const ISP = { R: 'cloud', W: 'rainbow', B: 'chime', M: 'moonl' }; // 每座島的種類（月光之巔沿用既有的 moonl，5.8）
  const VIS = { n: 8, nLow: 5, every: 15, fade: .6 };             // 同時畫幾隻、每幾格排名一次、新出現的淡入秒數（5.3）
  const CAP = { cloud: 30, rainbow: 12, bell: 3 };                // 每日上限：雲朵份數、彩虹份數、風鈴題數（表 5-9b）
  const XP = { cloud: 4, big: [12, 8], rainbow: 8, chime: 8, moon: 20 }; // 經驗（表 5-9a；完美／一次就對 +1）

  /* ---------- 雲朵（5.4、5.5） ---------- */
  const CL = {
    sc: .72,               // 身體縮放（地面種 .66～.86 的中間；大雲朵再 ×1.7）
    r: 7,                  // 在錨點（自己那根矮風柱）多遠內漂（m，表 5-3）
    lo: 2.6, hi: 7.6,      // 身體底離草地（m）：身體中心約離地 3～8 m（表 5-3）
    inset: 1.5,            // 目標點離可走面邊緣至少（m，附錄修正 3）
    v: .4, night: .7,      // 漂的速度（m/s）、夜裡 ×0.7（表 5-4）
    re: [6, 10],           // 每幾秒換一個目標點（s）
    bob: .25, bobT: 4,     // 上下 ±0.25 m、4 s 一輪
    dodgeR: 5, dodgeUp: 1.5, dodgeV: 1.2, dodgeT: 4,  // 躲高：玩家在地上、水平 5 m 內 → 往上 1.5 m、1.2 m/s、停 4 s
    curR: 6, curOut: 8, curD: 2.2, curDy: -.4,       // 湊近：玩家在風柱裡、6 m 內；離 > 8 m 放棄；停在眼睛前方 2.2 m、眼高 −0.4 m
    curVh: .9, curVv: 1.4, curSep: 60 * D2R,         // 湊近的水平／垂直速度、每隻隔 60°
    puffGap: .6, perf: [.7, 1.1], puffT: 3,          // 太快（< 0.6 s）吹散 3 s；0.7～1.1 s 算完美
    hold: .62, air: 1.5, rest: 20, regroup: 4,       // 按住連捏間隔、腳離島面多高才算在空中、休息秒數、收成後霧多久聚回來
    goo: [10, 6],                                    // 吹散的白霧顆數（一般、LOW）
    anchors: ['U2', 'U3', 'U4'], split: [[3, 3, 2], [2, 2, 1]], // 三根矮風柱各分幾隻（一般、LOW）
  };
  const PEN = {
    r: 2.6, slot: 1.1, need: [3, 2], wait: 60, merge: .8,      // 進圈半徑、圈裡等的位置半徑、幾隻合成（一般、LOW）、最多等 60 s、湊滿後 0.8 s 合成
    big: 1.7, bigT: 60, yield: [3, 2],                         // 大雲朵縮放、60 s 沒捏自己分開、一次幾份（一般、LOW）
    every: 30, p: .12, pDusk: .24, nearR: 6, nearEvery: 15, nearP: [.35, .45], // 睏雲機率（表 5-4 sink）
    max: [3, 2], h: [.5, .9], v: .3, far: 7.5, sleepT: 60,     // 場上最多幾隻睏雲（含圈裡的）、睏雲身體底離地、亂飄速度、離風柱至少、多久沒進圈就回家
    herdR: 4.5, herd: { walk: 1.6, sneak: .8, run: 2.6 }, edge: 1.0, nudge: 1.5, nudgeT: .6, // 趕：4.5 m 內、各種步伐的速度、離邊緣至少、撥一下推 1.5 m（0.6 s）
  };

  /* ---------- 彩虹（5.6） ---------- */
  const SUNL = Math.hypot(30, 55, 22);
  const AX = -30 / SUNL, AY = -55 / SUNL, AZ = -22 / SUNL;       // 反日點方向（game.js SUN_D 取負）：太陽整天不動，月亮同方向
  const RB = {
    sc: .6, ang: [36, 38, 46, 48],       // 身體縮放；夾角 38°～46° 全亮、36～38°、46～48° 淡入淡出（真的主虹 40.6°～42.3°，放寬才站得到）
    day: [0, 10, 285, 300],              // 白天 0～300 s，頭尾淡入淡出（5.6）
    pick: .5, show: .05, v: .25,         // 0.5 以上捏得到、0.05 以上才畫、藏著時漂的速度（m/s）
    rest: 25, cyc: 2, flash: .3,         // 收成後藏 25 s 換位置；每 2 s 換一色；換色前 0.3 s 亮一下
    reach: 7.5, wY: [149.7, 151.3], sY: [150.9, 151.3], wR: 6, sR: 7.5, // 準心射線長；水面上（≤ 6 m）與岸上（6～7.5 m）身體中心的高度範圍（附錄修正 2）
    grid: .5, gridY: .2, shore: [6.2, 7.0, 8.0, 9.5, 11.5], shoreA: 10, // 可見點：水平每 0.5 m、高度每 0.2 m；岸點的半徑與每幾度一個
    perf: [.24, .46], moon: .6,                                        // 完美窗（和地面一樣）、月虹的亮度
  };

  /* ---------- 風鈴（5.7、5.14） ---------- */
  const CH = {
    sc: .6,                                                           // sc 固定 0.6（不亂數）
    freq: [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25], // C4 D4 E4 G4 A4 C5 D5 E5（五聲音階，任兩個一起響都好聽）
    freqLow: [261.63, 329.63, 392, 523.25, 659.25],                   // LOW 5 隻：C4 E4 G4 C5 E5
    racksLow: [0, 2, 3, 5, 7],                                        // LOW 用第 1、3、4、6、8 號架
    bar: 3.6, out: 2.4, post: 1.05, side: .8, lift: 2.2,             // 橫桿離步道面（m）、掛點離步道中線往外（m，身體邊緣在雲邊之外）、立柱離中線、立柱往旁邊挪、底下還有地面時身體底至少離它
    swing: 6 * D2R, gustA: 20 * D2R, swingT: [2.5, 3.5],              // 隨風擺 ±6°、一陣風 ±20°、一輪 2.5～3.5 s
    near: 4, nearEvery: 20, nearVol: .35,                             // 第一次走到 4 m 內輕輕響一次自己的音（每隻 20 s 一次、音量 0.35）
    chain: 90, reveal: 6, rest: 30, gust: 1.5, solveT: .6, sing: .12,  // 一串的期限、敲錯亮排名點、自由彈、一陣風、解開後幾秒唱、每隻隔幾秒
    yield: 6, clean: 2, clap: .25, clapR: .35,                        // 每題 6 份、一次就對 +2；鈴舌在身體底下 0.25 m、命中球半徑 0.35 m（5.14）
    song: [3, 2, 3, 5, 7, 5, 3, 0], songLow: [2, 1, 2, 3, 4, 3, 2, 0], songNeed: 3, // 奶奶的旋律（排名）、解過幾題譜架才翻頁
    model: [44.5, 1.6, 200], range: 30, echo: 20,                     // 崖腳「今天的鈴」小模型 (x, z, 正面方位°)；合奏的範圍（離風鈴島中心 m）；回音洞：解開後幾秒內回整段音階
  };
  const ysOf = (r, lw) => lw ? 1.9 - .2 * r : 1.9 - .12 * r;       // 身體縱向縮放（排名 r＝0 最長；表 5-7a）
  const ropeOf = (r, lw) => lw ? .4 + .21 * (4 - r) : .4 + .12 * (7 - r); // 繩長（m）
  const lenOf = (r, lw) => 1.22 * CH.sc * ysOf(r, lw);            // 身體長（m）＝SL_H × 0.6 × ys

  /* ---------- 月光（5.8） ---------- */
  const MN = { sc: .7, home: 3.5, clamp: 5.5, guest: 3.5, area: 6.5, still: 2.5, stillV: .2, call: 10, stop: 2.7, back: .6, hop: 1.15, rest: 20 }; // 家的半徑、逃跑也不出 5.5 m、有賓客只在 3.5 m 內、站著別動的範圍與秒數、叫過來的範圍、停在面前、走開多遠算動了

  /* ---------- 純函式（單元測試直接測） ---------- */
  const rng = seed => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }; // mulberry32
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }; // Fisher–Yates
  const kendall = p => { let c = 0, d = 0; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) (p[j] > p[i] ? c++ : d++); return (c - d) / Math.max(1, c + d); };
  function bellLayout(seed, n) { // p[第幾隻（架位順序）] = 音的排名；架子高低和音高的相關不能太強（|τ| ≤ 0.5，map.md「音高不要等於高度」）
    const r = rng(seed);
    for (let k = 0; k < 20; k++) { const p = shuffle([...Array(n).keys()], r); if (Math.abs(kendall(p)) <= .5) return p; }
    return n === 8 ? [3, 7, 0, 5, 2, 6, 1, 4] : [2, 4, 0, 3, 1]; // 保底（τ −0.07、−0.20）
  }
  const NEED = { // 任務還缺幾份（計畫書 2.14 的 br、rack；A10 裁定）：[這一步之前要交, 份數, 已交了幾份]
    cloud: [[2, 10, b => b.br && b.br[0]], [3, 6, b => b.br && b.br[1]], [5, 5, b => b.rack && b.rack[0]]],
    chime: [[3, 6, b => b.br && b.br[2]], [5, 5, b => b.rack && b.rack[1]]],
    rainbow: [[5, 5, b => b.rack && b.rack[2]]],
  };
  function needLeft(b, sp) { if (!b) return 0; const st = +b.st || 0; let a = 0; for (const [s, n, g] of NEED[sp] || []) if (st < s) a += Math.max(0, n - (+g(b) || 0)); return a; }
  // 換日：第一次用到時才算（sanitize 裡不准呼叫 localDay，1.3）；換日那一刻記下任務還缺的份數，加在當天的上限上（5.9）
  function dayRoll(c, d, b) {
    if (c.d === d) return false;
    c.d = d; c.n = { cloud: 0, rainbow: 0, bell: 0 }; c.q = { cloud: needLeft(b, 'cloud'), rainbow: needLeft(b, 'rainbow'), chime: needLeft(b, 'chime') }; c.f = (c.f || 0) & ~7;
    return true;
  }
  const capOf = (c, sp) => sp === 'chime' ? CAP.bell + Math.ceil((c.q.chime || 0) / 6) : sp === 'cloud' || sp === 'rainbow' ? CAP[sp] + (c.q[sp] || 0) : Infinity;
  const capOK = (c, sp) => (sp === 'chime' ? c.n.bell : sp === 'cloud' || sp === 'rainbow' ? c.n[sp] : 0) < capOf(c, sp);
  // 彩虹：中心 (cx, cy, cz)、眼睛 (ex, ey, ez) 和反日點的夾角（度）
  function antiAng(cx, cy, cz, ex, ey, ez) { const vx = cx - ex, vy = cy - ey, vz = cz - ez, l = Math.hypot(vx, vy, vz) || 1; return Math.acos(Math.max(-1, Math.min(1, (vx * AX + vy * AY + vz * AZ) / l))) / D2R; }
  const bandK = th => sm(RB.ang[0], RB.ang[1], th) * sm(RB.ang[3], RB.ang[2], th);
  const dayK = t => t < RB.day[3] ? sm(RB.day[0], RB.day[1], t) * sm(RB.day[3], RB.day[2], t) : 0;
  const slFresh = () => ({ d: 0, n: { cloud: 0, rainbow: 0, bell: 0 }, q: { cloud: 0, rainbow: 0, chime: 0 }, hue: [0, 0, 0, 0, 0, 0, 0], vial: 0, bell: 0, seed: 0, song: 0, pen: 0, f: 0 });
  function sanSl(o, c) { // 5.17（owe 移到 S.sky.shop，計畫書 2.14）：只用 ctx，不碰 localDay／OWN／PAPERS
    o = c.obj(o); const n = c.obj(o.n), q = c.obj(o.q), h = Array.isArray(o.hue) ? o.hue : [];
    return {
      d: c.day(o.d), n: { cloud: c.int(n.cloud, 0, 999, 0), rainbow: c.int(n.rainbow, 0, 999, 0), bell: c.int(n.bell, 0, 99, 0) },
      q: { cloud: c.int(q.cloud, 0, 99, 0), rainbow: c.int(q.rainbow, 0, 99, 0), chime: c.int(q.chime, 0, 99, 0) },
      hue: [0, 1, 2, 3, 4, 5, 6].map(i => c.int(h[i], 0, 999, 0)), vial: c.bits(o.vial, 7), bell: c.int(o.bell, 0, 99999, 0),
      seed: c.int(o.seed, 0, 2147483646, 0), song: c.int(o.song, 0, 1, 0), pen: c.int(o.pen, 0, 99999, 0), f: c.bits(o.f, 16),
    };
  }
  const sdEnc = (seed, n) => (seed % 1073741823) * 2 + (n === 8 ? 1 : 0); // 合奏的 bell 訊息只有 sd 一個欄位：seed 和「是不是 8 隻」一起編進去（LOW 和桌機隻數不同就各玩各的）
  const sdDec = sd => ({ seed: Math.floor(sd / 2), n: sd % 2 ? 8 : 5 });

  /* ---------- 載入時登記資料（2.5） ---------- */
  isleAddSpecies(SPEC);
  for (const k of Object.keys(LOOK)) isleAddLook(k, LOOK[k]);
  for (const k of Object.keys(QK)) isleAddQuirk(k, QK[k]);
  HUE.forEach((c, i) => isleAddDeco('hue' + i, { n: HUE_N[i] + '虹片', v: .08, pack: 'hue', c, glow: 1, isle: 1 })); // 5.10：isle:1＝放一片扣一片存量（H23）
  for (const k of Object.keys(PACK_DECO)) isleAddDeco(k, PACK_DECO[k]);
  isleAddPack('sky', PACK);
  isleAddPaper('isle_pen', PEN_NOTE);

  /* ---------- 執行期狀態 ---------- */
  const ST = {
    t: 0, f: 0, all: [], by: { R: [], W: [], B: [], M: [] }, cand: [], geo: false, dr: null, onI: { R: false, W: false, B: false, M: false }, anyOn: false,
    cl: { sinkT: 0, merge: 0, big: null, cur: [] },
    rb: { pts: null, n: 0, egg: 0 },
    bell: { p: null, n: 0, seed: 0, lit: [], clean: true, okT: 0, rest: 0, free: false, done: false, gust: 0, next: 0, swapped: true, solve: 0, sing: [], singT: 0, hist: [], skip: 0, host: 0, hostT: -99, bcT: 0, echoT: -99, chk: 0 },
    moon: { stillT: 0, sx: 0, sz: 0, call: false },
    racks: [], mesh: {}, meshL: [], tags: [], tip: {}, tgt: [], mats: {}, feat: {}, si: 0, inter: false, page: null, modelY: null,
  };
  let V1 = null, V2 = null, V3 = null, Q1 = null, M1 = null, C1 = null, WHITE = null, HUEC = null; // 暫存（prepGeo 才建：載入時 THREE 可能是測試用的假物件）
  const byD = (a, b) => a.d2 - b.d2;
  const lo = () => !!(typeof LOW !== 'undefined' && LOW);
  const openOf = id => isleStOpen() >= (ISLE_MAP.isles[id] ? ISLE_MAP.isles[id].open : 99);
  const umbOpen = () => { const m = ISLE.mod.move; return !!(m && m.api && m.api.umbOpen && m.api.umbOpen()); };
  const bowHeld = () => { const b = ISLE.mod.bow; return !!(b && b.api && b.api.holding && b.api.holding()); };
  const shape = id => { const w = ISLE.mod.world; return w && w.api && w.api.shape ? w.api.shape(id) : null; };
  const gAt = (x, z, y) => isleG(x, z, y);
  const tip = (k, n) => { ST.tip[k] = (ST.tip[k] || 0) + 1; return ST.tip[k] <= n; }; // 提示只在前幾次出現（這一局）
  function day() { const c = S.sky.sl; if (typeof localDay === 'function') dayRoll(c, localDay(), S.sky); return c; }
  const egg = id => { try { if (typeof eggHit === 'function') eggHit(id, EGG[id][2]); } catch (e) { isleErr(e, 'slimes.egg'); } };
  function airborne() { if (umbOpen()) return false; const g = gAt(P.x, P.z, P.y + .1); return g == null || P.y - g >= CL.air; } // 傘收著、腳離島面 ≥ 1.5 m（5.4 isleAirborne）
  const topOf = s => V3.set(s.m.position.x, s.m.position.y + (1.22 + .35) * s.m.scale.y, s.m.position.z); // 頭上冒字的位置
  const moveKeys = () => typeof KEYS !== 'undefined' && (KEYS.has('KeyW') || KEYS.has('KeyA') || KEYS.has('KeyS') || KEYS.has('KeyD') || KEYS.has('ArrowUp') || KEYS.has('ArrowDown') || KEYS.has('ArrowLeft') || KEYS.has('ArrowRight'));

  /* ---------- 材質與配件 ---------- */
  // 空島史萊姆的身體材質：slimeMat 多一個 uFade（透明度倍率）。同一個 program（isleSlime），開機暖機
  function skyMat(U) {
    const m = slimeMat(U), ob = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      ob(sh, r); sh.uniforms.uFade = U.uFade;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;').replace('#include <opaque_fragment>', 'diffuseColor.a *= uFade;\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'isleSlime';
    return m;
  }
  function featGeo(id) { // 每種 1 個配件網格（mergeParts，頂點色；5.1 外觀）
    const p = [], H = 1.22;
    if (id === 'cloud') {
      [[0, H + .02, 0, .24], [.2, H - .04, .08, .19], [-.19, H - .03, -.06, .2], [.06, H - .02, -.2, .17], [-.08, H - .05, .2, .16]].forEach(([x, y, z, r]) => p.push([new THREE.IcosahedronGeometry(r, 0), '#ffffff', M4(x, y, z)]));
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .3, y = .35 + (i % 3) * .22, r = .98 - (y - .35) * .35; p.push([new THREE.OctahedronGeometry(.045, 0), '#fde68a', M4(Math.cos(a) * r, y, Math.sin(a) * r)]); } // 身上的小星點（夜裡發光）
    } else if (id === 'rainbow') {
      p.push([new THREE.OctahedronGeometry(.09, 0), '#ffffff', M4(0, H + .28, 0)]);
      for (let i = 0; i < 7; i++) { const g = new THREE.TorusGeometry(.3, .022, 3, 4, TAU / 7); g.rotateZ(i * TAU / 7); g.rotateX(Math.PI / 2); p.push([g, HUE[i], M4(0, H + .45, 0)]); } // 七段光環
    } else {
      const g = new THREE.TorusGeometry(.28, .022, 3, 20); g.rotateX(Math.PI / 2); p.push([g, '#fde68a', M4(0, H + .42, 0)]);
    }
    return mergeParts(p);
  }
  function featMat(id) {
    if (id === 'cloud') return new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0, emissive: '#ffffff', emissiveIntensity: .06 });
    return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: id === 'rainbow' });
  }
  function feat(sp, F, ud) {
    const g = ST.feat[sp.id] || (ST.feat[sp.id] = featGeo(sp.id));
    let mat = ST.mats['f' + sp.id] || (ST.mats['f' + sp.id] = featMat(sp.id)); if (sp.id === 'rainbow') mat = mat.clone(); // 彩虹每隻的配件要跟著自己淡入淡出
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = false; F.add(m); ud.acc = m; return true;
  }

  /* ---------- 生出來（2.10 spawn：冪等） ---------- */
  function relist() {
    ST.all = W.slimes.filter(s => s.sky && s.skyK);
    for (const id of IDS) ST.by[id] = ST.all.filter(s => s.sky === id).sort((a, b) => a.k - b.k);
    bellTargets();
  }
  function spawn() {
    if (typeof W === 'undefined' || !W.scene || !S || !S.sky || !S.sky.sl || typeof slimeMesh !== 'function') return;
    prepGeo();
    const have = new Set(); for (const s of W.slimes) if (s.sky && s.skyK) have.add(s.skyK);
    let made = 0;
    for (const id of IDS) {
      if (!openOf(id)) continue;
      const n = NUM[id][lo() ? 1 : 0];
      for (let k = 0; k < n; k++) if (!have.has(id + k) && make(id, k)) made++;
    }
    if (made || ST.all.some(s => !W.slimes.includes(s))) relist();
  }
  function make(id, k) {
    const sp = SP[ISP[id]]; if (!sp) return null;
    const m = slimeMesh(sp, true), ud = m.userData, U = ud.U;
    U.uFade = { value: 0 }; ud.body.material.dispose(); ud.body.material = skyMat(U);
    if (id === 'W' || id === 'B') ud.shadow.visible = false;                                         // 彩虹、風鈴不畫圓影（5.16）
    if (id === 'R') U.uSSS.value.setRGB(.92, .94, 1);                                                // 雲朵：透光多一點（從底下抬頭看不會是一塊灰色的平底）
    if (id === 'M' && lo()) { if (ud.orbit) ud.orbit.visible = false; if (ud.halo) ud.halo.visible = false; } // LOW 的月光：藏環繞光點與光環（5.16）
    const sc = id === 'R' ? CL.sc : id === 'W' ? RB.sc : id === 'B' ? CH.sc : MN.sc;
    const sl = newSlime(sp, m, { id: ++W.sid, sky: id, skyK: id + k, k, zid: 'sky:' + id, pers: id === 'M' ? 'shy' : 'calm', sc, fade: 0, alpha: 1, rk: false, gone: 0, puff: 0, fy: 0, d2: 0 });
    m.scale.setScalar(sc); ud.body.userData.sl = sl; m.traverse(o => { o.layers.mask = 17; }); m.visible = false;
    if (id === 'R') cloudInit(sl); else if (id === 'W') rainInit(sl); else if (id === 'B') bellInit(sl); else moonInit(sl);
    W.scene.add(m); W.slimes.push(sl); return sl;
  }

  /* ---------- 地點（開機時用世界模組的島形算一次） ---------- */
  function prepGeo() {
    if (ST.geo || typeof isleG !== 'function') return; ST.geo = true;
    if (!V1) { V1 = new THREE.Vector3(); V2 = new THREE.Vector3(); V3 = new THREE.Vector3(); Q1 = new THREE.Quaternion(); M1 = new THREE.Matrix4(); C1 = new THREE.Color(); WHITE = new THREE.Color('#ffffff'); HUEC = HUE.map(c => new THREE.Color(c)); }
    // 風鈴架：每個架位往「掉下去的那一側」找外緣（16 個方向試 2.6 m 外的表面，越低越好、偏離島心的方向小加分），掛點在步道中線往外 CH.out。
    // 崖頂那一架（地面是平的）避開大風鈴、譜架、回音洞 2.2 m（不然會掛進大風鈴的框裡）
    const B = ISLE_MAP.isles.B, db = ISLE_MAP.deco.B, list = db.chimes, keep = [db.bell, db.stand, db.cave];
    ST.racks = list.map(([x, z, y], i) => {
      const ux = x - B.c[0], uz = z - B.c[1], ul = Math.hypot(ux, uz) || 1; let best = null;
      for (let a = 0; a < 16; a++) {
        const th = a / 16 * TAU, ox = Math.cos(th), oz = Math.sin(th), g = gAt(x + ox * 2.6, z + oz * 2.6, y + 1);
        if (keep.some(q => Math.hypot(x + ox * CH.out - q[0], z + oz * CH.out - q[1]) < 2.2)) continue;
        const sc = Math.min(g == null ? 6 : y - g, 6) + .5 * (ox * ux + oz * uz) / ul; if (!best || sc > best.s) best = { s: sc, ox, oz };
      }
      if (!best) best = { s: 0, ox: ux / ul, oz: uz / ul };
      const hx = x + best.ox * CH.out, hz = z + best.oz * CH.out, fl = gAt(hx, hz, y + 1);
      const lift = fl != null && fl > y - 3 ? Math.max(0, fl + CH.lift - (y + .97)) : 0; // 掛點底下還有地面（第 1 號架靠近崖腳平台）：橫桿抬高，身體底離地面 ≥ 2.2 m
      return { i, x, z, y, nx: best.ox, nz: best.oz, hx, hz, yb: y + CH.bar + lift, px: x + best.ox * CH.post - best.oz * CH.side, pz: z + best.oz * CH.post + best.ox * CH.side, tx: -best.oz, tz: best.ox }; // 立柱往旁邊挪：站在步道上看風鈴時柱子不擋在前面
    });
  }

  /* ---------- 雲朵（5.4、5.5） ---------- */
  function cloudInit(s) {
    const L = CL.split[lo() ? 1 : 0]; let a = 0, k = s.k; while (a < 2 && k >= L[a]) { k -= L[a]; a++; }
    const d = ISLE_MAP.drafts[CL.anchors[a]]; s.ax = d.c[0]; s.az = d.c[1]; s.st = 'float';
    const p = cloudSpot(s.ax, s.az, CL.r); s.x = s.hx = p[0]; s.z = s.hz = p[1]; s.g = groundR(s.x, s.z); s.th = rnd(CL.lo, CL.hi); s.y0 = s.g + s.th; s.fy = s.y0;
    s.tx = s.x; s.tz = s.z; s.rt = rnd(0, 3); s.ph2 = rnd(0, TAU); s.gi = s.k; s.nudge = 0;
  }
  const groundR = (x, z) => { const g = gAt(x, z, ISLE_MAP.isles.R.y + 6); return g == null ? ISLE_MAP.isles.R.y : g; };
  function okR(x, z, inset) { // 這一點離牧場可走面的邊緣至少 inset（中心＋四個方向都有表面）
    const I = shape('R'), f = I && I.top ? (a, b) => I.top(a, b) != null : (a, b) => gAt(a, b, ISLE_MAP.isles.R.y + 6) != null;
    return f(x, z) && f(x + inset, z) && f(x - inset, z) && f(x, z + inset) && f(x, z - inset);
  }
  function cloudSpot(cx, cz, r, avoid) { // 圓裡隨機找一個可走面內縮 1.5 m 以內的點（附錄修正 3）
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (avoid && !avoid(x, z)) continue; if (okR(x, z, CL.inset)) return [x, z];
    }
    return [cx, cz];
  }
  const farFromDrafts = (x, z) => CL.anchors.every(k => { const c = ISLE_MAP.drafts[k].c; return Math.hypot(x - c[0], z - c[1]) >= PEN.far; });
  function toSleep(s) { // 變成睏雲：降到離地 1 m 左右，飄到離三根風柱都 ≥ 7.5 m 的地方（5.4 sink）
    const rg = ISLE_MAP.spots.R.ring, p = cloudSpot(rg[0], rg[1], 11, (x, z) => farFromDrafts(x, z) && Math.hypot(x - rg[0], z - rg[1]) > 4);
    s.st = 'sleep'; s.sT = PEN.sleepT; s.tx = p[0]; s.tz = p[1]; s.nudge = 0; if (s.m.visible) emote(s, 'zz', 2);
  }
  const sleepyN = () => { let n = 0; for (const s of ST.by.R) if (s.st === 'sleep' || s.st === 'pen' || s.st === 'big' || s.st === 'hide') n++; return n; };
  function cloudStep(dt) {
    const L = ST.by.R, rg = ISLE_MAP.spots.R.ring, C = ST.cl, LW = lo() ? 1 : 0;
    const near = P.ground && Math.hypot(P.x - rg[0], P.z - rg[1]) < PEN.nearR;
    C.sinkT += dt;
    if (C.sinkT >= (near ? PEN.nearEvery : PEN.every)) { // 每 30 s 擲一次（站在雲圈 6 m 內、在地上：每 15 s，機率高；黃昏加倍）
      C.sinkT = 0; const p = near ? PEN.nearP[LW] : DN.dusk > .5 ? PEN.pDusk : PEN.p;
      for (const s of L) if (s.st === 'float' && s.gone <= 0 && s.puff <= 0 && s.cool <= 0 && sleepyN() < PEN.max[LW] && Math.random() < p) toSleep(s);
    }
    const cur = C.cur; for (let i = cur.length - 1; i >= 0; i--) if (cur[i].st !== 'cur') cur.splice(i, 1); // 湊近的順序表：先進來的排在中間
    let pen = 0; for (const s of L) { cloudOne(s, dt); if (s.st === 'pen') pen++; }
    const bw = ISLE.mod.bow, arr = bw && bw.api && bw.api.arrows ? bw.api.arrows() : null; // 箭從雲朵 1 m 內飛過：雲往旁邊閃 0.5 m（只是動畫，箭不碰史萊姆，5.14）
    if (arr && arr.length) for (const a of arr) { if (!a.pos || !a.dir) continue; for (const s of L) { if (!s.m.visible || s.arT > ST.t) continue; const ex = s.x - a.pos.x, ey = s.fy + .5 - a.pos.y, ez = s.z - a.pos.z; if (ex * ex + ey * ey + ez * ez > 1) continue;
      const px = -a.dir.z, pz = a.dir.x, sg = px * ex + pz * ez >= 0 ? 1 : -1, pl = Math.hypot(px, pz) || 1; herdMove(s, sg * px / pl, sg * pz / pl, .5); s.arT = ST.t + 1; s.sqV = (s.sqV || 0) - 1.5; } }
    if (!C.big && pen >= PEN.need[LW]) { C.merge += dt; if (C.merge >= PEN.merge) { C.merge = 0; penMerge(); } } else C.merge = 0;
  }
  function cloudOne(s, dt) {
    if (s.puff > 0) s.puff -= dt;
    if (s.gone > 0) { s.gone -= dt; if (s.gone <= 0) { const p = cloudSpot(s.ax, s.az, CL.r); s.x = p[0]; s.z = p[1]; s.g = groundR(s.x, s.z); s.y0 = s.g + rnd(CL.lo, CL.hi); s.tx = s.x; s.tz = s.z; s.st = 'float'; s.cool = CL.rest; s.fade = 0; } return; }
    if ((ST.f + s.gi) % 12 === 0) s.g = groundR(s.x, s.z);
    const dx = s.x - P.x, dz = s.z - P.z, hd = Math.hypot(dx, dz), d3 = Math.hypot(hd, s.y0 - P.y);
    let ty = null, vh = CL.v * (DN.night > .5 ? CL.night : 1), vv = .4;
    switch (s.st) {
      case 'float': {
        if (ST.dr && d3 <= CL.curR && s.cool <= 0 && s.puff <= 0) { s.st = 'cur'; ST.cl.cur.push(s); break; }
        if (P.ground && hd < CL.dodgeR && s.cool <= 0 && s.puff <= 0) { s.st = 'dodge'; s.dT = CL.dodgeT; s.dy = Math.min(s.y0 + CL.dodgeUp, s.g + CL.hi); break; }
        s.rt -= dt; if (s.rt <= 0 || Math.hypot(s.tx - s.x, s.tz - s.z) < .15) { const p = cloudSpot(s.ax, s.az, CL.r); s.tx = p[0]; s.tz = p[1]; s.th = rnd(CL.lo, CL.hi); s.rt = rnd(CL.re[0], CL.re[1]); }
        ty = s.g + s.th; break;
      }
      case 'dodge': s.dT -= dt; ty = s.dy; vv = CL.dodgeV; s.tx = s.x; s.tz = s.z; if (s.dT <= 0) { s.st = 'float'; s.th = Math.min(CL.hi, s.y0 - s.g); } break;
      case 'cur': {
        if (!ST.dr || d3 > CL.curOut || s.cool > 0) { s.st = 'float'; s.rt = 0; break; }
        const list = ST.cl.cur, i = list.indexOf(s), n = list.length, fw = Math.atan2(-Math.cos(P.yaw), -Math.sin(P.yaw)) + (i - (n - 1) / 2) * CL.curSep;
        s.tx = P.x + Math.cos(fw) * CL.curD; s.tz = P.z + Math.sin(fw) * CL.curD;
        ty = Math.max(s.g + CL.lo, Math.min(s.g + CL.hi + 1.2, P.y + (P.eye || 1.62) + CL.curDy - .61 * s.m.scale.y)); vh = CL.curVh; vv = CL.curVv; break;
      }
      case 'sleep': {
        s.sT -= dt; if (s.sT <= 0) { s.st = 'float'; s.rt = 0; break; }
        ty = s.g + PEN.h[0] + (PEN.h[1] - PEN.h[0]) * (.5 + .5 * Math.sin(ST.t * .7 + s.ph2));
        let mx = 0, mz = 0, sp = 0;
        if (s.nudge > 0) { s.nudge -= dt; mx = s.nx; mz = s.nz; sp = PEN.nudge / PEN.nudgeT; }
        else if (P.ground && hd < PEN.herdR) { const g = P.sneak ? PEN.herd.sneak : P.running ? PEN.herd.run : PEN.herd.walk; sp = g * sm(PEN.herdR, PEN.herdR - 1.5, hd); mx = dx / (hd || 1); mz = dz / (hd || 1); } // 趕：往離開玩家的方向
        else { const ex = s.tx - s.x, ez = s.tz - s.z, el = Math.hypot(ex, ez); if (el > .2) { mx = ex / el; mz = ez / el; sp = PEN.v; } else { const p = cloudSpot(s.x, s.z, 3, farFromDrafts); s.tx = p[0]; s.tz = p[1]; } }
        if (sp > 0) herdMove(s, mx, mz, sp * dt);
        vh = 0;
        const rg = ISLE_MAP.spots.R.ring; if (Math.hypot(s.x - rg[0], s.z - rg[1]) <= PEN.r) { s.st = 'pen'; s.pT = PEN.wait; s.slot = freeSlot(); }
        break;
      }
      case 'pen': {
        s.pT -= dt; if (s.pT <= 0) { s.st = 'float'; s.rt = 0; break; }
        const rg = ISLE_MAP.spots.R.ring, a = s.slot / 3 * TAU + .5; s.tx = rg[0] + Math.cos(a) * PEN.slot; s.tz = rg[1] + Math.sin(a) * PEN.slot; ty = s.g + PEN.h[0]; vh = .6; break;
      }
      case 'big': {
        s.bigT -= dt; if (s.bigT <= 0) { penSplit(0); break; }
        const rg = ISLE_MAP.spots.R.ring; s.tx = rg[0]; s.tz = rg[1]; ty = s.g + 1.0 - .61 * s.m.scale.y; vh = .8;
        const k = CL.sc * PEN.big; s.m.scale.setScalar(s.m.scale.x + (k - s.m.scale.x) * Math.min(1, dt * 4));
        if (DN.night > .5) { s.U.uCore.value.x = 2.4; s.hov = Math.max(s.hov || 0, .7); } // 夜裡微微發光（雲朵燈）
        break;
      }
      case 'hide': { const b = ST.cl.big; if (!b) { s.st = 'float'; break; } s.x = b.x; s.z = b.z; s.y0 = b.y0; s.fy = s.y0; return; }
    }
    if (s.st !== 'big' && s.m.scale.x !== CL.sc) s.m.scale.setScalar(s.m.scale.x + (CL.sc - s.m.scale.x) * Math.min(1, dt * 4));
    if (vh > 0) { const ex = s.tx - s.x, ez = s.tz - s.z, el = Math.hypot(ex, ez); if (el > .02) { const k = Math.min(el, vh * dt) / el; s.x += ex * k; s.z += ez * k; } }
    if (ty != null) { const e = ty - s.y0; s.y0 += Math.sign(e) * Math.min(Math.abs(e), vv * dt); }
    s.fy = s.y0 + (s.st === 'big' ? 0 : Math.sin(ST.t * TAU / CL.bobT + s.ph2) * CL.bob);
  }
  function herdMove(s, mx, mz, d) { // 趕／撥：碰到邊緣就沿著邊緣的切線走（永遠不會被推出島外，5.5）
    for (const a of [0, .6, -.6, 1.2, -1.2, 1.57, -1.57]) {
      const c = Math.cos(a), n = Math.sin(a), x = s.x + (mx * c - mz * n) * d, z = s.z + (mx * n + mz * c) * d;
      if (okR(x, z, PEN.edge)) { s.x = x; s.z = z; return true; }
    }
    return false;
  }
  function freeSlot() { const used = new Set(ST.by.R.filter(s => s.st === 'pen').map(s => s.slot)); for (let i = 0; i < 3; i++) if (!used.has(i)) return i; return 0; }
  function penMerge() { // 圈裡湊滿 → 三團一起「噗」合成一朵大雲朵（5.5）
    const L = ST.by.R.filter(s => s.st === 'pen'), big = L[0], rg = ISLE_MAP.spots.R.ring; if (!big) return;
    for (const s of L) { if (W.goo) W.goo.emit(V1.set(s.x, s.fy + .5, s.z), lo() ? 4 : 8, '#ffffff', { speed: 1, up: 1.5, size: .09 }); if (s !== big) { s.st = 'hide'; s.hits = 0; } }
    big.st = 'big'; big.bigT = PEN.bigT; big.hits = 0; big.x = rg[0]; big.z = rg[1]; ST.cl.big = big; S.sky.sl.pen++;
    try { sfx.squish(.7, .7); } catch (e) { }
    if (DN.night > .5) egg('sky_cloudlamp');
  }
  function penSplit(rest) { // 分回原本的幾隻，各自飄回錨點（收成之後休息 20 s）
    const b = ST.cl.big; ST.cl.big = null; if (!b) return;
    for (const s of ST.by.R) if (s === b || s.st === 'hide') { s.st = 'float'; s.rt = 0; s.hits = 0; if (rest) s.cool = rest; s.U.uCore.value.x = .55; if (s !== b) { s.x = b.x + rnd(-1, 1); s.z = b.z + rnd(-1, 1); s.fade = 0; } }
  }
  function cloudPuff(s) { // 太快：噗地散成一團白霧，3 s 後原地聚回來（5.4）
    s.puff = CL.puffT; s.hits = 0; s.perf = 0;
    if (W.goo) W.goo.emit(V1.set(s.x, s.fy + .5 * s.m.scale.y, s.z), CL.goo[lo() ? 1 : 0], '#ffffff', { speed: 1.4, up: 1.2, size: .1 });
    try { sfx.squish(.35, .7); } catch (e) { }
    if (tip('puff', 2)) fx3(topOf(s), '慢一點', '#e0f2fe');
  }

  /* ---------- 彩虹（5.6） ---------- */
  function rainInit(s) {
    const [px, pz] = ISLE_MAP.isles.W.pool, a = s.k / 7 * TAU, r = 1.5 + (s.k % 3);
    s.x = px + Math.cos(a) * r; s.z = pz + Math.sin(a) * r; s.cy = 150.5; s.fy = s.cy - .61 * RB.sc; s.ci = -1; s.nk = -1; s.alpha = 0; s.pick = false; s.tx = s.x; s.tz = s.z; s.ty = s.cy; s.ph2 = rnd(0, TAU);
  }
  function* rainPrep() { // 可見點集：出沒範圍裡每 0.5 m／0.2 m 一點，留下「至少有一個岸點看得到、又捏得到（≤ 7.5 m）」的點（5.6）
    const [px, pz] = ISLE_MAP.isles.W.pool, top = ISLE_MAP.isles.W.y + 4, shore = [];
    for (let a = 0; a < 360; a += RB.shoreA) for (const r of RB.shore) {
      const x = px + Math.cos(a * D2R) * r, z = pz + Math.sin(a * D2R) * r, g = gAt(x, z, top);
      if (g != null && g >= ISLE_MAP.isles.W.y - .3) shore.push(x, g + 1.62, z);
    }
    yield;
    const out = []; let n = 0;
    for (let x = px - RB.sR; x <= px + RB.sR; x += RB.grid) for (let z = pz - RB.sR; z <= pz + RB.sR; z += RB.grid) {
      const r = Math.hypot(x - px, z - pz); if (r > RB.sR) continue;
      const [y0, y1] = r <= RB.wR ? RB.wY : RB.sY;
      for (let y = y0; y <= y1 + 1e-6; y += RB.gridY) {
        for (let i = 0; i < shore.length; i += 3) {
          const ex = shore[i], ey = shore[i + 1], ez = shore[i + 2]; if (Math.hypot(x - ex, y - ey, z - ez) > RB.reach) continue;
          const th = antiAng(x, y, z, ex, ey, ez); if (th >= RB.ang[1] && th <= RB.ang[2]) { out.push(x, y, z); break; }
        }
      }
      if (++n % 40 === 0) yield;
    }
    ST.rb.pts = new Float32Array(out); ST.rb.n = out.length / 3;
  }
  function rainPick(s) { const R = ST.rb; if (!R.n) return; const i = Math.floor(Math.random() * R.n) * 3; s.tx = R.pts[i]; s.ty = R.pts[i + 1]; s.tz = R.pts[i + 2]; }
  function rainColor(s, ci, night) {
    const U = s.U; if (night) { U.uC1.value.set('#e0e7ff'); U.uC2.value.set('#ffffff'); } else { U.uC1.value.copy(HUEC[ci]); U.uC2.value.copy(HUEC[ci]).lerp(WHITE, .55); }
    U.uSSS.value.copy(U.uC1.value).multiplyScalar(.7); U.uRimC.value.copy(U.uC1.value).lerp(WHITE, .5);
  }
  function rainStep(dt) {
    const L = ST.by.W, cam = W.cam.position, night = DN.night >= .5, dk = dayK(DN.t);
    for (const s of L) {
      if (s.gone > 0) { s.gone -= dt; s.alpha = 0; s.pick = false; if (s.gone <= 0) { rainPick(s); s.x = s.tx; s.z = s.tz; s.cy = s.ty; s.fade = 0; } s.fy = s.cy - .61 * RB.sc; continue; }
      if (s.alpha < RB.pick || night) { // 藏著（或睡著）時慢慢漂：目標點只從可見點集裡挑
        const ex = s.tx - s.x, ey = s.ty - s.cy, ez = s.tz - s.z, el = Math.hypot(ex, ey, ez);
        if (el < .1) { if ((s.wait = (s.wait || 0) - dt) <= 0) { rainPick(s); s.wait = rnd(2, 5); } } else { const k = Math.min(el, RB.v * (night ? .3 : 1) * dt) / el; s.x += ex * k; s.cy += ey * k; s.z += ez * k; } // 到了停一下再漂
      }
      const th = antiAng(s.x, s.cy, s.z, cam.x, cam.y, cam.z), bk = bandK(th);
      s.alpha = night ? bk * RB.moon * Math.min(1, DN.night * 1.5) : bk * dk;
      s.pick = !night && s.alpha >= RB.pick;
      const ph = (ST.t + RB.cyc * s.k) / RB.cyc, ci = Math.floor(ph) % 7, nk = night ? 1 : 0;
      if (ci !== s.ci || nk !== s.nk) { s.ci = ci; s.nk = nk; rainColor(s, ci, night); }
      if (!night && ph - Math.floor(ph) > 1 - RB.flash / RB.cyc) s.hov = Math.max(s.hov || 0, .8); // 換色前亮一下
      if (night) s.cool = Math.max(s.cool, .4); // 夜裡在月虹裡睡：睡臉、頭上 zz（game.js 看 cool）
      s.fy = s.cy - .61 * RB.sc + Math.sin(ST.t * 1.3 + s.ph2) * .04;
      if (night && s.alpha >= .3 && s.m.visible && ST.rb.egg++ % 30 === 0 && Math.hypot(s.x - P.x, s.z - P.z) < 15) egg('sky_moonbow');
    }
  }

  /* ---------- 風鈴（5.7） ---------- */
  const rackOf = k => lo() ? CH.racksLow[k] : k;
  const fOf = r => (lo() ? CH.freqLow : CH.freq)[r] || 440;
  function bellInit(s) {
    const R = ST.racks[rackOf(s.k)]; s.rack = R; s.T = rnd(CH.swingT[0], CH.swingT[1]); s.ph2 = rnd(0, TAU); s.ys = 1.5; s.rope = .8; s.nearT = -99; s.lit = false; s.rev = 0; s.kick = 0;
    s.x = R.hx; s.z = R.hz; s.fy = R.yb - s.rope - lenOf(3, lo()); s.clap = new THREE.Vector3(s.x, s.fy - CH.clap, s.z);
  }
  function bellSeed(fresh) { // 每一題開始那一刻定 seed 並存起來（5.7）；過午夜不會把做到一半的題換掉
    const c = S.sky.sl;
    if (fresh || !c.seed) { const d = typeof localDay === 'function' ? localDay() : 0; c.seed = ((d * 31 + c.bell * 7 + ST.bell.skip) % 2147483646) + 1; }
    return c.seed;
  }
  function bellSet(seed) { const B = ST.bell, n = ST.by.B.length; B.seed = seed; B.n = n; B.p = bellLayout(seed, n); B.lit.length = 0; B.clean = true; for (const s of ST.by.B) { s.lit = false; s.rev = 0; } }
  function bellNew(seed) { // 換下一題：一陣風吹過，長短在中間換掉
    const B = ST.bell; B.gust = CH.gust; B.swapped = false; B.next = seed; B.rest = 0;
    try { if (S.sound) { const ac = audio(); noise(ac, ac.currentTime, 1.2, 500, .5, .05, 'lowpass'); } } catch (e) { }
  }
  function bellNext() { // 自由彈結束或敲大風鈴：下一題（多人時用房主的題目）
    const B = ST.bell; B.skip++; B.free = false; B.solve = 0; B.lit.length = 0;
    const h = B.host && ST.t - B.hostT < 12 ? B.host : 0, seed = h || bellSeed(true); if (h) S.sky.sl.seed = h; bellNew(seed);
    B.done = !capOK(day(), 'chime'); if (B.done) B.free = true; // 今天唱夠了：整天都是自由彈
  }
  function bellStep(dt) {
    const B = ST.bell, L = ST.by.B; if (!L.length) return;
    if (!B.p || B.n !== L.length) { bellSet(bellSeed(false)); B.done = !capOK(day(), 'chime'); B.free = B.done; }
    if ((B.chk -= dt) <= 0) { B.chk = 5; if (B.done && capOK(day(), 'chime')) bellNext(); } // 過了午夜：重新出題
    if (B.gust > 0) { B.gust -= dt; if (!B.swapped && B.gust < CH.gust / 2) { B.swapped = true; bellSet(B.next); if (NET.on && NET.host) bellCast(); } }
    if (B.rest > 0) { B.rest -= dt; if (B.rest <= 0) bellNext(); }
    if (B.solve > 0) { B.solve -= dt; if (B.solve <= 0) bellSing(); }
    if (B.sing.length) { B.singT -= dt; if (B.singT <= 0) { const k = B.sing.shift(), s = L[k]; if (s) { chimeTone(s, .7); s.kick = 1; s.lit = true; } B.singT = CH.sing; if (!B.sing.length) setTimeout(() => { for (const q of ST.by.B) q.lit = false; }, 900); } }
    if (B.lit.length && !B.free && ST.t - B.okT > CH.chain) { B.lit.length = 0; for (const s of L) s.lit = false; } // 一串的期限：慢慢暗掉（不算錯）
    if (NET.on && NET.host && (B.bcT -= dt) <= 0) { B.bcT = 5; if (meOnB()) bellCast(); } // 房主在風鈴島：每 5 s 告訴大家現在的題目（朋友走進來就對得上）
    const g = B.gust > 0 ? Math.sin(Math.PI * (1 - B.gust / CH.gust)) : 0, LW = lo();
    for (const s of L) {
      const r = B.p[s.k], R = s.rack, kk = Math.min(1, dt * 3);
      s.ys += (ysOf(r, LW) - s.ys) * kk; s.rope += (ropeOf(r, LW) - s.rope) * kk;
      s.kick = Math.max(0, s.kick - dt * 1.5); if (s.rev > 0) s.rev -= dt;
      const amp = CH.swing * (1 + s.kick * 1.5) + CH.gustA * g, th = amp * Math.sin(ST.t * TAU / s.T + s.ph2), Lt = s.rope + 1.22 * CH.sc * s.ys;
      s.x = R.hx + Math.sin(th) * R.tx * Lt; s.z = R.hz + Math.sin(th) * R.tz * Lt; s.fy = R.yb - Math.cos(th) * Lt; // 單擺：掛點不動，身體底沿著擺動方向晃
      s.m.scale.set(CH.sc, CH.sc * s.ys, CH.sc);
      const yaw = s.yaw || 0, c = Math.cos(yaw), n = Math.sin(yaw), lx = R.tx * c - R.tz * n, lz = R.tx * n + R.tz * c; // 世界的擺動方向換到史萊姆自己的座標（game.js 每格設 rotation.y＝yaw）
      s.m.userData.body.rotation.set(-lz * th, 0, lx * th);
      s.U.uCore.value.x = s.lit ? 2.4 : .9; if (s.lit) s.hov = Math.max(s.hov || 0, .5);
      if (s.m.visible && ST.t - s.nearT > CH.nearEvery && Math.hypot(s.x - P.x, s.z - P.z) < CH.near && Math.abs(s.fy - P.y) < 4) { s.nearT = ST.t; chimeTone(s, CH.nearVol); } // 靠近時各發出一個音
    }
  }
  function chimeTone(s, v) { try { const f = fOf(ST.bell.p ? ST.bell.p[s.k] : 0); nkSfx.bell(f, v); if (v > .5) sfx.squish(.18 * v, f / 330); } catch (e) { } } // 「噗＋叮」：果凍風鈴
  function bellReact(s) { const U = s.U; s.kick = 1; s.dentV = (s.dentV || 0) + 2.2; s.sqV = (s.sqV || 0) - 2; s.rip = 0; s.ripA = .04; U.uDent.value.set(0, .7, .95, U.uDent.value.w); }
  function ring(k, local) { // 敲第 k 隻（local＝自己敲的；false＝朋友敲的，照樣算進同一串）
    const B = ST.bell, s = ST.by.B[k]; if (!s || !B.p) return;
    const r = B.p[k]; chimeTone(s, 1); bellReact(s); s.nearT = ST.t;
    B.hist.push(r); if (B.hist.length > 8) B.hist.shift(); songCheck();
    if (local && shared()) isleSend('note', { a: rackOf(k) });
    if (B.free || B.gust > 0 || B.solve > 0 || B.sing.length) { if (local && B.done && tip('bellDone', 1)) fx3(topOf(s), '今天唱夠了，可以隨便彈', '#99f6e4'); return; }
    if (r === B.lit.length) { B.lit.push(k); s.lit = true; B.okT = ST.t; if (B.lit.length >= B.n) { B.solve = CH.solveT; B.free = true; } return; }
    s.rev = CH.reveal;
    if (!B.lit.length) { if (local && tip('bellFirst', 1)) fx3(topOf(s), '先找最長的那隻', '#99f6e4'); return; } // 開頭敲錯：不算重來，只亮出排名點
    bellReset(local);
    if (local && tip('bellReset', 2)) fx3(topOf(s), '從最長的那隻開始', '#99f6e4');
  }
  function bellReset(local) { // 重來：亮著的依序「叮—咚」往下暗掉
    const B = ST.bell, lit = B.lit.slice(); B.lit.length = 0; B.clean = false;
    lit.reverse().forEach((k, i) => setTimeout(() => { const s = ST.by.B[k]; if (s) { s.lit = false; try { nkSfx.bell(fOf(B.p[k]) / 2, .25); } catch (e) { } } }, i * 150));
    if (local && shared()) isleSend('breset', {});
  }
  function bellSing() { // 解開：全部由低到高再唱一次，凝膠從每一隻飛到手上
    const B = ST.bell, L = ST.by.B, order = [...L.keys()].sort((a, b) => B.p[a] - B.p[b]); B.sing = order; B.singT = 0; B.lit.length = 0;
    const c = day(), n = CH.yield + (B.clean ? CH.clean : 0), s0 = L[order[order.length - 1]];
    S.sky.sl.bell++; B.rest = CH.rest; B.echoT = ST.t; pageDraw();
    if (capOK(c, 'chime')) {
      c.n.bell++; S.gel.chime = (S.gel.chime || 0) + n; discover('chime'); gainXP(XP.chime + (B.clean ? 1 : 0));
      if (s0) fx3(topOf(s0), `+${n} 風鈴凝膠${B.clean ? '（一次就對）' : ''}`, '#99f6e4', 'big');
      if (W.goo) for (const s of L) W.goo.emit(V1.set(s.x, s.fy + .4, s.z), 3, s.sp.color, { collect: true, size: .06, up: 3, speed: 1 });
      try { renderHotbar(true); } catch (e) { }
    } else if (s0) tired(s0, 'chime');
    B.done = !capOK(c, 'chime');
  }
  function songCheck() { // 奶奶的旋律：最後 8 下敲的排名剛好是這一段（5.7）
    const B = ST.bell, want = lo() ? CH.songLow : CH.song, c = S.sky.sl;
    if (c.bell < CH.songNeed || B.hist.length < 8 || c.song) return;
    for (let i = 0; i < 8; i++) if (B.hist[i] !== want[i]) return;
    c.song = 1; B.hist.length = 0; want.forEach((r, i) => setTimeout(() => { const s = ST.by.B[B.p.indexOf(r)]; if (s) { chimeTone(s, .8); s.kick = 1; } }, 600 + i * 260));
    setTimeout(() => egg('sky_song'), 600 + 8 * 260);
  }
  const shared = () => !!(NET.on && (NET.host ? sharedHost() : ST.bell.host && ST.t - ST.bell.hostT < 12));
  function sharedHost() { for (const pl of NET.players.values()) if (nearB(pl)) return meOnB(); return false; }
  function bellCast() { const B = ST.bell; if (B.p) isleSend('bell', { sd: sdEnc(B.next && !B.swapped ? B.next : B.seed, B.n) }); }
  const nearB = pl => { const c = ISLE_MAP.isles.B.c; return !!pl && Math.hypot((pl.x || 0) - c[0], (pl.z || 0) - c[1]) < CH.range; };
  const meOnB = () => ISLE.on && Math.hypot(P.x - ISLE_MAP.isles.B.c[0], P.z - ISLE_MAP.isles.B.c[1]) < CH.range;
  function netNote(m, pl) { // 朋友敲了第 a 個架：當成自己的世界裡有人敲了那一隻（位置一律看房主轉發的 ps，不信訊息自己帶的）
    if (!meOnB() || !shared() || !nearB(pl)) return; // 還不知道位置（第一筆 ps 還沒到）也不響
    const k = lo() ? CH.racksLow.indexOf(m.a) : m.a; if (k >= 0 && k < ST.by.B.length) ring(k, false);
  }
  function netBell(m) { // 房主的題目：自己身上沒有亮著的鈴、或下一陣風吹過時才換（不讓做到一半的一串突然對不上）
    const d = sdDec(m.sd | 0), B = ST.bell; if (d.n !== ST.by.B.length || !d.seed) return;
    B.hostT = ST.t; if (B.host === d.seed) return; B.host = d.seed;
    if (meOnB() && !B.lit.length && B.seed !== d.seed && !(B.gust > 0) && !(B.solve > 0) && !B.sing.length) { S.sky.sl.seed = d.seed; bellNew(d.seed); }
  }
  function netReset(pl) { if (meOnB() && shared() && nearB(pl) && ST.bell.lit.length && !ST.bell.free) bellReset(false); }

  /* ---------- 月光（5.8） ---------- */
  function moonInit(s) { const [gx, gz] = ISLE_MAP.deco.M.grass, a = s.k / 4 * TAU + .4, r = 1 + s.k * .6; s.x = s.hx = gx + Math.cos(a) * r; s.z = s.hz = gz + Math.sin(a) * r; s.fy = groundM(s.x, s.z); s.wa = rnd(0, TAU); s.turn = 0; s.gi = s.k; }
  const groundM = (x, z) => { const g = gAt(x, z, ISLE_MAP.isles.M.y + 2); return g == null ? ISLE_MAP.isles.M.y : g; };
  function moonStep(dt) {
    const M = ST.moon, [gx, gz] = ISLE_MAP.deco.M.grass, inA = P.ground && Math.hypot(P.x - gx, P.z - gz) < MN.area;
    const moving = Math.hypot(P.vx || 0, P.vz || 0) > MN.stillV || !!(IN.jx || IN.jy) || moveKeys() || P.running; // 轉頭不算移動（滑鼠、右側拖曳照常）
    if (inA && !moving) { if (!M.stillT) { M.sx = P.x; M.sz = P.z; } M.stillT += dt; if (!M.call && M.stillT >= MN.still) M.call = true; }
    else if (M.call) { if (!inA || Math.hypot(P.x - M.sx, P.z - M.sz) > MN.back) { // 走開 > 0.6 m：牠們往後跳 1 m、冒汗（不逃）
      M.call = false; M.stillT = 0; for (const s of ST.by.M) if (s.m.visible && Math.hypot(s.x - P.x, s.z - P.z) < 5) { s.backT = .6; emote(s, 'sweat', 1.2); } } }
    else M.stillT = 0;
    for (const s of ST.by.M) if ((ST.f + s.gi) % 6 === 0) s.fy = groundM(s.x, s.z);
  }
  function moonSteer(s, dt, dist) {
    const M = ST.moon, [gx, gz] = ISLE_MAP.deco.M.grass, dx = s.x - P.x, dz = s.z - P.z, d = dist || 1, guests = !!(S.sky && S.sky.gUp);
    s.turn -= dt; if (s.flee > 0) s.flee -= dt;
    if (s.backT > 0) { s.backT -= dt; return [dx / d, dz / d, 1.6]; }
    if (M.call && dist < MN.call) {
      if (dist > MN.stop) return [-dx / d, -dz / d, MN.hop];
      if (!s.air && !s.crouch && s.rest <= 0 && Math.random() < dt * .35) { s.hopInPlace = true; if (!emoteOn(s)) emote(s, Math.random() < .55 ? 'heart' : 'note'); }
      return null;
    }
    const nR = (P.sneak ? 3 : P.running ? 11 : 7) * 1.3;
    if (!guests && (s.flee > 0 || (s.noticed && !P.sneak && dist < nR + 2))) { if (!(s.flee > 0)) s.flee = rnd(2.2, 3.2); return [dx / d, dz / d, 3.2]; } // 怕生：逃，但 move 把牠夾在草地裡
    if (s.turn < 0) { s.turn = rnd(1.5, 4.5); const hd = Math.hypot(gx - s.x, gz - s.z); s.wa = hd > MN.home * .6 ? Math.atan2(gz - s.z, gx - s.x) + rnd(-.4, .4) : rnd(0, TAU); s.wSpd = Math.random() < .35 ? 0 : rnd(.5, 1); }
    return s.wSpd ? [Math.cos(s.wa), Math.sin(s.wa), s.wSpd] : null;
  }
  function moonMove(s, dx, dz) {
    const [gx, gz] = ISLE_MAP.deco.M.grass, nx = s.x + dx, nz = s.z + dz, lim = S.sky && S.sky.gUp ? MN.guest : MN.clamp, g = gAt(nx, nz, ISLE_MAP.isles.M.y + 2);
    if (Math.hypot(nx - gx, nz - gz) <= lim && g != null && Math.abs(g - ISLE_MAP.isles.M.y) < 2) { s.x = nx; s.z = nz; return true; }
    s.turn = 0; s.wa = (s.wa || 0) + Math.PI * rnd(.6, 1.4); s.hvx *= -.25; s.hvz *= -.25; return false; // 碰到草地邊緣：沿邊緣繞（永遠不離開頂台）
  }

  /* ---------- 捏（2.10 hit） ---------- */
  function hit(s, pt) {
    if (bowHeld()) return true;                                   // 拿著弓不捏（2.4.1）
    const held = !!(IN.hold || IN.holdE), now = performance.now() / 1000, gap = now - (s.lastHit || 0), id = s.sp.id;
    if (id === 'chime') { if (!held) ring(s.k, true); return true; } // 風鈴：只認新按下的那一下（按住掃過一整排不會響、不會重來）
    if (id === 'cloud' && (s.st === 'sleep' || s.st === 'pen')) { // 撥一下：往你面向的方向推 1.5 m
      if (!held || gap > .5) { s.lastHit = now; s.nx = -Math.sin(P.yaw); s.nz = -Math.cos(P.yaw); s.nudge = PEN.nudgeT; s.st = 'sleep'; s.sT = Math.max(s.sT || 0, 20); try { sfx.squish(.3, .8); } catch (e) { } }
      return true;
    }
    const local = pt ? s.m.userData.body.worldToLocal(V2.copy(pt)) : null;
    if (s.cool > 0) { reactShy(s, local); fx3(topOf(s), id === 'rainbow' ? '牠睡著了，白天再來' : `休息中，${Math.max(1, Math.ceil(s.cool))} 秒後恢復`, '#93c5fd'); return true; }
    if (id === 'cloud') {
      if (held && s.hits > 0 && gap < CL.puffGap) return true;         // 按住連捏太早送來的一下：忽略（不算一下、不吹散）
      if (umbOpen()) { if (tip('umb', 3)) fx3(topOf(s), '收傘才捏得到', '#e0f2fe'); return true; }
      if (s.st !== 'big' && !airborne()) { // 站在地上捏：雲往上躲 1.5 m
        s.lastHit = now; if (s.st === 'float' || s.st === 'cur') { s.st = 'dodge'; s.dT = CL.dodgeT; s.dy = Math.min(s.y0 + CL.dodgeUp, s.g + CL.hi); }
        if (tip('ground', 3)) fx3(topOf(s), '在風柱裡才捏得到', '#e0f2fe'); try { sfx.squish(.25, .8); } catch (e) { } return true;
      }
      if (s.hits > 0 && gap < CL.puffGap) { s.lastHit = now; if (s.st === 'big') { s.hits = 0; s.perf = 0; fx3(topOf(s), '慢一點', '#e0f2fe'); } else cloudPuff(s); return true; }
      const big = s.st === 'big', LW = lo() ? 1 : 0; if (big) s.bigT = PEN.bigT;
      return beat(s, local, pt, now, gap, CL.perf, big ? PEN.yield[LW] : 1, big ? XP.big[LW] : XP.cloud);
    }
    if (id === 'rainbow') return beat(s, local, pt, now, gap, RB.perf, 1, XP.rainbow);
    return beat(s, local, pt, now, gap, RB.perf, 1, XP.moon); // 月光（空島規則：一次 1 份、完美 +1、不吃吸取器）
  }
  function reactShy(s, local) { if (s.sp.id === 'moonl') { slimeReact(s, local, 'shy'); return; } const U = s.U; s.dentV = (s.dentV || 0) + 1.4; s.sqV = (s.sqV || 0) - 1.2; s.rip = 0; s.ripA = .02; if (local) U.uDent.value.set(local.x, local.y, local.z, U.uDent.value.w); }
  function beat(s, local, pt, now, gap, win, n0, xp) { // 三下：Do→Mi→Sol（照 game.js 的 hitSlime／applyHit，只是份數固定、冷卻與收成照空島的規則）
    s.perf = s.hits > 0 && gap >= win[0] && gap <= win[1] ? (s.perf || 0) + 1 : 0; s.lastHit = now; s.hits++; s.sq = 1; s.since = 0;
    const bn = Math.min(3, s.hits), perfect = s.perf > 0, harvest = s.hits >= 3;
    if (s.sp.id === 'moonl') slimeReact(s, local, harvest ? 'harvest' : 'hit', [1, .8, 1, 1.15][bn]);
    else { const U = s.U; if (local) U.uDent.value.set(local.x, local.y, local.z, U.uDent.value.w); s.dentV = (s.dentV || 0) + 3.6; s.sqV = (s.sqV || 0) - 3.4; s.rip = 0; s.ripA = .05; s.sur = 1; if (harvest) { s.hap = 1.6; emote(s, 'heart'); } }
    try { sfx.squish(s.sp.id === 'cloud' ? .55 : .85, s.sp.id === 'cloud' ? .8 : 1); vmPress(bn); sfx.beat(bn, perfect, harvest && s.perf >= 2); ringPulse(perfect ? 'perf' : 'hit'); } catch (e) { }
    if (W.goo && !harvest) W.goo.emit(pt || V1.set(s.x, s.fy + .6 * s.m.scale.y, s.z), s.sp.id === 'cloud' ? 4 : 6, s.sp.id === 'rainbow' ? HUE[Math.max(0, s.ci)] : s.sp.color, { gy: s.fy });
    if (!harvest) { fx3(topOf(s), `${short(s.sp.id)} ${s.hits}/3${perfect ? ' 完美！' : ''}`, perfect ? '#f0abfc' : RAR[s.sp.rar].c); return true; }
    s.hits = 0; const bonus = s.perf >= 2 ? 1 : 0; s.perf = 0;
    if (s.sp.id === 'cloud') {
      harvestGel(s, n0 + bonus, xp + bonus, bonus);
      if (W.goo) W.goo.emit(V1.set(s.x, s.fy + .6, s.z), CL.goo[lo() ? 1 : 0], '#ffffff', { speed: 1.2, up: 2, size: .1 }); // 噗地散成霧
      if (s.st === 'big') penSplit(CL.rest); else s.gone = CL.regroup;
      return true;
    }
    if (s.sp.id === 'rainbow') {
      const ci = Math.max(0, s.ci), got = harvestGel(s, n0 + bonus, xp + bonus, bonus);
      if (got > 0) { const c = S.sky.sl; c.hue[ci] = Math.min(999, c.hue[ci] + 1); setTimeout(() => fx3(topOf(s), `+1 ${HUE_N[ci]}虹片（${ci + 1}）`, HUE[ci], 'big'), 420); vialFill(ci); }
      if (W.goo) for (let i = 0; i < 7; i++) W.goo.emit(V1.set(s.x, s.fy + .4, s.z), lo() ? 1 : 2, HUE[i], { speed: 1.8, up: 3 }); // 七色水珠噴開
      s.gone = RB.rest; return true;
    }
    harvestGel(s, n0 + bonus, xp + bonus, bonus); s.cool = MN.rest; return true;
  }
  function harvestGel(s, n, xp, bonus) { // 收成：凝膠飛到手上、頭上冒字（不跳 toast）；到了今天的上限只散霧
    const id = s.sp.id, c = day();
    if (id !== 'moonl' && !capOK(c, id)) { tired(s, id); return 0; }
    if (id === 'cloud' || id === 'rainbow') c.n[id] += n;
    W.hitstop = .09; S.gel[id] = (S.gel[id] || 0) + n; discover(id); gainXP(xp);
    const top = topOf(s).clone(); fx3(top, `+${n} ${short(id)}凝膠`, s.sp.color, 'big');
    if (bonus) setTimeout(() => fx3(top.setY(top.y + .5), '完美節奏！額外 +1', '#f0abfc', 'big'), 220);
    if (W.goo) W.goo.emit(V1.set(s.x, s.fy + .7 * s.m.scale.y, s.z), 3 + n * 3, id === 'rainbow' ? HUE[Math.max(0, s.ci)] : s.sp.color, { collect: true, size: .07, up: 3.5, speed: 1.2 });
    try { renderHotbar(true); } catch (e) { }
    return n;
  }
  function tired(s, id) { // 今天累了：頭上冒字；第一次記一行在手帳「今天」（現實的時間，不寫「明天」）
    const c = day(), bit = id === 'cloud' ? 1 : id === 'rainbow' ? 2 : 4;
    fx3(topOf(s), id === 'chime' ? '今天唱夠了，可以隨便彈' : '今天累了，過了午夜再來', '#c4b5fd'); if (id !== 'chime') emote(s, 'zz', 1.6);
    if (!(c.f & bit)) { c.f |= bit; try { note('isle', id === 'cloud' ? '雲朵牧場：0:00 後再來' : id === 'rainbow' ? '霧池：0:00 後再來' : '風鈴島：0:00 後再出題'); } catch (e) { } }
  }

  /* ---------- 七色瓶（5.6） ---------- */
  function vialFill(ci) {
    const c = S.sky.sl, b = 1 << ci; if (c.vial & b) return; c.vial |= b; vialBuild();
    if (c.vial === 127 && !(c.f & 256)) { c.f |= 256; for (let i = 0; i < 7; i++) c.hue[i] = Math.min(999, c.hue[i] + 3); setTimeout(() => egg('sky_vials'), 900); } // 七支都滿：每色虹片各 3 片（一次性）
  }
  function vialBuild() { // 泉台的木架＋7 支瓶子（1 次繪製）：裝滿的瓶子是那個顏色；七支都滿，架子上多一道小彩虹
    const sp = ISLE_MAP.isles.W.spring, x0 = sp[0] + .5, z0 = sp[1] + 2.2, y = gAt(x0, z0, sp[2] + 1); if (y == null) return;
    const v = S.sky && S.sky.sl ? S.sky.sl.vial : 0, p = [], WD = '#9a7b5a';
    p.push([new THREE.BoxGeometry(1.35, .06, .26), WD, M4(x0, y + .55, z0)], [new THREE.BoxGeometry(.06, .55, .06), WD, M4(x0 - .6, y + .27, z0)], [new THREE.BoxGeometry(.06, .55, .06), WD, M4(x0 + .6, y + .27, z0)]);
    for (let i = 0; i < 7; i++) {
      const x = x0 + (i - 3) * .18, full = v & (1 << i), col = full ? HUE[i] : '#e2e8f0';
      p.push([new THREE.CylinderGeometry(.06, .07, .26, 7), col, M4(x, y + .71, z0)], [new THREE.CylinderGeometry(.025, .03, .07, 6), col, M4(x, y + .87, z0)], [new THREE.CylinderGeometry(.03, .03, .03, 6), '#a16207', M4(x, y + .92, z0)]);
      for (let k = 0; k <= i; k++) p.push([new THREE.BoxGeometry(.018, .018, .01), '#3f2d1d', M4(x - .06 + (k % 4) * .04, y + .53 - Math.floor(k / 4) * .03, z0 + .135)]); // 架子前緣刻 1～7 個點（看不出顏色的人）
    }
    if (v === 127) for (let i = 0; i < 7; i++) p.push([new THREE.TorusGeometry(.62 - i * .035, .016, 3, 16, Math.PI), HUE[i], M4(x0, y + .62, z0 - .05)]);
    setMesh('vial', 'W', mergeParts(p), () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .5, metalness: 0, emissive: '#ffffff', emissiveIntensity: .05 }));
  }

  /* ---------- 風鈴島的東西：架子手臂、繩子、鈴舌＋小模型木管、譜架 ---------- */
  function setMesh(k, isle, geo, mk) { // 換掉（或建立）一個靜態網格，掛第 4 層
    const o = ST.mesh[k]; if (o) { o.geometry.dispose(); o.geometry = geo; return o; }
    const m = new THREE.Mesh(geo, ST.mats[k] || (ST.mats[k] = mk())); m.name = 'isleSl:' + k; m.userData.sl = isle; m.visible = false; isleObj(m, { layer: 'sky', isle, shadow: false }); ST.mesh[k] = m; ST.meshL.push(m); return m;
  }
  const addMesh = (k, o, isle) => { o.name = 'isleSl:' + k; o.userData.sl = isle; o.visible = false; o.frustumCulled = false; isleObj(o, { layer: 'sky', isle }); ST.mesh[k] = o; ST.meshL.push(o); return o; };
  const modelBase = () => { const [mx, mz] = CH.model, g = gAt(mx, mz, ISLE_MAP.isles.B.foot + 1.5); return g == null ? ISLE_MAP.isles.B.foot : g; };
  function bellBuild() {
    const p = [], WD = ['#8a6a4a', '#6f5238'], racks = lo() ? CH.racksLow.map(i => ST.racks[i]) : ST.racks;
    for (const R of racks) { // 步道外緣的立柱＋往外伸的橫桿＋斜撐
      const hy = R.yb - R.y + .1, ex = R.hx + R.nx * .2 - R.px, ez = R.hz + R.nz * .2 - R.pz, el = Math.hypot(ex, ez), ang = -Math.atan2(ez, ex);
      p.push([new THREE.CylinderGeometry(.06, .07, hy, 5), WD[1], M4(R.px, R.y + hy / 2 - .1, R.pz)]);
      p.push([new THREE.BoxGeometry(el + .1, .08, .08), WD[0], M4(R.px + ex / 2, R.yb + .02, R.pz + ez / 2, 0, ang, 0)]);
      p.push([new THREE.BoxGeometry(.05, .45, .05), WD[1], M4(R.px + ex * .25, R.yb - .17, R.pz + ez * .25, 0, ang, .8)]);
      isleCol(R.px, R.pz, .1, R.y - .3, R.yb + .1);
    }
    { const [mx, mz, az] = CH.model, y = modelBase(), a = az * D2R, rx = -Math.cos(a), rz = -Math.sin(a); // 「今天的鈴」小木架（寬 1.2、高 0.9）：rx, rz＝從正面看的右手方向
      for (const s of [-1, 1]) p.push([new THREE.BoxGeometry(.06, .95, .06), WD[1], M4(mx + rx * .62 * s, y + .47, mz + rz * .62 * s)]);
      p.push([new THREE.BoxGeometry(1.36, .06, .08), WD[0], M4(mx, y + .95, mz, 0, -Math.atan2(rz, rx), 0)]); isleCol(mx, mz, .5, y - .3, y + 1); }
    setMesh('arms', 'B', mergeParts(p), () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 }));
    const n = racks.length;
    if (!ST.mesh.rope) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); addMesh('rope', new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#6b4f36' })), 'B'); }
    if (!ST.mesh.clap) { const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshStandardMaterial({ color: '#b08353', flatShading: true, roughness: .8, metalness: 0 }), n * 2); for (let i = 0; i < n * 2; i++) im.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); addMesh('clap', im, 'B'); }
    pageBuild();
  }
  function pageDraw() { // 譜架的紙：長短不一的史萊姆剪影（第 1 頁：由長到短；解過 3 題後第 2 頁：奶奶的旋律）
    const P0 = ST.page; if (!P0) return; const g = P0.cx, cw = 256, chh = 176, c = S.sky && S.sky.sl ? S.sky.sl : { bell: 0 }, n = lo() ? 5 : 8, song = c.bell >= CH.songNeed;
    g.fillStyle = '#f5ecd7'; g.fillRect(0, 0, cw, chh); g.strokeStyle = '#d6c4a0'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(10, 24 + i * 12); g.lineTo(cw - 10, 24 + i * 12); g.stroke(); }
    const seq = song ? (lo() ? CH.songLow : CH.song) : [...Array(n).keys()];
    seq.forEach((r, i) => { const x = 22 + i * ((cw - 44) / Math.max(1, seq.length - 1)), h = 24 + (n - 1 - r) * (lo() ? 22 : 12); g.fillStyle = '#3f2d1d'; g.fillRect(x - 1, 8, 2, chh - 26 - h); g.fillStyle = song ? '#c084fc' : '#5b8a86'; g.beginPath(); g.ellipse(x, chh - 18 - h / 2, 11, h / 2, 0, 0, TAU); g.fill(); });
    if (song) { g.fillStyle = '#7c5c3b'; g.font = '22px "Slime Hand", sans-serif'; g.fillText('♪', cw - 28, 22); }
    P0.tex.needsUpdate = true;
  }
  function pageBuild() {
    if (ST.page) return; const [x, z] = ISLE_MAP.deco.B.stand, I = shape('B'), y = I && I.vis ? I.vis(x, z) : gAt(x, z, ISLE_MAP.isles.B.y + 1); if (y == null) return;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 176; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.5, .34), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(x, y + 1.15 + .565 * .02, z + .05 + .825 * .02); m.rotation.x = -.6; // 世界模組的譜架紙板（繞 x 轉 −0.6）南面再往外 2 cm
    ST.page = { cx: cv.getContext('2d'), tex }; addMesh('page', m, 'B'); m.frustumCulled = true; pageDraw();
  }
  function bellTargets() { // 弓：每隻的鈴舌是一個靶（射中＝敲一下；箭不碰史萊姆的身體，5.14）
    const b = ISLE.mod.bow, api = b && b.api; if (!api || typeof api.addTarget !== 'function') return;
    for (const t of ST.tgt) { try { if (api.dropTarget) api.dropTarget(t); } catch (e) { } } ST.tgt.length = 0;
    for (const s of ST.by.B) { const t = { c: s.clap, r: CH.clapR, isle: 'B', on: () => s.m.visible, hit: () => { ring(s.k, true); return 'drop'; } }; try { api.addTarget(t); ST.tgt.push(t); } catch (e) { isleErr(e, 'slimes.addTarget'); } } // 'drop'：箭「叮」一聲彈開往下掉
  }
  function drawB() { // 主鏡頭畫之前：繩子從橫桿接到身體頂端、鈴舌掛在身體底下（用這一格真的要畫的位置，不會差一格）
    const L = ST.by.B, rope = ST.mesh.rope, im = ST.mesh.clap; if (!rope || !im) return;
    const a = rope.geometry.attributes.position, n = Math.min(L.length, a.count / 2), B = ST.bell;
    for (let i = 0; i < n; i++) {
      const s = L[i], R = s.rack, o = i * 6, p = s.m.position;
      if (!s.m.visible || !R) { for (let j = 0; j < 6; j++) a.array[o + j] = 0; M1.makeScale(0, 0, 0); im.setMatrixAt(i, M1); continue; }
      const vx = R.hx - p.x, vy = R.yb - p.y, vz = R.hz - p.z, vl = Math.hypot(vx, vy, vz) || 1, len = 1.22 * s.m.scale.y;
      a.array[o] = R.hx; a.array[o + 1] = R.yb; a.array[o + 2] = R.hz; a.array[o + 3] = p.x + vx / vl * len; a.array[o + 4] = p.y + vy / vl * len; a.array[o + 5] = p.z + vz / vl * len;
      s.clap.set(p.x - vx / vl * CH.clap, p.y - vy / vl * CH.clap, p.z - vz / vl * CH.clap);
      M1.compose(s.clap, Q1.identity(), V1.set(.13, .045, .13)); im.setMatrixAt(i, M1);
    }
    a.needsUpdate = true;
    if (B.p) { // 小模型的木管：長度＝那個架上鈴的「繩＋身體」縮成 1/4，由左到右＝第 1～n 號架
      const [mx, mz, az] = CH.model, y = ST.modelY == null ? (ST.modelY = modelBase()) : ST.modelY, ang = az * D2R, rx = -Math.cos(ang), rz = -Math.sin(ang);
      for (let i = 0; i < n; i++) {
        const s = L[i], l = (s.rope + 1.22 * CH.sc * s.ys) / 4, off = (i - (n - 1) / 2) * (1.1 / Math.max(1, n - 1)), sw = s.kick * .05 * Math.sin(ST.t * 9 + i);
        M1.compose(V1.set(mx + rx * off + sw, y + .92 - l / 2, mz + rz * off), Q1.identity(), V2.set(.025, l, .025)); im.setMatrixAt(n + i, M1);
      }
    }
    im.instanceMatrix.needsUpdate = true;
  }

  /* ---------- 世界裡的互動（isleInter） ---------- */
  function inters() {
    if (ST.inter || typeof hitBox !== 'function') return; ST.inter = true;
    const db = ISLE_MAP.deco.B, I = shape('B'), vB = (x, z) => (I && I.vis ? I.vis(x, z) : ISLE_MAP.isles.B.y);
    { const [x, z] = db.bell, y = vB(x, z), hb = hitBox(1.4, 1.4, 1.4, x, y + 2.15, z, W.scene); isleInter(hb, 'isleBigBell', '大風鈴', { label: '敲大風鈴', act: bigBell }, 'B'); }
    { const [mx, mz] = CH.model, y = modelBase(), hb = hitBox(1.3, 1, .4, mx, y + .5, mz, W.scene); isleInter(hb, 'isleBellModel', '今天的鈴', { label: '輕輕敲一下「今天的鈴」', act: modelTap }, 'B'); }
    { const [x, z] = db.cave, y = vB(x, z), hb = hitBox(.8, 1.4, 1.6, x + .3, y + .9, z, W.scene); isleInter(hb, 'isleEcho', '回音洞', { label: '對著洞口喊一聲', act: echo }, 'B'); }
    const rs = ISLE_MAP.signs.find(q => q.id === 'ring');
    if (rs) { // 雲圈牌子下面的手寫便條（從世界拿起來讀，Slime Hand）
      const a = rs.az * D2R, x = rs.at[0] + Math.sin(a) * .1, z = rs.at[1] - Math.cos(a) * .1, g = groundR(x, z), hb = hitBox(.5, .5, .5, x, g + .9, z, W.scene);
      isleInter(hb, 'islePenNote', '雲圈的便條', { label: '看看牌子下面的便條', act: () => { try { openPaper(PAPERS.isle_pen, hb); } catch (e) { isleErr(e, 'slimes.pen'); } } }, 'R');
      setMesh('note', 'R', mergeParts([[new THREE.BoxGeometry(.24, .17, .012), '#fffbeb', M4(x, g + .92, z, -.08, Math.PI - a, .05)], [new THREE.BoxGeometry(.03, .03, .02), '#b45309', M4(x, g + .99, z, 0, Math.PI - a, 0)]]), () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 }));
    }
  }
  function bigBell() { // 崖頂的大風鈴：低低的一聲；沒有在敲的一串時，一陣風吹來換題
    try { nkSfx.bell(130.81, 1.2); setTimeout(() => nkSfx.bell(196, .5), 180); } catch (e) { }
    const B = ST.bell; if (B.p && !B.lit.length && !(B.gust > 0) && !B.sing.length && !(B.solve > 0) && !B.done) bellNext();
  }
  function modelTap() { // 崖腳的小模型：照架子順序輕輕響一遍；自由彈時一陣風吹來換題
    const B = ST.bell; ST.by.B.forEach((s, i) => setTimeout(() => { try { nkSfx.bell(fOf(B.p ? B.p[i] : i) * 2, .25); } catch (e) { } s.kick = Math.max(s.kick, .3); }, i * 110));
    if (B.p && B.rest > 0 && !B.done) bellNext();
  }
  function echo() { // 回音洞：把最後敲的那個音回三次；剛解開一題（20 s 內）回整段音階 → 彩蛋
    const B = ST.bell, last = B.hist[B.hist.length - 1];
    if (ST.t - B.echoT < CH.echo) { const n = lo() ? 5 : 8; for (let r = 0; r < n; r++) setTimeout(() => { try { nkSfx.bell(fOf(r), .5); } catch (e) { } }, 300 + r * 160); setTimeout(() => egg('sky_echo'), 300 + n * 160); return; }
    if (last == null) { try { sfx.squish(.2, .5); } catch (e) { } return; }
    for (let i = 0; i < 3; i++) setTimeout(() => { try { nkSfx.bell(fOf(last), .5 / (i + 1)); } catch (e) { } }, 350 + i * 420);
  }

  /* ---------- 同時可見（A4 裁定）與淡入 ---------- */
  function eligible(s) {
    if (!ST.onI[s.sky] || s.gone > 0) return false;
    const id = s.sp.id; if (id === 'cloud') return s.st !== 'hide'; if (id === 'rainbow') return s.alpha >= RB.show; if (id === 'moonl') return DN.night >= .5; return true;
  }
  function rank() {
    const c = ST.cand, cam = W.cam.position; c.length = 0;
    for (const s of ST.all) { s.rk = false; if (!eligible(s)) continue; s.d2 = (s.x - cam.x) ** 2 + (s.fy + .5 - cam.y) ** 2 + (s.z - cam.z) ** 2; c.push(s); }
    c.sort(byD); const n = lo() ? VIS.nLow : VIS.n; for (let i = 0; i < c.length && i < n; i++) c[i].rk = true;
  }
  function fadeStep(dt) {
    for (const s of ST.all) {
      const m = s.m, id = s.sp.id; if (!m.visible) { s.fade = 0; continue; }
      s.fade = Math.min(1, s.fade + dt / VIS.fade);
      const pf = s.puff > 0 ? (s.puff > CL.puffT - .15 ? sm(CL.puffT - .15, CL.puffT, s.puff) : s.puff < .4 ? 1 - s.puff / .4 : 0) : 1; // 吹散：0.15 s 散掉、最後 0.4 s 聚回來
      const a = s.fade * pf * (id === 'rainbow' ? Math.min(1, s.alpha * 1.6) : 1);
      s.U.uFade.value = a; const ud = m.userData; ud.body.material.depthWrite = a > .95;
      if (ud.acc) { if (ud.acc.material.transparent) ud.acc.material.opacity = a; ud.acc.visible = a > .25; }
      if (id === 'cloud') { if (ud.shadow) ud.shadow.position.y = (s.g - s.fy) / m.scale.y + .03; s.pick = s.st !== 'hide' && !(s.puff > 0); } // 雲朵的圓影貼在草地上
      else if (id === 'rainbow') s.pick = s.pick && a > .4;
    }
  }
  function meshVis() { for (const o of ST.meshL) o.visible = !!(ISLE.on && ST.onI[o.userData.sl]); }

  /* ---------- 排名點與顏色點（DOM，跟著史萊姆；0 次繪製，5.6、5.7） ---------- */
  function tagEl(i) {
    let t = ST.tags[i]; if (t) return t; const el = document.createElement('div'); el.className = 'isle-sltag';
    el.style.cssText = 'position:absolute;transform:translate(-50%,-50%);pointer-events:none;font:800 13px/1 Inter,sans-serif;letter-spacing:1px;white-space:nowrap;text-shadow:0 1px 3px #000,0 0 2px #000;display:none';
    (document.getElementById('fxl') || document.body).appendChild(el); t = ST.tags[i] = { el, txt: '', on: false }; return t;
  }
  function tagsDraw() {
    let n = 0; const cam = W.cam, w = innerWidth, h = innerHeight;
    if (ISLE.on && !(typeof GUI !== 'undefined' && GUI.kind)) for (const s of ST.all) {
      if (n >= 8 || !s.m.visible) continue; const id = s.sp.id; let txt = '', col = '#fff';
      if (id === 'chime' && ST.bell.p && (s.lit || s.rev > 0)) { txt = '•'.repeat(ST.bell.p[s.k] + 1); col = s.lit ? '#fde68a' : '#99f6e4'; } // 第幾長（1＝最長）
      else if (id === 'rainbow' && s.pick && s.ci >= 0) { txt = '•'.repeat(s.ci + 1); col = HUE[s.ci]; }                                   // 紅 1～紫 7
      if (!txt) continue; const p = s.m.position, dx = p.x - cam.position.x, dz = p.z - cam.position.z; if (dx * dx + dz * dz > 144) continue;
      V1.set(p.x, p.y + .45 * s.m.scale.y, p.z).project(cam); if (V1.z > 1 || Math.abs(V1.x) > 1.05 || Math.abs(V1.y) > 1.05) continue;
      const t = tagEl(n++); if (t.txt !== txt) { t.txt = txt; t.el.textContent = txt; } t.el.style.color = col;
      t.el.style.left = ((V1.x * .5 + .5) * w).toFixed(1) + 'px'; t.el.style.top = ((-V1.y * .5 + .5) * h).toFixed(1) + 'px'; if (!t.on) { t.on = true; t.el.style.display = ''; }
    }
    for (let i = n; i < ST.tags.length; i++) { const t = ST.tags[i]; if (t.on) { t.on = false; t.el.style.display = 'none'; } }
  }

  /* ---------- 每格 ---------- */
  function step(dt) {
    ST.t += dt; ST.f++;
    if (!ST.all.length) return;
    if ((ST.f & 63) === 0 && !W.slimes.includes(ST.all[0])) { relist(); if (!ST.all.length) return; } // 被整批丟掉（離開多人房間）：等 spawnAllSlimes 重生
    for (const id of IDS) ST.onI[id] = !!(ISLE.on && ISLE.lod[id] === 2 && openOf(id));
    if (!ISLE.on) { if (ST.anyOn) { ST.anyOn = false; for (const s of ST.all) s.rk = false; meshVis(); } return; }
    ST.anyOn = true;
    const mv = ISLE.mod.move; ST.dr = mv && mv.api && mv.api.inDraft ? mv.api.inDraft() : null;
    if (ST.onI.R) cloudStep(dt); if (ST.onI.W) rainStep(dt); if (ST.onI.B) bellStep(dt); if (ST.onI.M) moonStep(dt);
    if (ST.f % VIS.every === 0) rank();
    fadeStep(dt); meshVis();
  }
  function env() { const m = ST.mats.fcloud; if (m) m.emissiveIntensity = .06 + .5 * DN.night; } // 雲朵身上的星點夜裡亮起來

  /* ---------- 存檔、訊息、介面、開發者 ---------- */
  function give(sp, n, why) { // 給凝膠（信箱、風暴王的獎勵…）：不是採集，不算進每日上限、也不被上限擋（5.9「其他來源」）；回傳實際給了幾份
    if (!SP[sp]) return 0; n = Math.max(0, Math.min(99, Math.round(+n || 0))); if (!n) return 0;
    S.gel[sp] = (S.gel[sp] || 0) + n; discover(sp); try { renderHotbar(true); ui('inv'); } catch (e) { } return n;
  }
  const dev = {
    shots: { // ISLE.dev.shot(名)：[x, z, y, yaw, pitch]
      clouds: [-47.5, 38.5, 140.4, .55, .22],      // 牧場矮風柱群之間往西北看雲朵
      rainbow: [-45.6, -12.7, 150.4, .94, -.25],   // 霧池東南岸往 306° 低頭看（5.6 驗算表第一列）
      chime: [46.0, -1.8, 146.0, Math.PI - .3, .12], // 崖壁步道第 2 段往外（南）看風鈴
      moongrass: [-1.4, -41.8, 210.4, 0, -.2],     // 月光草地北緣往南看
    },
    sl: () => ({ all: ST.all.length, vis: ST.all.filter(s => s.m.visible).length, by: Object.fromEntries(Object.entries(ST.by).map(([k, v]) => [k, v.map(s => ({ k: s.k, st: s.st || '', x: +s.x.toFixed(1), y: +s.fy.toFixed(2), z: +s.z.toFixed(1), vis: s.m.visible, rk: s.rk, a: +(s.alpha || 0).toFixed(2), cool: +s.cool.toFixed(1), pick: s.pick !== false }))])), on: Object.assign({}, ST.onI), bell: { p: ST.bell.p, lit: ST.bell.lit.slice(), free: ST.bell.free, done: ST.bell.done, seed: ST.bell.seed, rest: ST.bell.rest }, rbPts: ST.rb.n, today: JSON.parse(JSON.stringify(S.sky.sl)) }),
    slday: () => { S.sky.sl.d = -1; return day(); },     // 強迫換日（測上限）
    hue: n => { const c = S.sky.sl; for (let i = 0; i < 7; i++) c.hue[i] = Math.min(999, c.hue[i] + (Math.round(+n) || 1)); save(); return c.hue.slice(); },
    bell: cmd => { const B = ST.bell; if (cmd === 'solve') { if (B.p) { B.lit = [...ST.by.B.keys()]; B.solve = .01; B.free = true; } } else if (cmd === 'next') bellNext(); else if (cmd === 'order') return ST.by.B.map((s, i) => [i, B.p && B.p[i]]); return { p: B.p, lit: B.lit.slice() }; },
    pen: (go) => { // 雲圈測試：讓幾隻雲變睏（go＝'in' 直接放進圈裡）
      const L = ST.by.R.filter(s => s.st === 'float' && !(s.gone > 0)).slice(0, PEN.need[lo() ? 1 : 0]), rg = ISLE_MAP.spots.R.ring;
      L.forEach((s, i) => { toSleep(s); if (go === 'in') { s.x = rg[0] + Math.cos(i * 2) * 1.5; s.z = rg[1] + Math.sin(i * 2) * 1.5; } }); return L.map(s => s.skyK);
    },
    tgt: () => ST.tgt.length,
    rbfind: () => { // 找一組「站在岸上這一點、看得到可見點集裡的那一點」（驗收用：島面有起伏，草稿 5.6 的驗算站位不一定剛好）
      const R = ST.rb, [px, pz] = ISLE_MAP.isles.W.pool; if (!R.n) return null;
      for (let a = 0; a < 360; a += 5) for (const r of RB.shore) { const x = px + Math.cos(a * D2R) * r, z = pz + Math.sin(a * D2R) * r, g = gAt(x, z, ISLE_MAP.isles.W.y + 4); if (g == null || g < ISLE_MAP.isles.W.y - .3) continue;
        for (let i = 0; i < R.n; i++) { const cx = R.pts[i * 3], cy = R.pts[i * 3 + 1], cz = R.pts[i * 3 + 2], th = antiAng(cx, cy, cz, x, g + 1.62, z); if (th > 40 && th < 44 && Math.hypot(cx - x, cy - g - 1.62, cz - z) < 5.5) return { stand: [+x.toFixed(2), +z.toFixed(2), +g.toFixed(2)], at: [cx, cy, cz], th: +th.toFixed(1) }; } }
      return null;
    },
    rbput: (k, x, y, z) => { const s = ST.by.W[+k || 0]; if (!s) return null; s.x = s.tx = +x; s.z = s.tz = +z; s.cy = s.ty = +y; s.gone = 0; s.wait = 60; return s.skyK; }, // 把一隻彩虹放到指定位置（驗收 5.19）
  };
  // 裝飾零件的形狀（game.js decoGeo 的 default → sky.js isleDecoGeo → 這裡；大小對齊 decoGeo 的 0.2 m 級距）。不認得回 null
  function decoGeo(k) {
    if (/^hue[0-6]$/.test(k)) { const g = new THREE.CylinderGeometry(.22, .22, .07, 3); g.rotateY(Math.PI / 6); return g; } // 虹片：扁的三角稜鏡片
    if (k === 'skypuff') { const g = new THREE.IcosahedronGeometry(.22, 1); g.scale(1.25, .7, 1); return g; }          // 雲團：扁扁一朵
    if (k === 'skybow') return new THREE.TorusGeometry(.2, .05, 8, 24, Math.PI);                                        // 小虹：立著的半圈
    if (k === 'skybell') return new THREE.LatheGeometry([[0, .2], [.05, .19], [.09, .12], [.12, .02], [.17, -.07], [.15, -.09], [0, -.09]].map(p => new THREE.Vector2(p[0], p[1])), 16); // 鈴鐺：繞軸旋轉的鐘形
    return null;
  }

  isleModule('slimes', {
    order: 40,
    decoGeo,
    build() {
      prepGeo();
      for (const [id, e] of Object.entries(EGG)) { try { regEgg(id, e[0], e[1], e[0]); } catch (er) { isleErr(er, 'slimes.regEgg'); } }
      { const sp = SP.cloud || SP.grass, m = slimeMesh(sp, true), U = m.userData.U; U.uFade = { value: 1 }; islePrewarm(skyMat(U)); m.userData.body.material.dispose(); } // 暖機：isleSlime 的 program
      bellBuild(); vialBuild(); inters();
      isleJob('slimes:rainbow', rainPrep(), 7);
    },
    late() { spawn(); bellTargets(); },
    enter() { spawn(); },
    exit() { for (const s of ST.all) s.rk = false; tagsDraw(); },
    refresh() { spawn(); },
    step, env,
    draw() { if (ISLE.on && ST.onI.B) drawB(); if (ST.tags.length) tagsDraw(); else if (ISLE.on && (ST.onI.B || ST.onI.W)) tagsDraw(); },
    slime: {
      spawn,
      move: (s, dx, dz) => s.sp.id === 'moonl' ? moonMove(s, dx, dz) : false,
      vis: s => !!s.rk && !(s.gone > 0) && ST.onI[s.sky] && (s.sp.id !== 'rainbow' || s.alpha >= RB.show),
      steer: (s, dt, dist, cool) => s.sp.id === 'moonl' && !cool ? moonSteer(s, dt, dist) : null,
      y: s => s.fy,
      hit,
      label(s, key) {
        const sp = s.sp, rc = RAR[sp.rar], nm = `${key}${sp.name} <span style="color:${rc.c}">${rc.n}</span>`, hint = t => ` · <span style="color:#c4b5fd">${t}</span>`;
        if (sp.id === 'rainbow') return DN.night >= .5 ? nm + hint('牠睡著了，白天再來') : nm + ` · 採集 ${s.hits}/3 · 現在是${HUE_N[Math.max(0, s.ci)]}色（${Math.max(0, s.ci) + 1}）`;
        if (sp.id === 'chime') { const B = ST.bell; return `${key}敲一下 · ${sp.name}` + (B.done ? hint('今天唱夠了，可以隨便彈') : B.free ? hint('自由彈') : B.lit.length ? hint(`已經敲對 ${B.lit.length} 個`) : hint('從最長的那隻開始')); }
        if (s.cool > 0) return nm + ` · 休息中 ${Math.ceil(s.cool)} 秒`;
        if (sp.id === 'cloud') {
          if (s.st === 'sleep' || s.st === 'pen') return `${key}撥一下${hint('趕進雲圈')}`;
          if (s.st === 'big') return `${key}大雲朵 · 採集 ${s.hits}/3${hint('站在地上也捏得到，慢慢捏')}`;
          return nm + ` · 採集 ${s.hits}/3` + (umbOpen() ? hint('收傘才捏得到') : !airborne() ? hint('在風柱裡才捏得到') : hint('慢慢捏'));
        }
        return nm + ` · 採集 ${s.hits}/3` + (!P.sneak && !ST.moon.call ? hint('站著別動，牠會自己過來') : '');
      },
      holdT: t => t && t.type === 'slime' && t.sl && t.sl.sky ? (t.sl.sp.id === 'cloud' ? CL.hold : t.sl.sp.id === 'chime' ? Infinity : 0) : 0, // 雲朵 0.62 s、風鈴不連敲（5.4、5.7）
      feat,
      jelly(J, sp) { // 彩虹：紅到紫的 7 段直條漸層（5.10）
        if (!sp.grad || !J || !J.geo) return false; prepGeo(); if (!C1) return false;
        const col = J.geo.attributes.color, cs = sp.grad.map(c => new THREE.Color(c));
        for (let i = 0; i < J.n; i++) { const x = J.base[i * 3], y = J.base[i * 3 + 1], k = Math.max(0, Math.min(6, Math.floor(((x + y) / 4 + .5) * 7))); C1.copy(cs[k]).lerp(WHITE, Math.max(0, Math.min(.2, y * .12 + .05))); col.setXYZ(i, C1.r, C1.g, C1.b); }
        col.needsUpdate = true; const m = J.mesh.material; if (m.attenuationColor) m.attenuationColor.set('#ffffff'); if (m.emissive) { m.emissive.set('#000000'); m.emissiveIntensity = 0; }
        return true;
      },
      slice(sp, q) { if (!sp || sp.id !== 'chime') return; try { nkSfx.bell(CH.freqLow[ST.si++ % 5] * (q > .9 ? 2 : 1), .4 + .5 * Math.max(0, q)); } catch (e) { } }, // 風鈴的捏捏：每一刀「叮」一聲，一路往上爬
      decoUse(k, d) { // 虹片：放一片扣一片、拿掉還回去（照苔光，H23）
        const m = /^hue([0-6])$/.exec(k || ''); if (!m) return true; const h = S.sky.sl.hue, i = +m[1];
        if (d < 0) { if (!(h[i] > 0)) { try { toast(`還沒有${HUE_N[i]}虹片：到彩虹瀑布島的霧池收集`); } catch (e) { } return false; } h[i]--; } else h[i] = Math.min(999, h[i] + 1);
        return true;
      },
    },
    save: { keys: ['sl'], fresh: () => ({ sl: slFresh() }), san: (o, c) => ({ sl: sanSl(o.sl, c) }) },
    net: {
      note: { f: { a: ['i', 0, 7] }, rate: .4, recv: (m, pl) => netNote(m, pl) },                 // 風鈴合奏：敲了第 a 個架
      bell: { f: { sd: ['i', 0, 2147483647] }, from: 'host', recv: (m, pl) => netBell(m, pl) },  // 房主的題目（只收房主送的）
      breset: { f: {}, rate: 1, recv: (m, pl) => netReset(pl) },                               // 一起重來
    },
    ui: { hue: () => (typeof S !== 'undefined' && S && S.sky && S.sky.sl ? S.sky.sl.hue.slice() : [0, 0, 0, 0, 0, 0, 0]) }, // 裝飾桌的虹片存量（Decor.tsx）
    dev,
    api: { give, capLeft: sp => { const c = day(); return Math.max(0, capOf(c, sp) - (sp === 'chime' ? c.n.bell : c.n[sp] || 0)); } },
    pure: { rng, kendall, bellLayout, needLeft, dayRoll, capOf, capOK, antiAng, bandK, dayK, sanSl, slFresh, sdEnc, sdDec, ysOf, ropeOf, lenOf, CAP, CH, RB, CL, PEN, MN, NUM, SPEC },
  });
})();

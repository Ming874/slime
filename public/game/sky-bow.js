'use strict';
/* ============================================================
   第 5 堂空島：A5 弓（sky-bow.js）：雲杉獵弓（拿出、拉弓、放箭、輔助瞄準）、晴天箭的箭池與命中判定、靶場與練習弓、店裡的弓、手機弓鍵。
   設計出處：drafts/boss.md 5.2～5.5（數字都從那裡來，下面每個常數註明段號）；docs/lesson5-impl-plan.md 2.11（輸入掛勾）、A6（價格、何時能買）、D6、附錄 C、4.2 A5 驗收 B-1～B-6。

   怎麼接到遊戲裡（不改 game.js；掛勾在 M0 都做好了）：
   - 輸入（只有這個模組能登記 input，計畫書 2.11）：isleKey＝R 拿出／收起；isleDown＝拿著弓時左鍵開始拉、拉弓中右鍵取消（回 true 時 game.js 不設 IN.hold、不互動）；
     isleUp＝放開左鍵放箭（手機：放開拉弓的那根手指）；isleBtnAct＝手機手掌鍵：拿著弓、準星沒對著東西＝按住拉弓、同一根手指拖曳＝瞄準（setPointerCapture，拖過別的鍵也不誤按）、
     放開＝射；對著東西＝收弓、照舊互動；拉弓中另一根手指點 #isleBtnBowX＝取消。isleActKn＝拿著弓時不在手上捏（E 對著東西＝收弓再互動）。
   - 什麼時候能拿／能拉（5.3.3）：只在空島模式（地面按 R：自己的想法雲「弓留到空島上再拉吧。」一次）；熱氣球、被雲接住、對話、介面、捏東西、傘開著都不能拉
     （收傘後 0.3 s 才能拉）；搭熱氣球、開始對話、換快捷列、不在風暴戰中 30 s 沒拉弓會自動收起。拿著弓走 ×0.9、拉弓中 2.15 m/s 而且不能跑（核心 ISLE.mv 的 spdK、spd），照樣能跳。
   - 第一人稱（5.3.5）：工坊師傅的右手（game.js 的 VM，蒙皮網格）握拳握住弓把：每格在主鏡頭畫之前（draw）把手的姿勢、位置、手腕往「握弓」混過去（舉起／放下 0.25 s），
     弓是掛在手掌（VM.palm）底下的一個網格，跟著手走；往畫面中央斜 25°。蓄力全部畫在弓上：弦往後拉、弓臂彎、箭往後退、箭尖從暗橘慢慢亮，
     拉滿（按住 0.80 s）那一刻變成暖黃色＋「叮」（手機震 6 ms）——這是唯一的「可以放了」訊號（風暴王的核心只認滿弓）。準星對著可互動的東西時弓放低 0.08 m（不擋字）。
   - 箭（5.4）：從鏡頭往前 0.5 m 沿準星方向射出、不繼承玩家的速度；初速 20＋20c m/s、直飛段 10＋30c m 不下墜，之後重力 9 m/s²；最多 3 s、90 m。
     畫面上剛射出的 0.12 s 從弓上那支箭的位置「接」到真正的彈道（只是畫法，判定照真的彈道）。
     命中判定（5.4.4）：每支箭每格把「上一格→這一格」當線段，找最早碰到的：別的模組用 api.addTarget 登記的東西（線段對球）、靶場的三個靶（圓盤）、
     空島表面（REGION.walk 裡標了 isle 的表面：在表面以下、島底以上＝插進去，二分法找進入點；不呼叫 G()／H()：月光隧道附近 G 會回 −0.6）、有高度範圍的碰撞柱（isleCol）；
     雲海 y < 100 直接收回。**箭不碰史萊姆、玩家、朋友、NPC**（根本不在清單裡）。每支箭每格最多檢查 30 個登記的目標。
   - addTarget(t)：t = { c: Vector3（中心，對方自己更新）, r（半徑 m；箭的 0.15 m 這裡會加；r ≤ 0＝現在不算）, isle?（島代號，給了就只在人在那座島時算）, hit(arrow),
     on?（布林或函式：現在算不算）, assist?（布林或函式：輔助瞄準要不要吸過去） }。
     arrow = { p: 蓄力 0～1, full: 滿弓, pos: Vector3（箭尖）, dir: Vector3（單位向量）, ghost: 別人射的（只重播外觀，不呼叫 hit） }。
     hit 回傳：true＝箭插在那裡（之後跟著 t.c 走）、'gone'＝化成一團暖光消失、'drop'＝「叮」一聲彈開往下掉、其他＝穿過去繼續飛。
   - 輔助瞄準（5.4.6、計畫書 B-4）：S.sky.bow.aim：−1 自動（手機大、桌機小）、0 關、1 小（錐角 2.5°、最多拉 1.25°）、2 大（5°／2.5°，準星在錐角內時轉視角 ×0.7）。
     放箭那一刻找錐角內角度最小的 assist 目標，把箭往它轉。靶場不輔助（練的是自己的手感）。設定在筆記本的設定欄（Pause.tsx：data-act="isle" data-k="bow:aim:n"）。
   - 靶場（5.5；座標 ISLE_MAP.spots.R.range）：雲朵牧場南緣，射擊線 (−34, 44)、往南射；三個雲朵靶 12／24／40 m（左右錯開 +3.5／+1／−3 m，互不遮、避開雲樹；24 m 左右晃 ±0.5 m／4 s；40 m 左右 ±1 m／6 s、上下 ±0.3 m／5 s），
     判定：紅心 ≤ 0.45 m、中圈 ≤ 0.85 m、外圈 ≤ 1.35 m（含箭）。中靶鼓一下、中紅心加一聲鐘；每個靶第一次中紅心，靶下綁上一條彩帶（S.sky.range.bull 位元），
     三個都中過＝彩蛋 sky_range。不給凝膠、不給錢（5.5.3）。射擊線西邊的木架掛一把免費的練習弓（沒買弓的人也能學；只在射擊線附近能用，走出去自動掛回去），
     東邊木樁釘一張手寫便條「按住，等弓尖亮起來／再放開。」（"Slime Hand"，畫在靶場網格的貼圖上：不多一次繪製、字面朝北、不裁切）。
     拿弓的前 3 箭，弓旁貼一張手寫小提示（.isle-note，每格投影弓的位置、跟著弓走；不用 #prompt，它每 3 格會被 game.js 覆寫）。
   - 取得（5.2、計畫書 A6）：isleAddOwn('bow')＝雲杉獵弓 ¥1,500，大城市武器店（大件牆）與雲港雲朵商店（氣球師傅，sky-quest 的流程）同價；S.sky.st ≥ 1 才能結帳
     （之前武器店看得到、鐵伯說 later）；付錢當場拿到、不走氣球木箱（go: 'bag'；v0 留在 SHIP_KEYS 的 'bow' 會讓 purchase 照樣排一箱，step 每格把它拿掉）。雲港商店後牆掛一把（spots.P.bowWall）。
   - 多人（2.15）：isle 'arw' { o, d, p }（射的人→全部，0.5 s）只重播外觀、不判定命中；起點和送的人（房主轉發的 ps 狀態）差太多就改用他的位置。
   - 存檔：bow { aim −1～2, tog 0／1（1＝點一下開始拉、再點一下放）, tut 0～3（前 3 箭的提示）, trail 0／1（箭尾光痕） }、range { bull 0～7 }。
   - 跨模組 API（2.4.1）：holding()、drawK()、addTarget(t)、dropTarget(t)；另外 raise(on)（風暴王開打時自動拿出來）、tip(v)（上弓臂尖端的世界座標，給觸控的泡泡）、grip(v)（握弓的手腕，給桌機的泡泡）、arrows()（飛行中的箭，唯讀）、owned()。
   - 介面：ui bow:help（操作說明，有弓才回）、bow:aim（設定欄）；cmd aim／tog／trail。開發者：isleDev('bow', 子指令, …)（檔尾 dev）。

   圖層與效能（2.7、2.18；A5 配額平常 ≤ 3 次）：第一人稱的弓（握把、弓臂、弦、上好的箭）1 次（掛在手上、跟著鏡頭，0＋4 層）；箭池＋光痕 1 次（24 支／LOW 10 支，
   一個網格、頂點每格在 CPU 寫，不新建網格，第 4 層，沒有箭就不畫）；靶場（三個靶、彩帶、木架、練習弓、便條、射擊線）＋雲港後牆的弓 1 次（第 4 層，牧場或雲港的 L2 開著才畫）。
   三個網格共用一個材質＝一支著色器（customProgramCacheKey 'isleBow'：低多邊形標準材質＋貼圖＋頂點屬性 aPart：弓臂彎、弦往後、箭退、箭尖與光痕發光），開機暖機。不投影、不加光源。
   拿著弓時工坊的手照舊是 game.js 那 1 次（不另外畫手）；手上拿的凝膠、捏捏先藏起來。
   每格 CPU：箭 24 支 ×（表面查詢＋最多 30 個目標）；靶場兩個會晃的靶每格重寫約 1,700 個頂點（只在 70 m 內、L2 開著時）。熱路徑不 new Vector3、陣列、閉包。
   ============================================================ */
(() => {
  /* ---------- 常數（boss.md 5.4.1；單位：公尺、秒） ---------- */
  const BOW = {
    raise: .25,        // 拿出／收起（s，5.4.1）：動畫中不能拉弓
    drawMin: .20,      // 按住不到 0.20 s 放開＝不發射（誤觸保護，5.4.1）
    drawFull: .80,     // 按住 0.80 s 拉滿；蓄力 c = clamp((按住秒數 − 0.20) ÷ 0.60, 0, 1)（5.4.1）
    v0: 20, v1: 40,    // 初速 20 + 20c m/s（5.4.1）
    s0: 10, s1: 40,    // 直飛段 10 + 30c m：飛完這段才開始受重力（5.4.1：滿弓 40 m 內準星指哪裡就打哪裡）
    g: 9,              // 直飛段之後的重力（m/s²，5.4.1）
    life: 3.0,         // 箭最多活 3.0 s（5.4.1）
    maxD: 90,          // 路長超過 90 m 就收回（5.4.1）
    reload: .35,       // 放箭後 0.35 s 才能再拉（5.4.1）
    dmgC: 1,           // 「滿弓」的門檻：風暴王的核心只認 c ≥ 1（5.4.1；arrow.full）
    r: .15,            // 箭的判定半徑（5.4.1）：加在每個登記目標的半徑上
    walk: .9,          // 弓在手上、沒拉：走路速度 ×0.9（5.3.4）
    drawSpd: 2.15,     // 拉弓中：水平速度 2.15 m/s（走路 4.3 × 0.5，5.3.4；不能跑）
    zoom: 6,           // 滿弓時視角 −6°（跟著 c 縮；game.js 的 fov 每格自己平滑，放開約 0.2 s 回來；減少動態＝0，5.4.1）
    pool: 24, poolLow: 10, // 箭池：桌機 24 支、LOW 10 支（5.4.3）；不夠就收回最舊的
    stick: 8,          // 插在表面、靶、柱子上的箭留 8 s（5.4.1）
    fade: .5,          // 之後 0.5 s 縮小消失（s）
    umbGap: .3,        // 收傘後 0.3 s 才能拉（5.3.3）
    idle: 30,          // 不在風暴戰中、30 s 沒拉弓：自動收起（5.3.2）
    shakeT: 3, shakeA: .002, // 滿弓按超過 3 s：手輕輕抖，振幅 0.002 m（5.3.5；減少動態不抖）
    sea: ISLE_MAP.sea.y, // 雲海頂面（m）：箭掉到這以下就收回（5.4.4）
    checks: 30,        // 每支箭每格最多檢查幾個登記的目標（5.4.4）
    lead: .12,         // 剛射出的 0.12 s，畫面上從弓上的箭接到真正的彈道（s；只是畫法）
    len: .75,          // 箭長（m；pos 是箭尖）
    trail: .15,        // 光痕往回 0.15 s（5.4.3）
    lowAim: .08,       // 準星對著可互動的東西：弓放低 0.08 m（5.3.5：靶場便條、風暴鈴木牌在 3 m 處不被壓到）
    netNear: 150,      // 別人的箭離我超過 150 m 不重播（m）
    netFar: 4,         // 訊息的起點和送的人的位置差超過 4 m：改用他的位置（m；不信訊息自己帶的座標，計畫書 2.15）
    eye: 1.55,         // 別人的眼睛高（m，頭像的眼睛；game.js 自己是 1.62）
  };
  // 輔助瞄準（5.4.6；計畫書 B-4）：[錐角半角°, 箭的方向最多被拉°, 準星在錐角內時轉視角的倍率]；0 關、1 小、2 大。自動＝手機大、桌機小（任務指定；草稿原本桌機關）
  const AIMS = [null, [2.5, 1.25, 1], [5, 2.5, .7]];
  // 第一人稱握弓（5.3.5）：手的錨點（x 乘畫面半寬、y 乘半高，距鏡頭 d m；P 結尾＝直拿手機）、弓往畫面中央斜幾度、左右轉、俯仰（°）、
  // 前臂往哪裡（鏡頭座標的方向：往右下後方）、弓把在手掌座標裡的位置、弓長（× 畫面半高；5.3.5 的 0.9 × hh）、舉起時從多低升上來（× 半高）
  const BV = { ax: .5, ay: -.49, axP: .42, ayP: -.56, d: .78, cant: 25, yaw: -4, pitch: 0, F: [.42, -.5, .76], go: [0, .045, -.03], len: .9, drop: 1.2 };
  const BPOSE = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, c: 1.38, t: 1.05, sp: 0 }; // 握拳：手指、拇指彎（game.js VM_POSE 的格式；手腕的方向另外用四元數）
  // 弓的模型（實際尺寸，弓長 1.2 m；5.2「店裡的模型」）：握把半長、一支弓臂長、弓尖往弦那側多少、搭箭點高、箭在握把哪邊、弦最多往後、弓臂最多再彎（°）
  const BM = { R0: .11, L: .49, tipZ: .16, nockY: .09, ax: -.025, pull: .35, bend: 18 };
  const BC = { wood: '#5b3a22', limb: '#c08a4e', tip: '#3b2a1a', str: '#f8fafc', shaft: '#e7c99a', nock: '#334155', fl: '#f8fafc', head: '#fde68a' }; // 顏色（5.2、5.4.3）
  // 箭尖的光：暗橘（剛開始拉）→ 暖黃（拉滿）（5.3.5），不受光；拉滿那一刻再亮一下
  const GLOW = { dim: [.55, .24, .06], full: [1.7, 1.25, .45], pulse: .25 };
  // 靶場（5.5.1；射擊線讀 ISLE_MAP.spots.R.range，其他照草稿的相對位置）
  const SPR = (ISLE_MAP.spots && ISLE_MAP.spots.R && ISLE_MAP.spots.R.range) || [-34, 44, 137.5, 180];
  const RNG = {
    line: SPR, rack: [-35.8, 43.0], post: [-32.5, 43.0], // 射擊線、練習弓木架、便條木樁（5.5.1）
    // 三個靶：[離射擊線 m（往南）, 往東偏 m, 左右晃幅 m, 週期 s, 上下晃幅 m, 週期 s]（5.5.1）。草稿三個靶在同一條線上（x −34），12 m 那個（看起來 5.7°）會把後面兩個整個擋住；
    // 牧場的雲樹（spots.R.tree2 原本 (−35, 47.5)，M2 整合時已移到射擊線後方）原本在射擊線西南 4 m：12 m 往東 3.5 m、24 m 往東 1 m、40 m 往西 3 m，從射擊線中間看三個靶互不遮、也不被樹幹擋（樹幹在西 10°～18°）
    tg: [[12, 3.5, 0, 4, 0, 5], [24, 1, .5, 4, 0, 5], [40, -3, 1.0, 6, .3, 5]],
    y: 139.1, R: 1.2, mid: .7, bull: .3, hit: [.45, .85, 1.35], // 靶心高度（m）、外圈／中圈／紅心半徑、判定（紅心、中圈、外圈，含箭 0.15 m）
    zone: [-38, 40, -30, 46], slack: 1, // 練習弓能用的範圍 [x0, z0, x1, z1]（射擊線以北 4 m、以南 2 m，5.5.2）、多放寬 1 m 才掛回去
    near: 70, pop: .3, popK: .15,       // 靶場網格在 70 m 內才每格動；中靶鼓一下 0.3 s（1.15 → 1）
    five: 5,                            // 連續 5 箭沒拉滿：想法雲提醒一次（5.5.2）
  };
  const PT = { RIGID: 0, LIMB: 1, STR: 2, ARW: 3, TIP: 4, GLOW: 5, PAPER: 6 }; // 頂點屬性 aPart：不動、弓臂（會彎）、弦、上好的箭（跟著弦退）、上好的箭的箭尖（發光，亮度跟著蓄力）、飛行中的箭尖與光痕（發光）、便條（不受光）
  const UVW = [.97, .06];  // 貼圖右下角的白點（不是便條的零件都取這裡：頂點色 × 白＝頂點色）
  const NOTE = { w: 1.0, h: .4375, y: 1.3, v0: .125 }; // 便條：寬、高（m，和貼圖 512×224 同比例）、離地多高、貼圖下緣（v）
  const SHOW = { tut: 3 }; // 前 3 箭貼小提示（5.5.2）

  /* ---------- 狀態 ---------- */
  const ST = { out: false, k: 0, vk: 0, practice: false, draw: null, reload: 0, fullT: 0, idle: 0, hb: -1, umbT: 9, noFull: 0, said: {}, fov: 0, sticky: false, rmT: 0, rm: false, lastC: 0, glowP: 0, pull: 0, pullV: 0, popT: [0, 0, 0], ribbon: [0, 0, 0], low: 0, dom: {}, log: null };
  const M = { mat: null, U: null, tex: null, bow: null, arw: null, rng: null, rngBase: null, grp: [], rack: null, wall: null, wallAt: null, rackY: 0, lineY: SPR[2], rngV0: 0, rackDirty: true };
  const TGT = [];          // api.addTarget 登記的目標
  const ARW = [];          // 箭池（build 時依 LOW 建好，之後只重複用）
  const RT = [];           // 靶場三個靶：{ x, z, y, i, c: Vector3 }（中心每格算）
  let ARW_N = 0, ARW_SEQ = 0, ARW_ANY = false;
  // 每格共用的暫存（不在每格 new）
  const TV = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(), f: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const QV = { B: new THREE.Quaternion(), H: new THREE.Quaternion(), A: new THREE.Quaternion(), HP: new THREE.Quaternion(), G: new THREE.Quaternion(), bp: new THREE.Quaternion(), t: new THREE.Quaternion(), e: new THREE.Euler(), ok: false };
  const POSE = Object.assign({}, BPOSE), OFF = { x: 0, y: 0 }, HIT = { t: 2, k: 0, o: null, d: 0 }, DISC = { t: 0, d: 0 };
  const D2R = Math.PI / 180;

  /* ---------- 純函式（單元測試用 def._t 拿得到） ---------- */
  const drawC = t => Math.max(0, Math.min(1, (t - BOW.drawMin) / (BOW.drawFull - BOW.drawMin))); // 按住秒數 → 蓄力 c（5.4.1）
  const speedOf = c => BOW.v0 + (BOW.v1 - BOW.v0) * c;   // 初速（m/s）
  const straightOf = c => BOW.s0 + (BOW.s1 - BOW.s0) * c; // 直飛段（m）
  // 一格的彈道（直飛段內不下墜，之後 vy −= g·dt）：a 的欄位都是數字（測試也用這一份）
  function adv(a, dt) {
    a.qx = a.px; a.qy = a.py; a.qz = a.pz;
    if (a.s >= a.sp) a.vy -= BOW.g * dt;
    a.px += a.vx * dt; a.py += a.vy * dt; a.pz += a.vz * dt; a.s += Math.sqrt(a.vx * a.vx + a.vy * a.vy + a.vz * a.vz) * dt;
  }
  // 線段 q→p 對球（中心 c、半徑 r）：最早碰到的比例 0～1，沒碰到回 −1；起點就在球裡回 0
  function segSphere(qx, qy, qz, px, py, pz, cx, cy, cz, r) {
    const dx = px - qx, dy = py - qy, dz = pz - qz, fx = qx - cx, fy = qy - cy, fz = qz - cz;
    const a = dx * dx + dy * dy + dz * dz, b = 2 * (fx * dx + fy * dy + fz * dz), c = fx * fx + fy * fy + fz * fz - r * r;
    if (c <= 0) return 0; if (a < 1e-9) return -1;
    const disc = b * b - 4 * a * c; if (disc < 0) return -1;
    const t = (-b - Math.sqrt(disc)) / (2 * a); return t >= 0 && t <= 1 ? t : -1;
  }
  // 靶面（朝北的圓盤，平面 z＝cz）：線段穿過那個平面的比例與離靶心的距離；沒穿過回 null（out 由呼叫的人重複用）
  function segDisc(qx, qy, qz, px, py, pz, cx, cy, cz, out) {
    const dz = pz - qz; if (Math.abs(dz) < 1e-9) return null;
    const t = (cz - qz) / dz; if (t < 0 || t > 1) return null;
    const x = qx + (px - qx) * t, y = qy + (py - qy) * t; out.t = t; out.d = Math.hypot(x - cx, y - cy); return out;
  }
  const ringOf = d => d <= RNG.hit[0] ? 'bull' : d <= RNG.hit[1] ? 'mid' : d <= RNG.hit[2] ? 'out' : null; // 判定（5.5.1）
  // 輔助瞄準的等級：−1 自動（手機大、桌機小）
  const aimLv = (v, touch) => v === -1 || v == null ? (touch ? 2 : 1) : Math.max(0, Math.min(2, v | 0));
  // 靶在第 t 秒的偏移（x 左右、y 上下）（5.5.1）
  function tgOff(i, t, out) { const g = RNG.tg[i]; out.x = g[2] ? g[2] * Math.sin(t * 2 * Math.PI / g[3]) : 0; out.y = g[4] ? g[4] * Math.sin(t * 2 * Math.PI / g[5]) : 0; return out; }

  /* ---------- 小工具 ---------- */
  const snd = f => { try { if (S.sound && typeof audio === 'function') { const ac = audio(); if (ac && ac.state === 'running') f(ac, ac.currentTime); } } catch (e) { } };
  const think = (t, key) => { if (key) { if (ST.said[key]) return; ST.said[key] = 1; } try { if (typeof SELF !== 'undefined') bark(SELF, t); } catch (e) { } };
  const BS0 = () => ({ aim: -1, tog: 0, tut: 0, trail: 1 });
  const bs = () => (S.sky && S.sky.bow) || (S.sky ? (S.sky.bow = BS0()) : BS0());
  const rs = () => (S.sky && S.sky.range) || (S.sky ? (S.sky.range = { bull: 0 }) : { bull: 0 });
  const has = () => !!(S && S.own && S.own.bow) || ST.practice;
  const mapi = (m, k) => { const o = ISLE.mod[m]; return o && o.api && typeof o.api[k] === 'function' ? o.api[k]() : undefined; };
  const umbOpen = () => !!mapi('move', 'umbOpen');
  const catching = () => !!mapi('move', 'catching');
  const bossOn = () => !!mapi('boss', 'active');
  const level = () => aimLv(bs().aim, TOUCH);
  const talking = () => typeof TK !== 'undefined' && (TK.on || !!TK.cards);
  const fn = v => typeof v === 'function' ? v() : v;
  // 拿得出來嗎（5.3.3）：空島模式、沒在搭乘、沒在山洞、沒有介面、沒在對話、不在開場或主選單
  const canHold = () => ISLE.on && !RIDE.on && !CV.c && !GUI.kind && !talking() && !INTRO.on && !TITLE.on && !W.camAway;
  // 看得到弓嗎：上面那些＋傘沒開（手在傘上）＋手上沒拿著筆記本、手機之類的道具＋沒在被雲接住
  const showable = () => canHold() && !umbOpen() && !(VM.prop && VM.prop.visible) && !WARE.h && !catching();
  const canDrawNow = () => ST.out && ST.k >= 1 && showable();
  // 拉得動嗎（5.3.3、B-6）：舉好了、收傘超過 0.3 s、沒在手上捏、放箭的冷卻過了
  const canDraw = () => canDrawNow() && ST.umbT >= BOW.umbGap && !(typeof KN !== 'undefined' && KN.on) && GX.mode !== 'held' && ST.reload <= 0;

  /* ---------- 拿出、收起、拉弓、放箭 ---------- */
  function raise() {
    if (!has()) return false;
    if (!ISLE.on) { think('弓留到空島上再拉吧。', 'ground'); return false; } // 地面：同一次遊玩只說一次（5.3.3）
    if (!canHold()) return false;
    ST.idle = 0;
    if (!ST.out) { ST.out = true; ST.hb = S.hb; if (P) P.bow = true; snd((ac, t) => { noise(ac, t, .12, 900, 1, .05, 'bandpass'); tone(330, t + .05, .08, .025, 'triangle'); }); }
    return true;
  }
  function lower(quiet) {
    if (ST.draw) cancel(true);
    if (ST.out && !quiet) snd((ac, t) => noise(ac, t, .1, 700, 1, .04, 'bandpass'));
    ST.out = false; if (P) P.bow = false;
    if (ST.practice) { ST.practice = false; M.rackDirty = true; } // 練習弓放下＝掛回木架
  }
  function toggle() { if (ST.out) lower(); else raise(); }
  function begin(src, pid) {
    if (!canDraw()) return false;
    ST.draw = { t: 0, src, pid, full: false, x: null, y: null }; ST.idle = 0; ST.fullT = 0;
    snd((ac, t) => noise(ac, t, .28, 420, 2, .045, 'bandpass', .8)); // 弦慢慢被拉的吱聲
    if (src !== 'mouse') document.body.classList.add('isle-drawing');
    return true;
  }
  function cancel(quiet) {
    if (!ST.draw) return; ST.draw = null; document.body.classList.remove('isle-drawing');
    if (!quiet) snd((ac, t) => tone(220, t, .08, .02, 'triangle'));
  }
  // 放開：按不到 0.20 s 不發射（5.4.1）
  function release() {
    const D = ST.draw; if (!D) return false; ST.draw = null; document.body.classList.remove('isle-drawing');
    if (D.t < BOW.drawMin || !canDrawNow()) return false;
    fire(drawC(D.t)); return true;
  }
  // 發射：鏡頭往前 0.5 m、沿準星方向（輔助瞄準在這裡轉）；c＝蓄力
  function fire(c) {
    const cam = W.cam, d = cam.getWorldDirection(TV.d), o = TV.e.copy(cam.position).addScaledVector(d, .5);
    assist(o, d);
    const a = spawn(o, d, c, false);
    if (a && M.bow && M.bow.visible) { M.bow.localToWorld(TV.f.set(BM.ax, BM.nockY, BM.tipZ + Math.max(0, ST.pull) - BOW.len)); a.lx = TV.f.x - o.x; a.ly = TV.f.y - o.y; a.lz = TV.f.z - o.z; } // 畫面上從弓上的箭接過去
    ST.reload = BOW.reload; ST.pullV = 0; ST.lastC = c; ST.idle = 0;
    const b = bs(); if (b.tut < SHOW.tut) b.tut++;
    if (c < 1) { if (++ST.noFull >= RNG.five) { ST.noFull = 0; think('弓尖亮起來再放，箭才飛得直。', 'five'); } } else ST.noFull = 0; // 連續 5 箭沒拉滿（5.5.2）
    snd((ac, t) => { tone(196 + 60 * c, t, .18, .05, 'triangle'); noise(ac, t, .07, 2600, 1.2, .07 * (.5 + c), 'highpass'); }); // 弦彈回去的「繃」＋風聲
    if (typeof NET !== 'undefined' && NET.on) isleSend('arw', { o: [+o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2)], d: [+d.x.toFixed(4), +d.y.toFixed(4), +d.z.toFixed(4)], p: +c.toFixed(3) });
    return a;
  }
  // 輔助瞄準（5.4.6）：錐角內角度最小的 assist 目標，把方向 d 往它轉（最多 pull°）
  function assist(o, d) {
    const A = AIMS[level()]; if (!A) return null;
    let best = null, ba = A[0] * D2R;
    for (let i = 0; i < TGT.length; i++) {
      const t = TGT[i]; if (!t || !t.c || !(+t.r > 0) || !fn(t.assist) || t.on === false || (typeof t.on === 'function' && !t.on())) continue;
      const v = TV.a.copy(t.c).sub(o), L = v.length(); if (L < .5 || L > BOW.maxD) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, v.dot(d) / L))); if (ang < ba) { ba = ang; best = t; }
    }
    if (!best) return null;
    const v = TV.a.copy(best.c).sub(o).normalize(), ang = Math.acos(Math.max(-1, Math.min(1, v.dot(d)))), turn = Math.min(ang, A[1] * D2R);
    if (ang > 1e-5) { const k = Math.sin(turn) / Math.sin(ang); d.multiplyScalar(Math.sin(ang - turn) / Math.sin(ang)).addScaledVector(v, k).normalize(); }
    return best;
  }
  // 準星在 assist 目標的錐角內（「大」的黏滯，5.4.6）
  function stickyNow() {
    if (!ST.draw || level() !== 2 || !TGT.length) return false;
    const cam = W.cam, d = cam.getWorldDirection(TV.b), lim = Math.cos(AIMS[2][0] * D2R);
    for (let i = 0; i < TGT.length; i++) { const t = TGT[i]; if (!t || !t.c || !(+t.r > 0) || !fn(t.assist)) continue; const v = TV.c.copy(t.c).sub(cam.position), L = v.length(); if (L > .5 && v.dot(d) / L > lim) return true; }
    return false;
  }

  /* ---------- 箭池（5.4.3） ---------- */
  // 一支箭：數字欄位給彈道（adv），pos／dir 是給 hit(arrow) 看的 Vector3（每支一份，建池時就 new 好）
  function mkArrow(i) { return { i, st: 0, seq: 0, ghost: false, p: 0, full: false, px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, vx: 0, vy: 0, vz: 0, s: 0, sp: 0, t: 0, lx: 0, ly: 0, lz: 0, tg: null, tgi: -1, ox: 0, oy: 0, oz: 0, sc: 1, drawn: false, tag: null, res: '', cell: null, cols: null, pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1) }; }
  function spawn(o, d, c, ghost) {
    if (!ARW_N) return null;
    let a = null, old = null;
    for (let i = 0; i < ARW_N; i++) { const q = ARW[i]; if (!q.st) { a = q; break; } if (!old || q.seq < old.seq) old = q; }
    if (!a) { a = old; freeArrow(a); } // 池子滿了：收回最舊的（5.4.3）
    const v = speedOf(c);
    a.st = 1; a.seq = ++ARW_SEQ; a.ghost = !!ghost; a.p = c; a.full = c >= BOW.dmgC;
    a.px = a.qx = o.x; a.py = a.qy = o.y; a.pz = a.qz = o.z; a.vx = d.x * v; a.vy = d.y * v; a.vz = d.z * v; a.s = 0; a.sp = straightOf(c); a.t = 0;
    a.lx = a.ly = a.lz = 0; a.tg = null; a.tgi = -1; a.sc = 1; a.tag = ghost ? null : ST.log; a.res = ''; a.cell = null; a.cols = null;
    a.pos.set(a.px, a.py, a.pz); a.dir.copy(d); ARW_ANY = true;
    return a;
  }
  function freeArrow(a) {
    if (a.tag && !a.res) a.tag.miss++;
    a.st = 0; a.tg = null; a.tgi = -1; a.tag = null;
  }
  // 每格：飛、判定、插著、淡出
  function arrowsStep(dt) {
    let any = false;
    for (let i = 0; i < ARW_N; i++) {
      const a = ARW[i]; if (!a.st) continue; a.t += dt;
      if (a.st === 1 || a.st === 3) flyStep(a, dt);
      else if (a.st === 2) { // 插著：跟著登記的目標或靶走；8 s 後縮小消失
        if (a.tgi >= 0) { const r = RT[a.tgi]; a.px = r.c.x + a.ox; a.py = r.c.y + a.oy; a.pz = r.c.z + a.oz; }
        else if (a.tg) { if (TGT.indexOf(a.tg) < 0) { a.tg = null; a.t = Math.max(a.t, BOW.stick); } else { a.px = a.tg.c.x + a.ox; a.py = a.tg.c.y + a.oy; a.pz = a.tg.c.z + a.oz; } }
        if (a.t > BOW.stick) { a.sc = 1 - (a.t - BOW.stick) / BOW.fade; if (a.sc <= 0) freeArrow(a); }
      } else if (a.st === 4) { a.sc -= dt / .2; if (a.sc <= 0) freeArrow(a); } // 飛太久、太遠：0.2 s 縮掉
      if (a.st) { a.pos.set(a.px, a.py, a.pz); any = true; }
    }
    ARW_ANY = any;
  }
  function flyStep(a, dt) {
    adv(a, dt);
    const sp = Math.hypot(a.vx, a.vy, a.vz) || 1; a.dir.set(a.vx / sp, a.vy / sp, a.vz / sp);
    if (a.py < BOW.sea) { freeArrow(a); return; }      // 掉進雲海：直接收回（5.4.4）
    if (a.t > BOW.life || a.s > BOW.maxD) { a.st = 4; return; }
    HIT.t = 2; HIT.k = 0; HIT.o = null;
    // ① 登記的目標（線段對球）、② 靶場的靶（圓盤）——取最早的
    if (a.st === 1 && !a.ghost) {
      let n = 0;
      for (let j = 0; j < TGT.length && n < BOW.checks; j++) {
        const t = TGT[j]; if (!t || !t.c || (t.isle && ISLE.cur && t.isle !== ISLE.cur)) continue;
        if (!(+t.r > 0) || t.on === false || (typeof t.on === 'function' && !t.on())) continue; // r ≤ 0＝現在不算（風暴王用 r＝0 關掉沒外露的核心）
        n++; const r = (+t.r || 0) + BOW.r, u = segSphere(a.qx, a.qy, a.qz, a.px, a.py, a.pz, t.c.x, t.c.y, t.c.z, r);
        if (u >= 0 && u < HIT.t) { HIT.t = u; HIT.k = 1; HIT.o = t; }
      }
    }
    if (a.st === 1 && RT.length && Math.abs(a.px - RNG.line[0]) < 8 && a.pz > RNG.line[1] && a.pz < RNG.line[1] + 46) { // 靶場附近才算靶
      for (let j = 0; j < RT.length; j++) { const r = RT[j], q = segDisc(a.qx, a.qy, a.qz, a.px, a.py, a.pz, r.c.x, r.c.y, r.c.z - .2, DISC); if (q && q.d <= RNG.hit[2] && q.t < HIT.t) { HIT.t = q.t; HIT.k = 2; HIT.o = r; HIT.d = q.d; } }
    }
    // ③ 空島表面、碰撞柱：這一格終點在實心裡 → 二分法找進入點
    if (solidAt(a, a.px, a.py, a.pz)) {
      let lo = 0, hi = 1;
      for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (solidAt(a, a.qx + (a.px - a.qx) * m, a.qy + (a.py - a.qy) * m, a.qz + (a.pz - a.qz) * m)) hi = m; else lo = m; }
      if (hi < HIT.t) { HIT.t = hi; HIT.k = 3; HIT.o = null; }
    }
    if (HIT.k === 0) return;
    const u = HIT.t, x = a.qx + (a.px - a.qx) * u, y = a.qy + (a.py - a.qy) * u, z = a.qz + (a.pz - a.qz) * u;
    if (HIT.k === 1) { // 別的模組的目標
      const t = HIT.o; a.pos.set(x, y, z);
      let r = false; try { r = t.hit(a); } catch (e) { isleErr(e, 'bow.hit'); }
      if (r === true) stick(a, x, y, z, t);
      else if (r === 'gone') { glowPuff(x, y, z); freeArrow(a); }
      else if (r === 'drop') { a.px = x; a.py = y; a.pz = z; a.vx *= -.12; a.vz *= -.12; a.vy = 1.5; a.s = a.sp; a.st = 3; snd((ac, tt) => { tone(1760, tt, .12, .03); tone(2640, tt + .02, .1, .015); }); }
      return;
    }
    if (HIT.k === 2) { rangeHit(a, HIT.o, x, y, z, HIT.d); return; }
    stick(a, x + a.dir.x * .1, y + a.dir.y * .1, z + a.dir.z * .1, null); // 插進去 0.1 m
    if (a.tag) { a.res = 'miss'; a.tag.miss++; }
    if (!a.ghost) thock(x, z);
  }
  function stick(a, x, y, z, t) {
    a.st = 2; a.t = 0; a.px = x; a.py = y; a.pz = z; a.tg = t || null;
    if (t) { a.ox = x - t.c.x; a.oy = y - t.c.y; a.oz = z - t.c.z; }
  }
  // 那一點在實心裡嗎：空島表面（表面以下、島底以上）或有高度範圍的碰撞柱
  function solidAt(a, x, y, z) {
    const walk = REGION.walk;
    for (let i = 0; i < walk.length; i++) {
      const s = walk[i]; if (!s.isle) continue; const b = s.box; if (b && (x < b[0] || x > b[2] || z < b[1] || z > b[3])) continue;
      const top = s.fn(x, z, y); if (top == null || y > top) continue;
      const bot = s.bot ? s.bot(x, z, top) : top - 2; if (bot == null || y >= bot) return true;
    }
    const ci = Math.floor(x / 8), cj = Math.floor(z / 8), key = ci * 100003 + cj;
    if (a.cell !== key) { a.cell = key; a.cols = W.cols.get(ci + ',' + cj) || null; } // 換格子才查一次（字串只在換格時產生）
    const cs = a.cols; if (!cs) return false;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i]; if (!c.yr || y < c.yr[0] || y > c.yr[1]) continue; // 只認有高度範圍的（空島上的柱子都有；地面的無限高柱子不算）
      if (c.box ? (x >= c.box[0] && x <= c.box[2] && z >= c.box[1] && z <= c.box[3]) : (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) <= c.r * c.r) return true;
    }
    return false;
  }
  function thock(x, z) {
    if (!P || Math.hypot(x - P.x, z - P.z) > 30) return;
    snd((ac, t) => { noise(ac, t, .06, 500, 1, .08, 'lowpass'); tone(280, t, .07, .03, 'triangle'); }); // 木聲（5.4.5）
  }
  function glowPuff(x, y, z) { try { if (W.goo) W.goo.emit(TV.f.set(x, y, z), 8, '#fde68a', { gy: y - 3, up: 1.2, speed: .9, size: .05 }); } catch (e) { } }
  // 靶場的靶被射中（5.5.2）：插在靶上、靶鼓一下；紅心＝鐘聲，每個靶第一次中紅心綁彩帶，三個都中過＝彩蛋
  function rangeHit(a, r, x, y, z, d) {
    a.st = 2; a.t = 0; a.px = x; a.py = y; a.pz = z + .12; a.tgi = r.i; /* 箭尖插進靶面 0.12 m */ a.ox = a.px - r.c.x; a.oy = a.py - r.c.y; a.oz = a.pz - r.c.z;
    const ring = ringOf(d) || 'out'; if (a.tag) { a.res = ring; a.tag[ring]++; }
    if (a.ghost) return;
    ST.popT[r.i] = RNG.pop; M.rackDirty = true; snd((ac, t) => { noise(ac, t, .12, 380, .8, .09, 'lowpass'); tone(150, t, .12, .04); }); // 雲被打到的「噗」
    if (ring === 'bull') {
      snd((ac, t) => { INST.bell(master, t + .02, 88, .05); INST.bell(master, t + .14, 95, .03); });
      const R = rs(), bit = 1 << r.i;
      if (!(R.bull & bit)) { R.bull |= bit; ST.ribbon[r.i] = .001; try { save(); } catch (e) { } if (R.bull === 7) { try { eggHit('sky_range', '三個靶的紅心都射中了，綁上了三條彩帶！'); } catch (e) { } } }
    }
  }
  // 別人射的箭（多人 arw）：只重播外觀
  function ghost(m, pl) {
    if (!ISLE.on || !P || !m || !m.o || !m.d || !pl) return; // 不知道是誰：不重播
    const d = TV.d.set(m.d[0], m.d[1], m.d[2]); if (d.lengthSq() < .5) return; d.normalize();
    const o = TV.e.set(m.o[0], m.o[1], m.o[2]);
    if (isFinite(pl.x) && isFinite(pl.z)) { const ey = (+pl.y || 0) + BOW.eye; if (Math.hypot(o.x - pl.x, o.y - ey, o.z - pl.z) > BOW.netFar) o.set(pl.x, ey, pl.z).addScaledVector(d, .5); }
    if (Math.hypot(o.x - P.x, o.z - P.z) > BOW.netNear) return;
    spawn(o, d, Math.max(0, Math.min(1, +m.p || 0)), true);
  }

  /* ---------- 靶場（5.5） ---------- */
  const tgClock = () => (W && W.t) || 0;
  function rangeCenters() {
    const t = tgClock();
    for (let i = 0; i < RT.length; i++) { const r = RT[i]; tgOff(i, t, OFF); r.c.x = r.x + OFF.x; r.c.y = r.y + OFF.y; r.c.z = r.z; }
  }
  function inZone() { const z = RNG.zone, s = RNG.slack; return P && ISLE.on && P.x >= z[0] - s && P.x <= z[2] + s && P.z >= z[1] - s && P.z <= z[3] + s; }
  function rackAct() {
    if (ST.practice) { lower(); return; }                       // 練習弓掛回去
    if (S.own.bow) { raise(); think('用自己的弓就好。', 'rackOwn'); return; } // 已經有弓：拿出自己的
    ST.practice = true; M.rackDirty = true; raise();
    snd((ac, t) => noise(ac, t, .15, 1200, 1, .05, 'bandpass'));
  }
  // 雲港後牆的弓：交給任務模組的雲朵商店（氣球師傅）；它還沒做好時自己的想法雲提示
  function wallAct() {
    const q = ISLE.mod.quest && ISLE.mod.quest.api;
    if (q && typeof q.shopAct === 'function') return q.shopAct('bow');
    if (S.own.bow) return think('和我那把一模一樣。', 'wallHas');
    think('雲杉獵弓 ' + fmt(OWN.bow ? OWN.bow.cost : 1500) + '……問問櫃台的師傅吧。', 'wall');
  }

  /* ---------- 網格：一個材質給三個網格（'isleBow'） ---------- */
  function makeMat() {
    M.tex = artTex(512, 256, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      // 便條（上面 224 px）：米白紙、淡藍橫線、上緣一段膠帶；手寫字太長就縮小（不裁切、不擠扁）
      g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, 224); g.strokeStyle = '#dbe4f0'; g.lineWidth = 2; for (let y = 70; y < 220; y += 56) { g.beginPath(); g.moveTo(18, y + 26); g.lineTo(w - 18, y + 26); g.stroke(); }
      g.fillStyle = 'rgba(253,230,138,.85)'; g.save(); g.translate(w / 2, 10); g.rotate(-.04); g.fillRect(-56, -10, 112, 22); g.restore();
      const put = (t, px, y, col, max) => { g.font = '400 ' + px + 'px ' + SIGN_FONT; const wd = g.measureText(t).width; if (wd > max) g.font = '400 ' + Math.floor(px * max / wd) + 'px ' + SIGN_FONT; g.fillStyle = col; g.fillText(t, w / 2, y); };
      g.textAlign = 'center'; put('按住，等弓尖亮起來', 58, 90, '#22314f', 470); put('再放開。', 58, 152, '#22314f', 470); put('（右邊木架上有練習弓）', 28, 206, '#5d6880', 470);
      g.fillStyle = '#ffffff'; g.fillRect(w - 40, h - 32, 40, 32); // 白點（UVW）
    });
    const U = M.U = { uBend: { value: 0 }, uPull: { value: 0 }, uArw: { value: 1 }, uGlowC: { value: new THREE.Color(GLOW.dim[0], GLOW.dim[1], GLOW.dim[2]) }, uPaper: { value: 1 } };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .8, metalness: 0, map: M.tex, side: THREE.DoubleSide }); // 雙面：弦、箭身、光痕都是單片的帶子（平面著色的法線本來就朝鏡頭）
    const f3 = v => v.toFixed(3);
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart;
attribute float aT;
varying float vPart;
uniform float uBend;
uniform float uPull;
uniform float uArw;
vec3 isleBend(vec3 p) {
  float s = p.y < 0.0 ? -1.0 : 1.0;
  float d = max(abs(p.y) - ${f3(BM.R0)}, 0.0);
  float th = uBend * d / ${f3(BM.L)} * s;
  float c = cos(th), n = sin(th), y = p.y - s * ${f3(BM.R0)};
  return vec3(p.x, s * ${f3(BM.R0)} + y * c - p.z * n, y * n + p.z * c);
}`).replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
vPart = aPart;
if (aPart > 0.5 && aPart < 1.5) transformed = isleBend(transformed);
else if (aPart > 1.5 && aPart < 2.5) {
  vec3 tT = isleBend(vec3(0.0, ${f3(BM.R0 + BM.L)}, ${f3(BM.tipZ)}));
  vec3 tB = isleBend(vec3(0.0, ${f3(-BM.R0 - BM.L)}, ${f3(BM.tipZ)}));
  vec3 nk = vec3(0.0, ${f3(BM.nockY)}, ${f3(BM.tipZ)} + uPull);
  vec3 cc = aT >= 0.0 ? mix(nk, tT, aT) : mix(nk, tB, -aT);
  transformed = cc + vec3(position.x, 0.0, position.z);
} else if (aPart > 2.5 && aPart < 4.5) {
  transformed.z += uPull;
  transformed.y -= (1.0 - uArw) * 0.3;
  if (uArw < 0.02) transformed = vec3(0.0, ${f3(BM.nockY)}, ${f3(BM.tipZ)});
}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart;\nuniform vec3 uGlowC;\nuniform float uPaper;')
        .replace('#include <opaque_fragment>', 'if (vPart > 3.5) outgoingLight = vPart < 4.5 ? uGlowC : vPart < 5.5 ? diffuseColor.rgb * 1.35 : diffuseColor.rgb * uPaper;\n#include <opaque_fragment>'); // 發光的部分＝不受光（中文不放進著色器字串）
    };
    m.customProgramCacheKey = () => 'isleBow';
    return (M.mat = m);
  }
  // 零件清單 → 一個幾何：位置、法線（平面著色用不到，給個值）、頂點色、uv（便條以外指到白點）、aPart、aT
  function bake(list) {
    let n = 0; const gs = [];
    for (const it of list) {
      if (it.raw) { gs.push(it); n += it.raw.length / 3; continue; }
      const [g0, c, m, part, uvf] = it, g = g0.index ? g0.toNonIndexed() : g0.clone(); g0.dispose(); if (m) g.applyMatrix4(m);
      gs.push({ g, c: new THREE.Color(c), part: part || 0, uvf }); n += g.attributes.position.count;
    }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), pa = new Float32Array(n), at = new Float32Array(n);
    let o = 0;
    for (const q of gs) {
      if (q.raw) { const k = q.raw.length / 3, c = new THREE.Color(q.c); for (let i = 0; i < k; i++) { const v = o + i; pos[v * 3] = q.raw[i * 3]; pos[v * 3 + 1] = q.raw[i * 3 + 1]; pos[v * 3 + 2] = q.raw[i * 3 + 2]; nor[v * 3 + 1] = 1; col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; uv[v * 2] = UVW[0]; uv[v * 2 + 1] = UVW[1]; pa[v] = q.part; at[v] = q.at ? q.at[i] : 0; } o += k; continue; }
      const g = q.g, k = g.attributes.position.count, N0 = g.attributes.normal ? g.attributes.normal.array : null, UV0 = g.attributes.uv ? g.attributes.uv.array : null;
      pos.set(g.attributes.position.array, o * 3); if (N0) nor.set(N0, o * 3);
      for (let i = 0; i < k; i++) {
        const v = o + i; col[v * 3] = q.c.r; col[v * 3 + 1] = q.c.g; col[v * 3 + 2] = q.c.b; pa[v] = q.part;
        if (q.uvf && UV0) { const r = q.uvf(UV0[i * 2], UV0[i * 2 + 1]); uv[v * 2] = r[0]; uv[v * 2 + 1] = r[1]; } else { uv[v * 2] = UVW[0]; uv[v * 2 + 1] = UVW[1]; }
      }
      o += k; g.dispose();
    }
    const geo = new THREE.BufferGeometry(), A = (k, a, d) => geo.setAttribute(k, new THREE.BufferAttribute(a, d));
    A('position', pos, 3); A('normal', nor, 3); A('color', col, 3); A('uv', uv, 2); A('aPart', pa, 1); A('aT', at, 1);
    geo.computeBoundingSphere(); return geo;
  }
  const limbZ = y => BM.tipZ * Math.pow(Math.max(0, (y - BM.R0) / BM.L), 1.6); // 弓臂往弦那側彎（弓尖在 z 0.16：上好弦的弓）
  // 弓本體（實際尺寸、原點在握把中心、弓臂沿 y、弦在 +z 那側）：握把、上下各 7 段弓臂、弓尖
  function bowBody(L, base, limbPart) {
    const mm = m => base ? new THREE.Matrix4().multiplyMatrices(base, m) : m;
    L.push([new THREE.BoxGeometry(.04, BM.R0 * 2, .05), BC.wood, mm(M4(0, 0, 0)), PT.RIGID]);
    const seg = BM.L / 7;
    for (const s of [1, -1]) {
      for (let i = 0; i < 7; i++) {
        const y0 = BM.R0 + i * seg, y1 = y0 + seg, z0 = limbZ(y0), z1 = limbZ(y1), len = Math.hypot(seg, z1 - z0), ph = Math.atan2(z1 - z0, seg);
        L.push([new THREE.BoxGeometry(.034 - i * .0025, len + .006, .022), BC.limb, mm(M4(0, s * (y0 + y1) / 2, (z0 + z1) / 2, s * ph, 0, 0)), limbPart]);
      }
      L.push([new THREE.BoxGeometry(.026, .04, .03), BC.tip, mm(M4(0, s * (BM.R0 + BM.L), BM.tipZ)), limbPart]);
    }
  }
  // 掛著的、店裡的弓：弦是一條直的細盒子（不會拉）
  function bowStatic(L, base) {
    bowBody(L, base, PT.RIGID);
    const len = (BM.R0 + BM.L) * 2; L.push([new THREE.BoxGeometry(.006, len, .006), BC.str, new THREE.Matrix4().multiplyMatrices(base, M4(0, 0, BM.tipZ)), PT.RIGID]);
  }
  // 第一人稱的弓：弓臂會彎、弦（兩段、各兩片十字交叉的細帶，著色器依 aT 接到彎過的弓尖與搭箭點）、上好的箭（跟著弦退）
  function bowFP() {
    const L = []; bowBody(L, null, PT.LIMB);
    const w = .007, raw = [], at = [];
    for (const [ta, tb] of [[1, 0], [0, -1]]) for (const [ox, oz] of [[w, 0], [0, w]]) {
      for (const [x, z, t] of [[-ox, -oz, ta], [ox, oz, ta], [ox, oz, tb], [-ox, -oz, ta], [ox, oz, tb], [-ox, -oz, tb]]) { raw.push(x, 0, z); at.push(t); }
    }
    L.push({ raw, at, c: BC.str, part: PT.STR });
    const zN = BM.tipZ, ax = BM.ax, y = BM.nockY;
    L.push([new THREE.BoxGeometry(.012, .012, BOW.len - .06), BC.shaft, M4(ax, y, zN - (BOW.len - .06) / 2), PT.ARW]);
    L.push([new THREE.BoxGeometry(.016, .02, .03), BC.nock, M4(ax, y, zN + .005), PT.ARW]);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; L.push([new THREE.BoxGeometry(.002, .03, .11), BC.fl, M4(ax + Math.cos(a) * .014, y + Math.sin(a) * .014, zN - .09, 0, 0, a + Math.PI / 2), PT.ARW]); }
    L.push([new THREE.ConeGeometry(.024, .08, 4), BC.head, M4(ax, y, zN - BOW.len + .04, -Math.PI / 2, 0, 0), PT.TIP]);
    L.push([new THREE.OctahedronGeometry(.03, 0), BC.head, M4(ax, y, zN - BOW.len + .07), PT.TIP]); // 箭尖後面一顆小光珠：拉滿時亮起來最明顯（5.3.5 唯一的訊號）
    return bake(L);
  }
  // 箭池：每支 42 個頂點（箭身兩片交叉 12、箭羽兩片 12、箭尖兩片三角 6、光痕兩段 12），位置每格在 CPU 寫；顏色、uv、aPart 建好就不變
  const AV = 42;
  function arrowGeo(n) {
    const pos = new Float32Array(n * AV * 3), nor = new Float32Array(n * AV * 3), col = new Float32Array(n * AV * 3), uv = new Float32Array(n * AV * 2), pa = new Float32Array(n * AV), at = new Float32Array(n * AV);
    const cs = [[BC.shaft, 12, 0], [BC.fl, 12, 0], [BC.head, 6, PT.GLOW], ['#fcd34d', 12, PT.GLOW]].map(([c, k, p]) => [new THREE.Color(c), k, p]);
    for (let i = 0; i < n; i++) { let v = i * AV; for (const [c, k, p] of cs) for (let j = 0; j < k; j++, v++) { col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; nor[v * 3 + 1] = 1; uv[v * 2] = UVW[0]; uv[v * 2 + 1] = UVW[1]; pa[v] = p; } }
    const geo = new THREE.BufferGeometry(), A = (k, a, d) => { const b = new THREE.BufferAttribute(a, d); geo.setAttribute(k, b); return b; };
    A('position', pos, 3).setUsage(THREE.DynamicDrawUsage); A('normal', nor, 3); A('color', col, 3); A('uv', uv, 2); A('aPart', pa, 1); A('aT', at, 1);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return geo;
  }
  // 一支箭寫進頂點（r＝畫的位置＝箭尖；f＝方向；sc＝縮放；Lt＝光痕長）
  const WA = { arr: null, o: 0 };
  function V(x, y, z) { const a = WA.arr; a[WA.o++] = x; a[WA.o++] = y; a[WA.o++] = z; }
  function quad(ax, ay, az, bx, by, bz, sx, sy, sz, w0, w1) { // a→b 的帶子，寬度方向 s（兩個三角形）
    V(ax - sx * w0, ay - sy * w0, az - sz * w0); V(ax + sx * w0, ay + sy * w0, az + sz * w0); V(bx + sx * w1, by + sy * w1, bz + sz * w1);
    V(ax - sx * w0, ay - sy * w0, az - sz * w0); V(bx + sx * w1, by + sy * w1, bz + sz * w1); V(bx - sx * w1, by - sy * w1, bz - sz * w1);
  }
  function writeArrow(arr, i, rx, ry, rz, f, sc, Lt, cam) {
    WA.arr = arr; WA.o = i * AV * 3;
    const r1 = TV.a.crossVectors(f, TV.up); if (r1.lengthSq() < 1e-6) r1.set(1, 0, 0); r1.normalize();
    const r2 = TV.b.crossVectors(r1, f).normalize();
    const len = BOW.len * sc, tx = rx - f.x * len, ty = ry - f.y * len, tz = rz - f.z * len, hb = .06 * sc, bx = rx - f.x * hb, by = ry - f.y * hb, bz = rz - f.z * hb;
    const ws = .011 * sc, wf = .035 * sc, fl = .14 * sc, fx = tx + f.x * fl, fy = ty + f.y * fl, fz = tz + f.z * fl, wh = .03 * sc;
    quad(tx, ty, tz, bx, by, bz, r1.x, r1.y, r1.z, ws, ws); quad(tx, ty, tz, bx, by, bz, r2.x, r2.y, r2.z, ws, ws);
    quad(tx, ty, tz, fx, fy, fz, r1.x, r1.y, r1.z, wf, wf * .6); quad(tx, ty, tz, fx, fy, fz, r2.x, r2.y, r2.z, wf, wf * .6);
    V(bx - r1.x * wh, by - r1.y * wh, bz - r1.z * wh); V(bx + r1.x * wh, by + r1.y * wh, bz + r1.z * wh); V(rx, ry, rz);
    V(bx - r2.x * wh, by - r2.y * wh, bz - r2.z * wh); V(bx + r2.x * wh, by + r2.y * wh, bz + r2.z * wh); V(rx, ry, rz);
    // 光痕：從箭尾往回，寬度方向對著鏡頭（越往後越細）
    if (Lt > .02) {
      const w = TV.c.set(tx - cam.x, ty - cam.y, tz - cam.z).cross(f); if (w.lengthSq() < 1e-8) w.copy(r1); w.normalize();
      const mx = tx - f.x * Lt * .45, my = ty - f.y * Lt * .45, mz = tz - f.z * Lt * .45, ex = tx - f.x * Lt, ey = ty - f.y * Lt, ez = tz - f.z * Lt;
      quad(tx, ty, tz, mx, my, mz, w.x, w.y, w.z, .04, .025); quad(mx, my, mz, ex, ey, ez, w.x, w.y, w.z, .025, 0); // 寬 0.08 m 往後收尖（5.4.3 寫 0.04 m：10 m 外不到 1 像素、看不到箭飛出去，加寬一倍）
    } else for (let j = 0; j < 12; j++) V(tx, ty, tz);
  }
  function collapse(arr, i) { const o = i * AV * 3; arr.fill(0, o, o + AV * 3); }
  // 靶場網格：射擊線、木架、便條木樁與便條、雲港後牆的弓（不動）；三個靶、三條彩帶、練習弓（會動：放在最後，每格只上傳那一段）
  function buildRange() {
    const [lx, lz] = RNG.line, gy = (x, z, d) => { const y = isleG(x, z, 300); return y == null ? d : y; };
    const L = [], G = []; // G：會動的零件 { s, e（零件範圍）, k 類別, i 編號, x, y, z 中心 }
    M.lineY = gy(lx, lz, RNG.line[2]);
    // 射擊線：3 m 白線，分 6 段貼著草地
    for (let i = 0; i < 6; i++) { const x0 = lx - 1.5 + i * .5, x1 = x0 + .5, y0 = gy(x0, lz, M.lineY), y1 = gy(x1, lz, M.lineY); L.push([new THREE.BoxGeometry(Math.hypot(.5, y1 - y0) + .02, .02, .1), '#f8fafc', M4((x0 + x1) / 2, (y0 + y1) / 2 + .02, lz, 0, 0, Math.atan2(y1 - y0, .5)), 0]); }
    // 練習弓木架（A 字形）：兩根斜柱、橫木、兩根掛鉤
    { const [x, z] = RNG.rack, y = gy(x, z, M.lineY); M.rackY = y;
      for (const s of [-1, 1]) L.push([new THREE.BoxGeometry(.07, 1.7, .07), '#8b6b4a', M4(x + s * .55, y + .8, z, 0, 0, s * .16), 0]); // 兩根柱子上面往中間靠（A 字）
      L.push([new THREE.BoxGeometry(1.3, .07, .07), '#7a5a3c', M4(x, y + 1.3, z), 0]);
      for (const s of [-1, 1]) L.push([new THREE.BoxGeometry(.03, .03, .16), '#57534e', M4(x + s * .35, y + 1.22, z - .08), 0]); // 兩根掛鉤（練習弓橫掛在上面）
      isleCol(x, z, .1, y - .3, y + 1.7, { box: [x - .65, z - .12, x + .65, z + .12] });
    }
    // 便條木樁＋便條（字面朝北；讀的人從牧場的草原往南走過來）
    { const [x, z] = RNG.post, y = gy(x, z, M.lineY);
      L.push([new THREE.BoxGeometry(.1, NOTE.y + .35, .1), '#8b6b4a', M4(x, y + (NOTE.y + .35) / 2, z), 0]);
      L.push([new THREE.BoxGeometry(NOTE.w + .04, NOTE.h + .04, .02), '#c9a77c', M4(x, y + NOTE.y, z - .06), 0]); // 墊在便條後面的小木板
      L.push([new THREE.PlaneGeometry(NOTE.w, NOTE.h), '#f2f2f2', M4(x, y + NOTE.y, z - .075, 0, Math.PI, 0), PT.PAPER, (u, v) => [u, NOTE.v0 + v * (1 - NOTE.v0)]]); // 紙不受光（和世界裡的招牌一樣，背光的北面也讀得到）
      isleCol(x, z, .12, y - .3, y + NOTE.y + .3);
    }
    // 雲港後牆的弓（spots.P.bowWall；牆內面在 x 24.3：弓貼在牆前、弦朝西）
    // 自己一個小網格（只在雲港的 L2 開著時畫）：雲港不畫整個靶場、靶場不畫它
    { const w = ISLE_MAP.spots && ISLE_MAP.spots.P && ISLE_MAP.spots.P.bowWall; if (w) { const x = Math.min(w[0], 24.2), z = w[1], y = w[2], LW = [];
      bowStatic(LW, M4(x, y, z, 0, -Math.PI / 2, 0)); for (const s of [-1, 1]) LW.push([new THREE.BoxGeometry(.06, .03, .03), '#57534e', M4(x + .03, y + s * .3, z), 0]);
      const wm = new THREE.Mesh(bake(LW), M.mat); wm.name = 'isleBowWall'; wm.castShadow = wm.receiveShadow = false; isleObj(wm, { layer: 'sky', isle: 'P' }); wm.visible = false; M.wallM = wm;
      M.wallAt = [x, y, z]; } }
    // 三個靶：一團圓圓的雲（直徑 2.4 m、厚 0.36 m），朝北的那面畫三圈（外圈白、中圈淺藍、紅心黃）；邊緣一圈小雲團、背後幾團大雲
    for (let i = 0; i < 3; i++) {
      const x = lx + RNG.tg[i][1], z = lz + RNG.tg[i][0], y = RNG.y, s = L.length;
      L.push([new THREE.CylinderGeometry(RNG.R, RNG.R, .36, 20), '#f4f7fb', M4(x, y, z, Math.PI / 2, 0, 0), PT.PAPER]); // 靶面三圈不受光：朝北的面背光也是白、藍、黃（和招牌一樣讀得清楚）
      L.push([new THREE.CircleGeometry(RNG.mid, 20), '#7fb4f0', M4(x, y, z - .19, 0, Math.PI, 0), PT.PAPER]);
      L.push([new THREE.CircleGeometry(RNG.bull, 16), '#f6c945', M4(x, y, z - .2, 0, Math.PI, 0), PT.PAPER]);
      // 邊緣的雲團大小、位置都錯開（一樣大、等距會像齒輪）：疊在圓盤的邊上、往後退一點，從正面看是一圈蓬蓬的雲邊
      for (let j = 0; j < 10; j++) { const h1 = hashN(i * 7 + j, j * 3.1, 11), h2 = hashN(j * 1.7, i + 2, 12), a = (j + (h1 - .5) * .8) / 10 * Math.PI * 2 + .3, up = Math.max(0, Math.sin(a)), rr = RNG.R + .04 + h2 * .12 + up * .12, sz = .26 + h1 * .2 + up * .2; /* 上半圈的雲團大一點（像一朵雲，不像齒輪） */ L.push([new THREE.IcosahedronGeometry(sz, 1), j % 3 ? '#ffffff' : '#eef2ff', M4(x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + .12 + h2 * .1, j, j * 2, 0, 1, 1, .7), 0]); } // 雲團在中圈（0.7 m）外面：不蓋到計分的圈
      for (let j = 0; j < 3; j++) L.push([new THREE.IcosahedronGeometry(.62, 1), '#eef2ff', M4(x + (j - 1) * .65, y + (j % 2) * .35 - .15, z + .5, j, 0, 0, 1, 1, .55), 0]); // 背後的大雲團（往前最多到 z + .16，不穿出靶面）
      G.push({ s, e: L.length, k: 'tg', i, x, y, z });
      RT.push({ i, x, y, z, c: new THREE.Vector3(x, y, z) });
    }
    // 彩帶：每個靶底下一個結＋兩條（紅心第一次射中才長出來）
    const RC = [['#f87171', '#fde047'], ['#60a5fa', '#f9a8d4'], ['#34d399', '#c4b5fd']];
    for (let i = 0; i < 3; i++) { const x = lx + RNG.tg[i][1], z = lz + RNG.tg[i][0] - .05, y = RNG.y - RNG.R + .05, s = L.length;
      L.push([new THREE.BoxGeometry(.14, .06, .14), '#a16207', M4(x, y, z), 0]);
      for (let j = 0; j < 2; j++) L.push([new THREE.BoxGeometry(.08, .9, .01), RC[i][j], M4(x + (j ? .07 : -.07), y - .45, z, 0, 0, (j ? -.12 : .12)), 0]);
      G.push({ s, e: L.length, k: 'rb', i, x, y, z });
    }
    // 練習弓（掛在木架的兩根掛鉤上，橫著、弦朝北）
    { const [x, z] = RNG.rack, y = M.rackY + 1.12, s = L.length; bowStatic(L, M4(x, y, z - .14, 0, Math.PI, Math.PI / 2)); G.push({ s, e: L.length, k: 'pb', i: 0, x, y, z: z - .1 }); }
    // 每個零件的頂點數 → 頂點範圍
    const off = []; let acc = 0; for (const it of L) { off.push(acc); const g = it[0]; acc += g.index ? g.index.count : g.attributes.position.count; }
    for (const g of G) { g.v0 = off[g.s]; g.v1 = g.e < L.length ? off[g.e] : acc; }
    const geo = bake(L), mesh = new THREE.Mesh(geo, M.mat); mesh.name = 'isleBowRange'; mesh.castShadow = mesh.receiveShadow = false; // 三個網格共用材質：receiveShadow 要一樣（three.js 不一樣會每格換 program）
    geo.computeBoundingSphere(); geo.boundingSphere.radius += 1.5; // 視錐剔除：靶晃、中靶鼓一下都在這 1.5 m 裡（頂點每格在 CPU 改，包圍球不重算）
    M.rng = mesh; M.grp = G; M.rngBase = geo.attributes.position.array.slice(); M.rngV0 = G.length ? G[0].v0 : acc;
    geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    isleObj(mesh, { layer: 'sky', isle: 'R' }); mesh.visible = false;
    // 互動：練習弓木架、後牆的弓
    const [rx, rz] = RNG.rack;
    M.rack = isleInter(hitBox(1.3, 1.8, .5, rx, M.rackY + .9, rz, W.scene), 'isleBowRack', '練習弓', { act: () => rackAct(), label: '拿起練習弓' }, 'R');
    if (M.wallAt) { const [x, y, z] = M.wallAt; M.wall = isleInter(hitBox(.3, 1.3, .5, x - .1, y, z, W.scene), 'isleBowWall', '雲杉獵弓', { act: () => wallAct(), label: '看看牆上的弓' }, 'P'); }
    rangeAnim(0);
  }
  // 靶場網格的動畫（CPU 寫頂點）：靶晃、中靶鼓一下、彩帶跟著靶、練習弓拿走就縮掉
  function rangeAnim(dt) {
    const mesh = M.rng; if (!mesh) return;
    const attr = mesh.geometry.attributes.position, arr = attr.array, base = M.rngBase, t = tgClock(), R = rs();
    for (let i = 0; i < 3; i++) { if (ST.popT[i] > 0) ST.popT[i] = Math.max(0, ST.popT[i] - dt); if (ST.ribbon[i] > 0 && ST.ribbon[i] < 1) ST.ribbon[i] = Math.min(1, ST.ribbon[i] + dt / .5); }
    for (let n = 0; n < M.grp.length; n++) {
      const g = M.grp[n]; let sx = 1, sy = 1, dx = 0, dy = 0;
      if (g.k === 'tg' || g.k === 'rb') { tgOff(g.i, t, OFF); dx = OFF.x; dy = OFF.y; }
      if (g.k === 'tg') { const p = ST.popT[g.i] / RNG.pop; sx = sy = 1 + RNG.popK * p * p; }
      else if (g.k === 'rb') { const on = (R.bull >> g.i) & 1; sx = sy = on ? Math.max(.001, ST.ribbon[g.i] > 0 ? ST.ribbon[g.i] : 1) : .001; }
      else if (g.k === 'pb') sx = sy = ST.practice ? .001 : 1;
      for (let v = g.v0; v < g.v1; v++) { const j = v * 3; arr[j] = g.x + (base[j] - g.x) * sx + dx; arr[j + 1] = g.y + (base[j + 1] - g.y) * sy + dy; arr[j + 2] = g.z + (base[j + 2] - g.z) * sx; }
    }
    attr.updateRange.offset = M.rngV0 * 3; attr.updateRange.count = arr.length - M.rngV0 * 3; attr.needsUpdate = true;
    M.rackDirty = false;
  }

  /* ---------- 介面（DOM）：手機的弓鍵、取消鍵、手掌鍵換成弓、前 3 箭的小提示 ---------- */
  function domInit() {
    const touch = $('#touch'), hud = $('#hud'); if (!touch || !hud || ST.dom.btn) return;
    const mk = (id, label) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'isle-btn'; b.setAttribute('aria-label', label); b.hidden = true; touch.appendChild(b); return b; };
    const btn = ST.dom.btn = mk('isleBtnBow', '拿出／收起弓'), x = ST.dom.x = mk('isleBtnBowX', '取消拉弓');
    btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { audio(); } catch (_) { } toggle(); });
    x.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); cancel(); });
    const tip = ST.dom.tip = document.createElement('div'); tip.className = 'isle-note'; tip.id = 'isleBowTip'; tip.hidden = true; tip.setAttribute('aria-live', 'polite');
    tip.style.cssText = 'left:0;top:0;pointer-events:none;transform:rotate(-3deg)'; hud.appendChild(tip);
    // 手掌鍵按住拉弓：同一根手指拖曳＝細調瞄準（觸控轉視角 × 0.6；「大」輔助在錐角內再 ×0.7，5.3.2、5.4.6）
    const act = $('#btnAct');
    if (act) act.addEventListener('pointermove', e => {
      const D = ST.draw; if (!D || D.src !== 'touch' || e.pointerId !== D.pid) return;
      if (D.x == null) { D.x = e.clientX; D.y = e.clientY; return; }
      const dx = e.clientX - D.x, dy = e.clientY - D.y; D.x = e.clientX; D.y = e.clientY;
      const s = SENS[S.sens] * 2.4 * .6 * (ST.sticky ? AIMS[2][2] : 1); P.yaw -= dx * s; P.pitch = clamp(P.pitch - dy * s, -1.5, 1.5);
    });
    // 桌機：「大」輔助的黏滯＝把 game.js 這一下轉的量退回 30%（game.js 的 mousemove 先跑）
    document.addEventListener('mousemove', e => { if (!ST.sticky || !ST.draw || !locked() || GUI.kind) return; const s = SENS[S.sens] * (1 - AIMS[2][2]); P.yaw += e.movementX * s; P.pitch = clamp(P.pitch + e.movementY * s, -1.5, 1.5); });
  }
  function domStep() {
    const d = ST.dom; if (!d.btn) return;
    const showBtn = ISLE.on && has() && !GUI.kind && !RIDE.on && !TITLE.on && !INTRO.on;
    if (d.btn.hidden === showBtn) d.btn.hidden = !showBtn;
    if (d.on !== ST.out) { d.on = ST.out; d.btn.classList.toggle('on', ST.out); }
    const xOn = !!(ST.draw && ST.draw.src === 'touch'); if (d.x.hidden === xOn) d.x.hidden = !xOn;
    const act = d.act || (d.act = $('#btnAct'));
    if (act) { const want = ST.out && ST.k > .5; if (want && act.dataset.mode !== 'bow') act.dataset.mode = 'bow'; else if (!want && act.dataset.mode === 'bow') delete act.dataset.mode; }
    if (M.rack) { const lb = ST.practice ? '掛回練習弓' : S.own.bow ? '拿出自己的弓' : '拿起練習弓'; if (M.rack.label !== lb) M.rack.label = lb; }
  }
  // 小提示：前 3 箭貼在弓旁（每格把弓的位置投影到畫面，5.5.2）
  function tipStep() {
    const el = ST.dom.tip; if (!el) return;
    const n = bs().tut, on = ST.vk > .95 && n < SHOW.tut && !!M.bow && M.bow.visible && !GUI.kind;
    if (on) {
      const txt = !TOUCH ? '按住左鍵拉弓・弓尖亮了再放開' : n < 2 ? '按住手掌鍵拉弓・弓尖亮了再放開' : '先在畫面上拖，大致對準再按住手掌鍵';
      if (el._t !== txt) { el._t = txt; el.textContent = txt; }
      const q = M.bow.localToWorld(TV.f.set(0, BM.R0 + BM.L * .7, 0)).project(W.cam), x = (q.x * .5 + .5) * innerWidth, y = (-q.y * .5 + .5) * innerHeight;
      const w = el.offsetWidth || 220, h = el.offsetHeight || 60, lx = clamp(x - w - 28, 8, innerWidth - w - 8); let ly = clamp(y - h * .5, 56, innerHeight - h - 8);
      // 風暴戰的泡泡（sky-boss.js）繞著上弓臂尖端（觸控）／握弓的手腕（桌機，api.grip）轉：便條和那一圈（半徑約 56 px）重疊就挪到它下面（放不下改上面）
      const a = TOUCH ? M.bow.localToWorld(TV.f.set(0, BM.R0 + BM.L, BM.tipZ)) : VM.hand ? VM.hand.getWorldPosition(TV.f) : null;
      if (a) { a.project(W.cam); const ax = (a.x * .5 + .5) * innerWidth, ay = (-a.y * .5 + .5) * innerHeight, R = 56; if (lx < ax + R && lx + w > ax - R && ly < ay + R && ly + h > ay - R) ly = ay + R + h <= innerHeight - 8 ? ay + R : Math.max(8, ay - R - h); }
      el.style.left = lx.toFixed(0) + 'px'; el.style.top = ly.toFixed(0) + 'px';
    }
    if (el.hidden === on) el.hidden = !on;
  }

  /* ---------- 每格 ---------- */
  function step(dt) {
    if (!W.ready || !P || !S.sky) return;
    if (S.ship && S.ship.length) { for (let i = S.ship.length - 1; i >= 0; i--) if (S.ship[i] && S.ship[i].k === 'bow') S.ship.splice(i, 1); } // 弓不走氣球木箱（B-1；v0 的 SHIP_KEYS 留著 'bow'）
    if ((ST.rmT -= dt) <= 0) { ST.rmT = 1; ST.rm = RM(); } // 減少動態：每秒查一次（matchMedia 不便宜）
    if (ST.out && P.bow === false) lower(true);              // 別人（熱氣球）把弓收起來了
    if (ST.out && (!has() || !ISLE.on || RIDE.on || talking() || CV.c || TITLE.on || INTRO.on)) lower(true); // 5.3.3：搭乘、對話、離開空島自動收
    if (ST.out && S.hb !== ST.hb) lower();                   // 換快捷列：收弓、手改拿選到的東西（5.3.1）
    if (ST.practice && !inZone()) { ST.practice = false; M.rackDirty = true; if (!S.own.bow) lower(); } // 練習弓走出射擊線附近：自動掛回木架（5.5.2）
    ST.umbT = umbOpen() ? 0 : ST.umbT + dt;
    if (ST.out && !ST.draw) { ST.idle += dt; if (ST.idle > BOW.idle && !bossOn()) lower(); } // 30 s 沒拉（5.3.2）
    // 舉起／放下（0.25 s）：看不到時（傘開著、拿著筆記本…）也往下收
    const want = ST.out && showable() ? 1 : 0; ST.k = want ? Math.min(1, ST.k + dt / BOW.raise) : Math.max(0, ST.k - dt / BOW.raise);
    if (ST.umbT === 0 || (VM.prop && VM.prop.visible)) ST.k = 0; // 傘撐開、拿起筆記本：手馬上讓給它們（sky-move 的傘、game.js 的 heldStep 自己演換手），不和它們搶手的位置
    ST.vk = ST.k * ST.k * (3 - 2 * ST.k);
    // 拉弓
    const D = ST.draw;
    if (D) {
      if (!canDrawNow() || (D.src === 'mouse' && D.pid !== -1 && !locked())) cancel(true);
      else {
        D.t += dt;
        if (!D.full && drawC(D.t) >= 1) { D.full = true; ST.glowP = GLOW.pulse; snd((ac, t) => { tone(1568, t, .3, .045); tone(2349, t + .03, .22, .02); }); if (TOUCH && navigator.vibrate) { try { navigator.vibrate(6); } catch (e) { } } } // 拉滿：叮＋震 6 ms（5.3.2）
        if (D.full) ST.fullT += dt;
      }
    }
    ST.reload = Math.max(0, ST.reload - dt);
    ST.sticky = stickyNow();
    if (ST.out) P.bow = true; // 熱氣球（sky-ride）上車時把 P.bow 設成 false＝要我收弓：下一格看到就收
    if (RT.length) rangeCenters();
    arrowsStep(Math.min(dt, .1));
    // 靶場網格：牧場的 L2 開著才畫（看得到才畫：視錐剔除）；牧場附近 70 m 內才每格動。雲港後牆的弓：雲港的 L2 開著才畫
    if (M.rng) {
      const vis = ISLE.on && ISLE.lod.R === 2; if (M.rng.visible !== vis) M.rng.visible = vis;
      if (vis && (M.rackDirty || Math.hypot(P.x - RNG.line[0], P.z - RNG.line[1] - 20) < RNG.near)) rangeAnim(dt);
    }
    if (M.wallM) { const wv = ISLE.on && ISLE.lod.P === 2; if (M.wallM.visible !== wv) M.wallM.visible = wv; }
    domStep();
  }
  function move(mv) { // 5.3.4：拿著弓 ×0.9；拉弓中 2.15 m/s（不能跑：spd 是絕對值，Shift 沒用）
    if (!ST.out || ST.k < .5) return;
    if (ST.draw) mv.spd = mv.spd == null ? BOW.drawSpd : Math.min(mv.spd, BOW.drawSpd); else mv.spdK *= BOW.walk;
  }
  function env() {
    if (M.U) M.U.uPaper.value = 1 - .5 * (DN.night || 0); // 便條、靶面不受光：晚上跟著暗一半（不會在夜裡發亮）
    // 視角：拉弓跟著 c 縮小（最多 −6°）；只改自己加上去的那一份（傘也在改 ISLE.fovAdd）
    const want = ST.draw && !ST.rm ? -BOW.zoom * drawC(ST.draw.t) : 0;
    if (want !== ST.fov) { ISLE.fovAdd = (ISLE.fovAdd || 0) - ST.fov + want; ST.fov = want; }
  }
  // 手腕與弓的方向（BV 改了才重算）：弓在鏡頭座標的方向 B → 手 H＝B × bp⁻¹ → 前臂指向 BV.F 的手臂 A → 手腕 HP＝A⁻¹ × H → VM.g＝A × arm⁻¹
  function vmQuats() {
    QV.bp.setFromAxisAngle(TV.z, -Math.PI / 2);   // 弓在手的座標裡：弓的 +y（往上）＝手的 +x（拇指那側）、弓的 +x（右）＝手的 −y（手背）
    QV.B.setFromEuler(QV.e.set(BV.pitch * D2R, BV.yaw * D2R, BV.cant * D2R, 'YXZ'));
    QV.H.copy(QV.B).multiply(QV.t.copy(QV.bp).invert());
    const v = TV.a.set(.3, -.55, .78).normalize().applyQuaternion(QV.H), w = TV.b.set(BV.F[0], BV.F[1], BV.F[2]).normalize(); // game.js 的前臂方向（initViewModel 的 fd）
    QV.A.setFromUnitVectors(v, w).multiply(QV.H);
    QV.HP.copy(QV.A).invert().multiply(QV.H);
    QV.G.copy(QV.A).multiply(QV.t.copy(VM.arm.quaternion).invert());
    QV.ok = true;
  }
  // 主鏡頭畫之前：手握弓、弓的拉滿程度、箭池的頂點、小提示（game.js 的 viewModelStep 已經擺好這一格的手，這裡往握弓混過去）
  function draw() {
    if (typeof VM === 'undefined' || !VM.g || !M.bow) return;
    const k = ST.vk, show = k > .01 && VM.g.visible && !TITLE.on, bv = show && k > .05;
    if (M.bow.visible !== bv) M.bow.visible = bv;
    if (show) {
      if (!QV.ok) vmQuats();
      const p = VM.p; for (const n in BPOSE) POSE[n] = p[n] + (BPOSE[n] - p[n]) * k; vmPose(POSE);
      VM.hand.quaternion.slerp(QV.HP, k); VM.g.quaternion.slerp(QV.G, k);
      const cam = W.cam, hh = Math.tan(cam.fov * Math.PI / 360) * BV.d, hw = hh * cam.aspect, port = cam.aspect < .9;
      ST.low += ((TARGET && !ST.draw ? BOW.lowAim : 0) - ST.low) * .2;
      const mvk = P.ground ? clamp(Math.hypot(P.vx, P.vz) / 4.3, 0, 1.2) : 0, bob = ST.rm ? 0 : Math.abs(Math.cos(P.bob * .5)) * .01 * mvk;
      const sh = ST.draw && ST.draw.full && ST.fullT > BOW.shakeT && !ST.rm ? BOW.shakeA : 0, tt = W.t || 0;
      const ax = (port ? BV.axP : BV.ax) * hw + sh * Math.sin(tt * 61), ay = (port ? BV.ayP : BV.ay) * hh - (1 - k) * hh * BV.drop - ST.low - bob + sh * Math.cos(tt * 47);
      const g = VM.g.position; g.x += (ax - g.x) * k; g.y += (ay - g.y) * k; g.z += (-BV.d - g.z) * k;
      if (k > .3) { if (VM.J) VM.J.group.visible = false; if (VM.gel) VM.gel.visible = false; }
      // 弓掛在手掌下：大小換算成手掌座標（VM.g 與手都有縮放）
      const sc = (BV.len * hh / ((BM.R0 + BM.L) * 2)) / ((VM.g.scale.x || 1) * (VM.hand.scale.x || 1));
      M.bow.position.set(BV.go[0], BV.go[1], BV.go[2]); M.bow.quaternion.copy(QV.bp); M.bow.scale.setScalar(sc);
      // 蓄力：弦往後、弓臂彎、箭尖的光；放箭時弦彈回去（彈簧），新的箭在冷卻的後段從下面滑上來
      const D = ST.draw, c = D ? drawC(D.t) : 0, u = D ? Math.min(1, D.t / BOW.drawFull) : 0;
      if (D) { ST.pull = u * u * (3 - 2 * u) * BM.pull; ST.pullV = 0; }
      else if (ST.pull || ST.pullV) { ST.pullV += (-ST.pull * 900 - ST.pullV * 30) * .016; ST.pull = Math.max(-.02, ST.pull + ST.pullV * .016); if (Math.abs(ST.pull) < .001 && Math.abs(ST.pullV) < .01) ST.pull = ST.pullV = 0; }
      const U = M.U; U.uPull.value = Math.max(0, ST.pull); U.uBend.value = Math.max(0, ST.pull) / BM.pull * BM.bend * D2R;
      U.uArw.value = ST.reload > 0 ? Math.max(0, 1 - ST.reload / BOW.reload * 1.6) : 1;
      ST.glowP = Math.max(0, ST.glowP - .016); const gk = D ? (D.full ? 1 : c * .35) : 0, pk = ST.glowP / GLOW.pulse;
      U.uGlowC.value.setRGB(GLOW.dim[0] + (GLOW.full[0] - GLOW.dim[0]) * gk + pk * .6, GLOW.dim[1] + (GLOW.full[1] - GLOW.dim[1]) * gk + pk * .5, GLOW.dim[2] + (GLOW.full[2] - GLOW.dim[2]) * gk + pk * .3);
      VM.g.updateMatrixWorld(true);
      // 拿著弓時不顯示「在手上捏」的提示（草稿 B22）：game.js 的 knTipStep 看 P.bow，這裡不再每格改 DOM
    }
    arrowsDraw();
    tipStep();
  }
  function arrowsDraw() {
    const m = M.arw; if (!m) return;
    if (!ARW_ANY) { if (m.visible) m.visible = false; return; }
    m.visible = true;
    const arr = m.geometry.attributes.position.array, cam = W.cam.position, trail = bs().trail !== 0;
    for (let i = 0; i < ARW_N; i++) {
      const a = ARW[i];
      if (!a.st) { if (a.drawn) { collapse(arr, i); a.drawn = false; } continue; }
      const lk = a.st === 1 && a.t < BOW.lead ? 1 - a.t / BOW.lead : 0, rx = a.px + a.lx * lk, ry = a.py + a.ly * lk, rz = a.pz + a.lz * lk;
      const sp = a.st === 1 ? Math.hypot(a.vx, a.vy, a.vz) : 0, Lt = trail && a.st === 1 ? Math.min(a.s, sp * BOW.trail) * (a.ghost ? .6 : 1) : 0;
      writeArrow(arr, i, rx, ry, rz, a.dir, Math.max(.001, a.sc), Lt, cam); a.drawn = true;
    }
    m.geometry.attributes.position.needsUpdate = true;
  }

  /* ---------- 輸入掛勾（計畫書 2.11；只有這個模組能登記） ---------- */
  const input = {
    key(k, e) { // R：拿出／收起（沒有弓、也沒拿練習弓＝不吃掉，和以前一樣）
      if (k !== 'KeyR' || !has()) return false;
      if (!e || !e.repeat) toggle(); return true;
    },
    down(btn, e) { // 滑鼠：拿著弓時左鍵＝拉（tog＝1：點一下開始、再點一下放）、拉弓中右鍵＝取消
      if (!ST.out) return false;
      if (btn === 0) { if (ST.draw) { if (bs().tog) release(); return true; } begin('mouse', e ? e.pointerId : 0); return true; }
      if (btn === 2 && ST.draw) { cancel(); return true; }
      return false;
    },
    up(e) { // 放開左鍵／放開拉弓的手指＝放箭（pointercancel＝取消）
      const D = ST.draw; if (!D || !e) return;
      if (D.src === 'mouse') { if (e.pointerType === 'mouse' && e.button === 0 && !bs().tog) release(); return; }
      if (e.pointerId === D.pid && !bs().tog) { if (e.type === 'pointercancel') cancel(true); else release(); }
    },
    btn(e) { // 手機手掌鍵（5.3.2）
      if (!ST.out) return false;
      if (TARGET && !ST.draw) { lower(); return false; } // 對著可互動的東西：收弓、照舊互動
      if (ST.draw) { if (bs().tog) release(); return true; }
      if (begin('touch', e.pointerId)) { try { if (e.currentTarget) e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { } }
      return true;
    },
    kn(kn) { // act()：拿著弓時不在手上捏；對著東西＝收弓再照常互動
      if (!ST.out) return kn;
      if (ST.draw) cancel(true);
      if (TARGET) { lower(); return kn; }
      return false;
    },
  };

  /* ---------- 登記：商品（計畫書 2.5；A6：¥1,500、城市武器店與雲朵商店同價、st ≥ 1 才能結帳） ---------- */
  isleAddOwn('bow', {
    name: '雲杉獵弓', cost: 1500, shop: 'arms', desc: '輕巧的雲杉獵弓，配晴天箭。拉滿了箭飛得又直又遠。只在空島上拉得開。（R 拿出／收起，按住左鍵拉弓、弓尖亮了再放開）',
    city: 'arms', cloud: 1, go: 'bag', tag: '晴天箭：射得到天上的雲',
    pick: { 'own:bow': '拉滿再放，別急。天上那團雲，要用這個。' },
    later: ['這把是給要上天的人用的。等你上去過再說。'],
    why: () => (S.sky && S.sky.st >= 1 ? '' : 'later'),
    flyer: () => (S.sky && S.sky.st >= 1 ? `雲杉獵弓 ${fmt(1500)}｜上了空島才用得到` : ''),
    // 店裡的模型（5.2）：底座圓盤、立桿、弓（14 段弓臂排成弧、握把、弦）；原點在底面中心、正面朝 +z（弧從正面看得到）
    parts: () => { const L = []; bowStatic(L, M4(0, .7, .04, 0, Math.PI / 2, 0)); return [[new THREE.CylinderGeometry(.18, .18, .03, 14), '#44403c', M4(0, .015, 0), 0], [new THREE.CylinderGeometry(.02, .02, 1.1, 5), '#57534e', M4(0, .58, -.03), 0], ...L.map(it => [it[0], it[1], it[2], 0])]; },
  });

  /* ---------- 登記：模組 ---------- */
  isleModule('bow', {
    order: 50,
    build() {
      makeMat(); islePrewarm(M.mat);
      ARW_N = LOW ? BOW.poolLow : BOW.pool; for (let i = 0; i < ARW_N; i++) ARW.push(mkArrow(i));
      M.arw = new THREE.Mesh(arrowGeo(ARW_N), M.mat); M.arw.name = 'isleArrows'; M.arw.frustumCulled = false; M.arw.castShadow = false; isleObj(M.arw, { layer: 'sky' }); M.arw.visible = false;
      try { regEgg('sky_range', '三個紅心', '雲朵牧場南邊的雲朵靶，聽說三個紅心都射中會綁上彩帶。', '三個紅心'); if (typeof EGG_RUMOR === 'object' && !EGG_RUMOR.sky_range) EGG_RUMOR.sky_range = '牧場南邊的雲朵靶，聽說三個紅心都射中會綁上彩帶。'; } catch (e) { isleErr(e, 'bow.egg'); }
    },
    late() {
      if (!VM.g) initViewModel();
      M.bow = new THREE.Mesh(bowFP(), M.mat); M.bow.name = 'isleBowFP'; M.bow.frustumCulled = false; M.bow.visible = false; M.bow.castShadow = M.bow.receiveShadow = false;
      VM.palm.add(M.bow); M.bow.layers.mask = 1 | 16;
      buildRange(); domInit();
    },
    step, move, env, draw,
    enter() { ST.umbT = 9; },
    exit() { lower(true); ST.practice = false; M.rackDirty = true; for (let i = 0; i < ARW_N; i++) if (ARW[i].st) freeArrow(ARW[i]); ARW_ANY = false; },
    input,
    save: {
      keys: ['bow', 'range'],
      fresh: () => ({ bow: BS0(), range: { bull: 0 } }),
      san: (o, c) => { const b = c.obj(o.bow), r = c.obj(o.range); return { bow: { aim: c.int(b.aim, -1, 2, -1), tog: c.int(b.tog, 0, 1, 0), tut: c.int(b.tut, 0, 3, 0), trail: c.int(b.trail, 0, 1, 1) }, range: { bull: c.bits(r.bull, 3) } }; },
    },
    net: { arw: { f: { o: ['v3', -1e4, 1e4], d: ['v3', -1, 1], p: ['n', 0, 1] }, rate: .5, recv: (m, pl) => ghost(m, pl) } }, // 只重播外觀（2.15）
    ui: {
      help: () => has() ? [{ k: 'R', t: '拿出／收起弓', touch: '弓', tt: '拿出／收起弓' }, { k: '按住左鍵', t: '拉弓，弓尖亮了再放開', touch: '手掌（拿著弓）', tt: '按住拉弓、拖曳瞄準、放開射出；點 × 取消' }, { k: '右鍵', t: '拉弓的時候取消' }] : null,
      aim: () => S.own.bow ? { v: bs().aim, lv: level(), auto: TOUCH ? '大' : '小', opts: [[-1, '自動'], [0, '關'], [1, '小'], [2, '大']], tog: bs().tog, trail: bs().trail } : null,
    },
    cmd: {
      aim(a) { const v = Math.round(+a); if (!isFinite(v)) return; bs().aim = clamp(v, -1, 2); save(); ui('pause'); },
      tog(a) { bs().tog = +a ? 1 : 0; save(); ui('pause'); },
      trail(a) { bs().trail = +a ? 1 : 0; save(); ui('pause'); },
    },
    api: {
      holding: () => ST.out && ST.k >= 1,
      drawK: () => ST.draw ? Math.max(.001, drawC(ST.draw.t)) : 0,
      addTarget(t) { if (t && t.c && typeof t.hit === 'function' && TGT.indexOf(t) < 0) TGT.push(t); return t; },
      dropTarget(t) { const i = TGT.indexOf(t); if (i >= 0) TGT.splice(i, 1); },
      raise: on => on === false ? lower() : raise(),
      tip(v) { if (!M.bow || !M.bow.visible) return false; M.bow.localToWorld(v.set(0, BM.R0 + BM.L, BM.tipZ)); return true; },
      grip(v) { if (!M.bow || !M.bow.visible || typeof VM === 'undefined' || !VM.hand) return false; VM.hand.getWorldPosition(v); return true; }, // 握弓的手腕（世界座標；桌機的泡泡繞著它轉）
      arrows: () => ARW.filter(a => a.st === 1),
      owned: () => !!(S.own && S.own.bow),
    },
    dev: {
      // isleDev('bow', 子指令, …)：give／take（給、拿走弓）、out／in（拿出、收起；out now＝立刻舉好）、range（傳送到射擊線）、aim x y z（準星對準那一點）、
      // shoot x y z c（對準那一點射一箭）、test 距離 箭數 抖動° c（站在射擊線對 12｜24｜40 m 的靶連射，回傳各圈箭數）、hold 秒（拉到那個秒數不放）、release、
      // stat（狀態）、proj（弓尖、弓把在畫面上的位置，NDC）、bv {…}（調握弓的參數）
      bow(sub, ...a) {
        switch (sub) {
          case 'give': S.own.bow = true; save(); return true;
          case 'take': lower(true); S.own.bow = false; save(); return false;
          case 'out': if (!has()) S.own.bow = true; raise(); if (a[0] === 'now' && ST.out) { ST.k = 1; ST.vk = 1; } return ST.out;
          case 'in': lower(); return ST.out;
          case 'range': return isleFlash('sky', 'tp', () => { isleTpTo(RNG.line[0], RNG.line[1] - .5, M.lineY + .1, Math.PI); P.pitch = 0; });
          case 'aim': return aimAt(+a[0], +a[1], +a[2]);
          case 'shoot': { if (!has()) S.own.bow = true; if (!ST.out) raise(); if (!ST.out) return null; ST.k = ST.vk = 1; aimAt(+a[0], +a[1], +a[2]); const c = a[3] == null ? 1 : clamp(+a[3], 0, 1), r = fire(c); return r ? { p: r.p, v: speedOf(c), sp: r.sp } : null; }
          case 'test': return devTest(+a[0] || 24, +a[1] || 10, +a[2] || 0, a[3] == null ? 1 : +a[3]);
          case 'hold': { const t = +a[0]; if (!ST.draw && !begin('mouse', -1)) return null; ST.draw.t = isFinite(t) ? t : BOW.drawFull; return drawC(ST.draw.t); }
          case 'release': return release();
          case 'stat': return { out: ST.out, k: +ST.k.toFixed(2), practice: ST.practice, draw: ST.draw ? +drawC(ST.draw.t).toFixed(2) : null, reload: +ST.reload.toFixed(2), fov: ST.fov, fovAdd: ISLE.fovAdd, lv: level(), aim: bs().aim, tut: bs().tut, bull: rs().bull, sticky: ST.sticky, pool: ARW_N, live: ARW.filter(q => q.st).length, fly: ARW.filter(q => q.st === 1).length, tgt: TGT.length, meshes: [M.bow, M.arw, M.rng].map(m => m ? m.id : 0), vis: { bow: !!(M.bow && M.bow.visible), arw: !!(M.arw && M.arw.visible), rng: !!(M.rng && M.rng.visible) }, btn: ST.dom.btn ? !ST.dom.btn.hidden : null, x: ST.dom.x ? !ST.dom.x.hidden : null, mode: $('#btnAct') ? $('#btnAct').dataset.mode || '' : null, can: canDraw(), umb: umbOpen() };
          case 'proj': { if (!M.bow || !M.bow.visible) return null; const f = (x, y, z) => { const q = M.bow.localToWorld(TV.f.set(x, y, z)).project(W.cam); return [+q.x.toFixed(3), +q.y.toFixed(3)]; }; return { top: f(0, BM.R0 + BM.L, BM.tipZ), bot: f(0, -BM.R0 - BM.L, BM.tipZ), grip: f(0, 0, 0), arrow: f(BM.ax, BM.nockY, BM.tipZ - BOW.len) }; }
          case 'bv': { if (a[0] && typeof a[0] === 'object') Object.assign(BV, a[0]); QV.ok = false; return Object.assign({}, BV); }
          default: return 'give／take／out／in／range／aim／shoot／test／hold／release／stat／proj／bv';
        }
      },
      shots: { range: [RNG.line[0], RNG.line[1] - .5, RNG.line[2] + .5, Math.PI, 0] }, // ISLE.dev.shot('range')：站在射擊線往南看
    },
    _t: { drawC, speedOf, straightOf, adv, segSphere, segDisc, ringOf, aimLv, tgOff, BOW, RNG, AIMS }, // 單元測試用（不是 API）
  });
  // 鏡頭轉向某一點（開發者）
  function aimAt(x, y, z) {
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false;
    const c = W.cam.position, dx = x - c.x, dy = y - c.y, dz = z - c.z;
    P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); W.cam.rotation.set(P.pitch, P.yaw, P.roll || 0, 'YXZ'); W.cam.updateMatrixWorld(); return true;
  }
  // 開發者測試（B-3）：站在射擊線，對 d m 的靶連射 n 箭（每箭隔 0.7 s；抖動 j°＝模擬手不穩），回傳各圈的箭數
  async function devTest(d, n, j, c) {
    const i = RNG.tg.findIndex(g => g[0] === d); if (i < 0 || !RT[i]) return null;
    if (!has()) S.own.bow = true; if (!ST.out) raise(); if (!ST.out) return null; ST.k = ST.vk = 1;
    const res = ST.log = { d, n, c, j, bull: 0, mid: 0, out: 0, miss: 0 }, sleep = ms => new Promise(r => setTimeout(r, ms));
    for (let k = 0; k < n; k++) {
      const r = RT[i], ang = Math.random() * Math.PI * 2, rad = j * D2R * Math.sqrt(Math.random());
      aimAt(r.c.x, r.c.y, r.c.z); P.yaw += Math.cos(ang) * rad; P.pitch += Math.sin(ang) * rad; W.cam.rotation.set(P.pitch, P.yaw, P.roll || 0, 'YXZ'); W.cam.updateMatrixWorld();
      ST.reload = 0; fire(c); await sleep(700);
    }
    await sleep(2500); ST.log = null; return res;
  }
})();

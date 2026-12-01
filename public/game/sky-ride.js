'use strict';
/* ============================================================
   第 5 堂空島：A2 熱氣球（sky-ride.js）。設計見 drafts/move.md 第 3 章、docs/lesson5-impl-plan.md（A2、2.4、2.8、2.13、2.18）。

   這一版（最小可玩）做的事：
   - 熱氣球站（ISLE_MAP.station，工坊東南 (17.7, 17.7)）：木站台（regionWalk，比地面高 0.15 m，走得上去）、兩根繫留柱、
     東北角的旗竿與風向袋（永遠往上、往北飄，指著空島群）、站牌「熱氣球站」（textSprite，招牌字不會被擋）。
     還沒解鎖時站台上是一團蓋著帆布的東西；解鎖（S.own.coat && S.cave.seen.ice，而且 ISLE_OPEN／ISLE_LIVE／開發者）時寫 S.sky.ul = 1。
     玩家第一次在 40 m 內看到站台（畫面中央 ±35°，或走到 12 m 內）才演「開張」：帆布被風掀走、球皮慢慢鼓起來、點火三次。
     不跳 toast、不跳 2D 卡片，世界裡看得到變化（S.sky.ride.fx 第 1 位元＝演過了）。光柱一直立到第一次上過空島為止，12 m 內淡掉。
   - 熱氣球（一顆，永遠在玩家那一層：地面模式停在站台、空島模式停在雲港碼頭 ISLE_MAP.station.dock）：球皮 1 次繪製＋吊籃（含吊繩、燃燒器、沙包）1 次繪製；
     點火時才多 1 次（火焰，加法混色、不加光源）。圖層 0＋4（mask 17），地面和空島都看得到。
   - 上車：對著吊籃按 E（isleInter）。搭乘走 game.js 的 RIDE：RIDE.on = true、RIDE.dir = 'isle'，rideStep 直接交給 ride.step（自己管鏡頭、時間、P），
     中斷（回主選單、切存檔）交給 ride.abort。HUD 讓位沿用 rideBegin（body.riding、清輸入、#rideFF 圓鈕）。
   - 翻進吊籃（使用者回饋：要有翻進籃子的動作，再直直往上，不是往前再往上）：鏡頭走到籃邊（離籃心 1.75 m、面向籃心；走路有一點起伏和腳步聲，
     雲港上 7～20 m 外「回到中央平地」用飛的、最多 3 s；更遠或高度差 > 4 m（別的島）改用雲殼包住、全白時把人放到籃邊再散開，不會直線穿過島身）→ 雙手伸出來扶上籃緣（第一人稱看得到兩隻手：頂點每格在 CPU 擺好，兩手 1 次繪製，只在翻籃的 1.45 s 裡畫）
     → 蹬起來、右腳跨過籃緣（鏡頭抬高、低頭看得到鞋子越過籃緣、往跨腳那一側傾一點；手和腳同一個網格）→ 落進籃子（蹲低再站起來、吊籃晃一下；懸在碼頭時整顆還往下沉一點）
     → 站穩、轉向前方（上升：工坊那一邊；下降：空島群）。聲音：扶上籃緣的木頭「咚」、跨腳時布料沙沙、籃子嘎吱、落地悶響。
     減少動態（RM()）：0.8 s 平滑移動進籃子、中間雲殼淡淡蓋一下（仍在世界裡；沒有手、不傾斜、不晃）。
   - 上升（第一次約 20 s、不能加速；之後按住 E／空白／點住畫面／#rideFF 2 倍）：站台的兩條繫繩鬆開掉到木台上 → 燃燒器噴火
     → 照 move.md 3.4 的速度節點「垂直」升到吊籃底 120.92 m（18.5 s）：看得見的時候水平位置不動（離地 20～90 m 只有 ±0.15 m 的東西向微晃），
     站台到碼頭正下方的 4.7 m 只在雲殼全白時挪（DRIFT：眼睛 95～101 m）→ 18.5～20 s 往下沉 0.32 m 停在碼頭 (17.7, 22.4, 120.6) → 翻出吊籃到棧橋上、走到碼頭頭 safeS。
     籃子裡可以自由環顧（滑鼠／觸控）；鏡頭的「導覽」照表 3-2（先看工坊、再看西半邊、轉到東半邊全家福、抬頭穿雲、看空島群），
     玩家 2.5 s 沒轉頭才導覽，轉速上限方位 30°/s、俯仰 20°/s（雲裡 45°/s）；往下看時身體靠到籃緣（避開吊繩：眼睛離吊繩至少 0.4 m），看得到工坊越來越小。y ≥ 60 m 起請上升帶（isleBand：鏡頭多畫第 4 層，看得到島底）。
     繫繩（地面第 0 層、1 次繪製）：停在站台時繫著；下降落地後先躺在木台上，玩家走遠或沒在看時才默默繫回去。
   - 穿雲（D3）：眼睛 92→94.5 m 雲殼 0→1、94.5～101.5 m 全白、101.5→104 m 散開（isleCover('ride', o)）；全白時 isleWant('sky', 'ride')，
     核心在雲殼連續 2 格 ≥ 0.98 之後才換場。閘門：眼睛到 97 m 時還沒換好場、或工作佇列還有東西（最多 6 s）就停在雲裡（燃燒器點火），不出現載入畫面。
   - 下降（約 10.5 s，按住 2 倍）：走到碼頭的吊籃、翻進去（從島上任何地方「回到中央平地」：近的飛過去、遠的用雲殼送到棧橋尾端，再翻進去）
     → 1.5 s 垂直升 0.3 m 離開碼頭 → 9 s 直直降到站台（smoothstep；回到站台正上方的 4.7 m 一樣只在雲殼全白時挪，最後 20 m 沒有微晃）
     → 穿雲時 isleWant('ground', 'ride') → 翻出吊籃到站台上、走到站台南側 safeG。
   - 減少動態（RM()）：上車後雲殼 0.3 s 包住 → 跳到抵達前 1 s → 0.35 s 散開；下車是 0.9 s 的平滑移動（雲殼淡淡蓋一下）。
   - 存檔：S.sky.ride = { n: 搭過幾次, fx: 一次性演出位元（1＝開張演過）}；搭乘中存 RIDE.safe（穿雲前＝出發那一頭、穿雲後＝目的地那一頭，A18），
     中途重新整理一律落在安全的站位。穿雲換場完成的那一刻就算抵達（之後中斷也落在雲港，A18）：n＋1，上升時另寫
     S.sky.st = max(st, 1)、at = 'P'、seen 第 1 位元、isleRefresh()，然後 save()。第一次搭乘不能加速，觸控的快轉圓鈕 #rideFF 先藏起來。
     解鎖到開張之間：帆布照樣蓋著、熱氣球不顯示；開張時球皮從帆布底下（縮成一團）鼓起來，吊繩跟著拉直。
   - 目標列：解鎖了但還沒上過空島時「搭熱氣球上雲港」，指向站台（early＝蓋過一般任務：開張演過之後、或人在站台 30 m 內；late：一直）。
     開張之前靠 28 m 高的光柱從遠處引路（解鎖就立起來，一直到第一次上過空島）。
   - 這一版沒做：俯瞰貼圖（雲海下的地面）、開場的 'sky' 路線（introKind 回 null，核心的保險會用雲殼換到空島）、氣球師傅（A7）、降落花圈。
   效能：空島模式熱氣球 2 次繪製（停著；點火時 +1），≤ 1,500 三角形；站台、帆布、光柱、站牌、繫繩（+1）只在地面（第 0 層）。
     第一人稱的兩隻手只在翻籃的 1.45 s 裡畫（+1 次繪製、約 1,400 個頂點，CPU 每格重擺 < 0.05 ms）。每格 CPU：搭乘中 < 0.1 ms、平常 < 0.02 ms。
   規則：最上層只登記，內容包在 IIFE 裡；用到 game.js 的全域（W、S、P、LOW…）都在函式被呼叫時才讀。不改 game.js／sky.js。
   ============================================================ */
(() => {
  const ST = ISLE_MAP.station;
  const CX = ST.c[0], CZ = ST.c[1];                 // 站台中心（世界公尺）
  const DOCK = ST.dock;                             // 吊籃停靠點 [x, z, 吊籃底 y]（碼頭棧橋尾端的北邊）
  const BAL = { eye: 1.62, rOut: 1.3, rIn: 1.2, rim: 1.1, mouth: 3.0, top: 17.0, wide: 6.0, burner: 2.6, floor: .05 }; // 熱氣球尺寸（相對吊籃底，m；move.md 表 3-1）
  const PAD = { r: 4.5, h: .15, post: 4.1, pole: 3.9 }; // 站台半徑、比地面高（< STEP_UP 0.45，走得上去）、繫留柱、旗竿離中心
  const UPV = [[0, 0], [2, 1.6], [4.5, 9.8], [6.5, 10.8], [8, 5.2], [10.5, 5.2], [12, 11.6], [13.4, 11.0], [14.6, 8.0], [16, 6.9], [18.5, 0]]; // 上升速度節點（秒, m/s；move.md 3.4，節點之間 smoothstep）
  // 站台和碼頭水平差 4.7 m：這一段只在雲殼全白的時候挪（吊籃底離地 92.9～98.8 m＝眼睛 95.1～101 m，全白是 94.5～101.5 m），
  // 看得見的部分（地面那一段、雲海上面那一段）都是直上直下；地面那一段另有 ±0.15 m 的東西向微晃（離地 20～90 m，落地前 20 m 停掉）
  const DRIFT = { a: 92.9, b: 98.8, w0: 20, w1: 36, w2: 76, w3: 90 };
  const UP = { top: 120.92, tTop: 18.5, dr0: 18.5, T: 20 };                            // 上升：到頂高度、時刻、最後降 0.32 m、總長（s）
  const DNV = { sh: 1.5, rise: .3, fall: 9, T: 10.5 };                                 // 下降：離開碼頭（垂直升 0.3 m）、降落、總長（s）。不叫 DN：那是 game.js 的日夜
  // 上下車：走路速度、最短／最長（s）、超過幾 m 改用飛的、離籃心幾 m 扶籃緣、兩手間距之半、減少動態的移動（s）、下車走路速度、上升時隨風左右晃（m）；
  // 超過 hop m、或高度差超過 hopY m 改用雲殼送過去（cloudHop）：包住（s）、散開（s）、全白最多等幾秒
  const BD = { v: 2.4, tMin: .35, tMax: 1.6, fly: 7, rA: 1.75, grip: .34, rm: .8, offV: 3.2, wob: .15, hop: 20, hopY: 4, hopIn: .3, hopOut: .35, hopMax: 2 };
  // 翻進／翻出吊籃的關鍵格（s）：伸手扶好 → 蹲一下 → 蹬起來（身體在籃緣上方）→ 跨過去 → 落地蹲低 → 站起來（微微過頭）→ 站穩
  const VT = [0, .28, .62, .84, 1.06, 1.24, 1.45];
  const V_RO = [0, 0, .05, .13, -.04, .012, 0], V_SD = [0, 0, .05, .1, .03, 0, 0]; // 翻滾（rad：跨腳那一下頭偏一邊）、身體往跨腳那一側偏（m）
  const HT = { r0: .02, r1: .26, h1: .8, x1: 1.04 };                                  // 手：伸出去 → 扶好 → 放開收回（s）
  // 右腳跨過籃緣的關鍵格（s）：踩地 → 抬到籃緣上方 → 越過籃緣（腳領先身體約 0.3 m，低頭看得到鞋子和一截褲管從側面跨過去）→ 往下 → 踩到另一邊
  const LT = [.4, .54, .64, .76, .88, 1.0];
  // 腳偏右多少（m；在兩手之間，不會踩到右手）
  const LEG = { side: .2 };
  const SW = { w: 2 * Math.PI * .75, z: .22 };                                        // 吊籃晃動的彈簧：0.75 Hz、阻尼比
  const CLOUD = { a: 92, b: 94.5, c: 101.5, d: 104, gate: 97, gateMax: 6 };                   // 穿雲（眼睛的 y，m）：雲殼淡入 a→b、全白 b→c、淡出 c→d；閘門在 97 m、最多等 6 s（plan 2.13）
  const BAND_Y = 60;                                                                           // 眼睛高於這個（m）就請上升帶（鏡頭多畫第 4 層：看得到島底與碼頭）
  const LEAN = { max: .7, p0: .05, p1: .55, k: 4, over: .35, p2: 1.0 };                     // 往下看時身體靠到籃緣（m）：俯仰 −0.05～−0.55 rad 從 0 到 0.7 m（籃心到籃緣 1.2 m），再低頭到 −1.0 rad 時探出去到 1.05 m（眼睛在籃緣內側上方），看得到正下方的工坊
  // 吊繩在眼睛高度（籃底上 1.62 m）離籃心多遠、靠過去時眼睛至少離吊繩多遠（m）
  const ROPE = { r: 1.186, gap: .4 };
  const LOOK = { idle: 2.5, yaw: 30 * Math.PI / 180, pitch: 20 * Math.PI / 180, pitchCloud: 45 * Math.PI / 180 }; // 導覽：玩家幾秒沒轉頭才接手、轉速上限（rad/s）
  // 上升導覽（秒, 方位°, 俯仰°）：方位 0＝北（−z）、90＝東（+x）；遊戲的 yaw＝−方位（move.md 表 3-2；17 s 起慢慢轉向南邊的碼頭）
  const GUIDE_UP = [[0, 301, 0], [2, 301, 0], [3, 301, -6], [4, 305, -10], [5, 312, -8], [6, 319, -5], [7, 319, -8], [8, 335, -15], [9, 360, -25], [10, 385, -35], [11, 404, -41], [12, 404, -45], [13, 390, -35], [14, 360, 0], [15, 340, 12], [16, 340, 8], [17, 330, 4], [18.5, 280, 0], [20, 215, -4]];
  // 下降導覽：先看空島群告別 → 往下看山谷 → 落地前看工坊
  const GUIDE_DN = [[0, 0, -5], [1.5, 0, -12], [3, 340, -28], [5, 320, -38], [7, 300, -30], [9, 300, -14], [10.5, 300, -6]];
  const SKIP = { after: 3, tap: 250, hintN: 6 };    // 跳過：上車 3 s 後「點一下」（按下到放開 < 250 ms；按住 ≥ 250 ms＝2 倍）；前 6 趟在右下角提示
  const OPEN = { near: 40, close: 12, cos: Math.cos(35 * Math.PI / 180), T: 7.4 }; // 開張演出：看到的距離、一定觸發的距離、畫面中央的夾角、全長（s；move.md 3.2）
  const PILLAR = { h: 28, r: .6, o: .22, fade: [8, 14] };                          // 光柱：高、半徑、不透明度、在多近淡掉（m）
  const COL = { stn: '#fda4af', obj: '#fda4af' };                                  // 站牌、目標列的顏色
  const FIRE_UP = [.5, 3, 8, 12.3], FIRE_OP = [1.6, 4.0, 5.6];                      // 上升時點火的時刻（0.5 s：繫繩鬆開之後）、開張時點火的時刻（s；放在最上層，每格不新建陣列）
  const D2R = Math.PI / 180;

  // 熱氣球站的平台上不長草、不擺道具（regionClear：那一點的亂數照樣抽完，其他地方的擺法不變）
  regionClear((x, z) => (x - CX) * (x - CX) + (z - CZ) * (z - CZ) < ST.clear * ST.clear);

  // 上升的高度表：速度節點之間 smoothstep，每 0.02 s 積分一次，最後縮放到 18.5 s 剛好 120.92 m（吊籃底從站台面起算）
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const UPY = (() => {
    const dt = .02, n = Math.round(UP.tTop / dt) + 1, y = new Float32Array(n); let acc = 0;
    const v = t => { for (let i = 0; i < UPV.length - 1; i++) { const [t0, v0] = UPV[i], [t1, v1] = UPV[i + 1]; if (t <= t1) return v0 + (v1 - v0) * sm(t0, t1, t); } return 0; };
    for (let i = 1; i < n; i++) { acc += (v((i - 1) * dt) + v(i * dt)) * .5 * dt; y[i] = acc; }
    for (let i = 0; i < n; i++) y[i] /= acc; return { dt, n, y }; // 0～1
  })();
  const upK = t => { const f = Math.min(UPY.n - 1, Math.max(0, t / UPY.dt)), i = Math.floor(f), j = Math.min(UPY.n - 1, i + 1); return UPY.y[i] + (UPY.y[j] - UPY.y[i]) * (f - i); };

  const B = { built: false };   // 網格：bal（整顆）、env（球皮）、bask（吊籃）、flame、stn（站台）、tarp、pillar、sign、hitG、hitD
  let RR = null;                // 搭乘中的狀態（RIDE 只放 game.js 認得的欄位）
  let OP = null;                // 開張演出 { t }
  let SEC = 0, FIRE = 0;        // 每秒檢查一次解鎖；燃燒器火焰剩幾秒
  let RMC = false;              // 減少動態（RM() 每次都 new 一個 MediaQueryList：每秒更新一次快取，上車時也更新）
  let IDA = 1;                  // 停著時的待機擺動幅度（0～1）：下車／中斷後歸 0，1 s 慢慢淡回來，不會一下跳到 sin(t) 的位置
  const GD = [0, 0];            // guide() 的輸出（重複使用）
  let GY = 0;                   // 站台中心的地面高度（build 時量）
  const V = () => new THREE.Vector3();
  const TV = { a: null, b: null, q: null, e: null };

  /* ---------- 小工具 ---------- */
  const m4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const rod = (a, b, r, col) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), g = new THREE.BoxGeometry(r, L, r); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return [g, col, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1))]; };
  const yawOf = brg => -brg * D2R;                                   // 方位（°，0＝北）→ 遊戲的 yaw
  const angTo = (a, b, max) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + Math.max(-max, Math.min(max, d)); };
  const open = () => !!(S.sky && S.sky.ul) && gateOk();
  const gateOk = () => (typeof ISLE_OPEN !== 'undefined' && ISLE_OPEN) || ISLE_LIVE || (typeof isDev === 'function' && isDev());
  const unlockOk = () => !!(S.own && S.own.coat && S.cave && S.cave.seen && S.cave.seen.ice);
  const rideSave = () => { if (!S.sky.ride || typeof S.sky.ride !== 'object') S.sky.ride = { n: 0, fx: 0 }; return S.sky.ride; };
  const stnFloor = () => GY + PAD.h + BAL.floor;                    // 停在站台時的吊籃底 y
  const E_KEY = () => (TOUCH ? '點擊' : '按 E');
  // 地面的東西（第 0 層）：不用 isleObj 的 'ground'——那是「從地面看的剪影」，鏡頭看得到第 4 層（上升帶）時會被核心藏起來
  const gObj = (o, sh) => { o.traverse(c => { c.layers.mask = 1; if (c.isMesh) { c.castShadow = !!sh && !LOW; c.receiveShadow = !!sh && !LOW; } }); W.scene.add(o); return o; };

  /* ---------- 網格 ---------- */
  // 球皮：12 片直條（奶油色、薄荷色交錯）＋史萊姆臉（朝方位 290°，出生點與工坊之間）＋球皮口的裙邊。原點＝吊籃底
  function envGeo() {
    const prof = [[1.2, BAL.mouth], [2.5, 4.2], [4.3, 6.1], [5.5, 8.3], [BAL.wide, 11.0], [5.75, 13.4], [4.7, 15.3], [2.9, 16.55], [.05, BAL.top]].map(([r, y]) => new THREE.Vector2(r, y));
    const parts = [], cols = ['#fff7e8', '#86efac'], N = 12, seg = LOW ? 2 : 3;
    for (let i = 0; i < N; i++) parts.push([new THREE.LatheGeometry(prof, seg, i / N * Math.PI * 2, Math.PI * 2 / N), cols[i % 2], null]);
    parts.push([new THREE.CylinderGeometry(1.2, 1.05, .5, 12, 1, true), '#fb7185', m4(0, BAL.mouth - .2, 0)]);
    const fa = yawOf(290), fx = -Math.sin(fa), fz = -Math.cos(fa), px = Math.cos(fa), pz = -Math.sin(fa); // 臉的朝向（水平單位向量）與右手方向
    for (const s of [-1, 1]) parts.push([new THREE.SphereGeometry(.36, 8, 6), '#1f2937', m4(fx * 5.92 + px * s * .95, 11.9, fz * 5.92 + pz * s * .95, 0, 0, 0, 1, 1.25, 1)]);
    const sm0 = new THREE.TorusGeometry(.85, .1, 4, 10, Math.PI); sm0.rotateZ(Math.PI); // 微笑（下半圓）
    parts.push([sm0, '#1f2937', new THREE.Matrix4().compose(new THREE.Vector3(fx * 5.95, 10.75, fz * 5.95), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(fx, 0, fz)), new THREE.Vector3(1, 1, 1))]);
    return mergeParts(parts, true);
  }
  // 吊籃（籃壁雙面、籃底、籃緣）＋8 條吊繩＋燃燒器＋4 個沙包：1 次繪製
  function baskGeo() {
    const parts = [];
    parts.push([new THREE.CylinderGeometry(BAL.rOut, 1.15, BAL.rim, 14, 1, true), '#a16207', m4(0, BAL.rim / 2, 0)]);
    parts.push([new THREE.CircleGeometry(BAL.rIn, 14), '#854d0e', m4(0, BAL.floor, 0, -Math.PI / 2)]);
    parts.push([new THREE.TorusGeometry(BAL.rOut - .02, .09, 5, 18), '#78350f', m4(0, BAL.rim, 0, Math.PI / 2)]);
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); parts.push(rod(new THREE.Vector3(c * 1.22, BAL.rim, s * 1.22), new THREE.Vector3(c * 1.12, BAL.mouth - .35, s * 1.12), .02, '#cbb48a')); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .3; parts.push(rod(new THREE.Vector3(Math.cos(a) * 1.1, BAL.mouth - .1, Math.sin(a) * 1.1), new THREE.Vector3(Math.cos(a) * .3, BAL.burner, Math.sin(a) * .3), .03, '#78716c')); } // 燃燒器從球皮口吊下來（都在頭頂上，靠到籃緣時不會擋在眼前）
    parts.push([new THREE.CylinderGeometry(.34, .38, .36, 10), '#57534e', m4(0, BAL.burner, 0)], [new THREE.CylinderGeometry(.18, .22, .16, 8), '#f59e0b', m4(0, BAL.burner + .24, 0)]);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; parts.push([new THREE.SphereGeometry(.17, 6, 5), '#d6c7a1', m4(Math.cos(a) * 1.42, .78, Math.sin(a) * 1.42, 0, 0, 0, 1, 1.3, 1)]); }
    return mergeParts(parts);
  }
  // 站台（地面，第 0 層）：木台＋木板紋的兩圈、兩根繫留柱（東、西）、旗竿與往北上方飄的風向袋、站牌的柱子
  function stnGeo() {
    const p = [], h = PAD.h;
    p.push([new THREE.CylinderGeometry(PAD.r, PAD.r + .12, .5 + h, 24), '#8b6544', m4(0, h - (.5 + h) / 2, 0)]);
    p.push([new THREE.TorusGeometry(PAD.r - .05, .05, 4, 32), '#6b4d33', m4(0, h + .01, 0, Math.PI / 2)], [new THREE.TorusGeometry(2.6, .035, 4, 28), '#7a5a3c', m4(0, h + .01, 0, Math.PI / 2)]);
    for (const s of [-1, 1]) { p.push([new THREE.CylinderGeometry(.13, .15, 1.0, 7), '#6b4d33', m4(s * PAD.post, h + .5, 0)], [new THREE.CylinderGeometry(.18, .18, .1, 7), '#4a3220', m4(s * PAD.post, h + 1.02, 0)]); }
    p.push([new THREE.SphereGeometry(.13, 6, 5), '#fde68a', m4(PAD.post, h + 1.2, 0)]); // 東柱頂的小燈籠
    const pa = yawOf(45), px = -Math.sin(pa) * PAD.pole, pz = -Math.cos(pa) * PAD.pole;   // 東北角的旗竿
    p.push([new THREE.CylinderGeometry(.05, .07, 4, 6), '#e7e5e4', m4(px, h + 2, pz)]);
    const ws = new THREE.ConeGeometry(.22, 1.2, 8, 1, true); ws.rotateX(-Math.PI / 2);        // 風向袋：尖端朝北（−z）、往上翹 35°
    p.push([ws, '#f97316', m4(px, h + 3.75, pz - .55, .6, 0, 0)]);
    const sx = ST.sign[0] - CX, sz = ST.sign[1] - CZ;                                        // 站牌的柱子
    p.push([new THREE.CylinderGeometry(.07, .08, 2.2, 6), '#6b4d33', m4(sx, -PAD.h + 1.1, sz)]);
    return mergeParts(p);
  }
  // 帆布（解鎖前）：低圓頂＋兩圈繩子
  function tarpGeo() {
    const d = new THREE.SphereGeometry(1.8, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    return mergeParts([[d, '#7c8a6a', m4(0, PAD.h, 0, 0, 0, 0, 1, 1.6 / 1.8, 1)], [new THREE.TorusGeometry(1.62, .04, 4, 20), '#5b5141', m4(0, PAD.h + .62, 0, Math.PI / 2)], [new THREE.TorusGeometry(1.0, .04, 4, 16), '#5b5141', m4(0, PAD.h + 1.25, 0, Math.PI / 2)]]);
  }
  function pillarMat() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#fde68a') }, o: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; uniform float o; varying vec2 vU; void main(){ float e = smoothstep(0.0, 0.08, vU.y) * (1.0 - smoothstep(0.35, 1.0, vU.y)); gl_FragColor = vec4(c, o * e); }' });
  }
  // 「CPU 擺好再畫」的小網格（第一人稱的手、繫繩）：每個零件一份模板頂點（零件自己的座標），每格用矩陣寫進同一個緩衝區＝整組 1 次繪製。
  // parts：[幾何, 顏色, 擺放矩陣或 null, 槽位]；同一個槽位的零件一起動。平面著色（flatShading）用螢幕導數算法線，不用更新法線
  function rig(parts) {
    const ps = [], cs = [], slots = []; let n = 0;
    for (const [g0, c, m, slot] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0; if (g !== g0) g0.dispose(); if (m) g.applyMatrix4(m);
      const a = g.attributes.position.array, k = a.length / 3, cc = new THREE.Color(c); ps.push(a); for (let i = 0; i < k; i++) cs.push(cc.r, cc.g, cc.b);
      (slots[slot] || (slots[slot] = [])).push(n * 3, (n + k) * 3); n += k; g.dispose();
    }
    const src = new Float32Array(n * 3); let o = 0; for (const a of ps) { src.set(a, o); o += a.length; }
    const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); pos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pos); geo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return { geo, src, pos, slots };
  }
  function rigSet(R, slot, m) {
    const e = m.elements, s = R.src, d = R.pos.array, L = R.slots[slot];
    for (let j = 0; j < L.length; j += 2) for (let i = L[j]; i < L[j + 1]; i += 3) { const x = s[i], y = s[i + 1], z = s[i + 2]; d[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; d[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; d[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
  }
  // 沿著 a→b 擺一根「y 軸 0～1」的零件（長度縮放到 |ab|）
  function rigRod(R, slot, a, b) {
    const d = TV.rd.subVectors(b, a), L = d.length() || 1e-4; d.multiplyScalar(1 / L);
    TV.rx.crossVectors(d, TV.up); if (TV.rx.lengthSq() < 1e-6) TV.rx.set(1, 0, 0); TV.rx.normalize(); TV.rz.crossVectors(TV.rx, d);
    TV.rm.makeBasis(TV.rx, d, TV.rz); TV.rm2.makeScale(1, L, 1); TV.rm.multiply(TV.rm2).setPosition(a); rigSet(R, slot, TV.rm);
  }
  // 第一人稱的兩隻手與右腿（手和 game.js 的手同一套顏色：膚色、工作服的藍袖子、米色袖口、橘色袖口線）。每隻手 3 個槽位：
  // 手（手掌、手腕、四指兩節、拇指；原點＝扶在籃緣頂上的那一點，−z＝手指往前扣過籃緣、+z＝手腕那一側）、袖口、袖子（y 0～1，長度每格縮放）
  function handParts() {
    const P0 = [], SK = '#f2c29b', v = (x, y, z) => new THREE.Vector3(x, y, z);
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, h = i * 3; // sd：1＝右手、−1＝左手（x 鏡像；材質雙面，不用管繞向）
      const bx = (w, hh, d, x, y, z) => P0.push([new THREE.BoxGeometry(w, hh, d), SK, m4(x * sd, y, z), h]);
      const rd = (a, b, r) => { const q = rod(a, b, r, SK); P0.push([q[0], q[1], q[2], h]); };
      bx(.1, .036, .09, 0, .02, .01); bx(.07, .044, .055, 0, .028, .075);                                  // 手掌（貼在籃緣頂上）、手腕
      for (const [x0, l] of [[-.036, .046], [-.012, .052], [.012, .048], [.035, .038]]) {                  // 食指～小指：第一節往前下、第二節往下扣住籃緣內側
        const x = x0 * sd, a = v(x, .014, -.035), b = v(x, .014 - l * .64, -.035 - l * .77), c = v(x, b.y - .045, b.z - .02); rd(a, b, .021); rd(b, c, .02);
      }
      { const a = v(-.048 * sd, .016, .035), b = v(-.064 * sd, -.006, .07), c = v(-.06 * sd, -.045, .1); rd(a, b, .025); rd(b, c, .023); } // 拇指：扣住籃緣外側
      P0.push([new THREE.CylinderGeometry(.05, .052, .05, 7), '#e9dcc0', m4(0, .025, 0), h + 1], [new THREE.CylinderGeometry(.054, .054, .012, 7), '#f59e0b', m4(0, .05, 0), h + 1]);
      P0.push([new THREE.CylinderGeometry(.06, .052, 1, 7).translate(0, .5, 0), '#2f7f9e', null, h + 2]);
    }
    P0.push([new THREE.CylinderGeometry(.07, .06, 1, 7).translate(0, .5, 0), '#475569', null, 6], [new THREE.BoxGeometry(.1, .075, .22).translate(0, .037, -.04), '#5b4636', null, 7]); // 跨過籃緣的那條右腿：褲管（y 0～1）、鞋子（−z＝鞋尖）
    return P0;
  }
  // 站台的兩條繫繩（東、西各兩段：柱頂 → 中段 → 吊籃那一端）
  function tethParts() { const p = []; for (let i = 0; i < 4; i++) p.push([new THREE.BoxGeometry(.035, 1, .035).translate(0, .5, 0), '#b89b6a', null, i]); return p; }
  const TT = { k: -1 }; // 繫繩：0＝繫在吊籃上、1＝鬆開躺在木台上
  function tethSet(k) {
    if (!B.teth || Math.abs(k - TT.k) < 1e-4) return; TT.k = k;
    const pad = GY + PAD.h + .025, top = GY + PAD.h + .95, fy = stnFloor() + .85, e = sm(0, 1, k), g = k * k, gm = Math.pow(k, 1.6);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, px = CX + s * (PAD.post - .17), ex = CX + s * 1.27, my = (top + fy) / 2 - .06;
      TV.ra.set(px, top, CZ);                                                                    // 柱頂（綁在柱子靠吊籃那一側）
      TV.rb.set((px + ex) / 2 + (px - s * .13 - (px + ex) / 2) * e, my + (pad - my) * gm, CZ + .05 * s * e); // 中段：繫著時微微下垂；鬆開後順著柱子垂到木台
      TV.rc.set(ex + s * .73 * e, fy + (pad - fy) * g, CZ + .3 * s * e);                         // 吊籃那一端：鬆開後往下掉（先慢後快）落在木台上
      rigRod(B.teth, i * 2, TV.ra, TV.rb); rigRod(B.teth, i * 2 + 1, TV.rb, TV.rc);
    }
    B.teth.pos.needsUpdate = true; B.teth.geo.computeBoundingSphere();
  }

  // 木台上不冒出草叢、小花（regionClear 只擋得掉樹和石頭；草、花、小石子是 game.js buildProps 撒好、整區合併的 InstancedMesh，
  // nookClear 不看 regionClear）：建好站台時把根落在木台範圍裡的那幾株縮成千分之一（只動沒有遠近兩版的小東西；一次性、不加繪製）。
  // 翻進吊籃往下看時，木台和籃底才是乾淨的木頭。木台邊緣外面的草照樣長
  function padClear() {
    const R = PAD.r + .45, R2 = R * R, ks = [0, 1, 2, 4, 5, 6, 8, 9, 10]; let n = 0;
    for (const c of W.chunks || []) {
      const u = c && c.userData; if (!c || !c.isInstancedMesh || !u || u.pair || u.x0 == null || u.x1 < CX - R || u.x0 > CX + R || u.z1 < CZ - R || u.z0 > CZ + R) continue;
      const a = c.instanceMatrix.array; let hit = 0;
      for (let i = 0; i < c.count; i++) { const o = i * 16, dx = a[o + 12] - CX, dz = a[o + 14] - CZ; if (dx * dx + dz * dz < R2) { for (const j of ks) a[o + j] *= 1e-3; hit++; } }
      // B.padL 給測試看：每一群拿掉幾株、那種東西幾個頂點
      if (hit) { c.instanceMatrix.needsUpdate = true; n += hit; (B.padL || (B.padL = [])).push([hit, c.geometry.attributes.position.count]); }
    }
    return n;
  }
  function build() {
    GY = H(CX, CZ);
    B.padN = padClear();
    const flat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 });
    // 站台（地面）
    const stn = new THREE.Mesh(stnGeo(), flat); stn.position.set(CX, GY, CZ); stn.name = 'isleStation'; gObj(stn, true); B.stn = stn;
    regionWalk((x, z) => ((x - CX) ** 2 + (z - CZ) ** 2 <= PAD.r * PAD.r ? GY + PAD.h : null), [CX - PAD.r, CZ - PAD.r, CX + PAD.r, CZ + PAD.r], 'wood');
    for (const s of [-1, 1]) addCol({ x: CX + s * PAD.post, z: CZ, r: .2, yr: [GY - 1, GY + 1.4] });
    addCol({ x: CX, z: CZ, r: BAL.rOut, yr: [GY - 1, GY + 1.3] }); // 吊籃（或帆布底下收著的吊籃）：繞著走
    B.sign = textSprite('熱氣球站', COL.stn, '往空島・雲港'); B.sign.position.set(ST.sign[0], GY + 2.75, ST.sign[1]); gObj(B.sign, false);
    B.tarpMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, transparent: true, opacity: 1 });
    B.tarp = new THREE.Mesh(tarpGeo(), B.tarpMat); B.tarp.position.set(CX, GY, CZ); gObj(B.tarp, true);
    B.pillar = new THREE.Mesh(new THREE.CylinderGeometry(PILLAR.r, PILLAR.r, PILLAR.h, 12, 1, true).translate(0, PILLAR.h / 2, 0), pillarMat()); B.pillar.position.set(CX, GY + PAD.h, CZ); B.pillar.renderOrder = 5; B.pillar.visible = false; gObj(B.pillar, false);
    // 熱氣球：一顆，圖層 0＋4
    const bal = new THREE.Group(); bal.name = 'isleBalloon';
    B.envMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, emissive: new THREE.Color('#ff9a3c'), emissiveIntensity: 0 });
    B.env = new THREE.Mesh(envGeo(), B.envMat); bal.add(B.env);
    B.bask = new THREE.Mesh(baskGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95, metalness: 0, side: THREE.DoubleSide })); bal.add(B.bask);
    B.flame = new THREE.Mesh(new THREE.ConeGeometry(.2, .75, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    B.flame.position.y = BAL.burner + .62; B.flame.visible = false; bal.add(B.flame);
    isleObj(bal, { layer: 'both', shadow: true }); B.bal = bal;
    islePrewarm(B.envMat); islePrewarm(B.flame.material);
    // 互動：站台的吊籃（地面）、碼頭的吊籃（雲港）
    const hg = hitBox(3.0, 3.0, 3.0, CX, GY + 1.5, CZ, W.scene);
    B.hitG = isleInter(hg, 'isle:balUp', '熱氣球', { act: () => actUp() });
    Object.defineProperty(B.hitG, 'label', { get: () => OP ? '熱氣球正在鼓起來…' : open() ? '搭熱氣球上雲港' : '看看蓋著帆布的熱氣球站' });
    const hd = hitBox(3.0, 3.0, 3.0, DOCK[0], DOCK[2] + 1.5, DOCK[1], W.scene);
    B.hitD = isleInter(hd, 'isle:balDown', '熱氣球', { act: () => board('down'), label: '搭熱氣球回月光谷' }, 'P');
    isleCol(DOCK[0], DOCK[1], BAL.rOut, DOCK[2] - .4, DOCK[2] + 1.3);
    // 碼頭棧橋：世界模組（A1）沒登記的話自己補一條（雲港北緣 → 吊籃前 0.4 m；面 y 120.4、寬 3 m）
    const [pa, pb] = ST.pier, py = ISLE_MAP.isles.P.y;
    if (isleG((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, py + .5) == null) {
      isleStrip('P', pa[0], pa[1] + .8, pb[0], pb[1], 1.5, () => py, 'wood', () => py - .35);
      const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1] + .8), a = Math.atan2(pb[0] - pa[0], pb[1] - pa[1]), parts = [];
      for (let i = 0; i < 9; i++) { const t = (i + .5) / 9; parts.push([new THREE.BoxGeometry(3.0, .3, L / 9 - .06), i % 2 ? '#a07850' : '#8b6544', m4(pa[0] + (pb[0] - pa[0]) * t, py - .15, pa[1] + .8 + (pb[1] - pa[1] - .8) * t, 0, a, 0)]); }
      for (const s of [-1, 1]) parts.push([new THREE.BoxGeometry(.1, .9, L), '#6b4d33', m4((pa[0] + pb[0]) / 2 + s * 1.45, py + .45, (pa[1] + .8 + pb[1]) / 2, 0, a, 0)]);
      const pier = new THREE.Mesh(mergeParts(parts), flat); pier.name = 'islePier'; isleObj(pier, { layer: 'sky', shadow: true, isle: 'P' }); B.pier = pier;
      for (const s of [-1, 1]) for (let i = 0; i <= 3; i++) { const t = i / 3; isleCol(pa[0] + (pb[0] - pa[0]) * t + s * 1.5, pa[1] + .8 + (pb[1] - pa[1] - .8) * t, .12, py - .3, py + 1.2); }
    }
    TV.a = V(); TV.b = V(); TV.q = new THREE.Quaternion(); TV.e = new THREE.Euler(0, 0, 0, 'YXZ');
    Object.assign(TV, { c: V(), o: V(), w: V(), s: V(), d: V(), R: V(), U: V(), F: V(), mx: V(), my: V(), mz: V(), rd: V(), rx: V(), rz: V(), ra: V(), rb: V(), rc: V(),
      up: new THREE.Vector3(0, 1, 0), one: new THREE.Vector3(1, 1, 1), qh: new THREE.Quaternion(), m: new THREE.Matrix4(), m2: new THREE.Matrix4(), rm: new THREE.Matrix4(), rm2: new THREE.Matrix4() });
    // 第一人稱的兩隻手（翻籃時才畫，1 次繪製；和吊籃同一種材質設定＝同一個著色器程式，第一次出現不會卡）：世界座標，每格整組重擺，所以不做視錐剔除
    B.hands = rig(handParts());
    const hm = B.handsM = new THREE.Mesh(B.hands.geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .8, metalness: 0, side: THREE.DoubleSide }));
    hm.name = 'isleHands'; hm.frustumCulled = false; hm.visible = false; hm.layers.mask = 1 | 16 | 32 | 64; W.scene.add(hm);
    // 站台的繫繩（地面第 0 層，1 次繪製；只有鬆開／繫回去的那一下才重擺頂點）
    B.teth = rig(tethParts()); B.tethM = new THREE.Mesh(B.teth.geo, flat); B.tethM.name = 'isleTether'; gObj(B.tethM, false); tethSet(0);
    RMC = RM(); B.built = true; park();
  }

  /* ---------- 停著的熱氣球：放在玩家那一層 ---------- */
  function park() {
    if (!B.built) return; const bal = B.bal;
    if (ISLE.on) { bal.visible = true; bal.position.set(DOCK[0], DOCK[2], DOCK[1]); }
    else { bal.visible = (open() && !!(rideSave().fx & 1)) || !!OP; bal.position.set(CX, stnFloor(), CZ); } // 解鎖了但還沒演開張：熱氣球還收在帆布底下（不露出來）
    bal.rotation.set(0, 0, 0); bal.updateMatrixWorld(true);
  }

  /* ---------- 開張（地面、看見才演） ---------- */
  // 球皮的鼓起程度 s（0＝縮在帆布底下：半徑 ×0.22、高 ×0.08，整團在 1.6 m 高的帆布圓頂裡；1＝鼓好；ease-out-back 會稍微超過 1）
  const ENV0 = [.22, .08], BASK0 = .55; // 吊籃在帆布底下：吊繩鬆著、燃燒器低到 1.4 m（不從帆布頂端戳出來）
  function envPuff(s) { const h = ENV0[0] + (1 - ENV0[0]) * s; B.env.scale.set(h, Math.max(ENV0[1], ENV0[1] + (1 - ENV0[1]) * s), h); }
  function openStep(dt, t) {
    const sk = S.sky; if (!sk) return;
    const rd = rideSave(), cp = W.cam.position, dx = CX - cp.x, dz = CZ - cp.z, d = Math.hypot(dx, dz);
    if (!OP && open() && !(rd.fx & 1) && !ISLE.on && !RIDE.on && !TITLE.on && !INTRO.on && !GUI.kind && d < OPEN.near) {
      const f = TV.a.set(0, 0, -1).applyQuaternion(W.cam.quaternion), dy = GY + 2 - cp.y, L = Math.hypot(dx, dy, dz) || 1;
      if (d < OPEN.close || (f.x * dx + f.y * dy + f.z * dz) / L > OPEN.cos) { OP = { t: 0, f: 0 }; rd.fx |= 1; save(); try { introWind(); } catch (e) { } }
    }
    const rm = RMC;
    if (OP) {
      OP.t += dt; const k = OP.t;
      if (rm) { // 減少動態：帆布 0.4 s 淡掉、球皮 1 s 鼓好、不眨眼
        B.tarpMat.opacity = 1 - Math.min(1, k / .4); B.tarp.visible = k < .4; envPuff(sm(0, 1, k)); B.bask.scale.y = 1;
        if (k > 1.4) OP = null;
      } else {
        const tk = Math.max(0, k - .4); // 帆布：往上 3 m/s、往東南 2 m/s、每秒轉 90°，3 s 淡掉
        B.tarp.position.set(CX + tk * 1.41, GY + tk * 3 + Math.sin(tk * 9) * .1 * (1 - sm(0, 1, tk)), CZ + tk * 1.41); B.tarp.rotation.set(Math.sin(tk * 7) * .25, tk * Math.PI / 2, Math.cos(tk * 6) * .2);
        B.tarpMat.opacity = 1 - sm(1.2, 3.0, k); B.tarp.visible = k < 3.0;
        const u = Math.min(1, Math.max(0, (k - 1.6) / 5)), back = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); // 擠壓曲線（ease-out-back）
        envPuff(k < 1.6 ? 0 : back); B.bask.scale.y = BASK0 + (1 - BASK0) * sm(1.6, 3.2, k); // 球皮從帆布底下鼓起來；吊繩跟著拉直、燃燒器升到頭頂
        for (const ft of FIRE_OP) if (OP.f < ft && k >= ft) { OP.f = ft; fire(1.1); }
        if (k > OPEN.T) { OP = null; B.env.scale.set(1, 1, 1); }
      }
      if (!OP) { B.env.scale.set(1, 1, 1); B.bask.scale.y = 1; B.tarp.visible = false; B.tarp.position.set(CX, GY, CZ); B.tarp.rotation.set(0, 0, 0); B.tarpMat.opacity = 1; }
    } else B.tarp.visible = !ISLE.on && (!open() || !(rd.fx & 1)); // 帆布：還沒解鎖、或解鎖了但開張還沒演（等玩家看到才掀開）
    if (!OP) { if (!ISLE.on && open() && !(rd.fx & 1)) { envPuff(0); B.bask.scale.y = BASK0; } else { B.env.scale.set(1, 1, 1); B.bask.scale.y = 1; } } // 還沒演：球皮縮在帆布底下
    // 光柱：開張之後、第一次上空島之前；走近 12 m 淡掉
    const po = open() && !ISLE.on && !(rd.n >= 1) && !(sk.st >= 1) && !RIDE.on ? PILLAR.o * sm(PILLAR.fade[0], PILLAR.fade[1], d) : 0;
    const u = B.pillar.material.uniforms.o; u.value += (po - u.value) * Math.min(1, dt * 2); B.pillar.visible = u.value > .004;
  }

  /* ---------- 燃燒器 ---------- */
  function fire(sec) {
    FIRE = Math.max(FIRE, sec);
    try { if (S.sound) { const ac = audio(), t = ac.currentTime; noise(ac, t, sec + .1, 300, .7, .06, 'lowpass', .6); } } catch (e) { }
  }
  function fireStep(dt, t) {
    if (!(dt >= 0)) dt = 0; if (!(FIRE >= 0)) FIRE = 0; if (!isFinite(B.envMat.emissiveIntensity)) B.envMat.emissiveIntensity = 0; // 保險：NaN 會讓整片球皮變黑
    if (FIRE > 0) FIRE = Math.max(0, FIRE - dt);
    const on = FIRE > 0; B.flame.visible = on;
    if (on) { const f = .8 + .35 * Math.sin(t * 40) + .15 * Math.sin(t * 23); B.flame.scale.set(1, f, 1); }
    const night = typeof DN === 'object' ? (+DN.night || 0) : 0, want = on ? .1 + .3 * night : 0; B.envMat.emissiveIntensity += (want - B.envMat.emissiveIntensity) * Math.min(1, dt * 6);
  }

  /* ---------- 每格（regionStep 裡）：解鎖、開張、待機擺動 ---------- */
  function step(dt, t) {
    if (!B.built || !W.ready || !P || !S.sky) return;
    if ((SEC += dt) >= 1) { SEC = 0; RMC = RM(); if (!S.sky.ul && gateOk() && unlockOk()) { S.sky.ul = 1; save(); objSig = ''; } }
    if (!RR) openStep(dt, t);
    fireStep(dt, t);
    if (!RR) { // 停著：球皮上下浮 ±0.15 m（4 s）、吊籃左右擺 ±1.5°（5 s）；減少動態時不擺
      park(); const rm = RMC, a = sm(0, 1, IDA); IDA = Math.min(1, IDA + dt);
      if (!OP) { B.env.position.y = rm ? 0 : Math.sin(t * Math.PI / 2) * .15 * a; B.bask.rotation.z = rm ? 0 : Math.sin(t * Math.PI * .4) * 1.5 * D2R * a; }
    }
    // 繫繩：熱氣球在站台（地面）看得到時才畫；開張演出中（吊籃還縮著）先不畫
    const tv = B.tethM.visible = !ISLE.on && B.bal.visible && !OP;
    if (!RR && TT.k > 0) { // 下降落地後繩子躺在木台上：玩家走遠、轉頭沒在看（或人不在地面）時默默繫回去
      const cp = W.cam.position, dx = CX - cp.x, dz = CZ - cp.z, d = Math.hypot(dx, dz) || 1, f = TV.a.set(0, 0, -1).applyQuaternion(W.cam.quaternion);
      if (!tv || d > 22 || (f.x * dx + f.z * dz) / d < .4) tethSet(0);
    }
  }

  /* ---------- 搭乘 ---------- */
  function actUp() {
    if (!open()) { toast('帆布綁得緊緊的。穿上保暖衣、去過雪原之後再來看看。'); return; }
    if (OP) return; // 開張演出中：等球皮鼓好（最多 7.4 s）
    board('up');
  }
  function canBoard() { return B.built && !RIDE.on && W.ready && P && !TITLE.on && !INTRO.on && !RR; }
  function board(sub) {
    if (!canBoard()) return false;
    if (sub == null) sub = ISLE.on ? 'down' : 'up';
    if (sub === 'up' && (!open() || ISLE.on || OP)) return false; // 開張演出中（球皮還在鼓）先不上車
    RMC = RM();
    if (sub === 'down' && !ISLE.on) return false;
    if (typeof TK === 'object' && TK.on && typeof tkEnd === 'function') tkEnd('ride', true);
    const R = RIDE, rd = rideSave(), first = sub === 'up' && !(rd.n >= 1) && !(S.sky.st >= 1), cam = W.cam, up = sub === 'up';
    const safe = up ? { x: ST.safeG[0], z: ST.safeG[1], y: ST.safeG[2], yaw: P.yaw } : { x: ST.safeS[0], z: ST.safeS[1], y: ST.safeS[2], yaw: P.yaw };
    Object.assign(R, { on: true, dir: 'isle', ph: 'bal', sub, t: 0, t0: performance.now(), ei: 0, cab: null, legs: null, li: 0, rate: 1, held: false, k: 0, u: -99, f0: null, frozen: !!S.frozen, tq: [], said: {}, out: false, snap: 0, shut: false, inside: false, ffT: 0, wt: 0, pend: null, safe, log: null, fly: null, evs: [] });
    if (P) P.bow = false;
    rideBegin();
    // 從哪一邊翻進去：站台＝玩家站的那一邊；碼頭＝棧橋那一邊（a：從籃心往籃外的水平單位向量）
    const floor = up ? stnFloor() : DOCK[2], C = up ? [CX, CZ] : [DOCK[0], DOCK[1]];
    let ax = up ? cam.position.x - CX : ST.pier[1][0] - C[0], az = up ? cam.position.z - CZ : ST.pier[1][1] - C[1], L = Math.hypot(ax, az);
    if (L < .05) { ax = 0; az = 1; L = 1; } ax /= L; az /= L;
    [ax, az] = gapDir(ax, az, up);
    const rA = up ? BD.rA : Math.max(BD.rA, Math.hypot(ST.pier[1][0] - C[0], ST.pier[1][1] - C[1]) + .05);
    const Ys = up ? GY + PAD.h : pierY(C[0] + ax * rA, C[1] + az * rA), A = new THREE.Vector3(C[0] + ax * rA, Ys + BAL.eye, C[1] + az * rA), from = cam.position.clone(), d = from.distanceTo(A);
    const b = { C, ax, az, rA, Ys, Yb: floor, from, to: A, y0: P.yaw, p0: P.pitch, yF: Math.atan2(ax, az), p1: VK_P0, st: 0, n: 1, arc: 0 };
    // 遠處（別的島、比棧橋高很多的地方）「回到中央平地」：直線飛過去會穿過起點那座島的岩體 → 改用雲殼包住、把人放到籃邊（cloudHop）
    const far = d > BD.hop || Math.abs(from.y - A.y) > BD.hopY;
    if (RMC) { b.s = far ? 'cloud' : 'rm'; b.rm = true; b.to = new THREE.Vector3(C[0] + ax * .15, floor + BAL.eye, C[1] + az * .15); b.T = BD.rm; b.p1 = -.12; }
    else if (far) b.s = 'cloud';
    else if (d > BD.fly) { b.s = 'fly'; b.T = Math.min(3, .7 + d * .12); b.arc = Math.min(5, d * .1); }
    else { b.s = 'walk'; b.T = Math.max(BD.tMin, Math.min(BD.tMax, d / BD.v)); b.n = Math.max(1, Math.round(d / .7)); }
    RR = { sub, ph: 'board', bd: b, t: 0, tau: 0, T: up ? UP.T : DNV.T, first, rate: 1, want: false, swapped: false, gate: 0, skip: null, cover: 0, lean: 0,
      ly: P.yaw, lp: P.pitch, userT: -1e9, off: null, vt: null, sw: { a: 0, v: 0, ax, az, hov: up ? 0 : 1, on: 0 } };
    ffShow(!first); // 第一次不能加速：右下角的快轉圓鈕先收起來（不然按了 20 秒沒反應，像壞掉）
    // 待機擺動不直接歸零（玩家正對著吊籃，會看到一跳）：記下這一格的偏移，上車後 0.7 s 內 smoothstep 收回 0（rideStep 開頭）
    RR.id0 = [B.env.position.y, B.bask.rotation.z];
    B.env.scale.set(1, 1, 1); B.bask.rotation.x = B.bask.rotation.y = 0; B.bask.scale.y = 1; if (up) rd.fx |= 1; OP = null; B.tarp.visible = false; B.tarpMat.opacity = 1; B.bal.visible = true;
    if (up) tethSet(0); else tethSet(1); // 地面的繫繩：上升前繫著；熱氣球在空島時躺在木台上（地面這時看不到）
    save(); objSig = '';
    return true;
  }
  // 吊籃底在 τ 秒的位置（世界）：看得見的時候都是直上直下（籃子裡往下看，工坊和站台一直在正下方、越來越小）；
  // 站台→碼頭的 4.7 m 水平差只在雲殼全白時挪（DRIFT），地面那一段只有極小的東西向微晃
  const wobAt = (h, tau) => BD.wob * sm(DRIFT.w0, DRIFT.w1, h) * (1 - sm(DRIFT.w2, DRIFT.w3, h)) * Math.sin(tau * .7);
  function balAt(sub, tau, out) {
    if (sub === 'up') {
      const yb = stnFloor(), y = yb + (UP.top - yb) * upK(Math.min(tau, UP.tTop)) - (UP.top - DOCK[2]) * sm(UP.dr0, UP.T, tau), k = sm(DRIFT.a, DRIFT.b, y - yb);
      return out.set(CX + (DOCK[0] - CX) * k + wobAt(y - yb, tau), y, CZ + (DOCK[1] - CZ) * k);
    }
    const yt = DOCK[2] + DNV.rise, yg = stnFloor();
    const y = tau < DNV.sh ? DOCK[2] + DNV.rise * sm(0, DNV.sh, tau) : yt - (yt - yg) * sm(0, 1, (tau - DNV.sh) / DNV.fall), k = 1 - sm(DRIFT.a, DRIFT.b, y - yg);
    return out.set(DOCK[0] + (CX - DOCK[0]) * k - wobAt(y - yg, tau), y, DOCK[1] + (CZ - DOCK[1]) * k);
  }
  function pierY(x, z) { const py = ISLE_MAP.isles.P.y; let g = null; try { g = isleG(x, z, py + .6); } catch (e) { } return g != null && Math.abs(g - py) < 1 ? g : py; } // 棧橋面（世界模組的棧橋、或這裡補的那條）

  /* ---------- 翻進／翻出吊籃 ---------- */
  // 翻籃的方向對準兩條吊繩的正中間（吊繩在 (i＋0.5)/8 圈：相鄰兩條在籃緣上隔 0.96 m），鏡頭不會一頭撞上吊繩；站台的正東、正西是繫繩，再往旁邊挪一格
  function gapDir(ax, az, avoidEW) {
    const a = Math.atan2(az, ax), st = Math.PI / 4; let k = Math.round(a / st);
    if (avoidEW && ((k % 4) + 4) % 4 === 0) k += a > k * st ? 1 : -1;
    return [Math.cos(k * st), Math.sin(k * st)];
  }
  const VK_P0 = -.38; // 走到籃邊時低頭看籃緣
  // 關鍵格之間：三次曲線（Catmull-Rom 斜率；極值那一格斜率 0，落進籃子那一下有「到底」的感覺、不會過衝）
  // 第 j 格的斜率（頭尾、極值那一格是 0）；寫成一般函式，herm 每格叫好幾次也不新建閉包
  function hTan(T, Vv, n, j) { return (j <= 0 || j >= n || (Vv[j] - Vv[j - 1]) * (Vv[j + 1] - Vv[j]) <= 0) ? 0 : (Vv[j + 1] - Vv[j - 1]) / (T[j + 1] - T[j - 1]); }
  function herm(T, Vv, t) {
    const n = T.length - 1; if (t <= T[0]) return Vv[0]; if (t >= T[n]) return Vv[n];
    let i = 0; while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * Vv[i] + (u3 - 2 * u2 + u) * h * hTan(T, Vv, n, i) + (3 * u2 - 2 * u3) * Vv[i + 1] + (u3 - u2) * h * hTan(T, Vv, n, i + 1);
  }
  // r＝鏡頭離籃心的水平距離、y＝眼睛高度（Ys＝籃外地面、Yb＝籃底）、p＝俯仰。籃緣頂在 Yb＋1.19：跨過去那一段眼睛至少高出籃緣 0.6 m
  function vaultKeys(inn, rA, Ys, Yb) {
    return inn ? { r: [rA, rA - .12, 1.42, .95, .3, .26, .25], y: [Ys + 1.62, Ys + 1.53, Ys + 2.05, Yb + 1.9, Yb + 1.4, Yb + 1.67, Yb + 1.62], p: [VK_P0, -.46, -1.0, -.7, -.32, -.2, -.14] }
      : { r: [.5, .62, 1.02, 1.45, rA - .05, rA, rA], y: [Yb + 1.62, Yb + 1.53, Yb + 2.02, Ys + 2.0, Ys + 1.4, Ys + 1.66, Ys + 1.62], p: [-.42, -.5, -.95, -.7, -.3, -.18, -.12] };
  }
  // 開始翻：記下面向、右手方向、兩手扶在籃緣上的位置與朝向（手指扣過籃緣：翻進去時往籃內、翻出來時往籃外）
  function vaultBegin(c, inn) {
    const g = RR.vg || (RR.vg = [{ p: V(), q: new THREE.Quaternion() }, { p: V(), q: new THREE.Quaternion() }]);
    const v = RR.vt = { inn, C: c.C, ax: c.ax, az: c.az, K: vaultKeys(inn, c.rA, c.Ys, c.Yb), yaw: inn ? Math.atan2(c.ax, c.az) : Math.atan2(-c.ax, -c.az), fx: 0, g };
    const fx = inn ? -c.ax : c.ax, fz = inn ? -c.az : c.az; v.rx = -fz; v.rz = fx;
    const rr = BAL.rOut - .02, s = BD.grip, al = Math.sqrt(rr * rr - s * s), y = c.Yb + BAL.rim + .085, rt = c.Yb + 1.19;
    // 腳（鞋底）：先抬到籃緣上方（鞋尖還沒碰到籃緣）、越過籃緣時鞋底高出籃緣頂 0.08～0.15 m；越過去那兩格腳在身體前面 0.28～0.4 m
    v.L = inn ? { r: [c.rA - .15, 1.55, 1.12, .82, .62, .55], y: [c.Ys + .07, rt + .08, rt + .15, c.Yb + .8, c.Yb + .3, c.Yb + .07] }
      : { r: [.6, 1.0, 1.42, 1.72, 1.85, Math.max(1.86, c.rA + .1)], y: [c.Yb + .07, rt + .08, rt + .15, c.Ys + .8, c.Ys + .3, c.Ys + .07] };
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, px = c.C[0] + c.ax * al + v.rx * s * sd, pz = c.C[1] + c.az * al + v.rz * s * sd; g[i].p.set(px, y, pz);
      let zx = (px - c.C[0]) / rr, zz = (pz - c.C[1]) / rr; if (!inn) { zx = -zx; zz = -zz; }
      TV.mz.set(zx, 0, zz); TV.my.set(0, 1, 0); TV.mx.set(zz, 0, -zx); g[i].q.setFromRotationMatrix(TV.m.makeBasis(TV.mx, TV.my, TV.mz));
    }
  }
  function vaultPose(v, t) {
    const K = v.K, r = herm(VT, K.r, t), sd = herm(VT, V_SD, t);
    W.cam.position.set(v.C[0] + v.ax * r + v.rx * sd, herm(VT, K.y, t), v.C[1] + v.az * r + v.rz * sd);
    P.yaw = v.yaw; P.pitch = herm(VT, K.p, t); return herm(VT, V_RO, t);
  }
  // 翻籃的聲音與吊籃的晃動：扶上籃緣（木頭咚咚兩下）→ 跨腳（布料沙沙、籃子嘎吱，撐著的那一側往下壓）→ 落地（悶響）
  function vaultFx(v, t) {
    if (!(v.fx & 1) && t >= .24) { v.fx |= 1; snd('grip'); }
    if (!(v.fx & 2) && t >= .42) { v.fx |= 2; snd('cloth'); snd('creak', .7); swayKick(v.inn ? .012 : .016); }
    if (!(v.fx & 4) && t >= (v.inn ? 1.03 : .95)) { v.fx |= 4; if (v.inn) { snd('land'); snd('cloth', .5); swayKick(RR.sw.hov ? .045 : .026); } else swayKick(-.02); }
    if (!v.inn && !(v.fx & 8) && t >= 1.03) { v.fx |= 8; snd('land', .7); stepSnd(W.cam.position.x, W.cam.position.z, 1.1); }
  }
  const handK = t => t < HT.r1 ? sm(HT.r0, HT.r1, t) : t < HT.h1 ? 1 : 1 - sm(HT.h1, HT.x1, t);
  const legK = t => sm(.36, .48, t) * (1 - sm(1.0, 1.14, t));
  // 兩隻手：k＝0 收在畫面下方外面（藏起來）、1＝扶在籃緣上；前臂從手腕伸向肩膀（袖子長度每格縮放）。右腿：lk＞0 時照 LT 跨過籃緣（往下看才看得到）
  function handsPose(k, lk, t) {
    const M = B.handsM; if (!M) return; if (!(k > .001 || lk > .001) || !RR || !RR.vt) { M.visible = false; return; }
    const cam = W.cam, q = cam.quaternion, H = B.hands, g = RR.vt.g; M.visible = true;
    TV.R.set(1, 0, 0).applyQuaternion(q); TV.U.set(0, 1, 0).applyQuaternion(q); TV.F.set(0, 0, -1).applyQuaternion(q);
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, h = i * 3;
      TV.o.copy(cam.position).addScaledVector(TV.R, .24 * sd).addScaledVector(TV.U, -.5).addScaledVector(TV.F, .18).lerp(g[i].p, k);
      TV.qh.copy(q).slerp(g[i].q, k); TV.m.compose(TV.o, TV.qh, TV.one); rigSet(H, h, TV.m);
      TV.w.set(0, .028, .1).applyMatrix4(TV.m);                                                               // 手腕
      TV.s.copy(cam.position).addScaledVector(TV.R, .2 * sd).addScaledVector(TV.U, -.4).addScaledVector(TV.F, -.1); // 肩膀（放低、往後一點：籃緣高的時候前臂不會整條橫在眼前）
      const d = TV.d.subVectors(TV.s, TV.w), L = d.length() || 1; d.multiplyScalar(1 / L);
      TV.mx.crossVectors(d, TV.up); if (TV.mx.lengthSq() < 1e-6) TV.mx.set(1, 0, 0); TV.mx.normalize(); TV.mz.crossVectors(TV.mx, d);
      TV.m.makeBasis(TV.mx, d, TV.mz).setPosition(TV.w); rigSet(H, h + 1, TV.m);
      TV.m2.makeScale(1, Math.max(.05, Math.min(.36, L - .12)), 1).setPosition(0, .055, 0); TV.m.multiply(TV.m2); rigSet(H, h + 2, TV.m);
    }
    { const v = RR.vt, r = herm(LT, v.L.r, t), bx = v.inn ? v.ax : -v.ax, bz = v.inn ? v.az : -v.az; // 鞋子：鞋尖朝翻過去的方向；褲管從腳踝伸向髖部（眼睛下 0.8 m、偏右 0.12 m）
      TV.o.set(v.C[0] + v.ax * r + v.rx * LEG.side, herm(LT, v.L.y, t), v.C[1] + v.az * r + v.rz * LEG.side);
      TV.w.copy(cam.position).addScaledVector(TV.U, -1.1).addScaledVector(TV.R, .15).addScaledVector(TV.F, .1); TV.o.lerp(TV.w, 1 - lk);
      TV.mz.set(bx, 0, bz); TV.mx.set(bz, 0, -bx); TV.m.makeBasis(TV.mx, TV.up, TV.mz).setPosition(TV.o); rigSet(H, 7, TV.m);
      TV.w.set(TV.o.x, TV.o.y + .07, TV.o.z); TV.s.set(cam.position.x + v.rx * .12, cam.position.y - .8, cam.position.z + v.rz * .12); rigRod(H, 6, TV.w, TV.d.lerpVectors(TV.w, TV.s, Math.min(1, .55 / (TV.w.distanceTo(TV.s) || 1)))); }
    H.pos.needsUpdate = true;
  }
  // 吊籃晃動（阻尼彈簧，繞「垂直於翻籃方向」的水平軸）；回傳懸空時整顆往下沉多少（m）
  function swayKick(a) { if (RR && RR.sw && !RMC) RR.sw.v += a * SW.w; }
  function swayStep(dt) {
    const s = RR && RR.sw; if (!s) return 0;
    if (Math.abs(s.a) < 2e-5 && Math.abs(s.v) < 2e-5) { if (s.on) { s.on = 0; s.a = s.v = 0; B.bask.quaternion.identity(); } return 0; }
    s.on = 1; s.v += (-SW.w * SW.w * s.a - 2 * SW.z * SW.w * s.v) * dt; s.a += s.v * dt;
    TV.mx.set(s.az, 0, -s.ax); B.bask.quaternion.setFromAxisAngle(TV.mx, s.a);
    return s.hov ? -Math.abs(s.a) * 1.2 : 0;
  }
  const swayRoll = () => { const s = RR && RR.sw; return s && s.on ? s.a * .5 * (s.ax * Math.cos(P.yaw) - s.az * Math.sin(P.yaw)) : 0; }; // 人在籃子裡跟著晃（只取翻滾那一份）
  // 音效（沒有素材檔：game.js 的 noise／tone／sweep 合成）
  function snd(kind, v = 1) {
    try {
      if (!S.sound) return; const ac = audio(), t = ac.currentTime, r = (a, b) => a + Math.random() * (b - a);
      if (kind === 'grip') { for (const dt of [0, .045]) { noise(ac, t + dt, .045, r(600, 820), 2.2, .055 * v, 'bandpass'); tone(r(150, 180), t + dt, .08, .03 * v, 'triangle'); } } // 兩手拍上木頭籃緣
      else if (kind === 'cloth') { for (let i = 0; i < 4; i++) noise(ac, t + i * .055 + r(0, .02), r(.07, .12), r(1600, 3200), .9, .032 * v, 'bandpass', r(.7, 1)); } // 衣服、褲管擦過籃緣
      else if (kind === 'creak') { sweep(r(220, 250), r(150, 170), t, .24, .016 * v, 'sawtooth'); for (let i = 0; i < 3; i++) noise(ac, t + i * .05, .03, r(900, 1300), 5, .028 * v, 'bandpass'); } // 藤籃嘎吱
      else if (kind === 'land') { noise(ac, t, .18, 170, .8, .13 * v, 'lowpass'); tone(r(105, 125), t, .14, .04 * v, 'triangle'); snd('creak', .9 * v); } // 落在籃底（木板）
      else if (kind === 'rope') { noise(ac, t, .16, 2600, 1.4, .035 * v, 'bandpass', 1.3); noise(ac, t + .02, .1, 500, 1, .03 * v, 'lowpass'); } // 繫繩的結拉開、繩子甩出去
      else if (kind === 'thud') noise(ac, t, .08, 260, 1, .04 * v, 'lowpass'); // 繩子落在木台上
    } catch (e) { }
  }
  function stepSnd(x, z, v = .8) {
    try {
      if (typeof sfx !== 'object' || !sfx.step) return;
      const pa = ST.pier[0], pb = ST.pier[1], wood = Math.hypot(x - CX, z - CZ) < PAD.r || (ISLE.on && z > pb[1] - .3 && z < pa[1] + .8 && Math.abs(x - (pa[0] + pb[0]) / 2) < 1.8);
      sfx.step(wood ? 'wood' : 'grass', v);
    } catch (e) { }
  }
  // 翻進來站穩了：開始搭乘（先花 0.7～1.6 s 從落腳處挪到籃心、轉向前方，之後交給導覽）
  function goBegin(now) {
    const cam = W.cam; RR.ph = 'go'; RR.t = 0; RR.st = 0; RR.vt = null;
    balAt(RR.sub, RR.tau, TV.b); RR.v0 = cam.position.clone().sub(TV.b); RR.sy0 = P.yaw; RR.sp0 = P.pitch;
    const g = guide(RR.sub, 0), d = Math.abs(Math.atan2(Math.sin(g[0] - P.yaw), Math.cos(g[0] - P.yaw)));
    RR.stT = .7 + d / Math.PI * .9; RR.userT = -1e9;
    if (RMC) RR.skip = { ph: 'in', k: 0, n: 0, w: 0 };
  }
  // 到了：轉身面向出口（上升＝棧橋、下降＝站台南側）→ 翻出吊籃 → 走到安全落點
  function offBegin() {
    const up = RR.sub === 'up', s = up ? ST.safeS : ST.safeG, C = up ? [DOCK[0], DOCK[1]] : [CX, CZ], cam = W.cam;
    let ax = up ? ST.pier[1][0] - C[0] : s[0] - C[0], az = up ? ST.pier[1][1] - C[1] : s[1] - C[1]; const L = Math.hypot(ax, az) || 1; [ax, az] = gapDir(ax / L, az / L, !up);
    const rA = up ? Math.max(BD.rA, L + .05) : BD.rA, Yb = balAt(RR.sub, RR.T, TV.b).y, Ys = up ? pierY(C[0] + ax * rA, C[1] + az * rA) : GY + PAD.h;
    const yawE = up ? Math.atan2(-(14 - s[0]), -(42 - s[1])) : Math.atan2(-(s[0] - CX), -(s[1] - CZ));
    const o = { C, ax, az, rA, Ys, Yb, yawE, safe: new THREE.Vector3(s[0], s[2] + BAL.eye, s[1]), from: cam.position.clone(), y0: P.yaw, p0: P.pitch, st: 0, n: 1 };
    if (RMC) { o.s = 'rm'; o.to = o.safe; o.T = .9; o.y1 = yawE; o.p1 = -.05; }
    else { o.s = 'turn'; o.to = new THREE.Vector3(C[0] + ax * .5, Yb + BAL.eye, C[1] + az * .5); o.y1 = Math.atan2(-ax, -az); o.p1 = -.42; o.T = .45 + Math.abs(Math.atan2(Math.sin(o.y1 - P.yaw), Math.cos(o.y1 - P.yaw))) / Math.PI * .55; }
    RR.sw.ax = ax; RR.sw.az = az; RR.sw.hov = up ? 1 : 0;
    RR.off = o; RR.ph = 'off'; RR.t = 0;
  }
  function guide(sub, tau) {
    const G0 = sub === 'up' ? GUIDE_UP : GUIDE_DN; let i = 0; while (i < G0.length - 2 && tau > G0[i + 1][0]) i++;
    const a = G0[i], b = G0[i + 1], k = sm(a[0], b[0], tau); GD[0] = yawOf(a[1] + (b[1] - a[1]) * k); GD[1] = (a[2] + (b[2] - a[2]) * k) * D2R; return GD;
  }
  function cloudO(ey) { const C = CLOUD; return ey < C.a || ey > C.d ? 0 : ey < C.b ? sm(C.a, C.b, ey) : ey <= C.c ? 1 : 1 - sm(C.c, C.d, ey); }
  function heldNow(R) {
    const now = performance.now(); let held = false; for (const t0 of R.hk.values()) if (now - t0 >= 250) { held = true; break; }
    if ((IN.hold && IN.hT > R.t0 && now - IN.hT >= 250) || (R.ffT && now - R.ffT >= 250) || (IN.look && IN.look.moved < 12 && IN.look.t > R.t0 && now - IN.look.t >= 250)) held = true;
    if (GUI.kind || (typeof mOpen !== 'undefined' && mOpen)) held = false; return held;
  }
  // 「點一下」：鍵盤（E／空白／F／Enter）、鎖定的滑鼠左右鍵、觸控畫面、沒鎖的滑鼠、#rideFF 圓鈕；按下到放開 < 250 ms 才算（按住是加速）
  function tapNow(R, now) {
    const T = RR.tap || (RR.tap = { k: new Map(), hold: false, look: null, drag: null, dT: 0, ff: 0 }); let tap = false;
    for (const [k, t0] of T.k) if (!R.hk.has(k)) { if (now - t0 < SKIP.tap) tap = true; T.k.delete(k); } // 放開了：按下到放開夠短就是「點一下」
    for (const [k, t0] of R.hk) if (!T.k.has(k)) T.k.set(k, t0);
    if (T.hold && !IN.hold && IN.hT > R.t0 && now - IN.hT < SKIP.tap) tap = true; T.hold = !!IN.hold;
    const L = IN.look; if (T.look && T.look !== L && T.look.moved < 12 && T.look.t > R.t0 && now - T.look.t < 350) tap = true; T.look = L;
    const D = IN.drag; if (T.drag && T.drag !== D && T.drag.moved < 6 && now - T.dT < 350) tap = true; if (D && D !== T.drag) T.dT = now; T.drag = D;
    if (T.ff && !R.ffT && now - T.ff < SKIP.tap) tap = true; T.ff = R.ffT;
    if (GUI.kind || (typeof mOpen !== 'undefined' && mOpen)) tap = false;
    return tap;
  }
  function ffShow(on) { const ff = document.getElementById('rideFF'); if (ff) ff.style.display = on ? '' : 'none'; } // 觸控的快轉圓鈕（rideBegin 建的；顯示與否平常交給 CSS）
  // 右下角的小字提示（沿用計程車的 #rideHint；觸控時往上挪，讓出快轉圓鈕）
  function hint(on) {
    const h = document.getElementById('rideHint'); if (!h) return;
    if (on) { if (h._txt == null) h._txt = h.textContent; h.textContent = TOUCH ? '點一下畫面：跳過　按住：飛快一點' : '點一下 空白鍵：跳過　按住：飛快一點'; if (TOUCH) h.style.bottom = 'calc(max(16px, env(safe-area-inset-bottom)) + 88px)'; h.classList.add('on'); clearTimeout(h._t); h._t = setTimeout(() => hint(false), 4000); }
    else { clearTimeout(h._t); h.classList.remove('on'); setTimeout(() => { if (!h.classList.contains('on') && h._txt != null) { h.textContent = h._txt; h._txt = null; h.style.bottom = ''; } }, 700); }
  }
  // 換場完成（雲殼全白）：之後中斷、重新整理都落在目的地那一頭，所以「抵達」也在這裡就寫進存檔（st、at、seen、n），
  // 不然穿雲後、走下吊籃前中斷，人站在雲港上，卻還被當成沒上過島（目標列、第一次不能加速、裝備）
  function swapDone() {
    if (!RR) return; RR.swapped = true; const R = RIDE, s = RR.sub === 'up' ? ST.safeS : ST.safeG; R.safe = { x: s[0], z: s[1], y: s[2], yaw: P.yaw };
    countRide();
    if (RR.sub === 'up') { S.sky.at = 'P'; S.sky.seen |= 1; if (!((S.sky.st || 0) >= 1)) { const q = ISLE.mod.quest && ISLE.mod.quest.api; if (q && q.advance) q.advance(1, 'ride'); else { S.sky.st = Math.max(S.sky.st || 0, 1); try { isleRefresh(); } catch (e) { } } } objSig = ''; }
    save();
  }
  function countRide() { if (!RR || RR.counted) return; RR.counted = true; const rd = rideSave(); rd.n = Math.min(9999, (rd.n || 0) + 1); } // 一趟只算一次（換場時；萬一沒換場就到終點，finish 補算）
  function wantSwap() { if (RR.want) return; RR.want = true; isleWant(RR.sub === 'up' ? 'sky' : 'ground', 'ride', swapDone); try { introWhoosh(.8); introWind(); } catch (e) { } }

  // 走路（有起伏和腳步聲）／飛過去（遠處「回到中央平地」）／減少動態的平滑移動（雲殼淡淡蓋一下）：o＝{ s, from, to, T, n, st, arc, y0, y1, p0, p1 }；回傳 [是否走完, 雲殼]
  function moveStep(o, k) {
    const cam = W.cam; let cover = 0;
    if (o.s === 'rm') { const e = ease3(k); cam.position.lerpVectors(o.from, o.to, e); cam.position.y += Math.sin(Math.PI * e) * .4; cover = .5 * Math.sin(Math.PI * k); }
    else if (o.s === 'fly') { const e = ease3(k); cam.position.lerpVectors(o.from, o.to, e); cam.position.y += Math.sin(Math.PI * e) * o.arc; }
    else {
      const e = sm(0, 1, k), ph = e * o.n; cam.position.lerpVectors(o.from, o.to, e); cam.position.y -= Math.abs(Math.sin(Math.PI * ph)) * .03;
      const st = Math.floor(ph + .5); if (st > o.st) { o.st = st; stepSnd(cam.position.x, cam.position.z); }
    }
    P.yaw = lerpAng(o.y0, o.y1, sm(0, .75, k)); P.pitch = o.p0 + (o.p1 - o.p0) * sm(.1, 1, k);
    return cover;
  }
  // 遠處「回到中央平地」：雲殼 0.3 s 包住（人跟著往上浮一點）→ 雲殼真的畫成全白連續 2 格（最多等 2 s）才把人放到籃邊、面向吊籃
  // → 再停 2 格 → 0.35 s 散開、看見眼前的吊籃 → 翻進去。減少動態：全白時直接放進籃子裡，接著用上車後的雲殼淡跳（雲殼不先散開再包一次）
  // b.hp：0＝包住、1＝等全白、2＝放好了停 2 格、3＝散開、4＝好了（換成翻籃）
  function cloudHop(b, dt, now) {
    const cam = W.cam;
    if (b.hp == null) { b.hp = 0; b.hk = 0; b.hw = 0; b.hn = 0; try { introWhoosh(.5); } catch (e) { } }
    if (b.hp === 0) {
      b.hk = Math.min(1, b.hk + dt / BD.hopIn); cam.position.copy(b.from); cam.position.y += sm(0, 1, b.hk) * .3;
      if (b.hk >= 1) b.hp = 1; return b.hk;
    }
    if (b.hp === 1) {
      b.hw += dt; const h = ISLE.shell && ISLE.shell.hist, white = !h || (h[0] >= ISLE_SHELL.white && h[1] >= ISLE_SHELL.white);
      if (!white && b.hw < BD.hopMax) return 1;
      cam.position.copy(b.to); P.yaw = b.yF; P.pitch = b.p1;
      if (b.rm) { goBegin(now); RR.skip = { ph: 'white', k: 1, n: 0, w: 0 }; return 1; }
      b.hp = 2; b.hn = 0; return 1;
    }
    P.yaw = b.yF; P.pitch = b.p1;
    if (b.hp === 2) { if (++b.hn >= 2) { b.hp = 3; b.hk = 1; } return 1; }
    b.hk -= dt / BD.hopOut; if (b.hk <= 0) { b.hk = 0; b.hp = 4; }
    return b.hk;
  }
  function rideStep(dt) {
    const R = RIDE; if (!R.on) return; if (!RR) { abort(); return; }
    dt = Math.min(dt, .1); const cam = W.cam, now = performance.now();
    if (Math.abs(P.yaw - RR.ly) > 1e-5 || Math.abs(P.pitch - RR.lp) > 1e-5) RR.userT = now; // 玩家轉了頭
    const idle = now - RR.userT > LOOK.idle * 1000;
    let cover = 0, roll = 0, hk = 0, lk = 0;
    // 上車那一刻的待機擺動（球皮上下浮、吊籃左右擺）0.7 s 內收回 0：最早的晃動（扶籃緣後跨腳）在 0.77 s 之後才來
    if (RR.id0) { const fi = 1 - sm(0, .7, (now - R.t0) / 1000); B.env.position.y = RR.id0[0] * fi; if (!RR.sw.on) B.bask.rotation.z = RR.id0[1] * fi; if (fi <= 0) RR.id0 = null; }
    if (RR.ph === 'board') {
      // 上車：走到籃邊 → 翻進吊籃（這段鏡頭由這裡全權決定；玩家轉頭等站穩了才算）
      RR.t += dt; const b = RR.bd;
      balAt(RR.sub, 0, TV.b); B.bal.position.copy(TV.b); B.bal.position.y += swayStep(dt);
      if (b.s === 'cloud') {
        cover = cloudHop(b, dt, now);
        if (b.hp === 4) { b.s = 'vault'; RR.t = 0; vaultBegin(b, true); }
      } else if (b.s !== 'vault') {
        const k = Math.min(1, RR.t / b.T); b.y1 = b.yF; cover = moveStep(b, k);
        if (k >= 1) { if (b.s === 'rm') goBegin(now); else { b.s = 'vault'; RR.t = 0; vaultBegin(b, true); } }
      } else {
        const v = RR.vt; roll = vaultPose(v, RR.t); hk = handK(RR.t); lk = legK(RR.t); vaultFx(v, RR.t);
        if (RR.t >= VT[VT.length - 1]) goBegin(now);
      }
    } else if (RR.ph === 'go') {
      const held = !RR.first && heldNow(R); R.held = held; const tgt = held ? 2 : 1; RR.rate += (tgt - RR.rate) * (1 - Math.exp(-10 * dt));
      // 跳過（不是第一次、上車 3 s 後點一下）：和減少動態一樣用雲殼包住 → 跳到抵達前 1 s → 散開
      const tap = tapNow(R, now), el = (now - R.t0) / 1000;
      if (!RR.first && !RR.skip && RR.tau < RR.T - 1.5) {
        if (!RR.hinted && el >= SKIP.after && (rideSave().n || 0) < SKIP.hintN) { RR.hinted = 1; hint(true); }
        if (tap && el >= SKIP.after) { RR.skip = { ph: 'in', k: 0, n: 0, w: 0, tap: 1 }; hint(false); try { introWhoosh(.6); } catch (e) { } }
      }
      // 雲殼淡跳（減少動態、跳過）：包住 → 跳到抵達前 1 s → 散開
      const S0 = RR.skip; let frozen = false;
      if (S0) {
        frozen = S0.ph !== 'out';
        if (S0.ph === 'in') { S0.k = Math.min(1, S0.k + dt / .3); cover = Math.max(S0.k, cloudO(B.bal.position.y + BAL.eye)); if (S0.k >= 1) S0.ph = 'white'; }
        else if (S0.ph === 'white') {
          cover = 1; const need = RR.sub === 'up' ? !ISLE.on : ISLE.on;
          if (need) wantSwap(); else if (ISLE.shell.hist[0] >= ISLE_SHELL.white && ISLE.shell.hist[1] >= ISLE_SHELL.white) {
            if (!RR.swapped) swapDone(); S0.w += dt;
            if (isleJobs().n === 0 || S0.w > CLOUD.gateMax) { RR.tau = RR.T - 1; S0.ph = 'hold'; S0.n = 0; RR.st = RR.stT; } // 建島的工作在全白裡做完才散開（最多 6 s）
          }
        } else if (S0.ph === 'hold') { cover = 1; if (++S0.n >= 2) { S0.ph = 'out'; S0.k = 1; } }
        else { S0.k -= dt / .35; cover = Math.max(0, S0.k); if (S0.k <= 0) RR.skip = null; }
      }
      balAt(RR.sub, RR.tau, TV.b); const ey = TV.b.y + BAL.eye;
      // 穿雲：雲殼、換場、閘門
      if (!S0) {
        cover = Math.max(cover, cloudO(ey));
        if (RR.sub === 'up') {
          if (ey >= CLOUD.b && !RR.swapped) wantSwap();
          if (ey >= CLOUD.gate && ey <= CLOUD.c && (!RR.swapped || (isleJobs().n > 0 && RR.gate < CLOUD.gateMax))) { frozen = true; RR.gate += dt; if (FIRE <= 0 && RR.gate > .3) fire(1.0); }
        } else {
          if (ey <= CLOUD.c && !RR.swapped) wantSwap();
          if (ey <= CLOUD.gate && ey >= CLOUD.b && !RR.swapped) { frozen = true; RR.gate += dt; }
        }
      }
      if (!frozen) RR.tau = Math.min(RR.T, RR.tau + dt * RR.rate);
      balAt(RR.sub, RR.tau, TV.b); B.bal.position.copy(TV.b); B.bal.position.y += swayStep(dt);
      // 雲殼也照這一格真正的高度再算一次：一格跨很遠（低幀率＋2 倍速）時，水平挪動的那幾格一定是全白
      cover = Math.max(cover, cloudO(TV.b.y + BAL.eye));
      // 鏡頭：站在籃心，往下看時身體靠到籃緣；剛翻進來的那 0.7～1.6 s 從落腳處（跟著吊籃一起動）挪過來
      const lw = LEAN.max * sm(LEAN.p0, LEAN.p1, -P.pitch) + LEAN.over * sm(LEAN.p1, LEAN.p2, -P.pitch); RR.lean += (lw - RR.lean) * (1 - Math.exp(-LEAN.k * dt));
      let lx = -Math.sin(P.yaw) * RR.lean, lz = -Math.cos(P.yaw) * RR.lean;
      // 靠到籃緣時避開吊繩：8 條在 (i＋0.5)/8 圈、眼睛高度離籃心 ROPE.r；眼睛離最近那一條不到 ROPE.gap 就往外推到剛好 ROPE.gap
      // （往空隙那邊、往籃心挪一點；推法是連續的，轉頭經過吊繩時鏡頭順順地滑過去，不會跳）
      if (RR.lean > ROPE.r - ROPE.gap) {
        const st = Math.PI / 4, ra = (Math.round(Math.atan2(lz, lx) / st - .5) + .5) * st, rx = Math.cos(ra) * ROPE.r, rz = Math.sin(ra) * ROPE.r, dx = lx - rx, dz = lz - rz, dd = Math.hypot(dx, dz);
        if (dd < ROPE.gap && dd > 1e-5) { lx = rx + dx * ROPE.gap / dd; lz = rz + dz * ROPE.gap / dd; }
      }
      TV.c.set(TV.b.x + lx, TV.b.y + BAL.eye, TV.b.z + lz);
      const settling = RR.st < RR.stT;
      if (settling) { RR.st += dt; cam.position.copy(TV.b).add(RR.v0).lerp(TV.c, sm(0, RR.stT, RR.st)); } else cam.position.copy(TV.c);
      if (!ISLE.on && TV.b.y + BAL.eye >= BAND_Y) isleBand();
      // 上升：繫繩鬆開（0.25 s）→ 燃燒器噴火（0.5 s 起照時間表）；下降：離開碼頭時點一下火、落地前再點一下緩衝
      if (RR.sub === 'up') {
        if (!RR.rel && RR.tau >= .25) { RR.rel = 1; snd('rope'); }
        if (RR.rel && TT.k < 1) { const k0 = TT.k; tethSet(Math.min(1, TT.k + dt / .9)); if (k0 < .97 && TT.k >= .97) snd('thud', .6); }
        for (const ft of FIRE_UP) if ((RR.lastF == null || RR.lastF < ft) && RR.tau >= ft) { RR.lastF = ft; fire(1.1); }
      } else {
        if (!RR.f0 && RR.tau >= .3) { RR.f0 = 1; fire(.9); }
        if (RR.tau >= DNV.T - 2.2 && !RR.fl) { RR.fl = 1; fire(.9); }
      }
      // 導覽（站穩轉向前方的那一段也算：玩家一轉頭就讓給玩家）
      if (idle) {
        const g = guide(RR.sub, RR.tau);
        if (settling) { const k = sm(0, RR.stT, RR.st); P.yaw = lerpAng(RR.sy0, g[0], k); P.pitch = RR.sp0 + (g[1] - RR.sp0) * k; }
        else { const gy = g[0], gp = g[1], pr = (cover > 0 ? LOOK.pitchCloud : LOOK.pitch) * dt * Math.max(1, RR.rate); P.yaw = angTo(P.yaw, gy, LOOK.yaw * dt * Math.max(1, RR.rate)); P.pitch += Math.max(-pr, Math.min(pr, gp - P.pitch)); }
      }
      roll = swayRoll();
      if (RR.tau >= RR.T && !RR.skip) offBegin(); // 下車：轉身 → 翻出吊籃 → 走到碼頭頭（上）／站台南側（下）
    } else if (RR.ph === 'off') {
      RR.t += dt; const o = RR.off;
      B.bal.position.y = o.Yb + swayStep(dt);
      if (o.s === 'turn') {
        const k = Math.min(1, RR.t / o.T), e = sm(0, 1, k); cam.position.lerpVectors(o.from, o.to, e); P.yaw = lerpAng(o.y0, o.y1, e); P.pitch = o.p0 + (o.p1 - o.p0) * e; roll = swayRoll();
        if (k >= 1) { o.s = 'vault'; RR.t = 0; vaultBegin(o, false); }
      } else if (o.s === 'vault') {
        const v = RR.vt; roll = vaultPose(v, RR.t); hk = handK(RR.t); lk = legK(RR.t); vaultFx(v, RR.t);
        if (RR.t >= VT[VT.length - 1]) { o.s = 'walk'; RR.t = 0; o.from = cam.position.clone(); o.to = o.safe; o.y0 = P.yaw; o.p0 = P.pitch; o.y1 = o.yawE; o.p1 = -.05; const d = o.from.distanceTo(o.to); o.T = Math.max(.4, Math.min(3, d / BD.offV)); o.n = Math.max(1, Math.round(d / .75)); o.st = 0; }
      } else {
        const k = Math.min(1, RR.t / o.T); cover = moveStep(o, k);
        if (k >= 1) { finish(); return; }
      }
    }
    RR.cover = cover; if (cover > 0) isleCover('ride', cover);
    TV.e.set(P.pitch, P.yaw, roll, 'YXZ'); cam.quaternion.setFromEuler(TV.e);
    handsPose(hk, lk, RR.ph === 'go' ? 0 : RR.t);
    RR.ly = P.yaw; RR.lp = P.pitch;
    // P 跟著鏡頭（眼睛 1.62 m）：區塊剔除、多人頭像、存檔以外的系統看到的位置都對
    P.x = cam.position.x; P.z = cam.position.z; P.y = cam.position.y - BAL.eye; P.camY = P.y; P.vx = P.vz = P.vy = 0; P.ground = true;
    if (B.bal) B.bal.updateMatrixWorld(true);
  }
  // 吊籃、手、晃動都放回原狀（下車、中斷）
  function rideReset() { if (B.handsM) B.handsM.visible = false; B.bask.quaternion.identity(); B.env.position.y = 0; IDA = 0; }
  function finish() {
    const R = RIDE, sub = RR.sub, s = sub === 'up' ? ST.safeS : ST.safeG, yaw = P.yaw;
    R.on = false; R.ph = ''; R.held = false; document.body.classList.remove('riding'); document.body.classList.add('ride-done'); setTimeout(() => document.body.classList.remove('ride-done'), 450); rideUI(false); hint(false);
    countRide(); RR = null; ffShow(true); rideReset();
    isleTpTo(s[0], s[1], s[2], yaw); P.pitch = -.05; P.eye = 1.62; P.roll = 0; P.dip = P.dipV = 0; W.camAway = false;
    KEYS.clear(); R.hk.clear(); IN.hold = IN.holdE = false; if (W.r.shadowMap) W.r.shadowMap.needsUpdate = true;
    if (sub === 'up') { ISLE.cur = 'P'; ISLE.at = 'P'; S.sky.at = 'P'; S.sky.seen |= 1; if (!((S.sky.st || 0) >= 1)) { const q = ISLE.mod.quest && ISLE.mod.quest.api; if (q && q.advance) q.advance(1, 'ride'); else { S.sky.st = Math.max(S.sky.st || 0, 1); try { isleRefresh(); } catch (e) { } } } }
    park(); objSig = ''; save();
    R.tq.splice(0).forEach((m, i) => setTimeout(() => toast(m), 500 + i * 600));
    if (typeof ridePend === 'function') ridePend();
  }
  // 搭乘中回主選單、切換存檔：人放回 RIDE.safe（穿雲前＝出發那一頭、穿雲後＝目的地），熱氣球放回那一層
  function abort() {
    const R = RIDE, sf = R.safe || { x: ST.safeG[0], z: ST.safeG[1], y: ST.safeG[2], yaw: 0 };
    if (RR && RR.want && !RR.swapped) isleWant(null);
    R.on = false; R.ph = ''; R.pend = null; R.held = false; document.body.classList.remove('riding'); rideUI(false); hint(false); R.tq = [];
    RR = null; ffShow(true); rideReset();
    if (P) { isleTpTo(sf.x, sf.z, sf.y, sf.yaw); P.pitch = -.05; P.eye = 1.62; }
    W.camAway = false; KEYS.clear(); R.hk.clear(); park(); if (!ISLE.on) tethSet(0);
  }
  // 島上「回到中央平地」：直接開始下降（鏡頭從原地飛進碼頭的吊籃）；不在空島模式（滑翔中穿過雲海之類）就用雲殼送回站台南側
  function home() {
    if (RIDE.on) return;
    if (ISLE.on && board('down')) return;
    isleFlash('ground', 'tp', () => isleTpTo(ST.safeG[0], ST.safeG[1], ST.safeG[2], yawOf(312)));
  }

  /* ---------- 目標列 ---------- */
  function objective(early) {
    if (!B.built || !S.sky || ISLE.on || !open() || (S.sky.st || 0) >= 1 || RIDE.on) return null;
    if (early && Math.hypot(P.x - CX, P.z - CZ) > 30 && !(rideSave().fx & 1)) return null; // 早段（蓋過一般任務）：開張演過、或人在站台 30 m 內
    return { t: '搭熱氣球上雲港', d: '工坊東南邊的熱氣球站開張了：對著吊籃' + E_KEY() + '，飛到雲海上面的雲港。', x: CX, z: CZ, c: COL.obj, n: '熱氣球站', here: '對準吊籃' + E_KEY() + '，搭熱氣球上雲港。' };
  }
  // 目標不在這一層時先去哪裡（計畫書 H72／§401 的最小版本；之後交給 sky-quest 擴充）：抵達判斷只比水平 8 m，
  // 所以一定要換成同一層的點。人在島上、目標在地面 → 雲港碼頭（吊籃旁的棧橋尾端）；人在地面、目標在島上 → 熱氣球站
  function route(o, tx, tz) {
    if (!B.built || RR || RIDE.on || tx == null || !o) return null;
    const sky = o.y != null && o.y > 100, add = s => (o.d ? o.d + '（' + s + '）' : s + '。');
    if (ISLE.on && !sky) { const [x, z] = ST.pier[1]; return { x, z, y: ISLE_MAP.isles.P.y, n: '雲港碼頭', d: add('先搭熱氣球回地面'), here: '對準吊籃' + E_KEY() + '，搭熱氣球回地面。' }; }
    if (!ISLE.on && sky && open()) return { x: CX, z: CZ, y: null, n: '熱氣球站', d: add('先搭熱氣球上雲港'), here: '對準吊籃' + E_KEY() + '，搭熱氣球上雲港。' };
    return null;
  }

  isleModule('ride', {
    order: 20,
    build,
    step,
    exit() { if (!RR) park(); },
    enter() { if (!RR) park(); },
    late() { park(); },
    busy: () => !!RR,
    objective,
    route,
    ride: { step: rideStep, abort, home, introKind: () => null, introRoute: () => null },
    save: {
      keys: ['ride'],
      fresh: () => ({ ride: { n: 0, fx: 0 } }),
      san: (o, c) => { const r = c.obj(o.ride); return { ride: { n: c.int(r.n, 0, 9999, 0), fx: c.bits(r.fx, 8) } }; },
      fix: (sky, c) => { if ((+sky.st || 0) >= 1 && sky.ride) { sky.ride.n = Math.max(1, sky.ride.n || 0); sky.ride.fx |= 1; } },
    },
    api: { board: sub => board(sub), riding: () => !!RR, dir: () => RR ? RR.sub : '', shotReady: () => false, state: () => RR ? { sub: RR.sub, ph: RR.ph, bs: RR.ph === 'board' ? RR.bd.s : RR.ph === 'off' ? RR.off.s : '', t: +RR.t.toFixed(2), tau: +RR.tau.toFixed(2), rate: +RR.rate.toFixed(2), first: RR.first, swapped: RR.swapped, gate: +RR.gate.toFixed(2), cover: +RR.cover.toFixed(3), y: +B.bal.position.y.toFixed(2), skip: RR.skip ? RR.skip.ph : null } : null, opening: () => !!OP,
      vis: () => ({ bal: B.bal.visible, tarp: B.tarp.visible, pillar: +B.pillar.material.uniforms.o.value.toFixed(3), envSy: +B.env.scale.y.toFixed(2), op: OP ? +OP.t.toFixed(2) : null, at: B.bal.position.toArray().map(v => +v.toFixed(2)), flame: B.flame.visible, hands: !!(B.handsM && B.handsM.visible), teth: +TT.k.toFixed(2), envY: +B.env.position.y.toFixed(4), baskZ: +B.bask.rotation.z.toFixed(4), pad: B.padN || 0, padL: B.padL || [] }) },
    dev: { ride: sub => board(sub || (ISLE.on ? 'down' : 'up')), unlock: () => { S.sky.ul = 1; rideSave().fx &= ~1; save(); return true; } },
  });
})();

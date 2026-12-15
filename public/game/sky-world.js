'use strict';
/* ============================================================
   第 5 堂空島：A1 世界（sky-world.js）。島的外形與表面、雲橋、雲海、遠雲與雲山、碼頭雲、小瀑布與水霧、漂浮碎石、地面看的剪影、精細度（L1／L2）、牌子與小地點。
   座標全部讀 sky-map.js 的 ISLE_MAP（中心、半軸、主面 y、底尖 y、橋的轉折點、小地點、牌子、佈景 deco）；這個檔案只放「怎麼長出來」。

   設計：
   - 島的外形（map.md 2.1「外形」）：以 ISLE_MAP.isles[id] 的橢圓為準，外緣加 5 波、7 波兩組低頻起伏（各約 ±0.8 m）；
     可走面比外緣內縮 0.6 m。每座島一個「看得到的高度」函式 vis(x, z)：主面 y＋小起伏＋幾座小丘（deco[id].mounds）、邊緣 25% 往下垂 0.2～0.3 m；
     可走面 top(x, z) 就是 vis（看到的草地＝踩到的地），不在內縮範圍裡回 null。
   - 島的側面（精細度提升）：草皮在外緣往外翻一圈 → 兩層土 → 一層一層的岩層（每層輪流往外凸、往內收，顏色輪流，越往下越深）→ 稍微偏離中心的底尖；
     島底垂下彎彎的根（三節）、草皮邊垂下帶葉子的藤；月光之巔的島底長出會發光的晶石。坡度 > 0.9 的地方（風鈴島的崖、月光之巔的山壁）頂點色自動換成岩石色。
   - 每座島的主題輪廓（L1，遠處就看得到）：彩虹瀑布島＝三棵雲樹、霧池水面、泉台石盆、觀虹石；風鈴島＝崖壁上的 8 個風鈴架、崖頂大風鈴、回音洞；
     風暴台＝灰色的雲牆、4 個雲丘掩體、風暴鈴、頭頂一團灰雲；月光之巔＝博物館工地（地基、砌到一半的圓牆、鷹架、穹頂骨架、塔吊）、舊工棚、材料架、月光草地。
     雲朵牧場的雲朵灌木也放在 L1（從雲港看得到一團團白）。
   - 雲港（P）L2：碼頭棧橋（木板、縱樑橫樑、欄杆、繩索欄、燈、繩圈、沿欄杆的彩旗）、下山跳台、牌坊、廣場、小路與踏石、路燈、信箱、
     雲朵商店（窗、花箱、門框、條紋雨棚、煙囪、門邊的燈）、小倉庫、市集攤位雛形、貨箱與木桶、旗竿、廣場上的彩旗、邊緣矮木欄、雲朵灌木、石頭、會擺動的草與花。
   - 雲朵牧場（R）L2：東門、往彩虹瀑布島的牌坊、踩出來的草徑、野餐點（被風掀起一角的格子墊、提籃、陽傘、茶杯、餅乾）、午睡草堆、雲圈、兩棵雲樹、
     牧場小屋（石台基、木框牆、紅屋頂、門前台階）、圍欄、乾草捆、水槽、苔石、會擺動的草與花。
     W、B、S、M 的 L2 只有招牌（這一版到不了）。
   - 雲橋（map.md 2.6）：中心線用 ISLE_MAP.bridges[k].pts 做 Catmull-Rom，切成約 2 m 一段登記成 isleStrip（直帶子，段與段重疊 0.3 m，
     頭尾各往島裡多伸 2.5 m、照端點坡度延長，所以外緣起伏不會在橋頭留縫）。橋面兩側 0.5 m 是高 0.5 m 的雲邊（跨不上去＝擋住走，跳得過），
     雲邊在橋頭 1.6 m 內漸漸收平。踩在橋上時，腳下 1 m 內的橋面往下陷 0.12 m（物理與畫面一起：著色器 isleBridge 讀同一個 uDip）。
     第幾步通（open）：open ≤ 1 的（牧場橋）一開始就通；其他橋在 S.sky.st 到 open 之前只畫一段一段斷開的雲，表面回 null（走不上去）。
     這一版另外限制最多開到第 ISLE_OPEN_MAX（1，sky.js 的 isleStOpen）步：v0 老玩家讀檔被換成 st 2、3、6 也走不到 W、B、S、M；開發者與 ISLE_LIVE 照 st 開。
     api.stepRebuild()：S.sky.st 改變時重算哪些橋通了（物理立刻跟著變）、把有變的那幾座橋排進工作佇列重建（一座一格，不卡）、
     牌坊副字「雲橋還沒修好」跟著換（核心 isleRefresh 會叫；每秒自己也看一次 st 與開發者身分）。
   - 雲海（map.md 2.4；第 5 層 'heaven'）：y 100 的大圓盤（半徑 640、LOW 460），每格跟著鏡頭的 x、z 走，貼圖座標換算成世界座標，雲紋不會跟著人跑；
     雲紋慢慢往東南流。薄雲區（工坊上空，不透明度 0.35）與厚雲區（熱氣球上升軸）在著色器 isleSea 裡算。雲海上的層次：島群外圈一顆顆鼓起的雲（80～260 m）、
     遠方一圈雲山（330～420 m，LOW 270～340 m；被霧吃掉一半，像遠山），和遠雲同一個 InstancedMesh。彩虹大瀑布底一團霧。
     碼頭雲（熱氣球站正上方 y 92～104）在第 0＋5 層：從地面看得到熱氣球鑽進去。
   - 剪影（第 0 層 'ground'、fog: false）：六座島＋展望浮石的低面數外形（岩層明暗）、垂下的根、大瀑布的白線、風暴台的灰雲、月光之巔的塔吊，合成 1 次繪製；鏡頭看得到第 4 層時核心自動藏。
   - 小瀑布：彩虹瀑布島的大瀑布（7 m 寬、149.4 → 100 落進雲海）、上瀑布，雲朵牧場、月光之巔、風鈴島邊緣幾條細水；一個網格、貼圖往下捲。
     水霧：一個 Points（著色器 isleMist：每顆霧慢慢往上飄、淡入淡出），霧池、大瀑布底、各條瀑布的口。
   - 漂浮碎石：一個 InstancedMesh（帶草帽的石頭），在島的四周慢慢上下浮、慢慢轉（避開橋、熱氣球的上升軸、下山跳台底下）。
   - 精細度（計畫書 2.7）：L1（島的外形、側面、根與藤、主題輪廓、雲邊）一直都在，每座島一個網格（各自做視錐剔除：陰影那一趟只畫在陰影範圍裡的島）；
     L2（小地點、欄杆、牌子、草與花）＝腳下那座＋最近一座（外框距離 ≤ 60 m 開、> 75 m 關；LOW 40／50 m），同時最多 2 座、QL.lvl ≥ 2 只開腳下那座、
     每 10 格判斷一次、同一座兩次開關至少隔 2 s。寫 ISLE.lod、ISLE.near。
     L2 每座島：結構（投影）1、小東西（不投影）1、雲 1、發光 1、草 1、花 1、旗子 1，加牌子。
   - 建造：表面、碰撞、剪影、雲海在 build() 就登記好（讀檔時人可能已經在島上）；L1、L2、橋、瀑布、碎石的網格丟進核心的工作佇列（isleJob），
     在地面時一格 ≤ 4 ms 慢慢建（零件每 40～60 個合併一次、中間讓出）；enter()（換到空島模式，雲殼全白）時把還沒建完的一次建完，所以上島的第一格一定完整。
     L2 開關：enter 時人還沒放上島，所以在 ISLE.on 之後的前 3 格強制判斷；上升帶剛開始的那一格（draw 裡）也強制判斷，L1、L2 同一格出現。
   - 碰撞：高過 0.45 m 的東西都有 isleCol（柱子、牆、貨箱、小屋、攤位、灌木、石頭、樹幹、圍欄、掩體、塔吊……）；草、花、踏石、繩圈這種矮東西沒有。
   - 日夜（env，每格）：雲海、瀑布、剪影、水霧是 MeshBasic／Points（不受光），跟著 DN 調暗；雲的 emissive 夜裡收掉；剪影再往天空底色靠一點；
     燈、晶石、月光草（isleGlow，MeshBasic）夜裡反而亮一點。
   - 牌子：ISLE_MAP.signs，用 textSprite（木頭招牌、字太長自己縮小、不擠扁），在 32 m 外自己淡掉；位置照 map.md 2.13 的前方淨空規則（旗子、燈、貨箱都放在扇形外）。

   圖層（計畫書 2.7）：島、橋、瀑布、牌子、水霧、碎石 'sky'（4）；雲海、遠雲 'heaven'（5）；碼頭雲 'both5'（0＋5）；剪影 'ground'（0）。
   效能（2.18）：空島模式一般 ≤ 120、LOW ≤ 70 次繪製；三角形一般 ≤ 12 萬、LOW ≤ 5 萬（含其他模組）。世界模組大約：L1 6 島 × 2（岩、雲）＋發光 1、
     橋 1、雲海 1、遠雲 1、碼頭雲 1、瀑布 1、水霧 1、碎石 1、L2 兩座 × 7＋牌子（桌機再加陰影那一趟）。
   新著色器 key：isleSea、isleBridge、isleFlag、isleMist（開機暖機）。不加光源；島、雲、小地點都用 MeshStandardMaterial({ vertexColors, flatShading })，和地面共用 program；
     草、花用 game.js 的 windMat（和地面的草同一套擺動）。
   和核心的掛勾：isleModule('world')：build、late、step、env、draw、enter、dev（shots）、api（stepRebuild、bridgeGrow、mouth、isolate、lodOf、shape、bridge）。
   ============================================================ */
(() => {
  const M = () => ISLE_MAP;
  /* ---------- 常數 ---------- */
  const WD = {
    inset: .6,          // 可走面比畫出來的岩緣內縮（m，map.md 2.1）
    wave: .8,           // 外緣起伏振幅（m，5 波與 7 波各一組）
    ext: 2.5,           // 橋頭往島裡多伸（m）：外緣起伏不會在橋頭留縫
    ov: .3,             // 橋的直帶子段與段重疊（m）
    segL: 2,            // 橋的直帶子每段長（m）
    nearW: 3,           // 找「最近的中心線位置」時，往這段直帶子前後多找幾公尺（轉彎時重疊的兩段才會找到同一點）
    turnR: 3,           // 轉彎半徑小於這個（m）＝急彎：彎心填平、內側不放雲邊（目前只有崖壁步道的三個折返處）
    turnIn: 1.5, turnF: 4, // 急彎內側的雲邊：離急彎 turnIn 公尺內完全收平，到 turnF 公尺才長回原本的高度（切彎出來的人不會一頭撞上）
    rimW: .5, rimH: .5, // 雲邊寬、高（m）：高 0.5 > 跨步 0.45＝擋住走，跳得過（W-2）
    rimFade: 1.6,       // 雲邊在橋頭幾公尺內收平（m）
    dip: .12, dipR: 1.2, // 腳下橋面下陷（m）、範圍（m²，exp(−d²/dipR)）
    botBr: .8,          // 橋、棧橋的底面＝面下 0.8 m（map.md 2.1）
    lodOn: 60, lodOff: 75, lodOnLow: 40, lodOffLow: 50, lodGap: 2, lodEvery: 10, // 精細度（計畫書 2.7）
    seaT: 150,          // 雲海貼圖一格的世界尺寸（m）
    seaFlow: [.6, .35], // 雲紋流速（m/s，往東南）
    signFar: 32,        // 牌子多遠開始淡掉（m）：W.labels 的 far
    grass: { P: [200, 75], R: [300, 110] }, flowers: { P: [50, 20], R: [90, 36] }, // 會擺動的草叢、小花（一般、LOW）
    fade: [[52, 78], [32, 50]], // 草與花在多遠縮掉（一般、LOW；windMat 的 uFade）
  };
  // 每座島的外觀：草色兩種、岩石色、土色、岩層四色（由上往下輪流）、起伏高度（m）、邊緣下垂（m）、亂數種子、腳步聲、網格解析度 [角向, 徑向, 島底圈數]
  const LOOK = {
    P: { g: ['#b9d99a', '#a5cf84'], r: '#b9b2c4', soil: '#9c7a5c', st: ['#cbc3d2', '#b3abc0', '#c2b8c9', '#9e97ad'], bump: .1, droop: .28, seed: 3, kind: 'rock', res: [64, 10, 9] },
    R: { g: ['#a6d97c', '#93cd6b'], r: '#c4bccd', soil: '#a5805c', st: ['#d2c5b9', '#bfb2c4', '#cdbfae', '#a99eb4'], bump: .35, droop: .3, seed: 7, kind: 'grass', res: [72, 12, 10] },
    W: { g: ['#a9dcb9', '#93d1a6'], r: '#a9b8c4', soil: '#8f7d62', st: ['#b8c7cf', '#a3b5c0', '#c3cfd4', '#93a6b3'], bump: .25, droop: .3, seed: 13, kind: 'grass', res: [64, 14, 10] },
    B: { g: ['#e6d9a8', '#d6c78c'], r: '#b6a890', soil: '#a88a62', st: ['#d8c3a0', '#c4ab86', '#e0cfae', '#b39a76'], bump: .3, droop: .25, seed: 11, kind: 'rock', res: [60, 16, 10] },
    S: { g: ['#eef2fb', '#dfe6f5'], r: '#cfd8ea', soil: '#e3e9f4', st: ['#e3e9f4', '#d3dbea', '#c6cfe2', '#b8c2d8'], bump: .08, droop: .2, seed: 19, kind: 'cloud', res: [56, 8, 6] },
    M: { g: ['#cfd3ee', '#bcc1e6'], r: '#9aa0c0', soil: '#8c86a6', st: ['#aab0cc', '#9aa0c0', '#b7bbd6', '#8a90b0'], bump: .3, droop: .25, seed: 17, kind: 'rock', res: [64, 20, 11] },
    n: { g: ['#b9d99a', '#a5cf84'], r: '#b9b2c4', soil: '#9c7a5c', st: ['#cbc3d2', '#b3abc0', '#c2b8c9', '#9e97ad'], bump: .05, droop: .15, seed: 23, kind: 'rock', res: [20, 3, 4] },
  };
  const SIL_C = { top: '#d6dcea', rim: '#b2bcd3', tip: '#76839f' }; // 剪影的顏色（從地面往上看：底尖最深，和天空分得開但仍像遠方的東西）
  const ROOT_C = ['#a08c74', '#8f7b64', '#ab977c'], VINE_C = ['#6fae5a', '#86c06a', '#5d9a4c'], CLOUD_C = ['#ffffff', '#f1f5fb', '#e3eaf6'], WOOD = ['#a07850', '#8b6544', '#6b4d33'], STONE = ['#d6d0c4', '#c4bdb0']; // 根、藤、雲、木頭、石板
  const STORM_C = ['#c9d0de', '#b6bfd1', '#a7b1c6'], BUSH_C = ['#f4fbef', '#e8f5de', '#ffffff'], PAST = ['#fda4af', '#fde68a', '#a5f3fc', '#bbf7d0', '#ddd6fe', '#ffffff']; // 風暴台的灰雲、雲朵灌木、彩旗與小花的粉彩色

  /* ---------- 狀態 ---------- */
  const ST = {
    I: {},            // 島的形狀函式：{ vis, top, bot, rb, cx, cz, ax, az, y, tip, amin, box }
    br: {},           // 橋：{ k, B, L, n, S: 取樣點, yAtL, pAtL, hw, open, stone }
    mat: null, brMat: null, seaMat: null, fallMat: null, silMat: null, glowMat: null, grassMat: null, flowerMat: null, flagMat: null, mistMat: null,
    l1: {}, l1c: {}, l1g: null, brMesh: null, sea: null, far: null, dock: null, falls: null, mist: null, sil: null, deb: null,
    l2: {},           // 每座島的 L2 群組
    brG: {}, brGO: {}, brDone: false, // 每座橋的網格、那個網格是照「通／不通」哪一種建的、開機的橋工作跑完了沒
    sg: {},           // 牌子（id → sprite）：牌坊副字要跟著橋換
    jobs: [],         // 還沒跑完的工作（enter 時一次建完）
    lodT: {}, lodN: 0, lodKick: 0, act: false, stSeen: -1, sec: 0, built: false,
    // 主題輪廓跟著主線變（不用等重開機）：風暴台頭頂的灰雲（放晴就散開）、塔吊（開館就收起來）、西口的雲門（st ≥ 6）、地面看的剪影
    grey: null, greyT: 0, crane: null, craneCol: null, craneT: 0, sDoor: -1, silSig: '', silBase: null,
    dipU: { value: new THREE.Vector4(0, -999, 0, 0) },
    // 雲海反光：朝下的面（島底、屋簷、棧橋底）抬亮多少；env 依日夜調
    bounceU: { value: .3 },
    seaU: { thin: { value: new THREE.Vector4() }, hole: { value: new THREE.Vector4() } },
    fallTex: null, seaTex: null, mistTex: null,
  };
  const PD = () => LOW ? 0 : 1; // 雲團（二十面體）的細分：LOW 0（20 面）、一般 1（80 面）
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const cl01 = x => Math.min(1, Math.max(0, x));
  const segD = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, L = dx * dx + dz * dz || 1, t = cl01(((x - x0) * dx + (z - z0) * dz) / L); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t); }; // 點到線段的水平距離
  const polyD = (x, z, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segD(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])); return d; };

  /* ---------- 島的形狀 ---------- */
  function shape(id) {
    const m = M().isles[id], L = LOOK[id];
    const [cx, cz] = m.c, [ax, az] = m.a, amin = Math.min(ax, az), A = WD.wave / ((ax + az) / 2) * (id === 'n' ? .4 : 1), s = L.seed;
    const rb = th => 1 + A * Math.sin(5 * th + s) + A * .8 * Math.sin(7 * th + s * 1.7); // 外緣（正規化半徑）
    // 正規化的橢圓距離 ell、那個方向的外緣半徑 rim：分成兩個回傳數字的函式（表面函式每格會被叫很多次，不要每次 new 陣列）
    const ell = (x, z) => Math.hypot((x - cx) / ax, (z - cz) / az), rim = (x, z) => rb(Math.atan2((z - cz) / az, (x - cx) / ax));
    const bumpF = (x, z) => L.bump * (Math.sin(x * .23 + s) * Math.cos(z * .19 - s) + .6 * Math.sin((x + z) * .11 + s * 2));
    // 小丘（deco[id].mounds：中心、半徑、高）：餘弦形的軟丘，避開所有小地點（map.md 2.9 的高度不變）
    const md = (M().deco && M().deco[id] && M().deco[id].mounds) || [];
    const mound = (x, z) => { let h = 0; for (const [mx, mz, mr, mh] of md) { const d = Math.hypot(x - mx, z - mz); if (d < mr) h += mh * (.5 + .5 * Math.cos(Math.PI * d / mr)); } return h; };
    let base = () => m.y;
    if (id === 'R') { const [hx, hz, hy] = m.hill; base = (x, z) => 132.4 + 8 * cl01((-21.2 - x) / 20) + (hy - m.y) * (1 - sm(0, 6, Math.hypot(x - hx, z - hz))); }
    if (id === 'W') { const [px, pz, py, pr] = m.pool, [vx, vz, vy] = m.view, [qx, qz, qy] = m.spring;
      base = (x, z) => { let y = m.y; y += (vy - m.y) * (1 - sm(2.5, 5.5, Math.hypot(x - vx, z - vz))); y += (qy - m.y) * (1 - sm(4, 8.5, Math.hypot(x - qx, z - qz))); y -= (m.y - py) * (1 - sm(pr - 1.5, pr, Math.hypot(x - px, z - pz))); return y; }; }
    if (id === 'B') base = (x, z) => m.foot + (m.y - m.foot) * sm(0, 1, cl01((.5 - z) / 12)); // 南邊崖腳 138.4、往北 12 m 爬到崖頂 160.4
    if (md.length) { const b0 = base; base = (x, z) => b0(x, z) + mound(x, z); }
    const I = { id, cx, cz, ax, az, amin, y: m.y, tip: m.tip, rb, ell, rim };
    if (id === 'M') { // 月光之巔：頂台（轉 36° 的橢圓）＝210.4，往外陡降到山腳台 164.4，外圈 14% 是山腳台
      const [ta, tb] = m.topA, rot = (m.topRot || 0) * Math.PI / 180, co = Math.cos(rot), si = Math.sin(rot);
      const et = (x, z) => { const dx = x - cx, dz = z - cz, u = dx * co + dz * si, v = -dx * si + dz * co; return Math.hypot(u / ta, v / tb); };
      I.vis = (x, z) => {
        const rho = ell(x, z) / rim(x, z), t = et(x, z);
        if (t <= 1) return m.y + bumpF(x, z) * (1 - sm(.6, 1, t)) - .3 * sm(.8, 1, t);
        const rt = rho / t, q = cl01((rho - rt) / Math.max(.04, .86 - rt)), th = Math.atan2(z - cz, x - cx);
        return m.y - .3 - (m.y - .3 - m.foot) * Math.pow(sm(0, 1, q), .75) + 2.2 * Math.sin(th * 6 + 1.3) * q * (1 - q) * 4 - L.droop * sm(.9, 1, rho);
      };
      I.top = (x, z) => et(x, z) <= 1 - WD.inset / tb ? I.vis(x, z) : null;
      I.et = et;
    } else {
      // 小地點（spots：牌坊、野餐墊、午睡草堆……）四周 1.2～3.5 m 把小起伏與邊緣下垂收平，高度照 map.md 2.9（掛在牆上、別座島上的點不算）
      const flat = Object.values(M().spots[id] || {}).filter(p => Array.isArray(p) && p.length >= 3 && Math.abs(p[2] - base(p[0], p[1])) < 1);
      const kf = (x, z) => { let k = 1; for (const p of flat) { const d = Math.hypot(x - p[0], z - p[1]); if (d < 3.5) k = Math.min(k, sm(1.2, 3.5, d)); } return k; };
      I.vis = (x, z) => { const rho = ell(x, z) / rim(x, z); return base(x, z) + (bumpF(x, z) * (1 - sm(.6, 1, rho)) - L.droop * sm(.75, 1, rho)) * kf(x, z); };
      I.top = (x, z) => ell(x, z) <= rim(x, z) - WD.inset / amin ? I.vis(x, z) : null;
    }
    // 島底：岩錐的底面（給 regionWalk 的 bot；地面上的人走到島底下才不會被擋）
    I.bot = (x, z, t) => { const rho = Math.min(1, ell(x, z) / rim(x, z)); return Math.max(m.tip, t - 1.2 - (t - 1.2 - m.tip) * Math.pow(1 - rho, .9)); };
    I.box = [cx - ax * 1.12, cz - az * 1.12, cx + ax * 1.12, cz + az * 1.12];
    I.edge = th => { const R = rb(th); return [cx + Math.cos(th) * ax * R, cz + Math.sin(th) * az * R]; }; // 外緣上 th 方向的點
    I.under = (f, th) => { const [ex, ez] = I.edge(th), ry = I.vis(ex, ez), u = Math.max(0, 1 - Math.pow(cl01(f), 1 / .85)); return ry - 1.5 - (ry - 1.5 - m.tip) * Math.pow(u, 1.3); }; // 島底（側面）在半徑比例 f 處的高度
    return I;
  }

  /* ---------- 網格小工具 ---------- */
  // 把幾個「已經帶頂點色」的非索引幾何接起來（mergeParts 會蓋掉頂點色，所以另外做）
  function cat(gs, keep) { // keep：不要釋放輸入的幾何（橋的每座各自留著，下次只重建有變的那座）
    let n = 0; for (const g of gs) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
    for (const g of gs) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3); o += c; if (!keep) g.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere(); return geo;
  }
  function triGeo(pos, col, idx, smooth) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); if (smooth) g.computeVertexNormals(); const ng = g.toNonIndexed(); if (!smooth) ng.computeVertexNormals(); g.dispose(); return ng; }
  const C = new THREE.Color();
  // 共用的單位幾何（mergeParts 會複製一份再套矩陣，所以同一個可以一直用）
  const GEO = {}, geo = (k, mk) => GEO[k] || (GEO[k] = mk());
  const BOX = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
  const CYL = (n = 6) => geo('cyl' + n, () => new THREE.CylinderGeometry(1, 1, 1, n));
  const CONE = (n = 6) => geo('cone' + n, () => new THREE.ConeGeometry(1, 1, n));
  const ICO = d => geo('ico' + d, () => new THREE.IcosahedronGeometry(1, d));
  const SPH = () => geo('sph', () => new THREE.SphereGeometry(1, 7, 5));
  const ROCK = i => geo('rock' + (i % 3), () => jit(new THREE.DodecahedronGeometry(1, 0), .35, 11 + (i % 3) * 7));
  const SEG = n => geo('seg' + n, () => new THREE.CylinderGeometry(.7, 1, 1, n, 1, true)); // 根、藤、繩：一頭細一頭粗的開口管（segM 放）
  const GABLE = () => geo('gable', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.5, -.5, 0, .5, -.5, 1, 0, .5, 0, -.5, .5, 0, .5, .5, 1, 0], 3)); g.setIndex([0, 1, 2, 3, 5, 4, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2]); g.computeVertexNormals(); return g; }); // 山牆（三角柱）：底 z ±0.5、頂 y 1、沿 x 長 1
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function segM(ax, ay, az, bx, by, bz, r) { _v.set(bx - ax, by - ay, bz - az); const L = _v.length() || 1e-3; _q.setFromUnitVectors(_up, _v.multiplyScalar(1 / L)); return new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), _q.clone(), new THREE.Vector3(r, L, r)); } // a → b 的管子（粗的那頭在 a）
  const MY = (x, y, z, ry, rx, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(sx, sy, sz)); // 先繞自己的 x 傾斜、再轉向（M4 是 XYZ 順序，做不到）
  // 零件袋：零件攢到 n 個就先合併一次、讓出這一格（工作佇列一格 ≤ 4 ms）；done 收尾、回傳合併好的幾何
  const bag = smooth => ({ p: [], g: [], sm: !!smooth });
  function* fl(b, n = 48) { if (b.p.length >= n) { b.g.push(mergeParts(b.p, b.sm)); b.p = []; yield; } }
  function done(b) { if (b.p.length) { b.g.push(mergeParts(b.p, b.sm)); b.p = []; } const g = b.g; b.g = []; return g; }

  // 一座島的外形網格：頂面（同心橢圓環，高度＝vis）＋側面（草皮邊、土、岩層）＋底尖。lo＝剪影用（單色漸層、極少面）；
  // part＝'top' 只做頂面、'side' 只做側面（工作佇列分兩格做：大島一次做完要 8 ms）
  function isleGeo(id, res, lo, part) {
    const I = ST.I[id], L = LOOK[id], [segA, segR, NL] = res, rd = seeded(L.seed * 31 + (lo ? 7 : 0));
    const pos = [], col = [], idx = [], g1 = new THREE.Color(L.g[0]), g2 = new THREE.Color(L.g[1]), rk = new THREE.Color(L.r), dk = new THREE.Color(L.r).multiplyScalar(.8), lite = new THREE.Color('#eef7d8');
    const sT = new THREE.Color(SIL_C.top), sR = new THREE.Color(SIL_C.rim), sP = new THREE.Color(SIL_C.tip), soil = new THREE.Color(L.soil), soil2 = soil.clone().multiplyScalar(.86), turf = g2.clone().multiplyScalar(.84), st = L.st.map(c => new THREE.Color(c));
    const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
    const at = (th, f) => { const R = I.rb(th) * f; return [I.cx + Math.cos(th) * I.ax * R, I.cz + Math.sin(th) * I.az * R]; };
    const slope = (x, z) => { const h = I.vis(x, z); return Math.max(Math.abs(I.vis(x + .5, z) - h), Math.abs(I.vis(x, z + .5) - h)) / .5; };
    const topCol = (x, z, f) => {
      if (lo) return C.copy(sT).lerp(sR, f);
      C.copy(g1).lerp(g2, (Math.sin(x * .7) * Math.cos(z * .6) + 1) * .5);
      if (L.kind !== 'cloud') { const pn = Math.sin(x * .21 + z * .17 + L.seed) * Math.cos(z * .23 - x * .09 + L.seed * .5); if (pn > .5) C.multiplyScalar(.93); else if (pn < -.55) C.lerp(lite, .22); } // 深淺不一的草斑
      const s = slope(x, z); if (s > .9) C.lerp(rk, cl01((s - .9) / .8));
      if (f > .97) C.multiplyScalar(.94); return C;
    };
    if (part !== 'side') {
      push(I.cx, I.vis(I.cx, I.cz), I.cz, topCol(I.cx, I.cz, 0));
      for (let ri = 1; ri <= segR; ri++) { const f = ri / segR; for (let a = 0; a < segA; a++) { const th = a / segA * PI2, [x, z] = at(th, f); push(x, I.vis(x, z), z, topCol(x, z, f)); } }
      for (let a = 0; a < segA; a++) idx.push(0, 1 + (a + 1) % segA, 1 + a);
      for (let ri = 1; ri < segR; ri++) { const b0 = 1 + (ri - 1) * segA, b1 = 1 + ri * segA; for (let a = 0; a < segA; a++) { const a1 = (a + 1) % segA; idx.push(b0 + a, b0 + a1, b1 + a, b0 + a1, b1 + a1, b1 + a); } }
      if (part === 'top') return triGeo(pos, col, idx);
    } else for (let a = 0; a < segA; a++) { const th = a / segA * PI2, [x, z] = at(th, 1); push(x, I.vis(x, z), z, topCol(x, z, 1)); } // 只做側面：先放一圈外緣（和頂面最外圈同一組點）
    // 側面：草皮往外翻 → 兩層土 → 岩層（每層輪流外凸、內收，顏色輪流、越往下越深）→ 底尖（稍微偏離中心）
    const rim0 = part === 'side' ? 0 : 1 + (segR - 1) * segA, base = pos.length / 3, off = rd() * PI2, offR = .1, d0 = lo ? .5 : 1.5;
    const rings = lo ? [] : [{ k: 1.018, dy: .2, c: turf }, { k: 1.0, dy: .62, c: soil }, { k: .985, dy: 1.15, c: soil2 }];
    for (let l = 1; l <= NL; l++) rings.push({ l, u: l / NL });
    for (const r of rings) {
      for (let a = 0; a < segA; a++) {
        const th = a / segA * PI2, [ex, ez] = at(th, 1), rimY = I.vis(ex, ez);
        if (r.k) { const w = 1 + (r.k - 1) * (1 + .6 * Math.sin(th * 5 + L.seed)); push(I.cx + (ex - I.cx) * w, rimY - r.dy * (1 + (rd() - .5) * .35), I.cz + (ez - I.cz) * w, r.c); continue; }
        const u = r.u, last = r.l === NL, step = lo ? 0 : (r.l % 2 ? .05 : -.025) * (1 - u);
        const k = Math.pow(1 - u, .85) * (1 + step + (lo ? 0 : (rd() - .5) * .12 + .06 * Math.sin(th * 3 + r.l * 1.7 + L.seed)));
        const ox = Math.cos(off) * I.ax * offR * u, oz = Math.sin(off) * I.az * offR * u;
        const x = last ? I.cx + ox : I.cx + ox + (ex - I.cx) * k, z = last ? I.cz + oz : I.cz + oz + (ez - I.cz) * k;
        const y = last ? I.tip : rimY - d0 - (rimY - d0 - I.tip) * Math.pow(u, 1.3) + (lo ? 0 : (rd() - .5) * 1.0 * (1 - u));
        push(x, y, z, lo ? C.copy(sR).lerp(sP, u).multiplyScalar((.78 + .22 * Math.cos(th - .8)) * (r.l % 2 ? .94 : 1)) : C.copy(st[r.l % st.length]).lerp(dk, u * .75)); // 剪影：朝太陽那側亮一點、岩層一明一暗（MeshBasic 沒有光）
      }
    }
    const ringB = l => l === 0 ? rim0 : base + (l - 1) * segA;
    // 三角形朝外（法線朝島外、往下）：材質只畫正面，從島外、島下看才是實心的岩層
    for (let l = 0; l < rings.length; l++) { const r0 = ringB(l), r1 = ringB(l + 1); for (let a = 0; a < segA; a++) { const a1 = (a + 1) % segA; idx.push(r0 + a, r0 + a1, r1 + a, r0 + a1, r1 + a1, r1 + a); } }
    return triGeo(pos, col, idx);
  }
  // 島底垂下的根（彎彎的三節）與草皮邊垂下的藤（兩三節、掛葉子）；月光之巔另外長晶石（發光袋 gb）；風暴台是雲，不長
  function hangParts(id, b, gb) {
    // sz：小島（展望浮石只有 3 m）的根、藤少一點、短一點，不然垂得比島還長
    const I = ST.I[id], rd = seeded(LOOK[id].seed * 13 + 5), sz = Math.min(1, Math.max(.4, I.amin / 12));
    const nR = id === 'S' ? 0 : Math.max(2, Math.round((LOW ? 4 : id === 'M' ? 6 : 10) * sz)), nV = id === 'S' ? 0 : Math.max(2, Math.round((LOW ? 5 : id === 'M' ? 6 : 14) * sz)), lk = .45 + .55 * sz;
    for (let i = 0; i < nR; i++) {
      const th = rd() * PI2, f = .3 + rd() * .5, [ex, ez] = I.edge(th), x = I.cx + (ex - I.cx) * f, z = I.cz + (ez - I.cz) * f;
      let px = x, py = I.under(f, th) + .4, pz = z, ang = rd() * PI2, lean = .15 + rd() * .35, r = (.13 + rd() * .09) * (.6 + .4 * sz); const c = ROOT_C[i % 3];
      for (let s = 0; s < 3; s++) {
        const len = (1.1 + rd() * 1.7) * (1 - s * .18) * lk, dx = Math.cos(ang) * Math.sin(lean) * len, dz = Math.sin(ang) * Math.sin(lean) * len, dy = -Math.cos(lean) * len;
        b.p.push([SEG(4), c, segM(px, py, pz, px + dx, py + dy, pz + dz, r)]); px += dx; py += dy; pz += dz; r *= .68; ang += (rd() - .5) * 1.4; lean = Math.min(.9, lean + (rd() - .3) * .3);
      }
    }
    for (let i = 0; i < nV; i++) {
      const th = rd() * PI2, R = I.rb(th) * 1.012, x0 = I.cx + Math.cos(th) * I.ax * R, z0 = I.cz + Math.sin(th) * I.az * R, nx = Math.cos(th), nz = Math.sin(th);
      if (polyNear(x0, z0, 3.5)) continue; // 橋頭、碼頭附近不垂藤（會擋到走路的視線）
      let px = x0, py = I.vis(x0, z0) - .18, pz = z0; const n = 2 + (rd() < .5 ? 1 : 0), c = VINE_C[i % 3];
      for (let s = 0; s < n; s++) {
        const len = (1 + rd() * 1.8) * lk, qx = px + nx * (s ? (rd() - .4) * .4 : .25), qz = pz + nz * (s ? (rd() - .4) * .4 : .25), qy = py - len;
        b.p.push([SEG(3), c, segM(px, py, pz, qx, qy, qz, .045)]);
        for (let t = .3; t < 1; t += .38) b.p.push([geo('tet', () => new THREE.TetrahedronGeometry(1, 0)), VINE_C[(i + s + (t * 10 | 0)) % 3], M4(px + (qx - px) * t + (rd() - .5) * .2, py - len * t, pz + (qz - pz) * t + (rd() - .5) * .2, rd() * 3, rd() * 3, 0, .13, .07, .1)]);
        px = qx; py = qy; pz = qz;
      }
    }
    if (id === 'M') for (let i = 0; i < (LOW ? 4 : 8); i++) { // 月光晶石：從島底斜斜長出來、夜裡微微發光
      const th = rd() * PI2, f = .25 + rd() * .5, [ex, ez] = I.edge(th), x = I.cx + (ex - I.cx) * f, z = I.cz + (ez - I.cz) * f, y = I.under(f, th), s = .5 + rd() * .7;
      gb.p.push([geo('oct', () => new THREE.OctahedronGeometry(1, 0)), ['#c7d2fe', '#ddd6fe', '#bae6fd'][i % 3], M4(x, y - s * .8, z, (rd() - .5) * .7, rd() * 3, (rd() - .5) * .7, s * .32, s * 1.5, s * .32)]);
    }
  }
  // 橋頭、碼頭附近（藤、碎石要避開）：任何一座橋的中心線或碼頭棧橋 d m 內
  function polyNear(x, z, d) {
    for (const o of Object.values(ST.br)) for (let i = 0; i < o.S.length; i += 2) { const p = o.S[i]; if (Math.abs(p.x - x) < d && Math.abs(p.z - z) < d) return true; }
    const [[ax, az], [bx, bz]] = M().station.pier; return segD(x, z, ax, az, bx, bz) < d + 1 || Math.hypot(x - 13, z - 27.6) < d + 2;
  }
  // 蓬鬆的雲邊：沿外緣放一圈扁扁的雲團（牧場、風暴台、月光之巔山腳）
  // doors：[{ c: [x, z], w }]，那裡留一個 w 寬的門（雲團跳過、旁邊的縮小到不伸進門裡；亂數照樣抽，其他雲團的位置不變）
  function rimPuffs(id, n, b, h = .5, sc = 1, cols = CLOUD_C, doors) {
    const I = ST.I[id], rd = seeded(LOOK[id].seed * 17 + 1);
    for (let i = 0; i < n; i++) {
      const th = i / n * PI2 + rd() * .05, R = I.rb(th) * (1.0 + rd() * .03), x = I.cx + Math.cos(th) * I.ax * R, z = I.cz + Math.sin(th) * I.az * R, y = I.vis(x, z);
      let s = (.9 + rd() * .7) * sc; const ry = rd() * 3;
      if (doors) for (const d of doors) s = Math.min(s, (Math.hypot(x - d.c[0], z - d.c[1]) - d.w / 2) / 1.45); // 雲團最寬 1.4 s
      if (s < .45) continue;
      b.p.push([ICO(PD()), cols[i % 3], M4(x, y - .2 + h * .3, z, 0, ry, 0, s * 1.4, s * .6, s * 1.2)]);
    }
  }
  // 風暴台的雲（L1 雲網格）：外緣一圈灰白雲團（南入口一直留門；st ≥ 6 西口也留門，和 sky-boss.js 的軟雲牆一致）、4 個雲丘掩體
  // 不登記碰撞（掩體的碰撞在 THEME.S）：西口開關時整塊重建（themeStep）
  function sCloud(cb) {
    const sw = M().storm, I = ST.I.S, rd = seeded(LOOK.S.seed * 13 + 5), west = isleStOpen() >= 6;
    ST.sDoor = west ? 1 : 0;
    rimPuffs('S', LOW ? 22 : 36, cb, 1.2, 1.15, STORM_C, west ? [sw.south, sw.west] : [sw.south]);
    for (const [x, z] of sw.cover) { const y = I.vis(x, z); for (let k = 0; k < 3; k++) { const a = k * 2.1 + rd(); cb.p.push([ICO(PD()), STORM_C[k], M4(x + Math.cos(a) * .5 * (k ? 1 : 0), y + (k ? .7 : 1.2), z + Math.sin(a) * .5 * (k ? 1 : 0), 0, rd() * 3, 0, k ? 1.2 : 1.55, k ? .9 : 1.25, k ? 1.1 : 1.45)]); } }
  }
  // 雲朵灌木：3～4 顆扁扁的小雲團（白裡帶一點綠），底部埋進地面；碰撞＝矮矮的圓（跳得過）
  function bush(cb, x, y, z, s, rd, col = true) {
    const n = 3 + (rd() < .5 ? 1 : 0);
    for (let i = 0; i < n; i++) { const a = i / n * PI2 + rd(), r = i ? .42 * s : 0; cb.p.push([ICO(PD()), BUSH_C[(i + (rd() * 3 | 0)) % 3], M4(x + Math.cos(a) * r, y + (i ? .26 : .36) * s, z + Math.sin(a) * r, 0, rd() * 3, 0, (i ? .42 : .55) * s, (i ? .32 : .42) * s, (i ? .4 : .5) * s)]); }
    if (col) isleCol(x, z, .62 * s, y - .3, y + .72 * s);
  }
  // 石頭（帶一點苔）：s ≥ 0.4 的有碰撞
  function rock(b, x, y, z, s, rd, col = '#c9c2b8', moss = true) {
    const i = rd() * 3 | 0; b.p.push([ROCK(i), col, M4(x, y + s * .35, z, (rd() - .5) * .3, rd() * 6, 0, s * (1 + rd() * .3), s * .75, s)]);
    if (moss) b.p.push([ICO(0), '#9ccb7c', M4(x + s * .1, y + s * .95, z, 0, rd() * 3, 0, s * .6, s * .18, s * .55)]);
    if (s >= .4) isleCol(x, z, s * .9, y - .3, y + s * 1.05);
  }
  // 低多邊形的樹：樹幹＋三顆平面的樹冠（碰撞＝樹幹）
  function tree(b, x, y, z, s, cols, rd) {
    b.p.push([CYL(6), '#8b6b4a', M4(x, y + 1.25 * s, z, 0, rd() * 3, 0, .2 * s, 2.5 * s, .2 * s)]);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rd(); b.p.push([ICO(0), cols[i % cols.length], M4(x + Math.cos(a) * .7 * s, y + (2.7 + (i % 2) * .5) * s, z + Math.sin(a) * .7 * s, rd(), rd() * 3, 0, 1.25 * s, 1.0 * s, 1.2 * s)]); }
    b.p.push([ICO(0), cols[0], M4(x, y + 3.6 * s, z, 0, rd() * 3, 0, .95 * s, .85 * s, .95 * s)]);
    isleCol(x, z, .32 * s, y - .3, y + 3 * s);
  }
  // 地上的圓盤（廣場、水面、地基）：取樣表面高度、往上 dy；中心色 c1、外圈 c2
  function discGeo(v, cx, cz, r, n, c1, c2, dy, flat) {
    const pos = [], col = [], idx = [], k1 = new THREE.Color(c1), k2 = new THREE.Color(c2), y0 = flat != null ? flat : null;
    pos.push(cx, y0 != null ? y0 : v(cx, cz) + dy, cz); col.push(k1.r, k1.g, k1.b);
    for (let ri = 1; ri <= 2; ri++) for (let a = 0; a < n; a++) { const th = a / n * PI2, rr = r * ri / 2, x = cx + Math.cos(th) * rr, z = cz + Math.sin(th) * rr, k = ri === 2 ? k2 : (a % 2 ? k1 : k2); pos.push(x, y0 != null ? y0 : v(x, z) + dy, z); col.push(k.r, k.g, k.b); }
    for (let a = 0; a < n; a++) idx.push(0, 1 + (a + 1) % n, 1 + a);
    for (let a = 0; a < n; a++) { const a1 = (a + 1) % n; idx.push(1 + a, 1 + a1, 1 + n + a, 1 + a1, 1 + n + a1, 1 + n + a); }
    return triGeo(pos, col, idx);
  }
  // 地上的帶子（小路、草徑）：沿折線每 0.8 m 一排、三點（邊、中、邊），中間顏色 cm、兩邊 ce
  function ribbon(v, pts, w, ce, cm, dy) {
    const pos = [], col = [], idx = [], a = new THREE.Color(ce), b = new THREE.Color(cm); let rows = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / .8)), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      for (let j = i ? 1 : 0; j <= n; j++) { const t = j / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; for (const s of [-1, 0, 1]) { const xx = x - dz * s * w / 2, zz = z + dx * s * w / 2, k = s ? a : b; pos.push(xx, v(xx, zz) + dy, zz); col.push(k.r, k.g, k.b); } rows++; }
    }
    // 三角形朝上（從上面看是正面）
    for (let r = 0; r < rows - 1; r++) { const o = r * 3; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); }
    return triGeo(pos, col, idx);
  }
  // 草叢、小花的位置：橢圓裡隨機撒（成叢），ok(x, z) 說可不可以
  function scatter(I, n, rd, ok, fMax = .9, clump = 4) {
    const out = []; let k = 0;
    while (out.length < n && k++ < n * 6) {
      const th = rd() * PI2, f = Math.sqrt(rd()) * fMax * I.rb(th), cx = I.cx + Math.cos(th) * I.ax * f, cz = I.cz + Math.sin(th) * I.az * f;
      for (let j = 0; j < clump && out.length < n; j++) { const x = cx + (rd() - .5) * 1.6, z = cz + (rd() - .5) * 1.6; if (I.ell(x, z) <= fMax * I.rim(x, z) && ok(x, z)) out.push([x, z]); }
    }
    return out;
  }
  /* ---------- 雲橋 ---------- */
  // 這一版最多開到第幾步的橋：最小可玩版本只開牧場橋。v0 老玩家讀檔會被 isleFromV0 換成 st 2、3、6，
  // 不能因此走到 W、B、S、M 這幾座只有空殼的島；isleStOpen（sky.js）把 st 壓在 ISLE_OPEN_MAX，開發者（isleDev('st', n)）與正式開放（ISLE_LIVE）照 st 開
  const devOn = () => typeof isDev === 'function' && isDev();
  function brOpen(k) { const B = M().bridges[k]; return B.open <= 1 || isleStOpen() >= B.open; }
  const stKey = () => ((S.sky && +S.sky.st) || 0) + (devOn() ? 100 : 0); // 每秒比對：st 或開發者身分（登入比開機晚）變了才重算
  function brPrep(k) {
    const B = M().bridges[k], pts = B.pts.map(p => new THREE.Vector3(p[0], p[2], p[1]));
    const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = cv.getLength(), n = Math.max(8, Math.ceil(L / .5)), S = cv.getSpacedPoints(n);
    const ds = L / n, s0 = (S[1].y - S[0].y) / ds, s1 = (S[n].y - S[n - 1].y) / ds;
    const d0 = S[1].clone().sub(S[0]).setY(0).normalize(), d1 = S[n].clone().sub(S[n - 1]).setY(0).normalize();
    const yAtL = l => { if (l <= 0) return S[0].y + s0 * l; if (l >= L) return S[n].y + s1 * (l - L); const f = l / ds, i = Math.min(n - 1, Math.floor(f)), t = f - i; return S[i].y + (S[i + 1].y - S[i].y) * t; };
    const pAtL = l => { if (l <= 0) return [S[0].x + d0.x * l, S[0].z + d0.z * l]; if (l >= L) return [S[n].x + d1.x * (l - L), S[n].z + d1.z * (l - L)]; const f = l / ds, i = Math.min(n - 1, Math.floor(f)), t = f - i; return [S[i].x + (S[i + 1].x - S[i].x) * t, S[i].z + (S[i + 1].z - S[i].z) * t]; };
    // 離 (x, z) 最近的中心線位置：只找 l 在 l0～l1 之間的那幾小段（0.5 m 一段）。回傳 [l, 距離]（寫進 out，不產生陣列）
    const nearL = (x, z, l0, l1, out) => {
      const i0 = Math.max(0, Math.floor(l0 / ds)), i1 = Math.min(n - 1, Math.ceil(l1 / ds)); let bd = Infinity, bl = 0;
      for (let i = i0; i <= i1; i++) {
        const a = S[i], b = S[i + 1], ex = b.x - a.x, ez = b.z - a.z, e2 = ex * ex + ez * ez || 1, u = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / e2));
        const qx = a.x + ex * u - x, qz = a.z + ez * u - z, d = qx * qx + qz * qz; if (d < bd) { bd = d; bl = (i + u) * ds; }
      }
      out[0] = bl; out[1] = Math.sqrt(bd); return out;
    };
    // 每個取樣點的有號曲率（水平面上，左轉為正，1/m）：前後各 1 m 的三點算外接圓
    const tk = new Float32Array(n + 1), h = Math.max(1, Math.round(1 / ds));
    for (let i = h; i <= n - h; i++) {
      const a = S[i - h], b = S[i], c = S[i + h], ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z;
      const den = Math.hypot(ux, uz) * Math.hypot(vx, vz) * Math.hypot(c.x - a.x, c.z - a.z); tk[i] = den > 1e-9 ? 2 * (ux * vz - uz * vx) / den : 0;
    }
    // 離最近的急彎（曲率 ≥ 1/WD.turnR）多遠（m）、那個急彎往哪邊轉（曲率帶正負）：往前後各找 WD.turnF 公尺
    const tD = new Float32Array(n + 1).fill(Infinity), tK = new Float32Array(n + 1), w = Math.round(WD.turnF / ds);
    for (let i = 0; i <= n; i++) for (let j = Math.max(0, i - w); j <= Math.min(n, i + w); j++) {
      if (Math.abs(tk[j]) < 1 / WD.turnR) continue; const dd = Math.abs(i - j) * ds; if (dd < tD[i] || (dd === tD[i] && Math.abs(tk[j]) > Math.abs(tK[i]))) { tD[i] = dd; tK[i] = tk[j]; }
    }
    const ix = l => Math.max(0, Math.min(n, Math.round(l / ds))), turnD = l => tD[ix(l)], kAtL = l => tK[ix(l)];
    const o = { k, B, L, n, S, ds, yAtL, pAtL, nearL, kAtL, turnD, hw: B.w / 2, open: brOpen(k), stone: k === 'stair' || k === 'cliff' };
    ST.br[k] = o; return o;
  }
  // 急彎（轉彎半徑 < WD.turnR）的內側：回傳 [內側雲邊的高度倍率 0～1, 這一點最遠可以離中線多遠]；不是急彎內側回 [1, 半寬]。
  // 人在折返處一定會切內側走，內側那道 0.5 m 的雲邊會把人擋住（崖壁步道的折返處）；內側是同一個彎的另一邊，不會掉下去。
  // 彎上（曲率夠大的那幾點）內側可以走到彎心（填平中間那個小洞）；出彎以後內側雲邊慢慢長回來（WD.turnIn～WD.turnF）
  const INR = [1, 0];
  function brInner(o, l, x, z) {
    INR[0] = 1; INR[1] = o.hw; if (l < 0 || l > o.L) return INR; const dd = o.turnD(l); if (!(dd <= WD.turnF)) return INR;
    const kk = o.kAtL(l), [cx, cz] = o.pAtL(l), [x2, z2] = o.pAtL(l + .3), tx = x2 - cx, tz = z2 - cz, tl = Math.hypot(tx, tz) || 1;
    if (((x - cx) * -tz + (z - cz) * tx) / tl * kk <= 0) return INR;
    INR[0] = sm(WD.turnIn, WD.turnF, dd); if (dd === 0) INR[1] = Math.max(o.hw, 1 / Math.abs(kk) + .15); return INR;
  }
  // 物理：切成 ~2 m 一段的直帶子（isleStrip），頭尾往島裡多伸 2.5 m。
  // 帶子只決定「哪裡有橋」的範圍；點的高度、離中心線多遠（雲邊）都看整條中心線上最近的那一點（只找這段前後 WD.nearW 公尺）。
  // 原本用「投影到這段直帶子上的比例」：轉彎時前後兩段重疊，同一個點兩段算出不同高度（崖壁步道的折返處差到 1.8 m），
  // 高的那段在 G 裡變成跨不上去的實心＝一道牆，走到轉彎就卡住；從上往下走則會踩到低的那段、掉下去
  function brWalk(o) {
    const m = Math.max(1, Math.ceil(o.L / WD.segL)), seg = o.L / m, hw = o.hw, u = ST.dipU.value, q = [0, 0];
    const rimF = l => sm(.2, WD.rimFade, l) * sm(.2, WD.rimFade, o.L - l);
    for (let j = 0; j < m; j++) {
      const la = j * seg - (j === 0 ? WD.ext : WD.ov), lb = (j + 1) * seg + (j === m - 1 ? WD.ext : WD.ov), len = lb - la;
      const [ax, az] = o.pAtL(la), [bx, bz] = o.pAtL(lb), dx = bx - ax, dz = bz - az, dl = Math.hypot(dx, dz) || 1;
      const isl = j === 0 ? ST.I[o.B.from] : j === m - 1 ? ST.I[o.B.to] : null; // 頭尾延長段：島面在的地方交給島（只補島緣的縫）
      // (t, s) → 這一點在中心線上的位置 l 與離中心線的距離（寫進 q）；頭尾延長段（中心線外）照直帶子算
      const at = (t, s) => {
        const lc = la + t * len; if (lc < 0 || lc > o.L) { q[0] = lc; q[1] = Math.abs(s); return q; }
        return o.nearL(ax + dx * t + s * dz / dl, az + dz * t - s * dx / dl, la - WD.nearW, lb + WD.nearW, q);
      };
      isleStrip(o.k, ax, az, bx, bz, hw, (t, s) => {
        if (!o.open) return null;
        const [l, d] = at(t, s), [rimK, dMax] = brInner(o, l, ax + dx * t + s * dz / dl, az + dz * t - s * dx / dl);
        if (d > dMax) return null; // 轉彎外側：直帶子比彎過去的橋面寬出來的那一角不算；急彎內側算到彎心（填平）
        let y = o.yAtL(l);
        if ((l < 0 || l > o.L) && isl && isl.top(ax + dx * t + s * dz / dl, az + dz * t - s * dx / dl) != null) return null;
        if (d > hw - WD.rimW && rimK > 0) y += WD.rimH * rimF(l) * rimK;
        if (u.w > 0) { const [cx, cz] = o.pAtL(l), ex = P.x - cx, ez = P.z - cz, dd = ex * ex + ez * ez; if (dd < 6) y -= u.w * Math.exp(-dd / WD.dipR); }
        return y;
      }, o.stone ? 'rock' : 'cloud', (t, s) => o.yAtL(at(t, s)[0]) - WD.botBr);
    }
  }
  // 畫面：通的橋＝一條軟雲帶（橫切面掃過中心線）＋兩側雲團；不通的＝一段一段斷開的雲
  function brGeo(o) {
    const hw = o.hw, parts = [], rd = seeded(Math.round(o.L * 100) + o.k.length * 7);
    const top = new THREE.Color(o.stone ? '#d8d4ce' : CLOUD_C[0]), side = new THREE.Color(o.stone ? '#c2bdb4' : CLOUD_C[1]), under = new THREE.Color(o.stone ? '#9c968c' : CLOUD_C[2]);
    if (!o.open) { // 斷開的雲：每段只剩一團、往下掉一點
      const nb = o.B.seg || Math.max(4, Math.round(o.L / 3.5));
      for (let i = 0; i < nb; i++) {
        if (i % 2 && rd() < .8) continue;
        const l = (i + .5) / nb * o.L, [x, z] = o.pAtL(l), y = o.yAtL(l) - .5 - rd() * 1.2;
        parts.push([new THREE.IcosahedronGeometry(1, 0), CLOUD_C[i % 3], M4(x + (rd() - .5), y, z + (rd() - .5), 0, rd() * 3, 0, 1.1 + rd() * .5, .45 + rd() * .2, 1 + rd() * .4)]);
        if (rd() < .6) parts.push([new THREE.IcosahedronGeometry(1, 0), CLOUD_C[(i + 1) % 3], M4(x + (rd() - .5) * 2, y - .3, z + (rd() - .5) * 2, 0, rd() * 3, 0, .6, .35, .6)]);
      }
      return parts.length ? mergeParts(parts, true) : null;
    }
    // 橫切面（側向 s、高度 dy）：雲邊、橋面、圓圓的底
    const prof = [[-hw - .25, -.25], [-hw - .05, WD.rimH + .02], [-hw + WD.rimW, WD.rimH - .02], [-hw + WD.rimW + .12, .02], [0, 0], [hw - WD.rimW - .12, .02], [hw - WD.rimW, WD.rimH - .02], [hw + .05, WD.rimH + .02], [hw + .25, -.25], [hw * .55, -.95], [0, -1.15], [-hw * .55, -.95]];
    const np = prof.length, l0 = -1, l1 = o.L + 1, rows = Math.ceil((l1 - l0) / (LOW ? 1.6 : .7)) + 1, pos = [], col = [], idx = []; // LOW 每 1.6 m 一圈（雲橋合成網格在 LOW 約 1.5 萬 → 1 萬三角形）
    for (let r = 0; r < rows; r++) {
      const l = l0 + (l1 - l0) * r / (rows - 1), [x, z] = o.pAtL(l), [x2, z2] = o.pAtL(l + .3), dx = x2 - x, dz = z2 - z, d = Math.hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d, y = o.yAtL(l);
      const rf = sm(.2, WD.rimFade, l) * sm(.2, WD.rimFade, o.L - l), on = l >= 0 && l <= o.L, kk = on ? o.kAtL(l) : 0, ik = on && o.turnD(l) <= WD.turnF ? sm(WD.turnIn, WD.turnF, o.turnD(l)) : 1;
      for (let p = 0; p < np; p++) {
        let [s, dy] = prof[p]; if (dy > .1) dy = .02 + (dy - .02) * rf * (s * kk > 0 ? ik : 1); // 急彎內側的雲邊收平、出彎慢慢長回來（和物理 brInner 一致）
        const wob = .05 * Math.sin(r * 1.7 + p * 2.1) + (dy < -.2 ? .12 * Math.sin(r * .9 + p) : 0);
        pos.push(x + nx * s, y + dy + wob, z + nz * s);
        const c = dy < -.2 ? under : Math.abs(s) > hw - WD.rimW ? side : top; col.push(c.r, c.g, c.b);
      }
    }
    for (let r = 0; r < rows - 1; r++) for (let p = 0; p < np; p++) { const a = r * np + p, b = r * np + (p + 1) % np, c = a + np, d = b + np; idx.push(a, c, b, b, c, d); }
    const g = triGeo(pos, col, idx, true);
    // 兩側的雲團與底下的垂雲
    const pk = LOW ? 1.2 : 1; // LOW：雲團隔 2.4 m、大一點
    for (let l = .6; l < o.L - .4; l += LOW ? 2.4 : 1.7) {
      const [x, z] = o.pAtL(l), [x2, z2] = o.pAtL(l + .3), dx = x2 - x, dz = z2 - z, d = Math.hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d, y = o.yAtL(l);
      const kk = o.kAtL(l), tight = o.turnD(l) < WD.turnIn;
      for (const sg of [-1, 1]) { const r1 = rd(), r2 = rd(), r3 = rd(); if (tight && sg * kk > 0) continue; parts.push([new THREE.IcosahedronGeometry(1, PD()), CLOUD_C[(l | 0) % 3], M4(x + nx * sg * (hw + .1), y + .15, z + nz * sg * (hw + .1), 0, r1 * 3, 0, (.75 + r2 * .3) * pk, .5, (.75 + r3 * .3) * pk)]); } // 急彎內側不放雲團（會落在彎心的路面上）
      if (rd() < .5) parts.push([new THREE.IcosahedronGeometry(1, PD()), CLOUD_C[2], M4(x, y - 1.2 - rd() * .4, z, 0, rd() * 3, 0, 1.1, .6, 1.1)]);
    }
    return cat([g, mergeParts(parts, true)]);
  }
  // 每座橋的網格各自留著（ST.brG），合成 1 個網格；狀態變了只重建那幾座，而且分在不同格做（LOW 全部同步重建要 19 ms，會卡一下）
  function brMake(o) { if (ST.brG[o.k]) ST.brG[o.k].dispose(); ST.brG[o.k] = brGeo(o); ST.brGO[o.k] = o.open; }
  function brSwap() {
    const geo = cat(Object.values(ST.brG).filter(Boolean), true);
    if (!ST.brMesh) { ST.brMesh = new THREE.Mesh(geo, ST.brMat); ST.brMesh.name = 'isleBridges'; ST.brMesh.frustumCulled = false; isleObj(ST.brMesh, { layer: 'sky', shadow: true }); }
    else { ST.brMesh.geometry.dispose(); ST.brMesh.geometry = geo; }
    if (W.r && W.r.shadowMap) W.r.shadowMap.needsUpdate = true;
  }
  // 開機：一座橋一格（jobBridges）；之後狀態變了：只重建「畫出來的樣子 ≠ 現在通不通」的那幾座（同時排兩個也沒關係：第二個發現都一樣就什麼都不做）
  function* jobBridges() { for (const o of Object.values(ST.br)) { brMake(o); yield; } brSwap(); ST.brDone = true; }
  function* jobBrUpd() { let any = false; for (const o of Object.values(ST.br)) if (ST.brGO[o.k] !== o.open) { brMake(o); any = true; yield; } if (any) brSwap(); }
  // S.sky.st 改變（跳步、讀檔、任務推進）：哪些橋通了（物理立刻跟著變）、橋的網格排進工作佇列重建、牌坊副字跟著換（計畫書 2.4.1）
  function stepRebuild() {
    let ch = false; for (const o of Object.values(ST.br)) { const v = brOpen(o.k); if (v !== o.open) { o.open = v; ch = true; } }
    ST.stSeen = stKey();
    if (ch && ST.brDone) queue('world:bridgeUpd', jobBrUpd, 2); // 開機的橋工作還沒跑完：它會照現在的 open 建，不用再排
    signSync();
    return ch;
  }

  /* ---------- 材質 ---------- */
  const EMI = new THREE.Color('#525c70'); // 雲的 emissive（白天）；env 依日夜調暗
  function mats() {
    ST.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 });
    // 雲海反光：下面是一整片白雲，朝下的面照不到太陽也不會黑成深藍（世界座標的法線越朝下、抬得越多）
    ST.mat.onBeforeCompile = sh => {
      sh.uniforms.uBounce = ST.bounceU;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBounce;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float dn = -(vec4(normal, 0.0) * viewMatrix).y; totalEmissiveRadiance += diffuseColor.rgb * uBounce * smoothstep(-.1, .9, dn); }');
    };
    ST.mat.customProgramCacheKey = () => 'isleRock';
    ST.cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: EMI }); // 雲：平滑、陰影面抬亮
    ST.brMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: EMI });
    ST.brMat.onBeforeCompile = sh => { // 腳下的橋面往下陷（和物理的 uDip 同一組數字）
      sh.uniforms.uDip = ST.dipU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uDip;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec2 dd = position.xz - uDip.xz; transformed.y -= uDip.w * exp(-dot(dd, dd) / 1.2) * step(uDip.y - 1.6, position.y) * step(position.y, uDip.y + .8); }');
    };
    ST.brMat.customProgramCacheKey = () => 'isleBridge';
    // 雲海：貼圖的白雲＋薄雲區、厚雲區（世界座標算不透明度）
    ST.seaTex = seaTexture();
    ST.seaMat = new THREE.MeshBasicMaterial({ color: '#ffffff', map: ST.seaTex, transparent: true, depthWrite: false, fog: true });
    const s = M().sea; ST.seaU.thin.value.set(s.thin.c[0], s.thin.c[1], s.thin.r, s.thin.op); ST.seaU.hole.value.set(s.hole.c[0], s.hole.c[1], s.hole.r, s.thin.edge);
    ST.seaMat.onBeforeCompile = sh => {
      sh.uniforms.uThin = ST.seaU.thin; sh.uniforms.uHole = ST.seaU.hole;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWP; uniform vec4 uThin; uniform vec4 uHole;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ float th = mix(uThin.w, 1.0, smoothstep(uThin.z - uHole.w, uThin.z, distance(vWP, uThin.xy))); th = max(th, 1.0 - smoothstep(uHole.z, uHole.z + 4.0, distance(vWP, uHole.xy))); diffuseColor.a *= th; }');
    };
    ST.seaMat.customProgramCacheKey = () => 'isleSea';
    ST.fallTex = fallTexture();
    ST.fallMat = new THREE.MeshBasicMaterial({ map: ST.fallTex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
    ST.silMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: .92, side: THREE.DoubleSide, toneMapped: false }); // 不套色調映射：不然被洗成一片白
    ST.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }); // 燈、晶石、月光草：不受光（夜裡看起來是亮的），env 依日夜調
    const fd = WD.fade[LOW ? 1 : 0];
    ST.grassMat = windMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }), .42, true, fd); // 和地面的草同一套擺動
    ST.flowerMat = windMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, flatShading: true, side: THREE.DoubleSide }), .3, false, fd);
    ST.flagMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
    ST.flagMat.onBeforeCompile = sh => { // 彩旗：沿旗面（本地 x＝離旗竿的距離）一波一波飄，每面旗的相位看它的位置
      sh.uniforms.uWind = W.wind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float fPh = instanceMatrix[3][0] * .7 + instanceMatrix[3][2] * 1.3;
        #else
          float fPh = 0.0;
        #endif
        transformed.z += sin(uWind * 5.0 - position.x * 4.0 + fPh) * .16 * position.x; transformed.y += sin(uWind * 3.1 - position.x * 3.0 + fPh) * .04 * position.x;`);
    };
    ST.flagMat.customProgramCacheKey = () => 'isleFlag';
    ST.mistTex = mistTexture();
    ST.mistMat = new THREE.PointsMaterial({ map: ST.mistTex, size: 1, sizeAttenuation: true, transparent: true, depthWrite: false, fog: true, color: '#ffffff' });
    ST.mistMat.onBeforeCompile = sh => { // 水霧：每顆 aM＝(速度, 相位, 往上飄幾 m, 大小)；飄到頂就從底下重來，淡入淡出
      sh.uniforms.uWind = W.wind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind; attribute vec4 aM; varying float vMA;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat mF = fract(uWind * aM.x + aM.y); transformed.y += mF * aM.z; vMA = sin(mF * 3.14159);')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * aM.w * (0.7 + 0.6 * mF);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMA;').replace('#include <alphatest_fragment>', 'diffuseColor.a *= vMA * .5;\n#include <alphatest_fragment>');
    };
    ST.mistMat.customProgramCacheKey = () => 'isleMist';
    // 開機暖機（計畫書 2.7）：帶對的屬性的小網格（瀑布要 4 個分量的頂點色），introPrewarm 的 compileAsync 會一起編；InstancedMesh、Points 各有自己的變體
    const tiny = n => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .01, 0, 0, 0, .01, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(3 * n).fill(1), n)); return g; };
    const hide = w => { w.visible = false; w.frustumCulled = false; w.layers.mask = 1 | 16 | 32 | 64; w.position.set(0, -500, 0); W.scene.add(w); };
    for (const [m, n] of [[ST.brMat, 3], [ST.seaMat, 3], [ST.fallMat, 4], [ST.silMat, 3], [ST.cloudMat, 3], [ST.glowMat, 3]]) hide(new THREE.Mesh(tiny(n), m));
    for (const m of [ST.grassMat, ST.flowerMat, ST.flagMat, ST.mat, ST.cloudMat]) { const im = new THREE.InstancedMesh(tiny(3), m, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color(1, 1, 1)); hide(im); }
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute([0, 0, 0, 1], 4)); hide(new THREE.Points(g, ST.mistMat)); }
  }
  function seaTexture() {
    const N = LOW ? 256 : 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), rd = seeded(404), k = N / 512;
    x.fillStyle = 'rgba(236,242,250,.84)'; x.fillRect(0, 0, N, N);
    const blob = (px, py, r, a, col) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N], [N, N], [-N, -N], [N, -N], [-N, N]]) { x.beginPath(); x.arc(px + ox, py + oy, r, 0, PI2); x.fill(); } };
    for (let i = 0; i < 90; i++) { const px = rd() * N, py = rd() * N, r = (30 + rd() * 70) * k; blob(px + 10 * k, py + 12 * k, r, .22, '176,192,218'); } // 雲谷的影子（偏藍灰）
    for (let i = 0; i < 260; i++) { const px = rd() * N, py = rd() * N, r = (14 + rd() * 56) * k; blob(px, py, r, .7, '255,255,255'); }  // 雲頂（亮白）
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function fallTexture() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'), rd = seeded(77);
    x.fillStyle = 'rgba(210,235,250,.55)'; x.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 40; i++) { const px = rd() * 64, w = 1 + rd() * 3, y0 = rd() * 128, h = 20 + rd() * 60; x.fillStyle = `rgba(255,255,255,${.45 + rd() * .5})`; x.fillRect(px, y0, w, h); x.fillRect(px, y0 - 128, w, h); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function mistTexture() { // 一顆軟軟的霧（中心白、邊緣透明）
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  /* ---------- 雲海、遠雲、雲山、碼頭雲、剪影（build 就建：便宜） ---------- */
  function buildSea() {
    const s = M().sea, r = LOW ? s.rLow : s.r;
    ST.sea = new THREE.Mesh(new THREE.CircleGeometry(r, LOW ? 40 : 56).rotateX(-Math.PI / 2), ST.seaMat);
    ST.sea.position.set(0, s.y, 0); ST.sea.renderOrder = -2; ST.sea.frustumCulled = false; ST.sea.name = 'isleSea'; ST.sea.userData.r = r;
    isleObj(ST.sea, { layer: 'heaven', shadow: false });
    // 遠雲：雲海上方一圈（離中心 120～420 m）＋彩虹大瀑布底的霧
    const N = LOW ? 8 : 16, rd = seeded(88), list = [], wh = new THREE.Color(1, 1, 1), bl = new THREE.Color('#e6edf8');
    for (let i = 0; i < N; i++) { const a = rd() * PI2, R = 120 + rd() * 300, sc = 6 + rd() * 10, y0 = s.y + rd() * 10; for (let j = 0; j < 3; j++) list.push({ x: Math.cos(a) * R + (j - 1) * sc * 1.3, y: y0 + (j === 1 ? sc * .25 : 0), z: Math.sin(a) * R + (rd() - .5) * sc, s: sc * (j === 1 ? 1.2 : .85), sx: 1.5, sy: .75, sz: 1.2, ry: rd() * 3, c: wh }); } // 一團三顆：中間高
    for (let i = 0; i < (LOW ? 3 : 5); i++) list.push({ x: -61 + (rd() - .5) * 8, y: 101 + rd() * 4, z: -25.5 + (rd() - .5) * 8, s: 3 + rd() * 2.5, sx: 1.4, sy: .7, sz: 1.2, ry: rd() * 3, c: wh });
    const sea = []; // 雲海的起伏、雲山：另一個 InstancedMesh（20 面的雲團就夠：鼓起的雲很扁、雲山遠又被霧吃掉一半）
    // 雲海的起伏：島群外圈一顆顆鼓起來的雲（80～260 m，不靠近工坊上空的薄雲區與熱氣球的上升軸）
    for (let i = 0; i < (LOW ? 14 : 28); i++) { const a = rd() * PI2, R = 80 + rd() * 180, sc = 5 + rd() * 7; sea.push({ x: Math.cos(a) * R, y: s.y - .7 + rd() * .5, z: Math.sin(a) * R, s: sc, sx: 1.7, sy: .32, sz: 1.3, ry: rd() * 3, c: i % 3 ? wh : bl }); }
    // 遠方的雲山：底下三顆寬的、中間兩顆、頂上一兩顆（霧吃掉一半，像遠山；LOW 的 far 比較近，放近一點）
    const NM = LOW ? 4 : 7, R0 = LOW ? 270 : 330, R1 = LOW ? 340 : 420;
    for (let i = 0; i < NM; i++) {
      const a = (i + .2 + rd() * .6) / NM * PI2, R = R0 + rd() * (R1 - R0), cx = Math.cos(a) * R, cz = Math.sin(a) * R, H = 26 + rd() * 30, W0 = 24 + rd() * 14, tx = -Math.sin(a), tz = Math.cos(a);
      for (let j = 0; j < 3; j++) { const o = (j - 1) * W0 * .8; sea.push({ x: cx + tx * o, y: s.y + 4, z: cz + tz * o, s: W0 * (j === 1 ? 1 : .75), sx: 1.2, sy: .55, sz: 1.0, ry: rd() * 3, c: bl }); }
      for (let j = 0; j < 2; j++) { const o = (j - .5) * W0 * .7; sea.push({ x: cx + tx * o, y: s.y + H * .5, z: cz + tz * o, s: W0 * .6, sx: 1.1, sy: .7, sz: 1.0, ry: rd() * 3, c: wh }); }
      sea.push({ x: cx + tx * W0 * .1, y: s.y + H * .85, z: cz + tz * W0 * .1, s: W0 * .42, sx: 1, sy: .8, sz: .95, ry: rd() * 3, c: wh });
      if (!LOW) sea.push({ x: cx - tx * W0 * .35, y: s.y + H * .7, z: cz - tz * W0 * .35, s: W0 * .38, sx: 1, sy: .75, sz: 1, ry: rd() * 3, c: wh });
    }
    const fg = new THREE.IcosahedronGeometry(1, PD()), cc = new THREE.Float32BufferAttribute(new Array(fg.attributes.position.count * 3).fill(1), 3); fg.setAttribute('color', cc);
    ST.far = instances(fg, ST.cloudMat, list, false); ST.far.name = 'isleFarClouds';
    isleObj(ST.far, { layer: 'heaven', shadow: false });
    { const g = new THREE.IcosahedronGeometry(1, 0); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(1), 3)); ST.cs = instances(g, ST.cloudMat, sea, false); ST.cs.name = 'isleCloudSea'; isleObj(ST.cs, { layer: 'heaven', shadow: false }); }
    // 碼頭雲：熱氣球站正上方（0＋5 層：地面看得到熱氣球鑽進去）
    const d = s.dock, parts = [], rd2 = seeded(91);
    for (let i = 0; i < (LOW ? 9 : 14); i++) { const a = rd2() * PI2, R = rd2() * d.r * .75, sc = 2.6 + rd2() * 3; parts.push([ICO(PD()), CLOUD_C[i % 3], M4(d.c[0] + Math.cos(a) * R, d.y0 + 3 + rd2() * (d.y1 - d.y0 - 5), d.c[1] + Math.sin(a) * R, 0, rd2() * 3, 0, sc * 1.4, sc * .7, sc * 1.2)]); }
    ST.dock = new THREE.Mesh(mergeParts(parts, true), ST.cloudMat); ST.dock.name = 'isleDockCloud'; isleObj(ST.dock, { layer: 'both5', shadow: false });
  }
  function buildSil() { // 六座島＋展望浮石，低面數，合成 1 個網格（約 2500 三角形）
    const gs = []; for (const id of [...ISLE_IDS, 'n']) gs.push(isleGeo(id, id === 'n' ? [8, 1, 2] : id === 'M' ? [24, 3, 4] : [22, 2, 4], true));
    const pos = [], col = [], tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b); };
    // 彩虹大瀑布的線（從地面看得到的白線，從西北溢口垂到雲海）
    const W0 = ST.I.W, th = Math.atan2((-24.4 - W0.cz) / W0.az, (-60 - W0.cx) / W0.ax), R = W0.rb(th), ex = W0.cx + Math.cos(th) * W0.ax * R + Math.cos(th) * .6, ez = W0.cz + Math.sin(th) * W0.az * R + Math.sin(th) * .6;
    const tx = -Math.sin(th) * 3.5, tz = Math.cos(th) * 3.5, wc = new THREE.Color('#eef6ff');
    const q = [[ex - tx, 149.4, ez - tz], [ex + tx, 149.4, ez + tz], [ex - tx * .25, 114, ez - tz * .25], [ex + tx * .25, 114, ez + tz * .25]]; // 從地面看：越往下越細、在雲海上方散掉（地面模式看不到雲海，不要畫到半空就截斷）
    tri(q[0], q[2], q[1], wc); tri(q[1], q[2], q[3], wc);
    // 垂下的根（從地面往上看是一條條細線）：十字交叉的兩片細三角形
    const rc = new THREE.Color(SIL_C.tip).multiplyScalar(.92);
    for (const id of ['P', 'R', 'W', 'B', 'M']) { const I = ST.I[id], rd = seeded(LOOK[id].seed * 3 + 1); for (let i = 0; i < 5; i++) { const t = rd() * PI2, f = .4 + rd() * .4, [ex2, ez2] = I.edge(t), x = I.cx + (ex2 - I.cx) * f, z = I.cz + (ez2 - I.cz) * f, y = I.under(f, t) + .3, L = 3 + rd() * 5, w = .35; tri([x - w, y, z], [x + w, y, z], [x, y - L, z], rc); tri([x, y, z - w], [x, y, z + w], [x, y - L, z], rc); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); gs.push(g);
    ST.silBase = cat(gs); // 不會變的部分留著；主題輪廓（灰雲、塔吊、博物館）跟著主線變時只重做那一小塊再接起來（themeStep）
    const tg = silTheme(); ST.sil = new THREE.Mesh(cat([ST.silBase, tg], true), ST.silMat); tg.dispose(); ST.sil.name = 'isleSil'; ST.sil.frustumCulled = false;
    isleObj(ST.sil, { layer: 'ground', shadow: false });
  }
  // 主線到哪：打贏過風暴王（灰雲散了）、開館（博物館模組在、st 8 或開館典禮進行中：塔吊收起來）、博物館蓋到哪（museum.api.stage：0～4）
  const skyClear = () => !!(S.sky && S.sky.boss && S.sky.boss.done);
  const musApi = () => ISLE.mod.museum && ISLE.mod.museum.api;
  function craneGone() { const m = musApi(); if (!m || !S.sky) return false; if (S.sky.st >= 8 || S.sky.fest >= 3) return true; try { return !!(m.cutting && m.cutting()); } catch (e) { return false; } }
  function musStage() { const m = musApi(); try { return m && m.stage ? +m.stage() || 0 : 0; } catch (e) { return 0; } }
  const silSigNow = () => (skyClear() ? 'c' : '-') + (craneGone() ? 'o' : '-') + musStage();
  // 剪影的主題輪廓：風暴台頭頂的灰雲、月光之巔的塔吊與博物館（照 museum.api.stage：1 地基、2 圓牆、3 以上穹頂）、彩虹瀑布島的樹冠
  function silTheme() {
    const parts = [], st = M().storm, dm = M().deco.M, dw = M().deco.W, stage = musStage();
    ST.silSig = silSigNow();
    if (!skyClear()) for (let i = 0; i < 3; i++) parts.push([ICO(0), ['#99a3bb', '#8d97b0', '#a6afc5'][i], M4(st.c[0] + (i - 1) * 6, 178 + (i % 2) * 2, st.c[1] + (i % 2 ? 3 : -2), 0, i, 0, 8, 2.6, 7)]);
    if (!craneGone()) { const [cx, cz, , hh] = dm.crane, y = ST.I.M.vis(cx, cz); parts.push([BOX(), SIL_C.tip, M4(cx, y + hh / 2, cz, 0, 0, 0, .9, hh, .9)]); const [sx, sz] = dm.site, a = Math.atan2(sz - cz, sx - cx); parts.push([BOX(), SIL_C.tip, M4(cx + Math.cos(a) * 2, y + hh, cz + Math.sin(a) * 2, 0, -a, 0, 10, .6, .6)]); }
    if (stage >= 1) { const [mx, mz, mr] = dm.site, y = ST.I.M.vis(mx, mz) - .2; // 博物館（sky-museum.js：圓牆半徑 8、高 6 m、穹頂半徑 8）
      parts.push([CYL(14), SIL_C.rim, M4(mx, y + (stage >= 2 ? 3.2 : .4), mz, 0, 0, 0, mr + .3, stage >= 2 ? 6.4 : .8, mr + .3)]);
      if (stage >= 3) parts.push([geo('hemi', () => new THREE.SphereGeometry(1, 14, 4, 0, PI2, 0, Math.PI / 2)), SIL_C.top, M4(mx, y + 6.3, mz, 0, 0, 0, mr + .2, mr + .2, mr + .2)]); }
    for (const [x, z, s] of dw.trees) { const y = ST.I.W.vis(x, z); parts.push([ICO(0), SIL_C.rim, M4(x, y + 3 * s, z, 0, 0, 0, 1.8 * s, 1.5 * s, 1.8 * s)]); }
    return mergeParts(parts);
  }

  /* ---------- 工作：L1（每座島一個網格：外形＋側面＋根與藤＋主題輪廓；雲另一個）、橋、瀑布與水霧、碎石、L2 ---------- */
  function* jobL1() {
    const lowK = LOW ? .55 : 1, gb = bag();
    for (const id of ISLE_IDS) {
      const r = LOOK[id].res, b = bag(), cb = bag(true), rd = seeded(LOOK[id].seed * 7 + 3);
      const res = rr => [Math.max(12, Math.round(rr[0] * lowK)), Math.max(2, Math.round(rr[1] * (LOW ? .7 : 1))), LOW ? Math.max(3, Math.round(rr[2] * .55)) : rr[2]];
      b.g.push(isleGeo(id, res(r), false, 'top')); yield; b.g.push(isleGeo(id, res(r), false, 'side')); if (id === 'P') b.g.push(isleGeo('n', res(LOOK.n.res), false)); // 展望浮石和雲港一起
      yield;
      hangParts(id, b, gb); if (id === 'P') hangParts('n', b, gb); yield* fl(b, 1);
      if (id === 'R') rimPuffs('R', LOW ? 26 : 36, cb, .5, 1.1);
      if (id === 'S') sCloud(cb);
      if (id === 'M') rimPuffs('M', LOW ? 10 : 18, cb, .2, .8);
      yield* fl(cb, 1);
      if (THEME[id]) yield* THEME[id](ST.I[id], b, cb, gb, rd);
      const m = new THREE.Mesh(cat(done(b)), ST.mat); m.name = 'isleL1:' + id; isleObj(m, { layer: 'sky', shadow: true }); ST.l1[id] = m; yield; // 每座島各自做視錐剔除（陰影那一趟只畫陰影範圍裡的島）
      const cg = done(cb); if (cg.length) { const c = new THREE.Mesh(cat(cg), ST.cloudMat); c.name = 'isleL1c:' + id; isleObj(c, { layer: 'sky', shadow: !LOW }); ST.l1c[id] = c; }
      yield;
    }
    const gg = done(gb); if (gg.length) { ST.l1g = new THREE.Mesh(cat(gg), ST.glowMat); ST.l1g.name = 'isleL1glow'; isleObj(ST.l1g, { layer: 'sky', shadow: false }); }
  }
  // 各島的主題輪廓（L1：遠處就看得到）
  const THEME = {
    *R(I, b, cb, gb, rd) { // 雲朵灌木（一團團白，從雲港就看得到）
      for (const [x, z, s] of M().deco.R.bushes.slice(0, LOW ? 5 : 8)) bush(cb, x, I.vis(x, z) - .05, z, s, rd);
      yield* fl(cb, 1);
    },
    *W(I, b, cb, gb, rd) { // 彩虹瀑布島：三棵雲樹、霧池水面、泉台石盆、觀虹石、池邊的石頭、灌木
      const dw = M().deco.W, wm = M().isles.W, v = (x, z) => I.vis(x, z);
      for (const [x, z, s] of dw.trees) tree(b, x, v(x, z) - .05, z, s, ['#8fd3b0', '#a7e0c0', '#7cc59f'], rd);
      { const [px, pz, py, pr] = wm.pool; b.g.push(discGeo(v, px, pz, pr - .2, LOW ? 14 : 22, '#bfeaf8', '#8fd0ea', 0, py + .22)); } // 水面（比池底高 0.22 m：走得進去、淹到腳踝）
      { const [qx, qz, qy] = wm.spring; b.p.push([new THREE.TorusGeometry(1.25, .3, 5, LOW ? 10 : 14), '#d2d8de', M4(qx, qy + .14, qz, Math.PI / 2, 0, 0)]); b.g.push(discGeo(v, qx, qz, 1.05, 10, '#d7f3fc', '#a5e3f5', 0, qy + .26)); isleCol(qx, qz, 1.55, qy - .3, qy + .45); }
      { const [sx, sz] = dw.stone, y = v(sx, sz); b.p.push([ROCK(1), '#ddd8cf', M4(sx, y + .45, sz, 0, .4, 0, .62, .6, .45)]); isleCol(sx, sz, .55, y - .3, y + .9); } // 觀虹石（刻字由任務模組貼）
      { const [px, pz, , pr] = wm.pool; for (const a of [.9, 1.5, 2.3, -1.3, -.5, .25]) { const x = px + Math.cos(a) * (pr + .9), z = pz + Math.sin(a) * (pr + .9); if (I.top(x, z) == null) continue; rock(b, x, v(x, z) - .05, z, .35 + rd() * .35, rd, '#cdd5d8'); } }
      for (let i = 0, k = 0; i < 40 && k < (LOW ? 3 : 5); i++) { const th = rd() * PI2, f = Math.sqrt(rd()) * .82, x = I.cx + Math.cos(th) * I.ax * f, z = I.cz + Math.sin(th) * I.az * f; if (Math.hypot(x - wm.pool[0], z - wm.pool[1]) < 8 || Math.hypot(x - wm.view[0], z - wm.view[1]) < 4 || Math.hypot(x - wm.spring[0], z - wm.spring[1]) < 6 || dw.trees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 2.5) || polyNear(x, z, 3) || Math.hypot(x + 59, z + 8) < 5) continue; bush(cb, x, v(x, z) - .05, z, .8 + rd() * .4, rd); k++; }
      yield* fl(b, 1); yield* fl(cb, 1);
    },
    *B(I, b, cb, gb, rd) { // 風鈴島：崖壁上的 8 個風鈴架（從崖面伸出來的木架、垂下風鈴管）、崖頂大風鈴、譜架、回音洞
      const db = M().deco.B, v = (x, z) => I.vis(x, z), tube = ['#e5e7eb', '#f4d58d', '#bfdbfe', '#fbcfe8'];
      const chimes = (x, y, z, n) => { for (let k = 0; k < n; k++) { const ox = (k - (n - 1) / 2) * .22, L = .45 + ((k * 7) % 5) * .1; b.p.push([SEG(3), tube[k % 4], M4(x + ox, y - .1 - L / 2, z, 0, 0, 0, .035, L, .035)]); } b.p.push([BOX(), WOOD[0], M4(x, y, z, 0, 0, 0, (n - 1) * .22 + .3, .05, .16)]); };
      for (const [x, z, y] of db.chimes) {
        const yt = y + 3.2; let zc = null;
        if (v(x, z) < yt - 3.6) for (let zz = z; zz > z - 14; zz -= .2) if (v(x, zz) >= yt - .2) { zc = zz; break; }
        if (zc == null) { const g = v(x, z); for (const s of [-1, 1]) { b.p.push([CYL(5), WOOD[2], M4(x + s * .9, (g + yt) / 2, z, 0, 0, 0, .07, yt - g, .07)]); if (g > y - .6) isleCol(x + s * .9, z, .12, g - .3, yt); } b.p.push([BOX(), WOOD[1], M4(x, yt, z, 0, 0, 0, 2.1, .12, .12)]); chimes(x - .45, yt - .06, z, 3); chimes(x + .45, yt - .06, z, 3); continue; } // 站在地上的架子
        b.p.push([BOX(), WOOD[1], M4(x, yt, zc + .55, 0, 0, 0, .14, .14, 1.5)], [SEG(4), WOOD[2], segM(x, yt - 1.1, zc - .05, x, yt - .05, zc + .95, .05)]); // 從崖面伸出來的橫木＋斜撐
        chimes(x, yt - .07, zc + 1.05, LOW ? 2 : 4);
      }
      yield* fl(b, 1);
      { const [x, z] = db.bell, y = v(x, z); for (const s of [-1, 1]) { b.p.push([BOX(), WOOD[2], M4(x + s * 1.4, y + 1.6, z, 0, 0, 0, .2, 3.2, .2)]); isleCol(x + s * 1.4, z, .18, y - .3, y + 3.2); }
        b.p.push([BOX(), WOOD[1], M4(x, y + 3.25, z, 0, 0, 0, 3.3, .22, .26)], [CONE(4), '#8a6a8a', M4(x, y + 3.7, z, 0, Math.PI / 4, 0, 2.4, .7, .6)], [CYL(12), '#d4a24c', M4(x, y + 2.15, z, 0, 0, 0, .62, 1.1, .62)], [new THREE.CylinderGeometry(.62, .85, .25, 12), '#c99536', M4(x, y + 1.5, z)], [SPH(), '#d4a24c', M4(x, y + 2.7, z, 0, 0, 0, .62, .3, .62)], [CYL(5), '#6b4d33', M4(x, y + 1.25, z, 0, 0, 0, .08, .5, .08)]);
        isleCol(x, z, .9, y + .9, y + 3); } // 崖頂大風鈴（吊在框上、離地 1.4 m）
      { const [x, z] = db.stand, y = v(x, z); b.p.push([CYL(5), WOOD[2], M4(x, y + .55, z, 0, 0, 0, .04, 1.1, .04)], [BOX(), '#f5ecd7', M4(x, y + 1.15, z + .05, -.6, 0, 0, .55, .38, .03)], [BOX(), WOOD[1], M4(x, y + 1.0, z + .14, 0, 0, 0, .58, .04, .08)]); } // 譜架（樂譜朝南，由任務模組貼字）
      { const [x, z] = db.cave, y = v(x, z); b.p.push([ROCK(2), '#b9a587', M4(x - 1.3, y + .9, z, 0, .3, 0, 2.2, 2.0, 2.4)], [CYL(10), '#2a2438', M4(x - .02, y + .95, z, 0, 0, Math.PI / 2, .95, .06, .7)]); isleCol(x - 1.3, z, 1.9, y - .3, y + 2.6); } // 回音洞：岩丘＋朝東的黑洞口
      for (let i = 0, k = 0; i < 40 && k < (LOW ? 3 : 6); i++) { const x = 36 + rd() * 22, z = -21 + rd() * 9; if (I.top(x, z) == null || Math.hypot(x - db.bell[0], z - db.bell[1]) < 3.5 || Math.hypot(x - db.cave[0], z - db.cave[1]) < 4 || polyNear(x, z, 2.5)) continue; rock(b, x, v(x, z) - .05, z, .3 + rd() * .4, rd, '#cdbb9c'); k++; }
      yield* fl(b, 1);
    },
    *S(I, b, cb, gb, rd) { // 風暴台：4 個雲丘掩體、風暴鈴、頭頂一團灰雲
      const st = M().storm, v = (x, z) => I.vis(x, z);
      for (const [x, z] of st.cover) { const y = v(x, z); isleCol(x, z, st.coverR, y - .3, y + st.coverH); } // 掩體的雲團在 sCloud（L1 雲網格）
      { const [x, z] = st.bell, y = v(x, z); b.p.push([CYL(6), WOOD[2], M4(x, y + 1.3, z, 0, 0, 0, .09, 2.6, .09)], [BOX(), WOOD[1], M4(x, y + 2.55, z, 0, 0, 0, .9, .1, .12)], [CYL(10), '#a9b3c9', M4(x + .3, y + 2.2, z, 0, 0, 0, .2, .4, .2)], [SPH(), '#a9b3c9', M4(x + .3, y + 2.42, z, 0, 0, 0, .2, .12, .2)], [CONE(4), '#64748b', M4(x, y + 2.85, z, 0, Math.PI / 4, 0, .8, .45, .3)]); isleCol(x, z, .2, y - .3, y + 2.6); } // 風暴鈴
      // 頭頂的灰雲（風暴台的招牌輪廓；在風暴王的空域上方）：自己一個網格（原點在雲的中心），打贏風暴王那一刻在 themeStep 散開、拿掉（boss.md 5.15.1）
      if (!skyClear()) { const gp = []; for (let i = 0; i < (LOW ? 6 : 11); i++) { const a = rd() * PI2, r = rd() * 9, sc = 3.2 + rd() * 3.5; gp.push([ICO(PD()), ['#9aa3b8', '#8a93a9', '#b3bbcd'][i % 3], M4(Math.cos(a) * r, rd() * 4 - 2, Math.sin(a) * r, 0, rd() * 3, 0, sc * 1.4, sc * .5, sc * 1.2)]); }
        const g = new THREE.Mesh(mergeParts(gp, true), ST.cloudMat); g.position.set(st.c[0], 179, st.c[1]); g.name = 'isleGreyCloud'; isleObj(g, { layer: 'sky', shadow: !LOW }); ST.grey = g; }
      yield* fl(cb, 1); yield* fl(b, 1);
    },
    *M(I, b, cb, gb, rd) { // 月光之巔：博物館工地（地基、圓牆、鷹架、穹頂骨架、塔吊）、舊工棚、材料架、月光草地、風柱落點的雲花
      const dm = M().deco.M, v = (x, z) => I.vis(x, z), [mx, mz, mr] = dm.site, mon = (a, r) => [mx + Math.sin(a) * r, mz - Math.cos(a) * r]; // 方位角（0＝北）→ 世界座標
      const own = !!ISLE.mod.museum; // 博物館模組（sky-museum.js）在：地基、圓牆、門柱、鷹架、穹頂骨架由它依步數長出來（看見才演），這裡不建固定的工地
      if (!own) b.g.push(discGeo(v, mx, mz, mr + .5, LOW ? 16 : 24, '#e7e4ee', '#d4d0de', .05));
      const HH = own ? [] : [6, 6, 5.2, 4.1, 3, 2.2, 1.4, 2.6, 4.4, 6, 6, 6, 5, 3.6, 2.4, 1.2, 0, 0, 3.8, 6], seg = PI2 * mr / 20; // 20 段圓牆：有的砌到 6 m、有的才一半；入口（306°）那兩段還沒砌
      for (let i = 0; i < 20; i++) { const a = (i + .5) / 20 * PI2, h = HH[i]; if (!h) continue; const [x, z] = mon(a, mr), y = v(x, z) - .1;
        b.p.push([BOX(), i % 2 ? '#ece7f3' : '#e2dcec', M4(x, y + h / 2, z, 0, -a, 0, seg + .06, h, .42)]); if (h < 5.5) b.p.push([BOX(), '#d9cfbf', M4(x, y + h + .12, z, 0, -a + .1, 0, seg * .4, .24, .38)]); // 還沒砌完的那幾段上面堆著幾塊石磚
        for (const o of [-.33, 0, .33]) { const [cx2, cz2] = [x + Math.cos(a) * seg * o, z + Math.sin(a) * seg * o]; isleCol(cx2, cz2, .45, y - .3, y + h); } }
      for (const az of own ? [] : [288, 324]) { const [x, z] = mon(az * Math.PI / 180, mr), y = v(x, z); b.p.push([BOX(), '#f3eff8', M4(x, y + 3.3, z, 0, -az * Math.PI / 180, 0, .7, 6.6, .7)]); isleCol(x, z, .5, y - .3, y + 6.6); } // 入口兩根門柱
      yield* fl(b, 1);
      { const ring = [], R2 = mr + 1.1; for (let az = 0; az <= (own ? -1 : 240); az += 30) { if (Math.abs(az - 30) < 12) continue; const [x, z] = mon(az * Math.PI / 180, R2); ring.push([x, z, v(x, z)]); } // 鷹架：外圍一圈柱子、兩層橫桿、上層鋪木板（避開塔吊那一側）
        ring.forEach(([x, z, y], k) => { b.p.push([CYL(4), '#c9b8a0', M4(x, y + 3.4, z, 0, 0, 0, .07, 6.8, .07)]); isleCol(x, z, .14, y - .3, y + 6.8); const n = ring[k + 1]; if (!n) return; const [x2, z2] = n;
          for (const hh of [2.4, 4.8]) b.p.push([SEG(4), '#b7a68d', segM(x, y + hh, z, x2, y + hh, z2, .05)]); b.p.push([SEG(4), '#b7a68d', segM(x, y + .3, z, x2, y + 4.7, z2, .04)]);
          const a = Math.atan2(z2 - z, x2 - x), L = Math.hypot(x2 - x, z2 - z); b.p.push([BOX(), WOOD[0], M4((x + x2) / 2, y + 4.86, (z + z2) / 2, 0, -a, 0, L, .06, .45)]); });
      }
      yield* fl(b, 1);
      if (!own) { const y = M().isles.M.y + 6; for (const [ry, arc] of [[0, Math.PI], [Math.PI / 2, Math.PI], [Math.PI / 4, Math.PI / 2], [-Math.PI / 4, Math.PI * .7]]) b.p.push([new THREE.TorusGeometry(mr, .13, 4, LOW ? 8 : 14, arc), '#d7dde8', M4(mx, y, mz, 0, ry, 0)]); b.p.push([new THREE.TorusGeometry(1.0, .14, 4, 10), '#c3cad8', M4(mx, y + mr - .05, mz, Math.PI / 2, 0, 0)]); } // 穹頂骨架（兩根整條、兩根半條）
      if (!craneGone()) { const kb = own ? bag() : b, [cx, cz, jl, hh] = dm.crane, y = v(cx, cz), a = Math.atan2(mz - cz, mx - cx), dx = Math.cos(a), dz = Math.sin(a), top = y + hh; // 開館之後（博物館模組在、st ≥ 8）塔吊拆了，不建也不擋；博物館模組在時塔吊自己一個網格（原點在塔腳），開館典禮那一刻在 themeStep 收起來、拿掉碰撞；塔吊：黃色塔身（每 2 m 一圈深色帶）、往工地伸的吊臂、配重臂、塔頂、拉索、吊鉤吊著一塊石磚
        kb.p.push([BOX(), '#f2c14e', M4(cx, y + hh / 2, cz, 0, 0, 0, .8, hh, .8)]); for (let h = 2; h < hh; h += 2) kb.p.push([BOX(), '#d9a83a', M4(cx, y + h, cz, 0, 0, 0, .86, .14, .86)]);
        kb.p.push([BOX(), '#f2c14e', M4(cx + dx * jl / 2, top, cz + dz * jl / 2, 0, -a, 0, jl + .8, .5, .5)], [BOX(), '#f2c14e', M4(cx - dx * 2.2, top, cz - dz * 2.2, 0, -a, 0, 4.4, .45, .45)], [BOX(), '#9aa3b2', M4(cx - dx * 4, top - .55, cz - dz * 4, 0, -a, 0, 1.1, 1.0, 1.0)]);
        kb.p.push([BOX(), '#f8fafc', M4(cx + dx * .9, top - .8, cz + dz * .9, 0, -a, 0, 1.0, .9, .9)], [CONE(4), '#f2c14e', M4(cx, top + 1.3, cz, 0, Math.PI / 4, 0, .6, 2.3, .6)]);
        kb.p.push([SEG(3), '#475569', segM(cx, top + 2.3, cz, cx + dx * jl, top + .2, cz + dz * jl, .03)], [SEG(3), '#475569', segM(cx, top + 2.3, cz, cx - dx * 4.3, top + .2, cz - dz * 4.3, .03)]);
        const hx = cx + dx * (jl - .6), hz = cz + dz * (jl - .6); kb.p.push([BOX(), '#334155', M4(hx, top - .35, hz, 0, -a, 0, .5, .2, .4)], [SEG(3), '#334155', segM(hx, top - .4, hz, hx, top - 2.4, hz, .025)], [new THREE.TorusGeometry(.15, .04, 4, 8, Math.PI * 1.4), '#334155', M4(hx, top - 2.55, hz)], [BOX(), '#d9cfbf', M4(hx, top - 2.95, hz, 0, -a, 0, .9, .45, .45)]);
        const col = isleCol(cx, cz, .6, y - .3, top + 2);
        if (own) { const g = cat(done(kb)); g.translate(-cx, -y, -cz); const k = new THREE.Mesh(g, ST.mat); k.position.set(cx, y, cz); k.userData.y0 = y; k.userData.h = hh + 3.5; k.name = 'isleCrane'; isleObj(k, { layer: 'sky', shadow: true }); ST.crane = k; ST.craneCol = col; } }
      yield* fl(b, 1);
      { const [x, z, az] = dm.shed, a = az * Math.PI / 180, ux = Math.sin(a), uz = -Math.cos(a), vx = Math.sin(a - Math.PI / 2), vz = -Math.cos(a - Math.PI / 2), ry = Math.atan2(-uz, ux), y = v(x, z); // 舊工棚：沿 126°／306° 長 6 m、開口朝 36°、屋簷 2.4 m、補丁帆布頂
        const P2 = (u, w) => [x + ux * u + vx * w, z + uz * u + vz * w];
        for (const [u, w, h] of [[-2.9, 1.9, 2.4], [2.9, 1.9, 2.4], [-2.9, -1.9, 2.0], [2.9, -1.9, 2.0]]) { const [px, pz] = P2(u, w); b.p.push([BOX(), '#8b7355', M4(px, v(px, pz) + h / 2, pz, 0, ry, 0, .16, h, .16)]); isleCol(px, pz, .15, y - .3, y + h); }
        { const [bx2, bz2] = P2(0, -1.95); b.p.push([BOX(), '#9c8468', M4(bx2, y + 1.0, bz2, 0, ry, 0, 5.9, 2.0, .1)]); for (const o of [-2, 0, 2]) { const [cx2, cz2] = P2(o, -1.95); isleCol(cx2, cz2, .7, y - .3, y + 2); } }
        b.p.push([BOX(), '#d6c49a', MY(x, y + 2.28, z, ry, Math.atan2(.4, 4.2), 6.5, .07, 4.6)], [BOX(), '#c2ad80', MY(...P2(-1.4, .4).flatMap((q, i) => i ? [y + 2.36, q] : [q]), ry, Math.atan2(.4, 4.2), 1.2, .02, 1.0)], [BOX(), '#e3d6b6', MY(...P2(1.8, -.8).flatMap((q, i) => i ? [y + 2.27, q] : [q]), ry, Math.atan2(.4, 4.2), .9, .02, .8)]);
        b.p.push([BOX(), '#a07850', M4(x, y + .8, z, 0, ry, 0, 1.6, .08, .8)]); for (const [u, w] of [[-.7, .32], [.7, .32], [-.7, -.32], [.7, -.32]]) { const [px, pz] = P2(u, w); b.p.push([BOX(), WOOD[2], M4(px, y + .39, pz, 0, ry, 0, .07, .78, .07)]); } isleCol(x, z, .75, y - .3, y + .85); // 桌子（鐵盒與藍圖由任務模組放）
      }
      { const [x, z] = dm.rack, a = dm.shed[2] * Math.PI / 180, ux = Math.sin(a), uz = -Math.cos(a), ry = Math.atan2(-uz, ux), y = v(x, z); // 材料架：4 × 0.5 × 1.4 m，三層板，放木料與石磚
        for (const u of [-1.95, 0, 1.95]) b.p.push([BOX(), WOOD[2], M4(x + ux * u, y + .7, z + uz * u, 0, ry, 0, .08, 1.4, .5)]);
        for (const h of [.15, .7, 1.25]) b.p.push([BOX(), WOOD[0], M4(x, y + h, z, 0, ry, 0, 4, .06, .5)]);
        b.p.push([BOX(), '#c9a46b', M4(x - ux * .8, y + .9, z - uz * .8, 0, ry, 0, 1.6, .3, .3)], [BOX(), '#d9cfbf', M4(x + ux * 1.0, y + .38, z + uz * 1.0, 0, ry, 0, 1.2, .38, .38)]);
        for (const u of [-1.6, -.5, .5, 1.6]) isleCol(x + ux * u, z + uz * u, .45, y - .3, y + 1.4); }
      yield* fl(b, 1);
      { const [gx, gz, gr] = dm.grass; for (let i = 0; i < (LOW ? 12 : 26); i++) { const a = rd() * PI2, r = Math.sqrt(rd()) * gr, x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r, y = v(x, z); b.p.push([CYL(3), '#7aa38a', M4(x, y + .14, z, 0, 0, 0, .012, .28, .012)]); gb.p.push([geo('oct', () => new THREE.OctahedronGeometry(1, 0)), ['#dbeafe', '#e0e7ff', '#f5f3ff'][i % 3], M4(x, y + .31, z, 0, rd() * 3, 0, .06, .05, .06)]); } } // 月光草地：夜裡發光的小花
      { const [lx, lz, lr] = dm.land; for (let i = 0; i < 14; i++) { const a = i / 14 * PI2, x = lx + Math.cos(a) * lr, z = lz + Math.sin(a) * lr; cb.p.push([ICO(0), CLOUD_C[i % 2], M4(x, v(x, z) + .07, z, 0, a, 0, .2, .12, .2)]); } } // 風柱落點：一圈白色小雲花
      yield* fl(b, 1); yield* fl(cb, 1);
    },
  };
  // 一條瀑布：從 (x, z) 的島緣、yTop 落到 yBot，寬 w；往外（nx, nz）微微拋出去。頂點色 RGBA：上面濃、下面淡
  function fallGeo(x, z, nx, nz, yTop, yBot, w, aBot, pos, col, uv, idx) {
    const tx = -nz, tz = nx, H = yTop - yBot, rows = [[0, 0], [.7, .5], [1.1, 1.6], [1.5, Math.min(6, H * .3)], [1.9, H]], b = pos.length / 3;
    rows.forEach(([o, dy], r) => {
      const a = r === rows.length - 1 ? aBot : r === 0 ? .7 : .85;
      for (const s of [-1, 1]) { pos.push(x + nx * o + tx * s * w / 2 * (1 + r * .06), yTop - dy, z + nz * o + tz * s * w / 2 * (1 + r * .06)); col.push(1, 1, 1, a); uv.push(s < 0 ? 0 : w / 3, dy / 4); }
    });
    for (let r = 0; r < rows.length - 1; r++) { const a = b + r * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  function* jobFalls() {
    const pos = [], col = [], uv = [], idx = [], em = []; // em：水霧的發射點 [x, y, z, 半徑, 顆數, 往上飄幾 m, 大小]
    const add = (id, th, yBot, w, aBot) => { const I = ST.I[id], R = I.rb(th), x = I.cx + Math.cos(th) * I.ax * R, z = I.cz + Math.sin(th) * I.az * R, nx0 = Math.cos(th) * I.az, nz0 = Math.sin(th) * I.ax, l = Math.hypot(nx0, nz0), nx = nx0 / l, nz = nz0 / l, yTop = I.vis(x, z) - .1;
      fallGeo(x, z, nx, nz, yTop, yBot, w, aBot, pos, col, uv, idx); em.push([x + nx * .7, yTop - .6, z + nz * .7, w * .45, LOW ? 1 : 3, 1.2, 1.1 + w * .25]); return [x + nx * 1.9, z + nz * 1.9]; };
    const wm = M().isles.W;
    { const W0 = ST.I.W, [bx, bz] = add('W', Math.atan2((-24.4 - W0.cz) / W0.az, (-60 - W0.cx) / W0.ax), 100, 7, .55); em.push([bx, 100.6, bz, 4.5, LOW ? 5 : 10, 6, 8]); } // 大瀑布：西北溢口 → 雲海（底下一團大霧）
    fallGeo(-47.5, -21.3, 0, 1, wm.spring[2] - .1, wm.pool[2], 2.5, .5, pos, col, uv, idx); em.push([-47.5, wm.pool[2] + .25, -19.8, 1.3, LOW ? 3 : 6, 2.6, 2.6]); // 上瀑布：泉台 → 霧池
    { const [px, pz, py, pr] = wm.pool; em.push([px, py + .35, pz, pr * .8, LOW ? 6 : 14, 4.5, 4.4]); } // 霧池的霧（map.md 2.9.3：半徑 9 m、到 y 156）
    add('W', .4, 128, 1.4, 0); add('W', -.9, 132, 1.0, 0);
    add('R', 2.6, 122, 1.6, 0); add('R', 1.9, 126, 1.1, 0); // 雲朵牧場：西南、南邊各一條細水
    add('M', 4.3, 150, 1.4, 0); add('B', 3.0, 141, 1.0, 0); // 月光之巔、風鈴島西側
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    ST.falls = new THREE.Mesh(g, ST.fallMat); ST.falls.name = 'isleFalls'; ST.falls.renderOrder = 2; isleObj(ST.falls, { layer: 'sky', shadow: false });
    yield;
    // 水霧（一個 Points）：每顆在發射點附近，慢慢往上飄、淡入淡出（著色器 isleMist）
    const rd = seeded(707), mp = [], mm = [];
    for (const [x, y, z, r, n, up, sz] of em) for (let k = 0; k < n; k++) { const a = rd() * PI2, rr = Math.sqrt(rd()) * r; mp.push(x + Math.cos(a) * rr, y + rd() * .3, z + Math.sin(a) * rr); mm.push(.05 + rd() * .07, rd(), up * (.6 + rd() * .5), sz * (.7 + rd() * .6)); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setAttribute('aM', new THREE.Float32BufferAttribute(mm, 4));
    ST.mist = new THREE.Points(mg, ST.mistMat); ST.mist.name = 'isleMist'; ST.mist.renderOrder = 3; ST.mist.frustumCulled = false; isleObj(ST.mist, { layer: 'sky', shadow: false });
  }
  // 漂浮碎石：島的四周、底下慢慢浮的帶草小石頭（一個 InstancedMesh，step 每格更新）；避開橋、碼頭、熱氣球上升軸、下山跳台底下、上升氣流
  function* jobDebris() {
    const list = [], ex = [[17.7, 20, 9], [13, 27.6, 8]];
    for (const id of ['P', 'R', 'W', 'B', 'M']) {
      const I = ST.I[id], rd = seeded(LOOK[id].seed * 5 + 9), n = LOW ? 3 : 7, tint = new THREE.Color(LOOK[id].st[0]).lerp(new THREE.Color('#ffffff'), .35);
      for (let i = 0, k = 0; i < n * 5 && k < n; i++) {
        const th = rd() * PI2, R = I.rb(th) * (1.1 + rd() * .32), x = I.cx + Math.cos(th) * I.ax * R, z = I.cz + Math.sin(th) * I.az * R, y = I.y - 2.5 - rd() * (I.y - I.tip) * .65;
        if (polyNear(x, z, 4) || ex.some(([a, c, r]) => Math.hypot(x - a, z - c) < r) || Object.values(M().drafts).some(d => Math.hypot(x - d.c[0], z - d.c[1]) < d.r + 3 && y > d.y0 - 6 && y < d.y1 + 2)) continue;
        list.push({ x, y, z, s: .35 + rd() * (k < 2 ? 1.1 : .55), ry: rd() * 6, rx: (rd() - .5) * .35, ph: rd() * 6, f: .35 + rd() * .3, amp: .15 + rd() * .25, w: (rd() - .5) * .12, c: tint }); k++;
      }
    }
    const g = mergeParts([[ROCK(0), '#e4ded6', M4(0, 0, 0, 0, 0, 0, 1, .8, 1)], [CONE(6), '#a8d68a', M4(0, .66, 0, 0, .3, 0, .85, .3, .85)]]);
    const im = new THREE.InstancedMesh(g, ST.mat, list.length); im.name = 'isleDebris'; im.frustumCulled = false;
    list.forEach((o, i) => im.setColorAt(i, o.c)); ST.deb = { im, list }; debStep(0); isleObj(im, { layer: 'sky', shadow: false });
    yield;
  }
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _q2 = new THREE.Quaternion();
  function debStep(t) { const d = ST.deb; if (!d) return; for (let i = 0; i < d.list.length; i++) { const o = d.list[i]; _e.set(o.rx, o.ry + t * o.w, 0); _q2.setFromEuler(_e); _p.set(o.x, o.y + Math.sin(t * o.f + o.ph) * o.amp, o.z); _s.setScalar(o.s); _m.compose(_p, _q2, _s); d.im.setMatrixAt(i, _m); } d.im.instanceMatrix.needsUpdate = true; }

  // 牌坊：兩根柱、橫樑、頂上雲團（az＝字面朝向，柱子沿字面的左右）；柱子有碰撞
  function gateParts(parts, x, z, y, az, w = 1.9, cloudParts = parts) {
    const a = az * Math.PI / 180, nx = Math.sin(a), nz = -Math.cos(a), tx = -nz, tz = nx, ry = Math.atan2(-tz, tx);
    for (const s of [-1, 1]) { const px = x + tx * s * w, pz = z + tz * s * w; parts.push([new THREE.CylinderGeometry(.16, .2, 3.1, 7), WOOD[2], M4(px, y + 1.55, pz)]); isleCol(px, pz, .24, y - .4, y + 3); }
    parts.push([new THREE.BoxGeometry(w * 2 + .8, .22, .3), WOOD[0], M4(x, y + 2.75, z, 0, ry, 0)]);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) cloudParts.push([new THREE.IcosahedronGeometry(1, 1), CLOUD_C[i], M4(x + tx * s * (w + .1 * i), y + 3.1 + .12 * i, z + tz * s * (w + .1 * i), 0, i, 0, .5, .32, .42)]); // 柱頂的雲團：招牌在兩柱中間的上方，不被擋
  }
  // 那座島的牌子（ISLE_MAP.signs）：textSprite（木頭招牌），32 m 外淡掉
  const SIGN_BR = { gateB1: 'b1', gateB2: 'b2' }; // 牌坊副字「雲橋還沒修好」：那座橋通了就拿掉
  const signSub = s => { const o = ST.br[SIGN_BR[s.id]]; return o && o.open ? '' : (s.sub || ''); };
  function mkSign(s) { const sub = signSub(s), sp = textSprite(s.text, '#3b2f5c', sub); sp.position.set(s.at[0], s.at[2], s.at[1]); sp.scale.multiplyScalar(s.s || 1); sp.userData.far = WD.signFar; sp.userData.sub = sub; sp.name = 'isleSign:' + s.id; ST.sg[s.id] = sp; return sp; }
  function signs(isle, grp) { for (const s of M().signs) if (s.isle === isle) grp.add(mkSign(s)); }
  function signSync() { // stepRebuild：副字變了的牌子換一張（舊的連貼圖一起釋放、從 W.labels 拿掉）
    for (const s of M().signs) {
      const sp = ST.sg[s.id]; if (!sp || !sp.parent || sp.userData.sub === signSub(s)) continue;
      const g = sp.parent; dropObj(sp); const n = mkSign(s); g.add(n); isleObj(n, { layer: 'sky', isle: s.isle, lod: 2 }); n.castShadow = n.receiveShadow = false;
    }
  }
  // 招牌的木樁：在字的正後方 0.15 m、頂端藏在牌子後面（不擋字）；字底離地不到 0.2 m 的（掛在山壁上）不立樁
  function signPost(b, s, v) { const a = s.az * Math.PI / 180, x = s.at[0] - Math.sin(a) * .15, z = s.at[1] + Math.cos(a) * .15, g = v(x, z), h = s.at[2] - .15 - g; if (h <= .2) return; b.p.push([CYL(5), WOOD[2], M4(x, g + h / 2, z, 0, 0, 0, .075, h, .075)]); isleCol(x, z, .12, g - .3, g + h); }
  // L2 群組收尾：結構投影；小東西、草、花、旗子、燈、牌子不投影（陰影那一趟省三角形）
  function l2Done(id, grp) {
    isleObj(grp, { layer: 'sky', isle: id, lod: 2, shadow: true });
    grp.traverse(c => { if (c.isSprite) c.castShadow = c.receiveShadow = false; else if (c.userData.noCast) c.castShadow = false; });
    // 草、花、小東西：LOW 時只有腳下那座畫（附近那座的 L2 只留結構、雲、發光、牌子，見 lodStep）
    grp.userData.lite = grp.children.filter(c => /^isleL2(grass|flowers|fine):/.test(c.name));
    grp.visible = (ISLE.on || ISLE_BAND > 0) && ISLE.lod[id] === 2; ST.l2[id] = grp;
  }
  // 把 L2 的幾個袋子變成網格加進群組：結構 b（投影）、小東西 f、雲 cb、發光 gb、草、花、旗子（InstancedMesh）
  function* l2Meshes(id, grp, b, f, cb, gb, flat, grass, flowers, flags) {
    const add = (g, mat, nm, noCast) => { if (!g) return; const m = new THREE.Mesh(g, mat); m.name = nm + id; if (noCast) m.userData.noCast = 1; grp.add(m); };
    const bg = done(b); if (bg.length) add(cat(bg), ST.mat, 'isleL2mesh:'); yield;
    const fg = [...done(f), ...flat]; if (fg.length) add(cat(fg), ST.mat, 'isleL2fine:', 1); yield;
    const cg = done(cb); if (cg.length) add(cat(cg), ST.cloudMat, 'isleL2clouds:', 1);
    const gg = done(gb); if (gg.length) add(cat(gg), ST.glowMat, 'isleL2glow:', 1); yield;
    const inst = (list, g, mat, nm) => { if (!list.length) return; const im = instances(g, mat, list, false); im.name = nm + id; im.userData.noCast = 1; grp.add(im); };
    // 草叢：LOW 每叢 3 片葉（一般 5 片）
    inst(grass, geo('tuft', () => tuftGeo(LOW ? 3 : 5, .46, 9)), ST.grassMat, 'isleL2grass:');
    // 小花（鬱金香形）：細莖＋兩片往外斜的細葉＋上寬下窄的五角花杯（側面看是 V 字形，不會像傘或蘑菇）＋杯口的花心（偏黃，乘上花色後比花瓣深一點）
    inst(flowers, geo('flower', () => mergeParts([[new THREE.CylinderGeometry(.012, .016, .27, 3, 1, true), '#9fd08a', M4(0, .135, 0)], [new THREE.CylinderGeometry(.068, .02, .12, 5), '#ffffff', M4(0, .32, 0)], [new THREE.OctahedronGeometry(.026, 0), '#ffe680', M4(0, .38, 0)], [new THREE.OctahedronGeometry(1, 0), '#8cc878', M4(.03, .08, 0, 0, 0, -.45, .022, .085, .008)], [new THREE.OctahedronGeometry(1, 0), '#9fd08a', M4(-.026, .065, .01, 0, .3, .5, .02, .07, .008)]])), ST.flowerMat, 'isleL2flowers:');
    inst(flags, geo('pennant', () => { const pos = [], idx = []; for (let i = 0; i <= 4; i++) { const x = i / 4, h = .5 * (1 - x) + .02; pos.push(x, h, 0, x, -h, 0); } for (let i = 0; i < 4; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }), ST.flagMat, 'isleL2flags:');
  }
  const grassItem = (x, y, z, rd) => ({ x, y: y - .03, z, s: .75 + rd() * .6, ry: rd() * 6, c: [new THREE.Color(1, 1, 1), new THREE.Color(1.06, 1.04, .9), new THREE.Color(.92, 1, .96)][rd() * 3 | 0] });
  // 花色比彩旗的粉彩飽和一點：花頭小、又常在陰影面，太淡會看起來灰灰的像圖釘
  const FLOWER_C = ['#f9a8d4', '#fde047', '#fdba74', '#c4b5fd', '#ffffff', '#93c5fd', '#fb7185'];
  const flowerItem = (x, y, z, rd) => ({ x, y: y - .02, z, s: .8 + rd() * .45, ry: rd() * 6, c: new THREE.Color(FLOWER_C[rd() * FLOWER_C.length | 0]) });
  // 一串彩旗：繩子從 a 垂到 b（中間下垂 sag），每 0.5 m 掛一面小三角旗（往下垂、跟著風飄）
  function bunting(f, flags, ax, ay, az, bx, by, bz, sag, k0 = 0) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / .5)), ry = Math.atan2(-(bz - az), bx - ax), P2 = t => [ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t];
    for (let i = 0; i < n; i++) { const p0 = P2(i / n), p1 = P2((i + 1) / n); f.p.push([SEG(3), '#efe3cf', segM(...p0, ...p1, .014)]); const q = P2((i + .5) / n); flags.push({ x: q[0], y: q[1] - .02, z: q[2], ry, rz: -Math.PI / 2, s: 1, sx: .3, sy: .24, sz: 1, c: new THREE.Color(PAST[(i + k0) % PAST.length]) }); }
  }
  // 小屋（雲港小倉庫、牧場小屋）：石台基、木框牆（門那面留門洞、裝一扇關著的門）、山牆、兩片屋頂、屋脊、窗與花箱、煙囪、門邊的燈、門前台階、屋脊上的雲；整棟一個碰撞盒
  function cottage(o, v, b, f, cb, gb, rd) {
    const { x, z, w, d, ridge, door, win } = o, H = o.H || 2.1, gh = o.gh || 1.0, t = .16, hw = w / 2, hd = d / 2;
    const cs = [[x - hw, z - hd], [x + hw, z - hd], [x - hw, z + hd], [x + hw, z + hd]].map(([a, c]) => v(a, c)), gy = Math.min(...cs), y = Math.max(...cs) + .06;
    b.p.push([BOX(), '#bdb5a8', M4(x, (gy - .3 + y) / 2, z, 0, 0, 0, w + .14, y - gy + .3, d + .14)]); // 石台基（斜坡上低的那邊露出來）
    const SD = { n: [x, z - hd, 0, -1, w], s: [x, z + hd, 0, 1, w], w: [x - hw, z, -1, 0, d], e: [x + hw, z, 1, 0, d] };
    for (const [k, [cx, cz, nx, nz, L]] of Object.entries(SD)) {
      const along = nz !== 0, wx = cx - nx * t / 2, wz = cz - nz * t / 2, piece = (off, len, yy, hh, col = o.wall) => b.p.push([BOX(), col, M4(wx + (along ? off : 0), yy, wz + (along ? 0 : off), 0, 0, 0, along ? len : t, hh, along ? t : len)]);
      if (k !== door) { piece(0, L, y + H / 2, H); continue; }
      const dw = .9, dh = 1.8, sd = (L - dw) / 2; piece(-(dw / 2 + sd / 2), sd, y + H / 2, H); piece(dw / 2 + sd / 2, sd, y + H / 2, H); piece(0, dw, y + dh + (H - dh) / 2, H - dh);
      b.p.push([BOX(), '#8b5e3c', M4(wx, y + dh / 2, wz, 0, 0, 0, along ? dw - .04 : .06, dh - .02, along ? .06 : dw - .04)], [SPH(), '#f4d58d', M4(cx + nx * .03 + (along ? .28 : 0), y + .95, cz + nz * .03 + (along ? 0 : .28), 0, 0, 0, .045, .045, .045)]); // 關著的門、門把
      gb.p.push([BOX(), '#ffe7a3', M4(cx + nx * .14 + (along ? .75 : 0), y + 1.95, cz + nz * .14 + (along ? 0 : .75), 0, 0, 0, .16, .22, .16)]); b.p.push([CONE(4), '#3f3a4a', M4(cx + nx * .14 + (along ? .75 : 0), y + 2.13, cz + nz * .14 + (along ? 0 : .75), 0, Math.PI / 4, 0, .17, .12, .17)]); // 門邊的燈
      const gd = v(cx + nx * .7, cz + nz * .7), rise = y - gd; o.step = 0;
      if (rise > .18) { const n = Math.ceil(rise / .2); for (let i = 1; i <= n; i++) { const top = y - rise * i / (n + 1), dd = .2 + (i - 1) * .3; b.p.push([BOX(), WOOD[1], M4(cx + nx * dd, (top + gd - .2) / 2, cz + nz * dd, 0, 0, 0, along ? 1.1 : .3, top - gd + .2, along ? .3 : 1.1)]); } o.step = .2 + n * .3; } // 門前台階
    }
    for (const [a, c] of [[x - hw, z - hd], [x + hw, z - hd], [x - hw, z + hd], [x + hw, z + hd]]) b.p.push([BOX(), WOOD[2], M4(a, y + H / 2, c, 0, 0, 0, .2, H + .04, .2)]); // 角柱
    b.p.push([BOX(), WOOD[1], M4(x, y + H, z, 0, 0, 0, w + .1, .12, d + .1)]);
    // 山牆＋屋頂（兩片斜板，屋簷往外 0.3 m）＋屋脊
    const sp = ridge === 'x' ? hd : hw, ang = Math.atan2(gh, sp), Ls = (sp + .3) / Math.cos(ang), mid = (sp + .3) / 2;
    b.p.push([GABLE(), o.wall, ridge === 'x' ? M4(x, y + H, z, 0, 0, 0, w, gh, d) : M4(x, y + H, z, 0, Math.PI / 2, 0, d, gh, w)]);
    for (const s of [-1, 1]) { const yc = y + H + gh - mid * Math.tan(ang) + .06 * Math.cos(ang);
      b.p.push(ridge === 'x' ? [BOX(), o.roof, M4(x, yc, z + s * (mid + .06 * Math.sin(ang)), s * ang, 0, 0, w + .44, .1, Ls)] : [BOX(), o.roof, M4(x + s * (mid + .06 * Math.sin(ang)), yc, z, 0, 0, -s * ang, Ls, .1, d + .44)]); }
    b.p.push([BOX(), o.trim, ridge === 'x' ? M4(x, y + H + gh + .06, z, 0, 0, 0, w + .5, .12, .2) : M4(x, y + H + gh + .06, z, 0, 0, 0, .2, .12, d + .5)]);
    for (let i = 0; i < 2; i++) cb.p.push([ICO(PD()), CLOUD_C[i], M4(x + (ridge === 'x' ? (i - .5) * w * .5 : 0), y + H + gh + .2, z + (ridge === 'x' ? 0 : (i - .5) * d * .5), 0, i, 0, .5, .3, .42)]); // 屋脊上兩團小雲
    { const [cx, cz] = o.chim || [x + hw * .45, z + hd * .45]; b.p.push([BOX(), '#c98b7a', M4(cx, y + H + gh * .55 + .3, cz, 0, 0, 0, .34, gh * .9 + .6, .34)], [BOX(), '#9c6b5e', M4(cx, y + H + gh + .62, cz, 0, 0, 0, .44, .1, .44)]); } // 煙囪
    { const [cx, cz, nx, nz, L] = SD[win], along = nz !== 0, X = cx + nx * .03, Z = cz + nz * .03; // 窗（木框、淡藍玻璃、十字窗櫺）＋底下花箱
      b.p.push([BOX(), WOOD[2], M4(X, y + 1.3, Z, 0, 0, 0, along ? .9 : .06, .8, along ? .06 : .9)], [BOX(), '#cfe8f7', M4(X + nx * .02, y + 1.3, Z + nz * .02, 0, 0, 0, along ? .72 : .04, .62, along ? .04 : .72)], [BOX(), WOOD[2], M4(X + nx * .04, y + 1.3, Z + nz * .04, 0, 0, 0, along ? .05 : .03, .62, along ? .03 : .05)], [BOX(), WOOD[2], M4(X + nx * .04, y + 1.3, Z + nz * .04, 0, 0, 0, along ? .72 : .03, .05, along ? .03 : .72)]);
      b.p.push([BOX(), '#a0703f', M4(cx + nx * .18, y + .78, cz + nz * .18, 0, 0, 0, along ? .95 : .26, .2, along ? .26 : .95)]);
      for (let i = 0; i < 5; i++) f.p.push([ICO(0), PAST[i], M4(cx + nx * .18 + (along ? (i - 2) * .17 : 0), y + .93, cz + nz * .18 + (along ? 0 : (i - 2) * .17), 0, i, 0, .07, .07, .07)], [CONE(3), '#7cb562', M4(cx + nx * .2 + (along ? (i - 2) * .17 + .07 : 0), y + .92, cz + nz * .2 + (along ? 0 : (i - 2) * .17 + .07), 0, i, 0, .05, .14, .05)]); }
    const [dx0, dz0] = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[door], st = o.step || 0;
    isleCol(x, z, .1, gy - .3, y + H + gh, { box: [x - hw - .08 + Math.min(0, dx0) * st, z - hd - .08 + Math.min(0, dz0) * st, x + hw + .08 + Math.max(0, dx0) * st, z + hd + .08 + Math.max(0, dz0) * st] });
    return y;
  }
  // 小倉庫、木箱、木桶、麻袋
  function crate(b, x, y, z, s, ry) { b.p.push([BOX(), '#c79a64', M4(x, y + s / 2, z, 0, ry, 0, s, s, s)], [BOX(), '#8b6544', M4(x, y + s / 2, z, 0, ry, 0, s * 1.03, s * .14, s * 1.03)], [BOX(), '#8b6544', M4(x, y + s / 2, z, 0, ry, 0, s * .14, s * 1.03, s * 1.03)]); }
  function barrel(b, x, y, z, r, h) { b.p.push([CYL(7), '#b07a46', M4(x, y + h / 2, z, 0, 0, 0, r, h, r)], [geo('hoop', () => new THREE.CylinderGeometry(1, 1, 1, 7, 1, true)), '#5b4636', M4(x, y + h * .22, z, 0, 0, 0, r * 1.04, .05, r * 1.04)], [GEO.hoop, '#5b4636', M4(x, y + h * .78, z, 0, 0, 0, r * 1.04, .05, r * 1.04)]); } // 木桶：桶身＋兩圈鐵箍
  function sack(f, x, y, z, ry) { f.p.push([SPH(), '#e2cf9f', M4(x, y + .2, z, 0, ry, 0, .3, .24, .26)], [SPH(), '#e2cf9f', M4(x, y + .45, z, 0, ry, 0, .14, .1, .13)], [CYL(5), '#a0703f', M4(x, y + .38, z, 0, 0, 0, .1, .04, .1)]); }
  function coil(f, x, y, z) { f.p.push([new THREE.TorusGeometry(.2, .05, 4, 10), '#d6b98c', M4(x, y + .05, z, Math.PI / 2, 0, 0)], [new THREE.TorusGeometry(.12, .045, 4, 8), '#cdb07f', M4(x, y + .12, z, Math.PI / 2, 0, 0)]); }
  // 路燈：灰柱、發光的燈、燈罩（碰撞＝柱）
  function lamp(b, gb, x, z, y) { b.p.push([CYL(6), '#4b5563', M4(x, y + 1.4, z, 0, 0, 0, .085, 2.8, .085)], [CONE(6), '#374151', M4(x, y + 3.25, z, 0, 0, 0, .34, .25, .34)], [CYL(6), '#374151', M4(x, y + 2.72, z, 0, 0, 0, .14, .08, .14)]); gb.p.push([ICO(0), '#fde68a', M4(x, y + 2.95, z, 0, 0, 0, .27, .27, .27)]); isleCol(x, z, .14, y - .3, y + 3); }
  // 一段木圍欄：兩端與中間每 ≤ 1.3 m 一根柱、上下兩條橫木；每 0.5 m 一個碰撞（0.95 m 高、跳得過）
  function fenceLine(b, v, x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 1.3)), ry = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = v(x, z); b.p.push([BOX(), WOOD[2], M4(x, y + .47, z, 0, ry, 0, .12, .95, .12)]);
      if (i < n) { const t2 = (i + 1) / n, x2 = x0 + (x1 - x0) * t2, z2 = z0 + (z1 - z0) * t2, y2 = v(x2, z2), l = Math.hypot(x2 - x, z2 - z); for (const h of [.42, .82]) b.p.push([BOX(), WOOD[0], M4((x + x2) / 2, (y + y2) / 2 + h, (z + z2) / 2, 0, ry, Math.atan2(y2 - y, l), l + .06, .08, .06)]); } }
    for (let l = 0; l <= L; l += .5) { const x = x0 + (x1 - x0) * l / L, z = z0 + (z1 - z0) * l / L, y = v(x, z); isleCol(x, z, .1, y - .3, y + .95); }
  }

  // 雲港 L2：碼頭棧橋、下山跳台、牌坊、廣場、小路、路燈、信箱、雲朵商店、小倉庫、攤位、貨箱、旗子、邊緣矮木欄、展望浮石的長椅、灌木、石頭、草與花
  const PIER = { hw: 1.1, y: 120.45, z0: 33.0 }; // 棧橋：半寬、面高、往島裡伸到哪（z）
  function pierWalk() { // 棧橋、下山跳台的表面（build 就登記：讀檔時人可能站在上面）
    const [[ax, az], [bx, bz]] = M().station.pier, y = PIER.y, px = z => ax + (bx - ax) * (z - az) / (bz - az), [jx, jz] = M().spots.P.jump;
    isleStrip('P', px(PIER.z0), PIER.z0, bx, bz, PIER.hw, () => y, 'wood', () => y - WD.botBr);
    isleStrip('P', 16.4, jz, jx, jz, .7, () => y, 'wood', () => y - WD.botBr);
  }
  function* jobP() {
    const sp = M().spots.P, dc = M().deco.P, I = ST.I.P, v = (x, z) => I.vis(x, z), grp = new THREE.Group(); grp.name = 'isleL2:P';
    const b = bag(), f = bag(), cb = bag(true), gb = bag(), flat = [], flags = [], grass = [], flowers = [], rd = seeded(311);
    // 碼頭棧橋（北緣伸出去）：木板、縱樑、橫樑、頭端封板、兩側欄杆（西側在跳台那段留口）、柱間垂繩、底下斜撐、三盞燈、甲板上的繩圈
    const [[ax, az], [bx, bz]] = M().station.pier, y = PIER.y, px = z => ax + (bx - ax) * (z - az) / (bz - az), rails = [], pr = Math.atan2(bx - ax, bz - az), lampAt = [];
    for (let z = bz; z <= PIER.z0 - .3; z += .55) b.p.push([BOX(), ((z * 2) | 0) % 2 ? WOOD[0] : WOOD[1], M4(px(z), y - .06, z, 0, 0, 0, PIER.hw * 2, .12, .5)]);
    { const zm = (bz + PIER.z0) / 2; for (const s of [-1, 1]) b.p.push([BOX(), WOOD[2], M4(px(zm) + s * .78, y - .22, zm, 0, pr, 0, .14, .2, PIER.z0 - bz)]); }
    for (let z = bz + .5; z < PIER.z0 - .3; z += 2.1) b.p.push([BOX(), WOOD[2], M4(px(z), y - .36, z, 0, 0, 0, 2.0, .12, .16)]);
    b.p.push([BOX(), WOOD[1], M4(px(bz), y - .04, bz - .03, 0, 0, 0, PIER.hw * 2 + .12, .22, .14)]);
    for (const s of [-1, 1]) {
      const posts = []; for (let z = bz + .1; z <= az + .2; z += 1.16) { if (s < 0 && z > 26.7 && z < 28.5) continue; posts.push(z); }
      for (const z of posts) { const x = px(z) + s * (PIER.hw - .08); if (z === posts[0] || (s > 0 && Math.abs(z - 27.78) < .1)) { lampAt.push([x, z, s]); continue; } b.p.push([CYL(6), WOOD[2], M4(x, y + .45, z, 0, 0, 0, .075, 1.0, .075)]); }
      const segs = s < 0 ? [[bz + .1, 26.8], [28.4, az + .2]] : [[bz + .1, az + .2]];
      for (const [z0, z1] of segs) { const zz = (z0 + z1) / 2; b.p.push([BOX(), WOOD[0], M4(px(zz) + s * (PIER.hw - .08), y + .92, zz, 0, pr, 0, .09, .09, z1 - z0)]); for (let z = z0; z <= z1; z += .5) rails.push([px(z) + s * (PIER.hw - .08), z]); }
      for (let i = 0; i < posts.length - 1; i++) { const z0 = posts[i], z1 = posts[i + 1]; if (z1 - z0 > 1.3) continue; const x0 = px(z0) + s * (PIER.hw - .08), x1 = px(z1) + s * (PIER.hw - .08), xm = (x0 + x1) / 2, zq = (z0 + z1) / 2; f.p.push([SEG(4), '#d6b98c', segM(x0, y + .52, z0, xm, y + .4, zq, .025)], [SEG(4), '#d6b98c', segM(xm, y + .4, zq, x1, y + .52, z1, .025)]); }
      for (const z of [bz + .4, 27.0]) b.p.push([CYL(5), WOOD[2], M4(px(z) + s * (PIER.hw - .3), y - 1.6, z + .9, -.5, 0, 0, .09, 3.2, .09)]);
    }
    for (const [x, z] of rails) isleCol(x, z, .1, y - .3, y + .95);
    for (const [x, z] of lampAt) { b.p.push([CYL(6), WOOD[2], M4(x, y + 1.0, z, 0, 0, 0, .075, 2.0, .075)], [BOX(), '#3f3a4a', M4(x, y + 1.99, z, 0, 0, 0, .26, .04, .26)], [CONE(4), '#3f3a4a', M4(x, y + 2.37, z, 0, Math.PI / 4, 0, .23, .16, .23)]); gb.p.push([BOX(), '#ffe7a3', M4(x, y + 2.15, z, 0, 0, 0, .19, .3, .19)]); }
    coil(f, px(25.1) + .55, y, 25.1);
    { const e0 = lampAt.find(l => l[2] > 0 && l[1] < 25), e1 = lampAt.find(l => l[2] > 0 && l[1] > 27); if (e0 && e1) { bunting(f, flags, e0[0], y + 2.05, e0[1], e1[0], y + 2.05, e1[1], .28); bunting(f, flags, e1[0], y + 2.05, e1[1], 19.2, 120.25 + 2.95, 29.5, .3, 3); } } // 沿東側欄杆的彩旗（西側不掛：會擋到「往下・工坊」牌）
    // 下山跳台（棧橋西側往西伸出 3 m）
    const [jx, jz] = sp.jump; b.p.push([BOX(), WOOD[1], M4((16.45 + jx) / 2, y - .06, jz, 0, 0, 0, 16.45 - jx, .12, 1.4)]); // 木板接到棧橋木板（x 16.42）：中間不留看得到的縫（物理的 strip 從 16.4 開始）
    b.p.push([BOX(), WOOD[2], M4(jx + .05, y + .1, jz, 0, 0, 0, .14, .3, 1.4)]);
    // 「往下・工坊」牌的木樁：牌子立在島上（跳台尖端南邊、欄杆內），照一般牌子取地面高度
    { const d = M().signs.find(s => s.id === 'down'); if (d) signPost(b, d, v); }
    yield* fl(b, 1); yield* fl(f, 1);
    // 牌坊：雲港、雲朵牧場（往牧場橋）、風鈴島（往雲橋①）
    gateParts(b.p, 17.5, 29.5, 120.25, 0, 1.7, cb.p);
    gateParts(b.p, 2.5, 43, v(2.5, 43) - .05, 90, 1.9, cb.p);
    gateParts(b.p, 24.8, 34.2, v(24.8, 34.2) - .05, 234, 1.9, cb.p);
    // 廣場（石板圓）與小路：取樣表面高度、往上 4～5 cm；到小倉庫、攤位的踏石
    const path = (x0, z0, x1, z1, w) => { const pos = [], col = [], idx = [], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 1.2)), dx = (x1 - x0) / L, dz = (z1 - z0) / L, c1 = new THREE.Color(STONE[0]), c2 = new THREE.Color(STONE[1]); for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; for (const s of [-1, 1]) { const xx = x - dz * s * w / 2, zz = z + dx * s * w / 2, k = i % 2 ? c1 : c2; pos.push(xx, v(xx, zz) + .04, zz); col.push(k.r, k.g, k.b); } } for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } return triGeo(pos, col, idx); };
    flat.push(discGeo(v, 14, 42, 5.5, 24, STONE[0], STONE[1], .05), path(17.2, 31.8, 14.6, 37.2, 2.4), path(9, 42.5, 3.2, 43, 2.4), path(18.5, 39.2, 25.5, 33.8, 2.0), path(19.5, 42, 18.2, 42, 1.6));
    const stones = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); for (let l = .3; l < L; l += .72) { const t = l / L, x = x0 + (x1 - x0) * t + (rd() - .5) * .25, z = z0 + (z1 - z0) * t + (rd() - .5) * .25; f.p.push([CYL(7), STONE[(l * 3 | 0) % 2], M4(x, v(x, z) + .02, z, 0, rd() * 3, 0, .3, .07, .25)]); } };
    stones(17.6, 46.6, 21.0, 48.5); stones(10.4, 46.0, 9.4, 47.3);
    // 路燈（廣場南緣＋兩盞）、信箱
    lamp(b, gb, sp.lamp[0], sp.lamp[1], v(sp.lamp[0], sp.lamp[1])); for (const [x, z] of dc.lamps) lamp(b, gb, x, z, v(x, z));
    const [mx, mz] = sp.mail, my = v(mx, mz); b.p.push([CYL(5), WOOD[2], M4(mx, my + .5, mz, 0, 0, 0, .05, 1.0, .05)], [BOX(), '#60a5fa', M4(mx, my + 1.15, mz, 0, .8, 0, .5, .38, .36)], [BOX(), '#f87171', M4(mx + .2, my + 1.35, mz + .1, 0, 0, 0, .06, .2, .04)]); isleCol(mx, mz, .25, my - .3, my + 1.4);
    yield* fl(b, 1); yield* fl(f, 1); yield* fl(cb, 1);
    // 雲朵商店：小屋 x 19.5～24.5、z 40～44，門在西面（z 41.2～42.8 留口）；牆有碰撞。窗（南北牆）、花箱、門框、條紋雨棚、門口兩個花盆、煙囪、門邊的燈
    { const x0 = 19.5, x1 = 24.5, z0 = 40, z1 = 44, y0 = v(22, 42) - .05, h = 2.6, t = .2, cw = '#f8fafc', trim = '#bfdbfe';
      b.p.push([BOX(), cw, M4((x0 + x1) / 2, y0 + h / 2, z0 + t / 2, 0, 0, 0, x1 - x0, h, t)], [BOX(), cw, M4((x0 + x1) / 2, y0 + h / 2, z1 - t / 2, 0, 0, 0, x1 - x0, h, t)], [BOX(), cw, M4(x1 - t / 2, y0 + h / 2, (z0 + z1) / 2, 0, 0, 0, t, h, z1 - z0)]);
      b.p.push([BOX(), cw, M4(x0 + t / 2, y0 + h / 2, (z0 + 41.2) / 2, 0, 0, 0, t, h, 41.2 - z0)], [BOX(), cw, M4(x0 + t / 2, y0 + h / 2, (42.8 + z1) / 2, 0, 0, 0, t, h, z1 - 42.8)], [BOX(), cw, M4(x0 + t / 2, y0 + 2.1 + (h - 2.1) / 2, 42, 0, 0, 0, t, h - 2.1, 1.6)]);
      b.p.push([BOX(), trim, M4((x0 + x1) / 2, y0 + h + .1, (z0 + z1) / 2, 0, 0, 0, x1 - x0 + .6, .2, z1 - z0 + .6)], [BOX(), trim, M4((x0 + x1) / 2, y0 + .08, (z0 + z1) / 2, 0, 0, 0, x1 - x0 + .06, .16, z1 - z0 + .06)]);
      for (let i = 0; i < 9; i++) cb.p.push([ICO(PD()), CLOUD_C[i % 3], M4(x0 + 1.6 + (i % 3) * 1.5, y0 + h + .55 + (i % 2) * .15, z0 + .7 + Math.floor(i / 3) * 1.3, 0, i, 0, 1.25, .6, .95)]); // 屋頂的雲往後（東）放：前緣在 x 19.85 之後，不擋門上的「雲朵商店」牌
      b.p.push([BOX(), '#e0c08a', M4(20.7, y0 + .45, 42, 0, 0, 0, .4, .9, 2.4)]); // 櫃台
      for (let i = 0; i < 6; i++) b.p.push([BOX(), i % 2 ? '#fff1f2' : '#fb7185', M4(x0 - .45, y0 + 2.25, 41.25 + i * .3, 0, 0, -.25, 1.2, .08, .3)]); // 條紋雨棚（下緣 122.4，比招牌低 0.9 m）
      for (const zz of [41.12, 42.88]) b.p.push([BOX(), WOOD[2], M4(x0 - .03, y0 + 1.05, zz, 0, 0, 0, .08, 2.1, .1)]); b.p.push([BOX(), WOOD[2], M4(x0 - .03, y0 + 2.12, 42, 0, 0, 0, .08, .1, 1.86)]); // 門框
      for (const [wz, n] of [[z0, -1], [z1, 1]]) { const wx = 22.7, Z = wz + n * .03; // 南北牆的窗＋花箱
        b.p.push([BOX(), WOOD[2], M4(wx, y0 + 1.5, Z, 0, 0, 0, 1.15, .95, .06)], [BOX(), '#cfe8f7', M4(wx, y0 + 1.5, Z + n * .02, 0, 0, 0, .97, .77, .03)], [BOX(), WOOD[2], M4(wx, y0 + 1.5, Z + n * .04, 0, 0, 0, .05, .77, .02)], [BOX(), WOOD[2], M4(wx, y0 + 1.5, Z + n * .04, 0, 0, 0, .97, .05, .02)], [BOX(), '#a0703f', M4(wx, y0 + .95, wz + n * .16, 0, 0, 0, 1.15, .22, .26)]);
        for (let i = 0; i < 6; i++) f.p.push([ICO(0), PAST[(i + (n > 0 ? 2 : 0)) % PAST.length], M4(wx - .45 + i * .18, y0 + 1.11, wz + n * .16, 0, i, 0, .075, .075, .075)]);
        isleCol(wx, wz + n * .16, .1, y0 - .3, y0 + 1.1, { box: [wx - .6, Math.min(wz, wz + n * .3), wx + .6, Math.max(wz, wz + n * .3)] }); }
      for (const zz of [40.55, 43.45]) { b.p.push([BOX(), '#e7d3b5', M4(x0 - .3, y0 + .2, zz, 0, 0, 0, .42, .4, .55)]); for (let i = 0; i < 4; i++) f.p.push([ICO(0), PAST[(i + (zz > 42 ? 3 : 0)) % PAST.length], M4(x0 - .3 + (i % 2 - .5) * .18, y0 + .47, zz + (i < 2 ? -.12 : .12), 0, i, 0, .08, .08, .08)]); isleCol(x0 - .3, zz, .1, y0 - .3, y0 + .5, { box: [x0 - .53, zz - .3, x0, zz + .3] }); } // 門口兩個花盆
      b.p.push([BOX(), '#c98b7a', M4(24.0, y0 + h + .55, 43.4, 0, 0, 0, .34, 1.1, .34)], [BOX(), '#9c6b5e', M4(24.0, y0 + h + 1.12, 43.4, 0, 0, 0, .44, .1, .44)]); // 煙囪（東南角、在雲後面）
      gb.p.push([BOX(), '#ffe7a3', M4(x0 - .14, y0 + 2.0, 43.15, 0, 0, 0, .16, .22, .16)]); b.p.push([CONE(4), '#3f3a4a', M4(x0 - .14, y0 + 2.18, 43.15, 0, Math.PI / 4, 0, .17, .12, .17)]); // 門邊的燈（在招牌下緣下面 0.9 m）
      for (const [a, c, d, e] of [[x0 - .05, z0 - .05, x1 + .05, z0 + t + .05], [x0 - .05, z1 - t - .05, x1 + .05, z1 + .05], [x1 - t - .05, z0, x1 + .05, z1], [x0 - .05, z0, x0 + t + .05, 41.2], [x0 - .05, 42.8, x0 + t + .05, z1], [20.5, 40.8, 20.9, 43.2]]) isleCol((a + d) / 2, (c + e) / 2, .1, y0 - .3, y0 + h + .3, { box: [a, c, d, e] });
    }
    yield* fl(b, 1); yield* fl(f, 1); yield* fl(cb, 1);
    // 小倉庫（門朝北，往廣場）、市集攤位雛形（門面朝北）、貨箱堆
    { const [x, z, w, d] = dc.hut; cottage({ x, z, w, d, ridge: 'x', door: 'n', win: 'e', wall: '#e9cfa8', roof: '#e59f8c', trim: '#f8fafc', chim: [x - w * .25, z + d * .25] }, v, b, f, cb, gb, rd); }
    yield* fl(b, 1); yield* fl(f, 1);
    { const [x, z, w, d] = dc.stall, y1 = v(x, z), x0 = x - w / 2, x1 = x + w / 2, zf = z - d / 2, zb = z + d / 2; // 攤位：四根柱、粉白條紋布篷（往前斜、前緣垂一圈）、木櫃台、罐子與雲朵布偶、旁邊一塊空白的小黑板
      for (const [qx, qz, h] of [[x0 + .1, zf + .1, 2.25], [x1 - .1, zf + .1, 2.25], [x0 + .1, zb - .1, 2.6], [x1 - .1, zb - .1, 2.6]]) b.p.push([CYL(6), WOOD[2], M4(qx, y1 + h / 2, qz, 0, 0, 0, .07, h, .07)]);
      const za = zb + .1, zc = zf - .45, ya = y1 + 2.65, yc = y1 + 2.22, L = Math.hypot(za - zc, ya - yc), ang = Math.atan2(ya - yc, za - zc);
      for (let i = 0; i < 6; i++) { const cx = x0 - .15 + (w + .3) * (i + .5) / 6, c = i % 2 ? '#fff1f2' : '#fb7185'; b.p.push([BOX(), c, M4(cx, (ya + yc) / 2 + .04, (za + zc) / 2, -ang, 0, 0, (w + .3) / 6, .06, L)], [BOX(), c, M4(cx, yc - .08, zc, 0, 0, 0, (w + .3) / 6, .2, .04)]); }
      b.p.push([BOX(), '#d9b48a', M4(x, y1 + .47, zf + .35, 0, 0, 0, w - .2, .94, .5)], [BOX(), WOOD[0], M4(x, y1 + .97, zf + .33, 0, 0, 0, w, .06, .64)]);
      for (let i = 0; i < 3; i++) f.p.push([CYL(8), ['#bae6fd', '#fbcfe8', '#fde68a'][i], M4(x - .9 + i * .35, y1 + 1.1, zf + .38, 0, 0, 0, .09, .2, .09)], [CYL(8), '#8b6544', M4(x - .9 + i * .35, y1 + 1.22, zf + .38, 0, 0, 0, .07, .04, .07)]);
      f.p.push([ICO(0), '#ffffff', M4(x + .7, y1 + 1.16, zf + .36, 0, 0, 0, .16, .13, .14)], [ICO(0), '#f8fafc', M4(x + .84, y1 + 1.12, zf + .36, 0, 0, 0, .1, .09, .1)]);
      f.p.push([BOX(), '#334155', M4(x0 - .55, y1 + .5, zf - .15, -.18, .3, 0, .55, .85, .04)], [BOX(), WOOD[1], M4(x0 - .55, y1 + .5, zf - .15, -.18, .3, 0, .62, .92, .02)]);
      crate(b, x1 - .45, y1, zb - .4, .5, .2); barrel(b, x0 + .45, y1, zb - .4, .24, .62);
      for (const s of [-1, 1]) { const qx = s < 0 ? x0 + .1 : x1 - .1, qz = zf + .1; b.p.push([CYL(5), WOOD[2], M4(qx, y1 + 2.55, qz, 0, 0, 0, .035, .6, .035)]); flags.push({ x: qx, y: y1 + 2.72, z: qz, ry: Math.atan2(-.5, .87), s: 1, sx: .55, sy: .3, sz: 1, c: new THREE.Color(PAST[s < 0 ? 0 : 2]) }); }
      isleCol(x, z, .1, y1 - .3, y1 + 2.6, { box: [x0 - .05, zf - .05, x1 + .05, zb + .05] }); isleCol(x0 - .55, zf - .15, .3, y1 - .3, y1 + .95);
    }
    { const [[ax2, az2], [bx2, bz2], [cx2, cz2]] = dc.crates; // 貨箱堆：商店南牆外、港東、小倉庫旁
      { const y1 = v(ax2, az2); crate(b, ax2 - .35, y1, az2 - .2, .7, .1); crate(b, ax2 + .38, y1, az2 - .1, .6, -.25); crate(b, ax2 - .3, y1 + .7, az2 - .15, .5, .5); barrel(b, ax2 + .35, y1, az2 + .38, .22, .6); }
      { const y1 = v(bx2, bz2); crate(b, bx2 - .25, y1, bz2, .8, .35); crate(b, bx2 + .45, y1, bz2 + .35, .55, -.1); sack(f, bx2 + .45, y1, bz2 - .35, .4); sack(f, bx2 + .1, y1 + .8, bz2 - .05, 1.2); coil(f, bx2 - .5, y1, bz2 + .55); }
      { const y1 = v(cx2, cz2); barrel(b, cx2 - .2, y1, cz2 - .25, .24, .66); barrel(b, cx2 + .22, y1, cz2 + .2, .24, .66); sack(f, cx2 - .25, y1, cz2 + .32, 2.2); }
      for (const [x, z, w, d] of dc.crates) { const y1 = v(x, z); isleCol(x, z, .1, y1 - .3, y1 + 1.25, { box: [x - w / 2, z - d / 2, x + w / 2, z + d / 2] }); }
    }
    // 旗竿（廣場東南）＋廣場上的彩旗：路燈 → 旗竿 → 攤位的柱
    { const [qx, qz] = dc.pole, y1 = v(qx, qz); b.p.push([CYL(6), '#e5e7eb', M4(qx, y1 + 2.1, qz, 0, 0, 0, .055, 4.2, .055)], [SPH(), '#f4d58d', M4(qx, y1 + 4.25, qz, 0, 0, 0, .1, .1, .1)]); isleCol(qx, qz, .1, y1 - .3, y1 + 4.2);
      flags.push({ x: qx + .05, y: y1 + 3.95, z: qz, ry: Math.atan2(-.5, .87), s: 1, sx: 1.15, sy: .6, sz: 1, c: new THREE.Color('#7dd3fc') }, { x: qx + .05, y: y1 + 3.35, z: qz, ry: Math.atan2(-.5, .87), s: 1, sx: .9, sy: .5, sz: 1, c: new THREE.Color('#fda4af') });
      const [lx, lz] = sp.lamp, [sx2, sz2, sw, sd2] = dc.stall; bunting(f, flags, lx, v(lx, lz) + 2.55, lz, qx, y1 + 2.6, qz, .35); bunting(f, flags, qx, y1 + 2.6, qz, sx2 + sw / 2 - .1, v(sx2, sz2) + 2.2, sz2 - sd2 / 2 + .1, .3, 2); }
    yield* fl(b, 1); yield* fl(f, 1);
    // 邊緣矮木欄（0.9 m）：碼頭、牧場橋、雲橋①、港東風柱留口；跳得過
    { const pts = [], open = (x, z) => (Math.abs(x - 17.55) < 1.5 && z < 33) || Math.hypot(x - 1, z - 43) < 2.4 || Math.hypot(x - 26, z - 33) < 2.6 || Math.hypot(x - 30, z - 42) < 4.8;
      const nA = 220; for (let a = 0; a < nA; a++) { const th = a / nA * PI2, R = I.rb(th) - (WD.inset + .15) / I.amin, x = I.cx + Math.cos(th) * I.ax * R, z = I.cz + Math.sin(th) * I.az * R; pts.push([x, z, open(x, z)]); }
      let last = null, prev = null, acc = 0;
      // 從上一根柱子 last 接到 (x, z)：橫木（LOW 一條、一般兩條），post 為真時這一點也立柱
      const seg = (x, z, yy, post) => { const [lx2, lz2, ly2] = last, dx = x - lx2, dz = z - lz2, l = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx); if (post) b.p.push([BOX(), WOOD[2], M4(x, yy + .45, z, 0, 0, 0, .1, .9, .1)]); b.p.push([BOX(), WOOD[0], M4((x + lx2) / 2, (yy + ly2) / 2 + .82, (z + lz2) / 2, 0, ry, 0, l + .05, .07, .07)]); if (!LOW) b.p.push([BOX(), WOOD[1], M4((x + lx2) / 2, (yy + ly2) / 2 + .45, (z + lz2) / 2, 0, ry, 0, l + .05, .06, .06)]); };
      for (let i = 0; i <= pts.length; i++) {
        const [x, z, o] = pts[i % pts.length];
        // 到留口了：最後一根柱子之後還有登記碰撞的點，就在那一點補一根柱子和橫木（不然留口旁會有看不到的牆）
        if (o) { if (last && acc > 0 && prev) seg(prev[0], prev[1], prev[2], true); last = prev = null; continue; }
        const yy = v(x, z); isleCol(x, z, .1, yy - .3, yy + .9);
        if (!last) { last = [x, z, yy]; prev = null; acc = 0; b.p.push([BOX(), WOOD[2], M4(x, yy + .45, z, 0, 0, 0, .1, .9, .1)]); continue; }
        acc += Math.hypot(x - last[0], z - last[1]); prev = [x, z, yy];
        if (acc >= 1.15) { seg(x, z, yy, true); last = [x, z, yy]; prev = null; acc = 0; yield* fl(b, 60); }
      }
      // 繞回起點：起點那根柱子已經立了，只差最後一段橫木
      if (last && acc > 0 && prev) seg(prev[0], prev[1], prev[2], false);
    }
    yield* fl(b, 1);
    // 展望浮石的長椅（面朝 45°：東北方的巨樹）
    { const [bx2, bz2, by] = sp.bench, a = -Math.PI / 4; b.p.push([BOX(), WOOD[0], M4(bx2, by + .45, bz2, 0, a, 0, 1.4, .08, .45)], [BOX(), WOOD[1], M4(bx2 - .16, by + .75, bz2 + .16, 0, a, 0, 1.4, .4, .06)]); for (const s of [-.6, .6]) b.p.push([BOX(), WOOD[2], M4(bx2 + Math.cos(a) * s, by + .22, bz2 - Math.sin(a) * s, 0, a, 0, .08, .45, .4)]); isleCol(bx2, bz2, .35, by - .3, by + .5); }
    // 地上：雲朵灌木（沿欄杆內側）、石頭、會擺動的草與花（避開廣場、小路、建築、牌子前方）
    const PATHS = [[17.2, 31.8, 14.6, 37.2, 2.4], [9, 42.5, 3.2, 43, 2.4], [18.5, 39.2, 25.5, 33.8, 2.0], [19.5, 42, 18.2, 42, 1.6], [17, 31.5, 26, 33, 1.6], [24.5, 38.5, 30, 42, 1.6], [17.6, 46.6, 21, 48.5, 1], [10.4, 46, 9.4, 47.3, 1]];
    const BOXES = [[19, 39.6, 25, 44.5], [dc.hut[0] - dc.hut[2] / 2 - .4, dc.hut[1] - dc.hut[3] / 2 - 1.2, dc.hut[0] + dc.hut[2] / 2 + .4, dc.hut[1] + dc.hut[3] / 2 + .4], [dc.stall[0] - dc.stall[2] / 2 - 1.1, dc.stall[1] - dc.stall[3] / 2 - .6, dc.stall[0] + dc.stall[2] / 2 + .3, dc.stall[1] + dc.stall[3] / 2 + .3], ...dc.crates.map(([x, z, w, d]) => [x - w / 2 - .2, z - d / 2 - .2, x + w / 2 + .2, z + d / 2 + .2])];
    const DOTS = [[sp.mail[0], sp.mail[1], .7], [sp.board[0], sp.board[1], 1.4], [sp.scope[0], sp.scope[1], 2.4], [sp.npcPier[0], sp.npcPier[1], .9], [sp.lamp[0], sp.lamp[1], .5], ...dc.lamps.map(([x, z]) => [x, z, .5]), [dc.pole[0], dc.pole[1], .5], [15.8, 29.5, .6], [19.2, 29.5, .6], [2.5, 41.1, .6], [2.5, 44.9, .6], ...M().signs.filter(s => s.id === 'down').map(s => [s.at[0], s.at[1], .7])];
    const free = (x, z, m = 0) => Math.hypot(x - 14, z - 42) > 5.9 + m && !(z < 33.4 && Math.abs(x - 17.5) < 2.4) && PATHS.every(([a, c, d, e, w]) => segD(x, z, a, c, d, e) > w / 2 + .25 + m) && BOXES.every(([a, c, d, e]) => x < a - m || x > d + m || z < c - m || z > e + m) && DOTS.every(([a, c, r]) => Math.hypot(x - a, z - c) > r + m);
    { let k = 0; for (let i = 0; i < 60 && k < (LOW ? 4 : 7); i++) { const th = rd() * PI2, R = I.rb(th) * (.8 + rd() * .06), x = I.cx + Math.cos(th) * I.ax * R, z = I.cz + Math.sin(th) * I.az * R; if (!free(x, z, .8) || Math.hypot(x - 30, z - 42) < 5) continue; bush(cb, x, v(x, z) - .05, z, .8 + rd() * .35, rd); k++; } }
    { let k = 0; for (let i = 0; i < 40 && k < 3; i++) { const th = rd() * PI2, R = I.rb(th) * (.78 + rd() * .08), x = I.cx + Math.cos(th) * I.ax * R, z = I.cz + Math.sin(th) * I.az * R; if (!free(x, z, .7)) continue; rock(b, x, v(x, z) - .05, z, .4 + rd() * .25, rd); k++; } }
    for (let i = 0; i < (LOW ? 8 : 18); i++) { const th = rd() * PI2, f2 = Math.sqrt(rd()) * .88, x = I.cx + Math.cos(th) * I.ax * f2, z = I.cz + Math.sin(th) * I.az * f2; if (!free(x, z, .2)) continue; f.p.push([ROCK(i), STONE[i % 2], M4(x, v(x, z) + .02, z, 0, rd() * 6, 0, .1 + rd() * .1, .06, .1 + rd() * .08)]); } // 小石子
    for (const [x, z] of scatter(I, WD.grass.P[LOW ? 1 : 0], rd, (x, z) => free(x, z), .9, 5)) grass.push(grassItem(x, v(x, z), z, rd));
    for (const [x, z] of scatter(I, WD.flowers.P[LOW ? 1 : 0], rd, (x, z) => free(x, z, .1) && I.ell(x, z) > .55 * I.rim(x, z), .9, 3)) flowers.push(flowerItem(x, v(x, z), z, rd));
    yield* fl(b, 1); yield* fl(f, 1); yield* fl(cb, 1);
    yield* l2Meshes('P', grp, b, f, cb, gb, flat, grass, flowers, flags);
    signs('P', grp); l2Done('P', grp);
  }
  // 雲朵牧場 L2：東門、往彩虹瀑布島的牌坊、草徑、野餐點、午睡草堆、雲圈、兩棵雲樹、牧場小屋、圍欄、苔石、草與花
  function* jobR() {
    const sp = M().spots.R, dr = M().deco.R, I = ST.I.R, v = (x, z) => I.vis(x, z), grp = new THREE.Group(); grp.name = 'isleL2:R';
    const b = bag(), f = bag(), cb = bag(true), gb = bag(), flat = [], flags = [], grass = [], flowers = [], rd = seeded(57);
    gateParts(b.p, -21.3, 36, 132.35, 152, 1.9, cb.p);
    gateParts(b.p, -42, 18.5, v(-42, 18.5) - .05, 180, 1.9, cb.p);
    flat.push(ribbon(v, dr.path, 1.8, '#a9d483', '#d4d6a2', .03), ribbon(v, dr.path2, 1.5, '#a9d483', '#d4d6a2', .03)); // 踩出來的草徑（邊和草地接起來、中間淡黃）
    { const [x, z] = sp.picnic, pos = [], col = [], idx = [], a = .3, ca = Math.cos(a), sa = Math.sin(a), cr = new THREE.Color('#f87171'), cw = new THREE.Color('#fef2f2'); // 格子墊：每格的四個角都貼著草地；東北角被風掀起來一點
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const k = (i + j) % 2 ? cr : cw, b0 = pos.length / 3; for (const [u, w] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) { const lx = (u - 2) * .45, lz = (w - 1.5) * .47, px = x + lx * ca + lz * sa, pz = z - lx * sa + lz * ca, lift = u === 4 && w === 0 ? .2 : (u >= 3 && w <= 1 ? .06 * (u - 2) * (2 - w) / 2 : 0); pos.push(px, v(px, pz) + .04 + lift, pz); col.push(k.r, k.g, k.b); } idx.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3); }
      flat.push(triGeo(pos, col, idx));
      b.p.push([CYL(8), '#b45309', M4(x + .5, v(x + .5, z + .2) + .15, z + .2, 0, 0, 0, .25, .3, .21)], [new THREE.TorusGeometry(.2, .03, 4, 10, Math.PI), '#92400e', M4(x + .5, v(x + .5, z + .2) + .3, z + .2)]); // 提籃
      for (const [ox, oz, c] of [[-.4, .25, '#bae6fd'], [-.15, .4, '#fbcfe8']]) { const qx = x + ox, qz = z + oz, qy = v(qx, qz) + .05; f.p.push([CYL(8), c, M4(qx, qy + .05, qz, 0, 0, 0, .05, .1, .05)]); } // 兩個茶杯
      { const qx = x - .2, qz = z - .25, qy = v(qx, qz) + .05; f.p.push([CYL(10), '#ffffff', M4(qx, qy + .01, qz, 0, 0, 0, .18, .02, .18)]); for (let i = 0; i < 3; i++) f.p.push([CYL(7), '#d9a066', M4(qx + Math.cos(i * 2.1) * .08, qy + .035, qz + Math.sin(i * 2.1) * .08, 0, 0, 0, .05, .02, .05)]); } // 一盤餅乾
      // 陽傘的碰撞是整個傘面（中心跟著傘面偏 (−0.1, +0.08)、半徑 0.95，再加上身體 0.35 就在傘緣 1.05 外面）：
      // 傘緣離地只有 1.64～1.77 m、眼睛 1.62 m，只擋傘柄的話走到傘緣底下鏡頭會穿進傘面。草地有坡（傘緣底下比傘柄低），高度範圍往下多留 1.5 m
      { const [qx, qz] = dr.parasol, qy = v(qx, qz); b.p.push([CYL(5), '#f8fafc', M4(qx, qy + 1.05, qz, .08, 0, -.1, .03, 2.1, .03)], [CONE(8), '#fda4af', M4(qx - .1, qy + 2.15, qz + .08, .08, 0, -.1, 1.05, .42, 1.05)], [CONE(8), '#fff1f2', M4(qx - .11, qy + 2.38, qz + .09, .08, 0, -.1, .4, .18, .4)]); isleCol(qx - .1, qz + .08, .95, qy - 1.5, qy + 2.4); } // 陽傘
    }
    { const [x, z] = sp.hay, y = v(x, z); b.p.push([new THREE.SphereGeometry(1.3, 9, 6, 0, PI2, 0, Math.PI / 2), '#e9c46a', M4(x, y - .05, z, 0, 0, 0, 1.2, .7, 1)], [new THREE.SphereGeometry(.8, 7, 5, 0, PI2, 0, Math.PI / 2), '#f4d58d', M4(x + .9, y - .05, z + .6, 0, 0, 0, 1, .6, 1)]); isleCol(x, z, 1.25, y - .3, y + .85); } // 午睡草堆
    { const [x, z] = sp.ring; for (let i = 0; i < 6; i++) { const a = i / 6 * PI2 + .52, px = x + Math.cos(a) * 3, pz = z + Math.sin(a) * 3, y = v(px, pz); b.p.push([CYL(6), WOOD[1], M4(px, y + .3, pz, 0, 0, 0, .13, .6, .13)], [ICO(0), '#ffffff', M4(px, y + .7, pz, 0, 0, 0, .22, .22, .22)]); isleCol(px, pz, .16, y - .3, y + .6); } // 雲圈：6 根矮木樁（0.6 m）
      const rs = M().signs.find(q => q.id === 'ring'); if (rs) signPost(b, rs, v); }
    for (const k of ['tree1', 'tree2']) { const [x, z] = sp[k], y = v(x, z); b.p.push([CYL(6), '#8b6b4a', M4(x, y + 1.6, z, 0, 0, 0, .27, 3.2, .27)]); for (let i = 0; i < 5; i++) { const a = i * 1.26; b.p.push([ICO(0), i % 2 ? '#bfe3a5' : '#d6efc2', M4(x + Math.cos(a) * .9, y + 3.6 + (i % 3) * .4, z + Math.sin(a) * .9, 0, i, 0, 1.3, 1.0, 1.3)]); } isleCol(x, z, .4, y - .3, y + 3.5); } // 兩棵雲樹
    yield* fl(b, 1); yield* fl(f, 1);
    // 牧場小屋（門朝北、紅屋頂、坡上的石台基）、旁邊的圍欄（東側留口）、乾草捆、水槽、屋頂的小旗
    { const [x, z, w, d] = dr.hut, y = cottage({ x, z, w, d, ridge: 'z', door: 'n', win: 'e', wall: '#f3e9d2', roof: '#d9776a', trim: '#ffffff', H: 2.2, gh: 1.2 }, v, b, f, cb, gb, rd);
      b.p.push([CYL(5), WOOD[2], M4(x, y + 2.2 + 1.2 + .5, z + d / 2 - .3, 0, 0, 0, .03, 1.0, .03)]); flags.push({ x, y: y + 2.2 + 1.2 + .88, z: z + d / 2 - .3, ry: Math.atan2(-.5, .87), s: 1, sx: .6, sy: .34, sz: 1, c: new THREE.Color('#fde68a') }); }
    { const [x0, z0, x1, z1, g0, g1] = dr.pen; fenceLine(b, v, x0, z0, x1, z0); fenceLine(b, v, x0, z1, x1, z1); yield* fl(b, 1); fenceLine(b, v, x0, z0, x0, z1); fenceLine(b, v, x1, z0, x1, g0); fenceLine(b, v, x1, g1, x1, z1); yield* fl(b, 1);
      const hx = x0 + 1.2, hz = z0 + 1.1, hy = v(hx, hz); b.p.push([CYL(10), '#e9c46a', M4(hx, hy + .4, hz, 0, 0, Math.PI / 2, .42, .9, .42)], [CYL(10), '#d9b45a', M4(hx, hy + .4, hz, 0, 0, Math.PI / 2, .3, .92, .3)]); isleCol(hx, hz, .55, hy - .3, hy + .82);
      const tx = x0 + 1.4, tz = z1 - .8, ty = v(tx, tz); b.p.push([BOX(), WOOD[1], M4(tx, ty + .25, tz, 0, 0, 0, 1.4, .5, .55)], [BOX(), '#93c5fd', M4(tx, ty + .47, tz, 0, 0, 0, 1.25, .04, .42)]); isleCol(tx, tz, .1, ty - .3, ty + .5, { box: [tx - .75, tz - .3, tx + .75, tz + .3] }); }
    for (const [x, z, s] of dr.rocks) rock(b, x, v(x, z) - .08, z, s, rd, '#c9c4bb');
    yield* fl(b, 1); yield* fl(f, 1);
    // 草與花：避開草徑、野餐墊、草堆、雲圈、樹、灌木、小屋、圍欄、石頭、牌坊
    const BOXES = [[dr.hut[0] - dr.hut[2] / 2 - .4, dr.hut[1] - dr.hut[3] / 2 - 1.4, dr.hut[0] + dr.hut[2] / 2 + .4, dr.hut[1] + dr.hut[3] / 2 + .4], [dr.pen[0] - .3, dr.pen[1] - .3, dr.pen[2] + .3, dr.pen[3] + .3]];
    const DOTS = [[sp.picnic[0], sp.picnic[1], 1.7], [dr.parasol[0], dr.parasol[1], .4], [sp.hay[0], sp.hay[1], 1.9], [sp.hay[0] + .9, sp.hay[1] + .6, 1.2], [sp.tree1[0], sp.tree1[1], .6], [sp.tree2[0], sp.tree2[1], .6], ...dr.bushes.map(([x, z, s]) => [x, z, s * .8]), ...dr.rocks.map(([x, z, s]) => [x, z, s + .3]), [-21.3, 36, 2.2], [-42, 18.5, 2.3]];
    const free = (x, z, m = 0) => polyD(x, z, dr.path) > 1.1 + m && polyD(x, z, dr.path2) > .95 + m && Math.abs(Math.hypot(x - sp.ring[0], z - sp.ring[1]) - 3) > .45 + m && BOXES.every(([a, c, d, e]) => x < a || x > d || z < c || z > e) && DOTS.every(([a, c, r]) => Math.hypot(x - a, z - c) > r + m);
    for (const [x, z] of scatter(I, WD.grass.R[LOW ? 1 : 0], rd, (x, z) => free(x, z), .92, 5)) grass.push(grassItem(x, v(x, z), z, rd));
    for (const [x, z] of scatter(I, WD.flowers.R[LOW ? 1 : 0], rd, (x, z) => free(x, z, .1), .9, 4)) flowers.push(flowerItem(x, v(x, z), z, rd));
    for (let i = 0; i < (LOW ? 6 : 14); i++) { const th = rd() * PI2, f2 = Math.sqrt(rd()) * .88, x = I.cx + Math.cos(th) * I.ax * f2, z = I.cz + Math.sin(th) * I.az * f2; if (!free(x, z, .2)) continue; f.p.push([ROCK(i), '#d6d0c4', M4(x, v(x, z) + .02, z, 0, rd() * 6, 0, .12 + rd() * .1, .07, .1 + rd() * .1)]); } // 小石子
    yield* fl(b, 1); yield* fl(f, 1); yield* fl(cb, 1);
    yield* l2Meshes('R', grp, b, f, cb, gb, flat, grass, flowers, flags);
    signs('R', grp); l2Done('R', grp);
    yield;
  }
  // 彩虹瀑布島、風鈴島、風暴台、月光之巔的 L2：只有招牌與木樁（這一版到不了；走近或開發者傳送時出現）
  function* jobSigns() {
    for (const id of ['W', 'B', 'S', 'M']) {
      const list = M().signs.filter(s => s.isle === id); if (!list.length) continue;
      const I = ST.I[id], v = (x, z) => I.vis(x, z), grp = new THREE.Group(), b = bag(); grp.name = 'isleL2:' + id;
      for (const s of list) signPost(b, s, v);
      const g = done(b); if (g.length) grp.add(Object.assign(new THREE.Mesh(cat(g), ST.mat), { name: 'isleL2mesh:' + id }));
      signs(id, grp); l2Done(id, grp); yield;
    }
  }
  // ST.jobs＝還沒跑完的工作（跑完、出錯都會自己拿掉：api.jobsLeft 數的就是它）；核心的工作佇列和 drain 跑的是同一個產生器
  function queue(name, gen, pri) {
    const g = (function* () { try { yield* gen(); } finally { const i = ST.jobs.indexOf(g); if (i >= 0) ST.jobs.splice(i, 1); } })();
    ST.jobs.push(g); isleJob(name, g, pri);
  }
  function drain() { for (const g of ST.jobs.slice()) { try { let r; do { r = g.next(); } while (!r.done); } catch (e) { isleErr(e, 'world.drain'); } } ST.jobs.length = 0; }

  /* ---------- 主題輪廓跟著主線變：放晴（灰雲）、開館（塔吊）、西口的雲門、地面看的剪影 ---------- */
  function colDel(c) { if (!c) return; for (const a of W.cols.values()) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } }
  function gone(m) { if (!m) return; if (m.parent) m.parent.remove(m); m.geometry.dispose(); if (W.r && W.r.shadowMap) W.r.shadowMap.needsUpdate = true; }
  function themeStep(dt) { // 每格（地面也跑）：只有演出中才做事
    // 灰雲：打贏風暴王那一刻（放晴演出）開始散開：4 s 攤平、往外擴、往上飄，然後拿掉；不在空島上（看不到）就直接拿掉
    if (ST.grey && !ST.greyT && skyClear()) ST.greyT = 1e-4;
    if (ST.grey && ST.greyT) {
      const g = ST.grey; ST.greyT += dt; const k = sm(0, 4, ST.greyT);
      g.scale.set(1 + .8 * k, Math.max(.02, 1 - k), 1 + .8 * k); g.position.y = 179 + 3 * k;
      if (k >= 1 || !ISLE.on) { gone(g); ST.grey = null; }
    }
    // 塔吊：開館典禮一開始（或 st 8）就收：先轉 90°（吊臂離開穹頂上方），再整座降進地裡（5 s）；碰撞當場拿掉
    if (ST.crane && !ST.craneT && craneGone()) { ST.craneT = 1e-4; colDel(ST.craneCol); ST.craneCol = null; }
    if (ST.crane && ST.craneT) {
      const c = ST.crane, u = c.userData; ST.craneT += dt; const t = ST.craneT, k = sm(1.2, 5, t);
      c.rotation.y = sm(0, 1.5, t) * Math.PI / 2; c.position.y = u.y0 - k * u.h;
      if (k >= 1 || !ISLE.on) { gone(c); ST.crane = null; }
    }
  }
  function themeSec() { // 每秒：西口的雲門、剪影的主題輪廓變了才排一個小工作重建
    if (ST.l1c.S && !ST.sJob && ST.sDoor !== (isleStOpen() >= 6 ? 1 : 0)) {
      ST.sJob = true;
      queue('world:sDoor', function* () { try { const cb = bag(true); sCloud(cb); const g = cat(done(cb)), m = ST.l1c.S; m.geometry.dispose(); m.geometry = g; if (W.r && W.r.shadowMap) W.r.shadowMap.needsUpdate = true; } finally { ST.sJob = false; } }, 3);
    }
    if (ST.sil && ST.silBase && !ST.silJob && ST.silSig !== silSigNow()) {
      ST.silJob = true;
      queue('world:sil', function* () { try { const tg = silTheme(), g = cat([ST.silBase, tg], true); tg.dispose(); ST.sil.geometry.dispose(); ST.sil.geometry = g; } finally { ST.silJob = false; } }, 6);
    }
  }

  /* ---------- 精細度（計畫書 2.7） ---------- */
  function boxDist(id, x, y, z) { const I = ST.I[id]; if (!I) return 1e9; const [x0, z0, x1, z1] = I.box, dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1), dy = Math.max(I.tip - y, 0, y - (I.y + 6)); return Math.hypot(dx, dy, dz); }
  function lodStep(force) {
    const on = LOW ? WD.lodOnLow : WD.lodOn, off = LOW ? WD.lodOffLow : WD.lodOff, now = performance.now() / 1000, lod = ISLE.lod;
    const foot = ISLE.on ? ((P.surf && P.surf.isle && isleIdOf(P.surf.isle)) || isleIdOf(isleAt(P.x, P.z, P.y)) || ISLE.cur) : null; // 剛傳送：P.surf 還沒更新，用位置查
    let near = null, nd = 1e9; for (const id of ISLE_IDS) { if (id === foot) continue; const d = boxDist(id, P.x, P.y, P.z); if (d < nd) { nd = d; near = id; } }
    ISLE.near = near;
    const want = {}; if (foot) want[foot] = 2;
    if (near && !(QL.lvl >= 2 && foot)) { const was = lod[near] === 2; if (nd <= on || (was && nd <= off)) want[near] = 2; }
    for (const id of ISLE_IDS) {
      const w = want[id] === 2 ? 2 : 1; if ((lod[id] || 1) === w) { lod[id] = w; continue; }
      if (!force && now - (ST.lodT[id] || -9) < WD.lodGap) continue;
      lod[id] = w; ST.lodT[id] = now;
    }
    // LOW：兩座都開 L2 時三角形會超過 5 萬，附近那座先不畫草、花、小東西（還沒上島時，最近那座算腳下）
    const full = foot || near;
    for (const [id, g] of Object.entries(ST.l2)) { g.visible = (ISLE.on || ISLE_BAND > 0) && lod[id] === 2; const fine = !LOW || id === full; for (const c of g.userData.lite || []) c.visible = fine; }
  }

  /* ---------- 模組 ---------- */
  isleModule('world', {
    order: 10,
    build() {
      for (const id of [...ISLE_IDS, 'n']) ST.I[id] = shape(id);
      mats();
      // 表面（開機就全部登記）：六座島、展望浮石、所有的橋（不通的橋回 null）
      for (const id of ISLE_IDS) { const I = ST.I[id]; isleIsland(id, { top: I.top, bot: I.bot, box: I.box, kind: LOOK[id].kind, lod: { l1: [], l2: null } }); }
      { const I = ST.I.n; isleSurface('n', I.top, I.box, 'rock', I.bot); }
      for (const k of Object.keys(M().bridges)) brWalk(brPrep(k));
      pierWalk();
      buildSea(); buildSil();
      ST.built = true;
      queue('world:L1', jobL1, 1); queue('world:bridges', jobBridges, 2); queue('world:P', jobP, 3); queue('world:R', jobR, 4); queue('world:signs', jobSigns, 5); queue('world:falls', jobFalls, 6); queue('world:debris', jobDebris, 7);
    },
    late() { stepRebuild(); }, // 只更新通不通與牌子；橋的網格交給開機的橋工作（不會建兩次）
    // 換到空島模式（雲殼全白）：這時 ISLE.on 還是 false、at() 也還沒把人放上島，所以不在這裡判斷精細度：
    // 清掉開關間隔、讓 step 在 ISLE.on 之後的前 3 格強制判斷（人放好之後那一格就對了，雲散開時 L2 已經在）
    enter() { drain(); stepRebuild(); ST.lodT = {}; ST.lodKick = 3; },
    step(dt) {
      if ((ST.sec += dt) >= 1) { ST.sec = 0; if (stKey() !== ST.stSeen) stepRebuild(); themeSec(); }
      themeStep(dt);
      const act = ISLE.on || ISLE_BAND > 0, was = ST.act; ST.act = act;
      if (!act) { if (was) { for (const id in ST.l2) ST.l2[id].visible = false; ST.dipU.value.w = 0; } return; } // 離開時藏一次就好（不要每格配置）
      if (!was) lodStep(true); // 上升帶剛開始（熱氣球升到 y 60）：L1 這一格就畫了，L2 也要同一格到
      else if (ST.lodKick > 0 && ISLE.on) { ST.lodKick--; lodStep(true); }
      if (ST.fallTex) ST.fallTex.offset.y -= dt * .9;
      if (ST.deb) debStep(W.t || 0); // 漂浮碎石慢慢上下浮
      const u = ST.dipU.value, br = P.ground && P.surf && P.surf.isle && ST.br[P.surf.isle], on = br && !br.stone;
      const w = u.w + ((on ? WD.dip : 0) - u.w) * Math.min(1, dt * 8); u.set(P.x, P.y, P.z, w < .002 ? 0 : w);
      if (++ST.lodN % WD.lodEvery === 0) lodStep(false);
    },
    // 日夜（每格，地面模式也跑：剪影、碼頭雲從地面看得到）：雲海、瀑布、剪影、水霧都是 MeshBasic／Points（不受光），要自己跟著調暗；
    // 雲的 emissive（陰影面抬亮）夜裡也收掉，不然夜裡的雲發灰光。剪影再往當下天空的底色靠一點（遠方的東西帶天色）；燈、晶石、月光草夜裡亮一點
    env() {
      if (!ST.seaMat) return;
      const n = DN.night, d = (DN.dusk + DN.dawn) * .25, sb = W.sky && W.sky.material && W.sky.material.uniforms && W.sky.material.uniforms.bot;
      ST.seaMat.color.setRGB(1 - .62 * n - d * .1, 1 - .58 * n - d * .2, 1 - .42 * n - d * .3);
      ST.bounceU.value = .3 * (1 - .8 * n) * (1 - d);
      ST.fallMat.color.setScalar(1 - .65 * n); ST.mistMat.color.setScalar(1 - .6 * n); ST.glowMat.color.setScalar(.8 + .4 * n);
      ST.silMat.color.setRGB(1 - .68 * n, 1 - .66 * n, 1 - .55 * n); if (sb) ST.silMat.color.lerp(sb.value, .2);
      const ek = 1 - .65 * n; ST.cloudMat.emissive.copy(EMI).multiplyScalar(ek); ST.brMat.emissive.copy(EMI).multiplyScalar(ek);
    },
    draw() { // 雲海跟著鏡頭的 x、z；貼圖座標換算成世界座標＋慢慢流
      if (!ST.act && (ISLE.on || ISLE_BAND > 0)) { ST.act = true; lodStep(true); } // 熱氣球模組（order 20）在我們的 step 之後才開上升帶：畫之前補判一次，L1、L2 同一格出現
      if (!ISLE.on || !ST.sea) return;
      const c = W.cam.position, r = ST.sea.userData.r, T = WD.seaT, tt = W.t || 0, tx = ST.seaTex;
      ST.sea.position.x = c.x; ST.sea.position.z = c.z; ST.sea.updateMatrixWorld();
      tx.repeat.set(2 * r / T, 2 * r / T); tx.offset.set((c.x - r - tt * WD.seaFlow[0]) / T, -(c.z + r + tt * WD.seaFlow[1]) / T);
    },
    dev: {
      shots: { // ISLE.dev.shot(名)：isleTpTo(x, z, y, yaw)＋pitch
        dock: [16.6, 36.8, 120.45, 0.08, -.02],              // 雲港廣場北緣往北看：雲港牌坊、棧橋、跳台、雲海
        ranch: [-23.6, 37.2, 133.4, Math.PI / 2 - .25, .02], // 牧場東門往西看：爬升的草原、雲樹、西丘
        bridge: [9.0, 43.6, 120.4, Math.PI / 2 + .1, .06],   // 雲港西緣往牧場橋看（牌坊在前面 6.5 m）
        far: [15.0, 44.0, 120.4, 1.9, .05],                  // 雲港廣場往西南看小倉庫、牧場與其他島的外形
        shop: [12.5, 43.5, 120.45, -1.45, .06],              // 廣場往東看雲朵商店、攤位、旗子
        pside: [35.2, 50.6, 131.4, 1.19, -.22],              // 展望浮石往西看雲港的側面：草皮邊、岩層、根與藤、碎石
        bsm: [27.0, 37.0, 120.45, -0.3, .2],                 // 雲港東北往北看風鈴島、風暴台、月光之巔的輪廓
        pasture: [-25.5, 37.8, 134.0, .75, -.04],            // 牧場東門內的草徑往西北看：小屋、圍欄、灌木、草徑
      },
      worldLod: () => Object.assign({}, ISLE.lod),
      brMs: () => { const r = {}; for (const o of Object.values(ST.br)) { const t0 = performance.now(), g = brGeo(o); r[o.k] = [+(performance.now() - t0).toFixed(1), o.open, g ? g.attributes.position.count / 3 : 0]; if (g) g.dispose(); } return r; }, // 每座橋建網格要幾 ms（開發量測）
    },
    api: {
      stepRebuild,
      bridgeGrow: () => false, // 長出來的橋段由任務模組自己畫（走路面＋雲團；整座接通後等 world:bridge… 的工作跑完才收起來），這裡不畫第二份
      theme: () => ({ grey: !!ST.grey, crane: !!ST.crane, sDoor: ST.sDoor, sil: ST.silSig, jobs: ST.jobs.length }), // 主題輪廓的狀態（測試用）
      mouth: id => { const s = M().spots[id]; if (s && s.gate) return { x: s.gate[0], z: s.gate[1], y: s.gate[2] }; return isleSafe(id); },
      isolate: id => { const g = ST.l2[id]; let calls = 0, tris = 0; if (g) g.traverse(o => { if (o.isMesh || o.isSprite) { calls++; tris += o.isSprite ? 2 : (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } }); return { calls, tris: Math.round(tris) }; },
      lodOf: id => ISLE.lod[id] || 1,
      shape: id => ST.I[id] || null,
      bridge: k => { const o = ST.br[k]; return o ? { L: o.L, open: o.open, y: o.yAtL, p: o.pAtL } : null; },
      jobsLeft: () => ST.jobs.length, // 還沒跑完的工作數（跑完會減少；橋網格的工作名稱是 world:bridges／world:bridgeUpd）
    },
  });
})();

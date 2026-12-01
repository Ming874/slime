'use strict';
/* ============================================================
   第 5 堂空島：A7a 主線（sky-quest.js）。設計見 drafts/quest.md 6.0～6.6、6.10.8、6.11、6.12；合約見 docs/lesson5-impl-plan.md（A7、A10、A12、A13、2.12、2.14～2.16）。
   博物館建築、展台、照片牆、留言簿、夜晚、月光祭／開館典禮在 sky-museum.js（A7b）；這裡只透過 museum.api（objective）、museum.dev.st 和它接。

   這個檔案做的事：
   - 主線 8 步的狀態機：S.sky.st 只有這裡寫（api.advance(n, why)；熱氣球抵達、風暴王放晴、博物館典禮結束都呼叫它）。每秒檢查一次每一步的條件
     （雲橋①10 份、雲橋②6＋6 份、藍圖＋10 種＋訂料、材料架 15 瓶＋粉絲 800、打贏風暴王、營收 ¥40,000＋全部種類＋月光 5＋風暴核心），
     粉絲、營收在地面達成也照樣往前；建築「看見才演」歸博物館模組。
   - 解鎖（A13）：S.own.coat && S.cave.seen.ice → S.sky.ul = 1（熱氣球模組也寫同一個值、同一個條件；寫兩次沒關係）。
   - 交材料（6.6）：雲橋①、②橋頭的雲朵磚模、月光之巔工棚前的材料架。對著它按 E，磚模／架子自己「說話」（spotWho），
     回話卡「放 1 份○○凝膠」「能放的都放」——**交出東西只能按數字或點卡，E 只會是「先不用」**（talk.js:9；計畫書 Q-2）。
     每放 1 份：一團白光從磚模滑到缺口、那一段雲長出來（音階往上一個音）；已經長出來的段可以先走上去（這裡登記的 isleStrip，
     整座橋接通之後交回世界模組的雲橋）。第 10（12）段接上：整座橋一段一段亮一遍＋琶音，步數往前，世界模組把橋換成完整的雲橋，
     它的網格建好（工作佇列空了）再收起這裡的段，中間不會有一格沒有橋。世界模組的 api.bridgeGrow(b, n) 回 true（以後它自己演）就不演白光與長段。
   - 月光之巔的工棚：桌上的鐵盒（藍圖從盒子飛到手上：openPaper，收進手帳那一刻 S.sky.plan = 1）、訂料簿（對話卡「訂料 ¥5,000」，照 hospitalAct）、
     材料架上的瓶子（剪影 → 裝滿）、工程看板（黑板＋粉筆字 "Slime Hand"；25 m 內、字變了才重畫）。
   - 目標列（6.4、6.10.8）：objective(early)／route(o, tx, tz)。目標在島上一律帶 y（星標跟著島的高度）；人在地面、目標在島上由熱氣球模組的 route 指熱氣球站；
     人在島上、目標在別座島：照接通的橋找第一段橋的橋頭；要撐傘才到得了（通天風柱）而且沒有傘 → 先指雲朵商店。st ≥ 7 先問 museum.api.objective()。
   - 氣球師傅阿雲（6.11.3，D8）：npcMesh 站立版（4 次繪製），站在 ISLE_MAP.spots.P 的 npcPier（棧橋根部）或 npcShop（櫃台後）；
     兩個站位都不在畫面裡時才換位置（站立版不會走路）。8 m 內說「目前狀態」那一句（每個狀態只說一次，記在 qfx）。
     兼雲朵商店店長：sky-move.js 的櫃台（isleUmb）按 E 先問 api.shop()；欠傘錢先出「付傘錢」，商品照「傘 → 弓 → 雲朵零件包」一次一樣，
     第 2 張卡「下一樣」（免費、E 可選）。錢不夠買傘 →「先借傘」（S.sky.shop.owe）；花錢一律 purchase()、按數字或點卡。
   - 雲港任務板（6.11.4）：板上釘著做完的工程單（右邊）與這一步的單子（還沒看過＝紅圖釘）；對著它按 E → openGui('isleBoard')（face 模式，鏡頭推近板面）。
     GUIS／PROP／TABN／RENDER 與面板位置在 late() 登記（guiReg；game.js 不用改，api.gui 也給博物館模組用）。介面資料 quest:board、Codex 的 quest:project。
   - 雲港信箱（世界模組畫的）：第一次到雲港有奶奶的明信片 pc_sky；流星許願等寄來的凝膠（S.sky.mail，api.mailAdd）按 E 一次拿完（slimes.api.give）。
   - 城市居民的新話題（6.11.2）、地名字卡 ISLE_ZSK（「空島」的速寫 sk_sky）、手帳的紙 pc_sky、isle_plan。
   - 多人（2.15）：brick、rack。發送者離磚模／架子 ≤ 8 m（位置用房主轉發的 ps，不信訊息帶的座標）、自己 ≤ 12 m、自己正在做這一步 → 自己的份數 +1，自己的凝膠不少。
   - ISLE_LIVE 還沒開時（最小可玩版本），一般玩家看到的和以前一模一樣：磚模、任務板、阿雲、工棚的東西都不畫、不能互動、地名字卡不出現，
     雲朵商店照 sky-move.js 原本的流程（小雲店員）；開發測試帳號（isDev）照完整主線。存檔欄位一律照常清洗。

   圖層與效能（計畫書 2.18）：全部 'sky'（第 4 層）。
   - 雲港：靜態道具 1 次（磚模①、任務板）＋阿雲 4 次；雲朵牧場：磚模② 1 次；月光之巔：靜態道具 1 次（鐵盒、訂料簿、瓶子殼、看板框）＋看板的字 1 次。
     靜態道具只在那座島的 L2 開著（ISLE.lod[id] === 2）或 70 m 內時畫。
   - 會變的小東西全部在 1 個 InstancedMesh（雲團 isleQPuff，1 次）：長出來的橋段（每段 2 團）、磚模凹槽裡的凝膠、瓶子裡的凝膠、風暴核心、信箱裡的信、滑過去的白光。
     一團 80（LOW 20）個三角形、最多 89 團；不用的縮成 0。沒有新著色器（標準材質＋instanceColor）。
   - 每格 CPU：只有動畫中的幾團、阿雲轉頭（< 0.05 ms）；每秒一次條件檢查與可見度；看板 25 m 內、字變了才重畫。
   和核心的掛勾：isleModule('quest')：build（橋段的走路面、網格、互動）、late（介面登記、阿雲）、step、env、refresh、busy、save、net、ui、cmd、objective、route、topics、dev、api。
   規則：最上層只登記，內容包在 IIFE 裡；用到 game.js 的全域（W、S、P、LOW、TOUCH…）都在函式被呼叫時才讀。save.san 只用自己的常數與 ctx（計畫書 1.3 表）。
   ============================================================ */
(() => {
  /* ---------- 常數 ---------- */
  const RAD = Math.PI / 180;
  // 每一步的門檻（quest.md 6.2）：雲橋①雲朵 10 份、雲橋②雲朵 6＋風鈴 6、地基要做過 10 種＋訂料 ¥5,000、展廳粉絲 800＋三種各 5 瓶、
  // 穹頂營收 ¥40,000＋全部種類＋月光 5 瓶＋風暴核心；雲朵傘 ¥300（裁定 A5，ISLE_OWN.umb.cost 優先）、弓 ¥1,500（A6）
  const QG = { b1: 10, b2: 6, made4: 10, order: 5000, fans: 800, rack: 5, earned: 40000, moon: 5, umb: 300, bow: 1500 };
  const RACK_SP = ['cloud', 'chime', 'rainbow', 'moonl'];  // 材料架 rack[0..3] 收的種類（A3 的 id；月光沿用 moonl）；rack[4]＝風暴核心（2.14）
  const ST_MAX = 8;                                       // 主線 8 步（st 0～8）
  // 雲朵磚模（6.6）：位置 [x, z]、正面朝向（方位°）、哪座島、凹槽幾排（種類、格數）、對應 br 的索引、台寬（m）、橋分幾段。
  // quest.md 的 (23.5, 33.0)、(−40.5, 18.5) 會和世界模組立的牌坊柱子（離中心 ±1.9 m）疊在一起，所以挪到牌坊內側、路旁約 1.7 m，正面朝向小路
  const MOLD = {
    b1: { at: [21.7, 33.3], face: 142, isle: 'P', rows: [['cloud', 10]], bi: [0], w: 1.3, n: 10 },
    b2: { at: [-39.2, 20.5], face: 290, isle: 'R', rows: [['cloud', 6], ['chime', 6]], bi: [1, 2], w: 1.6, n: 12 },
  };
  const MOLD_H = .62;                                              // 磚模台面高（m）：比腰低，站著往下看得到凹槽
  // 月光之巔的工棚一帶（quest.md 6.7.2）：世界模組畫了工棚、桌子、材料架的木頭，這裡放上面的東西
  const SHED = { at: [-15.1, -35.2], face: 36, table: .84 };       // 舊工棚中心、開口朝 36°、桌面高（m）
  const ORDER = { at: [-11.1, -36.3], face: 36, h: .78 };          // 訂料簿的小桌（字面朝 36°）、桌面高（m）
  const RACK = { at: [-13.2, -37.8], face: 36, shelf: 1.28, gap: .24 }; // 材料架中心、正面朝向、最上層板面高（m）、瓶距（m）；瓶子只放最上層（下兩層有世界模組的木箱）
  const SLATE = { at: [-13.9, -36.8], face: 36, h: 2.75, w: 1.6, d: .8, px: [512, 256], far: 25 }; // 工程看板：中心高（m，下緣壓在工棚前簷 2.35 m 上）、寬高（m）、畫布（px）、多遠內才更新字（m）
  const BOARD = { w: 1.6, h: 1.0, y: 1.5 };                        // 雲港任務板的軟木板：寬、高、中心離地（m）；位置與朝向在 ISLE_MAP.spots.P.board
  const AY = { r: 8, dy: 3, near: 6, door: 2.5, back: 8, far: 16, turn: 1.0, look: 6, show: 40 }; // 阿雲：說話距離（m）、高度差上限、離店門口多近想去櫃台、多近一定換、離開多遠想回棧橋、多遠一定換、轉頭上限（rad）、轉頭距離、多遠內才畫（m）
  const GROW = { dur: .55, fly: .45, gap: .4, wave: .07 };        // 長一段：長出來（s）、白光滑過去（s）、「能放的都放」每份間隔（s，也是多人訊息的間隔）、接通時亮一遍每段間隔（s）
  const NET_R = { from: 8, me: 12, dy: 6 };                       // 一起放（quest.md 7.5）：發送者離東西 ≤ 8 m、自己 ≤ 12 m、高度差 ≤ 6 m（同一層）
  const NOTE = [523.3, 587.3, 659.3, 698.5, 784, 880, 987.8, 1046.5, 1174.7, 1318.5, 1396.9, 1568]; // 每放一份往上一個音（Do Re Mi…高八度 Do，再往上，6.3.2）
  // qfx（2.14：任務線一次性的東西，不靠 hasPaper）：位元 0～11 旗標；位元 12～15 上次看任務板時的 st（圖釘換色）；16～20 阿雲上次說到哪個狀態
  const QFX = { arr: 1, pc: 2, b1: 4, b2: 8, board: 12, qs: 16 };
  const COL = { obj: '#c4b5fd', cloud: '#f8fafc', chime: '#fde68a', wood: '#a07850', dark: '#5b4636', stone: '#e2e8f0', stone2: '#cbd5e1', slot: '#94a3b8' }; // 目標列顏色（ui.md 10.16-3）、雲、風鈴段、木頭、看板框、雲石、凹槽
  // 島與島怎麼走（route）：[甲, 乙, 橋代號（第幾步通看 ISLE_MAP.bridges）, 甲那一頭的點, 乙那一頭的點, [名字]]；U6＝通天風柱（只能從 W 上去、要撐傘）
  const LINKS = [
    ['P', 'R', 'rb', [1.05, 43, 120.4], [-21.15, 36, 132.4], ['牧場橋頭', '牧場東門']],
    ['P', 'B', 'b1', [26, 33, 120.4], [48, 2, 138.4], ['雲橋①橋頭', '雲橋①橋頭']],
    ['R', 'W', 'b2', [-42, 17, 140.4], [-47, -2, 150.4], ['雲橋②橋頭', '雲橋②橋頭']],
    ['B', 'S', 'sw', [46.5, -22.9, 160.4], [43.6, -38.5, 160.4], ['風暴台步道', '風暴台南口']],
    ['S', 'M', 'b3', [26.6, -47.8, 160.4], [16.5, -44.5, 164.4], ['雲橋③橋頭', '雲橋③橋頭']],
    ['W', 'M', 'U6', [-34, -12, 150.4], null, ['起風台', '']],
  ];
  const ISN = { P: '雲港', R: '牧場', W: '瀑布島', B: '風鈴島', S: '風暴台', M: '月光之巔' }; // 「還沒做過：雲朵（牧場）」括號裡的短名（≤ 4 字，6.4）
  // 雲團 InstancedMesh 的索引：信、核心、白光、月光 5、材料架 15、磚模①凹槽 10、磚模②凹槽 12、橋① 10 段 × 2 團、橋② 12 段 × 2 團。
  // 只畫到最後一個用到的那一團（mesh.count）：橋接通、段收起來之後只剩前面幾十團（三角形照 count 算）
  const PX = { mail: 0, core: 1, fly: 2, moon: 3, rack: 8, m1: 23, m2: 33, b1: 45, b2: 65, n: 89 };

  /* ---------- 小工具 ---------- */
  const qOn = () => (typeof ISLE_LIVE !== 'undefined' && ISLE_LIVE) || (typeof isDev === 'function' && isDev()); // 完整主線開不開（一般玩家等 ISLE_LIVE）
  const gateOk = () => (typeof ISLE_OPEN !== 'undefined' && ISLE_OPEN) || qOn();                               // 熱氣球站開不開（同 sky-ride.js）
  const unlockOk = () => !!(S.own && S.own.coat && S.cave && S.cave.seen && S.cave.seen.ice);                  // A13
  const E = () => (TOUCH ? '點擊' : '按 E');
  const PICK = () => (TOUCH ? '點卡片' : '按 1 ');
  const sky = () => S.sky;
  const gelN = sp => (S.gel && S.gel[sp]) || 0;
  const spName = sp => { const s = typeof SP !== 'undefined' && SP[sp]; return s ? s.name.replace(/史萊姆$/, '') : sp; };
  const spCol = sp => { const s = typeof SP !== 'undefined' && SP[sp]; return s ? s.color : '#e2e8f0'; };
  const madeN = () => SPECIES.filter(s => S.codex[s.id] && S.codex[s.id].made > 0).length;
  const allN = () => (typeof GOAL !== 'undefined' && GOAL.species) || SPECIES.length;
  const qfx = b => !!(sky().qfx & b);
  const qfxSet = b => { sky().qfx |= b; };
  const qfxGet = (sh, bits) => (sky().qfx >> sh) & ((1 << bits) - 1);
  const qfxPut = (sh, bits, v) => { const m = ((1 << bits) - 1) << sh; sky().qfx = (sky().qfx & ~m) | ((v << sh) & m); };
  const snd = (k, ...a) => { try { if (sfx[k]) sfx[k](...a); } catch (e) { } };
  const chime = (f, vol = .05, len = .5) => { try { tkPlay((ac, t) => { tone(f, t, len, vol, 'sine'); tone(f * 2, t + .01, len * .6, vol * .25, 'triangle'); }); } catch (e) { } };
  const think = t => { try { return bark(SELF, t); } catch (e) { return null; } };
  const gy = (x, z, y0) => { const y = isleG(x, z, y0 + 4); return y == null ? y0 : y; }; // 島面高度（找不到就用島的主面）
  const fwdOf = b => [Math.sin(b * RAD), -Math.cos(b * RAD)];   // 方位 → 前方 (x, z)
  const rightOf = b => [Math.cos(b * RAD), Math.sin(b * RAD)];  // 方位 → 右手邊 (x, z)
  const ryOf = b => Math.PI - b * RAD;                          // 方位 → 讓本地 +z 朝那個方位的 rotation.y
  const isleY = id => ISLE_MAP.isles[id].y;
  const stOpen = () => (typeof isleStOpen === 'function' ? isleStOpen() : (S.sky && S.sky.st) || 0);
  const brOpen = k => { const B = ISLE_MAP.bridges[k]; return !!B && (B.open <= 1 || stOpen() >= B.open); };
  const world = () => ISLE.mod.world && ISLE.mod.world.api;
  const museum = () => ISLE.mod.museum && ISLE.mod.museum.api;
  const bossApi = () => ISLE.mod.boss && ISLE.mod.boss.api;
  const beaten = () => { const b = bossApi(); try { if (b && b.beaten && b.beaten()) return true; } catch (e) { } return !!(sky().boss && sky().boss.done); };
  const hasCore = () => !!(sky().core || (sky().boss && sky().boss.done && !sky().rack[4]));

  /* ---------- 存檔（2.14；game.js:244 讀檔時就呼叫：只能用 ctx 與這個檔案的常數） ---------- */
  const SAVE_KEYS = ['ul', 'st', 'br', 'plan', 'paid', 'rack', 'board', 'mail', 'shop', 'qfx'];
  const umbCost = () => (ISLE_OWN.umb && ISLE_OWN.umb.cost) || QG.umb;
  function fresh() { return { ul: 0, st: 0, br: [0, 0, 0], plan: 0, paid: 0, rack: [0, 0, 0, 0, 0], board: { d: 0, k: [], f: 0 }, mail: [], shop: { owe: 0 }, qfx: 0 }; }
  function san(o, c) {
    const br = c.arr(o.br, 3), rk = c.arr(o.rack, 5), sh = c.obj(o.shop), bd = c.obj(o.board), mail = [], ks = [];
    for (const m0 of c.arr(o.mail, 40)) { const m = c.obj(m0), sp = c.sp(m.sp), n = c.int(m.n, 0, 5, 0); if (sp && n >= 1 && mail.length < 10) mail.push({ sp, n }); } // 壞的那一筆丟掉，最多 10 筆
    for (const k of c.arr(bd.k, 3)) if (typeof k === 'string' && /^[a-z0-9_]{1,16}$/.test(k) && !ks.includes(k)) ks.push(k);
    return {
      ul: c.int(o.ul, 0, 1, 0), st: c.int(o.st, 0, ST_MAX, 0),
      br: [c.int(br[0], 0, QG.b1, 0), c.int(br[1], 0, QG.b2, 0), c.int(br[2], 0, QG.b2, 0)],
      plan: c.bool(o.plan) ? 1 : 0, paid: c.bool(o.paid) ? 1 : 0,
      rack: [c.int(rk[0], 0, QG.rack, 0), c.int(rk[1], 0, QG.rack, 0), c.int(rk[2], 0, QG.rack, 0), c.int(rk[3], 0, QG.moon, 0), c.int(rk[4], 0, 1, 0)],
      board: { d: c.day(bd.d), k: ks, f: c.int(bd.f, 0, 7, 0) },
      mail,
      shop: { owe: c.int(sh.owe, 0, 9999, 0) > 0 ? umbCost() : 0 }, // 舊存檔（sky-move.js 暫管時）一樣是 { owe }：欠過就是一把傘的錢
      qfx: c.bits(o.qfx, 24),
    };
  }
  // 跨欄位修正（2.14）：st 和其他欄位矛盾時以 st 為準
  function fix(s) {
    const st = +s.st || 0;
    if (!Array.isArray(s.br)) s.br = [0, 0, 0]; if (!Array.isArray(s.rack)) s.rack = [0, 0, 0, 0, 0];
    if (st >= 1) s.ul = 1;
    if (st >= 2) s.br[0] = QG.b1;
    if (st >= 3) s.br[1] = s.br[2] = QG.b2;
    if (st >= 4) s.plan = s.paid = 1;
    if (s.paid) s.plan = 1;                                     // 沒拿藍圖付不了錢
    if (st >= 5) s.rack[0] = s.rack[1] = s.rack[2] = QG.rack;
    if (st >= 7) { s.rack[3] = QG.moon; s.rack[4] = 1; }
    return s;
  }

  /* ---------- 執行期狀態 ---------- */
  const ST = {
    built: false, sec: 0, on: null, dirty: true, log: [], show: null, sends: [], anim: [],
    grown: { b1: 0, b2: 0 }, open: { b1: false, b2: false }, hideT: { b1: 0, b2: 0 }, br: {}, segs: {}, fr: {},
    puff: null, puffDirty: false, props: {}, propSig: '', its: [], slate: null, slateSig: '', font: false, ay: null, zsk: null, mat: null,
  };
  const TM = new THREE.Matrix4(), TQ = new THREE.Quaternion(), TE = new THREE.Euler(), TV = new THREE.Vector3(), TS = new THREE.Vector3(), TC = new THREE.Color(), TP = new THREE.Vector3();

  /* ---------- 主線狀態機 ---------- */
  const STEP_NAME = ['', '抵達雲港', '修好雲橋①', '修好雲橋②', '博物館地基', '博物館展廳', '讓風暴台放晴', '蓋穹頂', '月光祭'];
  const STEP_NOTE = ['', '搭熱氣球到了雲港', '修好往風鈴島的雲橋', '修好往彩虹瀑布島的雲橋，通天風柱醒了', '訂好博物館的料，地基要開工了', '展廳可以開工了', '風暴台放晴了', '穹頂的材料都齊了', '博物館開館了'];
  // 往前到第 n 步（只有這裡寫 S.sky.st）：n ≤ st 什麼都不做（可以重複呼叫）
  function advance(n, why) {
    const s = sky(); if (!s) return false; n = clamp(Math.round(+n || 0), 0, ST_MAX); if (n <= s.st) return false;
    const st0 = s.st; s.st = n; fix(s);
    try { isleRefresh(); } catch (e) { isleErr(e, 'quest.advance'); }
    objSig = ''; ST.dirty = true;
    if (STEP_NOTE[n] && why !== 'dev' && qOn()) { try { note('isle', STEP_NOTE[n]); } catch (e) { } } // 最小可玩版本（ISLE_LIVE 之前的一般玩家）：和以前一樣不記
    try { if (qOn()) saveCloud(); else save(); } catch (e) { }
    ST.log.push({ t: +((W && W.t) || 0).toFixed(1), from: st0, to: n, why: why || '' }); if (ST.log.length > 20) ST.log.shift();
    return true;
  }
  // 這一步的條件都到了沒（每秒、放完材料、讀檔後）
  function check() {
    const s = sky(); if (!s || !qOn()) return;
    const st = s.st, r = s.rack;
    if (st === 1 && s.br[0] >= QG.b1 && !ST.show) advance(2, 'bridge');
    else if (st === 2 && s.br[1] >= QG.b2 && s.br[2] >= QG.b2 && !ST.show) advance(3, 'bridge');
    else if (st === 3 && s.plan && s.paid) advance(4, 'order');
    else if (st === 4 && r[0] >= QG.rack && r[1] >= QG.rack && r[2] >= QG.rack && S.fans >= QG.fans) advance(5, 'hall');
    else if (st === 5 && beaten()) { const B = ISLE.mod.boss, b = B && B.api, act = !!((b && b.active && b.active()) || (B && B.busy && B.busy())); if (!act) advance(6, 'boss'); } // 放晴演出由風暴王模組自己在 8 s 時呼叫 advance(6)；這裡是保險（演完、朋友打贏過的舊存檔）
    else if (st === 6 && r[3] >= QG.moon && r[4] >= 1 && S.earned >= QG.earned && madeN() >= allN()) advance(7, 'dome');
  }
  // 第 step 步要什麼（介面的工程單、博物館工程、看板共用）：[{ t, n, of, ok, sp, ic, lock }]
  function needOf(step) {
    const s = sky(), st = s.st, r = s.rack, made = madeN(), all = allN(), g = (t, sp, n, of) => ({ t, sp, n: Math.min(n, of), of, ok: n >= of });
    switch (step) {
      case 1: return [{ t: '搭熱氣球上雲港', ok: st >= 1, ic: 'check' }];
      case 2: return [g('雲朵凝膠', 'cloud', s.br[0], QG.b1)];
      case 3: return [g('雲朵凝膠', 'cloud', s.br[1], QG.b2), g('風鈴凝膠', 'chime', s.br[2], QG.b2)];
      case 4: return [{ t: '奶奶的藍圖', ok: !!s.plan, ic: 'check' }, { t: '做過的種類', n: Math.min(made, QG.made4), of: QG.made4, ok: made >= QG.made4, ic: 'check' }, { t: '訂料 ' + fmt(QG.order), ok: !!s.paid, ic: 'money' }];
      case 5: return [{ t: '粉絲', n: Math.min(Math.floor(S.fans), QG.fans), of: QG.fans, ok: S.fans >= QG.fans, ic: 'fans' }, g('雲朵凝膠', 'cloud', r[0], QG.rack), g('風鈴凝膠', 'chime', r[1], QG.rack), g('彩虹凝膠', 'rainbow', r[2], QG.rack)];
      case 6: return [{ t: '雲杉獵弓', ok: !!S.own.bow || st >= 6, ic: 'check' }, { t: '打贏風暴王', ok: st >= 6 || beaten(), ic: 'check', lock: st < 5 }];
      case 7: return [{ t: '營收', n: Math.min(Math.floor(S.earned), QG.earned), of: QG.earned, ok: S.earned >= QG.earned, ic: 'money' }, { t: '做過的種類', n: Math.min(made, all), of: all, ok: made >= all, ic: 'check' }, Object.assign(g('月光凝膠', 'moonl', r[3], QG.moon), { lock: st < 5 }), { t: '風暴核心', ok: r[4] >= 1, ic: 'check', lock: st < 5 }];
      case 8: return [{ t: '巨樹開花的那一夜', ok: !!(S.moon && S.moon.b), ic: 'check' }, { t: '月光祭', ok: st >= 8, ic: 'check' }];
    }
    return [];
  }
  // 還沒完成的步驟裡，sp 還要交幾份（給空島史萊姆的每日上限例外：slimes.md 5.9 的 isleNeedLeft）
  function needLeft(sp, s) {
    s = s || sky(); if (!s) return 0; const st = s.st, r = s.rack; let n = 0;
    if (sp === 'cloud') { if (st <= 1) n += QG.b1 - s.br[0]; if (st <= 2) n += QG.b2 - s.br[1]; if (st <= 4) n += QG.rack - r[0]; }
    if (sp === 'chime') { if (st <= 2) n += QG.b2 - s.br[2]; if (st <= 4) n += QG.rack - r[1]; }
    if (sp === 'rainbow' && st <= 4) n += QG.rack - r[2];
    if (sp === 'moonl' && st <= 6) n += QG.moon - r[3];
    return Math.max(0, n);
  }

  /* ---------- 雲團（1 個 InstancedMesh：橋段、凹槽、瓶子、核心、信、白光） ---------- */
  function puffSet(i, x, y, z, ry, rz, sx, sy, sz, col) {
    const m = ST.puff; if (!m || i < 0 || i >= PX.n) return;
    TE.set(0, ry || 0, rz || 0, 'YZX'); TQ.setFromEuler(TE); TV.set(x, y, z); TS.set(sx, sy, sz); TM.compose(TV, TQ, TS); m.setMatrixAt(i, TM); PUSE[i] = 1;
    if (col != null) { TC.set(col); m.setColorAt(i, TC); }
    ST.puffDirty = true;
  }
  function puffHide(i) { if (!ST.puff || !PUSE[i]) return; TM.makeScale(0, 0, 0); ST.puff.setMatrixAt(i, TM); PUSE[i] = 0; ST.puffDirty = true; }
  const PUSE = new Uint8Array(PX.n); // 哪幾團現在畫著
  function puffFlush() { const m = ST.puff; if (!m || !ST.puffDirty) return; ST.puffDirty = false; let top = PX.n - 1; while (top >= 0 && !PUSE[top]) top--; m.count = top + 1; m.visible = !!ST.on && top >= 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  function buildPuff() {
    const g = new THREE.IcosahedronGeometry(1, LOW ? 0 : 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, emissive: new THREE.Color('#3b4252') }); // emissive：雲的背光面不會黑掉（同 sky-move 接人的雲）
    const m = new THREE.InstancedMesh(g, mat, PX.n); m.name = 'isleQPuff'; m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    TM.makeScale(0, 0, 0); TC.set('#ffffff'); for (let i = 0; i < PX.n; i++) { m.setMatrixAt(i, TM); m.setColorAt(i, TC); } m.count = 0;
    ST.puff = m; isleObj(m, { layer: 'sky' });
  }

  /* ---------- 雲橋：長出來的段（走路面＋畫面） ---------- */
  // 每座橋切成 n 段；第 j 段在已經放了 > j 份、而且整座橋還沒接通時可以走（接通之後交給世界模組的橋）。走路面不加雲邊：從半座橋掉下去照常被雲接住
  function bridgeWalk(k) {
    const W1 = world(), o = W1 && W1.bridge && W1.bridge(k), I = MOLD[k], B = ISLE_MAP.bridges[k]; if (!o || !I || !B) return;
    const n = I.n, L = o.L, from = W1.shape ? W1.shape(B.from) : null;
    ST.br[k] = o;
    for (let j = 0; j < n; j++) {
      const la = j * L / n - (j ? .3 : 2.5), lb = (j + 1) * L / n + .3, len = lb - la; // 段與段重疊 0.3 m；第一段往島裡多伸 2.5 m（島緣起伏不留縫）
      const [ax, az] = o.p(la), [bx, bz] = o.p(lb), dx = bx - ax, dz = bz - az, dl = Math.hypot(dx, dz) || 1, isl = j === 0 ? from : null;
      isleStrip(k, ax, az, bx, bz, B.w / 2, (t, s) => {
        if (ST.open[k] || ST.grown[k] <= j) return null;
        const l = la + t * len;
        if (l < 0 && isl && isl.top && isl.top(ax + dx * t + s * dz / dl, az + dz * t - s * dx / dl) != null) return null; // 往島裡多伸的那一截：島面在的地方交給島
        return o.y(l);
      }, 'cloud', t => o.y(la + t * len) - .8);
    }
    // 每段畫兩團（左右各一，順著橋面的坡度）：先把位置、方向算好
    const segs = []; for (let j = 0; j < n; j++) { const lm = (j + .5) * L / n, [x, z] = o.p(lm), [x2, z2] = o.p(lm + .4), y = o.y(lm), y2 = o.y(lm + .4), dx = x2 - x, dz = z2 - z, h = Math.hypot(dx, dz) || 1; segs.push({ x, z, y, ry: Math.atan2(-dz, dx), rz: Math.atan2(y2 - y, h), nx: -dz / h, nz: dx / h, len: L / n }); }
    ST.segs[k] = segs;
  }
  // 第 j 段的顏色：橋②雲朵的段白色、風鈴的段帶淡金色（放的順序沒存，照兩種的份數交錯排）
  function segCol(k, j) {
    if (k === 'b1') return COL.cloud;
    const s = sky(), c = s.br[1], b = s.br[2]; let ci = 0, bi = 0;
    for (let i = 0; i <= j; i++) { const useC = ci < c && (i % 2 === 0 || bi >= b); if (i === j) return useC ? COL.cloud : COL.chime; if (useC) ci++; else bi++; }
    return COL.cloud;
  }
  function segShow(k, j, sc, col) {
    const g = ST.segs[k] && ST.segs[k][j]; if (!g) return; const base = PX[k] + j * 2, w = .85;
    for (let s = 0; s < 2; s++) {
      if (sc <= 0) { puffHide(base + s); continue; }
      const sd = s ? w : -w; puffSet(base + s, g.x + g.nx * sd, g.y - .34, g.z + g.nz * sd, g.ry, g.rz, g.len * .6 * sc, .37 * sc, 1.2 * sc, col || segCol(k, j)); // 扁扁的兩團：頂比走路面高 3 cm
    }
  }
  const animating = (k, j) => { for (const a of ST.anim) if (a.k === k && a.j === j) return true; return false; };
  // 依存檔重畫全部橋段（讀檔、跳步、接通）
  function segsSync() {
    for (const k of ['b1', 'b2']) {
      const n = MOLD[k].n, gr = ST.grown[k], hide = ST.open[k] && ST.hideT[k] <= 0;
      for (let j = 0; j < n; j++) if (!animating(k, j)) segShow(k, j, !hide && j < gr ? 1 : 0);
    }
  }
  // 整座橋接通之後：世界模組的完整雲橋建好了（核心工作佇列裡沒有 world:bridge… 的工作）再過 1.2 s 才收起自己的段
  const bridgeJob = () => { if (typeof isleJobs !== 'function') return false; for (const n of isleJobs().left) if (n.indexOf('world:bridge') === 0) return true; return false; };
  function openSync(dt) {
    for (const k of ['b1', 'b2']) {
      const op = brOpen(k);
      if (op !== ST.open[k]) { ST.open[k] = op; ST.hideT[k] = op ? 1.2 : 0; segsSync(); }
      if (op && ST.hideT[k] > 0 && !bridgeJob()) { ST.hideT[k] -= dt; if (ST.hideT[k] <= 0) segsSync(); }
    }
  }

  /* ---------- 靜態道具（每座島 1 個網格，只在那座島的 L2 開著時畫） ---------- */
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d), CYL = (r0, r1, h, n) => new THREE.CylinderGeometry(r0, r1, h, n || 8), ICO = d => new THREE.IcosahedronGeometry(1, d || 0);
  // 在 o（{ x, z, y, face }）的座標系放東西：u＝往右、v＝往前、h＝離地；回傳 Matrix4（M4，game.js:707）
  const at = (o, u, v, h, rx, ryAdd, rz, sx, sy, sz) => { const f = fwdOf(o.face), r = rightOf(o.face), k = sx == null ? 1 : sx; return M4(o.x + r[0] * u + f[0] * v, o.y + h, o.z + r[1] * u + f[1] * v, rx || 0, ryOf(o.face) + (ryAdd || 0), rz || 0, k, sy == null ? k : sy, sz == null ? k : sz); };
  const atXZ = (o, u, v) => { const f = fwdOf(o.face), r = rightOf(o.face); return [o.x + r[0] * u + f[0] * v, o.z + r[1] * u + f[1] * v]; };
  function propMesh(id, parts) {
    const old = ST.props[id]; if (old) { old.geometry.dispose(); old.geometry = mergeParts(parts); return old; }
    const m = new THREE.Mesh(mergeParts(parts), ST.mat || (ST.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 }))); // 和地面共用 program
    m.name = 'isleQ' + id; m.castShadow = !LOW; m.receiveShadow = !LOW; ST.props[id] = m; isleObj(m, { layer: 'sky', isle: id }); return m;
  }
  // 各東西的座標系（島面高度算一次存起來：G() 不便宜，動畫每格要用）
  const fr = (key, x, z, isle, face) => ST.fr[key] || (ST.fr[key] = { x, z, y: gy(x, z, isleY(isle)), face });
  const frame = k => fr(k, MOLD[k].at[0], MOLD[k].at[1], MOLD[k].isle, MOLD[k].face);
  const rackFrame = () => fr('rack', RACK.at[0], RACK.at[1], 'M', RACK.face);
  const slateFrame = () => fr('slate', SLATE.at[0], SLATE.at[1], 'M', SLATE.face);
  const shedFrame = () => fr('shed', SHED.at[0], SHED.at[1], 'M', SHED.face);
  const orderFrame = () => fr('order', ORDER.at[0], ORDER.at[1], 'M', ORDER.face);
  const boardFrame = () => { const b = ISLE_MAP.spots.P.board; return fr('board', b[0], b[1], 'P', b[3]); };
  const mailFrame = () => { const b = ISLE_MAP.spots.P.mail; return fr('mail', b[0], b[1], 'P', 45); };
  const slotPer = k => (MOLD[k].rows.length === 1 ? MOLD[k].n / 2 : MOLD[k].rows[0][1]);
  // 第 i 個凹槽在台面上的位置（兩排；u 往右、v 往前）
  function slotUV(k, i) { const I = MOLD[k], per = slotPer(k), r = Math.floor(i / per), c = i % per, du = (I.w - .3) / Math.max(1, per - 1); return [-(I.w - .3) / 2 + c * du, r ? .15 : -.15]; }
  // 雲朵磚模：雲石台座＋台面上的凹槽（裡面的凝膠是雲團）＋每排左邊一顆顏色方塊（那一排收什麼）＋腳邊幾團雲
  function moldParts(p, k) {
    const I = MOLD[k], o = frame(k), w = I.w, per = slotPer(k);
    p.push([BOX(w, MOLD_H, .66), COL.stone, at(o, 0, 0, MOLD_H / 2)], [BOX(w + .1, .08, .74), COL.stone2, at(o, 0, 0, MOLD_H - .02)]);
    for (let i = 0; i < per * 2; i++) { const [u, v] = slotUV(k, i); p.push([CYL(.085, .085, .03, 10), COL.slot, at(o, u, v, MOLD_H + .02)]); }
    for (let r = 0; r < 2; r++) p.push([BOX(.1, .05, .1), spCol(I.rows[Math.min(r, I.rows.length - 1)][0]), at(o, -w / 2 - .02, r ? .15 : -.15, MOLD_H + .04)]);
    for (let i = 0; i < 5; i++) { const a = i * 1.3; p.push([ICO(1), i % 2 ? '#ffffff' : '#f1f5f9', at(o, Math.cos(a) * w * .55, Math.sin(a) * .42, .12, 0, a, 0, .32, .2, .28)]); }
  }
  // 雲港任務板：兩根柱子、小屋頂、軟木板、做完的工程單（右邊疊著、蓋章的小紅點）、這一步的單子（還沒看過＝紅圖釘）
  function boardParts(p) {
    const o = boardFrame(), H = BOARD.y, st = sky().st;
    for (const u of [-.88, .88]) p.push([BOX(.1, 2.25, .1), '#8b5e34', at(o, u, -.04, 1.12)]);
    p.push([BOX(BOARD.w + .14, BOARD.h + .14, .05), '#7c4a24', at(o, 0, -.06, H)], [BOX(BOARD.w, BOARD.h, .04), '#c99a64', at(o, 0, -.03, H)]);
    p.push([BOX(2.0, .06, .42), '#b45309', at(o, 0, .02, 2.18, -.25)]);
    const done = Math.min(7, st), cols = ['#fef9c3', '#e0f2fe', '#fce7f3', '#dcfce7'];
    for (let i = 0; i < done; i++) { const u = .38 + (i % 3) * .19, h = H + .3 - Math.floor(i / 3) * .28; p.push([BOX(.16, .22, .006), cols[i % 4], at(o, u, -.005, h, 0, 0, ((i * 37) % 9 - 4) * .03)], [BOX(.05, .05, .01), '#ef4444', at(o, u, .002, h + .085)]); }
    if (st < ST_MAX) {
      p.push([BOX(.5, .62, .006), '#fffdf5', at(o, -.32, -.005, H + .02, 0, 0, -.03)], [BOX(.06, .06, .012), qfxGet(QFX.board, 4) < st ? '#ef4444' : '#facc15', at(o, -.32, .004, H + .3)]);
      for (let i = 0; i < 4; i++) p.push([BOX(.34 - (i % 2) * .08, .018, .007), '#94a3b8', at(o, -.34, -.001, H + .14 - i * .09)]); // 單子上的鉛筆字（一行一條灰線）
    }
  }
  // 第 i 個瓶子沿架子的位置（u，往右為正）：三排各 5 瓶、組與組中間留空；月光 5 瓶靠左、右端是風暴核心的托座
  const rackU = (i, moon) => moon ? -1.5 + i * .3 : -1.75 + (i % 5) * RACK.gap + Math.floor(i / 5) * 1.3;
  // 月光之巔：鐵盒（打開後露出金剪刀）、訂料簿的小桌（付過錢蓋上、封面蓋紅章）、最上層的瓶子殼、核心托座、工程看板的框
  function mParts(p) {
    const s = sky();
    { const o = shedFrame(), t = SHED.table;
      p.push([BOX(.42, .16, .28), '#64748b', at(o, 0, 0, t + .08)], [BOX(.36, .02, .22), '#1e293b', at(o, 0, 0, t + .161)]);
      if (s.plan) p.push([BOX(.42, .02, .28), '#94a3b8', at(o, 0, -.2, t + .25, -1.25)], [BOX(.03, .012, .2), '#fbbf24', at(o, -.04, 0, t + .17, 0, .3)], [BOX(.03, .012, .2), '#fbbf24', at(o, .04, 0, t + .17, 0, -.3)]);
      else p.push([BOX(.43, .03, .29), '#94a3b8', at(o, 0, 0, t + .175)], [BOX(.06, .04, .02), '#fbbf24', at(o, 0, .15, t + .15)]); }
    { const o = orderFrame(), h = ORDER.h;
      p.push([BOX(.72, .05, .52), COL.wood, at(o, 0, 0, h)]); for (const [u, v] of [[-.3, -.2], [.3, -.2], [-.3, .2], [.3, .2]]) p.push([BOX(.05, h, .05), '#8b6b48', at(o, u, v, h / 2)]);
      if (s.paid) p.push([BOX(.34, .05, .42), '#7c2d12', at(o, 0, 0, h + .05)], [BOX(.14, .012, .14), '#ef4444', at(o, .04, .02, h + .08, 0, .2)]);
      else p.push([BOX(.24, .015, .34), '#fef3c7', at(o, -.12, 0, h + .04, 0, 0, .08)], [BOX(.24, .015, .34), '#fef3c7', at(o, .12, 0, h + .04, 0, 0, -.08)], [CYL(.008, .008, .22, 5), '#f59e0b', at(o, .2, .1, h + .05, 0, .6, Math.PI / 2)]); }
    { const o = rackFrame(), moon = s.st >= 5, nb = moon ? 5 : 15;
      for (let i = 0; i < nb; i++) { const u = rackU(i, moon); p.push([CYL(.06, .068, .2, 8), '#64748b', at(o, u, .08, RACK.shelf + .1)], [CYL(.045, .045, .04, 8), moon ? '#c4b5fd' : spCol(RACK_SP[Math.floor(i / 5)]), at(o, u, .08, RACK.shelf + .24)]); } // 空瓶＝深色剪影、瓶蓋是那一排的顏色；裝滿時凝膠團（雲團）比剪影大一圈，整個蓋過去
      if (moon) p.push([CYL(.12, .15, .1, 10), '#94a3b8', at(o, 1.55, .08, RACK.shelf + .05)], [new THREE.TorusGeometry(.12, .02, 4, 12), '#64748b', at(o, 1.55, .08, RACK.shelf + .14, Math.PI / 2)]); }
    { const o = slateFrame(); p.push([BOX(SLATE.w + .12, SLATE.d + .12, .05), COL.dark, at(o, 0, -.04, SLATE.h)], [BOX(SLATE.w, SLATE.d, .03), '#2f3b36', at(o, 0, -.02, SLATE.h)], [BOX(.05, .45, .05), COL.dark, at(o, -.6, -.06, SLATE.h - SLATE.d / 2 - .1)], [BOX(.05, .45, .05), COL.dark, at(o, .6, -.06, SLATE.h - SLATE.d / 2 - .1)]); }
  }
  const propSig = () => { const s = sky(); return [s.st, s.plan, s.paid, qfxGet(QFX.board, 4) < s.st].join(); };
  function propsBuild() {
    if (!ST.built) return;
    const p1 = []; moldParts(p1, 'b1'); boardParts(p1); propMesh('P', p1);
    const p2 = []; moldParts(p2, 'b2'); propMesh('R', p2);
    const p3 = []; mParts(p3); propMesh('M', p3);
    ST.propSig = propSig(); ST.dirty = true;
  }
  // 凹槽、瓶子、核心、信：依存檔擺雲團
  function fillSync() {
    const s = sky(); if (!ST.puff) return;
    for (const k of ['b1', 'b2']) {
      const I = MOLD[k], o = frame(k), base = k === 'b1' ? PX.m1 : PX.m2, per = slotPer(k);
      for (let i = 0; i < I.n; i++) {
        const row = I.rows.length === 1 ? 0 : Math.floor(i / per), sp = I.rows[row][0], cnt = s.br[I.bi[row]], ii = I.rows.length === 1 ? i : i % per;
        if (ii < cnt) { const [u, v] = slotUV(k, i), [x, z] = atXZ(o, u, v); puffSet(base + i, x, o.y + MOLD_H + .06, z, 0, 0, .08, .06, .08, spCol(sp)); } else puffHide(base + i);
      }
    }
    const o = rackFrame(), moon = s.st >= 5;
    for (let i = 0; i < 15; i++) { const r = Math.floor(i / 5); if (!moon && (i % 5) < s.rack[r]) { const [x, z] = atXZ(o, rackU(i, false), .08); puffSet(PX.rack + i, x, o.y + RACK.shelf + .11, z, 0, 0, .082, .118, .082, spCol(RACK_SP[r])); } else puffHide(PX.rack + i); }
    for (let i = 0; i < 5; i++) { if (moon && i < s.rack[3]) { const [x, z] = atXZ(o, rackU(i, true), .08); puffSet(PX.moon + i, x, o.y + RACK.shelf + .11, z, 0, 0, .082, .118, .082, '#ddd6fe'); } else puffHide(PX.moon + i); }
    if (moon && s.rack[4]) { const [x, z] = atXZ(o, 1.55, .08); puffSet(PX.core, x, o.y + RACK.shelf + .3, z, 0, 0, .16, .16, .16, '#a5b4fc'); } else puffHide(PX.core);
    const ml = mailFrame(); if (s.st >= 1 && (s.mail.length > 0 || !qfx(QFX.pc))) puffSet(PX.mail, ml.x + .05, ml.y + 1.36, ml.z - .12, .8, 0, .16, .03, .11, '#fffdf5'); else puffHide(PX.mail); // 信箱口露出一角白信封
  }

  /* ---------- 工程看板（黑板＋粉筆字） ---------- */
  function slateBuild() {
    const c = document.createElement('canvas'); c.width = SLATE.px[0]; c.height = SLATE.px[1];
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SLATE.w * .96, SLATE.d * .94), new THREE.MeshBasicMaterial({ map: tex, fog: true }));
    const o = slateFrame(), f = fwdOf(o.face); m.position.set(o.x + f[0] * .01, o.y + SLATE.h, o.z + f[1] * .01); m.rotation.y = ryOf(o.face); m.name = 'isleQSlate';
    ST.slate = { m, c, g: c.getContext('2d'), tex }; isleObj(m, { layer: 'sky', isle: 'M' });
  }
  function slateLines() {
    const s = sky(), st = s.st, r = s.rack;
    if (st <= 3) return ['博物館地基', s.plan ? '藍圖 ✓' : '藍圖：工棚的鐵盒', `做過 ${Math.min(madeN(), QG.made4)} / ${QG.made4} 種`, s.paid ? '訂料 ✓' : `訂料 ${fmt(QG.order)}`];
    if (st === 4) return ['展廳', `粉絲 ${Math.min(Math.floor(S.fans), QG.fans)} / ${QG.fans}（牆 ${Math.min(10, Math.floor(S.fans / 80))}/10 圈）`, `雲朵 ${r[0]}/5　風鈴 ${r[1]}/5　彩虹 ${r[2]}/5`];
    if (st === 5) return ['展廳 ✓', '風暴台的雲還沒散', '弓 ' + (S.own.bow ? '✓' : fmt(QG.bow))];
    if (st === 6) return ['穹頂', `營收 ${fmt(Math.min(S.earned, QG.earned))} / ${fmt(QG.earned)}（板 ${Math.min(40, Math.floor(S.earned / 1000))}/40）`, `做過 ${Math.min(madeN(), allN())} / ${allN()} 種`, `月光 ${r[3]}/5　核心 ${r[4] ? '✓' : '—'}`];
    return ['夢想捏捏博物館', st >= 8 ? '開館了！' : '等月光祭'];
  }
  function slateDraw(force) {
    const L = ST.slate; if (!L) return; const lines = slateLines(), sig = lines.join('|') + (ST.font ? 1 : 0); if (!force && sig === ST.slateSig) return; ST.slateSig = sig;
    const g = L.g, W0 = L.c.width, H0 = L.c.height, ff = '"Slime Hand", "Noto Sans TC", sans-serif';
    g.fillStyle = '#2f3b36'; g.fillRect(0, 0, W0, H0);
    g.globalAlpha = .07; g.fillStyle = '#ffffff'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % W0, (i * 53) % H0, 30 + (i % 5) * 9, 2); g.globalAlpha = 1; // 擦過的粉筆痕
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#fef9c3'; g.font = `700 42px ${ff}`; g.fillText(lines[0], 26, 40, W0 - 52);
    const hw = Math.min(W0 - 52, g.measureText(lines[0]).width + 20);
    g.fillStyle = '#f8fafc'; g.font = `400 32px ${ff}`; for (let i = 1; i < lines.length; i++) g.fillText(lines[i], 32, 44 + i * 52, W0 - 60);
    g.strokeStyle = '#f8fafc'; g.globalAlpha = .5; g.lineWidth = 2; g.beginPath(); g.moveTo(26, 68); g.lineTo(26 + hw, 70); g.stroke(); g.globalAlpha = 1;
    L.tex.needsUpdate = true;
  }

  /* ---------- 互動：磚模、材料架、鐵盒、訂料簿、任務板、信箱 ---------- */
  function inter(id, name, label, w, h, d, o, hh, act, isle) {
    const hb = hitBox(w, h, d, o.x, o.y + hh, o.z, W.scene); hb.rotation.y = ryOf(o.face); hb.updateMatrixWorld();
    const it = isleInter(hb, id, name, { act }, isle); Object.defineProperty(it, 'label', { get: typeof label === 'function' ? label : () => label, configurable: true }); // 準心旁的字跟著進度變（getter）
    ST.its.push(it); return it;
  }
  const moldWho = k => { const o = frame(k); return spotWho('isleMold' + k, '雲朵磚模', [o.x, o.y + 1.5, o.z], [o.x, o.y + MOLD_H + .1, o.z], { col: '#e0f2fe', vo: [1.2, 30] }); };
  const rackWho = () => { const o = rackFrame(); return spotWho('isleRack', '材料架', [o.x, o.y + 2.2, o.z], [o.x, o.y + 1.4, o.z], { col: '#fde68a', vo: [1.1, 30] }); };
  const orderWho = () => { const o = orderFrame(); return spotWho('isleOrder', '訂料簿', [o.x, o.y + 1.6, o.z], [o.x, o.y + .9, o.z], { col: '#fde68a', vo: [1, 30] }); };
  // 這個東西現在收哪些凝膠：[{ sp, bi（br 或 rack 的索引）, left }]
  function slotsOf(k) {
    const s = sky(), out = [];
    if (k === 'b1') { if (s.st === 1) out.push({ sp: 'cloud', bi: 0, left: QG.b1 - s.br[0] }); }
    else if (k === 'b2') { if (s.st === 2) out.push({ sp: 'cloud', bi: 1, left: QG.b2 - s.br[1] }, { sp: 'chime', bi: 2, left: QG.b2 - s.br[2] }); }
    else if (k === 'rack') { if (s.st === 4) for (let i = 0; i < 3; i++) out.push({ sp: RACK_SP[i], bi: i, left: QG.rack - s.rack[i] }); if (s.st === 6) out.push({ sp: 'moonl', bi: 3, left: QG.moon - s.rack[3] }); }
    return out.filter(o => o.left > 0);
  }
  // 手上拿著的凝膠先放；不然放第一種有帶的
  function pickSlot(k) {
    const sl = slotsOf(k).filter(o => gelN(o.sp) > 0); if (!sl.length) return null;
    const h = typeof held === 'function' ? held() : null, hs = h && h.t === 'gel' ? h.sp : null;
    return sl.find(o => o.sp === hs) || sl[0];
  }
  const progTxt = k => { const s = sky(); if (k === 'b1') return `${s.br[0]}/${QG.b1}`; if (k === 'b2') return `${s.br[1] + s.br[2]}/${QG.b2 * 2}`; if (s.st >= 5) return `月光 ${s.rack[3]}/${QG.moon}`; return `${s.rack[0] + s.rack[1] + s.rack[2]}/15`; };
  // 回話卡：「放 1 份○○凝膠」＋「能放的都放」。沒有 e 卡：E 只會是「先不用」
  function putCards(k) {
    const sl = pickSlot(k); if (!sl) return null;
    const all = slotsOf(k).reduce((a, o) => a + Math.min(o.left, gelN(o.sp)), 0), cards = [{ t: '放 1 份' + spName(sl.sp) + '凝膠', sub: progTxt(k), f: () => putN(k, [[sl.sp, 1]]) }];
    if (all >= 2) cards.push({ t: '能放的都放', sub: all + ' 份', f: () => putN(k, slotsOf(k).map(o => [o.sp, Math.min(o.left, gelN(o.sp))]).filter(a => a[1] > 0)) });
    return cards;
  }
  function moldAct(k) {
    if (!qOn()) return; const s = sky(), I = MOLD[k], need = k === 'b1' ? 1 : 2;
    if (s.st > need) return think('橋已經接上了。');
    if (s.st < need) return think(k === 'b1' ? '磚模上刻著雲朵……現在還用不到。' : '磚模上刻著雲朵和風鈴……先把往風鈴島的橋修好吧。');
    const who = moldWho(k), cards = putCards(k), sl = slotsOf(k), what = I.rows.map(r => spName(r[0])).join('和');
    if (!cards) return talk(who, [`凹槽刻著${what}的圖案（${progTxt(k)}）。`, `要放${sl.map(o => spName(o.sp)).join('或')}凝膠進去，手上還沒有。`]);
    talk(who, [{ t: `凹槽刻著${what}的圖案（${progTxt(k)}）。`, opt: cards }]);
  }
  function rackAct() {
    if (!qOn()) return; const s = sky();
    if (s.st < 4) return think(s.st < 3 ? '一座空架子。' : '空架子……等地基打好就用得到了。');
    if (s.st === 5) return think('瓶子都滿了。旁邊的吊牌寫著：穹頂要月光和風暴核心。');
    if (s.st >= 7) return think('材料都齊了。');
    const who = rackWho(), cards = putCards('rack') || [];
    if (s.st === 6 && !s.rack[4] && hasCore()) cards.unshift({ t: '放上風暴核心', sub: '托座', f: putCore });
    const head = s.st === 6 ? `穹頂的材料：月光 ${s.rack[3]}/5、風暴核心${s.rack[4] ? ' ✓' : '還沒放'}。` : `展廳的材料：雲朵 ${s.rack[0]}/5、風鈴 ${s.rack[1]}/5、彩虹 ${s.rack[2]}/5。`;
    if (!cards.length) { const sl = slotsOf('rack'); return talk(who, [head, sl.length ? `還缺${sl.map(o => spName(o.sp)).join('、')}凝膠，手上沒有。` : '還缺風暴核心：風暴台放晴的時候拿得到。']); }
    talk(who, [{ t: head, opt: cards.slice(0, 2) }]);
  }
  // 真的放進去：扣自己的凝膠、份數 +1、排動畫、送多人訊息；回傳下一句（還能放就再舉卡）
  function putN(k, list) {
    const s = sky(); let n = 0;
    for (const [sp, want] of list) {
      const sl = slotsOf(k).find(o => o.sp === sp); if (!sl) continue;
      const m = Math.min(want, sl.left, gelN(sp)); if (m <= 0) continue;
      for (let i = 0; i < m; i++) { S.gel[sp]--; if (k === 'rack') s.rack[sl.bi]++; else s.br[sl.bi]++; grow(k, sp, sl.bi, n++ * GROW.gap, true); }
    }
    if (!n) return ['咦，手上的凝膠不夠了。'];
    try { ui('inv'); renderHotbar(); } catch (e) { }
    save(); objSig = ''; ST.dirty = true;
    if (k === 'b1' ? s.br[0] >= QG.b1 : k === 'b2' ? s.br[1] >= QG.b2 && s.br[2] >= QG.b2 : false) return [{ t: '最後一格亮了！', emo: 'star' }];
    if (k === 'rack' && s.st === 4 && s.rack[0] >= QG.rack && s.rack[1] >= QG.rack && s.rack[2] >= QG.rack) return [{ t: '十五個瓶子都裝滿了。', emo: 'star' }, S.fans >= QG.fans ? '展廳可以開工了！' : `還差粉絲 ${Math.floor(S.fans)}/${QG.fans}：大家都認識你，就能開工。`];
    const cards = putCards(k);
    return cards ? [{ t: `亮了。（${progTxt(k)}）`, opt: cards }] : [`亮了。（${progTxt(k)}）`];
  }
  function putCore() {
    const s = sky(); if (s.rack[4] || !hasCore()) return ['托座已經有東西了。'];
    s.rack[4] = 1; if ('core' in s) s.core = 0; // 核心交給材料架（2.14：rack[4] 有了 → core 0）
    grow('rack', 'core', 4, 0, true); save(); objSig = ''; ST.dirty = true;
    return [{ t: '風暴核心在托座上慢慢轉起來。', emo: 'star' }];
  }
  // 長一份的演出：白光從東西滑到那一段 → 長出來（音階往上）；mine＝自己放的（要送多人訊息）
  function grow(k, sp, bi, delay, mine) {
    const s = sky();
    if (k === 'b1' || k === 'b2') {
      const total = k === 'b1' ? s.br[0] : s.br[1] + s.br[2], j = total - 1, w = world();
      ST.grown[k] = Math.max(ST.grown[k], total);
      let by = false; try { by = !!(w && w.bridgeGrow && w.bridgeGrow(k, total)); } catch (e) { }
      ST.anim.push({ k, j, sp, t: -delay, by, note: NOTE[Math.min(NOTE.length - 1, j)], rung: 0 });
      if (total >= MOLD[k].n) ST.show = { k, t: -delay - GROW.fly - GROW.dur, n: MOLD[k].n, j: -1, end: 0 };
      if (mine) ST.sends.push({ k: 'brick', a: k === 'b1' ? 1 : 2, sp, t: delay });
    } else {
      ST.anim.push({ k: 'rack', j: bi, sp, t: -delay, note: NOTE[Math.min(NOTE.length - 1, bi === 4 ? 7 : s.rack[bi] + bi)], rung: 0 });
      if (mine) ST.sends.push({ k: 'rack', a: bi, sp: sp === 'core' ? 'moonl' : sp, t: delay });
    }
    fillSync();
  }
  // 每格：白光滑過去、段長出來、接通時亮一遍
  function animStep(dt) {
    if (!ST.anim.length && !ST.show) return;
    let flyOn = false;
    for (let i = ST.anim.length - 1; i >= 0; i--) {
      const a = ST.anim[i]; a.t += dt; if (a.t < 0) continue;
      if (a.k === 'rack') { if (!a.rung) { a.rung = 1; chime(a.note, .045); } ST.anim.splice(i, 1); continue; }
      const g = ST.segs[a.k] && ST.segs[a.k][a.j]; if (!g) { ST.anim.splice(i, 1); continue; }
      if (a.t < GROW.fly && !a.by) { // 白光：從磚模往那一段飛（拋物線）
        const o = frame(a.k), u = a.t / GROW.fly, e = u * u * (3 - 2 * u); flyOn = true;
        puffSet(PX.fly, o.x + (g.x - o.x) * e, o.y + MOLD_H + (g.y - o.y - MOLD_H) * e + Math.sin(u * Math.PI) * 1.2, o.z + (g.z - o.z) * e, 0, 0, .22, .22, .22, '#ffffff');
        continue;
      }
      if (!a.rung) { a.rung = 1; chime(a.note); if (W.goo) { TP.set(g.x, g.y + .2, g.z); W.goo.emit(TP, LOW ? 4 : 8, '#ffffff', { gy: g.y - 1, up: 1.2, speed: 1, size: .07 }); } }
      const u = Math.min(1, (a.t - (a.by ? 0 : GROW.fly)) / GROW.dur), sc = u >= 1 ? 1 : 1 + Math.sin(u * Math.PI) * .12 - Math.pow(1 - u, 3); // 從 0 長到 1，中間稍微鼓一下
      if (!a.by) segShow(a.k, a.j, Math.max(.05, sc), u < .5 ? '#ffffff' : null);
      if (u >= 1) { ST.anim.splice(i, 1); if (!a.by) segShow(a.k, a.j, 1); }
    }
    if (!flyOn) puffHide(PX.fly);
    const sh = ST.show; if (!sh) return; // 第 10（12）段接上：整座橋一段一段亮一遍＋琶音，然後往前一步
    sh.t += dt; if (sh.t < 0) return;
    const n = sh.n, j = Math.floor(sh.t / GROW.wave);
    if (j !== sh.j && j < n) { sh.j = j; segShow(sh.k, j, 1.15, '#ffffff'); if (j > 0) segShow(sh.k, j - 1, 1); if (j % 3 === 0) chime(NOTE[Math.min(NOTE.length - 1, j)], .035, .35); }
    if (sh.t > n * GROW.wave + .3 && !sh.end) { sh.end = 1; segShow(sh.k, n - 1, 1); try { tkPlay((ac, t) => { [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(f, t + i * .09, .9, .045, 'sine')); }); } catch (e) { } }
    if (sh.t > n * GROW.wave + .9) { ST.show = null; qfxSet(sh.k === 'b1' ? QFX.b1 : QFX.b2); check(); }
  }
  // 多人：一份一份送（接收端每位發送者 0.35 s 限一則）
  function sendStep(dt) {
    for (let i = ST.sends.length - 1; i >= 0; i--) { const m = ST.sends[i]; m.t -= dt; if (m.t <= 0) { ST.sends.splice(i, 1); isleSend(m.k, { a: m.a, sp: m.sp }); } }
  }
  // 收到朋友放的一份（2.15）：要加在哪一格（-1＝不加；純函式，單元測試用）
  function netSlot(kind, a, sp, s) {
    const st = s.st;
    if (kind === 'brick') {
      if (a === 1) return st === 1 && sp === 'cloud' && s.br[0] < QG.b1 ? 0 : -1;
      if (a === 2 && st === 2) { if (sp === 'cloud' && s.br[1] < QG.b2) return 1; if (sp === 'chime' && s.br[2] < QG.b2) return 2; }
      return -1;
    }
    if (kind === 'rack') {
      if (a >= 0 && a <= 2) return st === 4 && sp === RACK_SP[a] && s.rack[a] < QG.rack ? a : -1;
      if (a === 3) return st === 6 && sp === 'moonl' && s.rack[3] < QG.moon ? 3 : -1;
      if (a === 4) return st === 6 && !s.rack[4] && (s.core || (s.boss && s.boss.done)) ? 4 : -1;
    }
    return -1;
  }
  // 發送者、自己離那個東西夠不夠近（pl＝房主轉發的 ps；o＝[x, z, y]）
  function netNear(pl, me, o) {
    if (!pl || !me || !o || !isFinite(pl.x) || !isFinite(pl.z) || !isFinite(pl.y)) return false;
    return Math.hypot(pl.x - o[0], pl.z - o[1]) <= NET_R.from && Math.hypot(me.x - o[0], me.z - o[1]) <= NET_R.me && Math.abs(pl.y - o[2]) <= NET_R.dy && Math.abs(me.y - o[2]) <= NET_R.dy;
  }
  function netRecv(kind, m, pl) {
    const s = sky(); if (!s || !qOn() || !P || !ST.built) return;
    const a = m.a, sp = m.sp, bi = netSlot(kind, a, sp, s); if (bi < 0) return;
    const k = kind === 'brick' ? (a === 1 ? 'b1' : 'b2') : 'rack', o = k === 'rack' ? rackFrame() : frame(k);
    if (!netNear(pl, P, [o.x, o.z, o.y])) return;
    if (kind === 'brick') s.br[bi]++; else if (bi === 4) { s.rack[4] = 1; if ('core' in s) s.core = 0; } else s.rack[bi]++;
    grow(k, bi === 4 ? 'core' : sp, bi, 0, false); save(); objSig = ''; ST.dirty = true;
    if (pl && pl.name) think(`${pl.name} 也放了一份${bi === 4 ? '風暴核心' : spName(sp) + '凝膠'}。`);
  }
  // 鐵盒：藍圖從盒子飛到手上（收進手帳那一刻 plan = 1：PAPERS.isle_plan.onFile）
  function boxAct(it) {
    if (!qOn()) return; const s = sky();
    if (s.st < 3) return think('一個生鏽的鐵盒，蓋子卡住了。');
    if (s.plan) return think('盒底躺著一把小小的金剪刀。');
    openPaper(PAPERS.isle_plan, it.hit);
  }
  function orderAct() {
    if (!qOn()) return; const s = sky(), who = orderWho();
    if (s.st < 3 || !s.plan) return bark(who, '簿子是空白的……先看看工棚裡有什麼。');
    if (s.paid) return bark(who, '已經訂好了。木料和石材會用雲朵貨船送上來。');
    const made = madeN();
    talk(who, [{ t: `木料和石材從城裡運上來，一共 ${fmt(QG.order)}。`, opt: [
      { t: '訂料', sub: fmt(QG.order), ok: () => S.money >= QG.order && madeN() >= QG.made4, no: made < QG.made4 ? `還差 ${QG.made4 - made} 種` : '錢不夠', nf: [made < QG.made4 ? `藍圖上寫：先做過 ${QG.made4} 種捏捏（${made}/${QG.made4}）。` : `還差 ${fmt(QG.order - S.money)}，下山多賣一點再來。`], f: pay },
      { t: '再想想', e: 1, f: () => ['好，想好再來。'] }] }]);
  }
  function pay() {
    const s = sky(); if (s.paid) return ['已經訂好了。'];
    if (S.money < QG.order || madeN() < QG.made4) return ['好像還不行……'];
    S.money -= QG.order; s.paid = 1; try { renderTop(); tkBump('#sMoney'); } catch (e) { } snd('coin'); // 花錢不經過 addMoney（只管收入）
    advance(4, 'order'); ST.dirty = true;
    return [{ t: '訂好了！雲朵貨船會把木箱吊上來。', emo: 'star' }];
  }
  function boardAct() {
    if (!qOn()) return; guiReg('isleBoard', '雲港任務板', 'cork');
    qfxPut(QFX.board, 4, Math.min(15, sky().st)); save();
    openGui('isleBoard');
  }
  function mailAct(it) {
    if (!qOn()) return; const s = sky();
    if (s.st < 1) return think('信箱是空的。');
    if (!qfx(QFX.pc)) return openPaper(PAPERS.pc_sky, it.hit);
    if (!s.mail.length) return think('信箱是空的。');
    const list = s.mail.splice(0, s.mail.length), sl = ISLE.mod.slimes && ISLE.mod.slimes.api;
    const parts = list.map(m => { let ok = false; try { if (sl && sl.give) { sl.give(m.sp, m.n, 'mail'); ok = true; } } catch (e) { isleErr(e, 'quest.mail'); } if (!ok) S.gel[m.sp] = (S.gel[m.sp] || 0) + m.n; return `${m.n} 份${spName(m.sp)}凝膠`; });
    think('信箱裡有 ' + parts.join('、') + '。'); try { note('isle', '雲港信箱：' + parts.join('、')); ui('inv'); renderHotbar(); } catch (e) { }
    snd('pop'); save(); fillSync();
  }

  /* ---------- 氣球師傅阿雲（6.11.3） ---------- */
  // npcMesh 的外觀：飛行帽、橘色夾克、皮背包、帽子上推著一副護目鏡（d.still：站立版，腿併進身體＝4 次繪製）
  const AYD = { id: 'isleQ', name: '阿雲師傅', role: '氣球師傅', hair: 'cap', cap: '#1e3a8a', hc: '#57534e', skin: '#e8b996', top: '#ea580c', bot: '#475569', acc: 'bag', bag: '#92400e', still: true, longS: true,
    hparts: (RB, Bx) => [[Bx(.22, .06, .04), '#0f172a', M4(0, .37, .14)], [Bx(.08, .07, .02), '#7dd3fc', M4(-.06, .37, .165)], [Bx(.08, .07, .02), '#7dd3fc', M4(.06, .37, .165)]] };
  function ayBuild() {
    if (ST.ay || typeof npcMesh !== 'function') return;
    const m = npcMesh(AYD); isleObj(m.root, { layer: 'sky', isle: 'P' });
    const A = ST.ay = { m, at: '', x: 0, z: 0, y: 0, yaw: 0, ph: 0 };
    A.who = { id: 'isleQ', k: 'say', name: '阿雲師傅', role: '氣球師傅', col: '#fdba74', at: v => m.root.localToWorld(v.set(0, 2.05, 0)), mouth: v => m.head.localToWorld(v.set(0, .085, .17)), xz: () => [A.x, A.z], r: 8.5, vo: [.92, 34], bye: '慢走，風很穩喔。', tg: t => !!t && !!t.it && (t.it.id === 'isleQ' || t.it.id === 'isleUmb') };
    A.it = isleInter(m.hb, 'isleQ', '阿雲師傅', { act: () => ayAct(), label: '和阿雲師傅說話' }, 'P'); ST.its.push(A.it);
    ayTo('pier'); m.root.visible = false; A.it.off = true;
  }
  function ayTo(where) {
    const A = ST.ay; if (!A || A.at === where) return; const s = ISLE_MAP.spots.P[where === 'shop' ? 'npcShop' : 'npcPier'];
    A.at = where; A.x = s[0]; A.z = s[1]; A.y = gy(s[0], s[1], isleY('P')); A.yaw = ryOf(s[3]);
    A.m.root.position.set(A.x, A.y, A.z); A.m.root.rotation.y = A.yaw; A.m.root.updateMatrixWorld(true); A.it.wp = null; // wp：pickAt 快取的位置，換位置要清掉
  }
  // 一點在不在畫面裡（換位置只在兩邊都看不到時）
  function inView(x, y, z) { TV.set(x, y, z).project(W.cam); return TV.z < 1 && Math.abs(TV.x) < 1.15 && Math.abs(TV.y) < 1.15; }
  function ayStep(dt) {
    const A = ST.ay; if (!A) return; const show = !!ST.on && ISLE.on && (ISLE.lod.P === 2 || Math.hypot(P.x - A.x, P.z - A.z) < AY.show);
    if (A.m.root.visible !== show) A.m.root.visible = show; A.it.off = !show; if (!show) return;
    // 換站位：往店門口走（6 m 內）就想去櫃台、走遠（8 m 外）就想回棧橋；兩邊都不在畫面裡才換。已經到門口 2.5 m 內（或離店 16 m 外）只要原本那一點看不到就換
    const dr = ISLE_MAP.spots.P.shop, dDoor = Math.hypot(P.x - dr[0], P.z - dr[1]), want = A.at === 'pier' ? (dDoor < AY.near ? 'shop' : 'pier') : (dDoor > AY.back ? 'pier' : 'shop');
    if (want !== A.at && !inView(A.x, A.y + 1.2, A.z)) { const o = ISLE_MAP.spots.P[want === 'shop' ? 'npcShop' : 'npcPier']; if (!inView(o[0], A.y + 1.2, o[1]) || (want === 'shop' ? dDoor < AY.door : dDoor > AY.far)) ayTo(want); }
    const dx = P.x - A.x, dz = P.z - A.z, d = Math.hypot(dx, dz), h = A.m.head; // 轉頭看你（6 m 內）、呼吸
    let ty = 0; if (d < AY.look) { ty = Math.atan2(dx, dz) - A.yaw; ty = Math.atan2(Math.sin(ty), Math.cos(ty)); ty = Math.max(-AY.turn, Math.min(AY.turn, ty)); }
    h.rotation.y += (ty - h.rotation.y) * Math.min(1, dt * 4); A.ph += dt; A.m.body.position.y = Math.sin(A.ph * 1.6) * .008;
  }
  // 目前狀態那一句（每個狀態只說一次）：[狀態編號 1～15, 台詞 ≤ 24 字]
  function ayLine() {
    const s = sky(), st = s.st, fest = +s.fest || 0;
    if (fest >= 3) return [14, '月光祭那晚，我在碼頭也看到了。'];
    if (fest >= 1) return [13, '穹頂好了！城裡的人說要辦月光祭。'];
    if (st === 1) return qfx(QFX.arr) ? [2, '牧場的雲朵史萊姆，要跳起來才捏得到。'] : [1, '歡迎來到雲港！往風鈴島的橋得用雲朵凝膠補。'];
    if (st === 2) return [3, '風鈴島的鈴聲，連山谷都聽得到呢。'];
    if (st === 3) return s.plan ? [5, '那是你奶奶的藍圖？她說要在月亮旁邊蓋博物館。'] : [4, '通天風柱醒了！最高的那座島，你奶奶也去過。'];
    if (st === 4) return s.rack[0] + s.rack[1] + s.rack[2] >= 15 && S.fans < QG.fans ? [6, '展廳要等大家都認識你，下去直播吧！'] : [7, '材料架還缺幾瓶吧？三座島都去看看。'];
    if (st === 5) return S.own.bow ? [9, '去風暴台搖鈴吧，輸了也會有雲接你。'] : [8, '風暴台的雲要用弓才搆得到，櫃台有賣。'];
    if (st === 6) return s.rack[3] >= QG.moon && s.rack[4] && madeN() >= allN() ? [10, '穹頂要等你的捏捏賣遍全城呢。'] : [11, '穹頂還差月光凝膠吧？夜裡山頂的草地有。'];
    if (st === 7) return S.moon && S.moon.b ? [13, '穹頂好了！城裡的人說要辦月光祭。'] : [12, '天窗要等月光……巨樹開過花了嗎？'];
    return [15, '博物館開了以後，雲港也熱鬧起來了。'];
  }
  function aySec() {
    const A = ST.ay; if (!A || !A.m.root.visible || (typeof TK !== 'undefined' && TK.on)) return;
    const d = Math.hypot(P.x - A.x, P.z - A.z); if (d > AY.r || Math.abs(P.y - A.y) > AY.dy) return;
    const [id, line] = ayLine(); if (id === qfxGet(QFX.qs, 5)) return;
    if (bark(A.who, line)) { qfxPut(QFX.qs, 5, id); if (id === 1) qfxSet(QFX.arr); save(); }
  }
  function ayAct() {
    if (ST.ay && ST.ay.at === 'shop') return shopTalk(true);
    const [, line] = ayLine(), s = sky(), more = s.st >= 1 && !qfx(QFX.pc) ? '信箱裡好像有你的信喔，廣場邊那個藍色的。' : s.shop.owe > 0 ? '傘還好用嗎？錢方便再給就好。' : '要買東西的話，到櫃台找我。';
    if (s.st === 1) qfxSet(QFX.arr);
    talk(ST.ay.who, [line, more]);
  }

  /* ---------- 雲朵商店（slimes.md 5.11 的對話卡流程；台詞 quest.md 6.11.3） ---------- */
  const SHOP_HOW = '從島邊跳出去、一直按著跳躍，傘就會自己撐開。';
  function shopWho() {
    if (ST.ay && ST.ay.at === 'shop') return ST.ay.who;
    const c = ISLE_MAP.spots.P.counter, y = gy(c[0], c[1], isleY('P')); // 阿雲還在棧橋（看得到他）：聲音從櫃台後面出來
    return spotWho('isleUmb', '阿雲師傅', [c[0] + 1.2, y + 2.2, c[1]], [c[0] + 1.2, y + 1.6, c[1]], { col: '#fdba74', bye: '慢走，風很穩喔。' });
  }
  // 還沒擁有、已經開賣的商品（傘 → 弓 → 其他 cloud 裝備 → 雲朵零件包；零件包步 3 以後）
  function goods() {
    const s = sky(), out = [];
    for (const k of ['umb', 'bow', ...Object.keys(ISLE_OWN).filter(k => k !== 'umb' && k !== 'bow')]) { const o = ISLE_OWN[k]; if (!o || !o.cloud || S.own[k]) continue; out.push({ t: 'own', k, name: o.name, cost: o.cost }); }
    for (const [k, p] of Object.entries(ISLE_PACKS)) if (p && p.isle && s.st >= (p.open || 3) && !S.packs.includes(k)) out.push({ t: 'pack', k, name: p.name, cost: p.cost }); // 零件包的 open＝第幾步起進貨（slimes.md 5.11：步 3）
    return out;
  }
  const packSoon = () => Object.values(ISLE_PACKS).some(p => p && p.isle && sky().st < (p.open || 3));
  const goodsLine = g => g.k === 'umb' ? `雲朵傘 ${fmt(g.cost)}：在空中按住跳躍就撐開了。` : g.k === 'bow' ? `雲杉獵弓 ${fmt(g.cost)}。城裡鐵伯託我賣的，說是要給上得了天的人。` : g.t === 'pack' ? `${g.name} ${fmt(g.cost)}：雲團、小虹、鈴鐺，裝飾用的。` : `${g.name} ${fmt(g.cost)}。`;
  function goodsBeats(i) {
    const L = goods();
    if (!L.length) return [packSoon() ? '雲橋②修好以後，零件包就會進貨。' : '東西都賣你啦，常回來坐坐。'];
    const g = L[i % L.length], cards = [];
    if (g.k === 'umb' && S.money < g.cost) cards.push({ t: '先借傘', sub: '下次再付', f: lendUmb }); // 答應借也只能按數字或點卡
    else cards.push({ t: '買' + g.name, sub: fmt(g.cost), ok: () => S.money >= g.cost, no: '錢不夠', nf: [g.k === 'bow' ? '弓不會跑掉，存夠了再來。' : '不急，存夠了再來。'], f: () => buy(g) });
    if (L.length > 1) cards.push({ t: '下一樣', e: 1, f: () => goodsBeats(i + 1) });
    return [{ t: goodsLine(g) + (i === 0 && packSoon() ? '（零件包等雲橋②修好才進貨。）' : ''), opt: cards }];
  }
  // k＝從哪一樣開始（對著後牆的弓按 E＝'bow'，sky-bow.js 的 wallAct）
  function shopTalk(first, k) {
    const who = shopWho(), owe = (sky().shop && sky().shop.owe) || 0, i0 = k ? Math.max(0, goods().findIndex(g => g.k === k)) : 0;
    if (owe > 0) return talk(who, [{ t: '傘還好用嗎？錢方便再給就好。', opt: [
      { t: '付傘錢', sub: fmt(owe), ok: () => S.money >= owe, no: '錢不夠', nf: ['不急不急，下次再說。'], f: repay },
      { t: '看看商品', e: 1, f: () => goodsBeats(i0) }] }]);
    if (k && S.own[k] && ISLE_OWN[k]) return talk(who, ['那把是樣品，你的已經在背包裡了。', ...goodsBeats(0)]);
    return talk(who, [first && !k ? '要傘還是要弓？慢慢看。' : '這個嗎？', ...goodsBeats(i0)]);
  }
  // sky-move.js 的櫃台（isleUmb）按 E 時先問這裡；回 false＝照舊（一般玩家在 ISLE_LIVE 之前：小雲店員）
  function shop(k) {
    if (!qOn()) return false;
    const A = ST.ay; if (A && A.at !== 'shop' && !inView(A.x, A.y + 1.2, A.z)) ayTo('shop');
    shopTalk(true, k); return true;
  }
  function buy(g) {
    if (g.t === 'own' && S.own[g.k]) return ['你已經有了喔。'];
    const go = purchase(g.t, g.k, 'isle'); if (!go) return ['咦，錢好像不太夠……'];
    snd('coin'); try { tkBump('#sMoney'); renderHotbar(); ui('inv'); } catch (e) { } save();
    const after = g.k === 'umb' ? [SHOP_HOW] : g.k === 'bow' ? ['拉滿再放，別急。天上那團雲，要用這個。'] : [];
    return [{ t: '謝謝惠顧，路上小心！', emo: 'heart' }, ...after];
  }
  function lendUmb() {
    if (S.own.umb) return ['你已經有一把了喔。'];
    S.own.umb = true; sky().shop = { owe: umbCost() }; objSig = ''; try { renderTop(); ui('inv'); } catch (e) { } saveCloud();
    return [{ t: '傘先拿去，錢下次再付也行。', emo: 'heart' }, SHOP_HOW];
  }
  function repay() {
    const sh = sky().shop || { owe: 0 }; if (!(sh.owe > 0)) return ['你已經還清了喔！'];
    if (S.money < sh.owe) return ['不急不急，下次再說。'];
    S.money -= sh.owe; sky().shop = { owe: 0 }; snd('coin'); try { renderTop(); tkBump('#sMoney'); } catch (e) { } saveCloud();
    return [{ t: '謝謝惠顧，傘就是你的了。', emo: 'heart' }];
  }

  /* ---------- 介面種類（任務板）：GUIS／PROP／TABN／RENDER 與面板位置（game.js 不用改；api.gui 也給博物館模組用） ---------- */
  function guiReg(kind, title, prop) {
    try {
      if (typeof GUIS === 'undefined') return false;
      if (!GUIS[kind]) GUIS[kind] = { t: title, tabs: [kind] };
      if (typeof PROP !== 'undefined' && prop && !PROP[kind]) PROP[kind] = prop;
      if (typeof TABN !== 'undefined' && !TABN[kind]) TABN[kind] = title;
      if (typeof RENDER !== 'undefined' && !RENDER[kind]) RENDER[kind] = () => ui(kind);
      const body = document.getElementById('gbody');
      if (body && !document.getElementById('p-' + kind)) { const sc = document.createElement('section'); sc.className = 'panel'; sc.id = 'p-' + kind; const d = document.createElement('div'); d.className = 'rx'; d.dataset.rx = kind; sc.appendChild(d); body.appendChild(sc); }
      return true;
    } catch (e) { isleErr(e, 'quest.guiReg'); return false; }
  }

  /* ---------- 目標列（6.4、6.10.8） ---------- */
  const OB = (t, d, p, n, here, isle, o) => Object.assign({ t, d, x: p[0], z: p[1], y: p.length > 2 ? p[2] : undefined, c: COL.obj, n, here, isle }, o || {});
  const LINE = () => [BASE.line[0], BASE.line[1]], PC = () => [BASE.pc[0], BASE.pc[1]], LIVE = () => [BASE.live[0], BASE.live[1]];
  const fP = o => [o.x, o.z, o.y];
  const counterP = () => { const c = ISLE_MAP.spots.P.counter; return [c[0], c[1], gy(c[0], c[1], isleY('P'))]; };
  // 還沒做過的種類（先列手上有凝膠的；最多 2 種，括號寫哪裡抓）
  function missingTxt() {
    const L = SPECIES.filter(s => !(S.codex[s.id] && S.codex[s.id].made > 0));
    L.sort((a, b) => (gelN(b.id) >= 2 ? 1 : 0) - (gelN(a.id) >= 2 ? 1 : 0));
    const where = s => s.sky ? ISN[s.sky] || '空島' : ((typeof ZONES !== 'undefined' && ZONES.find(z => z.id === s.zone)) || {}).name || '';
    return L.slice(0, 2).map(s => `${spName(s.id)}（${where(s)}）`).join('、');
  }
  const RANCH = () => OB('', '', [-44, 46, 140.4], '雲朵牧場', '走進風柱，跳起來捏半空中的雲朵史萊姆。', 'R');
  const CHIMES = () => OB('', '', [47, -6, 150.0], '風鈴島', '照從長到短的順序敲風鈴史萊姆。', 'B');
  const with_ = (o, t, d) => Object.assign(o, { t, d });
  function stepObj() {
    const s = sky(), st = s.st, on = ISLE.on, cur = ISLE.cur || ISLE.at, r = s.rack;
    if (st === 1) {
      const need = QG.b1 - s.br[0], have = gelN('cloud'), t = '修好往風鈴島的雲橋';
      if (have >= need || (have > 0 && on && cur === 'P')) return OB(t, `把雲朵凝膠放進橋頭的磚模（${s.br[0]}/${QG.b1}）。`, fP(frame('b1')), '雲朵磚模', `對著磚模${E()}，${PICK()}放一份。`, 'P');
      return with_(RANCH(), t, `到雲朵牧場捏雲朵史萊姆（凝膠 ${have}/${need}）。`);
    }
    if (st === 2) {
      const nc = QG.b2 - s.br[1], nb = QG.b2 - s.br[2], hc = gelN('cloud'), hb = gelN('chime'), t = '修好往彩虹瀑布島的雲橋', d = `手上有風鈴凝膠 ${Math.min(hb, nb)}/${nb}、雲朵凝膠 ${Math.min(hc, nc)}/${nc}。`;
      if (hb < nb) return with_(CHIMES(), t, d);
      if (hc < nc) return with_(RANCH(), t, d);
      return OB(t, `放進牧場北邊的磚模（${s.br[1] + s.br[2]}/${QG.b2 * 2}）。`, fP(frame('b2')), '雲朵磚模', `對著磚模${E()}，${PICK()}放一份。`, 'R');
    }
    if (st === 3) {
      const t = '照奶奶的藍圖打地基', made = madeN();
      if (!s.plan) {
        if (on && cur === 'M') return OB('看看奶奶的工棚', '工棚的桌上有一個鐵盒。', fP(shedFrame()), '舊工棚', `對著鐵盒${E()}。`, 'M');
        if (!S.own.umb) return OB('搭通天風柱上月光之巔', '要撐雲朵傘才滑得過去：雲朵商店有賣。', counterP(), '雲朵商店', `對著櫃台${E()}，問問阿雲師傅。`, 'P');
        return OB('搭通天風柱上月光之巔', '風柱醒了，從彩虹瀑布島東邊跳進去。', [-34, -12, 150.4], '起風台', '往風柱跑、跳進去，在空中按住跳躍撐傘。', 'W');
      }
      if (made < QG.made4) return OB(t, `還沒做過：${missingTxt()}（${made}/${QG.made4}）。`, LINE(), '加工產線', '把凝膠放上產線，做一件就算。');
      return OB(t, `到工棚前的訂料簿訂料（${fmt(QG.order)}，目前 ${fmt(S.money)}）。`, fP(orderFrame()), '訂料簿', `對著訂料簿${E()}。`, 'M');
    }
    if (st === 4) {
      const t = '蓋展廳', miss = [0, 1, 2].filter(i => r[i] < QG.rack);
      const mats = () => {
        if (!on || miss.some(i => gelN(RACK_SP[i]) > 0)) return OB(t, '材料架還缺：' + miss.map(i => `${spName(RACK_SP[i])} ${r[i]}/5`).join('、') + '。', fP(rackFrame()), '材料架', `對著材料架${E()}，${PICK()}放上去。`, 'M');
        const sp = RACK_SP[miss[0]];
        if (sp === 'cloud') return with_(RANCH(), t, `材料架還缺雲朵凝膠（${r[0]}/5）。`);
        if (sp === 'chime') return with_(CHIMES(), t, `材料架還缺風鈴凝膠（${r[1]}/5）。`);
        return OB(t, `材料架還缺彩虹凝膠（${r[2]}/5）：白天才看得到。`, [-42, -10, 154.4], '彩虹瀑布島', '站在觀虹石那一帶找彩虹史萊姆。', 'W');
      };
      if (on && miss.length) return mats();
      if (S.fans < QG.fans) return OB(t, `粉絲 ${Math.floor(S.fans)}/${QG.fans}：每 80 人牆多砌一圈。`, LIVE(), '直播台', '站上舞台就會開播。');
      return miss.length ? mats() : null;
    }
    if (st === 5) {
      const t = '讓風暴台放晴', b = s.boss || {};
      if (!S.own.bow) return S.money >= QG.bow ? OB(t, '風暴雲擋住了雲橋③。雲港的雲朵商店有賣弓。', counterP(), '雲朵商店', `對著櫃台${E()}，問問阿雲師傅。`, 'P') : OB(t, `弓要 ${fmt(QG.bow)}（目前 ${fmt(S.money)}）：回地面多賣一點。`, PC(), '工作電腦', '', null, { quiet: 1 });
      const ph = +b.ph || 0, d = ph >= 1 ? `再搖一次風暴鈴，從第 ${ph + 1} 階段接著打。` : b.tries ? '再搖一次風暴鈴。泡泡用完也沒關係。' : '到風暴台搖風暴鈴。', bl = ISLE_MAP.storm.bell;
      return OB(t, d, [bl[0], bl[1], ISLE_MAP.storm.y], '風暴台', `對著風暴鈴${E()}。`, 'S');
    }
    if (st === 6) {
      const t = '蓋穹頂', made = madeN(), all = allN(), needM = r[3] < QG.moon, needC = !r[4];
      const mat = () => {
        if ((needM && gelN('moonl') > 0) || (needC && hasCore()) || !on) return OB(t, '材料架還缺：' + [needM ? `月光 ${r[3]}/5` : '', needC ? '風暴核心' : ''].filter(Boolean).join('、') + '。', fP(rackFrame()), '材料架', `對著材料架${E()}，${PICK()}放上去。`, 'M');
        if (needM) { const gr = ISLE_MAP.deco.M.grass; return OB(t, DN.night >= .5 ? '月光之巔的草地上有月光史萊姆。' : '夜裡月光之巔的草地會有月光史萊姆。', [gr[0], gr[1], gy(gr[0], gr[1], isleY('M'))], '月光草地', '等入夜，慢慢靠近。', 'M'); }
        return OB(t, '風暴核心不見了？到風暴台看看。', [40, -52, 160.4], '風暴台', '', 'S');
      };
      if (on && (needM || needC)) return mat();
      if (made < all) return OB(t, `還沒做過：${missingTxt()}（${made}/${all}）。`, LINE(), '加工產線', '把凝膠放上產線，做一件就算。');
      if (S.earned < QG.earned) return OB(t, `營收 ${fmt(S.earned)}/${fmt(QG.earned)}：每 ${fmt(1000)} 訂到一片板。`, PC(), '工作電腦', '', null, { quiet: 1 });
      return needM || needC ? mat() : null;
    }
    if (st === 7) {
      if (!(S.moon && S.moon.b)) return OB('等巨樹開花的那一夜', '夜裡回中央平地，看巨樹開花。', [48, 35.2], '巨樹', '夜裡在中央平地待一下，不要開著介面。');
      return OB('等月光祭', '城裡的人說，下午會到工坊來。', [13.4, -5.75], '展示場', '', null, { quiet: 1 });
    }
    return null;
  }
  function objective(early) {
    if (!qOn() || !S.sky || !W.ready) return null;
    const st = S.sky.st; if (st < 1) return early ? null : preObj(); // 解鎖了還沒上去：熱氣球模組的「搭熱氣球上雲港」
    if (early && !ISLE.on) return null;          // early（蓋過一般任務）只在人在空島上時
    if (st >= 7) { const m = museum(); let mo = null; try { mo = m && m.objective ? m.objective(early) : null; } catch (e) { isleErr(e, 'museum.objective'); } if (mo) return mo; if (st >= 8) return early ? null : { t: '逛逛月光谷', d: '', c: COL.obj }; }
    return stepObj();
  }
  // 買了保暖衣、還沒穿過冰洞（還沒解鎖 A13）：指冰洞的另一頭（game.js 的 caveRoute 會先帶到洞口、洞裡往前），穿過去熱氣球站就開張。
  // 人已經在雪原（舊存檔）或從雪原那頭進洞：指月光谷這一頭（從雪原走回來也算走過，caves.js 的 caveLeave）
  function preObj() {
    if (S.sky.ul || !S.own || !S.own.coat || unlockOk() || typeof CAVES === 'undefined') return null;
    const c = CAVES.find(o => o.id === 'ice'); if (!c || !c.n) return null;
    const back = typeof CV !== 'undefined' && CV.c === c ? CV.dir < 0 : typeof caveRegion === 'function' && !!P && caveRegion(P.x, P.z) === 'snow';
    const i = back ? 0 : c.n - 1, g = back ? -2.5 : 2.5;
    return { t: '穿過冰洞看看', d: '奶奶說，博物館要蓋在離月亮最近的地方。', x: c.X[i] + c.TX[i] * g, z: c.Z[i] + c.TZ[i] * g, c: COL.obj, n: '冰洞', here: '穿過冰洞，走到另一頭。', quiet: 1 };
  }
  // 島與島之間：找第一段要走的橋頭（BFS；只走接通的橋；風柱只能從 W 往 M）
  function hop(from, to, op) {
    op = op == null ? stOpen() : op;
    const ok = l => l[2] === 'U6' ? op >= 3 : (ISLE_MAP.bridges[l[2]].open <= 1 || op >= ISLE_MAP.bridges[l[2]].open);
    const prev = { [from]: null }, q = [from];
    while (q.length) { const c = q.shift(); if (c === to) break; for (const l of LINKS) { if (!ok(l)) continue; const n = c === l[0] ? l[1] : (c === l[1] && l[2] !== 'U6') ? l[0] : null; if (n && !(n in prev)) { prev[n] = { c, l }; q.push(n); } } }
    if (!(to in prev) || from === to) return null;
    let n = to; while (prev[n] && prev[n].c !== from) n = prev[n].c; const e = prev[n]; if (!e) return null;
    const l = e.l, first = from === l[0]; return { p: first ? l[3] : l[4], n: first ? l[5][0] : l[5][1], umb: l[2] === 'U6', to: n };
  }
  function route(o) {
    if (!qOn() || !ISLE.on || !o || !o.isle || o.y == null) return null;
    const cur = ISLE.cur || ISLE.at; if (!cur || cur === o.isle) return null;
    const h = hop(cur, o.isle); if (!h) return null;
    const add = s => (o.d ? o.d + '（' + s + '）' : s + '。');
    if (h.umb && !S.own.umb) { const c = counterP(); return { x: c[0], z: c[1], y: c[2], n: '雲朵商店', d: add('要撐雲朵傘才滑得過去：先到雲港的雲朵商店'), here: `對著櫃台${E()}，問問阿雲師傅。` }; }
    return { x: h.p[0], z: h.p[1], y: h.p[2], n: h.n, d: add('先走到' + h.n), here: h.umb ? '往風柱跑、跳進去，在空中按住跳躍撐傘。' : `過橋往${ISN[h.to] || ''}走。` };
  }

  /* ---------- 介面資料（2.16） ---------- */
  const TASK_AT = [null, () => ({ x: 17.7, z: 22.4, n: '熱氣球碼頭' }), () => ({ x: MOLD.b1.at[0], z: MOLD.b1.at[1], n: '雲朵磚模' }), () => ({ x: MOLD.b2.at[0], z: MOLD.b2.at[1], n: '雲朵磚模' }), () => ({ x: ORDER.at[0], z: ORDER.at[1], n: '工棚' }), () => ({ x: RACK.at[0], z: RACK.at[1], n: '材料架' }), () => ({ x: 40, z: -52, n: '風暴台' }), () => ({ x: RACK.at[0], z: RACK.at[1], n: '材料架' }), () => ({ x: -11.0, z: -43.1, n: '剪綵廣場' })];
  const TASK_SUB = ['', '搭熱氣球上雲港。', '雲朵磚模放滿 10 份，橋就接上了。', '牧場北邊的磚模：雲朵 6 份＋風鈴 6 份。', '工棚的鐵盒、做過 10 種、訂料簿。', '材料架 15 瓶＋粉絲 800。', '搖風暴鈴，打贏風暴王。', '月光 5 瓶＋風暴核心＋營收＋全部種類。', '巨樹開花之後的那一天。'];
  function uiBoard() {
    const s = sky(), st = s.st, tasks = [];
    for (let i = 1; i <= Math.min(ST_MAX, st + 1); i++) { const t = { k: 's' + i, t: STEP_NAME[i], ok: st >= i, sub: TASK_SUB[i], at: TASK_AT[i]() }; if (i === st + 1) t.need = needOf(i); tasks.push(t); }
    let ob = null; try { ob = st >= 1 && st < ST_MAX ? stepObj() : null; } catch (e) { }
    return { d: ob ? ob.d : '', tasks, pin: qfxGet(QFX.board, 4) < st ? 1 : 0 };
  }
  function uiProject() {
    const s = sky(), st = s.st;
    const isle = n => st < 1 && (!!n.sp || n.t === '奶奶的藍圖' || n.t.indexOf('訂料') === 0); // 還沒上過空島：島上才有的東西寫「？？？」（ui.md 10.7）；種類、粉絲、營收照常
    const row = (k, name, step) => ({ k, name, done: st >= step, need: needOf(step).map(n => Object.assign({}, n, { lock: !!(n.lock && st < step - 1) || isle(n) })) });
    return { live: !!(typeof ISLE_LIVE !== 'undefined' && ISLE_LIVE), rows: [row('base', '地基', 4), row('hall', '展廳', 5), row('dome', '穹頂', 7), row('open', '開館', 8)] };
  }

  /* ---------- 城市居民的新話題（6.11.2；每句 ≤ 30 字，條件不成立的不出現） ---------- */
  function topics(add, who) {
    const s = S.sky; if (!s || !qOn()) return;
    const st = s.st, fest = +s.fest || 0, gs = Array.isArray(s.guests) ? s.guests : [], n = (S.npc && S.npc[who] && S.npc[who].n) || 0;
    if (S.own.coat && !s.ul) add('isle0', '工坊上空那幾朵雲，怎麼一直不會飄走？');
    if (s.ul && st === 0) add('isle0b', '聽說月光谷有熱氣球可以上天？真浪漫。');
    if (st >= 1 && st <= 4) add('isle1', '你真的坐熱氣球上去了？上面冷不冷？');
    if (who === 'yu' && S.codex.cloud && S.codex.cloud.made > 0) add('isleYu', '你真的捏到會飛的史萊姆了？好好喔！');
    if (st >= 5 && st <= 7 && n >= 2) add('isle5', '你在天上蓋博物館？開幕那天要叫我喔！'); // 聊過 ≥ 2 次：再聊一次就進賓客名單（museum）
    if (fest >= 1 && fest <= 2 && gs.includes(who)) add('isleF', '月光祭是下午開始吧？我叫好計程車了！');
    if (fest >= 3 && gs.includes(who)) add('isle8', '上次的月光祭好美，月亮好像就在頭頂。');
    if (fest >= 3 && who === 'chen') add('isleChen', '我在山谷看到穹頂亮起來了，跟你奶奶當年說的一樣。');
  }

  /* ---------- 可見度、每秒 ---------- */
  function visSync() {
    const on = !!ST.on, L = ISLE.lod || {}, near = id => { const c = ISLE_MAP.isles[id].c; return !!P && Math.hypot(P.x - c[0], P.z - c[1]) < 70; };
    for (const id of ['P', 'R', 'M']) { const m = ST.props[id]; if (m) m.visible = on && (L[id] === 2 || (L[id] == null && near(id))); } // 跟著世界模組的 L2；它還沒算（null）才看距離
    if (ST.slate) ST.slate.m.visible = on && (L.M === 2 || (L.M == null && near('M')));
    if (ST.puff) ST.puff.visible = on && ST.puff.count > 0;
    for (const it of ST.its) if (!ST.ay || it !== ST.ay.it) it.off = !on;
  }
  function sec() {
    const s = sky(); if (!s) return;
    if (!s.ul && gateOk() && unlockOk()) { s.ul = 1; save(); objSig = ''; } // A13（和熱氣球模組同一個條件）
    const on = qOn(); if (on !== ST.on) { ST.on = on; ST.dirty = true; }
    zskSync(on);
    if (!on) { if (ST.dirty) { ST.dirty = false; visSync(); } return; }
    check();
    if (!ST.anim.length && !ST.show) { const g1 = s.br[0], g2 = s.br[1] + s.br[2]; if (ST.grown.b1 !== g1 || ST.grown.b2 !== g2) { ST.grown.b1 = g1; ST.grown.b2 = g2; ST.dirty = true; } }
    if (propSig() !== ST.propSig) propsBuild();
    if (ST.dirty) { ST.dirty = false; segsSync(); fillSync(); }
    visSync();
    if (ISLE.on && ST.slate && ST.slate.m.visible) { const o = slateFrame(); if (Math.hypot(P.x - o.x, P.z - o.z) < SLATE.far) slateDraw(false); }
    if (ISLE.on) aySec();
  }
  // 地名字卡「空島」：ISLE_LIVE 之前只給開發測試帳號（game.js 開機就掛上 ZSK.sky，這裡拿掉／放回）
  function zskSync(on) { if (typeof ZSK !== 'object' || !ST.zsk) return; if (on && !ZSK.sky) ZSK.sky = ST.zsk; else if (!on && ZSK.sky === ST.zsk) delete ZSK.sky; }

  /* ---------- 手帳的紙、地名字卡（載入時登記） ---------- */
  isleAddPaper('pc_sky', { v: 'postcard', zone: 'sky', name: '空島的明信片', b: ['熱氣球還是那麼慢吧？慢慢看風景就好。', '最高的那座島上，奶奶留了一張藍圖。'], sig: '——奶奶　很久以前的春天', onFile: () => { try { qfxSet(QFX.pc); save(); fillSync(); } catch (e) { } } });
  isleAddPaper('isle_plan', { v: 'note', name: '奶奶的博物館藍圖', b: ['地基、展廳、穹頂，一樣一樣來。', '開館那晚，記得邀大家來看月亮。'], sig: '——奶奶的藍圖', onFile: () => { try { const s = sky(); if (s && s.st >= 3 && !s.plan) { s.plan = 1; objSig = ''; ST.dirty = true; save(); propsBuild(); try { note('isle', '在工棚找到奶奶的藍圖'); } catch (e) { } } } catch (e) { isleErr(e, 'quest.plan'); } } });
  // 「空島」的地名字卡與速寫（viewBox 160×100；game.js 在 ZSK 字面值之後掛成 ZSK.sky、產生 sk_sky 的紙）：浮島、小屋、熱氣球、雲海
  ST.zsk = ISLE_ZSK = { name: '空島', sub: ['雲海上面的風好舒服', '月亮好像就在頭頂'], acc: '#c4b5fd',
    w: [['M30 52Q80 44 130 52L112 64Q80 74 48 64Z', '#bbf7d0', .55], ['M48 64Q80 90 112 64Z', '#d6d3d1', .5], ['M0 82Q20 74 40 82T80 82T120 82T160 80V100H0Z', '#e0f2fe', .85], ['M118 14a9 10 0 1 0 18 0a9 10 0 1 0-18 0', '#fca5a5', .6]],
    l: ['M30 52Q80 44 130 52', 'M30 52L48 64Q80 90 112 64L130 52', 'M66 49V41H80V48', 'M64 41L73 34L82 41', 'M118 14a9 10 0 1 0 18 0a9 10 0 1 0-18 0', 'M120 21L124 31H130L134 21', 'M124 31v4h6v-4', 'M0 82Q20 74 40 82T80 82T120 82T160 80', 'M92 50c-3-4 2-7 4-5 1-4 7-4 8 0 4 0 4 5 0 6', 'M14 30q6-5 12 0q6-5 12 0', 'M140 46q5-4 10 0'] };

  /* ---------- 登記 ---------- */
  isleModule('quest', {
    order: 70,
    build() {
      zskSync(qOn());
      for (const k of ['b1', 'b2']) { try { bridgeWalk(k); } catch (e) { isleErr(e, 'quest.bridgeWalk ' + k); } }
      buildPuff(); ST.built = true;
      try { propsBuild(); slateBuild(); } catch (e) { isleErr(e, 'quest.props'); }
      // 互動（hit 開第 4 層；ISLE_LIVE 之前一般玩家看不到也點不到：visSync）
      for (const k of ['b1', 'b2']) inter('isleMold' + k, '雲朵磚模', () => '看看雲朵磚模（' + progTxt(k) + '）', MOLD[k].w + .3, 1.2, 1.0, frame(k), .6, () => moldAct(k), MOLD[k].isle);
      inter('isleRack', '材料架', () => '看看材料架（' + progTxt('rack') + '）', 4.1, 1.7, .9, rackFrame(), .85, () => rackAct(), 'M');
      inter('isleBox', '鐵盒', () => (sky().plan ? '看看鐵盒' : '打開鐵盒'), .7, .5, .6, shedFrame(), SHED.table + .15, it => boxAct(it), 'M');
      inter('isleOrder', '訂料簿', '看看訂料簿', .9, 1.0, .8, orderFrame(), .5, () => orderAct(), 'M');
      inter('isleBoardP', '雲港任務板', '看任務板', BOARD.w, BOARD.h, .12, boardFrame(), BOARD.y, () => boardAct(), 'P');
      inter('isleMail', '信箱', () => (sky().st >= 1 && (sky().mail.length || !qfx(QFX.pc)) ? '打開信箱' : '看看信箱'), .7, 1.5, .7, mailFrame(), .75, it => mailAct(it), 'P');
      ST.on = null; ST.dirty = true;
    },
    late() {
      ayBuild(); guiReg('isleBoard', '雲港任務板', 'cork');
      try { if (document.fonts && document.fonts.load) document.fonts.load('32px "Slime Hand"').then(() => { ST.font = true; slateDraw(true); }).catch(() => { }); } catch (e) { }
      ST.grown.b1 = sky().br[0]; ST.grown.b2 = sky().br[1] + sky().br[2]; ST.dirty = true; sec();
    },
    refresh() { // 跳步、讀檔、別的模組 isleRefresh：照存檔重畫（動畫中斷）
      if (!ST.built || !S.sky) return;
      ST.anim.length = 0; ST.show = null; ST.grown.b1 = sky().br[0]; ST.grown.b2 = sky().br[1] + sky().br[2];
      propsBuild(); openSync(0); segsSync(); fillSync(); slateDraw(true); puffHide(PX.fly);
    },
    step(dt) {
      if (!ST.built || !S.sky) return;
      if ((ST.sec += dt) >= 1) { ST.sec = 0; try { sec(); } catch (e) { isleErr(e, 'quest.sec'); } }
      if (!ST.on) return;
      openSync(dt); animStep(dt); sendStep(dt);
      if (ISLE.on) ayStep(dt); else if (ST.ay && ST.ay.m.root.visible) { ST.ay.m.root.visible = false; ST.ay.it.off = true; }
      puffFlush();
    },
    env() { if (ST.slate) ST.slate.m.material.color.setScalar(1 - .45 * (DN.night || 0)); }, // 看板不受光：夜裡跟著暗
    busy: () => !!ST.show,
    objective, route, topics,
    save: { keys: SAVE_KEYS, fresh, san: (o, c) => san(o, c), fix: s => { fix(s); } },
    net: {
      brick: { f: { a: ['i', 1, 2], sp: 'sp' }, rate: .35, recv: (m, pl) => netRecv('brick', m, pl) },
      rack: { f: { a: ['i', 0, 4], sp: 'sp' }, rate: .35, recv: (m, pl) => netRecv('rack', m, pl) },
    },
    ui: { project: () => uiProject(), board: () => uiBoard() },
    cmd: { board: () => boardAct() },
    dev: {
      // isleDev('st', n)：照 quest.md 的狀態表把欄位設成「第 n 步剛完成」的樣子（核心之後 isleRefresh、save）
      st(n) {
        const s = sky(); n = clamp(Math.round(+n || 0), 0, ST_MAX);
        s.st = n; if (n >= 1) s.ul = 1;
        s.br = [n >= 2 ? QG.b1 : 0, n >= 3 ? QG.b2 : 0, n >= 3 ? QG.b2 : 0]; s.plan = s.paid = n >= 4 ? 1 : 0;
        s.rack = n >= 7 ? [QG.rack, QG.rack, QG.rack, QG.moon, 1] : n >= 5 ? [QG.rack, QG.rack, QG.rack, 0, 0] : [0, 0, 0, 0, 0];
        if (s.boss && typeof s.boss === 'object') { s.boss.done = n >= 6 ? 1 : 0; if (n < 6) s.boss.ph = 0; } // 風暴王的欄位：只有開發者跳步時一起設（不然往回跳到 5 會立刻又「打贏」）
        if ('core' in s) s.core = n === 6 ? 1 : 0;                                                         // 第 6 步剛完成：核心在手上、還沒放上架子
        qfxPut(QFX.qs, 5, 0); if (n >= 1) qfxSet(QFX.arr | QFX.pc); else s.qfx &= ~(QFX.arr | QFX.pc);
        if (n >= 2) qfxSet(QFX.b1); if (n >= 3) qfxSet(QFX.b2);
        const mu = ISLE.mod.museum; if (mu && mu.dev && typeof mu.dev.st === 'function') { try { mu.dev.st(n); } catch (e) { isleErr(e, 'museum.dev.st'); } }
        else if ('fest' in s) s.fest = n >= 8 ? 3 : n === 7 ? Math.min(+s.fest || 0, S.moon && S.moon.b ? 1 : 0) : 0;
        if (n >= 8) { S.done = true; S.dreamSeen = 1; }
        ST.anim.length = 0; ST.show = null; ST.sends.length = 0; objSig = ''; ST.dirty = true;
        return n;
      },
      // 主控台：isleDev('quest') 看狀態；isleDev('qput', 'b1'|'b2'|'rack', sp, n) 先給凝膠再放（測演出）
      quest: () => { const s = sky(); return { st: s.st, ul: s.ul, br: s.br.slice(), plan: s.plan, paid: s.paid, rack: s.rack.slice(), mail: s.mail.length, owe: s.shop.owe, qfx: s.qfx, grown: Object.assign({}, ST.grown), open: Object.assign({}, ST.open), on: ST.on, ay: ST.ay ? ST.ay.at : null, show: !!ST.show, anim: ST.anim.length, log: ST.log.slice(-5), need: needOf(Math.min(ST_MAX, s.st + 1)) }; },
      qput: (k, sp, n) => { n = clamp(Math.round(+n || 1), 1, 12); S.gel[sp] = (S.gel[sp] || 0) + n; return putN(k, [[sp, n]]); },
      shots: { // ISLE.dev.shot(名)：[x, z, y, yaw, pitch]
        mold1: (() => { const I = MOLD.b1, f = fwdOf(I.face); return [I.at[0] + f[0] * 3.2, I.at[1] + f[1] * 3.2, 120.4, -((I.face + 180) % 360) * RAD, -.32]; })(),
        mold2: (() => { const I = MOLD.b2, f = fwdOf(I.face); return [I.at[0] + f[0] * 3.2, I.at[1] + f[1] * 3.2, 140.4, -((I.face + 180) % 360) * RAD, -.32]; })(),
        b1: [21.0, 37.5, 120.4, -40 * RAD, -.05],
        board: (() => { const b = ISLE_MAP.spots.P.board, f = fwdOf(b[3]); return [b[0] + f[0] * 3, b[1] + f[1] * 3, 120.4, -((b[3] + 180) % 360) * RAD, .05]; })(),
        ayun: [16.2, 31.0, 120.4, -129.5 * RAD, .02],                   // 棧橋根部的阿雲（離店門 11 m：他站在棧橋那一點）
        shopin: [18.6, 42.0, 120.4, -90 * RAD, -.05],
        rack: (() => { const f = fwdOf(RACK.face); return [RACK.at[0] + f[0] * 5, RACK.at[1] + f[1] * 5, 210.4, -((RACK.face + 180) % 360) * RAD, .12]; })(),
      },
    },
    api: {
      step: () => (S.sky ? S.sky.st : 0),
      advance: (n, why) => advance(n, why),
      need: () => (S.sky ? needOf(Math.min(ST_MAX, S.sky.st + 1)) : []),
      needLeft: sp => needLeft(sp),
      shop: () => shop(),
      shopAct: k => { if (shop(k)) return true; const o = ISLE_OWN[k]; if (o) think(`${o.name} ${fmt(o.cost)}……問問櫃台吧。`); return false; }, // 店裡的商品（例：後牆的弓）按 E：從那一樣開始介紹
      mailAdd: (sp, n) => { const s = sky(); if (!s || typeof SP === 'undefined' || !SP[sp]) return false; n = clamp(Math.round(+n || 1), 1, 5); const e = s.mail.find(m => m.sp === sp && m.n + n <= 5); if (e) e.n += n; else if (s.mail.length < 10) s.mail.push({ sp, n }); else return false; fillSync(); save(); return true; },
      gui: (kind, title, prop) => guiReg(kind, title, prop),
      live: () => qOn(),
    },
    t: { san, fix, fresh, netSlot, netNear, needLeft, hop }, // 單元測試用的純函式
  });
})();

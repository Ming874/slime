'use strict';
/* ============================================================
   第 5 堂：空島（核心）。設計見 docs/lesson5-sky-islands-archery-boss.md、實作分工見 docs/lesson5-impl-plan.md（A0）。

   這個檔案只放「大家共用的骨架」，玩法都在各模組（sky-world／sky-ride／sky-move／sky-slimes／sky-bow／sky-boss／sky-quest.js）：
   - 登記：isleModule(名, def) 登記一個模組的掛勾（build、step、env、move、save、net、dev…，見計畫書 2.4）；
     isleAddSpecies／isleAddOwn／isleAddPaper… 在載入時把資料塞進表，game.js 宣告 SPECIES、OWN、PAPERS 字面值時展開（2.5）。
   - 島與表面：isleIsland 登記一座島；isleSurface／isleStrip 是 regionWalk 的包裝（一定要給 bot：島底的高度，
     不然地面上的人走到島的正下方會被當成撞到實心，regions.js:13）。還沒有真島的地方，核心補一塊平的測試平台（2.6）。
   - 空島模式：ISLE.on。鏡頭 mask 112（第 4 層＝島、5＝雲海與遠雲、6＝俯瞰地形），地面（第 0 層）整個不畫，
     cullChunks 也把山谷的區塊藏起來（ISLE.hideGround）。所以空島的繪製預算（一般 120／LOW 70 次）才做得到。
   - 換場（主筆裁定 D3）：一律用跟著鏡頭的 3D「雲殼」（半徑 5 m 的二十面體、背面、在世界裡），不用 #introFade 2D 遮罩。
     各模組每格 isleCover(誰, 不透明度) 請求；核心在主鏡頭畫之前取最大值畫出去，**最近畫出去的 2 格都 ≥ 0.98 才換場**，
     所以換場那一格的前一格一定全白，玩家看不到地面和天空在同一格切換。雲殼變白時霧也一起往雲色、近距離拉，看起來是鑽進雲裡。
   - 物理：playerStep 開頭問 isleMoveBegin(dt) 拿這一格的物理參數 ISLE.mv（重力倍率、終端速度、外力…，2.9），
     不在空島回 null，game.js 照舊；結尾 isleMoveEnd 記下站在哪座島、最後站穩的位置（空中存檔用）。
   - 只看 x、z 的系統：島懸在中央平地正上方，ISLE.high（腳離地形 > 30 m）讓 tryMove 跳過地面的無限高碰撞柱、計程車、regionOK、寒氣；
     nearBase、舞台、山洞掃描、筆記本地圖、地面的流星彩蛋都在 game.js 的掛勾裡排除（計畫書第 3 節）。
   - 存檔：S.sky（D1）。isleFresh／isleSan 在 game.js:244 讀檔時就會被呼叫——那時 game.js 後面的 const（OWN、PAPERS、W、LOW…）還在暫時死區，
     所以這兩個函式只用這個檔案的常數、ISLE_MAP、clamp、SP、nmSan，而且整個包 try/catch：出錯就回 isleFresh()，絕不讓整份存檔被當壞檔。
   - 每格順序（2.3）：isleMoveBegin → isleMoveEnd → isleStep（regionStep）→ isleEnv（envStep 的 caveEnv 之後）→ 熱氣球 → 主鏡頭畫之前（雲殼、mask 保險）。
   - game.js 呼叫的 isle* 函式全部自己包 try/catch（isleSafeCall）：出錯回「不在空島」的預設值，同一個錯誤只印一次，不讓整格停掉。
   效能：核心自己只有雲殼（只在變白時畫，1 次繪製、320 三角形）與測試平台（沒有真島時才有）。不加光源。
   最上層只放常數、登記表與函式；用到 game.js 的全域（W、S、P、LOW、K…）都在函式被呼叫時才讀（regions.js 的規則）。
   ============================================================ */

/* ---------- 常數 ---------- */
const ISLE_LIVE = true;                                 // 一般玩家看不看得到空島（2026-12-01 五個模組做完、整合通過後打開；開發者工具不看這個）
const ISLE_OPEN = true;                                 // 最小可玩版本：熱氣球站、雲港、雲朵牧場對一般玩家開放（ISLE_LIVE 打開後主線、博物館也開放，這個只在 ISLE_LIVE 是 false 時有差：夢想清單與「完成夢想」照舊）
// ISLE_LIVE 還沒開時，世界最多照第幾步開（橋、上升氣流、地圖上的橋）：v0 老玩家讀檔被 isleFromV0 換成 st 2、3、6，也走不到只有空殼的 W、B、S、M
const ISLE_OPEN_MAX = 1;
// 「世界開到第幾步」：看步數決定通不通、醒不醒的模組都用這個，不要直接讀 S.sky.st（開發者與 ISLE_LIVE 照 st 開）
function isleStOpen() {
  const s = (S && S.sky && +S.sky.st) || 0;
  return ISLE_LIVE || (typeof isDev === 'function' && isDev()) ? s : Math.min(s, ISLE_OPEN_MAX);
}
const ISLE_IDS = ['P', 'R', 'W', 'B', 'S', 'M'];        // 島代號：雲港、雲朵牧場、彩虹瀑布島、風鈴島、風暴台、月光之巔（S.sky.seen 的位元順序，永遠不要改）
const ISLE_LAYER = { SKY: 4, HEAVEN: 5, BIRD: 6 };      // 第 4 層＝空島本體、5＝空島模式的天（雲海、遠雲、月亮）、6＝俯瞰地形
const ISLE_MASK = { ground: 1, band: 17, sky: 112, scope: 49 }; // 鏡頭 mask：地面、上升帶（0＋4）、空島模式（4＋5＋6）、望遠鏡（0＋4＋5）
const ISLE_SHELL = { r: 5, det: 2, white: .98, need: 2 };      // 雲殼：半徑 5 m、細分 2 次（320 三角形）；不透明度 ≥ 0.98 連續 ≥ 2 格才換場（D3）
const ISLE_SKYC = { day: ['#dcecf6', '#5aa8e6'], dusk: ['#f3c9a8', '#6a5aa8'], night: ['#1b2552', '#0a1132'], dawn: ['#f6d6c4', '#7fa6d8'] }; // 空島模式的 [霧色＝天空球 bot、天頂 top]
const ISLE_FOG = { near: 170, far: 600, nearLow: 160, farLow: 420 }; // 空島模式的霧（公尺）：島與島最遠視距約 153 m 不會被霧糊；遠端蓋住雲海邊緣
const ISLE_BUDGET = { calls: 120, callsLow: 70, tris: 120000, trisLow: 50000, pts: 300, ptsLow: 100, prog: 16 }; // D4（三角形、粒子、程式數是次要目標）
const ISLE_PAD = { thick: 2, col: '#eef2fb', rim: '#c7d2fe' }; // 測試平台：板厚（bot＝面 − 2 m）、顏色
const ISLE_HIGH = 30;                                   // 腳離地形多高算「高空」（m）：tryMove 跳過地面的無限高柱子、計程車、regionOK、寒氣
const ISLE_SAFE_T = .5;                                 // 站穩多久才記成安全落點（s）
const ISLE_MAPG = { x0: -72, z0: -72, cell: 4.5, n: 32 }; // 筆記本空島頁的格子：x、z ∈ [−72, 72] m、一格 4.5 m、32×32（S.sky.map）
const ISLE_PAPER_RE = /^(pc_sky|sk_sky|fest|isle_[a-z0-9_]{1,16})$/; // 空島的紙 id（game.js 的 PAPER_IDS 也認得）

/* ---------- 登記表（載入時各模組塞資料；game.js 宣告字面值時展開） ---------- */
const ISLE_SPECIES = [], ISLE_LOOK = {}, ISLE_DECO = {}, ISLE_PACKS = {}, ISLE_QUIRK = {}, ISLE_OWN = {}, ISLE_PAPERS = {};
let ISLE_ZSK = null;                                     // 地名字卡（sky-quest 或 A8 設；game.js 在 ZSK 字面值之後掛成 ZSK.sky）
const ISLE_MODS = [];                                    // 已登記的模組（依 order 排序）
const ISLE = {
  on: false, hideGround: false, high: false, air: false, cur: null, at: 'P', safe: null, near: null, lod: {},
  shell: { o: 0, white: 0, req: 0, mesh: null, hist: [0, 0] }, swapN: 0, mv: null, fovAdd: 0, busy: false,
  mod: {}, isles: {}, dev: {}, stats: { ms: { step: 0, env: 0, jobs: 0, jobMax: 0 }, swaps: [], shots: 0 },
};
const ISLE_ERRS = new Set();
function isleErr(e, where) {
  const m = (where ? where + '：' : '') + (e && (e.stack || e.message) || String(e));
  const k = m.slice(0, 200); if (ISLE_ERRS.has(k)) return; ISLE_ERRS.add(k); console.error('[空島] ' + m);
}

/* ---------- 模組登記（計畫書 2.4） ---------- */
const ISLE_ONE = { slime: 'slimes', input: 'bow', ride: 'ride' }; // 這三種掛勾只能由指定的模組登記
function isleModule(name, def) {
  try {
    if (!name || !def || typeof def !== 'object') throw new Error('isleModule 參數錯');
    if (ISLE.mod[name]) throw new Error('模組重複登記：' + name);
    for (const [k, who] of Object.entries(ISLE_ONE)) if (def[k] && name !== who) { isleErr(new Error(`${k} 掛勾只能由 ${who} 登記（${name} 想登記）`)); delete def[k]; }
    def.name = name; def.order = isFinite(def.order) ? +def.order : 99;
    if (def.save) { // 存檔的鍵不能和核心、別的模組重複
      const keys = Array.isArray(def.save.keys) ? def.save.keys : [];
      for (const k of keys) { const o = ISLE_MODS.find(m => m.save && m.save.keys.includes(k)); if (ISLE_CORE_KEYS.includes(k) || o) isleErr(new Error(`存檔鍵 ${k} 重複（${name}${o ? '／' + o.name : '／核心'}）`)); }
      def.save.keys = keys.filter(k => !ISLE_CORE_KEYS.includes(k) && !ISLE_MODS.some(m => m.save && m.save.keys.includes(k)));
    }
    if (def.net) for (const k of Object.keys(def.net)) { const o = ISLE_MODS.find(m => m.net && m.net[k]); if (o) { isleErr(new Error(`訊息 ${k} 重複（${name}／${o.name}）`)); delete def.net[k]; } }
    ISLE.mod[name] = def; ISLE_MODS.push(def); ISLE_MODS.sort((a, b) => a.order - b.order);
  } catch (e) { isleErr(e, 'isleModule'); }
  return def;
}
// 依 order 呼叫每個模組的某個掛勾（各自包 try/catch：一個模組壞掉不影響別的）
function isleEach(hook, ...a) { for (const m of ISLE_MODS) { const f = m[hook]; if (typeof f === 'function') { try { f.apply(m, a); } catch (e) { isleErr(e, m.name + '.' + hook); } } } }
// game.js 呼叫的入口：出錯回預設值
function isleSafeCall(f, d, where) { try { return f(); } catch (e) { isleErr(e, where); return d; } }

/* ---------- 資料登記（計畫書 2.5：載入時呼叫） ---------- */
function isleAddSpecies(list) {
  for (const s of [].concat(list || [])) {
    if (!s || !/^[a-z][a-z0-9]{1,15}$/.test(s.id) || ISLE_SPECIES.some(o => o.id === s.id)) { isleErr(new Error('空島種登記錯：' + (s && s.id))); continue; }
    ISLE_SPECIES.push(Object.assign({}, s, { zone: 'forest', w: 0, rar: Math.max(1, Math.min(4, Math.round(+s.rar || 1))) })); // 照洞穴種：zone 一律 forest、w 一律 0（不在野外生）；載入時 game.js 的 clamp 還沒宣告，不能用
  }
}
function isleAddLook(k, look) { if (k && look) ISLE_LOOK[k] = look; }
function isleAddDeco(k, d) { if (k && d) ISLE_DECO[k] = d; }
function isleAddPack(k, p) { if (k && p) ISLE_PACKS[k] = p; }
function isleAddQuirk(k, q) { if (k && q) ISLE_QUIRK[k] = q; }
function isleAddOwn(k, o) { if (!/^[a-z]{2,8}$/.test(k) || !o || !o.name || !(o.cost >= 0)) return isleErr(new Error('空島裝備登記錯：' + k)); ISLE_OWN[k] = o; }
function isleAddPaper(id, spec) { if (!ISLE_PAPER_RE.test(id) || !spec) return isleErr(new Error('空島的紙 id 不合規則：' + id)); ISLE_PAPERS[id] = spec; }
// 做得出捏捏的種類（game.js 的產線、手作台、目標列「有凝膠」轉過來；Make.tsx／Bench.tsx 經 SlimeGame.craftSpecies）：
// 地面解鎖的種類＋手上有過凝膠或圖鑑裡有的空島種（slimes.md 5.2）。unlockedSpecies 排除空島種是給養殖槽、市集、訂單用的，這裡不能排除，不然 GOAL.species 永遠到不了
function isleCraftSpecies() { const u = unlockedSpecies(); for (const s of SPECIES) if (s.sky && ((S.gel[s.id] || 0) > 0 || S.codex[s.id])) u.push(s); return u; }
// 空島裝飾零件的形狀（game.js decoGeo 的 default 轉過來）：問登記了 decoGeo(k) 的模組；都沒有就回 null（照舊用預設的小球）
function isleDecoGeo(k) { for (const m of ISLE_MODS) if (typeof m.decoGeo === 'function') { try { const g = m.decoGeo(k); if (g) return g; } catch (e) { isleErr(e, m.name + '.decoGeo'); } } return null; }

/* ---------- 存檔（計畫書 2.14）：game.js:244 讀檔時就會呼叫，只能用這個檔案的東西、ISLE_MAP、clamp、SP、nmSan ---------- */
const ISLE_CORE_KEYS = ['v', 'at', 'seen', 'map', 'fx'];
// st（主線第幾步）的真相來源是任務模組（sky-quest）；它還沒登記時由核心暫管，開發者工具的「跳步」才存得住
const ISLE_PROV = { st: { fresh: 0, san: (v, c) => c.int(v, 0, 8, 0) }, ul: { fresh: 0, san: (v, c) => c.int(v, 0, 1, 0) } };
const isleProvKeys = () => Object.keys(ISLE_PROV).filter(k => !ISLE_MODS.some(m => m.save && m.save.keys.includes(k)));
function isleCtx(s, okP, fixP) {
  const num = (v, a, b, d) => { v = +v; return isFinite(v) ? clamp(v, a, b) : d; };
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  return {
    s: s || {}, okP: okP || (() => false), fixP: fixP || (p => p),
    num, int: (v, a, b, d) => { v = +v; return isFinite(v) ? clamp(Math.round(v), a, b) : d; },
    bool: v => v === true || v === 1, obj, arr: (v, n) => Array.isArray(v) ? v.slice(0, n == null ? 999 : n) : [],
    str: (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, n || 64) : '',
    day: v => { v = Math.floor(+v); return isFinite(v) && v >= 0 ? Math.min(v, 1e7) : 0; },
    bits: (v, n) => { v = Math.floor(+v); const m = Math.pow(2, n || 16) - 1; return isFinite(v) && v >= 0 ? Math.min(v, m) : 0; },
    sp: v => (typeof v === 'string' && typeof SP !== 'undefined' && SP[v]) ? v : null,
    col: v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) ? v.toLowerCase() : null,
  };
}
function isleFresh() {
  const o = { v: 1, at: 'P', seen: 0, map: '', fx: 0 };
  for (const k of isleProvKeys()) o[k] = ISLE_PROV[k].fresh;
  for (const m of ISLE_MODS) if (m.save && typeof m.save.fresh === 'function') {
    try { const f = m.save.fresh() || {}; for (const k of m.save.keys) if (k in f) o[k] = f[k]; } catch (e) { isleErr(e, m.name + '.save.fresh'); }
  }
  return o;
}
function isleSan(o, s, okP, fixP) {
  try {
    if (!o || typeof o !== 'object' || Array.isArray(o)) o = {};
    if (o.v == null && ('arr' in o || 'bridge' in o || 'museum' in o)) o = isleFromV0(o); // 改版前（v0，單檔 sky.js）的存檔
    const c = isleCtx(s, okP, fixP), out = { v: 1 };
    out.at = ISLE_IDS.includes(o.at) ? o.at : 'P';
    out.seen = c.bits(o.seen, 6);
    out.map = typeof nmSan === 'function' ? nmSan(o.map) : '';
    out.fx = c.bits(o.fx, 16);
    for (const k of isleProvKeys()) out[k] = ISLE_PROV[k].san(o[k], c);
    for (const m of ISLE_MODS) {
      if (!m.save || typeof m.save.san !== 'function') continue;
      let r; try { r = m.save.san(o, c) || {}; } catch (e) { isleErr(e, m.name + '.save.san'); try { r = m.save.fresh() || {}; } catch (_) { r = {}; } }
      for (const k of m.save.keys) if (k in r) out[k] = r[k];
    }
    for (const m of ISLE_MODS) if (m.save && typeof m.save.fix === 'function') { try { m.save.fix(out, c); } catch (e) { isleErr(e, m.name + '.save.fix'); } }
    // 核心的跨欄位修正（最後）：那座島在目前的步數還沒開放 → 回雲港
    const st = +out.st || 0, isle = typeof ISLE_MAP === 'object' && ISLE_MAP.isles[out.at];
    if (isle && isle.open > Math.max(st, 1)) out.at = 'P';
    return out;
  } catch (e) { console.warn('[空島] 存檔修正失敗，改用預設', e); return isleFresh(); }
}
// v0 → v1：v0 的 S.sky＝{ arr, bridge[3], museum 0～4, boss{done…}, range, cloud, give, title, trail, mail, wish, cer }。
// 換成主線步數 st：上過空島＝1、雲橋①＝2、雲橋②＝3、打贏風暴王（v0 的雲橋③跟著打贏才通）＝6。
// museum 不換算：v0 讀檔時把「已經完成夢想」的存檔一律設成 4（不是真的蓋過），換算會讓老玩家直接跳過整條空島主線。
function isleFromV0(o) {
  const b = Array.isArray(o.bridge) ? o.bridge : [], bo = o.boss && typeof o.boss === 'object' ? o.boss : {};
  let st = o.arr ? 1 : 0; if (b[0]) st = Math.max(st, 2); if (b[1]) st = Math.max(st, 3); if (bo.done) st = Math.max(st, 6);
  return { v: 1, at: 'P', st, ul: st >= 1 ? 1 : 0, boss: { done: bo.done ? 1 : 0, tries: bo.tries, wins: bo.done ? 1 : 0, pf: bo.perfect ? 1 : 0 }, v0: 1 };
}
// save()（H06）：人在空島上時存的位置。站在表面上就存原地（含 y）；在空中存最後站穩的地方。不在空島回 null（game.js 照舊）
function isleSavePos() {
  return isleSafeCall(() => {
    if (!ISLE.on && !ISLE.air) return null;
    if (P.ground && P.surf && P.surf.isle) return { x: +P.x.toFixed(2), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(3), y: +P.y.toFixed(2) };
    if (ISLE.safe) return Object.assign({}, ISLE.safe);
    const sf = isleSafe(S.sky.at || 'P'); return { x: sf.x, z: sf.z, y: sf.y, yaw: P.yaw };
  }, null, 'isleSavePos');
}

/* ---------- 島與表面（計畫書 2.6） ---------- */
function isleIsland(id, def) {
  if (!ISLE_IDS.includes(id) || !def) return isleErr(new Error('isleIsland 參數錯：' + id));
  if (ISLE.isles[id] && !ISLE.isles[id].pad) return isleErr(new Error('島重複登記：' + id));
  const m = ISLE_MAP.isles[id], d = Object.assign({ id, box: m.box, kind: 'rock' }, def);
  ISLE.isles[id] = d;
  if (typeof d.top === 'function') isleSurface(id, (x, z) => d.top(x, z), d.box, d.kind, d.bot || ((x, z, t) => t - ISLE_PAD.thick));
  return d;
}
function isleTag(tag) { const w = REGION.walk[REGION.walk.length - 1]; if (w) w.isle = tag; return w; }
function isleSurface(tag, fn, box, kind, bot) {
  if (!bot) isleErr(new Error('isleSurface 一定要給 bot（島底）：' + tag));
  regionWalk(fn, box, kind, bot || ((x, z, t) => t - ISLE_PAD.thick)); return isleTag(tag);
}
function isleStrip(tag, ax, az, bx, bz, hw, yAt, kind, botAt) {
  regionWalkStrip(ax, az, bx, bz, hw, yAt, kind, botAt || ((t, s) => { const y = yAt(t, s); return y == null ? null : y - 1.2; })); return isleTag(tag);
}
// 空島表面的高度（帶腳的 G）：表面不是空島的回 null。G 會改 WALK_* 全域，這裡存起來再放回去（呼叫的地方可能在 tryMove 中間）
function isleG(x, z, yf) {
  const a = WALK_ON, b = WALK_OV, c = WALK_CEIL;
  try { const y = G(x, z, yf == null ? Infinity : yf); return WALK_ON && WALK_ON.isle ? y : null; } finally { WALK_ON = a; WALK_OV = b; WALK_CEIL = c; }
}
const isleIdOf = tag => tag === 'n' ? 'P' : ISLE_IDS.includes(tag) ? tag : null;
function isleAt(x, z, y) {
  for (const s of REGION.walk) {
    if (!s.isle) continue; const b = s.box; if (b && (x < b[0] || x > b[2] || z < b[1] || z > b[3])) continue;
    const t = s.fn(x, z, y); if (t != null && Math.abs(t - y) < .6) return isleIdOf(s.isle) || s.isle;
  }
  return null;
}
function isleCol(x, z, r, y0, y1, o) { return addCol(Object.assign({ x, z, r, yr: [y0, y1] }, o || {})); }
function isleSafe(id) { const m = (ISLE_MAP.isles[id] || ISLE_MAP.isles.P), s = m.safe || [m.c[0], m.c[1], m.y]; return { x: s[0], z: s[1], y: s[2] }; }

/* ---------- 物件與圖層（計畫書 2.7） ---------- */
const ISLE_LMASK = { sky: 16, heaven: 32, bird: 64, ground: 1, both5: 33, both: 17, pick: 17 };
const ISLE_SIL = []; // 地面看的剪影（第 0 層）：鏡頭 mask 含第 4 層時自動藏
function isleObj(o, opt = {}) {
  const mask = ISLE_LMASK[opt.layer || 'sky'] || 16;
  o.traverse(c => { c.layers.mask = mask; if (opt.shadow != null && c.isMesh) { c.castShadow = !!opt.shadow && !LOW; c.receiveShadow = !!opt.shadow && !LOW; } });
  if (opt.layer === 'ground') ISLE_SIL.push(o);
  if (opt.isle) o.userData.isle = opt.isle; if (opt.lod != null) o.userData.lod = opt.lod;
  if (!o.parent) (opt.parent || W.scene).add(o);
  return o;
}
function isleSign(text, x, z, y, faceAz, opt = {}) {
  const s = textSprite(text, opt.color || '#3b2f5c', opt.sub || '', opt.o || {}); s.position.set(x, y, z);
  if (opt.scale) s.scale.multiplyScalar(opt.scale);
  return isleObj(s, { layer: 'sky', isle: opt.isle, lod: 2 });
}
function isleInter(hit, id, name, extra, isle) { hit.layers.mask = 17; const it = addInter(hit, 'station', id, name, extra || {}); if (isle) it.isle = isle; return it; }
let ISLE_BAND = 0, ISLE_SCOPE = false;
function isleBand() { ISLE_BAND = 2; }                 // 這一格（和下一格）要上升帶：鏡頭多畫第 4 層
function isleScope(on) { ISLE_SCOPE = !!on; }
const ISLE_WARM = [];
function islePrewarm(mat) { // 開機暖機：掛在一個看不見的小網格上，introPrewarm 的 compileAsync 會一起編（compile 不看 visible）
  try { const m = new THREE.Mesh(ISLE_WARM.geo || (ISLE_WARM.geo = new THREE.PlaneGeometry(.01, .01)), mat); m.visible = false; m.frustumCulled = false; m.layers.mask = 1 | 16 | 32 | 64; m.position.set(0, -500, 0); W.scene.add(m); ISLE_WARM.push(m); } catch (e) { isleErr(e, 'islePrewarm'); }
}

/* ---------- 雲殼與換場（計畫書 2.8、D3） ---------- */
const ISLE_COVER = new Map();
function isleCover(who, o) { if (o > 0) ISLE.shell.req = Math.max(ISLE.shell.req, Math.min(1, o)); if (who) ISLE_COVER.set(who, o); }
let ISLE_WANT = null, ISLE_FL = null, ISLE_TOK = 0;
function isleWant(to, how, cb) { if (to == null) { ISLE_WANT = null; return 0; } ISLE_WANT = { to, how, cb, tok: ++ISLE_TOK }; return ISLE_WANT.tok; }
// 傳送用的整套：雲殼 0.2 s 升滿 → 白 ≥ 2 格 → 換場（同一個模式就不換）→ at() 放人 → 再白 1 格 → 0.35 s 散開
function isleFlash(to, how, at, opt = {}) {
  if (ISLE_FL) return false;
  ISLE_FL = { to, how, at, ph: 'up', t: 0, up: opt.up || .2, down: opt.down || .35, hold: 0, n0: ISLE.swapN };
  return true;
}
function isleFlashStep(dt) {
  const F = ISLE_FL; if (!F) return; F.t += dt;
  if (F.ph === 'up') { const o = Math.min(1, F.t / F.up); isleCover('flash', o); if (o >= 1) { F.ph = 'white'; if (F.to && F.to !== (ISLE.on ? 'sky' : 'ground')) isleWant(F.to, F.how, () => { F.swapped = true; }); else F.same = true; } }
  else if (F.ph === 'white') {
    isleCover('flash', 1);
    const ok = F.same ? ISLE.shell.hist[0] >= ISLE_SHELL.white && ISLE.shell.hist[1] >= ISLE_SHELL.white : F.swapped;
    if (ok) { try { if (F.at) F.at(); } catch (e) { isleErr(e, 'isleFlash.at'); } F.ph = 'hold'; F.hold = 0; }
  } else if (F.ph === 'hold') { isleCover('flash', 1); if (++F.hold >= 2) { F.ph = 'down'; F.t = 0; } }
  else { const o = 1 - Math.min(1, F.t / F.down); isleCover('flash', o); if (o <= 0) ISLE_FL = null; }
}
function isleSwap(to, how) {
  const sky = to === 'sky'; if (sky === ISLE.on) return;
  const t0 = performance.now();
  if (sky) {
    isleEach('enter', how);
    ISLE.on = true; ISLE.hideGround = true; W.cam.layers.mask = ISLE_MASK.sky;
    isleLayers(true);
    const f = W.scene.fog; ISLE.f0 = [f.near, f.far];
    f.near = LOW ? ISLE_FOG.nearLow : ISLE_FOG.near; f.far = (LOW ? ISLE_FOG.farLow : ISLE_FOG.far) * (QL.lvl >= 3 ? .75 : 1);
  } else {
    ISLE.on = false; ISLE.hideGround = false; W.cam.layers.mask = ISLE_BAND ? ISLE_MASK.band : ISLE_MASK.ground;
    const f = W.scene.fog; if (ISLE.f0) { f.near = ISLE.f0[0]; f.far = ISLE.f0[1]; ISLE.f0 = null; } applyQuality();
    isleEach('exit', how);
  }
  if (P) cullChunks(P); if (W.r.shadowMap) W.r.shadowMap.needsUpdate = true;
  DRS.skip = Math.max(DRS.skip, 1.5); QL.frames = QL.acc = QL.lowT = 0;
  ISLE.swapN++; objSig = '';
  ISLE.stats.swaps.push({ to, how, ms: +(performance.now() - t0).toFixed(1), t: +W.t.toFixed(2) }); if (ISLE.stats.swaps.length > 20) ISLE.stats.swaps.shift();
}
// 光源、天空球、手、雲絲、頭像、流星：開第 4～6 層（光源沒開到鏡頭看的層，材質會整批重編，caves.js:588）
function isleLayers(all) {
  for (const o of [W.sun, W.hemi, W.sky, W.goo && W.goo.im, NK.star]) if (o) { o.layers.enable(4); o.layers.enable(5); o.layers.enable(6); }
  if (W.sun && W.sun.target) W.sun.target.layers.enable(4);
  if (all !== false) { W.cam.children.forEach(ch => ch.traverse(o => o.layers.enable(4))); AV.forEach(a => { if (a && a.g) a.g.traverse(o => o.layers.enable(4)); }); }
}
function isleRefresh() { const w = ISLE.mod.world; if (w && w.api && w.api.stepRebuild) { try { w.api.stepRebuild(); } catch (e) { isleErr(e, 'stepRebuild'); } } isleEach('refresh'); objSig = ''; }

/* ---------- 天色與霧（每格，envStep 的 caveEnv 之後） ---------- */
const ISLE_C = { a: new THREE.Color(), b: new THREE.Color(), fog: new THREE.Color(), top: new THREE.Color(), cl: new THREE.Color() };
let ISLE_FG = null; // 地面模式下雲殼變白時，霧原本的 [near, far]（散開之後還原）
function isleSkyCols(fog, top) { // 依日夜混出空島的霧色與天頂色
  const n = DN.night, du = DN.dusk, da = DN.dawn, C = ISLE_SKYC;
  fog.set(C.day[0]); top.set(C.day[1]);
  if (du > 0) { fog.lerp(ISLE_C.a.set(C.dusk[0]), du); top.lerp(ISLE_C.b.set(C.dusk[1]), du); }
  if (da > 0) { fog.lerp(ISLE_C.a.set(C.dawn[0]), da); top.lerp(ISLE_C.b.set(C.dawn[1]), da); }
  if (n > 0) { fog.lerp(ISLE_C.a.set(C.night[0]), n); top.lerp(ISLE_C.b.set(C.night[1]), n); }
}
function isleEnv(dt) {
  if (!W.ready || !P) return;
  const t0 = performance.now(), sh = ISLE.shell;
  try {
    if (TITLE.on && ISLE.on) isleSwap('ground', 'title'); // 標題底下看不到：直接回地面
    // 換場：最近畫出去的 2 格都 ≥ 0.98（D3）
    if (ISLE_WANT && sh.hist[0] >= ISLE_SHELL.white && sh.hist[1] >= ISLE_SHELL.white) {
      const w = ISLE_WANT; ISLE_WANT = null; if (w.to !== (ISLE.on ? 'sky' : 'ground')) isleSwap(w.to, w.how);
      if (w.cb) { try { w.cb(); } catch (e) { isleErr(e, 'isleWant.cb'); } }
    }
    const f = W.scene.fog, k = sh.o;
    if (ISLE.on) {
      isleSkyCols(ISLE_C.fog, ISLE_C.top); const kk = Math.min(1, dt * 2);
      f.color.lerp(ISLE_C.fog, kk); W.sky.material.uniforms.bot.value.lerp(ISLE_C.fog, kk); W.sky.material.uniforms.top.value.lerp(ISLE_C.top, kk);
      const nr = LOW ? ISLE_FOG.nearLow : ISLE_FOG.near, fr = (LOW ? ISLE_FOG.farLow : ISLE_FOG.far) * (QL.lvl >= 3 ? .75 : 1);
      f.near = nr + (.5 - nr) * k; f.far = fr + (8 - fr) * k;
      if (k > .002) f.color.lerp(ipMaskCol('cloud'), k);
      W.scene.background.copy(f.color);
      W.sun.intensity = 2.4 * (1 - .7 * DN.night) * (1 - .2 * (DN.dusk + DN.dawn)); W.hemi.intensity = .62 * (1 - .3 * DN.night);
    } else if (k > .002 && !CV.c) { // 地面模式（熱氣球升到雲帶、撐傘回來）：霧跟著雲殼往雲色、近距離拉
      if (!ISLE_FG) ISLE_FG = [f.near, f.far];
      f.near = ISLE_FG[0] + (.5 - ISLE_FG[0]) * k; f.far = ISLE_FG[1] + (8 - ISLE_FG[1]) * k; f.color.lerp(ipMaskCol('cloud'), k); W.scene.background.copy(f.color);
    } else if (ISLE_FG) { f.near = ISLE_FG[0]; f.far = ISLE_FG[1]; ISLE_FG = null; applyQuality(); }
    isleMaskSet();
    isleEach('env', dt);
  } catch (e) { isleErr(e, 'isleEnv'); }
  ISLE.stats.ms.env = performance.now() - t0;
}
// 鏡頭 mask：空島模式 112（望遠鏡 49）；地面模式要上升帶時 17；不碰山洞、計程車隧道、開場（各自管自己的 mask）
function isleMaskWant() {
  if (ISLE.on) return ISLE_SCOPE ? ISLE_MASK.scope : ISLE_MASK.sky;
  if (CV.c || CV.mode !== 'out' || (RIDE.on && RIDE.dir !== 'isle') || (INTRO.on && !INTRO.isle)) return 0; // 0＝不管
  return ISLE_SCOPE ? ISLE_MASK.scope : ISLE_BAND ? ISLE_MASK.band : ISLE_MASK.ground;
}
function isleMaskSet() { const m = isleMaskWant(); if (m && W.cam.layers.mask !== m && (ISLE.on || m !== 1 || W.cam.layers.mask === 17 || W.cam.layers.mask === 49)) W.cam.layers.mask = m; }

/* ---------- 主鏡頭畫之前：雲殼、mask 保險、跟著鏡頭的東西 ---------- */
function isleShellMesh() {
  const g = new THREE.IcosahedronGeometry(ISLE_SHELL.r, ISLE_SHELL.det);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
  m.renderOrder = 9000; m.frustumCulled = false; m.visible = false; m.layers.mask = 127; m.name = 'isleShell'; W.scene.add(m); return m;
}
function isleDraw(cam) {
  const sh = ISLE.shell;
  try {
    const o = sh.req; sh.req = 0; ISLE_COVER.clear();
    sh.o = o; sh.hist[1] = sh.hist[0]; sh.hist[0] = o; sh.white = o >= ISLE_SHELL.white ? sh.white + 1 : 0;
    const m = sh.mesh; if (m) { m.visible = o > .002; if (m.visible) { m.position.copy(cam.position); m.material.opacity = o; m.material.color.copy(ipMaskCol('cloud')); m.updateMatrixWorld(); } }
    for (const s of ISLE_SIL) s.visible = !(cam.layers.mask & 16); // 剪影：鏡頭看得到第 4 層（真的島）時藏起來
    const want = isleMaskWant(); if (want && (ISLE.on || ISLE_BAND || ISLE_SCOPE) && cam.layers.mask !== want) cam.layers.mask = want; // rideEnd 之類會寫死 mask＝1
    if (ISLE_BAND > 0) ISLE_BAND--;
    isleEach('draw');
    if (ISLE.log) ISLE.log.push({ t: +W.t.toFixed(3), y: +cam.position.y.toFixed(2), mask: cam.layers.mask, o: +o.toFixed(3), swap: ISLE.swapN !== ISLE.logN, l2: Object.values(ISLE.lod).filter(v => v === 2).length, jobMs: +ISLE.stats.ms.jobs.toFixed(2) }), ISLE.logN = ISLE.swapN;
  } catch (e) { isleErr(e, 'isleDraw'); }
}

/* ---------- 玩家物理掛勾（計畫書 2.9） ---------- */
const ISLE_MV0 = { gk: 1, ay: 0, vmin: -20, vmax: Infinity, jv: 0, noJump: false, noHold: false, airAcc: 7, spd: null, spdK: 1, ax: 0, az: 0 };
let ISLE_GT = 0, ISLE_WASG = true;
// 站穩後每格都更新的安全落點、每格給模組 moved() 的資料：各用同一個物件（不在每格 new；讀的人當下讀完或複製，不留參照）
const ISLE_SAFE_O = { x: 0, z: 0, y: 0, yaw: 0 }, ISLE_MV_INFO = { landed: false, vy0: 0, surf: null, y0: 0 };
function isleMoveBegin(dt) {
  try {
    ISLE.high = !CV.c && !inCity() && P.y - H(P.x, P.z) > ISLE_HIGH;
    if (!ISLE.on && !ISLE.air) return null;
    const mv = ISLE.mv || (ISLE.mv = {}); Object.assign(mv, ISLE_MV0);
    for (const m of ISLE_MODS) if (m.move) { try { m.move(mv, dt); } catch (e) { isleErr(e, m.name + '.move'); } }
    return mv;
  } catch (e) { isleErr(e, 'isleMoveBegin'); return null; }
}
function isleMoveEnd(dt, vy0) {
  try {
    const landed = P.ground && !ISLE_WASG; ISLE_WASG = P.ground;
    const tag = P.surf && P.surf.isle, id = tag && isleIdOf(tag);
    if (id) ISLE.cur = id;
    if (P.ground && tag) { ISLE_GT += dt; if (ISLE_GT >= ISLE_SAFE_T) { const o = ISLE_SAFE_O; o.x = Math.round(P.x * 100) / 100; o.z = Math.round(P.z * 100) / 100; o.y = Math.round(P.y * 100) / 100; o.yaw = Math.round(P.yaw * 1000) / 1000; ISLE.safe = o; if (id && S.sky) { ISLE.at = id; S.sky.at = id; S.sky.seen |= 1 << ISLE_IDS.indexOf(id); } } }
    else ISLE_GT = 0;
    const info = ISLE_MV_INFO; info.landed = landed; info.vy0 = vy0; info.surf = P.surf; info.y0 = P.y;
    for (const m of ISLE_MODS) if (m.moved) { try { m.moved(info, dt); } catch (e) { isleErr(e, m.name + '.moved'); } }
  } catch (e) { isleErr(e, 'isleMoveEnd'); }
}

/* ---------- 工作佇列（計畫書 2.13） ---------- */
const ISLE_JOBS = [];
function isleJob(name, gen, pri = 5) { ISLE_JOBS.push({ name, gen, pri }); ISLE_JOBS.sort((a, b) => a.pri - b.pri); }
function isleJobs() { return { n: ISLE_JOBS.length, left: ISLE_JOBS.map(j => j.name), ms: ISLE.stats.ms.jobs }; }
function isleJobStep() {
  if (!ISLE_JOBS.length) { ISLE.stats.ms.jobs = 0; return; }
  const t0 = performance.now(), lim = ISLE.shell.o >= ISLE_SHELL.white ? 40 : LOW ? 3 : 4;
  while (ISLE_JOBS.length && performance.now() - t0 < lim) {
    const j = ISLE_JOBS[0]; let r; try { r = j.gen.next(); } catch (e) { isleErr(e, '工作 ' + j.name); r = { done: true }; }
    if (r.done) ISLE_JOBS.shift();
  }
  const ms = performance.now() - t0; ISLE.stats.ms.jobs = ms; ISLE.stats.ms.jobMax = Math.max(ISLE.stats.ms.jobMax, ms);
  DRS.skip = Math.max(DRS.skip, .2); QL.frames = QL.acc = QL.lowT = 0; // 自動畫質只降不升：建島的那幾格不算掉幀
}

/* ---------- 每格（regionStep） ---------- */
let ISLE_N = 0, ISLE_SEC = 0, ISLE_LATE = false;
const ISLE_MAPB = new Uint8Array(128);
function isleStep(dt, t) {
  if (!W.ready || !P) return;
  const t0 = performance.now(); ISLE_N++;
  if (!ISLE_LATE) { ISLE_LATE = true; isleLate(); }
  isleFlashStep(dt);
  isleJobStep();
  if (ISLE.on || ISLE_BAND) { if (ISLE_N % 12 === 0) W.cam.children.forEach(ch => ch.traverse(o => o.layers.enable(4))); if (ISLE_N % 60 === 0) isleLayers(); }
  if ((ISLE_SEC += dt) >= 1) { ISLE_SEC = 0; isleSecond(); }
  isleEach('step', dt, t);
  ISLE.stats.ms.step = performance.now() - t0;
  if (ISLE.perfEl && ISLE_N % 30 === 0) islePerfDraw();
}
// 每秒一次：保險（站在島上卻是地面模式、空島模式卻掉到雲海以下）、空島頁走過的格子
function isleSecond() {
  if (TITLE.on || INTRO.on || RIDE.on || GUI.kind === 'paper') return;
  const busy = ISLE_FL || ISLE_WANT;
  if (!busy && !ISLE.on && !ISLE.air && P.ground && P.surf && P.surf.isle) isleFlash('sky', 'safety');
  else if (!busy && ISLE.on && !ISLE.air && P.y < 90) isleFlash('ground', 'safety'); // 掉到雲海以下（移動模組還沒接住）：回地面模式，人照常落地（沒有摔傷）
  if (ISLE.on && S.sky) { // 筆記本空島頁：腳下的格子算走過
    const g = ISLE_MAPG, i = Math.floor((P.x - g.x0) / g.cell), j = Math.floor((P.z - g.z0) / g.cell);
    if (i >= 0 && j >= 0 && i < g.n && j < g.n) { const b = j * g.n + i; if (!(ISLE_MAPB[b >> 3] & (1 << (b & 7)))) { ISLE_MAPB[b >> 3] |= 1 << (b & 7); S.sky.map = nmEnc(ISLE_MAPB); } }
  }
}
// W.ready 之後第一格：讀檔時人已經在島上 → 直接空島模式（開場的黑幕／標題底下）；各模組 late()
function isleLate() {
  isleLayers();
  if (S.sky && S.sky.map) nmDec(S.sky.map, ISLE_MAPB);
  if (!TITLE.on && P && P.surf && P.surf.isle) isleSwap('sky', 'boot');
  isleEach('late');
}

/* ---------- 開機（regionBuild） ---------- */
function isleBoot() {
  isleLayers(false);
  if (typeof RAY !== 'undefined') RAY.layers.enable(4);
  RELAY.isle = isleClean;
  if (ISLE_ZSK && typeof ZSK === 'object' && !ZSK.sky) ZSK.sky = ISLE_ZSK;
  ISLE.shell.mesh = isleShellMesh();
  if (W.scene.onBeforeRender && !W.scene.onBeforeRender.isle) { const prev = W.scene.onBeforeRender; const f = function (r, sc, cam, tg) { prev.call(this, r, sc, cam, tg); if (cam === W.cam) isleDraw(cam); }; f.isle = 1; W.scene.onBeforeRender = f; }
  isleEach('build');
  isleBuildPads();
  // 讀檔落點修正：存的位置在雲海上空、底下沒有空島表面（舊版本或半空存檔）→ 改到最後站過的那座島的安全落點
  if (S.pos && isFinite(S.pos.y) && S.pos.y > 90 && isleG(S.pos.x, S.pos.z, S.pos.y + .5) == null) {
    const sf = isleSafe(S.sky && S.sky.at || 'P'); S.pos = { x: sf.x, z: sf.z, y: sf.y, yaw: S.pos.yaw || 0 }; if (S.sky) S.sky.fx |= 1;
  }
}
// 測試平台：還沒被 isleIsland 登記的島，用 ISLE_MAP 的中心、半軸、主面 y 建一塊平的橢圓板（第 4 層、合成 1 次繪製、bot＝面 − 2 m）
let ISLE_PADS = null, ISLE_PADON = null;
function isleBuildPads() {
  const parts = [];
  for (const id of ISLE_IDS) {
    if (ISLE.isles[id]) continue; const m = ISLE_MAP.isles[id]; if (!m) continue;
    const [cx, cz] = m.c, [ax, az] = m.a, y = m.y;
    const top = (x, z) => (ISLE_PADON === false) ? null : (((x - cx) / ax) ** 2 + ((z - cz) / az) ** 2 <= 1 ? y : null);
    ISLE.isles[id] = { id, pad: true, box: [cx - ax, cz - az, cx + ax, cz + az], kind: 'rock' };
    isleSurface(id, top, ISLE.isles[id].box, 'rock', (x, z, t) => t - ISLE_PAD.thick);
    const g = new THREE.CylinderGeometry(1, .82, ISLE_PAD.thick, 40, 1); g.translate(0, -ISLE_PAD.thick / 2, 0);
    parts.push([g, ISLE_PAD.col, new THREE.Matrix4().compose(new THREE.Vector3(cx, y, cz), new THREE.Quaternion(), new THREE.Vector3(ax, 1, az))]);
    const r = new THREE.TorusGeometry(1, .02, 4, 40); r.rotateX(Math.PI / 2);
    parts.push([r, ISLE_PAD.rim, new THREE.Matrix4().compose(new THREE.Vector3(cx, y + .02, cz), new THREE.Quaternion(), new THREE.Vector3(ax, 1, az))]);
  }
  if (!parts.length) return;
  ISLE_PADS = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 }));
  ISLE_PADS.name = 'islePads'; isleObj(ISLE_PADS, { layer: 'sky', shadow: true });
}

/* ---------- 多人（計畫書 2.15） ---------- */
const ISLE_NETC = { rate: new Map(), sec: new Map() };
function isleNetDef(k) { for (const m of ISLE_MODS) if (m.net && m.net[k]) return m.net[k]; return null; }
function isleCleanField(v, f) {
  if (f === 'b') return v === true;
  if (f === 'sp') return (typeof v === 'string' && typeof SP !== 'undefined' && SP[v]) ? v : undefined;
  if (!Array.isArray(f)) return undefined;
  const [ty, a, b, c] = f;
  if (ty === 'i' || ty === 'n') { v = +v; if (!isFinite(v)) return undefined; v = clamp(v, a, b); return ty === 'i' ? Math.round(v) : v; }
  if (ty === 's') return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, a) : undefined;
  if (ty === 'e') return a.includes(v) ? v : undefined;
  if (ty === 'v3') { if (!Array.isArray(v) || v.length !== 3) return undefined; const o = v.map(x => +x); return o.every(isFinite) ? o.map(x => clamp(x, a, b)) : undefined; }
  if (ty === 'pts') { if (!Array.isArray(v)) return undefined; return v.slice(0, 64).filter(p => Array.isArray(p) && p.length === 2 && p.every(x => isFinite(+x))).slice(0, a).map(p => [clamp(+p[0], b, c), clamp(+p[1], b, c)]); }
  return undefined;
}
// RELAY.isle：只留 t、k 與那個 k 的綱要欄位；k 不認得回 null（整則丟掉）
function isleClean(m) {
  try {
    if (!m || typeof m !== 'object' || (m.t !== 'isle' && m.t !== 'isleH') || typeof m.k !== 'string') return null;
    const d = isleNetDef(m.k); if (!d || !d.f) return null;
    const out = { t: m.t, k: m.k };
    for (const [key, f] of Object.entries(d.f)) { if (!(key in m)) continue; const v = isleCleanField(m[key], f); if (v !== undefined) out[key] = v; }
    return out;
  } catch (e) { isleErr(e, 'isleClean'); return null; }
}
function isleRate(id, k, sec) { const key = id + '|' + k, now = performance.now(), last = ISLE_NETC.rate.get(key) || 0; if (now - last < sec * 1000) return false; ISLE_NETC.rate.set(key, now); return true; }
// 房主收到（H65）：true＝核心處理掉了（isleH、限速丟掉、遠端冒充房主）
function isleHost(id, m, pl, remote) {
  try {
    const now = performance.now(), s = ISLE_NETC.sec.get(id) || { t: now, n: 0 };
    if (now - s.t > 1000) { s.t = now; s.n = 0; } s.n++; ISLE_NETC.sec.set(id, s); if (s.n > 20) return true; // 每位發送者每秒 ≤ 20 則
    const d = isleNetDef(m && m.k); if (!d) return true;
    if (m.t === 'isleH') { const c = isleClean(m); if (c && d.host) { try { d.host(id, c, pl); } catch (e) { isleErr(e, 'isleHost.' + m.k); } } return true; }
    if (d.from === 'host') return true; // 遠端送來「房主才能發」的小類：丟掉
    return false;
  } catch (e) { isleErr(e, 'isleHost'); return true; }
}
// 收到（H66）
function isleNet(m) {
  try {
    const c = isleClean(m); if (!c) return; const d = isleNetDef(c.k); if (!d || !d.recv) return;
    const from = typeof m.from === 'string' ? m.from : '';
    if (d.from === 'host' && from !== 'squishlab-' + String(NET.room || '').toLowerCase()) return;
    if (d.rate && !isleRate(from, c.k, d.rate)) return;
    d.recv(c, NET.players.get(from) || null, from);
  } catch (e) { isleErr(e, 'isleNet'); }
}
function isleSend(k, data, opt = {}) {
  try {
    if (!NET.on) return false; const m = Object.assign({}, data || {}, { t: opt.host ? 'isleH' : 'isle', k });
    if (NET.host) { if (opt.host) return false; const c = isleClean(m); if (!c) return false; c.from = NET.me; c.name = NET.name; bcast(c, null, !!opt.rt); return true; }
    if (NET.hc && NET.hc.open) { NET.hc.send(m); return true; } return false;
  } catch (e) { isleErr(e, 'isleSend'); return false; }
}

/* ---------- 史萊姆、輸入、目標、熱氣球的分派（計畫書 2.10～2.12） ---------- */
const isleSl = (k, d, ...a) => isleSafeCall(() => { const s = ISLE.mod.slimes && ISLE.mod.slimes.slime; return s && typeof s[k] === 'function' ? s[k](...a) : d; }, d, 'slime.' + k);
function isleSpawnSlimes() { return isleSl('spawn', undefined); }
function isleSlimeMove(s, dx, dz) { return isleSl('move', false, s, dx, dz); }
function isleSlimeVis(s, dist) { return isleSl('vis', false, s, dist); }
function isleSlimeSteer(s, dt, dist, cool) { return isleSl('steer', null, s, dt, dist, cool); }
function isleSlimeY(s) { const d = isleSl('y', null, s); return d == null ? G(s.x, s.z) : d; }
function isleHit(sl, pt) { return isleSl('hit', false, sl, pt); }
function isleLabel(s, key) { return isleSl('label', null, s, key); }
function isleHoldT(target) { return isleSl('holdT', 0, target); }
function isleFeat(sp, F, ud) { return isleSl('feat', false, sp, F, ud); }
function isleJelly(J, sp) { return isleSl('jelly', false, J, sp); }
function isleSlice(sp, q) { return isleSl('slice', undefined, sp, q); }
function isleDecoUse(k, d) { return isleSl('decoUse', true, k, d); }
const isleIn = (k, d, ...a) => isleSafeCall(() => { const s = ISLE.mod.bow && ISLE.mod.bow.input; return s && typeof s[k] === 'function' ? s[k](...a) : d; }, d, 'input.' + k);
function isleKey(k, e) { return isleIn('key', false, k, e); }
function isleDown(btn, e) { return isleIn('down', false, btn, e); }
function isleUp(e) { return isleIn('up', undefined, e); }
function isleBtnAct(e) { return isleIn('btn', false, e); }
function isleActKn(kn) { const r = isleIn('kn', kn, kn); return r === undefined ? kn : r; }
function isleBusy() { return isleSafeCall(() => { for (const m of ISLE_MODS) if (typeof m.busy === 'function' && m.busy()) return true; return !!ISLE_FL; }, false, 'isleBusy'); }
function isleObjective(early) { return isleSafeCall(() => { for (const m of ISLE_MODS) if (typeof m.objective === 'function') { const o = m.objective(early); if (o) return o; } return null; }, null, 'isleObjective'); }
function isleRoute(o, tx, tz) { return isleSafeCall(() => { for (const m of ISLE_MODS) if (typeof m.route === 'function') { const r = m.route(o, tx, tz); if (r) return r; } return null; }, null, 'isleRoute'); }
function isleTopics(add, who) { isleEach('topics', add, who); }
const isleRd = (k, d, ...a) => isleSafeCall(() => { const r = ISLE.mod.ride && ISLE.mod.ride.ride; return r && typeof r[k] === 'function' ? r[k](...a) : d; }, d, 'ride.' + k);
function isleRideStep(dt) { return isleRd('step', undefined, dt); }
function isleRideAbort() { return isleRd('abort', undefined); }
function isleIntroKind() { return isleRd('introKind', null); }
function isleIntroRoute(ctx) { return isleRd('introRoute', null, ctx); }
// 在空島上「回到中央平地」：熱氣球模組還沒做好之前，用雲殼送回熱氣球站南側
function isleHome() { const r = ISLE.mod.ride && ISLE.mod.ride.ride; if (r && typeof r.home === 'function') return isleRd('home', undefined); isleFlash('ground', 'tp', () => isleTpTo(16.0, 21.5, null)); }
function isleTpTo(x, z, y, yaw) {
  let gy = y == null ? G(x, z) : G(x, z, y + .3);
  if (y != null && !(WALK_ON && WALK_ON.isle)) { const top = G(x, z, Infinity); if (WALK_ON && WALK_ON.isle) gy = top; } // 落點的高度對不上表面（例如測試平台只有一層）：落在那一點最上面的空島表面
  P.x = x; P.z = z; P.vx = P.vz = P.vy = 0; P.y = gy; P.camY = P.y; P.ground = true; if (yaw != null) P.yaw = yaw;
  ISLE.safe = null; ISLE_GT = 0; if (typeof cullChunks === 'function') cullChunks(P);
}

/* ---------- 介面資料與指令（計畫書 2.16） ---------- */
function isleUi(k) {
  return isleSafeCall(() => {
    const [mod, key] = String(k || '').split(':');
    if (mod === 'core' && key === 'map') return {
      bits: S.sky ? S.sky.map : '', isles: ISLE_IDS.map(id => { const m = ISLE_MAP.isles[id]; return { id, name: m.name, c: m.c, a: m.a, open: m.open, seen: !!(S.sky && S.sky.seen & (1 << ISLE_IDS.indexOf(id))) }; }),
      bridges: Object.entries(ISLE_MAP.bridges).map(([id, b]) => ({ id, pts: b.pts.map(p => [p[0], p[1]]), done: isleStOpen() >= b.open })),
      me: P ? { x: +P.x.toFixed(1), z: +P.z.toFixed(1), yaw: +P.yaw.toFixed(2), on: ISLE.on } : null,
    };
    if (mod === 'core' && key === 'equip') return Object.keys(ISLE_OWN).filter(o => S.own[o] || (S.sky && S.sky.st >= 1)).map(o => ({ k: o, has: !!S.own[o], owe: o === 'umb' && !!(S.sky && S.sky.shop && S.sky.shop.owe > 0), where: ISLE_OWN[o].cloud ? '雲港的雲朵商店' : '大城市' }));
    const m = ISLE.mod[mod]; return m && m.ui && typeof m.ui[key] === 'function' ? m.ui[key]() : null;
  }, null, 'isleUi');
}
function isleCmd(k) {
  return isleSafeCall(() => { const s = String(k || ''), i = s.indexOf(':'), j = s.indexOf(':', i + 1); const mod = s.slice(0, i), key = j < 0 ? s.slice(i + 1) : s.slice(i + 1, j), arg = j < 0 ? '' : s.slice(j + 1); const m = ISLE.mod[mod]; if (m && m.cmd && typeof m.cmd[key] === 'function') m.cmd[key](arg); }, undefined, 'isleCmd');
}

/* ---------- 開發者工具（計畫書 2.17） ---------- */
function isleDev(cmd, ...a) {
  if (!isDev()) { toast('只有開發測試帳號可以使用'); return; }
  return isleSafeCall(() => isleDevRun(cmd, ...a), undefined, 'isleDev');
}
function isleDevRun(cmd, ...a) {
  switch (cmd) {
    case 'tp': {
      const id = String(a[0] || 'P');
      if (id === 'G') return isleFlash('ground', 'tp', () => isleTpTo(16.0, 21.5, null, Math.PI));
      if (!ISLE_IDS.includes(id) && id !== 'n') return toast('沒有這座島：' + id);
      const sf = a.length >= 4 ? { x: +a[1], z: +a[2], y: +a[3] } : isleSafe(id);
      return isleFlash('sky', 'tp', () => { isleTpTo(sf.x, sf.z, sf.y); ISLE.cur = isleIdOf(id); });
    }
    case 'st': {
      const n = clamp(Math.round(+a[0] || 0), 0, 8), q = ISLE.mod.quest;
      if (q && q.dev && q.dev.st) q.dev.st(n);
      else { S.sky.st = n; const c = isleCtx(S); for (const m of ISLE_MODS) if (m.save && typeof m.save.fix === 'function') { try { m.save.fix(S.sky, c); } catch (e) { isleErr(e, m.name + '.save.fix'); } } } // 沒有任務模組：只改 st、跑各模組的跨欄位修正（不重跑 isleSan：沒有 okP 會把展台清空）
      isleRefresh(); save(); return n;
    }
    case 'time': { const want = { day: 120, dusk: 330, night: 420, dawn: 570 }[a[0]]; if (want == null) return; W.dnOff = (W.dnOff || 0) + (((want - DN.t) % DAY_LEN) + DAY_LEN) % DAY_LEN; return a[0]; }
    case 'perf': return islePerf(!ISLE.perfEl);
    case 'reset': { S.sky = isleFresh(); ISLE_MAPB.fill(0); isleRefresh(); if (ISLE.on) isleFlash('ground', 'tp', () => isleTpTo(16.0, 21.5, null)); save(); return true; }
    case 'own': { const k = a[0]; if (!ISLE_OWN[k]) return toast('沒有這件裝備：' + k); S.own[k] = true; save(); ui('inv'); return true; }
    case 'gel': { const sp = a[0], n = clamp(Math.round(+a[1] || 1), 1, 99); if (!SP[sp]) return toast('沒有這種凝膠：' + sp); S.gel[sp] = (S.gel[sp] || 0) + n; save(); ui('inv'); return S.gel[sp]; }
    case 'pad': { ISLE_PADON = a[0] === 'off' ? false : a[0] === 'on' ? true : null; if (ISLE_PADS) ISLE_PADS.visible = ISLE_PADON !== false; return ISLE_PADON; }
    default: for (const m of ISLE_MODS) if (m.dev && typeof m.dev[cmd] === 'function') return m.dev[cmd](...a);
      toast('沒有這個空島指令：' + cmd);
  }
}
function islePerf(on) {
  if (!on) { if (ISLE.perfEl) ISLE.perfEl.remove(); ISLE.perfEl = null; return false; }
  const el = document.createElement('div'); el.id = 'islePerf'; ($('#hud') || document.body).appendChild(el); ISLE.perfEl = el; islePerfDraw(); return true;
}
let ISLE_FPS = { n: 0, t: 0, v: 0 };
function islePerfDraw() {
  const now = performance.now(); ISLE_FPS.n += 30; if (now - ISLE_FPS.t > 500) { ISLE_FPS.v = ISLE_FPS.n / ((now - ISLE_FPS.t) / 1000); ISLE_FPS.n = 0; ISLE_FPS.t = now; }
  const i = W.r.info, s = ISLE.stats.ms; if (!ISLE.perfEl) return;
  ISLE.perfEl.textContent = `繪製 ${i.render.calls}｜三角形 ${i.render.triangles}｜點 ${i.render.points}｜程式 ${i.programs ? i.programs.length : '-'}｜FPS ${ISLE_FPS.v.toFixed(0)}｜解析度 ${DRS.k.toFixed(2)}｜畫質 ${QL.lvl}｜空島 ${(s.step + s.env).toFixed(2)} ms｜L2 ${Object.entries(ISLE.lod).filter(([, v]) => v === 2).map(([k]) => k).join('') || '-'}`;
}
// 主控台用（無頭測試）：不檢查 isDev
Object.assign(ISLE.dev, {
  stats() { const i = W.r.info; return { calls: i.render.calls, tris: i.render.triangles, points: i.render.points, programs: i.programs ? i.programs.length : 0, drsK: DRS.k, qlLvl: QL.lvl, on: ISLE.on, mask: W.cam.layers.mask, lod: Object.assign({}, ISLE.lod), near: ISLE.near, cur: ISLE.cur, at: ISLE.at, ms: Object.assign({}, ISLE.stats.ms), jobs: { n: ISLE_JOBS.length, left: ISLE_JOBS.map(j => j.name) }, slimesVis: W.slimes.filter(s => s.sky && s.m.visible).length, shell: { o: ISLE.shell.o, white: ISLE.shell.white }, swapN: ISLE.swapN, swaps: ISLE.stats.swaps.slice(), errs: [...ISLE_ERRS] }; },
  log(on) { if (on) { ISLE.log = []; ISLE.logN = ISLE.swapN; return true; } const l = ISLE.log || []; ISLE.log = null; return l; },
  sweep(id) { // 那座島的可走面上每 1 m 一點、往 8 個方向試 tryMove 0.3 m：回傳被擋的點（不含走出邊緣的方向）
    const I = ISLE.isles[id]; if (!I) return null; const [x0, z0, x1, z1] = I.box, out = [], sv = { x: P.x, z: P.z, y: P.y, ground: P.ground, vy: P.vy };
    for (let x = x0 + .5; x <= x1; x += 1) for (let z = z0 + .5; z <= z1; z += 1) {
      const y = isleG(x, z, 300); if (y == null || isleAt(x, z, y) !== isleIdOf(id) && isleAt(x, z, y) !== id) continue;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, dx = Math.cos(a) * .3, dz = Math.sin(a) * .3, y2 = isleG(x + dx * 2, z + dz * 2, y + .5); if (y2 == null) continue; P.x = x; P.z = z; P.y = y; P.ground = true; if (!tryMove(dx, dz)) out.push([+x.toFixed(1), +z.toFixed(1), k]); }
    }
    Object.assign(P, sv); return out;
  },
  isolate(id) { const w = ISLE.mod.world; return w && w.api && w.api.isolate ? w.api.isolate(id) : null; },
  shot(name) { for (const m of ISLE_MODS) if (m.dev && m.dev.shots && m.dev.shots[name]) { const s = m.dev.shots[name]; isleTpTo(s[0], s[1], s[2], s[3]); if (s[4] != null) P.pitch = s[4]; return true; } return false; },
  wait(pred, ms = 10000) { const t0 = performance.now(); return new Promise(res => { const f = () => { let ok = false; try { ok = !!pred(); } catch (_) { } if (ok || performance.now() - t0 > ms) res(ok); else setTimeout(f, 50); }; f(); }); },
});

/* ---------- 掛進世界 ---------- */
(() => {
  regionBuild(() => isleBoot());
  regionStep((dt, t) => { try { isleStep(dt, t); } catch (e) { isleErr(e, 'isleStep'); } });
})();

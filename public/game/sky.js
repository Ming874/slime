'use strict';
/* ============================================================
   第 5 堂：空島、射箭與風暴王、夢想博物館（雪原之後的終局區域）
   月光谷上空五座浮空小島：雲港 120 m、雲朵牧場 140 m、風鈴島 160 m、彩虹瀑布島 150 m、月光之巔 210 m。
   做法照山洞（caves.js 檔頭）：
   - 島是另外做好、掛在空中的模型；島的地面用 regionWalk 登記成「走得上去的表面」（島自己的高度函式），
     碰撞與走路只看目前這座島（skyMove）
   - 上了空島（玩家高於雲海）：相機只畫圖層 4（mask 16）＝空島、雲海、俯瞰平面、天空、太陽；地面的地形、植被、雲整個不畫。
     空島的細節物件同時在圖層 0（準心的射線只看圖層 0）與 4，但只有在空中時才 visible；從地面抬頭看到的是圖層 0 的剪影（五座合併一個網格、不受霧影響）
   - 不加點光源：自發光與頂點色
   - 熱氣球上下沿用計程車的搭乘系統（RIDE 的 fly 階段：rideFly 依路徑擺相機、rideLand 放回地面）；掉到雲海被大雲接住也是一段 fly
   game.js 只放掛勾（存檔欄位、G／tryMove／playerStep／cameraStep／envStep 的一兩行、輸入、目標欄）；其餘都在這個檔案。
   這個檔案在 game.js 之前載入：最上層只放資料與函式，用到 game.js 的全域（S、P、W、H、K…）都在被呼叫時才讀。
   給 game.js 呼叫的函式掛在 window 上（skySan、skyMove、skyPhys、skyEnvHook…），名字都以 sky／bow／storm 開頭，避開 game.js 的 SKY（城市天際線）、skyH、skyEnv
   ============================================================ */
(() => {
  // 載入時（game.js 還沒載入）就會用到的小工具：自己定義一份
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // ---------- 資料 ----------
  const SEA_Y = 100, SKY_Y = 96; // 雲海的高度；玩家（腳）高於 SKY_Y 就算在空中（換成空島的圖層與天色）
  // 五座島（世界座標、島頂中心高度、半徑）。島與島的距離讓雲橋的坡度都不超過 0.9（走得上去）
  const ISLES = [
    { id: 'port', n: '雲港', x: 25, z: 20, y: 120, r: 15, depth: 20, grass: '#cde7b4', grass2: '#b6dc98', rock: '#b9b2c4', seed: 3 },
    { id: 'pasture', n: '雲朵牧場', x: -34, z: 38, y: 140, r: 18, depth: 22, grass: '#d9f0c4', grass2: '#c3e8a6', rock: '#c4bccd', seed: 7 },
    { id: 'chime', n: '風鈴島', x: 75, z: -40, y: 160, r: 14, depth: 26, grass: '#f1e8c6', grass2: '#e2d6a3', rock: '#b6a890', seed: 11 },
    { id: 'falls', n: '彩虹瀑布島', x: -52, z: -14, y: 150, r: 15, depth: 24, grass: '#c8ead6', grass2: '#aedfc2', rock: '#a9b8c4', seed: 13 },
    { id: 'peak', n: '月光之巔', x: 0, z: -118, y: 210, r: 20, depth: 34, grass: '#dfe1f4', grass2: '#c9cdec', rock: '#9aa0c0', seed: 17 },
  ];
  const ISLE = Object.fromEntries(ISLES.map(o => [o.id, o]));
  // 雲橋：k＝存檔的 bridge[k]（雲橋①②③）；沒有 k 的（雲港→雲朵牧場）一開始就通
  const BRIDGES = [{ a: 'port', b: 'pasture' }, { a: 'port', b: 'chime', k: 0 }, { a: 'pasture', b: 'falls', k: 1 }, { a: 'port', b: 'peak', k: 2 }];
  // 上升氣流：走進去被慢慢托高到 top（一般最高 15 m；雲港北緣的「天柱」托到 250 m，從那裡打開雲朵傘滑翔到月光之巔）
  const DRAFTS = [
    { x: 20, z: 31, r: 2.6, y0: 119, top: 134, isle: 'port' },
    { x: 25, z: 9, r: 3, y0: 119, top: 245, isle: 'port', tall: 1 },
    { x: -2, z: 50, r: 3.4, y0: 104, top: 146, isle: null }, // 雲港與雲朵牧場之間、雲橋旁邊的空中風柱（滑翔練習；不擋在雲橋上）
    { x: -38, z: 32, r: 2.6, y0: 139, top: 154, isle: 'pasture' }, { x: -26, z: 46, r: 2.6, y0: 139, top: 154, isle: 'pasture' },
    { x: 70, z: -36, r: 2.4, y0: 159, top: 174, isle: 'chime' }, { x: -55, z: -9, r: 2.4, y0: 149, top: 164, isle: 'falls' },
  ];
  const STN = { x: 33, z: 40 }; // 熱氣球站（工坊東南、中央平地的空地；附近 9 m 內沒有碰撞物）
  const SK = { built: false, on: false, flash: 0, f0: null, inSky: false, umb: false, umbT: 0, catchT: 0, g: null, isles: {}, cols: [], drafts: [], lyN: 0, rideBal: null, cloudRide: null, rideFrom: null, dock: null };
  window.SK_DATA = { ISLES, ISLE, BRIDGES, DRAFTS, SK, STN, SEA_Y, SKY_Y };

  // ---------- 存檔 ----------
  const skyFresh = () => ({ arr: 0, bridge: [0, 0, 0], museum: 0, boss: { done: 0, best: 0, phase: 0, hard: 0, perfect: 0, hdone: 0, tries: 0 }, range: { d: 0, n: 0 }, cloud: { d: 0, n: 0 }, give: {}, title: '', trail: 0, mail: [], wish: { d: 0 }, cer: 0 });
  window.skyFresh = skyFresh;
  // 讀檔時把每個欄位夾在合法範圍、丟掉未知欄位（照 moonSan 的做法）；舊存檔沒有 S.sky 時補預設
  window.skySan = o => {
    o = o && typeof o === 'object' ? o : {}; const f = skyFresh(), n = (v, a, b, d = 0) => { v = Math.floor(+v); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; }, b01 = v => v ? 1 : 0;
    const bo = o.boss && typeof o.boss === 'object' ? o.boss : {}, br = Array.isArray(o.bridge) ? o.bridge : [];
    const day = v => (v && typeof v === 'object' ? { d: n(v.d, 0, 1e7), n: n(v.n, 0, 99) } : { d: 0, n: 0 });
    const give = {}; if (o.give && typeof o.give === 'object') for (const k of ['b0c', 'b1c', 'b1w', 'hall_c', 'hall_w', 'hall_r', 'dome_m']) if (o.give[k] != null) give[k] = n(o.give[k], 0, 99);
    return Object.assign(f, {
      arr: b01(o.arr), bridge: [0, 1, 2].map(i => b01(br[i])), museum: n(o.museum, 0, 4),
      boss: { done: b01(bo.done), best: n(bo.best, 0, 36000), phase: n(bo.phase, 0, 2), hard: n(bo.hard, 0, 999), perfect: b01(bo.perfect), hdone: b01(bo.hdone), tries: n(bo.tries, 0, 99999) },
      range: day(o.range), cloud: day(o.cloud), give, title: o.title === '雲海弓手' ? o.title : '', trail: b01(o.trail),
      mail: (Array.isArray(o.mail) ? o.mail : []).filter(x => typeof x === 'string' && /^[a-z]{2,10}$/.test(x)).slice(0, 20), wish: { d: n(o.wish && o.wish.d, 0, 1e7) }, cer: b01(o.cer),
    });
  };
  // 解鎖：完成雪原（有保暖衣、進過雪原）
  const skyOpen = () => !!(S && S.own && S.own.coat && S.zones.includes('snow'));
  window.skyOpen = skyOpen;

  // ---------- 島的形狀：外緣半徑（不是正圓）、頂面高度、底面 ----------
  function isleR(o, a) { return o.r * (1 + .11 * Math.sin(a * 3 + o.seed) + .07 * Math.sin(a * 5 + o.seed * 1.7) + .04 * Math.sin(a * 9 + o.seed * .3)); }
  // 頂面高度（世界公尺）；ρ＝離中心的比例（1＝邊緣）。中間平緩、邊緣微微下垂；peak（月光之巔）中央隆起一點
  function isleTop(o, x, z, rho) {
    const bump = .55 * Math.sin(x * .23 + o.seed) * Math.cos(z * .19 - o.seed) + .35 * Math.sin((x + z) * .11 + o.seed * 2);
    const hill = o.id === 'peak' ? 1.6 * (1 - sm(0, .55, rho)) : 0;
    return o.y + bump * (1 - sm(.6, 1, rho)) - 1.1 * sm(.72, 1, rho) + hill;
  }
  function isleAt(x, z) { // 這一點在哪座島上（頂面範圍內），回傳 [島, ρ]
    for (const o of ISLES) { const dx = x - o.x, dz = z - o.z, d2 = dx * dx + dz * dz; if (d2 > (o.r * 1.25) ** 2) continue; const a = Math.atan2(dz, dx), R = isleR(o, a), d = Math.sqrt(d2); if (d < R) return [o, d / R]; }
    return null;
  }
  window.skyIsleAt = isleAt;
  // 走得上去的表面：五座島的頂面＋修好的雲橋（在檔案載入時就登記，讀檔時 initPlayer 照存檔的腳高度放回島上）
  ISLES.forEach(o => regionWalk((x, z) => { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), R = isleR(o, Math.atan2(dz, dx)); return d < R ? isleTop(o, x, z, d / R) : null; },
    [o.x - o.r * 1.25, o.z - o.r * 1.25, o.x + o.r * 1.25, o.z + o.r * 1.25], 'grass', (x, z, top) => top - 2 - o.depth * (1 - Math.hypot(x - o.x, z - o.z) / (o.r * 1.25))));
  // 雲橋的兩端（島邊上，面向對方的那一點，往內 1.2 m）
  function bridgeEnds(b) {
    const A = ISLE[b.a], B = ISLE[b.b], a1 = Math.atan2(B.z - A.z, B.x - A.x), a2 = a1 + Math.PI, ra = isleR(A, a1) - .15, rb = isleR(B, a2) - .15; // 橋頭就在島的邊上：島的頂面在邊緣往內慢慢升高，從橋走上島不會碰到一個跨不上去的坎
    const ax = A.x + Math.cos(a1) * ra, az = A.z + Math.sin(a1) * ra, bx = B.x + Math.cos(a2) * rb, bz = B.z + Math.sin(a2) * rb;
    return { ax, az, bx, bz, ay: isleTop(A, ax, az, ra / isleR(A, a1)), by: isleTop(B, bx, bz, rb / isleR(B, a2)), L: Math.hypot(bx - ax, bz - az) };
  }
  const bridgeOpen = b => b.k == null || !!(S && S.sky && S.sky.bridge[b.k]);
  BRIDGES.forEach(b => { const e = bridgeEnds(b); b.e = e; regionWalkStrip(e.ax, e.az, e.bx, e.bz, 1.6, (t, s) => bridgeOpen(b) ? e.ay + (e.by - e.ay) * t + .15 * Math.sin(t * Math.PI) * (1 - Math.abs(s) / 1.6) : null, 'cloud', () => (e.ay + e.by) / 2 - 4); });

  // ---------- 在空中？ ----------
  const skyOn = () => !!(P && W.ready && !TITLE.on && !inCity() && !CV.c && P.y > SKY_Y);
  window.skyOn = skyOn;

  // ---------- 移動：在空中（島上、橋上、滑翔、上升氣流）時接手 tryMove ----------
  // 地面的碰撞（樹、石頭）與坡度檢查只對地面有意義：人在 100 公尺高空時不能被底下的樹擋住。回傳 undefined＝交還給地面規則
  window.skyMove = (dx, dz) => {
    if (!P || CV.c || inCity()) return undefined;
    const gH = H(P.x, P.z), air = P.y > Math.max(gH, -.9 * K) + 4; if (!air && P.y < SKY_Y) return undefined;
    let nx = P.x + dx, nz = P.z + dz; const h0 = G(P.x, P.z, P.y), ov0 = WALK_OV, h1 = G(nx, nz, P.y), d = Math.hypot(dx, dz) || 1e-6;
    if (WALK_OV > ov0 + 1e-4) return false; // 撞到島的側面（跨不上去又插進身體）
    if (P.ground && P.y > SKY_Y && h1 - h0 > 1.1 * d + .02 && h1 > P.y + .05) return false; // 島上的陡坡
    if (!regionOK(nx, nz) && regionOK(P.x, P.z) && P.y < 90) return false; // 滑翔降到低處時：還沒解鎖的區域照舊進不去
    for (const c of SK.cols) { if (P.y < c.y0 || P.y > c.y1) continue; const ddx = nx - c.x, ddz = nz - c.z, l = Math.hypot(ddx, ddz), R = c.r + P.r; if (l < R) { if (l < 1e-4) return false; nx = c.x + ddx / l * R; nz = c.z + ddz / l * R; } }
    if (Math.max(Math.abs(nx), Math.abs(nz)) > 176 * K) return false;
    P.x = nx; P.z = nz; P.climb = 0; return true;
  };

  // ---------- 物理：上升氣流、雲朵傘、掉到雲海被接住 ----------
  function draftAt(x, z, y) { const tch = TOUCH ? 1.25 : 1; for (const d of DRAFTS) { if (y < d.y0 - 2 || y > d.top + 1) continue; if (Math.hypot(x - d.x, z - d.z) < d.r * tch) return d; } return null; }
  window.skyDraftAt = draftAt;
  // playerStep 在重力之前呼叫：設定 P.gm（重力倍數）與 P.vmin（最低下降速度），也可以直接改 P.vy
  window.skyPhys = dt => {
    P.gm = 1; P.vmin = -Infinity; if (!SK.built || CV.c || inCity()) { SK.umb = false; return; }
    const d = draftAt(P.x, P.z, P.y), hold = !GUI.kind && (KEYS.has('Space') || IN.jumpHold);
    if (d) { // 上升氣流：往上托，越接近頂端越慢；在頂端附近飄著
      const k = 1 - sm(d.top - 4, d.top, P.y), up = (d.tall ? 9 : 7) * k; if (P.vy < up) P.vy = Math.min(up, P.vy + 30 * dt); P.gm = k > .02 ? .15 : .6; if (P.y > d.top - .5 && P.vy > 0) P.vy *= .8;
      P.ground = false; SK.draftT = (SK.draftT || 0) + dt;
    } else SK.draftT = 0;
    // 雲朵傘：在空中、往下掉、按住跳躍就打開；放開就收起
    const can = S.own.umb && !P.ground && P.vy < .5 && !(P.bow) && P.y > H(P.x, P.z) + 2.2;
    const was = SK.umb; SK.umb = !!(can && hold); if (SK.umb !== was) { SK.umbT = performance.now(); try { sfx.gust && sfx.gust(); } catch (e) { } }
    if (SK.umb) { P.gm = .22; P.vmin = -2.3; if (P.y < SEA_Y - 2) SK.inSky = false; } // 打著傘穿過雲海＝選擇滑回地面
    // 在空中、沒有打開傘、掉到雲海裡：被一朵大雲接住，慢慢飄回最近的島邊（約 4 秒，不損失任何東西）
    if (SK.inSky && !SK.umb && P.vy < 0 && P.y < SEA_Y - 2 && !RIDE.on) skyCatch();
    // 從空中用雲朵傘一路滑回地面：腳碰到地形就回到地面模式
    if (P.ground && P.y < SKY_Y) SK.inSky = false; else if (P.ground && P.y > SKY_Y) SK.inSky = true;
  };
  // 拿著弓、打開傘時的移動速度倍數（滑翔時水平速度比走路快）
  window.skySpeed = () => (SK.umb ? 2 : 1) * (P && P.bow ? .85 : 1);

  // ---------- 掉下去：被大雲接住、飄回最近的島邊（RIDE 的 fly 階段） ----------
  function nearestEdge(x, z) {
    let best = null; for (const o of ISLES) { if (o.id === 'peak' && !(S.sky.bridge[2] || S.sky.museum)) { /* 月光之巔照樣可以接回去 */ } const a = Math.atan2(z - o.z, x - o.x), R = isleR(o, a) - 2.2, ex = o.x + Math.cos(a) * R, ez = o.z + Math.sin(a) * R, d = Math.hypot(ex - x, ez - z); if (!best || d < best.d) best = { o, x: ex, z: ez, d, a }; }
    best.y = isleTop(best.o, best.x, best.z, (isleR(best.o, best.a) - 2.2) / isleR(best.o, best.a)); return best;
  }
  function skyCatch(o = {}) {
    if (RIDE.on || !P) return; const e = o.to || nearestEdge(P.x, P.z), cam = W.cam, E = new THREE.Vector3(e.x, e.y + 1.62, e.z);
    const yaw1 = Math.atan2(-(e.o.x - e.x), -(e.o.z - e.z)), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.05, yaw1, 0, 'YXZ'));
    const S0 = cam.position.clone(), n = 60, xs = [], ys = [], zs = [], T = o.T || 4200; // 先往下沉一點（被雲接住），再弧形飄回島邊
    for (let i = 0; i < n; i++) { const u = i / (n - 1), sink = Math.sin(Math.min(1, u * 3) * Math.PI) * 1.2 * (1 - u); xs.push(S0.x + (E.x - S0.x) * sm(.1, 1, u)); zs.push(S0.z + (E.z - S0.z) * sm(.1, 1, u)); ys.push(S0.y + (E.y + 1.5 - S0.y) * sm(0, .85, u) - sink - 1.5 * sm(.85, 1, u)); }
    const F = flyPlan(xs, ys, zs, T, E, q1); F.wc = 0;
    rideFill('cloud', F, { x: e.x, z: e.z, yaw: yaw1, y: +e.y.toFixed(2) });
    SK.cloudRide = 1; try { sfx.gust && sfx.gust(); } catch (er) { } toast(o.msg || '一朵大雲接住了你，慢慢飄回島邊。');
  }
  window.skyCatch = skyCatch;
  // RIDE 的 fly 路徑（glidePlan 的格式）：xs/ys/zs 每點、cl 累積長度、T 毫秒、E 終點的眼睛位置、q1 終點朝向
  function flyPlan(xs, ys, zs, T, E, q1) {
    const n = xs.length, cl = new Float32Array(n); for (let i = 1; i < n; i++) cl[i] = cl[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1], zs[i] - zs[i - 1]);
    const e1 = new THREE.Euler().setFromQuaternion(q1, 'YXZ');
    return { xs, ys, zs, cl, L: Math.max(cl[n - 1], .01), T, n, E: E.clone(), q0: W.cam.quaternion.clone(), q1: q1.clone(), yaw1: e1.y, pitch1: e1.x, yw: e1.y, pc: -.16, wc: 0 };
  }
  function rideFill(dir, F, safe) {
    const R = RIDE; Object.assign(R, { on: true, dir, ph: 'fly', t: 0, t0: performance.now(), ei: 0, cab: null, legs: null, li: 0, rate: 1, held: false, k: 0, u: -99, f0: null, frozen: !!S.frozen, tq: [], said: {}, shut: false, inside: false, ffT: 0, wt: 0, pend: null, safe, log: null, fly: F, evs: [] });
    if (P) P.bow = false; rideBegin(); save();
  }

  // ---------- 熱氣球：雲港 ⇄ 熱氣球站（第一次上去約 20 秒，之後按一下就跳過；下去 10 秒；免費） ----------
  function dockSpot() { const o = ISLE.port, a = Math.atan2(STN.z - o.z, STN.x - o.x), R = isleR(o, a) - 2.5, x = o.x + Math.cos(a) * R, z = o.z + Math.sin(a) * R; return { x, z, y: isleTop(o, x, z, R / isleR(o, a)), a }; }
  function balloonUp() {
    if (RIDE.on || !P) return; if (!skyOpen()) return toast('熱氣球站還沒開放：完成雪原（穿上保暖衣、進過雪原）之後才能上去。');
    const first = !S.sky.arr, D = dockSpot(), bx = STN.x, bz = STN.z, by = H(bx, bz) + .55, E = new THREE.Vector3(D.x, D.y + 1.62, D.z);
    // 路徑：先在站上慢慢升起 → 一邊爬升一邊往雲港漂（8 秒左右穿過雲海）→ 抵達時從島外水平靠岸
    const n = 170, xs = [], ys = [], zs = [], ox = D.x + Math.cos(D.a) * 7, oz = D.z + Math.sin(D.a) * 7, C0 = W.cam.position;
    // 先從站的位置跨進吊籃（前 4%），再升起
    for (let i = 0; i < n; i++) { const u = i / (n - 1), w = sm(0, .04, u), h = sm(.04, .62, u); const px = bx + (ox - bx) * sm(.15, .8, u), pz = bz + (oz - bz) * sm(.15, .8, u);
      const fx = px + (E.x - px) * sm(.8, 1, u), fz = pz + (E.z - pz) * sm(.8, 1, u), fy = by + 1.62 + (E.y + 2 - by - 1.62) * h - 2 * sm(.8, 1, u);
      xs.push(C0.x + (fx - C0.x) * w); zs.push(C0.z + (fz - C0.z) * w); ys.push(C0.y + (fy - C0.y) * w); }
    const yaw1 = Math.atan2(-(ISLE.port.x - D.x), -(ISLE.port.z - D.z)), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.04, yaw1, 0, 'YXZ'));
    const F = flyPlan(xs, ys, zs, 20000, E, q1); F.first = first; F.yaw0 = P.yaw; F.up = 1;
    rideFill('balloon', F, { x: STN.x - 2.6, z: STN.z, yaw: P.yaw });
    try { shopSnd.inflate && shopSnd.inflate(); } catch (e) { }
    toast(first ? '熱氣球慢慢升起……往下看，整座月光谷都在腳下。' : '熱氣球升起。（按一下就直接到雲港）');
  }
  function balloonDown() {
    if (RIDE.on || !P) return; const D = dockSpot(), bx = STN.x, bz = STN.z, by = H(bx, bz) + .55, E = new THREE.Vector3(STN.x - 2.6, H(STN.x - 2.6, STN.z) + 1.62, STN.z);
    const n = 120, xs = [], ys = [], zs = [], ox = D.x + Math.cos(D.a) * 7, oz = D.z + Math.sin(D.a) * 7, S0 = new THREE.Vector3(D.x, D.y + 1.62, D.z);
    for (let i = 0; i < n; i++) { const u = i / (n - 1); const px = S0.x + (ox - S0.x) * sm(0, .15, u), pz = S0.z + (oz - S0.z) * sm(0, .15, u); xs.push(px + (bx - px) * sm(.15, .85, u)); zs.push(pz + (bz - pz) * sm(.15, .85, u)); ys.push(S0.y + 1 * sm(0, .12, u) + (by + 1.62 - S0.y - 1) * sm(.12, 1, u)); }
    const yaw1 = Math.atan2(-(0 - E.x), -(10 - E.z)), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.05, yaw1, 0, 'YXZ'));
    const F = flyPlan(xs, ys, zs, 10000, E, q1); F.down = 1; F.yaw0 = P.yaw;
    rideFill('balloon', F, { x: E.x, z: E.z, yaw: yaw1 }); toast('熱氣球慢慢降回月光谷。');
  }
  window.skyBalloonUp = balloonUp; window.skyBalloonDown = balloonDown;
  // 搭乘中每格（rideStep 之前）：熱氣球的鏡頭朝向（先俯瞰山谷、慢慢轉一圈看四個地標，最後看向雲港）、跳過
  function rideAim(dt) {
    const R = RIDE; if (!R.on || R.ph !== 'fly' || !R.fly) return; const F = R.fly, tau = clamp(R.t / F.T, 0, 1);
    if (R.dir === 'balloon') {
      if (F.up && !F.first && !F.skip && (R.hk.size || IN.hold || (IN.look && IN.look.moved < 12))) { F.skip = 1; R.t = Math.max(R.t, F.T * .93); }
      let yaw, pitch; const pan = sm(.05, .8, tau);
      if (F.up) { yaw = F.yaw0 + pan * Math.PI * 1.6; pitch = -.06 - .22 * Math.sin(Math.min(1, tau / .8) * Math.PI); } // 微微往下看：越過吊籃的邊緣看到整座山谷，不是看籃子的地板
      else { yaw = F.yaw0 - pan * Math.PI * .8; pitch = -.1 - .18 * Math.sin(tau * Math.PI); }
      const e1 = new THREE.Euler().setFromQuaternion(F.q1, 'YXZ'), k = sm(.8, 1, tau); yaw = yaw + Math.atan2(Math.sin(e1.y - yaw), Math.cos(e1.y - yaw)) * k; pitch += (e1.x - pitch) * k;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')); F.q0.copy(q); F.q1T = F.q1T || F.q1.clone(); F.q1.copy(q);
      if (tau >= .999) F.q1.copy(F.q1T);
    }
  }
  // rideFly 之後（game.js 的掛勾）：熱氣球、接住你的大雲跟著鏡頭
  window.skyRideFollow = () => {
    const R = RIDE, cam = W.cam.position;
    if (SK.rideBal) { SK.rideBal.visible = R.dir === 'balloon'; if (SK.rideBal.visible) { SK.rideBal.position.set(cam.x, cam.y - 1.62 - .45, cam.z); SK.rideBal.rotation.y = R.fly && R.fly.yaw0 != null ? R.fly.yaw0 : 0; } }
    if (SK.rideCloud) { SK.rideCloud.visible = R.dir === 'cloud'; if (SK.rideCloud.visible) SK.rideCloud.position.set(cam.x, cam.y - 1.62 - .5, cam.z); }
  };
  // 落地（rideLand 之後的那一格）：到了雲港第一次＝抵達
  function rideDone() {
    if (SK.rideBal) SK.rideBal.visible = false; if (SK.rideCloud) SK.rideCloud.visible = false;
    if (SK.lastDir === 'balloon' && P.y > SKY_Y && !S.sky.arr) { S.sky.arr = 1; save(); setTimeout(() => toast('抵達雲港！雲朵商店開門了，雲橋通往雲朵牧場。'), 600); try { sfx.level && sfx.level(); } catch (e) { } objSig = ''; }
    SK.inSky = P.y > SKY_Y;
  }

  // ---------- 天色與圖層（envStep 最後呼叫） ----------
  const SKYC = { day: new THREE.Color('#cfe4f6'), dusk: new THREE.Color('#f3c9a8'), night: new THREE.Color('#1b2546'), tmp: new THREE.Color() };
  window.skyEnvHook = dt => {
    if (!SK.built || !P) return;
    const on = skyOn() || (RIDE.on && RIDE.dir === 'balloon' && W.cam.position.y > SKY_Y + 1.6) || (RIDE.on && RIDE.dir === 'cloud');
    if (on !== SK.on) { SK.on = on; SK.flash = 1; skyLayers(on); if (on) SK.inSky = true; }
    if (on && (SK.lyN = (SK.lyN + 1) % 12) === 0) W.cam.children.forEach(ch => ch.traverse(o => o.layers.enable(4)));
    if (SK.flash > 0) { SK.flash = Math.max(0, SK.flash - dt * 1.6); const el = flashEl(); el.style.opacity = (SK.flash * SK.flash * .9).toFixed(3); el.hidden = SK.flash <= 0; }
    // 雲海與俯瞰平面跟著玩家（遠景，沒有視差也看不出來）；雲慢慢流動
    if (SK.sea) { SK.sea.position.x = P.x; SK.sea.position.z = P.z; SK.seaTex.offset.set(P.x / 900 + W.t * .0025, -P.z / 900 + W.t * .0012); }
    SK.g.visible = on; if (SK.sil) SK.sil.visible = !on;
    if (on) { // 空中的天色：比地面亮、霧遠；黃昏偏橘、夜晚深藍
      const f = W.scene.fog; if (!SK.f0) SK.f0 = [f.near, f.far];
      const c = SKYC.tmp.copy(SKYC.day).lerp(SKYC.dusk, (DN.dusk + DN.dawn) * .7).lerp(SKYC.night, DN.night * .92);
      f.color.lerp(c, Math.min(1, dt * 3)); W.scene.background.copy(f.color); f.near = 70; f.far = 520; W.sky.material.uniforms.bot.value.copy(f.color);
      W.hemi.intensity = Math.max(W.hemi.intensity, .62 * (1 - .4 * DN.night));
      SK.seaMat.color.setRGB(1 - .62 * DN.night, 1 - .58 * DN.night, 1 - .42 * DN.night); SK.viewMat.color.setScalar(.75 - .5 * DN.night);
      for (const id in SK.isles) { const o = SK.isles[id], d = Math.hypot(P.x - o.d.x, P.z - o.d.z); if (o.detail) o.detail.visible = d < 80 + o.d.r; }
      
      if (SK.draftPts) { const a = SK.draftPts.geometry.attributes.position, D = SK.draftPD; for (let i = 0; i < D.length; i++) { const p = D[i]; p.h = (p.h + .03 * p.v) % 1; const d = DRAFTS[p.d]; a.setXYZ(i, d.x + Math.cos(p.a + W.t * .6) * d.r * p.r, d.y0 + (d.top - d.y0) * p.h, d.z + Math.sin(p.a + W.t * .6) * d.r * p.r); } a.needsUpdate = true; }
    } else if (SK.f0) { const f = W.scene.fog; f.near = SK.f0[0]; f.far = SK.f0[1]; SK.f0 = null; applyQuality(); }
    // 傘：打開時頭上有一朵雲做的傘
    if (SK.umbM) { const k = SK.umb ? 1 : 0; SK.umbK = (SK.umbK || 0) + (k - (SK.umbK || 0)) * Math.min(1, dt * 10); SK.umbM.visible = SK.umbK > .02; SK.umbM.scale.setScalar(.3 + .7 * SK.umbK); }
    if (SK.wasRide && !RIDE.on) rideDone(); SK.wasRide = RIDE.on && (RIDE.dir === 'balloon' || RIDE.dir === 'cloud'); if (SK.wasRide) SK.lastDir = RIDE.dir;
  };
  function flashEl() { let el = document.getElementById('skyFlash'); if (!el) { el = document.createElement('div'); el.id = 'skyFlash'; document.body.appendChild(el); } return el; }
  // 上了空島：相機只畫圖層 4（空島、雲海、俯瞰、天空、太陽）；回到地面換回圖層 0
  function skyLayers(on) {
    if (CV.mode && CV.mode !== 'out') return; W.cam.layers.mask = on ? 16 : 1;
    W.cam.children.forEach(ch => ch.traverse(o => o.layers.enable(4))); if (W.goo && W.goo.im) W.goo.im.layers.enable(4);
    if (W.sun && !LOW) W.sun.castShadow = true;
  }
  // 讓東西在空中也看得到（圖層 0＋4）
  const both = o => { o.traverse(c => { c.layers.enable(0); c.layers.enable(4); }); return o; };
  const only4 = o => { o.traverse(c => c.layers.set(4)); return o; };
  window.skyBoth = both;

  // ---------- 建造（regionBuild：地形、植被、地標都建好之後） ----------
  const flatV = () => SK.flatM || (SK.flatM = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 }));
  function isleGeo(o, segA = 56, segR = 12, lo = false) {
    const pos = [], col = [], idx = [], cG = new THREE.Color(o.grass), cG2 = new THREE.Color(o.grass2), cR = new THREE.Color(o.rock), cD = new THREE.Color(o.rock).multiplyScalar(.55), tc = new THREE.Color(), rd = seeded(o.seed * 31);
    const ring = (ri, fn) => { for (let a = 0; a < segA; a++) { const th = a / segA * PI2, [x, y, z, c] = fn(th, ri); pos.push(x, y, z); col.push(c.r, c.g, c.b); } };
    // 頂面：同心圓環（中心一點 + segR 圈）
    pos.push(o.x, isleTop(o, o.x, o.z, 0), o.z); col.push(cG.r, cG.g, cG.b);
    for (let ri = 1; ri <= segR; ri++) ring(ri, (th) => { const R = isleR(o, th) * ri / segR, x = o.x + Math.cos(th) * R, z = o.z + Math.sin(th) * R; tc.copy(cG).lerp(cG2, (Math.sin(x * .7) * Math.cos(z * .6) + 1) * .5 * (lo ? 0 : 1)); if (ri === segR) tc.lerp(cR, .35); return [x, isleTop(o, x, z, ri / segR), z, tc.clone()]; });
    for (let a = 0; a < segA; a++) idx.push(0, 1 + (a + 1) % segA, 1 + a);
    for (let ri = 1; ri < segR; ri++) { const b0 = 1 + (ri - 1) * segA, b1 = 1 + ri * segA; for (let a = 0; a < segA; a++) { const a1 = (a + 1) % segA; idx.push(b0 + a, b0 + a1, b1 + a, b0 + a1, b1 + a1, b1 + a); } }
    // 底面：外緣往下收成一個尖（凹凸的岩石）
    const rimB = 1 + (segR - 1) * segA, NL = lo ? 3 : 7, base = pos.length / 3;
    for (let l = 1; l <= NL; l++) ring(l, (th) => { const u = l / NL, R = isleR(o, th) * Math.pow(1 - u, .85) * (1 + (lo ? 0 : (rd() - .5) * .12)), x = o.x + Math.cos(th) * R, z = o.z + Math.sin(th) * R, rimY = isleTop(o, o.x + Math.cos(th) * isleR(o, th), o.z + Math.sin(th) * isleR(o, th), 1); tc.copy(cR).lerp(cD, u); return [x, rimY - .6 - o.depth * Math.pow(u, 1.25) + (lo ? 0 : (rd() - .5) * .8 * (1 - u)), z, tc.clone()]; });
    const ringB = l => l === 0 ? rimB : base + (l - 1) * segA;
    for (let l = 0; l < NL; l++) { const r0 = ringB(l), r1 = ringB(l + 1); for (let a = 0; a < segA; a++) { const a1 = (a + 1) % segA; idx.push(r0 + a, r1 + a, r0 + a1, r0 + a1, r1 + a, r1 + a1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const ng = g.toNonIndexed(); ng.computeVertexNormals(); g.dispose(); return ng;
  }
  function seaTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), rd = seeded(404);
    x.fillStyle = 'rgba(255,255,255,0)'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) { const px = rd() * 512, py = rd() * 512, r = 18 + rd() * 60, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]].forEach(([ox, oy]) => { x.beginPath(); x.arc(px + ox, py + oy, r, 0, PI2); x.fill(); }); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
  }
  // 俯瞰平面：用地形的高度與各區顏色畫一張月光谷的俯視圖（從島邊往下看，雲海縫隙裡看得到四區）
  function viewTexture() {
    const N = LOW ? 128 : 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N), ext = 180 * K, cc = new THREE.Color(), cs = {};
    BIOMES.forEach(b => { cs[b] = ZONE3D[b].pal.map(h => new THREE.Color(h)); });
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const wx = (i / N * 2 - 1) * ext, wz = (j / N * 2 - 1) * ext, h = H(wx, wz), w = biomeW(wx, wz); cc.setRGB(0, 0, 0);
      BIOMES.forEach((b, k) => { if (w[k] > .01) cc.add(tmpC.copy(cs[b][0]).lerp(cs[b][3] || cs[b][0], clamp(h / 40, 0, 1)).multiplyScalar(w[k])); });
      if (h < -.5) cc.set('#3f8fc9'); const sh = clamp(1 + (H(wx + 3, wz - 3) - h) * .05, .75, 1.2); const o = (j * N + i) * 4; img.data[o] = cc.r * 255 * sh; img.data[o + 1] = cc.g * 255 * sh; img.data[o + 2] = cc.b * 255 * sh; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // 熱氣球（球皮＋吊籃）：一個合併網格；球皮是彩色的直條紋
  function balloonGeo() {
    const parts = [], cols = ['#f472b6', '#fde68a', '#7dd3fc', '#fff7ed', '#a7f3d0', '#fda4af'];
    for (let i = 0; i < 12; i++) { const g = new THREE.SphereGeometry(4.2, 4, 14, i / 12 * PI2, PI2 / 12, 0, Math.PI * .82); parts.push([g, cols[i % cols.length], M4(0, 8.2, 0, 0, 0, 0, 1, 1.18, 1)]); }
    parts.push([new THREE.CylinderGeometry(1.2, .9, 1.4, 10, 1, true), '#fb7185', M4(0, 4.35, 0)]);
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI2 + PI2 / 8, x = Math.cos(a) * .95, z = Math.sin(a) * .95; parts.push([new THREE.CylinderGeometry(.03, .03, 3.4, 4), '#78350f', M4(x * .9, 2.35, z * .9, z * .12, 0, -x * .12)]); }
    parts.push([new THREE.CylinderGeometry(1.15, 1, 1.05, 12), '#a16207', M4(0, .52, 0)], [new THREE.TorusGeometry(1.15, .08, 6, 16), '#78350f', M4(0, 1.05, 0, Math.PI / 2)]);
    parts.push([new THREE.CylinderGeometry(.35, .35, .5, 8), '#57534e', M4(0, 1.9, 0)], [new THREE.ConeGeometry(.28, .5, 8), '#fb923c', M4(0, 2.4, 0)]);
    return mergeParts(parts);
  }
  // 上升氣流的柱子：上下兩端淡出、中間淡淡的一層（加法混色在亮的天空上會變成一整片白牆，所以用一般的半透明）
  function draftMat(tall) { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(tall ? '#bae6fd' : '#a5f3fc') }, t: W.wind }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 c; uniform float t; varying vec2 vU; void main(){ float e = smoothstep(0.0, 0.12, vU.y) * (1.0 - smoothstep(0.85, 1.0, vU.y)); float s = 0.5 + 0.5 * sin(vU.x * 37.7 + vU.y * 18.0 - t * 3.0); gl_FragColor = vec4(c, e * (0.05 + 0.07 * s)); }' }); return m; }
  function label(txt, color, sub, x, y, z, g, far = 40) { const s = textSprite(txt, color, sub); s.position.set(x, y, z); s.userData.far = far; g.add(s); both(s); return s; }
  // 互動物件（addInter 的 hitBox）：準心的射線只看圖層 0，所以只在圖層 0
  function inter(w, h, d, x, y, z, g, id, name, act) { const hb = hitBox(w, h, d, x, y, z, g); addInter(hb, 'station', id, name, { act }); return hb; }
  function build() {
    const sc = W.scene, g = new THREE.Group(); g.visible = false; sc.add(g); SK.g = g;
    // 太陽、天光、天空在空中也要看得到（光源也看圖層）
    [W.sun, W.hemi, W.sky].forEach(o => o && o.layers.enable(4));
    // 雲海：大平面＋慢慢流動的雲貼圖；底下一張俯瞰平面（四區的樣子），從雲的縫隙看下去
    SK.seaTex = seaTexture(); SK.seaMat = new THREE.MeshBasicMaterial({ color: '#ffffff', map: SK.seaTex, transparent: true, opacity: .96, depthWrite: false, fog: false });
    SK.sea = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), SK.seaMat); SK.sea.position.y = SEA_Y; only4(SK.sea); sc.add(SK.sea); SK.sea.renderOrder = -1;
    const under = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f1f6fb', transparent: true, opacity: .45, depthWrite: false, fog: false })); under.position.y = SEA_Y - 6; only4(under); SK.sea.add(under); under.position.set(0, -6, 0);
    SK.viewMat = new THREE.MeshBasicMaterial({ map: viewTexture(), fog: false }); const view = new THREE.Mesh(new THREE.PlaneGeometry(360 * K, 360 * K).rotateX(-Math.PI / 2), SK.viewMat); view.position.y = 0; only4(view); sc.add(view);
    // 雲海上方一些遠雲（一個 InstancedMesh）
    { const N = LOW ? 24 : 48, im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, transparent: true, opacity: .92 }), N), m = new THREE.Matrix4(), rd = seeded(88);
      for (let i = 0; i < N; i++) { const a = rd() * PI2, r = 130 + rd() * 260, s = 8 + rd() * 16; m.compose(new THREE.Vector3(Math.cos(a) * r, SEA_Y + 2 + rd() * 18, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s * 1.8, s * .55, s)); im.setMatrixAt(i, m); }
      only4(im); g.add(im); }
    // 從地面抬頭看：五座島的剪影（合併一個網格、不受霧影響），只在圖層 0
    { const parts = ISLES.map(o => [isleGeo(o, 18, 2, true), '#c7d2e3', null]); SK.sil = new THREE.Mesh(mergeParts(parts, true), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: .9 })); sc.add(SK.sil); }
    // 島：頂面與底面（完整版）＋細節群組（80 m 內才顯示）
    ISLES.forEach(o => {
      const m = new THREE.Mesh(isleGeo(o), flatV()); m.castShadow = m.receiveShadow = !LOW; both(m); g.add(m);
      const detail = new THREE.Group(); g.add(detail); SK.isles[o.id] = { d: o, mesh: m, detail };
      label(o.n, '#e0f2fe', '', o.x, isleTop(o, o.x, o.z, 0) + 5.5, o.z, detail, 60);
      // 島邊的碎雲（底面掛著幾團雲）
      const rd = seeded(o.seed * 7), cl = [];
      for (let i = 0; i < 7; i++) { const a = rd() * PI2, R = isleR(o, a) * (.7 + rd() * .3); cl.push([new THREE.IcosahedronGeometry(1, 1), '#ffffff', M4(o.x + Math.cos(a) * R, o.y - o.depth * (.15 + rd() * .25), o.z + Math.sin(a) * R, 0, rd() * 3, 0, 2.6 + rd() * 2, 1.2 + rd(), 2.2 + rd() * 2)]); }
      const cm = new THREE.Mesh(mergeParts(cl, true), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: .9 })); both(cm); g.add(cm);
    });
    // 雲橋：修好的是一條軟綿綿的雲（踩上去會下陷）；沒修好的只剩一段一段的雲朵
    SK.bridgeM = BRIDGES.map(b => { const e = b.e, whole = new THREE.Group(), broken = new THREE.Group(), n = Math.max(6, Math.round(e.L / 1.3)), rd = seeded(b.e.L * 10 | 0), pw = [], pb = [];
      for (let i = 0; i <= n; i++) { const t = i / n, x = e.ax + (e.bx - e.ax) * t, z = e.az + (e.bz - e.az) * t, y = e.ay + (e.by - e.ay) * t; pw.push([new THREE.IcosahedronGeometry(1, 1), i % 2 ? '#ffffff' : '#f1f5f9', M4(x, y - .75, z, 0, rd() * 3, 0, 1.7, .75, 1.6)]); if (i % 3 === 0 && i > 0 && i < n) pb.push([new THREE.IcosahedronGeometry(1, 1), '#e2e8f0', M4(x + (rd() - .5) * 2, y - 1.5 - rd() * 2, z + (rd() - .5) * 2, 0, rd() * 3, 0, 1.3, .7, 1.2)]); }
      const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }); const mw = new THREE.Mesh(mergeParts(pw, true), mm); whole.add(mw);
      if (pb.length) broken.add(new THREE.Mesh(mergeParts(pb, true), mm));
      both(whole); both(broken); g.add(whole, broken); return { b, whole, broken };
    });
    // 上升氣流：半透明的發光圓柱＋往上飄的光點
    SK.drafts = DRAFTS.map((d, i) => { const h = d.top - d.y0, m = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r * 1.1, h, 20, 1, true), draftMat(d.tall)); m.position.set(d.x, d.y0 + h / 2, d.z); m.userData.ph = i; both(m); g.add(m); return m; });
    { const per = LOW ? 10 : 22, D = [], n = DRAFTS.length * per, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      DRAFTS.forEach((d, i) => { for (let k = 0; k < per; k++) D.push({ d: i, a: Math.random() * PI2, r: .3 + Math.random() * .7, h: Math.random(), v: .6 + Math.random() * .8 }); });
      SK.draftPD = D; SK.draftPts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#e0f7ff', size: .35, map: dotTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); SK.draftPts.frustumCulled = false; both(SK.draftPts); g.add(SK.draftPts); }
    // 雲朵傘（打開時在頭上）
    { const um = mergeParts([[new THREE.SphereGeometry(.75, 14, 8, 0, PI2, 0, Math.PI / 2), '#ffffff', M4(0, 0, 0, 0, 0, 0, 1, .45, 1)], ...[0, 1, 2, 3, 4].map(i => [new THREE.SphereGeometry(.24, 8, 6), '#f8fafc', M4(Math.cos(i * 1.26) * .62, -.05, Math.sin(i * 1.26) * .62)]), [new THREE.CylinderGeometry(.02, .02, .9, 5), '#e0c08a', M4(0, -.45, 0)]], true);
      SK.umbM = new THREE.Mesh(um, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); SK.umbM.position.set(0, .55, -.35); SK.umbM.visible = false; W.cam.add(SK.umbM); both(SK.umbM); }
    buildPort(); buildStation();
    // 搭乘用：熱氣球（跟著鏡頭）與接住你的大雲
    SK.rideBal = new THREE.Mesh(balloonGeo(), flatV()); SK.rideBal.visible = false; both(SK.rideBal); sc.add(SK.rideBal);
    SK.rideCloud = new THREE.Mesh(mergeParts([0, 1, 2, 3, 4, 5].map(i => [new THREE.IcosahedronGeometry(1, 1), '#ffffff', M4(Math.cos(i) * 1.2, 0, Math.sin(i * 1.3) * 1.1, 0, i, 0, 1.6, .7, 1.4)]), true), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); SK.rideCloud.visible = false; both(SK.rideCloud); sc.add(SK.rideCloud);
    SK.built = true; refreshSky();
    if (window.SKY_BUILD) window.SKY_BUILD.forEach(f => { try { f(); } catch (e) { console.error('空島建立失敗', e); } });
  }
  // 存檔狀態變了（雲橋修好、熱氣球站解鎖）：外觀跟著換
  function refreshSky() {
    if (!SK.built) return; SK.bridgeM.forEach(m => { const o = bridgeOpen(m.b); m.whole.visible = o; m.broken.visible = !o; });
    if (SK.tarp) SK.tarp.visible = !skyOpen(); if (SK.stnBal) SK.stnBal.visible = skyOpen() && !(RIDE.on && RIDE.dir === 'balloon');
    if (window.SKY_REFRESH) window.SKY_REFRESH.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  }
  window.skyRefresh = refreshSky;
  // 熱氣球站（中央平地東南）：木頭平台、拴著的熱氣球；還沒解鎖時是蓋著帆布的空站台
  function buildStation() {
    const sc = W.scene, x = STN.x, z = STN.z, y = H(x, z), g = new THREE.Group(); g.position.set(x, y, z); sc.add(g);
    const p = [[new THREE.CylinderGeometry(3.4, 3.6, .5, 16), '#8b6544', M4(0, .25, 0)], [new THREE.CylinderGeometry(3.45, 3.45, .08, 16), '#a07850', M4(0, .52, 0)]];
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI2; p.push([new THREE.CylinderGeometry(.09, .1, 1.2, 6), '#6b4d33', M4(Math.cos(a) * 3.2, 1.1, Math.sin(a) * 3.2)]); }
    p.push([new THREE.TorusGeometry(3.2, .05, 4, 32), '#6b4d33', M4(0, 1.62, 0, Math.PI / 2)]);
    const base = new THREE.Mesh(mergeParts(p), flatV()); base.castShadow = base.receiveShadow = !LOW; g.add(base);
    addCol({ x, z, r: .9 }); // 吊籃的位置（玩家站在旁邊按 E）
    SK.stnBal = new THREE.Mesh(balloonGeo(), flatV()); SK.stnBal.position.set(0, .55, 0); SK.stnBal.castShadow = !LOW; g.add(SK.stnBal);
    W.anim.push((dt, t) => { if (SK.stnBal.visible) { SK.stnBal.rotation.z = Math.sin(t * .7) * .015; SK.stnBal.position.y = .55 + Math.sin(t * 1.1) * .04; } });
    SK.tarp = new THREE.Mesh(mergeParts([[new THREE.BoxGeometry(2.4, 1.2, 2.4), '#7c8a6a', M4(0, 1.1, 0)], [new THREE.BoxGeometry(2.6, .1, 2.6), '#6b7a5a', M4(0, 1.72, 0, .05)]]), flatV()); g.add(SK.tarp);
    const lb = textSprite('熱氣球站', '#fda4af', '雪原之後開放・通往空島'); lb.position.set(0, 4, 0); g.add(lb); SK.stnLabel = lb;
    inter(3.4, 3.2, 3.4, 0, 1.6, 0, g, 'balloon', '熱氣球', () => balloonUp());
  }
  // 雲港：熱氣球碼頭、雲朵商店（雲朵傘）、任務板、雲橋的起點
  function buildPort() {
    const o = ISLE.port, det = SK.isles.port.detail, D = dockSpot(), wood = [], top = (x, z) => G(x, z, 999);
    // 碼頭：從島邊往外伸的木棧板＋繫著的熱氣球
    const dx = Math.cos(D.a), dz = Math.sin(D.a), px = -dz, pz = dx;
    for (let i = 0; i < 10; i++) { const t = -1 + i * .7, x = D.x + dx * t, z = D.z + dz * t; wood.push([new THREE.BoxGeometry(.6, .12, 2.6), i % 2 ? '#a07850' : '#8b6544', M4(x, D.y + .05, z, 0, -D.a, 0)]); }
    [-1, 1].forEach(s => [0, 3, 6].forEach(t => wood.push([new THREE.CylinderGeometry(.08, .09, 1.3, 6), '#6b4d33', M4(D.x + dx * (t - .8) + px * s * 1.25, D.y + .6, D.z + dz * (t - .8) + pz * s * 1.25)])));
    const wm = new THREE.Mesh(mergeParts(wood), flatV()); wm.castShadow = !LOW; both(wm); det.add(wm);
    const bal = new THREE.Mesh(balloonGeo(), flatV()); bal.position.set(D.x + dx * 6.8, D.y - .4, D.z + dz * 6.8); both(bal); det.add(bal); SK.dockBal = bal;
    W.anim.push((dt, t) => { if (SK.on && bal.visible) { bal.position.y = D.y - .4 + Math.sin(t * 1.1) * .08; bal.rotation.z = Math.sin(t * .8) * .02; } });
    SK.regionPortWalk = regionWalkStrip(D.x - dx * 1.2, D.z - dz * 1.2, D.x + dx * 5.6, D.z + dz * 5.6, 1.3, () => D.y + .11, 'wood');
    SK.cols.push({ x: D.x + dx * 6.8, z: D.z + dz * 6.8, r: 1.1, y0: D.y - 3, y1: D.y + 9 });
    [-1, 1].forEach(s => [0, 3, 6].forEach(t => SK.cols.push({ x: D.x + dx * (t - .8) + px * s * 1.25, z: D.z + dz * (t - .8) + pz * s * 1.25, r: .1, y0: D.y - 1, y1: D.y + 3 })));
    label('熱氣球碼頭', '#fda4af', '回到月光谷', D.x + dx * 3, D.y + 3.2, D.z + dz * 3, det, 30);
    inter(2.8, 3, 2.8, D.x + dx * 6.8, D.y + 1.2, D.z + dz * 6.8, det, 'balloonDown', '熱氣球', () => balloonDown());
    // 雲朵商店：一個雲做的小攤（雲朵傘）
    { const sx = o.x - 6, sz = o.z + 4, sy = top(sx, sz), a = Math.atan2(o.x - sx, o.z - sz), parts = [];
      parts.push([new THREE.BoxGeometry(3.2, 1, 1.2), '#f8fafc', M4(0, .5, 0)], [new THREE.BoxGeometry(3.4, .1, 1.4), '#e0f2fe', M4(0, 1.05, 0)]);
      [-1.5, 1.5].forEach(x => parts.push([new THREE.CylinderGeometry(.07, .07, 2.6, 6), '#cbd5e1', M4(x, 1.3, -.5)]));
      for (let i = 0; i < 7; i++) parts.push([new THREE.IcosahedronGeometry(1, 1), '#ffffff', M4(-1.8 + i * .6, 2.75 + Math.sin(i) * .12, -.4, 0, i, 0, .55, .38, .6)]);
      [-1, 0, 1].forEach(i => parts.push([new THREE.SphereGeometry(.32, 10, 6, 0, PI2, 0, Math.PI / 2), '#ffffff', M4(i * .9, 1.25, .1, 0, 0, 0, 1, .5, 1)], [new THREE.CylinderGeometry(.015, .015, .4, 4), '#e0c08a', M4(i * .9, 1.15, .1)]));
      const shop = new THREE.Mesh(mergeParts(parts), flatV()); shop.position.set(sx, sy, sz); shop.rotation.y = a; shop.castShadow = !LOW; both(shop); det.add(shop);
      SK.cols.push({ x: sx, z: sz, r: 1.6, y0: sy - 1, y1: sy + 3 });
      label('雲朵商店', '#e0f2fe', '雲朵傘', sx, sy + 3.8, sz, det, 30);
      inter(3.4, 2.2, 2, sx, sy + 1, sz, det, 'cloudshop', '雲朵商店', () => cloudShop()); }
    // 風暴廣場邊緣的告示牌（雲港北緣，面向月光之巔）
    { const a = Math.atan2(ISLE.peak.z - o.z, ISLE.peak.x - o.x) + .5, R = isleR(o, a) - 2.5, sx = o.x + Math.cos(a) * R, sz = o.z + Math.sin(a) * R; SK.stormSign = { x: sx, z: sz, y: top(sx, sz) };
      if (typeof infoBoardAt === 'function') { /* game.js 的介紹告示牌做法：這裡用簡單的木牌 */ }
      const p = [[new THREE.BoxGeometry(1.8, 1.1, .1), '#8b6544', M4(0, 1.6, 0)], [new THREE.CylinderGeometry(.07, .08, 1.8, 6), '#6b4d33', M4(-.75, .9, 0)], [new THREE.CylinderGeometry(.07, .08, 1.8, 6), '#6b4d33', M4(.75, .9, 0)]];
      const m = new THREE.Mesh(mergeParts(p), flatV()); m.position.set(sx, SK.stormSign.y, sz); m.rotation.y = Math.atan2(o.x - sx, o.z - sz); both(m); det.add(m);
      label('風暴廣場', '#94a3b8', '月光之巔方向的空域', sx, SK.stormSign.y + 2.9, sz, det, 25);
      SK.cols.push({ x: sx, z: sz, r: .9, y0: SK.stormSign.y - 1, y1: SK.stormSign.y + 3 });
      inter(2, 2.2, 1, sx, SK.stormSign.y + 1.2, sz, det, 'stormsign', '風暴廣場的告示牌', () => (window.stormSignAct ? window.stormSignAct() : toast('雲港的北邊是一片空域，聽說颳著奇怪的風。')));
    }
  }
  // 雲朵商店：雲朵傘（在空中按住跳躍打開，慢慢往下飄、可以控制方向）
  function cloudShop() {
    if (!S.sky.arr) S.sky.arr = 1; const has = S.own.umb, cost = OWN.umb.cost;
    modal('<h2>雲朵商店</h2><p>店員是一朵會說話的小雲：「歡迎來到雲港！」</p><div class="card small"><b>雲朵傘</b>　' + fmt(cost) + (has ? '　<span class="tag">已擁有</span>' : '') + '<br><span style="color:var(--sub)">在空中按住跳躍（手機：按住跳躍鍵）就會打開，慢慢往下飄、可以控制方向。從上升氣流頂端打開，就能滑到隔壁的島，或一路滑回月光谷。</span></div>',
      has ? [{ t: '好' }] : [{ t: '先不用', ghost: true }, { t: '買雲朵傘（' + fmt(cost) + '）', f: () => { if (S.money < cost) return toast('資金不足（還差 ' + fmt(cost - S.money) + '）'); purchase('own', 'umb', 'cloud'); try { sfx.coin(); } catch (e) { } toast('買到雲朵傘了！在空中按住跳躍打開。'); save(); objSig = ''; } }]);
  }

  // ---------- 每格 ----------
  function step(dt, t) {
    if (!SK.built) return;
    rideAim(dt);
    if (SK.lastOpen !== skyOpen()) { SK.lastOpen = skyOpen(); refreshSky(); }
    const riding = RIDE.on && RIDE.dir === 'balloon'; if (SK.stnBal) SK.stnBal.visible = skyOpen() && !riding; if (SK.dockBal) SK.dockBal.visible = !riding;
    if (window.SKY_STEP) for (const f of window.SKY_STEP) f(dt, t);
  }
  regionClear((x, z) => (x - STN.x) ** 2 + (z - STN.z) ** 2 < 36); // 熱氣球站的平台上不長草
  regionBuild(build); regionStep(step);
  window.SKY_FN = { isleR, isleTop, isleAt, flyPlan, rideFill, nearestEdge, both, only4, flatV, label, inter, refreshSky, bridgeEnds, bridgeOpen, dockSpot, draftAt, skyCatch, balloonUp, balloonDown };
})();

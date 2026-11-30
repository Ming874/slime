'use strict';
/* ============================================================
   管理員的上帝視角（admin-god.js）：管理員在控制台（筆記本「管理員」分頁，components/stations/Admin.tsx）或按 G 開關，
   開著的時候人變成一個會飛的鏡頭，可以穿過地形、空氣牆，飛到月光谷、四個區域、山洞、空島、大城市任何地方看。

   怎麼接到遊戲裡（game.js 只有三個掛勾）：
   - playerStep 開頭 `if (GOD.on) return godStep(dt);`：開著的時候整個跳過一般的物理（重力、tryMove 的所有擋路：regionOK、山脊、
     地圖邊界、寒氣、碰撞柱、計程車、山洞入口、大城市的街區邊界），也跳過空島的物理掛勾（isleMoveBegin／End），所以不會被雲接住、不會被回推風吹。
   - admAct 的 'god' 指令＝godToggle()；save() 開著時改存 godSavePos()（腳下的落點），存檔永遠不會停在半空、地底或街區外。
   - 狀態只在記憶體（GOD），不寫進存檔：重新整理就關掉。一般玩家（isAdmin() 是 false）完全碰不到：控制台看不到、G 鍵不理、
     godStep 第一件事就是再檢查一次，不是管理員立刻落地關掉。

   飛行：WASD／方向鍵水平（跟著面向，不跟著低頭）、空白上升、C 或 Shift 下降；滾輪或 +／− 換速度檔（3～400 m/s，預設 12）。
   速度用指數趨近（約 0.15 秒到位），起步、停下、轉彎都有一點滑順的慣性，不會一按就瞬間全速。手機：搖桿水平＋右邊上升／下降兩顆鈕＋速度鈕（點一下換一檔）。
   會跟著飛行切換的世界狀態（都是現成的機制，這裡只是代替一般物理去觸發）：
   - 空島模式：高度 > 96 m、在空島範圍（切比雪夫 110 m）內、離地 > 30 m 就用 sky.js 的雲殼 isleFlash 換成空島模式；
     低於 90 m 或飛出 130 m 換回地面（中間 6 m 是遲滯，不會在邊界上來回閃）。sky.js 每秒的保險也會在 < 90 m 時換回地面，兩邊一致。
   - 山洞：飛進洞的斷面（腳在地面附近、頭在洞頂下面）就進洞（CV.c），洞裡的霧、光、圖層照常；離開斷面（往上穿出山體、往旁邊穿牆）就出洞。
     同時把 ISLE.high 設成 true（不在洞裡、不在大城市時）：caves.js 的掃描會把「人在洞的正上方」直接拉進洞、腳貼到洞的地面，飛過山洞上方時不能讓它發生；
     筆記本地圖也不會把飛過的格子記成走過、店面不會因為「人在院子裡」開門。
   - 雪原體溫：飛的時候不倒數（每格把 warmStep 要扣的那一點先補回去）。
   關掉（再按一次）：人落在腳下最近的地面或表面（橋面、棧橋、空島），不會卡在地底、牆裡、碰撞柱裡或街區外：
   先把位置收進可以走的範圍（地圖邊界、大城市的街區、火山口外），再往下找表面；那一點會插進東西（碰撞柱、橋身、頭頂太低）就往外繞圈找最近的空位。
   山洞正上方的山坡不當落點（caves.js 的掃描會在 1 秒內把人硬拉進洞）：人在山體裡＝落進洞的地面；在山的上面＝往旁邊推出洞的範圍再落。
   近的（≤ 80 m）用 0.35～1.5 秒的緩降滑過去、落地鏡頭輕輕一沉；遠的、或空島模式下腳下沒有島（要回到山谷的地面），用雲殼一閃換過去（轉場不硬切）。
   搭計程車、回標題、開場時自動關掉（直接放到落點，不播緩降）。

   效能：沒有新增任何 3D 物件，繪製次數和一般玩家一樣（看到的東西本來就是遊戲在畫的）。每格只有幾個加減乘除；
   山洞斷面每 4 格查一次（4 個洞 × 最近點搜尋）；HUD 每 0.2 秒更新一次文字、內容沒變就不碰 DOM。
   最上層只放常數、狀態與函式；用到 game.js 的全域（W、P、S、ISLE、CV、KEYS、IN…）都在函式被呼叫時才讀（regions.js 的規則）。
   ============================================================ */

/* ---------- 常數 ---------- */
const GOD_SPD = [3, 6, 12, 25, 50, 100, 200, 400];          // 速度檔（m/s）；滾輪、+／−、手機的速度鈕在這幾檔之間換
const GOD_SPD0 = 2;                                          // 預設 12 m/s：在月光谷裡看東西剛好，要去大城市（4 公里外）就往上調
const GOD_ACC = 6.5;                                         // 速度趨近的快慢（1／秒）：約 0.15 秒到 63%、0.45 秒到 95%
const GOD_VK = [.75, 2.5, 80];                               // 垂直速度＝水平檔 × 0.75，限制在 2.5～80 m/s（400 m/s 往上衝一下就撞到天花板）
const GOD_LIM = { x0: -1500, x1: 4600, z0: -1500, z1: 1500, y0: -80, y1: 600 }; // 飛行範圍：大城市在 x 4000，空島最高 210 m，空島模式的霧到 600 m
const GOD_SKY = { up: 96, down: 90, r: 110, rOut: 130, clear: 30 }; // 空島模式：往上過 96 m 換進去、低於 90 m 換回來；範圍（切比雪夫）與離地高度
const GOD_LAND = { glide: 80, t0: .35, per: 30, t1: 1.5, ring: .7, rMax: 14 }; // 落地：80 m 內緩降（0.35 秒＋每 30 m 加 1 秒，最多 1.5 秒），找空位每圈 0.7 m、最多繞到 14 m
const GOD_CITY = { x: 69, z0: -29, z1: 43 };                 // 大城市可以走的街區（tryMove 的 70／−30／44 往內收 1 m）
const GOD_EDGE = 178 - 1.5;                                  // 月光谷地圖邊界（tryMove 的 178 × K，往內收一點；單位是 K 之前的格子）

/* ---------- 狀態（只在記憶體，不進存檔） ---------- */
const GOD = {
  on: false, ph: 'fly', lv: GOD_SPD0, vx: 0, vy: 0, vz: 0, // ph：fly 飛行中／land 緩降中／flash 等雲殼換場
  up: false, dn: false,                                    // 手機的上升／下降鈕按著沒
  land: null, cvN: 0, hudT: 0, hudSig: '', hintT: 0, init: false, el: null, wheel: 0, wheelT: 0,
  get spd() { return GOD_SPD[this.lv]; },
};
window.SlimeGod = GOD; // 控制台（Admin.tsx）讀 on 顯示按鈕狀態

/* ---------- 開關 ---------- */
function godToggle(want) {
  if (!isAdmin()) return toast('只有管理員可以使用上帝視角');
  const on = want == null ? !(GOD.on && GOD.ph === 'fly') : !!want;
  if (on) {
    if (TITLE.on || INTRO.on || RIDE.on) return toast('搭車或開場中不能開上帝視角');
    godInit();
    if (GUI.kind) closeGui();
    const was = GOD.on; GOD.on = true; GOD.ph = 'fly'; GOD.land = null;
    if (!was) { GOD.vx = P.vx || 0; GOD.vz = P.vz || 0; GOD.vy = P.ground ? 3.2 : Math.max(P.vy || 0, 0); GOD.hintT = 8; } // 從地上開：輕輕浮起來約半公尺，知道已經在飛
    P.vx = P.vy = P.vz = 0; P.jb = 0; // 從筆記本開的：鏡頭照常從頁面轉回來（W.camAway），不跳
    godUI(true); if (!was) toast(TOUCH ? '上帝視角：開啟（點上方的膠囊落地）' : '上帝視角：開啟（按 G 落地）'); // 操作說明在上方膠囊的下面亮 8 秒
  } else {
    if (!GOD.on) return;
    if (GUI.kind) closeGui();
    godLandStart();
  }
}
// 管理員指令列（admin-cmd.js 的 /god [on|off]）找的名字：開關、現在是不是在飛（落地途中算已經關了）
function adminGodToggle(on) { return godToggle(on); }
function adminGodOn() { return GOD.on && GOD.ph === 'fly'; }
// 立刻關掉（搭車、回標題、開場、不是管理員）：不播緩降，直接放到落點；搭車時位置交給 rideStep，不動
function godOff(place) {
  if (!GOD.on) return;
  if (place) { try { godPlace(godSpot(P.x, P.z, P.y)); } catch (e) { console.error(e); } }
  GOD.on = false; GOD.ph = 'fly'; GOD.land = null; GOD.up = GOD.dn = false; godUI(false);
}

/* ---------- 每格（playerStep 開頭呼叫，取代一般的物理） ---------- */
function godStep(dt) {
  if (!isAdmin()) return godOff(true);
  dt = Math.min(dt, .1);
  if (GOD.ph !== 'fly') { godLandStep(dt); godHud(dt); return; }
  let f = 0, s = 0, u = 0;
  if (!GUI.kind) {
    if (KEYS.has('KeyW') || KEYS.has('ArrowUp')) f += 1; if (KEYS.has('KeyS') || KEYS.has('ArrowDown')) f -= 1;
    if (KEYS.has('KeyD') || KEYS.has('ArrowRight')) s += 1; if (KEYS.has('KeyA') || KEYS.has('ArrowLeft')) s -= 1;
    if (IN.jx || IN.jy) { f = -IN.jy; s = IN.jx; }
    if (KEYS.has('Space') || GOD.up) u += 1;
    if (KEYS.has('KeyC') || KEYS.has('ShiftLeft') || KEYS.has('ShiftRight') || GOD.dn) u -= 1;
  }
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const sp = GOD.spd, vs = clamp(sp * GOD_VK[0], GOD_VK[1], GOD_VK[2]);
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), tx = (-sy * f + cy * s) * sp, tz = (-cy * f - sy * s) * sp, ty = u * vs;
  const k = 1 - Math.exp(-dt * GOD_ACC);
  GOD.vx += (tx - GOD.vx) * k; GOD.vz += (tz - GOD.vz) * k; GOD.vy += (ty - GOD.vy) * k;
  if (Math.abs(GOD.vx) < 1e-3) GOD.vx = 0; if (Math.abs(GOD.vz) < 1e-3) GOD.vz = 0; if (Math.abs(GOD.vy) < 1e-3) GOD.vy = 0;
  const L = GOD_LIM;
  P.x = clamp(P.x + GOD.vx * dt, L.x0, L.x1); P.z = clamp(P.z + GOD.vz * dt, L.z0, L.z1); P.y = clamp(P.y + GOD.vy * dt, L.y0, L.y1);
  godBody(dt);
  godCave(); godIsle(); godWarm(dt);
  godHud(dt);
}
// 一般物理會改的玩家欄位：飛的時候固定成「沒踩地、不跑、不潛行」，鏡頭不晃、不壓低、不傾斜（cameraStep 照常用 P.camY＋P.eye）
function godBody(dt) {
  P.vx = P.vy = P.vz = 0; P.ground = false; P.surf = null; P.climb = 0; P.jb = 0; P.coy = 0;
  P.sneak = false; P.running = false;
  P.eye += (1.62 - P.eye) * Math.min(1, dt * 10);
  P.dipV += (-P.dip * 160 - P.dipV * 14) * dt; P.dip = clamp(P.dip + P.dipV * dt, -.35, .2);
  P.camY = P.y;
}

/* ---------- 山洞：飛進洞的斷面才進洞；飛過洞的上方不會被拉進去 ---------- */
function godCave() {
  if (typeof CAVES === 'undefined' || !CAVES.length) return;
  if (ISLE.on || inCity()) { if (CV.c) { CV.c = null; CV.s = 0; } ISLE.high = !inCity(); return; }
  if (CV.c) {
    const c = CV.c, q = caveQ(c, P.x, P.z, CV.i);
    if (q.s < -1.6 || q.s > c.L + 1.6 || Math.abs(q.l) > q.w + 1 || P.y > q.y + q.h + .6 || P.y < q.y - 2.5) { CV.c = null; CV.s = 0; } // 穿出斷面：出洞（不算走過，caveLeave 不呼叫）
    else { CV.i = q.i; CV.s = q.s; CV.l = q.l; }
  } else if (++GOD.cvN % 4 === 0) {
    for (const c of CAVES) {
      const q = caveQ(c, P.x, P.z, null);
      if (q.s > -.5 && q.s < c.L + .5 && Math.abs(q.l) < q.w * .95 && P.y > q.y - 1 && P.y + 1.62 < q.y + q.h + .3) { const i = q.i, s = q.s, lt = q.l; caveEnter(c, s < c.L / 2 ? 1 : -1); CV.i = i; CV.s = s; CV.l = lt; break; }
    }
  }
  ISLE.high = !CV.c; // 擋住 caves.js 的「人在洞的範圍裡就拉進洞」掃描（見檔頭）
}

/* ---------- 空島模式：用 sky.js 的雲殼換場 ---------- */
function godIsle() {
  if (typeof isleFlash !== 'function' || GOD.ph !== 'fly') return;
  if (ISLE_FL || ISLE_WANT) return; // 已經在換場（自己的、或熱氣球、撐傘的）
  if (inCity()) { if (ISLE.on) isleFlash('ground', 'god'); return; }
  const r = Math.max(Math.abs(P.x), Math.abs(P.z));
  if (!ISLE.on) { if (!CV.c && P.y > GOD_SKY.up && r < GOD_SKY.r && P.y - H(P.x, P.z) > GOD_SKY.clear) isleFlash('sky', 'god'); }
  else if (P.y < GOD_SKY.down || r > GOD_SKY.rOut) isleFlash('ground', 'god');
}
// 雪原體溫：simMove 在 playerStep 之後呼叫 warmStep 扣掉 dt，這裡先補回去（飛的時候不倒數、不會凍僵）
function godWarm(dt) {
  if (W.inSnow && !S.frozen && S.warm < WARM_MAX) S.warm = Math.min(WARM_MAX, S.warm + dt);
}

/* ---------- 落點：腳下最近的地面或表面，不卡在地底、牆裡 ---------- */
// 這一點能不能站：表面（橋身、頭頂）不插進身體、不在碰撞柱裡。G 會改 WALK_* 全域，呼叫的人自己存回去
function godStand(x, z, yf, isle) {
  const g = G(x, z, yf);
  if (isle && !(WALK_ON && WALK_ON.isle)) return null;
  if (WALK_OV > .05 || WALK_CEIL - g < WALK_HEAD) return null;
  if (!isle) { const f = godCaveFoot(x, z); if (f && g > f.q.y + 1.5) return null; } // 山洞正上方的山坡：caves.js 的掃描會把人硬拉進洞（見 godCaveFoot）
  const hi = g - H(x, z) > GOD_SKY.clear; // 空島上：地面的無限高碰撞柱（樹、路燈、小屋）不算（同 tryMove 的 ISLE.high）
  for (const c of colsNear(x, z)) {
    if (c.yr ? (g < c.yr[0] || g > c.yr[1]) : hi) continue;
    if (c.box) { const [x0, z0, x1, z1] = c.box, dx = x - clamp(x, x0, x1), dz = z - clamp(z, z0, z1); if (Math.hypot(dx, dz) < P.r + .05) return null; }
    else if (Math.hypot(x - c.x, z - c.z) < c.r + P.r + .05) return null;
  }
  return g;
}
// 把位置收進走得到的範圍：大城市的街區、月光谷的地圖邊界、火山口外（tryMove 從外面走不回來，落在外面會卡住）
// 山谷與大城市中間那 3.6 公里什麼都沒有：過了中點才收進大城市，沒過就回山谷的邊界（比較近）
function godClampXZ(x, z) {
  const e = GOD_EDGE * K;
  if (x > e && x - e > CITY.x - GOD_CITY.x - x) return [CITY.x + clamp(x - CITY.x, -GOD_CITY.x, GOD_CITY.x), CITY.z + clamp(z - CITY.z, GOD_CITY.z0, GOD_CITY.z1)];
  x = clamp(x, -e, e); z = clamp(z, -e, e);
  const ox = x / K, oz = z / K + 130, d = Math.hypot(ox, oz); if (d < 6.2) { const a = d > 1e-3 ? 1 / d : 0; x = (a ? ox * a : 1) * 6.2 * K; z = ((a ? oz * a : 0) * 6.2 - 130) * K; } // 火山口（regionOK 的 5.3）：推到口緣外
  return [x, z];
}
// 找落點：{ x, z, y, mode }；mode：cave 山洞地面、isle 空島表面、ground 山谷／大城市、drop 空島模式下腳下沒有島（要換回地面）
function godSpot(x0, z0, y0) {
  const a = WALK_ON, b = WALK_OV, c = WALK_CEIL;
  try {
    if (CV.c && !ISLE.on) return godCaveSpot(CV.c, x0, z0, CV.i); // 山洞裡：洞的地面
    let [x, z] = godClampXZ(x0, z0);
    if (ISLE.on) { const s = godSearch(x, z, y0 + .3, true); if (s) return Object.assign(s, { mode: 'isle' }); }
    else { // 山洞的範圍裡（只看水平位置）：在山體裡面＝腳下最近的是洞的地面，落進洞；在山的上面＝往旁邊推出範圍再落在山坡上
      const f = godCaveFoot(x, z);
      if (f && y0 < H(x, z) - .5) return godCaveSpot(f.c, x, z, f.q.i);
      if (f) { const t = (f.q.w + 3) * (f.q.l < 0 ? -1 : 1) - f.q.l; [x, z] = godClampXZ(x + f.q.nx * t, z + f.q.nz * t); }
    }
    const s = godSearch(x, z, Math.max(y0, H(x, z)), false) || { x, z, y: G(x, z, Infinity) }; // 地底下：從地面算起；四周都找不到空位：站最上面的表面
    s.mode = ISLE.on ? 'drop' : 'ground'; return s;
  } finally { WALK_ON = a; WALK_OV = b; WALK_CEIL = c; }
}
// 洞的地面：左右收進走得到的寬度（caves.js 的 caveSlide 同一套界線）；記下是哪個洞、走到哪，godPlace 不在洞裡時用來進洞
function godCaveSpot(cv, x0, z0, i0) {
  const q = caveQ(cv, x0, z0, i0), lim = Math.max(.15, q.w * .84 - P.r); let x = x0, z = z0;
  if (Math.abs(q.l) > lim) { const k = (Math.abs(q.l) - lim) * Math.sign(q.l); x -= q.nx * k; z -= q.nz * k; }
  const q2 = caveQ(cv, x, z, q.i); return { x, z, y: q2.y, mode: 'cave', c: cv, i: q2.i, s: q2.s };
}
// 山洞的「拉進洞」範圍：caves.js 的 caveEnv 每 20 格掃一次（不在空島、不在洞裡時），只看水平位置，人在這個範圍裡就直接移到洞的地面
// （它的兩個條件合起來：沿著洞 0.3 m～L−0.3 m、離中線 w＋2.5 m 以內）。落點放在這裡的山坡上，落地 1 秒內就會被硬拉進洞，所以這一圈不能當落點。
// 先用每個洞的外框（第一次用到才算，放在 WeakMap，不改 caves.js 的物件）擋掉遠的洞，caveQ 要掃整條洞的點，只在框裡才算
const GOD_CBB = new WeakMap();
function godCaveFoot(x, z) {
  if (typeof CAVES === 'undefined') return null;
  for (const c of CAVES) {
    let b = GOD_CBB.get(c);
    if (!b) { let w = 0; for (let i = 0; i < c.n; i++) w = Math.max(w, c.WL[i], c.WR[i]); b = [Infinity, Infinity, -Infinity, -Infinity, w + 3]; for (let i = 0; i < c.n; i++) { b[0] = Math.min(b[0], c.X[i]); b[1] = Math.min(b[1], c.Z[i]); b[2] = Math.max(b[2], c.X[i]); b[3] = Math.max(b[3], c.Z[i]); } GOD_CBB.set(c, b); }
    if (x < b[0] - b[4] || x > b[2] + b[4] || z < b[1] - b[4] || z > b[3] + b[4]) continue;
    const q = caveQ(c, x, z, null);
    if (q.s > .3 && q.s < c.L - .3 && Math.abs(q.l) < q.w + 2.5) return { c, q: Object.assign({}, q) };
  }
  return null;
}
// 從 (x, z) 往外一圈一圈找第一個站得住的點（越近越先）
function godSearch(x, z, yf, isle) {
  let g = godStand(x, z, yf, isle); if (g != null) return { x, z, y: g };
  for (let r = GOD_LAND.ring; r <= GOD_LAND.rMax; r += GOD_LAND.ring) {
    const n = Math.max(8, Math.round(r * 5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r, [tx, tz] = godClampXZ(x + Math.cos(a) * r, z + Math.sin(a) * r);
      g = godStand(tx, tz, isle ? yf : Math.max(yf, H(tx, tz)), isle); if (g != null) return { x: tx, z: tz, y: g };
    }
  }
  return null;
}
// 存檔用：開著上帝視角時存腳下的落點（save() 的掛勾），重新整理不會停在半空、地底或街區外
function godSavePos() {
  try { const s = godSpot(P.x, P.z, P.y); return { x: +s.x.toFixed(2), z: +s.z.toFixed(2), yaw: P.yaw, y: +s.y.toFixed(2) }; }
  catch (e) { return null; }
}

/* ---------- 落地 ---------- */
function godLandStart() {
  const s = godSpot(P.x, P.z, P.y), d = Math.hypot(s.x - P.x, s.y - P.y, s.z - P.z);
  GOD.vx = GOD.vy = GOD.vz = 0;
  if (s.mode === 'drop' || d > GOD_LAND.glide) { GOD.ph = 'flash'; GOD.land = { s, t: 0 }; return godFlash(); }
  const T = RM() ? .2 : clamp(GOD_LAND.t0 + d / GOD_LAND.per, GOD_LAND.t0, GOD_LAND.t1);
  GOD.ph = 'land'; GOD.land = { s, t: 0, T, x: P.x, y: P.y, z: P.z };
}
// 遠的落點：雲殼一閃（sky.js 的 isleFlash；空島模式下沒島可落＝換回地面）。換場被別人占著就每格再試，1 秒後直接放
function godFlash() {
  const Ld = GOD.land, to = Ld.s.mode === 'drop' ? 'ground' : ISLE.on ? 'sky' : 'ground';
  if (typeof isleFlash === 'function' && isleFlash(to, 'god', () => { if (GOD.land !== Ld) return; godPlace(Ld.s); godOff(false); })) { Ld.sent = true; return; } // 換場途中又按了開：不放人
  if (Ld.t > 1) { godPlace(Ld.s); godOff(false); }
}
function godLandStep(dt) {
  const Ld = GOD.land; if (!Ld) { GOD.ph = 'fly'; return; }
  Ld.t += dt;
  if (GOD.ph === 'flash') { if (!Ld.sent) godFlash(); else godBody(dt); return; } // 等雲殼：人停在原地（at() 會放好）
  const k = clamp(Ld.t / Ld.T, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // ease-in-out：起步輕、中間快、最後慢慢貼地
  P.x = Ld.x + (Ld.s.x - Ld.x) * e; P.z = Ld.z + (Ld.s.z - Ld.z) * e; P.y = Ld.y + (Ld.s.y - Ld.y) * e;
  godBody(dt); godCave();
  if (k >= 1) { godPlace(Ld.s); const v = Math.abs(Ld.y - Ld.s.y); P.dipV -= .8 + Math.min(1.6, v * .08); try { sfx.land(Math.min(.6, v * .03), footAt()); } catch (e2) { } godOff(false); }
}
// 放到落點，交還給一般物理（站在地上、腳下的表面記好；ISLE.high 由下一格的 isleMoveBegin 重算）
function godPlace(s) {
  P.x = s.x; P.z = s.z; P.y = s.y; P.camY = s.y; P.vx = P.vy = P.vz = 0; P.ground = true; P.climb = 0; P.jb = 0; P.coy = .12;
  G(P.x, P.z, P.y + .05); P.surf = WALK_ON;
  if (s.mode === 'cave' && s.c && CV.c !== s.c) { caveEnter(s.c, s.s < s.c.L / 2 ? 1 : -1); CV.i = s.i; CV.s = s.s; } // 從山體裡落進洞（緩降途中 godCave 通常已經進洞了）
  if (s.mode !== 'cave' && CV.c) { CV.c = null; CV.s = 0; }
  if (!ISLE.on && s.mode !== 'cave') ISLE.high = false;
}

/* ---------- 速度檔 ---------- */
function godSpeed(d) {
  const lv = clamp(GOD.lv + d, 0, GOD_SPD.length - 1); if (lv === GOD.lv) return;
  GOD.lv = lv; GOD.hudSig = ''; GOD.hudT = 0;
  const el = GOD.el; if (el) { el.box.classList.remove('bump'); void el.box.offsetWidth; el.box.classList.add('bump'); }
}

/* ---------- 介面：上方正中間的狀態膠囊（指南針下面）、手機的上升／下降／速度鈕（樣式在 app/god.css） ---------- */
const GOD_SVG = {
  wing: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15c3-.2 6-1.6 8.5-4.4C14 7.8 16.6 5.6 21 5c-.6 3.6-2.4 6.4-5 8.2 1.3.1 2.5 0 3.6-.4-1.6 2.3-4.2 3.6-7.4 3.6 1 .5 2.1.7 3.2.6C13.4 18.6 10.8 19.4 8 19c-2.4-.3-4-1.7-5-4z"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6M6 19l6-6 6 6"/></svg>',
  dn: '<svg viewBox="0 0 24 24"><path d="M6 5l6 6 6-6M6 10l6 6 6-6"/></svg>',
};
function godUI(on) {
  document.body.classList.toggle('god', !!on);
  if (!on) { if (GOD.el) GOD.el.box.hidden = true; return; }
  if (!GOD.el) {
    const hud = document.getElementById('hud') || document.body, box = document.createElement('div');
    box.id = 'godHud'; box.innerHTML = '<div class="gp">' + GOD_SVG.wing + '<b>上帝視角</b><span class="gs"></span><span class="ga"></span><span class="gw"></span></div><div class="gk"></div>';
    hud.appendChild(box);
    const mk = (id, html, label) => { const b = document.createElement('button'); b.className = 'tbtn'; b.id = id; b.type = 'button'; b.setAttribute('aria-label', label); b.innerHTML = html; (document.getElementById('touch') || hud).appendChild(b); return b; };
    const up = mk('godUp', GOD_SVG.up, '上升'), dn = mk('godDn', GOD_SVG.dn, '下降'), sp = mk('godSpd', '<b></b><i>m/s</i>', '換速度');
    const hold = (b, k) => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); GOD[k] = true; b.classList.add('on'); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => b.addEventListener(ev, () => { GOD[k] = false; b.classList.remove('on'); }));
    };
    hold(up, 'up'); hold(dn, 'dn');
    box.querySelector('.gp').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (GOD.on && GOD.ph === 'fly') godToggle(false); }); // 點膠囊＝落地（手機不用翻筆記本；桌機放開滑鼠時也能點）
    sp.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); godSpeed(GOD.lv >= GOD_SPD.length - 1 ? -GOD.lv : 1); }); // 一直往上換，到最快再回最慢
    GOD.el = { box, gs: box.querySelector('.gs'), ga: box.querySelector('.ga'), gw: box.querySelector('.gw'), gk: box.querySelector('.gk'), sp: sp.querySelector('b') };
  }
  GOD.el.box.hidden = false; GOD.hudSig = ''; GOD.hudT = 0; GOD.posT = 0;
  GOD.el.gk.textContent = TOUCH ? '搖桿移動・右邊的鈕上升／下降・點速度鈕換檔・點這裡落地' : 'WASD 移動・空白 上升・C／Shift 下降・滾輪或 +／− 調速度・G 落地';
}
// 膠囊放在畫面上方正中間：量指南針與時間列（在畫面中線附近的那幾個）的底邊，往下 6 px。每秒量一次（轉手機方向、HUD 換版面都跟得上），沒變就不寫
function godHudPlace(box) {
  const cx = innerWidth / 2; let b = 0;
  for (const id of ['compass', 'dnClock']) { const e = document.getElementById(id); if (!e) continue; const r = e.getBoundingClientRect(); if (r.height && r.left < cx + 160 && r.right > cx - 160) b = Math.max(b, r.bottom); }
  const top = b ? Math.round(b + 6) + 'px' : ''; if (box.style.top !== top) box.style.top = top;
}
// 「離地」從哪裡算：山洞裡＝洞的地面；空島模式＝腳下的島（下面沒有島＝不顯示，下面是 120 m 外的山谷）；中間的空地＝不顯示；其他＝地形
function godHudGround(gap) {
  if (CV.c) return caveQ(CV.c, P.x, P.z, CV.i).y;
  if (ISLE.on) { const a = WALK_ON, b = WALK_OV, c = WALK_CEIL; try { const g = G(P.x, P.z, P.y); return WALK_ON && WALK_ON.isle ? g : null; } finally { WALK_ON = a; WALK_OV = b; WALK_CEIL = c; } }
  return gap ? null : H(P.x, P.z);
}
function godHud(dt) {
  const el = GOD.el; if (!el) return;
  GOD.hintT = Math.max(0, GOD.hintT - dt); el.box.classList.toggle('hint', GOD.hintT > 0 && !GUI.kind);
  if ((GOD.posT -= dt) <= 0) { GOD.posT = 1; godHudPlace(el.box); }
  if ((GOD.hudT -= dt) > 0) return; GOD.hudT = .2;
  const city = Math.abs(P.x - CITY.x) < 200, gap = inCity() && !city; // 山谷與大城市中間：下面什麼都沒有，不顯示離地、不標大城市
  const where = GOD.ph !== 'fly' ? '落地中' : CV.c ? '山洞' : ISLE.on ? '空島' : city ? '大城市' : '';
  const gy = godHudGround(gap), up = gy == null ? '' : Math.round(P.y - gy) + '', sig = GOD.lv + '|' + Math.round(P.y) + '|' + up + '|' + where;
  if (sig === GOD.hudSig) return; GOD.hudSig = sig;
  el.gs.textContent = GOD.spd + ' m/s'; el.sp.textContent = GOD.spd;
  el.ga.textContent = '高 ' + Math.round(P.y) + ' m' + (up ? '（離地 ' + up + '）' : '');
  el.gw.textContent = where; el.gw.hidden = !where;
}

/* ---------- 只做一次：每格的看門（搭車、回標題、開場就關掉） ---------- */
function godInit() {
  if (GOD.init) return; GOD.init = true;
  W.anim.push(() => { if (GOD.on && (TITLE.on || INTRO.on || RIDE.on || !isAdmin())) godOff(!RIDE.on); });
}
// 鍵盤與滾輪：G 開關（只有管理員）、+／− 與滾輪換速度。掛在 window 的捕獲階段，比 game.js 的處理先到：
// 開著上帝視角時滾輪不切換快捷列（game.js 掛在畫布上），+／− 不往下傳。函式本體才讀遊戲的全域，載入時什麼都不讀
addEventListener('keydown', e => {
  if (typeof W === 'undefined' || !W.ready || !P) return;
  const k = e.code, tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
  if (TITLE.on || GUI.kind || !document.getElementById('modal').hidden || (typeof MM !== 'undefined' && MM.big)) return; // 大地圖攤開著：G＝跳到目標、+／−＝縮放，交給 minimap.js
  if (k === 'KeyG' && !e.repeat && isAdmin() && !RIDE.on && !INTRO.on) { e.preventDefault(); e.stopPropagation(); godToggle(); return; }
  if (!GOD.on) return;
  if (k === 'Equal' || k === 'NumpadAdd') { e.preventDefault(); e.stopPropagation(); godSpeed(1); }
  else if (k === 'Minus' || k === 'NumpadSubtract') { e.preventDefault(); e.stopPropagation(); godSpeed(-1); }
}, true);
addEventListener('wheel', e => {
  if (typeof W === 'undefined' || !W.ready || !GOD.on || GUI.kind || !e.target || e.target.id !== 'worldCv') return;
  e.stopPropagation(); // 不讓畫布上的處理切換快捷列
  const now = performance.now(); if (now - GOD.wheelT > 400) GOD.wheel = 0; GOD.wheelT = now;
  GOD.wheel += e.deltaY; // 觸控板一次會送很多小事件：累積到 80 才換一檔
  while (Math.abs(GOD.wheel) >= 80) { const d = GOD.wheel > 0 ? -1 : 1; GOD.wheel += d * 80; godSpeed(d); }
}, { capture: true, passive: true });

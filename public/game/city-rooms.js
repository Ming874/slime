'use strict';
/* ============================================================
   大城市可以走進去的兩間店：醫院（路北側、大街西段）與月光咖啡館（廣場西側）
   - 跟四間商店的店頭同一套做法（buildShopRoom）：同一個場景、鏡頭不被接管，走過門口就在店裡，不是傳送到另一個空間。
   - 外殼（外牆、門面、雨遮、樓頂設備）進城市的合併清單 CZ.det／CZ.wood（跟街上的樓同一個網格、會投影）；
     室內（地板、內牆、天花板、家具）全部進 CZ.shopIn（頂點色自發光、不收陰影、不加光源：白天明亮，晚上整間店像暖色的小盒子）；
     燈板、吊燈燈泡、甜點櫃燈條、叫號燈、X 光燈箱進 CZ.glow（夜燈網格，晚上變亮）。牆和家具再多也不加繪製次數，只加三角形。
   - 另外的繪製（每間店）：一個牌子網格（自己的一張小圖集：室內牌子、菜單、海報、視力表——城市招牌圖集已經滿了）、
     一個玻璃網格（櫥窗、壓克力隔板、藥櫃與甜點櫃的玻璃；半透明、頂點色帶透明度，一次繪製）、門（醫院兩片自動門＝一個 InstancedMesh；
     咖啡館一扇木門），店裡的人（林醫師、護理師小晴、嵐姐）用居民的模型（buildNPCs），只在附近才畫。
     手機（LOW）：小東西（藥盒、杯子、甜點、地板木條）少放一半以上，圓柱面數減半（cylG），牌子圖集半解析度。
   - 碰撞：牆、櫃台、桌椅都是 addCol（方塊或圓）；門口淨寬 2.64／1.54 公尺（玩家半徑 0.35，不會卡住）。
     門沒有碰撞：人一靠近就打開（醫院是自動門、咖啡館的木門往裡推開，門鈴叮叮響）。
   - 原本的互動不變：醫院付診療費看醫生（hospitalAct）、咖啡館每天的小訂單（cafeAct）；改成對著櫃台後面的林醫師／嵐姐、或對著櫃台按 E，
     泡泡從他們頭上冒出來（roomWho）。存檔照舊（位置存在 S.pos，重新整理後還是站在店裡）。
   本地座標：原點＝門面正中央的地面，z＝0 是門面、往店裡是 −z（跟商店店頭一樣）；咖啡館正面朝北，整組轉 180°（ry＝π）。
   這個檔案在 game.js 之前載入：最上層只放函式與資料，用到的 game.js 全域（CZ、cAt、W、P、LOW…）都在函式被呼叫時才讀。
   ============================================================ */
const ROOMS = {
  // ix／iz：室內可以走的範圍（本地座標，牆的內面）；gh：一樓高；ch：室內天花板
  hospital: { id: 'hospital', x: -34, z: -14, ry: 0, w: 11, d: 12, h: 8, gh: 3.6, ch: 3.45, ix: [-5.2, 5.2], iz: [-11.7, -.2] },
  cafe: { id: 'cafe', x: -28, z: 24, ry: Math.PI, w: 13, d: 8, h: 6.5, gh: 3.25, ch: 3.1, ix: [-6.2, 6.2], iz: [-7.7, -.3] },
};
// it：兩個櫃台的互動點；boxes：碰撞方塊；seeK：準心「看得到」哪一區（狀態變了才切）；px／pz：上一格的位置（看有沒有瞬間移動）
const RMV = { atlas: null, signM: null, glassM: null, doors: [], inside: '', inT: 0, gT: {}, nk: -1, anim: false, stat: {}, npcOK: false, it: {}, boxes: [], seeK: -1, px: 1e9, pz: 1e9 };

/* ---------- 座標與碰撞 ---------- */
const rmXZ = (R, lx, lz) => R.ry ? [R.x - lx, R.z - lz] : [R.x + lx, R.z + lz]; // 本地 → 城市座標（相對 CITY）
// 玩家在這間店的本地座標：每格都會呼叫（兩扇門＋兩次 roomIn），寫進同一個兩格陣列 RL、不配置新陣列；要留著用的人自己複製
const RL = [0, 0];
const rmLocal = R => { const dx = P.x - CITY.x - R.x, dz = P.z - CITY.z - R.z; RL[0] = R.ry ? -dx : dx; RL[1] = R.ry ? -dz : dz; return RL; };
function roomIn(id, pad = 0) { const R = ROOMS[id]; if (!R || !P || !inCity()) return false; rmLocal(R); return RL[0] > R.ix[0] - pad && RL[0] < R.ix[1] + pad && RL[1] > R.iz[0] - pad && RL[1] < R.iz[1] + pad; }
// 碰撞方塊另外記一份（城市座標＋哪一間店），給 rmUnstick 檢查「人是不是卡在方塊裡」
function rmBox(R, x0, z0, x1, z1) { const [a, b] = rmXZ(R, x0, z0), [c, d] = rmXZ(R, x1, z1), bx = [CITY.x + Math.min(a, c), CITY.z + Math.min(b, d), CITY.x + Math.max(a, c), CITY.z + Math.max(b, d)]; RMV.boxes.push([bx, R]); return addCol({ box: bx }); }
function rmCirc(R, lx, lz, r) { const [a, b] = rmXZ(R, lx, lz); return addCol({ x: CITY.x + a, z: CITY.z + b, r }); }

/* ---------- 合併：帶透明度的頂點色（玻璃與門：框是不透明的 1、玻璃 0.12～0.22），一個網格一次繪製 ---------- */
function rmMerge(parts) {
  let n = 0; const gs = parts.map(([g0, c, m, a]) => { const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (m) g.applyMatrix4(m); g.computeVertexNormals(); n += g.attributes.position.count; return [g, new THREE.Color(c), a]; });
  const Pp = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 4); let o = 0;
  gs.forEach(([g, c, a]) => { const k = g.attributes.position.count; Pp.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (let i = 0; i < k; i++) C.set([c.r, c.g, c.b, a], (o + i) * 4); o += k; g.dispose(); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(Pp, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 4)); geo.computeBoundingSphere(); return geo;
}
// 玻璃材質：雙面、單趟（forceSinglePass，不會變成兩次繪製）、不寫深度（玻璃後面的東西照樣畫得出來）
function rmGlassM() {
  if (RMV.glassM) return RMV.glassM;
  const m = RMV.glassM = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .06, metalness: .12, emissive: '#fff3d6', emissiveIntensity: .04 });
  m.forceSinglePass = true; return m;
}

/* ---------- 牌子圖集：一張 1024×1280 畫布（LOW 半解析度），每間店的牌子合併成一個網格；手寫字型載入後整張重畫 ---------- */
const rmT = (g, s, x, y, px, col, o = {}) => { g.font = (o.wt || 700) + ' ' + px + 'px ' + (o.f || TC_FONT); g.fillStyle = col; g.textAlign = o.al || 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, o.mw || 2000); };
const rmRR = (g, x, y, w, h, r, fill, stroke, lw = 2) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
function rmCross(g, x, y, s, bg, fg) { rmRR(g, x - s / 2, y - s / 2, s, s, s * .22, bg); g.fillStyle = fg; g.fillRect(x - s * .13, y - s * .36, s * .26, s * .72); g.fillRect(x - s * .36, y - s * .13, s * .72, s * .26); }
function rmChalk(g, w, h) { g.fillStyle = '#26302a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${.015 + Math.random() * .03})`; g.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 1 + Math.random() * 3); } }
function rmSlime(g, x, y, r, col, eye = '#1c1917') { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, r * .78, 0, Math.PI, 0); g.lineTo(x + r, y + r * .3); g.quadraticCurveTo(x, y + r * .5, x - r, y + r * .3); g.fill(); g.fillStyle = eye; [-1, 1].forEach(s => { g.beginPath(); g.arc(x + s * r * .32, y - r * .08, r * .1, 0, PI2); g.fill(); }); g.fillStyle = 'rgba(251,113,133,.7)'; [-1, 1].forEach(s => { g.beginPath(); g.ellipse(x + s * r * .55, y + r * .12, r * .14, r * .08, 0, 0, PI2); g.fill(); }); }
const RM_ART = [
  // 醫院正面的主招牌（白底、紅十字、青綠色字）
  ['hMain', 512, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); rmCross(g, 70, h / 2, 84, '#ef4444', '#ffffff'); rmT(g, '月光醫院', 300, 52, 66, '#0f766e', { mw: 360 }); rmT(g, 'MOONLIGHT  HOSPITAL', 300, 102, 22, '#64748b', { f: 'system-ui,sans-serif', wt: 600 }); }],
  // 雨遮的前緣：門診入口
  ['hCanopy', 768, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#14b8a6'); gr.addColorStop(1, '#0d9488'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, 4, w, 2);
    rmCross(g, 36, h / 2, 36, '#ffffff', '#ef4444'); rmT(g, '門診・急診入口', 70, h / 2 + 1, 36, '#ffffff', { al: 'left' }); rmT(g, 'OUTPATIENT ・ EMERGENCY', w - 20, h / 2 + 2, 22, '#ccfbf1', { al: 'right', f: 'system-ui,sans-serif', wt: 600 }); }],
  // 轉角的直立招牌（兩面都貼）
  ['hBlade', 96, 288, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ef4444'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); rmCross(g, w / 2, 52, 56, '#ef4444', '#ffffff'); rmT(g, '醫', w / 2, 140, 62, '#dc2626'); rmT(g, '院', w / 2, 220, 62, '#dc2626'); }],
  ['hReg', 320, 72, (g, w, h) => { rmRR(g, 0, 0, w, h, 10, '#0f766e'); rmT(g, '掛號・批價', w / 2 - 14, h / 2 + 1, 38, '#ffffff'); g.fillStyle = '#5eead4'; g.beginPath(); g.moveTo(w - 40, 26); g.lineTo(w - 16, 26); g.lineTo(w - 28, 48); g.fill(); }],
  ['hQueue', 256, 80, (g, w, h) => { g.fillStyle = '#0b0f14'; g.fillRect(0, 0, w, h); rmT(g, '請', 30, h / 2, 26, '#fb923c'); rmT(g, '號', w - 30, h / 2, 26, '#fb923c'); g.shadowColor = '#ef4444'; g.shadowBlur = 12; rmT(g, '003', w / 2, h / 2 + 3, 56, '#ff4d4d', { f: '"Courier New",monospace' }); g.shadowBlur = 0; }],
  ['hExam', 256, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#14b8a6'; g.fillRect(0, 0, 12, h); rmT(g, '診療室', 112, h / 2 - 4, 32, '#0f766e'); rmT(g, 'EXAM ROOM', 112, h - 10, 13, '#64748b', { f: 'system-ui,sans-serif', wt: 600 }); g.fillStyle = '#f472b6'; g.beginPath(); g.arc(w - 30, h / 2, 12, 0, PI2); g.fill(); }],
  ['hPharm', 256, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#16a34a'; g.fillRect(0, 0, 12, h); rmT(g, '領藥處', 112, h / 2 - 4, 32, '#15803d'); rmT(g, 'PHARMACY', 112, h - 10, 13, '#64748b', { f: 'system-ui,sans-serif', wt: 600 }); rmCross(g, w - 30, h / 2, 26, '#16a34a', '#ffffff'); }],
  // 視力表：E 越來越小、朝不同方向
  ['hEye', 128, 192, (g, w, h) => { g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, w, h); g.fillStyle = '#111827'; let y = 22; [34, 24, 18, 13, 10, 8, 6].forEach((s, r) => { const n = Math.min(5, r + 1); for (let i = 0; i < n; i++) { g.save(); g.translate(w / 2 + (i - (n - 1) / 2) * s * 1.5, y); g.rotate(((r * 3 + i * 5) % 4) * Math.PI / 2); const u = s / 5; g.fillRect(-s / 2, -s / 2, u, s); for (let k = 0; k < 3; k++) g.fillRect(-s / 2, -s / 2 + k * 2 * u, s, u); g.restore(); } y += s * 1.15 + 6; }); g.fillStyle = '#ef4444'; g.fillRect(14, h - 36, w - 28, 2); }],
  ['hWash', 160, 224, (g, w, h) => { g.fillStyle = '#ecfeff'; g.fillRect(0, 0, w, h); g.fillStyle = '#0d9488'; g.fillRect(0, 0, w, 46); rmT(g, '勤洗手', w / 2, 24, 30, '#ffffff');
    rmSlime(g, w / 2, 112, 38, '#86efac'); g.strokeStyle = '#7dd3fc'; g.lineWidth = 2; [[40, 80, 9], [118, 74, 12], [128, 104, 7], [30, 116, 6], [100, 60, 6]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, PI2); g.stroke(); });
    rmT(g, '濕・搓・沖・捧・擦', w / 2, 170, 15, '#0f766e'); rmT(g, '飯前便後要洗手', w / 2, 194, 13, '#334155', { wt: 400 }); g.fillStyle = '#99f6e4'; g.fillRect(0, h - 8, w, 8); }],
  ['hWarm', 160, 224, (g, w, h) => { g.fillStyle = '#eff6ff'; g.fillRect(0, 0, w, h); g.fillStyle = '#2563eb'; g.fillRect(0, 0, w, 46); rmT(g, '保暖小叮嚀', w / 2, 24, 25, '#ffffff');
    g.strokeStyle = '#60a5fa'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { const a = i / 6 * PI2; g.beginPath(); g.moveTo(w / 2, 96); g.lineTo(w / 2 + Math.cos(a) * 30, 96 + Math.sin(a) * 30); g.stroke(); g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 18, 96 + Math.sin(a) * 18); g.lineTo(w / 2 + Math.cos(a + .5) * 26, 96 + Math.sin(a + .5) * 26); g.stroke(); }
    rmT(g, '雪原每次只能待', w / 2, 146, 15, '#1e3a8a'); rmT(g, '10 分鐘', w / 2, 168, 22, '#dc2626'); rmT(g, '凍僵了來找我們・診療費 ¥20', w / 2, 196, 11, '#334155', { wt: 400, mw: 150 }); }],
  // X 光燈箱：史萊姆沒有骨頭，只看得到一顆小愛心和吞下去的硬幣
  ['hXray', 192, 144, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 110); gr.addColorStop(0, '#22344d'); gr.addColorStop(1, '#070b14'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(207,232,255,.9)'; g.fillStyle = 'rgba(160,200,255,.18)'; g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, 86, 62, 50, 0, Math.PI, 0); g.lineTo(w / 2 + 62, 104); g.quadraticCurveTo(w / 2, 124, w / 2 - 62, 104); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,170,200,.85)'; g.beginPath(); g.moveTo(w / 2 - 8, 82); g.bezierCurveTo(w / 2 - 26, 66, w / 2 - 14, 54, w / 2 - 8, 66); g.bezierCurveTo(w / 2 - 2, 54, w / 2 + 10, 66, w / 2 - 8, 82); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2 + 22, 96, 9, 0, PI2); g.stroke(); rmT(g, 'R', 16, 16, 14, '#e2e8f0', { f: 'system-ui,sans-serif' }); rmT(g, '一切正常', w - 44, h - 14, 13, '#bae6fd'); }],
  ['hDoor', 192, 48, (g, w, h) => { rmRR(g, 0, 0, w, h, 22, '#16a34a'); rmT(g, '自動門', 62, h / 2 + 1, 24, '#ffffff'); rmT(g, 'AUTO DOOR', 148, h / 2 + 1, 14, '#dcfce7', { f: 'system-ui,sans-serif', wt: 600 }); }],
  ['hHours', 160, 112, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#0d9488'; g.fillRect(0, 0, w, 32); rmT(g, '門診時間', w / 2, 17, 20, '#ffffff'); rmT(g, '每天・全天候', w / 2, 56, 20, '#0f766e'); rmT(g, '凍僵、發抖請直接進來', w / 2, 88, 12, '#475569', { wt: 400 }); }],
  // 咖啡館：吧台後面的黑板菜單（手寫粉筆字）
  ['cMenu', 512, 224, (g, w, h) => { rmChalk(g, w, h); rmT(g, 'MENU', w / 2, 30, 38, '#f5f5f4', { f: ART_FONT }); g.strokeStyle = 'rgba(245,245,244,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 - 120, 54); g.lineTo(w / 2 + 120, 54); g.stroke();
    const L = [['拿鐵', '¥60'], ['美式咖啡', '¥45'], ['熱可可', '¥55'], ['抹茶拿鐵', '¥65']], Rr = [['史萊姆鬆餅', '¥80'], ['月光起司蛋糕', '¥70'], ['草莓塔', '¥75'], ['今日甜點', '¥70']];
    [[L, 30, '#fde68a'], [Rr, 270, '#fbcfe8']].forEach(([list, x0, pc]) => list.forEach(([a, b], i) => { rmT(g, a, x0, 82 + i * 34, 24, '#f5f5f4', { al: 'left', f: ART_FONT, wt: 400 }); rmT(g, b, x0 + 212, 82 + i * 34, 22, pc, { al: 'right', f: ART_FONT }); }));
    // 冒熱氣的小杯子畫在標題兩側（標題底線的兩端外面），不壓到第四排的價錢與品名
    g.strokeStyle = '#f5f5f4'; g.lineWidth = 2; [w / 2 - 98, w / 2 + 86].forEach(cx => { g.strokeRect(cx - 12, 30, 22, 18); g.beginPath(); g.arc(cx + 12, 39, 6, -1.4, 1.4); g.stroke(); [0, 8].forEach(dx => { g.beginPath(); g.moveTo(cx - 6 + dx, 25); g.quadraticCurveTo(cx - 1 + dx, 19, cx - 6 + dx, 13); g.stroke(); }); }); }],
  ['cOpen', 128, 64, (g, w, h) => { rmRR(g, 0, 0, w, h, 10, '#a0703f', '#5b3a29', 5); rmT(g, 'OPEN', w / 2, 26, 30, '#fff7ed', { f: 'system-ui,sans-serif', wt: 800 }); rmT(g, '營業中', w / 2, 50, 15, '#fde68a'); }],
  ['cBoard', 160, 256, (g, w, h) => { rmChalk(g, w, h); rmT(g, '今日推薦', w / 2, 30, 24, '#fde68a', { f: ART_FONT }); g.strokeStyle = '#f5f5f4'; g.lineWidth = 3; g.strokeRect(w / 2 - 26, 72, 44, 40); g.beginPath(); g.arc(w / 2 + 20, 92, 11, -1.3, 1.3); g.stroke(); [0, 14].forEach(dx => { g.beginPath(); g.moveTo(w / 2 - 14 + dx, 64); g.quadraticCurveTo(w / 2 - 6 + dx, 56, w / 2 - 14 + dx, 46); g.stroke(); });
    rmT(g, '熱可可', w / 2, 148, 32, '#f5f5f4', { f: ART_FONT }); rmT(g, '¥55', w / 2, 186, 28, '#fbcfe8', { f: ART_FONT }); rmT(g, '進來坐坐～', w / 2, 226, 19, '#f5f5f4', { f: ART_FONT, wt: 400 }); }],
  ['cArt1', 160, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#312e81'); gr.addColorStop(.6, '#f9a8d4'); gr.addColorStop(1, '#fde68a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fef9c3'; g.beginPath(); g.arc(118, 30, 14, 0, PI2); g.fill(); g.fillStyle = '#4c9a45'; g.beginPath(); g.moveTo(0, 96); g.quadraticCurveTo(50, 60, 100, 92); g.quadraticCurveTo(130, 76, w, 88); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = '#3f8538'; g.beginPath(); g.moveTo(0, 112); g.quadraticCurveTo(70, 88, w, 110); g.lineTo(w, h); g.lineTo(0, h); g.fill(); rmSlime(g, 60, 102, 12, '#a3f7b5'); }],
  ['cArt2', 128, 160, (g, w, h) => { g.fillStyle = '#c99a6b'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(90,50,20,.18)'; for (let y = 6; y < h; y += 14) g.fillRect(0, y, w, 3); // 木桌上的一杯拿鐵（從上面看）
    const cx = w / 2 - 6, cy = h / 2; g.fillStyle = '#f5efe6'; g.beginPath(); g.arc(cx, cy, 52, 0, PI2); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, 42, 0, PI2); g.fill(); g.fillRect(cx + 38, cy - 7, 22, 14);
    g.fillStyle = '#9a6034'; g.beginPath(); g.arc(cx, cy, 35, 0, PI2); g.fill(); g.fillStyle = '#fbf3e4'; const s = 20; g.beginPath(); g.moveTo(cx, cy + s * .9); g.bezierCurveTo(cx - s * 1.4, cy - s * .1, cx - s * .6, cy - s * 1.1, cx, cy - s * .35); g.bezierCurveTo(cx + s * .6, cy - s * 1.1, cx + s * 1.4, cy - s * .1, cx, cy + s * .9); g.fill();
    g.strokeStyle = '#fbf3e4'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy + s * .9); g.lineTo(cx, cy + 30); g.stroke(); }],
  ['cTent', 128, 64, (g, w, h) => { rmRR(g, 0, 0, w, h, 6, '#fff7ed', '#b45309', 3); rmT(g, '今日甜點', w / 2, 24, 24, '#7c2d12'); rmT(g, '草莓鮮奶油蛋糕', w / 2, 48, 13, '#db2777', { wt: 400 }); }],
  ['cHours', 176, 96, (g, w, h) => { rmRR(g, 0, 0, w, h, 8, '#3b2618'); rmT(g, '營業時間', w / 2, 22, 19, '#fde7b0'); rmT(g, '08:00 – 21:00', w / 2, 52, 22, '#ffffff', { f: 'system-ui,sans-serif' }); rmT(g, '每天營業・歡迎光臨', w / 2, 78, 13, '#fde7b0', { wt: 400 }); }],
];
function rmAtlas() {
  if (RMV.atlas) return RMV.atlas;
  const AW = 1024, AH = 1280, sc = LOW ? .5 : 1, cv = document.createElement('canvas'); cv.width = AW * sc; cv.height = AH * sc;
  const g = cv.getContext('2d'), cells = {}; let x = 0, y = 0, rh = 0;
  const paint = c => { g.save(); g.scale(sc, sc); g.translate(c.px, c.py); g.beginPath(); g.rect(0, 0, c.w, c.h); g.clip(); g.clearRect(0, 0, c.w, c.h); try { c.draw(g, c.w, c.h); } catch (e) { } g.restore(); };
  for (const [id, w, h, draw] of RM_ART) { if (x + w > AW) { x = 0; y += rh; rh = 0; } if (y + h > AH) console.warn('醫院／咖啡館的牌子圖集放不下了：' + id); const c = { px: x, py: y, w, h, draw, uv: [(x + 1.5) / AW, 1 - (y + h - 1.5) / AH, (w - 3) / AW, (h - 3) / AH] }; cells[id] = c; x += w; rh = Math.max(rh, h); paint(c); }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  RMV.signM = new THREE.MeshStandardMaterial({ map: tx, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: .3, roughness: .7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const A = RMV.atlas = { cv, cells, tx, redraw: () => { Object.values(cells).forEach(paint); tx.needsUpdate = true; } };
  try { if (document.fonts) Promise.all(['700 32px "LXGW WenKai TC"', '400 32px "Slime Hand"'].map(f => document.fonts.load(f, '月'))).then(() => A.redraw(), () => { }); } catch (e) { }
  return A;
}

/* ---------- 一間店的建造工具：本地座標的方塊／零件（分別進外殼、室內、夜燈清單）、牌子、玻璃、碰撞 ---------- */
function rmKit(R, g) {
  const K = cAt(R.x, R.z, R.ry), m0 = M4(R.x, 0, R.z, 0, R.ry, 0), at = m => m0.clone().multiply(m), sign = [], glass = [], n0 = {};
  ['det', 'shopIn', 'glow', 'wood', 'glass', 'sign'].forEach(L => { n0[L] = CZ[L].length; });
  const L = layer => (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => K.B(w, h, d, c, x, y, z, rx, ry, rz, layer);
  const k = { K, at, d: L('det'), i: L('shopIn'), gw: L('glow'), wd: L('wood'),
    p: (geo, c, m, layer = 'shopIn') => K.P(geo, c, m, layer),
    gl: (w, h, x, y, z, ry = 0, c = '#d8eef5', a = .18, rx = 0) => glass.push([UPLN, c, at(M4(x, y, z, rx, ry, 0, w, h, 1)), a]), // 玻璃（雙面）
    gp: (geo, c, m, a = 1) => glass.push([geo, c, at(m), a]), // 玻璃網格裡的不透明零件（框）
    s: (id, w, x, y, z, ry = 0, rx = 0) => { const c = RMV.atlas.cells[id], h = w * c.h / c.w, p = UPLN.clone(), uv = p.attributes.uv, [u0, v0, du, dv] = c.uv; for (let n = 0; n < uv.count; n++) uv.setXY(n, u0 + uv.getX(n) * du, v0 + uv.getY(n) * dv); sign.push(p.applyMatrix4(at(M4(x, y, z, rx, ry, 0, w, h, 1)))); },
    box: (x0, z0, x1, z1) => rmBox(R, x0, z0, x1, z1), circ: (x, z, r) => rmCirc(R, x, z, r),
    done() { // 牌子、玻璃各合併成一個網格（不投影）；量一下這間店加了多少三角形（給效能報告）
      const st = RMV.stat[R.id] = { tris: 0, signTris: sign.length * 2, glassParts: glass.length };
      Object.keys(n0).forEach(L => CZ[L].slice(n0[L]).forEach(p => { const geo = p[0] || p, ix = geo.index; st.tris += (ix ? ix.count : geo.attributes.position.count) / 3; }));
      if (sign.length) { const m = mesh(mergeUV(sign), RMV.signM, 0, 0, 0, g); m.receiveShadow = false; m.userData.room = R.id; }
      if (glass.length) { const m = mesh(rmMerge(glass), rmGlassM(), 0, 0, 0, g); m.renderOrder = 1; m.userData.room = R.id; }
    } };
  return k;
}
// 內牆：腰板＋上半段＋扶手／腰帶（貼在結構牆的內面，往內 1 公分，不會閃）
function rmLining(k, len, x, z, ry, ch, low, up, rail, lowH = 1) { k.i(len, lowH, .02, low, x, lowH / 2, z, 0, ry); k.i(len, ch - lowH, .02, up, x, lowH + (ch - lowH) / 2, z, 0, ry); k.i(len, .06, .05, rail, x, lowH, z, 0, ry); }
// 盆栽：盆子、土、幾團葉子
function rmPlant(k, x, z, s = 1, pot = '#f1ede6', layer = 'shopIn') {
  k.p(cylG(.26 * s, .2 * s, .5 * s, 10), pot, M4(x, .25 * s, z), layer); k.p(cylG(.24 * s, .24 * s, .03, 10), '#5b4636', M4(x, .49 * s, z), layer);
  for (let q = 0; q < (LOW ? 3 : 6); q++) { const a = q * 2.1; k.p(blobG(.26 * s, q + 2), ['#3f8538', '#4c9a45', '#5fae4f'][q % 3], M4(x + Math.cos(a) * .16 * s, (.72 + q * .1) * s, z + Math.sin(a) * .16 * s, 0, a, 0, 1, 1.25, 1), layer); }
}

/* ---------- 醫院（取代原本 shop('hospital')：實心大樓＋門口一塊點擊範圍） ----------
   一樓：正面兩片玻璃帷幕、中間自動門、門口有雨遮與兩根柱子；二樓以上：主招牌、兩扇窗、紅十字、轉角直立招牌、樓頂設備。
   室內：前半是大廳（左邊兩排候診椅、右邊 L 形掛號櫃台與藥櫃、林醫師站在櫃台後面、號碼機、飲水機），
   中間一道隔牆（門洞掛半拉的布簾、上面「診療室」），後半是診療室（病床與床簾、點滴架、醫師桌、X 光燈箱、視力表、洗手台、體重計） */
function roomHospital(g) {
  const R = ROOMS.hospital, k = (rmAtlas(), rmKit(R, g)), { d, i, gw } = k, W2 = R.w / 2, GH = R.gh, CH = R.ch;
  const wall = '#f3f6f8', trim = '#dfe6ec', teal = '#14b8a6', alu = '#9aa8b6', mint = '#d5f3ec', rail = '#cfa77a', stone = '#a3adb8';
  // ── 外殼：二樓以上是實心量體，一樓三面牆（牆厚 0.3）
  d(R.w, R.h - GH, R.d, wall, 0, (R.h + GH) / 2, -R.d / 2);
  [-1, 1].forEach(s => d(.3, GH, R.d, wall, s * (W2 - .15), GH / 2, -R.d / 2)); d(R.w - .6, GH, .3, wall, 0, GH / 2, -R.d + .15);
  [-1, 1].forEach(s => { d(.7, GH + .36, .5, '#e9eef2', s * (W2 - .35), (GH + .36) / 2, -.05); d(.76, .5, .56, stone, s * (W2 - .35), .25, -.05); }); // 轉角壁柱＋石砌勒腳
  // 正面兩片玻璃帷幕：勒腳、上下框、橫樑、直櫺；玻璃在玻璃網格
  [-1, 1].forEach(s => { const cx = s * 3.14, bw = 3.32;
    d(bw, .45, .3, stone, cx, .225, -.1); d(bw, .1, .16, alu, cx, .5, -.05); d(bw, .1, .16, alu, cx, GH - .28, -.05); d(bw, .08, .14, alu, cx, 2.75, -.05); d(bw, .25, .3, '#e9eef2', cx, GH - .105, -.12);
    for (let n = 0; n <= 3; n++) d(.08, 2.72, .16, alu, cx - bw / 2 + .04 + n * (bw - .08) / 3, 1.91, -.05);
    k.gl(bw - .1, 2.72, cx, 1.91, -.05, 0, '#d6eef6', .17); });
  // 自動門的門框：兩根立柱、門楣（裡面是門機）、門檻
  [-1, 1].forEach(s => d(.16, 3.0, .26, alu, s * 1.4, 1.5, -.08)); d(3.12, .34, .34, '#d4dce4', 0, 3.17, -.12); d(3.12, .26, .3, '#e9eef2', 0, 3.47, -.12); d(2.8, .02, .32, '#64748b', 0, .01, -.12);
  k.s('hDoor', .7, -2.35, 1.35, .04); k.s('hHours', .5, 2.4, 1.45, .04); // 玻璃上的貼紙：自動門、門診時間（外面看得到）
  // 腰帶（一、二樓之間）、主招牌、兩扇窗、紅十字（夜燈）
  d(R.w + .24, .36, .34, teal, 0, GH + .18, .02); d(R.w + .24, .07, .36, '#ffffff', 0, GH + .395, .02);
  d(4.5, 1.2, .14, '#ffffff', 0, 4.95, .07); d(4.62, .07, .2, teal, 0, 5.58, .07); d(4.62, .07, .2, teal, 0, 4.32, .07); k.s('hMain', 4.3, 0, 4.95, .145);
  [-1, 1].forEach(s => { const cx = s * 3.62, cy = 5.35;
    d(2.26, .12, .3, trim, cx, cy + 1.06, .08); d(2.4, .1, .42, '#cfd8e0', cx, cy - 1.06, .12); [-1, 1].forEach(t => d(.12, 2.2, .26, trim, cx + t * 1.07, cy, .06));
    k.K.Q(2.0, 2.0, cx, cy, .005); d(.06, 2.0, .06, alu, cx, cy, .03); d(2.0, .06, .06, alu, cx, cy + .4, .03); });
  d(1.7, 1.7, .1, teal, 0, 6.88, .03); d(1.56, 1.56, .14, '#ffffff', 0, 6.88, .07); k.gw(.46, 1.22, .2, '#ef4444', 0, 6.88, .2); k.gw(1.22, .46, .2, '#ef4444', 0, 6.88, .2);
  // 側面二樓的窗（東西兩面各兩扇）
  [-1, 1].forEach(s => [-3.4, -8.4].forEach(z => { k.K.Q(1.6, 1.8, s * (W2 + .005), 5.4, z, s * Math.PI / 2); d(.14, .1, 1.9, '#cfd8e0', s * (W2 + .05), 4.45, z); d(.1, .1, 1.8, trim, s * (W2 + .03), 6.35, z); }));
  // 樓頂：簷口、女兒牆、冷氣主機、水塔（手機省略設備）
  d(R.w + .3, .22, R.d + .3, trim, 0, R.h + .11, -R.d / 2);
  [[R.w + .3, .18, 0, .07], [R.w + .3, .18, 0, -R.d - .07]].forEach(([w, t, x, z]) => d(w, .55, t, trim, x, R.h + .5, z)); [-1, 1].forEach(s => d(.18, .55, R.d + .3, trim, s * (W2 + .06), R.h + .5, -R.d / 2));
  if (!LOW) { [-2.6, -1].forEach((x, n) => { d(1.1, .8, .8, '#cbd5e1', x - 1, R.h + .62, -8.5 + n * .2); k.p(cylG(.3, .3, .03, 12), '#475569', M4(x - 1, R.h + 1.03, -8.5 + n * .2), 'det'); });
    k.p(cylG(.7, .7, 1.3, 12), '#e2e8f0', M4(2.6, R.h + 1.45, -9), 'det'); [-1, 1].forEach(a => [-1, 1].forEach(b => d(.08, .8, .08, '#64748b', 2.6 + a * .45, R.h + .4, -9 + b * .45))); }
  // 轉角的直立招牌（往街上伸出來，兩面都有字）
  { const bx = W2 - .35; d(.18, 2.84, 1.04, '#ffffff', bx, 5.6, .95); k.gw(.2, .06, 1.08, '#ef4444', bx, 7.04, .95); k.gw(.2, .06, 1.08, '#ef4444', bx, 4.16, .95); [6.7, 4.5].forEach(y => d(.08, .08, .5, alu, bx, y, .25));
    [-1, 1].forEach(s => k.s('hBlade', .9, bx + s * .095, 5.6, .95, s * Math.PI / 2)); }
  // 門口的雨遮：平板、青綠色飾邊（前緣寫「門診・急診入口」）、兩根圓柱、底下三盞崁燈
  { const cy = 3.06; d(4.8, .2, 3.3, '#f8fafc', 0, cy + .1, 1.65); d(4.9, .42, .1, teal, 0, cy + .05, 3.32); [-1, 1].forEach(s => d(.1, .42, 3.3, teal, s * 2.45, cy + .05, 1.65));
    k.s('hCanopy', 4.1, 0, cy + .05, 3.376);
    [-1, 1].forEach(s => { k.p(cylG(.13, .13, cy, 12), '#e5e9ee', M4(s * 2.15, cy / 2, 3.0), 'det'); k.p(cylG(.2, .2, .14, 12), stone, M4(s * 2.15, .07, 3.0), 'det'); k.p(cylG(.18, .14, .12, 12), trim, M4(s * 2.15, cy - .06, 3.0), 'det'); k.circ(s * 2.15, 3.0, .2); });
    [[-1.2, 1.3], [1.2, 1.3], [0, 2.4]].forEach(([x, z]) => k.p(cylG(.15, .15, .03, 12), '#fffbe8', M4(x, cy - .015, z), 'glow')); }
  // 門外：踏墊、兩個花台（矮灌木與小花）
  d(2.4, .012, .9, '#3f4a57', 0, .006, .55);
  [-1, 1].forEach(s => { const x = s * 3.55, z = .85; d(1.9, .55, .6, '#b8c0c8', x, .275, z); d(1.8, .04, .5, '#5b4636', x, .54, z);
    k.p(blobG(.42, 3 + s), '#4c9a45', M4(x - .45, .78, z, 0, 0, 0, 1.15, .8, .9), 'det'); k.p(blobG(.38, 6 + s), '#5fae4f', M4(x + .45, .74, z, 0, 1, 0, 1.15, .8, .9), 'det');
    if (!LOW) for (let n = 0; n < 6; n++) k.p(sphG(.06, 6, 4), ['#f472b6', '#fde047', '#ffffff'][n % 3], M4(x - .7 + n * .28, .95 + (n % 2) * .08, z + (n % 3 - 1) * .12), 'det');
    k.box(x - .95, z - .3, x + .95, z + .3); });
  // ── 室內：地板（牆邊深色收邊、兩條引導線：青綠＝掛號、粉紅＝診療室）、天花板與燈板、內牆
  const IX = W2 - .3, IZ0 = -R.d + .3, IZ1 = -.15, ID = IZ1 - IZ0, IZc = (IZ0 + IZ1) / 2;
  i(IX * 2, .02, ID, '#dfe8eb', 0, .012, IZc); i(IX * 2, .022, .2, '#b9c8ce', 0, .013, IZ0 + .1); [-1, 1].forEach(s => i(.2, .022, ID, '#b9c8ce', s * (IX - .1), .013, IZc));
  i(.1, .026, 3.8, teal, .35, .014, -2.4); i(1.5, .026, .1, teal, 1.05, .014, -4.25); i(.1, .026, 7.0, '#f472b6', -.35, .014, -4.05);
  i(IX * 2, .02, ID, '#eef3f6', 0, CH, IZc); [[-2.7, -2.4], [-2.7, -5.4], [.6, -3.6], [-2.7, -9.6], [2.4, -9.6]].forEach(([x, z]) => { gw(1.2, .03, .6, '#fdfdf6', x, CH - .02, z); i(1.3, .02, .7, '#dbe3ea', x, CH - .005, z); });
  [-1, 1].forEach(s => rmLining(k, ID, s * (IX - .01), IZc, Math.PI / 2, CH, mint, '#eef3f6', rail)); rmLining(k, IX * 2, 0, IZ0 + .01, 0, CH, mint, '#eef3f6', rail);
  i(2.2, .012, 1.1, '#475569', 0, .028, -.85); // 門內踏墊
  // 候診區：兩排連座椅（面向櫃台）、雜誌桌、海報、大盆栽
  const seats = (x, z0, n) => { i(.06, .06, n * .62, '#94a3b8', x, .36, z0 - (n - 1) * .31); [z0 + .2, z0 - (n - 1) * .62 - .2].forEach(z => { i(.05, .36, .05, '#94a3b8', x, .18, z); i(.4, .03, .05, '#94a3b8', x, .015, z); });
    for (let q = 0; q < n; q++) { const z = z0 - q * .62, c = q % 2 ? '#2dd4bf' : '#5eead4'; i(.46, .07, .5, c, x, .45, z); i(.07, .5, .5, c, x - .25, .74, z, 0, 0, .12); if (!LOW || q === 0) i(.38, .035, .045, '#64748b', x + .02, .64, z - .31); } };
  seats(-3.2, -1.75, 5); seats(-4.72, -1.75, 5); k.box(-IX, -4.5, -2.92, -1.45);
  i(.5, .44, .5, '#d8b98a', -4.0, .22, -4.95); i(.3, .02, .22, '#f472b6', -4.0, .45, -4.95, 0, .3); i(.28, .02, .2, '#60a5fa', -3.98, .47, -4.9, 0, -.2); k.box(-4.3, -5.25, -3.7, -4.5);
  k.s('hWash', .5, -IX + .03, 1.72, -2.3, Math.PI / 2); k.s('hWarm', .5, -IX + .03, 1.72, -3.5, Math.PI / 2);
  rmPlant(k, -4.6, -.85, 1.25); k.circ(-4.6, -.85, .38);
  // 號碼機（掛號前先抽號碼牌）
  i(.42, 1.15, .36, '#e2e8f0', 1.5, .575, -2.0); i(.44, .06, .38, '#14b8a6', 1.5, 1.18, -2.0); gw(.3, .16, .02, '#bfe3ff', 1.5, 1.0, -1.81); gw(.09, .09, .03, '#ef4444', 1.5, .8, -1.81); i(.2, .02, .03, '#334155', 1.5, .66, -1.81); k.circ(1.5, -2.0, .3);
  // 掛號櫃台（L 形）：白色櫃身、青綠色面板、木頭檯面（往外多伸一點當填單的地方）、壓克力隔板、螢幕、服務鈴；吊在天花板的「掛號・批價」
  i(.7, 1.0, 4.0, '#f8fafc', 2.5, .5, -4.4); i(.02, .72, 3.9, teal, 2.14, .5, -4.4); i(.66, .08, 3.96, '#64748b', 2.52, .04, -4.4); i(.98, .06, 4.1, '#d8b98a', 2.39, 1.03, -4.4);
  [-2.4, -6.4].forEach(z => { i(2.35, 1.0, .5, '#f8fafc', 4.02, .5, z); i(2.37, .05, .54, '#d8b98a', 4.02, 1.025, z); });
  // 壓克力隔板：矮一點（頂在 1.5 公尺，林醫師的眼睛、眼鏡在上面露出來），只有兩端的立柱（中間那根會把站在櫃台正中間的他切成兩半）
  k.gl(3.5, .45, 2.3, 1.28, -4.4, Math.PI / 2, '#e8f6fb', .13); i(.03, .03, 3.5, alu, 2.3, 1.5, -4.4); [-2.7, -6.1].forEach(z => i(.03, .48, .03, alu, 2.3, 1.29, z));
  i(.04, .3, .5, '#1f2937', 2.5, 1.3, -3.4); gw(.005, .26, .44, '#bfe3ff', 2.523, 1.3, -3.4); i(.06, .12, .06, '#334155', 2.5, 1.12, -3.4); i(.14, .015, .42, '#334155', 2.72, 1.068, -3.4);
  k.p(cylG(.07, .08, .03, 10), '#d4d4d8', M4(2.05, 1.075, -5.3)); k.p(sphG(.06, 8, 4), '#e5e7eb', M4(2.05, 1.1, -5.3, 0, 0, 0, 1, .7, 1));
  k.p(cylG(.035, .035, .14, 8), '#e0f2fe', M4(2.05, 1.13, -5.75)); i(.1, .1, .2, '#f472b6', 2.04, 1.11, -2.9); i(.1, .12, .1, '#fde68a', 2.04, 1.12, -3.2);
  i(.02, .44, .02, alu, 2.4, CH - .22, -2.2); i(.02, .44, .02, alu, 4.7, CH - .22, -2.2); i(2.7, .64, .06, '#0f766e', 3.55, 2.78, -2.2); k.s('hReg', 2.6, 3.55, 2.78, -2.164);
  // 藥櫃（東牆，林醫師身後）：下層抽屜、上層玻璃門、四層藥盒與藥瓶；上面「領藥處」
  { const cz = -4.4, cw = 3.2; i(.45, .95, cw, '#e2e8f0', 4.97, .475, cz); for (let q = 0; q < 4; q++) { i(.02, .38, .72, '#cbd5e1', 4.74, .48, cz - 1.2 + q * .8); i(.03, .03, .2, alu, 4.72, .58, cz - 1.2 + q * .8); }
    i(.02, 1.4, cw, '#f1f5f9', 5.18, 1.7, cz); i(.42, .05, cw, '#e2e8f0', 4.99, 2.42, cz); [-1, 1].forEach(s => i(.42, 1.45, .04, '#e2e8f0', 4.99, 1.7, cz + s * cw / 2));
    const rd = seeded(41), pal = ['#f87171', '#60a5fa', '#fbbf24', '#34d399', '#f9a8d4', '#ffffff', '#a78bfa', '#fb923c'];
    [1.0, 1.36, 1.72, 2.08].forEach(y => { i(.4, .03, cw - .06, '#e2e8f0', 4.99, y - .015, cz); for (let z = cz - cw / 2 + .12; z < cz + cw / 2 - .12;) { const bw = .1 + rd() * .1, bh = .1 + rd() * .14; if (!LOW || rd() < .5) { if (rd() < .25) k.p(cylG(.04, .045, bh, 8), rd() < .5 ? '#d97706' : '#f8fafc', M4(4.95, y + bh / 2, z + bw / 2)); else i(.22, bh, bw - .015, pal[(rd() * pal.length) | 0], 4.98, y + bh / 2, z + bw / 2); } z += bw; } });
    k.gl(cw - .06, 1.36, 4.77, 1.72, cz, -Math.PI / 2, '#eef8fb', .12); i(.03, 1.38, .03, alu, 4.77, 1.72, cz); k.s('hPharm', 1.2, 4.75, 2.68, cz, -Math.PI / 2); }
  // 飲水機與紙杯、門口另一盆植物
  i(.36, 1.0, .36, '#f8fafc', 4.75, .5, -1.6); k.p(cylG(.15, .15, .42, 10), '#bae6fd', M4(4.75, 1.22, -1.6)); i(.04, .05, .04, '#ef4444', 4.55, .82, -1.68); i(.04, .05, .04, '#3b82f6', 4.55, .82, -1.52); i(.2, .02, .26, '#94a3b8', 4.62, .62, -1.6); k.p(cylG(.05, .05, .3, 8), '#e5e7eb', M4(4.98, .75, -1.33));
  k.circ(4.75, -1.6, .3); rmPlant(k, 4.62, -.62, .9); k.circ(4.62, -.62, .3);
  // 隔牆（z＝−7.6）：中間 2 公尺的門洞、青綠色門框、半拉的布簾；大廳那面掛「診療室」和叫號燈
  const PZ = -7.6;
  [-1, 1].forEach(s => { i(4.2, CH, .2, '#eef3f6', s * 3.1, CH / 2, PZ); i(4.2, 1.0, .24, mint, s * 3.1, .5, PZ); i(4.2, .06, .3, rail, s * 3.1, 1.0, PZ); i(.12, 2.5, .28, teal, s * 1.0, 1.25, PZ); });
  i(2.0, CH - 2.5, .2, '#eef3f6', 0, (CH + 2.5) / 2, PZ); i(2.12, .12, .28, teal, 0, 2.5, PZ); k.s('hExam', 1.25, 0, 2.93, PZ + .105);
  i(1.2, .42, .08, '#111827', 3.2, 2.72, PZ + .14); k.s('hQueue', 1.1, 3.2, 2.72, PZ + .185);
  i(2.0, .03, .04, alu, 0, 2.4, PZ - .16); for (let n = 0; n < (LOW ? 4 : 7); n++) i(.15, 2.0, .02, n % 2 ? '#a5f3fc' : '#8fe3ef', .3 + n * .1, 1.38, PZ - .16 + (n % 2 ? .04 : -.04), 0, n % 2 ? .7 : -.7);
  k.box(-IX, PZ - .12, -1.0, PZ + .12); k.box(1.0, PZ - .12, IX, PZ + .12); k.box(.25, PZ - .26, 1.0, PZ - .06); // 布簾收起來的那一疊也擋人（不會穿過布）
  // 診療室：病床（床架、床墊、枕頭、藍色被子、床頭板、輪子）、床簾（ㄇ字軌道，半拉）、點滴架、床邊櫃
  { const bx = -4.45, bz = -10.35; i(1.0, .1, 2.1, '#cbd5e1', bx, .55, bz); i(.92, .14, 2.0, '#f8fafc', bx, .67, bz); i(.95, .05, 1.1, '#93c5fd', bx, .755, bz + .5); i(.96, .051, .14, '#bfdbfe', bx, .757, bz - .02); i(.7, .12, .38, '#ffffff', bx, .8, bz - .76);
    i(1.0, .62, .06, '#5eead4', bx, .86, bz - 1.07); i(1.0, .45, .06, '#5eead4', bx, .76, bz + 1.07); i(.03, .18, .9, alu, bx + .52, .86, bz - .2);
    [-1, 1].forEach(a => [-1, 1].forEach(b => { i(.05, .48, .05, alu, bx + a * .44, .26, bz + b * .95); k.p(cylG(.05, .05, .04, 8), '#334155', M4(bx + a * .44, .05, bz + b * .95, 0, 0, Math.PI / 2)); }));
    i(.4, .55, .4, '#f1f5f9', -3.55, .275, -8.95); i(.42, .03, .42, '#d8b98a', -3.55, .565, -8.95); i(.16, .08, .1, '#f9a8d4', -3.55, .62, -8.95); k.p(cylG(.035, .03, .1, 8), '#bae6fd', M4(-3.45, .63, -8.85));
    k.p(cylG(.015, .015, 1.85, 6), alu, M4(-3.55, .95, -11.1)); [0, 1].forEach(r => i(.5, .03, .04, '#64748b', -3.55, .03, -11.1, 0, r * Math.PI / 2)); i(.22, .015, .015, alu, -3.55, 1.86, -11.1); i(.13, .2, .04, '#e0f2fe', -3.48, 1.7, -11.1); i(.01, .8, .01, '#e0f2fe', -3.5, 1.2, -10.9, .3);
    i(.03, .03, 2.95, alu, -3.0, 2.45, -10.225); i(2.2, .03, .03, alu, -4.1, 2.45, -8.75);
    for (let n = 0; n < (LOW ? 4 : 8); n++) i(.2, 2.05, .02, n % 2 ? '#bae6fd' : '#a5d8f3', -5.05 + n * .12, 1.4, -8.75 + (n % 2 ? .05 : -.05), 0, n % 2 ? .75 : -.75);
    for (let n = 0; n < (LOW ? 3 : 6); n++) i(.02, 2.05, .2, n % 2 ? '#bae6fd' : '#a5d8f3', -3.0 + (n % 2 ? .05 : -.05), 1.4, -11.5 + n * .12, 0, n % 2 ? .75 : -.75);
    k.box(-IX, -11.7, -3.3, -8.7); k.box(-3.3, -11.7, -2.85, -10.7); }
  // 醫師桌（螢幕、鍵盤、聽診器、壓舌板罐、小史萊姆玩偶）、旋轉椅、病人圓凳、X 光燈箱、視力表、洗手台與鏡子、體重計、屏風
  { const dx = 4.25, dz = -9.0; i(1.5, .05, .75, '#d8b98a', dx, .76, dz); i(.04, .74, .7, '#e2e8f0', dx - .72, .37, dz); i(.45, .7, .7, '#e2e8f0', dx + .5, .36, dz);
    i(.5, .32, .04, '#1f2937', dx + .1, 1.0, dz - .25); gw(.46, .28, .005, '#bfe3ff', dx + .1, 1.0, dz - .228); i(.08, .1, .08, '#334155', dx + .1, .83, dz - .26); i(.42, .02, .14, '#334155', dx + .1, .795, dz + .05);
    k.p(geoC('rm:steth', () => new THREE.TorusGeometry(.09, .012, 5, 14)), '#334155', M4(dx - .4, .79, dz + .1, Math.PI / 2)); k.p(cylG(.03, .03, .02, 10), '#cbd5e1', M4(dx - .3, .795, dz + .2));
    k.p(cylG(.04, .04, .14, 8), '#e0f2fe', M4(dx - .55, .85, dz - .2)); for (let n = 0; n < 4; n++) i(.012, .12, .005, '#d8b98a', dx - .56 + n * .01, .92, dz - .2, 0, 0, (n - 1.5) * .12);
    k.p(sphG(.07, 8, 6), '#86efac', M4(dx + .55, .83, dz + .15, 0, 0, 0, 1, .8, 1)); [-1, 1].forEach(s => k.p(sphG(.012, 4, 3), '#1c1917', M4(dx + .55 + s * .025, .845, dz + .21)));
    i(.46, .07, .46, '#1e3a8a', dx, .48, dz + .62); i(.46, .5, .07, '#1e3a8a', dx, .78, dz + .86); k.p(cylG(.03, .03, .4, 6), '#334155', M4(dx, .25, dz + .62)); [0, 1].forEach(r => i(.5, .03, .05, '#334155', dx, .04, dz + .62, 0, r * Math.PI / 2 + .4));
    k.p(cylG(.18, .18, .06, 12), '#5eead4', M4(dx - 1.1, .48, dz + .35)); k.p(cylG(.03, .03, .45, 6), alu, M4(dx - 1.1, .23, dz + .35)); i(.4, .03, .05, '#64748b', dx - 1.1, .02, dz + .35);
    k.box(dx - .78, dz - .4, IX, dz + .4); k.circ(dx, dz + .7, .3); k.circ(dx - 1.1, dz + .35, .22);
    gw(.04, .74, 1.0, '#f5fbff', IX - .03, 1.75, -10.6); i(.05, .82, 1.08, '#94a3b8', IX - .01, 1.75, -10.6); k.s('hXray', .95, IX - .055, 1.75, -10.6, -Math.PI / 2);
    i(.6, .9, .03, '#ffffff', 1.4, 1.6, IZ0 + .02); k.s('hEye', .52, 1.4, 1.6, IZ0 + .04);
    i(.6, .18, .45, '#f8fafc', -1.9, .85, IZ0 + .25); i(.12, .7, .12, '#f1f5f9', -1.9, .38, IZ0 + .2); k.p(cylG(.02, .02, .2, 6), alu, M4(-1.9, 1.02, IZ0 + .08)); i(.04, .02, .14, alu, -1.9, 1.11, IZ0 + .14); i(.62, .72, .02, '#cfe3ee', -1.9, 1.62, IZ0 + .02); i(.68, .78, .015, '#94a3b8', -1.9, 1.62, IZ0 + .011); i(.06, .12, .06, '#f472b6', -1.7, .99, IZ0 + .2);
    k.box(-2.25, IZ0, -1.55, IZ0 + .5);
    i(.42, .07, .42, '#e2e8f0', .2, .035, IZ0 + .35); i(.04, 2.0, .04, alu, .2, 1.0, IZ0 + .12); i(.3, .03, .06, alu, .2, 1.82, IZ0 + .22); k.p(cylG(.08, .08, .02, 12), '#ffffff', M4(.2, .075, IZ0 + .35)); k.circ(.2, IZ0 + .35, .25);
    for (let n = 0; n < 3; n++) { const a = n % 2 ? .5 : -.5; i(.5, 1.6, .03, '#e0f2fe', 2.2 + n * .44, .9, -10.6 + (n % 2) * .15, 0, a); i(.52, .03, .05, alu, 2.2 + n * .44, 1.71, -10.6 + (n % 2) * .15, 0, a); }
    k.box(1.9, -10.9, 3.3, -10.3); }
  // 牆上：外框兩側的牆、碰撞（正面玻璃、門洞兩側、三面牆）
  k.box(-W2, -R.d, -W2 + .3, 0); k.box(W2 - .3, -R.d, W2, 0); k.box(-W2, -R.d, W2, -R.d + .3);
  k.box(-W2, -.3, -1.32, .2); k.box(1.32, -.3, W2, .2);
  k.box(1.9, -6.65, IX, -2.15); // 掛號櫃台（含後面林醫師站的地方）
  // 互動：對著櫃台按 E＝跟林醫師說話（他頭上冒泡泡）；凍僵時提示改成看醫生
  const it = RMV.it.hospital = addInter(hitBox(1.0, 1.3, 4.0, R.x + 2.4, .65, R.z - 4.4, g), 'station', 'hospital', '醫院'); // 只在大廳裡才對得到（rmSee）
  Object.defineProperty(it, 'label', { get: () => S.frozen ? '看醫生（診療費 ' + fmt(HOSPITAL_FEE) + '）' : '跟林醫師聊聊' });
  const lb = textSprite('醫院', '#f87171', '凍僵了來這裡看醫生'); lb.position.set(R.x, 9.2, R.z + .5); g.add(lb);
  // 自動門：兩片玻璃門（鋁框＋玻璃＋腰部的霧面防撞條），一個 InstancedMesh；靠近就往兩邊滑開
  const leaf = rmMerge([[UBOX, '#aab6c2', M4(-.65, 1.475, 0, 0, 0, 0, .06, 2.95, .05), 1], [UBOX, '#aab6c2', M4(.65, 1.475, 0, 0, 0, 0, .06, 2.95, .05), 1], [UBOX, '#aab6c2', M4(0, 2.9, 0, 0, 0, 0, 1.36, .1, .05), 1], [UBOX, '#aab6c2', M4(0, .08, 0, 0, 0, 0, 1.36, .16, .05), 1],
    [UBOX, '#e0f2fe', M4(0, 1.15, 0, 0, 0, 0, 1.24, .1, .052), .55], [UPLN, '#d6eef6', M4(0, 1.5, 0, 0, 0, 0, 1.24, 2.66, 1), .2]]);
  const im = new THREE.InstancedMesh(leaf, rmGlassM(), 2); im.frustumCulled = false; im.renderOrder = 1; im.userData.room = 'hospital'; g.add(im);
  const mm = new THREE.Matrix4();
  RMV.doors.push({ R, k: 0, near: false, im, nx: 2.3, z0: -3.0, z1: 3.4, snd: () => cSnd((ac, t) => { noise(ac, t, .45, 700, .7, .03, 'lowpass'); tone(1046.5, t + .08, .5, .02); tone(1318.5, t + .3, .7, .018); }),
    set: e => { [-1, 1].forEach((s, n) => im.setMatrixAt(n, mm.makeTranslation(R.x + s * (.66 + 1.32 * e), 0, R.z - .24))); im.instanceMatrix.needsUpdate = true; } });
  RMV.doors[RMV.doors.length - 1].set(0);
  k.done(); rmAnim();
}

/* ---------- 月光咖啡館（buildPlaza 裡二樓以上的量體、雨遮、店招、二樓花箱與電視照舊；一樓改成真的店面） ----------
   正面：深色木作店面、兩扇大櫥窗（三格窗櫺、窗台花箱）、中間往裡推的木門（上半是玻璃）、兩盞壁燈、門口兩盆橄欖樹、粉筆立牌。
   店裡：後面是吧台（大理石檯面、收銀機、小費罐、蛋糕架）與甜點櫃，吧台後面有義式咖啡機、磨豆機、牆上的黑板菜單與豆子層架、飲料冰箱，
   嵐姐站在吧台正中間（一進門就看到）；前面靠窗兩排高腳椅、兩張圓桌、右邊沙發卡座（上面睡著一隻橘貓）與兩張小方桌、牆上的電視（本週直播排行）與掛畫 */
function roomCafe(g) {
  const R = ROOMS.cafe, k = (rmAtlas(), rmKit(R, g)), { d, i, gw } = k, W2 = R.w / 2, GH = R.gh, CH = R.ch;
  const wall = '#d9b38c', panel = '#5b3a29', dark = '#3b2618', cream = '#f3e3c8', wood = '#7a5236', top = '#e7ded0', brass = '#c8a24a', alu = '#9aa8b6';
  // ── 外殼：一樓兩側牆、後牆；正面的木作店面（轉角木柱、窗下護板、窗上楣板、門兩側）
  [-1, 1].forEach(s => d(.3, GH, R.d, wall, s * (W2 - .15), GH / 2, -R.d / 2)); d(R.w - .6, GH, .3, wall, 0, GH / 2, -R.d + .15);
  [-1, 1].forEach(s => { d(1.0, GH, .36, panel, s * 6.0, GH / 2, -.12); d(1.06, .32, .42, dark, s * 6.0, .16, -.11); d(1.05, GH, .36, panel, s * 1.375, GH / 2, -.12); d(1.1, .32, .42, dark, s * 1.375, .16, -.11);
    d(3.6, .45, .36, panel, s * 3.7, .225, -.12); d(3.7, .06, .42, dark, s * 3.7, .45, -.1); d(3.6, GH - 2.62, .36, panel, s * 3.7, (GH + 2.62) / 2, -.12);
    d(3.8, .08, .3, dark, s * 3.7, .47, .12); d(3.7, .08, .1, dark, s * 3.7, 2.62, .04);
    [-.6, .6].forEach(m => d(.07, 2.17, .1, dark, s * 3.7 + m, 1.535, -.1)); d(3.6, .06, .1, dark, s * 3.7, 2.12, -.1);
    k.gl(3.6, 2.17, s * 3.7, 1.535, -.1, 0, '#fff4dc', .14);
    d(3.3, .26, .3, panel, s * 3.7, .62, .3); d(3.2, .03, .22, '#4a3423', s * 3.7, .76, .3); // 窗台外的花箱：一排葉子，花一朵一朵冒出來（手機少一半）
    for (let n = 0; n < (LOW ? 4 : 7); n++) k.p(blobG(.13, n + 3), n % 2 ? '#5fae4f' : '#4c9a45', M4(s * 3.7 - 1.4 + n * (LOW ? .93 : .47), .83, .3, 0, n, 0, 1.2, .75, 1), 'det');
    if (!LOW) for (let n = 0; n < 12; n++) k.p(sphG(.042, 6, 4), ['#f472b6', '#fde047', '#fb7185', '#c4b5fd', '#ffffff'][n % 5], M4(s * 3.7 - 1.5 + n * .27, .92 + (n % 3) * .03, .26 + (n % 2) * .1), 'det'); });
  d(1.7, GH - 2.7, .36, panel, 0, (GH + 2.7) / 2, -.12); [-1, 1].forEach(s => d(.08, 2.7, .42, dark, s * .81, 1.35, -.12)); d(1.7, .08, .44, dark, 0, 2.72, -.12); d(1.6, .02, .4, '#6b4423', 0, .01, -.12);
  // 壁燈（門兩側）、門楣上的小鈴鐺、OPEN 吊牌與營業時間（貼在櫥窗裡面，外面看得到）
  [-1, 1].forEach(s => { const x = s * 1.375; d(.05, .05, .22, '#1c1917', x, 2.42, .12); gw(.15, .22, .15, '#ffd98a', x, 2.24, .3); d(.24, .05, .24, '#1c1917', x, 2.38, .3); d(.19, .04, .19, '#1c1917', x, 2.11, .3); // 壁燈：黑鐵框（上下蓋＋四根細柱）、裡面是暖黃燈罩
    [-1, 1].forEach(a => [-1, 1].forEach(b => d(.022, .24, .022, '#1c1917', x + a * .08, 2.24, .3 + b * .08))); });
  k.p(cylG(.03, .07, .1, 8), brass, M4(.55, 2.6, -.38)); i(.005, .12, .005, '#1c1917', .55, 2.69, -.38);
  k.s('cOpen', .52, 2.5, 1.95, -.17); [-1, 1].forEach(s => i(.006, .32, .006, '#1c1917', 2.5 + s * .2, 2.36, -.17)); k.s('cHours', .56, -2.5, 1.32, -.04);
  // 門口兩盆橄欖樹、粉筆立牌（A 字架，兩面都有字）
  [-1, 1].forEach(s => { const x = s * 1.42, z = .5; k.p(cylG(.25, .19, .5, 10), '#c2410c', M4(x, .25, z), 'det'); k.p(cylG(.23, .23, .03, 10), '#5b4636', M4(x, .49, z), 'det'); k.p(cylG(.03, .04, .7, 6), '#6b4a33', M4(x, .85, z), 'det');
    k.p(blobG(.3, 9 + s), '#6b8f4e', M4(x, 1.32, z, 0, s, 0, 1, 1.15, 1), 'det'); k.p(blobG(.2, 11 + s), '#7fa35f', M4(x + s * .14, 1.52, z - .05), 'det'); k.circ(x, z, .28); });
  { const x = -2.9, z = 1.35; [-1, 1].forEach(s => { d(.64, 1.0, .04, panel, x, .5, z + s * .14, -s * .28); k.s('cBoard', .54, x, .52, z + s * .166, s < 0 ? Math.PI : 0, s < 0 ? .28 : -.28); }); d(.6, .03, .3, dark, x, .99, z); k.circ(x, z, .34); }
  // ── 室內：深色底＋木條地板、吧台後面的磁磚、奶油色牆＋深木腰板、天花板與木樑、吊燈、吊扇
  const IX = W2 - .3, IZ0 = -R.d + .3, IZ1 = -.3, ID = IZ1 - IZ0, IZc = (IZ0 + IZ1) / 2, rd = seeded(77);
  i(IX * 2, .018, ID, '#4a2f1d', 0, .009, IZc); { const nP = LOW ? 14 : 36, pw = IX * 2 / nP; for (let q = 0; q < nP; q++) i(pw - .014, .02, ID, ['#b07a4f', '#a36f47', '#b8845a', '#9c6a43'][(rd() * 4) | 0], -IX + pw * (q + .5), .012, IZc); }
  i(10.1, .026, 2.3, '#4a4039', -1.15, .014, -6.58);
  [-1, 1].forEach(s => rmLining(k, ID, s * (IX - .01), IZc, Math.PI / 2, CH, '#6b4423', cream, dark, .95)); rmLining(k, IX * 2, 0, IZ0 + .01, 0, CH, '#6b4423', cream, dark, .95);
  i(IX * 2, .02, ID, '#efe2cc', 0, CH, IZc); [-1.4, -3.2, -5.0, -6.8].forEach(z => i(IX * 2, .16, .18, wood, 0, CH - .08, z));
  const pend = (x, z, y) => { i(.012, CH - y - .16, .012, '#1c1917', x, (CH + y + .16) / 2, z); k.p(cylG(.05, .2, .2, 10), '#b45309', M4(x, y + .1, z)); k.p(sphG(.07, 8, 6), '#fff1c1', M4(x, y - .02, z), 'glow'); };
  // 吧台上的三盞避開黑板菜單（x −2.08～0.48）的正前方：從門口看過去不會擋到菜單上的字
  [[-4.6, -5.75, 2.35], [-2.9, -5.75, 2.35], [1.3, -5.75, 2.35], [-4.3, -2.6, 2.15], [-2.2, -3.4, 2.15], [4.8, -3.1, 2.2]].forEach(([x, z, y]) => pend(x, z, y));
  { const fx = 1.6, fz = -2.4; i(.03, .3, .03, '#1c1917', fx, CH - .15, fz); k.p(cylG(.12, .14, .14, 10), dark, M4(fx, CH - .36, fz)); for (let n = 0; n < 4; n++) { const a = n * Math.PI / 2 + .3; i(.85, .015, .16, wood, fx + Math.cos(a) * .5, CH - .38, fz + Math.sin(a) * .5, 0, -a); } }
  [[-1, -1.25], [-1, -4.6], [1, -1.25], [1, -3.15]].forEach(([s, z]) => { i(.06, .2, .12, brass, s * (IX - .04), 2.05, z); gw(.1, .14, .1, '#ffe2a8', s * (IX - .1), 2.18, z); }); // 牆上的壁燈（避開電視與掛畫）
  // 吧台：深木直條紋櫃身、大理石檯面、黃銅踏腳桿、收銀機、小費罐、花瓶、蛋糕架、疊起來的杯子
  const BZ = -5.75, bx0 = -IX, bx1 = 2.2, bw = bx1 - bx0, bc = (bx0 + bx1) / 2;
  i(bw, .98, .6, panel, bc, .49, BZ); for (let x = bx0 + .25; x < bx1; x += LOW ? 1 : .5) i(.04, .8, .02, dark, x, .5, BZ + .305); i(bw + .05, .06, .74, top, bc - .02, 1.01, BZ + .05);
  k.p(cylG(.025, .025, bw - .3, 6), brass, M4(bc, .22, BZ + .45, 0, 0, Math.PI / 2)); for (let x = bx0 + .5; x < bx1; x += 1.8) i(.03, .2, .18, brass, x, .2, BZ + .38);
  i(.36, .18, .3, '#3f3f46', -1.25, 1.13, BZ - .08); i(.3, .2, .02, '#111827', -1.25, 1.32, BZ - .2, -.35); gw(.26, .16, .005, '#bfe3ff', -1.25, 1.32, BZ - .188, -.35); i(.32, .04, .2, '#52525b', -1.25, 1.06, BZ + .1);
  k.p(cylG(.07, .07, .17, 10), '#d6eef5', M4(-.7, 1.125, BZ + .22)); for (let n = 0; n < 3; n++) k.p(cylG(.025, .025, .01, 8), brass, M4(-.72 + n * .02, 1.06 + n * .012, BZ + .22));
  k.p(cylG(.05, .06, .16, 8), '#e0f2fe', M4(-3.4, 1.12, BZ + .18)); k.p(cylG(.006, .006, .25, 4), '#4c9a45', M4(-3.4, 1.28, BZ + .18)); k.p(sphG(.05, 6, 4), '#f472b6', M4(-3.4, 1.42, BZ + .18));
  k.p(cylG(.17, .17, .015, 14), '#f8fafc', M4(-2.6, 1.17, BZ)); k.p(cylG(.03, .05, .13, 8), '#f8fafc', M4(-2.6, 1.1, BZ)); k.p(cylG(.13, .13, .12, 14), '#7c2d12', M4(-2.6, 1.24, BZ)); k.p(cylG(.135, .135, .02, 14), '#fde7b0', M4(-2.6, 1.31, BZ));
  if (!LOW) for (let n = 0; n < 5; n++) k.p(sphG(.022, 6, 4), '#ef4444', M4(-2.6 + Math.cos(n * 1.26) * .08, 1.33, BZ + Math.sin(n * 1.26) * .08));
  for (let n = 0; n < (LOW ? 2 : 4); n++) k.p(cylG(.045, .035, .08, 10), '#ffffff', M4(-4.9, 1.08 + n * .07, BZ - .05)); [-5.5, -5.2].forEach((x, n) => k.p(cylG(.11, .11, .015, 12), '#ffffff', M4(x, 1.05 + n * .016, BZ - .12)));
  // 甜點櫃（吧台右端）：木頭底座、黃銅框、三面玻璃加頂；上下兩層：整顆草莓蛋糕、三角蛋糕、馬卡龍、可頌；頂上「今日甜點」立牌
  { const DX = 3.05; i(1.7, .85, .6, panel, DX, .425, BZ); i(1.72, .04, .62, top, DX, .87, BZ); i(1.6, .02, .5, '#f8fafc', DX, 1.15, BZ); gw(1.6, .02, .04, '#fff7d6', DX, 1.45, BZ - .1);
    k.gl(1.66, .58, DX, 1.18, BZ + .3, 0, '#f2fbff', .14); k.gl(1.66, .6, DX, 1.47, BZ, 0, '#f2fbff', .12, -Math.PI / 2); [-1, 1].forEach(s => k.gl(.6, .58, DX + s * .83, 1.18, BZ, Math.PI / 2, '#f2fbff', .14));
    [[0, .3], [0, -.3]].forEach(([, z]) => i(1.7, .025, .025, brass, DX, 1.47, BZ + z)); [-1, 1].forEach(s => [-1, 1].forEach(t => i(.025, .6, .025, brass, DX + s * .84, 1.18, BZ + t * .3)));
    k.p(cylG(.16, .16, .13, 14), '#fff7ed', M4(DX - .5, .955, BZ)); k.p(cylG(.165, .165, .02, 14), '#f9a8d4', M4(DX - .5, 1.025, BZ)); if (!LOW) for (let n = 0; n < 6; n++) k.p(sphG(.025, 6, 4), '#ef4444', M4(DX - .5 + Math.cos(n * 1.05) * .11, 1.05, BZ + Math.sin(n * 1.05) * .11));
    const slice = (x, y, z, c) => { k.p(cylG(.13, .13, .05, 3), '#f2c98a', M4(x, y + .025, z, 0, .5, 0)); k.p(cylG(.13, .13, .02, 3), '#fffaf0', M4(x, y + .06, z, 0, .5, 0)); k.p(cylG(.13, .13, .03, 3), c, M4(x, y + .085, z, 0, .5, 0)); k.p(sphG(.025, 6, 4), '#ef4444', M4(x, y + .12, z)); };
    slice(DX, .89, BZ + .05, '#f9a8d4'); slice(DX + .45, .89, BZ - .05, '#fde68a'); if (!LOW) slice(DX - .1, 1.16, BZ + .08, '#a7f3d0');
    for (let n = 0; n < (LOW ? 3 : 6); n++) { const c = ['#f9a8d4', '#a7f3d0', '#fde68a', '#c4b5fd'][n % 4], x = DX + .25 + (n % 3) * .12, z = BZ - .1 + Math.floor(n / 3) * .14; k.p(cylG(.04, .04, .02, 10), c, M4(x, 1.175, z)); k.p(cylG(.035, .035, .012, 10), '#fffaf0', M4(x, 1.19, z)); k.p(cylG(.04, .04, .02, 10), c, M4(x, 1.205, z)); }
    for (let n = 0; n < (LOW ? 1 : 3); n++) k.p(blobG(.06, n + 4), '#d97706', M4(DX - .55 + n * .16, 1.2, BZ - .05, 0, n, 0, 1.6, .7, .9));
    i(.28, .14, .02, '#fff7ed', DX + .4, 1.56, BZ + .1, -.15); k.s('cTent', .26, DX + .4, 1.56, BZ + .112, 0, -.15); }
  // 吧台後面：工作檯（義式咖啡機、磨豆機、奶鋼杯、糖漿瓶、杯子）、牆上的黑板菜單與層架、飲料冰箱、隔開座位區的半牆
  const KZ = -7.42; i(8.2, .92, .55, '#4a2f1d', -2.1, .46, KZ); i(8.3, .05, .6, '#cfc6b8', -2.1, .945, KZ); for (let x = -5.8; x < 1.8; x += LOW ? 2 : 1) i(.02, .7, .01, dark, x, .46, KZ + .28);
  { const mx = -1.2; i(.8, .45, .5, '#c0c6cc', mx, 1.2, KZ + .02); i(.82, .04, .52, '#94a3b8', mx, 1.44, KZ + .02); i(.7, .12, .01, '#334155', mx, 1.34, KZ + .275); [-.22, .22].forEach(x => { k.p(cylG(.05, .06, .08, 10), '#334155', M4(mx + x, 1.0, KZ + .25)); i(.04, .03, .2, '#1c1917', mx + x, .98, KZ + .37); k.p(cylG(.035, .03, .06, 8), '#ffffff', M4(mx + x, .99, KZ + .2)); });
    [-.3, .3].forEach(x => { k.p(cylG(.045, .045, .01, 10), '#ffffff', M4(mx + x, 1.3, KZ + .28, Math.PI / 2)); gw(.02, .02, .01, '#4ade80', mx + x, 1.34, KZ + .29); }); i(.7, .04, .2, '#475569', mx, .985, KZ + .18); k.p(cylG(.008, .008, .3, 4), alu, M4(mx + .42, 1.1, KZ + .25, .3, 0, .3));
    if (!LOW) for (let n = 0; n < 4; n++) k.p(cylG(.04, .03, .07, 8), '#ffffff', M4(mx - .27 + n * .18, 1.5, KZ)); }
  i(.22, .38, .26, '#1f2937', -.4, 1.15, KZ); k.p(cylG(.1, .05, .22, 8), '#e0f2fe', M4(-.4, 1.46, KZ)); k.p(cylG(.07, .06, .12, 8), '#6b3a1f', M4(-.4, 1.43, KZ));
  for (let n = 0; n < (LOW ? 2 : 4); n++) k.p(cylG(.035, .035, .26, 8), ['#7c2d12', '#facc15', '#f472b6', '#a3e635'][n], M4(.35 + n * .1, 1.1, KZ - .1)); [.9, 1.05].forEach(x => k.p(cylG(.05, .045, .12, 10), '#d4d4d8', M4(x, 1.03, KZ + .05)));
  for (let n = 0; n < (LOW ? 3 : 6); n++) k.p(cylG(.045, .035, .08, 10), n % 2 ? '#fde7b0' : '#ffffff', M4(-3.0 - (n % 3) * .14, 1.01 + Math.floor(n / 3) * .08, KZ - .02));
  i(2.72, 1.22, .05, panel, -.8, 2.4, IZ0 + .03); k.s('cMenu', 2.56, -.8, 2.4, IZ0 + .065);
  [1.7, 2.3].forEach(y => { i(3.4, .05, .28, wood, -4.4, y, IZ0 + .15); i(.05, .16, .22, dark, -5.9, y - .1, IZ0 + .14); i(.05, .16, .22, dark, -2.9, y - .1, IZ0 + .14); });
  for (let n = 0; n < (LOW ? 4 : 9); n++) { const x = -5.8 + n * .36, y = n % 2 ? 1.73 : 2.33; if (n % 3 === 0) k.p(cylG(.08, .08, .2, 8), '#fde7b0', M4(x, y + .1, IZ0 + .15)); else if (n % 3 === 1) i(.16, .24, .1, ['#7c4a2d', '#b45309', '#3f6212'][n % 3], x, y + .12, IZ0 + .16); else k.p(cylG(.05, .04, .1, 8), '#ffffff', M4(x, y + .05, IZ0 + .15)); }
  i(1.3, .05, .26, wood, 1.4, 2.0, IZ0 + .15); [1.0, 1.5].forEach((x, n) => { k.p(cylG(.08, .06, .14, 8), '#e7e5e4', M4(x, 2.1, IZ0 + .15)); k.p(blobG(.12, n + 2), '#4c9a45', M4(x, 2.26, IZ0 + .15)); });
  { const fx = 2.9; i(.95, 1.85, .7, '#e5e7eb', fx, .925, -7.3); i(.97, .1, .72, '#38bdf8', fx, 1.9, -7.3); gw(.8, .03, .02, '#e0f7ff', fx, 1.7, -6.98);
    [.5, .95, 1.4].forEach(y => { i(.8, .02, .5, '#cbd5e1', fx, y - .02, -7.25); for (let n = 0; n < (LOW ? 3 : 6); n++) k.p(cylG(.035, .035, .2, 8), ['#ef4444', '#f97316', '#22c55e', '#3b82f6', '#a855f7', '#facc15'][(n + y * 10) % 6 | 0], M4(fx - .32 + n * .13, y + .09, -7.18)); });
    k.gl(.86, 1.62, fx, .97, -6.94, 0, '#e6f6ff', .2); i(.04, .5, .04, alu, fx + .38, 1.0, -6.92); }
  i(.2, 1.0, 1.65, panel, 4.0, .5, -6.875); i(.24, .05, 1.7, top, 4.0, 1.02, -6.875);
  // 座位區：靠窗的高腳桌與高腳椅、兩張圓桌、沙發卡座（抱枕、睡著的橘貓）與兩張小方桌、角落的盆栽
  const stool = (x, z, h = .72) => { k.p(cylG(.18, .18, .06, 12), wood, M4(x, h, z)); k.p(cylG(.02, .02, h, 5), '#1c1917', M4(x, h / 2, z)); k.p(cylG(.16, .2, .03, 10), '#1c1917', M4(x, .015, z)); k.p(cylG(.14, .14, .02, 10), '#1c1917', M4(x, .28, z)); k.circ(x, z, .2); };
  [-1, 1].forEach(s => { i(3.5, .05, .38, '#a0703f', s * 3.7, 1.05, -.52); [-1.4, 0, 1.4].forEach(m => i(.04, .2, .3, dark, s * 3.7 + m, .93, -.47)); [2.8, 4.6].forEach(x => stool(s * x, -1.05)); k.box(s > 0 ? 1.9 : -5.5, -.75, s > 0 ? 5.5 : -1.9, -.3); });
  [-5.3, -4.1, -2.9].forEach(x => stool(x, -4.95, .78));
  const chair = (x, z, ry) => { i(.42, .05, .42, wood, x, .46, z, 0, ry); const bx = x - Math.sin(ry) * .2, bz = z - Math.cos(ry) * .2; i(.42, .45, .05, wood, bx, .7, bz, 0, ry); i(.36, .04, .03, dark, bx, .86, bz, 0, ry); [-1, 1].forEach(a => [-1, 1].forEach(b => i(.035, .44, .035, dark, x + Math.cos(ry) * a * .18 + Math.sin(ry) * b * .18, .22, z - Math.sin(ry) * a * .18 + Math.cos(ry) * b * .18))); k.circ(x, z, .25); };
  const table = (x, z) => { k.p(cylG(.42, .42, .05, 16), '#a0703f', M4(x, .76, z)); k.p(cylG(.04, .04, .74, 6), '#1c1917', M4(x, .37, z)); k.p(cylG(.22, .26, .03, 12), '#1c1917', M4(x, .015, z)); k.circ(x, z, .44);
    k.p(cylG(.045, .035, .08, 10), '#ffffff', M4(x + .12, .82, z + .05)); k.p(cylG(.07, .07, .01, 12), '#ffffff', M4(x + .12, .785, z + .05)); if (!LOW) { k.p(cylG(.03, .035, .1, 8), '#e0f2fe', M4(x - .15, .83, z - .1)); k.p(sphG(.04, 6, 4), '#facc15', M4(x - .15, .92, z - .1)); } };
  table(-4.3, -2.6); chair(-5.05, -2.6, -Math.PI / 2 + Math.PI); chair(-3.55, -2.6, -Math.PI / 2); table(-2.2, -3.4); chair(-2.95, -3.4, Math.PI / 2); chair(-1.45, -3.4, -Math.PI / 2);
  { const sx = 5.88; i(.62, .42, 3.3, '#7c2d12', sx, .21, -3.05); [-2.25, -3.85].forEach(z => i(.58, .14, 1.6, '#9a3412', sx - .02, .49, z)); i(.22, .62, 3.3, '#7c2d12', IX - .11, .78, -3.05); [-2.25, -3.85].forEach(z => i(.14, .44, 1.55, '#9a3412', IX - .26, .78, z, 0, 0, .12));
    i(.12, .3, .3, '#fde68a', sx - .02, .7, -1.75, 0, 0, .3); i(.12, .3, .3, '#86efac', sx - .02, .7, -4.35, 0, 0, .3);
    { const cx = sx - .12, cz = -4.0; k.p(sphG(.16, 10, 8), '#f59e0b', M4(cx, .62, cz, 0, 0, 0, 1.35, .72, 1)); for (let n = 0; n < 3; n++) i(.03, .012, .2, '#d97706', cx - .08 + n * .08, .735, cz, 0, 0, 0); // 睡著的橘貓：麵包坐姿、虎斑、尾巴繞過來
      k.p(sphG(.1, 8, 6), '#f59e0b', M4(cx - .2, .66, cz - .1)); [-1, 1].forEach(s => { k.p(cylG(0, .035, .07, 3), '#d97706', M4(cx - .22, .765, cz - .1 + s * .05)); i(.003, .008, .03, '#3b2618', cx - .29, .67, cz - .1 + s * .035); });
      k.p(sphG(.03, 6, 4), '#fde68a', M4(cx - .29, .63, cz - .1)); k.p(geoC('rm:tail', () => new THREE.TorusGeometry(.17, .028, 5, 10, Math.PI)), '#d97706', M4(cx + .02, .55, cz, Math.PI / 2, 0, 0)); }
    [-1, 1].forEach(s => { k.p(cylG(.2, .2, .2, 4), wood, M4(4.8, .72, -3.1 + s * .8, 0, Math.PI / 4, 0, 1.4, .25, 1.4)); i(.05, .7, .05, '#1c1917', 4.8, .35, -3.1 + s * .8); i(.4, .03, .4, '#1c1917', 4.8, .015, -3.1 + s * .8); chair(3.95, -3.1 + s * .8, Math.PI / 2); k.circ(4.8, -3.1 + s * .8, .34);
      k.p(cylG(.045, .035, .08, 10), '#fde7b0', M4(4.75, .84, -3.1 + s * .8)); });
    k.box(5.5, -4.75, IX, -1.4); }
  rmPlant(k, 4.75, -5.05, 1.15, '#c2410c'); k.circ(4.75, -5.05, .34);
  // 牆上：左牆的電視（跟二樓外面那台同一張畫布：本週直播排行）、右牆兩幅掛畫與小層架
  i(.06, .95, 1.55, '#111827', -IX + .04, 2.2, -2.8);
  if (W.tvTx) { const tv = mesh(new THREE.PlaneGeometry(1.42, .86), new THREE.MeshBasicMaterial({ map: W.tvTx }), 0, 0, 0, g); tv.applyMatrix4(k.at(M4(-IX + .075, 2.2, -2.8, 0, Math.PI / 2, 0))); tv.userData.room = 'cafe'; }
  i(.05, .86, 1.06, dark, IX - .03, 1.95, -2.3); k.s('cArt1', .92, IX - .058, 1.95, -2.3, -Math.PI / 2); i(.05, .9, .74, dark, IX - .03, 1.95, -3.95); k.s('cArt2', .62, IX - .058, 1.95, -3.95, -Math.PI / 2);
  i(.24, .04, 1.2, wood, IX - .12, 2.62, -3.1); [-3.5, -3.1, -2.7].forEach((z, n) => n === 1 ? k.p(cylG(.05, .05, .16, 8), '#fde7b0', M4(IX - .12, 2.72, z)) : (k.p(cylG(.07, .05, .12, 8), '#e7e5e4', M4(IX - .12, 2.7, z)), k.p(blobG(.1, n + 3), '#5fae4f', M4(IX - .12, 2.82, z))));
  // 碰撞：三面牆、正面（門口兩側）、吧台＋工作區（嵐姐站在裡面）
  k.box(-W2, -R.d, -W2 + .3, 0); k.box(W2 - .3, -R.d, W2, 0); k.box(-W2, -R.d, W2, -R.d + .3);
  k.box(-W2, -.3, -.77, .06); k.box(.77, -.3, W2, .06); [-1, 1].forEach(s => k.box(s * 3.7 - 1.65, -.3, s * 3.7 + 1.65, .47)); // 窗台外的花箱也擋人（跟醫院的花台一樣）
  k.box(-IX, IZ0, 4.1, BZ + .42);
  // 互動：對著吧台（收銀機那一段）按 E＝跟嵐姐說話；只在店裡才對得到（rmSee）
  const it = RMV.it.cafe = addInter(hitBox(3.4, 1.3, .9, R.x, .65, R.z - BZ, g), 'station', 'cafe', '咖啡館');
  Object.defineProperty(it, 'label', { get: () => rmCafeLbl() });
  // 木門：深木框、下半是浮雕木板、上半是玻璃（十字窗櫺）、黃銅把手；鉸鍊在右邊（從外面看），往店裡推開
  const leaf = rmMerge([[UBOX, panel, M4(-.06, 1.32, 0, 0, 0, 0, .12, 2.6, .06), 1], [UBOX, panel, M4(-1.48, 1.32, 0, 0, 0, 0, .12, 2.6, .06), 1], [UBOX, panel, M4(-.77, .46, 0, 0, 0, 0, 1.32, .88, .06), 1], [UBOX, panel, M4(-.77, 2.55, 0, 0, 0, 0, 1.32, .14, .06), 1],
    [UBOX, '#6b4423', M4(-.77, .46, .034, 0, 0, 0, 1.0, .55, .012), 1], [UBOX, '#6b4423', M4(-.77, .46, -.034, 0, 0, 0, 1.0, .55, .012), 1], [UBOX, dark, M4(-.77, 1.7, 0, 0, 0, 0, .05, 1.6, .065), 1], [UBOX, dark, M4(-.77, 1.7, 0, 0, 0, 0, 1.32, .05, .065), 1],
    [UBOX, brass, M4(-1.36, 1.1, .055, 0, 0, 0, .04, .32, .04), 1], [UBOX, brass, M4(-1.36, 1.1, -.055, 0, 0, 0, .04, .32, .04), 1], [UPLN, '#fff4dc', M4(-.77, 1.7, 0, 0, 0, 0, 1.32, 1.6, 1), .2]]);
  const pv = new THREE.Group(), [hx, hz] = rmXZ(R, .77, -.12); pv.position.set(hx, 0, hz); g.add(pv); const dm = new THREE.Mesh(leaf, rmGlassM()); dm.renderOrder = 1; dm.userData.room = 'cafe'; pv.add(dm);
  RMV.doors.push({ R, k: 0, near: false, nx: 1.9, z0: -2.4, z1: 2.4, snd: () => cSnd((ac, t) => [2637, 3136, 2349, 2637].forEach((f, n) => tone(f, t + n * .07, .6 - n * .08, .016, 'triangle'))),
    set: e => { pv.rotation.y = R.ry - e * 1.52; } });
  RMV.doors[RMV.doors.length - 1].set(0);
  k.done(); rmAnim();
}
const rmCafeLbl = () => { const day = Math.floor(Date.now() / 864e5); return S.cafe && S.cafe.d === day && S.cafe.done ? '跟嵐姐聊聊' : '問嵐姐今天的小訂單'; };

/* ---------- 店裡的人：林醫師（櫃台）、護理師小晴（診療室）、嵐姐（吧台）——居民模型（buildNPCs 會把這份清單加進去） ----------
   parts／hparts：加在身體與頭上的零件（醫師袍、聽診器、領結、貝雷帽），跟身體合併成同一個網格，不多繪製次數；room：只在附近才畫 */
function roomKeepers() {
  const H = ROOMS.hospital, C = ROOMS.cafe;
  return [
    { id: 'doc', room: 'hospital', see: 'lobby', boss: 1, still: 1, name: '林醫師', role: '月光醫院醫師', bye: '保重身體喔！', hair: 'short', hc: '#3f3f46', skin: '#f1c6a4', top: '#f8fafc', bot: '#475569', acc: 'glasses', longS: 1,
      spot: [H.x + 3.4, H.z - 4.4], face: [H.x - 2, H.z - 4.4], vis: 24, act: () => hospitalAct(), lbl: () => S.frozen ? '看醫生（診療費 ' + fmt(HOSPITAL_FEE) + '）' : '跟林醫師聊聊',
      parts: (RB, Bx) => [[RB(.5, .42, .29, .04), '#f8fafc', M4(0, .74, 0)], [Bx(.1, .22, .02), '#93c5fd', M4(0, 1.36, .132)], [Bx(.04, .2, .022), '#1e3a8a', M4(0, 1.32, .138)],
        [Bx(.06, .3, .02), '#e2e8f0', M4(-.08, 1.3, .136, 0, 0, -.32)], [Bx(.06, .3, .02), '#e2e8f0', M4(.08, 1.3, .136, 0, 0, .32)], [Bx(.025, .32, .025), '#334155', M4(-.1, 1.3, .145, 0, 0, .1)], [Bx(.025, .32, .025), '#334155', M4(.1, 1.3, .145, 0, 0, -.1)],
        [new THREE.CylinderGeometry(.035, .035, .02, 10), '#cbd5e1', M4(.07, 1.12, .15, Math.PI / 2)], [Bx(.12, .1, .02), '#e2e8f0', M4(-.13, 1.28, .137)], [Bx(.015, .08, .02), '#2563eb', M4(-.11, 1.34, .14)], [Bx(.08, .05, .02), '#14b8a6', M4(.14, 1.34, .137)]] },
    { id: 'nurse', room: 'hospital', see: 'exam', still: 1, name: '小晴', role: '護理師', bye: '要好好休息喔～', hair: 'bun', hc: '#1c1917', skin: '#f1c6a4', top: '#f9a8d4', bot: '#f9a8d4',
      spot: [H.x - 2.4, H.z - 10.0], face: [H.x, H.z - 7], vis: 13, act: rmNurse,
      parts: (RB, Bx) => [[Bx(.16, .12, .02), '#ffffff', M4(0, 1.4, .132)], [Bx(.1, .08, .02), '#fbcfe8', M4(-.12, 1.22, .137)], [Bx(.02, .07, .02), '#2563eb', M4(-.1, 1.27, .14)]],
      hparts: (RB, Bx) => [[RB(.24, .07, .14, .02), '#ffffff', M4(0, .37, .03)], [Bx(.06, .018, .01), '#ef4444', M4(0, .375, .102)], [Bx(.018, .06, .01), '#ef4444', M4(0, .375, .102)]] },
    { id: 'barista', room: 'cafe', see: 'cafe', boss: 1, still: 1, name: '嵐姐', role: '月光咖啡館老闆', bye: '慢走喔～', hair: 'short', hc: '#3b2618', skin: '#e9b892', top: '#fff7ed', bot: '#3f3f46', acc: 'apron', apron: '#7c4a2d',
      spot: [C.x - 1.0, C.z + 6.55], face: [C.x - 1.0, C.z], vis: 24, act: () => cafeAct(), lbl: rmCafeLbl, // spot 的本地 x＝1.0：站在黑板菜單的右邊，貝雷帽不會擋到菜單
      parts: (RB, Bx) => [[Bx(.07, .05, .03), '#7f1d1d', M4(-.045, 1.45, .14, 0, 0, .3)], [Bx(.07, .05, .03), '#7f1d1d', M4(.045, 1.45, .14, 0, 0, -.3)], [Bx(.03, .03, .035), '#991b1b', M4(0, 1.45, .142)], [Bx(.14, .08, .02), '#5b3a29', M4(.06, .92, .152)], [Bx(.14, .05, .24), '#ffffff', M4(.2, 1.46, 0)]],
      hparts: (RB, Bx) => [[RB(.38, .07, .36, .03), '#7f1d1d', M4(.02, .36, -.02, 0, 0, -.12)], [Bx(.03, .04, .03), '#7f1d1d', M4(.02, .41, -.02)]] },
  ];
}
function rmNurse(n) {
  npcGest(n, 'nod'); n.talk = Math.max(n.talk, 2.5);
  bark(npcWho(n), pick(S.frozen ? ['手好冰……先去前面的櫃台給林醫師看看！', '凍僵了？櫃台那邊付診療費，馬上幫你處理。'] : ['床單剛換過，很乾淨喔。', '累了可以在候診區坐一下～', '從雪原回來，記得先暖暖手。', '我們醫院的熱茶很好喝喔！', '洗手台旁邊有乾洗手，用一點吧。']), { pin: true, cls: 'kp' });
}
const rmBoss = id => W.npcs && W.npcs.find(n => n.d.room === id && n.d.boss);
// 醫院／咖啡館的說話的人：櫃台後面的那位（泡泡從他頭上冒出來）；對著他或對著櫃台按 E 都算「在跟他說話」
function roomWho(id) { const n = rmBoss(id); if (!n || typeof npcWho !== 'function') return null; const w = npcWho(n); return w.rm || (w.rm = Object.assign({}, w, { tg: t => w.tg(t) || (!!t && !!t.it && t.it.id === id) })); }

/* ---------- 每格（只在大城市）：門、走進店裡的招呼、牌子的亮度 ---------- */
function rmAnim() { if (RMV.anim) return; RMV.anim = true; W.anim.push((dt, t) => { if (W.city && inCity()) roomStep(dt, t); }); }
function roomStep(dt) {
  // 店裡的人：不畫進陰影圖（室內網格不收陰影）；材質換成店內那一套（頂點色自發光、晚上跟著店裡一起亮），不然晚上在明亮的店裡只剩一個黑影
  if (!RMV.npcOK && W.npcs && W.shopInM) { RMV.npcOK = true; W.npcs.forEach(n => { if (n.d.room) n.m.root.traverse(o => { if (!o.isMesh) return; o.castShadow = false; if (o.material === W.npcMat) o.material = W.shopInM; }); }); }
  const nk = Math.round(DN.night * 40); if (nk !== RMV.nk && RMV.signM) { RMV.nk = nk; RMV.signM.emissiveIntensity = .3 + DN.night * .55; if (RMV.glassM) RMV.glassM.emissiveIntensity = .04 + DN.night * .18; }
  for (const D of RMV.doors) {
    rmLocal(D.R); const lx = RL[0], lz = RL[1], near = Math.abs(lx) < D.nx && lz > D.z0 && lz < D.z1;
    if (D.im) D.im.visible = Math.abs(lx) < 50 && Math.abs(lz) < 50;
    if (near && !D.near && D.k < .3) D.snd(); D.near = near;
    const k0 = D.k; D.k += ((near ? 1 : 0) - D.k) * Math.min(1, dt * (near ? 5 : 2.5)); if (Math.abs(D.k - k0) > 1e-4) D.set(D.k * D.k * (3 - 2 * D.k));
  }
  // 一格移動超過 2 公尺（剛進城、讀檔、傳送）：看看是不是落在碰撞方塊裡（舊存檔可能站在後來才加的花台上），是的話推到最近的空地
  if (Math.abs(P.x - RMV.px) + Math.abs(P.z - RMV.pz) > 2) rmUnstick(); RMV.px = P.x; RMV.pz = P.z;
  const id = roomIn('hospital') ? 'hospital' : roomIn('cafe') ? 'cafe' : '';
  if (id !== RMV.inside) { RMV.inside = id; RMV.inT = 0; }
  rmSee(id);
  if (!id) return; RMV.inT += dt;
  if (RMV.inT > .5 && RMV.inT - dt <= .5 && !GUI.kind && !TK.on && performance.now() - (RMV.gT[id] || -1e9) > 90000) { RMV.gT[id] = performance.now(); rmGreet(id); }
}
/* 準心只對得到「同一個空間」裡的人與櫃台：pickAt 只看距離、不看牆，不擋的話站在醫院側邊的巷子、門外的玻璃前，都能隔著牆跟林醫師說話、付診療費。
   醫院再用隔牆（z＝−7.6）分成大廳與診療室：大廳對得到林醫師與掛號櫃台，診療室對得到小晴；隔牆門洞附近兩邊都算（從門洞看得到兩邊）。
   櫃台用互動點的 off（W.inter 本來就會跳過）、人用 hitbox 的圖層（Raycaster 先比圖層，hitbox 本來就不畫，關掉圖層 0 看不出差別）。
   三個區域壓成一個位元數字，變了才切；平常每格只比幾個數字。RL 是 roomStep 裡 roomIn 剛算好的那間店的本地座標 */
const RM_SEE = ['lobby', 'exam', 'cafe'];
function rmSee(id) {
  let k = 0;
  if (id === 'hospital') { const x = RL[0], z = RL[1]; if (z > -7.75) k |= 1; if (z < -7.6 || (z < -6.6 && Math.abs(x) < 1)) k |= 2; }
  else if (id === 'cafe') k = 4;
  if (k === RMV.seeK || !W.npcs) return; RMV.seeK = k;
  if (RMV.it.hospital) RMV.it.hospital.off = !(k & 1); if (RMV.it.cafe) RMV.it.cafe.off = !(k & 4);
  W.npcs.forEach(n => { const s = RM_SEE.indexOf(n.d.see); if (s < 0 || !n.m.hb) return; n.m.hb.layers[k & (1 << s) ? 'enable' : 'disable'](0); });
}
/* 人卡在碰撞方塊裡（中心點落在方塊內時 tryMove 整個不讓走，往哪裡都動不了）：舊存檔可能剛好站在後來才加的花台、桌椅上。
   往四個方向推出方塊（多留 2 公分），挑最近、而且那一點不碰到任何碰撞（colsNear：方塊、圓柱都算）的那一邊；都不行就送到那間店的門口。
   上帝視角飛行中不管（它關掉時自己會找落點）；人在高處（不是站在地上）也不管 */
function rmUnstick() {
  if (typeof GOD !== 'undefined' && GOD.on) return;
  const clear = (x, z) => { for (const c of colsNear(x, z)) { if (c.yr) continue; if (c.box) { const q = c.box; if (Math.hypot(x - clamp(x, q[0], q[2]), z - clamp(z, q[1], q[3])) < P.r) return false; } else if (Math.hypot(x - c.x, z - c.z) < c.r + P.r) return false; } return true; };
  for (const [b, R] of RMV.boxes) {
    if (P.x <= b[0] || P.x >= b[2] || P.z <= b[1] || P.z >= b[3]) continue;
    if (P.y > G(P.x, P.z) + 2) return;
    const r = P.r + .02, c = [[b[0] - r, P.z], [b[2] + r, P.z], [P.x, b[1] - r], [P.x, b[3] + r]].sort((u, v) => Math.hypot(u[0] - P.x, u[1] - P.z) - Math.hypot(v[0] - P.x, v[1] - P.z));
    let f = c.find(([x, z]) => clear(x, z)); if (!f) { const [x, z] = rmXZ(R, 0, 2.4); f = [CITY.x + x, CITY.z + z]; }
    P.x = f[0]; P.z = f[1]; P.y = G(P.x, P.z); P.vy = 0; RMV.px = P.x; RMV.pz = P.z; return;
  }
}
// 走進店裡：櫃台後面的人揮手、說一句（凍僵時醫生先叫你過去；咖啡館今天交過訂單就道謝）
function rmGreet(id) {
  const n = rmBoss(id); if (!n || !n.m.root.visible) return; npcGest(n, 'wave'); n.talk = Math.max(n.talk, 2.5);
  const line = id === 'hospital' ? (S.frozen ? '外面很冷吧？快過來櫃台，我幫你看看。' : pick(['你好～哪裡不舒服嗎？', '慢慢來，不用急喔。', '從雪原回來，記得來量個體溫。'])) : (S.cafe && S.cafe.done && S.cafe.d === Math.floor(Date.now() / 864e5) ? '歡迎回來～今天的訂單謝謝你！' : pick(['歡迎光臨～', '今天的熱可可剛煮好喔！', '找個位子坐，需要什麼叫我～']));
  setTimeout(() => bark(npcWho(n), line, { pin: true, cls: 'kp' }), RM() ? 0 : 300);
}

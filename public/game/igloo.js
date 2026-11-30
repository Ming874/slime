'use strict';
/* ============================================================
   雪原・冰湖釣客的冰屋：圓頂、入口通道、屋裡走得到哪裡、彎腰鑽通道、雪花不飄進屋裡
   game.js 的 nookLake 呼叫 iglooBuild(kt, M, ix, iz, face, gy)：零件交給那個場景的 nookKit（依材質併進場景原本的網格，不多任何一次繪製）。
   局部座標：原點＝冰屋中心的地面（gy），+z＝入口方向（朝冰湖）。

   原本的破圖與這裡的做法：
   - 圓頂是 SphereGeometry 一段一段挖門洞：每段只能挖固定角度，門洞邊緣是一格一格的階梯，和通道的拱形對不上
     → 外面看得到牆裡的縫、屋裡看得到外面；通道拱頂還戳出一根尖角。
     現在圓頂每一圈頂點自己算門洞寬度（iglooShell）：門洞的輪廓就是通道斷面那個多邊形（同一組頂點高度），
     外殼的洞比通道外殼小 3 cm、內壁的洞比通道內壁小 3 cm，通道兩層殼的屋裡那一端貼在球面上（外殼埋進外牆、內壁凸出 6 mm）：
     兩層之間的空腔前後都被蓋住，任何角度都看不進牆裡。
   - 通道是一根兩層的開口管子：洞口看得到內外殼之間的空隙、側牆和拱頂接縫有一道小台階。
     現在通道是同一個 U 形斷面擠出來的（直牆接拱形，iglooTunnel），洞口加一圈封口面；牆腳跟著地形往下伸，坡上的洞口底下不再露出一條縫。
   - 圓頂、內壁底下多一圈往下的裙邊（埋在地裡），地形網格稍微低一點也不會從牆腳透光。
   - 原本的磚縫是浮在圓頂外的細環（低面數的圓頂在兩個頂點中間比較凹，環會懸空），現在直接畫在殼上（頂點色，兩圈重複的頂點讓顏色切得乾淨）。
   - 鏡頭穿牆：屋裡的碰撞是一圈圓，走到牆邊鏡頭離弧形的牆只剩幾公分（近裁切面一碰就看到牆外）；通道只有 1.82 m 高，站著的眼睛
     1.62 m、靠邊走或跳一下就鑽進拱頂裡。現在屋裡的空間是一塊「天花板」（regionWalk 的 bot，見 game.js 的 G）：
     iglooE 算出每一點鏡頭最高能到哪（離內壁留 M），太低的地方是牆、跳起來頭會撞到；進通道時鏡頭跟著拱頂自動彎腰（iglooBuild 最後的 nkReg，
     洞口外面先有一小段緩坡，彎腰是順的），出了通道再慢慢站直（playerStep 本來就會把眼睛拉回站姿）。
   - 牆腳一圈積雪（壓扁的環）：內緣收在兩層殼之間、兩個開口端收在通道的兩層殼之間，屋裡看不到、外面也看不到管子的切口。
   - 雪花粒子跟著玩家飄，會飄進屋裡：粒子的著色器多一個冰屋的反矩陣，落在屋裡的不畫（buildParticles 讀 W.iglInv）。
   效能：殼與通道都是自己排的頂點（桌機約 3.3 千、手機約 1.7 千個三角形；原本約 1.5 千），全部併進場景既有的網格，繪製次數不變；
   彎腰只在冰屋 6.5 m 內每格算一次、天花板只在冰屋的包圍盒裡才問（都是幾個平方根）。
   這個檔案在 game.js 之前載入：最上層只放資料與函式，用到的 game.js 全域（THREE、H、LOW、P、W、addCol、nkReg、regionWalk…）都在函式被呼叫時才讀。
   ============================================================ */

// R／Ri＝外殼／內壁半徑、CY＝球心高度（略低於地面）、SK＝裙邊底；TW／TO＝通道內壁／外殼半寬、YA＝拱心高、ZM＝洞口；
// M＝鏡頭離內壁至少多遠（近裁切面 0.08 m 的四個角離鏡頭約 0.16 m，再加頭部晃動）；DUCK／STAND＝彎腰與站著的眼睛高度（同 game.js 的 P.eye）；
// ZC＝門口附近從這裡往外可以彎腰（圓頂裡其他地方要站得直）；IN＝門洞比通道斷面小多少（殼互相蓋住一點，接縫不留縫）；
// PR＝玩家半徑（同 game.js 的 P.r；initPlayer 第一次問 G 的時候 P 還是 null，所以這裡自己記一份）
const IGLOO = { R: 2.7, Ri: 2.56, CY: -.05, SK: -.42, TW: 1.25, TO: 1.55, YA: .57, ZM: 3.5, ZC: 1.35, M: .24, DUCK: 1.18, STAND: 1.62, IN: .03, PR: .35 };

// 拱形斷面在高度 y 的半寬：直牆到拱心，上面是 na 段的半圓（多邊形，和 iglooTunnel 同一組頂點；na 是偶數，拱頂是頂點）
function iglooArchX(r, y, na) {
  const I = IGLOO; if (y <= I.YA) return r; if (y >= I.YA + r - 1e-6) return 0;
  for (let j = 0; j < na / 2; j++) {
    const a0 = j / na * Math.PI, a1 = (j + 1) / na * Math.PI, y0 = I.YA + r * Math.sin(a0), y1 = I.YA + r * Math.sin(a1);
    if (y <= y1 + 1e-9) return r * (Math.cos(a0) + (Math.cos(a1) - Math.cos(a0)) * (y - y0) / (y1 - y0));
  }
  return 0;
}

// 一排排頂點接成三角形：grid[列][行]＝[x, y, z]，ref(x, y, z) 是這一面該朝的方向（繞向照它決定，不必記哪邊是正面）
function iglooGrid(grid, ref, cols, nor) {
  const pos = [], col = [], nrm = [], idx = [], nc = grid[0].length;
  grid.forEach((row, i) => row.forEach((p, j) => { pos.push(p[0], p[1], p[2]); const c = cols ? cols[i] : null; if (c) col.push(c.r, c.g, c.b); if (nor) { const n = nor(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); } }));
  const P3 = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
  const tri = (a, b, c) => {
    const A = P3(a), B = P3(b), C = P3(c), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return; // 重複的那一圈（磚縫、頂點）：面積 0 的不要
    const m = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3], r = ref(m[0], m[1], m[2]);
    if (n[0] * r[0] + n[1] * r[1] + n[2] * r[2] >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  for (let i = 0; i < grid.length - 1; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc + 1, d = a + nc; tri(a, b, c); tri(a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (cols) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx); return g;
}

// 圓頂的一層殼（外殼或內壁）：rows＝[{ y, c }] 由上往下，每一圈依門洞（半寬 hr 的拱形）在這個高度的寬度留缺口，缺口中心在 +z。
// 球心以下是直直往下的裙邊。inward＝內壁（正面朝屋裡）
function iglooShell(r, hr, na, n, rows, inward) {
  const I = IGLOO, grid = [], cols = [];
  for (const { y, c } of rows) {
    const rho = y >= I.CY ? Math.sqrt(Math.max(0, r * r - (y - I.CY) ** 2)) : r, hw = hr > 0 ? iglooArchX(hr, y, na) : 0;
    const g = hw > 0 && rho > 1e-4 ? Math.asin(Math.min(.999, hw / rho)) : 0, p0 = Math.PI / 2 + g, pl = Math.PI * 2 - g * 2, row = [];
    for (let j = 0; j <= n; j++) { const ph = p0 + pl * j / n; row.push([-rho * Math.cos(ph), y, rho * Math.sin(ph)]); }
    grid.push(row); cols.push(c);
  }
  const s = inward ? -1 : 1, rad = (x, y, z) => { const dy = Math.max(0, y - I.CY), l = Math.hypot(x, dy, z) || 1; return [x / l * s, dy / l * s, z / l * s]; };
  return iglooGrid(grid, rad, cols, rad);
}

// 圓頂的每一圈高度：均分的緯線＋門洞拱形每個頂點的高度（門洞輪廓才會剛好是那個多邊形）＋磚縫（上下各兩圈重複的頂點，顏色切得乾淨）＋裙邊
function iglooRows(r, hr, na, nr, band, line) {
  const I = IGLOO, fix = [], lines = [.38, .76, 1.14].map(t => I.CY + r * Math.cos(t)), LW = .017;
  for (let j = 0; j <= na / 2; j++) fix.push(I.YA + hr * Math.sin(j / na * Math.PI));
  fix.push(I.CY, I.SK); lines.forEach(y => fix.push(y + LW, y - LW));
  const ys = fix.slice(); for (let k = 0; k < nr; k++) { const y = I.CY + r * Math.cos(k / nr * Math.PI / 2); if (fix.every(f => Math.abs(f - y) > .06)) ys.push(y); }
  ys.sort((a, b) => b - a);
  const out = [], bandAt = y => lines.filter(l => y < l).length; // 第幾層磚（0＝最上面那一層）
  for (const y of ys) {
    if (out.length && Math.abs(out[out.length - 1].y - y) < 1e-4) continue;
    const L = lines.find(l => Math.abs(l + LW - y) < 1e-6 || Math.abs(l - LW - y) < 1e-6);
    if (L == null) { out.push({ y, c: band(bandAt(y), y) }); continue; }
    if (Math.abs(L + LW - y) < 1e-6) out.push({ y, c: band(bandAt(L + .1), y) }, { y, c: line }); // 磚縫上緣：磚 → 縫
    else out.push({ y, c: line }, { y, c: band(bandAt(L - .1), y) }); // 下緣：縫 → 磚
  }
  return out;
}

// 通道的一層殼：U 形斷面（右牆腳 → 直牆 → 半圓拱 → 左牆腳）沿 +z 擠出；屋裡那一端每個頂點推到半徑 rs 的球面上，牆腳跟著地形往下伸（yb）
function iglooProfile(r, na) { const I = IGLOO, p = [[r, null]]; for (let j = 0; j <= na; j++) { const a = j / na * Math.PI; p.push([r * Math.cos(a), I.YA + r * Math.sin(a)]); } p.push([-r, null]); return p; }
const iglooZOn = (rs, x, y) => { const I = IGLOO; return Math.sqrt(Math.max(0, rs * rs - x * x - Math.max(0, y - I.CY) ** 2)); };
function iglooTunnel(r, rs, na, nz, inward, yb) {
  const I = IGLOO, prof = iglooProfile(r, na), grid = [];
  for (let k = 0; k <= nz; k++) grid.push(prof.map(([x, y]) => { const z0 = iglooZOn(rs, x, y == null ? I.CY : y), z = z0 + (I.ZM - z0) * k / nz; return [x, y == null ? Math.min(I.SK, yb(x, z)) : y, z]; })); // 牆腳至少埋到裙邊那麼深
  // 斷面是一列、擠出是一行：轉置成 grid[斷面][擠出]
  const T = prof.map((_, i) => grid.map(row => row[i])), s = inward ? -1 : 1;
  const out = (x, y) => { if (y <= I.YA) return [Math.sign(x) * s, 0, 0]; const dx = x, dy = y - I.YA, l = Math.hypot(dx, dy) || 1; return [dx / l * s, dy / l * s, 0]; };
  const g = iglooGrid(T, (x, y) => out(x, y), null, null); g.computeVertexNormals(); return g; // 帶索引算法線：外殼是平滑材質（nookMerge 會沿用）
}
// 洞口的封口面：外殼斷面與內壁斷面之間的 U 形面，朝 +z
function iglooCap(na, yb) {
  const I = IGLOO, o = iglooProfile(I.TO, na), w = iglooProfile(I.TW, na), fix = (p) => p.map(([x, y]) => [x, y == null ? Math.min(I.SK, yb(x, I.ZM)) : y, I.ZM]);
  return iglooGrid([fix(o), fix(w)], () => [0, 0, 1], null, () => [0, 0, 1]);
}

// 鏡頭在 (lx, lz) 最高可以到多高（相對 gy）：圓頂裡離內壁 M、通道裡離拱頂 M。null＝不在屋裡；-Infinity＝牆裡（站不了）
// ramp＝連洞口外那一小段緩坡也算（只用在彎腰，不當牆）
// 「屋裡」一路算到外殼再加一個身體半徑：牆帶（-Infinity）從站得到的地方（通道 |lx|≤0.86、圓頂 1.69 m 內）往外超過 1 m 寬。
// tryMove 只看落點、碰撞圓推完不再檢查：原本只算到內壁，牆帶只剩 0.39 m，卡頓時衝刺一步（7.5 m/s × dt 上限 0.1 秒＝0.75 m）
// 跨過牆帶落在「屋外」，再被通道外側的碰撞圓推進牆帶（鏡頭彈回站姿、卡在兩層殼之間）或推出側牆。屋外的碰撞圈讓人停在
// 圓頂 3.2 m、通道側面 2.14 m 以外，比這裡的範圍（3.05 m、1.9 m）遠，屋外走路不受影響
function iglooE(lx, lz, ramp) {
  const I = IGLOO, rm = I.Ri - I.M, d2 = lx * lx + lz * lz, rt = I.TW - I.M, ax = Math.abs(lx), ro = I.R + I.PR;
  const tun = x => x < rt ? I.YA + Math.sqrt(rt * rt - x * x) : -Infinity;
  const inDome = d2 < ro * ro, inTun = lz >= 1 && lz <= I.ZM && ax < I.TO + I.PR;
  if (inDome || inTun) return Math.max(d2 < rm * rm ? I.CY + Math.sqrt(rm * rm - d2) : -Infinity, inTun ? tun(ax) : -Infinity);
  if (!ramp || lz <= I.ZM || lz > I.ZM + 1.2 || ax > I.TW + 1) return null;
  // 彎著腰還站得下的寬度 xd：出了這個寬度，緩坡也從這裡往外升。坡度 0.6：走路 4.3 m/s 時眼睛一格最多降 4～5 cm（約 0.1 秒彎下去）
  const xd = Math.sqrt(rt * rt - (I.DUCK - I.YA) ** 2);
  return tun(Math.min(ax, xd)) + (lz - I.ZM) * .6 + Math.max(0, ax - xd) * .6;
}
// 這一點最低可以彎到多低：通道（含門口附近）可以彎腰，圓頂裡其他地方要站得直（太矮的地方直接當牆，不會靠著弧形牆蹲著走）
const iglooLo = (lx, lz) => (Math.abs(lx) < IGLOO.TW && lz >= IGLOO.ZC ? IGLOO.DUCK : IGLOO.STAND);

function iglooBuild(kt, M, ix, iz, face, gy) {
  const I = IGLOO, a = kt.at(ix, iz, 0, face, gy), B = M4(ix, gy, iz, 0, face, 0), cf = Math.cos(face), sf = Math.sin(face);
  // toL：世界 → 局部，寫進 LX／LZ 兩個變數（每格都要問好幾次：彎腰、G 每一步問三次，不每次配一個陣列給垃圾回收收）
  let LX = 0, LZ = 0; const toW = (lx, lz) => [ix + lx * cf + lz * sf, iz - lx * sf + lz * cf], toL = (x, z) => { const dx = x - ix, dz = z - iz; LX = dx * cf - dz * sf; LZ = dx * sf + dz * cf; };
  // 地形（相對 gy）：取周圍 0.9 m 的最低點——地形網格 1.8 m 一格，畫出來的面是格點的內插，可能比這一點的 H 低一點
  const yb = (lx, lz) => { let m = Infinity; for (const ox of [-.9, 0, .9]) for (const oz of [-.9, 0, .9]) { const [x, z] = toW(lx + ox, lz + oz); m = Math.min(m, H(x, z)); } return m - gy - .12; };
  const NA = LOW ? 10 : 14, N = LOW ? 20 : 30, NR = LOW ? 8 : 12;
  const C = c => new THREE.Color(c), white = C('#f8fafc'), blue = C('#e6edf5'), foot = C('#d4dfeb'), seam = C('#cbd5e1'), wall = C('#cfdbe8'), wallLo = C('#b7c6d8'), seamIn = C('#bccadb');
  const outBand = (b, y) => (b % 2 ? blue : white).clone().lerp(foot, Math.max(0, Math.min(1, (.45 - y) / .5)) * .7); // 一層亮白、一層淡藍；牆腳積了一點陰影
  const inBand = (b, y) => wall.clone().lerp(wallLo, Math.max(0, Math.min(1, (.5 - y) / .55)));
  // 圓頂：外殼（平滑）＋內壁（平面著色、暖光）
  kt.add(M.soft, iglooShell(I.R, I.TO - I.IN, NA, N, iglooRows(I.R, I.TO - I.IN, NA, NR, outBand, seam), false), null, B);
  kt.add(M.warm, iglooShell(I.Ri, I.TW - I.IN, NA, N, iglooRows(I.Ri, I.TW - I.IN, NA, NR, inBand, seamIn), true), null, B);
  // 通道：外殼埋進外牆 3.5 cm、內壁凸出內牆 6 mm；洞口封口
  const NZ = LOW ? 2 : 3;
  kt.add(M.soft, iglooTunnel(I.TO, I.R - .035, NA, NZ, false, yb), '#f1f5f9', B);
  kt.add(M.warm, iglooTunnel(I.TW, I.Ri - .006, NA, NZ, true, yb), '#cfdbe8', B);
  kt.add(M.flat, iglooCap(NA, yb), '#e2e8f0', B);
  // 牆腳一圈被風吹積的雪（壓扁的環）：外殼和地面接得軟一點。環的內緣（R−0.08）在兩層殼之間、不會從屋裡的牆腳冒出來；
  // 入口那段留空，環的兩個開口端收在通道兩層殼之間（看不到管子的切口）
  { const rr = I.R + .04, gp = Math.asin((I.TO - .1) / rr); a(M.soft, new THREE.TorusGeometry(rr, .12, 5, LOW ? 20 : 30, PI2 - gp * 2), '#eef3f8', 0, 0, 0, Math.PI / 2, 0, Math.PI / 2 + gp, 1, 1, .7); }
  W.iglInfo = { R: I.R, Ri: I.Ri, TW: I.TW, TO: I.TO, YA: I.YA, TZ: 1, zM: I.ZM, cy: I.CY };
  // 雪花粒子不進屋（buildParticles 讀 W.iglInv；粒子比場景晚建，這裡先存起來）
  W.iglInv = new THREE.Matrix4().compose(new THREE.Vector3(ix, gy, iz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, face, 0)), new THREE.Vector3(1, 1, 1)).invert();
  // 碰撞：屋外看，圓頂一圈、通道兩側、洞口兩個角（屋裡的範圍交給下面的天花板）
  for (let k = 0; k < 30; k++) { const t = k / 30 * PI2, x = Math.sin(t) * (I.R - .06), z = Math.cos(t) * (I.R - .06); if (z > 0 && Math.abs(x) < I.TO + .2) continue; const [wx, wz] = toW(x, z); addCol({ x: wx, z: wz, r: .32 }); }
  for (let z = 2.05; z <= I.ZM - .15; z += .32) [-1, 1].forEach(s => { const [wx, wz] = toW(s * (I.TO + .02), z); addCol({ x: wx, z: wz, r: .22 }); });
  [-1, 1].forEach(s => { const [wx, wz] = toW(s * (I.TW + I.TO) / 2, I.ZM - .12); addCol({ x: wx, z: wz, r: .3 }); });
  // 屋裡的天花板（見檔頭）：頂面放在很高的地方（永遠跨不上去），底面＝鏡頭能到的高度＋(身高 − 這裡的眼睛高度)＋8 cm。
  // 多那 8 cm：G 拿「現在的腳」比，往洞口的下坡走時腳比下一步的地面高一點，剛好貼著的天花板會被當成插進身體的牆而卡住；
  // 鏡頭本身由下面的彎腰保證（永遠在離牆 M 以內），天花板只負責擋牆與跳起來撞頭。
  // 頂面不能低到站得上去：G 把「頂面 ≤ 腳＋STEP_UP」當地板，固定 gy＋6 的話，腳在 5.55 m 以上問 G（上帝視角在屋頂上方落地、
  // 存檔沒有高度時的 G(x, z, Infinity)）會站到半空中一塊看不見的地板上。腳很高時頂面跟著抬到腳＋1（照樣是跨不上去的實心，
  // 插進身體 → 上帝視角往旁邊找落點），問「最上面的表面」（Infinity）時不算這塊；平常走路、跳（腳在 gy 附近）一樣是 gy＋6。
  // regionWalkAt（擺花草時問「這裡有沒有表面」）不給腳的高度，照舊回 gy＋6
  const e = I.R + .6, box = (() => { const p = [[-e, -e], [e, -e], [-e, I.ZM + .2], [e, I.ZM + .2]].map(([x, z]) => toW(x, z)); return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]; })();
  regionWalk((x, z, yf) => { toL(x, z); return iglooE(LX, LZ, false) == null || yf === Infinity ? null : yf > gy + 5 ? yf + 1 : gy + 6; }, box, 'snow', (x, z) => {
    toL(x, z); const lx = LX, lz = LZ, E = iglooE(lx, lz, false); if (E == null) return null; if (E === -Infinity) return -Infinity;
    const fr = H(x, z) - gy, eye = Math.max(iglooLo(lx, lz), Math.min(I.STAND, E - fr));
    return gy + E + (WALK_HEAD - eye) + .08;
  });
  // 彎腰：playerStep 把 P.eye 拉回站姿之後、鏡頭更新之前（nookStep 在 W.anim 裡），把眼睛壓到這一點的上限以下。
  // 腳比屋頂高（上帝視角從上面飛過、頭上的空島）不關冰屋的事；上帝視角本來就穿牆自由飛，也不彎腰（不然一飛過冰屋鏡頭就猛然掉 0.7 m）。
  // 人在牆帶裡（傳送、舊存檔）：鏡頭壓到最低，不讓它彈回站姿卡在兩層殼之間；走出牆帶再慢慢站直
  nkReg(ix, iz, 6.5, () => {
    if (P.camY - gy > I.R || (typeof GOD !== 'undefined' && GOD.on)) return;
    toL(P.x, P.z); const E = iglooE(LX, LZ, true); if (E == null) return;
    if (E === -Infinity) { P.eye = Math.min(P.eye, .9); return; }
    const cap = gy + E - P.camY; if (P.eye > cap) P.eye = Math.max(.9, cap);
  });
}

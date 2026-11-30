'use strict';
/* 中央平地（森林）與南方山景：地形多元化與場景細節（登記方式見 regions.js）。內容都包在 IIFE 裡，避免和別的檔案撞名
   - 地形（基礎單位；只動 max(|x|,|z|) < 42、離中心 17 以外）：東北的岩層方山（7 m，四面斷崖＋往西北一條緩坡）、西北的白樺丘、西南的苔石丘、
     東南從南面山壁的瀑布流下來的小溪（瀑布潭 → 溪谷（架著一座拱起來的小木橋，走得上去）→ 溪尾小水潭），和幾座緩緩的小丘。
     小徑、小場景、地標、謎題、山洞口與月光裂縫、計程車走廊附近都淡到 0，區域邊界（42）也淡到 0，不留接縫
   - 隨機的樹與石頭（buildProps）：溪、方山和周圍一圈草地、白樺丘、苔石丘與幾片林間空地不長，樹林成群、空地留白，這些地方改放這裡設計好的東西
   - 場景物件：每一塊（東北、西北、西南、東南）分成大物件、細節兩個網格交給 cullChunks（手機合成一個）；風吹、夜光、遠處細節縮小都寫在頂點屬性裡
     （同一個材質），不加光源。南面山壁只放物件（瀑布、山壁中段與山脊頂的松樹線、山腳的岩脈與樹叢），不動地形
   - 會動的：溪上的蜻蜓、白天花叢上的蝴蝶（各一個 InstancedMesh，離開中央平地就不畫）；夜裡小徑邊、溪岸、白樺丘東坡、方山崖腳有夜光鈴蘭與蘑菇 */
(() => {
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // 點到折線的距離（同一套單位）
  const segDist = (px, pz, L) => { let best = 1e18; for (let i = 0; i < L.length - 1; i++) { const ax = L[i][0], az = L[i][1], dx = L[i + 1][0] - ax, dz = L[i + 1][1] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)), ex = px - ax - dx * t, ez = pz - az - dz * t, d = ex * ex + ez * ez; if (d < best) best = d; } return Math.sqrt(best); };

  /* ---------- 不能動的地方（基礎單位）：[x, z, 內圈（完全不動）, 外圈（完全生效）] ---------- */
  const KEEP = [
    [-23, -13.5, 9, 12], [-28.6, -17.2, 3.2, 5.5], [-20, 21.5, 6, 8.5], [20, -21, 7.5, 10], [6, 32, 6, 8.5], [-30, 6.2, 3, 5], // 池塘、柳樹、蘑菇圈、野餐、倒木、像史萊姆的石頭
    [30, 22, 7, 9.5], [-28, -28, 8, 10.5],                                                                                  // 森林巨樹、古代遺跡
    [45, 0, 12, 14.5], [0, -45, 12, 14.5], [-45, 0, 12, 14.5], [7, 45, 12, 14.5],                                          // 三個內側洞口、月光洞窟的裂縫（規定 10，多留一點）
    [-34, 30, 2.2, 4], [38, -34, 2.2, 4], [-14, -42, 2.2, 4], [22, 38, 2.2, 4], [-41, -16, 2.2, 4],                        // 古地圖碎片
  ];
  // 計程車路線（另一組在做，規格 V_OUT 換成基礎單位）：花島西側的招呼站 → 往西南的碎石路 → 南面山腳的隧道口；花島本身另一段。左右各 8 公尺不要動（基礎單位 5，再多留一點）
  const TAXI_L = [[[-12.25, 11.9], [-12.25, 14.4], [-11.75, 17.5], [-11.8, 21.6], [-14.5, 27.75], [-18.1, 33.1], [-20.5, 37.8], [-21.1, 41.25], [-21.1, 45.5]], [[-8.75, 9.4], [-8.75, 17.5]]];
  const taxiD = (x, z) => Math.min(segDist(x, z, TAXI_L[0]), segDist(x, z, TAXI_L[1]));
  let PATHS = null; // 中央平地的小徑（基礎單位）：往三個洞口＋往巨樹
  const paths = () => PATHS || (PATHS = [PATH_LINES[0], PATH_LINES[1], PATH_LINES[3], [[GIANT[0] - 22, GIANT[1] - 30], [GIANT[0] - 8, GIANT[1] - 12], [GIANT[0] - 2, GIANT[1] - 3]]].map(l => crPts(l, 6).map(([x, z]) => [x / K, z / K])));
  function maskAt(x, z) { // 0＝不能動、1＝完全生效
    const r = Math.max(Math.abs(x), Math.abs(z)); let m = (1 - sm(39.5, 41.8, r)) * sm(17.5, 23, Math.hypot(x, z)); if (m <= 0) return 0;
    for (const [kx, kz, r0, r1] of KEEP) { const dx = x - kx, dz = z - kz; if (dx * dx + dz * dz < r1 * r1) { m *= sm(r0, r1, Math.hypot(dx, dz)); if (m <= 0) return 0; } }
    if (x < -2 && z > 3) { m *= sm(5.6, 8.6, taxiD(x, z)); if (m <= 0) return 0; }
    for (const L of paths()) { m *= sm(2.2, 4.6, segDist(x, z, L)); if (m <= 0) return 0; }
    return m;
  }

  /* ---------- 地形特徵 ---------- */
  // 小丘：[x, z, 高（公尺）, 寬（基礎單位）]；最陡的地方約 0.25，走得上去、史萊姆也生得出來
  const HILLS = [
    [-10.5, -30.5, 2.0, 4.5], [-18, -35.5, 1.7, 4], [-5.5, -26.5, 1.3, 3.2], // 西北：白樺丘
    [11.5, -32.5, 1.6, 4.5], [15, 28.5, 1.4, 4], [-29, 35, 1.3, 3.8], [-37.5, -32, 1.5, 3.5], [37.5, -16, 1.3, 3.5], // 各處緩緩的小丘
    [-35.5, 18.5, 3.4, 4.6], // 西南：苔石丘（從西邊小徑看得到坡頂的疊石柱和老樹）
  ];
  // 東北的觀景台地（平頂的方山）：頂面半徑 r、高 top（公尺）；四周是斷崖（1.8 單位內降到地面，坡度遠大於玩家爬得上的 1.1），
  // 只有往西北 (dx, dz) 一條長 len、半寬 w 的緩坡（最陡約 0.55）：從東邊小徑看是一整面岩壁，從北邊小徑看得到上去的路
  const PLAT = { x: 31, z: -28, r: 4.2, top: 7, dx: -.8, dz: -.6, len: 11.5, w: 2.2, cl: 1.6 };
  // 緩坡不是一條直直、寬度一樣、兩側一樣陡的土堤（從北邊看像人工堤防）：中線往東北彎一點、寬窄有變化，
  // 兩側的坡靠方山那頭陡（接著斷崖）、越往下越緩，坡腳攤開接進草地（u＝沿著緩坡往下的距離，基礎單位）
  const rampC = u => 1.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - PLAT.r) / PLAT.len))), rampW = u => PLAT.w * (1 + .2 * Math.sin(u * .5 + .7)), rampS = u => 1.6 + 1.9 * sm(PLAT.r, PLAT.r + PLAT.len, u);
  function platF(x, z) { // 0～1：1＝頂面
    const dx = x - PLAT.x, dz = z - PLAT.z, d = Math.hypot(dx, dz); if (d > PLAT.r + PLAT.len + 4) return 0;
    const a = Math.atan2(dz, dx), R = PLAT.r * (1 + .09 * Math.sin(a * 3 + 1.3) + .05 * Math.sin(a * 5 + .4)), fc = 1 - sm(0, PLAT.cl, d - R);
    const L = Math.hypot(PLAT.dx, PLAT.dz), ux = PLAT.dx / L, uz = PLAT.dz / L, u = dx * ux + dz * uz, v = Math.abs(dz * ux - dx * uz - rampC(u)), w = rampW(u);
    return Math.max(fc, u > 0 ? (1 - sm(R - .6, R + PLAT.len, u)) * (1 - sm(w, w + rampS(u), v)) : 0);
  }
  // 東南的小溪：從南面山壁的瀑布潭往北，繞過巨樹東邊，流進溪尾的小水潭（基礎單位；水面高度 s 是世界公尺）
  const CREEK = [[31.6, 38.2], [32.4, 35.8], [34.3, 33.0], [36.6, 30.1], [37.9, 26.6], [38.0, 22.6], [37.1, 19.2], [35.6, 16.6]];
  const POOL = { x: 31.4, z: 38.6, r: 2.25, s: -.8, wob: .1 }, TAIL = { x: 34.6, z: 14.6, r: 2.6, s: -1.1, wob: .12 };
  let CK = null;
  function creekPts() { // 中線每 0.25 單位一點：[x, z, 0～1 的位置]
    if (CK) return CK; const p = crPts(CREEK, 12); let L = 0; const a = [[p[0][0], p[0][1], 0]];
    for (let i = 1; i < p.length; i++) { L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); a.push([p[i][0], p[i][1], L]); }
    a.forEach(q => { q[2] /= L; }); return (CK = { p: a, L });
  }
  const creekW = t => .92 + .18 * Math.sin(t * 9.4 + 1) + .1 * Math.sin(t * 23 + 2); // 溪的半寬（基礎單位），寬窄有變化
  const poolR = (p, a) => p.r * (1 + p.wob * Math.sin(a * 3 + p.x) * (.7 + .3 * Math.sin(a * 5 + p.z)));
  // 到水邊的距離 sd（基礎單位，負數＝在水裡）、該處的水面 s、正規化寬度 w、深度 D
  function water(x, z) {
    let best = { sd: 1e9, s: 0, w: 1, D: .5, t: 0 };
    for (const p of [POOL, TAIL]) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), sd = d - poolR(p, Math.atan2(dz, dx)); if (sd < best.sd) best = { sd, s: p.s, w: p.r, D: .8, t: p === POOL ? 0 : 1 }; }
    const C = creekPts().p; let bd = 1e18, bt = 0;
    for (let i = 0; i < C.length - 1; i++) {
      const ax = C[i][0], az = C[i][1], dx = C[i + 1][0] - ax, dz = C[i + 1][1] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
      if (d < bd) { bd = d; bt = C[i][2] + (C[i + 1][2] - C[i][2]) * t; }
    }
    const w = creekW(bt), sd = Math.sqrt(bd) - w;
    if (sd < best.sd) best = { sd, s: POOL.s + (TAIL.s - POOL.s) * bt, w, D: .5, t: bt }; // 小木橋底下照常是溪（人走在橋面上，見 buildCreek 的 regionWalk）
    return best;
  }
  const nearCreek = (x, z) => x > 26 && x < 43 && z > 9 && z < 43;
  const BR = { t: .44 }; // 小木橋在小溪的哪裡（0＝瀑布潭、1＝溪尾小水潭）
  // 溪谷的剖面（世界公尺）：水裡是碗狀的溪床，岸邊略高於水面，往外以 0.32 的坡度回到原本的地面（只往下挖，岸太低的地方補高一點）
  function carve(hw, q) {
    const sd = q.sd * K, w = q.w * K, s = q.s;
    const hT = sd >= 0 ? s + .14 + .32 * sd : s + .14 - (.18 + q.D) * sm(0, w * .7, -sd);
    let h = Math.min(hw, hT); if (sd > .2 && sd < 3.2) h = Math.max(h, s + .1 + .08 * sd); return h;
  }
  regionTerrain((x, z, h) => {
    const r = Math.max(Math.abs(x), Math.abs(z)); if (r >= 42 || x * x + z * z < 300) return h;
    let hw = h * K; const m = maskAt(x, z);
    if (m > 0) {
      let add = 0; for (const [cx, cz, A, s] of HILLS) { const d2 = (x - cx) ** 2 + (z - cz) ** 2; if (d2 < 9 * s * s) add += A * Math.exp(-d2 / (2 * s * s)); }
      hw += add * m;
      const f = platF(x, z) * m; if (f > 0) hw += (PLAT.top - hw) * f;
    }
    if (nearCreek(x, z)) { const q = water(x, z); if (q.sd < 6) { const k = 1 - sm(40.2, 41.9, r); if (k > 0) hw += (carve(hw, q) - hw) * k; } }
    return hw / K;
  });

  /* ---------- 隨機的樹與石頭：這些地方不長（世界座標） ---------- */
  const STAR = { x: 11.5, z: -32.2, ry: -.34 }; // 看星星的躺椅（彩蛋「對流星許願」的引子）：北邊小徑東側的小丘頂，椅子朝著山谷
  const ZONES = [[-10.5, -30.5, 7.5], [-18, -35.5, 6], [-5.5, -26.5, 4.2], [-35.5, 18.5, 6.5], [STAR.x, STAR.z, 3.2]]; // 白樺丘、苔石丘、看星星的小丘（基礎單位：x, z, 半徑）
  const clearing = (x, z) => fbm(x * .05 + 3.1, z * .05 - 1.7, 61) < .37; // 林間空地：低頻雜訊挖出幾片大小不一的草地（約四分之一；再多就變成一整片空草原）
  regionAvoid((x, z) => {
    const bx = x / K, bz = z / K, r = Math.max(Math.abs(bx), Math.abs(bz)); if ((bx - SNOW.x) ** 2 + (bz - SNOW.z) ** 2 < 25) return true; if (r > 41.6) return false;
    if (nearCreek(bx, bz) && water(bx, bz).sd < 2.6) return true;
    if (platF(bx, bz) > .02 || (bx - PLAT.x) ** 2 + (bz - PLAT.z) ** 2 < 121) return true; // 台地和周圍一圈草地：隨機的樹會把整座方山擋住
    for (const [cx, cz, rr] of ZONES) if ((bx - cx) ** 2 + (bz - cz) ** 2 < rr * rr) return true;
    return clearing(bx, bz);
  });

  /* ============================================================
     場景物件
     ============================================================ */
  // 共用材質：solid＝一面一個顏色的低多邊形（風吹的幅度、夜光強度、物件中心都寫在頂點屬性 aFx，整塊只要一次繪製）；
  // water＝溪水、水潭、瀑布（沿著水流方向移動的白色水紋；aSpd＝流速，負數是彩虹：不流動、只在白天看得到）
  let MT = null;
  function mats() {
    if (MT) return MT;
    const U = { value: 0 }, FADE = { value: new THREE.Vector2(...(LOW ? [30, 46] : [46, 70])) }, solid = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .86, metalness: 0 });
    solid.onBeforeCompile = sh => {
      sh.uniforms.uWind = W.wind; sh.uniforms.uNight = U;
      sh.uniforms.uFade = FADE;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFx;\nattribute vec2 aB;\nuniform float uWind;\nuniform vec2 uFade;\nvarying float vGlow;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = aFx.y;
        if (aFx.x > 0.0) { float wS = sin(uWind * 1.6 + aFx.z * 0.31 + aFx.w * 0.23) * 0.7 + sin(uWind * 3.7 + aFx.z * 1.3 - aFx.w * 0.9) * 0.3;
          transformed.x += (wS + 0.35) * aFx.x; transformed.z += cos(uWind * 1.3 + aFx.w * 0.37 + aFx.z * 0.11) * aFx.x * 0.5; }
        if (aB.y > 0.5) transformed = mix(vec3(aFx.z, aB.x, aFx.w), transformed, 1.0 - smoothstep(uFade.x, uFade.y, distance(aFx.zw, cameraPosition.xz)));`); // aB.y＝小東西：遠了就往自己的底部 (aFx.z, aB.x, aFx.w) 縮小（同 fadeMat）
      // vGlow > 0：夜光（天黑後亮起來）；vGlow < 0：草地反上來的光（只有白天，朝下的面才不會只剩半球光的深綠地面色，疊石、懸出崖邊的岩板底下不再一片黑）
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vGlow > 0.0 ? vGlow * (0.05 + uNight * 1.3) : -vGlow * (1.0 - uNight));');
    };
    solid.customProgramCacheKey = () => 'plainSolid';
    const water = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .07, metalness: .1, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); // 雙面透明材質預設會分兩次畫（多一次繪製），水面不需要
    water.onBeforeCompile = sh => {
      sh.uniforms.uWind = W.wind; sh.uniforms.uNight = U;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSpd;\nvarying vec2 vFl;\nvarying float vSpd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFl = uv; vSpd = aSpd;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWind;\nuniform float uNight;\nvarying vec2 vFl;\nvarying float vSpd;\n' + GLSL_DETAIL)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float wRb = step(vSpd, -0.5), wA = tN(vec2(vFl.x * 4.0, vFl.y * 0.9 - uWind * vSpd)), wB = tN(vec2(vFl.x * 9.0 + 3.0, vFl.y * 1.9 - uWind * vSpd * 1.35));
          float foam = smoothstep(0.6, 0.86, wA * 0.6 + wB * 0.4) * (1.0 - wRb) * clamp(abs(vSpd) * 0.4 + 0.3, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.99, 1.0), foam * 0.8);
          diffuseColor.a = min(1.0, diffuseColor.a + foam * 0.25) * (1.0 - wRb * uNight);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float wq = (wA + wB * 0.5) * 0.05 * (1.0 - wRb); normal = tPerturb(-vViewPosition, normal, vec2(dFdx(wq), dFdy(wq)));`)
        // 水自己帶一點光（和池塘一樣），夜裡流動的白色水紋映著月光。瀑布與水沫（aSpd ≥ 1.5）夜裡不自己發亮：
        // 顏色幾乎是白的，原本夜裡是整個山谷最亮的東西，像一條發光的紙條；只留一點月光下的淡藍
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat wN = step(1.5, vSpd) * uNight;\ntotalEmissiveRadiance += diffuseColor.rgb * (0.2 + wRb * 0.5) * (1.0 - wN * 0.85) + vec3(0.55, 0.7, 0.9) * foam * uNight * (0.45 - wN * 0.3);');
    };
    water.customProgramCacheKey = () => 'plainWater';
    return (MT = { U, solid, water });
  }
  // 零件收集器（世界座標）：add(幾何, 顏色 或 (面法線 nx,ny,nz, 面中心 cx,cy,cz, 面編號) → 顏色, 矩陣, { sw 風吹（×離地高度²，同 windMat）, by 地面高度, ax/az 物件中心（同一棵樹一起擺）, gl 夜光, bo 地面反光（看得到底面的石頭） })
  function kit(fd = 0) {
    const parts = []; let nv = 0;
    const add = (geo, col, m, o = {}) => { const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose(); if (m) g.applyMatrix4(m); parts.push([g, col, fd && !o.fd ? Object.assign({}, o, { fd }) : o]); nv += g.attributes.position.count; };
    const done = (mat, far, shadow) => {
      if (!nv) return null;
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), fx = new Float32Array(nv * 4), fb = new Float32Array(nv * 2), c = new THREE.Color(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(); let o = 0;
      for (const [g, cl, op0] of parts) {
        const p = g.attributes.position.array, k = p.length / 3, fixed = typeof cl === 'function' ? null : new THREE.Color(cl); pos.set(p, o * 3);
        let op = op0; if (op.ax == null) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9; for (let v = 0; v < p.length; v += 3) { x0 = Math.min(x0, p[v]); x1 = Math.max(x1, p[v]); y0 = Math.min(y0, p[v + 1]); z0 = Math.min(z0, p[v + 2]); z1 = Math.max(z1, p[v + 2]); } op = Object.assign({ by: y0 }, op, { ax: (x0 + x1) / 2, az: (z0 + z1) / 2 }); } // 沒有物件中心的零件（岩石、落葉）：用自己的外框中心與底部
        for (let v = 0; v < k; v++) { fb[(o + v) * 2] = op.by || 0; fb[(o + v) * 2 + 1] = op.fd || 0; }
        for (let f = 0; f < k; f += 3) {
          const i = f * 3; e1.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]); e2.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]); n.crossVectors(e1, e2).normalize();
          const fc = fixed || c.set(cl(n.x, n.y, n.z, (p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3, f / 3));
          const gl = op.bo && n.y < .3 ? -op.bo * Math.min(1, (.3 - n.y) / 1.3) : op.gl || 0; // bo＝地面反光：越朝下的面補得越多（側面只補一點）
          for (let v = f; v < f + 3; v++) { const j = (o + v) * 3, hh = Math.max(0, p[v * 3 + 1] - (op.by || 0)); col[j] = fc.r; col[j + 1] = fc.g; col[j + 2] = fc.b; nor[j] = n.x; nor[j + 1] = n.y; nor[j + 2] = n.z; fx.set([op.sw ? op.sw * hh * hh : 0, gl, op.ax || 0, op.az || 0], (o + v) * 4); }
        }
        o += k; g.dispose();
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aFx', new THREE.BufferAttribute(fx, 4)); geo.setAttribute('aB', new THREE.BufferAttribute(fb, 2));
      geo.computeBoundingBox(); geo.computeBoundingSphere(); parts.length = 0; nv = 0;
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.userData.plain = 1; return chunkObj(m, far, shadow);
    };
    return { add, done, n: () => nv };
  }
  // 在 (x, z) 擺一個物件：回傳 put(幾何, 顏色, 本地位置、旋轉、縮放, 覆寫選項)；本地 y＝離地高度，o.s 整個物件一起縮放
  function obj(k, x, z, o = {}) {
    const y = o.y != null ? o.y : H(x, z) + (o.dy || 0), B = M4(x, y, z, o.rx || 0, o.ry || 0, 0, o.s || 1), op = { sw: o.sw || 0, by: y, ax: x, az: z, gl: o.gl || 0 };
    return (geo, col, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, oo) => k.add(geo, col, B.clone().multiply(M4(px, py, pz, rx, ry, rz, sx, sy, sz)), oo ? Object.assign({}, op, oo) : op);
  }
  const blob = (s, d = 0) => jit(d ? new THREE.IcosahedronGeometry(1, 1) : new THREE.DodecahedronGeometry(1, 0), .3, s);
  // 岩石：朝上的面長苔、其餘每一面深淺不同（一面一個顏色）；sink＝埋進地面的比例
  const STONE = ['#8d948c', '#7f877f', '#9aa09a'];
  function rock(k, x, z, s, o = {}) {
    const seed = o.seed != null ? o.seed : Math.floor(hashN(x, z, 3) * 9973), base = new THREE.Color(o.c || STONE[seed % 3]), dark = base.clone().multiplyScalar(.84), lite = base.clone().multiplyScalar(1.08), moss = new THREE.Color(o.moss || '#6a9a4a'), mt = o.mt != null ? o.mt : .62;
    const y = (o.y != null ? o.y : H(x, z)) - s * (o.sink != null ? o.sink : .3);
    k.add(rk(seed, o.d || 0), (nx, ny, nz, cx, cy, cz, fi) => ny > mt ? moss : fi % 3 === 1 ? dark : fi % 3 === 2 ? lite : base, M4(x, y, z, o.rx || 0, o.ry != null ? o.ry : seed % 6.28, o.rz || 0, s * (o.sx || 1.15), s * (o.sy || .74), s * (o.sz || 1)), o.bo ? { bo: o.bo } : undefined);
    if (o.col !== false && s > .5) addCol({ x, z, r: s * (o.cr || .8) });
  }
  // 白樺：白色樹幹上一圈一圈的黑色橫紋、淡黃綠（或秋天的金黃）圓樹冠
  function birch(k, x, z, s, seed, gold) {
    const rd = seeded(seed), h = 3.3 + rd() * 1.4, a = obj(k, x, z, { s, ry: rd() * 6.28, sw: .0045, dy: -.1 }), C = gold ? ['#f3c84b', '#e9b13a', '#f8da6b'] : ['#a9d86b', '#8fc95a', '#c4e283'];
    // 樹皮的黑紋：一格（兩個三角形）一起上色，一圈裡只有相鄰的一兩格是黑的，才像白樺橫向的短紋（逐三角形上色會變成菱格）
    a(new THREE.CylinderGeometry(.09, .14, h, 6, 11), (nx, ny, nz, cx, cy, cz, fi) => { if (fi >= 132) return '#f2ede4'; const q = fi >> 1, col = Math.floor(q / 11), row = q % 11, r0 = hashN(row, seed, 5); return row > 0 && row < 10 && r0 < .62 && (col - Math.floor(r0 * 97) % 6 + 6) % 6 < 1 + (r0 < .2 ? 1 : 0) ? '#463e38' : '#f2ede4'; }, 0, h / 2, 0);
    a(new THREE.CylinderGeometry(.03, .05, .8, 4), '#f2ede4', .25, h * .7, .05, 0, 0, -.8);
    [[0, h + .2, 0, 1.05, 1], [.55, h - .4, .3, .74, 0], [-.5, h - .25, -.3, .8, 0], [.1, h + .8, -.15, .6, 0]].forEach(([px, py, pz, bs, d], i) => a(blob(seed * 7 + i, d), C[i % 3], px, py, pz, 0, i, 0, bs, bs * .9, bs));
    addCol({ x, z, r: .18 * s + .05, tree: 1 });
  }
  // 圓樹冠的闊葉樹（溪邊、山腳）
  function roundTree(k, x, z, s, seed, C = ['#5aa64b', '#4c9a45', '#6cb556']) {
    const rd = seeded(seed), h = 2.1 + rd() * .8, a = obj(k, x, z, { s, ry: rd() * 6.28, sw: .0045, dy: -.1 });
    a(new THREE.CylinderGeometry(.13, .22, h, 6), '#6b4d33', 0, h / 2, 0); a(new THREE.CylinderGeometry(.05, .08, .9, 5), '#6b4d33', .3, h * .82, .1, 0, 0, -.7);
    [[0, h + .55, 0, 1.25, 1], [.75, h + .2, .3, .9, 0], [-.7, h + .3, -.2, .95, 0], [.15, h + 1.1, -.35, .8, 0]].forEach(([px, py, pz, bs, d], i) => a(blob(seed * 5 + i, d), C[i % 3], px, py, pz, 0, i, 0, bs, bs * .85, bs));
    addCol({ x, z, r: .24 * s, tree: 1 });
  }
  // 松樹：三層圓錐，山脊上的帶一點雪
  function pine(k, x, z, s, seed, snow, col = true) {
    const rd = seeded(seed), a = obj(k, x, z, { s, ry: rd() * 6.28, sw: .0045, dy: -.15 }), G = ['#2f6b3f', '#3d8a4f', '#356f45'];
    a(new THREE.CylinderGeometry(.1, .17, 1.2, 5), '#5b4030', 0, .6, 0);
    [[1.05, 1.5, 1.3], [.82, 1.3, 2.05], [.58, 1.1, 2.7]].forEach(([r, hh, y], i) => { a(new THREE.ConeGeometry(r, hh, 7), G[i], 0, y, 0, 0, i * .4, 0); if (snow) a(new THREE.ConeGeometry(r * .8, hh * .4, 7), '#f4f8fb', 0, y + hh * .32, 0, 0, i * .4 + .2, 0); });
    if (col) addCol({ x, z, r: .2 * s, tree: 1 });
  }
  function shrub(k, x, z, s, seed, berry) {
    const a = obj(k, x, z, { s, ry: seed, sw: .05, dy: -.05 }), C = ['#4f9a45', '#3f8a3d', '#5aa64e'];
    [[0, .38, 0, .62], [.42, .3, .12, .46], [-.36, .3, -.12, .5]].forEach(([px, py, pz, bs], i) => a(blob(seed + i), C[i], px, py, pz, 0, i, 0, bs, bs * .82, bs));
    if (berry) for (let i = 0; i < 6; i++) a(new THREE.IcosahedronGeometry(.06, 0), berry, Math.cos(i * 2.4) * .45, .35 + (i % 3) * .14, Math.sin(i * 2.4) * .45);
  }
  function fern(k, x, z, s, seed, gl = 0) {
    const a = obj(k, x, z, { s, ry: seed, sw: .14, dy: -.02, gl });
    for (let i = 0; i < 7; i++) { const l = new THREE.ConeGeometry(.11, 1, 3, 1, true); l.translate(0, .5, 0); a(l, gl ? (i % 2 ? '#3fa58e' : '#4f9fb0') : (i % 2 ? '#3f8f4a' : '#52a75c'), 0, 0, 0, 0, i / 7 * PI2 + .3, 1 + (i % 3) * .12, 1, .9 + (i % 2) * .2, .25); }
  }
  function reeds(k, x, z, s, seed, y) {
    const a = obj(k, x, z, { s, y, sw: .12 });
    for (let i = 0; i < 6; i++) { const h = 1.05 + (i % 3) * .25, an = i * 1.7 + seed; a(new THREE.ConeGeometry(.03, h, 3, 1, true), i % 2 ? '#7c8c3a' : '#8fa048', Math.cos(an) * .16, h / 2, Math.sin(an) * .16, Math.cos(i) * .08, 0, Math.sin(i) * .08); if (i % 3 === 0) a(new THREE.CylinderGeometry(.04, .04, .22, 5), '#6b4423', Math.cos(an) * .16 + Math.sin(i) * .04, h - .1, Math.sin(an) * .16); }
  }
  // 一叢花（同一叢一兩種顏色，遠看才是一片一片的色塊）
  const FLW = new THREE.IcosahedronGeometry(1, 0);
  function flowers(k, x, z, n, rad, cols, seed) {
    const rd = seeded(seed);
    for (let i = 0; i < n; i++) {
      const a0 = rd() * 6.28, r = Math.sqrt(rd()) * rad, fx = x + Math.cos(a0) * r, fz = z + Math.sin(a0) * r; if (onPath(fx, fz) > .05 || regionWalkAt(fx, fz, .12)) continue; // 小木橋的石階、橋面底下不長花（花莖會從石板頂面穿出來）
      const h = .17 + rd() * .15, a = obj(k, fx, fz, { ry: rd() * 6.28, sw: .3, dy: -.02, gl: cols.gl || 0 });
      a(new THREE.CylinderGeometry(.012, .016, h, 3, 1, true), '#4f8a3f', 0, h / 2, 0, 0, 0, 0, 1, 1, 1, { gl: 0 });
      a(FLW.clone(), cols[i % cols.length], 0, h, 0, (rd() - .5) * .5, rd() * 2, 0, .1, .05, .1); // 扁扁的二十面體當花冠：平視時不會只剩一根莖
      a(new THREE.CircleGeometry(.036, 4), cols.c || '#fbbf24', 0, h + .046, 0, -Math.PI / 2, 0, 0);
    }
  }
  function shroom(k, x, z, s, cap, gl = 0) {
    const a = obj(k, x, z, { s, dy: -.01, gl });
    a(new THREE.CylinderGeometry(.045, .06, .26, 5, 1, true), '#f3ece0', 0, .13, 0, 0, 0, 0, 1, 1, 1, { gl: gl * .12 });
    a(new THREE.SphereGeometry(.15, 7, 3, 0, PI2, 0, Math.PI / 2), cap, 0, .24, 0, 0, 0, 0, 1, .72, 1);
  }
  // 落葉：貼在地面的小菱形
  function leaves(k, x, z, rad, n, cols, seed) {
    const rd = seeded(seed);
    for (let i = 0; i < n; i++) { const a0 = rd() * 6.28, r = Math.sqrt(rd()) * rad, lx = x + Math.cos(a0) * r, lz = z + Math.sin(a0) * r; if (onPath(lx, lz) > .1) continue; k.add(new THREE.CircleGeometry(.09 + rd() * .05, 4), cols[i % cols.length], M4(lx, H(lx, lz) + .03, lz, -Math.PI / 2 + (rd() - .5) * .3, 0, rd() * 6.28, 1, .62, 1)); }
  }
  // 兩點之間的一根圓木（倒木、樹根、欄杆）
  function seg(k, a, b, r, col, n = 6, r1 = r, o) { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); k.add(new THREE.CylinderGeometry(r1, r, L, n), col, new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), o); }
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const GLOWC = ['#38bdf8', '#818cf8', '#2dd4bf', '#c084fc']; // 夜光蘑菇的菇傘

  // 東西能不能擺在這裡（世界座標）：不壓小徑、不進小場景、不擋洞口與裂縫、不碰計程車走廊、不和既有的樹石重疊
  const KEEP_OBJ = [[45, 0, 12], [0, -45, 12], [-45, 0, 12], [7, 45, 11.5], [30, 22, 6], [-28, -28, 7], ...KEEP.filter(q => q[2] === 2.2).map(q => [q[0], q[1], 2.6])];
  function okAt(x, z, r = .8, wet = false) {
    const bx = x / K, bz = z / K;
    for (let a = 0; a < 5; a++) if (onPath(a ? x + Math.cos(a * 1.571) * r : x, a ? z + Math.sin(a * 1.571) * r : z) > .03) return false;
    if (nookAvoid(x, z) || (bx < -2 && bz > 3 && taxiD(bx, bz) < 6.3)) return false;
    for (const [kx, kz, r0] of KEEP_OBJ) if ((bx - kx) ** 2 + (bz - kz) ** 2 < (r0 + r / K) ** 2) return false;
    if (!wet && nearCreek(bx, bz) && water(bx, bz).sd < r / K + .12) return false;
    for (const c of colsNear(x, z)) { const d = c.box ? Math.hypot(x - clamp(x, c.box[0], c.box[2]), z - clamp(z, c.box[1], c.box[3])) : Math.hypot(x - c.x, z - c.z) - c.r; if (d < r) return false; }
    return true;
  }
  const flat = (x, z, r = 1) => Math.abs(H(x + r, z) - H(x - r, z)) + Math.abs(H(x, z + r) - H(x, z - r)) < .9 * r; // 坡度不大

  /* ---------- 東南：瀑布、瀑布潭、小溪、溪尾小水潭 ---------- */
  const WF = { x: 31.4, z0: 39.9, z1: 53.3, lips: [49.4, 46.6] }; // 瀑布（基礎單位）：從山脊頂的缺口一路沿著山壁流進瀑布潭，中途兩道岩階
  const wfx = z => WF.x + .22 * Math.sin(z * .8 + 1);
  const wfW = z => 1 + 1.05 * sm(53.3, 47.5, z) - .55 * sm(46.5, 43.5, z) + .3 * sm(41.2, 39.9, z); // 瀑布的半寬（公尺）：山壁上那段要寬，從工坊遠遠就看得到；山腳那段收成一道急流，進潭前再散開
  const wfLift = z => .3 + WF.lips.reduce((a, zl) => a + .55 * Math.exp(-(((z - zl) / .32) ** 2)), 0); // 水面離山壁的高度（岩階處把水推出去）
  function buildWater(wk) {
    const P = [], C = [], UV = [], SP = [], I = []; let n = 0; const c = new THREE.Color();
    const v = (x, y, z, col, a, u, w, sp) => { c.set(col); P.push(x, y, z); C.push(c.r, c.g, c.b, a); UV.push(u, w); SP.push(sp); return n++; };
    const ribbon = secs => { for (let i = 0; i < secs.length - 1; i++) { const A = secs[i], B = secs[i + 1]; for (let j = 0; j < A.length - 1; j++) I.push(A[j], B[j], A[j + 1], A[j + 1], B[j], B[j + 1]); } };
    // 兩個水潭：中心深、岸邊淺
    for (const p of [POOL, TAIL]) {
      const cx = p.x * K, cz = p.z * K, c0 = v(cx, p.s, cz, '#1f6a7c', .9, cx * .25, cz * .25, .12), RING = 30, rows = [];
      for (const k of [.55, 1.04]) { const row = []; for (let i = 0; i <= RING; i++) { const a = i / RING * PI2, R = poolR(p, a) * K * k, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R; row.push(v(x, p.s, z, k < 1 ? '#2c8494' : '#7ccbc8', k < 1 ? .86 : .6, x * .25, z * .25, .12)); } rows.push(row); }
      for (let i = 0; i < RING; i++) I.push(c0, rows[0][i + 1], rows[0][i]); ribbon([rows[1], rows[0]]); // 外圈由外往內接，三角形和中間的扇形同一面朝上（共用頂點的法線才不會互相抵消）
    }
    // 小溪：沿中線一段一段往下游，寬度跟著 creekW；兩端淡出，疊在水潭上不會一塊特別深
    { const Cp = creekPts().p, secs = []; let acc = 0;
      for (let i = 0; i < Cp.length; i += 2) {
        const [x, z, t] = Cp[i], j0 = Math.max(0, i - 2), j1 = Math.min(Cp.length - 1, i + 2), fx = Cp[j1][0] - Cp[j0][0], fz = Cp[j1][1] - Cp[j0][1], fl = Math.hypot(fx, fz) || 1, rx = fz / fl, rz = -fx / fl;
        if (i) acc += Math.hypot(x - Cp[i - 2][0], z - Cp[i - 2][1]) * K;
        const hw = (creekW(t) + .22) * K, s = POOL.s + (TAIL.s - POOL.s) * t + .015, X = x * K, Z = z * K, fade = sm(0, .05, t) * (1 - sm(.95, 1, t));
        secs.push([-1, -.45, 0, .45, 1].map(u => v(X + rx * hw * u, s, Z + rz * hw * u, Math.abs(u) > .9 ? '#7ccbc8' : u ? '#3592a0' : '#25788c', (Math.abs(u) > .9 ? .55 : .88) * fade, (u + 1) / 2, acc, .9))); // 中間深、兩岸淺
      }
      ribbon(secs); }
    // 瀑布：從山脊頂往下貼著山壁（每一點都在地面之上），最下面淡進瀑布潭。原本是一條離牆 0.3 m 的平帶子（遠看、側看都像貼在牆上的白布）：
    // - 橫剖面改成拱形：兩邊貼著岩壁、中間鼓出來（岩階處鼓得更多），側面看是一道有厚度的水
    // - 一條一條的直紋（白色水沫與透著藍的水交錯），遠看水紋糊掉了也還看得出是往下流的水；兩邊淡成水霧
    // - 縱向有變化：源頭、岩階下、落水處是白色水沫，中段透著藍
    { const secs = [], U = [-1, -.8, -.5, -.18, .18, .5, .8, 1], cW = new THREE.Color('#f7fcfe'), cS = [new THREE.Color('#8ccbda'), new THREE.Color('#e8f7fa'), new THREE.Color('#8fcedc')], cc = new THREE.Color(); let acc = 0, prev = null;
      for (let z = WF.z1; z >= WF.z0 - 1e-6; z -= .12) {
        const hw = wfW(z), X = wfx(z) * K, Z = z * K, L = wfLift(z), cy = Math.max(H(X, Z) + L, POOL.s + .03);
        if (prev) acc += Math.hypot(X - prev[0], cy - prev[1], Z - prev[2]); prev = [X, cy, Z];
        const end = sm(WF.z0, WF.z0 + .6, z), foam = Math.min(1, sm(52.5, 53.3, z) + sm(41.8, 40.3, z) + WF.lips.reduce((a, zl) => a + Math.exp(-(((z - zl + .45) / .55) ** 2)), 0));
        secs.push(U.map((u, j) => { const x = X + u * hw, e = j === 0 || j === U.length - 1; cc.copy(cS[e ? 0 : 1 + j % 2]).lerp(cW, foam * (e ? .35 : .8));
          return v(x, Math.max(H(x, Z) + .07 + (L + .34) * Math.sqrt(1 - u * u), POOL.s + .03), Z, cc, (e ? .28 : .84 + .12 * foam) * end, (u + 1) / 2, acc, 3.2); }));
      }
      ribbon(secs); }
    // 水沫與水霧：一團團半透明的白色低多邊形（和水同一個網格，不多一次繪製；aSpd 2＝翻滾的水沫，夜裡和瀑布一樣不自己發亮）。
    // 落水處一圈、往上飄的幾團淡淡的霧、兩道岩階下各一排、山腳那段兩側的水花（原本是不透明的白色扁石頭，夜裡變成一條條深藍色的線）
    { const ico = jit(new THREE.IcosahedronGeometry(1, 0), .3, 17).attributes.position, rd = seeded(97);
      const puff = (x, y, z, s, sy, a) => { const o = rd() * 9; for (let i = 0; i < ico.count; i++) { const px = ico.getX(i), py = ico.getY(i), pz = ico.getZ(i); I.push(v(x + px * s, y + py * s * sy, z + pz * s, '#f7fcfe', a, px * .4 + o, py * .4 + pz * .3 + o, 2)); } };
      const bx = wfx(WF.z0) * K, bz = (WF.z0 - .15) * K;
      for (let j = 0; j < 9; j++) { const an = j / 9 * PI2 + rd() * .4, r = .55 + rd() * .9; puff(bx + Math.cos(an) * r * 1.3, POOL.s + .08, bz + Math.sin(an) * r * .8, .42 + rd() * .25, .55, .62); }
      for (let j = 0; j < 4; j++) puff(bx + (rd() - .5) * 2.4, POOL.s + .7 + j * .45, bz + .3 + j * .35, .75 + rd() * .35, .7, .16);
      WF.lips.forEach(zl => { const X = wfx(zl - .45) * K, hw = wfW(zl - .45); for (let j = 0; j < 4; j++) { const x = X + (j / 3 * 2 - 1 + (rd() - .5) * .3) * hw * .62, z = (zl - .4 - rd() * .25) * K; puff(x, H(x, z) + wfLift(zl - .45) + .2, z, .4 + rd() * .2, .75, .72); } }); // 一小簇大小不一的水沫（排成一列的話側看像一串珠子）
      for (let z = 40.6; z < 43; z += .8) [-1, 1].forEach(e => { const x = wfx(z) * K + e * wfW(z) * 1.02, Z = z * K; puff(x, Math.max(H(x, Z), POOL.s) + .25, Z, .24 + rd() * .12, .7, .35); }); }
    // 彩虹：瀑布潭上方的水霧裡，白天淡淡的一道（只有從北邊、平地這一側看得到正面）
    { const cx = WF.x * K, cz = 41.4 * K, cy = .6, R0 = 4.2, B = ['#f87171', '#fb923c', '#fde047', '#86efac', '#7dd3fc', '#a78bfa'], N = 24, rows = [];
      for (let b = 0; b <= B.length; b++) { const row = [], r = R0 + b * .16; for (let i = 0; i <= N; i++) { const a = .18 * Math.PI + i / N * .64 * Math.PI, e = Math.sin(i / N * Math.PI); row.push(v(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz, B[Math.min(B.length - 1, b)], .42 * e * e, 0, 0, -1)); } rows.push(row); }
      for (let b = 0; b < B.length; b++) for (let i = 0; i < N; i++) { const a0 = rows[b][i], a1 = rows[b][i + 1], b0 = rows[b + 1][i], b1 = rows[b + 1][i + 1]; I.push(a0, b0, a1, a1, b0, b1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aSpd', new THREE.Float32BufferAttribute(SP, 1)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, wk); m.renderOrder = 1; m.userData.plain = 1; return chunkObj(m, 230, false);
  }
  function buildCreek(ks, kf) {
    const rd = seeded(311), PK = POOL.x * K, PZ = POOL.z * K;
    // 瀑布兩側的濕岩石（越下面越大）、源頭的岩縫（岩階下與落水處的水沫在 buildWater，和水同一個半透明網格）
    for (let z = 41; z < 46.6; z += .62) {
      const hw = wfW(z) / K, k = (z - 41) / 5.6;
      [-1, 1].forEach(sd => { if (rd() < .15) return; const x = (wfx(z) + sd * (hw + .3 + rd() * .35)) * K, Z = (z + (rd() - .5) * .3) * K; rock(ks, x, Z, .75 + (1 - k) * .45 + rd() * .3, { c: '#7a817a', moss: '#5d8f45', sink: .4, col: false, mt: .6 }); });
    }
    [[-.75, .1], [.7, -.1], [0, .7]].forEach(([dx, dz], i) => rock(ks, (wfx(WF.z1) + dx) * K, (WF.z1 + dz) * K, .9 + i * .1, { c: '#a3aaa8', moss: '#eef2f6', sink: .35, col: false, mt: .5 })); // 源頭：雪線上的岩縫
    // 瀑布潭：岸邊圓石、西岸一塊可以坐的大平石、東岸夜裡發光的蘑菇與蕨類、蘆葦
    for (let i = 0; i < 13; i++) { const a = i / 13 * PI2 + rd() * .3; if (Math.abs(wrapA(a - Math.PI / 2)) < .55) continue; const R = poolR(POOL, a) * K + .2 + rd() * .4, x = PK + Math.cos(a) * R, z = PZ + Math.sin(a) * R; rock(ks, x, z, .32 + rd() * .3, { sink: .35, col: false, mt: .85 }); }
    { const a = Math.PI + .15, R = poolR(POOL, a) * K + 1.5, x = PK + Math.cos(a) * R, z = PZ + Math.sin(a) * R; rock(ks, x, z, 1.15, { sy: .45, sink: .25, seed: 77, moss: '#7aa85a', mt: .7 }); }
    for (let i = 0; i < 6; i++) { const a = -.7 + i * .28 + rd() * .1, R = poolR(POOL, a) * K + 1 + rd() * 1.2, x = PK + Math.cos(a) * R, z = PZ + Math.sin(a) * R; shroom(kf, x, z, 1 + rd() * .5, GLOWC[i % 4], 1); }
    for (let i = 0; i < 7; i++) { const a = 2.3 + i * .55 + rd() * .2, R = poolR(POOL, a) * K + 1.3 + rd() * 1.4, x = PK + Math.cos(a) * R, z = PZ + Math.sin(a) * R; if (okAt(x, z, .3)) fern(kf, x, z, .7 + rd() * .3, i * 3, i % 3 ? 0 : .7); }
    { const a = -2.1, R = poolR(POOL, a) * K + .3; reeds(kf, PK + Math.cos(a) * R, PZ + Math.sin(a) * R, 1, 3, POOL.s - .15); }
    const Cp = creekPts().p; let run = 0;
    // 小木橋：一座微微拱起的木板橋，兩邊有欄杆（碰撞），兩頭各一塊石階、墊兩塊石頭。橋面是可以走的表面（regionWalk）：
    // 從兩頭的石階走上去、沿著拱起的橋面走過溪，溪水照常從橋底下流過（原本橋面貼著水面、橋下墊高成淺灘，過橋其實是涉水）
    { const i = Math.round(Cp.length * BR.t), [x, z, t] = Cp[i], fx = Cp[i + 3][0] - Cp[i - 3][0], fz = Cp[i + 3][1] - Cp[i - 3][1], fl = Math.hypot(fx, fz), ux = fx / fl, uz = fz / fl, rx = uz, rz = -ux;
      const X = x * K, Z = z * K, Ls = (creekW(t) + 1.15) * K, ry = Math.atan2(-rz, rx), PL = ['#b08458', '#a07850', '#c09068'], at = u => [X + rx * u, Z + rz * u];
      // 橋面（木板頂面）的高度 deck(u)：u＝沿著橋身離橋中心的距離；橋頭比橋腳的地面高 0.22、也比外面石階底下的地面高 0.16（岸往外還在變高的那頭不會低過岸），
      // 中間再拱起 0.42，最陡約 0.3（走得上去，坡度上限 1.1）
      const gE = sd => [H(...at(sd * Ls)), H(...at(sd * (Ls + .42)))], end = sd => { const [g0, g1] = gE(sd); return Math.max(g0 + .22, g1 + .16); };
      const yA = end(-1), yB = end(1), ARC = .42, deck = u => yA + (yB - yA) * (u + Ls) / (2 * Ls) + ARC * (1 - (u / Ls) ** 2), tilt = u => Math.atan((yB - yA) / (2 * Ls) - 2 * ARC * u / (Ls * Ls));
      Object.assign(BR, { X, Z, rx, rz, Ls, y: deck(0) });
      for (let u = -Ls, n = 0; u <= Ls + 1e-6; u += .32, n++) { const [px, pz] = at(u); ks.add(new THREE.BoxGeometry(.29, .07, 1.5), PL[n % 3], M4(px, deck(u) - .035 + (n % 2) * .008, pz, 0, ry + (hashN(n, 3, 7) - .5) * .04, tilt(u))); }
      // 兩根順著拱的橋樑（木板底下）、溪岸上的四根短樁（從岸邊撐著橋樑，看起來是架在岸上，不是浮著）
      const beam = (u0, u1, o, dy, w, col) => { const [ax, az] = at(u0), [bx, bz] = at(u1), ya = deck(u0) + dy, yb = deck(u1) + dy, L = Math.hypot(u1 - u0, yb - ya); ks.add(new THREE.BoxGeometry(L + .02, w, w), col, M4((ax + bx) / 2 + ux * o, (ya + yb) / 2, (az + bz) / 2 + uz * o, 0, ry, Math.atan2(yb - ya, u1 - u0))); };
      [-1, 1].forEach(e => { for (let k = 0; k < 6; k++) beam(-Ls - .12 + k * (2 * Ls + .24) / 6, -Ls - .12 + (k + 1) * (2 * Ls + .24) / 6, e * .55, -.14, .13, '#7a5a3c');
        [-1, 1].forEach(sd => { const u = sd * (Ls - .55), [px, pz] = at(u), qx = px + ux * e * .55, qz = pz + uz * e * .55, gy = H(qx, qz); seg(ks, V3(qx, gy - .3, qz), V3(qx, deck(u) - .16, qz), .07, '#6b4d33', 6); }); });
      [-1, 1].forEach(e => {
        let prev = null;
        for (const k of [-.97, -.5, 0, .5, .97]) { const u = Ls * k, [bx, bz] = at(u), px = bx + ux * e * .78, pz = bz + uz * e * .78, p = V3(px, deck(u), pz); seg(ks, V3(px, p.y - .25, pz), V3(px, p.y + .8, pz), .055, '#6b4d33', 6); if (prev) { seg(ks, V3(prev.x, prev.y + .74, prev.z), V3(px, p.y + .74, pz), .04, '#8b6544', 6); seg(ks, V3(prev.x, prev.y + .4, prev.z), V3(px, p.y + .4, pz), .03, '#8b6544', 5); } prev = p; }
        for (let k = 0, n = Math.ceil(2 * Ls / .45); k <= n; k++) { const u = -Ls + k * 2 * Ls / n; addCol({ x: X + rx * u + ux * e * .8, z: Z + rz * u + uz * e * .8, r: .1 }); } // 欄杆：走在橋上不會從旁邊穿出去（兩頭對稱、到最後一根柱子）；橋底下也過不去：橋面離溪床不到 1.6 公尺，人鑽不過
        [-1, 1].forEach(sd => rock(ks, X + rx * sd * (Ls + .25) + ux * e * .95, Z + rz * sd * (Ls + .25) + uz * e * .95, .42, { sink: .4, col: false, mt: .8, seed: 880 + (e + 1) * 2 + (sd + 1) / 2 }));
      });
      // 兩頭的石階：一塊扁平的七角石板，頂面在地面和橋頭中間（地面 → 石階 → 橋頭，每級約 0.11）；靠岸的那頭埋進土坡
      const steps = [-1, 1].map(sd => { const u = sd * (Ls + .42), [px, pz] = at(u), top = Math.max(gE(sd)[1] + .05, (sd < 0 ? yA : yB) - .11); ks.add(jit(new THREE.CylinderGeometry(.5, .56, .4, 7), .04, 890 + sd), (nx, ny) => ny > .6 ? '#b4b8ae' : '#8d948c', M4(px, top - .2, pz, 0, ry + .3, 0, 1, 1, .9)); return [px, pz, top]; });
      regionWalkStrip(...at(-Ls), ...at(Ls), .76, t => deck((2 * t - 1) * Ls), 'wood', t => deck((2 * t - 1) * Ls) - .25); // 橋面：木板寬 1.5，邊上留一點；底面＝木板＋橋樑底下
      steps.forEach(([sx, sz, top]) => regionWalk((px, pz) => (px - sx) ** 2 + (pz - sz) ** 2 < .25 ? top : null, [sx - .5, sz - .5, sx + .5, sz + .5], 'rock')); }
    // 溪岸：水邊的石頭（三五顆一組）、彎道內側的蘆葦、稍遠一點的蕨類與藍色小花
    for (let i = 8; i < Cp.length - 8; i += 3) {
      const [x, z, t] = Cp[i], fx = Cp[i + 3][0] - Cp[i - 3][0], fz = Cp[i + 3][1] - Cp[i - 3][1], fl = Math.hypot(fx, fz), rx = fz / fl, rz = -fx / fl, w = creekW(t), bend = (Cp[i + 3][0] - 2 * x + Cp[i - 3][0]) * rx + (Cp[i + 3][1] - 2 * z + Cp[i - 3][1]) * rz;
      run = (run + 1) % 7; if (run > 4 || Math.abs(t - BR.t) < .05) continue; // 小木橋兩頭留空
      [-1, 1].forEach(sd => {
        const sX = (x + rx * sd * (w + .12 + rd() * .2)) * K, sZ = (z + rz * sd * (w + .12 + rd() * .2)) * K; if (rd() < .6) rock(ks, sX, sZ, .22 + rd() * .26, { sink: .4, col: false, seed: i * 2 + (sd > 0 ? 1 : 0), mt: 1.1, c: ['#a7aca4', '#959b93', '#b6bab2'][i % 3] });
        if (bend * sd > .01 && rd() < .45) { const s = POOL.s + (TAIL.s - POOL.s) * t; reeds(kf, (x + rx * sd * (w - .1)) * K, (z + rz * sd * (w - .1)) * K, .85 + rd() * .3, i, s - .2); }
        if (bend * sd > .012 && rd() < .6) { // 彎道內側的小沙洲：順著水流的淺色長橢圓，上面幾顆白色、灰色的小卵石
          const s = POOL.s + (TAIL.s - POOL.s) * t, gx = (x + rx * sd * (w + .12)) * K, gz = (z + rz * sd * (w + .12)) * K, rz0 = Math.atan2(-fz, fx), L = .9 + rd() * .5;
          kf.add(new THREE.CircleGeometry(1, 8), i % 2 ? '#d6c8a4' : '#cdbf9b', M4(gx, Math.max(H(gx, gz), s + .03) + .03, gz, -Math.PI / 2, 0, rz0, L, .45 + rd() * .15, 1));
          for (let j = 0; j < 4; j++) { const u = (rd() - .5) * 1.4 * L, px = gx + fx / fl * u + rx * sd * (rd() - .5) * .4, pz = gz + fz / fl * u + rz * sd * (rd() - .5) * .4, r = .06 + rd() * .07; kf.add(new THREE.DodecahedronGeometry(r, 0), j % 2 ? '#e7e5e4' : '#a8a29e', M4(px, Math.max(H(px, pz), s + .03) + r * .4, pz, rd(), rd() * 3, 0, 1, .6, 1)); }
        }
        const fX = (x + rx * sd * (w + 1.1 + rd() * 1.4)) * K, fZ = (z + rz * sd * (w + 1.1 + rd() * 1.4)) * K; if (rd() < .3 && okAt(fX, fZ, .4)) fern(kf, fX, fZ, .65 + rd() * .35, i + sd);
      });
    }
    [[.3, -1], [.55, 1], [.68, -1], [.82, 1]].forEach(([tt, sd], j) => { const i = Math.round(Cp.length * tt), [x, z, t] = Cp[i], fx = Cp[i + 3][0] - Cp[i - 3][0], fz = Cp[i + 3][1] - Cp[i - 3][1], fl = Math.hypot(fx, fz), o = creekW(t) + .9, X = (x + fz / fl * sd * o) * K, Z = (z - fx / fl * sd * o) * K; if (okAt(X, Z, .5)) glowBells(kf, X, Z, LOW ? 4 : 6, 330 + j); }); // 溪岸的夜光鈴蘭：夜裡沿著水邊一叢一叢亮著
    // 倒在溪上的一根老木頭（苔蘚、兩朵小蘑菇）：兩頭架在岸上
    { const i = Math.round(Cp.length * .22), [x, z, t] = Cp[i], fx = Cp[i + 3][0] - Cp[i - 3][0], fz = Cp[i + 3][1] - Cp[i - 3][1], fl = Math.hypot(fx, fz), rx = fz / fl, rz = -fx / fl, L = (creekW(t) + 1.5) * K;
      const ax = x * K - rx * L, az = z * K - rz * L, bx = x * K + rx * L, bz = z * K + rz * L, a = V3(ax, H(ax, az) + .22, az), b = V3(bx, H(bx, bz) + .3, bz);
      seg(ks, a, b, .3, '#6b4d33', 8, .27); [[a, -.1], [b, .1]].forEach(([p]) => ks.add(new THREE.CircleGeometry(.29, 8), '#c8a27a', new THREE.Matrix4().lookAt(p, a === p ? b : a, V3(0, 1, 0)).setPosition(p)));
      for (let j = 0; j < 3; j++) { const k = .25 + j * .25, p = a.clone().lerp(b, k); ks.add(new THREE.SphereGeometry(.33, 7, 3, 0, PI2, 0, Math.PI / 2), '#5b8f3e', M4(p.x, p.y + .2, p.z, 0, Math.atan2(rx, rz), 0, .9, .32, 1.6)); }
      [.62, .7].forEach((k, j) => { const p = a.clone().lerp(b, k), m = obj(kf, p.x + (j - .5) * .12, p.z, { y: p.y + .22, s: .7 - j * .2 }); m(new THREE.CylinderGeometry(.045, .06, .2, 5, 1, true), '#f3ece0', 0, .1, 0); m(new THREE.SphereGeometry(.15, 7, 3, 0, PI2, 0, Math.PI / 2), '#e5484d', 0, .19, 0, 0, 0, 0, 1, .72, 1); }); // 木頭背上的兩朵小紅菇
      for (let j = 0; j <= 6; j++) { const p = a.clone().lerp(b, j / 6); addCol({ x: p.x, z: p.z, r: .38 }); } }
    // 踏腳石：巨樹東邊，五顆平平的大石頭橫過溪面，石面高出水面約 15 公分、往下一直埋進溪床（不會浮在水裡）。
    // 石面是可以走的表面（regionWalk）：從岸邊一顆一顆踩過去；在溪床裡涉水走過去會撞到中間那幾顆（石面比溪床高 0.45 公尺以上，跨不上去的表面當成牆），跳起來才上得去
    STEP.list = [];
    { const i = Math.round(Cp.length * .58), [x, z, t] = Cp[i], fx = Cp[i + 3][0] - Cp[i - 3][0], fz = Cp[i + 3][1] - Cp[i - 3][1], fl = Math.hypot(fx, fz), rx = fz / fl, rz = -fx / fl, s = POOL.s + (TAIL.s - POOL.s) * t;
      Object.assign(STEP, { x: x * K, z: z * K, rx, rz, w: creekW(t) * K });
      [-1.9, -.95, 0, .95, 1.9].forEach((o, j) => { const X = x * K + rx * o + rz * (j % 2 ? .18 : -.12), Z = z * K + rz * o - rx * (j % 2 ? .18 : -.12), sy = .75, y = Math.max(H(X, Z), s) - .2, g = rk(600 + j), p = g.attributes.position; let top = 0; for (let v = 0; v < p.count; v++) top = Math.max(top, p.getY(v)); g.dispose();
        rock(ks, X, Z, .48, { y, sy, sink: 0, col: false, moss: '#9aa09a', mt: .9, seed: 600 + j, bo: .3 }); STEP.list.push([X, Z, y + top * .48 * sy * .9, .56]); }); // 石面：最高的頂點往下一點（頂面那一圈）
      const L = STEP.list, box = [Math.min(...L.map(q => q[0])) - .6, Math.min(...L.map(q => q[1])) - .6, Math.max(...L.map(q => q[0])) + .6, Math.max(...L.map(q => q[1])) + .6];
      STEP.surf = { fn: (px, pz) => { let top = null; for (const [sx, sz, sy, r] of L) if ((px - sx) ** 2 + (pz - sz) ** 2 < r * r && (top == null || sy > top)) top = sy; return top; } };
      regionWalk(STEP.surf.fn, box, 'rock'); }
    // 溪邊的樹：大多在東岸（西岸是巨樹的地方），三五棵成群
    [[.08, 1, 2.8], [.16, 1, 3.4], [.36, 1, 2.6], [.47, 1, 3.6], [.74, 1, 2.6], [.86, -1, 3], [.27, -1, 3.2], [.93, 1, 3.2]].forEach(([tt, side, off], j) => {
      const i = Math.min(Cp.length - 4, Math.max(3, Math.round(Cp.length * tt))), [x, z, t] = Cp[i], fx = Cp[i + 3][0] - Cp[i - 3][0], fz = Cp[i + 3][1] - Cp[i - 3][1], fl = Math.hypot(fx, fz), rx = fz / fl, rz = -fx / fl;
      const e = rx < 0 ? -1 : 1, X = (x + rx * e * side * (creekW(t) + off)) * K, Z = (z + rz * e * side * (creekW(t) + off)) * K; // side 1＝東岸（x 較大的一側）
      if (Math.max(Math.abs(X), Math.abs(Z)) / K < 41 && okAt(X, Z, 1.2) && [-1, 1].every(e => Math.hypot(X - BR.X - BR.rx * BR.Ls * e, Z - BR.Z - BR.rz * BR.Ls * e) > 2.6 * K)) { if (j % 3 === 2) pine(ks, X, Z, 1 + rd() * .2, 70 + j); else roundTree(ks, X, Z, .95 + rd() * .3, 50 + j, j % 2 ? ['#5aa64b', '#4c9a45', '#6cb556'] : ['#6fb35a', '#5fa64f', '#82c46a']); }
    });
    // 溪邊草地的花：藍色勿忘我、白色雛菊、粉紅色
    [[34.8, 27.5, ['#93c5fd', '#bfdbfe']], [33.2, 36.6, ['#f8fafc', '#fef9c3']], [40, 19.5, ['#f9a8d4', '#fbcfe8']], [33.5, 21.5, ['#c4b5fd', '#ddd6fe']]].forEach(([x, z, c], j) => { if (!LOW || j % 2 === 0) flowers(kf, x * K, z * K, LOW ? 9 : 16, 2.2, c, 70 + j); });
    // 溪尾小水潭：睡蓮與一朵蓮花、岸邊圓石、蘆葦、樹樁椅、三隻黃色小鴨
    { const cx = TAIL.x * K, cz = TAIL.z * K, wy = TAIL.s;
      for (let i = 0; i < 6; i++) { const a = rd() * PI2, r = (.25 + rd() * .5) * poolR(TAIL, a) * K, s = .28 + rd() * .22; kf.add(new THREE.CylinderGeometry(s, s, .03, 10, 1, false, .35, PI2 - .7), ['#3f8f45', '#5aa64e', '#6dbb5c'][i % 3], M4(cx + Math.cos(a) * r, wy + .02, cz + Math.sin(a) * r, 0, rd() * PI2, 0)); }
      { const x = cx - 1.2, z = cz + .8; for (let k = 0; k < 6; k++) { const b = k / 6 * PI2; kf.add(new THREE.SphereGeometry(.06, 6, 4), k % 2 ? '#f9a8d4' : '#fdf2f8', M4(x + Math.cos(b) * .06, wy + .09, z + Math.sin(b) * .06, 0, -b, .65, 2.1, .7, 1)); } kf.add(new THREE.SphereGeometry(.04, 6, 4), '#facc15', M4(x, wy + .11, z)); }
      for (let i = 0; i < 11; i++) { const a = i / 11 * PI2 + rd() * .3, R = poolR(TAIL, a) * K + .15 + rd() * .45, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R; if (water(x / K, z / K).sd < -.05 && Math.abs(wrapA(a - Math.atan2(Cp[Cp.length - 1][1] - TAIL.z, Cp[Cp.length - 1][0] - TAIL.x))) < .5) continue; rock(ks, x, z, .28 + rd() * .3, { sink: .35, col: false, mt: .85 }); }
      [[-2.3, 1.6], [1.4, -2.2]].forEach(([a, k]) => { const R = poolR(TAIL, a) * K * .92; reeds(kf, cx + Math.cos(a) * R, cz + Math.sin(a) * R, 1.05, k * 3, wy - .2); });
      { const a = Math.PI + .5, R = poolR(TAIL, a) * K + 1.6, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, s = obj(ks, x, z, { dy: -.05 }); s(new THREE.CylinderGeometry(.36, .42, .5, 9), '#7a5a3c', 0, .25, 0); s(new THREE.CylinderGeometry(.35, .35, .02, 9), '#c8a27a', 0, .51, 0); s(new THREE.CylinderGeometry(.2, .2, .025, 9), '#a07850', 0, .515, 0); addCol({ x, z, r: .45 }); }
      // 小鴨：一隻大的帶兩隻小的排成一列，跟著水波輕輕晃
      const duck = (x, z, s, ry) => { const d = obj(kf, x, z, { y: wy, s, ry, sw: .35 }); d(new THREE.SphereGeometry(.2, 8, 6), '#fde047', 0, .1, 0, 0, 0, 0, 1, .72, 1.3); d(new THREE.SphereGeometry(.12, 8, 6), '#fde047', 0, .3, .17); d(new THREE.ConeGeometry(.045, .12, 6), '#fb923c', 0, .28, .32, Math.PI / 2); d(new THREE.ConeGeometry(.06, .14, 4), '#facc15', 0, .17, -.27, -2.2); [-1, 1].forEach(e => d(new THREE.SphereGeometry(.022, 5, 4), '#1f2937', e * .075, .33, .26)); };
      duck(cx + .9, cz - .5, 1, -2.4); duck(cx + 1.45, cz - .05, .58, -2.2); duck(cx + 1.9, cz + .35, .55, -2.5);
    }
  }
  const STEP = { list: [], got: new Set(), surf: null }; // 踏腳石：[x, z, 石面高度, 站得上去的半徑]（彩蛋：從一岸踩到另一岸）；surf＝登記給 regionWalk 的石面
  const SNOW = { x: 17.5, z: 54 }; // 山脊頂的雪地小家族（基礎單位）：從台地的望遠鏡看過去，視線剛好擦過巨樹樹冠的西邊

  /* ---------- 南面山壁：山脊上的松樹線、山壁下緣的岩脈、山腳的樹與灌木（只放物件，不動地形） ---------- */
  function buildSouthFace(kSE, kSW) {
    const rd = seeded(421), kAt = x => x > 0 ? kSE : kSW, crack = (x, z) => Math.hypot(x - 7, z - 45) < 11.2, wfZone = (x, z) => Math.abs(x - WF.x) < 3.3 && z > 39, taxi = (x, z) => x > -29.5 && x < -10.5 && z < 47.5; // 計程車隧道口的頭牆＋翼牆約 x −28～−12
    // 山脊頂：三五棵一群的雪松，群與群之間留空
    for (let x = -40; x <= 40; x += LOW ? 3.4 : 2.4) {
      if (vnoise(x * .22, 3.7, 5) < .4) continue;
      for (let j = 0; j < (rd() < .5 ? 2 : 1); j++) { const bx = x + (rd() - .5) * 1.6, bz = 53.6 + rd() * 2.2; if (crack(bx, bz) || wfZone(bx, bz) || Math.hypot(bx - SNOW.x, bz - SNOW.z) < 4.5) continue; const X = bx * K, Z = bz * K; if (okAt(X, Z, 1)) pine(kAt(bx), X, Z, 1.05 + rd() * .5, 1000 + x * 7 + j, true, false); } // 雪地小家族旁邊不種樹（望遠鏡要看得到）
    }
    // 山脊頂的雪地小家族：三隻雪白的小史萊姆排排坐、看著山谷（從平地看只是三個小白點，要用台地上的望遠鏡才看得清楚；夜裡會微微發光）
    { let zt = SNOW.z, ht = -1e9; for (let zz = 52; zz < 56.5; zz += .1) { const h = H(SNOW.x * K, zz * K); if (h > ht) { ht = h; zt = zz; } } // 坐在稜線靠山谷這一側：從台地看過去不會被稜線擋住下半身
      const X = SNOW.x * K, Z = (zt - .45) * K, y = H(X, Z); Object.assign(SNOW, { X, Z, Y: y });
      [[-1.5, 0, 1.4], [0, .3, 1.1], [1.3, .05, .9]].forEach(([dx, dz, sc], i) => { const a = obj(kSE, X + dx, Z + dz, { s: sc, ry: Math.PI + (i - 1) * .25, dy: -.14, gl: .45 });
        a(new THREE.SphereGeometry(.5, 10, 7), i === 1 ? '#e0f2fe' : '#f8fafc', 0, .34, 0, 0, 0, 0, 1, .72, 1); a(new THREE.SphereGeometry(.1, 6, 4), '#ffffff', -.17, .55, .3, 0, 0, 0, 1.3, .8, .6);
        [-1, 1].forEach(e => { a(new THREE.SphereGeometry(.055, 6, 4), '#1f2937', e * .15, .43, .43, 0, 0, 0, 1, 1.25, .6, { gl: 0 }); a(new THREE.SphereGeometry(.06, 6, 4), '#fda4af', e * .27, .35, .4, 0, 0, 0, 1, .55, .35); }); });
      const f = obj(kSE, X + 2.5, Z + .4, { dy: -.1, s: 1.3 }); f(new THREE.CylinderGeometry(.025, .03, 1.5, 4), '#6b4d33', 0, .75, 0); f(new THREE.CylinderGeometry(.3, .3, .02, 3), '#ef4444', .26, 1.32, 0, Math.PI / 2, 0, 0, 1, 1, .55);
    } // 山脊本來就是白的，不另外墊雪堆（平放或順著坡傾斜，從台地仰望都像一片浮在半空的白盤子）
    // 山壁中段的松樹線（約 11～15 m 的等高線上，三五棵一群，比山脊頂的小）。山壁本身的橫紋就是岩層，不另外貼岩板：
    // 陡壁上的岩板不管平放還是順著坡躺，遠看都像黏在牆上的盤子。月光裂縫、瀑布、計程車隧道口附近都不放
    const zAt = (x, y) => { for (let z = 44; z < 54; z += .1) if (H(x * K, z * K) >= y) return z; return null; };
    for (let x = -38; x <= 38; x += LOW ? 3.2 : 2.2) {
      if (vnoise(x * .19, 7.7, 29) < .5) continue; const bx = x + (rd() - .5) * 1.2, bz = zAt(bx, 11.5 + rd() * 3.5); if (bz == null || crack(bx, bz) || wfZone(bx, bz) || taxi(bx, 44)) continue;
      pine(kAt(bx), bx * K, bz * K, .7 + rd() * .25, 1700 + Math.round(x * 5), rd() < .35, false);
    }
    // 山壁下緣的岩脈：兩三塊半埋的大岩石（顏色接近山壁），讓平地和山壁的交界不是一條直線
    for (let i = 0; i < (LOW ? 4 : 7); i++) {
      const bx = -38.5 + (i + .2 + rd() * .6) * (77 / (LOW ? 4 : 7)), bz = 44.4 + rd() * 1.4; if (crack(bx, bz) || wfZone(bx, bz) || taxi(bx, bz)) continue; const k = kAt(bx);
      [[0, 0, 1.9 + rd() * .5], [1.7, -.55, 1.15], [-1.4, -.4, .9]].forEach(([dx, dz, sz], j) => { if (j === 2 && rd() < .5) return; rock(k, (bx + dx) * K, (bz + dz) * K, sz, { sy: .85, sink: .5, col: false, mt: .55, c: ['#8a8f86', '#7e847b', '#959a91'][j] }); });
    }
    // 山腳：樹、灌木與大石頭成群，接住平地的草地
    for (let x = -40; x <= 40; x += LOW ? 2.6 : 1.8) {
      const n = vnoise(x * .16, 9.1, 7); if (n < .38) continue;
      const bx = x + (rd() - .5) * 1.2, bz = 42.6 + rd() * 2.6; if (crack(bx, bz) || wfZone(bx, bz) || taxi(bx, bz)) continue;
      const X = bx * K, Z = bz * K, k = kAt(bx), r = rd(); if (!okAt(X, Z, 1)) continue;
      if (r < .3) roundTree(k, X, Z, 1 + rd() * .35, 1300 + Math.round(x * 3)); else if (r < .5) pine(k, X, Z, 1.05 + rd() * .35, 1400 + Math.round(x * 3)); else if (r < .82) shrub(k, X, Z, 1 + rd() * .5, 1500 + Math.round(x * 3), rd() < .3 ? '#dc2626' : null); else rock(k, X, Z, .8 + rd() * .6, { mt: .5 });
    }
  }

  /* ---------- 東北：觀景台地 ---------- */
  function buildPlateau(ks, kf) {
    const rd = seeded(511), CX = PLAT.x * K, CZ = PLAT.z * K, top = PLAT.top, L = Math.hypot(PLAT.dx, PLAT.dz), ra = Math.atan2(PLAT.dz / L, PLAT.dx / L);
    const Rw = a => PLAT.r * (1 + .09 * Math.sin(a * 3 + 1.3) + .05 * Math.sin(a * 5 + .4)) * K, at = (a, d) => [CX + Math.cos(a) * d, CZ + Math.sin(a) * d];
    // 斷崖：三層橫向的岩層（崖頂的淺沙色、崖腰的灰色、崖腳的大石頭），扁平的石板順著崖壁的切線排，遠看是一圈一圈的地層；
    // 頂上一圈矮石頭當作邊（有碰撞，不會一腳踩空）、崖腳外的碎石（緩坡那一側都不放）
    const tan = a => Math.atan2(-Math.cos(a), -Math.sin(a)), BAND = [['#cdbd9f', '#c2b192'], ['#a89f91', '#9c9385'], ['#aca393', '#9f968a', '#b6ad9e']]; // 苔只長在最平的頂面（mt 高），岩層才不會被切成一塊一塊的綠斑
    // 順著崖壁切線的長條岩石：沿長邊排三個碰撞圓（一個圓蓋不住兩頭，崖腳走過去會整個人走進石頭裡、石頭從畫面上消失）
    const colAlong = (x, z, ry, hl, r) => { for (const e of [-1, 0, 1]) addCol({ x: x + Math.cos(ry) * hl * e, z: z - Math.sin(ry) * hl * e, r }); };
    // 崖頂岩板底下（往內 0.9 m、沿切線兩頭）至少要有一處地面頂得到：西北角被野餐區的保留範圍壓低成斜坡，那裡的岩板會整塊懸空
    const grounded = (x, z, a, hl, yb) => [[0, 0], [-.9, 0], [-.5, -.6], [-.5, .6]].some(([dr, dt]) => H(x + Math.cos(a) * dr - Math.sin(a) * dt * hl, z + Math.sin(a) * dr + Math.cos(a) * dt * hl) > yb - .1);
    for (let a = 0; a < PI2; a += .3) {
      const g = Math.abs(wrapA(a - ra)); if (g < .6) continue;
      const aa = a + (rd() - .5) * .1, R = Rw(aa);
      { const [x, z] = at(aa, R + .3), s = 1.3 + rd() * .25, y = top - .65; if (grounded(x, z, aa, s * 1.6, y - s * .45 * 1.1)) rock(ks, x, z, s, { y, sink: 0, col: false, c: BAND[0][Math.round(a * 7) % 2], moss: '#7aa85a', mt: .86, sx: 1.6, sy: .45, sz: 1, ry: tan(aa), bo: .45 }); }
      { const [x, z] = at(aa + .15, R + .95), s = 1.45 + rd() * .3; rock(ks, x, z, s, { sink: .2, col: false, c: BAND[1][Math.round(a * 5) % 2], moss: '#6f9e4c', mt: .9, sx: 1.5, sy: .8, sz: .9, ry: tan(aa + .15), bo: .45 }); colAlong(x, z, tan(aa + .15), s * .75, s * .78); }
      if (g > .8 && Math.round(a / .3) % 2) { const [x, z] = at(aa + .05, R + 2.3), s = 1.3 + rd() * .45; rock(ks, x, z, s, { sink: .3, col: false, c: BAND[2][Math.round(a * 3) % 3], moss: '#6f9e4c', mt: .75, sx: 1.2, sy: .85, ry: tan(aa), bo: .45 }); colAlong(x, z, tan(aa), s * .6, s * .82); }
      if (g > .8 && (aa < 1.9 || aa > 3.1)) { const [xr, zr] = at(aa + .08, R - .5); rock(ks, xr, zr, .42 + rd() * .15, { sink: .4, mt: .7, cr: .9, c: BAND[0][1] }); }
      const [x2, z2] = at(aa + .15, R + 4.2 + rd() * 1.6); if (okAt(x2, z2, .7)) rock(ks, x2, z2, .55 + rd() * .5, { sink: .3, c: BAND[2][Math.round(a * 11) % 3] });
      if (rd() < .45) { const [x3, z3] = at(aa - .1, R + 5.6 + rd() * 2); if (okAt(x3, z3, .5)) rock(ks, x3, z3, .3 + rd() * .25, { sink: .25, col: false, c: BAND[1][0] }); }
    }
    // 緩坡上的一條踏石小路（交錯的扁平石頭，順著坡面斜放；原本平放又埋 0.35，坡上那幾顆整顆埋進土裡、小路斷掉），兩旁零星的黃花
    for (let u = PLAT.r * .55 + PLAT.len; u > PLAT.r * .4; u -= .85) { const j = (Math.round(u * 3) % 2 ? .25 : -.25) + rampC(u), x = (PLAT.x + PLAT.dx / L * u - PLAT.dz / L * j) * K, z = (PLAT.z + PLAT.dz / L * u + PLAT.dx / L * j) * K, gx = (H(x + .4, z) - H(x - .4, z)) / .8, gz = (H(x, z + .4) - H(x, z - .4)) / .8; rock(kf, x, z, .38, { sy: .3, sink: .1, rx: Math.atan(-gz), ry: 0, rz: Math.atan(gx), col: false, moss: '#a3a89f', mt: .95, c: '#b4b8ae' }); }
    [[-2.6, .62], [2.7, .5], [-2.9, .3], [2.5, .78]].forEach(([v0, f], j) => { const u = PLAT.r + PLAT.len * f, v = v0 * rampW(u) / PLAT.w + rampC(u), x = (PLAT.x + PLAT.dx / L * u - PLAT.dz / L * v) * K, z = (PLAT.z + PLAT.dz / L * u + PLAT.dx / L * v) * K; flowers(kf, x, z, LOW ? 6 : 10, 1.3, ['#fde047', '#fef08a'], 520 + j); });
    // 頂上：面向平地的長椅與一盞小燈、望向瀑布的望遠鏡、一棵孤松、石堆、一段木欄杆、野花
    const P = (bx, bz) => [(PLAT.x + bx) * K, (PLAT.z + bz) * K];
    { const [x, z] = P(-2.3, .3), f = Math.atan2(-x, -z), b = obj(ks, x, z, { ry: f, dy: -.02 }); // 面向工坊
      b(new THREE.BoxGeometry(1.5, .08, .44), '#a07850', 0, .46, 0); b(new THREE.BoxGeometry(1.5, .34, .06), '#8b6544', 0, .76, -.2, -.14); [-.62, .62].forEach(px => { b(new THREE.BoxGeometry(.08, .46, .4), '#6b4d33', px, .23, 0); b(new THREE.BoxGeometry(.08, .5, .06), '#6b4d33', px, .7, -.21, -.14); }); addCol({ x, z, r: .75 }); }
    { const [x, z] = P(-2.7, 1.25), l = obj(ks, x, z, { dy: -.02 }); l(new THREE.CylinderGeometry(.05, .07, 1.6, 6), '#4a3424', 0, .8, 0); l(new THREE.BoxGeometry(.3, .05, .3), '#3f2a1c', 0, 1.62, 0); l(new THREE.BoxGeometry(.2, .26, .2), '#ffd27a', 0, 1.78, 0, 0, 0, 0, 1, 1, 1, { gl: 1.2 }); l(new THREE.ConeGeometry(.22, .16, 4), '#3f2a1c', 0, 1.98, 0, 0, Math.PI / 4, 0); addCol({ x, z, r: .15 }); }
    { const [x, z] = P(-1.75, 2.35), tx = SNOW.X, tz = SNOW.Z, ty = SNOW.Y + .6, y0 = H(x, z) - .02, yaw = Math.atan2(tx - x, tz - z), pitch = Math.atan2(ty - (y0 + 1.19), Math.hypot(tx - x, tz - z)); // 鏡筒對準山脊頂的小家族（目鏡高 1.19）
      PSC = Object.assign(scopeModel(x, z, y0, yaw, pitch), { home: [yaw, pitch], lim: [.42, .1, .2], zoom: 7, target: V3(tx, ty, tz), seen: scopeSeen }); // 望遠鏡（自己一個網格，鏡筒轉得動）：見下面的 scopeModel
      addCol({ x, z, r: .3 });
      PSC.it = addInter(hitBox(.8, 1.6, .8, x, H(x, z) + .9, z, W.scene), 'nook', 'plain_scope', '看看望遠鏡', { act: scopeAct }); }
    { const [x, z] = P(1.7, -1.5); pine(ks, x, z, 1.25, 530); leaves(kf, x, z, 1.4, LOW ? 6 : 12, ['#b08a5a', '#8b6b47'], 531); }
    { const [x, z] = P(2.55, .9); let y = 0; [[.42, .14], [.34, .13], [.27, .12], [.2, .1], [.13, .09]].forEach(([r, h], i) => { rock(ks, x + (i % 2 - .5) * .04, z, r * 1.1, { y: H(x, z) + y + h * .45, sx: 1, sy: h / r * .9, sink: 0, col: false, mt: .8, seed: 540 + i }); y += h; }); addCol({ x, z, r: .4 }); }
    { const r = PLAT.r - .32; let prev = null; for (let a = 1.95; a <= 3.1; a += .23) { const [x, z] = at(a, Rw(a) * (r / PLAT.r)), p = V3(x, H(x, z), z), s = obj(ks, x, z, { dy: -.05 }); s(new THREE.CylinderGeometry(.06, .07, .85, 5), '#6b4d33', 0, .42, 0); if (prev) { seg(ks, V3(prev.x, prev.y + .72, prev.z), V3(p.x, p.y + .72, p.z), .035, '#8b6544', 5); seg(ks, V3(prev.x, prev.y + .4, prev.z), V3(p.x, p.y + .4, p.z), .03, '#8b6544', 5); } addCol({ x, z, r: .12 }); prev = p; } }
    [[0, -.8, ['#fde047', '#ffffff'], 6], [-.6, 1.4, ['#f9a8d4', '#ffffff'], 5], [1.6, 1.3, ['#c4b5fd', '#fde047'], 5]].forEach(([bx, bz, c, n], j) => { const [x, z] = P(bx, bz); flowers(kf, x, z, LOW ? n : n * 2, 1.1, c, 560 + j); });
    [[-3.2, 7.4], [2.4, 7.6], [6.4, 5]].forEach(([bx, bz], j) => { const [x, z] = P(bx, bz); if (okAt(x, z, .6)) glowBells(kf, x, z, LOW ? 4 : 7, 580 + j); }); // 南面崖腳：夜裡從東邊小徑看過來，岩壁下一排小亮點
    // 台地北邊與東邊的山腳：比較高的松樹群，從平地看台地才有背景（緩坡在西北，不擋路）
    [[2, -7.2], [5.6, -5.6], [7.4, -2], [6.6, 2.8]].forEach(([bx, bz], j) => { const [x, z] = P(bx, bz); if (okAt(x, z, 1.2)) pine(ks, x, z, 1.25 + rd() * .3, 570 + j); });
  }
  /* ---------- 望遠鏡：走到目鏡後面、彎腰、眼睛貼上去，再慢慢放大（可重用：W.scopeRig，之後空島上的望遠鏡也用這一套） ----------
     按 E：鏡頭繞著望遠鏡走到目鏡後方的站位 → 彎腰（眼睛往前、往下到鏡筒軸上）→ 沿著鏡筒軸貼近目鏡：真的 3D 目鏡越來越大，
     接手的是一張蓋滿畫面的「目鏡」（scLens：在著色器裡用光線算出眼罩、鏡筒內壁、場鏡；和真的目鏡同一個大小、同一個位置、同一個投影），
     眼罩蓋滿整個畫面時才藏起望遠鏡模型和手（不然眼睛會在鏡筒裡看到它們）→ 場鏡透光 → 慢慢放大。
     看的時候滑鼠／觸控拖曳小幅轉動鏡筒（有範圍、放越大轉越慢、有一點重量），模型跟著轉；E／Esc／空白鍵／移動＝放大退回、眼睛離開目鏡、站直、退一步。
     減少動態（RM）：每一段都縮短、沒有晃動，但仍然是連續的（不硬切）。模型是自己的網格（才轉得動）：平常多 1 次繪製，看的時候再多 1 次（目鏡） */
  const SC_R = .026, SC_ZN = .012, SC_CUP = 1.95; // 目鏡的內徑（公尺）、貼上去以後眼睛離眼罩多遠、眼罩外緣（× 內徑，和模型的眼罩一樣大）
  const SCA = new THREE.Euler(0, 0, 0, 'YXZ'), SCM = new THREE.Matrix4(), SCV = new THREE.Vector3(), SCE = new THREE.Vector3(), SCD = new THREE.Vector3(), SCT = new THREE.Vector3();
  // 望遠鏡模型：底座＋支柱不動、鏡筒（球關節以上）繞支點轉。o.parent：給了就不交給 cullChunks（空島自己管顯示）
  // 回傳 { m, pv 支點（世界）, eye 目鏡（鏡筒本地：+z＝鏡筒指向）, yaw, pitch, aim(yaw, pitch), hide(on) }
  function scopeModel(x, z, y0, yaw, pitch, o = {}) {
    const k = kit(), PV = 1.04, AX = .15, Z = Math.PI / 2, at = (px, py, pz, rx = 0, rz = 0) => M4(x + px, y0 + py, z + pz, rx, 0, rz);
    k.add(new THREE.CylinderGeometry(.22, .3, .12, 8), '#64748b', at(0, .06, 0));
    k.add(new THREE.CylinderGeometry(.05, .075, PV - .14, 6), '#475569', at(0, .12 + (PV - .14) / 2, 0));
    const h0 = k.n(), hp = (geo, col, px, py, pz, rx = Z, rz = 0) => k.add(geo, col, at(px, PV + py, pz, rx, rz)); // 鏡筒（CylinderGeometry 轉 rx＝90°：頂面朝 +z）
    hp(new THREE.SphereGeometry(.07, 8, 6), '#334155', 0, 0, 0, 0);
    hp(new THREE.BoxGeometry(.065, .06, .09), '#475569', 0, .05, 0, 0); hp(new THREE.BoxGeometry(.05, .018, .36), '#334155', 0, AX - .1, -.02, 0); // 托座、鳩尾板
    hp(new THREE.CylinderGeometry(.098, .09, .64, 12), '#f97316', 0, AX, .02); // 鏡筒
    hp(new THREE.CylinderGeometry(.118, .112, .17, 12), '#fde68a', 0, AX, .41); hp(new THREE.CylinderGeometry(.084, .084, .012, 12), '#1e3a5f', 0, AX, .5); // 遮光罩、物鏡
    hp(new THREE.CylinderGeometry(.106, .106, .04, 12), '#fb923c', 0, AX, .25); [-.13, .07].forEach(zz => hp(new THREE.CylinderGeometry(.104, .104, .03, 12), '#334155', 0, AX, zz)); // 裝飾環、兩個鏡筒夾
    hp(new THREE.CylinderGeometry(.092, .092, .03, 12), '#334155', 0, AX, -.31); hp(new THREE.CylinderGeometry(.036, .036, .1, 8), '#1f2937', 0, AX, -.37); // 後蓋、調焦筒
    hp(new THREE.CylinderGeometry(.014, .014, .12, 6), '#94a3b8', 0, AX - .02, -.36, 0, Z); hp(new THREE.CylinderGeometry(.04, .05, .08, 10), '#111827', 0, AX, -.46); // 調焦鈕、目鏡＋往眼睛張開的眼罩
    hp(new THREE.BoxGeometry(.016, .04, .016), '#334155', 0, AX + .1, .04, 0); hp(new THREE.CylinderGeometry(.021, .021, .2, 6), '#e2e8f0', 0, AX + .125, .04); // 尋星鏡
    const m = k.done(mats().solid, o.far || 160, true), g = m.geometry, n = g.attributes.position.count - h0, pv = new THREE.Vector3(x, y0 + PV, z);
    const ref = new Float32Array(n * 3), nref = new Float32Array(n * 3); // 鏡筒每個頂點相對支點的位置與法線（沒轉之前）
    for (let i = 0; i < n * 3; i += 3) { const j = h0 * 3 + i; ref[i] = g.attributes.position.array[j] - pv.x; ref[i + 1] = g.attributes.position.array[j + 1] - pv.y; ref[i + 2] = g.attributes.position.array[j + 2] - pv.z; nref.set(g.attributes.normal.array.subarray(j, j + 3), i); }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y0 + .6, z), 1.1); // 鏡筒怎麼轉都在裡面
    if (o.parent) { const i = W.chunks.indexOf(m); if (i >= 0) W.chunks.splice(i, 1); o.parent.add(m); }
    const sc = { m, pv, y0, eye: new THREE.Vector3(0, AX, -.5), yaw, pitch, mask: 1,
      aim(y, p) { // 轉鏡筒：只有那一段頂點重新擺（幾百個，只在轉過以後、看得到之前做一次）
        sc.yaw = y; sc.pitch = p; SCM.makeRotationFromEuler(SCA.set(-p, y, 0)); const A = g.attributes.position, N = g.attributes.normal;
        for (let i = 0; i < n * 3; i += 3) { SCV.fromArray(ref, i).applyMatrix4(SCM).add(pv).toArray(A.array, h0 * 3 + i); SCV.fromArray(nref, i).applyMatrix4(SCM).toArray(N.array, h0 * 3 + i); }
        A.needsUpdate = N.needsUpdate = true;
      },
      hide(on) { if (on && m.layers.mask) { sc.mask = m.layers.mask; m.layers.mask = 0; } else if (!on && !m.layers.mask) m.layers.mask = sc.mask; } }; // 圖層清空＝鏡頭和陰影都不畫（cullChunks 只管 visible）
    sc.aim(yaw, pitch); return sc;
  }

  // 蓋滿畫面的目鏡（一張全畫面的四邊形，最後才畫、不做深度測試）：眼睛在原點往 +z 看，鏡筒軸偏離眼睛 -uE；
  // 眼罩那一端在 z＝uZ（外緣以外透明：還沒貼上去時看到的是真的模型）、內壁到 z＝uZf 的場鏡為止，場鏡裡透明（看到外面），
  // 邊緣暗角、外紅內藍的色差、一道淡淡的反光。投影用放大前的視野（uTan、uAsp），所以放大時目鏡的框不會跟著變大
  // 著色器裡只放 ASCII（有些手機驅動不收非 ASCII 字元，game.js 的規則）。各段的意思：
  //   fw：內壁螺紋的反鋸齒（導數要在分支外面算）；s < uZ：眼罩，黑色橡膠，內緣一圈被鏡筒裡的光照到；
  //   groove：內壁的螺紋；wall：光從場鏡那頭進來，越裡面越亮、底下那面比較亮；
  //   s ≥ uZf：場鏡，透光以後是透明的（外面的景色），還沒透光是深色玻璃；cr／cb：色差只在最外圈，外紅內藍各一細圈
  const SC_FS = `uniform float uA, uZ, uZf, uR, uL, uTan, uAsp; uniform vec2 uE; uniform vec3 uSky; varying vec2 vP;
    void main() {
      vec2 d = vec2(vP.x * uTan * uAsp, vP.y * uTan);
      float a = dot(d, d), b = 2.0 * dot(uE, d), c = dot(uE, uE) - uR * uR, s = a > 1e-9 ? (-b + sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a) : 1e4;
      float sf = min(s, uZf), f = sf / .0058, fw = fwidth(f) * 2.0 + .02;
      vec3 base = vec3(.026, .028, .035), rgb; float al;
      if (s < uZ) {
        float r = length(uE + uZ * d) / uR; al = 1.0 - smoothstep(${SC_CUP - .1}, ${SC_CUP}, r);
        rgb = (base + uSky * .07 * smoothstep(1.0, 1.1, r) * (1.0 - smoothstep(1.1, 1.6, r))) * al;
      } else {
        float k = clamp((sf - uZ) / max(uZf - uZ, 1e-4), 0.0, 1.0); vec2 p = (uE + sf * d) / uR;
        float tri = abs(fract(f) - .5) * 2.0, groove = smoothstep(.62 - fw, .62 + fw, tri);
        vec3 wall = base + uSky * (.04 + .5 * pow(k, 2.4)) * (.78 - .22 * p.y) * (1.0 - .3 * groove * (1.0 - k * .7)) + uSky * .22 * smoothstep(.86, 1.0, k);
        if (s < uZf) { rgb = wall; al = 1.0; }
        else {
          float r = length(p), e = smoothstep(.955, 1.0, r);
          float cr = smoothstep(.9, .972, r) * (1.0 - smoothstep(.972, 1.0, r)), cb = smoothstep(.82, .9, r) * (1.0 - smoothstep(.9, .955, r));
          float arc = (1.0 - smoothstep(.0, .045, abs(r - .74))) * smoothstep(.35, .95, dot(p / max(r, 1e-4), vec2(-.7071, .7071)));
          vec3 lens = (1.0 - uL) * (vec3(.03, .045, .07) + uSky * .06 * r) + uL * ((vec3(.5, .12, .05) * cr + vec3(.06, .16, .45) * cb) * .2 + vec3(.05) * arc);
          float lensA = mix(.94, .55 * smoothstep(.45, 1.0, r), uL);
          rgb = mix(lens, wall, e); al = mix(lensA, 1.0, e);
        }
      }
      gl_FragColor = vec4(rgb, al) * uA;
    }`;
  const SR = { on: 0, ts: 1 }; // 正在看的那一架與各段進度（0～1）：A 走到站位、B 彎腰、L 貼近目鏡、T 場鏡透光、Z 放大、S 退一步
  function scLens() {
    if (SR.lens) return SR.lens;
    const u = { uA: { value: 0 }, uZ: { value: .4 }, uZf: { value: .45 }, uR: { value: SC_R }, uL: { value: 0 }, uTan: { value: .73 }, uAsp: { value: 1.78 }, uE: { value: new THREE.Vector2() }, uSky: { value: new THREE.Color() } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SC_FS,
      extensions: { derivatives: true }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); // 預乘透明：變暗與色差的加色同一次畫完
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; m.renderOrder = 1e6; m.layers.enableAll(); m.visible = false; m.matrixAutoUpdate = false; W.scene.add(m);
    return (SR.lens = { m, u });
  }
  const scMoving = () => KEYS.has('KeyW') || KEYS.has('KeyA') || KEYS.has('KeyS') || KEYS.has('KeyD') || KEYS.has('ArrowUp') || KEYS.has('ArrowDown') || KEYS.has('ArrowLeft') || KEYS.has('ArrowRight') || !!(IN.jx || IN.jy);
  const scE = t => t * t * t * (t * (t * 6 - 15) + 10); // 起步、停下都慢（smootherstep）
  // 開始看：d＝scopeModel 的回傳值，再加上 home [yaw, pitch]（預設方向）、lim [左右, 往下, 往上]（可以轉多少，弧度）、zoom（放到多大，度）、target（V3）、seen()（看到目標時一次）
  // 站得到嗎：腳和底座差不多高、水平 2.4 公尺內（準星的射線不測地形，看看類互動也沒有距離上限：斷崖下、遠處都不該「走」過去）。
  // 也拿來每格開關互動提示（it.off），站不到就不出現「看看望遠鏡」
  const scReach = d => !!P && Math.abs(P.y - d.y0) < .6 && Math.hypot(P.x - d.pv.x, P.z - d.pv.z) < 2.4;
  // 走位時繞開碰撞（長椅、路燈、石堆…）：和 tryMove 一樣把點推到碰撞圓／方塊外面；碰撞清單在按 E 時抓一次（走位都在支點 3 公尺內）
  const SCP = [0, 0];
  function scPush(x, z) {
    const hi = typeof ISLE !== 'undefined' && ISLE.high;
    for (const c of SR.cols) {
      if (c.yr ? (P.y < c.yr[0] || P.y > c.yr[1]) : hi) continue;
      if (c.box) { const cx = clamp(x, c.box[0], c.box[2]), cz = clamp(z, c.box[1], c.box[3]), dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz); if (l < P.r && l > 1e-4) { x = cx + dx / l * P.r; z = cz + dz / l * P.r; } }
      else { const dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz), R = c.r + P.r; if (l < R && l > 1e-4) { x = c.x + dx / l * R; z = c.z + dz / l * R; } }
    }
    SCP[0] = x; SCP[1] = z; return SCP;
  }
  function scopeUse(d) {
    if (SR.on || !P || GUI.kind || RIDE.on || INTRO.on || TITLE.on) return false;
    if (d.y0 != null && !scReach(d)) return false;
    const lim = d.lim || [.4, .1, .2], oy = clamp(wrapA(d.yaw - d.home[0]), -lim[0], lim[0]), op = clamp(d.pitch - d.home[1], -lim[1], lim[2]);
    // 站位（目鏡後方 0.72 公尺）踩不到同一個高度（台地邊緣、斷崖）：不走過去
    { SCM.makeRotationFromEuler(SCA.set(-d.pitch, d.yaw, 0)); const e = SCE.copy(d.eye).applyMatrix4(SCM).add(d.pv), qx = e.x - Math.sin(d.yaw) * .72, qz = e.z - Math.cos(d.yaw) * .72;
      if (d.y0 != null && Math.abs(G(qx, qz, P.y) - d.y0) > .45) return false; }
    const sx = P.x, sz = P.z, eye = P.camY + P.eye, rm = RM();
    Object.assign(SR, { on: 1, d, lim, out: 0, A: 0, B: 0, L: 0, T: 0, Z: 0, S: 0, hid: 0, said: 0, seeT: 0, hint: 0, t: 0, armed: !scMoving(), step: 0, gui: 0, gh: 0, warm: 1, rm, hud: 0,
      oy, op, sy: oy, sp: op, vy: 0, vp: 0, hy: d.yaw, hp: d.pitch, eye0: P.eye, yaw0: P.yaw, pitch0: P.pitch, lx: sx, lz: sz, ly: P.yaw, lp: P.pitch, fovB: W.fov0 || 72, fovSet: null,
      a0: Math.atan2(sx - d.pv.x, sz - d.pv.z), r0: Math.hypot(sx - d.pv.x, sz - d.pv.z), y0: eye, cols: [...colsNear(d.pv.x, d.pv.z)] });
    const r1 = Math.hypot(d.eye.z, d.eye.x) + .72, arc = Math.abs(wrapA(Math.atan2(-Math.sin(d.yaw), -Math.cos(d.yaw)) - SR.a0)) * (SR.r0 + r1) / 2 + Math.abs(r1 - SR.r0); // 繞過去要走多遠（從正前方按 E 要繞半圈）
    SR.dA = clamp(.35 + arc / 1.7, .5, 2.6) * (rm ? .6 : 1);
    ['prompt', 'cross'].forEach(id => { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; }); // 「看看望遠鏡」的提示和準心：已經在看了
    // 先放進場景（全透明）畫一格：著色器在按下 E 的這一刻就編好，不會卡在貼近目鏡那一下；之後 uA＝0 的時候不畫（SR.warm）
    scLens(); SR.lens.u.uA.value = 0; SR.lens.m.visible = true;
    sfx.tick && sfx.tick();
    return true;
  }
  // 離開：放大退回 → 場鏡變暗 → 眼睛離開目鏡 → 站直 → 退一步（scopeStep 依序做完才把控制還給玩家）
  function scLeave() { if (SR.on && !SR.out) { SR.out = 1; scHint(false); } }
  // 立刻結束（被傳送、上車、開場）：不動玩家的位置，只把借來的東西還回去
  function scEnd() {
    const d = SR.d; if (!SR.on) return; SR.on = 0;
    if (SR.fovSet != null && W.fov0 === SR.fovSet) W.fov0 = SR.fovB; scHands(true); d.hide(false); if (d.yaw !== SR.hy || d.pitch !== SR.hp) d.aim(SR.hy, SR.hp);
    if (SR.lens) { SR.lens.m.visible = false; SR.lens.u.uA.value = 0; } scHint(false); scHud(false);
    ['prompt', 'cross'].forEach(id => { const el = document.getElementById(id); if (el) el.style.visibility = ''; });
  }
  // 看的時候打開「拿在手上的」介面（暫停的筆記本、地圖…：GX.mode＝held，道具是鏡頭前的 3D 模型）：道具正舉起來蓋住畫面，
  // 放大、目鏡疊層、收起來的手一次還原（不然道具會在 7° 的視野裡被畫成一大團、被目鏡框住，或收在 SR.hold 裡最後才冒出來）。
  // 眼睛還貼近目鏡時，望遠鏡模型先藏著（目鏡就在眼前 0.1～0.4 公尺，會擋在筆記本前面），站直到一半（B < 0.3）或介面收起來才放回來；
  // 站直、退一步照常在介面後面慢慢做完。紙卡類（背包…）是畫在畫面上的 DOM，不用這樣：照常在介面後面慢慢退
  function scGui() {
    const d = SR.d; SR.gui = 1; SR.Z = SR.T = 0; scLeave(); scHud(false);
    if (SR.hid) { SR.hid = 0; scHands(true); }
    if (SR.B > .3) { d.hide(true); SR.gh = 1; } else if (!SR.gh) d.hide(false);
    W.fov0 = SR.fovSet = SR.fovB; if (W.cam) { W.cam.fov = SR.fovB; W.cam.updateProjectionMatrix(); }
    if (SR.lens) { SR.lens.m.visible = false; SR.lens.u.uA.value = 0; }
  }
  // 眼睛湊近目鏡時（L > 0.3），畫在最上層的目標星星（#wp）和教學小卡（#coach）淡掉：不然會浮在目鏡、黑色的眼罩上，像畫在鏡筒外面的網頁元件
  function scHud(on) {
    on = !!on; if (on === !!SR.hud) return; SR.hud = on ? 1 : 0; document.body.classList.toggle('scoping', on);
    ['wp', 'coach'].forEach(id => { const el = document.getElementById(id); if (el) { el.style.transition = 'opacity .35s'; el.style.opacity = on ? '0' : ''; } });
  }
  // 手（和手上拿的東西）：眼睛貼在目鏡上時暫時收到一個不畫的群組裡（game.js 的 viewModelStep 每格都會把 VM.g.visible 設回來，所以不能只改 visible）
  function scHands(show) {
    if (typeof VM === 'undefined' || !W.cam) return; if (!SR.hold) { SR.hold = new THREE.Group(); SR.hold.visible = false; W.cam.add(SR.hold); }
    [VM.g, VM.prop].forEach(o => { if (o) (show ? W.cam : SR.hold).add(o); });
  }
  // 操作提示：一行小字，不是卡片。桌機放右下角（和搭車的提示同一個位置）；手機右下是按鈕，改放快捷列上方的正中間。
  // 每次出現都依當下的輸入方式重新擺（TOUCH 會隨實際輸入切換：先用滑鼠看過、再換觸控，不能留在右下角壓到按鈕）
  function scHint(on) {
    let h = document.getElementById('scopeHint');
    if (!h && on) { h = document.createElement('div'); h.id = 'scopeHint'; Object.assign(h.style, { position: 'fixed', zIndex: 7, color: 'rgba(255,255,255,.86)', fontSize: '13px', letterSpacing: '.08em', pointerEvents: 'none', textShadow: '0 1px 6px rgba(0,0,0,.75)', opacity: '0', transition: 'opacity .6s', whiteSpace: 'nowrap' }); document.body.appendChild(h); }
    if (!h) return; h.style.opacity = on ? '1' : '0'; if (!on) return;
    h.textContent = TOUCH ? '拖曳畫面：轉動望遠鏡　推搖桿／手掌鍵：離開' : '移動滑鼠：轉動望遠鏡　E／Esc：離開';
    // 觸控：貼在經驗條上面（快捷列的高度會隨畫面縮放）
    if (TOUCH) {
      const b = document.getElementById('xpbar') || document.getElementById('hotbar'), r = b && b.getBoundingClientRect();
      Object.assign(h.style, { left: '50%', right: '', transform: 'translateX(-50%)', bottom: r && r.height ? Math.round(innerHeight - r.top + 8) + 'px' : 'calc(max(16px, env(safe-area-inset-bottom)) + 60px)' });
    } else Object.assign(h.style, { left: '', right: '22px', transform: '', bottom: '26px' });
  }
  // E／F／Esc／空白鍵：看的時候都是「離開」（攔在 game.js 之前：不然 E 會去捏手上的東西、Esc 會打開筆記本、空白鍵會跳起來）
  addEventListener('keydown', e => {
    if (!SR.on || (typeof GUI !== 'undefined' && GUI.kind)) return; const k = e.code, tg = e.target;
    if ((k !== 'KeyE' && k !== 'KeyF' && k !== 'Escape' && k !== 'Space') || (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    if (k === 'Escape' && typeof locked === 'function' && locked()) W.unlockByUs = true; // 瀏覽器會順便放開滑鼠：不要因此跳出暫停的筆記本
    scLeave();
  }, true);
  // 鎖住滑鼠時按 Esc：瀏覽器自己拿去放開滑鼠，keydown 根本不會送到頁面。在 window 的捕獲階段先接住（比 game.js 掛在 document 上的早），
  // 當作「離開」、不跳出暫停的筆記本。W.unlockByUs 已經是 true＝我們自己放開的（Alt 放開滑鼠…），不算離開
  addEventListener('pointerlockchange', () => {
    if (!SR.on || GUI.kind || W.unlockByUs || typeof locked !== 'function' || locked()) return;
    W.unlockByUs = true; scLeave();
  }, true);
  addEventListener('pointerdown', e => { const t = e.target; if (!SR.on || GUI.kind || !(t && t.closest && t.closest('#btnAct, #btnJump'))) return; e.preventDefault(); e.stopImmediatePropagation(); scLeave(); }, true); // 手機：手掌鍵、跳躍鍵
  // 每段的進度往前／往回推（SR.ts：開發者工具的時間倍率，測試截圖時停在某一段）
  function scGo(k, on, dur, up, dt, sp) { if (on) SR[k] = clamp(SR[k] + (up ? 1 : -1) * dt * sp * SR.ts / dur, 0, 1); }
  function scopeStep(dt) {
    if (!SR.on) return; const d = SR.d, rm = SR.rm, sp = rm ? 1.7 : 1, lim = SR.lim; SR.t += dt;
    if (RIDE.on || INTRO.on || TITLE.on || (typeof GOD !== 'undefined' && GOD.on) || Math.hypot(P.x - SR.lx, P.z - SR.lz) > 1.2) return scEnd(); // 被傳送、上車：玩家已經不在這裡
    // 打開介面：拿在手上的（暫停的筆記本…）放大與目鏡一次還原（scGui），紙卡類照常慢慢退；身體都在介面後面慢慢離開。
    // 介面收起來時還沒退完：目鏡疊層照常接手（SR.gui＝0）
    if (GUI.kind) { if (!SR.gui && typeof GX !== 'undefined' && GX.mode === 'held') scGui(); else scLeave(); }
    else if (SR.gui) SR.gui = 0;
    if (!SR.armed) SR.armed = !scMoving(); else if (scMoving()) scLeave(); // 按 E 那一刻還按著的方向鍵不算：放開以後再按才算「走開」
    if (!SR.out) {
      scGo('A', 1, SR.dA, 1, dt, sp); scGo('B', SR.A > .7, .42, 1, dt, sp); scGo('L', SR.B > .92, .5, 1, dt, sp); scGo('T', SR.hid, .35, 1, dt, sp); scGo('Z', SR.T > .45, 1.05, 1, dt, sp);
    } else {
      scGo('Z', 1, .45, 0, dt, sp); scGo('T', SR.Z < .3, .22, 0, dt, sp); scGo('L', !SR.T && !SR.hid, .42, 0, dt, sp); scGo('B', SR.L < .35, .42, 0, dt, sp); scGo('S', SR.B < .5, .5, 1, dt, sp);
    }
    // 瞄準：game.js 的滑鼠／觸控照常加在 P.yaw／P.pitch 上，這裡把這一格加了多少換成鏡筒的轉動（放越大轉越慢、有範圍、帶一點重量）
    const dy = wrapA(P.yaw - SR.ly), dpt = P.pitch - SR.lp;
    if (SR.hid && !SR.out) { const k = W.cam.fov / SR.fovB * .9; SR.oy = clamp(SR.oy + dy * k, -lim[0], lim[0]); SR.op = clamp(SR.op + dpt * k, -lim[1], lim[2]); }
    const ky = Math.min(1, dt * 8), py0 = SR.sy, pp0 = SR.sp; SR.sy += (SR.oy - SR.sy) * ky; SR.sp += (SR.op - SR.sp) * ky;
    SR.vy += ((SR.sy - py0) / Math.max(dt, 1e-3) - SR.vy) * Math.min(1, dt * 10); SR.vp += ((SR.sp - pp0) / Math.max(dt, 1e-3) - SR.vp) * Math.min(1, dt * 10);
    const yaw = SR.hy = d.home[0] + SR.sy, pitch = SR.hp = d.home[1] + SR.sp;
    // 目鏡的位置與鏡筒方向
    SCM.makeRotationFromEuler(SCA.set(-pitch, yaw, 0)); const E = SCE.copy(d.eye).applyMatrix4(SCM).add(d.pv), dir = SCD.set(0, 0, 1).applyMatrix4(SCM), hx = Math.sin(yaw), hz = Math.cos(yaw);
    const eA = scE(SR.A), eB = scE(SR.B), eL = scE(SR.L), eS = scE(SR.S), pv = d.pv;
    // A：繞著支點走到站位（目鏡後方 0.72 公尺，站直），走的時候頭有一點點起伏
    const s1x = E.x - hx * .72 - pv.x, s1z = E.z - hz * .72 - pv.z, aa = SR.a0 + wrapA(Math.atan2(s1x, s1z) - SR.a0) * eA, rr = SR.r0 + (Math.hypot(s1x, s1z) - SR.r0) * eA;
    const nSt = Math.max(1, Math.round(Math.hypot(SR.r0 * Math.sin(SR.a0) - s1x, SR.r0 * Math.cos(SR.a0) - s1z) / .55));
    let px = pv.x + Math.sin(aa) * rr, pz = pv.z + Math.cos(aa) * rr, py = P.camY + SR.eye0 - (rm ? 0 : .022 * Math.abs(Math.sin(eA * Math.PI * nSt)) * (1 - eB));
    if (!SR.out && SR.A < 1 && Math.floor(eA * nSt + .5) > SR.step) { SR.step = Math.floor(eA * nSt + .5); try { sfx.step(footAt(), .45); } catch (e) { } }
    // S：站直以後往後退一步。站的位置（走位＋退一步）先繞開碰撞，彎腰再從這裡出發（眼睛本來就要靠近鏡筒，不推）
    px -= hx * .38 * eS; pz -= hz * .38 * eS;
    { const q = scPush(px, pz); px = q[0]; pz = q[1]; }
    // 保險：走位途中腳下和底座差太多（台地邊緣）就不再往前，改成離開
    if (!SR.out && SR.A < 1 && d.y0 != null && Math.abs(G(px, pz, P.y) - d.y0) > .65) scLeave();
    // B＋L：彎腰到鏡筒軸上（目鏡後 0.40），再沿著軸貼近；真的鏡頭停在目鏡後 0.10（再近會被近裁切面切掉），更近的交給 scLens
    const zl = .40 + (SC_ZN - .40) * eL, dr = Math.max(.1, zl);
    px += (E.x - dir.x * dr - px) * eB; py += (E.y - dir.y * dr - py) * eB; pz += (E.z - dir.z * dr - pz) * eB;
    // 看著目鏡前方一點（鏡筒軸上）：站著時是低頭看目鏡，彎下去以後自然就順著鏡筒看出去
    const qx = E.x + dir.x * .6 - px, qy = E.y + dir.y * .6 - py, qz = E.z + dir.z * .6 - pz, eT = scE(SR.T), sw = rm ? 0 : eT;
    let ly = Math.atan2(-qx, -qz), lp = Math.atan2(qy, Math.hypot(qx, qz)); const eA2 = scE(Math.min(1, SR.A * 1.3));
    ly = SR.yaw0 + wrapA(ly - SR.yaw0) * eA2; lp = SR.pitch0 + (lp - SR.pitch0) * eA2; lp += (-.1 - lp) * eS;
    const t = SR.t; ly += sw * .0014 * (Math.sin(t * .8 + .5) * .7 + Math.sin(t * 1.9) * .3); lp += sw * .0012 * (Math.sin(t * 1.13 + 1) * .7 + Math.sin(t * 2.3 + 2) * .3 + Math.sin(t * 1.6) * .4); // 手扶著鏡筒、呼吸的輕微晃動
    // 潛行也關掉：cameraStep 潛行時視野減 4°，放大和目鏡的投影都會差一截
    P.x = SR.lx = px; P.z = SR.lz = pz; P.vx = P.vz = 0; P.jb = 0; P.running = P.sneak = false; P.eye = py - P.camY; P.yaw = SR.ly = SR.yaw0 + wrapA(ly - SR.yaw0); P.pitch = SR.lp = lp;
    // 放大：改 W.fov0（cameraStep 會平順地跟過去）；中途換了畫面方向（resizeWorld 會重設 W.fov0）就改用新的基準
    if (SR.fovSet != null && W.fov0 !== SR.fovSet) SR.fovB = W.fov0;
    const zt = scE(SR.Z); W.fov0 = SR.fovSet = SR.fovB + ((d.zoom || 7) - SR.fovB) * zt;
    // 目鏡：和真的目鏡同一個大小、同一個投影；眼罩蓋滿整個畫面才藏起模型與手、才讓場鏡透光
    const L = SR.lens, u = L.u, cam = W.cam, tn = Math.tan(SR.fovB * Math.PI / 360), asp = cam.aspect, tm = tn * Math.min(1, asp), zf = SC_R / (.86 * tm); // 貼上去以後場鏡佔短邊的 86%
    u.uZ.value = zl; u.uZf.value = zl + zf - SC_ZN; u.uTan.value = tn; u.uAsp.value = asp; u.uL.value = eT;
    // 全透明時不畫（手機 LOW 省一次全畫面混合）；按 E 的那一格例外：先編好著色器。開過介面（SR.gui）就不再畫，不會蓋在手上的筆記本上
    u.uA.value = SR.gui ? 0 : 1 - smooth(.16, .24, zl); L.m.visible = u.uA.value > 0 || SR.warm > 0; SR.warm = 0;
    const cover = SC_CUP * SC_R / zl / tn > Math.hypot(asp, 1) * 1.08;
    if (!SR.hid && cover && u.uA.value >= 1 && !SR.out) { SR.hid = 1; d.hide(true); scHands(false); try { sfx.tick && sfx.tick(); } catch (e) { } }
    if (SR.hid && SR.out && !SR.T) { SR.hid = 0; if (d.yaw !== yaw || d.pitch !== pitch) d.aim(yaw, pitch); d.hide(false); scHands(true); }
    scHud(!SR.gui && SR.L > .3);
    if (SR.gh && (SR.B < .3 || !SR.gui)) { SR.gh = 0; if (d.yaw !== yaw || d.pitch !== pitch) d.aim(yaw, pitch); d.hide(false); }
    const sky = W.scene.fog ? W.scene.fog.color : W.scene.background && W.scene.background.isColor ? W.scene.background : null; if (sky) u.uSky.value.copy(sky).convertLinearToSRGB(); else u.uSky.value.setRGB(.7, .8, .9);
    u.uE.value.set(clamp(sw * (.0011 * Math.sin(t * .8) + .0005 * Math.sin(t * 2.1 + 1)) - (rm ? 0 : SR.vy * .015), -.006, .006), clamp(sw * (.0009 * Math.sin(t * 1.05 + 2) + .0004 * Math.sin(t * 2.6)) + (rm ? 0 : SR.vp * .015), -.006, .006)); // 眼睛在目鏡後面輕輕晃、轉動時落後一點：鏡筒內壁跟著偏，看得出是立體的
    // 提示（底下一行小字，幾秒後淡掉）、看到目標
    if (!SR.out && SR.T >= 1 && !SR.hint) { SR.hint = t; scHint(true); } else if (SR.hint && t - SR.hint > 4.5) scHint(false);
    if (!SR.said && !SR.out && SR.Z > .92 && d.target) {
      const f = cam.getWorldDirection(SCT), c = cam.position, tx = d.target.x - c.x, ty = d.target.y - c.y, tz = d.target.z - c.z, l = Math.hypot(tx, ty, tz) || 1;
      if (Math.acos(clamp((f.x * tx + f.y * ty + f.z * tz) / l, -1, 1)) < cam.fov * Math.PI / 360 * .7) { SR.seeT += dt; if (SR.seeT > .5) { SR.said = 1; d.seen && d.seen(); } } else SR.seeT = 0;
    }
    if (SR.out && SR.S >= 1 && !SR.B && !SR.L && !SR.Z) { W.fov0 = SR.fovB; SR.fovSet = null; scEnd(); } // 退好一步：把控制還給玩家
  }
  // 台地上的那一架：對準山脊頂的雪地小家族（瀑布正好在巨樹後面），看清楚了就是彩蛋
  let PSC = null;
  function scopeAct() { if (PSC) scopeUse(PSC); }
  function scopeSeen() { const msg = DN.night < .4 ? '望遠鏡裡，山脊頂上有三隻雪白的小史萊姆排排坐，正看著山谷！' : '山脊頂上亮著三個小小的光點……是三隻雪白的小史萊姆在發光！'; if (!eggHit('plain_scope', msg)) bark(SELF, msg); }
  // 不跟著中央平地的距離剔除：被傳送走的那一格也要能收尾。互動提示只在站得到的時候出現（斷崖下、太遠都不出現）
  regionStep(dt => { if (PSC && PSC.it && P) PSC.it.off = !scReach(PSC); scopeStep(dt); });
  regionBuild(() => {
    W.scopeRig = { build: scopeModel, use: scopeUse, leave: scLeave, on: () => !!SR.on, state: () => SR, plain: () => PSC,
      eyeAt: (d = SR.d || PSC) => (SCM.makeRotationFromEuler(SCA.set(-d.pitch, d.yaw, 0)), d.eye.clone().applyMatrix4(SCM).add(d.pv)) }; // 開發者工具／測試用
  });

  /* ---------- 西北：白樺丘 ---------- */
  const HAM = { on: 0, t: 0 };
  function buildBirch(ks, kf) {
    const rd = seeded(611), GROVES = [[-10.5, -30.5, 4.6, LOW ? 6 : 10], [-18, -35.5, 3.8, LOW ? 4 : 7], [-5.5, -26.5, 2.6, LOW ? 3 : 5]];
    const L = ['#f6d365', '#f4a742', '#e8b23a', '#d9a066'];
    // 吊床的兩棵樹（先決定位置）：樹林裡隨機的白樺、蕨類要避開吊床那一條線——吊床最後才擺，okAt 看不到它，原本有一棵白樺正好長在吊床中間、樹幹穿過布面
    const HA = V3(-12.9 * K, 0, -27.6 * K), HB = V3(-9.5 * K, 0, -27.0 * K), hamD = (x, z) => segDist(x, z, [[HA.x, HA.z], [HB.x, HB.z]]);
    GROVES.forEach(([gx, gz, R, n], gi) => {
      let placed = 0;
      for (let tr = 0; tr < n * 6 && placed < n; tr++) {
        const a = rd() * PI2, r = Math.sqrt(rd()) * R, x = (gx + Math.cos(a) * r) * K, z = (gz + Math.sin(a) * r) * K; if (!okAt(x, z, 1.25) || hamD(x, z) < 1.8) continue;
        const gold = rd() < .3; birch(ks, x, z, .9 + rd() * .35, 620 + gi * 40 + placed, gold); placed++;
        leaves(kf, x, z, 2.1, LOW ? 5 : 11, gold ? L : [L[0], L[3], '#c9d86b'], 700 + gi * 40 + placed);
        if (rd() < .5) { const fa = rd() * PI2, fx = x + Math.cos(fa) * 1.3, fz = z + Math.sin(fa) * 1.3; if (okAt(fx, fz, .3) && hamD(fx, fz) > 1.1) fern(kf, fx, fz, .75 + rd() * .3, gi * 9 + placed); }
      }
    });
    // 苔蘚岩、白色的小蘑菇、夜裡亮起來的月光花（淡藍、淡紫）
    [[-14.6, -28.4, 1.1], [-7.2, -33.6, .8], [-21.2, -33.2, .9], [-13.4, -37.8, .7]].forEach(([bx, bz, s], j) => { const x = bx * K, z = bz * K; if (okAt(x, z, s)) rock(ks, x, z, s, { d: 1, sink: .35, mt: .45, seed: 640 + j }); });
    [[-12.2, -33.4], [-16.6, -31.2], [-8.4, -29.2], [-19.4, -37.4]].forEach(([bx, bz], j) => { const x = bx * K, z = bz * K; if (!okAt(x, z, .8)) return; const c = j % 2 ? ['#dbeafe', '#c4b5fd'] : ['#e0f2fe', '#bae6fd']; c.gl = 1; c.c = '#fef9c3'; flowers(kf, x, z, LOW ? 5 : 9, .9, c, 650 + j); });
    for (let i = 0; i < (LOW ? 4 : 8); i++) { const a = rd() * PI2, r = 2 + rd() * 4, x = (-12 + Math.cos(a) * r) * K, z = (-32 + Math.sin(a) * r) * K; if (okAt(x, z, .25)) shroom(kf, x, z, .7 + rd() * .4, i % 3 ? '#f5efe6' : '#d6a46a'); }
    [[-5.8, -27.6], [-7.2, -32], [-4.6, -30]].forEach(([bx, bz], j) => { const x = bx * K, z = bz * K; if (okAt(x, z, .6)) glowBells(kf, x, z, LOW ? 4 : 7, 640 + j); }); // 面向北邊小徑的東坡：夜裡從路上看得到
    // 吊床：掛在兩棵白樺之間，彩色條紋的布往下垂。兩頭綁在同一個高度（兩棵樹站的地面差了一截，照各自的地面綁會整張斜斜翹起來，像一條彩色的溜滑梯）
    { const A = HA, B = HB, gm = H((A.x + B.x) / 2, (A.z + B.z) / 2); A.y = B.y = Math.max(H(A.x, A.z), H(B.x, B.z), gm + .15);
      birch(ks, A.x, A.z, 1, 690); birch(ks, B.x, B.z, 1.05, 691, true);
      const N = 12, d = new THREE.Vector3().subVectors(B, A), len = d.length(), C = ['#ef4444', '#fde047', '#38bdf8'];
      for (let i = 0; i < N; i++) { const k0 = i / N, k1 = (i + 1) / N, p0 = A.clone().lerp(B, k0), p1 = A.clone().lerp(B, k1), s0 = Math.sin(Math.PI * k0) * .55, s1 = Math.sin(Math.PI * k1) * .55; p0.y += 1.25 - s0; p1.y += 1.25 - s1; if (i === 0 || i === N - 1) { seg(ks, i ? p1 : p0, (i ? p1 : p0).clone().setY((i ? p1 : p0).y + .25), .015, '#e7e5e4', 4); } const m = p0.clone().add(p1).multiplyScalar(.5), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), p1.clone().sub(p0).normalize()); ks.add(new THREE.BoxGeometry(.85, .03, p0.distanceTo(p1) + .01), C[Math.floor(i / 2) % 3], new THREE.Matrix4().compose(m, q, V3(1, 1, 1))); }
      const mid = A.clone().lerp(B, .5); HAM.x = mid.x; HAM.z = mid.z; HAM.y = mid.y; addCol({ x: mid.x, z: mid.z, r: .5 });
      addInter(hitBox(len * .7, .8, 1, mid.x, mid.y + .9, mid.z, W.scene), 'nook', 'plain_hammock', '躺上吊床', { act: hamAct }).hit.rotation.y = Math.atan2(-d.z, d.x); // 盒子的長邊對齊兩棵樹的連線
    }
  }
  function hamAct() { if (HAM.on) return; Object.assign(HAM, { on: 1, t: 0, px: P.x, pz: P.z }); if (S.sound) { try { const t = audio().currentTime; tone(523, t, .3, .03, 'triangle'); tone(659, t + .12, .35, .03, 'triangle'); } catch (e) { } } }
  function hamStep(dt) {
    if (!HAM.on) return; HAM.t += dt; const t = HAM.t;
    if (Math.hypot(P.x - HAM.px, P.z - HAM.pz) > .8 || GUI.kind || t > 4.5) { HAM.on = 0; return; }
    if (t < 2.6) { P.pitch += (.95 - P.pitch) * Math.min(1, dt * 2.5); P.roll = Math.sin(t * 2.2) * .03; } // 躺下來看天空，輕輕晃
    if (t > 1.4 && !HAM.said) { HAM.said = true; eggHit('plain_hammock', '躺在吊床上晃呀晃……白樺葉子之間的天空好藍。'); }
  }

  /* ---------- 北：看星星的躺椅（彩蛋「對流星許願」的引子，10.3） ----------
     流星本來只有「晴朗的夜裡在中央平地抬頭看天空久一點」才看得到，平常完全沒有線索。小丘頂上擺一張往後仰的帆布躺椅、
     一個枕頭和摺好的小毯子，旁邊一罐摺好的紙星星（撒了幾顆在草地上，夜裡會亮）：白天經過就知道「有人在這裡看天空」。
     躺上去（E）鏡頭慢慢仰起來看天空，最多躺 9 秒；晚上躺著，game.js 的 starStep 3 秒後就會有流星。全部併進東北那一組（0 次新繪製） */
  const STARC = { on: 0, t: 0, said: 0 };
  function buildStarGaze(ks, kf) {
    const x = STAR.x * K, z = STAR.z * K, y = H(x, z), B = M4(x, y, z, 0, STAR.ry, 0), L = (lx, ly, lz) => V3(lx, ly, lz).applyMatrix4(B), op = { by: y, ax: x, az: z };
    const put = (k, geo, col, lx, ly, lz, rx = 0, ry = 0, sx = 1, sy = sx, sz = sx, o) => k.add(geo, col, B.clone().multiply(M4(lx, ly, lz, rx, ry, 0, sx, sy, sz)), Object.assign({}, op, o));
    // 木頭骨架：兩邊的扶手（坐墊那段低、靠背那段往後仰）、椅腳、撐桿、前後橫桿
    [-.3, .3].forEach(sx => { seg(ks, L(sx, .3, .55), L(sx, .36, -.25), .03, '#a07850', 6, .03, op); seg(ks, L(sx, .36, -.25), L(sx, .98, -.7), .03, '#a07850', 6, .03, op);
      seg(ks, L(sx, 0, .5), L(sx, .3, .52), .028, '#8b6544', 5, .028, op); seg(ks, L(sx, 0, -.25), L(sx, .36, -.25), .028, '#8b6544', 5, .028, op); seg(ks, L(sx, 0, -.78), L(sx, .72, -.56), .026, '#8b6544', 5, .026, op); });
    seg(ks, L(-.3, .3, .55), L(.3, .3, .55), .026, '#8b6544', 5, .026, op); seg(ks, L(-.3, .98, -.7), L(.3, .98, -.7), .026, '#8b6544', 5, .026, op);
    // 帆布：藍白藍三條，坐墊與靠背各一片；靠背上一顆枕頭、坐墊前端一條摺好的毯子
    [-.19, 0, .19].forEach((cx, i) => { const c = i === 1 ? '#fef3c7' : '#7cb7f2'; put(ks, new THREE.BoxGeometry(.19, .025, .82), c, cx, .32, .15, .075); put(ks, new THREE.BoxGeometry(.19, .025, .78), c, cx, .68, -.48, .94); });
    put(ks, new THREE.SphereGeometry(.17, 10, 6), '#fde68a', 0, 1, -.62, .94, 0, 1.4, .45, .8); put(ks, new THREE.BoxGeometry(.52, .07, .22), '#c4b5fd', 0, .37, .4, .075); put(ks, new THREE.BoxGeometry(.52, .02, .23), '#a78bfa', 0, .41, .4, .075);
    // 一罐摺好的紙星星（夜裡微微發亮），幾顆撒在草地上
    put(kf, new THREE.CylinderGeometry(.1, .1, .24, 10), '#fff3c4', .62, .12, .1, 0, 0, 1, 1, 1, { gl: .5 }); put(kf, new THREE.CylinderGeometry(.07, .072, .05, 8), '#a16207', .62, .265, .1);
    ['#fde047', '#f9a8d4', '#93c5fd', '#c4b5fd', '#86efac', '#fdba74'].forEach((c, i) => { const a = i * 1.1 + .4, r = .2 + (i % 3) * .08; put(kf, new THREE.OctahedronGeometry(.04, 0), c, .62 + Math.cos(a) * r, .025, .1 + Math.sin(a) * r, .3, i, 1, .55, 1, { gl: .9 }); });
    addCol({ x, z, r: .55 });
    addInter(hitBox(.8, 1.1, 1.5, x, y + .55, z, W.scene), 'nook', 'plain_star', '躺下來看天空', { act: starAct }).hit.rotation.y = STAR.ry;
  }
  function starAct() { if (STARC.on) return; Object.assign(STARC, { on: 1, t: 0, px: P.x, pz: P.z }); if (S.sound) { try { const t = audio().currentTime; noise(audio(), t, .25, 900, .7, .03, 'lowpass'); tone(392, t + .1, .35, .025, 'triangle'); } catch (e) { } } }
  function starLie(dt) {
    if (!STARC.on) return; STARC.t += dt; const t = STARC.t;
    if (Math.hypot(P.x - STARC.px, P.z - STARC.pz) > .8 || GUI.kind || t > 9) { STARC.on = 0; return; } // 走開、打開介面或躺夠了
    if (t < 3) P.pitch += (1.05 - P.pitch) * Math.min(1, dt * 2); // 往後一靠，看著天空（流星要抬頭 3 秒：game.js 的 starStep）
    if (t > 2.2 && !STARC.said && DN.night < .5) { STARC.said = 1; bark(SELF, '天空好藍……晚上躺在這裡，一定看得到好多星星。'); }
  }

  /* ---------- 西南：苔石丘（疊石柱、老樹、夜光蘑菇） ---------- */
  function buildKnoll(ks, kf) {
    const rd = seeded(711), KX = -35.5, KZ = 18.5, P = (bx, bz) => [(KX + bx) * K, (KZ + bz) * K];
    // 疊石柱：河邊撿來的那種卵石（底面壓平、上面圓）一顆一顆往上疊，每顆頂上長一點苔。整疊約 1.3～1.9 公尺、在眼睛附近：
    // 原本 3 公尺多、底石半徑 1.5 公尺，抬頭看全是石頭朝下的面（只照得到半球光的深綠地面色），像一座座黑色的塔
    [[.4, -.9, 6, .88], [-2.1, 1.2, 5, .74], [2, 1.8, 4, .66], [-.6, 3.2, 4, .56]].forEach(([bx, bz, n, r0], j) => {
      const [x, z] = P(bx, bz); let r = r0, y = Math.min(H(x, z), H(x + r * .7, z), H(x - r * .7, z), H(x, z + r * .7), H(x, z - r * .7)) - .08; // 底石坐在周圍最低的地面：坡上不會有一邊懸空
      for (let i = 0; i < n; i++) { const h = r * (.66 + rd() * .12), g = jit(new THREE.IcosahedronGeometry(1, 1), .14, 720 + j * 9 + i), p = g.attributes.position, c = new THREE.Color(['#a6aca4', '#989e97', '#b0b5ac'][(i + j) % 3]), dk = c.clone().multiplyScalar(.9);
        for (let v = 0; v < p.count; v++) if (p.getY(v) < 0) p.setY(v, p.getY(v) * .45); // 底面壓平：疊起來只露出一道細細的石縫，看不到大片朝下的面
        ks.add(g, (nx, ny, nz, cx, cy, cz, fi) => ny > .74 ? '#6a9a4a' : fi % 4 === 1 ? dk : c, M4(x + (rd() - .5) * .08, y + h * .4, z + (rd() - .5) * .08, (rd() - .5) * .1, rd() * 6, (rd() - .5) * .1, r, h * .55, r * (.9 + rd() * .15)), { bo: .4 }); y += h * .78; r *= .8 + rd() * .06; }
      addCol({ x, z, r: r0 * .85 });
    });
    // 老樹：彎彎的樹幹、隆起的樹根、深綠的大樹冠
    { const [x, z] = P(-2.9, -1.9), y = H(x, z) - .1, pts = [V3(x, y, z), V3(x + .3, y + 1.4, z - .1), V3(x - .2, y + 2.6, z + .3), V3(x + .5, y + 3.6, z + .2)];
      for (let i = 0; i < 3; i++) seg(ks, pts[i], pts[i + 1], .34 - i * .07, '#5b4636', 7, .27 - i * .06, { sw: .004, by: y, ax: x, az: z });
      seg(ks, pts[2], V3(x - 1.3, y + 3.3, z - .4), .12, '#5b4636', 5, .08, { sw: .004, by: y, ax: x, az: z });
      for (let i = 0; i < 5; i++) { const a = i / 5 * PI2 + .4, e = V3(x + Math.cos(a) * 1.35, H(x + Math.cos(a) * 1.35, z + Math.sin(a) * 1.35) - .1, z + Math.sin(a) * 1.35); seg(ks, V3(x + Math.cos(a) * .2, y + .45, z + Math.sin(a) * .2), e, .1, '#5b4636', 5, .2); }
      [[.5, 4.4, .2, 1.5, 1], [-.6, 4.1, .6, 1.15, 0], [1.3, 3.9, -.3, 1.1, 0], [-1.3, 3.6, -.4, 1, 0], [.2, 5.1, -.2, .95, 0]].forEach(([px, py, pz, s, d], i) => ks.add(blob(760 + i, d), ['#3f7f3a', '#4a8f42', '#356f33'][i % 3], M4(x + px, y + py, z + pz, 0, i, 0, s, s * .82, s), { sw: .004, by: y, ax: x, az: z }));
      addCol({ x, z, r: .45, tree: 1 }); }
    // 大苔石、蕨類、苔蘚地毯、夜光蘑菇（藍、紫，成群長在北面陰涼處）
    [[3.4, -1.6, 1.2], [-3.6, 2.6, .9], [2.6, 3.8, .8], [-1.2, -3.6, .7], [4.4, 1.6, .6]].forEach(([bx, bz, s], j) => { const [x, z] = P(bx, bz); if (okAt(x, z, s * .8)) rock(ks, x, z, s, { d: 1, sink: .32, mt: .42, seed: 780 + j }); });
    for (let i = 0; i < (LOW ? 7 : 14); i++) { const a = rd() * PI2, r = 2.8 + rd() * 3, [x, z] = P(Math.cos(a) * r, Math.sin(a) * r); if (okAt(x, z, .35)) fern(kf, x, z, .75 + rd() * .4, 790 + i); }
    for (let i = 0; i < (LOW ? 4 : 7); i++) { const a = rd() * PI2, r = 1 + rd() * 3.5, [x, z] = P(Math.cos(a) * r, Math.sin(a) * r); kf.add(new THREE.CircleGeometry(.7 + rd() * .5, 7), i % 2 ? '#5b8f3e' : '#4f8436', M4(x, H(x, z) + .03, z, -Math.PI / 2, 0, rd() * 6, 1, .7, 1)); }
    [[-2.2, -4.2], [.8, -4.4], [-4.4, -1.2], [3.6, -3.8], [-4, 4.4]].forEach(([bx, bz], j) => { for (let i = 0; i < (LOW ? 2 : 4); i++) { const [x, z] = P(bx + (rd() - .5) * 1.4, bz + (rd() - .5) * 1.4); if (okAt(x, z, .2)) shroom(kf, x, z, .9 + rd() * .6, GLOWC[(i + j) % 4], 1); } });
  }

  /* ---------- 山腳（北、東、西三面）：大石頭＋灌木＋蕨類，三五個一群，接住平地和山壁 ---------- */
  function buildFoot(kits) {
    const rd = seeded(811), kq = (x, z) => kits[(x > 0 ? 'e' : 'w') + (z > 0 ? 's' : 'n')];
    const sides = [[t => [t, -39.6]], [t => [39.6, t]], [t => [-39.6, t]]];
    sides.forEach(([f], si) => {
      for (let t = -38; t <= 38; t += LOW ? 4.2 : 3) {
        if (vnoise(t * .2 + si * 7, si * 3.3, 13) < .45) continue;
        const [bx0, bz0] = f(t + (rd() - .5) * 1.5), inward = si === 0 ? [0, 1] : si === 1 ? [-1, 0] : [1, 0], dd = rd() * 1.4, bx = bx0 + inward[0] * dd, bz = bz0 + inward[1] * dd;
        if (si === 1 && bz > 8) continue; // 東邊南段是小溪的地方
        const x = bx * K, z = bz * K, k = kq(bx, bz); if (!okAt(x, z, 1.4)) continue;
        rock(k.s, x, z, 1 + rd() * .8, { mt: .5 });
        for (let j = 0; j < 2; j++) { const a = rd() * PI2, r = 1.5 + rd() * 1.2, sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r; if (!okAt(sx, sz, .7)) continue; if (j === 0 || rd() < .4) shrub(k.s, sx, sz, .85 + rd() * .45, Math.round(t * 13) + j + si * 100, rd() < .25 ? '#7c3aed' : null); else rock(k.s, sx, sz, .4 + rd() * .3, { col: false }); }
        if (!LOW) for (let j = 0; j < 2; j++) { const a = rd() * PI2, r = 1.2 + rd() * 2, fx = x + Math.cos(a) * r, fz = z + Math.sin(a) * r; if (okAt(fx, fz, .35)) fern(k.f, fx, fz, .7 + rd() * .35, Math.round(t * 7) + j); }
      }
    });
  }
  // 林間空地的花：一片一種顏色、片與片至少隔 7 單位（疏密有致）；白色與淡藍色那幾片是月光花，夜裡會亮。花叢的位置記下來給蝴蝶用
  const MEAD = [];
  function buildMeadows(kits) {
    const rd = seeded(911), PAL = [['#fde047', '#fef08a'], ['#f9a8d4', '#fbcfe8'], ['#c4b5fd', '#a78bfa'], ['#ffffff', '#e0f2fe'], ['#fb923c', '#fdba74'], ['#93c5fd', '#bfdbfe']];
    PAL[3].gl = PAL[5].gl = .9; PAL[3].c = PAL[5].c = '#fef9c3';
    let n = 0; const got = [];
    for (let i = 0; i < 500 && n < (LOW ? 8 : 16); i++) {
      const bx = (rd() - .5) * 76, bz = (rd() - .5) * 76, r = Math.max(Math.abs(bx), Math.abs(bz)); if (r > 37 || Math.hypot(bx, bz) < 19 || !clearing(bx, bz)) continue;
      if (got.some(([gx, gz]) => (gx - bx) ** 2 + (gz - bz) ** 2 < 49)) continue;
      const x = bx * K, z = bz * K; if (!okAt(x, z, 2) || !flat(x, z, 1.5)) continue;
      const rad = 1.8 + rd(); flowers(kits[(bx > 0 ? 'e' : 'w') + (bz > 0 ? 's' : 'n')].f, x, z, LOW ? 8 : 15, rad, PAL[n % PAL.length], 920 + n); got.push([bx, bz]); MEAD.push([x, z, rad]); n++;
    }
  }
  // 夜光鈴蘭：細莖上垂著一串小鈴鐺，白天是淡淡的顏色，天黑後亮起來（自發光，不加光源）
  const BELL = ['#22d3ee', '#a78bfa', '#34d399', '#60a5fa']; // 顏色要飽和：自發光會把淡色洗成一片白
  function glowBells(k, x, z, n, seed) {
    const rd = seeded(seed), c = BELL[seed % BELL.length];
    for (let i = 0; i < n; i++) {
      const a0 = rd() * PI2, r = Math.sqrt(rd()) * .7, bx = x + Math.cos(a0) * r, bz = z + Math.sin(a0) * r, h = .38 + rd() * .26, lean = (rd() - .5) * .5, a = obj(k, bx, bz, { ry: rd() * PI2, sw: .25, dy: -.02 });
      a(new THREE.CylinderGeometry(.01, .014, h, 3, 1, true), '#4f8a3f', 0, h / 2, 0, 0, 0, lean);
      const tx = -Math.sin(lean) * h, ty = Math.cos(lean) * h;
      [[0, 0], [.09, -.1], [-.08, -.19]].forEach(([dx, dy], j) => { if (j && rd() < .3) return; const r = .088 - j * .013; a(new THREE.SphereGeometry(r, 6, 3, 0, PI2, 0, 1.95), c, tx + dx, ty + dy - r * .9, 0, 0, rd() * 2, 0, 1, 1.3, 1, { gl: 1 }); }); // 圓頂、下緣微微外翻的小鈴鐺
      if (i % 2 === 0) a(new THREE.ConeGeometry(.05, .3, 3, 1, true), '#5aa64e', .05, .15, 0, 0, 0, -.35, 1, 1, .3);
    }
  }
  // 沿著小徑：每隔 3.6～6 單位在路邊（左右交錯、偶爾跳過）放一叢夜光鈴蘭或一圈夜光蘑菇，夜裡走在路上一叢一叢亮著
  // （原本 5～8 單位一叢、離路 3～3.7、一叢 7 株小鈴鐺，夜裡從路上看只剩零星幾個小藍點）
  function buildPathGlow(kits) {
    const rd = seeded(951), kq = (x, z) => kits[(x > 0 ? 'e' : 'w') + (z > 0 ? 's' : 'n')].f; let n = 0;
    paths().forEach((L, li) => {
      let acc = 0, next = 3 + rd() * 3, side = li % 2 ? 1 : -1;
      for (let i = 1; i < L.length; i++) {
        const [x0, z0] = L[i - 1], [x1, z1] = L[i], d = Math.hypot(x1 - x0, z1 - z0); acc += d; if (acc < next) continue;
        acc = 0; next = 3.6 + rd() * 2.4; side = -side; if (vnoise(x1 * .3, z1 * .3, 17) < .22) continue;
        const ux = (x1 - x0) / (d || 1), uz = (z1 - z0) / (d || 1), off = 2.5 + rd() * .7, bx = x1 - uz * side * off, bz = z1 + ux * side * off;
        if (Math.hypot(bx, bz) < 19 || Math.max(Math.abs(bx), Math.abs(bz)) > 37) continue;
        const X = bx * K, Z = bz * K; if (!okAt(X, Z, .7)) continue;
        if (n++ % 3 === 2) for (let j = 0, nj = LOW ? 4 : 6; j < nj; j++) { const a = j / nj * PI2 + rd(), r = .35 + rd() * .5; shroom(kq(bx, bz), X + Math.cos(a) * r, Z + Math.sin(a) * r, .7 + rd() * .5, GLOWC[(j + n) % 4], 1); }
        else glowBells(kq(bx, bz), X, Z, LOW ? 5 : 9, 960 + n);
      }
    });
    // 路邊的夜光小石子：貼著小徑邊緣（左右交錯）每 2.2 單位兩三顆，白天是淡淡的粉彩卵石，夜裡連成一串小光點，遠遠就看得出路往哪裡走
    // （鈴蘭和蘑菇長在離路 4～5 公尺的樹叢邊，常被樹擋住、又小，從路上看只剩零星幾個點）
    const PEB = ['#5eead4', '#7dd3fc', '#c4b5fd', '#99f6e4'], pg = jit(new THREE.IcosahedronGeometry(1, 0), .3, 23);
    paths().forEach((L, li) => {
      let acc = 0, side = li % 2 ? -1 : 1, m = 0;
      for (let i = 1; i < L.length; i++) {
        const [x0, z0] = L[i - 1], [x1, z1] = L[i], d = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / d, uz = (z1 - z0) / d;
        for (let u = (LOW ? 3.3 : 2.2) - acc; u < d; u += LOW ? 3.3 : 2.2) {
          const cx = x0 + ux * u, cz = z0 + uz * u; side = -side; if (Math.hypot(cx, cz) < 19 || Math.max(Math.abs(cx), Math.abs(cz)) > 38) continue;
          for (let o = .8, o0 = 0; o < 3.2; o += .12) { // 從路中間往外找到路的邊緣（邊緣外 0.5 單位內都放不下就算了：被樹或小場景擋住）
            const X = (cx - uz * side * o) * K, Z = (cz + ux * side * o) * K; if (onPath(X, Z) > .02) continue; if (!o0) o0 = o; if (o > o0 + .5) break; if (!okAt(X, Z, .14)) continue;
            for (let j = 0; j < (m++ % 3 ? 2 : 3); j++) { const px = X + ux * j * .42 - uz * side * (j % 2) * .2, pz = Z + uz * j * .42 + ux * side * (j % 2) * .2, s = .15 + rd() * .06; kq(px / K, pz / K).add(pg.clone(), PEB[(i + j + li) % 4], M4(px, H(px, pz) + s * .25, pz, 0, rd() * 6, 0, s, s * .6, s * .9), { gl: 1 }); }
            break;
          }
        }
        acc = (acc + d) % (LOW ? 3.3 : 2.2);
      }
    });
    pg.dispose();
  }

  /* ---------- 會動的：溪上的蜻蜓 ---------- */
  let DF = null;
  function buildDragonflies() {
    const N = LOW ? 3 : 5, g = mergeParts([[new THREE.CylinderGeometry(.018, .012, .34, 5), '#0ea5e9', M4(0, 0, -.02, Math.PI / 2)], [new THREE.SphereGeometry(.035, 6, 4), '#0369a1', M4(0, 0, .15)], ...[-1, 1].flatMap(s => [[new THREE.PlaneGeometry(.2, .05), '#e0f2fe', M4(s * .1, .005, .06, -Math.PI / 2)], [new THREE.PlaneGeometry(.17, .045), '#dbeafe', M4(s * .09, .005, -.01, -Math.PI / 2)]])]);
    const im = new THREE.InstancedMesh(g, flapMat(34, .7), N); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.visible = false; W.scene.add(im);
    ['#0ea5e9', '#ef4444', '#22c55e', '#a855f7', '#f59e0b'].slice(0, N).forEach((c, i) => im.setColorAt(i, new THREE.Color(c)));
    const Cp = creekPts().p, L = Array.from({ length: N }, (_, i) => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, t: 0, ph: i * 1.7, ry: 0 }));
    const pickT = d => { const q = Cp[Math.floor(Math.random() * Cp.length)], s = POOL.s + (TAIL.s - POOL.s) * q[2]; d.tx = q[0] * K + (Math.random() - .5) * 2; d.tz = q[1] * K + (Math.random() - .5) * 2; d.ty = s + .5 + Math.random() * .8; d.t = 1.2 + Math.random() * 2.2; };
    L.forEach(d => { pickT(d); d.x = d.tx; d.y = d.ty; d.z = d.tz; });
    DF = { im, L, pickT, m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) };
  }
  function dfStep(dt, t) {
    const D = DF; if (!D) return; const near = Math.hypot(P.x - 35.5 * K, P.z - 27 * K) < 55 && !inCity() && !CV.c; D.im.visible = near; if (!near) return;
    D.L.forEach((d, i) => {
      d.t -= dt; if (d.t < 0) D.pickT(d);
      const dx = d.tx - d.x, dz = d.tz - d.z, dy = d.ty - d.y, l = Math.hypot(dx, dz); // 停在半空中、突然衝到下一個點（蜻蜓的飛法）
      const k = Math.min(1, dt * (l > .3 ? 3.2 : 1)); d.x += dx * k; d.z += dz * k; d.y += dy * k + Math.sin(t * 7 + d.ph) * dt * .08;
      if (l > .05) d.ry += wrapA(Math.atan2(dx, dz) - d.ry) * Math.min(1, dt * 8);
      D.e.set(0, d.ry, 0); D.q.setFromEuler(D.e); D.m.compose(D.v.set(d.x, d.y, d.z), D.q, D.s); D.im.setMatrixAt(i, D.m);
    });
    D.im.instanceMatrix.needsUpdate = true;
  }
  // 白天在花叢上飛的蝴蝶：離玩家最近的三片花叢，每片分到兩三隻，繞著花叢忽高忽低地飛（晚上、在山洞或城市裡不畫）
  let BF = null;
  function buildButterflies() {
    if (!MEAD.length) return; const N = LOW ? 4 : 8, im = new THREE.InstancedMesh(wingGeo(.15, .19, '#ffffff', '#f8fafc'), flapMat(15, 1.2), N);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.visible = false; W.scene.add(im);
    ['#fde047', '#f9a8d4', '#a5f3fc', '#fdba74', '#c4b5fd', '#ffffff', '#86efac', '#fca5a5'].slice(0, N).forEach((c, i) => im.setColorAt(i, new THREE.Color(c)));
    BF = { im, near: [], scan: 0, L: Array.from({ length: N }, (_, i) => ({ p: null, x: 0, y: 0, z: 0, tx: 0, tz: 0, t: 0, ph: i * 2.3 })), m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), Z: new THREE.Matrix4().makeScale(0, 0, 0) };
  }
  function bfStep(dt, t) {
    const B = BF; if (!B) return; const on = DN.night < .45 && !CV.c;
    if ((B.scan -= dt) < 0) { B.scan = 1; B.near = MEAD.filter(([x, z]) => Math.hypot(x - P.x, z - P.z) < 36).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.z) - Math.hypot(b[0] - P.x, b[1] - P.z)).slice(0, 3); }
    B.im.visible = on && B.near.length > 0; if (!B.im.visible) return;
    B.L.forEach((b, i) => {
      const p = B.near[i % B.near.length];
      if (b.p !== p) { b.p = p; const a = Math.random() * PI2; b.x = b.tx = p[0] + Math.cos(a) * p[2]; b.z = b.tz = p[1] + Math.sin(a) * p[2]; b.y = H(b.x, b.z) + .7; b.t = 0; }
      if ((b.t -= dt) < 0) { b.t = 1.2 + Math.random() * 2.4; const a = Math.random() * PI2, r = Math.random() * (p[2] + .8); b.tx = p[0] + Math.cos(a) * r; b.tz = p[1] + Math.sin(a) * r; }
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(1.4, d) * dt; b.x += dx / d * sp + Math.sin(t * 3 + b.ph) * dt * .5; b.z += dz / d * sp + Math.cos(t * 2.6 + b.ph) * dt * .5;
      b.y += ((H(b.x, b.z) + .55 + Math.sin(t * 1.3 + b.ph) * .35) - b.y) * Math.min(1, dt * 2) + Math.sin(t * 9 + b.ph) * dt * .4;
      B.e.set(Math.sin(t * 4 + b.ph) * .2, Math.atan2(dx, dz), 0); B.q.setFromEuler(B.e); B.m.compose(B.v.set(b.x, b.y, b.z), B.q, B.s); B.im.setMatrixAt(i, B.m);
    });
    B.im.instanceMatrix.needsUpdate = true;
  }
  // 彩蛋：踩著踏腳石從一岸走到另一岸（站上石面交給 regionWalk，這裡只記踩過哪幾顆）
  function stepStep() {
    if (!STEP.rx) return; const lx = P.x - STEP.x, lz = P.z - STEP.z, along = lx * STEP.rx + lz * STEP.rz, off = Math.abs(-lx * STEP.rz + lz * STEP.rx);
    if (off > 1.6 || Math.abs(along) > STEP.w + 2.5) { STEP.side = 0; return; }
    if (P.ground && P.surf && STEP.surf && P.surf.fn === STEP.surf.fn) { let top = -1e9, k = -1; STEP.list.forEach(([x, z, y, r], j) => { if ((P.x - x) ** 2 + (P.z - z) ** 2 < r * r && y > top) { top = y; k = j; } }); if (k >= 0) STEP.got.add(k); } // 腳正踩在石面上
    if (Math.abs(along) > STEP.w + .6) { const s = Math.sign(along); if (STEP.side && s === -STEP.side && STEP.got.size >= 3) eggHit('plain_stones', '踩著石頭過溪……一顆、兩顆、三顆，鞋子沒有濕！'); if (s !== STEP.side) STEP.got.clear(); STEP.side = s; } // 要真的踩著石頭過去（至少三顆），從旁邊涉水過去不算
  }

  regionBuild(() => {
    const M = mats(), q = () => ({ s: kit(), f: LOW ? null : kit(1) }), kits = { en: q(), wn: q(), ws: q(), es: q() };
    Object.values(kits).forEach(k => { if (!k.f) k.f = Object.assign({}, k.s, { add: (g, c, m, o = {}) => k.s.add(g, c, m, Object.assign({}, o, { fd: 1 })) }); }); // 手機：細節和大物件合併成同一個網格（少一次繪製），細節照樣標記成遠了要縮小
    regEgg('plain_scope', '山脊上的雪地小家族', '東北的台地上有一架望遠鏡，對準了南邊的山脊頂。');
    regEgg('plain_hammock', '白樺林的吊床', '西北的白樺丘上，有人在兩棵樹之間掛了一張吊床。');
    regEgg('plain_stones', '踩石頭過溪', '巨樹東邊的小溪上有一排踏腳石。');
    buildWater(M.water);
    buildCreek(kits.es.s, kits.es.f);
    buildSouthFace(kits.es.s, kits.ws.s);
    buildPlateau(kits.en.s, kits.en.f);
    buildBirch(kits.wn.s, kits.wn.f);
    buildKnoll(kits.ws.s, kits.ws.f);
    buildStarGaze(kits.en.s, kits.en.f);
    buildFoot({ en: kits.en, wn: kits.wn, ws: kits.ws, es: kits.es });
    buildMeadows({ en: kits.en, wn: kits.wn, ws: kits.ws, es: kits.es });
    buildPathGlow({ en: kits.en, wn: kits.wn, ws: kits.ws, es: kits.es });
    Object.values(kits).forEach(k => { k.s.done(M.solid, 260, true); if (!LOW) k.f.done(M.solid, 75, false); });
    buildDragonflies(); buildButterflies();
  });
  regionStep((dt, t) => {
    if (!P) return; if (MT) MT.U.value = DN.night;
    const bx = P.x / K, bz = P.z / K; if (inCity() || Math.max(Math.abs(bx), Math.abs(bz)) > 60) { if (DF) DF.im.visible = false; if (BF) BF.im.visible = false; return; } // 不在中央平地附近（或在城市）：什麼都不用算，蟲子也不畫
    dfStep(dt, t); bfStep(dt, t); hamStep(dt); starLie(dt); stepStep();
  });
})();

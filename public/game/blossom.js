'use strict';
/* ============================================================
   樹上的花：第二幕「月光回來」森林巨樹開的花、飄落的花瓣、樹下鋪的一層花瓣（story.js 的 build／step 呼叫 blossomTree）。
   和 regions.js 一樣在 game.js 之前載入：最上層只宣告函式，用到 game.js 的全域（W、H、DN、smooth、clamp、rnd、PI2）都在函式被呼叫時才讀。

   設計（像真的櫻花一簇一簇開在枝頭，不是貼在樹冠上的一片片紙花）
   - 一朵花＝五片有缺口的花瓣（根部深粉紅、往外漸淡到瓣尖的白粉紅、微微往上翹成淺碗）＋深桃紅的花心＋一圈頂著黃色花藥的花蕊＋暗紅的花萼＋一根花梗。
     花瓣會「合起來」：著色器繞每片花瓣根部的切線轉（aOpen.x：1＝全開、0＝花苞），開花時一朵朵從花苞打開；花梗的長度也是每朵自己的（aOpen.y）。
   - 一簇＝從樹冠表面同一點長出 3～5 朵（偶爾帶一顆花苞），花梗往外散開；樹冠底下那幾簇的花梗比較長、垂下來（站在樹下抬頭看得到一串串）。
     三根粗枝靠樹冠那一段的兩側也冒出幾小簇（櫻花會直接開在粗枝上；從樹下抬頭、從旁邊看都看得到）。被別團樹冠包住的地方不放；花梗只往樹冠外面長，不插進樹冠、也不浮在空中。
   - 深淺層次：每簇一個顏色（越高、越朝外越淡，樹冠底下偏深粉紅，少數帶一點淡紫），每朵再微微不同；花苞是更深的桃紅。
   - 遠看是一片花海：開花後樹冠本身的面也換成深淺不一的粉紅（每團下半部一塊塊偏深的玫瑰粉；不留綠葉，免得和粉紅混成卡其色）——改既有網格的頂點色，不多畫一次；
     開花演出時和花一起從樹頂往下染開。
   - 夜裡微微發光：自發光乘上頂點色（瓣尖淡白、根部粉紅、花藥金黃各亮自己的顏色），強度由 story.js 依夜晚調。
   - 花瓣飄落：真的花瓣形狀（有缺口、微微捲起）。大部分像落葉一樣左右來回盪（盪到兩端慢、經過中間快，傾斜跟著擺）、順著風往東飄，
     三成翻滾著掉；落地時 0.3 秒從傾斜轉平、順著坡度躺下，平躺幾秒後用抖動透明（不必排序、不寫透明）慢慢淡掉。樹下另外鋪一層不動的花瓣（開花演出時慢慢鋪上去）。
   - 不插進樹幹：花的中心離樹幹表面太近的不放（粗枝與樹幹的接口、樹冠正中垂下來的幾簇）。

   效能：所有的花是一個 InstancedMesh、飄落與地上的花瓣是一個 InstancedMesh（和改版前一樣兩次繪製；都不投影子）。
   桌機約 200 簇、830 朵（每朵 70 個三角形，合計約 5.8 萬）；LOW 約 120 簇、340 朵（每朵 32 個三角形，沒有花萼與花藥，合計約 1.1 萬）。
   花瓣：桌機同時最多 200 片在飄＋地上 170 片、LOW 80＋60 片（每片 6 個三角形）。
   開花之後花是靜態的（風吹的擺動在著色器裡）；樹冠變色、每朵花的大小與開合只在開花那幾秒每格寫。
   花瓣：地上的固定在實例的前段（只在演出時寫淡入），飄的每片有自己的格子（顏色不會跳），每格只上傳飄的那一段（updateRange）。
   ============================================================ */

// 一朵花的網格（花朝 +y、花瓣長約 0.9 單位；花梗往 −y 長 1 單位，著色器依每朵的 aOpen.y 拉長）
// aPet＝[這片花瓣的角度, 種類：1 花瓣、2 花蕊（花苞時縮在裡面）、−1 花梗、0 其他]
function blossomGeo(LQ) {
  const P = [], C = [], A = [], cc = {}, col = h => cc[h] || (cc[h] = new THREE.Color(h).toArray());
  const tri = (a, b, c, ka, kb, kc, k, ang = 0) => { P.push(...a, ...b, ...c); C.push(...col(ka), ...col(kb), ...col(kc)); A.push(ang, k, ang, k, ang, k); };
  const RB = .07; // 花瓣根部離花心多遠（著色器的鉸鏈也在這裡，兩邊要一致）
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * PI2 + (i % 2 ? .05 : -.04), ca = Math.cos(a), sa = Math.sin(a);
    // 花瓣座標：r＝從花心往外、t＝橫向；往外微微翹（淺碗）、兩側邊緣比中間高一點（花瓣是凹的）
    const pt = (r, t, lift = 0) => [r * ca - t * sa, .02 + (r - RB) * .3 + Math.pow(Math.abs(t), 1.5) * .45 + lift, r * sa + t * ca];
    if (LQ) { // 低面數：瓣尖的缺口＋兩側，4 個三角形
      const B = pt(RB, 0), R1 = pt(.42, .27), TR = pt(.9, .2), N = pt(.79, 0, -.01), TL = pt(.9, -.2), L1 = pt(.42, -.27);
      tri(B, R1, TR, '#f292bb', '#fbc9dd', '#ffffff', 1, a); tri(B, TR, N, '#f292bb', '#ffffff', '#fff0f6', 1, a); tri(B, N, TL, '#f292bb', '#fff0f6', '#ffffff', 1, a); tri(B, TL, L1, '#f292bb', '#ffffff', '#fbc9dd', 1, a);
      continue;
    }
    // 完整：圓潤的瓣緣 8 個點＋中脈一點，扇形 8 個三角形；顏色從根部的深粉紅漸淡到瓣尖
    const rim = [[RB, 0, 0, '#f292bb'], [.36, .24, 0, '#f9bfd8'], [.64, .3, 0, '#fde4ef'], [.9, .22, 0, '#ffffff'], [.8, 0, -.012, '#fff0f6'], [.9, -.22, 0, '#ffffff'], [.64, -.3, 0, '#fde4ef'], [.36, -.24, 0, '#f9bfd8']];
    const M = pt(.5, 0, -.035);
    for (let j = 0; j < 8; j++) { const p = rim[j], q = rim[(j + 1) % 8]; tri(M, pt(p[0], p[1], p[2]), pt(q[0], q[1], q[2]), '#fcd2e3', p[3], q[3], 1, a); }
  }
  // 花心：深桃紅的小錐
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * PI2 + .6, b = (i + 1) / 5 * PI2 + .6;
    tri([0, .07, 0], [Math.cos(a) * .13, .03, Math.sin(a) * .13], [Math.cos(b) * .13, .03, Math.sin(b) * .13], '#c43c6e', '#ec6f9c', '#ec6f9c', 0);
  }
  // 花蕊：細細的一根，從花心往外上方伸出去，尖端是黃色的花藥（完整版另外一小片花藥）
  const NS = LQ ? 5 : 7;
  for (let i = 0; i < NS; i++) {
    const a = i / NS * PI2 + .3, ca = Math.cos(a), sa = Math.sin(a), tx = -sa * .014, tz = ca * .014, r = .25 + (i % 3) * .03, y = .25 + (i % 2) * .05;
    const tip = [ca * r, y, sa * r];
    tri([ca * .035 + tx, .05, sa * .035 + tz], [ca * .035 - tx, .05, sa * .035 - tz], tip, '#fbe1ea', '#fbe1ea', '#ffe066', 2);
    if (!LQ) tri([tip[0] - sa * .04, y, tip[2] + ca * .04], [tip[0] + sa * .04, y, tip[2] - ca * .04], [tip[0] + ca * .02, y + .045, tip[2] + sa * .02], '#ffc928', '#ffc928', '#ffe27a', 2);
  }
  if (!LQ) for (let i = 0; i < 5; i++) { // 花萼：花底下暗紅的五角小杯（從樹下往上看，每朵花有一個深色的底）
    const a = i / 5 * PI2 + .63, b = (i + 1) / 5 * PI2 + .63;
    tri([0, -.15, 0], [Math.cos(b) * .12, .01, Math.sin(b) * .12], [Math.cos(a) * .12, .01, Math.sin(a) * .12], '#6e2f3c', '#a8405c', '#a8405c', 0);
  }
  // 花梗：y＝0 到 −1（著色器乘上每朵自己的長度）；完整版是三角柱、低面數是一條窄帶
  if (LQ) { const w = .03; tri([-w, 0, 0], [w, 0, 0], [w, -1, 0], '#8e4b52', '#8e4b52', '#5e4630', -1); tri([-w, 0, 0], [w, -1, 0], [-w, -1, 0], '#8e4b52', '#5e4630', '#5e4630', -1); }
  else for (let i = 0; i < 3; i++) {
    const a = i / 3 * PI2, b = (i + 1) / 3 * PI2, r = .028, A0 = [Math.cos(a) * r, 0, Math.sin(a) * r], B0 = [Math.cos(b) * r, 0, Math.sin(b) * r], A1 = [A0[0], -1, A0[2]], B1 = [B0[0], -1, B0[2]];
    tri(A0, B0, B1, '#8e4b52', '#8e4b52', '#5e4630', -1); tri(A0, B1, A1, '#8e4b52', '#5e4630', '#5e4630', -1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aPet', new THREE.Float32BufferAttribute(A, 2));
  g.computeVertexNormals(); return g; // 法線只給陰影的偏移用（平面著色的光照用螢幕上的導數算，花瓣開合不必重算）
}

// 花的材質：頂點色＋每朵的顏色；花瓣開合、花梗長度（aOpen）、跟著樹冠被風吹（windMat 的公式，樹冠不是 InstancedMesh：wIp＝0、高度用這朵花在樹冠座標的 y）；
// 自發光乘上頂點色。雙面（花瓣從底下看也要畫），平面著色的法線本來就朝著鏡頭
function blossomMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .62, metalness: 0, side: THREE.DoubleSide, emissive: new THREE.Color('#ffc9de'), emissiveIntensity: 0 }); // 自發光偏暖：背光的花在藍色的天光下才不會變成淡紫
  m.onBeforeCompile = sh => {
    sh.uniforms.uWind = W.wind; sh.uniforms.uWAmp = { value: .0007 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;\nuniform float uWAmp;\nattribute vec2 aPet;\nattribute vec2 aOpen;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aPet.y > 0.5 && aPet.y < 1.5) { // 花瓣：繞根部的切線往上合起來（Rodrigues 旋轉；aOpen.x＝1 全開時不轉）
          vec3 kx = vec3(-sin(aPet.x), 0.0, cos(aPet.x)), h0 = vec3(cos(aPet.x) * 0.07, 0.02, sin(aPet.x) * 0.07), v = transformed - h0;
          float ph = (1.0 - aOpen.x) * 1.3, c = cos(ph), s = sin(ph);
          transformed = h0 + v * c + cross(kx, v) * s + kx * dot(kx, v) * (1.0 - c);
        } else if (aPet.y > 1.5) transformed *= mix(0.2, 1.0, clamp(aOpen.x, 0.0, 1.0));
        else if (aPet.y < -0.5) transformed.y *= aOpen.y;`)
      .replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition; float wH = max(instanceMatrix[3][1], 0.0);
        #else
          float wH = 0.0;
        #endif
        float wS = sin(uWind * 1.6) * 0.7 + sin(uWind * 3.7) * 0.3; mvPosition.x += (wS + 0.35) * uWAmp * wH * wH; mvPosition.z += cos(uWind * 1.3) * uWAmp * 0.5 * wH * wH;
        mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;');
  };
  m.customProgramCacheKey = () => 'moonBloom2'; return m;
}

// 一片飄落的花瓣（世界公尺，約 0.2 m 長）：平躺、瓣尖朝 +x、中心在原點；瓣尖有缺口、往上微捲、兩側微凹
function petalGeo() {
  const L = .19, pt = (x, z) => [x - L / 2, .03 * (x / L) * (x / L) + 3 * z * z, z], cc = {}, col = h => cc[h] || (cc[h] = new THREE.Color(h).toArray());
  const B = pt(0, 0), R1 = pt(.065, .055), TR = pt(L, .05), N = pt(.165, 0), TL = pt(L, -.05), L1 = pt(.065, -.055), M = pt(.1, 0);
  const rim = [[B, '#f58fb9'], [R1, '#fbc3da'], [TR, '#fff2f8'], [N, '#fde4ee'], [TL, '#fff2f8'], [L1, '#fbc3da']], P = [], C = [];
  for (let j = 0; j < 6; j++) { const [p, a] = rim[j], [q, b] = rim[(j + 1) % 6]; P.push(...M, ...p, ...q); C.push(...col('#fbcfe0'), ...col(a), ...col(b)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
// 花瓣的材質：aFade＜1 時用抖動透明慢慢消失（螢幕座標的雜訊決定哪些像素先不畫：不用透明排序，也不會和地上的草混色出錯）
function petalMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: .7, metalness: 0, emissive: new THREE.Color('#ffe2f0'), emissiveIntensity: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vFade < 0.999 && vFade <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;');
  };
  m.customProgramCacheKey = () => 'moonPetal2'; return m;
}

// 巨樹的花：o＝{ can（樹冠網格，buildLandmarks 的 7 團、每團 IcosahedronGeometry(1, 1)＝240 個頂點）, hitL（樹冠座標的樹頂）, sc, rd（固定亂數）, NC（幾簇）, NPET（同時飄幾片）, NG（地上鋪幾片）, LQ }
// 回傳 { bim, pim, mat, pmat, grow(bt), set(on), petals(dt, t, o), glow(k) }
function blossomTree(o) {
  const { can, hitL, sc, rd, NC, NPET, NG, LQ } = o;
  const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
  const backOut = u => u <= 0 ? 0 : u >= 1 ? 1 : 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2); // 冒出來時稍微大一點再縮回去
  can.updateMatrixWorld(true);

  // ---- 樹冠：每一團的範圍（橢球）、每個面；被別團包住的面不放花 ----
  const geo = can.geometry, pa = geo.attributes.position, per = pa.count % 240 === 0 ? 240 : pa.count, nb = pa.count / per, blobs = [];
  for (let bi = 0; bi < nb; bi++) { const mn = new THREE.Vector3(1e9, 1e9, 1e9), mx = new THREE.Vector3(-1e9, -1e9, -1e9); for (let i = bi * per; i < (bi + 1) * per; i++) { _v.fromBufferAttribute(pa, i); mn.min(_v); mx.max(_v); } blobs.push({ c: mn.clone().add(mx).multiplyScalar(.5), e: mx.clone().sub(mn).multiplyScalar(.5) }); }
  const inside = (p, skip) => { let k = 9; blobs.forEach((b, j) => { if (j !== skip) k = Math.min(k, _v.copy(p).sub(b.c).divide(b.e).length()); }); return k; }; // 離最近的別團「中心」幾倍半徑（＜1＝在裡面）
  const faces = [], NF = pa.count / 3;
  let y0 = 1e9, y1 = -1e9;
  for (let f = 0; f < NF; f++) {
    const a = new THREE.Vector3().fromBufferAttribute(pa, f * 3), b = new THREE.Vector3().fromBufferAttribute(pa, f * 3 + 1), c = new THREE.Vector3().fromBufferAttribute(pa, f * 3 + 2), bi = Math.floor(f * 3 / per);
    const p = a.clone().add(b).add(c).divideScalar(3), cr = b.clone().sub(a).cross(c.clone().sub(a)), area = cr.length() / 2, n = cr.normalize();
    if (n.dot(_v.copy(p).sub(blobs[bi].c)) < 0) n.negate();
    faces.push({ a, b, c, p, n, area, bi, hid: inside(p, bi) < .93 }); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  const far = Math.max(1, ...faces.map(f => f.p.distanceTo(hitL)));

  // ---- 樹冠變色：開花後整個樹冠換成深淺不一的粉紅；c0＝原本的綠、c1＝開花後、cd＝每個頂點什麼時候開始染 ----
  // 顏色跟著頂點位置的雜訊走（相鄰的面共用位置，顏色連成一片、在面裡漸層），不是一個面一個顏色的拼布。
  // 不留綠葉：頂點色在一個面裡是線性內插，粉紅和綠在同一面會漸層出卡其、土黃的髒邊（審查量到 45 個頂點落在中間色）；
  // 整面換成綠葉試過，大片的綠三角形像拼布。所以深淺只在粉紅裡變：每團下半部雜訊高的地方一塊塊偏深的玫瑰粉，色相不出粉紅。
  const cA = geo.attributes.color, c0 = cA.array.slice(), c1 = new Float32Array(c0.length), cd = new Float32Array(pa.count), NV = pa.count;
  const PA = new THREE.Color('#f28cad'), PB = new THREE.Color('#f7a8c0'), PC = new THREE.Color('#fbc6d6'), PD = new THREE.Color('#e27199'), _c = new THREE.Color();
  const nz = (x, y, z, sd) => typeof vnoise === 'function' ? vnoise(x + y * .61, z - y * .37, sd) : .5;
  for (let i = 0; i < NV; i++) {
    _v.fromBufferAttribute(pa, i); const b = blobs[Math.floor(i / per)], ny = (_v.y - b.c.y) / (b.e.y || 1);
    const h1 = nz(_v.x * .8, _v.y * .8, _v.z * .8, 31), h2 = nz(_v.x * .42, _v.y * .42, _v.z * .42, 77);
    _c.copy(PA).lerp(PB, smooth(.2, .7, h1)).lerp(PC, smooth(.62, .92, h1) * .8);
    _c.lerp(PD, smooth(.55, .75, h2) * (1 - smooth(-.2, .4, ny)) * .7); // 深玫瑰粉只在每一團的下半部
    c1[i * 3] = _c.r; c1[i * 3 + 1] = _c.g; c1[i * 3 + 2] = _c.b;
    cd[i] = _v.distanceTo(hitL) / far * 2.8 + h1 * .45;
  }
  // 樹冠的自發光（開花進度；0＝原本的綠樹）：乘上頂點色——深淺不同的粉紅各亮自己的顏色；染色到一半時還是綠的面亮綠色，
  // 不會像改版前整個樹冠加同一個粉紅的光那樣，綠的面加粉紅的光變成橄欖褐。樹冠材質只有這棵樹用（windMat 是每次新建的），
  // 接在 windMat 的 onBeforeCompile 後面、換一個程式快取鍵（不然會和其他樹共用同一個著色器程式），多編一個程式、不多畫。
  const canM = can.material, canE = new THREE.Color('#ffffff'); let canK = 0;
  if (canM && canM.isMeshStandardMaterial && !canM.userData.blGlow) {
    const ob = canM.onBeforeCompile, ok = canM.customProgramCacheKey;
    canM.onBeforeCompile = (sh, r) => { if (ob) ob.call(canM, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;'); };
    canM.customProgramCacheKey = () => (ok ? ok.call(canM) : '') + 'Bl'; canM.userData.blGlow = 1; canM.needsUpdate = true;
  }
  const paint = bt => { // bt＝開花後幾秒（99＝全開、−1＝回到綠色）；全部染完回傳 true
    const arr = cA.array; let all = true;
    for (let i = 0; i < NV; i++) { const u = bt < 0 ? 0 : smooth(0, 1, (bt - cd[i]) / 1.4); if (u < 1) all = false; for (let k = i * 3; k < i * 3 + 3; k++) arr[k] = c0[k] + (c1[k] - c0[k]) * u; }
    cA.needsUpdate = true; canK = bt < 0 ? 0 : smooth(1.2, 4.2, bt); return all; // 自發光等大半個樹冠染好才亮起來（染色時整片一起亮，不會綠的時候先發光）
  };

  // ---- 花的位置：在露在外面的面上隨機撒「簇」的位置（照面積抽、彼此至少隔一段），每簇幾朵往外散開 ----
  const exp = faces.filter(f => !f.hid), cum = []; let ws = 0; exp.forEach(f => { ws += f.area * (f.n.y < -.5 ? .75 : 1); cum.push(ws); });
  const pickF = () => { const r = rd() * ws; let lo = 0, hi = cum.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; } return exp[lo]; };
  const sites = [], MIN2 = Math.pow(LQ ? 1.15 : .78, 2);
  for (let tries = 0; sites.length < NC && tries < NC * 40; tries++) {
    const f = pickF(); let u = rd(), v = rd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const p = f.a.clone().addScaledVector(_v.copy(f.b).sub(f.a), u).addScaledVector(_v.copy(f.c).sub(f.a), v);
    if (inside(p, f.bi) < 1.02 || sites.some(s => s.p.distanceToSquared(p) < MIN2)) continue;
    sites.push({ p, n: f.n.clone(), br: false });
  }
  // 三根粗枝靠樹冠那一段的上緣（數字和 game.js buildLandmarks 的巨木枝幹一樣：[bx, by, bz, r] → 中心 (bx·.55, by−.8, bz·.55)、轉角 (bz·.5, 0, r)、長 3.4、半徑 .4→.22）
  // 粗枝的中點（al＝0）還在樹幹裡面（和樹幹的接口），所以從 .45 開始往枝頭放
  [[1.6, 6.6, .4, -.9], [-1.5, 7, -.3, .85], [.2, 7.4, 1.5, .1]].forEach(([bx, by, bz, r]) => {
    const c = new THREE.Vector3(bx * .55, by - .8, bz * .55), ax = UP.clone().applyEuler(new THREE.Euler(bz * .5, 0, r)), up = UP.clone().addScaledVector(ax, -ax.y).normalize();
    [.45, .75, 1.05, 1.35].forEach((al, i) => [0, 1].forEach(h => { // 每一段枝幹兩側各一小簇：從底下抬頭、從旁邊看都看得到（不只長在上緣）
      const side = up.clone().applyAxisAngle(ax, (h ? 1 : -1) * (.5 + rd() * 1.5) + (i % 2) * .3), rad = .4 + (.22 - .4) * (al + 1.7) / 3.4, p = c.clone().addScaledVector(ax, al).addScaledVector(side, rad);
      if (inside(p, -1) > 1.05) sites.push({ p, n: side, br: true });
    }));
  });
  const inst = [], DEEP = new THREE.Color('#ffd6e6'), LIGHT = new THREE.Color('#ffffff'), LILAC = new THREE.Color('#f1e0ff'), BUD = new THREE.Color('#ff8dbb');
  // 樹幹（game.js 的 CylinderGeometry(.8, 1.35, 8)，y＝0～8、表面抖動 .06）：中心離樹幹表面不到「.1＋半朵花」的花不放
  // （整朵藏在樹幹裡＝白畫一個實例；露一半＝樹幹旁邊插著幾片花瓣碎片；樹冠正中那團底下垂下來的幾簇會垂到樹幹頂）
  const inTrunk = (p, s) => p.y < 8.3 && Math.hypot(p.x, p.z) < 1.35 - .55 * Math.min(Math.max(p.y, 0), 8) / 8 + .1 + s * .5;
  sites.forEach(st => {
    const hang = !st.br && st.n.y < -.2, hy = clamp((st.p.y - y0) / (y1 - y0 || 1), 0, 1);
    const lay = clamp(hy * .55 + (st.n.y * .5 + .5) * .45 + (rd() - .5) * .4, 0, 1), tint = DEEP.clone().lerp(LIGHT, Math.pow(lay, .8)); if (rd() < .1) tint.lerp(LILAC, .55); // 高、朝上的淡，底下、裡面的深
    // 花梗的起點：樹冠上的往裡一點（梗根藏進樹冠），粗枝上的往外 .06（枝幹表面抖動 .06，梗根才不會從枝幹裡面長出來）
    const k = st.br ? 2 + (rd() < .5) : LQ ? 2 + Math.floor(rd() * 2.2) : 3 + Math.floor(rd() * 2.6), bud = !st.br && rd() < (LQ ? .3 : .55), o0 = st.p.clone().addScaledVector(st.n, st.br ? .06 : -.04);
    const d0 = st.p.distanceTo(hitL) / far * 2.8 + rd() * .35;
    for (let j = 0; j < k + (bud ? 1 : 0); j++) {
      const isBud = j === k;
      // 花梗的方向：往外（法線）散開；垂下來的那幾簇往下彎。和法線的夾角不超過約 60°，花不會轉回去插進樹冠
      const d = st.n.clone().add(_v.set(rd() - .5, rd() - .5, rd() - .5).multiplyScalar(st.br ? 1.1 : 1.5)); if (hang) d.y -= .6; d.normalize();
      if (d.dot(st.n) < .5) d.addScaledVector(st.n, .5 - d.dot(st.n)).normalize();
      const s = isBud ? .08 + rd() * .04 : (LQ ? .18 : .155) + rd() * .09, L = st.br ? .03 + rd() * .05 : hang ? .2 + rd() * .22 : .09 + rd() * .14;
      const f = d.clone().add(_v.set(rd() - .5, rd() - .5, rd() - .5).multiplyScalar(.35)).normalize(); // 花面朝的方向：大致順著花梗、各自歪一點
      const q = new THREE.Quaternion().setFromUnitVectors(UP, f).multiply(_q.setFromAxisAngle(UP, rd() * PI2));
      const c = isBud ? BUD.clone() : tint.clone().multiplyScalar(.93 + rd() * .09), op = isBud ? .1 + rd() * .2 : .86 + rd() * .26, dl = d0 + j * .07 + rd() * .1, pos = o0.clone().addScaledVector(d, L);
      if (inTrunk(pos, s)) continue; // 亂數照樣抽完（上面那幾個）：別的花的位置不會因為這朵沒放而全部換掉
      inst.push({ p: pos, q, s, op, st: L / s, d: dl, c });
    }
  });

  const mat = blossomMat(), bg = blossomGeo(LQ), N = inst.length, ao = new Float32Array(N * 2);
  const aOpen = new THREE.InstancedBufferAttribute(ao, 2); bg.setAttribute('aOpen', aOpen);
  const bim = new THREE.InstancedMesh(bg, mat, N); bim.position.copy(can.position); bim.quaternion.copy(can.quaternion); bim.scale.copy(can.scale); bim.castShadow = false; bim.receiveShadow = false; // 樹冠本身不收影子：花收的話會比樹冠暗一截（貼在樹冠表面、被樹冠自己的影子蓋住），看起來是深色的斑點
  if (!geo.boundingSphere) geo.computeBoundingSphere(); bim.boundingSphere = geo.boundingSphere.clone(); bim.boundingSphere.radius += 1.2; // 垂下來的花梗最長約 0.45＋花 0.2（樹冠座標）
  inst.forEach((f, i) => { bim.setColorAt(i, f.c); ao[i * 2 + 1] = f.st; });
  bim.count = 0; if (bim.instanceColor) bim.instanceColor.needsUpdate = true; sc.add(bim);
  const bw = inst.filter(f => f.op > .5).map(f => ({ w: can.localToWorld(f.p.clone()), d: f.d })); // 花瓣從開了的花上掉下來（世界座標）

  // 每朵花依「離樹頂多遠」的延遲冒出來（先是花苞、再打開）；樹冠跟著從樹頂往下染粉紅。全部開完回傳 true
  function grow(bt) {
    let all = paint(bt);
    for (let i = 0; i < N; i++) {
      const f = inst[i], u = clamp((bt - f.d) / 1.1, 0, 1); if (u < 1) all = false;
      _m.compose(f.p, f.q, _s.setScalar(f.s * backOut(Math.min(1, u * 1.8)) + 1e-4)); bim.setMatrixAt(i, _m); ao[i * 2] = f.op * smooth(.3, 1, u);
    }
    bim.count = N; bim.instanceMatrix.needsUpdate = true; aOpen.needsUpdate = true; return all;
  }

  // ---- 花瓣：地上一層（前 NG 格，固定）＋飄的（後面 NPET 格，每片有自己的格子） ----
  const pg = petalGeo(), NT = NG + NPET, fa = new Float32Array(NT), aFade = new THREE.InstancedBufferAttribute(fa, 1).setUsage(THREE.DynamicDrawUsage); pg.setAttribute('aFade', aFade);
  const pmat = petalMat(), pim = new THREE.InstancedMesh(pg, pmat, NT), tx = can.position.x, tz = can.position.z, gy0 = H(tx, tz);
  pim.count = 0; pim.castShadow = false; pim.receiveShadow = !LQ; pim.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pim.boundingSphere = new THREE.Sphere(new THREE.Vector3(tx, gy0 + 12, tz), 34); // 花瓣只在巨樹附近：背對巨樹就不畫
  const PPAL = ['#ffd6e6', '#ffc6dc', '#ffb8d2', '#ffe2ee', '#f7d0f0', '#ffcfe0'].map(h => new THREE.Color(h)); // 比花再粉一點：一片單獨的花瓣在草地上、夜空裡才看得出是粉紅的花瓣，不是白點
  for (let i = 0; i < NT; i++) pim.setColorAt(i, PPAL[(i * 7) % PPAL.length]); if (pim.instanceColor) pim.instanceColor.needsUpdate = true; sc.add(pim);
  const gOff = new Float32Array(NG), _n = new THREE.Vector3();
  // 順著坡度躺平：先轉到自己的方向（yaw），再把「上」轉到地面的法線（坡度用左右 .3 m 的高度差）；回傳要往上抬多少（坡越陡抬越多，花瓣的兩端不會埋進坡裡）
  const lieOn = (q, x, z, yaw, jit = 0) => {
    const sx = (H(x + .3, z) - H(x - .3, z)) / .6, sz = (H(x, z + .3) - H(x, z - .3)) / .6;
    q.setFromUnitVectors(UP, _n.set(-sx + (jit ? jit * (rd() - .5) : 0), 1, -sz + (jit ? jit * (rd() - .5) : 0)).normalize()).multiply(_q2.setFromAxisAngle(UP, yaw));
    return .02 * Math.min(1, Math.hypot(sx, sz) * 1.5);
  };
  for (let i = 0; i < NG; i++) { // 樹下鋪的一層：樹幹四周 3～11 m（樹冠底下最多），貼著地面、各自轉一點
    const a = rd() * PI2, r = 3.1 + Math.sqrt(rd()) * 8, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r, lift = lieOn(_q, x, z, rd() * PI2, .25), y = H(x, z) + .025 + lift;
    pim.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q, _s.setScalar(.9 + rd() * .45))); gOff[i] = rd();
  }
  const pets = new Array(NPET).fill(null); let acc = 0, live = 0, ground = 0, mFirst = true; // ground：地上那層現在多滿（0～1；演出時慢慢鋪上去）
  const spawn = bt => { // 從一朵開了的花底下冒出來（演出時只挑已經開了的）
    let w = bw[Math.floor(Math.random() * bw.length)]; for (let k = 0; k < 6 && w.d > bt; k++) w = bw[Math.floor(Math.random() * bw.length)];
    const x = w.w.x + rnd(-.25, .25), z = w.w.z + rnd(-.25, .25), ax = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
    return { x, y: w.w.y - rnd(.05, .25), z, vy: rnd(.6, 1), ph: rnd(0, PI2), om: rnd(1.5, 2.6), amp: rnd(.35, .75), sd: rnd(0, PI2), yaw: rnd(0, PI2), ys: rnd(-.9, .9), tum: Math.random() < .3, ax, a: rnd(0, PI2), sp: rnd(2, 5), age: 0, land: -1, rest: rnd(2.5, 5.5), s: rnd(1, 1.45),
      q0: new THREE.Quaternion(), qt: new THREE.Quaternion(), gy: 0, y0: 0 }; // 開始落地時的姿勢與高度、躺平的目標姿勢與高度（落地時一次算好）
  };
  // 每格：want＝現在要有幾片在飄、rate＝每秒冒幾片、gr＝地上那層的目標（0／1；演出時給 0～1 的進度）、bt＝開花後幾秒
  function petals(dt, t, w) {
    if (w.off) { if (pim.count) pim.count = 0; if (live) { pets.fill(null); live = 0; } return; }
    acc += dt * w.rate; if (live >= w.want) acc = 0;
    for (let i = 0; i < NPET && acc >= 1 && live < w.want; i++) if (!pets[i]) { pets[i] = spawn(w.bt); live++; acc -= 1; }
    let dirtyG = false; const g1 = w.ground; if (g1 !== ground) { ground = g1; dirtyG = true; for (let i = 0; i < NG; i++) fa[i] = clamp((ground * 1.6 - gOff[i] * .6) / .4 - .5, 0, 1); }
    for (let i = 0; i < NPET; i++) {
      const p = pets[i], j = NG + i; if (!p) { if (fa[j]) { fa[j] = 0; pim.setMatrixAt(j, _m.makeScale(0, 0, 0)); } continue; }
      p.age += dt; let fade = Math.min(1, p.age / .35);
      if (p.land < 0) {
        const th = p.ph + p.om * p.age, sw = Math.cos(th), lat = p.amp * p.om * sw * .5; // 像落葉一樣來回盪：盪到兩端（sw≈0）慢下來、經過中間快
        p.y -= p.vy * (.5 + .65 * Math.abs(sw)) * dt; p.yaw += p.ys * dt;
        p.x += (Math.cos(p.sd) * lat + .28 + .18 * Math.sin(t * .37 + p.ph)) * dt; p.z += (Math.sin(p.sd) * lat + .1 * Math.cos(t * .29 + p.ph * 1.3)) * dt; // 順著風（和樹冠擺動同一個方向，往東）
        if (p.tum) { p.a += p.sp * dt; _q.setFromAxisAngle(p.ax, p.a); } // 翻滾著掉
        else { _q.setFromAxisAngle(_v.set(-Math.sin(p.sd), 0, Math.cos(p.sd)), .8 * Math.sin(th)).multiply(_q2.setFromAxisAngle(UP, p.yaw)); } // 傾斜跟著擺
        const gy = H(p.x, p.z) + .03;
        if (p.y <= gy + .06) { // 離地 6 公分就開始落地：記下現在的姿勢與高度；躺平的目標順著坡度。翻過來（正面朝下）落地的就背面朝上躺（雙面的花瓣：轉不到半圈，不會在地上翻一大圈）
          const flip = _v.set(0, 1, 0).applyQuaternion(_q).y < 0;
          p.land = 0; p.q0.copy(_q); p.y0 = p.y; p.gy = gy + lieOn(p.qt, p.x, p.z, p.yaw) + (flip ? .035 : 0); // 背面朝上時往上翹的瓣緣朝下：抬高一點才不埋進草裡
          if (flip) p.qt.multiply(_q2.setFromAxisAngle(_v.set(1, 0, 0), Math.PI));
        }
        if (p.age > 60) { pets[i] = null; live--; fa[j] = 0; pim.setMatrixAt(j, _m.makeScale(0, 0, 0)); continue; }
      }
      if (p.land >= 0) {
        // 落地後 0.3 秒從落下時的傾斜慢慢轉平、從開始落地的高度貼到地上（不是一格就啪地躺平，高度也不跳）；平躺一會兒、慢慢淡掉
        p.land += dt; const u = smooth(0, .3, p.land); _q.slerpQuaternions(p.q0, p.qt, u); p.y = p.gy + (p.y0 - p.gy) * (1 - u);
        fade *= 1 - smooth(p.rest - 1.3, p.rest, p.land);
        if (p.land > p.rest) { pets[i] = null; live--; fa[j] = 0; pim.setMatrixAt(j, _m.makeScale(0, 0, 0)); continue; }
      }
      fa[j] = fade; pim.setMatrixAt(j, _m.compose(_v.set(p.x, p.y, p.z), _q, _s.setScalar(p.s)));
    }
    const n = ground > 0 || live ? NT : 0; pim.count = n; if (!n) return;
    // 只上傳飄的那一段（地上那層的矩陣只在第一次整段上傳、淡入值只在變的時候）；three 上傳完會把 updateRange.count 設回 −1，所以每格重設
    const im = pim.instanceMatrix; im.updateRange.offset = mFirst ? 0 : NG * 16; im.updateRange.count = mFirst ? -1 : NPET * 16; im.needsUpdate = true; mFirst = false;
    aFade.updateRange.offset = dirtyG ? 0 : NG; aFade.updateRange.count = dirtyG ? NT : NPET; aFade.needsUpdate = true;
  }

  function set(on) { // 開過花（讀檔、演完）＝全開；沒開＝花收起來、樹冠回到綠色
    if (!on) { bim.count = 0; paint(-1); return; } grow(99);
  }
  function glow(k, nite) { // k＝花的自發光；樹冠：白天一點點（背光面不發紫），夜裡更少（讓花亮在樹冠前面）
    mat.emissiveIntensity = k; pmat.emissiveIntensity = k * .5; // 地上那層花瓣在暗暗的草地上很顯眼：比樹上的花暗一點
    // 夜裡樹冠暗一點、花亮一點：一團淡淡的粉紅上一朵朵發光的花，不是一整團平平的粉紅
    if (canM && canM.emissive) { if (canK > 0) { canM.emissive.copy(canE); canM.emissiveIntensity = canK * (.17 - .05 * (nite || 0)); } else if (canM.emissiveIntensity) canM.emissiveIntensity = 0; }
  }
  return { bim, pim, mat, pmat, grow, set, petals, glow, n: N, sites: sites.length, br: sites.filter(t => t.br).length };
}

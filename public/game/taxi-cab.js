'use strict';
/* ============================================================
   計程車車內（第 5 堂改版）：game.js 的 buildCabInner、makeCab（後門內側）、taxiDriver 呼叫這裡。
   最上層只放函式；INNER、LOW、M4、roundBox、mergeParts、npcMesh、RIDE、DN… 都是 game.js 的全域，等函式被呼叫時才讀。

   座標和 game.js 的車身一樣：+x 車頭、+z 右側（右門）、y＝0 地面，地板頂面 y＝.35；後座右邊的眼睛在 TAXI.E（−.62, 1.32, .36）。
   - 前座：滑軌、座墊、往後仰 .13 的椅背（兩側包覆、背面面板＋置物袋、縫線）、鍍鉻桿上的頭枕套著白色蕾絲套（台灣、日本計程車的招牌）；
     副駕的頭枕比駕駛座矮 4.5 公分、椅背後面插著司機的執業登記證——後座往前看，頭枕頂只到視線下 9°，路和儀表板都看得到
   - 儀表板：斜的軟墊上蓋、木紋飾條、中央兩個冷氣出風口與兩側圓形出風口、警示燈鈕、收音機、空調旋鈕、置物箱、
     駕駛座前的儀表罩與兩顆圓錶、中間的紅色計費表（七段數字「FrEE」：搭車免費）、副駕前面坐著一隻史萊姆公仔
   - 方向盤（三輻、喇叭蓋上一小塊計程車黃）、轉向柱與撥桿；中央扶手箱（縫線）、杯架、自排排檔（P R N D，D 亮綠燈）
   - 車頂：內襯、後照鏡（掛著史萊姆珠＋紅色平安符）、前頂燈、車頂燈、遮陽板、三個拉手；窗框與窗台都有厚度、黑色膠條
   - 車門內側：扶手（拉手凹槽、電動窗開關）、內把手、置物袋、布面、喇叭；後門的在 cabDoorTrim（跟著門一起轉）
   - 司機福伯：既有的居民模型（npcMesh）坐下來，身體併進車內，自己做彎著手肘握方向盤的雙手（兩段 IK）、坐姿的腿、安全帶
   夜光：儀表、計費表、收音機、排檔的 D、警示燈、頂燈的頂點多一個 aGlow＝1，Lambert 在 emissive 加上 diffuse×uGlow
   （天黑、黃昏、鑽進隧道時亮起來）；aGlow 是負的＝補光（蕾絲套、鏡面；白天才有，天黑、隧道裡跟著 uGlow 淡掉），和一般的零件同一次繪製。
   會動的：方向盤跟著彎道轉（車頭每公尺轉了多少＝曲率，算出前輪角度再乘轉向比，±.75 rad），雙手跟著盤圈；
   平安符是單擺（車的加減速、彎道、車身的俯仰側傾都會讓它晃，減少動態時不晃）；到站揮手的是靠中間那隻手。
   效能：桌機 6 次繪製（車內一個合併網格、司機的頭、兩隻手、方向盤、平安符），手機 LOW 2 次（手、方向盤、平安符都併進車內，
   只剩會轉的頭）；圓角方塊 LOW 只切 1 段、圓柱面數減半、縫線改成一條細線。全部不投影（車頂的影子裡用 +30% 自亮補光）。
   ============================================================ */

// 把幾份合併好的幾何（position／normal／color，非索引）接成一份，順便寫入每個頂點的夜光 aGlow
function cabCat(list) {
  let n = 0; list.forEach(([g]) => { n += g.attributes.position.count; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), gl = new Float32Array(n); let o = 0;
  list.forEach(([g, k]) => { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); gl.fill(k, o, o + c); o += c; g.dispose(); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1)); return geo;
}
// 方向盤盤圈上的一點（盤面座標：y 往上、z 往右；k＝±1 哪一側，b＝盤轉了幾度），回傳車內座標
function cabRim(k, b, out) { const y = .0822, z = k * .1315, c = Math.cos(b), s = Math.sin(b); return out.set(0, y * c - z * s, y * s + z * c).applyMatrix4(INNER.st.WP); }

// 後門用的材質：車身材質（有一點金屬感）的分身，內側零件（part.lift）自己亮 28%，和車內 Lambert 的 +30% 對得上（不然門板在座椅旁邊是灰藍色的）。
// 門、停著時合併的車身（closed，含兩扇門）用它；外側零件 aLift＝0，和車身一模一樣
function cabDoorMat(body) {
  const m = body.clone();
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aLift;\nvarying float vLift;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLift = aLift;');
    sh.fragmentShader = 'varying float vLift;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLift * 0.28;');
  };
  m.customProgramCacheKey = () => 'cabDoorLift'; return m;
}
// 依零件清單（和 mergeParts 同一個順序）寫入每個頂點的 aLift：零件陣列上有 .lift 的是 1
function cabLift(geo, parts) {
  const a = new Float32Array(geo.attributes.position.count); let o = 0;
  parts.forEach(p => { const g = p[0], n = g.index ? g.index.count : g.attributes.position.count; if (p.lift) a.fill(1, o, o + n); o += n; });
  geo.setAttribute('aLift', new THREE.BufferAttribute(a, 1)); return geo;
}
// 後門內側（makeCab 的門零件清單 D；門的座標原點在前緣鉸鏈，x 往後是負的、門板內面在 z＝−s×.08）
function cabDoorTrim(D, s) {
  const sg = LOW ? 1 : 2, RB = (w, h, d, r) => roundBox(w, h, d, r, sg), BX = (w, h, d) => new THREE.BoxGeometry(w, h, d), i = -s, TR = '#ece1c8', BL = '#2b2f36'; // 門用車身的材質（有一點金屬感、會暗一些），顏色比車內的零件亮一階才對得上
  const P = (g, c, x, y, z, rx, ry, rz) => { const q = [g, c, M4(x, y, z, rx, ry, rz)]; q.lift = 1; D.push(q); };
  P(RB(.9, .045, .075, .016), TR, -.475, 1.0, i * .078); P(BX(.88, .012, .022), BL, -.475, 1.027, i * .05); // 窗台（有厚度）＋黑色膠條
  P(RB(.86, .05, .07, .016), TR, -.47, 1.6, i * .06); P(RB(.05, .6, .07, .016), TR, -.9, 1.3, i * .06); // 窗框內側（上、後；前緣靠 B 柱的內襯）：搖下來的窗看得到框的厚度
  P(BX(.6, .2, .006), '#ddd0b2', -.5, .64, i * .083); // 布面
  P(RB(.42, .045, .085, .018), '#e4d8ba', -.5, .8, i * .118); P(BX(.1, .03, .05), BL, -.4, .772, i * .11); P(BX(.05, .012, .03), BL, -.33, .826, i * .118); // 扶手、拉手凹槽、電動窗開關
  P(BX(.09, .045, .006), BL, -.14, .9, i * .083); P(BX(.07, .016, .014), '#c9d1da', -.14, .9, i * .09); // 內把手（靠鉸鏈那一頭）
  P(RB(.5, .09, .06, .015), '#e6dbc0', -.45, .47, i * .11); P(BX(.46, .006, .03), BL, -.45, .517, i * .112); // 置物袋
  P(new THREE.CylinderGeometry(.05, .05, .008, LOW ? 8 : 14), '#4b5563', -.78, .52, i * .083, Math.PI / 2); // 喇叭
}

function cabInnerBuild() {
  const lo = LOW, sg = lo ? 1 : 2, A = [], GL = [], LF = [], WL = [], CL = [], ARM = [[], []], I = INNER;
  const RB = (w, h, d, r) => roundBox(w, h, d, Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), sg), BX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const CY = (rt, rb, h, n) => new THREE.CylinderGeometry(rt, rb, h, lo ? Math.max(3, Math.ceil(n / 2)) : n), SP = (r, a, b) => new THREE.SphereGeometry(r, lo ? Math.max(5, a >> 1) : a, lo ? Math.max(4, b >> 1) : b);
  const TO = (r, t, a, b) => new THREE.TorusGeometry(r, t, lo ? Math.max(4, a >> 1) : a, lo ? Math.max(8, b >> 1) : b);
  const P = (L, g, c, m) => L.push([g, c, m]), at = (base, x, y, z, rx, ry, rz, sx, sy, sz) => base.clone().multiply(M4(x, y, z, rx, ry, rz, sx, sy, sz)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const SEAT = '#efe3c4', SEAT2 = '#e6d7b4', PIPE = '#d6c49c', THR = '#b39462', TRIM = '#ddd3bb', FAB = '#cdbf9f', ARMR = '#d3c7a9', DASH = '#30353c', DASH2 = '#3a4048', BLK = '#1d2126', CHR = '#c9d1da', WOOD = '#8a5a34', CARP = '#474c54', MAT = '#2f343b', LACE = '#fbf8ef', BELT = '#5b6472';
  // 縫線：沿 a→b（base 座標）的虛線、貼在法線 nr 那一面外 1.5 mm；手機一條細線
  const stitch = (L, base, a, b, nr, n) => { const d = V().subVectors(b, a), len = d.length(); d.normalize(); const z = nr.clone().addScaledVector(d, -nr.dot(d)).normalize(), y = V().crossVectors(z, d); if (lo) n = 1;
    for (let i = 0; i < n; i++) { const c = a.clone().lerp(b, (i + .5) / n).addScaledVector(z, .0015); L.push([new THREE.PlaneGeometry(lo ? len : len / n * .55, .0035), THR, base.clone().multiply(new THREE.Matrix4().makeBasis(d, y, z).setPosition(c))]); } };
  // 兩點之間的一段圓角方塊（手臂、腿、安全帶）：長軸是 y
  const seg = (L, p0, p1, w, d, c, ext = 0) => { const dir = V().subVectors(p1, p0), len = dir.length(); dir.normalize(); L.push([RB(w, len + ext, d, Math.min(w, d) * .3), c, new THREE.Matrix4().compose(p0.clone().add(p1).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, 1))]); };
  const X0 = M4();

  /* ---------- 前座（s＝−1 駕駛座、1 副駕）---------- */
  [-1, 1].forEach(s => {
    const SB = M4(.33, .35, s * .36), BK = at(SB, -.28, .17, 0, 0, 0, .13), hr = s > 0 ? .645 : .7; // SB＝座椅底、BK＝椅背（原點在椅背底、往後仰 .13）
    P(A, BX(.4, .08, .38), BLK, at(SB, 0, .04, 0)); P(A, BX(.46, .02, .03), CHR, at(SB, 0, .012, -.16)); P(A, BX(.46, .02, .03), CHR, at(SB, 0, .012, .16)); // 底座、滑軌
    P(A, RB(.5, .13, .48, .05), SEAT, at(SB, 0, .15, 0, 0, 0, .05)); // 座墊
    P(A, RB(.12, .6, .44, .05), SEAT, at(BK, 0, .3, 0)); [-1, 1].forEach(k => P(A, RB(.15, .52, .07, .03), SEAT2, at(BK, .012, .29, k * .215))); // 椅背、兩側包覆
    P(A, RB(.02, .46, .36, .008), SEAT2, at(BK, -.062, .3, 0)); P(A, RB(.034, .17, .34, .012), PIPE, at(BK, -.078, .16, 0)); P(A, BX(.04, .018, .345), '#b9a67c', at(BK, -.08, .245, 0)); // 背面面板、置物袋、鬆緊帶
    const nb = V(-1, 0, 0); stitch(A, BK, V(-.073, .5, -.16), V(-.073, .5, .16), nb, 12); stitch(A, BK, V(-.073, .34, -.16), V(-.073, .34, .16), nb, 12); [-1, 1].forEach(k => stitch(A, BK, V(-.073, .26, k * .165), V(-.073, .5, k * .165), nb, 9)); // 背面的縫線
    [-1, 1].forEach(k => P(A, CY(.008, .008, .1, 6), CHR, at(BK, -.005, .64, k * .07))); P(A, RB(.1, .11, .25, .045), SEAT, at(BK, 0, hr, 0)); // 頭枕的桿子與枕頭
    P(LF, RB(.012, .07, .26, .005), LACE, at(BK, -.054, hr - .022, 0)); for (let i = 0; i < 7; i++) P(LF, new THREE.CircleGeometry(.019, lo ? 6 : 8), LACE, at(BK, -.0605, hr - .057, -.114 + i * .038, 0, -Math.PI / 2, 0)); // 白色蕾絲套：蓋住枕頭下半、下緣一圈小圓弧（固定補光，背光也是白的）
    if (s > 0) { // 副駕椅背：司機的執業登記證（藍色抬頭、照片、幾行字）＋置物袋裡的兩張傳單
      P(A, BX(.003, .078, .11), '#f8fafc', at(BK, -.0745, .44, 0)); P(A, BX(.003, .016, .11), '#2563eb', at(BK, -.0755, .47, 0)); P(A, BX(.003, .034, .028), '#f2c9a0', at(BK, -.0755, .432, -.034)); P(A, BX(.003, .01, .03), '#1e3a5f', at(BK, -.0765, .448, -.034));
      [.44, .426, .412].forEach(y => P(A, BX(.003, .005, .052), '#94a3b8', at(BK, -.0755, y, .022)));
      P(A, BX(.008, .1, .07), '#7dd3fc', at(BK, -.083, .24, .09, 0, 0, -.08)); P(A, BX(.008, .09, .06), '#fda4af', at(BK, -.085, .235, .02, 0, 0, .06));
    }
  });

  /* ---------- 後座長椅、安全帶扣、後頭枕、後擋下的置物板 ---------- */
  const CU = M4(-.66, .51, 0, 0, 0, .05), BR = M4(-.98, .93, 0, 0, 0, .16);
  P(A, RB(.52, .14, 1.5, .05), SEAT, CU); P(A, RB(.14, .7, 1.5, .05), SEAT, BR);
  [-1, 1].forEach(k => { const z = k * .26; P(A, BX(.46, .012, .012), PIPE, at(CU, 0, .071, z)); P(A, BX(.012, .6, .012), PIPE, at(BR, .071, 0, z)); // 分隔三個座位的滾邊＋兩側的縫線
    [-1, 1].forEach(j => { stitch(A, CU, V(-.2, .071, z + j * .016), V(.2, .071, z + j * .016), V(0, 1, 0), 10); stitch(A, BR, V(.071, -.26, z + j * .016), V(.071, .3, z + j * .016), V(1, 0, 0), 12); });
    P(A, BX(.03, .055, .024), BLK, M4(-.86, .6, k * .13, 0, 0, .5)); P(A, BX(.005, .014, .014), '#dc2626', M4(-.845, .612, k * .13, 0, 0, .5)); // 安全帶扣（紅色按鈕）
    [-1, 1].forEach(j => P(A, CY(.007, .007, .08, 6), CHR, at(BR, -.005, .37, k * .38 + j * .06))); P(A, RB(.085, .1, .22, .035), SEAT, at(BR, -.005, .44, k * .38)); // 後頭枕
    seg(A, V(-1.09, 1.5, k * .71), V(-.975, 1.3, k * .67), .012, .045, BELT); seg(A, V(-.975, 1.3, k * .67), V(-.858, .65, k * .66), .012, .045, BELT); P(A, BX(.02, .03, .05), BLK, M4(-1.09, 1.51, k * .715)); // 後座安全帶（從 C 柱跨過椅背頂、貼著椅背往下）
  });
  P(A, BX(.3, .04, 1.6), DASH, M4(-1.12, 1.03, 0)); P(A, RB(.1, .06, .16, .015), '#f9c6d9', M4(-1.13, 1.08, -.45)); P(A, BX(.03, .02, .05), '#ffffff', M4(-1.13, 1.117, -.45, 0, 0, .3)); // 後擋下的置物板、粉紅色面紙盒

  /* ---------- 地板、中央通道、腳踏墊、扶手箱、排檔 ---------- */
  P(A, BX(2.06, .012, 1.56), CARP, M4(-.2, .356, 0)); P(A, RB(1.24, .12, .26, .04), CARP, M4(.2, .37, 0));
  [-1, 1].forEach(k => { P(A, BX(.42, .012, .5), MAT, M4(-.18, .366, k * .43)); for (let j = -1; j <= 1; j++) P(A, BX(.38, .006, .012), '#262a30', M4(-.18, .374, k * .43 + j * .14)); P(A, BX(.28, .012, .42), MAT, M4(.69, .366, k * .43)); });
  P(A, RB(.5, .22, .2, .03), DASH, M4(.35, .47, 0)); P(A, RB(.28, .055, .19, .02), SEAT, M4(.2, .605, 0)); // 扶手箱、扶手蓋
  [-1, 1].forEach(k => stitch(A, X0, V(.07, .633, k * .08), V(.33, .633, k * .08), V(0, 1, 0), 9));
  [-1, 1].forEach(k => { P(A, CY(.03, .03, .012, 12), BLK, M4(.43, .582, k * .046)); P(A, TO(.03, .004, 4, 14), '#4b5563', M4(.43, .589, k * .046, Math.PI / 2)); }); // 杯架
  P(A, RB(.12, .016, .1, .006), DASH2, M4(.54, .59, 0)); P(A, CY(.024, .034, .04, 10), BLK, M4(.53, .61, -.012)); P(A, CY(.008, .008, .09, 6), CHR, M4(.53, .655, -.012)); // 排檔座、防塵套、桿
  P(A, SP(.027, 10, 8), '#2b2f36', M4(.53, .705, -.012, 0, 0, 0, 1, .9, .85)); P(A, TO(.025, .004, 4, 14), CHR, M4(.53, .7, -.012, Math.PI / 2));
  ['#e5e7eb', '#e5e7eb', '#e5e7eb'].forEach((c, j) => P(A, BX(.012, .003, .012), c, M4(.505 + j * .018, .599, .032))); P(GL, BX(.012, .003, .012), '#4ade80', M4(.559, .599, .032)); // P R N 白、D 亮綠

  /* ---------- 儀表板 ---------- */
  P(A, BX(.24, .36, 1.56), DASH, M4(.73, .84, 0)); P(A, RB(.24, .07, 1.56, .03), '#2b2f36', M4(.72, 1.025, 0, 0, 0, -.1)); P(A, RB(.06, .07, 1.5, .025), DASH2, M4(.616, 1.01, 0)); // 本體、斜的軟墊上蓋、圓的前緣
  P(A, RB(.02, .045, .4, .008), WOOD, M4(.604, .87, -.4)); P(A, RB(.02, .045, .4, .008), WOOD, M4(.604, .87, .4)); // 木紋飾條（中控兩側）
  P(A, RB(.08, .3, .24, .02), DASH, M4(.64, .73, 0)); // 中控台（接到扶手箱）
  [-1, 1].forEach(k => { // 中央出風口：框＋三片葉片
    P(A, RB(.02, .065, .15, .008), BLK, M4(.6, .94, k * .1)); for (let j = -1; j <= 1; j++) P(A, BX(.012, .006, .138), '#8f98a3', M4(.592, .94 + j * .018, k * .1, 0, 0, -.25));
    P(A, TO(.038, .007, 6, 16), '#8f98a3', M4(.6, .925, k * .66, 0, Math.PI / 2)); P(A, CY(.034, .034, .012, 14), BLK, M4(.604, .925, k * .66, 0, 0, Math.PI / 2)); // 兩側圓形出風口
    [-1, 1].forEach(j => P(A, BX(.006, .005, .06), '#8f98a3', M4(.598, .925 + j * .012, k * .66)));
  });
  P(GL, CY(.02, .02, .01, 3), '#ef4444', M4(.596, .94, 0, 0, 0, Math.PI / 2)); // 警示燈（紅色三角）
  P(A, RB(.02, .075, .22, .008), BLK, M4(.6, .86, 0)); P(GL, BX(.004, .03, .11), '#5eead4', M4(.589, .866, 0)); [-1, 1].forEach(k => P(A, CY(.016, .016, .02, 10), CHR, M4(.588, .862, k * .085, 0, 0, Math.PI / 2))); // 收音機（藍綠色螢幕）
  P(A, RB(.016, .06, .2, .006), DASH2, M4(.603, .785, 0)); [-1, 0, 1].forEach(k => { P(A, CY(.019, .019, .018, 10), '#25292f', M4(.592, .785, k * .065, 0, 0, Math.PI / 2)); P(GL, BX(.003, .008, .004), '#f59e0b', M4(.582, .797, k * .065)); }); // 空調旋鈕（橘色刻度）
  P(A, RB(.014, .14, .36, .01), DASH2, M4(.611, .75, .42)); P(A, BX(.01, .016, .08), CHR, M4(.603, .79, .42)); // 置物箱、把手
  // 駕駛座的儀表：儀表罩＋兩顆圓錶（夜光圈、刻度、紅指針）＋中間的小螢幕
  P(A, RB(.13, .055, .38, .025), DASH, M4(.685, 1.085, -.36, 0, 0, -.08)); P(A, BX(.01, .1, .34), '#15181d', M4(.63, 1.0, -.36));
  [-1, 1].forEach(k => { const z = -.36 + k * .085; P(A, CY(.038, .038, .004, 16), '#0f1318', M4(.626, 1.0, z, 0, 0, Math.PI / 2)); P(GL, TO(.04, .0045, 4, 18), '#dbeafe', M4(.624, 1.0, z, 0, Math.PI / 2));
    for (let j = 0; j < 7; j++) { const a = -2.2 + j * 4.4 / 6; P(GL, BX(.002, .008, .003), '#fcd34d', M4(.622, 1.0 + Math.cos(a) * .03, z + Math.sin(a) * .03, a)); }
    P(GL, BX(.002, .03, .003), '#f87171', M4(.621, 1.0 + .01, z - k * .006, k * .6)); });
  P(GL, BX(.003, .028, .05), '#93c5fd', M4(.624, 1.0, -.36));
  // 計費表：儀表板正中央、架在一支短腳架上（顯示窗底 y≈1.146），正面朝後座；紅色七段數字「FrEE」
  // 位置是算過的：後座的眼睛 TAXI.E 看過去，副駕頭枕（頂 ≈1.215、內緣 z≈.235）的視線在 z＜.086 從頭枕旁邊過、更右邊的從頭枕頂上 2 公分過，字整排都不會被擋；
  // 擋風玻璃在這個高度約 x≈.745，表身前緣 .725 不會穿出去；夜裡它也是後座看得到的那塊夜光
  const MZ = .05;
  P(A, RB(.07, .012, .08, .005), BLK, M4(.7, 1.064, MZ)); P(A, BX(.03, .08, .04), '#25292f', M4(.7, 1.097, MZ)); // 腳架：底座＋短頸
  P(A, RB(.07, .055, .18, .012), BLK, M4(.69, 1.16, MZ)); P(A, BX(.004, .036, .145), '#2a0b0b', M4(.654, 1.164, MZ)); [-1, 0, 1].forEach(k => P(A, BX(.004, .008, .02), '#9ca3af', M4(.654, 1.14, MZ + k * .035)));
  { const SEG = { a: [0, .5, 1], b: [.5, .25, 0], c: [.5, -.25, 0], d: [0, -.5, 1], e: [-.5, -.25, 0], f: [-.5, .25, 0], g: [0, 0, 1] }, cw = .02, chh = .024;
    ['aefg', 'eg', 'adefg', 'adefg'].forEach((ch, i) => { const zc = MZ - .0465 + i * .031; [...ch].forEach(k => { const [u, v, hz] = SEG[k]; P(GL, hz ? BX(.002, .0035, cw * .8) : BX(.002, chh * .45, .0035), '#ff3b30', M4(.651, 1.166 + v * chh, zc + u * cw)); }); }); }
  P(A, SP(.034, 12, 9), '#a7f3d0', M4(.69, 1.1, .5, 0, 0, 0, 1, .78, 1)); [-1, 1].forEach(k => { P(A, BX(.004, .01, .007), '#1f2937', M4(.657, 1.106, .5 + k * .012)); P(A, BX(.003, .005, .009), '#f9a8d4', M4(.659, 1.094, .5 + k * .021)); }); // 副駕前的史萊姆公仔
  // 轉向柱與方向盤：WP＝盤面的座標（原點在盤中心、x 是轉向柱的軸、往儀表板傾斜 .42）
  const WP = M4(.53, .98, -.36, 0, 0, -.42); I.st = { WP, cab: null, yaw: 0, px: 0, pz: 0, tg: 0, w: 0, th: 0, vt: 0, ph: 0, vp: 0, q: new THREE.Quaternion(), q2: new THREE.Quaternion(), v: V(), v2: V() };
  P(A, CY(.034, .042, .17, 10), DASH, at(WP, .105, 0, 0, 0, 0, Math.PI / 2)); [-1, 1].forEach(k => P(A, BX(.012, .012, .1), '#25292f', at(WP, .07, .015, k * .075, 0, 0, 0)));
  P(WL, TO(.155, .019, 8, 28), '#2b2f36', M4(0, 0, 0, 0, Math.PI / 2)); P(WL, BX(.012, .028, .145), '#9aa3ad', M4(-.005, -.008, .075)); P(WL, BX(.012, .028, .145), '#9aa3ad', M4(-.005, -.008, -.075)); P(WL, BX(.012, .145, .03), '#9aa3ad', M4(-.005, -.075, 0));
  P(WL, RB(.04, .085, .1, .02), '#2b2f36', M4(-.012, -.005, 0)); P(WL, RB(.012, .06, .075, .01), DASH2, M4(-.034, 0, 0)); P(WL, BX(.003, .016, .028), '#facc15', M4(-.041, .005, 0));

  /* ---------- 車門內側（前門固定在車身上）、柱子、窗框、車頂 ---------- */
  [-1, 1].forEach(s => { const iz = s * .772;
    P(A, RB(.9, .6, .035, .012), TRIM, M4(.37, .69, iz)); P(A, BX(.62, .2, .006), FAB, M4(.33, .66, s * .751)); // 前門板、布面
    P(A, RB(.4, .045, .085, .018), ARMR, M4(.3, .8, s * .725)); P(A, BX(.1, .03, .05), '#2b2f36', M4(.38, .772, s * .735)); P(A, BX(.05, .012, .03), '#2b2f36', M4(.44, .826, s * .725)); // 扶手、拉手凹槽、電動窗開關
    P(A, BX(.09, .045, .006), '#2b2f36', M4(.62, .9, s * .752)); P(A, BX(.07, .016, .014), CHR, M4(.62, .9, s * .745)); // 內把手
    P(A, RB(.5, .09, .06, .015), '#d6cbb0', M4(.33, .48, s * .73)); P(A, BX(.46, .006, .03), '#2b2f36', M4(.33, .527, s * .735)); P(A, CY(.05, .05, .008, 14), '#4b5563', M4(.72, .56, s * .752, Math.PI / 2)); // 置物袋、喇叭
    P(A, RB(.95, .045, .075, .016), TRIM, M4(.375, 1.02, s * .75)); P(A, BX(.93, .012, .02), '#2b2f36', M4(.375, 1.045, s * .785)); // 窗台＋膠條
    P(A, RB(.2, .6, .035, .012), TRIM, M4(-1.15, .7, iz)); P(A, RB(.2, .045, .075, .016), TRIM, M4(-1.15, 1.02, s * .75)); // 後輪上方的內飾
    P(A, RB(.065, .74, .085, .02), TRIM, M4(.66, 1.345, s * .752, 0, 0, .507)); P(A, RB(.13, .66, .07, .02), TRIM, M4(-.1, 1.33, s * .752)); P(A, RB(.065, .7, .085, .02), TRIM, M4(-1.105, 1.345, s * .752, 0, 0, -.378)); // A、B、C 柱的內襯（有厚度）
    P(A, RB(2.0, .05, .065, .02), TRIM, M4(-.2, 1.622, s * .745)); // 車頂邊的窗框上緣
    P(A, BX(.05, .016, .012), BLK, M4(-.1, 1.5, s * .713)); // 前座安全帶的出口
    P(A, RB(.17, .018, .36, .008), '#e2d8c0', M4(.43, 1.628, s * .37, 0, 0, .06)); // 遮陽板
    const gh = (x, z) => { P(A, BX(.2, .02, .022), '#d9d0bd', M4(x, 1.565, z)); [-1, 1].forEach(j => P(A, BX(.022, .08, .022), '#d9d0bd', M4(x + j * .09, 1.605, z))); }; gh(-.55, s * .69); if (s > 0) gh(.35, s * .69); // 拉手
  });
  seg(A, V(-.08, 1.49, .715), V(-.06, .55, .7), .012, .045, BELT); // 副駕的安全帶（收在 B 柱邊）
  P(A, BX(1.5, .02, 1.6), '#efe8d8', M4(-.25, 1.655, 0)); [.12, -.62].forEach(x => P(A, BX(.012, .004, 1.46), '#ddd5c3', M4(x, 1.6435, 0))); // 車頂內襯＋兩道接縫
  P(A, RB(.21, .02, .13, .008), '#d9d0bd', M4(-.35, 1.641, 0)); P(GL, RB(.15, .012, .085, .005), '#fff1c2', M4(-.35, 1.632, 0)); // 車頂燈
  P(A, RB(.12, .03, .2, .01), '#d9d0bd', M4(.4, 1.633, 0)); [-1, 1].forEach(k => P(GL, BX(.04, .006, .05), '#fff1c2', M4(.4, 1.617, k * .055))); // 前頂燈
  // 後照鏡：底座、桿、鏡身、鏡面。鏡身朝後座的乘客（玩家）轉 .155、往下傾 .10：右後座的眼睛照過去，反射穿過後車窗正中間、往正後方略低於水平
  // （原本朝駕駛偏 −.15：鏡子會照出來以後（cabMirrorDraw），從後座看只照到司機的帽子和車頂）。CABM_ROT 是同一個角度，鏡面跟著轉
  P(A, RB(.05, .02, .06, .008), BLK, M4(.485, 1.642, 0)); P(A, CY(.008, .008, .075, 6), BLK, M4(.5, 1.602, 0, 0, 0, .43)); P(A, RB(.035, .072, .26, .016), '#2b2f36', M4(.515, 1.535, 0, 0, CABM_ROT[0], CABM_ROT[1])); P(LF, BX(.004, .056, .236), '#c3d6e6', M4(.5, 1.535, -.002, 0, CABM_ROT[0], CABM_ROT[1])); // 鏡面底（沒在照的時候：固定補光，看起來會反光）

  /* ---------- 平安符（後照鏡下：紅繩、史萊姆珠、紅布袋、流蘇；吊點在原點、往 −y 垂）---------- */
  P(CL, BX(.003, .07, .003), '#dc2626', M4(0, -.035, 0)); P(CL, SP(.022, 12, 9), '#86efac', M4(0, -.088, 0, 0, 0, 0, 1, .82, 1));
  [-1, 1].forEach(k => { P(CL, BX(.003, .008, .005), '#1f2937', M4(-.0205, -.085, k * .008)); P(CL, BX(.002, .004, .006), '#f9a8d4', M4(-.019, -.093, k * .014)); }); P(CL, SP(.005, 6, 4), '#ffffff', M4(-.013, -.075, -.009));
  P(CL, RB(.012, .052, .038, .005), '#dc2626', M4(0, -.14, 0)); P(CL, BX(.014, .009, .04), '#facc15', M4(0, -.117, 0)); P(CL, BX(.003, .022, .022), '#fde047', M4(-.0065, -.143, 0)); P(CL, SP(.006, 6, 4), '#facc15', M4(0, -.168, 0)); P(CL, CY(.003, .012, .045, 6), '#ef4444', M4(0, -.192, 0));
  const CHP = V(.515, 1.498, .05);

  /* ---------- 司機福伯：居民模型坐進駕駛座；身體併進車內，頭照舊會轉；雙手換成彎著手肘握方向盤（兩段 IK）---------- */
  const g = I.g = new THREE.Group(), fu = I.fu = npcMesh({ id: 'fu', name: '福伯', hair: 'cap', cap: '#1e3a5f', hc: '#9ca3af', skin: '#e8b996', top: '#bfdbfe', bot: '#334155', acc: 'glasses' });
  fu.root.remove(fu.hb); fu.body.position.y = -.33; fu.root.position.set(.2, .02, -.36); fu.root.rotation.y = Math.PI / 2; g.add(fu.root); g.updateMatrixWorld(true);
  const torso = fu.body.children.find(o => o.isMesh), tg = torso.geometry.clone().applyMatrix4(torso.matrixWorld);
  [torso, fu.aL, fu.aR, fu.lL, fu.lR].forEach(o => { fu.body.remove(o); o.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); });
  const SK = '#e8b996', TOP = '#bfdbfe', BOT = '#334155', SHOE = '#1f2937', SH = [V(.2, 1.07, -.07), V(.2, 1.07, -.65)], RK = [1, -1], H0 = [];
  [0, 1].forEach(i => { // i＝0 靠中間（握盤圈右側、到站揮手）、1 靠車門
    const S = SH[i], H = cabRim(RK[i], 0, V()), u = V().subVectors(H, S), d = u.length(); u.normalize(); const a = .26, b = .26, x0 = (a * a - b * b + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a * a - x0 * x0));
    const pole = V(-.15, -1, (i ? -1 : 1) * .35); pole.addScaledVector(u, -pole.dot(u)).normalize(); const E = S.clone().addScaledVector(u, x0).addScaledVector(pole, hh), fa = V().subVectors(H, E).normalize();
    P(ARM[i], RB(.14, .11, .14, .04), TOP, M4(S.x, S.y + .02, S.z)); seg(ARM[i], S, E, .13, .135, TOP, .04); seg(ARM[i], E, H.clone().addScaledVector(fa, -.035), .115, .12, SK, .03);
    ARM[i].push([RB(.09, .1, .1, .035), SK, new THREE.Matrix4().compose(H, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), fa), V(1, 1, 1))]); H0.push(V().subVectors(H, S).normalize());
  });
  [-1, 1].forEach(k => { const z = -.36 + k * .11, hip = V(.2, .62, z), kn = V(.55, .64, z + k * .02), an = V(.74, .43, z + k * .03); // 坐姿的腿（大腿貼著座墊、小腿伸到踏板）
    seg(A, hip, kn, .16, .17, BOT, .08); seg(A, kn, an, .14, .15, BOT, .04); P(A, RB(.12, .08, .25, .03), SHOE, M4(an.x + .06, .4, an.z, 0, Math.PI / 2)); });
  seg(A, V(-.08, 1.47, -.715), V(.17, 1.155, -.6), .014, .045, BELT); seg(A, V(.17, 1.155, -.6), V(.33, 1.08, -.5), .014, .045, BELT); // 駕駛的安全帶：從 B 柱跨過肩膀

  /* ---------- 組起來：桌機分開會動的四件，手機全部併進車內 ---------- */
  const mk = (list, glow) => list.length ? [[mergeParts(list, true), glow]] : [];
  const wheelP = new THREE.Group(); wheelP.position.set(.53, .98, -.36); wheelP.rotation.z = -.42; g.add(wheelP);
  if (lo) { WL.forEach(p => { p[2] = WP.clone().multiply(p[2]); A.push(p); }); CL.forEach(p => { p[2] = M4(CHP.x, CHP.y, CHP.z).multiply(p[2]); A.push(p); }); ARM.forEach(L => A.push(...L)); }
  const main = new THREE.Mesh(cabCat([...mk(A, 0), ...mk(GL, 1), ...mk(LF, -.3), [tg, 0]])); g.add(main);
  I.arms = []; I.wheel = null; I.ch = null; I.H0 = H0; I.SH = SH;
  if (!lo) {
    I.wheel = new THREE.Mesh(cabCat(mk(WL, 0))); wheelP.add(I.wheel);
    const cg = new THREE.Group(); cg.position.copy(CHP); g.add(cg); I.ch = new THREE.Mesh(cabCat(mk(CL, 0))); cg.add(I.ch);
    ARM.forEach((L, i) => { const geo = cabCat(mk(L, 0)); geo.translate(-SH[i].x, -SH[i].y, -SH[i].z); const ag = new THREE.Group(); ag.position.copy(SH[i]); ag.add(new THREE.Mesh(geo)); g.add(ag); I.arms.push(ag); });
  }
  fu.aL = I.arms[1] || new THREE.Group(); fu.aR = I.arms[0] || new THREE.Group(); // 舊程式碼若還碰 aL／aR 不會壞

  // 材質：Lambert（不受環境貼圖影響，換邊時亮度不跳）＋每個面自己亮 30%（車頂的影子裡椅背不會黑成一片）＋夜光
  const glowU = I.glowU = { value: 0 }, lam = I.lam = new THREE.MeshLambertMaterial({ vertexColors: true });
  lam.onBeforeCompile = sh => {
    sh.uniforms.uGlow = glowU;
    sh.vertexShader = 'attribute float aGlow;\nvarying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    // 固定補光（aGlow 負的：蕾絲套、鏡面）白天才有；天黑、隧道裡（uGlow→1）跟著淡掉，蕾絲不會在暗的車裡變成發光的白布
    sh.fragmentShader = 'uniform float uGlow;\nvarying float vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.3 + max(vGlow, 0.0) * uGlow + max(-vGlow, 0.0) * (1.0 - uGlow));');
  };
  lam.customProgramCacheKey = () => 'cabLift3';
  g.traverse(o => { o.layers.mask = 9; if (o.isMesh) { o.material = lam; o.castShadow = false; const ge = o.geometry; if (!ge.attributes.aGlow) ge.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(ge.attributes.position.count), 1)); } });
  cabMirrorBuild(g); // 後照鏡的鏡面（照得出車後面）：在上面的 traverse 之後才加，材質不被換成 Lambert
}

/* ---------- 後照鏡的鏡面（照得出後面的東西）----------
   做法：平面鏡。玩家的眼睛對鏡面做對稱＝虛擬眼睛，從虛擬眼睛「穿過鏡面」看出去的畫面畫進一張小圖（離軸投影：視錐剛好框住鏡面四個角，
   鏡面就是近裁切面，鏡子後面的擋風玻璃、儀表板不會畫進去），鏡面左右翻過來貼上。頭一轉、車一動，鏡子裡的後座、後車窗、路、史萊姆都跟著變。
   畫的時候只畫鏡子框到的那一小塊，draw call 很少；而且只有坐在車上、鏡子在畫面裡才畫。
   小圖標成 isXRRenderTarget、色彩空間 sRGB：three 畫它的時候用和畫到螢幕完全一樣的色調映射與色彩空間，
   不會替每個材質再編一套「畫到小圖用」的著色器（那會是一百多個，第一次看後照鏡就卡好幾秒）。鏡面用自己的小著色器，直接把小圖的顏色輸出。
   三種模式（CABM.mode）：
   real＝桌機：小圖 320×72，跑得到 45 FPS 以上每格更新，不然隔一格；
   lite＝手機、省電畫質：小圖 160×36、每 3 格更新一次、只畫 80 m 內；
   fake＝軟體繪圖（沒有顯示卡）、自動畫質已經降到最低、或搭車時鏡子讓畫面掉到 30 FPS 以下：不另外畫場景，
        鏡面自己的著色器畫一個「後車窗」：天空顏色跟著時段與隧道、路面的分隔線跟著車速往後流、兩邊是車內的顏色與頭枕。 */
const CABM_ROT = [.155, .10]; // 鏡身的 ry、rz（見 cabInnerBuild 的後照鏡）：右後座的眼睛照過去，反射往正後方、略低於水平（地平線在鏡子中間偏上）
const CABM = { mode: '', mesh: null, rt: null, cam: null, n: 0, ms: 0, slow: 0, on: false, v: [], m: null };
function cabMirrorMode() {
  const soft = typeof GFX !== 'undefined' && GFX.weak === 'soft', low = typeof QL !== 'undefined' && QL.lvl >= QL.max;
  return soft || low || CABM.slow >= 3 ? 'fake' : LOW ? 'lite' : 'real';
}
function cabMirrorBuild(g) {
  const W2 = .232, H2 = .052, u = CABM.u = { map: { value: null }, mode: { value: 1 }, top: { value: new THREE.Color('#5ea7d6') }, bot: { value: new THREE.Color('#cfe6dc') }, t: { value: 0 }, spd: { value: 0 }, dark: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, toneMapped: false, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // 小圖裡已經是畫到螢幕用的顏色（色調映射＋sRGB）：直接輸出。fake：在 sRGB 空間畫一個後車窗
    fragmentShader: `uniform sampler2D map; uniform float mode, t, spd, dark; uniform vec3 top, bot; varying vec2 vUv;
      float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main(){
        vec2 uv = vUv; vec3 c;
        if (mode < .5) c = texture2D(map, vec2(1.0 - uv.x, uv.y)).rgb;
        else {
          vec3 sk = pow(mix(bot, top, smoothstep(.45, 1.0, uv.y)), vec3(1.0 / 2.2)), road = vec3(.36, .37, .4);
          c = sk; if (uv.y < .45) { c = mix(road, sk, .15); float d = fract(uv.y * 9.0 + t * spd * .35); if (abs(uv.x - .5) < .012 + (.45 - uv.y) * .05 && d < .5) c = vec3(.92, .9, .8); }
          float win = box(vec2((uv.x - .5) * 4.46, uv.y - .58), vec2(1.55, .34), .12);
          vec3 cab = vec3(.42, .39, .34); c = mix(c, cab, smoothstep(-.01, .01, win));
          for (int i = 0; i < 2; i++) { float hx = i == 0 ? -.85 : .85; float hr = box(vec2((uv.x - .5) * 4.46 - hx, uv.y - .2), vec2(.38, .16), .14); c = mix(c, vec3(.93, .9, .82), 1.0 - smoothstep(-.01, .01, hr)); }
          c *= 1.0 - .8 * dark;
        }
        gl_FragColor = vec4(c * vec3(.93, .96, 1.0), 1.0);
      }` });
  const mg = new THREE.Group(); mg.position.set(.5, 1.535, -.002); mg.rotation.set(0, CABM_ROT[0], CABM_ROT[1]); g.add(mg);
  const m = CABM.mesh = new THREE.Mesh(new THREE.PlaneGeometry(W2, H2), mat); m.position.x = -.0045; m.rotation.y = -Math.PI / 2; m.layers.mask = 9; m.visible = false; mg.add(m); // 鏡身的背面在 −.0025：鏡面要明顯在它前面，不然兩個面搶深度，中間一塊被深色鏡身蓋住
  CABM.size = [W2, H2];
}
// 每格畫世界之前（game.js 的 worldDraw）：坐在車上、鏡子在畫面裡、鏡面朝著眼睛，才更新鏡子裡的畫面
const CABM_V = [...Array(14)].map(() => new THREE.Vector3()), CABM_F = new THREE.Frustum(), CABM_PM = new THREE.Matrix4(), CABM_B = new THREE.Matrix4();
function cabMirrorDraw(dt) {
  const M = CABM, m = M.mesh; if (!m) return; const R = RIDE, I = INNER;
  const ride = R.on && I.g && I.g.visible && I.g.parent === R.cab;
  if (!ride) { m.visible = false; M.slow = 0; M.mode = ''; return; }
  if (!M.mode) M.mode = cabMirrorMode();
  m.visible = true; const u = M.u, mode = M.mode;
  m.updateWorldMatrix(true, false);
  // 鏡面四個角（世界座標）、法線、眼睛
  const [pa, pb, pc, n, e, ve, tmp] = CABM_V, hw = M.size[0] / 2, hh = M.size[1] / 2;
  pa.set(-hw, -hh, 0).applyMatrix4(m.matrixWorld); pb.set(hw, -hh, 0).applyMatrix4(m.matrixWorld); pc.set(-hw, hh, 0).applyMatrix4(m.matrixWorld);
  n.subVectors(pb, pa).cross(tmp.subVectors(pc, pa)).normalize(); e.setFromMatrixPosition(W.cam.matrixWorld);
  const dEye = tmp.subVectors(e, pa).dot(n);
  // 鏡子在不在畫面裡（背對眼睛、不在視錐裡就不畫，省下整次 render）
  CABM_PM.multiplyMatrices(W.cam.projectionMatrix, W.cam.matrixWorldInverse); CABM_F.setFromProjectionMatrix(CABM_PM);
  if (dEye <= .01 || !CABM_F.intersectsObject(m)) return;
  // fake：天空顏色、時間、車速、暗度（夜晚、隧道）
  const sky = W.sky && W.sky.material.uniforms; if (sky) { u.top.value.copy(sky.top.value); u.bot.value.copy(sky.bot.value); }
  u.t.value += dt; u.spd.value = Math.abs(R.v || 0); u.dark.value = Math.min(1, Math.max(DN.night * .85, R.k || 0));
  if (mode === 'fake') { u.mode.value = 1; return; }
  // 多久更新一次：real 跑得到 45 FPS 每格、不然隔一格；lite 每 3 格
  const every = mode === 'lite' ? 3 : BG.fdt > 1 / 45 ? 2 : 1; if (++M.n % every && u.mode.value < .5) return;
  if (!M.rt) {
    const [w, h] = mode === 'lite' ? [160, 36] : [320, 72];
    M.rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true }); M.rt.texture.colorSpace = THREE.SRGBColorSpace; M.rt.isXRRenderTarget = true; // 見上面：和螢幕同一套著色器
    M.cam = new THREE.PerspectiveCamera(); M.cam.matrixAutoUpdate = false; u.map.value = M.rt.texture;
  }
  // 虛擬眼睛＝眼睛對鏡面的對稱點；從虛擬眼睛看過去鏡面的左右是反的：pa'＝pb、pb'＝pa、pc'＝pb＋(pc−pa)
  ve.copy(e).addScaledVector(n, -2 * dEye);
  const [, , , , , , , a2, rx, ry, rz, va, vb, vc] = CABM_V, b2 = pa, c2 = tmp.copy(pb).add(pc).sub(pa); a2.copy(pb);
  rx.subVectors(b2, a2).normalize(); ry.subVectors(c2, a2).normalize(); rz.crossVectors(rx, ry);
  va.subVectors(a2, ve); vb.subVectors(b2, ve); vc.subVectors(c2, ve); const d = -va.dot(rz);
  if (d < .02) return;
  const near = d + .003, k = near / d, // 近裁切面在鏡面往車內 3 mm：鏡子自己的外殼（背面幾乎貼著鏡面）不會被畫進鏡子裡
    far = mode === 'lite' ? 80 : 300, cam = M.cam;
  cam.projectionMatrix.makePerspective(rx.dot(va) * k, rx.dot(vb) * k, ry.dot(vc) * k, ry.dot(va) * k, near, far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.matrix.makeBasis(rx, ry, rz).setPosition(ve); cam.matrixWorldNeedsUpdate = true; cam.layers.mask = W.cam.layers.mask;
  // 畫：鏡面自己、鏡頭上的手（沒有身體，照出來是一隻浮在空中的手）先藏起來；陰影貼圖沿用這一格的
  const r = W.r, sm = r.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate, kids = W.cam.children, vis = M.v; vis.length = 0;
  for (const c of kids) { vis.push(c.visible); c.visible = false; }
  m.visible = false; sm.autoUpdate = false; sm.needsUpdate = false;
  const t0 = performance.now();
  try { r.setRenderTarget(M.rt); r.render(W.scene, cam); } finally {
    r.setRenderTarget(null); sm.autoUpdate = au; sm.needsUpdate = nu; m.visible = true; for (let i = 0; i < kids.length; i++) kids[i].visible = vis[i];
  }
  u.mode.value = 0;
  // 鏡子太花時間、畫面又掉到 30 FPS 以下：連續 3 秒就改用 fake（這趟車剩下的路程）
  M.ms += (performance.now() - t0 - M.ms) * .1;
  if (BG.fdt > 1 / 30 && M.ms > 3) { if ((M.slowT = (M.slowT || 0) + dt) > 3) { M.slow = 3; M.mode = 'fake'; console.info('後照鏡改用省電畫法（這台電腦畫鏡子太吃力）'); } } else M.slowT = 0;
}
function cabMirrorInfo() { return CABM.mesh ? { mode: CABM.mode || '—', ms: +CABM.ms.toFixed(2), rt: CABM.rt ? CABM.rt.width + '×' + CABM.rt.height : '' } : null; }

// 減少動態：MediaQueryList 第一次用到時建一次就留著（.matches 會跟著系統設定即時變，不必掛 change 監聽）；
// game.js 的 RM() 每次都 new 一個，車內、placeCab、rideStep 每格都要問，改用這個不再每格配置
let CAB_RMQ = null;
function cabRM() { if (!CAB_RMQ) CAB_RMQ = matchMedia('(prefers-reduced-motion: reduce)'); return CAB_RMQ.matches; }
// 平安符單擺用：加速度軟性封頂在 ±3 m/s²、擺角超過 .5 rad 的軟牆（放最上層，每格不再建新的閉包）
function cabSat(x) { return 3 * Math.tanh(x / 3); }
function cabWall(x) { return Math.abs(x) > .5 ? 60 * (Math.abs(x) - .5) * Math.sign(x) : 0; }

// 每格（taxiDriver 呼叫；車內掛在哪台車上就傳哪台）：夜光、方向盤、雙手跟著盤圈、到站揮手、平安符的單擺
function cabInnerStep(cab, dt, t, wave) {
  const I = INNER, st = I.st; if (!st) return; const R = RIDE, ride = R.on && R.cab === cab, rm = cabRM();
  I.glowU.value = .06 + .94 * Math.max(DN.night, DN.dusk * .45, DN.dawn * .3, ride ? R.k * .8 : 0); // 天黑、黃昏、隧道裡：儀表板微微亮起來
  if (CAB_M.door) CAB_M.door.envMapIntensity = CAB_M.body.envMapIntensity; // 隧道裡車身的環境反射變暗（rideEnv 只改車身那份），門跟著
  // 方向盤：車頭每走一公尺轉了多少（曲率 k）→ 前輪角 atan(軸距 2.5×k) × 轉向比 14，±.75 rad；停著就停在原處
  const yaw = cab.rotation.y, px = cab.position.x, pz = cab.position.z;
  const ds = st.cab === cab ? Math.hypot(px - st.px, pz - st.pz) : 1e9; if (ds > 1e-4 && ds < 3) st.tg = clamp(14 * Math.atan(2.5 * wrapA(yaw - st.yaw) / ds), -.75, .75); else if (ds >= 3) { st.tg = 0; st.vt = st.vp = 0; } // 換邊、放回站位（瞬間移動）：方向盤回正、平安符不被甩
  st.cab = cab; st.yaw = yaw; st.px = px; st.pz = pz; const k = 1 - Math.exp(-6 * Math.min(dt, .1)); st.w += (st.tg - st.w) * k;
  const b = -st.w; // 左轉（yaw 增加）盤頂往左（−z）
  if (I.wheel) I.wheel.rotation.x = b;
  for (let i = 0; i < I.arms.length; i++) { // 手跟著盤圈：手肘以上整隻轉，讓手落在盤圈轉過去的那一點（每格都跑：用 for 迴圈，不配置新的閉包）
    const ag = I.arms[i], h = cabRim(i ? -1 : 1, b, st.v).sub(I.SH[i]).normalize(); ag.quaternion.setFromUnitVectors(I.H0[i], h);
    if (!i && wave > 0) { st.q.setFromAxisAngle(AX_Z, .95 * wave); st.q2.setFromAxisAngle(st.v2.set(1, 0, 0), .3 * Math.sin(t * 13) * wave); ag.quaternion.premultiply(st.q).premultiply(st.q2); } // 到站：手舉起來搖一搖
  }
  // 平安符：單擺（擺長 .12 m、ω≈9、阻尼比 .25；超過 .5 rad 有一道軟牆，急煞接彎道也不會撞到硬上限）；th 前後（正＝往車頭）、ph 左右（正＝往左 −z）。車的加速度與車身的俯仰／側傾都推它
  // 加速度軟性封頂在 ±3 m/s²：快轉 3 倍時路上的加速度會放大 9 倍，平安符不會甩到頂
  if (!I.ch) return; if (rm) { st.th = st.ph = st.vt = st.vp = 0; I.ch.rotation.set(0, 0, 0); return; }
  const a = ride ? cabSat(R.a) : 0, al = ride ? cabSat(R.alat) : 0, gp = 9.8 / .12, pt = cab.rotation.z, rl = cab.rotation.x, n = Math.min(6, Math.ceil(Math.min(dt, .1) / .01)), h = Math.min(dt, .1) / n;
  for (let j = 0; j < n; j++) {
    st.vt += (-gp * Math.sin(st.th + pt) - a / .12 * Math.cos(st.th) - 4.5 * st.vt - cabWall(st.th)) * h; st.th += st.vt * h;
    st.vp += (-gp * Math.sin(st.ph + rl) + al / .12 * Math.cos(st.ph) - 4.5 * st.vp - cabWall(st.ph)) * h; st.ph += st.vp * h;
  }
  st.th = clamp(st.th, -.8, .8); st.ph = clamp(st.ph, -.8, .8); // 保險（有軟牆，正常開車到不了）
  I.ch.rotation.set(st.ph, 0, st.th);
}

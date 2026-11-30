'use strict';
/* ============================================================
   大城市的立體外觀（都市大樓與店家立體化）
   原本大樓的窗戶、店家的櫥窗與招牌多半是畫在貼圖上的平面；這裡把它們做成有厚度的低多邊形零件：
   - 窗框：每一扇畫在外牆貼圖上的窗戶外面套一圈立體窗框（自己拼的「口」字框，24 個三角形，只做看得到的面、沒有背面），
     下面加窗台、上面加窗楣。依外牆風格配不同的窗框顏色與點綴：灰泥牆＝木百葉窗、法式小陽台、帆布遮陽篷、花箱；
     紅磚＝石窗楣、花箱、冷氣；磁磚公寓＝鐵皮雨遮、冷氣；方格板＝深框；裝飾藝術＝立體壁柱與雙窗中柱；玻璃帷幕＝每層的樓板線。
     窗戶的位置跟 facadeTex 畫的一模一樣（每 3 公尺一欄、每 3.5 公尺一層），立體框剛好框住畫的窗；屋頂下有挑出的線腳、窗與窗之間的托架，牆角有落水管（方格板有角柱，不做）。
     頂樓的窗框上緣離線腳只有幾公分，不放窗楣與遮陽篷；近處磁磚、灰泥樓的頂樓有 winDet 的雨遮，線腳提高到雨遮之上。
   - 只做看得到的面：正面一定做；靠近街道的樓（near）再加 vis 指定的側面；大街兩端最近的那兩棟加朝向城中心的側面。
     北側高樓群下面幾層被商店擋住、南側後排被透天厝擋住，那幾層不做（看不到的不花三角形）。
   - 一樓店面：櫥窗是往外凸 0.42 公尺的展示櫃（走得到的樓另外加碰撞盒，人不會走進櫃子裡；腳踢板用店家雨遮的主色、淺色檯面、原本畫的店內景象退到後面當背景），
     檯面上擺幾樣代表商品的小模型（麵包、蛋糕、書、花桶、手搖杯、藥瓶、拉麵碗、杯子蛋糕……），前面一片透明玻璃、頂上一條燈；
     門有立體門框、門楣與台階。
   - 招牌是有厚度的板子（正面貼店招、側面深色）加一圈外框，上緣有兩盞鵝頸燈。燈罩都在招牌上緣之上：
     從街上往上看，視線碰到燈之前已經先碰到招牌，燈不會擋到字。
   - 四間大店各有個性（醫院與咖啡館的外觀由別的檔案負責，這裡不碰）：
     機械行＝黃色吊車樑與吊鉤、外露管線與閥門、側牆抽風扇、油桶與輪胎；生活百貨＝二樓帷幕的立體窗櫺、兩面掛旗、LED 招牌燈條；
     器材行＝舞台桁架與四盞搖頭燈、樓頂碟形天線、攝影機腳架、ON AIR 紅燈；武器店＝鐵架吊掛的盾牌招牌、木桶、稻草練習假人、木瓦屋簷、鐵製提燈。
     往外凸的東西都在招牌上緣之上或招牌左右兩側之外，NPC 散步的路線（北側人行道 z＝−11.7）留空。
   效能：所有零件都丟進 game.js 的城市合併清單（CZ.det／wood／glow／sign／shopIn），跟原本的大樓同一批網格，不增加繪製次數；
   只有櫥窗玻璃是一個新的半透明網格（整座城一次繪製）。手機（LOW）遠處的樓只做窗框、近處的樓不做窗楣，不做托架、百葉、陽台與落水管，商品減半。
   零件用自己的亂數（依大樓位置），不吃 buildTowers 的共用亂數：原本的樓、街道家具的擺法一點都不變。
   這個檔案在 game.js 之前載入：最上層只放資料與函式，用到的 game.js 全域（cAt、CZ、M4、LOW、FACE_N、UBOX…）都在函式被呼叫時才讀。
   ============================================================ */
const C3 = { vit: [], vcol: [], ms: 0, win: 0, tri: {} }; // vit＝櫥窗玻璃（buildCity 最後合併成一個半透明網格）；vcol＝這棟樓櫥窗的碰撞盒（cityShop 先建、c3Bldg 再決定要不要登記）；ms＝建造花的時間、win＝做了幾扇窗、tri＝各部分加了幾個三角形（給測試看）
// 量一段建造加了多少三角形（CZ 各清單新增的零件）與花多少時間：k＝分類名稱
function c3Meter(k, fn) {
  const t0 = performance.now(), L = ['det', 'wood', 'glow', 'sign', 'shopIn'], n0 = L.map(l => CZ[l].length), v0 = C3.vit.length; fn();
  let t = 0; L.forEach((l, i) => { for (let j = n0[i]; j < CZ[l].length; j++) { const p = CZ[l][j], g = p.isBufferGeometry ? p : p[0]; t += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); t += (C3.vit.length - v0) * 2;
  C3.tri[k] = (C3.tri[k] || 0) + t; C3.ms += performance.now() - t0;
}
// 各風格的窗：w／h＝貼圖上的窗洞大小、cy＝窗洞中心離該層樓板多高；fc＝窗框、sl＝窗台、ln＝窗楣（沒有就不做）、post＝雙窗中柱寬、dp＝窗框凸出牆面多少
const C3_WIN = {
  brick: { w: 1.78, h: 2.19, cy: 1.805, fc: '#f3eee4', sl: '#e2dccf', ln: '#d9cfbf', dp: .1 },
  plaster: { w: 1.78, h: 2.19, cy: 1.805, fc: '#8a6a50', sl: '#ece6dc', dp: .1 },
  tile: { w: 1.78, h: 2.08, cy: 1.75, fc: '#c9d1d9', sl: '#b9ae99', dp: .08 },
  panel: { w: 1.78, h: 2.19, cy: 1.805, fc: '#e3eaec', sl: '#9fb0b6', dp: .24 },
  deco: { w: 1.78, h: 2.19, cy: 1.805, fc: '#c2ae7c', sl: '#e9dcb9', ln: '#e9dcb9', post: .19, dp: .12 },
};
const C3_CC = { glass: '#cbd5e1', brick: '#d6cfc4', deco: '#efe3c2', ribbon: '#ffffff', panel: '#c9d4d8', tile: '#e8e1d3', plaster: '#ece6dc' }; // 和 cityBldg 的簷口同色
const C3_SHUT = ['#5b8a72', '#4f7ca8', '#a3654a', '#7c9c5c', '#6d5a8a']; // 百葉窗（每棟樓一個顏色）
const C3_AWN = [['#c2410c', '#fff7ed'], ['#0f766e', '#f0fdfa'], ['#be185d', '#fdf2f8'], ['#1d4ed8', '#eff6ff'], ['#a16207', '#fefce8']]; // 窗上的帆布遮陽篷
const c3Rng = (x, z) => seeded(Math.abs(Math.round(x * 7.3 + z * 13.1)) % 5000 + 77);
// 自己的擺放工具：cAt 加上 V（櫥窗玻璃，進 C3.vit）與 I（店內自發光清單 CZ.shopIn：櫥窗裡的商品晚上像被燈照亮）
function c3At(x, z, ry, y = 0) {
  const F = cAt(x, z, ry, y), m0 = M4(x, y, z, 0, ry, 0), T = m => m0.clone().multiply(m || M4());
  F.V = (w, h, px, py, pz) => C3.vit.push(UPLN.clone().applyMatrix4(T(M4(px, py, pz, 0, 0, 0, w, h, 1))));
  F.I = (geo, c, m) => CZ.shopIn.push([geo, c, T(m)]);
  F.box = (ax, az, bx, bz) => { const p = [new THREE.Vector3(ax, 0, az), new THREE.Vector3(bx, 0, bz)].map(v => v.applyMatrix4(m0)); return [CITY.x + Math.min(p[0].x, p[1].x), CITY.z + Math.min(p[0].z, p[1].z), CITY.x + Math.max(p[0].x, p[1].x), CITY.z + Math.max(p[0].z, p[1].z)]; }; // 本地的一個矩形（地面上）→ 世界座標的碰撞盒
  return F;
}
// 「口」字窗框：外框 W × H、框條寬 t、凸出 D；正面、外側四面、窗洞內側四面（沒有背面，貼牆不會閃）
function c3RingG(W, H, t, D) {
  const x0 = -W / 2, x1 = W / 2, y0 = -H / 2, y1 = H / 2, a0 = x0 + t, a1 = x1 - t, b0 = y0 + t, b1 = y1 - t, p = [];
  const q = (A, B, C, E) => p.push(...A, ...B, ...C, ...A, ...C, ...E); // 四個角逆時針（從面的外側看）
  q([x0, y0, D], [x1, y0, D], [a1, b0, D], [a0, b0, D]); q([x1, y0, D], [x1, y1, D], [a1, b1, D], [a1, b0, D]);
  q([x1, y1, D], [x0, y1, D], [a0, b1, D], [a1, b1, D]); q([x0, y1, D], [x0, y0, D], [a0, b0, D], [a0, b1, D]);
  q([x0, y1, 0], [x0, y1, D], [x1, y1, D], [x1, y1, 0]); q([x0, y0, 0], [x1, y0, 0], [x1, y0, D], [x0, y0, D]);
  q([x1, y0, 0], [x1, y1, 0], [x1, y1, D], [x1, y0, D]); q([x0, y0, 0], [x0, y0, D], [x0, y1, D], [x0, y1, 0]);
  q([a0, b1, 0], [a1, b1, 0], [a1, b1, D], [a0, b1, D]); q([a0, b0, 0], [a0, b0, D], [a1, b0, D], [a1, b0, 0]);
  q([a0, b0, 0], [a0, b1, 0], [a0, b1, D], [a0, b0, D]); q([a1, b0, 0], [a1, b0, D], [a1, b1, D], [a1, b1, 0]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
/* ---------- 大樓：cityBldg 建完塔身後呼叫（o＝那棟樓的設定、tiers＝[[寬, 深, 層數]…] 由下往上） ---------- */
function city3dBldg(o, tiers) { c3Meter(o.near ? 'bldgNear' : 'bldgFar', () => c3Bldg(o, tiers)); }
function c3Bldg(o, tiers) {
  const face = o.face || 1, R = c3Rng(o.x, o.z), faces = [face > 0 ? 's' : 'n'];
  if (o.solid) C3.vcol.forEach(box => addCol({ box })); C3.vcol = []; // 櫥窗的碰撞盒（cityBldg 先呼叫 cityShop 才呼叫這裡）：大樓本身只擋到正面牆，凸出去的展示櫃要另外擋
  if (o.near) (o.vis || []).forEach(k => { if (!faces.includes(k)) faces.push(k); });
  if (Math.abs(Math.abs(o.x) - 76.5) < .1) faces.push(o.x > 0 ? 'w' : 'e'); // 大街兩端最近的那兩棟：朝城中心的側面從街上看得到
  const yMin = o.z < -30 ? 10.5 : o.z > 60 ? 14 : 0; // 北側高樓群被商店擋住、南側後排被透天厝擋住的那幾層不做
  const look = { shut: C3_SHUT[Math.floor(R() * C3_SHUT.length)], awn: C3_AWN[Math.floor(R() * C3_AWN.length)] };
  let y0 = 0;
  tiers.forEach(([tw, td, tf], ti) => {
    faces.forEach(k => {
      const [nx, nz] = FACE_N[k], fw = nx ? td : tw, front = nx === 0 && nz === face;
      if (!front && ti > 0 && !o.near) return; // 遠處的樓：退縮的上段只做正面
      c3Face(o, cAt(o.x + nx * tw / 2, o.z + nz * td / 2, Math.atan2(nx, nz)), fw, y0, tf, ti, front, o.fire === k, yMin, R, look);
    });
    y0 += tf * 3.5;
  });
  if (!o.shop && Math.abs(o.z) < 30) c3PlainFront(o, face); // 只有大街上看得到一樓的那幾棟
}
// 一面牆（一段塔身）：窗框、窗台、窗楣、點綴；屋頂下的線腳；風格的特殊構件（壁柱、樓板線）；正面一樓上方的落水管
function c3Face(o, F, fw, y0, tf, ti, front, fire, yMin, R, look) {
  const sty = o.sty, S = C3_WIN[sty], cols = Math.floor(fw / 3 + .01), x0 = -fw / 2 + 1.5, top = y0 + tf * 3.5, lo = LOW, far = !o.near, ex = !o.near && !lo;
  const signCol = front && o.vs && o.vs.length ? new Set(o.vs.length > 1 ? [0, cols - 1] : [0]) : null; // 直立招牌那兩欄：只放窗框（窗台、點綴會碰到招牌）
  const fl0 = ti ? 0 : 1, yb = ti ? y0 : 4.2; // 一樓是店面（4.2 公尺高的底座）
  if (sty === 'glass') { // 玻璃帷幕：每層一條凸出的樓板線（直向鰭片原本就有）
    if (!lo || !far) for (let f = fl0; f <= tf; f++) { const y = y0 + f * 3.5; if (y < Math.max(yMin, 4.4) || y > top - .2) continue; F.B(fw + .14, .22, .18, '#d5dee8', 0, y, .09); }
    return;
  }
  if (sty === 'deco' && front) for (let k = 0; k <= cols; k++) F.B(.34, top - yb - .3, .16, '#d9c79a', -fw / 2 + k * 3 + (k === 0 ? .17 : k === cols ? -.17 : 0), (yb + top - .3) / 2, .08); // 立體壁柱（貼圖上畫的那幾條）
  if (!S) return; // ribbon：陽台與玻璃欄杆原本就有
  const t = .09, ring = geoC('c3r' + sty, () => c3RingG(S.w + 2 * t, S.h + 2 * t, t, S.dp));
  for (let f = fl0; f < tf; f++) {
    const y = y0 + f * 3.5; if (y + 3.5 < yMin) continue;
    for (let c = 0; c < cols; c++) {
      const sx = x0 + c * 3, cy = y + S.cy, bot = cy - S.h / 2 - t, tp = cy + S.h / 2 + t, sg = signCol && signCol.has(c) && y < 10.5, fe = fire && c === 1, topF = f === tf - 1; // topF：頂樓（窗框上緣離線腳只有幾公分，不放窗楣與遮陽篷）
      F.P(ring, S.fc, M4(sx, cy, 0)); C3.win++;
      if (S.post) F.B(S.post, S.h, .07, S.fc, sx, cy, .035); // 裝飾藝術：兩扇窗中間的中柱
      if (sg || fe) continue;
      const q = R();
      if (ex && sty === 'plaster' && q > .6 && q < .78 && bot > 4.3) { c3Juliet(F, sx, bot, S); continue; } // 法式小陽台（取代窗台）
      if (lo && far) continue; // 手機：遠處的樓只做窗框
      if (bot > 4.3) F.B(S.w + .42, .09, .24, S.sl, sx, bot - .045, .12); // 窗台（一樓上方那層由底座頂面當窗台）
      if (S.ln && !lo && !topF) { F.B(S.w + .36, .16, .14, S.ln, sx, tp + .08, .07); if (sty === 'brick' && !lo) F.B(.22, .24, .17, S.ln, sx, tp + .1, .085); } // 窗楣（紅磚加一塊拱心石）
      if (!ex || fire) continue;
      if (sty === 'plaster') { if (q < .32) c3Shutters(F, sx, cy, S, look.shut); else if (q < .44) { if (!topF) c3Awning(F, sx, tp, S, look.awn); } else if (q > .9) flowerBox(F, sx, y); }
      else if (sty === 'brick') { if (q < .14) flowerBox(F, sx, y); else if (q < .24 && !topF) c3Awning(F, sx, tp, S, look.awn); }
      else if (sty === 'tile') { if (q < .3 && !topF) F.B(S.w + .3, .05, .55, q < .15 ? '#8a9aa6' : '#5b7c8a', sx, tp + .1, .27, .3); } // 鐵皮雨遮
      if (c < cols - 1 && (sty === 'tile' || sty === 'brick') && R() < .16) acUnit(F, sx + 1.5, y + 1.25); // 兩扇窗之間的冷氣
    }
  }
  // 屋頂下挑出的線腳（女兒牆在 cityBldg）；cb＝線腳下緣。頂樓的窗框上緣離屋頂只剩 0.5～0.6 公尺：
  // 近處的磁磚、灰泥樓，game.js 的 winDet 在頂樓窗上放了鐵皮雨遮與鐵窗遮簷（y＋3.14、往外斜 0.6 公尺），線腳就整條往上提到雨遮後緣之上（cb＝top−.24），
  // 雨遮整片在線腳下面、不會從線腳底下戳出一條色帶；其他的照原本的高度（cb＝top−.45）。
  // 桌機近處再加托架（兩扇窗中間各一個上寬下窄的托座撐住線腳）：只放在窗與窗之間的牆上，不碰窗框、雨遮與百葉；裝飾藝術的壁柱本來就頂到線腳，不放
  const cb = o.near && (sty === 'tile' || sty === 'plaster') ? top - .24 : top - .45;
  if (sty !== 'panel' && front) {
    F.B(fw + .42, .26, .42, C3_CC[sty], 0, cb + .13, .21);
    if (!lo && o.near && sty !== 'deco') for (let k = 1; k < cols; k++) { const bx = x0 + k * 3 - 1.5; F.B(.3, .12, .34, C3_CC[sty], bx, cb - .06, .17); F.B(.2, .16, .22, C3_CC[sty], bx, cb - .2, .11); }
  }
  if (front && ti === 0 && !lo && sty !== 'deco' && sty !== 'panel') { // 落水管（避開直立招牌那一側、逃生梯那一側；方格板的牆角是 cityBldg 的角柱，管子會整根埋在柱子裡，不做）
    const s = o.vs && o.vs.length === 1 ? 1 : R() < .5 ? -1 : 1, px = s * (fw / 2 - .2), pc = sty === 'brick' ? '#4b5563' : '#9ca3af', h = cb - .05 - 4.2;
    F.P(cylG(.055, .055, h, 6), pc, M4(px, 4.2 + h / 2, .09)); F.B(.24, .2, .22, pc, px, cb, .12); F.B(.26, .06, .26, pc, px, cb + .12, .13);
    for (let y = 5.2; y < top - 1; y += 3.5) F.B(.16, .05, .14, '#6b7280', px, y, .05);
  }
}
// 木百葉窗：窗戶兩側各一片（比窗窄，不會碰到隔壁窗的百葉），兩條橫檔
function c3Shutters(F, sx, cy, S, c) {
  [-1, 1].forEach(k => { const x = sx + k * (S.w / 2 + .09 + .25); F.B(.46, S.h, .05, c, x, cy, .04); F.B(.4, .05, .04, c3Dark(c), x, cy + S.h * .22, .08); F.B(.4, .05, .04, c3Dark(c), x, cy - S.h * .22, .08); });
}
const c3Dark = c => '#' + new THREE.Color(c).multiplyScalar(.72).getHexString();
// 帆布遮陽篷：斜的篷面＋前緣的垂邊（兩色）
function c3Awning(F, sx, tp, S, [a, b]) {
  F.B(S.w + .5, .05, .86, a, sx, tp + .22, .38, .52); F.B(S.w + .5, .2, .03, b, sx, tp - .02, .77); F.B(S.w + .5, .04, .035, a, sx, tp + .09, .78);
  [-1, 1].forEach(k => F.B(.03, .03, .8, '#374151', sx + k * (S.w / 2 + .2), tp + .1, .4, .52));
}
// 法式小陽台：石板＋鐵欄杆（取代窗台）
function c3Juliet(F, sx, bot, S) {
  const w = S.w + .5, ir = '#2f3b46'; F.B(w, .1, .44, '#e7e1d6', sx, bot - .05, .22); F.B(w, .04, .04, ir, sx, bot + .82, .42); F.B(w, .03, .03, ir, sx, bot + .14, .42);
  for (let i = 0; i <= 6; i++) F.B(.025, .7, .025, ir, sx - w / 2 + .05 + i * (w - .1) / 6, bot + .48, .42);
  [-1, 1].forEach(k => F.B(.03, .74, .42, ir, sx + k * (w / 2 - .02), bot + .46, .22));
}
// 沒有店面的樓（大街遠處）：一樓玻璃加立體窗櫺、上框與腳踢板
function c3PlainFront(o, face) {
  const F = cAt(o.x, o.z + face * (o.d / 2 + .15), face > 0 ? 0 : Math.PI), w = o.w - 1.4, n = Math.max(2, Math.round(w / 2.3)), c = '#2f3640';
  for (let i = 0; i <= n; i++) F.B(.1, 2.45, .12, c, -w / 2 + i * w / n, 1.62, .07);
  F.B(w + .2, .14, .16, c, 0, 2.86, .08); F.B(w + .2, .4, .16, '#57534e', 0, .2, .08);
}
/* ---------- 一樓店面（cityShop 呼叫；F＝店面的 c3At，本地 +z＝往街上） ---------- */
// 立體櫥窗：a～b＝這段櫥窗的左右；s＝店家設定（int＝店內景象、aw＝雨遮兩色、kind＝賣什麼）；fr＝框色
function city3dVitrine(F, a, b, s, fr, R) { c3Meter('vitrine', () => c3Vitrine(F, a, b, s, fr, R)); }
function c3Vitrine(F, a, b, s, fr, R) {
  const cx = (a + b) / 2, sw = b - a, D = .42, home = s.kind === 'home', kc = home || !s.aw ? '#cfc8bd' : s.aw[0];
  F.S(sw, 2.0, 0, s.int, cx, 1.64, .03); // 店內景象退到後面當背景（0.64～2.64 公尺）
  F.B(sw + .12, .6, D + .04, kc, cx, .3, D / 2 + .02); F.B(sw + .16, .05, D + .1, '#f5f0e6', cx, .625, D / 2 + .04); // 腳踢板（店家主色）與檯面
  F.B(sw + .1, .06, .04, c3Dark(kc), cx, .05, D + .05); // 腳踢板下緣的踢腳
  [a, b].forEach(px => F.B(.1, 2.06, D + .06, fr, px, 1.68, D / 2 + .01)); F.B(sw + .16, .16, D + .1, fr, cx, 2.73, D / 2 + .03); // 兩側框與上框
  if (sw > 2.2) F.B(.05, 2.0, .05, fr, cx, 1.67, D - .03); // 中間的直櫺
  F.B(Math.max(.3, sw - .4), .03, .05, '#fff3c4', cx, 2.63, D - .16, 0, 0, 0, 'glow'); // 櫥窗頂的燈條（晚上亮）
  F.V(sw - .02, 2.0, cx, 1.67, D - .01); // 透明玻璃
  C3.vcol.push(F.box(a - .08, -.2, b + .08, D + .1)); // 櫥窗凸出牆面 0.6 公尺：先記下碰撞盒，c3Bldg 在走得到的樓（o.solid）才登記，人不會把鏡頭塞進展示櫃
  c3Goods(F, s.kind, a + .12, b - .12, R);
}
// 門：立體門框、門楣、台階與腳踏墊（門板與玻璃照舊）
function city3dDoor(F, dx, fr, s) { c3Meter('door', () => c3Door(F, dx, fr, s)); }
function c3Door(F, dx, fr, s) {
  F.B(1.3, 2.75, .1, fr, dx, 1.375, .05); F.Q(1.1, 2.5, dx, 1.3, .11); F.B(.04, .45, .05, '#d4d4d8', dx + .38, 1.2, .14);
  [-1, 1].forEach(k => F.B(.14, 2.79, .3, fr, dx + k * .71, 1.395, .15)); F.B(1.56, .14, .32, fr, dx, 2.86, .16);
  F.B(1.24, .12, .5, '#cfc8bd', dx, .06, .27); F.B(.84, .014, .36, s.kind === 'home' ? '#7c5a3a' : c3Dark(s.aw ? s.aw[0] : fr), dx, .127, .29);
}
// 有厚度的招牌：外框（比板子大一圈）＋板子（正面貼圖、側面深色）；lamp＝上緣的燈（'goose' 鵝頸燈、'cage' 工業燈、'bar' LED 燈條、'lantern' 鐵提燈、false 不加）
function city3dSign(F, x, y, z0, sw, rect, fc, lamp = 'goose') { c3Meter('sign', () => c3Sign(F, x, y, z0, sw, rect, fc, lamp)); }
function c3Sign(F, x, y, z0, sw, rect, fc, lamp) {
  const sh = sw / 4, tp = y + sh / 2 + .07, lc = '#2f3640';
  F.B(sw + .14, sh + .14, .06, fc || '#111827', x, y, z0 + .03); F.S(sw, sh, .07, rect, x, y, z0 + .095, [4]);
  if (!lamp) return;
  if (lamp === 'bar') { F.B(sw * .86, .06, .1, '#e5e7eb', x, tp + .2, z0 + .42); F.B(sw * .84, .015, .06, '#f8fafc', x, tp + .165, z0 + .42, 0, 0, 0, 'glow'); [-1, 1].forEach(k => F.B(.04, .04, .4, '#9ca3af', x + k * sw * .36, tp + .2, z0 + .2)); return; }
  [-1, 1].forEach(k => {
    const lx = x + k * sw * .3;
    if (lamp === 'lantern') { F.B(.04, .04, .5, '#1f1a17', lx, tp + .42, z0 + .25); F.B(.2, .3, .2, '#1f1a17', lx, tp + .2, z0 + .5); F.B(.14, .22, .14, '#fbbf24', lx, tp + .2, z0 + .5, 0, 0, 0, 'glow'); F.B(.26, .05, .26, '#1f1a17', lx, tp + .37, z0 + .5); return; }
    F.B(.035, .24, .035, lc, lx, tp + .12, z0 + .03); F.B(.035, .035, .5, lc, lx, tp + .24, z0 + .27); // 立柱（站在外框上緣）與燈臂
    if (lamp === 'cage') { F.P(cylG(.06, .17, .14, 8), '#4b5563', M4(lx, tp + .16, z0 + .5)); F.P(sphG(.06, 6, 4), '#fff3c4', M4(lx, tp + .08, z0 + .5), 'glow'); }
    else { F.B(.18, .06, .13, lc, lx, tp + .21, z0 + .5, -.35); F.B(.13, .02, .08, '#fff3c4', lx, tp + .175, z0 + .49, -.35, 0, 0, 'glow'); }
  });
}
// 櫥窗裡的商品：每段櫥窗 2～5 樣（手機 1～2 樣），依店家種類各有三種擺法；放進店內清單（自發光，晚上像被櫥窗燈照亮）
function c3Goods(F, kind, a, b, R) {
  const y = .65, z = .2, K = 1.35, k = { tofu: 'noodle', beef: 'noodle', dessert: 'cafe', bfast: 'cafe', cafe: 'cafe' }[kind] || kind; // K：商品放大一點（櫥窗展示品，從人行道上看得清楚）
  const n = Math.max(LOW ? 1 : 2, Math.min(LOW ? 2 : 4, Math.round((b - a) / (LOW ? 1.2 : .75)))), PAL = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#facc15'];
  for (let i = 0; i < n; i++) {
    const x = a + (b - a) * (i + .5) / n, v = (i + Math.floor(R() * 3)) % 3, pc = PAL[Math.floor(R() * PAL.length)], r = (R() - .5) * .6;
    const Sk = M4(x, y, z, 0, 0, 0, K).multiply(M4(-x, -y, -z)), I = (geo, c, m, L) => L ? F.P(geo, c, Sk.clone().multiply(m), L) : F.I(geo, c, Sk.clone().multiply(m)); // 以商品底部中心放大
    const cy = (r0, h, c, xx, yy, zz = z, s = 8, rt = r0) => I(cylG(rt, r0, h, s), c, M4(xx, yy + h / 2, zz));
    const bx = (w, h, d, c, xx, yy, zz = z, rx = 0, ry = 0, rz = 0) => I(UBOX, c, M4(xx, yy + h / 2, zz, rx, ry, rz, w, h, d));
    if (k === 'bread') {
      if (v === 0) { bx(.46, .02, .3, '#a0703f', x, y); [-.1, .1].forEach((dx, j) => I(sphG(.12, 8, 5), j ? '#c98a3c' : '#b8742f', M4(x + dx, y + .07, z, 0, r + j, 0, 1.25, .55, .75))); }
      else if (v === 1) { cy(.06, .1, '#e5e7eb', x, y, z, 8, .04); cy(.16, .02, '#f5f5f4', x, y + .1); cy(.12, .13, pc === '#22c55e' ? '#7c2d12' : '#fbcfe8', x, y + .12, z, 12); cy(.125, .03, '#fdf2f8', x, y + .25, z, 12); I(sphG(.03, 6, 4), '#dc2626', M4(x, y + .3, z)); }
      else { cy(.11, .1, '#b07f4f', x, y, z, 10, .15); for (let j = 0; j < 3; j++) I(geoC('c3cro', () => new THREE.TorusGeometry(.06, .032, 5, 8, Math.PI * 1.25)), '#d08a3a', M4(x + (j - 1) * .07, y + .13 + (j % 2) * .03, z + (j % 2 ? .04 : -.03), -Math.PI / 2 + .3, 0, j * 1.7)); }
    } else if (k === 'book') {
      if (v === 0) for (let j = 0; j < 3; j++) bx(.27 - j * .02, .045, .19, PAL[(i * 3 + j) % 8], x, y + j * .045, z, 0, (R() - .5) * .5);
      else if (v === 1) { for (let j = 0; j < 4; j++) bx(.045, .24 + (j % 2) * .03, .17, PAL[(i + j * 3) % 8], x - .1 + j * .055, y, z - .02, 0, 0, j === 3 ? -.28 : 0); }
      else { bx(.3, .03, .24, '#a0703f', x, y + .02, z, -.55); [-1, 1].forEach(s => bx(.15, .015, .21, '#fffdf5', x + s * .075, y + .07, z + .02, -.55, 0, -s * .12)); }
    } else if (k === 'flower') {
      if (v === 2) { cy(.07, .13, '#c2410c', x, y, z, 8, .09); I(blobG(.13, i + 3), '#4c9a45', M4(x, y + .2, z)); [0, 2.1, 4.2].forEach(a2 => I(blobG(.05, i), pc, M4(x + Math.cos(a2) * .08, y + .27, z + Math.sin(a2) * .06))); }
      else { cy(.08, .2, v ? '#e7e5e4' : '#94a3b8', x, y, z, 8, .1); I(blobG(.1, i + 5), '#3f8a3a', M4(x, y + .24, z)); for (let j = 0; j < 4; j++) I(blobG(.055, i + j), j % 2 ? pc : ['#fde68a', '#fbcfe8', '#ffffff', '#fb7185'][(i + j) % 4], M4(x + Math.cos(j * 1.6) * .07, y + .3 + (j % 2) * .04, z + Math.sin(j * 1.6) * .05)); }
    } else if (k === 'tea') {
      for (let j = 0; j < (v === 2 ? 2 : 1); j++) { const xx = x + (v === 2 ? (j - .5) * .14 : 0), tc = ['#d6b48a', '#fbbf24', '#86efac', '#f9a8d4'][(i + j + v) % 4];
        cy(.045, .05, '#3b2a20', xx, y, z, 8, .05); cy(.05, .15, tc, xx, y + .05, z, 8, .057); I(sphG(.058, 8, 4), '#ffffff', M4(xx, y + .2, z, 0, 0, 0, 1, .35, 1)); I(cylG(.008, .008, .14, 4), PAL[(i + j) % 8], M4(xx + .015, y + .27, z, 0, 0, .2)); }
      if (v === 1) { bx(.22, .3, .02, '#a0703f', x + .17, y, z - .08, -.12); bx(.18, .25, .022, '#1f3a2c', x + .17, y + .025, z - .078, -.12); bx(.12, .012, .024, '#f8fafc', x + .17, y + .2, z - .085, -.12); bx(.09, .012, .024, '#fde68a', x + .16, y + .15, z - .09, -.12); } // 小黑板菜單
    } else if (k === 'pharm') {
      if (v === 0) for (let j = 0; j < 3; j++) { cy(.035, .13, ['#ffffff', '#fef3c7', '#dbeafe'][j], x + (j - 1) * .085, y); cy(.024, .03, '#16a34a', x + (j - 1) * .085, y + .13); }
      else if (v === 1) { bx(.24, .17, .12, '#ffffff', x, y, z, 0, r * .3); bx(.1, .03, .01, '#16a34a', x, y + .07, z + .062, 0, r * .3); bx(.03, .1, .01, '#16a34a', x, y + .035, z + .062, 0, r * .3); }
      else { cy(.08, .08, '#e5e7eb', x, y, z, 10, .06); I(cylG(.015, .02, .17, 5), '#a8a29e', M4(x + .03, y + .14, z, 0, 0, -.45)); bx(.12, .09, .08, '#bbf7d0', x + .16, y, z); }
    } else if (k === 'noodle') {
      if (v === 2) { cy(.13, .09, '#d6b48a', x, y, z, 10); cy(.13, .025, '#c2a272', x, y + .09, z, 10); I(sphG(.11, 8, 4), '#d6b48a', M4(x, y + .115, z, 0, 0, 0, 1, .3, 1)); }
      else { cy(.13, .09, '#f8fafc', x, y, z, 10, .08); cy(.135, .016, '#dc2626', x, y + .075, z, 10); cy(.118, .01, v ? '#f3e1b0' : '#c2410c', x, y + .086, z, 10);
        [-.02, .02].forEach(dz => bx(.3, .012, .012, '#a16207', x + .02, y + .1, z + dz, 0, .25)); if (!v) I(sphG(.035, 6, 4), '#fde68a', M4(x - .05, y + .1, z)); }
    } else if (k === 'cafe') {
      if (v === 0) { cy(.08, .012, '#ffffff', x, y, z, 10); cy(.045, .08, '#ffffff', x, y + .012, z, 8, .05); cy(.044, .005, '#5b3a29', x, y + .09, z, 8); bx(.04, .045, .015, '#ffffff', x + .06, y + .035, z); }
      else if (v === 1) [-.07, .07].forEach((dx, j) => { cy(.035, .06, ['#f9a8d4', '#fde68a'][j], x + dx, y, z, 8, .045); I(sphG(.05, 8, 5), '#fff1f2', M4(x + dx, y + .08, z, 0, 0, 0, 1, .75, 1)); I(sphG(.016, 5, 3), '#dc2626', M4(x + dx, y + .12, z)); });
      else { cy(.06, .1, '#e5e7eb', x, y, z, 8, .04); cy(.16, .02, '#f5f5f4', x, y + .1); cy(.12, .12, '#7c2d12', x, y + .12, z, 12); cy(.125, .025, '#fef3c7', x, y + .24, z, 12); }
    } else if (k === 'conv') {
      if (v === 0) for (let j = 0; j < 3; j++) { cy(.03, .17, PAL[(i + j * 2) % 8], x + (j - 1) * .075, y, z, 6); cy(.018, .03, '#f8fafc', x + (j - 1) * .075, y + .17, z, 6); }
      else if (v === 1) for (let j = 0; j < 2; j++) bx(.12, .17, .05, PAL[(i * 2 + j + 3) % 8], x + (j - .5) * .14, y, z, -.12, (j - .5) * .3);
      else [-.07, .07].forEach(dx => { I(cylG(.075, .075, .05, 3), '#ffffff', M4(x + dx, y + .065, z, Math.PI / 2, 0, 0)); bx(.06, .045, .052, '#14532d', x + dx, y, z); });
    } else if (k === 'salon') {
      if (v === 0) { cy(.03, .14, '#e5e7eb', x, y, z, 6, .045); I(sphG(.075, 8, 6), '#f5d0b5', M4(x, y + .21, z, 0, 0, 0, 1, 1.2, 1)); I(blobG(.085, i + 9), pc, M4(x, y + .26, z - .015, 0, 0, 0, 1.05, .9, 1.05)); }
      else if (v === 1) for (let j = 0; j < 3; j++) { cy(.03, .16 - j * .02, ['#f0abfc', '#c4b5fd', '#99f6e4'][j], x + (j - 1) * .075, y, z, 6); cy(.015, .03, '#334155', x + (j - 1) * .075, y + .16 - j * .02, z, 5); }
      else { I(cylG(.12, .12, .02, 12), '#d4af37', M4(x, y + .17, z - .02, Math.PI / 2 - .15, 0, 0)); I(cylG(.1, .1, .022, 12), '#e0f2fe', M4(x, y + .17, z - .015, Math.PI / 2 - .15, 0, 0)); bx(.06, .05, .08, '#d4af37', x, y, z - .03); }
    } else if (k === 'wash') {
      if (v === 2) { cy(.11, .12, '#e7e5e4', x, y, z, 10, .13); I(blobG(.1, i + 13), '#ffffff', M4(x, y + .14, z, 0, 0, 0, 1.1, .6, 1.1)); }
      else if (v === 1) { bx(.1, .19, .07, '#38bdf8', x, y); bx(.04, .04, .04, '#ffffff', x + .02, y + .19); bx(.1, .06, .072, '#ffffff', x, y + .07); }
      else for (let j = 0; j < 3; j++) bx(.24, .045, .18, ['#bae6fd', '#fbcfe8', '#fef3c7', '#bbf7d0'][(i + j) % 4], x, y + j * .046, z, 0, (R() - .5) * .2);
    } else { // 住家：盆栽、檯燈（晚上燈罩亮）、相框
      if (v === 0) { cy(.07, .13, '#b45309', x, y, z, 8, .09); I(blobG(.15, i + 17), '#4c9a45', M4(x, y + .24, z)); }
      else if (v === 1) { cy(.06, .02, '#57534e', x, y); cy(.012, .2, '#57534e', x, y + .02, z, 5); I(cylG(.11, .07, .13, 8), '#fde68a', M4(x, y + .26, z), 'glow'); }
      else { bx(.22, .28, .03, '#a0703f', x, y, z - .04, -.15); bx(.17, .21, .01, ['#bae6fd', '#fde68a', '#fbcfe8'][i % 3], x, y + .035, z - .02, -.15); }
    }
  }
}
/* ---------- 四間大店的個性（buildCity 的 shop() 在 shopFront 之後呼叫；座標＝城市本地，店面在 z＝−14） ---------- */
function city3dShop(id, x, w, open) { c3Meter('shop', () => c3Shop(id, x, w, open)); }
function c3Shop(id, x, w, open) {
  const A = cAt(), B = A.B, P = A.P, F = -14, L = x - w / 2, Rr = x + w / 2, col = (px, pz, r) => addCol({ x: CITY.x + px, z: CITY.z + pz, r });
  if (id === 'mach') {
    // 黃色吊車樑：從牆頂伸出來，吊鉤在招牌上緣之上（不擋字）
    // 樑頂（7.465）在牆頂橫管（7.66 起）下面：橫管從樑的上方經過，不會穿進樑裡；吊鉤在招牌左緣（x＝L＋1.93）之外，降低也不擋字
    const hx = L + 1.05, hy = 7.3; B(.18, .26, 1.7, '#eab308', hx, hy, F + .85); [-1, 1].forEach(k => B(.34, .05, 1.7, '#ca8a04', hx, hy + k * .14, F + .85)); B(.05, .5, .05, '#ca8a04', hx, hy - .35, F + .2, -.7);
    B(.3, .2, .3, '#374151', hx, hy - .23, F + 1.35); B(.04, .4, .04, '#6b7280', hx, hy - .52, F + 1.35); B(.16, .12, .1, '#4b5563', hx, hy - .74, F + 1.35);
    P(geoC('c3hook', () => new THREE.TorusGeometry(.09, .026, 5, 10, Math.PI * 1.3)), '#1f2937', M4(hx, hy - .88, F + 1.35, 0, 0, Math.PI * .9));
    // 外露管線：牆頂一條橫管、右邊一條直管下到一樓上方的接線盒，法蘭與紅色閥門
    const py = 7.74, pz = F + .17; P(cylG(.08, .08, w - .7, 8), '#9ca3af', M4(x - .05, py, pz, 0, 0, Math.PI / 2));
    for (let xx = L + .8; xx < Rr - .5; xx += 2.6) P(cylG(.12, .12, .07, 8), '#6b7280', M4(xx, py, pz, 0, 0, Math.PI / 2));
    P(cylG(.08, .08, py - 4.45, 8), '#9ca3af', M4(Rr - .18, (py + 4.45) / 2, pz)); P(sphG(.1, 8, 5), '#9ca3af', M4(Rr - .18, py, pz)); B(.34, .34, .24, '#4b5563', Rr - .18, 4.4, F + .14);
    P(geoC('c3valve', () => new THREE.TorusGeometry(.13, .025, 5, 12)), '#dc2626', M4(Rr - .18, 5.5, pz + .22)); B(.05, .05, .22, '#374151', Rr - .18, 5.5, pz + .11);
    // 側牆（朝醫院那條巷子）的抽風扇
    { const T = cAt(L - .02, -17.2, -Math.PI / 2); T.B(1, 1, .14, '#374151', 0, 6.3, .07); T.P(cylG(.4, .4, .05, 12), '#1f2937', M4(0, 6.3, .13, Math.PI / 2, 0, 0)); for (let i = 0; i < 3; i++) T.B(.1, .66, .02, '#9ca3af', 0, 6.3, .17, 0, 0, i * 2.094); T.P(sphG(.07, 6, 4), '#6b7280', M4(0, 6.3, .19)); for (let i = 0; i < 4; i++) T.B(.9, .025, .03, '#4b5563', 0, 5.95 + i * .23, .2); }
    // 油桶兩個（巷口、不擋居民路線）與一疊輪胎（巷子裡）
    [[L - .5, -13.45, '#1d4ed8', '#93c5fd'], [L - 1.2, -13.25, '#b91c1c', '#fecaca']].forEach(([dx, dz, c, cl]) => { P(cylG(.29, .29, .88, 12), c, M4(dx, .44, dz)); [.16, .72].forEach(h => P(cylG(.3, .3, .05, 12), c3Dark(c), M4(dx, h, dz))); P(cylG(.26, .26, .02, 12), cl, M4(dx, .885, dz)); P(cylG(.04, .04, .03, 6), '#374151', M4(dx + .14, .9, dz)); });
    col(L - .85, -13.35, .7);
    for (let i = 0; i < 3; i++) P(geoC('c3tire', () => new THREE.TorusGeometry(.28, .11, 6, 12)), '#1f2937', M4(L - .75 + (i % 2) * .05, .11 + i * .22, -14.9, Math.PI / 2, 0, 0)); col(L - .75, -14.9, .42);
  } else if (id === 'mall') {
    // 二樓帷幕的立體窗櫺（上下框＋直櫺）
    const gy = 7.25; B(w - .7, .1, .16, '#ffffff', x, gy + .6, F + .08); B(w - .7, .1, .16, '#ffffff', x, gy - .6, F + .08);
    for (let i = 0; i <= 8; i++) B(.07, 1.1, .12, '#e5e7eb', x - (w - 1) / 2 + i * (w - 1) / 8, gy, F + .06);
    // 兩面掛旗（品牌綠＋白條），在招牌左右兩側之外、旗子下緣比招牌上緣高
    [-1, 1].forEach(s => { const fx = x + s * (w / 2 - .25); B(.05, .05, 1.5, '#d1d5db', fx, 7.95, F + .75); P(sphG(.05, 6, 4), '#facc15', M4(fx, 7.95, F + 1.52));
      B(.04, 1.25, .62, '#10b981', fx, 7.3, F + 1.0); B(.045, .14, .62, '#ffffff', fx, 7.45, F + 1.0); B(.045, .06, .62, '#facc15', fx, 6.72, F + 1.0); });
  } else if (id === 'gear') {
    // 舞台桁架（招牌上方）＋四盞搖頭燈（燈頭在招牌上緣之上，燈面朝下照招牌）
    const ty = 7.32, tz = F + .62, tw = w - 1.2; [-.15, .15].forEach(dy => [-.12, .12].forEach(dz => B(tw, .05, .05, '#d4d4d8', x, ty + dy, tz + dz)));
    for (let i = 0; i < 12; i++) B(.03, .36, .03, '#a1a1aa', x - tw / 2 + (i + .5) * tw / 12, ty, tz + .12, 0, 0, i % 2 ? .7 : -.7);
    [-1, 1].forEach(s => B(.06, .06, .62, '#71717a', x + s * (tw / 2 - .2), ty, F + .31));
    for (let i = 0; i < 4; i++) { const sx = x - tw * .375 + i * tw / 4, c = i % 2 ? '#22d3ee' : '#f472b6'; B(.2, .06, .14, '#18181b', sx, ty - .2, tz); [-1, 1].forEach(k => B(.03, .18, .03, '#18181b', sx + k * .1, ty - .3, tz));
      P(cylG(.1, .08, .22, 8), '#27272a', M4(sx, ty - .36, tz, -.95, 0, 0)); P(cylG(.075, .075, .02, 8), c, M4(sx, ty - .43, tz - .1, -.95, 0, 0), 'glow'); }
    // 樓頂碟形天線、ON AIR 紅燈（招牌右邊之外）
    B(.12, .8, .12, '#9ca3af', Rr - 1.6, 8.85, -17); P(sphG(.75, 12, 6), '#e5e7eb', M4(Rr - 1.6, 9.45, -16.85, -.75, .4, 0, 1, .3, 1)); B(.04, .04, .7, '#9ca3af', Rr - 1.6, 9.6, -16.55, -.75 + Math.PI / 2 * 0); P(sphG(.07, 6, 4), '#374151', M4(Rr - 1.6, 9.8, -16.3));
    B(.95, .4, .14, '#18181b', Rr - 1.05, 5.1, F + .14); B(.82, .28, .03, '#ef4444', Rr - 1.05, 5.1, F + .22, 0, 0, 0, 'glow');
    // 攝影機腳架（店外左邊、居民路線之外）
    { const cx = L - .75, cz = -13.35; [0, 2.09, 4.19].forEach(a2 => B(.035, 1.3, .035, '#27272a', cx + Math.sin(a2) * .2, .62, cz + Math.cos(a2) * .2, -Math.cos(a2) * .2, 0, Math.sin(a2) * .2)); B(.12, .1, .12, '#27272a', cx, 1.28, cz);
      B(.24, .2, .38, '#111827', cx, 1.43, cz); P(cylG(.07, .08, .2, 8), '#1f2937', M4(cx, 1.45, cz + .28, Math.PI / 2, 0, 0)); P(cylG(.06, .06, .01, 8), '#60a5fa', M4(cx, 1.45, cz + .385, Math.PI / 2, 0, 0)); B(.04, .04, .02, '#ef4444', cx + .08, 1.55, cz + .19, 0, 0, 0, 'glow'); B(.16, .12, .02, '#0f172a', cx - .16, 1.46, cz - .05, 0, -.5, 0); col(cx, cz, .35); }
  } else if (id === 'arms') {
    // 木瓦屋簷（一樓上方；金燈在屋簷下面）
    B(w + .4, .08, .95, '#7c2d12', x, 4.32, F + .45, .38); B(w + .44, .2, .05, '#4a2f1d', x, 4.08, F + .9); for (let i = 0; i < 9; i++) B(.08, .08, .9, '#4a2f1d', x - w / 2 + .3 + i * (w - .6) / 8, 4.22, F + .42, .38); // 屋簷板、前緣封簷板、椽子
    // 三排木瓦疊在斜面上（s＝沿斜面離屋簷中線多遠、e＝離屋簷板面多高）：上排壓住下排的頭，越上面的排墊得越高，每排下緣露出一道階
    for (let i = 0; i < 3; i++) { const s = -.33 + i * .3, e = .084 - i * .012; B(w + .42, .04, .36, i % 2 ? '#9a3412' : '#7c2d12', x, 4.32 - .371 * s + e * .929, F + .45 + .929 * s + e * .371, .38); }
    [-1, 0, 1].forEach(k => B(.12, .45, .12, '#4a2f1d', x + k * (w / 2 - .4), 4.0, F + .14, .7));
    // 鐵架吊掛的盾牌招牌（垂直牆面、兩面都看得到；比招牌上緣高）：掛在西端、靠器材行那條巷子。東端緊鄰珍奶店的直立招牌（4.8～8.4 m），掛在那邊會擋住「珍」字；
    // 西端沒有直立招牌，盾牌又在武器店招牌左緣（x＝L＋1.43）之外、上緣（6.67 m）之上，從街上哪個方向看都不擋字
    const bx = L + .55, by = 7.95; B(.05, .05, 1.35, '#1f1a17', bx, by, F + .68); B(.04, .04, .95, '#1f1a17', bx, by - .33, F + .4, .75); P(geoC('c3scroll', () => new THREE.TorusGeometry(.12, .018, 4, 10)), '#1f1a17', M4(bx, by - .14, F + 1.25, 0, Math.PI / 2, 0));
    [.85, 1.15].forEach(cz => B(.02, .32, .02, '#52525b', bx, by - .18, F + cz)); const sy = by - .7;
    P(cylG(.42, .42, .08, 16), '#991b1b', M4(bx, sy, F + 1.0, 0, 0, Math.PI / 2)); P(geoC('c3rim', () => new THREE.TorusGeometry(.42, .04, 5, 18)), '#d4af37', M4(bx, sy, F + 1.0, 0, Math.PI / 2, 0));
    [-1, 1].forEach(s => [-.7, .7].forEach(a2 => { B(.02, .62, .05, '#e5e7eb', bx + s * .05, sy, F + 1.0, a2, 0, 0); B(.03, .05, .2, '#d4af37', bx + s * .055, sy - Math.cos(a2) * .22, F + 1.0 - Math.sin(a2) * .22, a2, 0, 0); }));
    // 木桶兩個、稻草練習假人（店外左邊與巷口）
    [[L - .5, -13.4], [L - 1.2, -13.15]].forEach(([dx, dz], i) => { P(cylG(.33, .28, .42, 10), '#8b5a2b', M4(dx, .21, dz), 'wood'); P(cylG(.28, .33, .42, 10), '#8b5a2b', M4(dx, .63, dz), 'wood'); [.12, .42, .72].forEach(h => P(cylG(.34, .34, .04, 10), '#3f3f46', M4(dx, h, dz))); P(cylG(.27, .27, .02, 10), '#a0703f', M4(dx, .85, dz), 'wood'); if (i) [-.06, .06].forEach(k => B(.05, .7, .03, '#a8a29e', dx + k, 1.15, dz, 0, 0, k * 2)); });
    col(L - .85, -13.3, .72);
    { const dx = L - 1.0, dz = -14.65; P(cylG(.05, .06, 1.5, 6), '#6b4a33', M4(dx, .75, dz), 'wood'); [0, Math.PI / 2].forEach(a2 => B(.7, .07, .1, '#6b4a33', dx, .04, dz, 0, a2, 0, 'wood'));
      P(cylG(.2, .23, .72, 8), '#d9b56a', M4(dx, 1.1, dz)); P(sphG(.17, 8, 6), '#d9b56a', M4(dx, 1.66, dz)); B(.95, .11, .11, '#d9b56a', dx, 1.28, dz); [.86, 1.34].forEach(h => P(cylG(.215, .215, .04, 8), '#7c5a3a', M4(dx, h, dz)));
      B(.08, .08, .06, '#991b1b', dx, 1.1, dz + .22); col(dx, dz, .4); }
  }
}
// buildCity 最後：櫥窗玻璃合併成一個半透明網格（整座城一次繪製；不寫深度，不擋後面的商品與店內景象）
function city3dMerge(g) {
  if (!C3.vit.length) return;
  W.cityVitM = W.cityVitM || new THREE.MeshStandardMaterial({ color: '#e0f2fe', transparent: true, opacity: .16, roughness: .06, metalness: .1, depthWrite: false, emissive: '#fff7e0', emissiveIntensity: .03 });
  const m = mesh(mergeUV(C3.vit), W.cityVitM, 0, 0, 0, g); m.renderOrder = 1; W.cityVit = m; C3.vit = [];
}

'use strict';
/* ============================================================
   第 5 堂空島：A3 移動（sky-move.js）：上升氣流、雲朵傘、掉下去被雲接住、撐傘穿過雲海回地面、邊界風、雲港的雲朵傘櫃台。
   設計出處：docs/lesson5-impl-plan.md 2.9（物理掛勾）、4.2 A3 驗收；草稿 move.md 4.0～4.8（數字都從那裡來，下面每個常數註明段號）。

   怎麼接到遊戲裡（不改 game.js）：
   - 物理全走核心的掛勾 isleModule('move', { move, moved })：playerStep 開頭 isleMoveBegin 把 ISLE.mv 重設成預設值後呼叫 move(mv, dt)，
     這裡只填 mv 的欄位（重力倍率 gk、額外垂直加速度 ay、下墜上限 vmin、水平速度 spd、空中加速度 airAcc、不准跳 noJump、按住不連跳 noHold）；
     playerStep 結尾 isleMoveEnd 呼叫 moved(info, dt)：在這裡判斷要不要被雲接住、要不要穿雲海回地面、把邊界風推的位移加上去。
   - 上升氣流（ISLE_MAP.drafts）：走進觸發半徑（觸控 +0.8 m）就被往上托（淨加速度 30 m/s² 逼近上升速度 u），頂端 1.5 m 減速、上下浮 ±0.3 m；
     在氣流裡按跳：不看土狼時間，起跳後重力只有 0.3 倍 → 頂端起跳約 +3.9 m（move.md 4.1）。按住不連跳。U6 通天風柱在 isleStOpen() < 3 時睡著（細白絲、不托人）。
   - 雲朵傘（S.own.umb）：空中按住空白鍵（手機按住跳躍鍵 IN.jumpHold）打開、放開收起；開著時水平 6 m/s、下沉 1.5 m/s（滑翔比 4.0，低頭到底 7／4），
     空中加速度 10 m/s²、可以轉向；開著不能跳（不會連跳）。從起跳一路按著：上升 < 2 m/s 而且腳下 ≥ 4 m 才自動開（島上的坡、橋上連跳不會誤開）；
     空中重新按下：腳下 ≥ 1.5 m 就開。
     外觀（回饋「降落傘樣式很假」重做）：蓬鬆的雲朵圓頂（好幾層雲團、傘緣起伏）＋一根根傘骨、撐骨、縫線、布的垂邊、木頭 J 形握把；第一人稱是右手舉到畫面右上角握著傘柄、
     傘在頭頂偏後（只跟水平朝向，抬頭看得到傘裡），開傘約 0.3 秒從收著彈開、收傘合起；下降時隨風擺、轉彎往轉的方向傾、快的時候傘面被壓扁、垂邊飄；
     地上有傘＋人的影子（照太陽方向投）和淡淡的落點圈；雲海附近傘緣拖出雲絲；多人時朋友頭上也有傘（isle 訊息 umb { u }）。
   - 掉下去：傘收著、不在氣流裡，腳比最後站穩的面低 8 m 而且正下方沒有島面、或腳低於 y 102（雲海頂面 100 再高 2 m，人不會先陷進雲海）→ 一朵大雲在腳下接住（減速、彈兩下），
     載著人沿平滑的路線飄回最後站穩的地方（接住到站穩約 4～4.5 秒，可以轉頭、不能走），什麼都不扣。路太遠（> 40 m）或減少動態：改用核心的雲殼 isleFlash 一下就到。
   - 撐著傘掉進雲海＝選擇回地面：ISLE.air = true（核心照樣給物理掛勾、不觸發「掉到雲海以下」的保險），每格 isleCover('umb') 讓雲殼隨眼睛高度變白，
     isleWant('ground', 'umb') 在全白 2 格時換回地面模式；雲海以下水平 5 m/s、下沉 4 m/s，放開也不收傘，落地才收；
     山谷風（ISLE_MAP.wall.valley，切比雪夫 50～70 m）把人推回中央平地，空島模式的回推風（wall.sea，84～98 m）讓人飛不出世界。
   - 雲朵傘櫃台（雲港 P4，map.md 2.9.1）：白色雲朵櫃台＋小雲店員＋傘架，isleInter 對著按 E → talk.js 的對話泡泡；
     付錢、先借一律要按數字或點卡（E 永遠不花錢，talk.js:9）；錢不夠店員先借（S.sky.shop.owe），之後再來還。
   - 跨模組 API：api.inDraft()（風柱代號或 null）、api.umbOpen()、api.catchNow(why)。存檔鍵 mv（教學位元、滑回地面次數）、shop（傘錢欠多少）。

   圖層（2.7）：U1～U5 光柱＋地上的圈合成 1 個網格（第 4 層）；U6 自己 1 個（0＋4 層，地面也看得到）；光點 1 個 Points（第 4 層，著色器裡算位置，CPU 不更新）；
   傘、影子 0＋4 層（回地面的途中也要看得到）；朋友頭上的傘 0＋4 層；接人的雲第 4 層；櫃台第 4 層（1 次繪製）＋招牌 1 張。
   效能（2.18，A3 配額 5 次）：光柱 1＋U6 1＋光點 1＋傘 1＋影子 1＝5（接人的雲只在被接住時出現，那時沒有傘和影子）；撐傘時右下角的手藏起來（−1）。
   傘（含手、雲絲）約 5,200 個三角形、LOW 約 2,900；影子 400；朋友的傘每位 +1 次。光點一般 120、LOW 50 顆，QL.lvl ≥ 1 減半。
   著色器 key：isleUp（光柱）、isleUpP（光點）、isleUmb（傘：標準材質＋頂點變形）、isleUmbSh（影子）；其他用低多邊形標準材質（和地面共用 program）。全部 islePrewarm 暖機。不加光源。
   ============================================================ */
(() => {
  /* ---------- 常數（move.md 4.0；單位：公尺、秒） ---------- */
  const UP = { acc: 30, top: 1.5, bob: .3, bobT: 2.4, floatG: .3, floatVy: -3, floatH: 6, below: 2, touchR: .8, jumpG: .3, vis: .5 }; // 上升氣流（4.1）：逼近 u 的淨加速度、頂端減速帶、上下浮幅度與週期、輕飄區（重力倍率、下墜上限、範圍）、底下多 2 m 也算、觸控多 0.8 m、起跳後重力倍率、看得到的光柱比觸發半徑小 0.5 m
  const U6S = { st: 3, r: 2 };                       // 通天風柱：主線第 3 步前睡著（細白絲半徑 2 m、不托人；map.md 2.7）
  const UMB = { vh: 6, sink: 1.5, diveVh: 1, diveSink: 2.5, back: 3, acc: 10, brake: 24, gUp: .4, openVy: 2, openAutoH: 4, openMinH: 1.5, guiSink: .5 }; // 雲朵傘（4.3）：標準、低頭到底加多少、往後、空中加速度、太快時減速、往上時重力倍率、自動打開的條件、介面開著的下沉
  const VAL = { vh: 5, sink: 4, diveVh: 1, diveSink: 2, seaSink: 6, outSink: 3, outAt: 66, side: 3 }; // 雲海以下（4.8）：水平、下沉、低頭加多少、雲海裡至少下沉、外圈（切比雪夫 66 m 外）最快下沉、山谷風側向
  const DIVE = [-.35, -.9];                          // 低頭程度 k＝smooth(−0.35, −0.9, pitch)：俯 20° 開始、俯 52° 滿（4.0）
  const FALL = { seaY: 102, below: 8, decel: 40, stopT: .4, bounceT: .45, bounce: [.6, .25], vMax: 12, aMax: 11, tMin: 1.8, far: 40, endT: .35, nudge: 1.5 }; // 被雲接住（4.7）：比參考面低 8 m、減速 40 m/s²、彈兩下、飄的時間由峰值速度／加速度決定（草稿 10／6.5 太慢：從島邊走出去要 6 秒多，改成約 4 秒）、超過 40 m 改用雲殼、收尾、落點往島心挪 1.5 m
  const SEA = { y: ISLE_MAP.sea.y, band: 6, inA: 101, inW: 1.5, outT: .4 }; // 雲海頂面 y 100、厚 6 m；穿雲時眼睛從 101 m 往下 1.5 m 變全白；換場後 0.4 s 散開
  const SAFE_G = ISLE_MAP.station.safeG;            // 撐傘回地面途中的存檔位置＝熱氣球站南側（裁定 A18）
  const SHOP = { x: 20.7, z: 42.0, len: 2.4, stand: [20.9, 40.6], face: 270, cost: 300 }; // 雲朵傘櫃台（map.md P4：櫃台 x 20.7、沿 z 40.8～43.2；傘架在北端；客人從西邊來）；傘價 ¥300（裁定 A5）
  const SHADOW = { r: 1.2, step: 2, n: 30, every: 3, op: .35, opFar: .15 }; // 落點影子（4.3）：半徑、每步水平 2 m、最多 30 步、每 3 格算一次、不透明度近／遠
  const PTS = { per: 16, perLow: 6, u6: 40, u6Low: 20, size: .32 }; // 光點：U1～U5 每根、U6 的顆數（一般／LOW，4.1 與 2.18）、大小（m）
  const TUT = { draft: 1, umb: 2, caught: 4, home: 8, shop: 16 }; // 教學位元（S.sky.mv.tut）：第一次進氣流、第一次撐傘、第一次被接住、第一次滑回地面、第一次到櫃台

  /* ---------- 狀態 ---------- */
  const ST = { umb: false, umb0: false, uo: 0, uv: 0, sx: 0, sz: 0, svx: 0, svz: 0, sq: 0, fl: 0, wk: 0, wy: 0, aF: 0, pvF: null, pyaw: 0, rm: false, netT: 0, netN: 0, ph: 0, vh: 1, hd: 1, hold0: false, pressAir: false, noRe: false, draft: null, upJump: false, upUsed: false, refY: null, c: null, dn: null, fov: 0 };
  const M = { col: null, u6: null, pts: null, umb: null, shadow: null, cloud: null, shop: null, mats: [], ptsN: 0 };
  const TMP = new THREE.Vector3(), TM = new THREE.Matrix4(), TE = new THREE.Euler(); // 每格共用（不在每格 new）
  const D = []; // 氣流資料（加上代號）
  for (const [id, d] of Object.entries(ISLE_MAP.drafts)) D.push(Object.assign({ id }, d));

  /* ---------- 小工具 ---------- */
  // 世界開到第幾步（sky.js：ISLE_LIVE 還沒開時壓在 ISLE_OPEN_MAX，v0 老玩家換成 st 3、6 也不會叫醒 U5、U6）
  const st = () => isleStOpen();
  const holdNow = () => KEYS.has('Space') || !!IN.jumpHold;
  const draftOn = d => d.id === 'U6' ? st() >= U6S.st : d.open <= Math.max(1, st()); // 雲港與牧場的氣流一上島就有；其他照開放步數
  function draftAt(x, z, y) {
    const tr = TOUCH ? UP.touchR : 0;
    for (const d of D) {
      if (!draftOn(d) || y < d.y0 - UP.below || y > d.y1 + UP.floatH) continue;
      if (Math.hypot(x - d.c[0], z - d.c[1]) < d.r + tr) return d;
    }
    return null;
  }
  // 腳下到可走面的距離（沒有島面：空島模式當無限高；地面模式算到地形）
  function clearance() { const g = isleG(P.x, P.z, P.y + .05); if (g != null) return P.y - g; return ISLE.on ? Infinity : P.y - G(P.x, P.z, P.y + .05); }
  const think = t => { try { if (typeof SELF !== 'undefined') bark(SELF, t); } catch (e) { } };
  const tut = b => { const m = S.sky && S.sky.mv; if (!m || (m.tut & b)) return false; m.tut |= b; return true; };
  const snd = (k, ...a) => { try { if (sfx[k]) sfx[k](...a); } catch (e) { } };
  const cheb = (x, z) => Math.max(Math.abs(x), Math.abs(z));
  const sm5 = t => t * t * t * (t * (t * 6 - 15) + 10); // smootherstep
  const bowDraw = () => { const b = ISLE.mod.bow; return !!(b && b.api && b.api.drawK && b.api.drawK() > 0); };

  /* ---------- 物理：每格開頭（2.9） ---------- */
  function move(mv, dt) {
    if (!P || dt <= 0) return;
    // 被雲接住中：不能走、不能跳，位置在 moved() 裡由雲決定（可以轉頭）
    if (ST.c) { P.vx = P.vz = 0; mv.spd = 0; mv.airAcc = 60; mv.gk = 0; mv.ay = 0; mv.vmin = mv.vmax = 0; mv.noJump = mv.noHold = true; return; }
    const hold = holdNow(), gui = !!GUI.kind;
    if (ST.noRe) { if (!hold) ST.noRe = false; else mv.noHold = true; } // 撐傘落地、被雲放下：放開再按才跳
    if (hold && !ST.hold0 && !P.ground) ST.pressAir = true; if (!hold) ST.pressAir = false;
    ST.hold0 = hold;
    const d = ISLE.on ? draftAt(P.x, P.z, P.y) : null;
    if (d !== ST.draft) { if (d && tut(TUT.draft)) think('風把我往上托！在裡面跳，可以跳得特別高。'); if (!d) ST.upJump = ST.upUsed = false; if (d) snd('gust'); ST.draft = d; }
    // ---- 上升氣流（4.1） ----
    if (d && !ST.dn) {
      if (ST.umb) umbSet(false);
      mv.noHold = true; mv.vmin = -20;
      const T = d.y1, y = P.y, u = d.u;
      // 每進一次氣流只准一次氣流跳（不然在頂點再按一次就能疊上去，最高到頂端 +7 m）：落回頂端帶（y ≤ y1 + 0.3）、站到地上或離開氣流才能再跳
      if (!ST.upJump && (P.ground || y <= T + .3)) ST.upUsed = false; // 跳到一半（還在往上）不清：起跳那幾格人還在頂端帶裡
      const can = !ST.upJump && !ST.upUsed;
      const willJump = can && P.jb - dt > 0 && !mv.noJump; // 這一格 playerStep 會起跳（不看土狼時間）
      if (can) P.coy = Math.max(P.coy, .2); else P.coy = 0;
      if (willJump) ST.upJump = ST.upUsed = true;
      if (ST.upJump) { mv.gk = UP.jumpG; return; }
      if (y > T + .3) { mv.gk = UP.floatG; mv.vmin = UP.floatVy; return; } // 輕飄區：慢慢落回頂端帶
      const w = 2 * Math.PI / UP.bobT, bob = UP.bob * w * Math.cos(W.t * w);
      const want = y < T - UP.top ? u : u * (T - y) / UP.top + bob;
      const nv = P.vy + clamp(want - P.vy, -UP.acc * dt, UP.acc * dt);
      mv.gk = 0; mv.ay = (nv - P.vy) / dt; return;
    }
    // ---- 雲朵傘：打開與收起（4.3） ----
    const below = !ISLE.on && ISLE.air; // 雲海以下（回地面的途中）
    if (!ST.umb) {
      if (S.own.umb && hold && !gui && !P.ground && !d && !bowDraw()) {
        const c = clearance();
        if (ST.pressAir ? c >= UMB.openMinH : (P.vy < UMB.openVy && c >= UMB.openAutoH)) umbSet(true);
      }
    } else if (P.ground) { umbSet(false); ST.noRe = true; }
    else if (!hold && !gui && !below && !ST.dn) umbSet(false);
    // ---- 傘開著的速度 ----
    if (ST.umb) {
      const k = RM() ? 0 : smooth(DIVE[0], DIVE[1], P.pitch);
      let vh = below ? VAL.vh + VAL.diveVh * k : UMB.vh + UMB.diveVh * k, sink = below ? VAL.sink + VAL.diveSink * k : UMB.sink + UMB.diveSink * k;
      if (ST.dn && P.y < SEA.y && P.y > SEA.y - SEA.band) sink = Math.max(sink, VAL.seaSink); // 雲海裡：快一點穿過去
      if (below && cheb(P.x, P.z) > VAL.outAt) sink = Math.min(sink, VAL.outSink);     // 山谷外圈：慢一點落，讓風把人推回來
      if (gui) sink = UMB.guiSink;
      const back = (KEYS.has('KeyS') || KEYS.has('ArrowDown') || IN.jy > .3) && !(KEYS.has('KeyW') || KEYS.has('ArrowUp'));
      mv.spd = back ? UMB.back : vh; mv.airAcc = UMB.acc; mv.noJump = mv.noHold = true;
      if (P.vy > -sink) { mv.gk = UMB.gUp; mv.vmin = -sink; }
      else { mv.gk = 0; mv.vmin = Math.min(-sink, P.vy + UMB.brake * dt); } // 掉得比下沉快：以 24 m/s² 減速
    }
  }

  /* ---------- 物理：每格結尾 ---------- */
  function moved(info, dt) {
    if (!P || dt <= 0) return;
    if (ST.c) return catchStep(dt);
    if (ST.upJump && P.vy <= 0) ST.upJump = false;
    // 參考面：最後站穩的島面、或最後浮過的氣流頂端（取比較晚的）
    if (P.ground && P.surf && P.surf.isle) ST.refY = P.y;
    else if (ST.draft && P.y > ST.draft.y1 - UP.top) ST.refY = ST.draft.y1;
    wind(dt); // 邊界風（ISLE_MAP.wall）
    if (ST.dn) return downStep(dt);
    if (!ISLE.on || RIDE.on) return;
    if (ST.umb && P.y < SEA.y) return downStart(); // 撐著傘掉進雲海＝回地面（4.8）
    // 傘收著、不在氣流裡：掉下去被雲接住（4.7）
    if (!ST.umb && !ST.draft && !P.ground && P.vy < 0) {
      const low = P.y < FALL.seaY, deep = ST.refY != null && P.y < ST.refY - FALL.below && isleG(P.x, P.z, P.y) == null;
      if (low || deep) catchNow('fall');
    }
  }
  // 空島模式 84～98 m 往回推（9 m/s，比傘最快的 7 m/s 大）；回地面途中 50～70 m 往中央推 10 m/s＋側向 3 m/s
  function wind(dt) {
    const sea = ISLE.on && !ST.dn, val = !!ST.dn && !ISLE.on; if (!sea && !val) return;
    const [a, b, v] = sea ? ISLE_MAP.wall.sea : ISLE_MAP.wall.valley;
    const kx = smooth(a, b, Math.abs(P.x)) * v, kz = smooth(a, b, Math.abs(P.z)) * v; if (!kx && !kz) return;
    let dx = -Math.sign(P.x) * kx * dt, dz = -Math.sign(P.z) * kz * dt;
    if (val) { const r = Math.hypot(P.x, P.z) || 1, k = Math.max(kx, kz) / v; dx += -P.z / r * VAL.side * k * dt; dz += P.x / r * VAL.side * k * dt; } // 順時針側滑：被頂住的人沿著山谷邊慢慢走
    if (!sea) { try { if (tryMove(dx, dz) !== undefined) return; } catch (e) { isleErr(e, 'move.wind'); } } // 山谷裡照碰撞走（tryMove 出錯就退回直接推）
    P.x += dx; P.z += dz; // 雲海上方外圈沒有任何東西
  }

  /* ---------- 雲朵傘 ---------- */
  function umbSet(on) {
    if (on === ST.umb) return; ST.umb = on;
    if (on) { P.dipV -= 1.2; snd('gust'); if (tut(TUT.umb)) think('撐開了！放開就收起來，低頭飛得比較快。'); }
    else snd('pop', .5);
    ST.netN = on ? 0 : 2; ST.netT = 2; umbNet(); // 朋友頭上的傘跟著開合
  }

  /* ---------- 被雲接住（4.7） ---------- */
  function backTo() { // 送回哪裡：最後站穩的地方（那座島要已經開放），往島心挪一點；不行就用那座島的安全落點
    const s0 = Math.max(1, st()), s = ISLE.safe, id = s && isleAt(s.x, s.z, s.y), I = ISLE_MAP.isles, B = ISLE_MAP.bridges;
    const ok = id && ((I[id] && I[id].open <= s0) || (B[id] && B[id].open <= s0 && !B[id].seg));
    if (!ok) { const at = I[ISLE.at] && I[ISLE.at].open <= s0 ? ISLE.at : 'P', sf = isleSafe(at); return { x: sf.x, z: sf.z, y: sf.y, id: at }; }
    const isle = I[id] || I[B[id].from], cx = isle.c[0] - s.x, cz = isle.c[1] - s.z, l = Math.hypot(cx, cz);
    // 往島心一步一步找（1.5 m 起、每次多 0.5 m）：落點在島上、往回 1.5 m（靠邊那側）也還是島面、沒有撞到東西。
    // 最後站穩的地方是伸出島外的下山跳台尖端時，挪 1.5 m 還在半空中：繼續往裡找，不把人放回尖端（前面 1 m 就是空的）
    if (l > 2) for (let d = FALL.nudge; d < Math.min(l - .5, FALL.nudge + 10); d += .5) {
      const ex = cx / l, ez = cz / l, nx = s.x + ex * d, nz = s.z + ez * d, ny = isleG(nx, nz, s.y + 1 + d * .4);
      if (ny == null || Math.abs(ny - s.y) > 1 + d * .4 || isleG(nx - ex * FALL.nudge, nz - ez * FALL.nudge, ny + 1) == null || colHit(nx, nz, ny)) continue;
      return { x: nx, z: nz, y: ny, id };
    }
    // 找不到：在島上就用那座島的安全落點；在橋上照舊送回最後站穩的地方（橋兩側有雲邊）
    if (I[id] && l > 2) { const sf = isleSafe(id); return { x: sf.x, z: sf.z, y: sf.y, id }; }
    return { x: s.x, z: s.z, y: s.y, id };
  }
  // 這一點站得下嗎（和 tryMove 一樣的碰撞：有高度範圍的照範圍、沒有的在空島跳過）
  function colHit(x, z, y) {
    for (const c of colsNear(x, z)) {
      if (c.yr ? (y < c.yr[0] || y > c.yr[1]) : ISLE.high) continue;
      if (c.box ? Math.hypot(x - clamp(x, c.box[0], c.box[2]), z - clamp(z, c.box[1], c.box[3])) < P.r : Math.hypot(x - c.x, z - c.z) < c.r + P.r) return true;
    }
    return false;
  }
  function catchNow(why, to) { // to：指定落點 { x, z, y, id }（風暴王的泡泡用完送回南入口內側，sky-boss.js）；沒給＝最後站穩的地方
    if (!P || ST.c || !ISLE.on) return false;
    if (ST.umb) umbSet(false); ST.upJump = ST.upUsed = false; ST.dn = null;
    const R = to && isFinite(to.x) && isFinite(to.z) && isFinite(to.y) ? { x: +to.x, z: +to.z, y: +to.y, id: to.id || 'P' } : backTo(), C = new THREE.Vector3(P.x, P.y, P.z);
    const isle = ISLE_MAP.isles[R.id] || ISLE_MAP.isles[(ISLE_MAP.bridges[R.id] || {}).from] || ISLE_MAP.isles.P;
    // 路線：（在島底下就先往外移到島緣外 4 m）→ 升到落點上方 2 m → 水平到落點正上方 → 降下去
    const pts = [C.clone()], hy = Math.max(C.y, R.y + 2), ux = C.x - isle.c[0], uz = C.z - isle.c[1], ul = Math.hypot(ux, uz) || 1;
    const edge = 1 / Math.sqrt((ux / ul / isle.a[0]) ** 2 + (uz / ul / isle.a[1]) ** 2);
    const add = v => { if (v.distanceTo(pts[pts.length - 1]) > .5) pts.push(v); }; // 重複的點會讓 Catmull-Rom 算出 NaN
    if (ul < edge + 4 && C.y < isle.y - 1) add(new THREE.Vector3(isle.c[0] + ux / ul * (edge + 4), C.y, isle.c[1] + uz / ul * (edge + 4)));
    const L0 = pts[pts.length - 1]; add(new THREE.Vector3(L0.x, hy, L0.z)); add(new THREE.Vector3(R.x, R.y + 2, R.z)); add(new THREE.Vector3(R.x, R.y, R.z));
    if (pts.length < 2) pts.push(new THREE.Vector3(R.x, R.y + .01, R.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = curve.getLength();
    const T = Math.max(FALL.tMin, 1.875 * L / FALL.vMax, Math.sqrt(5.77 * L / FALL.aMax));
    const yaw = Math.atan2(-(isle.c[0] - R.x), -(isle.c[1] - R.z)); // 落地時面向島心
    const c = ST.c = { t: 0, ph: 'stop', vy: Math.min(0, P.vy), y0: P.y, y1: P.y, curve, T, R, yaw, why, far: L > FALL.far || RM() };
    if (c.far) { // 太遠、減少動態：雲殼包住 → 已經在落點 → 散開
      c.ph = 'shell';
      if (!isleFlash('sky', 'safety', () => { isleTpTo(R.x, R.z, R.y); P.yaw = yaw; c.ph = 'end'; c.t = 0; })) { isleTpTo(R.x, R.z, R.y); P.yaw = yaw; c.ph = 'end'; c.t = 0; }
    }
    snd('gust'); try { if (navigator.vibrate && TOUCH) navigator.vibrate(30); } catch (e) { }
    return true;
  }
  function catchStep(dt) {
    const c = ST.c; c.t += dt; P.vx = P.vz = 0; P.vy = 0; P.ground = false;
    if (c.ph === 'shell') { P.y = Math.max(P.y, c.y0); return; } // 等雲殼全白（人停在原地，腳下有雲）
    if (c.ph === 'stop') { // 下墜以 40 m/s² 減速到 0
      c.vy = Math.min(0, c.vy + FALL.decel * dt); P.y += c.vy * dt; c.y1 = P.y;
      if (c.vy >= 0 || c.t >= FALL.stopT) { c.ph = 'bounce'; c.t = 0; P.dipV -= 2.2; snd('land', .6); }
    } else if (c.ph === 'bounce') { // 在雲上彈兩下（0.6 m、0.25 m）
      const u = c.t / FALL.bounceT, h = u < .55 ? Math.sin(u / .55 * Math.PI) * FALL.bounce[0] : Math.sin((u - .55) / .45 * Math.PI) * FALL.bounce[1];
      P.y = c.y1 + Math.max(0, h);
      if (u >= 1) { c.ph = 'fly'; c.t = 0; P.y = c.y1; const q = c.curve.points; q[0].set(P.x, c.y1, P.z); while (q.length > 2 && q[0].distanceTo(q[1]) < .5) q.splice(1, 1); if (q[0].distanceTo(q[1]) < .01) q[1].y += .05; c.curve.updateArcLengths(); c.dyaw = Math.atan2(Math.sin(c.yaw - P.yaw), Math.cos(c.yaw - P.yaw)); c.tk = 0; } // 起點移到減速停下的地方；剛好停在下一個路線點上時先拿掉那一點（重合的點讓 Catmull-Rom 算出 NaN，getPointAt 丟例外）
    } else if (c.ph === 'fly') { // 雲載著人飄回去（smootherstep：峰值 ≤ 12 m/s、加速度 ≤ 11 m/s²，頭尾都是 0）
      const u = Math.min(1, c.t / c.T), p = c.curve.getPointAt(sm5(u), TMP); P.x = p.x; P.y = p.y; P.z = p.z;
      // 後半段慢慢轉向島心：每格只加「這一格該轉的量」，飄的途中玩家自己轉頭也照樣算，沒動滑鼠的話落地時剛好面向島心
      const tk = smooth(.35, 1, u); P.yaw += c.dyaw * (tk - c.tk); c.tk = tk;
      if (u >= 1) { c.ph = 'end'; c.t = 0; }
    } else { // 收尾：雲往下沉、散開，交還操作
      if (!c.placed) { c.placed = true; const g = isleG(c.R.x, c.R.z, c.R.y + .6); P.x = c.R.x; P.z = c.R.z; P.y = g != null ? g : c.R.y; }
      P.ground = true;
      if (c.t >= FALL.endT) { P.coy = 0; ST.c = null; ST.refY = P.y; ST.noRe = holdNow(); if (tut(TUT.caught)) think('呼……被雲接住了，什麼都沒掉。'); }
    }
  }

  /* ---------- 撐傘穿過雲海回地面（4.8） ---------- */
  const onSwap = () => { if (ST.dn) ST.dn.swapped = true; ISLE.safe = { x: SAFE_G[0], z: SAFE_G[1], y: SAFE_G[2], yaw: P.yaw }; }; // 存檔位置改成熱氣球站南側
  function downStart() { if (ST.dn) return; ISLE.air = true; ST.dn = { t: 0, o: 0, swapped: false, n: 0 }; isleWant('ground', 'umb', onSwap); }
  function downStep(dt) {
    const d = ST.dn; d.t += dt;
    const eye = P.y + (P.eye || 1.62);
    if (!d.swapped) {
      d.o = Math.max(d.o, clamp((SEA.inA - eye) / SEA.inW, 0, 1));
      if (d.t > 3 && ISLE.on) { d.o = 1; d.t = 0; isleWant('ground', 'umb', onSwap); } // 保險：換場一直沒發生（別人搶走了預約）就再預約一次
    } else if (++d.n > 2) d.o = Math.max(0, d.o - dt / SEA.outT);
    if (d.o > 0) isleCover('umb', d.o);
    if (!ISLE.on && P.ground) { // 落地：收傘、結束
      ISLE.air = false; ST.dn = null; umbSet(false); ST.noRe = true;
      if (S.sky && S.sky.mv) S.sky.mv.glide = Math.min(9999, (S.sky.mv.glide || 0) + 1);
      if (tut(TUT.home)) think('一路從天上飄回來了！'); try { save(); } catch (e) { }
    }
  }

  /* ---------- 雲朵傘櫃台（雲港 P4） ---------- */
  let shopY = ISLE_MAP.isles.P.y;
  const umbCost = () => (typeof OWN !== 'undefined' && OWN.umb ? OWN.umb.cost : SHOP.cost);
  const shopWho = () => spotWho('isleUmb', '小雲店員', [SHOP.x, shopY + 2.1, SHOP.z], [SHOP.x - .35, shopY + 1.45, SHOP.z], { col: '#bae6fd', bye: '飛得開心喔！' });
  const later = () => ['想要再來找我喔。'];
  function shopAct() {
    const who = shopWho(), cost = umbCost(), owe = (S.sky.shop && S.sky.shop.owe) || 0;
    tut(TUT.shop);
    { const q = ISLE.mod.quest && ISLE.mod.quest.api; if (q && q.shop && q.shop()) return; } // 店長阿雲（sky-quest.js）接手：傘、弓、零件包；回 false（ISLE_LIVE 之前的一般玩家）照下面原本的小雲店員
    if (S.own.umb && owe > 0) return talk(who, [{ t: '傘好用嗎？先借你的傘錢是 ' + fmt(owe) + '，有空再還就好。', opt: [
      { t: '還傘錢', sub: fmt(owe), ok: () => S.money >= owe, no: '錢不夠', nf: ['不急不急，多賣幾個捏捏再來。'], f: shopRepay },
      { t: '下次再還', e: 1, f: () => ['好喔，傘你先用。'] }] }]);
    if (S.own.umb) return talk(who, ['傘用得還好嗎？', '從氣流頂端撐開，就能滑到隔壁的島。', '撐著傘往雲海鑽下去，會一路飄回月光谷喔。']);
    talk(who, [{ t: '歡迎來到雲港！要一把雲朵傘嗎？在空中按住跳躍就撐開了。', opt: S.money >= cost ? [
      { t: '買雲朵傘', sub: fmt(cost), f: shopBuy }, { t: '先看看', e: 1, f: later }] : [
      { t: '先借一把', sub: '之後再還 ' + fmt(cost), f: shopLend }, { t: '先看看', e: 1, f: later }] }]);
  }
  const howTo = '從島邊跳出去、一直按著跳躍，傘就會自己撐開。';
  function shopBuy() {
    if (S.own.umb) return ['你已經有一把了喔。'];
    if (!purchase('own', 'umb', 'isle')) return ['咦，錢好像不太夠……先借你一把吧！', ...shopLend()];
    snd('coin'); save(); return [{ t: '來，這是你的雲朵傘！', emo: 'star' }, howTo];
  }
  function shopLend() {
    S.own.umb = true; S.sky.shop = { owe: umbCost() }; objSig = ''; try { renderTop(); saveCloud(); } catch (e) { } save();
    return [{ t: '沒關係，先借你！傘錢以後再還就好。', emo: 'heart' }, howTo];
  }
  function shopRepay() {
    const sh = S.sky.shop || { owe: 0 }; if (!(sh.owe > 0)) return ['你已經還清了喔！'];
    if (S.money < sh.owe) return ['不急不急，多賣幾個捏捏再來。'];
    S.money -= sh.owe; S.sky.shop = { owe: 0 }; snd('coin'); try { renderTop(); saveCloud(); tkBump('#sMoney'); } catch (e) { } save();
    return [{ t: '謝謝！傘就是你的了。', emo: 'heart' }];
  }

  /* ---------- 網格 ---------- */
  const VS = 'attribute float aK; varying vec2 vU; varying float vK; void main(){ vU = uv; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FS = 'uniform vec3 uC; uniform float uT, uA, uN; varying vec2 vU; varying float vK; void main(){ float a; ' +
    'if (vK > .5) { a = smoothstep(0., .45, vU.y) * (1. - smoothstep(.55, 1., vU.y)) * (.42 + .14 * sin(uT * 2.2)); } ' + // 地上的圈＝觸發半徑
    'else { float e = smoothstep(0., .08, vU.y) * (1. - smoothstep(.8, 1., vU.y)); float s = .5 + .5 * sin(vU.x * 37.7 + vU.y * 22. - uT * 3.); a = e * (.05 + .08 * s + .22 * pow(s, 14.)); } ' + // 光柱：上下淡出、往上捲的風紋
    'gl_FragColor = vec4(uC * (1. + .4 * uN), a * uA); }';
  function upMat(col, a) { // 光柱：一般半透明（加法混色在亮的天空上會變成一整片白牆，v0 的經驗）、雙面一次畫完
    const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(col) }, uT: { value: 0 }, uA: { value: a }, uN: { value: 0 } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    m.forceSinglePass = true; m.customProgramCacheKey = () => 'isleUp'; M.mats.push(m); return m;
  }
  // 把幾個幾何合成一個（非索引），保留 uv，另加 aK（0＝光柱、1＝地上的圈）
  function join(list) {
    let n = 0; const gs = list.map(([g, k]) => { const h = g.index ? g.toNonIndexed() : g; n += h.attributes.position.count; return [h, k]; });
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), ak = new Float32Array(n); let o = 0;
    for (const [g, k] of gs) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); uv.set(g.attributes.uv.array, o * 2); ak.fill(k, o, o + c); o += c; g.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aK', new THREE.BufferAttribute(ak, 1));
    geo.computeBoundingSphere(); return geo;
  }
  function ringGeo(r0, r1, x, y, z) { // 平放的圈，uv.y＝徑向 0～1
    const g = new THREE.RingGeometry(r0, r1, 40, 1).toNonIndexed(); g.rotateX(-Math.PI / 2); g.translate(x, y, z);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0, (Math.hypot(p.getX(i) - x, p.getZ(i) - z) - r0) / (r1 - r0)); return g;
  }
  function colGeo(rv, h) { const g = new THREE.CylinderGeometry(rv, rv * 1.08, h, 24, 1, true).toNonIndexed(); g.translate(0, h / 2, 0); return g; }
  // U1～U5 光柱＋地上的圈（圈＝實際觸發半徑：觸控多 0.8 m；TOUCH 會在執行中切換，env() 看到變了就重建，每根 40 段很便宜）
  function colsGeo() {
    const tr = TOUCH ? UP.touchR : 0, list = []; M.tch = !!TOUCH;
    for (const d of D) { if (d.id === 'U6') continue; const g = colGeo(d.r - UP.vis, d.y1 - d.y0); g.translate(d.c[0], d.y0, d.c[1]); list.push([g, 0], [ringGeo(d.r + tr - .35, d.r + tr, d.c[0], d.y0 + .06, d.c[1]), 1]); }
    return join(list);
  }
  function buildDrafts() {
    M.col = new THREE.Mesh(colsGeo(), upMat('#a5f3fc', 1)); M.col.name = 'isleUpCols'; isleObj(M.col, { layer: 'sky' });
    const u6 = D.find(d => d.id === 'U6');
    if (u6) { // 通天風柱：自己一個網格（地面也看得到），睡著時縮成細白絲
      M.u6 = new THREE.Mesh(join([[colGeo(u6.r - UP.vis, u6.y1 - u6.y0), 0]]), upMat('#e0f2fe', 1)); M.u6.position.set(u6.c[0], u6.y0, u6.c[1]); M.u6.name = 'isleUpU6'; isleObj(M.u6, { layer: 'both' });
    }
    // 光點：位置在著色器裡算（每顆：所屬風柱的底、角度、半徑、相位、速度比），CPU 每格只改時間
    const per = LOW ? PTS.perLow : PTS.per, n6 = LOW ? PTS.u6Low : PTS.u6, rows = [], rnd = typeof seeded === 'function' ? seeded(53) : Math.random;
    for (const d of D) { const n = d.id === 'U6' ? n6 : per; for (let k = 0; k < n; k++) rows.push({ d, o: (k + rnd()) / n }); }
    rows.sort((a, b) => a.o - b.o); // 交錯排：只畫前一半（QL.lvl ≥ 1）時每根都還有一半
    const N = rows.length, pos = new Float32Array(N * 3), aP = new Float32Array(N * 4), aD = new Float32Array(N * 3);
    rows.forEach((r, i) => { const d = r.d; pos.set([d.c[0], d.y0, d.c[1]], i * 3); aP.set([rnd() * 6.283, (.25 + .75 * Math.sqrt(rnd())) * (d.r - UP.vis), rnd(), .7 + .6 * rnd()], i * 4); aD.set([d.y1 - d.y0, d.u, d.id === 'U6' ? 1 : 0], i * 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aP', new THREE.BufferAttribute(aP, 4)); geo.setAttribute('aD', new THREE.BufferAttribute(aD, 3));
    const pm = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uS: { value: 300 }, uZ: { value: PTS.size }, uU6: { value: 0 }, uN: { value: 0 }, uC: { value: new THREE.Color('#e0f7ff') } },
      vertexShader: 'attribute vec4 aP; attribute vec3 aD; uniform float uT, uS, uZ, uU6; varying float vA; void main(){ float h = aD.x; float f = fract(aP.z + uT * aD.y * aP.w / h); float a = aP.x + uT * .6; vec3 p = position + vec3(cos(a) * aP.y, f * h, sin(a) * aP.y); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uZ * uS / max(.5, -mv.z); vA = smoothstep(0., .08, f) * (1. - smoothstep(.85, 1., f)) * mix(1., uU6, aD.z); }',
      fragmentShader: 'uniform vec3 uC; uniform float uN; varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (d > .5 || vA < .01) discard; gl_FragColor = vec4(uC * (1. + .4 * uN), vA * (1. - d * 2.) * .9); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    pm.customProgramCacheKey = () => 'isleUpP'; M.mats.push(pm);
    M.pts = new THREE.Points(geo, pm); M.pts.frustumCulled = false; M.pts.name = 'isleUpPts'; M.ptsN = N; isleObj(M.pts, { layer: 'sky' });
  }
  const STDM = em => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0, emissive: new THREE.Color(em || '#000000') }); // 低多邊形標準材質（和地面共用 program）；emissive 只是 uniform，雲做的東西背光面才不會黑掉
  const puff = (x, y, z, sx, sy, sz, c = '#ffffff', ry = 0) => [new THREE.IcosahedronGeometry(1, 1), c, M4(x, y, z, 0, ry, 0, sx, sy, sz)];

  /* ---------- 雲朵傘的外觀（使用者回饋「降落傘樣式很假」重做） ----------
     傘座標：原點＝手握的地方，傘柄朝 +y，傘頂（傘骨的支點）在 (0, L, 0)。整把傘（傘面、傘骨、垂邊、雲絲、傘柄、握著的手、袖子）合成「一個」網格、一個材質＝1 次繪製；
     開合、被風壓扁、垂邊飄動、整把傘繞手擺動都在頂點著色器裡算（屬性 aU：x 跟著開合、y 跟著擺動、z 飄動權重、w 自發光多少）；半透明的雲絲畫在影子那個網格裡（也是 1 次），
     CPU 每格只改幾個 uniform。平面著色（flatShading）的法線是片段著色器用螢幕微分算的，所以頂點變形不用重算法線。 */
  const UG = { R: 1, D: .4, phi: 1, sc: .07, fr: .12, runner: .42, E: .012 }; // 傘緣半徑、傘頂到傘緣的落差、傘面弧度、兩根傘骨之間傘緣往上翹、垂邊長、傘柄上的滑套離傘頂多遠、內面往裡縮
  // 自己的傘：傘柄長 1.1 m、往後仰 6°、往頭頂中間靠 11°、手繞傘柄轉；手在眼睛右 0.36、上 0.12、前 0.55 m；換手時手往右 .16、下 .62、後 .8 m（到鏡頭後面）；前臂往右下伸出畫面。
  // 仰角實測（平視、桌機）：往前飛（傘被風往後帶）時傘緣、垂邊垂在畫面最上面約 14%，停著約 17%；原本的 17°／1.15 m 往前飛時整片傘都在畫面外，只看得到手和一根桿子
  const UMBV = { L: 1.1, tilt: .1, lean: .2, twist: -.35, x: .36, y: .12, z: -.55, out: [.16, -.62, .8], elbow: [.8, -.5, .32] };
  const UMBF = { L: 2.65, tilt: .08, lean: .13, hand: [.45, .85, 0] };              // 朋友頭上的傘：從頭像的右手（.45, .85）伸到頭頂上，傘緣高過名牌（名牌 2.02～2.58 m）
  const TAU = Math.PI * 2, YV = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), CC = {}, cc = s => CC[s] || (CC[s] = new THREE.Color(s));
  const rotM = (lean, tilt) => new THREE.Matrix4().makeRotationZ(lean).multiply(new THREE.Matrix4().makeRotationX(tilt)); // 先往後仰、再往中間靠
  function umbGeo(o) { // o：{ L, n 傘骨數, det 雲團細緻度, hand 有沒有手, wisp 雲絲數＋anchors 收錨點的陣列, rb 手的固定轉向（Matrix4） }
    const N = o.n, L = o.L, pos = [], col = [], au = [];
    const V = (p, k, u) => { pos.push(p.x, p.y, p.z); const c = cc(k); col.push(c.r, c.g, c.b); au.push(u[0], u[1], u[2], u[3]); };
    const tri = (a, b, c, k, u, fa, fb, fc) => { V(a, k, fa == null ? u : [u[0], u[1], fa, u[3]]); V(b, k, fb == null ? u : [u[0], u[1], fb, u[3]]); V(c, k, fc == null ? u : [u[0], u[1], fc, u[3]]); };
    const tv = new THREE.Vector3();
    const part = (g, k, m, u) => { const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose(); if (m) q.applyMatrix4(m); const a = q.attributes.position.array; for (let i = 0; i < a.length; i += 3) V(tv.set(a[i], a[i + 1], a[i + 2]), k, u); q.dispose(); };
    const seg = (a, b, r, k, u, sides = 4, r2 = r) => { const d = b.clone().sub(a), l = d.length(); part(new THREE.CylinderGeometry(r2, r, l, sides, 1, true), k, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(YV, d.normalize()), ONE), u); };
    // 傘面上的點：s 從傘頂 0 到傘緣 1、第 k 片的 t（0～1，兩根傘骨之間）；布在兩根骨之間拉直（半徑縮成弦）、傘緣在兩根骨之間往上翹；e：往裡縮（內面、傘骨、縫線）
    const prof = s => { const a = s * UG.phi; return [UG.R * Math.sin(a) / Math.sin(UG.phi), UG.D * (1 - Math.cos(a)) / (1 - Math.cos(UG.phi))]; };
    const cp = (s, k, t, e = 0) => { const [r0, d0] = prof(s), th = (k + t) / N * TAU, w = Math.sin(Math.PI * t), r = Math.max(0, r0 * (1 - (1 - Math.cos(Math.PI / N)) * w) - e * .5); return new THREE.Vector3(Math.cos(th) * r, L - d0 + UG.sc * w * s ** 4 - e, Math.sin(th) * r); };
    const nrm = (s, k, t) => { const e = .02, ds = cp(Math.min(1, s + e), k, t).sub(cp(Math.max(0, s - e), k, t)), dt = cp(s, k, t + e).sub(cp(s, k, t - e)); return dt.cross(ds).normalize(); };
    const UF = [1, 1, 0, 1], UI = [1, 1, 0, .95], UR = [1, 1, 0, .6], UST = [1, 1, 0, .9], US = [0, 1, 0, .4], UH = [0, 1, 0, .15], UA = [0, 0, -1, .15]; // 自發光 w 會乘上頂點顏色：傘裡的布像被太陽透過來一樣亮、顏色不變；手只有一點點（從下面看手心才不會黑掉）。手和袖子 z＝-1：拿筆記本時整隻手順著前臂退出畫面（uHo）
    // 傘面：外面（白、淡藍相間的布，大半被雲團蓋住）＋裡面（從底下看：白、天藍相間的一片片）
    const S = 6, T = 3;
    for (let k = 0; k < N; k++) for (let i = 0; i < S; i++) for (let j = 0; j < T; j++) {
      const s0 = i / S, s1 = (i + 1) / S, t0 = j / T, t1 = (j + 1) / T, ko = k % 2 ? '#e3effb' : '#f8fbff', ki = k % 2 ? '#c4def8' : '#f7fbff';
      const a = cp(s0, k, t0), b = cp(s0, k, t1), c = cp(s1, k, t1), d = cp(s1, k, t0);
      if (i) tri(a, b, c, ko, UF); tri(a, c, d, ko, UF);
      const ai = cp(s0, k, t0, UG.E), bi = cp(s0, k, t1, UG.E), ci = cp(s1, k, t1, UG.E), di = cp(s1, k, t0, UG.E);
      if (i) tri(ai, ci, bi, ki, UI); tri(ai, di, ci, ki, UI);
    }
    // 垂邊：傘緣往下垂的一圈布，下緣每片兩個波浪；下緣跟著風飄（飄動權重 1）、上緣不動
    const FR = o.det ? 6 : 4, hang = t => UG.fr * (.78 + .22 * Math.cos(t * 4 * Math.PI));
    const bot = (k, t) => { const p = cp(1, k, t), r = Math.hypot(p.x, p.z) || 1; return p.set(p.x * (1 + .03 / r), p.y - hang(t), p.z * (1 + .03 / r)); };
    for (let k = 0; k < N; k++) for (let j = 0; j < FR; j++) {
      const t0 = j / FR, t1 = (j + 1) / FR, a = cp(1, k, t0), b = cp(1, k, t1), c = bot(k, t0), d = bot(k, t1), ko = k % 2 ? '#d8eafc' : '#ffffff', ki = k % 2 ? '#bcd8f6' : '#eef6ff';
      tri(a, b, c, ko, UF, 0, 0, 1); tri(b, d, c, ko, UF, 0, 1, 1);
      tri(a, c, b, ki, UI, 0, 1, 0); tri(b, c, d, ki, UI, 0, 1, 1);
    }
    // 傘骨（從傘頂沿著傘裡到傘緣）、骨尖的小雲珠、撐骨（傘柄上的滑套到傘骨中段）
    for (let k = 0; k < N; k++) {
      for (let i = 0; i < 5; i++) seg(cp(i / 5, k, 0, .02), cp((i + 1) / 5, k, 0, .02), .008, '#e9d6b4', UR);
      const tip = cp(1, k, 0); part(new THREE.IcosahedronGeometry(.03, 0), '#ffffff', M4(tip.x * 1.02, tip.y - .015, tip.z * 1.02), UF);
      seg(new THREE.Vector3(0, L - UG.runner, 0), cp(.45, k, 0, .028), .006, '#dcc49c', UR);
    }
    // 縫線：每片布靠兩根骨的地方各一排虛線、傘緣內側一圈（從底下抬頭看得到）
    const dash = (s0, s1, t0, t1, k) => { const e = UG.E + .004, c0 = k % 2 ? '#a9c8ea' : '#cfe0f3', a = cp(s0, k, t0, e), b = cp(s0, k, t1, e), c = cp(s1, k, t1, e), d = cp(s1, k, t0, e); tri(a, c, b, c0, UST); tri(a, d, c, c0, UST); };
    for (let k = 0; k < N; k++) {
      for (let i = 0; i < 9; i++) { const s0 = .2 + i * .085, s1 = s0 + .035, wt = Math.min(.02, .0022 / Math.max(.05, TAU * prof(s0 + .02)[0] / N)); for (const tc of [.05, .95]) dash(s0, s1, tc - wt, tc + wt, k); }
      for (let i = 0; i < 7; i++) dash(.9, .908, (i + .3) / 7, (i + .62) / 7, k);
    }
    // 雲團（好幾層）：傘緣每片中間一朵扁的、骨尖一朵小的（傘緣起伏）、中圈每根骨上一朵、上圈幾朵、傘頂一朵＋頂上的小雲
    const ico = (d) => new THREE.IcosahedronGeometry(1, d);
    const puffAt = (s, k, t, sx, sy, sz, c, fl, d = o.det) => {
      const p = cp(s, k, t), n = nrm(s, k, t), th = (k + t) / N * TAU, x = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th)); x.addScaledVector(n, -x.dot(n)).normalize(); const z = x.clone().cross(n);
      const m = new THREE.Matrix4().makeBasis(x, n, z).scale(new THREE.Vector3(sx, sy, sz)).setPosition(p.addScaledVector(n, sy * .8)); part(ico(d), c, m, [1, 1, fl, 1]);
    };
    const PC = ['#ffffff', '#f3f8fd', '#e8f1fb'];
    for (let k = 0; k < N; k++) {
      puffAt(.93, k, .5, .25, .12, .2, PC[k % 3], .35);
      puffAt(.97, k, 0, .15, .09, .14, PC[(k + 1) % 3], .25, 0);
      puffAt(.62, k, 0, .3, .16, .26, PC[(k + 2) % 3], 0);
      if (k % 2 === 0) puffAt(.32, k, .5, .27, .15, .27, PC[k % 3], 0);
    }
    part(ico(o.det), '#ffffff', M4(0, L + .05, 0, 0, 0, 0, .24, .12, .24), UF);
    part(ico(0), '#ffffff', M4(0, L + .17, 0, 0, .4, 0, .07, .07, .07), UF);
    // 傘柄：細桿（穿過傘頂）、傘頂下的骨座、滑套、木頭握把與 J 形勾
    seg(new THREE.Vector3(0, .07, 0), new THREE.Vector3(0, L + .14, 0), .011, '#eef2f7', US, 6);
    part(new THREE.CylinderGeometry(.032, .02, .04, 8), '#e2e8f0', M4(0, L - .035, 0), [1, 1, 0, .3]);
    part(new THREE.CylinderGeometry(.02, .02, .05, 6), '#e2e8f0', M4(0, L - UG.runner, 0), US);
    part(new THREE.CylinderGeometry(.021, .024, .17, 7), '#c98f5f', M4(0, -.005, 0), UH);
    part(new THREE.TorusGeometry(.048, .017, 5, 9, Math.PI), '#c98f5f', M4(.048, -.09, 0, 0, 0, Math.PI), UH);
    part(new THREE.IcosahedronGeometry(.019, 0), '#b77e50', M4(.096, -.09, 0), UH);
    // 握著傘柄的手（和第一人稱的手同一套顏色、同樣低多邊形）：掌心貼在傘柄右側，四指繞過前面、指尖在靠自己這一側，拇指壓在上面；前臂＋袖口＋工作服袖子往右下伸出畫面
    if (o.hand) {
      const SK = '#f2c29b', NL = '#fbe3d0', HB = new THREE.Matrix4().copy(o.rb).multiply(new THREE.Matrix4().makeRotationY(UMBV.twist)), at = m => HB.clone().multiply(m);
      part(new THREE.BoxGeometry(.046, .1, .088), SK, at(M4(.046, 0, .006)), UA);
      part(new THREE.BoxGeometry(.04, .085, .03), '#e0a77e', at(M4(.05, -.004, .05)), UA);
      const ry = new THREE.Matrix4().makeRotationY(-1.92).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      [[.036, .9], [.012, 1], [-.012, .96], [-.035, .85]].forEach(([y, r]) => {
        part(new THREE.TorusGeometry(.04, .0165 * r, o.det ? 5 : 3, o.det ? 9 : 6, 3.67), SK, at(new THREE.Matrix4().makeTranslation(0, y, 0).multiply(ry)), UA);
        const a = 1.98; part(new THREE.BoxGeometry(.017 * r, .013 * r, .006), NL, at(M4(Math.cos(a) * .054, y, Math.sin(a) * .054, 0, Math.PI / 2 - a, 0)), UA);
      });
      part(new THREE.CapsuleGeometry(.017, .042, 2, 6), SK, at(M4(.006, .05, .038, 0, .35, Math.PI / 2 - .25)), UA);
      part(new THREE.BoxGeometry(.016, .013, .006), NL, at(M4(-.022, .056, .054, 0, .35, 0)), UA);
      const w0 = new THREE.Vector3(.06, -.02, .055).applyMatrix4(HB), f = new THREE.Vector3(...UMBV.elbow).normalize(), along = (d0, d1, r0, r1, c) => seg(w0.clone().addScaledVector(f, d0), w0.clone().addScaledVector(f, d1), r0, c, UA, 7, r1);
      along(.01, .09, .032, .037, SK); along(.088, .101, .056, .056, '#f59e0b'); along(.1, .15, .053, .053, '#e9dcc0'); along(.145, .8, .055, .064, '#2f7f9e');
    }
    // 雲絲的錨點（傘緣：每片中間、骨尖交錯）：雲絲要半透明，畫在影子那個透明網格裡（shadowGeo），這裡只交出位置
    for (let w = 0; w < (o.wisp || 0); w++) o.anchors.push(cp(1, Math.floor(w * N / o.wisp), (w % 2) * .5));
    const g = new THREE.BufferGeometry(), A = (k, a, d) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), d));
    A('position', pos, 3); A('color', col, 3); A('aU', au, 4); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
  // 傘的材質：標準材質＋頂點變形；同一個 program（isleUmb）給自己和朋友的傘共用，每把傘自己一份 uniform
  function umbMat(L) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .88, metalness: 0, emissive: new THREE.Color('#9db2d2') });
    const U = m.userData.U = { uL: { value: L }, uO: { value: 1 }, uOs: { value: 1 }, uR: { value: new THREE.Matrix3() }, uSq: { value: 0 }, uT: { value: 0 }, uFl: { value: 0 }, uHo: { value: new THREE.Vector3() } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aU;\nuniform float uL, uO, uOs, uSq, uT, uFl;\nuniform vec3 uHo;\nuniform mat3 uR;\nvarying float vG;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 p = transformed; vG = aU.w;
if (aU.z < -0.5) p += uHo;
if (aU.x > 0.5) {
  vec3 q = p - vec3(0.0, uL, 0.0);
  q.y *= 1.0 - 0.22 * uSq; q.xz *= 1.0 + 0.07 * uSq;
  float rr = length(q.xz); vec2 dr = rr > 1e-5 ? q.xz / rr : vec2(0.0);
  float fw = aU.z * uFl;
  if (fw > 0.0) { float an = atan(q.z, q.x); float w = sin(an * 5.0 + uT * 8.3) * 0.6 + sin(an * 3.0 - uT * 5.1 + 1.7) * 0.4; q.xz += dr * w * 0.035 * fw; q.y += w * 0.03 * fw; rr = length(q.xz); }
  float L = length(q);
  if (L > 1e-5) { float ph = min(atan(rr, -q.y) * uO, 3.0); float l2 = L * uOs; q = vec3(dr.x * sin(ph) * l2, -cos(ph) * l2, dr.y * sin(ph) * l2); }
  p = q + vec3(0.0, uL, 0.0);
}
if (aU.y > 0.5) p = uR * p;
transformed = p;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vG;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vG * vColor.rgb;'); // 自發光乘上頂點顏色（白雲白、藍布藍）；手、袖子、握把幾乎不自發光，晚上和第一人稱的手一樣暗
    };
    m.customProgramCacheKey = () => 'isleUmb'; return m;
  }
  // 影子＋雲絲：一個透明網格四個部分（aS.x：0＝傘的影子（雲朵形、邊緣淡出）、1＝人的影子點、2＝落點圈、3＝雲絲），位置與淡入淡出都由 uniform 控制＝1 次繪製。
  // 雲絲要真的半透明、又不想多一次繪製，所以和影子放在同一個透明網格：頂點存傘座標裡的錨點，著色器用傘的矩陣（uW＝影子座標←傘座標）算出位置，再順著「相對的風」往傘外、往下拉長。
  function shadowGeo(anchors) {
    const pos = [], as = [], av = [], N = 40, push = (x, y, z, sel, a, v) => { pos.push(x, y, z); as.push(sel, a); av.push(...(v || [0, 0, 0, 0])); };
    const disc = (sel, rIn, rOut, aIn, aOut, bump) => { // 圓環（rIn＝0 就是實心）：內圈不透明度 aIn、外圈 aOut；bump：外緣雲朵狀起伏
      for (let i = 0; i < N; i++) {
        const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, f = (r, a) => r * (1 + bump * Math.cos(a * 10)), P = (r, a) => [Math.cos(a) * f(r, a), -Math.sin(a) * f(r, a)];
        const A0 = P(rIn, a0), A1 = P(rIn, a1), B0 = P(rOut, a0), B1 = P(rOut, a1);
        push(A0[0], 0, A0[1], sel, aIn); push(B0[0], 0, B0[1], sel, aOut); push(B1[0], 0, B1[1], sel, aOut);
        if (rIn > 0) { push(A0[0], 0, A0[1], sel, aIn); push(B1[0], 0, B1[1], sel, aOut); push(A1[0], 0, A1[1], sel, aIn); }
      }
    };
    disc(0, 0, .7, 1, 1, .04); disc(0, .7, 1.05, 1, 0, .05);  // 傘：中間實、外圈淡出，邊緣十個起伏（雲朵傘）
    disc(1, 0, .16, 1, 1, 0); disc(1, .16, .3, 1, 0, 0);     // 人
    disc(2, .42, .55, 0, 1, 0); disc(2, .55, .68, 1, 0, 0);   // 落點圈
    const R = 6; // 雲絲：每條 6 段 × 3 排（左、中、右），三角形的繞向在著色器裡一定朝著眼睛
    anchors.forEach((an, w) => { const ph = w * 2.39; for (let i = 0; i < R; i++) for (const [r, sd] of [[i, -1], [i, 0], [i + 1, 0], [i, -1], [i + 1, 0], [i + 1, -1], [i, 0], [i, 1], [i + 1, 1], [i, 0], [i + 1, 1], [i + 1, 0]]) push(an.x, an.y, an.z, 3, 0, [1, r / R, sd, ph]); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(as), 2)); g.setAttribute('aV', new THREE.BufferAttribute(new Float32Array(av), 4)); g.computeBoundingSphere(); return g;
  }
  function shadowMat(L) {
    const m = new THREE.MeshBasicMaterial({ color: '#334155', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const U = m.userData.U = { uSc: { value: 1 }, uPl: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() },
      uW: { value: new THREE.Matrix4() }, uR: { value: new THREE.Matrix3() }, uL: { value: L }, uOs: { value: 1 }, uSq: { value: 0 }, uT: { value: 0 }, uWk: { value: 0 }, uWl: { value: 1 }, uWd: { value: new THREE.Vector3(0, 1, 0) }, uEye: { value: new THREE.Vector3() }, uWc: { value: new THREE.Color('#ffffff') } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS;\nattribute vec4 aV;\nuniform float uSc, uL, uOs, uSq, uT, uWk, uWl;\nuniform vec2 uPl;\nuniform vec3 uA, uP1, uP2, uWd, uEye;\nuniform mat4 uW;\nuniform mat3 uR;\nvarying float vA;\nvarying float vWs;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vWs = 0.0;
if (aS.x < 0.5) { transformed.xz *= uSc; transformed.y += dot(transformed.xz, uPl); vA = aS.y * uA.x; }
else if (aS.x < 1.5) { transformed.xz *= mix(1.0, uSc, 0.4); transformed += uP1; vA = aS.y * uA.y; }
else if (aS.x < 2.5) { transformed += uP2; vA = aS.y * uA.z; }
else {
  vWs = 1.0;
  vec3 q = transformed - vec3(0.0, uL, 0.0); q.y *= 1.0 - 0.22 * uSq; q.xz *= (1.0 + 0.07 * uSq); q *= uOs;
  vec3 rad = normalize(vec3(q.x, 0.0, q.z) + vec3(1e-4));
  vec3 p = uR * (q + vec3(0.0, uL, 0.0)); rad = uR * rad; rad = normalize(vec3(rad.x, 0.0, rad.z) + vec3(1e-4));
  float t = aV.y; vec3 d = normalize(uWd * 0.8 + rad * 0.9 + vec3(0.0, -0.45, 0.0));
  vec3 e = normalize(uEye - p); vec3 sd = normalize(cross(d, e)); vec3 up2 = cross(sd, d);
  float wid = 0.17 * smoothstep(0.0, 0.2, t) * (1.0 - t) * uWk;
  p += d * t * uWl * uWk + sd * (aV.z * wid + sin(t * 5.0 + uT * 4.0 + aV.w) * 0.13 * t * uWk) + up2 * sin(t * 3.0 + uT * 3.0 + aV.w * 2.0) * 0.06 * t * uWk;
  vA = uWk * pow(1.0 - t, 0.8) * (1.0 - abs(aV.z)) * smoothstep(0.0, 0.12, t) * (0.6 + 0.4 * sin(t * 8.0 - uT * 6.0 + aV.w));
  transformed = (uW * vec4(p, 1.0)).xyz;
}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uWc;\nvarying float vA;\nvarying float vWs;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uWc, vWs);\ndiffuseColor.a *= vA;');
    };
    m.customProgramCacheKey = () => 'isleUmbSh'; return m;
  }
  function buildMeshes() {
    // 傘：draw() 裡擺在眼睛旁邊（手在畫面右上角、傘在頭頂偏後），0＋4 層（回地面的途中也看得到）
    UMBV.rb = rotM(UMBV.lean, UMBV.tilt); UMBV.f = new THREE.Vector3(...UMBV.elbow).normalize();
    const an = []; M.umb = new THREE.Mesh(umbGeo({ L: UMBV.L, n: LOW ? 8 : 10, det: LOW ? 0 : 1, hand: true, wisp: LOW ? 10 : 16, anchors: an, rb: UMBV.rb }), umbMat(UMBV.L)); M.umb.visible = false; M.umb.frustumCulled = false; M.umb.name = 'isleUmb'; isleObj(M.umb, { layer: 'both' });
    // 影子（傘＋人＋落點圈）＋雲絲
    M.shadow = new THREE.Mesh(shadowGeo(an), shadowMat(UMBV.L)); M.shadow.visible = false; M.shadow.frustumCulled = false; M.shadow.renderOrder = 2; M.shadow.name = 'isleUmbShadow'; isleObj(M.shadow, { layer: 'both' });
    // 接住你的大雲（7 團合成一個網格）
    const cp = []; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + .3, r = i ? 1.35 : 0; cp.push(puff(Math.cos(a) * r, i ? -.1 : .05, Math.sin(a) * r * .9, i ? 1.1 : 1.5, i ? .55 : .7, i ? 1 : 1.4, i % 2 ? '#ffffff' : '#f1f5f9', a)); }
    M.cloud = new THREE.Mesh(mergeParts(cp), STDM('#9fb0cf')); M.cloud.visible = false; M.cloud.name = 'isleCatchCloud'; isleObj(M.cloud, { layer: 'sky' }); // 和地面共用 program；emissive 讓黃昏、晚上的雲還是白白軟軟的
    for (const m of [...M.mats, M.umb.material, M.shadow.material, M.cloud.material]) islePrewarm(m);
  }
  // 雲朵傘櫃台：白色雲朵櫃台（面向西）、坐在櫃台上的小雲店員、北端的傘架（三把收起來的傘）、南端插著一把打開的樣品傘
  function buildShop() {
    const sp = (ISLE_MAP.spots && ISLE_MAP.spots.P) || {}; if (sp.counter) { SHOP.x = sp.counter[0]; SHOP.z = sp.counter[1]; } if (sp.umbRack) SHOP.stand = [sp.umbRack[0], sp.umbRack[1]]; // 世界模組的點表優先
    const x = SHOP.x, z = SHOP.z, gy = isleG(x - 1.2, z, ISLE_MAP.isles.P.y + 3); shopY = gy != null ? gy : ISLE_MAP.isles.P.y; const y = shopY;
    const p = [[new THREE.BoxGeometry(.7, 1, SHOP.len + .1), '#f8fafc', M4(x, y + .5, z)], [new THREE.BoxGeometry(.9, .1, SHOP.len + .2), '#bae6fd', M4(x, y + 1.05, z)]];
    for (let i = 0; i < 5; i++) p.push(puff(x - .38, y + .18, z - 1 + i * .5, .32, .24, .3, i % 2 ? '#ffffff' : '#e0f2fe', i));
    p.push(puff(x + .05, y + 1.42, z, .34, .3, .32), puff(x + .12, y + 1.62, z + .16, .2, .18, .2, '#f8fafc'), puff(x + .12, y + 1.6, z - .18, .18, .16, .18, '#f8fafc')); // 小雲店員
    [-.1, .1].forEach(s => p.push([new THREE.SphereGeometry(.045, 6, 4), '#1e293b', M4(x - .27, y + 1.48, z + s)]));
    p.push([new THREE.TorusGeometry(.06, .015, 4, 8, Math.PI), '#f472b6', M4(x - .3, y + 1.4, z, 0, Math.PI / 2, Math.PI)]); // 笑嘴
    const [sx, sz] = SHOP.stand; p.push([new THREE.CylinderGeometry(.18, .2, .6, 10, 1, true), '#cbd5e1', M4(sx, y + .3, sz)]);
    ['#f0f9ff', '#bae6fd', '#fbcfe8'].forEach((c, i) => { const a = i * 2.1; p.push([new THREE.ConeGeometry(.1, .75, 6), c, M4(sx + Math.cos(a) * .07, y + .85, sz + Math.sin(a) * .07, Math.sin(a) * .12, 0, Math.cos(a) * .12)]); });
    const uz = z + SHOP.len / 2 - .5; // 樣品傘插在櫃台南段、店員頭上（和撐的傘同一個模型，縮 0.5 倍：傘緣到 z 43.2，不穿出 A1 小屋的南牆 z 43.8）
    p.push([new THREE.CylinderGeometry(.025, .025, .9, 5), '#e0c08a', M4(x + .1, y + 1.43, uz)]);
    const sg = umbGeo({ L: UMBV.L, n: 8, det: 0, hand: false, wisp: 0 }); sg.applyMatrix4(new THREE.Matrix4().makeTranslation(x + .1, y + 1.88, uz).multiply(new THREE.Matrix4().makeScale(.5, .5, .5)));
    M.shop = new THREE.Mesh(geoCat(mergeParts(p), sg), STDM('#3a4a66')); M.shop.name = 'isleUmbShop'; M.shop.castShadow = !LOW; M.shop.receiveShadow = !LOW; isleObj(M.shop, { layer: 'sky', isle: 'P' });
    if (!sp.counter) [-.8, 0, .8].forEach(dz => isleCol(x, z + dz, .45, y - 1, y + 1.3)); // 世界模組有櫃台（點表有 counter）就用它的碰撞盒，不重複
    isleCol(sx, sz, .25, y - 1, y + 1.3);
    isleInter(hitBox(1.4, 2.2, SHOP.len + .6, x, y + 1.1, z, W.scene), 'isleUmb', '雲朵傘櫃台', { act: () => shopAct() }, 'P');
    const hasSign = (ISLE_MAP.signs || []).some(s => /雲朵商店/.test(JSON.stringify(s))); // 世界模組已經掛了商店招牌就不重複
    if (!hasSign) isleSign('雲朵商店', x - .2, z, y + 3.25, SHOP.face, { sub: '雲朵傘 ' + fmt(umbCost()), isle: 'P', color: '#0c4a6e' });
  }

  function geoCat(a, b) { // 兩個不帶索引的幾何接起來（位置、法線、顏色）
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) { const x = a.attributes[k].array, y = b.attributes[k].array, o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); g.setAttribute(k, new THREE.BufferAttribute(o, 3)); }
    a.dispose(); b.dispose(); g.computeBoundingSphere(); return g;
  }

  /* ---------- 每格（視覺） ---------- */
  function env(dt) {
    const t = W.t || 0, n = DN.night || 0;
    for (const m of M.mats) { m.uniforms.uT.value = t; m.uniforms.uN.value = n; }
    if (M.col && M.tch !== !!TOUCH) { const g0 = M.col.geometry; M.col.geometry = colsGeo(); g0.dispose(); } // 摸到螢幕換成觸控介面：觸發圈跟著放大
    const awake = st() >= U6S.st;
    if (M.u6) { const k = awake ? 1 : U6S.r / (M.u6U || (M.u6U = ISLE_MAP.drafts.U6.r - UP.vis)); M.u6.scale.set(k, 1, k); M.u6.material.uniforms.uA.value = awake ? 1 : .55; }
    if (M.pts) {
      const u = M.pts.material.uniforms; u.uU6.value = awake ? 1 : 0; u.uS.value = W.r.domElement.height * .5 / Math.tan((W.cam.fov || 72) * Math.PI / 360) * .8;
      const want = QL.lvl >= 1 ? Math.ceil(M.ptsN / 2) : M.ptsN; if (M.pts.geometry.drawRange.count !== want) M.pts.geometry.setDrawRange(0, want);
    }
    ST.rm = RM(); umbStep(dt); // 傘的開合、擺動、壓扁、雲絲
    // 視角：滑翔 +4°、低頭再 +4° × k，雲海以下 +2°（減少動態時 0）；只改自己加上去的那一份
    const want = ST.umb && !RM() ? (ISLE.on ? 4 + 4 * smooth(DIVE[0], DIVE[1], P.pitch) : 2) : 0;
    let f = ST.fov + (want - ST.fov) * Math.min(1, dt * 4); if (!want && Math.abs(f) < .01) f = 0;
    ISLE.fovAdd = (ISLE.fovAdd || 0) - ST.fov + f; ST.fov = f;
    shadowStep(); // 傘和人的影子、落點圈
    // 接人的雲
    if (M.cloud) {
      const c = ST.c; M.cloud.visible = !!c && c.ph !== 'shell';
      if (M.cloud.visible) {
        const g = c.ph === 'stop' ? Math.min(1, c.t / .25) : c.ph === 'end' ? 1 - c.t / FALL.endT : 1;
        M.cloud.scale.setScalar(.3 + .9 * Math.max(0, g)); M.cloud.position.set(P.x, P.y - .45 - (c.ph === 'end' ? .4 * c.t / FALL.endT : 0), P.z); M.cloud.rotation.y += dt * .3;
      }
    }
  }
  // 傘的動態（每格，env 裡）：開合用彈簧（打開約 0.2 s 彈到全開、衝過頭 13% 再彈回，0.4 s 內站穩；收起不衝過頭，約 0.35 s 收好）、擺動（往後被風吹、轉彎往轉的方向傾、加減速晃、微風）、被風壓扁、垂邊飄、雲絲
  function umbStep(dt) {
    const rm = ST.rm, sw = rm ? 2 : 1, keep = ST.umb || ST.uo > .3;
    // 換手（不硬切）：撐傘時右下角工坊的手先往下收出畫面（ST.vh 1→0，約 0.1 秒），握著收好的傘的手才從右後下方舉上來（ST.ph 0→1，約 0.16 秒），舉到一半傘才「啪」地彈開；
    // 收傘時傘先合起來，手帶著傘往右後下方放下、出畫面（約 0.2 秒），工坊的手再從下面升回來（約 0.18 秒）。減少動態：快一倍
    if (keep) { ST.vh = Math.max(0, ST.vh - dt * sw / .1); if (ST.vh <= 0) ST.ph = Math.min(1, ST.ph + dt * sw / .16); }
    else { ST.ph = Math.max(0, ST.ph - dt * sw / .2); if (ST.ph <= 0) ST.vh = Math.min(1, ST.vh + dt * sw / .18); }
    const want = ST.umb && ST.ph > .45 ? 1 : 0;
    if (want && !ST.umb0) { ST.sq = Math.max(ST.sq, .45); } // 剛撐開：傘「啪」一下兜住風，傘面壓扁一下
    ST.umb0 = !!want;
    if (rm) { ST.uo += (want - ST.uo) * Math.min(1, dt * 14); ST.uv = 0; }
    else { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n, w = want ? 13 : 15, z = want ? .55 : 1; for (let i = 0; i < n; i++) { ST.uv += (w * w * (want - ST.uo) - 2 * z * w * ST.uv) * h; ST.uo += ST.uv * h; } }
    ST.uo = clamp(ST.uo, -.05, 1.25);
    if (ST.uo < .03 && !want) { ST.sx = ST.sz = ST.svx = ST.svz = 0; ST.pyaw = P.yaw; ST.wy = 0; ST.pvF = null; return; }
    const yaw = P.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw), vF = -(P.vx * sy + P.vz * cy), vR = P.vx * cy - P.vz * sy; // 往前、往右的速度
    let dy = yaw - ST.pyaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ST.pyaw = yaw;
    ST.wy += (clamp(dy / Math.max(dt, 1e-3), -4, 4) - ST.wy) * (1 - Math.exp(-dt * 6));
    if (ST.pvF == null) ST.pvF = vF; ST.aF += (clamp((vF - ST.pvF) / Math.max(dt, 1e-3), -12, 12) - ST.aF) * (1 - Math.exp(-dt * 8)); ST.pvF = vF;
    const t = W.t || 0, g = rm ? 0 : 1;
    const tx = .1 * clamp(vF / 6, -.6, 1.4) + .012 * ST.aF + g * (.025 * Math.sin(t * 1.3) + .012 * Math.sin(t * 3.1 + 1)); // 往後仰（+）：速度、加速時傘落後
    const tz = clamp(ST.wy * .14, -.3, .3) + .035 * clamp(vR, -6, 6) + g * (.03 * Math.sin(t * 1.05 + 2) + .012 * Math.sin(t * 3.7)); // 往左傾（+）：往左轉、往右平移時傘被風帶到左邊
    if (rm) { ST.sx = tx; ST.sz = tz; ST.svx = ST.svz = 0; }
    else { const n = Math.max(1, Math.ceil(dt / .01)), h = dt / n; for (let i = 0; i < n; i++) { ST.svx += (36 * (tx - ST.sx) - 5 * ST.svx) * h; ST.sx += ST.svx * h; ST.svz += (36 * (tz - ST.sz) - 5 * ST.svz) * h; ST.sz += ST.svz * h; } }
    ST.sx = clamp(ST.sx, -.45, .55); ST.sz = clamp(ST.sz, -.5, .5);
    const spd = Math.hypot(P.vx, P.vy, P.vz);
    ST.sq += (clamp((spd - 5.5) / 5, 0, 1) * .9 - ST.sq) * (1 - Math.exp(-dt * 5)); // 快的時候（低頭俯衝、雲海以下）傘面被風壓扁
    ST.fl = rm ? 0 : .35 + .65 * clamp(spd / 8, 0, 1.2);
    // 雲絲：雲海頂面以上 12 m 內越近越濃；撐傘穿過雲海回到地面後再拖 2.5 秒
    let wk = 0; if (ISLE.on) wk = smooth(SEA.y + 12, SEA.y + 1.5, P.y); else if (ST.dn) { if (ST.dn.swapped) ST.dn.ts = (ST.dn.ts || 0) + dt; wk = ST.dn.swapped ? clamp(1 - ST.dn.ts / 2.5, 0, 1) : 1; }
    ST.wk += (wk - ST.wk) * Math.min(1, dt * 3);
    // 告訴朋友（多人）：撐傘的時候每 2 秒送一次（晚進房的人也看得到）、收起後再補送 2 次（怕「收起來」那一則掉了）
    if (ST.netT > 0) { ST.netT -= dt; } else if (ST.umb || ST.netN > 0) { umbNet(); ST.netT = 2; if (!ST.umb) ST.netN--; }
  }
  // 影子：傘＋人落在正下方偏太陽的反方向（照太陽的方向投，太陽低或晚上就直直往下）；落點圈：照現在的速度推算會落在哪裡（4.3 預測落點，淡淡一圈）
  const SH = { sun: new THREE.Vector3(), n: 0 };
  function surfY(x, z, y) { const g = ISLE.on ? isleG(x, z, y) : G(x, z, y); return g == null || !isFinite(g) ? null : g; }
  function shadowStep() {
    const m = M.shadow, k = clamp(ST.uo, 0, 1); if (!m) return;
    if (k < .03 || TITLE.on) { m.visible = false; return; }
    const U = m.material.userData.U;
    if (++SH.n >= 2) { // 每 2 格找一次地面
      SH.n = 0; const sl = W.sun ? SH.sun.copy(W.sun.position).sub(W.sun.target ? W.sun.target.position : TMP.set(0, 0, 0)).normalize() : SH.sun.set(0, 1, 0);
      if (sl.y < .35 || (DN.night || 0) > .5) sl.set(0, 1, 0); // 太陽太低、晚上：直直往下
      const ox = -sl.x / sl.y, oz = -sl.z / sl.y; let g = surfY(P.x, P.z, P.y + .3), x = P.x, z = P.z;
      for (let i = 0; i < 2 && g != null; i++) { const h = Math.max(0, P.y - g); x = P.x + clamp(ox * h, -30, 30); z = P.z + clamp(oz * h, -30, 30); g = surfY(x, z, P.y + .3); }
      SH.g = g; SH.x = x; SH.z = z; SH.ox = ox; SH.oz = oz; SH.pl = null;
      // 傘的影子是一片平的圓盤、中心離人的影子點最多 3 m：地面高度要在圓盤中心另外取，再取四邊各一點擬成斜面（圓頂的牧場島、坡地），
      // 有石頭、屋子突出來就整片抬到最高的那點之上（最多 1.2 m，免得浮在半空）；人的影子點也自己取一點
      if (g != null) {
        const h = Math.max(0, P.y - g), sc = (.95 + .9 * smooth(4, 60, h)) * (.5 + .5 * k), r = .85 * sc, yq = P.y + .3;
        const bx = x + clamp(ox * 2.8, -3, 3), bz = z + clamp(oz * 2.8, -3, 3), c0 = surfY(bx, bz, yq), cy = c0 != null ? c0 : g;
        const e = surfY(bx + r, bz, yq), w = surfY(bx - r, bz, yq), so = surfY(bx, bz + r, yq), no = surfY(bx, bz - r, yq);
        const sl1 = (p, q) => clamp(p != null && q != null ? (p - q) / (2 * r) : p != null ? (p - cy) / r : q != null ? (cy - q) / r : 0, -1.8, 1.8);
        const gx = sl1(e, w), gz = sl1(so, no); let lift = 0;
        for (const [dx, dz, v] of [[r, 0, e], [-r, 0, w], [0, r, so], [0, -r, no]]) if (v != null) lift = Math.max(lift, v - (cy + gx * dx + gz * dz));
        const px = x + clamp(ox * 2.8, -3, 3) * .35, pz = z + clamp(oz * 2.8, -3, 3) * .35, pg = surfY(px, pz, yq);
        SH.pl = [bx, cy + Math.min(lift, 1.2), bz, gx, gz, pg != null ? pg : g];
      }
      // 落點（原本的預測落點影子）：沿著速度往前推，第一個「路線高度 ≤ 表面」的點
      SH.land = null; const hv = Math.hypot(P.vx, P.vz), sink = Math.max(.5, -P.vy), sdt = hv > .5 ? SHADOW.step / hv : .5; let lx = P.x, lz = P.z, ly = P.y;
      for (let i = 0; i <= SHADOW.n; i++) { const lg = surfY(lx, lz, ly + .3); if (lg != null && ly <= lg + .05) { SH.land = [lx, lg, lz, i]; break; } lx += P.vx * sdt; lz += P.vz * sdt; ly -= sink * sdt; if (ISLE.on && ly < SEA.y) break; }
    }
    const wk = ST.wk * k; // 雲絲畫在同一個網格：雲海上方沒有地面時也要留著
    if (SH.g == null && !SH.land) { U.uA.value.set(0, 0, 0); m.position.set(P.x, P.y, P.z); m.visible = wk > .01; m.updateMatrixWorld(); return; }
    const h = SH.g == null ? 0 : Math.max(0, P.y - SH.g), fade = 1 - smooth(4, 60, h);
    // 傘面在腳上方約 2.8 m、人的身體中間約 1 m：傘的影子比人的影子點離太陽更遠一點
    const ox = clamp(SH.ox * 2.8, -3, 3), oz = clamp(SH.oz * 2.8, -3, 3), a0 = SH.g == null ? 0 : SHADOW.op * k * (.25 + .75 * fade), pl = SH.g == null ? null : SH.pl, base = pl ? [pl[0], pl[1], pl[2]] : [SH.land[0], SH.land[1], SH.land[2]];
    m.position.set(base[0], base[1] + .05, base[2]); U.uSc.value = (.95 + .9 * (1 - fade)) * (.5 + .5 * k);
    if (pl) U.uPl.value.set(pl[3], pl[4]); else U.uPl.value.set(0, 0); // 傘的影子貼著斜面
    U.uP1.value.set(-ox * .65, pl ? pl[5] - base[1] : 0, -oz * .65);
    let a2 = 0; if (SH.land) { const d = SH.g == null ? 99 : Math.hypot(SH.land[0] - SH.x, SH.land[2] - SH.z); a2 = .22 * k * smooth(2, 4, d) * (1 - SH.land[3] / SHADOW.n * .5); U.uP2.value.set(SH.land[0] - base[0], SH.land[1] - base[1], SH.land[2] - base[2]); }
    U.uA.value.set(a0, a0 * .9, a2); m.visible = a0 > .005 || a2 > .005 || wk > .01;
    m.updateMatrixWorld();
  }
  // 朋友頭上的傘（多人）：收到 isle 訊息 umb { u } 就記下來；頭像（game.js 的 AV）找得到、看得到才畫，6.5 秒沒收到就當收起來
  const FR = new Map();
  function umbNet() { try { if (typeof NET !== 'undefined' && NET.on) isleSend('umb', { u: ST.umb ? 1 : 0 }); } catch (e) { } }
  function frRecv(id, u) { if (!id || (typeof NET !== 'undefined' && id === NET.me)) return; const f = FR.get(id) || { u: 0, t: 0, k: 0, v: 0, m: null }; f.u = u ? 1 : 0; f.t = performance.now(); FR.set(id, f); }
  function friendsDraw(dt) {
    if (!FR.size) return; const now = performance.now();
    FR.forEach((f, id) => {
      // 朋友在直播（頭上掛著 LIVE 牌子）傘先不畫：看收到的資料，不讀牌子 Sprite 的 visible（game.js 的招牌迴圈會依距離改它）
      const a = typeof AV !== 'undefined' ? AV.get(id) : null, np = typeof NET !== 'undefined' ? NET.players.get(id) : null, ok = !!(a && a.g && a.g.parent && a.g.visible && !(np && np.live && np.live.on)), want = f.u && now - f.t < 6500 && ok ? 1 : 0;
      if (ST.rm) f.k += (want - f.k) * Math.min(1, dt * 14); else { const w = want ? 12 : 13, z = want ? .55 : 1; f.v += (w * w * (want - f.k) - 2 * z * w * f.v) * dt; f.k = clamp(f.k + f.v * dt, -.05, 1.25); }
      if (f.k < .03 && !want) { if (f.m) f.m.visible = false; if (!a && now - f.t > 60000) { if (f.m) { f.m.removeFromParent(); f.m.material.dispose(); } FR.delete(id); } return; }
      if (!ok) { if (f.m) f.m.visible = false; return; } // 頭像不見了（離開、斷線）或看不到：傘跟著藏，不去讀頭像
      if (!f.m) {
        if (!M.frGeo) { M.frRb = rotM(UMBF.lean, UMBF.tilt); M.frGeo = umbGeo({ L: UMBF.L, n: 8, det: LOW ? 0 : 1, hand: false, wisp: 0 }); }
        f.m = new THREE.Mesh(M.frGeo, umbMat(UMBF.L)); f.m.frustumCulled = false; f.m.name = 'isleUmbFriend'; isleObj(f.m, { layer: 'both' });
      }
      const m = f.m, U = m.material.userData.U, yaw = a.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw), [hx, hy, hz] = UMBF.hand, t = W.t || 0, ph = id.length * 1.7;
      m.visible = true;
      m.position.set(a.g.position.x + c * hx + s * hz, a.g.position.y + hy, a.g.position.z - s * hx + c * hz); m.rotation.set(0, yaw, 0); m.updateMatrixWorld();
      TM.makeRotationFromEuler(TE.set(ST.rm ? .06 : .06 + .04 * Math.sin(t * 1.2 + ph), 0, ST.rm ? 0 : .05 * Math.sin(t * .9 + ph * 2), 'ZXY')).multiply(M.frRb); U.uR.value.setFromMatrix4(TM);
      U.uO.value = .1 + .9 * f.k; U.uOs.value = .3 + .7 * clamp(f.k, 0, 1); U.uT.value = t; U.uFl.value = ST.rm ? 0 : .5; U.uSq.value = 0;
    });
  }
  // 主鏡頭畫之前：握著傘柄的手在畫面右上角、傘在頭頂上方（只跟水平朝向，不跟低頭；平視時傘緣和垂邊垂在畫面最上面，抬頭就看得到傘裡）。
  // 換手照 umbStep 的 ST.vh／ST.ph：工坊師傅的手先往下收出畫面，撐傘的手才從右後下方舉上來；收傘反過來
  function draw() {
    const m = M.umb; if (!m) return;
    const dt = clamp((W.t || 0) - (ST.dT || 0), 0, .1); ST.dT = W.t || 0;
    const now = performance.now(), rdt = clamp((now - (ST.dP || now)) / 1000, 0, .1); ST.dP = now; // 暫停時 W.t 可能不走：拿筆記本的手用真實時間
    try { friendsDraw(dt); } catch (e) { isleErr(e, 'move.friends'); } // 朋友的傘出錯也不能擋到自己的傘
    const vm = typeof VM !== 'undefined' && VM.g ? VM.g : null, held = !!(typeof VM !== 'undefined' && VM.prop && VM.prop.visible);
    if (vm && vm.visible && ST.vh < 1 && !GUI.kind && !held && !TITLE.on) { // 工坊的手：往下壓出畫面（game.js 每格都重新擺位置，這裡只往下加一段）
      if (ST.vh <= 0) vm.visible = false; else { const u = 1 - ST.vh; vm.position.y -= u * u * (3 - 2 * u) * Math.tan((W.cam.fov || 72) * Math.PI / 360) * .78 * 1.5; vm.updateMatrixWorld(true); }
    }
    const on = ST.ph > .001 && !TITLE.on && !W.camAway && !(typeof RIDE !== 'undefined' && RIDE.on);
    m.visible = on; if (!on) return;
    const k = ST.uo, cam = W.cam, c = cam.position, yaw = P.yaw, s = Math.sin(yaw), co = Math.cos(yaw), kk = clamp(k, 0, 1), u = 1 - ST.ph, out = u * u * (3 - 2 * u);
    // 手的位置跟著畫面比例：橫向在右上角，直向手機往中間靠（不跑出畫面）；換手時沿著 UMBV.out 往右後下方離開（傘柄、傘都跟著到鏡頭後面）；傘往哪邊傾，手就被拉過去一點
    const tanH = Math.tan((cam.fov || 72) * Math.PI / 360) * (cam.aspect || 1.6), gx = clamp(-UMBV.z * .52 * tanH, .06, UMBV.x), O = UMBV.out;
    const lx = gx - .05 * ST.sz + out * O[0], ly = UMBV.y + .02 * ST.sx + out * O[1], lz = UMBV.z + .03 * ST.sx + out * O[2];
    m.position.set(c.x + co * lx + s * lz, c.y + ly, c.z - s * lx + co * lz); m.rotation.set(0, yaw, 0); m.updateMatrixWorld();
    ST.hd = held ? Math.max(0, ST.hd - rdt / .15) : Math.min(1, ST.hd + rdt / .2); // 拿起筆記本：撐傘的手順著前臂退出畫面（傘面、傘柄留著），不會同時有兩隻右手
    const hu = 1 - ST.hd; m.material.userData.U.uHo.value.copy(UMBV.f).multiplyScalar(hu * hu * (3 - 2 * hu) * 1.1);
    const U = m.material.userData.U, t = W.t || 0;
    U.uO.value = .1 + .9 * k; U.uOs.value = .3 + .7 * kk; // 收著：傘骨幾乎貼著傘柄（10%）、整朵雲縮成傘頂的一小團（不會從眼前掃過去）；打開時衝過頭（k > 1）傘面先攤平一點再彈回
    TM.makeRotationFromEuler(TE.set(ST.sx, 0, ST.sz, 'ZXY')).multiply(UMBV.rb); U.uR.value.setFromMatrix4(TM);
    U.uSq.value = ST.sq + (ST.rm ? 0 : .035 * Math.sin(t * 2.3)); U.uT.value = t; U.uFl.value = ST.fl;
    // 雲絲往「相對的風」的方向拖（傘座標：x 右、y 上、z 後；著色器裡再往傘外、往下帶一點，從傘底下抬頭才看得到它們從傘緣飄出去）
    const sh = M.shadow; if (!sh || !sh.visible) return;
    const W2 = sh.material.userData.U, vF = -(P.vx * s + P.vz * co), vR = P.vx * co - P.vz * s, sp = Math.hypot(P.vx, P.vy, P.vz);
    if (sp > .5) W2.uWd.value.set(-vR, -P.vy, vF).normalize(); else W2.uWd.value.set(0, .6, .8);
    W2.uWl.value = clamp(.8 + sp * .08, .8, 1.5); W2.uWk.value = ST.wk * kk; W2.uEye.value.set(-lx, -ly, -lz); W2.uT.value = t; W2.uSq.value = U.uSq.value; W2.uOs.value = U.uOs.value; W2.uR.value.copy(U.uR.value);
    W2.uW.value.copy(m.matrixWorld); const e = W2.uW.value.elements; e[12] -= sh.position.x; e[13] -= sh.position.y; e[14] -= sh.position.z; // 影子網格只有平移：傘座標 → 影子座標
    W2.uWc.value.setRGB(1, 1, 1).multiplyScalar(1 - .45 * (DN.night || 0));
  }

  /* ---------- 登記 ---------- */
  isleAddOwn('umb', { name: '雲朵傘', cost: SHOP.cost, shop: 'isle', desc: '雲做的傘。在空中按住跳躍就會撐開，慢慢往下飄、可以控制方向；從上升氣流頂端撐開，能滑到隔壁的島，也能一路飄回月光谷。', cloud: 1, go: 'wear', tag: '跳起來按住，就撐開了' });
  isleModule('move', {
    order: 30,
    build() { buildDrafts(); buildMeshes(); },
    late() { buildShop(); },
    move, moved, env, draw,
    enter(how) { ST.c = null; ST.dn = null; ST.upJump = ST.upUsed = false; ST.refY = null; if (how !== 'umb') { ISLE.air = false; umbSet(false); } },
    exit(how) { if (how !== 'umb') { ST.dn = null; ST.c = null; ISLE.air = false; umbSet(false); } },
    busy: () => !!ST.c,
    save: {
      keys: ['mv'], // shop（傘錢欠多少）照 2.14 屬 A7：已經移到 sky-quest.js（清法相同，舊存檔的 owe 不會丟）
      fresh: () => ({ mv: { tut: 0, glide: 0 } }),
      san: (o, c) => { const m = c.obj(o.mv); return { mv: { tut: c.int(m.tut, 0, 255, 0), glide: c.int(m.glide, 0, 9999, 0) } }; },
    },
    ui: { help: () => S.own.umb ? [{ k: TOUCH ? '按住跳躍鍵' : '按住空白鍵', t: '在空中撐傘' }, { k: '放開', t: '收傘' }, { k: '低頭', t: '飛快一點' }] : null }, // 筆記本操作說明（2.16 move:help）
    net: { umb: { f: { u: ['i', 0, 1] }, rate: .15, recv: (c, pl, from) => frRecv(from, c.u) } }, // 朋友撐傘（草稿 4.2 多人：狀態只有 u 一個欄位）
    api: { inDraft: () => ST.draft ? ST.draft.id : null, umbOpen: () => ST.umb, catchNow: (why, to) => catchNow(why || 'api', to), catching: () => !!ST.c, down: () => !!ST.dn },
    dev: {
      umb(on) { S.own.umb = on !== 'off'; return S.own.umb; },
      catch() { return catchNow('dev'); },
      umbre(o) { Object.assign(UMBV, o || {}); UMBV.rb = rotM(UMBV.lean, UMBV.tilt); const g0 = M.umb.geometry; M.umb.geometry = umbGeo({ L: UMBV.L, n: LOW ? 8 : 10, det: LOW ? 0 : 1, hand: true, wisp: 0, anchors: [], rb: UMBV.rb }); g0.dispose(); M.umb.material.userData.U.uL.value = UMBV.L; return { L: UMBV.L, tilt: UMBV.tilt, y: UMBV.y, z: UMBV.z }; }, // 調傘的位置（只換傘的網格，雲絲錨點不動）
      umbproj() { // 傘面（跟著開合的頂點）投影到畫面上最低在哪（NDC y，1＝畫面頂）：平視時要垂進畫面
        const m = M.umb, a = m.geometry.attributes, R = m.material.userData.U.uR.value, v = new THREE.Vector3(); let lo = 9, n = 0;
        for (let i = 0; i < a.position.count; i++) { if (a.aU.getX(i) < .5) continue; v.fromBufferAttribute(a.position, i).applyMatrix3(R).applyMatrix4(m.matrixWorld).project(W.cam); if (v.z < 1 && Math.abs(v.x) < 1) { lo = Math.min(lo, v.y); if (v.y < 1) n++; } }
        return { lo: +lo.toFixed(3), inView: n };
      },
      draft(id) { const d = D.find(q => q.id === id) || D[0]; isleTpTo(d.c[0], d.c[1], d.y0); return d.id; },
      umbv() { const U = M.umb && M.umb.material.userData.U, sh = M.shadow && M.shadow.material.userData.U; return { uo: +ST.uo.toFixed(3), sx: +ST.sx.toFixed(3), sz: +ST.sz.toFixed(3), sq: +ST.sq.toFixed(3), wk: +ST.wk.toFixed(3), fl: +ST.fl.toFixed(2), vis: !!(M.umb && M.umb.visible), vm: typeof VM !== 'undefined' && VM.g ? VM.g.visible : null, tris: M.umb ? M.umb.geometry.attributes.position.count / 3 : 0, groups: M.umb ? M.umb.geometry.groups.length : 0, sh: M.shadow ? { vis: M.shadow.visible, a: sh.uA.value.toArray().map(v => +v.toFixed(3)), y: +M.shadow.position.y.toFixed(2), g: SH.g == null ? null : +SH.g.toFixed(2) } : null, fr: [...FR].map(([id, f]) => ({ id, u: f.u, k: +f.k.toFixed(2), vis: !!(f.m && f.m.visible), y: f.m ? +f.m.position.y.toFixed(2) : null })), uO: U ? +U.uO.value.toFixed(3) : null }; },
      mv() { return { umb: ST.umb, draft: ST.draft && ST.draft.id, upJump: ST.upJump, c: ST.c && ST.c.ph, dn: !!ST.dn, air: ISLE.air, refY: ST.refY, fov: +ST.fov.toFixed(2), on: ISLE.on }; },
    },
  });
})();

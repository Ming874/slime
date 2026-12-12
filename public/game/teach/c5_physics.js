'use strict';
/* ===== 第 5 章 物理小實驗：時間步長、穿牆、推開重疊、彈性係數、浮力、繩子 =====
   每個模擬都在 update 裡切成固定的小步（1/120、1/240 或 1/60 秒）去算，畫面忽快忽慢也不會爆掉。 */
(() => {
  const { clamp, lerp, rnd, ring, line, arrow, balloon, std, tree } = TEACH.lib;
  const V3 = THREE.Vector3;

  // 一大串小圓點（軌跡點、繩子上的點）：一個 InstancedMesh；put(x, y, z) 加一顆、reset() 全部清掉
  function dots(T, color, max, r = 0.05) {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color }), max);
    const M4 = new THREE.Matrix4();
    m.count = 0;
    m.frustumCulled = false;
    m.put = (x, y, z) => {
      if (m.count >= max) return;
      m.setMatrixAt(m.count, M4.makeTranslation(x, y, z));
      m.count++;
      m.instanceMatrix.needsUpdate = true;
    };
    m.reset = () => { m.count = 0; };
    T.add(m);
    return m;
  }

  TEACH.chapter(4, { title: '物理小實驗', sub: '時間步長 · 穿牆 · 推開 · 彈性 · 浮力 · 繩子' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'timestep', title: '固定時間步長',
      say: '有的電腦每秒畫 10 格、有的畫 144 格。如果每一格都用「這一格經過多久」<code>dt</code> 算一次，<b>同一個跳躍，落點會不一樣</b>。',
      task: '先看三隻落在不同地方，再打開<b>固定步長</b>，讓三隻落在<b>同一點</b>',
      fact: 'game.js 的主迴圈先把 dt 夾住：<code>clamp((now - lastT) / 1000, 0, .1)</code>，電腦卡一下，一格最多也只算 0.1 秒。這一章的模擬還會再切成更小的固定步。',
      studio: { cam: [-0.2, 6.8, 11.2], target: [-0.2, 1.2, -0.2] },
      run(T) {
        const G = 12, VX = 4, X0 = -3.2, FIX = 1 / 120;
        let jump = 8, fixed = false, runFixed = false, judged = true, sawDiff = false, started = false;
        let tg = null, c = null;
        const lanes = [
          { fps: 10, id: 'lava', z: -2, col: 0xfb7185, cls: 'hot' },
          { fps: 30, id: 'honey', z: 0, col: 0xffd166, cls: 'acc' },
          { fps: 144, id: 'salt', z: 2, col: 0x7dd3fc, cls: 'blu' },
        ];
        T.add(line([new V3(X0, 0.02, -2.8), new V3(X0, 0.02, 2.8)], 0xffffff, { opacity: 0.7 })); // 起跳線
        for (const L of lanes) {
          T.add(line([new V3(X0, 0.015, L.z), new V3(X0 + 7.5, 0.015, L.z)], L.col, { opacity: 0.25 }));
          L.rig = T.slime(L.id, { scale: 0.5 });
          L.rig.g.position.set(X0, 0, L.z);
          L.rig.g.rotation.y = 0.8; // 一半朝著跳的方向、一半朝著鏡頭
          L.x = X0; L.y = 0; L.vy = 0; L.fly = false; L.land = null; L.fa = 0; L.pa = 0; L.sq = 1;
          L.shownX = X0; L.shownY = 0; // 畫面上看到的位置：只有「這台電腦畫一格」的時候才更新
          L.dots = dots(T, L.col, 400, 0.045);
          L.mark = T.add(ring(0.34, L.col, { inner: 0.7 }));
          L.mark.visible = false;
          const p = new V3();
          L.tag = T.label(() => p.set(L.shownX, L.shownY + 1.05, L.z), `${L.fps} 格/秒`, { cls: L.cls });
        }
        const launch = () => {
          for (const L of lanes) {
            L.x = X0; L.y = 0; L.vy = jump; L.fly = true; L.land = null; L.fa = 0; L.pa = 0; L.sq = 0.75;
            L.shownX = X0; L.shownY = 0;
            L.dots.reset();
            L.mark.visible = false;
            L.tag.set(`${L.fps} 格/秒`);
          }
          runFixed = fixed;
          judged = false;
        };
        // 最簡單的歐拉法：位置先用舊的速度走一步，速度再被重力改
        const step = (L, h) => {
          if (!L.fly) return;
          L.x += VX * h; L.y += L.vy * h; L.vy -= G * h;
          if (L.y <= 0 && L.vy < 0) { L.y = 0; L.fly = false; L.land = L.x - X0; }
        };
        // 這台電腦「畫一格」
        const frame = (L) => {
          const was = L.fly, h = 1 / L.fps;
          if (runFixed) {
            L.pa += h;
            while (L.pa >= FIX - 1e-9) { step(L, FIX); L.pa -= FIX; }
          } else step(L, h);
          L.shownX = L.x; L.shownY = L.y;
          if (was) L.dots.put(L.x, L.y + 0.3, L.z);
          if (was && !L.fly) {
            L.sq = 0.6;
            L.mark.position.set(L.x, 0.012, L.z);
            L.mark.visible = true;
            L.tag.set(`${L.fps} 格/秒 · <b>${L.land.toFixed(2)} m</b>`);
          }
        };
        const spread = () => {
          if (lanes.some((L) => L.land == null)) return null;
          const ds = lanes.map((L) => L.land);
          return Math.max(...ds) - Math.min(...ds);
        };
        const judge = () => {
          const s = spread();
          if (s == null) return;
          if (!runFixed && s > 0.05) sawDiff = true;
          if (runFixed && s < 0.001 && sawDiff) T.done();
        };
        c = T.code(`let vx = 4, vy = {jump}           // 起跳的速度
function frame(dt) {              // 每畫一格呼叫一次
  if ({fixed}) {                  // 固定步長
    acc += dt
    while (acc >= 1 / 120) { step(1 / 120); acc -= 1 / 120 }
  } else {
    step(dt)                      // 這一格多久，就算多久
  }
}
function step(h) {                // 最簡單的歐拉法
  x  += vx * h
  y  += vy * h
  vy -= 12 * h                    // 重力
}`, { jump: { value: 8, min: 5, max: 10, step: 0.5 }, fixed: { value: false, type: 'bool' } }, (v, k) => {
          jump = v.jump; fixed = v.fixed;
          if (tg && tg.value !== fixed) tg.set(fixed);
          if (k) launch();
        }, { title: '用每格的 dt 算，還是用固定的小步算？' });
        T.button('跳！（空白鍵）', launch, 'hot big');
        tg = T.toggle({ label: '固定步長（每次 1/120 秒）', value: false, on: (x) => { if (c) c.set('fixed', x); } });
        T.stat('這一跳', () => (runFixed ? '固定 1/120 秒' : '用每格的 dt'));
        T.stat('最遠 − 最近', () => { const s = spread(); return s == null ? '…' : `${s.toFixed(2)} m`; }, 'big');
        T.key((e) => { if (e.code === 'Space' || e.code === 'Enter') { launch(); return true; } return false; });
        return {
          update(dt, t) {
            if (!started && t > 0.8) { started = true; launch(); }
            for (const L of lanes) {
              L.fa += dt;
              let n = 0;
              while (L.fa >= 1 / L.fps && n < 20) { L.fa -= 1 / L.fps; frame(L); n++; }
              L.sq += (1 - L.sq) * Math.min(1, dt * 7);
              const r = L.rig;
              r.g.position.x = L.shownX;
              r.lift = L.shownY;
              r.sq = L.fly ? clamp(1 + Math.abs(L.vy) * 0.025, 1, 1.25) : L.sq;
              r.surprise = L.fly ? 0.7 : 0;
              r.happy = !L.fly && L.land != null ? 0.6 : 0;
            }
            if (!judged && lanes.every((L) => !L.fly)) { judged = true; judge(); }
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'tunnel', title: '箭穿牆了？',
      say: '電腦不是一直盯著箭，而是<b>一格一格</b>看：箭太快的話，上一格還在牆前面、下一格已經在牆後面，「在不在牆裡」永遠檢查不到。',
      task: '把箭速拉到最快 <b>60 m/s</b>，換成 ② 或 ③，讓箭<b>插在牆上</b>',
      fact: '遊戲的箭拉滿弓每秒飛 40 公尺（sky-bow.js），每秒 60 格的話一格就飛 0.67 公尺。所以它記住上一格的位置，檢查<b>這一格掃過的整條線段</b>有沒有碰到目標（segSphere）。',
      studio: { cam: [-0.3, 2.1, 10], target: [-0.3, 1.1, 0] },
      run(T) {
        const Y = 1, X0 = -3.2, WX = 1.2, TH = 0.2, SX = 2.3, ALEN = 0.75;
        const MARK = { point: 3, sub: 6, sweep: 11 };
        let v = 5, N = 4, fdt = 1 / 30, method = 'point', c = null;
        let fly = false, ax = X0, acc = 0, showT = 0.1, result = '—', flash = 0, labT = 0, started = false;
        // 很薄的牆，牆後面躲著一隻史萊姆
        const wall = T.add(new THREE.Mesh(new THREE.BoxGeometry(TH, 2.4, 3).translate(WX + TH / 2, 1.2, 0), std(0x94a3b8, { transparent: true, opacity: 0.78 })));
        wall.castShadow = wall.receiveShadow = true;
        const S = T.slime('grass', { scale: 0.7 });
        S.g.position.set(3, 0, 0);
        S.g.rotation.y = -1.1;
        const arw = T.add(arrow(0xffd166, { r: 0.03 }));
        const tip = new V3(), tail = new V3();
        const place = () => { tip.set(ax, Y, 0); tail.set(ax - ALEN, Y, 0); arw.set(tail, tip); };
        const fd = dots(T, 0xffd166, 240, 0.05);   // 每一格的箭尖
        const sd = dots(T, 0x7dd3fc, 1600, 0.025); // ② 的每一小步
        const bar = T.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55, depthWrite: false })));
        bar.visible = false; // ③ 這一格掃過的線段
        const okL = T.label(new V3(WX + TH / 2, 2.6, 0), '擋住了！', { cls: 'ok big' });
        const badL = T.label(new V3(3, 1.75, 0), '穿過牆了！', { cls: 'hot big' });
        okL.show(false); badL.show(false);
        place();

        const inWall = (x) => x >= WX && x <= WX + TH;
        const shoot = () => {
          ax = X0 + Math.random() * 0.4; // 每次出發的位置差一點點：有時候剛好檢查到、有時候沒有
          fly = true; acc = 0;
          fd.reset(); sd.reset();
          bar.visible = false;
          okL.show(false); badL.show(false);
          const n = (SX - ax) / Math.max(1e-3, v * fdt); // 大概要飛幾格
          showT = clamp(1.6 / n, 0.03, 0.3);           // 慢動作：一格停多久（整趟大約 1.6 秒）
          result = '飛行中…';
          fd.put(ax, Y, 0);
          place();
        };
        const stopWall = () => {
          fly = false; flash = 1; labT = 2.5;
          result = '插在牆上';
          okL.show(true);
          if (v >= 60 && method !== 'point') T.done();
        };
        const stopSlime = () => {
          fly = false; labT = 2.5;
          result = '穿過去了！';
          badL.show(true);
          S.poke(new V3(SX, Y, 0), 1);
          S.surprise = 1;
        };
        // 電腦算一格
        const simFrame = () => {
          const x0 = ax, stp = v * fdt;
          let hitX = null;
          if (method === 'sub') {
            for (let i = 1; i <= N; i++) {
              const x = x0 + (stp * i) / N;
              sd.put(x, Y, 0);
              if (inWall(x)) { hitX = x; break; }
            }
            ax = hitX != null ? hitX : x0 + stp;
          } else if (method === 'sweep') {
            ax = x0 + stp;
            bar.visible = true;
            bar.scale.x = Math.max(0.01, stp);
            bar.position.set(x0 + stp / 2, Y, 0);
            if (x0 <= WX + TH && ax >= WX) hitX = Math.max(x0, WX);
          } else {
            ax = x0 + stp;
            if (inWall(ax)) hitX = ax;
          }
          if (hitX != null) { ax = hitX; fd.put(ax, Y, 0); stopWall(); }
          else if (ax >= SX) { ax = SX; fd.put(ax, Y, 0); stopSlime(); }
          else fd.put(ax, Y, 0);
          place();
        };
        c = T.code(`// 每一格（dt 秒），箭往前飛 step 公尺
let step = {v} * dt                 // 速度 × 一格的時間

// ① 只檢查位置：飛到新位置，看在不在牆裡
x += step;  if (在牆裡(x)) 插住()

// ② 切小步：一格切成 {N} 小步，每一步都檢查
for (let i = 0; i < {N}; i++) {
  x += step / {N};  if (在牆裡(x)) 插住()
}

// ③ 掃過的線段：x 到 x + step 之間有沒有牆
if (x <= 牆的後面 && x + step >= 牆的前面) 插住()
x += step`, { v: { value: 5, min: 2, max: 60, step: 1 }, N: { value: 4, min: 1, max: 32, step: 1 } }, (vals) => { v = vals.v; N = vals.N; }, { title: 'sky-bow.js 的箭用的是 ③（segSphere）' });
        c.mark(MARK[method]);
        T.choice({ label: '檢查法', options: [{ v: 'point', t: '① 只檢查位置' }, { v: 'sub', t: '② 切小步' }, { v: 'sweep', t: '③ 掃過的線段' }], value: 'point', on: (m) => { method = m; if (c) c.mark(MARK[m]); } });
        T.choice({ label: '一格', options: [{ v: 1 / 60, t: '1/60 秒' }, { v: 1 / 30, t: '1/30 秒' }, { v: 1 / 15, t: '1/15 秒' }], value: 1 / 30, on: (x) => { fdt = x; } });
        T.row();
        T.button('射！（空白鍵）', shoot, 'hot big');
        T.button('最快 60 m/s', () => { c.set('v', 60); shoot(); });
        T.stat('一格飛', () => `${(v * fdt).toFixed(2)} m`);
        T.stat('牆厚', () => `${TH} m`);
        T.stat('結果', () => result, 'big');
        T.key((e) => { if (e.code === 'Space' || e.code === 'Enter') { shoot(); return true; } return false; });
        return {
          update(dt, t) {
            if (!started && t > 0.8) { started = true; shoot(); }
            if (fly) {
              acc += dt;
              let n = 0;
              while (fly && acc >= showT && n < 50) { acc -= showT; simFrame(); n++; }
            }
            flash = Math.max(0, flash - dt * 2);
            wall.material.emissive.setRGB(flash * 0.5, flash * 0.42, flash * 0.1);
            S.surprise = Math.max(0, S.surprise - dt * 0.5);
            if (labT > 0) { labT -= dt; if (labT <= 0) { okL.show(false); badL.show(false); } }
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'separate', title: '擠在一起：把重疊推開',
      say: '兩隻史萊姆的圓圈疊在一起，就沿著<b>兩個中心的連線</b>各往外推<b>重疊量的一半</b>。推開這一對，可能又擠到旁邊那隻，所以要<b>多做幾次</b>。',
      task: '把一隻史萊姆<b>拖進人群正中間</b>放開，打開「推開重疊」，讓重疊變成 <b>0 對</b>',
      fact: '遊戲裡計程車停到史萊姆身上時，game.js 的 slimeCab 也是把牠推到車身外面。物理引擎每一格也常把所有碰撞重複修正好幾次，叫做「迭代」。',
      studio: { cam: [0.4, 8.2, 5.4], target: [0.4, 0, 0.2], orbit: { min: 4, max: 16 } },
      run(T) {
        const R = 0.37, LIM = 4.2;
        const ids = ['grass', 'salt', 'coral', 'lava', 'ice', 'obsid', 'grass', 'salt', 'aurora', 'honey'];
        // 9 隻擠成一團（剛好碰在一起、沒有重疊），第 10 隻（蜂蜜）在旁邊等著被拖進去
        const home = [[0, 0]];
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; home.push([Math.cos(a) * 2.02 * R, Math.sin(a) * 2.02 * R]); }
        for (const a of [Math.PI / 6, (Math.PI * 7) / 6]) home.push([Math.cos(a) * 3.5 * R, Math.sin(a) * 3.5 * R]);
        home.push([2.6, 1.3]);
        let on = false, iters = 1, half = 0.5, grab = -1, dropped = false, zeroT = 0, pairs = 0, worst = 0;
        let c = null, tg = null;
        const S = ids.map((id, i) => {
          const r = T.slime(id, { scale: 0.35 });
          r.g.position.set(home[i][0], 0, home[i][1]);
          r.g.rotation.y = rnd(-0.8, 0.8);
          const rg = T.add(ring(R, 0x6ee7a8, { inner: 0.86, opacity: 0.9 }));
          return { r, rg, over: false };
        });
        const reset = () => {
          S.forEach((s, i) => { s.r.g.position.set(home[i][0], 0, home[i][1]); });
          dropped = false; zeroT = 0;
        };
        // 拖進人群了嗎：放開的時候，旁邊（2.8 R 以內）至少有 4 隻
        const crowded = (i) => {
          const p = S[i].r.g.position;
          let n = 0;
          S.forEach((s, j) => { if (j !== i && s.r.g.position.distanceTo(p) < 2.8 * R) n++; });
          return n >= 4;
        };
        S.forEach((s, i) => {
          T.drag(s.r.g, {
            plane: 'xz',
            onStart: () => { grab = i; },
            onEnd: () => {
              grab = -1;
              dropped = crowded(i);
              if (dropped && !on) T.toast('塞進去了！現在打開「推開重疊」', 2200);
            },
            clamp: (p) => { p.y = 0; const d = Math.hypot(p.x, p.z); if (d > LIM) { p.x *= LIM / d; p.z *= LIM / d; } },
          });
        });
        // 推開：每一對重疊的，沿著中心連線各推一半（被抓著的那隻不動，另一隻推一整份）
        const solve = () => {
          for (let k = 0; k < iters; k++) {
            for (let i = 0; i < S.length; i++) {
              for (let j = i + 1; j < S.length; j++) {
                const a = S[i].r.g.position, b = S[j].r.g.position;
                let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
                const o = 2 * R - d;
                if (o <= 0) continue;
                if (d < 1e-4) { dx = Math.cos(i * 2.4 + j); dz = Math.sin(i * 2.4 + j); d = 1; } // 疊在同一點：隨便挑一個方向
                const nx = dx / d, nz = dz / d;
                let wa = half, wb = half;
                if (i === grab) { wa = 0; wb = Math.min(1, half * 2); } else if (j === grab) { wb = 0; wa = Math.min(1, half * 2); }
                a.x -= nx * o * wa; a.z -= nz * o * wa;
                b.x += nx * o * wb; b.z += nz * o * wb;
              }
            }
          }
        };
        const count = () => {
          pairs = 0; worst = 0;
          for (const s of S) s.over = false;
          for (let i = 0; i < S.length; i++) {
            for (let j = i + 1; j < S.length; j++) {
              const a = S[i].r.g.position, b = S[j].r.g.position;
              const o = 2 * R - Math.hypot(b.x - a.x, b.z - a.z);
              if (o > 0.01) { pairs++; worst = Math.max(worst, o); S[i].over = S[j].over = true; }
            }
          }
        };
        c = T.code(`// 每一格做 {iters} 次（次數越多，越快推乾淨）
for (let k = 0; k < {iters}; k++)
  for (const [a, b] of 每一對史萊姆) {
    let d = 距離(a, b)
    let 重疊 = a.r + b.r - d          // > 0 就是擠在一起
    if ({on} && 重疊 > 0) {
      let n = (b.pos - a.pos) / d     // 從 a 指向 b 的方向
      a.pos -= n * 重疊 * {half}       // a 往後退
      b.pos += n * 重疊 * {half}       // b 往前讓
    }
  }`, { iters: { value: 1, min: 1, max: 8, step: 1 }, on: { value: false, type: 'bool' }, half: { value: 0.5, min: 0.1, max: 1, step: 0.05 } }, (v) => {
          iters = v.iters; on = v.on; half = v.half;
          if (tg && tg.value !== on) tg.set(on);
        }, { title: '推開重疊（直接改位置）' });
        tg = T.toggle({ label: '推開重疊', value: false, on: (x) => { if (c) c.set('on', x); } });
        T.button('重來', reset);
        T.stat('重疊', () => `${pairs} 對`, 'big');
        T.stat('最多疊進去', () => `${Math.round(worst * 100)} cm`);
        return {
          update(dt) {
            if (on) solve();
            count();
            for (const s of S) {
              const p = s.r.g.position;
              s.rg.position.set(p.x, 0.012, p.z);
              s.rg.material.color.setHex(s.over ? 0xfb7185 : 0x6ee7a8);
              s.r.surprise = s.over ? 0.8 : Math.max(0, s.r.surprise - dt * 2);
            }
            if (dropped && on && grab < 0 && pairs === 0) { zeroT += dt; if (zeroT > 0.4) T.done(); } else zeroT = 0;
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'bounce', title: '彈性係數：每種史萊姆彈得不一樣',
      say: '撞到地板的那一瞬間，速度反過來、再乘上<b>彈性係數 e</b>（0 = 黏住、1 = 完全彈回去）。彈起來的高度大約是原本的 <b>e × e</b> 倍。',
      task: '調整 <b>e</b>，讓史萊姆<b>第一次彈起來</b>時，底部剛好停在<b>金色帶</b>裡',
      fact: '空島上掉下去會被雲接住、在雲上彈兩下：sky-move.js 寫的是 0.6 公尺、再 0.25 公尺。第二下是第一下的 0.42 倍，換成彈性係數大約是 e ≈ √0.42 ≈ 0.65。',
      studio: { cam: [0.6, 2.4, 7.8], target: [0.2, 1.9, 0] },
      run(T) {
        const E = { ice: 0.85, salt: 0.75, grass: 0.55, honey: 0.35, lava: 0.2 }; // 教室幫每種史萊姆設的 e
        const BAND = [1.25, 1.55], GR = 9.8, WZ = -1.2;
        let H = 3, e = 0.55, c = null, started = false;
        let st = 'hold', y = 3, vy = 0, bounces = 0, peak = 0, judged = false, sq = 1, sv = 0;
        const rigs = {};
        for (const k of Object.keys(E)) {
          const r = T.slime(k, { scale: 0.6 });
          r.g.visible = false;
          r.g.rotation.y = 0.35;
          rigs[k] = r;
        }
        let R = rigs.grass;
        // 牆、金色目標帶、尺
        const wall = T.add(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.6).translate(0, 2.3, WZ), std(0x2f3768, { roughness: 0.9 })));
        wall.receiveShadow = true;
        T.add(new THREE.Mesh(new THREE.PlaneGeometry(4.4, BAND[1] - BAND[0]).translate(0, (BAND[0] + BAND[1]) / 2, WZ + 0.01), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.4, depthWrite: false })));
        for (const by of BAND) T.add(line([new V3(-2.2, by, WZ + 0.02), new V3(2.2, by, WZ + 0.02)], 0xffd166));
        T.label(new V3(1.75, BAND[1], WZ), '目標', { cls: 'acc' });
        for (let k = 0; k <= 8; k++) {
          const h = k / 2;
          T.add(line([new V3(-2.2, h, WZ + 0.02), new V3(k % 2 ? -2.0 : -1.8, h, WZ + 0.02)], 0xffffff, { opacity: 0.7 }));
          if (k % 2 === 0) T.label(new V3(-1.95, h, WZ), `${h} m`, { cls: 'plain' });
        }
        // 放手的高度（虛線）、第一次彈到的高度（實線）
        const top = T.add(line([new V3(-1.3, 0, 0), new V3(1.3, 0, 0)], 0xffffff, { dashed: true, opacity: 0.8 }));
        top.position.y = H;
        const tp = new V3();
        T.label(() => tp.set(1.55, H, 0), '放手', { cls: 'plain' });
        const pk = T.add(line([new V3(-1.3, 0, 0.05), new V3(1.3, 0, 0.05)], 0x6ee7a8));
        pk.visible = false;
        const pp = new V3();
        const pkL = T.label(() => (pk.visible ? pp.set(1.55, peak, 0) : null), '', { cls: 'mono' });

        const drop = () => { y = H; vy = 0; bounces = 0; peak = 0; judged = false; st = 'fly'; pk.visible = false; };
        const judge = () => {
          judged = true;
          const ok = peak >= BAND[0] && peak <= BAND[1];
          pk.visible = true;
          pk.position.y = peak;
          pk.material.color.setHex(ok ? 0x6ee7a8 : 0xfb7185);
          pkL.set(`${peak.toFixed(2)} m　${ok ? '剛好！' : peak > BAND[1] ? '太高了' : '太低了'}`);
          if (ok) { R.happy = 1; T.done(); }
        };
        // 一小步：重力、撞地板（反彈速度 = 撞擊速度 × e）、身體的果凍彈簧
        const step = (h) => {
          if (st === 'fly') {
            vy -= GR * h; y += vy * h;
            if (y <= 0 && vy < 0) {
              const hit = -vy;
              y = 0; vy = hit * e; bounces++;
              sq = Math.max(0.55, 1 - hit * 0.05); sv = 0; // 撞下去壓扁
              if (vy < 0.3 || bounces > 20) { vy = 0; st = 'rest'; }
              if (bounces === 1 && st === 'rest') { peak = 0; judge(); }
            }
            if (bounces === 1 && !judged) { if (y > peak) peak = y; if (vy <= 0) judge(); }
          }
          sv += (-(sq - 1) * 150 - sv * 8) * h;
          sq += sv * h;
        };
        c = T.code(`// 每一小步（1/240 秒）
vy -= 9.8 * dt                 // 重力
y  += vy * dt
if (y <= 0 && vy < 0) {        // 撞到地板了
  y  = 0
  vy = -vy * {e}               // 反彈速度 = 撞擊速度 × e
}
// 從 {H} 公尺放手 → 彈起來大約 H × e × e 公尺`, { e: { value: 0.55, min: 0, max: 1, step: 0.01 }, H: { value: 3, min: 1, max: 4.2, step: 0.1 } }, (v, k) => {
          e = v.e; H = v.H;
          top.position.y = H;
          if (k === 'H' && st !== 'fly') { st = 'hold'; y = H; }
        }, { title: '撞到地板的那一瞬間' });
        const pick = (k) => {
          for (const key in rigs) rigs[key].g.visible = key === k;
          R = rigs[k];
          if (c) c.set('e', E[k]);
        };
        T.choice({ label: '種類', options: Object.keys(E).map((k) => ({ v: k, t: TEACH.lib.species(k).name.replace('史萊姆', '') })), value: 'grass', on: (k) => { pick(k); if (started) drop(); } });
        T.row();
        T.button('放手！（空白鍵）', drop, 'hot big');
        T.stat('算一算 H × e²', () => `${(H * e * e).toFixed(2)} m`);
        T.stat('第一次彈到', () => (judged ? `${peak.toFixed(2)} m` : '…'), 'big');
        T.key((ev) => { if (ev.code === 'Space' || ev.code === 'Enter') { drop(); return true; } return false; });
        return {
          update(dt, t) {
            if (!started && t > 0.8) { started = true; drop(); }
            let left = dt;
            while (left > 1e-6) { const h = Math.min(left, 1 / 240); step(h); left -= h; }
            if (st === 'hold') y = H;
            R.lift = y;
            R.sq = clamp(sq, 0.5, 1.4);
            R.surprise = st === 'fly' && bounces === 0 ? 0.8 : Math.max(0, R.surprise - dt * 2);
            R.happy = Math.max(0, R.happy - dt * 0.4);
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'balloon', title: '熱氣球：浮力與空氣阻力',
      say: '噴火讓球裡的空氣變熱、變輕，外面的冷空氣就把它往上推（<b>浮力</b>）；<b>重力</b>往下拉；飛得越快，<b>空氣阻力</b>越大，方向跟速度相反。',
      task: '控制火力，讓熱氣球停在<b>浮空島的高度</b>（金色那一段）<b>3 秒</b>，而且幾乎不動',
      fact: '遊戲裡搭的熱氣球沒有算浮力：sky-ride.js 照一張「第幾秒、每秒升幾公尺」的表飛，18.5 秒升到 120.92 公尺高的雲港。1783 年，法國孟格菲兄弟做的熱氣球第一次載人飛上天。',
      studio: { cam: [9, 5.4, 16], target: [-1, 4.6, 0], orbit: { min: 8, max: 40 } },
      run(T) {
        const BAND = [9, 11], TOP = 16, SC = 0.12; // 力的箭頭：每 1 m/s² 畫 0.12 公尺
        let fire = 0, heat = 0, y = 0, v = 0, k = 15, cd = 0.5, mode = 'v2', good = 0, c = null;
        let fB = 0, fG = -9.8, fD = 0;
        // 熱氣球（原點在吊籃底部）和燃燒器的火
        const B = T.add(balloon(0xfb7185));
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 10).translate(0, 0.25, 0), new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: 0.9 }));
        flame.position.y = 0.45;
        flame.visible = false;
        B.add(flame);
        // 浮空島
        const isle = new THREE.Group();
        isle.position.set(-4.8, 10, -0.6);
        const rock = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.4, 9).rotateX(Math.PI).translate(0, -1.7, 0), std(0x8b6b4a, { roughness: 0.95, flatShading: true }));
        const grass = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.2, 0.35, 9).translate(0, 0.175, 0), std(0x6ee7a8, { roughness: 0.85, flatShading: true }));
        rock.castShadow = grass.castShadow = grass.receiveShadow = true;
        const tr = tree(1.5);
        tr.position.set(-0.9, 0.35, -0.4);
        isle.add(rock, grass, tr);
        T.add(isle);
        const sl = T.slime('aurora', { scale: 0.5 });
        sl.g.position.set(-4, 10.35, 0.2);
        sl.g.rotation.y = 0.6;
        // 島的高度帶（金色）
        const shell = T.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, BAND[1] - BAND[0], 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })));
        shell.position.y = (BAND[0] + BAND[1]) / 2;
        for (const by of BAND) { const rg = T.add(ring(1.6, 0xffd166, { inner: 0.95 })); rg.position.y = by; }
        T.label(new V3(1.7, BAND[1] + 0.2, 0), '島的高度', { cls: 'acc' });
        // 高度尺
        const gray = new THREE.MeshBasicMaterial({ color: 0xa9a7cf });
        T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, TOP, 6).translate(2.6, TOP / 2, 0), gray));
        for (let h = 0; h <= TOP; h += 2) {
          T.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03).translate(2.6, h, 0), gray));
          if (h % 4 === 0) T.label(new V3(3, h, 0), `${h} m`, { cls: 'plain' });
        }
        const meter = T.add(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 3).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd166 })));
        // 三個力的箭頭
        const aB = T.add(arrow(0x6ee7a8, { r: 0.06 })), aG = T.add(arrow(0xfb7185, { r: 0.06 })), aD = T.add(arrow(0x7dd3fc, { r: 0.06 }));
        const o1 = new V3(), o2 = new V3(), e1 = new V3(), e2 = new V3(), e3 = new V3(), lp = new V3();
        T.label(() => (aB.visible ? e1 : null), '浮力', { cls: 'ok' });
        T.label(() => (aG.visible ? e2 : null), '重力', { cls: 'hot', dy: -0.45 });
        T.label(() => (aD.visible ? e3 : null), '阻力', { cls: 'blu', dx: 34 });
        const tag = T.label(() => lp.set(0, y + 3.3, 0), '', { cls: 'mono' });

        // 一小步：三個力加起來 → 速度 → 高度
        const step = (h) => {
          heat += ((fire / 100 - heat) * h) / 1.2;
          fB = k * heat;
          fG = -9.8;
          fD = mode === 'v2' ? -cd * v * Math.abs(v) : -cd * v;
          v += (fB + fG + fD) * h;
          y += v * h;
          if (y <= 0) { y = 0; if (v < 0) v = 0; }    // 停在地上
          if (y >= TOP) { y = TOP; if (v > 0) v = 0; } // 再上去是雲
        };
        const src = (m) => `// 每一小步（每公斤受多少力，單位 m/s²）
熱 += (火力 - 熱) * dt / 1.2        // 噴火之後，空氣慢慢變熱
let 浮力 = {k} * 熱                  // 越熱越輕，被外面的空氣往上推
let 重力 = -9.8
let 阻力 = ${m === 'v2' ? '-{c} * v * Math.abs(v)    // 跟速度反方向，∝ v²' : '-{c} * v                  // 跟速度反方向，∝ v'}
v += (浮力 + 重力 + 阻力) * dt
y += v * dt`;
        c = T.code(src(mode), { k: { value: 15, min: 10, max: 25, step: 0.5 }, c: { value: 0.5, min: 0, max: 2, step: 0.05 } }, (vals) => { k = vals.k; cd = vals.c; }, { title: '三個力加起來，決定速度怎麼變' });
        const fs = T.slider({ label: '火力（W / S）', min: 0, max: 100, step: 1, value: 0, unit: '%', on: (x) => { fire = x; } });
        T.choice({ label: '阻力', options: [{ v: 'v', t: '∝ v' }, { v: 'v2', t: '∝ v²' }], value: 'v2', on: (m) => { mode = m; if (c) c.src(src(m)); } });
        T.button('重來', () => { y = 0; v = 0; heat = 0; good = 0; fs.set(0); });
        T.row();
        T.stat('高度', () => `${y.toFixed(1)} m`);
        T.stat('合力', () => `${(fB + fG + fD).toFixed(1)} m/s²`);
        T.stat('停在島旁邊', () => `${Math.min(3, good).toFixed(1)} / 3 秒`, 'big');
        T.key((e) => {
          if (e.code === 'KeyW') { fs.set(Math.min(100, fs.value + 5)); return true; }
          if (e.code === 'KeyS') { fs.set(Math.max(0, fs.value - 5)); return true; }
          return false;
        });
        return {
          update(dt, t) {
            let left = dt;
            while (left > 1e-6) { const h = Math.min(left, 1 / 120); step(h); left -= h; }
            B.position.y = y;
            B.rotation.y = t * 0.15;
            // 鏡頭跟著熱氣球上下（注視點和相機一起平移，學生轉過的角度不變）
            const orb = T.sh && T.sh.orbit;
            if (orb) {
              const want = Math.max(4.6, Math.min(11.5, y + 2.6));
              const dy = (want - orb.target.y) * Math.min(1, dt * 2.5);
              orb.target.y += dy; T.sh.cam.position.y += dy;
            }
            flame.visible = fire > 1;
            flame.scale.set(1, (fire / 100) * (0.8 + 0.2 * Math.sin(t * 40)), 1);
            meter.position.set(2.85, y, 0);
            o1.set(1.2, y + 2, 0);
            o2.set(1.55, y + 2, 0);
            aB.set(o1, e1.set(o1.x, o1.y + fB * SC, 0));
            aG.set(o1, e2.set(o1.x, o1.y + fG * SC, 0));
            aD.set(o2, e3.set(o2.x, o2.y + fD * SC, 0));
            if (Math.abs(fB * SC) < 0.05) aB.visible = false;
            if (Math.abs(fD * SC) < 0.05) aD.visible = false;
            tag.set(`${y.toFixed(1)} m　${v >= 0 ? '↑' : '↓'} ${Math.abs(v).toFixed(1)} m/s`);
            if (y >= BAND[0] && y <= BAND[1] && Math.abs(v) < 0.6) { good += dt; if (good >= 3) T.done(); } else good = 0;
            shell.material.opacity = 0.13 + 0.17 * Math.min(1, good / 3);
          },
        };
      },
    },
    // ------------------------------------------------------------ 06
    {
      id: 'rope', title: '繩子：一串點＋固定長度',
      say: '繩子就是<b>一串點</b>：每一步先讓每個點照慣性飛、被重力拉，再把<b>相鄰兩點拉回固定距離</b>。拉回的次數太少，繩子就像橡皮筋。',
      task: '把<b>迭代次數</b>調高，讓繩子靜止時拉長<b>不到 5%</b>，再拖著熱氣球晃，讓史萊姆<b>碰到星星</b>',
      fact: '這招叫 Verlet 積分＋距離約束：Thomas Jakobsen 在 GDC 2001 的演講〈Advanced Character Physics〉介紹它，《刺客任務：代號 47》的布料和倒下的角色就是這樣做的。',
      studio: { cam: [0.9, 4.4, 12.5], target: [0.9, 4, 0], orbit: { min: 6, max: 24 } },
      run(T) {
        const LEN = 3, SH = 0.5, H = 1 / 60, VMAX = 10;   // 繩長、吊著的史萊姆高度、一小步、熱氣球最快幾 m/s
        const XL = [-2.5, 2.5], YL = [5.2, 6.8];          // 熱氣球可以飛的範圍
        const STAR = new V3(4.6, 4, 0);
        let n = 24, K = 1, c = null;
        let hx = -1, hy = 6, tx = hx, ty = hy, lax = hx, lay = hy, acc = 0;
        let live = 0, rest = 0, touching = false, labT = 0, pop = 0;

        // 一條繩子：px / py 現在的位置，ox / oy 上一步的位置（Verlet：兩者相減就是速度）
        const makeRope = (n0, x, y) => {
          const r = { n: n0, seg: LEN / (n0 - 1), px: [], py: [], ox: [], oy: [] };
          for (let i = 0; i < n0; i++) { r.px[i] = r.ox[i] = x; r.py[i] = r.oy[i] = y - i * r.seg; }
          return r;
        };
        const wOf = (r, i) => (i === 0 ? 0 : i === r.n - 1 ? 0.3 : 1); // 綁在熱氣球上的點不動；史萊姆比較重
        const stepRope = (r, ax, ay, iters) => {
          const gy = 9.8 * H * H;
          for (let i = 1; i < r.n; i++) { // ① 慣性＋重力
            const vx = (r.px[i] - r.ox[i]) * 0.999, vy = (r.py[i] - r.oy[i]) * 0.999;
            r.ox[i] = r.px[i]; r.oy[i] = r.py[i];
            r.px[i] += vx; r.py[i] += vy - gy;
          }
          r.px[0] = r.ox[0] = ax; r.py[0] = r.oy[0] = ay;
          for (let k = 0; k < iters; k++) { // ② 相鄰兩點拉回固定距離
            for (let i = 0; i < r.n - 1; i++) {
              const dx = r.px[i + 1] - r.px[i], dy = r.py[i + 1] - r.py[i], d = Math.hypot(dx, dy) || 1e-6;
              const wa = wOf(r, i), wb = wOf(r, i + 1), f = (d - r.seg) / d / (wa + wb);
              r.px[i] += dx * f * wa; r.py[i] += dy * f * wa;
              r.px[i + 1] -= dx * f * wb; r.py[i + 1] -= dy * f * wb;
            }
          }
          for (let i = 1; i < r.n; i++) { const fl = i === r.n - 1 ? SH : 0.03; if (r.py[i] < fl) r.py[i] = fl; } // 地板
        };
        const stretchOf = (r) => {
          let s = 0;
          for (let i = 0; i < r.n - 1; i++) s += Math.hypot(r.px[i + 1] - r.px[i], r.py[i + 1] - r.py[i]);
          return (s / LEN - 1) * 100;
        };
        // 靜止時拉長多少：另外算一條沒人碰的繩子 6 秒，取最後 2 秒的平均
        const restStretch = (n0, iters) => {
          const r = makeRope(n0, 0, 6);
          let sum = 0, m = 0;
          for (let s = 0; s < 360; s++) { stepRope(r, 0, 6, iters); if (s >= 240) { sum += stretchOf(r); m++; } }
          return sum / m;
        };

        // 熱氣球（拖它）、繩子、繩子上的點、吊著的史萊姆、星星
        const bal = T.add(balloon(0x7dd3fc));
        bal.scale.setScalar(0.6);
        bal.position.set(hx, hy, 0);
        T.drag(bal, {
          plane: 'xy',
          onMove: (p) => { tx = p.x; ty = p.y; },
          clamp: (p) => { p.x = clamp(p.x, XL[0], XL[1]); p.y = clamp(p.y, YL[0], YL[1]); p.z = 0; },
        });
        T.add(line([new V3(XL[0], YL[0], -0.3), new V3(XL[1], YL[0], -0.3), new V3(XL[1], YL[1], -0.3), new V3(XL[0], YL[1], -0.3), new V3(XL[0], YL[0], -0.3)], 0x7dd3fc, { dashed: true, opacity: 0.45 }));
        let rope = makeRope(n, hx, hy), pts = [];
        const mkPts = () => { pts = []; for (let i = 0; i < rope.n; i++) pts.push(new V3(rope.px[i], rope.py[i], 0)); };
        mkPts();
        const rl = T.add(line(pts, 0xc8a27a));
        const beads = dots(T, 0xf3e1c0, 32, 0.04);
        const S = T.slime('honey', { scale: 0.4 });
        const shp = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.2 : 0.45;
          if (i) shp.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shp.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        shp.closePath();
        const star = T.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 }).center(), std(0xffd166, { emissive: 0xffb020, emissiveIntensity: 0.5, roughness: 0.35 })));
        star.position.copy(STAR);
        star.castShadow = true;
        const okL = T.label(STAR, '碰到了！', { cls: 'ok big', dy: 0.65 });
        const badL = T.label(STAR, '', { cls: 'hot', dy: 0.65 });
        okL.show(false); badL.show(false);
        const mid = new V3();
        const midL = T.label(() => { const i = rope.n >> 1; return mid.set(rope.px[i], rope.py[i], 0); }, '', { cls: 'mono', dx: 58 });

        const rebuild = () => { rope = makeRope(n, hx, hy); lax = hx; lay = hy; mkPts(); rest = restStretch(n, K); };
        c = T.code(`// 每一小步（1/60 秒），繩子有 {n} 個點
for (const p of 點) {                  // ① 慣性＋重力
  let v = p.pos - p.old                 // 上一步走了多遠 = 速度
  p.old = p.pos
  p.pos += v + 重力 * dt * dt
}
for (let k = 0; k < {iters}; k++)        // ② 拉回固定長度
  for (const [a, b] of 相鄰的兩點) {
    let d = 距離(a, b)
    let 拉 = (b.pos - a.pos) * (d - 段長) / d * 0.5
    a.pos += 拉;  b.pos -= 拉           // 兩點各靠近一半
  }`, { n: { value: 24, min: 10, max: 30, step: 1 }, iters: { value: 1, min: 1, max: 20, step: 1 } }, (v) => {
          K = v.iters;
          if (v.n !== n) { n = v.n; rebuild(); } else rest = restStretch(n, K);
        }, { title: 'Verlet 繩子（迭代次數 = 拉回幾遍）' });
        T.button('繩子重來', rebuild);
        T.stat('靜止時拉長', () => `${rest.toFixed(1)}%`, 'big');
        T.stat('現在拉長', () => `${Math.max(0, live).toFixed(0)}%`);
        return {
          update(dt, t) {
            // 熱氣球跟著滑鼠，但最快每秒 VMAX 公尺（一下子瞬移太遠，繩子會亂甩）
            const dx = tx - hx, dy = ty - hy, dd = Math.hypot(dx, dy), mv = VMAX * dt;
            if (dd > mv) { hx += (dx / dd) * mv; hy += (dy / dd) * mv; } else { hx = tx; hy = ty; }
            // 固定的小步（1/60 秒）；綁住的那一點在這幾步之間慢慢移過去
            acc += dt;
            let m = 0;
            while (acc >= H && m < 6) { acc -= H; m++; }
            for (let s = 1; s <= m; s++) stepRope(rope, lerp(lax, hx, s / m), lerp(lay, hy, s / m), K);
            if (m) { lax = hx; lay = hy; }
            bal.position.set(hx, hy, 0);
            const r = rope, last = r.n - 1;
            for (let i = 0; i < r.n; i++) pts[i].set(r.px[i], r.py[i], 0);
            rl.set(pts);
            beads.reset();
            for (let i = 1; i < r.n; i++) beads.put(r.px[i], r.py[i], 0);
            live = stretchOf(r);
            rl.material.color.setHex(live > 5 ? 0xfb7185 : 0xc8a27a);
            midL.set(`拉長 ${Math.max(0, live).toFixed(0)}%`);
            // 吊著的史萊姆：繩子的最後一點綁在牠頭頂；影子留在地上（lift）
            const ex = r.px[last], ey = r.py[last];
            S.g.position.set(ex, 0, 0);
            S.lift = Math.max(0, ey - SH);
            S.lx = clamp(((r.px[last - 1] - ex) / r.seg) * 0.45, -0.45, 0.45);
            const sp = Math.hypot(r.px[last] - r.ox[last], r.py[last] - r.oy[last]) / H;
            S.surprise = clamp((sp - 2) / 4, 0, 1);
            S.happy = Math.max(0, S.happy - dt * 0.5);
            // 星星
            pop = Math.max(0, pop - dt * 2.5);
            star.rotation.y = t * 1.5;
            star.scale.setScalar(1 + Math.sin(pop * Math.PI) * 0.5);
            const d = Math.hypot(ex - STAR.x, ey - SH / 2 - STAR.y);
            if (d < 0.55) {
              if (!touching) {
                touching = true; labT = 2;
                if (rest < 5) { okL.show(true); badL.show(false); pop = 1; S.happy = 1; T.done(); }
                else { badL.set(`碰到了，可是繩子太鬆（靜止拉長 ${rest.toFixed(1)}%）`).show(true); okL.show(false); }
              }
            } else touching = false;
            if (labT > 0) { labT -= dt; if (labT <= 0) { okL.show(false); badL.show(false); } }
          },
        };
      },
    },
  ]);
})();

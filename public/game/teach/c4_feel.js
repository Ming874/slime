'use strict';
/* ===== 第 4 章 手感：同樣是走路、跳躍、相機，差幾個小數字，玩起來就差很多 =====
   accel、varjump、shake、hitstop 用遊戲真正的史萊姆（3D）；coyote、buffer 是 2D 側視平台小遊戲，camfollow 是 2D 俯視。
   coyote / buffer / varjump 共用下面的小平台引擎 runner（土狼時間、跳躍緩衝、放開砍速度都在裡面）。 */
(() => {
  const { clamp, rnd, ring, arrow, crate, tree, std, rrect, slime2d, noise2, rng } = TEACH.lib;
  const V3 = THREE.Vector3;

  // ---------- 共用：按著的鍵 ----------
  // 教室不會轉送「按住不放」的重複 keydown，所以按下、放開要自己記；視窗失去焦點時全部當成放開
  function keys(T, codes, onDown, onUp) {
    const held = new Set();
    T.key((e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !codes.includes(e.code)) return false;
      if (!held.has(e.code)) { held.add(e.code); if (onDown) onDown(e.code); }
      return true;
    });
    T.keyUp((e) => { if (held.delete(e.code) && onUp) onUp(e.code); });
    const lose = () => { for (const c of [...held]) { held.delete(c); if (onUp) onUp(c); } };
    window.addEventListener('blur', lose);
    T.onDispose(() => window.removeEventListener('blur', lose));
    return held;
  }
  const JUMP = ['Space', 'KeyW'];
  const isJump = (c) => JUMP.includes(c);

  // 拉桿放開就把焦點還回去：拉桿有焦點時，教室不會把 A / D / 空白鍵轉給場景
  function unfocus(ctl) {
    const inp = ctl && ctl.el ? ctl.el.querySelector('input') : null;
    if (inp) { const off = () => inp.blur(); inp.addEventListener('change', off); inp.addEventListener('pointerup', off); }
    return ctl;
  }
  // 按鈕按完也把焦點拿掉：之後按空白鍵是「跳」，不會又按到同一個按鈕
  function btn(T, label, fn, cls) {
    const b = T.button(label, () => { fn(); if (b.btn) b.btn.blur(); }, cls);
    return b;
  }

  // 「咚」一聲（教室自己的 AudioContext）
  function thump(T, k = 1) {
    const ac = T.audio();
    if (!ac) return;
    try {
      const t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(150 + 90 * k, t0);
      o.frequency.exponentialRampToValueAtTime(45, t0 + 0.18);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.1 + 0.22 * k, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
      o.connect(g).connect(ac.destination);
      o.start(t0); o.stop(t0 + 0.3);
    } catch (e) { /* 沒有聲音也沒關係 */ }
  }

  // 戳完之後慢慢恢復（跟遊戲的 slimeStep 一樣：凹陷是一根彈簧、漣漪強度每秒變小）
  function relax(S, dt) {
    let rem = dt;
    while (rem > 1e-7) {
      const h = Math.min(rem, 1 / 120);
      S._dv = (S._dv || 0) + (-S.dent * 120 - (S._dv || 0) * 9) * h;
      S.dent = clamp(S.dent + S._dv * h, -0.12, 0.3);
      rem -= h;
    }
    S.ripA *= Math.exp(-dt * 2.5);
  }

  // 2D 畫布上飄起來的字
  function popper() {
    const list = [];
    return {
      add(text, color, x, y) { list.push({ text, color, x, y, t: 0 }); if (list.length > 6) list.shift(); },
      step(dt) { for (const p of list) p.t += dt; while (list.length && list[0].t > 1.5) list.shift(); },
      draw(g) {
        g.save();
        g.textAlign = 'center'; g.font = 'bold 14px system-ui';
        g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 4;
        for (const p of list) {
          const k = p.t / 1.5;
          g.globalAlpha = Math.max(0, 1 - k * k);
          g.fillStyle = p.color;
          g.fillText(p.text, p.x, p.y - k * 26);
        }
        g.restore();
      },
    };
  }

  // ---------- 2D 小平台引擎（coyote / buffer / varjump 共用）----------
  // y 往下（跟畫布一樣）；(x, y) 是腳底中間。rects：[{ x, y, w, h, spike }] 是擋路的方塊。
  // coyT 土狼時間、bufT 跳躍緩衝（秒）、cut 放開跳的時候往上的速度剩幾倍。
  // on：press、jump({ kind: 'ground'|'coyote'|'buffer', late, early, stood })、miss（按了但不能跳）、expire（緩衝過期）、
  //     leave（走出邊緣）、land({ vy })、cut、spike
  function runner(o) {
    const R = {
      x: o.x, y: o.y, vx: 0, vy: 0, hw: o.hw, hh: o.hh, G: o.G, JV: o.JV, RUN: o.RUN, VMAX: o.VMAX || 1e9,
      minX: o.minX ?? -1e9, maxX: o.maxX ?? 1e9, rects: o.rects || [], on: o.on || {},
      coyT: 0, bufT: 0, cut: 1,
      ground: true, coy: 0, buf: 0, pend: false, held: false, rising: false,
      left: false, off: 0, stood: 0, age: 9, sq: 1, sv: 0, face: 1,
    };
    const over = (r) => R.x + R.hw > r.x && R.x - R.hw < r.x + r.w && R.y > r.y && R.y - R.hh < r.y + r.h;
    const fire = (k, a) => { if (R.on[k]) R.on[k](a || {}); };
    R.press = () => { R.held = true; R.pend = true; R.buf = R.bufT; R.age = 0; fire('press'); };
    R.release = () => {
      R.held = false;
      if (R.rising && R.vy < 0) { R.vy *= R.cut; fire('cut'); }
      R.rising = false;
    };
    R.place = (x, y) => Object.assign(R, { x, y, vx: 0, vy: 0, ground: false, coy: 0, buf: 0, pend: false, rising: false, left: false, off: 0, stood: 0 });
    R.step = (h, dir) => {
      let spiked = null;
      // 左右：撞到方塊就停在邊上
      R.vx = dir * R.RUN;
      if (dir) R.face = dir;
      R.x = clamp(R.x + R.vx * h, R.minX, R.maxX);
      for (const r of R.rects) {
        if (!over(r)) continue;
        if (r.spike) spiked = r;
        if (R.vx > 0) R.x = r.x - R.hw; else if (R.vx < 0) R.x = r.x + r.w + R.hw;
      }
      // 上下：重力；往下撞到＝落地，往上撞到＝撞頭
      const was = R.ground, vy0 = R.vy;
      R.vy = Math.min(R.vy + R.G * h, R.VMAX);
      R.y += R.vy * h;
      R.ground = false;
      for (const r of R.rects) {
        if (!over(r)) continue;
        if (r.spike) spiked = r;
        if (R.vy >= 0) { R.y = r.y; R.vy = 0; R.ground = true; } else { R.y = r.y + r.h + R.hh; R.vy = 0; }
      }
      if (R.vy >= 0) R.rising = false;
      if (R.ground && !was) { R.stood = 0; R.left = false; R.sq = Math.min(R.sq, 0.7); R.sv = 0; fire('land', { vy: vy0 }); }
      if (!R.ground && was) { R.left = true; R.off = 0; fire('leave'); }
      // 計時：站在地上時土狼時間一直補滿，離地之後開始倒數
      if (R.ground) { R.coy = R.coyT; R.stood += h; } else R.coy = Math.max(0, R.coy - h);
      if (R.left) R.off += h;
      R.age += h;
      // 跳：這一格剛按下（pend），或是緩衝還記得（buf > 0）
      if ((R.pend || R.buf > 0) && (R.ground || R.coy > 0)) {
        const info = { kind: !R.ground ? 'coyote' : R.pend ? 'ground' : 'buffer', late: R.left ? R.off : 0, early: R.age, stood: R.stood };
        R.vy = -R.JV; R.ground = false; R.coy = 0; R.buf = 0; R.pend = false; R.rising = true; R.left = false; R.stood = 0;
        R.sq = 1.3; R.sv = 0;
        if (!R.held) { R.vy *= R.cut; R.rising = false; } // 起跳前就放開了：直接是小跳
        fire('jump', info);
      } else if (R.pend) {
        R.pend = false;
        if (R.bufT <= 0) fire('miss', { late: R.left ? R.off : -1 });
      }
      if (R.buf > 0) { R.buf -= h; if (R.buf <= 0) { R.buf = 0; fire('expire', { early: R.age }); } }
      // 果凍感：一根小彈簧
      R.sv += ((1 - R.sq) * 260 - R.sv * 13) * h;
      R.sq = clamp(R.sq + R.sv * h, 0.55, 1.45);
      if (spiked) fire('spike', spiked);
    };
    return R;
  }
  // 平台小遊戲的按鍵：A / D 走，空白鍵（或 W）跳
  function padKeys(T, R, onUp) {
    const held = keys(T, ['KeyA', 'KeyD', ...JUMP], (c) => { if (isJump(c)) R.press(); }, (c) => {
      if (isJump(c) && !JUMP.some((j) => held.has(j))) { R.release(); if (onUp) onUp(); }
    });
    return () => (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
  }

  TEACH.chapter(3, { title: '手感', sub: '加速 · 土狼時間 · 跳躍緩衝 · 相機 · 震動' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'accel', title: '加速與摩擦：草地與冰面',
      say: '真的東西不會「一按就全速、一放就停住」。按著 <b>A / D</b>，速度一點一點加上去；放開後，<b>摩擦</b>讓它慢慢停。換冰面試試看！',
      task: '選<b>冰面</b>，把史萊姆停進<b>黃色停車格</b>，停住 <b>1 秒</b>',
      fact: '遊戲裡的你：起步時速度每秒最多改變 34、放開時 26（game.js 的 playerStep）。在冰洞裡放開只剩 26 × 0.22 ≈ 5.7（caves.js 的 caveSlip），所以會滑一段。',
      studio: { cam: [1, 3.4, 11], target: [1, 0.5, 0] },
      run(T) {
        const X0 = -4.0, X1 = 6.4, PX = 4.4, START = -2.8, HW = 0.68;
        const trackMat = std(0x5aa864, { roughness: 0.9 });
        const track = T.add(new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 1.6, 0.2, 2.6), trackMat));
        track.position.set((X0 + X1) / 2, -0.09, 0);
        track.receiveShadow = true;
        for (const cx of [X0 - 0.4, X1 + 0.4]) { const b = T.add(crate(0.8)); b.position.set(cx, 0.01, 0); }
        // 黃色停車格
        const park = T.add(new THREE.Group());
        park.position.set(PX, 0.012, 0);
        const yel = new THREE.MeshBasicMaterial({ color: 0xffd166 });
        for (const [w, d, x, z] of [[2, 0.08, 0, -1.1], [2, 0.08, 0, 1.1], [0.08, 2.2, -1, 0], [0.08, 2.2, 1, 0]]) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), yel);
          m.position.set(x, 0.01, z);
          park.add(m);
        }
        const pf = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.16, depthWrite: false }));
        pf.position.y = 0.004;
        park.add(pf);
        const lab = T.label(new V3(PX, 0.05, 1.4), '停車格', { cls: 'acc' });
        const S = T.slime('coral', { scale: 0.65 });
        S.g.position.set(START, 0.01, 0);
        const vArrow = T.add(arrow(0x7dd3fc, { r: 0.04 }));
        const a0 = new V3(), a1 = new V3();
        let x = START, v = 0, grip = 0.15, acc = 16, fric = 6, vmax = 5, ice = false, hold = 0, aSm = 0, ry = 0, bsq = 1, bsv = 0;
        const held = keys(T, ['KeyA', 'KeyD']);
        T.code(`// 每一格（dt 秒）都做一次
let 抓地 = 在冰上 ? {grip} : 1     // 冰面抓不住地
if (按著 A 或 D) {
  v += 方向 * {acc} * 抓地 * dt    // 慢慢加速
} else {
  v *= Math.exp(-{fric} * 抓地 * dt) // 放開：摩擦慢慢煞車
}
v = clamp(v, -{max}, {max})       // 最高速度
x += v * dt`, {
          grip: { value: 0.15, min: 0.05, max: 1, step: 0.05 },
          acc: { value: 16, min: 2, max: 40, step: 1 },
          fric: { value: 6, min: 0, max: 20, step: 0.5 },
          max: { value: 5, min: 1, max: 10, step: 0.5 },
        }, (p) => { grip = p.grip; acc = p.acc; fric = p.fric; vmax = p.max; }, { title: '加速與摩擦（遊戲的你：game.js 的 playerStep）' });
        const paint = () => { trackMat.color.set(ice ? 0xcfeeff : 0x5aa864); trackMat.roughness = ice ? 0.12 : 0.9; trackMat.metalness = ice ? 0.15 : 0; };
        T.choice({ label: '地面', options: [{ v: 'grass', t: '草地' }, { v: 'ice', t: '冰面' }], value: 'grass', on: (g) => { ice = g === 'ice'; paint(); } });
        T.button('回到起點', () => { x = START; v = 0; hold = 0; });
        T.stat('速度', () => `${Math.abs(v).toFixed(2)} m/s`);
        T.stat('停住', () => (hold > 0 ? `${Math.min(hold, 1).toFixed(1)} 秒` : '—'), 'big');
        const bump = (dir, k) => { S.poke(new V3(x + dir * HW, 0.45, 0), clamp(k, 0.2, 1)); bsq = 0.78; bsv = 0; };
        return {
          update(dt) {
            const inp = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
            const v0 = v;
            let rem = dt;
            while (rem > 1e-6) {
              const h = Math.min(rem, 1 / 120), gk = ice ? grip : 1;
              if (inp) v += inp * acc * gk * h;
              else { v *= Math.exp(-fric * gk * h); if (Math.abs(v) < 0.03) v = 0; }
              v = clamp(v, -vmax, vmax);
              x += v * h;
              if (x > X1 - HW) { x = X1 - HW; if (v > 0.8) { bump(1, v / 4); v = -v * 0.3; } else if (v > 0) v = 0; }
              if (x < X0 + HW) { x = X0 + HW; if (v < -0.8) { bump(-1, -v / 4); v = -v * 0.3; } else if (v < 0) v = 0; }
              bsv += ((1 - bsq) * 150 - bsv * 8) * h;
              bsq += bsv * h;
              rem -= h;
            }
            relax(S, dt);
            // 身體：加速時往後仰、煞車時往前傾，臉轉向要去的方向
            if (dt > 0) aSm += ((v - v0) / dt - aSm) * Math.min(1, dt * 12);
            const lean = clamp(-aSm * 0.035, -0.4, 0.4);
            ry += (clamp(v / 3, -1, 1) * 0.6 - ry) * Math.min(1, dt * 6);
            S.g.position.x = x;
            S.g.rotation.y = ry;
            S.lx = lean * Math.cos(ry); S.lz = lean * Math.sin(ry);
            S.sq = clamp(bsq, 0.6, 1.3);
            S.surprise = ice && !inp ? clamp(Math.abs(v) / 3, 0, 0.8) : 0;
            vArrow.set(a0.set(x, 1.15, 0), a1.set(x + v * 0.35, 1.15, 0));
            // 停車格
            const inBox = Math.abs(x - PX) < 0.3 && Math.abs(v) < 0.08 && !inp;
            hold = inBox ? hold + dt : 0;
            const icy = ice && grip <= 0.5;
            lab.set(!inBox ? '停車格' : !ice ? '草地太簡單了，換冰面！' : !icy ? '冰面要夠滑：抓地 ≤ 0.5' : hold >= 1 ? '停好了！' : `停住 ${hold.toFixed(1)} 秒…`);
            if (icy && hold >= 1) T.done();
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'coyote', title: '土狼時間',
      say: '跑出懸崖<b>之後</b>才按跳，照理說已經在空中、跳不起來了。很多遊戲會偷偷多給你一點點時間，叫做<b>土狼時間</b>。（<b>A / D</b> 走、<b>空白鍵</b>跳）',
      task: '把土狼時間調到 <b>0.1 秒以上</b>，跑出邊緣<b>之後</b>才按跳，成功跳過峽谷 <b>3 次</b>',
      fact: '名字來自卡通裡衝出懸崖、過一下才往下掉的威利狼（Wile E. Coyote）。遊戲裡的你也有：離開地面後 0.12 秒內還能跳（game.js 的 <code>P.coy</code>）。',
      studio: { floor: false },
      run(T) {
        const PW = 600, PH = 330, GY = 250, E1 = 235, E2 = 365;
        const P = T.panel({ w: PW, h: PH, place: 'center' });
        const g = P.g, pop = popper();
        const side = (x) => (x < PW / 2 ? 'L' : 'R');
        let coyT = 0, succ = 0, from = 'L', cj = null;
        const R = runner({
          x: 80, y: GY, hw: 16, hh: 26, G: 1900, JV: 620, RUN: 210, VMAX: 1100, minX: 16, maxX: PW - 16,
          rects: [{ x: -60, y: GY, w: E1 + 60, h: 200 }, { x: E2, y: GY, w: PW + 60 - E2, h: 200 }],
          on: {
            leave: () => { from = side(R.x); },
            jump: (j) => {
              if (j.kind !== 'coyote') { from = side(R.x); cj = null; return; }
              cj = { from, ok: coyT >= 0.095 };
              pop.add(`晚了 ${j.late.toFixed(2)} 秒，還是跳起來了！`, '#ffd166', clamp(R.x, 130, PW - 130), R.y - 50);
            },
            miss: (m) => {
              if (m.late >= 0) pop.add(coyT > 0 ? `晚了 ${m.late.toFixed(2)} 秒：太晚了` : `晚了 ${m.late.toFixed(2)} 秒：沒有土狼時間`, '#fb7185', clamp(R.x, 110, PW - 110), R.y - 50);
              else pop.add('在空中不能再跳', '#c4c2e6', clamp(R.x, 80, PW - 80), R.y - 50);
            },
            land: () => {
              if (cj && side(R.x) !== cj.from) {
                if (cj.ok) {
                  succ++;
                  pop.add(`土狼跳成功 ${Math.min(succ, 3)} / 3`, '#6ee7a8', clamp(R.x, 90, PW - 90), R.y - 70);
                  if (succ >= 3) T.done();
                } else pop.add('過去了！不過土狼時間要 0.1 秒以上才算', '#c4c2e6', clamp(R.x, 150, PW - 150), R.y - 70);
              }
              cj = null;
            },
          },
        });
        unfocus(T.slider({ label: '土狼時間', min: 0, max: 0.2, step: 0.01, value: 0, fmt: (v) => v.toFixed(2) + ' 秒', on: (v) => { coyT = v; R.coyT = v; } }));
        T.stat('土狼跳成功', () => `${Math.min(succ, 3)} / 3`, 'big');
        const dirOf = padKeys(T, R);
        const respawn = () => { R.place(from === 'L' ? 70 : PW - 70, GY - 1); cj = null; pop.add('掉下去了！再試一次', '#fb7185', PW / 2, 120); };

        const sky = g.createLinearGradient(0, 0, 0, PH);
        sky.addColorStop(0, '#2a2459'); sky.addColorStop(0.62, '#a4566c'); sky.addColorStop(1, '#f0a35c');
        const pit = g.createLinearGradient(0, GY, 0, PH);
        pit.addColorStop(0, '#3a2234'); pit.addColorStop(1, '#0d0a14');
        const mesa = (x, w, h) => { g.beginPath(); g.moveTo(x, GY); g.lineTo(x + w * 0.12, GY - h); g.lineTo(x + w * 0.88, GY - h); g.lineTo(x + w, GY); g.closePath(); g.fill(); };
        const cliff = (x0, x1) => {
          g.fillStyle = '#b8693f'; g.fillRect(x0, GY, x1 - x0, PH - GY);
          g.fillStyle = '#e09a5f'; g.fillRect(x0, GY, x1 - x0, 7);
          g.strokeStyle = 'rgba(120,60,30,.55)'; g.lineWidth = 2;
          for (const yy of [GY + 30, GY + 56]) { g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke(); }
        };
        const cactus = (x) => {
          g.fillStyle = '#4f8f5a';
          rrect(g, x - 6, GY - 40, 12, 41, 6); g.fill();
          rrect(g, x - 18, GY - 30, 8, 16, 4); g.fill(); g.fillRect(x - 14, GY - 18, 10, 6);
          rrect(g, x + 10, GY - 36, 8, 16, 4); g.fill(); g.fillRect(x + 4, GY - 24, 10, 6);
        };
        function draw() {
          g.fillStyle = sky; g.fillRect(0, 0, PW, PH);
          g.fillStyle = 'rgba(110,52,70,.75)';
          mesa(10, 160, 62); mesa(200, 130, 44); mesa(350, 190, 80); mesa(505, 120, 50);
          g.fillStyle = pit; g.fillRect(E1, GY, E2 - E1, PH - GY);
          cliff(0, E1); cliff(E2, PW);
          cactus(36); cactus(PW - 40);
          // 懸崖邊
          g.setLineDash([4, 5]); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1.5;
          for (const ex of [E1, E2]) { g.beginPath(); g.moveTo(ex, GY - 80); g.lineTo(ex, GY); g.stroke(); }
          g.setLineDash([]);
          slime2d(g, R.x, R.y, 17, '#6ee7a8', { sq: R.sq, look: R.face * 0.7 });
          // 離開邊緣之後：土狼時間倒數條
          if (R.left && !R.ground && R.off < 0.5) {
            const bx = R.x - 26, by = R.y - R.hh - 20, k = coyT > 0 ? R.coy / coyT : 0;
            g.fillStyle = 'rgba(10,10,30,.65)'; rrect(g, bx - 3, by - 3, 58, 12, 5); g.fill();
            if (k > 0) { g.fillStyle = k > 0.35 ? '#ffd166' : '#fb7185'; g.fillRect(bx, by, 52 * k, 6); }
            g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff3d6';
            g.fillText(coyT > 0 ? `土狼時間 ${R.coy.toFixed(2)}` : '沒有土狼時間', R.x, by - 7);
          }
          pop.draw(g);
          g.textAlign = 'left';
          g.font = '12px system-ui'; g.fillStyle = 'rgba(255,255,255,.75)';
          g.fillText('A / D 走　空白鍵 跳', 12, 20);
          g.font = 'bold 13px system-ui'; g.fillStyle = '#ffd166';
          g.fillText(`土狼時間 ${coyT.toFixed(2)} 秒`, 12, 38);
        }
        return {
          update(dt) {
            const dir = dirOf();
            let rem = dt;
            while (rem > 1e-6) { const h = Math.min(rem, 1 / 120); R.step(h, dir); rem -= h; }
            if (R.y - R.hh > PH + 20) respawn();
            pop.step(dt);
            draw();
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'buffer', title: '跳躍緩衝',
      say: '快落地時就先按跳，平常這一下會被<b>吃掉</b>（還沒落地不能跳）。<b>跳躍緩衝</b>把「你按過跳」記住一小段時間，一落地就幫你跳。',
      task: '打開緩衝，<b>連續兔子跳 5 下</b>：每次都在落地<b>前</b>一點點按，一落地馬上彈起來',
      fact: '遊戲裡真的有：按空白鍵只是把 <code>P.jb</code> 設成 0.15（game.js 的 <code>function jump()</code>），接下來 0.15 秒內只要能跳，就會跳。',
      studio: { floor: false },
      run(T) {
        const PW = 600, PH = 330, GY = 190, TOP = 214, TLX = 16, TLW = 568, TW = 2.5, BASE = 286;
        const P = T.panel({ w: PW, h: PH, place: 'center' });
        const g = P.g, pop = popper();
        let bufT = 0, clock = 0, streak = 0, best = 0, last = null, missP = null, msg = null;
        const evs = [], hist = [];
        const note = (text, color) => { msg = { text, color, t: clock }; };
        const R = runner({
          x: 300, y: GY, hw: 16, hh: 26, G: 2300, JV: 650, RUN: 170, VMAX: 1200, minX: 16, maxX: PW - 16,
          rects: [{ x: -60, y: GY, w: PW + 120, h: 60 }],
          on: {
            press: () => {
              if (last && !last.res) { last.res = 'old'; last.end = clock; }
              last = { k: 'press', t: clock, buf: bufT, res: null, end: null };
              evs.push(last);
            },
            jump: (j) => {
              if (last && !last.res) { last.res = j.kind === 'buffer' ? 'ok' : 'now'; last.end = clock; }
              const quick = j.kind === 'buffer' || (j.kind === 'ground' && j.stood < 0.06);
              if (j.kind === 'buffer') note(`按早了 ${j.early.toFixed(2)} 秒 → 緩衝記住了，一落地就跳！`, '#6ee7a8');
              else if (quick) note(`落地後 ${j.stood.toFixed(2)} 秒才按，剛好來得及`, '#7dd3fc');
              if (quick && bufT >= 0.05) {
                streak++;
                best = Math.max(best, streak);
                pop.add(`兔子跳 ${Math.min(streak, 5)}`, '#6ee7a8', clamp(R.x, 60, PW - 60), R.y - 44);
                if (streak >= 5) T.done();
              } else streak = 0;
            },
            miss: () => { if (last && !last.res) { last.res = 'miss'; last.end = clock; } missP = last; },
            expire: () => { if (last && !last.res) { last.res = 'miss'; last.end = clock; } missP = last; },
            land: () => {
              evs.push({ k: 'land', t: clock });
              if (missP && missP.res === 'miss' && clock - missP.t < 0.8) {
                const e = clock - missP.t;
                note(bufT > 0 ? `按早了 ${e.toFixed(2)} 秒，比緩衝 ${bufT.toFixed(2)} 秒還早 → 被吃掉了` : `按早了 ${e.toFixed(2)} 秒 → 沒有緩衝，這一下被吃掉了`, '#fb7185');
                pop.add('按鍵被吃掉了', '#fb7185', clamp(R.x, 70, PW - 70), R.y - 44);
              }
              missP = null;
            },
          },
        });
        unfocus(T.slider({ label: '跳躍緩衝', min: 0, max: 0.2, step: 0.01, value: 0, fmt: (v) => v.toFixed(2) + ' 秒', on: (v) => { bufT = v; R.bufT = v; } }));
        T.stat('連續兔子跳', () => `${Math.min(streak, 5)} / 5`, 'big');
        T.stat('最多', () => `${best} 下`);
        const dirOf = padKeys(T, R);

        const sky = g.createLinearGradient(0, 0, 0, TOP);
        sky.addColorStop(0, '#1d2252'); sky.addColorStop(1, '#3b3f7c');
        const tx = (t) => TLX + ((t - (clock - TW)) / TW) * TLW;
        const legend = [['#ffd166', 'tick', '按下跳'], ['rgba(255,209,102,.55)', 'bar', '緩衝（記住多久）'], ['rgba(110,231,168,.7)', 'bar', '接住了'], ['#6ee7a8', 'dot', '落地'], ['#fb7185', 'x', '被吃掉']];
        function draw() {
          // ---- 上面：小平台 ----
          g.fillStyle = sky; g.fillRect(0, 0, PW, TOP);
          g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(530, 44, 16, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#3b6b48'; g.fillRect(0, GY, PW, TOP - GY);
          g.fillStyle = '#6cc07a'; g.fillRect(0, GY, PW, 6);
          const air = GY - R.y;
          g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(R.x, GY + 3, 18 * Math.max(0.4, 1 - air / 160), 4, 0, 0, Math.PI * 2); g.fill();
          // 緩衝還記得：頭上一條小條
          if (R.buf > 0 && bufT > 0) {
            const k = R.buf / bufT;
            g.fillStyle = 'rgba(10,10,30,.6)'; rrect(g, R.x - 27, R.y - R.hh - 23, 54, 10, 4); g.fill();
            g.fillStyle = '#ffd166'; g.fillRect(R.x - 25, R.y - R.hh - 21, 50 * k, 6);
            g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff3d6';
            g.fillText('記得你按過跳', R.x, R.y - R.hh - 28);
          }
          slime2d(g, R.x, R.y, 17, '#fbbf24', { sq: R.sq, look: R.face * 0.7 });
          pop.draw(g);
          g.textAlign = 'left';
          g.font = '12px system-ui'; g.fillStyle = 'rgba(255,255,255,.75)';
          g.fillText('空白鍵 跳　A / D 走', 12, 20);
          g.font = 'bold 13px system-ui'; g.fillStyle = '#ffd166';
          g.fillText(`跳躍緩衝 ${bufT.toFixed(2)} 秒`, 12, 38);
          // ---- 下面：時間軸（越右邊越新）----
          g.fillStyle = '#121430'; g.fillRect(0, TOP, PW, PH - TOP);
          g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(0, TOP + 0.5); g.lineTo(PW, TOP + 0.5); g.stroke();
          g.save();
          g.beginPath(); g.rect(TLX, TOP + 22, TLW, 86); g.clip();
          g.strokeStyle = 'rgba(255,255,255,.2)';
          g.beginPath(); g.moveTo(TLX, BASE); g.lineTo(TLX + TLW, BASE); g.stroke();
          g.strokeStyle = 'rgba(251,191,36,.75)'; g.lineWidth = 2; g.beginPath();
          hist.forEach((p, i) => { const x = tx(p.t), y = BASE - p.h * 0.45; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
          g.stroke();
          for (const e of evs) {
            const x = tx(e.t);
            if (e.k === 'land') { g.fillStyle = '#6ee7a8'; g.beginPath(); g.arc(x, BASE, 4, 0, Math.PI * 2); g.fill(); continue; }
            if (e.buf > 0) {
              g.fillStyle = e.res === 'ok' ? 'rgba(110,231,168,.7)' : e.res === 'miss' ? 'rgba(169,167,207,.3)' : 'rgba(255,209,102,.55)';
              g.fillRect(x, BASE + 7, (e.buf / TW) * TLW, 8);
            }
            g.strokeStyle = e.res === 'miss' ? '#fb7185' : '#ffd166'; g.lineWidth = 2;
            g.beginPath(); g.moveTo(x, BASE - 42); g.lineTo(x, BASE + 15); g.stroke();
            if (e.res === 'miss') {
              g.beginPath(); g.moveTo(x - 5, BASE - 52); g.lineTo(x + 5, BASE - 42); g.moveTo(x + 5, BASE - 52); g.lineTo(x - 5, BASE - 42); g.stroke();
            }
            if (e.res === 'ok' && e.end != null) {
              const x2 = tx(e.end);
              g.fillStyle = '#6ee7a8'; g.beginPath(); g.moveTo(x2, BASE - 16); g.lineTo(x2 - 6, BASE - 5); g.lineTo(x2 + 6, BASE - 5); g.closePath(); g.fill();
            }
          }
          g.restore();
          // 「現在」
          g.setLineDash([3, 4]); g.strokeStyle = 'rgba(255,255,255,.35)';
          g.beginPath(); g.moveTo(TLX + TLW, TOP + 24); g.lineTo(TLX + TLW, BASE + 18); g.stroke(); g.setLineDash([]);
          g.font = '11px system-ui'; g.textAlign = 'right'; g.fillStyle = '#a9a7cf'; g.fillText('現在', TLX + TLW - 4, TOP + 17);
          // 訊息
          g.textAlign = 'left';
          if (msg && clock - msg.t < 3.5) { g.font = 'bold 13px system-ui'; g.fillStyle = msg.color; g.fillText(msg.text, TLX, TOP + 17); }
          else { g.font = '12px system-ui'; g.fillStyle = '#a9a7cf'; g.fillText('時間軸：越右邊越新', TLX, TOP + 17); }
          // 圖例
          let lx = TLX;
          g.font = '11px system-ui';
          for (const [col, kind, text] of legend) {
            g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 2;
            if (kind === 'tick') { g.beginPath(); g.moveTo(lx + 5, PH - 16); g.lineTo(lx + 5, PH - 4); g.stroke(); }
            else if (kind === 'bar') g.fillRect(lx, PH - 13, 12, 7);
            else if (kind === 'dot') { g.beginPath(); g.arc(lx + 5, PH - 10, 4, 0, Math.PI * 2); g.fill(); }
            else { g.beginPath(); g.moveTo(lx + 1, PH - 15); g.lineTo(lx + 9, PH - 5); g.moveTo(lx + 9, PH - 15); g.lineTo(lx + 1, PH - 5); g.stroke(); }
            g.fillStyle = '#a9a7cf';
            g.fillText(text, lx + 16, PH - 6);
            lx += 16 + g.measureText(text).width + 16;
          }
        }
        return {
          update(dt) {
            const dir = dirOf();
            let rem = dt;
            while (rem > 1e-6) { const h = Math.min(rem, 1 / 120); clock += h; R.step(h, dir); rem -= h; }
            if (R.ground && R.stood > 0.06) streak = 0; // 在地上站太久：連續跳就斷了
            hist.push({ t: clock, h: GY - R.y });
            while (hist.length && hist[0].t < clock - TW - 0.1) hist.shift();
            while (evs.length && evs[0].t < clock - TW - 0.5) evs.shift();
            pop.step(dt);
            draw();
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'varjump', title: '按越久，跳越高',
      say: '點一下是小跳，按住是大跳。祕密只有一行：<b>放開跳</b>的時候如果還在往上衝，就把速度<b>砍掉一部分</b>。（<b>A / D</b> 走、<b>空白鍵</b>跳）',
      task: '兩顆星星都拿到：<b>短跳</b>拿低的（別撞到尖刺）、<b>長跳</b>拿高的',
      fact: '《超級瑪利歐兄弟》（1985）就是按越久跳越高。這個遊戲的你沒有這個設計：起跳速度固定（game.js 的 playerStep 裡是 7.2），按多久都跳一樣高。',
      studio: { cam: [-0.3, 2.8, 11], target: [-0.3, 1.8, 0], orbit: { rotate: false, zoom: false } },
      run(T) {
        // 物理用 y 往下（跟 2D 畫布一樣，單位是公尺），畫的時候 高度 = -y
        const SPK = { x: 1.2, y: -2.61, w: 2.8, h: 0.52, spike: true };
        const LOW = { x: 2.6, h: 1.36 }, HIGH = { x: -1.6, h: 3.09 }, SR = 0.22, START = -3.4;
        let gotLow = false, gotHigh = false, lowTouch = false, hurt = false, ouchT = 0, clock = 0, pressAt = 0, holdDur = null;
        let maxRise = 0, markT = 0, trailT = 0, ti = 0, ry = 0;
        const R = runner({
          x: START, y: 0, hw: 0.5, hh: 0.62, G: 26, JV: 11.63, RUN: 4.2, VMAX: 20, minX: -4.5, maxX: 4.7,
          rects: [{ x: -20, y: 0, w: 40, h: 2 }, SPK],
          on: {
            press: () => { pressAt = clock; },
            jump: () => { hurt = false; lowTouch = false; maxRise = 0; for (const d of trail) d.visible = false; ti = 0; trailT = 0; mark(1); },
            cut: () => mark(5),
            spike: () => {
              if (ouchT > 0.5) return;
              hurt = true; ouchT = 0.9;
              R.vy = Math.max(R.vy, 3.5); R.rising = false;
              S.poke(new V3(R.x, Math.max(0, -R.y) + 0.6, 0.25), 0.8);
              if (lowTouch) { lowTouch = false; T.toast('撞到尖刺了！這次的低星星不算', 1600); }
            },
            land: () => {
              if (lowTouch && !hurt && !gotLow) {
                gotLow = true; starLow.visible = false; labLow.set('✓ 低的星星');
                T.toast('短跳拿到低的星星！', 1400);
                check();
              }
              lowTouch = false;
            },
          },
        });
        const c = T.code(`// 按下空白鍵：起跳
if (按下 && 在地上) vy = 起跳速度

// 放開空白鍵：如果還在往上衝，
// 速度只留下 {cut} 倍
if (放開 && vy > 0) vy = vy * {cut}

// 每一格：重力把速度往下拉
vy = vy - 重力 * dt
y  = y + vy * dt`, { cut: { value: 1, min: 0.1, max: 1, step: 0.05 } }, (p) => { R.cut = p.cut; }, { title: '可變跳躍高度：放開時砍速度' });
        function mark(i) { c.mark(i); markT = 0.6; }
        const check = () => { if (gotLow && gotHigh) T.done(); };

        // 場景：地板用教室的地板（y = 0），兩邊木箱當牆
        for (const cx of [-5.4, 5.6]) { const b = T.add(crate(0.8)); b.position.set(cx, 0, 0); }
        const slab = T.add(new THREE.Mesh(new THREE.BoxGeometry(SPK.w, 0.26, 1.4), std(0x4b4f6b, { roughness: 0.7 })));
        slab.position.set(SPK.x + SPK.w / 2, 2.48, 0); // 底面 2.35、頂面 2.61
        slab.castShadow = true;
        const spikeGeo = new THREE.ConeGeometry(0.13, 0.26, 10).rotateX(Math.PI); // 尖端朝下：2.35 → 2.09
        const spikeMat = std(0xc7cede, { metalness: 0.6, roughness: 0.3 });
        for (let i = 0; i < 10; i++) for (const z of [-0.35, 0.35]) { const m = T.add(new THREE.Mesh(spikeGeo, spikeMat)); m.position.set(SPK.x + 0.14 + i * 0.28, 2.22, z); }
        const shape = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? SR * 0.48 : SR * 1.1;
          if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        shape.closePath();
        const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).translate(0, 0, -0.04);
        const starMat = std(0xffd166, { emissive: 0xffb020, emissiveIntensity: 0.6, roughness: 0.35 });
        const starLow = T.add(new THREE.Mesh(starGeo, starMat)), starHigh = T.add(new THREE.Mesh(starGeo, starMat));
        starLow.position.set(LOW.x, LOW.h, 0); starHigh.position.set(HIGH.x, HIGH.h, 0);
        const labLow = T.label(new V3(LOW.x + 0.85, LOW.h - 0.1, 0), '低的星星', { cls: 'acc' });
        const labHigh = T.label(new V3(HIGH.x, HIGH.h + 0.4, 0), '高的星星', { cls: 'acc' });
        // 這一跳的軌跡（小點）
        const dotGeo = new THREE.SphereGeometry(0.05, 8, 6), dotMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.75 });
        const trail = [];
        for (let i = 0; i < 40; i++) { const m = T.add(new THREE.Mesh(dotGeo, dotMat)); m.visible = false; trail.push(m); }
        const S = T.slime('honey', { scale: 0.55 });
        S.g.position.set(START, 0, 0);
        const ouch = T.label(() => S.g.position.clone().setY(S.lift + 1), '好痛！跳太高了', { cls: 'hot' });
        ouch.show(false);

        const dirOf = padKeys(T, R, () => { holdDur = clock - pressAt; });
        const reset = () => {
          gotLow = gotHigh = lowTouch = false;
          starLow.visible = starHigh.visible = true;
          labLow.set('低的星星'); labHigh.set('高的星星');
          R.place(START, -0.01);
        };
        btn(T, '倍率 1', () => c.set('cut', 1));
        btn(T, '倍率 0.4', () => c.set('cut', 0.4));
        btn(T, '重來', reset);
        T.stat('這一跳按住', () => (holdDur == null ? '—' : `${holdDur.toFixed(2)} 秒`));
        T.stat('跳多高', () => `${maxRise.toFixed(2)} m`, 'big');

        // 星星碰到史萊姆的身體（方塊）了嗎
        const touch = (st, rise) => {
          const cx = clamp(st.x, R.x - R.hw, R.x + R.hw), cy = clamp(st.h, rise, rise + R.hh);
          return (cx - st.x) ** 2 + (cy - st.h) ** 2 < SR * SR;
        };
        return {
          update(dt, t) {
            clock += dt;
            const dir = dirOf();
            let rem = dt;
            while (rem > 1e-6) {
              const h = Math.min(rem, 1 / 120);
              R.step(h, dir);
              const rise = Math.max(0, -R.y);
              if (!R.ground) {
                maxRise = Math.max(maxRise, rise);
                if (!gotLow && !lowTouch && !hurt && touch(LOW, rise)) lowTouch = true;
                if (!gotHigh && touch(HIGH, rise)) {
                  gotHigh = true; starHigh.visible = false; labHigh.set('✓ 高的星星');
                  T.toast('長跳拿到高的星星！', 1400);
                  check();
                }
              }
              rem -= h;
            }
            const rise = Math.max(0, -R.y);
            S.g.position.set(R.x, 0, 0);
            S.lift = rise;
            S.sq = R.sq;
            ry += ((dir ? dir * 0.55 : 0) - ry) * Math.min(1, dt * 8);
            S.g.rotation.y = ry;
            ouchT = Math.max(0, ouchT - dt);
            ouch.show(ouchT > 0);
            S.surprise = ouchT > 0 ? 1 : R.ground ? 0 : 0.35;
            relax(S, dt);
            // 軌跡
            if (!R.ground) {
              trailT += dt;
              if (trailT >= 0.03 && ti < trail.length) { trailT = 0; trail[ti].position.set(R.x, rise + 0.35, 0); trail[ti].visible = true; ti++; }
            }
            starLow.rotation.y = t * (lowTouch ? 7 : 1.6);
            starLow.scale.setScalar(lowTouch ? 1.35 : 1);
            starHigh.rotation.y = t * 1.6 + 1;
            if (markT > 0) { markT -= dt; if (markT <= 0) c.mark(null); }
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'camfollow', title: '相機跟隨：死區與平滑',
      say: '世界比螢幕大，相機要跟著史萊姆走。<b>黏死</b>、<b>平滑</b>（每秒追上一部分）、<b>死區＋平滑</b>（史萊姆在中間的框裡，相機就不動），用 <b>W A S D</b> 走走看。',
      task: '用「<b>死區＋平滑</b>」收集散在世界各地的 <b>5 團凝膠</b>（右下角的小地圖看得到在哪）',
      fact: '遊戲是第一人稱，鏡頭也有平滑：走上台階時，鏡頭高度每一格只追上 dt × 18 的比例（game.js 的 <code>P.camY</code>），不會一格一格跳。',
      studio: { floor: false },
      run(T) {
        const VW = 600, VH = 330, WW = 1800, WH = 1100, SPD = 300;
        const P = T.panel({ w: VW, h: VH, place: 'center' });
        const g = P.g, pop = popper();
        const rand = rng(424242);
        const ponds = [{ x: 520, y: 380, rx: 120, ry: 70 }, { x: 1250, y: 720, rx: 150, ry: 85 }, { x: 1420, y: 270, rx: 90, ry: 55 }];
        const wet = (x, y, m) => ponds.some((p) => ((x - p.x) / (p.rx + m)) ** 2 + ((y - p.y) / (p.ry + m)) ** 2 < 1);
        const scatter = (n, m) => {
          const out = [];
          for (let i = 0; i < n * 20 && out.length < n; i++) {
            const x = 40 + rand() * (WW - 80), y = 40 + rand() * (WH - 80);
            if (!wet(x, y, m)) out.push({ x, y, s: 0.7 + rand() * 0.6, c: rand() });
          }
          return out;
        };
        const trees = scatter(80, 40).sort((a, b) => a.y - b.y), rocks = scatter(45, 20), flowers = scatter(220, 6);
        const gels = [[200, 170], [1600, 160], [1620, 960], [230, 950], [880, 130]].map(([x, y]) => ({ x, y, got: false, wait: 0 }));
        const pl = { x: 900, y: 580, vx: 0, vy: 0, ph: 0, hop: 0, face: 1 };
        const cam = { x: 900, y: 580 };
        let mode = 'lock', k = 4, dz = 0.4, got = 0, hintT = 0, clock = 0;
        const NAME = { lock: '黏死', smooth: '平滑', dead: '死區＋平滑' };
        T.choice({ label: '相機', options: [{ v: 'lock', t: '黏死' }, { v: 'smooth', t: '平滑' }, { v: 'dead', t: '死區＋平滑' }], value: 'lock', on: (v) => { mode = v; } });
        unfocus(T.slider({ label: '追上速度 k', min: 0.5, max: 15, step: 0.5, value: 4, on: (v) => { k = v; } }));
        unfocus(T.slider({ label: '死區大小', min: 0.1, max: 0.7, step: 0.05, value: 0.4, fmt: (v) => Math.round(v * 100) + '%', on: (v) => { dz = v; } }));
        T.stat('凝膠', () => `${got} / 5`, 'big');
        const held = keys(T, ['KeyW', 'KeyA', 'KeyS', 'KeyD']);
        // 不是死區模式時收到的凝膠：跑到別的地方去
        const relocate = (j) => {
          for (let i = 0; i < 40; i++) {
            const x = 80 + Math.random() * (WW - 160), y = 80 + Math.random() * (WH - 160);
            if (!wet(x, y, 24) && Math.hypot(x - pl.x, y - pl.y) > 450) { j.x = x; j.y = y; return; }
          }
        };

        function minimap() {
          const s = 0.08, mw = WW * s, mh = WH * s, mx = VW - mw - 10, my = VH - mh - 10;
          g.fillStyle = 'rgba(10,12,30,.85)'; rrect(g, mx - 5, my - 18, mw + 10, mh + 23, 8); g.fill();
          g.font = '10px system-ui'; g.textAlign = 'left'; g.fillStyle = '#a9a7cf'; g.fillText('小地圖', mx, my - 6);
          g.fillStyle = '#2f5e3b'; g.fillRect(mx, my, mw, mh);
          g.fillStyle = '#2b6a96';
          for (const p of ponds) { g.beginPath(); g.ellipse(mx + p.x * s, my + p.y * s, p.rx * s, p.ry * s, 0, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#ffd166';
          for (const j of gels) if (!j.got && j.wait <= 0) { g.beginPath(); g.arc(mx + j.x * s, my + j.y * s, 2.6, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#7dd3fc'; g.beginPath(); g.arc(mx + pl.x * s, my + pl.y * s, 3, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#ffd166'; g.lineWidth = 1.5;
          g.strokeRect(mx + (cam.x - VW / 2) * s, my + (cam.y - VH / 2) * s, VW * s, VH * s);
          if (mode === 'dead') {
            g.setLineDash([3, 3]); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1;
            g.strokeRect(mx + (cam.x - (VW * dz) / 2) * s, my + (cam.y - (VH * dz) / 2) * s, VW * dz * s, VH * dz * s);
            g.setLineDash([]);
          }
        }
        function draw(fx, fy) {
          P.clear('#0d0f24');
          const ox = VW / 2 - cam.x, oy = VH / 2 - cam.y;
          const vis = (x, y, m) => x + ox > -m && x + ox < VW + m && y + oy > -m && y + oy < VH + m;
          g.save();
          g.translate(ox, oy);
          g.fillStyle = '#3f7f4e'; g.fillRect(0, 0, WW, WH);
          // 格線：看得出畫面在動
          g.strokeStyle = 'rgba(0,0,0,.09)'; g.lineWidth = 2; g.beginPath();
          for (let x = 0; x <= WW; x += 100) { g.moveTo(x, 0); g.lineTo(x, WH); }
          for (let y = 0; y <= WH; y += 100) { g.moveTo(0, y); g.lineTo(WW, y); }
          g.stroke();
          for (const p of ponds) {
            g.fillStyle = '#2b6a96'; g.beginPath(); g.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.ellipse(p.x - p.rx * 0.25, p.y - p.ry * 0.3, p.rx * 0.4, p.ry * 0.18, 0, 0, Math.PI * 2); g.fill();
          }
          for (const f of flowers) {
            if (!vis(f.x, f.y, 10)) continue;
            g.fillStyle = f.c < 0.33 ? '#fde68a' : f.c < 0.66 ? '#f9a8d4' : '#e0e7ff';
            g.beginPath(); g.arc(f.x, f.y, 2.5 * f.s, 0, Math.PI * 2); g.fill();
          }
          for (const r of rocks) {
            if (!vis(r.x, r.y, 30)) continue;
            g.fillStyle = '#7c8396'; g.beginPath(); g.ellipse(r.x, r.y, 14 * r.s, 10 * r.s, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(r.x - 4 * r.s, r.y - 3 * r.s, 5 * r.s, 3 * r.s, 0, 0, Math.PI * 2); g.fill();
          }
          for (const tr of trees) {
            if (!vis(tr.x, tr.y, 50)) continue;
            const r0 = 24 * tr.s;
            g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(tr.x + 6, tr.y + 8, r0, r0 * 0.55, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = tr.c < 0.5 ? '#2f6b3d' : '#3a7d46'; g.beginPath(); g.arc(tr.x, tr.y - 6, r0, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(tr.x - r0 * 0.3, tr.y - 6 - r0 * 0.3, r0 * 0.45, 0, Math.PI * 2); g.fill();
          }
          for (const j of gels) {
            if (j.got || j.wait > 0 || !vis(j.x, j.y, 30)) continue;
            const b = Math.sin(clock * 4 + j.x) * 3;
            g.fillStyle = 'rgba(255,209,102,.25)'; g.beginPath(); g.arc(j.x, j.y, 20, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#ffd166'; g.beginPath(); g.ellipse(j.x, j.y - 4 + b, 11, 9, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(j.x - 4, j.y - 8 + b, 3, 0, Math.PI * 2); g.fill();
          }
          g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(pl.x, pl.y + 2, 16, 6, 0, 0, Math.PI * 2); g.fill();
          slime2d(g, pl.x, pl.y - pl.hop, 15, '#7dd3fc', { look: pl.face * 0.6 });
          g.restore();
          // 死區（螢幕中間的框）
          if (mode === 'dead') {
            const bw = VW * dz, bh = VH * dz;
            g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5;
            g.strokeRect(VW / 2 - bw / 2, VH / 2 - bh / 2, bw, bh); g.setLineDash([]);
            g.font = '11px system-ui'; g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.8)';
            g.fillText('死區', VW / 2 - bw / 2 + 4, VH / 2 - bh / 2 + 13);
          }
          // 平滑：相機看的點和史萊姆之間的落後
          if (mode === 'smooth') {
            g.strokeStyle = 'rgba(255,209,102,.6)'; g.lineWidth = 1.5;
            g.beginPath(); g.moveTo(VW / 2, VH / 2); g.lineTo(fx + ox, fy + oy); g.stroke();
          }
          // 畫面中心（相機看的點）
          g.strokeStyle = 'rgba(255,209,102,.9)'; g.lineWidth = 1.5; g.beginPath();
          g.moveTo(VW / 2 - 7, VH / 2); g.lineTo(VW / 2 + 7, VH / 2); g.moveTo(VW / 2, VH / 2 - 7); g.lineTo(VW / 2, VH / 2 + 7);
          g.stroke();
          g.fillStyle = 'rgba(10,12,30,.6)'; rrect(g, 6, 6, 158, 42, 8); g.fill();
          g.textAlign = 'left';
          g.font = 'bold 13px system-ui'; g.fillStyle = '#fff'; g.fillText(`相機：${NAME[mode]}`, 14, 23);
          g.font = '12px system-ui'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('W A S D 走', 14, 40);
          pop.draw(g);
          minimap();
        }
        return {
          update(dt) {
            clock += dt;
            // 史萊姆：走路時一蹦一蹦（畫面上往上跳）
            const ix = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0), iy = (held.has('KeyS') ? 1 : 0) - (held.has('KeyW') ? 1 : 0);
            const il = Math.hypot(ix, iy) || 1, a = 1 - Math.exp(-14 * dt);
            pl.vx += ((ix / il) * SPD - pl.vx) * a;
            pl.vy += ((iy / il) * SPD - pl.vy) * a;
            pl.x = clamp(pl.x + pl.vx * dt, 24, WW - 24);
            pl.y = clamp(pl.y + pl.vy * dt, 30, WH - 20);
            if (ix) pl.face = ix;
            if (Math.hypot(pl.vx, pl.vy) > 30) { pl.ph += dt * 11; pl.hop = Math.abs(Math.sin(pl.ph)) * 16; } else { pl.hop *= Math.exp(-12 * dt); pl.ph = 0; }
            const fx = pl.x, fy = pl.y - pl.hop; // 相機要跟的點：畫面上看到的史萊姆
            // 相機
            if (mode === 'lock') { cam.x = fx; cam.y = fy; }
            else {
              let tx = fx, ty = fy;
              if (mode === 'dead') {
                const bx = (VW * dz) / 2, by = (VH * dz) / 2, dx = fx - cam.x, dy = fy - cam.y;
                tx = dx > bx ? fx - bx : dx < -bx ? fx + bx : cam.x;
                ty = dy > by ? fy - by : dy < -by ? fy + by : cam.y;
              }
              const s = 1 - Math.exp(-k * dt); // 每一格追上這個比例
              cam.x += (tx - cam.x) * s;
              cam.y += (ty - cam.y) * s;
            }
            cam.x = clamp(cam.x, VW / 2, WW - VW / 2);
            cam.y = clamp(cam.y, VH / 2, WH - VH / 2);
            // 凝膠
            hintT -= dt;
            for (const j of gels) {
              if (j.got) continue;
              if (j.wait > 0) { j.wait -= dt; continue; }
              if (Math.hypot(j.x - pl.x, j.y - pl.y) >= 34) continue;
              if (mode === 'dead') {
                j.got = true; got++;
                pop.add(`+1 凝膠（${got} / 5）`, '#ffd166', clamp(VW / 2 + j.x - cam.x, 90, VW - 90), clamp(VH / 2 + j.y - cam.y - 30, 40, VH - 20));
                if (got >= 5) T.done();
              } else {
                relocate(j); j.wait = 0.8;
                if (hintT <= 0) { T.toast('要用「死區＋平滑」收集才算喔（凝膠跑到別的地方了）', 2000); hintT = 2.5; }
              }
            }
            pop.step(dt);
            draw(fx, fy);
          },
        };
      },
    },
    // ------------------------------------------------------------ 06
    {
      id: 'shake', title: '畫面震動',
      say: '震動不要直接亂搖：先記一個 <b>trauma</b>（受到多大衝擊，0～1），它會慢慢變小；真正的晃動量是 <b>trauma 的次方</b>。按按鈕讓大史萊姆跺腳。',
      task: '把次方改成 <b>2</b>，再各按一次<b>小震</b>和<b>大震</b>，比比看差多少',
      fact: 'trauma 的做法來自 Squirrel Eiserloh 在 GDC 2016 的演講〈Juicing Your Cameras With Math〉。遊戲的產線切捏捏時也會震（game.js 的 <code>W.shake</code>），不過用的是亂數。',
      studio: { cam: [0, 3.2, 10], target: [0, 1, 0] },
      run(T) {
        const TARGET = new V3(0, 1, 0), BX = -1.4; // TARGET 跟 studio 的 target 一樣
        const big = T.slime('obsid', { scale: 1.5 });
        big.g.position.set(BX, 0, 0);
        const smalls = [['salt', -3.6, 1.0], ['honey', 0.9, 1.2], ['ice', 0.6, -1.7], ['coral', -3.4, -1.8]].map(([id, x, z]) => {
          const r = T.slime(id, { scale: 0.42 });
          r.g.position.set(x, 0, z);
          r.g.rotation.y = rnd(-0.4, 0.4);
          return { r, y: 0, vy: 0, sq: 1, sv: 0 };
        });
        for (const [x, z] of [[-4.4, -3.4], [1.5, -3.2]]) { const tr = T.add(tree(1.8)); tr.position.set(x, 0, z); }
        const box = T.add(crate(0.7));
        box.position.set(-0.2, 0, -2.6);
        box.rotation.y = 0.4;
        const wave = T.add(ring(1, 0xffd166, { inner: 0.86, opacity: 0 }));
        wave.position.set(BX, 0.02, 0);
        const P = T.panel({ w: 300, h: 150, place: 'right' });
        let trauma = 0, shake = 0, decay = 0.8, pow = 1, smooth = true, move = 0.25, roll = 3;
        let st = 'idle', stT = 0, y = 0, vy = 0, sq = 1, sv = 0, power = 0, queued = 0, waveT = 9, gS = false, gB = false, acc = 0;
        const hT = [], hS = [];
        const cam = T.camera, off = new V3(), ax = new V3(), ay = new V3();
        T.onDispose(() => { cam.position.sub(off); off.set(0, 0, 0); });
        T.code(`// 跺腳、被打到：只加 trauma（最多到 1）
trauma = Math.min(1, trauma + 力道)   // 小震 0.3、大震 0.7

// 每一格
trauma = Math.max(0, trauma - {decay} * dt)  // 慢慢消失
let shake = trauma ** {pow}                  // 晃動量
const 平滑 = {smooth}   // true：平滑雜訊　false：每格亂數
let n = (i) => 平滑 ? 雜訊(t * 16, i) : 亂數()  // -1 ～ 1
相機.x   += {move} * shake * n(1)
相機.y   += {move} * shake * n(2)
相機.翻滾 = {roll} * shake * n(3)   // 度`, {
          decay: { value: 0.8, min: 0.1, max: 3, step: 0.1 },
          pow: { value: 1, options: [1, 2] },
          smooth: { value: true, type: 'bool' },
          move: { value: 0.25, min: 0, max: 0.8, step: 0.01 },
          roll: { value: 3, min: 0, max: 12, step: 0.5 },
        }, (p) => { decay = p.decay; pow = p.pow; smooth = p.smooth; move = p.move; roll = p.roll; }, { title: 'trauma 震動（Squirrel Eiserloh，GDC 2016）' });
        const stomp = (p) => { if (st !== 'idle') { queued = p; return; } st = 'crouch'; stT = 0; power = p; };
        T.button('小震 +0.3', () => stomp(0.3));
        T.button('大震 +0.7', () => stomp(0.7), 'hot');
        T.stat('trauma', () => trauma.toFixed(2));
        T.stat('晃動量', () => shake.toFixed(2), 'big');
        const land = () => {
          trauma = Math.min(1, trauma + power);
          sq = 0.55; sv = 0; waveT = 0;
          big.poke(new V3(BX, 1.2, 1.3), 0.8);
          for (const s of smalls) if (s.y <= 0.001) s.vy = 1.6 + power * 4.2 + rnd(-0.3, 0.3);
          thump(T, power);
          if (pow === 2) { if (power < 0.5) gS = true; else gB = true; if (gS && gB) T.done(); }
          if (queued) { const q = queued; queued = 0; stomp(q); }
        };
        const step = (h) => {
          let target = 1;
          if (st === 'crouch') { stT += h; target = 0.72; if (stT > 0.16) { st = 'air'; vy = power > 0.5 ? 7 : 4; sq = 1.3; } }
          else if (st === 'air') {
            vy -= 22 * h; y += vy * h;
            target = 1 + clamp(vy / 7, -0.3, 0.3) * 0.5;
            if (y <= 0) { y = 0; vy = 0; st = 'idle'; land(); }
          }
          sv += ((target - sq) * 150 - sv * 9) * h;
          sq = clamp(sq + sv * h, 0.5, 1.5);
          for (const s of smalls) {
            if (s.y > 0 || s.vy > 0) { s.vy -= 18 * h; s.y += s.vy * h; if (s.y <= 0) { s.y = 0; s.vy = 0; s.sq = 0.7; s.sv = 0; } }
            s.sv += ((1 - s.sq) * 200 - s.sv * 10) * h;
            s.sq = clamp(s.sq + s.sv * h, 0.5, 1.5);
          }
        };
        const graph = () => {
          const g = P.g, w = P.w, h = P.h, pad = 12, N = 240;
          P.clear('#161834');
          const yy = (v) => h - pad - v * (h - pad * 2 - 12);
          g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
          for (const v of [0, 0.25, 0.5, 0.75, 1]) { g.beginPath(); g.moveTo(0, yy(v)); g.lineTo(w, yy(v)); g.stroke(); }
          const curve = (arr, col) => {
            g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath();
            arr.forEach((v, i) => { const x = w - ((arr.length - 1 - i) / N) * w; if (i) g.lineTo(x, yy(v)); else g.moveTo(x, yy(v)); });
            g.stroke();
          };
          curve(hT, '#ffd166');
          curve(hS, '#fb7185');
          g.font = '11px system-ui'; g.textAlign = 'left';
          g.fillStyle = '#ffd166'; g.fillText('trauma', 8, 14);
          g.fillStyle = '#fb7185'; g.fillText(`晃動量 = trauma^${pow}`, 62, 14);
        };
        return {
          update(dt, t) {
            let rem = dt;
            while (rem > 1e-6) { const h = Math.min(rem, 1 / 120); step(h); rem -= h; }
            big.lift = y; big.sq = sq; big.surprise = st === 'air' ? 0.5 : 0;
            relax(big, dt);
            for (const s of smalls) { s.r.lift = s.y; s.r.sq = s.sq; s.r.surprise = clamp(s.y * 2, 0, 1); }
            // 地上的震波
            waveT += dt;
            const wk = Math.min(1, waveT / 0.55);
            wave.scale.setScalar(1 + wk * 4.5 * (0.4 + power));
            wave.material.opacity = waveT < 0.55 ? (1 - wk) * 0.8 : 0;
            // trauma → 晃動量 → 相機
            trauma = Math.max(0, trauma - decay * dt);
            shake = Math.pow(trauma, pow);
            const n = (i) => (smooth ? clamp((noise2(t * 16, i * 31.7, 5) * 2 - 1) * 1.8, -1, 1) : Math.random() * 2 - 1);
            cam.position.sub(off); // 先拿掉上一格加上去的偏移（軌道相機每格從現在的位置接著算）
            cam.lookAt(TARGET);
            ax.set(1, 0, 0).applyQuaternion(cam.quaternion);
            ay.set(0, 1, 0).applyQuaternion(cam.quaternion);
            off.copy(ax).multiplyScalar(move * shake * n(1)).addScaledVector(ay, move * shake * n(2));
            cam.position.add(off);
            cam.rotateZ(THREE.MathUtils.degToRad(roll * shake * n(3)));
            // 曲線（每秒 60 個點）
            acc += dt;
            while (acc >= 1 / 60) {
              acc -= 1 / 60;
              hT.push(trauma); hS.push(shake);
              if (hT.length > 240) { hT.shift(); hS.shift(); }
            }
            graph();
          },
        };
      },
    },
    // ------------------------------------------------------------ 07
    {
      id: 'hitstop', title: '打擊停頓',
      say: '打到東西的那一瞬間，讓整個畫面<b>停住一下下</b>（幾十毫秒），打擊就會變「重」。點史萊姆捏一下，比比看有停頓和沒停頓。',
      task: '用 <b>0 ms</b> 和 <b>60 ms 以上</b>各捏一下，再回答下面跑出來的問題',
      fact: '遊戲裡真的有：捏到收成的那一下，<code>W.hitstop</code> = 0.09 秒，這段時間史萊姆只用 0.06 倍速動（game.js 的 showStep）；產線切捏捏時也會停 0.07 秒。',
      studio: { cam: [0.4, 2.7, 7.6], target: [0.4, 0.85, 0] },
      run(T) {
        const S = T.slime('coral', { scale: 1.3 });
        S.g.position.set(0.4, 0, 0);
        const mat = S.body ? S.body.material : null;
        const bg = [['grass', -2.4, -2.6], ['salt', 0.9, -3.2], ['honey', 3.4, -2.4]].map(([id, x, z], i) => {
          const r = T.slime(id, { scale: 0.42 });
          r.g.position.set(x, 0, z);
          return { r, y: 0.1 * i, vy: 1.5 + i * 1.2, sq: 1, sv: 0 };
        });
        // 黏液噴出來（固定 40 顆輪流用）
        const gooGeo = new THREE.SphereGeometry(0.075, 10, 8), gooMat = std(S.sp.color, { roughness: 0.25 });
        const goo = [];
        for (let i = 0; i < 40; i++) { const m = T.add(new THREE.Mesh(gooGeo, gooMat)); m.visible = false; m.castShadow = true; goo.push({ m, v: new V3(), life: 0 }); }
        const center = new V3();
        let gi = 0, ms = 0, slow = 0.06, stop = 0, flash = 0, sq = 1, sv = 0, ripT = 9, count = 0, last = '—', got0 = false, got60 = false, asked = false;
        T.onDispose(() => { if (mat && mat.emissive) mat.emissive.setScalar(0); });
        const c = T.code(`// 捏下去的那一刻
停頓 = {ms} / 1000      // 毫秒換成秒
閃白 = 1

// 每一格
if (停頓 > 0) {
  停頓 -= dt
  dt = dt * {slow}       // 整個世界幾乎停住
}
史萊姆.動(dt)            // 彈簧、漣漪、黏液
背景.動(dt)`, {
          ms: { value: 0, min: 0, max: 150, step: 10 },
          slow: { value: 0.06, min: 0, max: 1, step: 0.01 },
        }, (p) => { ms = p.ms; slow = p.slow; }, { title: 'game.js · showStep（W.hitstop）' });
        const pinch = (pt) => {
          stop = ms / 1000;
          flash = ms > 0 ? 1 : 0;
          S.poke(pt, 1.2); ripT = 0;
          sq = 0.62; sv = 0;
          S.g.getWorldPosition(center);
          center.y += 0.8;
          for (let i = 0; i < 12; i++) {
            const p = goo[gi];
            gi = (gi + 1) % goo.length;
            p.m.position.copy(pt);
            p.v.copy(pt).sub(center).normalize().multiplyScalar(rnd(1.6, 3.4));
            p.v.x += rnd(-1, 1); p.v.y += rnd(1, 2.6); p.v.z += rnd(-1, 1);
            p.life = rnd(0.7, 1.1);
            p.m.visible = true;
            p.m.scale.setScalar(1);
          }
          thump(T, 1);
          count++;
          last = `${ms} ms`;
          if (ms === 0) got0 = true;
          if (ms >= 60) got60 = true;
          if (got0 && got60 && !asked) {
            asked = true;
            T.quiz({ q: '哪一下比較「有力」？', options: ['0 ms 那一下', '有停頓的那一下', '差不多'], answer: 1, why: '停頓讓眼睛來得及看清楚「撞到」的那一瞬間，大腦就覺得比較重、比較痛。' });
            T.toast('下面出現一個問題', 1800);
          }
        };
        T.click([S.g], (hit) => { if (hit && hit.point) pinch(hit.point); });
        T.button('0 ms', () => c.set('ms', 0));
        T.button('90 ms（遊戲用的）', () => c.set('ms', 90));
        T.stat('捏了', () => `${count} 下`);
        T.stat('上一下', () => last, 'big');
        return {
          update(dt) {
            // 停頓中：這一格的時間只剩 slow 倍
            let sdt = dt;
            if (stop > 0) { stop -= dt; sdt = dt * slow; flash = 1; } else flash = Math.max(0, flash - dt * 10);
            if (mat && mat.emissive) mat.emissive.setScalar(flash * 0.85);
            let rem = sdt;
            while (rem > 1e-7) {
              const h = Math.min(rem, 1 / 120);
              sv += ((1 - sq) * 170 - sv * 9) * h;
              sq += sv * h;
              for (const b of bg) {
                b.vy -= 14 * h; b.y += b.vy * h;
                if (b.y <= 0) { b.y = 0; b.vy = 4.2; b.sq = 0.72; b.sv = 0; }
                b.sv += ((1 - b.sq) * 200 - b.sv * 10) * h;
                b.sq += b.sv * h;
              }
              rem -= h;
            }
            relax(S, sdt);
            S.sq = clamp(sq, 0.5, 1.5);
            S.surprise = clamp((1 - sq) * 3, 0, 1);
            ripT += sdt;
            S.rip = ripT - dt; // 史萊姆每格會自己 rip += dt，這裡先扣掉：漣漪也跟著停頓
            for (const b of bg) { b.r.lift = b.y; b.r.sq = clamp(b.sq, 0.6, 1.4); }
            for (const p of goo) {
              if (p.life <= 0) continue;
              p.life -= sdt;
              p.v.y -= 9.8 * sdt;
              p.m.position.addScaledVector(p.v, sdt);
              if (p.m.position.y < 0.06) { p.m.position.y = 0.06; p.v.multiplyScalar(0.3); p.v.y = 0; }
              if (p.life <= 0) p.m.visible = false; else p.m.scale.setScalar(Math.min(1, p.life * 2.5));
            }
          },
        };
      },
    },
  ]);
})();

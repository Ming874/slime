'use strict';
/* ===== 第 1 章 軟Q的秘密：遊戲裡真正的史萊姆（public/game/game.js 的 slimeMesh 與 SL_DEFORM 著色器）=====
   這一章的史萊姆都是遊戲本身的模型；改的數字（sq、dent、rip、表情）就是遊戲每一格寫進著色器的那幾個。 */
(() => {
  const { clamp, lerp, rnd, ring, arrow2d, rrect } = TEACH.lib;

  // 2D 小圖：畫一條隨時間的曲線（最近 n 個值），中間一條基準線
  function plot(P, vals, o = {}) {
    const g = P.g, w = P.w, h = P.h, pad = 14, lo = o.lo ?? 0.4, hi = o.hi ?? 1.6;
    P.clear('#161834');
    const y = (v) => pad + (1 - (v - lo) / (hi - lo)) * (h - pad * 2);
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
    for (let v = Math.ceil(lo * 10) / 10; v <= hi; v += 0.2) { g.beginPath(); g.moveTo(0, y(v)); g.lineTo(w, y(v)); g.stroke(); }
    g.strokeStyle = 'rgba(110,231,168,.7)'; g.setLineDash([5, 5]);
    g.beginPath(); g.moveTo(0, y(1)); g.lineTo(w, y(1)); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#a9a7cf'; g.font = '11px system-ui'; g.fillText(o.label || '高度 sq', 8, 14); g.fillText('1.0', w - 26, y(1) - 4);
    g.strokeStyle = o.color || '#ffd166'; g.lineWidth = 2.5; g.beginPath();
    vals.forEach((v, i) => { const x = (i / (o.n || 240)) * w; if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v)); });
    g.stroke();
  }

  TEACH.chapter(0, { title: '軟Q的秘密', sub: '壓扁 · 彈簧 · 阻尼 · 漣漪 · 表情' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'squash', title: '壓扁了，但沒有變小',
      say: '史萊姆被壓扁時，會往旁邊<b>胖出去</b>：高度變 <code>sq</code> 倍，寬度就變 <code>1/√sq</code> 倍，整團果凍的<b>體積不變</b>。拖拖看黃色的數字。',
      task: '把 <b>sq</b> 壓到 <b>0.5</b> 以下，再拉到 <b>1.5</b> 以上，比比看兩隻',
      fact: '遊戲裡史萊姆落地時大約壓到 0.6、起跳時拉長到 1.3，程式把它夾在 0.55～1.5 之間（game.js 的 slimeStep）。只改高度的話，看起來像在「縮水」。',
      studio: { cam: [0, 2.6, 9.2], target: [0, 0.9, 0] },
      run(T) {
        const A = T.slime('grass', { scale: 1.15 }), B = T.slime('salt', { scale: 1.15 });
        A.g.position.set(-2.1, 0, 0); B.g.position.set(2.1, 0, 0);
        A.g.rotation.y = 0.25; B.g.rotation.y = -0.25;
        T.label(() => A.g.position.clone().setY(1.65 * A.sq * 1.15 + 0.25), '體積不變', { cls: 'ok' });
        T.label(() => B.g.position.clone().setY(1.65 * B.sq * 1.15 + 0.25), '只改高度', { cls: 'hot' });
        let lo = false, hi = false;
        const c = T.code(`// 遊戲裡真正的程式（史萊姆的著色器）
let sq = {sq}            // 高度變幾倍

p.y  *= sq               // 高度
p.xz *= 1.0 / sqrt(sq)   // 寬度（左邊那隻才有這行）

// 體積 ≈ 高 × 寬 × 寬
//      = sq × (1/√sq) × (1/√sq) = 1`, { sq: { value: 1, min: 0.3, max: 2.2, step: 0.01 } }, (v) => {
          A.sq = B.sq = v.sq;
          if (v.sq <= 0.5) lo = true;
          if (v.sq >= 1.5) hi = true;
          if (lo && hi) T.done();
        }, { title: 'public/game/game.js · SL_DEFORM' });
        T.stat('左邊體積', () => '100%');
        T.stat('右邊體積', () => Math.round(A.sq * 100) + '%');
        T.button('壓扁', () => c.set('sq', 0.45));
        T.button('拉長', () => c.set('sq', 1.6));
        T.button('還原', () => c.set('sq', 1));
        return {
          update() { // 右邊那隻：把著色器自動加寬的部分抵銷掉（寬度 × √sq），變成「只改高度」
            const k = Math.sqrt(Math.max(B.sq, 0.3)) * 1.15;
            B.g.scale.set(k, 1.15, k);
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'spring', title: '彈簧：拉越遠，拉回來越用力',
      say: '史萊姆的身體像裝了一根看不見的<b>彈簧</b>：離原本的高度（1）越遠，拉回來的力越大。點一下史萊姆，壓它一下。',
      task: '調整 <b>k</b>，讓史萊姆跟著綠色節拍器，<b>每秒剛好彈 1 下</b>（點一下史萊姆開始彈）',
      fact: '遊戲用的是 k = 150，每秒大約彈 2 下（√150 ÷ 2π ≈ 1.95）。彈簧公式 F = −kx 叫做「虎克定律」，1678 年就有了。',
      studio: { cam: [3.4, 2.1, 5.4], target: [-0.7, 0.85, 0] },
      run(T) {
        const S = T.slime('honey', { scale: 1.2 });
        S.g.position.set(-1.2, 0, 0);
        S.autoBlink = false;
        let k = 150, sq = 1, v = 0, amp = 0, beat = 0;
        const metro = T.add(ring(1.45, 0x6ee7a8, { inner: 0.92, opacity: 0.7 }));
        metro.position.set(-1.2, 0.015, 0);
        const P = T.panel({ w: 330, h: 190, place: 'right' });
        const hist = [];
        const c = T.code(`// 每一格（1/60 秒）做一次
let x = sq - 1          // 離原本的高度多遠
let force = -x * {k}    // 越遠，拉回來越用力
v  += force * dt        // 力改變速度
sq += v * dt            // 速度改變高度`, { k: { value: 150, min: 5, max: 400, step: 1 } }, (vals) => { k = vals.k; }, { title: 'game.js · slimeStep（史萊姆的彈簧）' });
        const poke = () => { sq = 0.62; v = 0; S.poke(S.g.localToWorld(new THREE.Vector3(0, 1.2, 0.3)), 0.6); };
        T.click([S.g], poke);
        T.button('壓一下', poke, 'hot');
        T.stat('每秒彈', () => `${(Math.sqrt(k) / (2 * Math.PI)).toFixed(2)} 下`, 'big');
        let good = 0;
        return {
          update(dt) {
            // 半隱式歐拉：一小步一小步算（跟遊戲一樣，每一格最多 1/60 秒）
            let left = dt;
            while (left > 1e-6) {
              const h = Math.min(left, 1 / 120);
              v += -(sq - 1) * k * h - v * 0.25 * h; // 一點點空氣阻力：彈很久才會停
              sq += v * h;
              left -= h;
            }
            sq = clamp(sq, 0.35, 1.8);
            S.sq = sq;
            amp = Math.max(Math.abs(sq - 1), amp * Math.exp(-dt * 0.8));
            S.surprise = clamp(Math.abs(v) / 6, 0, 1);
            hist.push(sq); if (hist.length > 240) hist.shift();
            plot(P, hist, { n: 240 });
            // 節拍器：每秒亮一次
            beat = (beat + dt) % 1;
            const pulse = Math.exp(-beat * 7);
            metro.scale.setScalar(1 + pulse * 0.12);
            metro.material.opacity = 0.25 + pulse * 0.7;
            const f = Math.sqrt(k) / (2 * Math.PI);
            if (f > 0.9 && f < 1.1 && amp > 0.08) { good += dt; if (good > 1.5) T.done(); } else good = 0;
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'damping', title: '阻尼：讓它停下來',
      say: '只有彈簧的話，史萊姆會<b>永遠抖下去</b>。再加一個「越快越想停」的力：<code>−v × c</code>，這叫<b>阻尼</b>。',
      task: '找到一個 <b>c</b>：壓下去之後<b>不會彈過頭</b>（不超過綠線），而且最快回到原位',
      fact: '剛好不彈過頭又最快停下來，叫「臨界阻尼」：c = 2√k。遊戲故意用 c = 8（比臨界小很多），讓史萊姆多晃幾下，才有果凍感。',
      studio: { cam: [3.4, 2.1, 5.4], target: [-0.7, 0.85, 0] },
      run(T) {
        const S = T.slime('coral', { scale: 1.2 });
        S.g.position.set(-1.2, 0, 0);
        const K = 150;
        let c = 8, sq = 1, v = 0, over = 0, t0 = -1, settle = null, crossed = false;
        const P = T.panel({ w: 330, h: 190, place: 'right' });
        const hist = [];
        T.code(`let force = -(sq - 1) * 150   // 彈簧（k = 150）
          - v * {c}          // 阻尼：越快越想停
v  += force * dt
sq += v * dt`, { c: { value: 8, min: 0, max: 60, step: 0.5 } }, (vals) => { c = vals.c; }, { title: 'game.js · slimeStep（遊戲用 c = 8）' });
        const poke = () => { sq = 0.6; v = 0; over = 0; crossed = false; t0 = 0; settle = null; S.poke(S.g.localToWorld(new THREE.Vector3(0, 1.2, 0.3)), 0.6); };
        T.click([S.g], poke);
        T.button('壓一下', poke, 'hot');
        T.stat('彈過頭', () => `${over} 次`);
        T.stat('停下來花了', () => (settle == null ? (t0 >= 0 ? '…' : '—') : `${settle.toFixed(2)} 秒`), 'big');
        poke();
        return {
          update(dt) {
            let left = dt;
            while (left > 1e-6) {
              const h = Math.min(left, 1 / 120);
              v += (-(sq - 1) * K - v * c) * h;
              sq += v * h;
              if (sq - 1 > 0.003 && !crossed) { over++; crossed = true; } // 衝過綠線（超過原本的高度）
              if (sq - 1 < -0.003) crossed = false;
              left -= h;
            }
            S.sq = clamp(sq, 0.35, 1.8);
            hist.push(sq); if (hist.length > 240) hist.shift();
            plot(P, hist, { n: 240, color: '#fb7185' });
            if (t0 >= 0 && settle == null) {
              t0 += dt;
              if (Math.abs(sq - 1) < 0.01 && Math.abs(v) < 0.05) {
                settle = t0;
                if (over === 0 && settle <= 0.62) T.done();
              }
              if (t0 > 6) settle = t0;
            }
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'ripple', title: '戳一下：漣漪往外跑',
      say: '點史萊姆身上任何地方戳下去：那裡先<b>凹進去</b>，再有一圈<b>波浪</b>往外跑。波浪就是一個 <code>sin</code>，離越遠越小（<code>exp</code>）。',
      task: '把速度調到 <b>0.3 倍以下</b>，戳一下，用慢動作看漣漪往外跑',
      fact: '這幾行是遊戲著色器裡的真程式：每一個頂點自己算離戳下去的點多遠，再算出要凸出來多少。顯示卡一次同時算幾千個點。',
      studio: { cam: [0, 2.8, 5.6], target: [0, 0.8, 0] },
      run(T) {
        const S = T.slime('salt', { scale: 1.35 });
        let speed = 1, A = 0.05, dentV = 0, slow = false, hits = 0;
        const c = T.code(`// 每個頂點：離戳下去的點 d 公尺、戳完經過 t 秒
float dent = 凹陷 * exp(-d * d * 3.5);
float rip  = {A} * sin(d * 10.0 - t * 17.0)
                 * exp(-d * 1.4);
p += n * (rip - dent);   // 沿著表面的方向推出去

// 教室加的：時間跑多快
t = 經過的秒數 * {speed}`, { A: { value: 0.05, min: 0, max: 0.12, step: 0.005 }, speed: { value: 1, min: 0.1, max: 2, step: 0.05 } }, (v) => { A = v.A; speed = v.speed; }, { title: 'game.js · SL_DEFORM（史萊姆的著色器）' });
        const P = T.panel({ w: 300, h: 130, place: 'right' });
        let tt = 9;
        T.click([S.g], (h) => {
          S.poke(h.point, 1);
          tt = 0; dentV = 0; hits++;
          if (speed <= 0.3) slow = true;
          if (slow) T.done();
        });
        T.stat('戳了', () => `${hits} 下`);
        return {
          update(dt) {
            tt += dt * speed;
            // 凹陷也是一根彈簧（遊戲的 dentV）
            dentV += (-S.dent * 120 - dentV * 9) * dt * speed;
            S.dent += dentV * dt * speed;
            S.rip = tt; S.ripA = A;
            // 剖面圖：橫軸是離戳下去的點多遠
            const g = P.g;
            P.clear('#161834');
            g.fillStyle = '#a9a7cf'; g.font = '11px system-ui'; g.fillText('離戳下去的點多遠 →', 8, P.h - 8);
            g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(0, 60); g.lineTo(P.w, 60); g.stroke();
            g.strokeStyle = '#7dd3fc'; g.lineWidth = 2.5; g.beginPath();
            for (let x = 0; x <= P.w; x += 3) {
              const d = (x / P.w) * 2.2;
              const y = A * Math.sin(d * 10 - tt * 17) * Math.exp(-d * 1.4) * (tt > 0.05 ? 1 : 0) - S.dent * Math.exp(-d * d * 3.5);
              const py = 60 - y * 380;
              if (x) g.lineTo(x, py); else g.moveTo(x, py);
            }
            g.stroke();
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'antic', title: '先蹲，再跳',
      say: '左邊的史萊姆跳得像機器人。幫右邊那隻打開<b>動畫的小祕訣</b>：起跳前先蹲（預備）、飛起來拉長、落地壓扁、最後再晃一下。',
      task: '把四個開關<b>全部打開</b>，按<b>空白鍵</b>讓兩隻一起跳，比比看',
      fact: '這些是迪士尼動畫師整理的「動畫 12 原則」裡的幾條：預備動作、壓扁與拉長、跟隨動作。遊戲裡的史萊姆每次跳之前都會先蹲一下（game.js 的 s.crouch）。',
      studio: { cam: [0, 2.4, 7.2], target: [0, 1.1, 0] },
      run(T) {
        const L = T.slime('lava', { scale: 1.05 }), Rt = T.slime('grass', { scale: 1.05 });
        L.g.position.set(-1.7, 0, 0); Rt.g.position.set(1.7, 0, 0);
        T.label(() => L.g.position.clone().setY(2.1 + L.lift), '沒有祕訣', { cls: 'hot' });
        T.label(() => Rt.g.position.clone().setY(2.1 + Rt.lift), '有祕訣', { cls: 'ok' });
        const on = { pre: false, stretch: false, squash: false, wobble: false };
        const tg = (k, label) => T.toggle({ label, value: false, on: (v) => { on[k] = v; } });
        tg('pre', '① 先蹲'); tg('stretch', '② 飛起來拉長'); tg('squash', '③ 落地壓扁'); tg('wobble', '④ 再晃一下');
        const G = 12;
        const mk = (rig, fancy) => ({ rig, fancy, ph: 'idle', t: 0, y: 0, vy: 0, sq: 1, sv: 0 });
        const a = mk(L, false), b = mk(Rt, true);
        const jump = () => {
          for (const s of [a, b]) if (s.ph === 'idle') { s.ph = s.fancy && on.pre ? 'crouch' : 'air'; s.t = 0; if (s.ph === 'air') s.vy = 5.2; }
          if (Object.values(on).every(Boolean)) T.done();
        };
        T.button('跳！（空白鍵）', jump, 'hot big');
        T.key((e) => { if (e.code === 'Space') { jump(); return true; } return false; });
        const step = (s, dt) => {
          s.t += dt;
          let target = 1;
          if (s.ph === 'crouch') { target = 0.68; if (s.t > 0.2) { s.ph = 'air'; s.vy = 5.2; s.t = 0; if (on.stretch) s.sq = 1.25; } }
          else if (s.ph === 'air') {
            s.vy -= G * dt; s.y += s.vy * dt;
            if (s.fancy && on.stretch) target = 1 + clamp(Math.abs(s.vy) / 5.2, 0, 1) * 0.3;
            if (s.y <= 0) { s.y = 0; s.ph = 'idle'; s.t = 0; if (s.fancy && on.squash) { s.sq = 0.6; s.sv = 0; } }
          }
          if (!s.fancy) { s.sq = 1; s.sv = 0; }
          else if (on.wobble) { s.sv += ((target - s.sq) * 150 - s.sv * 8) * dt; s.sq += s.sv * dt; }
          else { s.sq += (target - s.sq) * Math.min(1, dt * 18); s.sv = 0; }
          s.rig.sq = clamp(s.sq, 0.5, 1.5);
          s.rig.lift = s.y;
          s.rig.surprise = s.ph === 'air' && s.fancy ? 0.6 : 0;
        };
        return { update(dt) { for (const s of [a, b]) { let left = dt; while (left > 1e-6) { const h = Math.min(left, 1 / 120); step(s, h); left -= h; } } } };
      },
    },
    // ------------------------------------------------------------ 06
    {
      id: 'face', title: '幾個數字，做出表情',
      say: '史萊姆的臉不是畫好的圖片，是<b>著色器用數學畫出來的</b>：每個像素算自己是不是在眼睛、嘴巴裡。改幾個數字，表情就變了。',
      task: '做出三種表情：<b>開心</b>（笑眼 + 張嘴）、<b>嚇一跳</b>、<b>想睡覺</b>',
      fact: '遊戲每一格把這幾個數字送進顯示卡（uFace、uFace2）：被捏的時候驚訝值跳到 1、收成時笑眼、晚上想睡覺。眼睛會看著你，是因為程式也把相機的位置送了進去。',
      studio: { cam: [0, 1.6, 4.6], target: [0, 0.85, 0], orbit: { min: 2, max: 8 } },
      run(T) {
        const S = T.slime('aurora', { scale: 1.2 });
        const got = { happy: false, sur: false, sleep: false };
        const tags = T.label(() => S.g.position.clone().setY(2.15), '', { cls: 'big' });
        const paint = () => tags.set(`${got.happy ? '😊' : '·'} ${got.sur ? '😮' : '·'} ${got.sleep ? '😴' : '·'}`);
        paint();
        const c = T.code(`// 每一格送進顯示卡（0 ～ 1）
uFace  = vec4(
  {blink},   // 閉眼
  {happy},   // 笑眼
  {sur},   // 驚訝
  {sleepy}    // 想睡
)
uFace2 = vec4(看左右, 看上下,
  {mouth},   // 張嘴
  {blush})   // 臉紅`, {
          blink: { value: 0, min: 0, max: 1, step: 0.05 }, happy: { value: 0, min: 0, max: 1, step: 0.05 }, sur: { value: 0, min: 0, max: 1, step: 0.05 },
          sleepy: { value: 0, min: 0, max: 1, step: 0.05 }, mouth: { value: 0, min: 0, max: 1, step: 0.05 }, blush: { value: 0.42, min: 0, max: 1, step: 0.05 },
        }, (v) => {
          S.blink = v.blink; S.happy = v.happy; S.surprise = v.sur; S.sleepy = v.sleepy; S.mouth = v.mouth; S.blush = v.blush;
          S.autoBlink = v.blink < 0.05 && v.sleepy < 0.5;
          if (v.happy >= 0.8 && v.mouth >= 0.5) got.happy = true;
          if (v.sur >= 0.8) got.sur = true;
          if (v.sleepy >= 0.8) got.sleep = true;
          paint();
          if (got.happy && got.sur && got.sleep) T.done();
        }, { title: 'game.js · 史萊姆的臉（slFace）' });
        const set = (o) => { for (const k of ['blink', 'happy', 'sur', 'sleepy', 'mouth']) c.set(k, o[k] || 0); };
        T.button('😊', () => set({ happy: 1, mouth: 0.9 }));
        T.button('😮', () => set({ sur: 1, mouth: 0.6 }));
        T.button('😴', () => set({ sleepy: 1, blink: 0.6 }));
        T.button('歸零', () => set({}));
        T.toggle({ label: '眼睛跟著我', value: true, on: (x) => { S.autoLook = x; if (!x) { S.lookX = 0; S.lookY = 0; } } });
        return {};
      },
    },
  ]);
})();

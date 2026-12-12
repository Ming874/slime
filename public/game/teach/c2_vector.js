'use strict';
/* ===== 第 2 章 向量魔法：箭頭、長度、內積、外積、角度、曲線 =====
   遊戲裡到處都是向量：史萊姆離你多遠（Math.hypot）、斜著走要正規化（playerStep）、看不看得到你（內積）、
   往左還往右轉（外積）、轉頭看你（atan2）、彎彎的航線（貝茲曲線）。 */
(() => {
  const { clamp, ring, disc, line, arrow, std, balloon, tree, V3 } = TEACH.lib;
  const D2R = Math.PI / 180;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // 角度夾回 -π ～ π
  const num = (v) => (v < 0 ? '−' : '') + String(+Math.abs(v).toFixed(2)); // 2、2.5、6.25
  const sgn = (v) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);
  const dg = (r) => { const d = Math.round(r / D2R); return (d < 0 ? '−' : '') + Math.abs(d) + '°'; };
  const dgs = (r) => { const d = Math.round(r / D2R); return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + '°'; };
  const setCls = (L, cls) => { const c = 'tl ' + cls; if (L.el.className !== c) L.el.className = c; };

  // 按著哪些鍵（教室不會把「按住不放的重複 keydown」傳進來，自己記按下、放開）
  function holdKeys(T, codes) {
    const held = new Set();
    T.key((e) => { if (codes.includes(e.code)) { held.add(e.code); return true; } return false; });
    T.keyUp((e) => { held.delete(e.code); });
    const clear = () => held.clear();
    window.addEventListener('blur', clear);
    T.onDispose(() => window.removeEventListener('blur', clear));
    return held;
  }

  // 五角星（立著的薄片）
  function starGeo() {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.14 : 0.32, a = Math.PI / 2 + (i * Math.PI) / 5;
      if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }).translate(0, 0, -0.05);
  }

  TEACH.chapter(1, { title: '向量魔法', sub: '箭頭 · 長度 · 內積 · 外積 · 角度 · 曲線' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'vector', title: '向量：一支有長度的箭頭',
      say: '從原點走到史萊姆，要往 x 走幾格、往 z 走幾格：這兩個數字 <code>(x, z)</code> 就是一個<b>向量</b>，畫出來是一支箭頭。箭頭多長？用<b>畢氏定理</b> √(x² + z²) 算，拖拖看史萊姆（或點地板）。',
      task: '把史萊姆拖到箭頭長度<b>剛好是 5</b> 的地方，而且 <b>x、z 都不是 0</b>',
      fact: '3² + 4² = 5²，這就是畢氏定理。遊戲裡每隻史萊姆都用 <code>Math.hypot(dx, dz)</code> 算你離牠多遠：一般 7 公尺內就會注意到你（潛行 3 公尺、奔跑 11 公尺）。',
      studio: { cam: [0.4, 10.5, 8.2], target: [0.4, 0, -0.3], orbit: { min: 6, max: 24 } },
      run(T) {
        const S = T.slime('grass', { scale: 0.6 });
        const XR = 5, ZR = 4.5;
        let x = 2, z = 1, sq = 1, sv = 0, ok = false, c = null;
        // 座標軸與原點
        T.add(line([new V3(-5.8, 0.02, 0), new V3(5.8, 0.02, 0)], 0xfb7185, { opacity: 0.35 }));
        T.add(line([new V3(0, 0.02, -5.2), new V3(0, 0.02, 5.2)], 0x7dd3fc, { opacity: 0.35 }));
        T.label(new V3(6.15, 0, 0), '+x', { cls: 'plain mono' });
        T.label(new V3(0, 0, 5.55), '+z', { cls: 'plain mono' });
        const O = T.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })));
        O.position.y = 0.1;
        T.label(new V3(0, 0.25, 0), '原點 (0, 0)', { cls: 'plain', dx: -50 });
        // 箭頭與兩段分量（畫在最上面，史萊姆擋不住）
        const arr = T.add(arrow(0xffd166, { r: 0.07, opacity: 0.95, depthTest: false }));
        const LX = T.add(line([new V3(), new V3()], 0xfb7185, { dashed: true, dash: 0.22, gap: 0.12, depthTest: false }));
        const LZ = T.add(line([new V3(), new V3()], 0x7dd3fc, { dashed: true, dash: 0.22, gap: 0.12, depthTest: false }));
        LX.renderOrder = LZ.renderOrder = 4;
        const o0 = new V3(0, 0.06, 0), tip = new V3(), a0 = new V3(), a1 = new V3(), a2 = new V3(), mx = new V3(), mz = new V3(), top = new V3();
        const lx = T.label(mx, '', { cls: 'hot mono' });
        const lz = T.label(mz, '', { cls: 'blu mono' });
        const lv = T.label(top, '', { cls: 'acc mono' });
        function check() {
          ok = Math.abs(Math.hypot(x, z) - 5) < 0.01 && x !== 0 && z !== 0;
          if (ok) T.done();
        }
        // 換到新的格子（吸附到 0.5 格）
        function moveTo(nx, nz) {
          nx = clamp(Math.round(nx * 2) / 2, -XR, XR);
          nz = clamp(Math.round(nz * 2) / 2, -ZR, ZR);
          if (nx === x && nz === z) return;
          if (c) { c.set('x', nx); c.set('z', nz); }
        }
        c = T.code(`// 從原點走到史萊姆
let x = {x}        // 往 x 走幾格
let z = {z}        // 往 z 走幾格
// (x, z) 合起來就是一個「向量」：一支箭頭

// 箭頭多長？直角三角形的斜邊：畢氏定理
let len = Math.sqrt(x * x + z * z)
// 遊戲裡常寫成 Math.hypot(x, z)`, {
          x: { value: 2, min: -XR, max: XR, step: 0.5 },
          z: { value: 1, min: -ZR, max: ZR, step: 0.5 },
        }, (v) => {
          if (v.x !== x || v.z !== z) sv -= 2.4; // 換格子：跳一下
          x = v.x; z = v.z;
          S.g.position.set(x, 0, z);
          check();
        }, { title: '向量 = (x, z)' });
        T.drag(S.g, {
          plane: 'xz',
          clamp(p) { p.y = 0; p.x = clamp(Math.round(p.x * 2) / 2, -XR, XR); p.z = clamp(Math.round(p.z * 2) / 2, -ZR, ZR); },
          onMove(p) { const nx = p.x, nz = p.z; moveTo(nx, nz); }, // 先記下來：c.set 會改到 p（就是史萊姆的 position）
        });
        T.click(null, (h) => { if (h.point) moveTo(h.point.x, h.point.z); });
        const sq2 = (v) => (v < 0 ? `(${num(v)})` : num(v)) + '²';
        T.stat('長度', () => `√(${sq2(x)} + ${sq2(z)}) = √${num(x * x + z * z)} = ${Math.hypot(x, z).toFixed(2)}`);
        return {
          update(dt) {
            let left = dt;
            while (left > 1e-6) {
              const h = Math.min(left, 1 / 120);
              sv += ((1 - sq) * 160 - sv * 9) * h;
              sq += sv * h;
              left -= h;
            }
            S.sq = clamp(sq, 0.6, 1.4);
            S.happy += ((ok ? 1 : 0) - S.happy) * Math.min(1, dt * 6);
            tip.set(x, 0.06, z);
            arr.set(o0, tip);
            LX.set([a0.set(0, 0.05, 0), a1.set(x, 0.05, 0)]);
            LZ.set([a1, a2.set(x, 0.05, z)]);
            mx.set(x / 2, 0.05, 0);
            mz.set(x, 0.05, z / 2);
            lx.set(`x = ${num(x)}`); lx.show(x !== 0);
            lz.set(`z = ${num(z)}`); lz.show(z !== 0); lz.dx = x >= 0 ? 38 : -38;
            top.set(x, 1.05, z);
            lv.set(`(${num(x)}, ${num(z)})　長度 ${Math.hypot(x, z).toFixed(2)}${ok ? ' ✓' : ''}`);
            setCls(lv, ok ? 'ok mono' : 'acc mono');
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'norm', title: '斜著走，比較快？',
      say: '按 <b>W A S D</b> 讓兩隻一起走。斜著按（W＋D）時方向是 (1, 1)，長度是 √2 ≈ <b>1.41</b>，所以斜著走反而比較快；除以自己的長度（<b>正規化</b>），長度就變回 1。',
      task: '先斜著走看看差多少，再把 <b>fix</b> 改成 <b>true</b>，讓右邊那隻斜著走也剛好 <b>1.00 倍</b>',
      fact: '遊戲的 playerStep 也有這一行：<code>if (l > 1) { f /= l; s /= l; }</code>。只有長度超過 1 才除，所以手機搖桿推一半時，還是可以慢慢走。',
      studio: { cam: [0, 9.5, 9.2], target: [0, 0, -0.5], orbit: { min: 6, max: 24 } },
      run(T) {
        const held = holdKeys(T, ['KeyW', 'KeyA', 'KeyS', 'KeyD']);
        const R1 = 1.1, HW = 2.5, ZMIN = -3.6, ZMAX = 3.0, Z0 = 2.3;
        let speed = 2.5, fix = false, diagT = 0, rawT = 0, hinted = false;
        const o = new V3(), tip = new V3();
        // 兩條跑道
        for (const x0 of [-3.1, 3.1]) {
          const a = x0 - HW - 0.4, b = x0 + HW + 0.4, z0 = ZMIN - 0.4, z1 = ZMAX + 0.4;
          T.add(line([new V3(a, 0.02, z0), new V3(b, 0.02, z0), new V3(b, 0.02, z1), new V3(a, 0.02, z1), new V3(a, 0.02, z0)], 0x8b87b5, { dashed: true, opacity: 0.7 }));
        }
        T.add(line([new V3(-6, 0.025, Z0 + 0.5), new V3(6, 0.025, Z0 + 0.5)], 0xffffff, { opacity: 0.55 })); // 起跑線
        T.label(new V3(-3.1, 0, ZMAX + 0.9), '左：永遠沒有正規化', { cls: 'hot' });
        T.label(new V3(3.1, 0, ZMAX + 0.9), '右：照程式碼走', { cls: 'ok' });
        const lanes = [['lava', -3.1, () => false, 0xfb7185], ['salt', 3.1, () => fix, 0x6ee7a8]].map(([id, x0, fixed, col]) => {
          const rig = T.slime(id, { scale: 0.55 });
          rig.autoLook = false;
          const L = { rig, x0, fixed, x: x0, z: Z0, yaw: Math.PI, ph: 0, k: 0, top: new V3(x0, 1.15, Z0) };
          L.ring = T.add(ring(R1, 0xffffff, { inner: 0.95, opacity: 0.28 })); // 半徑 1 的圈：長度 1 的箭頭剛好碰到
          L.arrow = T.add(arrow(col, { r: 0.06, opacity: 0.95, depthTest: false }));
          L.lab = T.label(L.top, '', { cls: 'mono' });
          return L;
        });
        T.code(`// 每一格：看按著哪些鍵
let dx = 0, dz = 0
if (按著 D) dx += 1;   if (按著 A) dx -= 1
if (按著 S) dz += 1;   if (按著 W) dz -= 1

let len = Math.hypot(dx, dz)   // 斜著按：√2 ≈ 1.41
if ({fix} && len > 0) {       // 沒按鍵時 len 是 0，不能除
  dx /= len; dz /= len        // 正規化：長度變成 1
}
x += dx * {speed} * dt
z += dz * {speed} * dt`, {
          fix: { value: false, type: 'bool' },
          speed: { value: 2.5, min: 1, max: 5, step: 0.5 },
        }, (v) => { fix = !!v.fix; speed = v.speed; }, { title: '右邊那隻用這段程式' });
        T.button('回起點', () => { for (const L of lanes) { L.x = L.x0; L.z = Z0; L.yaw = Math.PI; } });
        T.stat('按著', () => ['W', 'A', 'S', 'D'].filter((k) => held.has('Key' + k)).join(' + ') || '—');
        return {
          update(dt) {
            let dx = 0, dz = 0;
            if (held.has('KeyD')) dx += 1;
            if (held.has('KeyA')) dx -= 1;
            if (held.has('KeyS')) dz += 1;
            if (held.has('KeyW')) dz -= 1;
            const len = Math.hypot(dx, dz), diag = dx !== 0 && dz !== 0;
            for (const L of lanes) {
              let vx = dx, vz = dz;
              if (L.fixed() && len > 0) { vx /= len; vz /= len; }
              L.k = Math.hypot(vx, vz);
              L.x = clamp(L.x + vx * speed * dt, L.x0 - HW, L.x0 + HW);
              L.z = clamp(L.z + vz * speed * dt, ZMIN, ZMAX);
              const moving = L.k > 0;
              if (moving) { L.yaw = wrap(L.yaw + wrap(Math.atan2(vx, vz) - L.yaw) * Math.min(1, dt * 12)); L.ph += dt * 11; }
              const hop = moving ? Math.abs(Math.sin(L.ph)) : 0, r = L.rig;
              r.lift += (hop * 0.22 - r.lift) * Math.min(1, dt * 20);
              r.sq += ((moving ? 0.9 + hop * 0.22 : 1) - r.sq) * Math.min(1, dt * 15);
              r.g.position.set(L.x, 0, L.z);
              r.g.rotation.y = L.yaw;
              L.ring.position.set(L.x, 0.012, L.z);
              o.set(L.x, 0.07, L.z);
              tip.set(L.x + vx * R1, 0.07, L.z + vz * R1);
              L.arrow.set(o, tip); // 長度 0 時自己藏起來
              L.top.set(L.x, 1.15 + r.lift, L.z);
              L.lab.set(moving ? `${L.k.toFixed(2)} 倍` : '停');
              setCls(L.lab, !moving ? 'mono' : L.k > 1.01 ? 'hot mono' : 'ok mono');
            }
            if (diag && !fix) {
              rawT += dt;
              if (rawT > 0.6 && !hinted) { hinted = true; T.toast('斜著走變成 <b>1.41 倍</b>！把程式裡的 <b>fix</b> 改成 true，修好右邊那隻', 3200); }
            }
            if (diag && fix) { diagT += dt; if (diagT > 0.8) T.done(); } else diagT = 0;
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'dot', title: '內積：牠看見你了嗎？',
      say: '史萊姆的前方 <b>f</b> 和指向你的 <b>d</b> 都是長度 1 的箭頭，它們的<b>內積</b>：正前方是 1、旁邊是 0、背後是 −1。內積比 <code>cos(視野/2)</code> 大、又夠近，牠就看到你了；拖藍色的「你」試試看。',
      task: '從<b>起點圈</b>出發，繞到史萊姆<b>背後</b>碰牠一下，全程<b>不被看到</b>',
      fact: '山洞裡的史萊姆（caves.js）也是用內積：你的視線和「指向牠的方向」內積大於 0.96（大約 16° 以內）、又在 12 公尺內，牠就會慢慢縮起來。',
      studio: { cam: [0.6, 12, 7.2], target: [0.6, 0, -0.2], orbit: { min: 6, max: 24 } },
      run(T) {
        const SX = -0.6, BASE = Math.PI / 2, START = new V3(4.6, 0, 0);
        const S = T.slime('honey', { scale: 0.72 });
        S.g.position.set(SX, 0, 0);
        S.autoLook = false; S.lookX = 0; S.lookY = 0;
        let yaw = BASE, fov = 90, range = 3.5, sweep = true, swT = 0, alert = 0;
        let armed = true, won = false, wasTouch = false, dotv = 1, cosH = Math.cos(Math.PI / 4), dist = 5;
        // 視野扇形（跟著史萊姆轉）
        const fanMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
        const fan = T.add(new THREE.Mesh(new THREE.BufferGeometry(), fanMat));
        fan.position.set(SX, 0.02, 0);
        fan.renderOrder = 1;
        const edge = line([new V3(), new V3(), new V3()], 0xffd166, { opacity: 0.85 });
        fan.add(edge);
        function buildFan() {
          const h = (fov / 2) * D2R;
          fan.geometry.dispose();
          fan.geometry = new THREE.CircleGeometry(range, 48, -Math.PI / 2 - h, h * 2).rotateX(-Math.PI / 2); // 扇形的中線朝 +z（史萊姆的前方）
          edge.set([new V3(-Math.sin(h) * range, 0.01, Math.cos(h) * range), new V3(0, 0.01, 0), new V3(Math.sin(h) * range, 0.01, Math.cos(h) * range)]);
        }
        // 你（藍色的小人）
        const you = new THREE.Group();
        const ym = std(0x38bdf8, { roughness: 0.35, emissive: 0x0c4a6e });
        const yb = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.55, 20).translate(0, 0.275, 0), ym);
        const yh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14).translate(0, 0.78, 0), ym);
        yb.castShadow = yh.castShadow = true;
        you.add(yb, yh);
        you.position.copy(START);
        T.add(you);
        T.drag(you, {
          plane: 'xz',
          clamp(p) {
            p.y = 0;
            p.x = clamp(p.x, -6.2, 6.6);
            p.z = clamp(p.z, -4.2, 4.2);
            const ox = p.x - SX, oz = p.z, d = Math.hypot(ox, oz); // 不能走進史萊姆的身體裡
            if (d < 1) { if (d < 1e-4) { p.x = SX - 1; p.z = 0; } else { p.x = SX + ox / d; p.z = oz / d; } }
          },
        });
        const st = T.add(ring(0.75, 0x7dd3fc, { inner: 0.8, opacity: 0.85 }));
        st.position.x = START.x; st.position.z = START.z;
        T.label(new V3(START.x, 0, START.z + 1.05), '起點圈', { cls: 'blu plain' });
        const ly = T.label(you, '你', { cls: 'blu', dy: 1.3 });
        const bang = T.label(new V3(SX, 1.35, 0), '！', { cls: 'hot big' });
        // f 與 d 兩支箭頭
        const af = T.add(arrow(0xffd166, { r: 0.05, opacity: 0.95, depthTest: false }));
        const ad = T.add(arrow(0x7dd3fc, { r: 0.05, opacity: 0.95, depthTest: false }));
        const o0 = new V3(SX, 0.08, 0), fTip = new V3(), dTip = new V3();
        T.label(fTip, 'f', { cls: 'acc dot' });
        T.label(dTip, 'd', { cls: 'blu dot' });
        T.code(`// f：史萊姆的前方   d：指向你   （長度都是 1）
let dot = f.x * d.x + f.z * d.z
// 正前方 = 1、旁邊 = 0、正後方 = -1

let half = {fov} / 2 * Math.PI / 180   // 視野的一半（換成弧度）
let 在視野裡 = dot > Math.cos(half)
let 夠近 = 距離 < {range}

if (在視野裡 && 夠近) 嚇一跳()        // 看到你了！`, {
          fov: { value: 90, min: 30, max: 200, step: 5 },
          range: { value: 3.5, min: 2, max: 4.5, step: 0.25 },
        }, (v) => { fov = v.fov; range = v.range; buildFan(); }, { title: '牠看得到你嗎？' });
        T.toggle({ label: '左右張望', value: true, on: (v) => { sweep = v; } });
        const cmp = (a, b) => (a > b ? '&gt;' : '&lt;');
        T.stat('內積 f·d', () => `${num(+dotv.toFixed(2))} ${cmp(dotv, cosH)} ${num(+cosH.toFixed(2))}`);
        T.stat('夾角', () => `${Math.round(Math.acos(clamp(dotv, -1, 1)) / D2R)}° ${cmp(Math.acos(clamp(dotv, -1, 1)), (fov / 2) * D2R)} ${fov / 2}°`);
        T.stat('距離', () => `${dist.toFixed(1)} ${cmp(dist, range)} ${range}`);
        T.stat('狀態', () => (won ? '成功！' : armed ? '偷偷靠近中…' : '<span style="color:#fb7185">被看到了，回起點圈</span>'));
        return {
          update(dt) {
            const ox = you.position.x - SX, oz = you.position.z;
            dist = Math.hypot(ox, oz);
            const dx = dist > 1e-6 ? ox / dist : 0, dz = dist > 1e-6 ? oz / dist : 0;
            const fx = Math.sin(yaw), fz = Math.cos(yaw);
            dotv = fx * dx + fz * dz;
            cosH = Math.cos((fov / 2) * D2R);
            const seen = dotv > cosH && dist < range;
            alert = seen ? 1.3 : Math.max(0, alert - dt);
            // 看到你就轉過來盯著你；沒看到就慢慢左右張望
            let want;
            if (alert > 0) want = Math.atan2(ox, oz);
            else { if (sweep) swT += dt; want = BASE + (sweep ? Math.sin(swT * 0.8) * 1.15 : 0); }
            yaw = wrap(yaw + wrap(want - yaw) * Math.min(1, dt * (alert > 0 ? 6 : 3)));
            S.g.rotation.y = yaw;
            fan.rotation.y = yaw;
            // 任務：起點圈 → 背後碰到牠，中間不能被看到
            if (seen && armed) { armed = false; T.toast('被看到了！回<b>起點圈</b>再試一次', 1800); }
            const atStart = Math.hypot(you.position.x - START.x, you.position.z - START.z) < 0.75;
            if (!armed && atStart && !seen) { armed = true; won = false; }
            const touch = dist < 1.25;
            if (armed && touch && !wasTouch) {
              if (ox < 0) { armed = false; won = true; T.done(); T.toast('偷偷摸到了！牠完全沒發現你', 2000); }
              else T.toast('要從牠<b>背後</b>碰喔', 1500);
            }
            wasTouch = touch;
            // 畫面
            S.surprise += ((alert > 0 || (won && touch) ? 1 : 0) - S.surprise) * Math.min(1, dt * 10);
            S.happy += ((won && !touch ? 0.8 : 0) - S.happy) * Math.min(1, dt * 5);
            bang.show(alert > 0);
            fanMat.color.set(seen ? 0xfb7185 : 0xffd166);
            fanMat.opacity = seen ? 0.32 : 0.2;
            edge.material.color.set(seen ? 0xfb7185 : 0xffd166);
            af.set(o0, fTip.set(SX + fx * 1.6, 0.08, fz * 1.6));
            ad.set(o0, dTip.set(SX + dx * 1.6, 0.08, dz * 1.6));
            ly.set(won ? '你 ✓' : armed ? '你' : '你（回起點圈）');
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'cross', title: '外積：往左轉還是往右轉？',
      say: '史萊姆會一直往前走、自己轉彎去吃星星。<b>外積</b>的 y 值 <code>c</code>：星星偏一邊時是正的、偏另一邊時是負的。正的是哪一邊？選一個規則試試看。',
      task: '選對規則，讓史萊姆<b>吃到 3 顆星星</b>（星星可以拖到別的地方）',
      fact: '外積的長度剛好是兩支箭頭圍成的平行四邊形面積。山洞的飛行運鏡（caves.js）要原地迴轉 180° 時，也是看 <code>cross(…).y</code> 的正負決定往哪邊轉。',
      studio: { cam: [0.3, 12.5, 7.8], target: [0.3, 0, -0.4], orbit: { min: 6, max: 24 } },
      run(T) {
        const S = T.slime('coral', { scale: 0.55 });
        S.autoLook = false; S.lookX = 0; S.lookY = 0;
        const SPEED = 2, TURN = 3, EAT = 0.8, BX = 6.2, BZ = 4.3, HOME = [0, 3.4, Math.PI];
        let x = HOME[0], z = HOME[1], yaw = HOME[2], rule = 'L', cval = 0, dv = 1, turnNow = 0, eaten = 0, outT = 0, outN = 0, ph = 0;
        // 場地（跑出去就回起點）
        T.add(line([new V3(-BX, 0.02, -BZ), new V3(BX, 0.02, -BZ), new V3(BX, 0.02, BZ), new V3(-BX, 0.02, BZ), new V3(-BX, 0.02, -BZ)], 0x8b87b5, { dashed: true, opacity: 0.75 }));
        // 星星（可以拖）
        const sg = starGeo(), sm = std(0xffd166, { emissive: 0x8a5a00, roughness: 0.35 });
        const stars = [[0.9, 0.7], [-3.4, -1.4], [3.6, -2.6]].map(([sx, sz], i) => {
          const g = new THREE.Group(), m = new THREE.Mesh(sg, sm);
          m.position.y = 0.6;
          m.castShadow = true;
          g.add(m, disc(0.3, 0x000000, 0.22));
          g.position.set(sx, 0, sz);
          T.add(g);
          T.drag(g, { plane: 'xz', clamp(p) { p.y = 0; p.x = clamp(p.x, -BX + 1.5, BX - 1.5); p.z = clamp(p.z, -BZ + 1.5, BZ - 1.5); } });
          return { g, m, ph: i * 2.1 };
        });
        const af = T.add(arrow(0xffd166, { r: 0.045, opacity: 0.95, depthTest: false }));
        const at = T.add(arrow(0x7dd3fc, { r: 0.045, opacity: 0.95, depthTest: false }));
        const o = new V3(), tf = new V3(), tt = new V3(), top = new V3();
        T.label(tf, '前', { cls: 'acc dot' });
        const lt = T.label(tt, '目', { cls: 'blu dot' });
        const lab = T.label(top, '', { cls: 'acc mono' });
        function restart() {
          x = HOME[0]; z = HOME[1]; yaw = HOME[2]; eaten = 0; outT = 0;
          for (const s of stars) s.g.visible = true;
        }
        // 規則：程式碼裡的 {rule} 和下面的按鈕是同一個
        const RN = { L: '往左', R: '往右' };
        let cc = null, ch = null;
        function setRule(r) {
          const changed = r !== rule;
          rule = r;
          if (cc && cc.get('rule') !== RN[r]) cc.set('rule', RN[r]);
          if (ch && ch.value !== r) ch.set(r);
          if (changed) restart();
        }
        cc = T.code(`// 前 = 面向的方向，目 = 指向星星的方向（長度都是 1）
let c = 前.x * 目.z - 前.z * 目.x    // 外積的 y

if (c > 0) 轉({rule})        // c 是正的：往哪轉？
if (c < 0) 轉(另一邊)
// c 接近 0：星星在正前方（或正後方）

yaw += 轉的方向 * 3 * dt      // 每秒最多轉 3 弧度
走(2 * dt)                   // 速度固定，一直往前`, {
          rule: { value: '往左', options: ['往左', '往右'] },
        }, (v) => setRule(v.rule === '往右' ? 'R' : 'L'), { title: '史萊姆自己轉向' });
        ch = T.choice({ label: 'c 是正的 →', options: [{ v: 'L', t: '往左轉' }, { v: 'R', t: '往右轉' }], value: 'L', on: (v) => setRule(v) });
        T.button('重來', restart);
        T.stat('吃到星星', () => `${eaten} / 3`);
        return {
          update(dt, time) {
            let target = null, bd = 1e9;
            for (const s of stars) {
              s.m.rotation.y += dt * 2;
              s.m.position.y = 0.6 + Math.sin(time * 2.4 + s.ph) * 0.07;
              if (!s.g.visible) continue;
              const d = Math.hypot(s.g.position.x - x, s.g.position.z - z);
              if (d < bd) { bd = d; target = s; }
            }
            if (outT > 0) outT -= dt;
            if (target) {
              let left = dt;
              while (left > 1e-6) {
                const h = Math.min(left, 1 / 120);
                const fx = Math.sin(yaw), fz = Math.cos(yaw);
                let tx = target.g.position.x - x, tz = target.g.position.z - z;
                const tl = Math.hypot(tx, tz) || 1;
                tx /= tl; tz /= tl;
                cval = fx * tz - fz * tx; // 外積的 y
                dv = fx * tx + fz * tz;
                const turn = dv < 0 ? (cval >= 0 ? 1 : -1) : clamp(cval * 3, -1, 1); // 星星在後面：用力轉
                turnNow = (rule === 'L' ? 1 : -1) * turn; // > 0 往左轉（yaw 變大）、< 0 往右轉
                yaw = wrap(yaw + turnNow * TURN * h);
                x += Math.sin(yaw) * SPEED * h;
                z += Math.cos(yaw) * SPEED * h;
                left -= h;
              }
              ph += dt * 10;
              if (Math.hypot(target.g.position.x - x, target.g.position.z - z) < EAT) {
                target.g.visible = false;
                eaten++;
                S.happy = 1;
                if (eaten >= 3) {
                  if (rule === 'R') { T.done(); T.toast('3 顆星星都吃到了！', 2000); }
                  else T.toast('運氣真好吃完了……可是規則真的對嗎？', 2400);
                }
              }
              if (Math.abs(x) > BX || Math.abs(z) > BZ) {
                x = HOME[0]; z = HOME[1]; yaw = HOME[2]; outT = 1.5; outN++;
                if (outN === 1 || outN % 4 === 0) T.toast('跑出場外了！規則選對了嗎？', 1800);
              }
            }
            const moving = !!target, hop = moving ? Math.abs(Math.sin(ph)) : 0;
            S.happy = moving ? Math.max(0, S.happy - dt * 0.6) : 1;
            S.lift += (hop * 0.16 - S.lift) * Math.min(1, dt * 20);
            S.sq += ((moving ? 0.92 + hop * 0.16 : 1) - S.sq) * Math.min(1, dt * 15);
            S.g.position.set(x, 0, z);
            S.g.rotation.y = yaw;
            o.set(x, 0.07, z);
            tf.set(x + Math.sin(yaw) * 1.3, 0.07, z + Math.cos(yaw) * 1.3);
            af.set(o, tf);
            if (target) {
              const tx = target.g.position.x - x, tz = target.g.position.z - z, tl = Math.hypot(tx, tz) || 1;
              tt.set(x + (tx / tl) * 1.3, 0.07, z + (tz / tl) * 1.3);
              at.set(o, tt);
            } else at.visible = false;
            lt.show(!!target);
            top.set(x, 1.0 + S.lift, z);
            let act;
            if (outT > 0) act = '跑出場外了！';
            else if (!target) act = '吃飽了！';
            else if (Math.abs(cval) < 0.06 && dv > 0) act = 'c ≈ 0　正前方';
            else act = `c = ${sgn(cval)}　${turnNow > 0 ? '往左轉 ↺' : '往右轉 ↻'}`;
            lab.set(act);
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'atan2', title: '轉頭看你：角度怎麼算？',
      say: '凝膠在 (dx, dz)，史萊姆要轉幾度才會面對它？<code>Math.atan2(dx, dz)</code> 會給你 −180° ～ 180° 的角度；可是 170° 和 −170° 其實只差 20°，直接相減卻是 340°！',
      task: '打開「<b>走最短的路</b>」，把凝膠從史萊姆<b>背後</b>拖過去（跨過 ±180°），看牠只轉一小下',
      fact: '遊戲的史萊姆轉頭看你就是這樣（game.js 的 slimeStep）：先用 <code>atan2</code> 算出想看的方向，再用 <code>atan2(sin(差), cos(差))</code> 把差距夾回 ±180°，所以永遠從近的那一邊轉。',
      studio: { cam: [0.2, 8.6, 6.8], target: [0.2, 0.3, -0.2], orbit: { min: 5, max: 18 } },
      run(T) {
        const S = T.slime('ice', { scale: 0.8 });
        S.autoLook = false; S.lookX = 0; S.lookY = 0;
        const RC = 4.2, RA = 1.4, NA = 40;
        let yaw = 0, want = 0, prevW = null, diff = 0, short = false, k = 4, turned = 0, longSeen = false, shortOK = false;
        // 地上的量角器：0° 在 +z、90° 在 +x、±180° 在 -z
        T.add(ring(RC, 0x8b87b5, { inner: 0.985, opacity: 0.55 }));
        for (let a = -135; a <= 180; a += 45) {
          const r = a * D2R, s = Math.sin(r), c = Math.cos(r);
          T.add(line([new V3(s * (RC - 0.3), 0.02, c * (RC - 0.3)), new V3(s * RC, 0.02, c * RC)], 0x8b87b5, { opacity: 0.8 }));
        }
        for (const [a, txt, cls] of [[0, '0°', 'plain mono'], [90, '90°', 'plain mono'], [-90, '−90°', 'plain mono'], [180, '±180°', 'hot mono']]) {
          const r = a * D2R;
          T.label(new V3(Math.sin(r) * (RC + 0.45), 0, Math.cos(r) * (RC + 0.45)), txt, { cls });
        }
        T.add(line([new V3(0, 0.03, -1.0), new V3(0, 0.03, -RC)], 0xfb7185, { dashed: true, opacity: 0.85 })); // ±180° 的接縫
        // 凝膠（可以拖，繞著史萊姆）
        const goo = new THREE.Group();
        const gm = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16).scale(1, 0.72, 1).translate(0, 0.25, 0), std(0xf472b6, { roughness: 0.15, emissive: 0x4a0d2e }));
        gm.castShadow = true;
        goo.add(gm);
        goo.position.set(Math.sin(40 * D2R) * 3, 0, Math.cos(40 * D2R) * 3);
        T.add(goo);
        T.drag(goo, {
          plane: 'xz',
          onStart() { turned = 0; },
          clamp(p) {
            p.y = 0;
            const r = Math.hypot(p.x, p.z);
            if (r < 1e-4) { p.set(0, 0, 1.6); return; }
            const rr = clamp(r, 1.6, 3.7);
            p.x *= rr / r; p.z *= rr / r;
          },
        });
        const o = new V3(0, 0.08, 0), tipF = new V3(), gp = new V3(), mid = new V3(), top = new V3(0, 1.45, 0);
        const af = T.add(arrow(0xffd166, { r: 0.06, opacity: 0.95, depthTest: false }));
        const toG = T.add(line([new V3(), new V3()], 0xf472b6, { dashed: true, opacity: 0.85 }));
        const arcPts = Array.from({ length: NA + 1 }, () => new V3());
        const arc = T.add(line(arcPts, 0x6ee7a8, { depthTest: false })); // 接下來要轉過的路
        arc.renderOrder = 4;
        const lw = T.label(gp, '', { cls: 'blu mono', dy: 0.75 });
        const lyw = T.label(top, '', { cls: 'acc mono' });
        const ld = T.label(mid, '', { cls: 'ok mono' });
        // 「走最短的路」：程式碼裡的 {short} 和下面的開關是同一個
        let cc = null, tg = null;
        function setShort(v) {
          short = !!v;
          if (cc && cc.get('short') !== short) cc.set('short', short);
          if (tg && tg.value !== short) tg.set(short);
        }
        cc = T.code(`// 凝膠在史萊姆的哪裡
let dx = 凝膠.x - 史萊姆.x
let dz = 凝膠.z - 史萊姆.z
let want = Math.atan2(dx, dz)   // 想看的方向：-180° ～ 180°

let diff = want - yaw           // 還要轉多少
if ({short}) {                  // 走最短的路：夾回 ±180°
  diff = Math.atan2(Math.sin(diff), Math.cos(diff))
}
yaw += diff * {k} * dt           // 每秒追上一部分（遊戲用 6）`, {
          short: { value: false, type: 'bool' },
          k: { value: 4, min: 1, max: 12, step: 0.5 },
        }, (v) => { k = v.k; setShort(v.short); }, { title: 'game.js · slimeStep（史萊姆轉頭）' });
        tg = T.toggle({ label: '走最短的路', value: false, on: (v) => setShort(v) });
        const putAt = (d) => { const a = d * D2R; goo.position.set(Math.sin(a) * 3, 0, Math.cos(a) * 3); turned = 0; };
        T.button('放到 +170°', () => putAt(170));
        T.button('放到 −170°', () => putAt(-170));
        T.stat('剛剛轉了', () => `${Math.round(turned / D2R)}°`, 'big');
        return {
          update(dt) {
            want = Math.atan2(goo.position.x, goo.position.z);
            if (prevW !== null && Math.abs(want - prevW) > Math.PI) { // 凝膠跨過 ±180° 的接縫
              if (short) shortOK = true;
              else if (!longSeen) { longSeen = true; T.toast('看到了嗎？跨過 ±180° 時，牠<b>繞了一大圈</b>', 2600); }
            }
            prevW = want;
            diff = want - yaw;
            if (short) diff = wrap(diff);
            const step = diff * k * dt; // k × dt 最多 0.6，不會轉過頭
            yaw = wrap(yaw + step);
            turned += Math.abs(step);
            S.g.rotation.y = yaw;
            S.surprise += (clamp((Math.abs(diff) * k) / 10, 0, 1) - S.surprise) * Math.min(1, dt * 8);
            S.happy += ((Math.abs(diff) < 0.08 ? 0.8 : 0) - S.happy) * Math.min(1, dt * 4);
            // 箭頭、虛線、要轉過的弧
            tipF.set(Math.sin(yaw) * 2.1, 0.08, Math.cos(yaw) * 2.1);
            af.set(o, tipF);
            gp.set(goo.position.x, 0.05, goo.position.z);
            toG.set([o, gp]);
            for (let i = 0; i <= NA; i++) { const a = yaw + diff * (i / NA); arcPts[i].set(Math.sin(a) * RA, 0.06, Math.cos(a) * RA); }
            arc.set(arcPts);
            const far = Math.abs(diff) > Math.PI;
            arc.material.color.set(far ? 0xfb7185 : 0x6ee7a8);
            const am = yaw + diff / 2;
            mid.set(Math.sin(am) * (RA + 0.4), 0.1, Math.cos(am) * (RA + 0.4));
            ld.set(`還要轉 ${dgs(diff)}`);
            ld.show(Math.abs(diff) > 3 * D2R);
            setCls(ld, far ? 'hot mono' : 'ok mono');
            lw.set(`want ${dg(want)}`);
            lyw.set(`面向 ${dg(yaw)}`);
            if (shortOK && Math.abs(diff) < 0.05) T.done();
          },
        };
      },
    },
    // ------------------------------------------------------------ 06
    {
      id: 'bezier', title: '貝茲曲線：熱氣球航線',
      say: '航線用 4 個點畫：從 P0 出發、到 P3 抵達，中間的 <b>P1、P2</b> 像磁鐵把線拉過去（拖黃色的球）。拉 <code>t</code> 看看：線段上取點、再取點、再取點，最後那一點就在曲線上。',
      task: '拖 P1、P2 讓航線<b>繞過暴風雲</b>，按「起飛！」讓熱氣球平安抵達浮空島',
      fact: '貝茲曲線是雷諾汽車的工程師 Pierre Bézier 在 1960 年代拿來設計車身的。遊戲裡的月光弧線（story.js）和冰橋的拱（region-snow.js）都是二次貝茲曲線 <code>QuadraticBezierCurve3</code>。',
      studio: { cam: [0.4, 8.2, 12.2], target: [0.4, 1.4, -0.2], orbit: { min: 7, max: 26 } },
      run(T) {
        const P = [new V3(-4.4, 0.36, 2.2), new V3(-1.6, 3.0, 1.4), new V3(1.8, 3.4, -0.4), new V3(4.6, 2.8, -1.2)];
        const ST = { x: 0, z: 0.4, r: 1.55 }; // 暴風雲的危險範圍（雲的半徑 + 氣球的半徑）
        const NB = 56, DUR = 6;
        let t = 0.5, state = 'idle', ft = 0, stormT = 0, blocked = false, flashT = 0, nextFlash = 1.2;
        let ctrls = [], cc = null, sl = null, syncing = false;
        const hitAt = new V3();
        // 碼頭（P0）
        const dock = new THREE.Group();
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.36, 1.6).translate(0, 0.18, 0), std(0xa47148, { roughness: 0.85 }));
        deck.castShadow = deck.receiveShadow = true;
        dock.add(deck);
        const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8).translate(0, 0.45, 0), postMat = std(0x7c4a2d, { roughness: 0.9 });
        for (const [px, pz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) { const m = new THREE.Mesh(postGeo, postMat); m.position.set(px, 0, pz); m.castShadow = true; dock.add(m); }
        dock.position.set(P[0].x, 0, P[0].z);
        T.add(dock);
        // 浮空島（P3）
        const isle = new THREE.Group();
        const grass = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.2, 0.32, 28).translate(0, -0.16, 0), std(0x4ade80, { roughness: 0.8 }));
        const rock = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.2, 18).rotateX(Math.PI).translate(0, -0.32 - 1.1, 0), std(0x8b7355, { roughness: 0.95 }));
        grass.castShadow = rock.castShadow = grass.receiveShadow = true;
        const tr = tree(0.75);
        tr.position.set(0.5, 0, -0.5);
        isle.add(grass, rock, tr);
        isle.position.copy(P[3]);
        T.add(isle);
        // 暴風雲：雲、雨幕、地上的危險圈、閃電
        const storm = new THREE.Group();
        storm.position.set(ST.x, 0, ST.z);
        const cloudMat = std(0x5b6078, { roughness: 0.95 });
        for (const [cx, cy, cz, cr] of [[0, 4.5, 0, 0.95], [0.85, 4.25, 0.15, 0.72], [-0.85, 4.25, -0.1, 0.72], [0.2, 4.15, 0.75, 0.62], [-0.25, 4.2, -0.75, 0.62]]) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(cr, 18, 12), cloudMat);
          m.position.set(cx, cy, cz);
          m.castShadow = true;
          storm.add(m);
        }
        storm.add(new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 4.1, 28, 1, true).translate(0, 2.05, 0), new THREE.MeshBasicMaterial({ color: 0x9fb0d8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })));
        storm.add(disc(ST.r, 0xfb7185, 0.16), ring(ST.r, 0xfb7185, { inner: 0.94, opacity: 0.7 }));
        const boltPts = Array.from({ length: 6 }, () => new V3());
        const bolt = line(boltPts, 0xfff3b0);
        bolt.visible = false;
        storm.add(bolt);
        T.add(storm);
        T.label(new V3(ST.x, 5.35, ST.z), '暴風雲', { cls: 'hot' });
        T.label(new V3(P[0].x, 0.2, P[0].z + 1.1), 'P0 碼頭', { cls: 'plain' });
        T.label(new V3(P[3].x + 1.6, P[3].y - 0.4, P[3].z), 'P3 浮空島', { cls: 'plain' });
        // 航線：一串小珠子（撞進暴風雲的那幾顆變紅）＋一條細線
        const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), NB + 1);
        beads.frustumCulled = false;
        T.add(beads);
        const pts = Array.from({ length: NB + 1 }, () => new V3());
        const path = T.add(line(pts, 0xffd166, { opacity: 0.45 }));
        const poly = T.add(line(P.map((p) => p.clone()), 0x8b87b5, { dashed: true, opacity: 0.8 })); // P0-P1-P2-P3 控制線
        const lhit = T.label(hitAt, '會撞進暴風雲！', { cls: 'hot', dy: 0.35 });
        // de Casteljau 作圖：藍（第一層）、綠（第二層）、黃（曲線上的點）
        const A = new V3(), B = new V3(), C = new V3(), D = new V3(), E = new V3(), F = new V3();
        const lv1 = T.add(line([A, B, C], 0x7dd3fc));
        const lv2 = T.add(line([D, E], 0x6ee7a8));
        const ball = (col, r) => T.add(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color: col })));
        const bA = ball(0x7dd3fc, 0.08), bB = ball(0x7dd3fc, 0.08), bC = ball(0x7dd3fc, 0.08), bD = ball(0x6ee7a8, 0.09), bE = ball(0x6ee7a8, 0.09), bF = ball(0xffd166, 0.13);
        // 熱氣球（原點在吊籃底部）
        const bal = T.add(balloon(0xfb7185));
        bal.scale.setScalar(0.55);
        bal.position.copy(P[0]);
        const lbal = T.label(bal, '', { cls: 'mono', dy: 1.95 });
        const bez = (u, out) => {
          const v = 1 - u;
          return out.set(0, 0, 0).addScaledVector(P[0], v * v * v).addScaledVector(P[1], 3 * v * v * u).addScaledVector(P[2], 3 * v * u * u).addScaledVector(P[3], u * u * u);
        };
        const M4 = new THREE.Matrix4(), cOK = new THREE.Color(0xffd166), cBad = new THREE.Color(0xfb7185);
        function rebuild() {
          blocked = false;
          for (let i = 0; i <= NB; i++) {
            const p = bez(i / NB, pts[i]);
            const bad = Math.hypot(p.x - ST.x, p.z - ST.z) < ST.r;
            if (bad && !blocked) { blocked = true; hitAt.copy(p); }
            M4.makeTranslation(p.x, p.y, p.z);
            beads.setMatrixAt(i, M4);
            beads.setColorAt(i, bad ? cBad : cOK);
          }
          beads.instanceMatrix.needsUpdate = true;
          if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
          path.set(pts);
          poly.set(P);
          for (const c of ctrls) {
            c.stick.set([new V3(P[c.i].x, 0, P[c.i].z), P[c.i]]);
            c.dot.position.x = P[c.i].x;
            c.dot.position.z = P[c.i].z;
          }
        }
        // 兩個控制點（在自己的高度上水平拖）
        const cpMat = std(0xffd166, { emissive: 0x6b4e00, roughness: 0.4 });
        ctrls = [1, 2].map((i) => {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), cpMat);
          m.position.copy(P[i]);
          T.add(m);
          const stick = T.add(line([new V3(P[i].x, 0, P[i].z), P[i].clone()], 0xffd166, { dashed: true, opacity: 0.5 }));
          const dot = T.add(disc(0.16, 0xffd166, 0.35));
          dot.position.x = P[i].x; dot.position.z = P[i].z;
          const lab = T.label(m, `P${i} 拖我`, { cls: 'acc', dy: 0.38 });
          const y0 = P[i].y;
          T.drag(m, {
            plane: 'xz',
            clamp(p) { p.y = y0; p.x = clamp(p.x, -6.5, 6.5); p.z = clamp(p.z, -4, 4.5); },
            onStart() { lab.set(`P${i}`); },
            onMove(p) { P[i].copy(p); rebuild(); },
          });
          return { m, stick, dot, i };
        });
        rebuild();
        // t：程式碼裡的 {t} 和下面的拉桿是同一個
        function setT(v, from) {
          t = clamp(+v || 0, 0, 1);
          if (syncing) return;
          syncing = true;
          if (from !== 'code' && cc) cc.set('t', t);
          if (from !== 'slider' && sl) sl.set(t);
          syncing = false;
        }
        cc = T.code(`// 三次貝茲曲線：P0 出發、P3 抵達，P1、P2 負責「拉」
let t = {t}                  // 0 = 起點，1 = 終點
let A = lerp(P0, P1, t)      // 第一層：藍點
let B = lerp(P1, P2, t)
let C = lerp(P2, P3, t)
let D = lerp(A, B, t)        // 第二層：綠點
let E = lerp(B, C, t)
let F = lerp(D, E, t)        // 第三層：黃點，就在曲線上！

// lerp(a, b, t) = a + (b - a) * t`, {
          t: { value: 0.5, min: 0, max: 1, step: 0.01 },
        }, (v) => setT(v.t, 'code'), { title: 'de Casteljau 作圖法：一層一層取點' });
        sl = T.slider({ label: 't', min: 0, max: 1, step: 0.01, value: 0.5, on: (v) => setT(v, 'slider') });
        T.button('起飛！', () => { state = 'fly'; ft = 0; stormT = 0; }, 'hot big');
        T.stat('航線', () => (blocked ? '<span style="color:#fb7185">會穿過暴風雲</span>' : '安全'));
        return {
          update(dt, time) {
            // 暴風雲：慢慢轉、偶爾打雷
            storm.rotation.y += dt * 0.25;
            nextFlash -= dt;
            if (nextFlash < 0) {
              nextFlash = 1.4 + Math.random() * 2.4;
              flashT = 0.16;
              for (let i = 0; i < 6; i++) boltPts[i].set(i ? (Math.random() - 0.5) * 0.9 : 0, 3.9 - i * 0.75, i ? (Math.random() - 0.5) * 0.9 : 0);
              bolt.set(boltPts);
            }
            flashT -= dt;
            bolt.visible = flashT > 0;
            cloudMat.emissive.setHex(flashT > 0 ? 0x3b3f6a : 0x000000);
            // 熱氣球
            if (state === 'fly') {
              ft = Math.min(1, ft + dt / DUR);
              bez(ft, bal.position);
              if (Math.hypot(bal.position.x - ST.x, bal.position.z - ST.z) < ST.r) { state = 'storm'; stormT = 0; T.toast('哇！飛進暴風雲了！', 1600); }
              else if (ft >= 1) { state = 'done'; T.done(); T.toast('平安抵達浮空島！', 2200); }
            }
            if (state === 'storm') {
              stormT += dt;
              if (stormT > 1.6) { state = 'idle'; ft = 0; T.toast('被暴風雲吹回碼頭了……把航線拉開一點再試', 2600); }
            }
            if (state === 'idle') bal.position.copy(P[0]);
            else if (state === 'done') bal.position.copy(P[3]);
            else bez(ft, bal.position);
            const shake = state === 'storm' ? 1 : 0;
            bal.rotation.z = shake * Math.sin(time * 37) * 0.45 + (state === 'fly' ? Math.sin(time * 2.1) * 0.04 : 0);
            bal.rotation.x = shake * Math.cos(time * 29) * 0.35;
            if (shake) { bal.position.x += Math.sin(time * 43) * 0.18; bal.position.y += Math.sin(time * 53) * 0.12; bal.position.z += Math.cos(time * 31) * 0.18; }
            // de Casteljau：飛行中跟著氣球的 t，平常跟著拉桿
            const u = state === 'fly' || state === 'storm' ? ft : t;
            A.lerpVectors(P[0], P[1], u); B.lerpVectors(P[1], P[2], u); C.lerpVectors(P[2], P[3], u);
            D.lerpVectors(A, B, u); E.lerpVectors(B, C, u); F.lerpVectors(D, E, u);
            lv1.set([A, B, C]);
            lv2.set([D, E]);
            bA.position.copy(A); bB.position.copy(B); bC.position.copy(C);
            bD.position.copy(D); bE.position.copy(E); bF.position.copy(F);
            lhit.show(blocked && state !== 'done');
            lbal.set(`t = ${u.toFixed(2)}`);
            lbal.show(state === 'fly' || state === 'storm');
          },
        };
      },
    },
  ]);
})();

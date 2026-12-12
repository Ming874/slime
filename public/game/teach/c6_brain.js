'use strict';
/* ===== 第 6 章 史萊姆的大腦：追逐、群體、行為樹、打分數、攻擊預告、權重抽獎 =====
   （狀態機、尋路、聽聲音、難度曲線另一款遊戲的教學教過，這章不重複）
   每個場景的「大腦」都只有十幾行：學生改黃色的數字，畫面上的史萊姆立刻換一種想法。 */
(() => {
  const { clamp, lerp, rnd, ease, std, ring, disc, line, arrow, rrect, species } = TEACH.lib;
  const V3 = THREE.Vector3;
  const TAU = Math.PI * 2;
  // 轉到角度 b：走最短的那一邊，每次轉 k 的比例
  const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  // 拖曳時把位置夾在圓圈裡（貼地）
  const inCircle = (cx, cz, r) => (p) => {
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d > r) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; }
    p.y = 0;
  };
  // 一團凝膠（果凍球，底部貼地）
  function goo(color = 0xfbbf24, r = 0.26) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16).scale(1, 0.78, 1).translate(0, r * 0.78, 0), std(color, { roughness: 0.15, transparent: true, opacity: 0.92 }));
    m.castShadow = true;
    return m;
  }
  // 一隻橘貓（行為樹場景裡「可怕的東西」），面向 +z
  function cat() {
    const g = new THREE.Group(), fur = std(0xf59e0b, { roughness: 0.8 }), dark = new THREE.MeshBasicMaterial({ color: 0x1c1917 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12).scale(1, 0.8, 1.35).translate(0, 0.3, 0), fur);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12).translate(0, 0.58, 0.32), fur);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.5, 8).translate(0, 0.25, 0), fur);
    tail.position.set(0, 0.35, -0.38);
    tail.rotation.x = -0.6;
    for (const m of [body, head, tail]) { m.castShadow = true; g.add(m); }
    const earGeo = new THREE.ConeGeometry(0.08, 0.16, 8), eyeGeo = new THREE.SphereGeometry(0.03, 8, 6);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, fur);
      ear.position.set(s * 0.11, 0.8, 0.3);
      ear.rotation.z = -s * 0.25;
      const eye = new THREE.Mesh(eyeGeo, dark);
      eye.position.set(s * 0.08, 0.62, 0.52);
      g.add(ear, eye);
    }
    return g;
  }

  TEACH.chapter(5, { title: '史萊姆的大腦', sub: '追逐 · 群體 · 行為樹 · 打分數 · 預告 · 機率' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'steer', title: '追、逃、抵達',
      say: '史萊姆不會瞬間轉彎：先算出<b>想要的速度</b>（綠），再用有上限的<b>轉向力</b>（黃）＝ 想要 − 現在，慢慢把<b>現在的速度</b>（藍）扭過去。拖拖看凝膠，換個模式。',
      task: '選<b>抵達</b>，把凝膠拖到 <b>4 公尺</b>外，讓史萊姆<b>停在凝膠上</b>，而且一次都沒衝過頭',
      fact: 'Craig Reynolds 1999 年的〈Steering Behaviors For Autonomous Characters〉把追、逃、抵達整理成這幾行。遊戲裡怕生的史萊姆就是「逃」：往離開你的方向跑、速度 3.2（game.js 的 slimeStep）。',
      studio: { cam: [0, 10, 6.6], target: [0, 0, 0.5] },
      run(T) {
        const AR = 4.6; // 場地半徑
        T.add(ring(AR, 0x9aa5ff, { inner: 0.985, opacity: 0.4 }));
        const S = T.slime('grass', { scale: 0.6 });
        const G = T.add(goo(0xfbbf24, 0.28));
        G.position.set(2.6, 0, -1.6);
        const slowRing = T.add(ring(1, 0xffd166, { inner: 0.96, opacity: 0.55 }));
        const aWant = T.add(arrow(0x6ee7a8, { r: 0.05 })), aVel = T.add(arrow(0x7dd3fc, { r: 0.05 })), aSteer = T.add(arrow(0xffd166, { r: 0.04 }));
        const trailPts = Array.from({ length: 70 }, () => new V3(-2.4, 0.03, 1.4));
        const trail = T.add(line(trailPts, 0x6ee7a8, { opacity: 0.45 }));
        let mode = 'seek', maxSpeed = 3.5, slowR = 2.5, maxForce = 4;
        const pos = new V3(-2.4, 0, 1.4), vel = new V3(), want = new V3(), steer = new V3(), to = new V3();
        const head = new V3(), tipW = new V3(), tipV = new V3(), msgP = new V3();
        let d = 0, spd = 0, yaw = 0, overs = 0, flash = 0, startD = 0, dragging = false, ahead = false, trailT = 0, arrived = false;
        // 重新開始計算「這一趟」：記下出發時離凝膠多遠、衝過頭幾次
        const reset = () => { startD = Math.hypot(G.position.x - pos.x, G.position.z - pos.z); overs = 0; };
        reset();
        const LINE = { seek: 2, flee: 3, arrive: 5 };
        const c = T.code(`// 每一格（1/60 秒）都算一次
let to   = 凝膠 - 史萊姆                // 指向凝膠
let want = to.normalize() * {maxSpeed}   // 追：全速衝過去
if (逃) want = -want                     // 逃：反過來
if (抵達 && 距離 < {slowR})               // 抵達：進了黃圈
  want = want * 距離 / {slowR}           //   越近越慢
let steer = (want - vel) * 8             // 轉向力：想要 − 現在（差越多越用力）
steer = 限制長度(steer, {maxForce})       // 力氣有上限
vel = vel + steer * dt
pos = pos + vel * dt`, {
          maxSpeed: { value: 3.5, min: 1, max: 6, step: 0.1 },
          slowR: { value: 2.5, min: 0.3, max: 5, step: 0.1 },
          maxForce: { value: 4, min: 1, max: 20, step: 0.5 },
        }, (v) => { maxSpeed = v.maxSpeed; slowR = v.slowR; maxForce = v.maxForce; }, { title: '轉向行為（steering behaviors）' });
        T.choice({ label: '模式', options: [{ v: 'seek', t: '追' }, { v: 'flee', t: '逃' }, { v: 'arrive', t: '抵達' }], value: 'seek', on: (v) => { mode = v; reset(); c.mark(LINE[v]); } });
        T.button('凝膠丟遠一點', () => {
          let ok = false;
          for (let i = 0; i < 40 && !ok; i++) {
            const a = rnd(0, TAU), r = rnd(0, AR - 0.4), x = Math.cos(a) * r, z = Math.sin(a) * r;
            if (Math.hypot(x - pos.x, z - pos.z) >= 4.3) { G.position.set(x, 0, z); ok = true; }
          }
          if (!ok) { const r0 = Math.hypot(pos.x, pos.z) || 1; G.position.set((-pos.x / r0) * (AR - 0.4), 0, (-pos.z / r0) * (AR - 0.4)); }
          reset();
        });
        T.drag(G, { plane: 'xz', clamp: inCircle(0, 0, AR - 0.3), onStart: () => { dragging = true; }, onMove: () => { overs = 0; }, onEnd: () => { dragging = false; reset(); } });
        const lW = T.label(tipW, '想要', { cls: 'ok dot' }), lV = T.label(tipV, '現在', { cls: 'blu dot' });
        const lOver = T.label(msgP, '衝過頭！', { cls: 'hot' }).show(false), lArr = T.label(msgP, '到了！', { cls: 'ok' }).show(false);
        T.stat('距離', () => d.toFixed(2) + ' m');
        T.stat('速度', () => spd.toFixed(2) + ' m/s');
        T.stat('這趟衝過頭', () => overs + ' 次');
        const AK = 0.42, Y = 0.95; // 箭頭：每 1 m/s 畫 0.42 公尺長，畫在史萊姆頭上
        return {
          update(dt, t) {
            let left = dt;
            while (left > 1e-6) {
              const h = Math.min(left, 1 / 120);
              to.set(G.position.x - pos.x, 0, G.position.z - pos.z);
              const dd = to.length();
              if (dd > 1e-5) want.copy(to).multiplyScalar(maxSpeed / dd); else want.set(0, 0, 0);
              if (mode === 'flee') want.negate();
              if (mode === 'arrive' && dd < slowR) want.multiplyScalar(dd / slowR);
              steer.subVectors(want, vel).multiplyScalar(8);
              const sl = steer.length();
              if (sl > maxForce) steer.multiplyScalar(maxForce / sl);
              vel.addScaledVector(steer, h);
              pos.addScaledVector(vel, h);
              // 場地邊緣：推回來，往外的速度去掉（沿著邊滑）
              const r = Math.hypot(pos.x, pos.z);
              if (r > AR) {
                const nx = pos.x / r, nz = pos.z / r, vn = vel.x * nx + vel.z * nz;
                pos.x = nx * AR; pos.z = nz * AR;
                if (vn > 0) { vel.x -= vn * nx; vel.z -= vn * nz; }
              }
              // 衝過頭：本來朝著凝膠走，下一刻變成背對凝膠，而且還很快
              const tx = G.position.x - pos.x, tz = G.position.z - pos.z, dn = Math.hypot(tx, tz), dot = vel.x * tx + vel.z * tz, sp = vel.length();
              if (ahead && dot < 0 && dn < 1.2 && sp > 0.35 && !dragging) { overs++; flash = 1.2; }
              ahead = dot > 0;
              left -= h;
            }
            d = Math.hypot(G.position.x - pos.x, G.position.z - pos.z);
            spd = vel.length();
            // 史萊姆：位置、面向、跳一跳
            S.g.position.set(pos.x, 0, pos.z);
            if (spd > 0.15) yaw = turnTo(yaw, Math.atan2(vel.x, vel.z), Math.min(1, dt * 10));
            S.g.rotation.y = yaw;
            const k = Math.min(1, spd / 2.5);
            S.lift = Math.abs(Math.sin(t * 9)) * 0.14 * k;
            S.sq = 1 + Math.sin(t * 18) * 0.05 * k;
            arrived = d < 0.35 && spd < 0.2;
            flash = Math.max(0, flash - dt);
            S.happy = arrived ? 1 : Math.max(0, S.happy - dt * 2);
            S.surprise = mode === 'flee' ? clamp(spd / maxSpeed, 0, 1) * 0.8 : flash > 0 ? 0.8 : 0;
            // 三支箭頭：想要（綠）、現在（藍）、轉向 = 想要 − 現在（黃，從藍的尖端指到綠的尖端）
            head.set(pos.x, Y, pos.z);
            tipW.copy(head).addScaledVector(want, AK);
            tipV.copy(head).addScaledVector(vel, AK);
            aWant.set(head, tipW); aVel.set(head, tipV); aSteer.set(tipV, tipW);
            lW.show(want.length() > 0.6); lV.show(spd > 0.6);
            slowRing.visible = mode === 'arrive';
            slowRing.position.set(G.position.x, 0.015, G.position.z);
            slowRing.scale.set(slowR, 1, slowR);
            trailT -= dt;
            if (trailT <= 0) { trailT = 0.04; const p = trailPts.pop(); p.set(pos.x, 0.03, pos.z); trailPts.unshift(p); trail.set(trailPts); }
            msgP.set(pos.x, 1.55, pos.z);
            lOver.show(flash > 0); lArr.show(arrived && flash <= 0);
            if (mode === 'arrive' && !dragging && arrived && startD >= 4 && overs === 0) T.done();
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'boids', title: '史萊姆群：三條規則',
      say: '每隻小史萊姆只看<b>視野裡的鄰居</b>，照三條規則走：① <b>分開</b>（別撞到）② <b>對齊</b>（跟鄰居同方向）③ <b>靠攏</b>（往鄰居中間靠）。顏色＝牠面向哪裡。',
      task: '調三條規則和視野，讓 40 隻變成<b>同一群</b>、<b>整齊度 90% 以上</b>、而且<b>沒擠成一團</b>，維持 2 秒',
      fact: 'Craig Reynolds 1986 年做出 boids，只靠這三條規則就像真的鳥群、魚群。電影《蝙蝠俠大顯神威》（1992）的蝙蝠群和企鵝群就是用它做的。',
      studio: { cam: [0, 13.5, 6], target: [0, 0, 0.4], orbit: { min: 5, max: 30 } },
      run(T) {
        const N = 40, AR = 6.4, SEP = 0.75, LINK = 1.6, MAXS = 2.4, MINS = 0.9, MAXF = 3;
        const X = new Float32Array(N), Z = new Float32Array(N), VX = new Float32Array(N), VZ = new Float32Array(N);
        const AX = new Float32Array(N), AZ = new Float32Array(N), YAW = new Float32Array(N), PH = new Float32Array(N), par = new Int16Array(N);
        let R = 1.2, wSep = 1.5, wAli = 0, wCoh = 0, order = 0, groups = N, crowd = 0, hold = 0, fx = 0, fz = 0;
        const scatter = () => {
          for (let i = 0; i < N; i++) {
            const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * (AR - 0.8), b = rnd(0, TAU), s = rnd(1, 2);
            X[i] = Math.cos(a) * r; Z[i] = Math.sin(a) * r; VX[i] = Math.cos(b) * s; VZ[i] = Math.sin(b) * s;
            YAW[i] = Math.atan2(VX[i], VZ[i]); PH[i] = rnd(0, TAU);
          }
          hold = 0;
        };
        scatter();
        // 轉向：想往 (dx, dz) 方向全速走 → 想要 − 現在（有上限），乘上權重加進去
        const push = (i, dx, dz, w) => {
          const L = Math.hypot(dx, dz);
          if (L < 1e-6 || w <= 0) return;
          let sx = (dx / L) * MAXS - VX[i], sz = (dz / L) * MAXS - VZ[i];
          const sl = Math.hypot(sx, sz);
          if (sl > MAXF) { sx *= MAXF / sl; sz *= MAXF / sl; }
          fx += sx * w; fz += sz * w;
        };
        const step = (h) => {
          const R2 = R * R, S2 = SEP * SEP;
          for (let i = 0; i < N; i++) {
            let sx = 0, sz = 0, ns = 0, ax = 0, az = 0, cx = 0, cz = 0, n = 0;
            for (let j = 0; j < N; j++) {
              if (j === i) continue;
              const dx = X[j] - X[i], dz = Z[j] - Z[i], d2 = dx * dx + dz * dz;
              if (d2 < R2) { n++; ax += VX[j]; az += VZ[j]; cx += dx; cz += dz; }
              if (d2 < S2 && d2 > 1e-8) { const dd = Math.sqrt(d2), k = (SEP - dd) / (SEP * dd); sx -= dx * k; sz -= dz * k; ns++; }
            }
            fx = 0; fz = 0;
            if (ns) push(i, sx, sz, wSep);          // ① 分開
            if (n) { push(i, ax, az, wAli); push(i, cx, cz, wCoh); } // ② 對齊 ③ 靠攏
            const r = Math.hypot(X[i], Z[i]);
            if (r > AR - 1.6) push(i, -X[i], -Z[i], ((r - (AR - 1.6)) / 1.6) * 2.5); // 池子邊緣：轉回來
            fx += (Math.random() - 0.5) * 1.5; fz += (Math.random() - 0.5) * 1.5;    // 一點點隨機
            AX[i] = fx; AZ[i] = fz;
          }
          for (let i = 0; i < N; i++) {
            let vx = VX[i] + AX[i] * h, vz = VZ[i] + AZ[i] * h;
            const s = Math.hypot(vx, vz);
            if (s > MAXS) { vx *= MAXS / s; vz *= MAXS / s; }
            else if (s < MINS) { if (s < 1e-5) { vx = MINS; vz = 0; } else { vx *= MINS / s; vz *= MINS / s; } }
            VX[i] = vx; VZ[i] = vz;
            X[i] += vx * h; Z[i] += vz * h;
            const r = Math.hypot(X[i], Z[i]);
            if (r > AR) { X[i] *= AR / r; Z[i] *= AR / r; }
          }
        };
        // 整齊度：每隻的方向（單位向量）加起來有多長；群數：相距 LINK 公尺內的算同一群；擠成一團：身體疊在一起的對數
        const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
        const measure = () => {
          let sx = 0, sz = 0;
          for (let i = 0; i < N; i++) { const s = Math.hypot(VX[i], VZ[i]) || 1; sx += VX[i] / s; sz += VZ[i] / s; par[i] = i; }
          order = Math.hypot(sx, sz) / N;
          let g = N, ov = 0;
          const L2 = LINK * LINK;
          for (let i = 0; i < N; i++) {
            for (let j = i + 1; j < N; j++) {
              const dx = X[j] - X[i], dz = Z[j] - Z[i], d2 = dx * dx + dz * dz;
              if (d2 < 0.16) ov++;
              if (d2 < L2) { const a = find(i), b = find(j); if (a !== b) { par[a] = b; g--; } }
            }
          }
          groups = g; crowd = ov;
        };
        // 畫面：身體、眼睛都用 InstancedMesh（40 隻一次畫完）
        const body = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 16, 12).scale(1, 0.74, 1).translate(0, 0.148, 0), std(0xffffff, { roughness: 0.22 }), N);
        const eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.032, 8, 6), new THREE.MeshBasicMaterial({ color: 0x1c1917 }), N * 2);
        body.castShadow = true;
        body.frustumCulled = eyes.frustumCulled = false;
        T.add(body, eyes);
        T.add(ring(AR, 0x9aa5ff, { inner: 0.99, opacity: 0.35 }));
        const viewRing = T.add(ring(1, 0xffd166, { inner: 0.95, opacity: 0.75 }));
        const nbPos = new Float32Array(N * 6), nbGeo = new THREE.BufferGeometry();
        nbGeo.setAttribute('position', new THREE.BufferAttribute(nbPos, 3));
        const nbLines = T.add(new THREE.LineSegments(nbGeo, new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.5 })));
        nbLines.frustumCulled = false;
        const dummy = new THREE.Object3D(), col = new THREE.Color(), p0 = new V3();
        T.label(p0, '牠的視野', { cls: 'acc dot' });
        const draw = (dt, t) => {
          const k = Math.min(1, dt * 12);
          for (let i = 0; i < N; i++) {
            const dir = Math.atan2(VX[i], VZ[i]);
            YAW[i] = turnTo(YAW[i], dir, k);
            const hop = Math.abs(Math.sin(t * 9 + PH[i])), sq = 1 + (hop - 0.5) * 0.12, w = 1 / Math.sqrt(sq), y = hop * 0.07;
            dummy.position.set(X[i], y, Z[i]);
            dummy.rotation.set(0, YAW[i], 0);
            dummy.scale.set(w, sq, w);
            dummy.updateMatrix();
            body.setMatrixAt(i, dummy.matrix);
            col.setHSL((((dir / TAU) % 1) + 1) % 1, 0.72, 0.62); // 面向哪裡 → 色相
            body.setColorAt(i, col);
            const cy = Math.cos(YAW[i]), sy = Math.sin(YAW[i]);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            for (let e = 0; e < 2; e++) {
              const ox = e ? 0.075 : -0.075, oz = 0.165;
              dummy.position.set(X[i] + cy * ox + sy * oz, 0.2 + y, Z[i] - sy * ox + cy * oz);
              dummy.updateMatrix();
              eyes.setMatrixAt(i * 2 + e, dummy.matrix);
            }
          }
          body.instanceMatrix.needsUpdate = true;
          eyes.instanceMatrix.needsUpdate = true;
          if (body.instanceColor) body.instanceColor.needsUpdate = true;
          // 第 0 隻：畫出牠的視野圈，和牠看得到的鄰居
          viewRing.position.set(X[0], 0.02, Z[0]);
          viewRing.scale.set(R, 1, R);
          p0.set(X[0], 0.55, Z[0]);
          let m = 0;
          for (let j = 1; j < N; j++) {
            const dx = X[j] - X[0], dz = Z[j] - Z[0];
            if (dx * dx + dz * dz >= R * R) continue;
            const o = m * 6;
            nbPos[o] = X[0]; nbPos[o + 1] = 0.25; nbPos[o + 2] = Z[0];
            nbPos[o + 3] = X[j]; nbPos[o + 4] = 0.25; nbPos[o + 5] = Z[j];
            m++;
          }
          nbGeo.setDrawRange(0, m * 2);
          nbGeo.attributes.position.needsUpdate = true;
        };
        draw(0, 0);
        const c = T.code(`// 每隻史萊姆：只看視野 {R} 公尺內的鄰居
let sep = 太靠近的鄰居 → 把我推開       // ① 分開
let ali = 鄰居的平均方向                // ② 對齊
let coh = 鄰居的中心 - 我的位置         // ③ 靠攏

let steer = 轉向(sep) * {wSep}
          + 轉向(ali) * {wAli}
          + 轉向(coh) * {wCoh}
vel = vel + 限制長度(steer) * dt
pos = pos + vel * dt`, {
          R: { value: 1.2, min: 0.5, max: 5, step: 0.1 },
          wSep: { value: 1.5, min: 0, max: 3, step: 0.1 },
          wAli: { value: 0, min: 0, max: 3, step: 0.1 },
          wCoh: { value: 0, min: 0, max: 3, step: 0.1 },
        }, (v) => { R = v.R; wSep = v.wSep; wAli = v.wAli; wCoh = v.wCoh; hold = 0; }, { title: 'boids · 轉向(x) = 想要 − 現在（上一個場景）' });
        const only = (a, b, cc) => { c.set('wSep', a); c.set('wAli', b); c.set('wCoh', cc); };
        T.button('只有 ① 分開', () => only(1.5, 0, 0));
        T.button('只有 ② 對齊', () => only(0, 1.5, 0));
        T.button('只有 ③ 靠攏', () => only(0, 0, 1.5));
        T.button('打散', scatter);
        T.row();
        T.stat('整齊度', () => Math.round(order * 100) + '%', 'big');
        T.stat('群數', () => groups + ' 群');
        T.stat('擠成一團', () => crowd + ' 對');
        T.stat('維持', () => hold.toFixed(1) + ' 秒');
        return {
          update(dt, t) {
            let left = dt;
            while (left > 1e-6) { const h = Math.min(left, 1 / 60); step(h); left -= h; }
            measure();
            draw(dt, t);
            if (order >= 0.9 && groups === 1 && crowd <= 2) { hold += dt; if (hold >= 2) T.done(); } else hold = 0;
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'btree', title: '行為樹：從上往下問問題',
      say: '行為樹每次都<b>從根開始問</b>：「選擇」由上往下試，<b>第一個成功的就做</b>；「序列」要每一格都成功，才會做到最後的動作。點右邊的<b>條件</b>，或拖貓、拖凝膠。',
      task: '讓史萊姆做過<b>逃跑</b>、<b>去吃</b>、<b>閒晃</b>，再交換順序，讓牠<b>在貓旁邊照樣吃</b>',
      fact: '行為樹是因為《最後一戰 2》（Halo 2，2004）紅起來的：Damian Isla 在 GDC 2005 分享 Halo 2 的敵人怎麼用一棵樹管理一大堆行為，之後很多遊戲都跟著用。',
      studio: { cam: [0.6, 7.4, 6.6], target: [0.6, 0, 0.3] },
      run(T) {
        const YC = new V3(-1.1, 0, 0), YR = 2.5; // 小院子：中心、半徑
        T.add(ring(YR, 0x9aa5ff, { inner: 0.98, opacity: 0.4 })).position.set(YC.x, 0.012, YC.z);
        const clampYard = inCircle(YC.x, YC.z, YR - 0.3);
        const S = T.slime('grass', { scale: 0.5 });
        const G = T.add(goo(0xfbbf24, 0.22));
        G.position.set(YC.x + 1.4, 0, YC.z - 1.0);
        const C = T.add(cat());
        C.position.set(YC.x - 1.6, 0, YC.z - 0.6);
        C.visible = false;
        const pos = new V3(YC.x, 0, YC.z + 0.6), wanderTo = new V3(pos.x, 0, pos.z), actP = new V3();
        let hunger = 30, hungryAt = 50, scaredR = 2, swapped = false, gooBack = 0, munch = 0, yaw = 0;
        let act = 'idle', thinkT = 0, wanderT = 0, eatWithCat = false, tokT = 9;
        const seen = { flee: false, eat: false, idle: false };
        let st = {}, order = [];
        const dCat = () => (C.visible ? Math.hypot(C.position.x - pos.x, C.position.z - pos.z) : 99);
        const cond = { scared: () => dCat() < scaredR, hungry: () => hunger > hungryAt, goo: () => G.visible };
        // 樹的形狀
        const NAME = { scared: '害怕嗎？', flee: '逃跑', hungry: '餓了嗎？', goo: '有凝膠嗎？', eat: '去吃', idle: '閒晃' };
        const KIND = { root: 'sel', A: 'seq', B: 'seq', scared: 'cond', hungry: 'cond', goo: 'cond', flee: 'act', eat: 'act', idle: 'act' };
        const KIDS = { A: ['scared', 'flee'], B: ['hungry', 'goo', 'eat'] };
        const cols = () => (swapped ? ['B', 'A', 'idle'] : ['A', 'B', 'idle']);
        let boxes = {};
        const layout = () => {
          boxes = { root: [120, 10, 100, 28] };
          cols().forEach((id, ci) => {
            const cx = 58 + ci * 112;
            boxes[id] = [cx - 50, 62, 100, 28];
            (KIDS[id] || []).forEach((k, j) => { boxes[k] = [cx - 50, 110 + j * 44, 100, 28]; });
          });
        };
        layout();
        const LA = '  序列([ 害怕嗎, 逃跑 ]),            // 貓來了 → 逃';
        const LB = '  序列([ 餓了嗎, 有凝膠嗎, 去吃 ]),  // 餓了 → 吃';
        const SRC = (sw) => `// 每 0.4 秒，從根「想一次」
const 害怕嗎   = () => 貓的距離 < {scared}
const 餓了嗎   = () => 肚子餓 > {hungry}
const 有凝膠嗎 = () => 凝膠還在

選擇([                     // 由上往下，第一個成功的就做
${sw ? LB : LA}
${sw ? LA : LB}
  閒晃,                    // 上面都失敗才輪到我
])`;
        const c = T.code(SRC(false), {
          scared: { value: 2, min: 0.5, max: 4, step: 0.1 },
          hungry: { value: 50, min: 5, max: 95, step: 1 },
        }, (v) => { scaredR = v.scared; hungryAt = v.hungry; thinkT = 0; }, { title: '行為樹（behavior tree）' });
        const lAct = T.label(actP, '閒晃～', { cls: 'acc' });
        // 從根開始想一次：記下每一格的結果（ok 成功、no 失敗、run 正在做）和經過的順序
        const think = () => {
          st = {}; order = ['root'];
          let chosen = 'idle';
          for (const b of cols()) {
            order.push(b);
            if (b === 'idle') { st.idle = 'run'; chosen = 'idle'; break; }
            let ok = true;
            for (const k of KIDS[b]) {
              order.push(k);
              if (KIND[k] === 'cond') { const v = cond[k](); st[k] = v ? 'ok' : 'no'; if (!v) { ok = false; break; } }
              else { st[k] = 'run'; chosen = k; }
            }
            st[b] = ok ? 'run' : 'no';
            if (ok) break;
          }
          st.root = 'run';
          tokT = 0;
          if (chosen === 'eat' && cond.scared()) eatWithCat = true;
          if (chosen !== act) wanderT = 0;
          act = chosen;
          seen[chosen] = true;
          c.mark(chosen === 'idle' ? 8 : (chosen === 'flee') !== swapped ? 6 : 7);
          lAct.set(chosen === 'flee' ? '逃跑！' : chosen === 'eat' ? '去吃！' : '閒晃～');
          if (seen.flee && seen.eat && seen.idle && eatWithCat) T.done();
        };
        const placeGoo = () => {
          for (let i = 0; i < 30; i++) {
            const a = rnd(0, TAU), r = rnd(0.3, YR - 0.5);
            G.position.set(YC.x + Math.cos(a) * r, 0, YC.z + Math.sin(a) * r);
            if (Math.hypot(G.position.x - pos.x, G.position.z - pos.z) > 1.2) break;
          }
          G.visible = true; gooBack = 0; thinkT = 0;
        };
        const toggleGoo = () => { if (G.visible) { G.visible = false; gooBack = 0; thinkT = 0; } else placeGoo(); };
        const toggleCat = () => {
          if (C.visible && cond.scared()) { C.visible = false; thinkT = 0; return; }
          let dx = YC.x - pos.x, dz = YC.z - pos.z, dl = Math.hypot(dx, dz);
          if (dl < 0.3) { const a = rnd(0, TAU); dx = Math.cos(a); dz = Math.sin(a); dl = 1; }
          C.position.set(pos.x + (dx / dl) * 1.3, 0, pos.z + (dz / dl) * 1.3);
          clampYard(C.position);
          C.visible = true; thinkT = 0;
        };
        T.drag(G, { plane: 'xz', clamp: clampYard, onEnd: () => { thinkT = 0; } });
        T.drag(C, { plane: 'xz', clamp: clampYard, onEnd: () => { thinkT = 0; } });
        T.button('交換「逃」和「吃」的順序', () => { swapped = !swapped; layout(); c.src(SRC(swapped)); thinkT = 0; }, 'hot');
        T.button('🐱 放貓／趕走', toggleCat);
        T.button('🍮 放凝膠／拿走', toggleGoo);
        T.stat('做過', () => `逃${seen.flee ? '✓' : '·'} 吃${seen.eat ? '✓' : '·'} 晃${seen.idle ? '✓' : '·'} 貓旁邊吃${eatWithCat ? '✓' : '·'}`);
        // 右邊的樹：點條件切換真假
        const P = T.panel({ w: 340, h: 262, place: 'right' });
        const COL = { ok: '#6ee7a8', no: '#fb7185', run: '#ffd166' };
        const mid = (id) => { const b = boxes[id]; return [b[0] + b[2] / 2, b[1] + b[3] / 2]; };
        P.on((type, x, y) => {
          if (type !== 'down') return;
          for (const id in boxes) {
            const b = boxes[id];
            if (x < b[0] || x > b[0] + b[2] || y < b[1] || y > b[1] + b[3]) continue;
            if (id === 'scared') toggleCat();
            else if (id === 'hungry') { hunger = hunger > hungryAt ? 0 : 99; thinkT = 0; }
            else if (id === 'goo') toggleGoo();
            else T.toast(KIND[id] === 'act' ? '這是<b>動作</b>：前面的條件都成功，才會輪到它' : '點<b>圓圓的條件</b>可以切換真假', 1600);
            return;
          }
        });
        const drawTree = () => {
          const g = P.g;
          P.clear('#161834');
          g.lineWidth = 2;
          g.strokeStyle = 'rgba(255,255,255,.22)';
          const [rx, ry] = mid('root');
          for (const id of cols()) { const b = boxes[id]; g.beginPath(); g.moveTo(rx, ry + 14); g.lineTo(b[0] + b[2] / 2, b[1]); g.stroke(); }
          for (const id of ['A', 'B']) {
            let prev = boxes[id];
            for (const k of KIDS[id]) { const b = boxes[k]; g.beginPath(); g.moveTo(prev[0] + prev[2] / 2, prev[1] + prev[3]); g.lineTo(b[0] + b[2] / 2, b[1]); g.stroke(); prev = b; }
          }
          g.font = '600 13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
          for (const id in boxes) {
            const b = boxes[id], s = st[id], kind = KIND[id];
            rrect(g, b[0], b[1], b[2], b[3], kind === 'cond' ? 14 : 6);
            g.fillStyle = s ? COL[s] + '30' : 'rgba(255,255,255,.05)';
            g.fill();
            g.strokeStyle = s ? COL[s] : 'rgba(255,255,255,.25)';
            g.lineWidth = s === 'run' ? 2.5 : 1.5;
            g.stroke();
            g.fillStyle = s ? COL[s] : '#a9a7cf';
            g.fillText(kind === 'sel' ? '？ 選擇' : kind === 'seq' ? '→ 序列' : NAME[id], b[0] + b[2] / 2, b[1] + b[3] / 2 + 1);
          }
          // 白點：這一次「想」的時候依序經過哪幾格
          if (order.length > 1 && tokT < 0.36) {
            const f = (tokT / 0.36) * (order.length - 1), i = Math.floor(f), u = f - i;
            const a = mid(order[i]), b = mid(order[Math.min(order.length - 1, i + 1)]);
            g.fillStyle = '#fff';
            g.beginPath(); g.arc(lerp(a[0], b[0], u), lerp(a[1], b[1], u), 5, 0, TAU); g.fill();
          }
          // 右下：現在的狀況
          const sx = 236;
          g.textAlign = 'left'; g.font = '12px system-ui';
          g.fillStyle = '#a9a7cf'; g.fillText('肚子餓', sx, 116);
          g.fillStyle = '#f6f2ff'; g.fillText(Math.round(hunger) + '%', sx + 52, 116);
          g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(sx, 126, 92, 9);
          g.fillStyle = hunger > hungryAt ? '#fb7185' : '#6ee7a8'; g.fillRect(sx, 126, (92 * hunger) / 100, 9);
          g.fillStyle = '#ffd166'; g.fillRect(sx + (92 * hungryAt) / 100 - 1, 122, 2, 17);
          g.fillStyle = '#a9a7cf';
          g.fillText('貓：' + (C.visible ? dCat().toFixed(1) + ' m' : '沒有'), sx, 156);
          g.fillText('凝膠：' + (G.visible ? '有' : '沒有'), sx, 178);
          g.fillText(swapped ? '「吃」排前面' : '「逃」排前面', sx, 204);
          // 最下面：顏色說明
          g.font = '11px system-ui';
          [['ok', '成功', 12], ['no', '失敗', 62], ['run', '正在做', 112]].forEach(([k, tx, x0]) => {
            g.fillStyle = COL[k]; g.beginPath(); g.arc(x0 + 4, 248, 4, 0, TAU); g.fill();
            g.fillStyle = '#a9a7cf'; g.fillText(tx, x0 + 12, 248);
          });
          g.fillText('點圓圓的條件可以切換', 196, 248);
        };
        const moveToward = (x, z, speed, h) => {
          const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz);
          if (d < 1e-4) return;
          const s = Math.min(d, speed * h);
          pos.x += (dx / d) * s; pos.z += (dz / d) * s;
        };
        return {
          update(dt, t) {
            hunger = Math.min(100, hunger + dt * 6);
            thinkT -= dt;
            if (thinkT <= 0) { thinkT = 0.4; think(); }
            tokT += dt;
            const px = pos.x, pz = pos.z;
            if (act === 'flee') {
              const dx = pos.x - C.position.x, dz = pos.z - C.position.z, d = Math.hypot(dx, dz) || 1;
              moveToward(pos.x + dx / d, pos.z + dz / d, 2.6, dt);
            } else if (act === 'eat') {
              if (G.visible) moveToward(G.position.x, G.position.z, 1.7, dt);
            } else {
              wanderT -= dt;
              if (wanderT <= 0) { wanderT = rnd(1.5, 3); const a = rnd(0, TAU), r = rnd(0, YR - 0.6); wanderTo.set(YC.x + Math.cos(a) * r, 0, YC.z + Math.sin(a) * r); }
              moveToward(wanderTo.x, wanderTo.z, 0.8, dt);
            }
            clampYard(pos);
            // 吃：碰到凝膠，嚼 0.8 秒
            if (act === 'eat' && G.visible && Math.hypot(G.position.x - pos.x, G.position.z - pos.z) < 0.45) {
              munch += dt;
              if (munch > 0.8) { G.visible = false; hunger = 0; munch = 0; gooBack = 5; thinkT = 0; S.happy = 1; }
            } else munch = 0;
            if (!G.visible && gooBack > 0) { gooBack -= dt; if (gooBack <= 0) placeGoo(); }
            // 史萊姆的樣子
            const mvx = pos.x - px, mvz = pos.z - pz, mv = Math.hypot(mvx, mvz), spd = dt > 0 ? mv / dt : 0;
            if (mv > 1e-4) yaw = turnTo(yaw, Math.atan2(mvx, mvz), Math.min(1, dt * 10));
            S.g.position.set(pos.x, 0, pos.z);
            S.g.rotation.y = yaw;
            const k = clamp(spd / 2, 0, 1);
            S.lift = Math.abs(Math.sin(t * 10)) * 0.12 * k;
            S.surprise = act === 'flee' ? 0.9 : 0;
            S.mouth = munch > 0 ? 0.5 + 0.5 * Math.sin(t * 20) : act === 'flee' ? 0.4 : 0;
            S.happy = Math.max(0, S.happy - dt * 0.7);
            S.sleepy = act === 'idle' ? 0.25 : 0;
            if (C.visible) { C.rotation.y = Math.atan2(pos.x - C.position.x, pos.z - C.position.z); C.scale.y = 1 + Math.sin(t * 3) * 0.02; }
            actP.set(pos.x, 1.05, pos.z);
            drawTree();
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'utility', title: '效用 AI：幫每件事打分數',
      say: '史萊姆有三個需求：<b>餓、睏、無聊</b>，一直往上漲。牠幫每件事打分數＝<b>需求 × 權重</b>，最高分的就去做；都不到 30 分就發呆。改黃色的<b>權重</b>。',
      task: '調權重，讓史萊姆過完<b>一整天</b>，餓、睏、無聊<b>都沒有爆表</b>（100%）',
      fact: '《模擬市民》（2000）的小人也是這樣：有飢餓、精力、娛樂等需求，屋子裡的東西會「廣播」自己能滿足哪個需求、加幾分，小人挑分數最高的去做。',
      studio: { cam: [0.6, 6.6, 6.8], target: [0.6, 0, 0.2] },
      run(T) {
        const DAY = 60, IDLE = 30;                         // 60 秒＝一天；發呆的分數
        const NAME = ['餓', '睏', '無聊'], ACT = ['吃', '睡', '玩', '發呆'], COLS = ['#fbbf24', '#a78bfa', '#7dd3fc', '#8b87b5'];
        const RISE = [2.2, 1.5, 2.8], DROP = [14, 6, 16];  // 每秒漲多少；做那件事時每秒降多少
        const N0 = [30, 30, 35];
        const SPOT = [[-2.5, 0.7], [-0.9, -1.5], [0.7, 0.7]], HOME = [-0.9, 0.5]; // 吃、睡、玩的位置；發呆的地方
        const W = [1, 0.2, 0.3];
        const need = N0.slice(), score = [0, 0, 0, IDLE];
        const SN = 240, hist = new Float32Array(SN * 3), histA = new Uint8Array(SN);
        let x = HOME[0], z = HOME[1], act = 3, at = false, think = 0, tDay = 0, day = 1, failed = [false, false, false], speed = 2, yaw = 0, lastS = -1, wins = 0;
        const restart = () => {
          for (let a = 0; a < 3; a++) need[a] = N0[a];
          x = HOME[0]; z = HOME[1]; act = 3; at = false; think = 0; tDay = 0; day = 1; failed = [false, false, false]; lastS = -1;
          hist.fill(0); histA.fill(3);
        };
        restart();
        // 打分數，挑最高分（都不到發呆的分數就發呆）
        const decide = () => {
          let best = 3, bs = IDLE;
          for (let a = 0; a < 3; a++) { score[a] = need[a] * W[a]; if (score[a] > bs) { bs = score[a]; best = a; } }
          if (best !== act) { act = best; at = false; }
        };
        const step = (h) => {
          think -= h;
          if ((act === 3 && think <= 0) || (act < 3 && at && need[act] <= 3)) { think = 0.5; decide(); }
          for (let a = 0; a < 3; a++) if (!(at && a === act)) need[a] += RISE[a] * h;
          const tgt = act < 3 ? SPOT[act] : HOME;
          if (act === 3 || !at) {
            const dx = tgt[0] - x, dz = tgt[1] - z, d = Math.hypot(dx, dz), sp = act === 3 ? 1 : 2.4;
            if (d > 1e-6) { const s = Math.min(d, sp * h); x += (dx / d) * s; z += (dz / d) * s; }
            if (act < 3 && d < 0.05) at = true;
          } else need[act] = Math.max(0, need[act] - DROP[act] * h);
          for (let a = 0; a < 3; a++) { if (need[a] >= 100) { need[a] = 100; failed[a] = true; } }
          tDay += h;
          const si = Math.min(SN - 1, Math.floor((tDay / DAY) * SN));
          if (si !== lastS) { lastS = si; for (let a = 0; a < 3; a++) hist[si * 3 + a] = need[a]; histA[si] = act; }
          if (tDay >= DAY) { // 過完一天
            if (!failed[0] && !failed[1] && !failed[2]) { wins++; T.done(); T.toast(`第 ${day} 天：三個需求都沒爆表！`, 2200); }
            else T.toast(`第 ${day} 天：${NAME.filter((n, a) => failed[a]).join('、')} 爆表了`, 2200);
            day++; tDay = 0; lastS = -1; failed = [false, false, false];
            for (let a = 0; a < 3; a++) need[a] = N0[a];
            hist.fill(0); histA.fill(3);
          }
        };
        const c = T.code(`// 發呆時每 0.5 秒、做完一件事時：重新打分數
let 吃 = 餓   * {wEat}
let 睡 = 睏   * {wSleep}
let 玩 = 無聊 * {wPlay}
let 發呆 = 30                  // 都不急，就發呆
做(最高分的那件)               // 走過去，做到滿足才停

// 需求每秒往上漲：餓 +2.2、睏 +1.5、無聊 +2.8
// 正在做的那件每秒往下掉：吃 −14、睡 −6、玩 −16`, {
          wEat: { value: W[0], min: 0.1, max: 3, step: 0.1 },
          wSleep: { value: W[1], min: 0.1, max: 3, step: 0.1 },
          wPlay: { value: W[2], min: 0.1, max: 3, step: 0.1 },
        }, (v, k) => { W[0] = v.wEat; W[1] = v.wSleep; W[2] = v.wPlay; if (k) restart(); }, { title: '效用 AI（utility AI）· 改權重會從第 1 天重來' });
        T.choice({ label: '快轉', options: [{ v: 1, t: '×1' }, { v: 2, t: '×2' }, { v: 4, t: '×4' }], value: 2, on: (v) => { speed = v; } });
        T.button('重新開始這一天', restart);
        const clock = () => { const m = Math.floor((tDay / DAY) * 24 * 60) + 6 * 60; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
        T.stat('時間', () => `第 ${day} 天 ${clock()}`);
        T.stat('爆表', () => (failed.some(Boolean) ? NAME.filter((n, a) => failed[a]).join('、') : '還沒'), 'big');
        // 3D：碗、床、球
        const bowl = T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.18, 24).translate(0, 0.09, 0), std(0xf1f5f9, { roughness: 0.5 })));
        bowl.position.set(SPOT[0][0], 0, SPOT[0][1] + 0.62);
        const food = T.add(goo(0xfbbf24, 0.24));
        food.position.set(SPOT[0][0], 0.12, SPOT[0][1] + 0.62);
        const bed = T.add(new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.18, 0.9).translate(0, 0.09, 0), std(0xf9a8d4, { roughness: 0.8 })));
        bed.position.set(SPOT[1][0], 0, SPOT[1][1]);
        const pillow = T.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.3).translate(0, 0.05, 0), std(0xffffff, { roughness: 0.9 })));
        pillow.position.set(SPOT[1][0], 0.18, SPOT[1][1] - 0.25);
        const ball = T.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), std(0x60a5fa, { roughness: 0.4 })));
        ball.position.set(SPOT[2][0], 0.22, SPOT[2][1] + 0.62);
        for (const m of [bowl, bed, ball]) { m.castShadow = true; m.receiveShadow = true; }
        T.label(new V3(SPOT[0][0], 0.75, SPOT[0][1] + 0.62), '吃', { cls: 'dot' });
        T.label(new V3(SPOT[1][0] + 0.75, 0.6, SPOT[1][1]), '睡', { cls: 'dot' });
        T.label(new V3(SPOT[2][0], 0.85, SPOT[2][1] + 0.62), '玩', { cls: 'dot' });
        const S = T.slime('honey', { scale: 0.5 });
        const headP = new V3();
        const lDo = T.label(headP, '', { cls: 'acc' });
        // 右邊：需求條、分數、一整天的折線圖
        const P = T.panel({ w: 340, h: 250, place: 'right' });
        const drawPanel = () => {
          const g = P.g;
          P.clear('#161834');
          g.textBaseline = 'middle';
          for (let a = 0; a < 4; a++) {
            const y = 16 + a * 22, on = a === act;
            if (on) { g.fillStyle = 'rgba(255,209,102,.13)'; g.fillRect(4, y - 10, 332, 20); }
            g.font = on ? '700 13px system-ui' : '13px system-ui';
            g.textAlign = 'left';
            g.fillStyle = COLS[a];
            g.fillText(a < 3 ? NAME[a] : '—', 10, y);
            if (a < 3) {
              g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(44, y - 5, 120, 10);
              g.fillStyle = failed[a] ? '#fb7185' : COLS[a]; g.fillRect(44, y - 5, (120 * need[a]) / 100, 10);
              g.fillStyle = '#dcd8f4'; g.font = '12px system-ui'; g.fillText(Math.round(need[a]) + '%', 170, y);
            }
            g.textAlign = 'right';
            g.fillStyle = on ? '#ffd166' : '#a9a7cf';
            g.font = on ? '700 13px system-ui' : '13px system-ui';
            g.fillText(`${ACT[a]} ${Math.round(a < 3 ? need[a] * W[a] : IDLE)} 分`, 330, y);
          }
          // 一整天的折線
          const x0 = 30, x1 = 330, y0 = 232, y1 = 112, Y = (v) => y0 - ((y0 - y1) * v) / 100;
          g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.stroke();
          g.strokeStyle = 'rgba(251,113,133,.8)'; g.setLineDash([5, 4]);
          g.beginPath(); g.moveTo(x0, Y(100)); g.lineTo(x1, Y(100)); g.stroke(); g.setLineDash([]);
          g.font = '10px system-ui'; g.textAlign = 'right'; g.fillStyle = '#fb7185'; g.fillText('100%', x0 - 3, Y(100));
          g.fillStyle = '#a9a7cf'; g.fillText('0', x0 - 3, y0);
          const n = Math.max(0, lastS);
          for (let i = 0; i <= n; i++) { g.fillStyle = COLS[histA[i]]; g.globalAlpha = 0.55; g.fillRect(x0 + ((x1 - x0) * i) / SN, y0 + 3, (x1 - x0) / SN + 0.5, 5); }
          g.globalAlpha = 1;
          for (let a = 0; a < 3; a++) {
            g.strokeStyle = COLS[a]; g.lineWidth = 2; g.beginPath();
            for (let i = 0; i <= n; i++) { const px = x0 + ((x1 - x0) * i) / SN, py = Y(hist[i * 3 + a]); if (i) g.lineTo(px, py); else g.moveTo(px, py); }
            g.stroke();
          }
          const nx = x0 + ((x1 - x0) * tDay) / DAY;
          g.strokeStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(nx, y1 - 4); g.lineTo(nx, y0 + 8); g.stroke();
          g.textAlign = 'left'; g.fillStyle = '#a9a7cf'; g.fillText('06:00', x0, 244); g.textAlign = 'right'; g.fillText('隔天 06:00', x1, 244);
        };
        return {
          update(dt, t) {
            let left = dt * speed;
            while (left > 1e-6) { const h = Math.min(left, 1 / 60); step(h); left -= h; }
            // 史萊姆的樣子：走路跳一跳；吃東西張嘴；睡覺閉眼躺在床上；玩的時候跳很高、球也在跳
            const doing = act < 3 && at;
            const tgt = act < 3 ? SPOT[act] : HOME, dx = tgt[0] - x, dz = tgt[1] - z;
            if (Math.hypot(dx, dz) > 0.05) yaw = turnTo(yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
            else if (doing && act !== 1) yaw = turnTo(yaw, 0, Math.min(1, dt * 6));
            S.g.position.set(x, 0, z);
            S.g.rotation.y = yaw;
            const walking = !doing && Math.hypot(dx, dz) > 0.05;
            S.lift = doing && act === 1 ? 0.18 : doing && act === 2 ? Math.abs(Math.sin(t * 7)) * 0.35 : walking ? Math.abs(Math.sin(t * 10)) * 0.1 : 0;
            S.sleepy = doing && act === 1 ? 1 : act === 3 ? 0.3 : 0;
            S.blink = doing && act === 1 ? 1 : 0;
            S.autoBlink = !(doing && act === 1);
            S.mouth = doing && act === 0 ? 0.5 + 0.5 * Math.sin(t * 18) : 0;
            S.happy = doing && act === 2 ? 1 : doing && act === 0 ? 0.6 : 0;
            S.surprise = Math.max(need[0], need[1], need[2]) > 85 ? 0.6 : 0;
            ball.position.y = 0.22 + (doing && act === 2 ? Math.abs(Math.sin(t * 7 + 1.2)) * 0.5 : 0);
            food.visible = !(doing && act === 0 && need[0] < 6);
            headP.set(x, 1.05 + S.lift, z);
            lDo.set(doing ? ['吃吃吃', 'Zzz…', '玩！'][act] : act === 3 ? '發呆…' : `走去${ACT[act]}`);
            c.mark(act + 1);
            drawPanel();
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'telegraph', title: '王的攻擊預告',
      say: '大招之前先<b>預告</b>：紅圈先出現、慢慢填滿，滿了才砸下來。預告越長越公平，太短就是「看到了也來不及」。用 <b>W A S D</b> 移動藍色的你。',
      task: '把預告調到 <b>0.6 秒以上</b>，用 W A S D <b>連續閃過 5 次</b>（之後可以試試 0.2 秒）',
      fact: '人從看到東西到按下按鍵，大約要 0.25 秒。遊戲的風暴王：落雷的預警圈亮 1.6 秒才劈下來（陪伴模式 2.2 秒、多人再多 0.3 秒抵銷網路延遲），雨滴彈預警 0.8 秒（sky-boss.js 的 BOLT、RAIN）。',
      studio: { cam: [0, 10.5, 8.5], target: [0, 0, 0.4] },
      run(T) {
        const AR = 6, SPD = 6, KR = 1.25, PR = 0.35; // 場地半徑、你的速度、王的身體半徑、你的半徑
        T.add(ring(AR, 0x9aa5ff, { inner: 0.985, opacity: 0.4 }));
        const K = T.slime('obsid', { scale: 1.4 });
        const Pl = T.slime('salt', { scale: 0.42 });
        const pRing = T.add(ring(0.55, 0x7dd3fc, { inner: 0.8, opacity: 0.9 })); // 你腳下的藍圈（史萊姆的 Group 是共用的，不掛東西在上面）
        const fillD = T.add(disc(1, 0xfb7185, 0.35)), edge = T.add(ring(1, 0xfb7185, { inner: 0.9, opacity: 0.95 })), wave = T.add(ring(1, 0xffd166, { inner: 0.8, opacity: 0.8 }));
        fillD.visible = edge.visible = wave.visible = false;
        let warn = 1, R = 1.8, Rused = 1.8, warnUsed = 1, ph = 'wait', phT = 0, paused = false, peak = 3, kLift = 0;
        let kSq = 1, kSv = 0, pSq = 1, pSv = 0, stun = 0, hearts = 3, streak = 0, pYaw = Math.PI, kYaw = 0, msgT = 0, waveT = 9;
        const kPos = new V3(0, 0, -2), kFrom = new V3(), aim = new V3(), pPos = new V3(0, 0, 2.5), kb = new V3(), pHead = new V3();
        const held = { w: false, a: false, s: false, d: false };
        const KEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' };
        T.key((e) => { const k = KEYS[e.code]; if (!k) return false; held[k] = true; if (ph === 'wait') { ph = 'gap'; phT = 0; } return true; });
        T.keyUp((e) => { const k = KEYS[e.code]; if (k) held[k] = false; });
        const clearKeys = () => { held.w = held.a = held.s = held.d = false; };
        window.addEventListener('blur', clearKeys);
        T.onDispose(() => window.removeEventListener('blur', clearKeys));
        let ch = null;
        const c = T.code(`// 王的一次攻擊
const 落點 = 你.位置                // 鎖定你「現在」站的地方
紅圈.出現(落點, 半徑 {R})
王.跳起來()
await 等({warn})                    // 預告：紅圈慢慢填滿
王.砸下去(落點)
if (距離(你, 落點) < {R}) 你.扣一顆心()
else 閃過次數++
await 等(1)                         // 落地、喘口氣，再來一次`, {
          warn: { value: 1, min: 0.2, max: 1.5, step: 0.05 },
          R: { value: 1.8, min: 1, max: 3, step: 0.1 },
        }, (v) => { warn = v.warn; R = v.R; if (ch) ch.set(v.warn); }, { title: '攻擊預告（telegraph）' });
        ch = T.choice({ label: '預告', options: [0.2, 0.4, 0.6, 1, 1.5].map((v) => ({ v, t: v + ' 秒' })), value: 1, on: (v) => c.set('warn', v) });
        T.toggle({ label: '暫停攻擊', value: false, on: (v) => { paused = v; } });
        T.stat('連續閃過', () => `${streak} 次`, 'big');
        T.stat('心', () => '❤'.repeat(Math.max(0, hearts)) + '♡'.repeat(Math.max(0, 3 - hearts)));
        const lStart = T.label(pHead, '按 W A S D 開始', { cls: 'acc' });
        const lMsg = T.label(pHead, '', { cls: 'ok big' }).show(false);
        const say = (html, cls) => { lMsg.set(html); lMsg.el.className = 'tl big ' + cls; msgT = 1.1; };
        const startAttack = () => {
          aim.set(pPos.x, 0, pPos.z);
          const r = Math.hypot(aim.x, aim.z);
          if (r > AR - 0.5) aim.multiplyScalar((AR - 0.5) / r);
          kFrom.copy(kPos); warnUsed = warn; Rused = R; ph = 'air'; phT = 0;
          peak = 1.2 + warnUsed * 2.4;
          edge.visible = fillD.visible = true;
          edge.position.set(aim.x, 0.016, aim.z); edge.scale.set(Rused, 1, Rused);
          fillD.position.set(aim.x, 0.012, aim.z); fillD.scale.set(0.001, 1, 0.001);
        };
        const land = () => {
          ph = 'land'; phT = 0; kLift = 0; kPos.copy(aim);
          kSq = 0.55; kSv = 0;
          edge.visible = fillD.visible = false;
          wave.visible = true; waveT = 0; wave.position.set(aim.x, 0.02, aim.z);
          const dx = pPos.x - aim.x, dz = pPos.z - aim.z, d = Math.hypot(dx, dz);
          if (d < Rused) { // 被砸到：彈開、扣一顆心
            hearts--; streak = 0; stun = 0.4; pSq = 0.6; pSv = 0;
            const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0;
            kb.set(nx * 9, 0, nz * 9);
            say('−1 ❤', 'hot');
            if (hearts <= 0) { hearts = 3; T.toast('心用完了！補滿，再來一次', 1800); }
          } else if (warnUsed >= 0.6 - 1e-6) {
            streak++;
            say(`閃過！${streak}`, 'ok');
            if (streak >= 5) T.done();
          } else say('閃過了！（預告短於 0.6 秒不算）', 'acc');
        };
        return {
          update(dt, t) {
            // 你：W A S D（按著才走）
            let ix = (held.d ? 1 : 0) - (held.a ? 1 : 0), iz = (held.s ? 1 : 0) - (held.w ? 1 : 0);
            const il = Math.hypot(ix, iz);
            if (il > 0) { ix /= il; iz /= il; }
            stun = Math.max(0, stun - dt);
            let left = dt;
            while (left > 1e-6) {
              const h = Math.min(left, 1 / 120), sp = stun > 0 ? 0 : SPD;
              pPos.x += (ix * sp + kb.x) * h; pPos.z += (iz * sp + kb.z) * h;
              kb.multiplyScalar(Math.exp(-7 * h));
              const r = Math.hypot(pPos.x, pPos.z);
              if (r > AR - PR) pPos.multiplyScalar((AR - PR) / r);
              // 王在地上的時候，身體會擋住你
              if (kLift < 0.3) {
                const dx = pPos.x - kPos.x, dz = pPos.z - kPos.z, d = Math.hypot(dx, dz), m = KR + PR;
                if (d < m && d > 1e-4) { pPos.x = kPos.x + (dx / d) * m; pPos.z = kPos.z + (dz / d) * m; }
              }
              // 兩隻的果凍彈簧（落地壓扁再彈回來）
              const kt = ph === 'air' ? (phT / warnUsed < 0.7 ? 1.15 : 0.9) : 1;
              kSv += ((kt - kSq) * 150 - kSv * 8) * h; kSq += kSv * h;
              pSv += ((1 - pSq) * 150 - pSv * 8) * h; pSq += pSv * h;
              left -= h;
            }
            // 王：等 → 跳（紅圈填滿）→ 落地 → 等
            if (ph === 'gap') { if (!paused) { phT += dt; if (phT >= 0.6) startAttack(); } }
            else if (ph === 'air') {
              phT += dt;
              const u = Math.min(1, phT / warnUsed);
              kPos.lerpVectors(kFrom, aim, ease.inOut(Math.min(1, u / 0.85)));
              kLift = u < 0.7 ? peak * ease.out(u / 0.7) : peak * (1 - ((u - 0.7) / 0.3) ** 2);
              fillD.scale.set(Math.max(0.001, Rused * u), 1, Math.max(0.001, Rused * u));
              if (u >= 1) land();
            } else if (ph === 'land') { phT += dt; if (phT >= 0.45) { ph = 'gap'; phT = 0; } }
            waveT += dt;
            if (wave.visible) {
              const s = Rused * (0.6 + waveT * 3);
              wave.scale.set(s, 1, s);
              wave.material.opacity = Math.max(0, 0.8 * (1 - waveT / 0.35));
              if (waveT > 0.35) wave.visible = false;
            }
            // 樣子
            K.g.position.set(kPos.x, 0, kPos.z);
            K.lift = Math.max(0, kLift);
            K.sq = clamp(kSq, 0.5, 1.5);
            kYaw = turnTo(kYaw, Math.atan2(pPos.x - kPos.x, pPos.z - kPos.z), Math.min(1, dt * 5));
            K.g.rotation.y = kYaw;
            K.mouth = ph === 'air' ? 0.7 : 0;
            K.surprise = ph === 'air' ? 0.4 : 0;
            Pl.g.position.set(pPos.x, 0, pPos.z);
            if (il > 0 && stun <= 0) pYaw = turnTo(pYaw, Math.atan2(ix, iz), Math.min(1, dt * 14));
            Pl.g.rotation.y = pYaw;
            Pl.lift = il > 0 && stun <= 0 ? Math.abs(Math.sin(t * 14)) * 0.12 : 0;
            Pl.sq = clamp(pSq, 0.5, 1.5);
            const danger = ph === 'air' && Math.hypot(pPos.x - aim.x, pPos.z - aim.z) < Rused;
            Pl.surprise = danger || stun > 0 ? 1 : 0;
            Pl.mouth = danger ? 0.6 : 0;
            Pl.happy = msgT > 0 && streak > 0 && stun <= 0 ? 1 : 0;
            pRing.position.set(pPos.x, 0.013, pPos.z);
            pHead.set(pPos.x, 1.05, pPos.z);
            lStart.show(ph === 'wait');
            c.mark(ph === 'air' ? 4 : ph === 'land' ? 5 : ph === 'gap' ? 8 : null); // 現在跑到程式的哪一行
            msgT -= dt;
            lMsg.show(msgT > 0);
          },
        };
      },
    },
    // ------------------------------------------------------------ 06
    {
      id: 'loot', title: '權重抽獎：稀有史萊姆有多稀有',
      say: '遊戲怎麼決定生出哪一種史萊姆？把每種的<b>權重</b>排成一條帶子，丟一個 0～總權重 的亂數 <code>r</code>，一路減過去，<b>減到 ≤ 0 的那一段</b>就是牠。',
      task: '改權重，讓<b>稀有</b>的螢光青草在<b>抽 1000 次</b>裡大約佔 <b>5%</b>（4%～6%）',
      fact: '這就是 game.js 的 spawnSlime：一個區域第一次打開時抽 28 隻（低畫質 18 隻），森林的權重是青草 10、蜂蜜 4、螢光青草 3（晚上才看得到），所以稀有大約 3 ÷ 17 ≈ 18%。很多抽卡遊戲還有「保底」，實際機率會比寫的高。',
      studio: { cam: [0.9, 2.6, 7.4], target: [0.9, 0.5, 0] },
      run(T) {
        const IDS = ['grass', 'honey', 'glowgrass'];
        const LIST = IDS.map((id) => { const s = species(id); return { id, name: s.name, color: s.color, rar: s.rar, w: s.w }; });
        if (LIST[2].name === LIST[0].name) Object.assign(LIST[2], { name: '螢光青草史萊姆', color: '#a3f7b5', rar: 3, w: 3 }); // 遊戲還沒載入時的備用
        const SHORT = LIST.map((s) => String(s.name).replace('史萊姆', ''));
        const W = [10, 4, 3], counts = [0, 0, 0], shown = [0, 0, 0], hop = [9, 9, 9];
        let total = 0, miss = 0, pity = false, anim = null, steps = '', lastBatch = '', pointer = -1; // pointer：上一次抽完，指針停在帶子的哪裡（0～1；-1 不畫）
        const rigs = IDS.map((id, i) => { const r = T.slime(id, { scale: 0.55 }); r.g.position.set(-1.9 + i * 1.3, 0, 0); r.g.rotation.y = 0.12; return r; });
        const tagP = rigs.map((r) => new V3(r.g.position.x, 1.12, 0));
        const tags = rigs.map((r, i) => T.label(tagP[i], '', { cls: 'mono' }));
        const fmtW = (v) => (Math.round(v) === v ? String(v) : v.toFixed(1));
        const clearCounts = () => { counts.fill(0); total = 0; miss = 0; steps = ''; lastBatch = ''; anim = null; pointer = -1; };
        const c = T.code(`// game.js · spawnSlime：森林區要生哪一種？
const list = [
  { id: 'grass',     w: {w0} },   // 青草（普通）
  { id: 'honey',     w: {w1} },   // 蜂蜜（優良）
  { id: 'glowgrass', w: {w2} },   // 螢光青草（稀有）
]
let r = Math.random() * 總權重     // 0 ～ 總權重 之間
for (const s of list) {
  if ((r -= s.w) <= 0) return s    // 減到 ≤ 0：就是這一段
}`, {
          w0: { value: 10, min: 0, max: 60, step: 1 },
          w1: { value: 4, min: 0, max: 30, step: 1 },
          w2: { value: 3, min: 0, max: 10, step: 0.1 },
        }, (v) => { W[0] = v.w0; W[1] = v.w1; W[2] = v.w2; clearCounts(); }, { title: 'game.js · spawnSlime（權重抽獎）' });
        const tot = () => W[0] + W[1] + W[2];
        const prob = (i) => { const s = tot(); return s > 0 ? W[i] / s : i === 0 ? 1 : 0; };
        // 指針停的位置（0～1）：亂數 r ÷ 總權重；保底的話停在稀有那一段的中間
        const fracOf = (a) => { const s = tot(); if (!(s > 0)) return 0.5; return Math.min(0.999, a.forced ? (W[0] + W[1] + W[2] / 2) / s : a.r0 / s); };
        // 抽一次（跟遊戲一樣：權重全是 0 的話，就是第一種）
        const roll = () => {
          if (pity && miss >= 10) { miss = 0; return { k: 2, r0: -1, forced: true }; }
          const r0 = Math.random() * tot();
          let r = r0, k = 0;
          for (let i = 0; i < 3; i++) { if ((r -= W[i]) <= 0) { k = i; break; } }
          if (k === 2) miss = 0; else miss++;
          return { k, r0, forced: false };
        };
        const add = (k) => { counts[k]++; total++; };
        const finish = () => {
          if (!anim) return;
          const a = anim;
          anim = null;
          add(a.k);
          hop[a.k] = 0;
          pointer = fracOf(a);
          if (a.forced) steps = `保底！連續 10 次沒中 → 直接給${SHORT[2]}`;
          else {
            let r = a.r0;
            const parts = [`r = ${a.r0.toFixed(1)}`];
            for (let i = 0; i <= a.k; i++) { r -= W[i]; parts.push(`−${fmtW(W[i])} = ${r.toFixed(1)}`); }
            steps = parts.join(' → ') + ` ≤ 0 → ${SHORT[a.k]}`;
          }
        };
        T.button('抽 1 次', () => { finish(); const r = roll(); anim = { ...r, t: 0 }; steps = ''; }, 'hot');
        const batch = (n) => {
          finish();
          let rare = 0;
          for (let i = 0; i < n; i++) { const r = roll(); add(r.k); if (r.k === 2) rare++; }
          lastBatch = `這 ${n} 抽：稀有 ${((rare / n) * 100).toFixed(1)}%`;
          steps = '';
          pointer = -1;
          for (let i = 0; i < 3; i++) hop[i] = 0;
          if (n >= 1000) {
            const f = rare / n;
            if (f >= 0.04 && f <= 0.06) { T.done(); T.toast(`${lastBatch}，剛好！`, 2200); }
            else T.toast(lastBatch, 1600);
          }
        };
        T.button('抽 100 次', () => batch(100));
        T.button('抽 1000 次', () => batch(1000));
        T.button('清空', () => { clearCounts(); for (let i = 0; i < 3; i++) shown[i] = 0; });
        T.toggle({ label: '保底：連 10 次沒中稀有，下一次必中', value: false, on: (v) => { pity = v; miss = 0; } });
        T.stat('稀有應該', () => (prob(2) * 100).toFixed(1) + '%');
        T.stat('實際抽到', () => (total ? ((counts[2] / total) * 100).toFixed(1) + '%' : '—'), 'big');
        // 右邊：轉盤帶 + 長條圖
        const P = T.panel({ w: 340, h: 262, place: 'right' });
        const SX = 14, SW = 312, SY = 32, SH = 30;
        const drawPanel = () => {
          const g = P.g, s = tot();
          P.clear('#161834');
          g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '12px system-ui';
          g.fillStyle = '#a9a7cf'; g.fillText(`轉盤帶　總權重 = ${fmtW(+s.toFixed(1))}`, SX, 16);
          if (pity) { g.textAlign = 'right'; g.fillStyle = '#ffd166'; g.fillText(`保底：已經 ${miss} 次沒中`, SX + SW, 16); g.textAlign = 'left'; }
          // 帶子：每一段的寬度 = 權重 ÷ 總權重
          let x = SX;
          for (let i = 0; i < 3; i++) {
            const w = s > 0 ? (SW * W[i]) / s : i === 0 ? SW : 0;
            if (w > 0.5) {
              g.fillStyle = LIST[i].color; g.globalAlpha = 0.85; g.fillRect(x, SY, w, SH); g.globalAlpha = 1;
              g.strokeStyle = '#161834'; g.lineWidth = 2; g.strokeRect(x, SY, w, SH);
              if (w > 30) { g.fillStyle = '#1c1917'; g.font = '600 11px system-ui'; g.textAlign = 'center'; g.fillText(w > 60 ? `${SHORT[i]} ${fmtW(W[i])}` : fmtW(W[i]), x + w / 2, SY + SH / 2); }
            }
            x += w;
          }
          // 指針
          let px = pointer >= 0 ? SX + pointer * SW : -1;
          if (anim) { // 轉兩圈多，慢慢停在 r 的位置
            const k = ease.out(Math.min(1, anim.t / 1.1)), frac = fracOf(anim);
            px = SX + (k >= 1 ? frac : (((2 + frac) * k) % 1)) * SW;
          }
          if (px >= 0) {
            g.fillStyle = '#fff'; g.beginPath(); g.moveTo(px, SY - 2); g.lineTo(px - 6, SY - 11); g.lineTo(px + 6, SY - 11); g.closePath(); g.fill();
            g.fillRect(px - 1, SY, 2, SH);
          }
          g.textAlign = 'left'; g.font = '11px system-ui'; g.fillStyle = '#f6f2ff';
          const msg = steps || lastBatch || '按「抽 1 次」看指針停在哪一段';
          if (g.measureText(msg).width > SW) g.font = '9.5px system-ui';
          g.fillText(msg, SX, 80);
          // 長條圖：抽到的比例（彩色）和應該的比例（白線）
          for (let i = 0; i < 3; i++) {
            const y = 104 + i * 46, p = prob(i);
            shown[i] = lerp(shown[i], total ? counts[i] / total : 0, 0.18);
            g.font = '600 12px system-ui'; g.fillStyle = LIST[i].color; g.textAlign = 'left';
            g.fillText(SHORT[i], SX, y + 7);
            const bx = 76, bw = 250;
            g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(bx, y, bw, 14);
            g.fillStyle = LIST[i].color; g.fillRect(bx, y, bw * shown[i], 14);
            g.fillStyle = '#fff'; g.fillRect(bx + bw * p - 1, y - 4, 2, 22);
            g.font = '11px system-ui'; g.fillStyle = '#a9a7cf';
            g.fillText(`抽到 ${total ? ((counts[i] / total) * 100).toFixed(1) : '0.0'}%　應該 ${(p * 100).toFixed(1)}%`, bx, y + 26);
          }
          g.fillStyle = '#a9a7cf'; g.font = '11px system-ui'; g.textAlign = 'left';
          g.fillText(`一共抽了 ${total} 次（改權重會清空）`, SX, 250);
        };
        return {
          update(dt, t) {
            if (anim) { anim.t += dt; if (anim.t >= 1.25) finish(); }
            for (let i = 0; i < 3; i++) {
              hop[i] += dt;
              const k = Math.max(0, 1 - hop[i] / 0.5);
              rigs[i].lift = Math.sin(Math.min(1, hop[i] / 0.5) * Math.PI) * 0.45 * (hop[i] < 0.5 ? 1 : 0);
              rigs[i].happy = k;
              rigs[i].sq = 1 + Math.sin(t * 2 + i) * 0.02;
              tags[i].set(`${SHORT[i]} ×${counts[i]}`);
            }
            drawPanel();
          },
        };
      },
    },
  ]);
})();

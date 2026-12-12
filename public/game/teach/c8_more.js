'use strict';
/* ===== 第 8 章 畫面、效能、連線：粒子、卡通光影、物件池、空間格子、不要相信用戶端 =====
   最後一個場景 timescale（真實遊戲世界的慢動作）由主持人接在陣列最後。 */
(() => {
  const { clamp, lerp, rnd, ring, disc, line, std, species, esc, rrect } = TEACH.lib;
  const V3 = THREE.Vector3;
  const D2R = Math.PI / 180;

  TEACH.chapter(7, { title: '畫面、效能、連線', sub: '粒子 · 卡通光影 · 物件池 · 空間格子 · 作弊 · 慢動作' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'particles', title: '粒子：一大群小點',
      say: '噴泉、煙火、下雪，其實都是<b>一大群小點</b>：每一顆自己記位置、速度、還能活幾秒，每一格動一下，時間到就收起來。拖拖黃色的數字，或按下面的預設。',
      task: '調出一個噴泉：<b>1 秒內</b>有 <b>30 顆以上</b>落進黃色圈，而且<b>六成以上</b>都落在圈裡',
      fact: '捏史萊姆噴出來的黏液就是粒子：game.js 的 makeGoo 用一個 InstancedMesh 一次畫完最多 180 顆（手機 90 顆），重力是 14，落地會攤成一小灘。',
      studio: { cam: [0.4, 3.4, 8.8], target: [0, 1.4, 0] },
      run(T) {
        const MAX = 600, EX = -1.7, EY = 0.92, TX = 1.5, TZ = 0, TR = 0.85;
        const goo = species('grass').color;
        const S = T.slime('grass', { scale: 0.7 });
        S.g.position.set(EX, 0, 0);
        S.g.rotation.y = 0.35;
        const goal = T.add(ring(TR, 0xffd166, { inner: 0.88 }));
        goal.position.set(TX, 0.012, TZ);
        const pad = T.add(disc(TR, 0xffd166, 0.12));
        pad.position.set(TX, 0.01, TZ);
        const tag = T.label(new V3(TX, 0.3, TZ), '0', { cls: 'acc big' });

        // 全部粒子：一個 InstancedMesh（600 顆一次畫完），每一顆的資料放在陣列裡
        const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std(0xffffff, { roughness: 0.2 }), MAX);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.frustumCulled = false;
        im.castShadow = true;
        const Z = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), col = new THREE.Color();
        for (let i = 0; i < MAX; i++) { im.setMatrixAt(i, Z); im.setColorAt(i, col.set(0xffffff)); }
        T.add(im);
        const px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX);
        const vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX);
        const life = new Float32Array(MAX), sz = new Float32Array(MAX), st = new Uint8Array(MAX); // st：0 收起來、1 在飛、2 落地攤開
        const prm = {};
        const lands = []; // 最近 1 秒落地的：{ t, hit }
        let k = 0, budget = 0, mode = 'fountain', alive = 0, nLand = 0, nIn = 0, colorDirty = false, hue = 0;

        // 生一顆：方向 = 往上的圓錐（散開 spread 度）再往右歪 tilt 度
        function spawn(x, y, z) {
          k = (k + 1) % MAX; // 跟遊戲一樣輪流用：滿了就拿最舊的那顆
          const i = k, tilt = prm.tilt * D2R;
          const ca = 1 - Math.random() * (1 - Math.cos(prm.spread * D2R)), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), ph = Math.random() * Math.PI * 2;
          const lx = sa * Math.cos(ph), ly = ca, lz = sa * Math.sin(ph), s = prm.speed * rnd(0.96, 1.04);
          vx[i] = (lx * Math.cos(tilt) + ly * Math.sin(tilt)) * s;
          vy[i] = (ly * Math.cos(tilt) - lx * Math.sin(tilt)) * s;
          vz[i] = lz * s;
          px[i] = x; py[i] = y; pz[i] = z;
          life[i] = prm.life; sz[i] = prm.size * rnd(0.8, 1.2); st[i] = 1;
          if (mode === 'fire') col.setHSL((hue + rnd(-0.04, 0.04) + 1) % 1, 0.9, 0.62);
          else if (mode === 'snow') col.setRGB(0.92, 0.96, 1);
          else col.set(goo).offsetHSL(0, rnd(-0.05, 0.05), rnd(-0.06, 0.12));
          im.setColorAt(i, col);
          colorDirty = true;
        }

        const c = T.code(`// 每一格（dt 秒）做一次
budget += {rate} * dt        // 每秒噴幾顆
while (budget >= 1) {
  budget -= 1
  spawn({ life: {life}, speed: {speed},
    spread: {spread}, tilt: {tilt}, size: {size} })
}
for (const p of particles) {
  p.vy -= {gravity} * dt     // 重力
  p.pos += p.v * dt          // 移動
  p.life -= dt               // 到 0 就收起來
}`, {
          rate: { value: 60, min: 0, max: 300, step: 5 },
          life: { value: 2.5, min: 0.2, max: 8, step: 0.1 },
          speed: { value: 6, min: 0, max: 14, step: 0.1 },
          spread: { value: 10, min: 0, max: 180, step: 1 },
          tilt: { value: 0, min: -60, max: 60, step: 1 },
          size: { value: 0.08, min: 0.02, max: 0.3, step: 0.01 },
          gravity: { value: 9.8, min: -4, max: 20, step: 0.1 },
        }, (v) => { Object.assign(prm, v); }, { title: '粒子發射器（spread 散開幾度、tilt 往右歪幾度）' });

        const PRE = {
          fountain: { rate: 60, life: 2.5, speed: 6, spread: 10, tilt: 0, size: 0.08, gravity: 9.8 },
          fire: { rate: 160, life: 1.3, speed: 2, spread: 180, tilt: 0, size: 0.07, gravity: 1 },
          snow: { rate: 70, life: 7, speed: 0.25, spread: 180, tilt: 0, size: 0.05, gravity: 0.3 },
        };
        T.choice({
          label: '預設', value: 'fountain',
          options: [{ v: 'fountain', t: '噴泉' }, { v: 'fire', t: '煙火' }, { v: 'snow', t: '飄雪' }],
          on: (v) => { mode = v; budget = 0; for (const key in PRE[v]) c.set(key, PRE[v][key]); },
        });
        T.stat('畫面上', () => `${alive} / ${MAX} 顆`);
        T.stat('1 秒內落進圈', () => `${nIn} 顆（${nLand ? Math.round((nIn / nLand) * 100) : 0}%）`, 'big');

        return {
          update(dt, t) {
            // ① 生新的
            budget += prm.rate * dt;
            if (mode === 'fire') { // 煙火：攢滿 1 秒的量，在天上一次炸開
              if (prm.rate >= 1 && budget >= prm.rate) {
                const n = Math.min(MAX, Math.floor(budget));
                budget = 0;
                hue = Math.random();
                const bx = rnd(-2.4, 2.4), by = rnd(2.4, 3.2), bz = rnd(-1.4, 0.8);
                for (let j = 0; j < n; j++) spawn(bx, by, bz);
              }
            } else {
              let n = 0;
              while (budget >= 1 && n < 400) {
                budget -= 1; n++;
                if (mode === 'snow') spawn(rnd(-4.5, 4.5), 5.6, rnd(-3.5, 2.5));
                else spawn(EX + rnd(-0.05, 0.05), EY, rnd(-0.05, 0.05));
              }
              if (budget > 1) budget = 0;
            }
            // ② 每一顆動一下（一小步一小步算）
            alive = 0;
            for (let i = 0; i < MAX; i++) {
              if (!st[i]) continue;
              life[i] -= dt;
              if (life[i] <= 0) { st[i] = 0; continue; }
              alive++;
              if (st[i] !== 1) continue;
              let left = dt;
              while (left > 1e-6) {
                const h = Math.min(left, 1 / 120);
                vy[i] -= prm.gravity * h;
                px[i] += vx[i] * h; py[i] += vy[i] * h; pz[i] += vz[i] * h;
                left -= h;
                if (py[i] <= 0) { // 落地：攤成一小灘，看看有沒有落進圈
                  st[i] = 2; py[i] = 0.015; life[i] = Math.min(life[i], 0.7);
                  lands.push({ t, hit: Math.hypot(px[i] - TX, pz[i] - TZ) <= TR });
                  break;
                }
              }
            }
            while (lands.length && lands[0].t < t - 1) lands.shift();
            nLand = lands.length; nIn = 0;
            for (const l of lands) if (l.hit) nIn++;
            tag.set(String(nIn));
            if (nIn >= 30 && nIn >= nLand * 0.6) T.done();
            // ③ 把每一顆的位置、大小寫進 InstancedMesh
            for (let i = 0; i < MAX; i++) {
              if (!st[i]) { im.setMatrixAt(i, Z); continue; }
              const s = sz[i] * Math.min(1, life[i] * 3);
              if (st[i] === 2) m4.makeScale(s * 1.8, s * 0.25, s * 1.8);
              else m4.makeScale(s, s, s);
              m4.setPosition(px[i], py[i], pz[i]);
              im.setMatrixAt(i, m4);
            }
            im.instanceMatrix.needsUpdate = true;
            if (colorDirty && im.instanceColor) { im.instanceColor.needsUpdate = true; colorDirty = false; }
            const busy = mode === 'fountain' && prm.rate > 0;
            S.sq = busy ? 1 + Math.sin(t * 26) * 0.035 : 1;
            S.mouth = busy ? 0.55 : 0;
            S.happy = clamp(nIn / 30, 0, 1);
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'toon', title: '卡通光影：把光切成幾階',
      say: '一般的光影，亮度跟著角度<b>慢慢</b>變。卡通光影先做一張只有幾格的<b>亮度表</b>，每個點只能從表裡挑一格，就變成一塊一塊的色塊；再套一層黑殼，就有<b>描邊</b>。',
      task: '把右邊做成 <b>3 階</b>＋<b>描邊</b>的卡通史萊姆，而且格子之間<b>不混色</b>',
      fact: '《薩爾達傳說 風之律動》（2002）是卡通渲染的經典。描邊這招叫 inverted hull（反轉外殼）：模型往外撐大一點、只畫背面、塗黑。',
      studio: { cam: [0, 2.1, 6.4], target: [0, 0.65, 0], orbit: { min: 3, max: 12 } },
      run(T) {
        // 史萊姆形狀：下半部比較扁的球（法線直接用公式算，接縫不會出現一條線）
        const A = 1.05, BT = 0.82, BB = 0.38;
        const geo = new THREE.SphereGeometry(1, 64, 40);
        const pos = geo.attributes.position, nor = geo.attributes.normal, nv = new V3();
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), B = y < 0 ? BB : BT;
          pos.setXYZ(i, x * A, y * B + BB, z * A);
          nv.set(x / A, y / B, z / A).normalize();
          nor.setXYZ(i, nv.x, nv.y, nv.z);
        }
        geo.computeBoundingSphere();
        // 描邊的殼：同一個形狀，每個點沿著法線往外推 w
        const hullGeo = geo.clone(), base = pos.array.slice(), nrm = nor.array;
        const setHull = (w) => {
          const a = hullGeo.attributes.position;
          for (let i = 0; i < a.count; i++) a.setXYZ(i, base[i * 3] + nrm[i * 3] * w, base[i * 3 + 1] + nrm[i * 3 + 1] * w, base[i * 3 + 2] + nrm[i * 3 + 2] * w);
          a.needsUpdate = true;
          hullGeo.computeBoundingSphere();
        };
        const smooth = std(0x6ee7a8, { roughness: 0.45 });
        const toonMat = new THREE.MeshToonMaterial({ color: 0x6ee7a8 });
        const hullMat = new THREE.MeshBasicMaterial({ color: 0x1c1917, side: THREE.BackSide });
        const Lm = new THREE.Mesh(geo, smooth), Rm = new THREE.Mesh(geo, toonMat), Hm = new THREE.Mesh(hullGeo, hullMat);
        Lm.position.x = -1.3; Rm.position.x = 1.3;
        Lm.castShadow = Rm.castShadow = true;
        Hm.visible = false;
        Rm.add(Hm);
        T.add(Lm, Rm);
        const eyeGeo = new THREE.SphereGeometry(0.085, 16, 12), eyeMat = new THREE.MeshBasicMaterial({ color: 0x1c1917 });
        for (const body of [Lm, Rm]) {
          for (const s of [-1, 1]) {
            const u = new V3(s * 0.3, 0.3, 0.9).normalize(), e = new THREE.Mesh(eyeGeo, eyeMat);
            e.position.set(u.x * A, u.y * BT + BB, u.z * A);
            e.scale.set(1, 1.35, 0.6);
            body.add(e);
          }
        }
        // 半球光會讓亮度平滑地變（卡通的階會糊掉）：換成到處一樣亮的環境光
        if (T.hemi) T.hemi.intensity = 0;
        T.add(new THREE.AmbientLight(0xffffff, 0.6));
        T.label(new V3(-1.3, 1.65, 0), '一般光影');
        const tTag = T.label(new V3(1.3, 1.65, 0), '', { cls: 'acc' });

        // 亮度表：寬 n、高 1 的小圖，一格一個亮度（暗 → 亮）
        let gmap = null, sig = '';
        T.onDispose(() => { if (gmap) gmap.dispose(); });
        function makeRamp(n, nearest) {
          const d = new Uint8Array(n * 4);
          for (let i = 0; i < n; i++) {
            const v = Math.round(255 * lerp(0.22, 1, i / (n - 1)));
            d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
            d[i * 4 + 3] = 255;
          }
          const tex = new THREE.DataTexture(d, n, 1);
          tex.magFilter = tex.minFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
          if (gmap) gmap.dispose();
          gmap = tex;
          toonMat.gradientMap = tex;
          toonMat.needsUpdate = true;
        }
        T.code(`// ① 亮度表 ramp：從暗到亮，只有幾格
const map = new THREE.DataTexture(ramp, {steps}, 1)
map.magFilter = THREE.{filter}   // 要不要混色
const toon = new THREE.MeshToonMaterial({
  color: {col}, gradientMap: map })

// ② 描邊：同一個模型再套一層黑殼
const shell = new THREE.MeshBasicMaterial({
  color: 0x1c1917, side: THREE.BackSide })  // 只畫背面
p += normal * {line}   // 每個點沿著法線往外推`, {
          steps: { value: 5, min: 2, max: 6, step: 1 },
          filter: { value: 'NearestFilter', options: ['NearestFilter', 'LinearFilter'] },
          col: { value: 0x6ee7a8, type: 'color', options: [0x6ee7a8, 0xfbbf24, 0x38bdf8, 0xfb7185, 0x8b5cf6] },
          line: { value: 0, min: 0, max: 0.12, step: 0.005 },
        }, (v) => {
          const near = v.filter === 'NearestFilter';
          if (v.steps + v.filter !== sig) { sig = v.steps + v.filter; makeRamp(v.steps, near); }
          smooth.color.setHex(v.col);
          toonMat.color.setHex(v.col);
          setHull(v.line);
          Hm.visible = v.line > 0;
          tTag.set(`卡通 ${v.steps} 階${v.line > 0 ? '＋描邊' : ''}${near ? '' : '（混色了）'}`);
          if (v.steps === 3 && v.line >= 0.015 && near) T.done();
        }, { title: 'three.js · MeshToonMaterial（卡通材質）' });
        T.slider({
          label: '光從哪裡來', min: -150, max: 150, step: 1, value: -40, unit: '°',
          on: (a) => { if (T.sun) T.sun.position.set(Math.sin(a * D2R) * 7, 6, Math.cos(a * D2R) * 7); },
        });
        return {
          update(dt, t) { // 輕輕呼吸：高度變 k 倍、寬度變 1/√k（第 1 章的體積不變）
            const kk = 1 + Math.sin(t * 2.2) * 0.025, w = 1 / Math.sqrt(kk);
            Lm.scale.set(w, kk, w);
            Rm.scale.set(w, kk, w);
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'pool', title: '物件池：回收再用',
      say: '每射一支箭就 <code>new</code> 一支新的、射完丟掉，丟掉的就變成<b>垃圾</b>；垃圾多了，瀏覽器得停下來清，畫面就<b>卡一下</b>。物件池是先做好一批，射完收回來<b>再用</b>。',
      task: '換成<b>物件池</b>，連射 <b>100 支</b>以上，一個新的物件都不用 new',
      fact: '遊戲的黏液粒子就是物件池：game.js 的 makeGoo 開場就做好 180 顆，每次噴用 <code>G0.k = (G0.k + 1) % N</code> 輪流拿下一顆，玩再久也不會多 new 一顆。',
      studio: { cam: [1.3, 2.9, 7.4], target: [1.3, 1.0, 0] },
      run(T) {
        const BX = -2.0, BY = 1.15, TX = 1.8, GC_AT = 40, MAXP = 60, HN = 150;
        // 弓：半圈圓環＋一條弦
        const bow = new THREE.Group();
        const limb = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 28, Math.PI), std(0x8b5a3c, { roughness: 0.7 }));
        limb.rotation.z = -Math.PI / 2;
        limb.castShadow = true;
        bow.add(limb, line([new V3(0, -0.62, 0), new V3(-0.12, 0, 0), new V3(0, 0.62, 0)], 0xf6f2ff));
        bow.position.set(BX, BY, 0);
        T.add(bow);
        // 靶
        const board = new THREE.Group();
        for (const [r, cc, d] of [[0.85, 0xfff3d6, 0.16], [0.6, 0xfb7185, 0.18], [0.34, 0xfff3d6, 0.2], [0.13, 0xfb7185, 0.22]]) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 32).rotateZ(Math.PI / 2), std(cc, { roughness: 0.85 }));
          m.castShadow = true;
          board.add(m);
        }
        board.position.set(TX, BY, 0);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, BY, 0.12).translate(0, BY / 2, 0), std(0x8b5a3c, { roughness: 0.9 }));
        post.position.set(TX + 0.2, 0, 0);
        T.add(board, post);
        // 箭（箭頭尖端在原點、沿 +x）：所有箭共用同一份形狀與材質
        const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.78, 6).rotateZ(Math.PI / 2).translate(-0.5, 0, 0);
        const headGeo = new THREE.ConeGeometry(0.05, 0.14, 8).rotateZ(-Math.PI / 2).translate(-0.07, 0, 0);
        const featherGeo = new THREE.BoxGeometry(0.18, 0.11, 0.01).translate(-0.8, 0, 0);
        const woodM = std(0xd6a46b, { roughness: 0.8 }), tipM = std(0x94a3b8, { metalness: 0.6, roughness: 0.35 }), featherM = std(0xfb7185, { roughness: 0.9 });
        function mkArrow() {
          const a = new THREE.Mesh(shaftGeo, woodM), f2 = new THREE.Mesh(featherGeo, featherM);
          f2.rotation.x = Math.PI / 2;
          a.add(new THREE.Mesh(headGeo, tipM), new THREE.Mesh(featherGeo, featherM), f2);
          a.castShadow = true;
          return a;
        }
        const mkEntry = (m, kind) => ({ m, kind, st: 0, on: false, vx: 0, vy: 0, vz: 0, tm: 0 });
        // 物件池：開場先做好（藏起來），之後輪流用
        const pool = [];
        for (let i = 0; i < MAXP; i++) { const m = mkArrow(); m.visible = false; T.add(m); pool.push(mkEntry(m, 'pool')); }
        // 垃圾堆：丟掉的箭（灰色），滿了就被清掉
        const junk = new THREE.InstancedMesh(shaftGeo, std(0x6b6b80, { roughness: 1 }), GC_AT);
        const jm = new THREE.Matrix4(), jq = new THREE.Quaternion(), je = new THREE.Euler(), one = new V3(1, 1, 1);
        for (let i = 0; i < GC_AT; i++) {
          jq.setFromEuler(je.set(0, rnd(0, Math.PI * 2), 0));
          jm.compose(new V3(rnd(0.6, 1.6), 0.03 + (i % 4) * 0.035, rnd(0.9, 1.9)), jq, one);
          junk.setMatrixAt(i, jm);
        }
        junk.count = 0;
        junk.frustumCulled = false; // 數量會變：不要用一開始（0 個）算出來的包圍球剔除
        T.add(junk);
        const junkTag = T.label(new V3(1.1, 0.5, 1.4), '', { cls: 'dot' });
        const gcTag = T.label(new V3(0, 2.7, 0), '垃圾回收中…畫面卡住了！', { cls: 'hot big' });
        gcTag.show(false);

        let mode = 'new', size = 30, rate = 12, auto = true, k = 0, acc = 0, freeze = 0, garbage = 0, gcs = 0, poolShots = 0, early = 0, pull = 0, now = 0, sampleAcc = 0;
        const flying = [], newT = [];
        const gH = new Array(HN).fill(0), nH = new Array(HN).fill(0), fH = new Array(HN).fill(16.7);
        const sample = (ms) => { gH.push(garbage); gH.shift(); nH.push(newT.length); nH.shift(); fH.push(ms); fH.shift(); };
        const aim = (E) => E.m.rotation.set(0, -Math.atan2(E.vz, E.vx), Math.atan2(E.vy, Math.hypot(E.vx, E.vz)));

        function shoot() {
          let E;
          if (mode === 'new') {
            E = mkEntry(mkArrow(), 'new'); // 新建一個物件
            T.add(E.m);
            newT.push(now);
          } else {
            k = (k + 1) % size;
            E = pool[k];
            if (E.on) early++; // 還在飛（或插在靶上）就被拿回來用了：池子太小
            E.m.visible = true;
            poolShots++;
          }
          E.st = 1; E.tm = 0;
          E.m.position.set(BX + 0.78, BY, 0);
          E.vx = 10; E.vy = rnd(-0.4, 0.8); E.vz = rnd(-0.9, 0.9);
          aim(E);
          if (!E.on) { E.on = true; flying.push(E); }
          pull = 1;
        }
        function finish(E) {
          E.on = false; E.st = 0;
          if (E.kind === 'new') { T.scene.remove(E.m); garbage++; } // 丟掉：變成垃圾
          else E.m.visible = false; // 收回池子
        }
        function stepArrows(dt) {
          for (let i = flying.length - 1; i >= 0; i--) {
            const E = flying[i];
            if (!E.on) { flying.splice(i, 1); continue; }
            E.tm += dt;
            if (E.st === 1) {
              let left = dt;
              while (left > 1e-6 && E.st === 1) {
                const h = Math.min(left, 1 / 120);
                E.vy -= 3 * h;
                E.m.position.x += E.vx * h; E.m.position.y += E.vy * h; E.m.position.z += E.vz * h;
                left -= h;
                if (E.m.position.x >= TX - 0.06) { E.m.position.x = TX - 0.06; E.st = 2; E.tm = 0; } // 插在靶上
              }
              if (E.st === 1) aim(E);
            } else if (E.tm > 0.7) { finish(E); flying.splice(i, 1); continue; }
            if (E.tm > 4) { finish(E); flying.splice(i, 1); }
          }
        }

        // 右邊的圖：上面是垃圾量，下面是每一格花了幾毫秒
        const pn = T.panel({ w: 330, h: 200, place: 'right' });
        function draw() {
          const g = pn.g, w = pn.w;
          pn.clear('#161834');
          g.font = '11px system-ui';
          g.fillStyle = '#c4b5fd';
          g.fillText(`紫：等著被清的垃圾（滿 ${GC_AT} 個就要清）`, 8, 14);
          g.fillStyle = '#ffd166';
          g.fillText('黃：每秒 new 幾個', w - 98, 14);
          const top = 24, hh = 58;
          g.strokeStyle = 'rgba(251,113,133,.75)'; g.lineWidth = 1; g.setLineDash([4, 4]);
          g.beginPath(); g.moveTo(0, top); g.lineTo(w, top); g.stroke(); g.setLineDash([]);
          g.beginPath(); g.moveTo(0, top + hh);
          for (let i = 0; i < HN; i++) g.lineTo((i / (HN - 1)) * w, top + hh - Math.min(1, gH[i] / GC_AT) * hh);
          g.lineTo(w, top + hh); g.closePath();
          g.fillStyle = 'rgba(196,181,253,.35)'; g.fill();
          g.strokeStyle = '#ffd166'; g.lineWidth = 2;
          g.beginPath();
          for (let i = 0; i < HN; i++) { const x = (i / (HN - 1)) * w, y = top + hh - Math.min(1, nH[i] / 20) * hh; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
          g.stroke();
          g.fillStyle = '#a9a7cf';
          g.fillText('每一格花了幾毫秒（越高越卡）', 8, 102);
          const b0 = 194, bh = 72, bw = w / HN;
          g.strokeStyle = 'rgba(110,231,168,.5)'; g.setLineDash([3, 4]);
          const y60 = b0 - (16.7 / 60) * bh;
          g.beginPath(); g.moveTo(0, y60); g.lineTo(w, y60); g.stroke(); g.setLineDash([]);
          for (let i = 0; i < HN; i++) {
            const v = fH[i], hgt = Math.min(bh, (v / 60) * bh);
            g.fillStyle = v > 50 ? '#fb7185' : '#6ee7a8';
            g.fillRect(i * bw, b0 - hgt, Math.max(1, bw - 0.4), hgt);
          }
          g.fillStyle = '#fb7185'; g.font = 'bold 12px system-ui';
          for (let i = 0; i < HN; i++) if (fH[i] > 50) g.fillText(`卡 ${Math.round(fH[i])} ms`, clamp(i * bw - 22, 2, w - 64), b0 - bh - 3);
          if (freeze > 0) {
            g.fillStyle = 'rgba(251,113,133,.16)'; g.fillRect(0, 0, w, pn.h);
            g.fillStyle = '#ffc2cc'; g.font = 'bold 14px system-ui'; g.fillText('垃圾回收中…', w - 100, 50);
          }
        }

        const c = T.code(`// A：每次都 new 一支新的，射完就丟（變成垃圾）
function shootA() {
  const arrow = new Arrow()     // 新建一個物件
  arrow.fly()
}

// B：物件池：開場先做好一批，之後輪流用
let k = 0, pool = []
for (let i = 0; i < {size}; i++)
  pool.push(new Arrow())
function shootB() {
  k = (k + 1) % pool.length     // 輪到下一支（最舊的）
  pool[k].fly()                 // 收回來再用，不用 new
}`, { size: { value: 30, min: 5, max: MAXP, step: 1 } }, (v) => { size = v.size; }, { title: '兩種做法：每次 new／物件池' });
        T.choice({
          label: '做法', value: 'new',
          options: [{ v: 'new', t: 'A 每次 new' }, { v: 'pool', t: 'B 物件池' }],
          on: (v) => { mode = v; poolShots = 0; c.mark(v === 'new' ? 2 : 12); },
        });
        T.slider({ label: '每秒射', min: 4, max: 20, step: 1, value: 12, unit: ' 支', on: (v) => { rate = v; } });
        const autoTg = T.toggle({ label: '連射（空白鍵）', value: true, on: (v) => { auto = v; } });
        T.button('射一支', () => { if (freeze <= 0) shoot(); });
        T.key((e) => { if (e.code === 'Space') { autoTg.set(!autoTg.value); return true; } return false; });
        T.row();
        T.stat('每秒 new', () => `${newT.length} 個`);
        T.stat('卡頓', () => `${gcs} 次`);
        T.stat('提早收回', () => `${early} 支`);
        T.stat('物件池連射', () => `${poolShots} 支`, 'big');

        return {
          update(dt, t) {
            now = t;
            if (freeze > 0) { // 垃圾回收：整個世界停住
              freeze -= dt;
              if (freeze <= 0) { garbage = 0; sample(16.7 + 400); gcTag.show(false); }
            } else {
              if (auto) { acc += rate * dt; while (acc >= 1) { acc -= 1; shoot(); } } else acc = 0;
              stepArrows(dt);
              sampleAcc += dt;
              while (sampleAcc >= 1 / 30) { sampleAcc -= 1 / 30; sample(16.7 + rnd(-1.2, 1.2)); }
              if (garbage >= GC_AT) { freeze = 0.4; gcs++; gcTag.show(true); }
            }
            while (newT.length && newT[0] < now - 1) newT.shift();
            pull = Math.max(0, pull - dt * 6);
            bow.position.x = BX - pull * 0.06;
            junk.count = Math.min(garbage, GC_AT);
            junkTag.set(`垃圾 ${garbage} 個`);
            junkTag.show(garbage > 0);
            draw();
            if (mode === 'pool' && poolShots >= 100) T.done();
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'grid', title: '空間格子：只檢查附近',
      say: '要找出哪些史萊姆<b>撞在一起</b>，最笨的方法是每兩隻都比一次。聰明一點：先把地圖切成<b>格子</b>，每隻只跟<b>同一格和隔壁格</b>的比。滑鼠移到一隻身上，看牠要比幾次。',
      task: '<b>1000 隻</b>以上時，用空間格子讓比對次數<b>少於兩兩比對的 5%</b>',
      fact: '遊戲的樹和石頭也分格子放：game.js 的 scatter 用 <code>Math.floor(x / 96)</code> 分成 96 公尺一格，cullChunks 每格只算一次離玩家多遠，太遠或在霧外的整格不畫。',
      studio: { floor: false, light: 'none', env: false, cam: [0, 3, 8], target: [0, 0, 0], orbit: { rotate: false, zoom: false } },
      run(T) {
        const PW = 600, PH = 330, R = 3.5, DD = (R * 2) ** 2, MAXN = 2000;
        const NB = [0, 0, 1, 0, -1, 1, 0, 1, 1, 1]; // 自己這格＋右、左下、下、右下（另外 4 個鄰居會從另一邊算到，不重複）
        const pn = T.panel({ w: PW, h: PH, place: 'center' });
        const X = new Float32Array(MAXN), Y = new Float32Array(MAXN), HD = new Float32Array(MAXN), SPD = new Float32Array(MAXN), HIT = new Uint8Array(MAXN);
        for (let i = 0; i < MAXN; i++) { X[i] = rnd(R, PW - R); Y[i] = rnd(R, PH - R); HD[i] = rnd(0, Math.PI * 2); SPD[i] = rnd(14, 34); }
        const cellOf = new Int32Array(MAXN), order = new Int32Array(MAXN);
        let cnt = new Int32Array(1), fillp = new Int32Array(1), cols = 1, rows = 1;
        let n = 300, method = 'all', cell = 80, checks = 0, pairs = 0, ms = 0, good = 0, mouse = null;
        pn.on((type, x, y) => { mouse = { x, y }; });
        pn.cv.addEventListener('pointerleave', () => { mouse = null; });

        // 把每隻放進格子（計數排序：同一格的史萊姆在 order 裡排在一起，cnt[c]～cnt[c+1] 就是第 c 格）
        function buildGrid() {
          cols = Math.max(1, Math.ceil(PW / cell)); rows = Math.max(1, Math.ceil(PH / cell));
          const nc = cols * rows;
          if (cnt.length < nc + 1) { cnt = new Int32Array(nc + 1); fillp = new Int32Array(nc + 1); }
          cnt.fill(0, 0, nc + 1);
          for (let i = 0; i < n; i++) {
            const cx = Math.min(cols - 1, Math.floor(X[i] / cell)), cy = Math.min(rows - 1, Math.floor(Y[i] / cell)), ci = cx + cy * cols;
            cellOf[i] = ci; cnt[ci + 1]++;
          }
          for (let ci = 0; ci < nc; ci++) cnt[ci + 1] += cnt[ci];
          fillp.set(cnt.subarray(0, nc));
          for (let i = 0; i < n; i++) order[fillp[cellOf[i]]++] = i;
        }
        function detect() {
          HIT.fill(0, 0, n);
          checks = 0; pairs = 0;
          if (method === 'all') { // 兩兩比對：每一對都比一次
            for (let i = 0; i < n; i++) {
              const xi = X[i], yi = Y[i];
              for (let j = i + 1; j < n; j++) {
                const dx = X[j] - xi, dy = Y[j] - yi;
                if (dx * dx + dy * dy < DD) { HIT[i] = HIT[j] = 1; pairs++; }
              }
            }
            checks = (n * (n - 1)) / 2;
            return;
          }
          buildGrid();
          for (let cy = 0; cy < rows; cy++) {
            for (let cx = 0; cx < cols; cx++) {
              const c0 = cx + cy * cols, s0 = cnt[c0], e0 = cnt[c0 + 1];
              if (s0 === e0) continue;
              for (let q = 0; q < 5; q++) {
                const nx = cx + NB[q * 2], ny = cy + NB[q * 2 + 1];
                if (nx < 0 || nx >= cols || ny >= rows) continue;
                const c2 = nx + ny * cols, s1 = cnt[c2], e1 = cnt[c2 + 1];
                for (let a = s0; a < e0; a++) {
                  const i = order[a], xi = X[i], yi = Y[i];
                  for (let b = q === 0 ? a + 1 : s1; b < e1; b++) {
                    const j = order[b], dx = X[j] - xi, dy = Y[j] - yi;
                    checks++;
                    if (dx * dx + dy * dy < DD) { HIT[i] = HIT[j] = 1; pairs++; }
                  }
                }
              }
            }
          }
        }

        const fmt = (v) => Math.round(v).toLocaleString('en-US');
        const allPairs = () => (n * (n - 1)) / 2;
        T.slider({ label: '史萊姆', min: 50, max: 2000, step: 50, value: 300, unit: ' 隻', on: (v) => { n = v; } });
        T.choice({ label: '方法', value: 'all', options: [{ v: 'all', t: '兩兩比對' }, { v: 'grid', t: '空間格子' }], on: (v) => { method = v; } });
        T.slider({ label: '格子大小', min: 8, max: 160, step: 1, value: 80, unit: ' px', on: (v) => { cell = v; } });
        T.row();
        T.stat('比對次數', () => fmt(checks));
        T.stat('是兩兩比對的', () => `${((checks / Math.max(1, allPairs())) * 100).toFixed(1)}%`, 'big');
        T.stat('撞在一起', () => `${pairs} 對`);
        T.stat('花了', () => `${ms.toFixed(2)} ms`);

        return {
          update(dt) {
            // 亂走（碰到牆就彈回來）
            for (let i = 0; i < n; i++) {
              HD[i] += (Math.random() - 0.5) * 4 * dt;
              X[i] += Math.cos(HD[i]) * SPD[i] * dt; Y[i] += Math.sin(HD[i]) * SPD[i] * dt;
              if (X[i] < R) { X[i] = R; HD[i] = Math.PI - HD[i]; } else if (X[i] > PW - R) { X[i] = PW - R; HD[i] = Math.PI - HD[i]; }
              if (Y[i] < R) { Y[i] = R; HD[i] = -HD[i]; } else if (Y[i] > PH - R) { Y[i] = PH - R; HD[i] = -HD[i]; }
            }
            const t0 = performance.now();
            detect();
            const el = performance.now() - t0;
            ms = ms ? lerp(ms, el, 0.1) : el;
            if (n >= 1000 && method === 'grid' && checks < allPairs() * 0.05) { good += dt; if (good > 0.6) T.done(); } else good = 0;

            // 畫
            const g = pn.g;
            pn.clear('#161834');
            if (method === 'grid') {
              for (let cy = 0; cy < rows; cy++) {
                for (let cx = 0; cx < cols; cx++) {
                  const ci = cx + cy * cols, m = cnt[ci + 1] - cnt[ci];
                  if (!m) continue;
                  g.fillStyle = `rgba(125,211,252,${Math.min(0.32, m * 0.035).toFixed(3)})`;
                  g.fillRect(cx * cell, cy * cell, cell, cell);
                }
              }
              g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1;
              g.beginPath();
              for (let x = cell; x < PW; x += cell) { g.moveTo(x, 0); g.lineTo(x, PH); }
              for (let y = cell; y < PH; y += cell) { g.moveTo(0, y); g.lineTo(PW, y); }
              g.stroke();
            }
            // 滑鼠指著的那隻：畫出牠要比對的對象
            let hv = -1, hvN = 0;
            if (mouse) {
              let best = 14 * 14;
              for (let i = 0; i < n; i++) { const dx = X[i] - mouse.x, dy = Y[i] - mouse.y, d = dx * dx + dy * dy; if (d < best) { best = d; hv = i; } }
            }
            if (hv >= 0) {
              const hx = X[hv], hy = Y[hv];
              g.strokeStyle = 'rgba(255,209,102,.3)'; g.lineWidth = 1;
              g.beginPath();
              if (method === 'grid') {
                const cx = Math.min(cols - 1, Math.floor(hx / cell)), cy = Math.min(rows - 1, Math.floor(hy / cell));
                for (let oy = -1; oy <= 1; oy++) {
                  for (let ox = -1; ox <= 1; ox++) {
                    const nx = cx + ox, ny = cy + oy;
                    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
                    const ci = nx + ny * cols;
                    for (let a = cnt[ci]; a < cnt[ci + 1]; a++) { const j = order[a]; if (j === hv) continue; hvN++; g.moveTo(hx, hy); g.lineTo(X[j], Y[j]); }
                  }
                }
                g.stroke();
                g.fillStyle = 'rgba(255,209,102,.1)'; g.fillRect((cx - 1) * cell, (cy - 1) * cell, cell * 3, cell * 3);
                g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.strokeRect((cx - 1) * cell, (cy - 1) * cell, cell * 3, cell * 3);
              } else {
                for (let j = 0; j < n; j++) { if (j === hv) continue; hvN++; g.moveTo(hx, hy); g.lineTo(X[j], Y[j]); }
                g.stroke();
              }
            }
            // 史萊姆：沒撞到的綠色、撞在一起的紅色
            for (const [want, color] of [[0, '#6ee7a8'], [1, '#fb7185']]) {
              g.fillStyle = color;
              g.beginPath();
              for (let i = 0; i < n; i++) if (HIT[i] === want) { g.moveTo(X[i] + R, Y[i]); g.arc(X[i], Y[i], R, 0, Math.PI * 2); }
              g.fill();
            }
            if (hv >= 0) {
              const hx = X[hv], hy = Y[hv], txt = `牠要比 ${hvN} 次`;
              g.strokeStyle = '#ffd166'; g.lineWidth = 2;
              g.beginPath(); g.arc(hx, hy, R + 4, 0, Math.PI * 2); g.stroke();
              g.font = 'bold 13px system-ui';
              const tw = g.measureText(txt).width + 14, tx = clamp(hx - tw / 2, 4, PW - tw - 4), ty = hy - 36 < 4 ? hy + 12 : hy - 36;
              g.fillStyle = 'rgba(18,18,40,.92)'; rrect(g, tx, ty, tw, 22, 7); g.fill();
              g.fillStyle = '#ffd166'; g.fillText(txt, tx + 7, ty + 15);
            }
            g.font = '11px system-ui'; g.fillStyle = 'rgba(246,242,255,.75)';
            g.fillText(method === 'grid' ? `格子 ${cols} × ${rows}，每格 ${cell} px` : `兩兩比對：${n} × ${n - 1} ÷ 2 = ${fmt(allPairs())} 次`, 8, PH - 8);
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'trust', title: '不要相信用戶端',
      say: '多人遊戲裡，別人電腦送來的訊息<b>可能被改過</b>。你來當作弊的人：在右邊改訊息裡的數字再送出；左邊是<b>房主</b>收到訊息時跑的程式。',
      task: '先在「全部相信」送出 <b>999 份</b>成功，再打開「檢查」<b>擋下作弊</b>，最後送一個<b>正常的</b>訊息通過',
      fact: '遊戲收到別的玩家的訊息一律先清洗：game.js 的 RELAY 只留白名單欄位，送禮份數夾在 1～5。伺服器收雲端存檔也會檢查：手上的錢不能超過「開局 ¥60＋累計收入」。',
      studio: { cam: [1.4, 5.2, 8.2], target: [1.4, 0.4, -0.3] },
      run(T) {
        const HX = 1.7, HZ = -1.4, JN = 40;
        // 你：藍色的小人（可以拖著走）
        const me = new THREE.Group();
        const meM = std(0x7dd3fc, { roughness: 0.5 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.7, 16).translate(0, 0.35, 0), meM);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12).translate(0, 0.9, 0), meM);
        body.castShadow = head.castShadow = true;
        me.add(body, head);
        me.position.set(-2.2, 0, 1.4); // 一開始離 12 號 2.7 公尺：在範圍外
        T.add(me);
        T.drag(me, { plane: 'xz', clamp: (p) => { p.x = clamp(p.x, -2.6, 2.6); p.y = 0; p.z = clamp(p.z, -2.6, 2.2); } });
        T.label(() => me.position.clone().setY(1.45), '你（拖著走）', { cls: 'blu' });
        // 場上的史萊姆
        const S12 = T.slime('grass', { scale: 0.5 }), S7 = T.slime('honey', { scale: 0.5 });
        S12.g.position.set(0.1, 0, 0);
        S7.g.position.set(0.4, 0, -2.2);
        const SL = new Map([[12, S12], [7, S7]]);
        T.label(new V3(0.1, 0.95, 0), '12 號', { cls: 'dot' });
        T.label(new V3(0.4, 0.95, -2.2), '7 號', { cls: 'dot' });
        // 房主（伺服器）＋帳本上的凝膠罐
        const host = new THREE.Group();
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.8).translate(0, 0.85, 0), std(0x2a2f55, { roughness: 0.5, metalness: 0.2 }));
        tower.castShadow = true;
        host.add(tower);
        const ledM = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
        for (const y of [1.35, 1.1, 0.85]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.02), ledM); s.position.set(0, y, 0.41); host.add(s); }
        host.position.set(HX, 0, HZ);
        T.add(host);
        const jars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10).translate(0, 0.08, 0), std(0x6ee7a8, { roughness: 0.25 }), JN);
        const jm = new THREE.Matrix4();
        for (let i = 0; i < JN; i++) { jm.makeTranslation(HX - 0.72 + (i % 10) * 0.16, 0, HZ + 0.62 + Math.floor(i / 10) * 0.16); jars.setMatrixAt(i, jm); }
        jars.count = 0;
        jars.frustumCulled = false;
        jars.castShadow = true;
        T.add(jars);
        const book = T.label(new V3(HX, 2.15, HZ), '', { cls: 'pur' });
        const res = T.label(new V3(HX, 2.7, HZ), '', { cls: 'big' });
        res.show(false);
        // 距離：訊息寫的那隻史萊姆，房主允許的範圍
        const range = T.add(ring(1, 0x6ee7a8, { inner: 0.95, opacity: 0.75 }));
        const lp = [new V3(), new V3(0, 0, 1)], mid = new V3();
        const link = T.add(line(lp, 0xf6f2ff, { dashed: true, opacity: 0.6 }));
        const dTag = T.label(mid, '', { cls: 'dot' });
        // 飛在網路上的訊息（小信封）
        const pkGeo = new THREE.BoxGeometry(0.24, 0.16, 0.05), pkMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
        const PK = [];
        for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(pkGeo, pkMat); m.visible = false; T.add(m); PK.push({ m, on: false, t: 0, a: new V3(), msg: null }); }
        const HOST_TOP = new V3(HX, 1.9, HZ);

        // 右邊：你的電腦（訊息可以亂改）
        const box = T.html({ w: 300, place: 'right' }, `<h4>你的電腦：要送出的訊息</h4>
<div style="font:13px/1.9 var(--mono);background:rgba(0,0,0,.28);border-radius:10px;padding:5px 10px;margin-bottom:8px">{<br>
&nbsp;&nbsp;動作: '<input data-k="act" type="text" value="捏" style="width:56px;display:inline-block;padding:1px 6px">',<br>
&nbsp;&nbsp;史萊姆: <input data-k="id" type="number" value="12" style="width:74px;display:inline-block;padding:1px 6px">,<br>
&nbsp;&nbsp;得到: <input data-k="n" type="number" value="1" style="width:96px;display:inline-block;padding:1px 6px"><br>}</div>
<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
<button type="button" data-a="send" class="on">送出 ▶</button><button type="button" data-a="cheat">改成 999 份</button><button type="button" data-a="spam">連送 10 次</button><button type="button" data-a="reset">還原</button>
</div>
<div data-r="log" style="min-height:40px;font-size:13px;line-height:1.5"></div>
<div data-r="prog" style="margin-top:6px;font-size:12px;line-height:1.5;color:var(--dim)"></div>`);
        const inAct = box.querySelector('[data-k="act"]'), inId = box.querySelector('[data-k="id"]'), inN = box.querySelector('[data-k="n"]');
        const logEl = box.querySelector('[data-r="log"]'), progEl = box.querySelector('[data-r="prog"]');

        const V = { check: false, dist: 2.5, cool: 0.8, max: 3 };
        const got = { trust: false, block: false, pass: false };
        const logs = [];
        let pk = 0, spam = 0, spamT = 0, last = -99, ledger = 0, now = 0, resT = 0, flash = 0, modeCh = null;
        const fmtN = (v) => String(Math.round(v * 100) / 100);
        const read = () => ({ act: String(inAct.value).trim().slice(0, 12), id: Number(inId.value), n: Number(inN.value) || 0 });
        const paintProg = () => {
          const it = (ok, txt) => `<span class="${ok ? 'good' : ''}">${ok ? '✓' : '○'} ${txt}</span>`;
          progEl.innerHTML = `進度：${it(got.trust, '相信 999')}　${it(got.block, '擋下作弊')}　${it(got.pass, '正常通過')}`;
        };
        paintProg();

        const c = T.code(`// 房主收到一則訊息 msg（from：送訊息的人）
function onMessage(from, msg) {
  const n = msg.得到, s = slimes[msg.史萊姆]
  if (!{check}) return give(from, n)   // 全部相信
  if (msg.動作 !== '捏' || !s) return no('看不懂')
  if (dist(from, s) > {dist}) return no('離太遠')
  if (now - from.last < {cool}) return no('太快了')
  if (n < 1 || n > {max}) return no('份數不對')
  from.last = now        // 記下這次捏的時間
  give(from, n)          // 通過！
}`, {
          check: { value: false, type: 'bool' },
          dist: { value: 2.5, min: 0.5, max: 8, step: 0.5 },
          cool: { value: 0.8, min: 0, max: 3, step: 0.1 },
          max: { value: 3, min: 1, max: 3, step: 1 },
        }, (v, key) => { Object.assign(V, v); if (key === 'check' && modeCh) modeCh.set(v.check); }, { title: '房主的程式：收到訊息先檢查' });
        modeCh = T.choice({ label: '房主', value: false, options: [{ v: false, t: '全部相信' }, { v: true, t: '檢查' }], on: (x) => c.set('check', x) });
        T.button('帳本歸零', () => { ledger = 0; });
        T.key((e) => { if (e.code === 'Enter') { send(); return true; } return false; });

        function send() {
          pk = (pk + 1) % PK.length;
          const p = PK[pk];
          p.on = true; p.t = 0; p.msg = read();
          p.a.copy(me.position).setY(1.2);
          p.m.position.copy(p.a);
          p.m.visible = true;
        }
        box.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-a]');
          if (!b) return;
          const a = b.dataset.a;
          if (a === 'send') send();
          else if (a === 'cheat') inN.value = '999';
          else if (a === 'spam') { spam = 10; spamT = 0; }
          else if (a === 'reset') { inAct.value = '捏'; inId.value = '12'; inN.value = '1'; }
        });

        // 房主判斷（跟左邊的程式一行一行對應；line 是程式的第幾行）
        function judge(m) {
          const s = SL.get(m.id) || null;
          if (!V.check) return { ok: true, line: 3, text: `全部相信：帳本 +${fmtN(m.n)} 份` };
          if (m.act !== '捏') return { ok: false, line: 4, short: '看不懂', why: `看不懂：不認得「${m.act}」這個動作` };
          if (!s) return { ok: false, line: 4, short: '看不懂', why: `看不懂：沒有 ${fmtN(m.id)} 號史萊姆` };
          const d = Math.hypot(me.position.x - s.g.position.x, me.position.z - s.g.position.z);
          if (d > V.dist) return { ok: false, line: 5, short: '離太遠', why: `離太遠：你離 ${m.id} 號 ${d.toFixed(1)} 公尺（最多 ${V.dist}）` };
          if (now - last < V.cool) return { ok: false, line: 6, short: '太快了', why: `太快了：離上一次才 ${(now - last).toFixed(2)} 秒（要等 ${V.cool} 秒）` };
          if (m.n < 1 || m.n > V.max) return { ok: false, line: 7, short: '份數不對', why: `份數不對：${fmtN(m.n)} 份（一次只能 1～${V.max} 份）` };
          last = now;
          return { ok: true, line: 9, text: `通過：捏 ${m.id} 號，帳本 +${fmtN(m.n)} 份` };
        }
        function arrive(m) {
          const r = judge(m), s = SL.get(m.id);
          if (r.ok) {
            if (Number.isFinite(m.n)) ledger += m.n;
            if (s) { s.poke(s.g.localToWorld(new V3(0, 1.1, 0.4)), 0.7); s.happy = 1; }
            if (!V.check && m.n >= 999) got.trust = true;
            if (V.check) got.pass = true;
          } else if (V.check) got.block = true;
          c.mark(r.line);
          res.set(esc(r.ok ? `✓ +${fmtN(m.n)} 份` : `✗ 擋下：${r.short}`));
          res.el.className = 'tl big ' + (r.ok ? 'ok' : 'hot');
          res.show(true);
          resT = 2.5;
          ledM.color.set(r.ok ? 0x6ee7a8 : 0xfb7185);
          flash = 0.5;
          logs.unshift(`<div class="${r.ok ? 'good' : 'bad'}">${r.ok ? '✓' : '✗'} ${esc(r.ok ? r.text : r.why)}</div>`);
          if (logs.length > 3) logs.length = 3;
          logEl.innerHTML = logs.join('');
          paintProg();
          if (got.trust && got.block && got.pass) T.done();
        }

        return {
          update(dt, t) {
            now = t;
            if (spam > 0) { spamT -= dt; if (spamT <= 0) { send(); spam--; spamT = 0.07; } } // 連點外掛：一口氣送很多則
            for (const p of PK) {
              if (!p.on) continue;
              p.t += dt / 0.7;
              if (p.t >= 1) { p.on = false; p.m.visible = false; arrive(p.msg); continue; }
              p.m.position.lerpVectors(p.a, HOST_TOP, p.t);
              p.m.position.y += Math.sin(p.t * Math.PI) * 1.1;
              p.m.rotation.y = p.t * 7;
            }
            const ts = SL.get(Number(inId.value));
            range.visible = link.visible = !!ts;
            dTag.show(!!ts);
            if (ts) {
              const sx = ts.g.position.x, sz = ts.g.position.z, d = Math.hypot(me.position.x - sx, me.position.z - sz);
              range.position.set(sx, 0.014, sz);
              range.scale.set(V.dist, 1, V.dist);
              range.material.color.set(d <= V.dist ? 0x6ee7a8 : 0xfb7185);
              range.material.opacity = V.check ? 0.8 : 0.3;
              lp[0].set(me.position.x, 0.05, me.position.z);
              lp[1].set(sx, 0.05, sz);
              link.set(lp);
              mid.set((me.position.x + sx) / 2, 0.15, (me.position.z + sz) / 2);
              dTag.set(`${d.toFixed(1)} 公尺`);
            }
            if (resT > 0) { resT -= dt; if (resT <= 0) res.show(false); }
            if (flash > 0) { flash -= dt; if (flash <= 0) ledM.color.set(0x7dd3fc); }
            S12.happy = Math.max(0, S12.happy - dt * 0.8);
            S7.happy = Math.max(0, S7.happy - dt * 0.8);
            jars.count = clamp(Math.floor(ledger), 0, JN);
            book.set(`房主的帳本：你有 <b>${fmtN(ledger)}</b> 份`);
          },
        };
      },
    },
    // timescale：主持人會接在這裡（真實遊戲世界的慢動作）
  ]);
})();

'use strict';
/* ===== 第 3 章 造一個世界：雜訊 → 地形 → 海平面 → 生態區 → 種樹 → 山洞 → 地磚 =====
   地形都是教室自己用雜訊算的（跟 game.js 的 vnoise / fbm 同一招）。
   重的工作（重算地形、flood fill、做幾何）只在數字改了的時候做一次，不在每一格重做。 */
(() => {
  const { clamp, rng, std, line, disc, tree, slime2d, rrect, ease } = TEACH.lib;
  const V3 = THREE.Vector3;
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const deg = (s) => Math.round((Math.atan(Math.abs(s)) * 180) / Math.PI);
  const pct = (v) => Math.round(v * 100) + '%';

  // 平滑的 2D 數值雜訊（value noise），0..1：整數格子點上放亂數，中間用 S 形曲線內插。
  // 跟 TEACH.lib.noise2 同一招，只是先把亂數表做好，一次算幾萬個點比較快。y 不給 = 一條線（1D）
  function makeNoise(seed) {
    const r = rng(seed * 7919 + 13), val = new Float32Array(256), perm = new Uint8Array(512), p = [];
    for (let i = 0; i < 256; i++) { p.push(i); val[i] = r(); }
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), tmp = p[i]; p[i] = p[j]; p[j] = tmp; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    return (x, y = 0) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), X = xi & 255, Y = yi & 255;
      const a = val[perm[perm[X] + Y]], b = val[perm[perm[X + 1] + Y]], c = val[perm[perm[X] + Y + 1]], d = val[perm[perm[X + 1] + Y + 1]];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  }

  // 依高度上色的漸層：stops = [[位置, '#色'], …]；把 v 的顏色寫進 arr[o..o+2]（頂點色）
  function ramp(stops) {
    const S = stops.map(([k, c]) => [k, new THREE.Color(c)]);
    return (v, arr, o) => {
      let i = 0;
      while (i < S.length - 2 && v > S[i + 1][0]) i++;
      const a = S[i], b = S[i + 1], u = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
      arr[o] = a[1].r + (b[1].r - a[1].r) * u;
      arr[o + 1] = a[1].g + (b[1].g - a[1].g) * u;
      arr[o + 2] = a[1].b + (b[1].b - a[1].b) * u;
    };
  }

  // 自動拼接的一塊地磚：單位正方形（u 往右、v 往下），bit：上 1、右 2、下 4、左 8 = 那一邊也是草地。
  // 旁邊是水的那一邊縮進去 mg（岸邊），兩邊都是水的角磨圓 rd；回傳一圈點 [[u, v], …]
  function outline(mask, mg, rd) {
    const x0 = mask & 8 ? 0 : mg, x1 = mask & 2 ? 1 : 1 - mg, y0 = mask & 1 ? 0 : mg, y1 = mask & 4 ? 1 : 1 - mg;
    const r = Math.max(0, Math.min(rd, (x1 - x0) / 2 - 0.002, (y1 - y0) / 2 - 0.002)), pts = [];
    const corner = (round, cx, cy, a0, px, py) => {
      if (round && r > 0.004) for (let s = 0; s <= 5; s++) { const a = a0 + (s / 5) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      else pts.push([px, py]);
    };
    corner(!(mask & 1) && !(mask & 8), x0 + r, y0 + r, Math.PI, x0, y0); // 左上
    corner(!(mask & 1) && !(mask & 2), x1 - r, y0 + r, -Math.PI / 2, x1, y0); // 右上
    corner(!(mask & 4) && !(mask & 2), x1 - r, y1 - r, 0, x1, y1); // 右下
    corner(!(mask & 4) && !(mask & 8), x0 + r, y1 - r, Math.PI / 2, x0, y1); // 左下
    return pts;
  }

  TEACH.chapter(2, { title: '造一個世界', sub: '雜訊 · 地形 · 海平面 · 生態區 · 山洞' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'noise', title: '平滑的亂數',
      say: '拿 <code>Math.random()</code> 當地面，每一點都亂跳，像一把鋸子。<b>雜訊</b>是「平滑的亂數」：只在幾個格子點亂取，中間用 S 形曲線慢慢接起來。',
      task: '改用<b>雜訊</b>，調整起伏數 <b>n</b>（或高度），讓史萊姆<b>走完全程</b>：坡超過 45° 會卡住',
      fact: 'Ken Perlin 做完電影《電子世界爭霸戰》（Tron，1982）之後發明了 Perlin noise，1997 年因此拿到奧斯卡技術成就獎。遊戲裡的 <code>vnoise</code>（game.js）也是「格子點放亂數、中間平滑接起來」。',
      studio: { cam: [2.1, 2.6, 12.5], target: [2.1, 1, 0] },
      run(T) {
        const N = 144, X0 = -3.6, X1 = 3.6, DX = (X1 - X0) / N, MAXS = 1, HMAX = 2.8; // 坡度 1 = 45°
        const nz = makeNoise(3), hr = new Float32Array(N + 1), hn = new Float32Array(N + 1);
        let mode = 'rand', n = 10, amp = 1.2, cur = hr, steepR = 0, steepN = 0, dirty = false;
        let sx = X0 + 0.3, st = 'walk', stT = 0, sl = null, ch = null;
        const ground = T.add(new THREE.Mesh(new THREE.BufferGeometry(), [std(0x8a6a4c, { roughness: 0.95 }), std(0x6fb56a, { roughness: 0.85 })]));
        ground.castShadow = ground.receiveShadow = true;
        const flag = T.add(new THREE.Group());
        flag.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8).translate(0, 0.45, 0), std(0xe5e7eb)));
        flag.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.02).translate(0.17, 0.78, 0), std(0xffd166)));
        T.label(flag, '終點', { cls: 'ok', dy: 1.1 });
        const S = T.slime('grass', { scale: 0.38 });
        S.g.rotation.y = 1.05; // 面向 +x（往右走），稍微轉向鏡頭
        const tip = new V3();
        const bad = T.label(tip, '', { cls: 'hot' }).show(false), good = T.label(tip, '走完全程！', { cls: 'ok' }).show(false);

        const hAt = (x) => { const f = clamp((x - X0) / DX, 0, N - 1e-6), k = Math.floor(f); return cur[k] + (cur[k + 1] - cur[k]) * (f - k); };
        const slopeAt = (x) => { const k = clamp(Math.floor((x - X0) / DX), 0, N - 1); return (cur[k + 1] - cur[k]) / DX; };
        const steepest = (h) => { let m = 0; for (let k = 0; k < N; k++) m = Math.max(m, Math.abs(h[k + 1] - h[k]) / DX); return m; };
        const restart = () => { sx = X0 + 0.3; st = 'walk'; stT = 0; };
        function rebuild() {
          for (let k = 0; k <= N; k++) {
            hr[k] = 0.25 + Math.random() * amp;
            hn[k] = 0.25 + nz((k / N) * n + 0.37) * amp;
          }
          cur = mode === 'rand' ? hr : hn;
          steepR = steepest(hr); steepN = steepest(hn);
          const sh = new THREE.Shape();
          sh.moveTo(X0, 0);
          for (let k = 0; k <= N; k++) sh.lineTo(X0 + k * DX, cur[k]);
          sh.lineTo(X1, 0);
          const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false }).translate(0, 0, -0.6);
          ground.geometry.dispose();
          ground.geometry = geo;
          flag.position.set(X1 - 0.15, cur[N], -0.35);
          restart();
        }

        const c = T.code(`// 雜訊：整數格子點放亂數，中間平滑地接起來
function noise(x) {
  const i = Math.floor(x), f = x - i
  const u = f * f * (3 - 2 * f)     // S 形：兩頭慢、中間快
  return lerp(亂數表[i], 亂數表[i + 1], u)
}

const n = {n}      // 整條路有幾個起伏
const 高 = {amp}    // 最高幾公尺
for (let k = 0; k <= 144; k++) {
  const x = k / 144               // 0 ～ 1
  地面[k] = {f} * 高
}`, {
          n: { value: 10, min: 1, max: 30, step: 1 },
          amp: { value: 1.2, min: 0.2, max: 2.5, step: 0.1 },
          f: { value: 'rand', options: ['rand', 'noise'], fmt: (v) => (v === 'rand' ? 'Math.random()' : 'noise(x * n)') },
        }, (v) => {
          n = v.n; amp = v.amp; mode = v.f; dirty = true;
          if (sl && sl.value !== v.n) sl.set(v.n);
          if (ch && ch.value !== v.f) ch.set(v.f);
        }, { title: 'value noise · game.js 的 vnoise 也是這一招' });
        ch = T.choice({ label: '地面用', options: [{ v: 'rand', t: 'Math.random()' }, { v: 'noise', t: '雜訊' }], value: 'rand', on: (x) => c.set('f', x) });
        sl = T.slider({ label: '起伏數 n', min: 1, max: 30, step: 1, value: 10, on: (x) => c.set('n', x) });
        T.button('重新出發', restart);
        T.stat('這條路最陡', () => `${deg(cur === hr ? steepR : steepN)}°`);

        // 右邊：兩條地面並排比較；紅色是超過 45° 的坡
        const P = T.panel({ w: 340, h: 240, place: 'right' });
        function strip(arr, y0, title, on, steep) {
          const g = P.g, x0 = 12, w = 316, h = 80;
          const X = (k) => x0 + (k / N) * w, Y = (v) => y0 + h - (v / HMAX) * h;
          if (on) { g.strokeStyle = '#ffd166'; g.lineWidth = 2; rrect(g, 4, y0 - 18, P.w - 8, h + 26, 10); g.stroke(); }
          g.font = '12px system-ui'; g.fillStyle = on ? '#ffd166' : '#a9a7cf'; g.fillText(title, x0, y0 - 4);
          g.textAlign = 'right'; g.fillStyle = steep > MAXS ? '#fb7185' : '#6ee7a8'; g.fillText(`最陡 ${deg(steep)}°`, x0 + w, y0 - 4); g.textAlign = 'left';
          g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x0 + w, y0 + h); g.stroke();
          g.strokeStyle = on ? '#6ee7a8' : 'rgba(110,231,168,.5)'; g.lineWidth = 2; g.beginPath();
          for (let k = 0; k <= N; k++) { if (k) g.lineTo(X(k), Y(arr[k])); else g.moveTo(X(k), Y(arr[k])); }
          g.stroke();
          g.strokeStyle = '#fb7185'; g.lineWidth = 2.5; g.beginPath();
          for (let k = 0; k < N; k++) if (Math.abs(arr[k + 1] - arr[k]) / DX > MAXS) { g.moveTo(X(k), Y(arr[k])); g.lineTo(X(k + 1), Y(arr[k + 1])); }
          g.stroke();
          if (on) slime2d(g, X((sx - X0) / DX), Y(hAt(sx)), 7, '#6ee7a8', { look: 1 });
        }
        rebuild();
        dirty = false;
        return {
          update(dt, t) {
            if (dirty) { dirty = false; rebuild(); }
            stT += dt;
            if (st === 'walk') {
              let hit = 0; // 看前面一小段（大約半個身體）的坡
              for (let a = 0; a < 0.22; a += DX) { const s = slopeAt(sx + a); if (Math.abs(s) > MAXS) { hit = s; break; } }
              if (hit) { st = hit > 0 ? 'up' : 'down'; stT = 0; }
              else {
                sx += dt * 1.5;
                if (sx >= X1 - 0.3) { sx = X1 - 0.3; st = 'end'; stT = 0; if (mode === 'noise') T.done(); }
              }
            } else if (stT > 2.4) restart();
            const stuck = st === 'up' || st === 'down';
            S.g.position.set(sx + (stuck ? Math.sin(t * 38) * 0.025 : 0), hAt(sx), 0);
            S.sq = st === 'walk' ? 1 + Math.sin(t * 14) * 0.07 : st === 'end' ? 1 + Math.sin(t * 9) * 0.1 : 0.9;
            S.surprise = stuck ? 1 : 0;
            S.happy = st === 'end' ? 1 : 0;
            tip.set(sx, hAt(sx) + 0.75, 0);
            bad.show(stuck).set(st === 'up' ? '太陡了，爬不上去！' : '太陡了，不敢下去！');
            good.show(st === 'end');
            P.clear('#161834');
            strip(hr, 28, 'Math.random()：每一點自己亂跳', mode === 'rand', steepR);
            strip(hn, 144, `雜訊 noise(x · ${n})：平滑地接起來`, mode === 'noise', steepN);
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'fbm', title: '一層一層疊出山',
      say: '一層雜訊只有大大圓圓的起伏。把越來越<b>密</b>、越來越<b>矮</b>的雜訊一層一層疊上去：第一層是山，第二層是山丘，再來是小土堆和石頭。',
      task: '疊到 <b>5 層以上</b>，再把每層剩幾倍 <b>p</b> 調到 <b>0.4～0.6</b>，看山變得有細節又不會太亂',
      fact: '月光谷的地形就是這樣疊的：game.js 的 <code>fbm</code> 疊 4 層，每層起伏密 2 倍、高度剩 0.5 倍。每一層也叫一個「八度」（octave），因為跟音階一樣，頻率差 2 倍。',
      studio: { cam: [4.8, 10.5, 15.5], target: [2.6, 0.4, 0], floor: false },
      run(T) {
        const TS = 8, SEG = 100, R = SEG + 1, HM = 3;
        const ns = [0, 1, 2, 3, 4, 5].map((i) => makeNoise(40 + i));
        let size = 4, oct = 2, p = 0.85, dirty = false, last = -1;
        const geo = new THREE.PlaneGeometry(TS, TS, SEG, SEG).rotateX(-Math.PI / 2);
        const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
        geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        const land = T.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })));
        land.castShadow = land.receiveShadow = true;
        const pts = Array.from({ length: R }, () => new V3());
        const prof = T.add(line(pts, 0xffd166, { depthTest: false }));
        prof.renderOrder = 5;
        const lay = Array.from({ length: 6 }, () => new Float32Array(R)), sum = new Float32Array(R);
        const paint = ramp([[0, '#2d5a3d'], [0.38, '#4f8f4a'], [0.52, '#7fbf6a'], [0.64, '#a89a6e'], [0.74, '#8a8273'], [0.86, '#f4f7fb']]);
        const P = T.panel({ w: 340, h: 250, place: 'right' });
        const LC = ['#fbbf24', '#fb923c', '#f472b6', '#a78bfa', '#38bdf8', '#34d399'];

        function draw() {
          const g = P.g, x0 = 76, w = 256, X = (ix) => x0 + (ix / SEG) * w;
          P.clear('#161834');
          g.font = '11px system-ui'; g.fillStyle = '#a9a7cf'; g.fillText('黃線那一排的剖面', 10, 14);
          g.font = 'bold 12px system-ui'; g.fillStyle = '#ffd166'; g.fillText('疊起來', 10, 58);
          g.strokeStyle = '#ffd166'; g.lineWidth = 2.5; g.beginPath();
          for (let ix = 0; ix < R; ix++) { const y = 86 - sum[ix] * 64; if (ix) g.lineTo(X(ix), y); else g.moveTo(X(ix), y); }
          g.stroke();
          for (let i = 0; i < 6; i++) {
            const y0 = 98 + i * 25, used = i < oct;
            g.font = '11px system-ui'; g.fillStyle = used ? LC[i] : 'rgba(169,167,207,.4)';
            g.fillText(`${i + 1} 層 ×${Math.pow(p, i).toFixed(2)}`, 10, y0 + 15);
            g.strokeStyle = used ? LC[i] : 'rgba(169,167,207,.25)'; g.lineWidth = used ? 1.8 : 1; g.setLineDash(used ? [] : [3, 4]);
            g.beginPath();
            for (let ix = 0; ix < R; ix++) { const y = y0 + 21 - lay[i][ix] * 20; if (ix) g.lineTo(X(ix), y); else g.moveTo(X(ix), y); }
            g.stroke();
            g.setLineDash([]);
          }
        }
        function rebuild() {
          let tot = 0;
          for (let i = 0, a = 1; i < oct; i++, a *= p) tot += a;
          for (let k = 0; k < pos.count; k++) {
            const x = pos.getX(k), z = pos.getZ(k);
            let h = 0, sz = size, a = 1;
            for (let i = 0; i < oct; i++) { h += ns[i](x / sz + 9.3, z / sz + 4.1) * a; sz /= 2; a *= p; }
            const v = h / tot;
            pos.setY(k, v * HM);
            paint(v, cols, k * 3);
          }
          pos.needsUpdate = true;
          geo.attributes.color.needsUpdate = true;
          geo.computeVertexNormals();
          geo.computeBoundingSphere();
          for (let ix = 0; ix < R; ix++) { // 中間那一排（z = 0）：每一層各自的樣子
            const x = (ix / SEG - 0.5) * TS;
            let h = 0, sz = size, a = 1;
            for (let i = 0; i < 6; i++) { lay[i][ix] = ns[i](x / sz + 9.3, 4.1) * a; if (i < oct) h += lay[i][ix]; sz /= 2; a *= p; }
            sum[ix] = h / tot;
            pts[ix].set(x, sum[ix] * HM + 0.05, 0);
          }
          prof.set(pts);
          draw();
        }

        T.code(`// fBm：同一招雜訊，一層比一層密、一層比一層矮
let h = 0, 總 = 0, 大小 = {size}, 高 = 1
for (let i = 0; i < {oct}; i++) {
  h  += noise(x / 大小, z / 大小, i) * 高
  總 += 高
  大小 /= 2       // 下一層：起伏密一倍
  高   *= {p}     // 下一層：只剩幾倍高
}
y = h / 總 * 3    // 縮回 0 ～ 3 公尺`, {
          size: { value: 4, min: 1, max: 12, step: 0.5 },
          oct: { value: 2, min: 1, max: 6, step: 1 },
          p: { value: 0.85, min: 0.1, max: 1, step: 0.05 },
        }, (v) => {
          size = v.size; oct = v.oct; p = v.p; dirty = true;
          if (v.oct >= 5 && v.p >= 0.4 - 1e-6 && v.p <= 0.6 + 1e-6) T.done();
        }, { title: 'game.js · fbm（遊戲疊 4 層、p = 0.5）' });
        T.stat('疊了', () => `${oct} 層`);
        T.stat('最細的一層', () => `寬 ${(size / 2 ** (oct - 1)).toFixed(2)} 公尺、高 ×${Math.pow(p, oct - 1).toFixed(2)}`);
        rebuild();
        dirty = false;
        return {
          update(dt, t) {
            if (dirty && t - last > 0.04) { dirty = false; last = t; rebuild(); } // 拖數字時最多每 0.04 秒重算一次
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'sea', title: '海平面：島嶼誕生',
      say: '同一塊地形放一片<b>海面</b>：比海面低的是海，高的是陸地。連在一起的陸地算同一座島，用 <b>flood fill</b>（像小畫家的油漆桶）一格一格塗過去，就數得出有幾座。',
      task: '調整<b>海平面</b>，讓地圖上<b>剛好 3 座島</b>',
      fact: '遊戲的海平面寫在 game.js：<code>WATER_Y = -.9 * K</code>（大約 −1.44 公尺）。海邊比它高不到 0.75 公尺的沙會畫成濕濕的深色，比它低的海底有晃動的光紋。',
      studio: { cam: [0, 9.5, 10.5], target: [0, 0.4, 0], floor: false },
      run(T) {
        const SZ = 10, SEG = 80, R = SEG + 1;
        const ns = [0, 1, 2, 3].map((i) => makeNoise(1670 + i));
        const geo = new THREE.PlaneGeometry(SZ, SZ, SEG, SEG).rotateX(-Math.PI / 2);
        const pos = geo.attributes.position, NV = pos.count, hs = new Float32Array(NV), cols = new Float32Array(NV * 3);
        for (let k = 0; k < NV; k++) { // 4 層雜訊，越靠外圍越往下壓（四周是海）
          const x = pos.getX(k), z = pos.getZ(k);
          let h = 0, tot = 0, sz = 2.2, a = 1;
          for (let o = 0; o < 4; o++) { h += ns[o](x / sz + 50, z / sz + 50) * a; tot += a; sz /= 2; a *= 0.5; }
          hs[k] = (h / tot - 0.6 * smooth(0.35, 1, Math.hypot(x, z) / (SZ / 2))) * 6;
          pos.setY(k, hs[k]);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        geo.computeVertexNormals();
        const land = T.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
        land.castShadow = land.receiveShadow = true;
        const water = T.add(new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a9fd8, transparent: true, opacity: 0.6, roughness: 0.15, metalness: 0.1, depthWrite: false })));
        const CL = { deep: '#163e6e', shal: '#4f9cc0', sand: '#e4c68f', grass: '#6fb56a', rock: '#8a8273', snow: '#f4f7fb' };
        for (const k in CL) CL[k] = new THREE.Color(CL[k]);
        const tmp = new THREE.Color(), id = new Int32Array(NV), stack = [];
        const tags = Array.from({ length: 12 }, () => { const p = new V3(); return { p, L: T.label(p, '', { cls: 'acc' }).show(false) }; });
        let sea = 1.2, beach = 0.25, gTop = 3, rTop = 3.7, minN = 10, dirty = false, isl = [], landPct = 0, sl = null;
        const visit = (t, k0) => { if (!id[t] && hs[t] > sea) { id[t] = k0; stack.push(t); } };

        function rebuild() {
          let landN = 0;
          for (let k = 0; k < NV; k++) {
            const h = hs[k];
            if (h <= sea) tmp.copy(CL.shal).lerp(CL.deep, smooth(0, 1.4, sea - h));
            else if (h < sea + beach) tmp.copy(CL.sand);
            else if (h < gTop) tmp.copy(CL.grass);
            else if (h < rTop) tmp.copy(CL.rock);
            else tmp.copy(CL.snow);
            cols[k * 3] = tmp.r; cols[k * 3 + 1] = tmp.g; cols[k * 3 + 2] = tmp.b;
            if (h > sea) landN++;
          }
          geo.attributes.color.needsUpdate = true;
          water.position.y = sea;
          landPct = landN / NV;
          // flood fill：從一格陸地開始往上下左右塗，塗得到的都是同一座島
          id.fill(0);
          isl = [];
          let k0 = 0;
          for (let s = 0; s < NV; s++) {
            if (id[s] || hs[s] <= sea) continue;
            k0++; id[s] = k0; stack.length = 0; stack.push(s);
            let cnt = 0, top = s;
            while (stack.length) {
              const q = stack.pop(), i = q % R, j = (q - i) / R;
              cnt++;
              if (hs[q] > hs[top]) top = q;
              if (i > 0) visit(q - 1, k0);
              if (i < SEG) visit(q + 1, k0);
              if (j > 0) visit(q - R, k0);
              if (j < SEG) visit(q + R, k0);
            }
            if (cnt >= minN) isl.push({ cnt, top });
          }
          isl.sort((a, b) => b.cnt - a.cnt);
          tags.forEach((tg, i) => {
            const it = isl[i];
            if (!it) { tg.L.show(false); return; }
            tg.p.set(pos.getX(it.top), hs[it.top] + 0.35, pos.getZ(it.top));
            tg.L.set(`島 ${i + 1}`).show(true);
          });
          if (isl.length === 3) T.done();
        }

        const c = T.code(`const 海平面 = {sea}
if (h < 海平面)               顏色 = 海水
else if (h < 海平面 + {beach}) 顏色 = 沙灘
else if (h < {grass})          顏色 = 草地
else if (h < {rock})           顏色 = 岩石
else                          顏色 = 雪

// 數島：從一格陸地開始往四周塗，塗得到的都是同一座島
function 塗(x, z, 島) {
  if (出界 || h[x][z] < 海平面 || 島號[x][z]) return
  島號[x][z] = 島
  塗(x + 1, z, 島); 塗(x - 1, z, 島); 塗(x, z + 1, 島); 塗(x, z - 1, 島)
}
// 少於 {min} 格的太小，不算一座島`, {
          sea: { value: 1.2, min: 1, max: 4, step: 0.05 },
          beach: { value: 0.25, min: 0, max: 1, step: 0.05 },
          grass: { value: 3, min: 0, max: 4.5, step: 0.1 },
          rock: { value: 3.7, min: 0, max: 4.5, step: 0.1 },
          min: { value: 10, min: 1, max: 80, step: 1 },
        }, (v) => {
          sea = v.sea; beach = v.beach; gTop = v.grass; rTop = v.rock; minN = v.min; dirty = true;
          if (sl && sl.value !== v.sea) sl.set(v.sea);
        }, { title: '高度上色 ＋ flood fill 數島' });
        sl = T.slider({ label: '海平面', min: 1, max: 4, step: 0.05, value: 1.2, unit: ' 公尺', on: (x) => c.set('sea', x) });
        T.stat('島', () => `${isl.length} 座`, 'big');
        T.stat('陸地', () => pct(landPct));
        rebuild();
        dirty = false;
        return {
          update() {
            if (dirty) { dirty = false; rebuild(); }
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'biome', title: '溫度 × 濕度 = 生態區',
      say: '再拿兩張雜訊圖當<b>溫度</b>和<b>濕度</b>：每個地方查這兩個數字，就知道是雪原、森林、火山還是海岸。拖右邊圖表上的黃色十字改分界，也可以拖地圖上的史萊姆。',
      task: '移動分界線，讓 <b>4 種生態區</b>在地圖上<b>都至少佔 10%</b>',
      fact: '月光谷其實是看方位分區（game.js 的 <code>domBiome</code>）：中間森林、東邊海岸、北邊火山、西邊雪原，各住不同的史萊姆，像雪原有冰晶和極光史萊姆。Minecraft 這類遊戲才用溫度、濕度等幾張雜訊圖決定生態區。',
      studio: { cam: [2.6, 11.5, 11.6], target: [2.6, 0, 0.6] },
      run(T) {
        const M = 144, NSZ = 9, SZ = 8, NM = ['雪原', '森林', '火山', '海岸'], SPC = ['ice', 'grass', 'lava', 'salt'];
        const RGB = [[232, 241, 250], [111, 181, 106], [232, 116, 59], [94, 194, 232]], CSS = RGB.map((c) => `rgb(${c})`);
        const nT = [0, 1, 2].map((i) => makeNoise(101 + i)), nW = [0, 1, 2].map((i) => makeNoise(202 + i));
        const f3 = (ns, x, z) => { let h = 0, tot = 0, sz = 4, a = 1; for (let o = 0; o < 3; o++) { h += ns[o](x / sz + 20, z / sz + 20) * a; tot += a; sz /= 2; a *= 0.5; } return h / tot; };
        const TT = new Float32Array(M * M), WW = new Float32Array(M * M), BB = new Uint8Array(M * M);
        for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
          const x = ((i + 0.5) / M - 0.5) * NSZ, z = ((j + 0.5) / M - 0.5) * NSZ;
          TT[j * M + i] = f3(nT, x, z);
          WW[j * M + i] = f3(nW, x, z);
        }
        const norm = (a) => { let lo = Infinity, hi = -Infinity; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) / (hi - lo || 1); };
        norm(TT); norm(WW);
        // 地圖：一張 144×144 的小畫布當貼圖，每一格一個顏色
        const cv = document.createElement('canvas');
        cv.width = cv.height = M;
        const cx = cv.getContext('2d'), img = cx.createImageData(M, M);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.userData.own = true;
        const map = T.add(new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })));
        map.position.y = 0.02;
        map.receiveShadow = true;
        let t0 = 0.3, w0 = 0.75, dirty = false, frac = [0, 0, 0, 0];

        function recolor() {
          const cnt = [0, 0, 0, 0], d = img.data;
          for (let k = 0; k < M * M; k++) { const b = (TT[k] < t0 ? 0 : 2) + (WW[k] < w0 ? 0 : 1); BB[k] = b; cnt[b]++; }
          for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
            const k = j * M + i, b = BB[k], col = RGB[b];
            const s = (i + 1 < M && BB[k + 1] !== b) || (j + 1 < M && BB[k + M] !== b) ? 0.6 : 1; // 交界畫深一點
            d[k * 4] = col[0] * s; d[k * 4 + 1] = col[1] * s; d[k * 4 + 2] = col[2] * s; d[k * 4 + 3] = 255;
          }
          cx.putImageData(img, 0, 0);
          tex.needsUpdate = true;
          frac = cnt.map((n) => n / (M * M));
          if (frac.every((f) => f >= 0.1)) T.done();
        }

        // 地圖上可以拖的史萊姆：站在哪一區就變成那一區的史萊姆
        const pin = T.add(new THREE.Group());
        const rigs = SPC.map((sid) => { const rg = T.slime(sid, { scale: 0.42 }); pin.add(rg.g); return rg; });
        pin.position.set(1.3, 0.02, 1.1);
        T.drag(pin, { plane: 'xz', clamp: (p) => { p.x = clamp(p.x, -SZ / 2 + 0.3, SZ / 2 - 0.3); p.z = clamp(p.z, -SZ / 2 + 0.3, SZ / 2 - 0.3); p.y = 0.02; } });
        const at = (x, z) => { const i = clamp(Math.floor((x / SZ + 0.5) * M), 0, M - 1), j = clamp(Math.floor((z / SZ + 0.5) * M), 0, M - 1); return j * M + i; };
        const lp = new V3(), tag = T.label(lp, '', { cls: 'acc' });

        const c = T.code(`// 地圖上每一格：查兩張雜訊圖
const 溫度 = 溫度圖(x, z)     // 0 冷 ～ 1 熱
const 濕度 = 濕度圖(x, z)     // 0 乾 ～ 1 濕

let 生態區
if (溫度 < {t0}) 生態區 = 濕度 < {w0} ? '雪原' : '森林'
else            生態區 = 濕度 < {w0} ? '火山' : '海岸'`, {
          t0: { value: 0.3, min: 0.05, max: 0.95, step: 0.01 },
          w0: { value: 0.75, min: 0.05, max: 0.95, step: 0.01 },
        }, (v) => { t0 = v.t0; w0 = v.w0; dirty = true; }, { title: '兩張雜訊圖 → 生態區' });
        T.stat('最少的一區', () => { let i = 0; for (let k = 1; k < 4; k++) if (frac[k] < frac[i]) i = k; return `${NM[i]} ${pct(frac[i])}`; });

        // 右邊：溫度 × 濕度的圖表（白點是地圖上隨便挑的 500 個地方）
        const P = T.panel({ w: 340, h: 240, place: 'right' });
        const X0 = 40, Y0 = 12, PW = 288, PH = 200, X = (v) => X0 + v * PW, Y = (v) => Y0 + (1 - v) * PH;
        const sr = rng(7), samp = Array.from({ length: 500 }, () => Math.floor(sr() * M * M));
        P.on((type, x, y) => {
          if (type !== 'down' && type !== 'drag') return;
          c.set('t0', Math.round(clamp((x - X0) / PW, 0.05, 0.95) * 100) / 100);
          c.set('w0', Math.round(clamp(1 - (y - Y0) / PH, 0.05, 0.95) * 100) / 100);
        });
        function draw(t, kp) {
          const g = P.g, qs = [[0, t0, 0, w0], [0, t0, w0, 1], [t0, 1, 0, w0], [t0, 1, w0, 1]]; // [溫度從, 到, 濕度從, 到]，順序同 NM
          P.clear('#161834');
          qs.forEach(([a, b, lo, hi], i) => { g.globalAlpha = 0.32; g.fillStyle = CSS[i]; g.fillRect(X(a), Y(hi), X(b) - X(a), Y(lo) - Y(hi)); });
          g.globalAlpha = 1;
          g.fillStyle = 'rgba(255,255,255,.45)';
          for (const k of samp) g.fillRect(X(TT[k]) - 1, Y(WW[k]) - 1, 2, 2);
          g.textAlign = 'center';
          qs.forEach(([a, b, lo, hi], i) => {
            const w = X(b) - X(a), h = Y(lo) - Y(hi);
            if (w < 36 || h < 28) return;
            g.fillStyle = frac[i] >= 0.1 ? '#ffffff' : '#fb7185';
            g.font = 'bold 12px system-ui'; g.fillText(NM[i], X(a) + w / 2, Y(hi) + h / 2 - 2);
            g.font = '11px system-ui'; g.fillText(pct(frac[i]), X(a) + w / 2, Y(hi) + h / 2 + 12);
          });
          g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.beginPath();
          g.moveTo(X(t0), Y0); g.lineTo(X(t0), Y0 + PH); g.moveTo(X0, Y(w0)); g.lineTo(X0 + PW, Y(w0)); g.stroke();
          g.fillStyle = '#ffd166'; g.beginPath(); g.arc(X(t0), Y(w0), 6, 0, Math.PI * 2); g.fill();
          const rr = 6 + Math.sin(t * 5) * 1.5;
          g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(X(TT[kp]), Y(WW[kp]), rr, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(TT[kp]), Y(WW[kp]), 3, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.strokeRect(X0, Y0, PW, PH);
          g.fillStyle = '#a9a7cf'; g.font = '11px system-ui';
          g.fillText('溫度 →', X0 + PW / 2, Y0 + PH + 16); g.fillText('濕', X0 / 2, Y0 + 12); g.fillText('濕度', X0 / 2, Y0 + PH / 2 + 4); g.fillText('乾', X0 / 2, Y0 + PH);
          g.textAlign = 'left'; g.fillText('冷', X0, Y0 + PH + 16);
          g.textAlign = 'right'; g.fillText('熱', X0 + PW, Y0 + PH + 16);
          g.textAlign = 'left';
        }
        recolor();
        dirty = false;
        return {
          update(dt, t) {
            if (dirty) { dirty = false; recolor(); }
            const k = at(pin.position.x, pin.position.z), b = BB[k];
            rigs.forEach((rg, i) => { rg.g.visible = i === b; });
            lp.set(pin.position.x, 1.0, pin.position.z);
            tag.set(`${NM[b]}　溫度 ${TT[k].toFixed(2)} · 濕度 ${WW[k].toFixed(2)}`);
            draw(t, k);
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'poisson', title: '種樹：不要太擠',
      say: '完全亂撒，樹會擠成一團、又空出一大塊；排格子又整齊得很假。<b>Poisson</b> 的做法很簡單：隨便挑一個點，離別棵太近就<b>丟掉重挑</b>。',
      task: '用 <b>Poisson</b>、<b>r ≥ 1.2</b>，種滿 <b>30 棵</b>而且 <b>0 棵太擠</b>',
      fact: '這種「不規則、但彼此不太近」的分布叫<b>藍噪聲</b>，靈長類（像猴子）視網膜上的感光細胞也接近這樣排。月光谷的樹和石頭反而是亂撒的：game.js 試 20000 個點，太高、太陡或在小徑上就丟掉。',
      studio: { cam: [0.6, 9.5, 11.8], target: [0.6, 0.2, 0.4] },
      run(T) {
        const AW = 11, AH = 8, NT = 30, hw = AW / 2, hh = AH / 2;
        let mode = 'rand', r = 1.5, tries = 5, planted = 0, crowd = 0, now = 0, ready = false, sl = null;
        const trees = [], pts = [];
        for (let i = 0; i < NT; i++) {
          const g = T.add(tree(1.15, 0x4ade80)), d = T.add(disc(0.5, 0x6ee7a8, 0.16));
          g.visible = d.visible = false;
          trees.push({ g, d, leaf: g.children[1].material, x: 0, z: 0, bad: false, born: 0, s: 0.85 + Math.random() * 0.3 });
        }
        T.add(line([new V3(-hw, 0.02, -hh), new V3(hw, 0.02, -hh), new V3(hw, 0.02, hh), new V3(-hw, 0.02, hh), new V3(-hw, 0.02, -hh)], 0xffd166, { dashed: true, opacity: 0.7 }));

        function judge() { // 兩棵距離 < r：兩棵都算太擠（樹葉變紅、腳下的圈圈變紅）
          crowd = 0;
          for (const tr of trees) tr.bad = false;
          for (let i = 0; i < planted; i++) for (let j = i + 1; j < planted; j++) {
            const A = trees[i], B = trees[j];
            if (Math.hypot(A.x - B.x, A.z - B.z) < r - 1e-6) A.bad = B.bad = true;
          }
          for (let i = 0; i < planted; i++) {
            const tr = trees[i];
            if (tr.bad) crowd++;
            tr.leaf.color.set(tr.bad ? 0xf87171 : 0x4ade80);
            tr.d.material.color.set(tr.bad ? 0xfb7185 : 0x6ee7a8);
            tr.d.material.opacity = tr.bad ? 0.32 : 0.16;
            tr.d.scale.set(r, 1, r); // 圈圈半徑 = r / 2：兩個圈圈疊到 = 太近
          }
          if (mode === 'poisson' && planted === NT && crowd === 0 && r >= 1.2 - 1e-6) T.done();
        }
        function plant(grow) {
          pts.length = 0;
          const rx = () => (Math.random() - 0.5) * AW, rz = () => (Math.random() - 0.5) * AH;
          if (mode === 'grid') { for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) pts.push([((i + 0.5) / 6 - 0.5) * AW, ((j + 0.5) / 5 - 0.5) * AH]); }
          else if (mode === 'rand') { for (let i = 0; i < NT; i++) pts.push([rx(), rz()]); }
          else {
            for (let i = 0; i < NT; i++) for (let k = 0; k < tries; k++) {
              const x = rx(), z = rz();
              if (pts.every((q) => Math.hypot(q[0] - x, q[1] - z) >= r)) { pts.push([x, z]); break; }
            }
          }
          planted = pts.length;
          trees.forEach((tr, i) => {
            const on = i < planted;
            tr.g.visible = tr.d.visible = on;
            if (!on) return;
            tr.x = pts[i][0]; tr.z = pts[i][1];
            tr.g.position.set(tr.x, 0, tr.z);
            tr.d.position.set(tr.x, 0.012, tr.z);
            if (grow) { tr.born = now + i * 0.025; tr.g.rotation.y = Math.random() * 6.28; }
          });
          judge();
          if (grow && mode === 'poisson' && planted < NT) T.toast(`只種得下 ${planted} 棵：試了 ${tries} 次都離別棵太近，只好放棄`, 2400);
        }

        const c = T.code(`// Poisson：每棵之間至少 r 公尺（嘗試＋拒絕）
const r = {r}
for (let i = 0; i < 30; i++) {          // 要種 30 棵
  for (let k = 0; k < {tries}; k++) {   // 每一棵最多試幾次
    const p = 隨便挑一個點()
    if (樹.every((q) => 距離(p, q) >= r)) {
      樹.push(p)                       // 夠遠：種下去
      break
    }                                  // 太近：丟掉，再挑一次
  }
}`, {
          r: { value: 1.5, min: 0.5, max: 2.5, step: 0.1 },
          tries: { value: 5, min: 1, max: 60, step: 1 },
        }, (v, key) => {
          r = v.r; tries = v.tries;
          if (sl && sl.value !== v.r) sl.set(v.r);
          if (!ready) return;
          if (key === 'tries') { if (mode === 'poisson') plant(false); }
          else if (key === 'r') { if (mode === 'poisson') plant(false); else judge(); }
        }, { title: 'Poisson disk：嘗試＋拒絕' });
        T.choice({ label: '種法', options: [{ v: 'rand', t: '完全亂撒' }, { v: 'grid', t: '排格子' }, { v: 'poisson', t: 'Poisson' }], value: 'rand', on: (v) => { mode = v; if (ready) plant(true); } });
        sl = T.slider({ label: '至少隔 r', min: 0.5, max: 2.5, step: 0.1, value: 1.5, unit: ' 公尺', on: (x) => c.set('r', x) });
        T.button('重新種', () => plant(true), 'hot');
        T.stat('種了', () => `${planted} / ${NT} 棵`);
        T.stat('太擠', () => `${crowd} 棵`);
        ready = true;
        plant(true);
        return {
          update(dt) {
            now += dt;
            for (const tr of trees) {
              if (!tr.g.visible) continue;
              const k = clamp((now - tr.born) / 0.35, 0, 1);
              tr.g.scale.setScalar(Math.max(0.001, ease.out(k)) * tr.s);
            }
          },
        };
      },
    },
    // ------------------------------------------------------------ 06
    {
      id: 'cave', title: '細胞自動機挖山洞',
      say: '先用骰子亂撒一堆牆，再讓每一格跟鄰居<b>投票</b>：自己加周圍 8 格，牆多就變牆、少就變空地。跑幾步，亂七八糟的點就長成彎彎曲曲的<b>山洞</b>。',
      task: '做出跑過<b>至少 3 步</b>、牆佔 <b>30% 以上</b>、史萊姆<b>走得到凝膠</b>的山洞',
      fact: '最有名的細胞自動機是康威 1970 年的「生命遊戲」。月光谷的山洞反而不是這樣挖的：地形是高度圖，挖不出山裡面的空間，所以 caves.js 沿著一條曲線掃出一根管子當山洞。',
      studio: { cam: [3.4, 16, 12.2], target: [3.4, 0, 0.3] },
      run(T) {
        const GW = 48, GH = 28, NC = GW * GH, CS = 0.22, SX = 3, SY = 14, EX = 44, EY = 13;
        let wall = new Uint8Array(NC), fill = 0.45, th = 5, steps = 0, ok = false, wallPct = 0, path = [], walkI = 0, eatT = -1, ready = false, sl = null, c = null;
        const seen = new Uint8Array(NC), from = new Int32Array(NC);
        const idx = (x, y) => y * GW + x;
        const wx = (x) => (x - GW / 2 + 0.5) * CS, wz = (y) => (y - GH / 2 + 0.5) * CS;
        const clearAround = (g, cx, cy) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) g[idx(cx + i, cy + j)] = 0; };
        // 3D：牆是一堆小方塊（InstancedMesh），塗得到的地面亮綠色
        const M4 = new THREE.Matrix4(), col = new THREE.Color();
        const walls = T.add(new THREE.InstancedMesh(new THREE.BoxGeometry(CS, 0.5, CS).translate(0, 0.25, 0), std(0xffffff, { roughness: 0.95 }), NC));
        walls.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NC * 3), 3);
        walls.castShadow = walls.receiveShadow = true;
        walls.frustumCulled = false;
        const tiles = T.add(new THREE.InstancedMesh(new THREE.PlaneGeometry(CS * 0.9, CS * 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6ee7a8, transparent: true, opacity: 0.3, depthWrite: false }), NC));
        tiles.position.y = 0.015;
        tiles.frustumCulled = false;
        const tint = new Float32Array(NC), hgt = new Float32Array(NC);
        for (let k = 0; k < NC; k++) { tint[k] = Math.random(); hgt[k] = 0.75 + Math.random() * 0.5; }
        const S = T.slime('grass', { scale: 0.24 });
        const goo = T.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), std(0x6ee7a8, { roughness: 0.15, transparent: true, opacity: 0.88, emissive: 0x1f6f4a })));
        const lost = T.label(S.g, '走不到凝膠…', { cls: 'hot', dy: 0.6 });
        const goal = T.label(goo, '凝膠', { cls: 'ok', dy: 0.3 });

        function build3d() {
          let n = 0, m = 0;
          for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
            const k = idx(x, y);
            if (wall[k]) {
              M4.makeScale(1, hgt[k], 1).setPosition(wx(x), 0, wz(y));
              walls.setMatrixAt(n, M4);
              col.setHSL(0.07, 0.2, 0.26 + tint[k] * 0.14);
              walls.setColorAt(n, col);
              n++;
            } else if (seen[k]) {
              M4.makeTranslation(wx(x), 0, wz(y));
              tiles.setMatrixAt(m, M4);
              m++;
            }
          }
          walls.count = n; tiles.count = m;
          walls.instanceMatrix.needsUpdate = true; walls.instanceColor.needsUpdate = true; tiles.instanceMatrix.needsUpdate = true;
        }
        function flood() { // 從史萊姆開始往上下左右塗（BFS），順便記下每一格是從哪一格來的 → 最短的路
          seen.fill(0); from.fill(-1);
          const q = [idx(SX, SY)];
          seen[q[0]] = 1;
          for (let h = 0; h < q.length; h++) {
            const k = q[h], x = k % GW, y = (k - x) / GW;
            for (const [dx, dy] of D4) {
              const a = x + dx, b = y + dy;
              if (a < 0 || b < 0 || a >= GW || b >= GH) continue;
              const t = idx(a, b);
              if (seen[t] || wall[t]) continue;
              seen[t] = 1; from[t] = k; q.push(t);
            }
          }
          ok = seen[idx(EX, EY)] === 1;
          path = [];
          if (ok) { for (let k = idx(EX, EY); k !== -1; k = from[k]) path.push(k); path.reverse(); }
        }
        function after() {
          let n = 0;
          for (let k = 0; k < NC; k++) n += wall[k];
          wallPct = n / NC;
          flood();
          build3d();
          walkI = 0; eatT = -1;
          if (steps >= 3 && ok && wallPct >= 0.3) T.done();
        }
        function roll() {
          for (let k = 0; k < NC; k++) wall[k] = Math.random() < fill ? 1 : 0;
          clearAround(wall, SX, SY); clearAround(wall, EX, EY); // 起點和終點永遠是空地
          steps = 0;
          after();
          if (c) c.mark(1);
        }
        function stepCA() {
          const nw = new Uint8Array(NC);
          for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
            let n = 0;
            for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
              const a = x + i, b = y + j;
              if (a < 0 || b < 0 || a >= GW || b >= GH || wall[idx(a, b)]) n++;
            }
            nw[idx(x, y)] = n >= th ? 1 : 0;
          }
          clearAround(nw, SX, SY); clearAround(nw, EX, EY);
          wall = nw;
          steps++;
          after();
          if (c) c.mark(6);
        }

        c = T.code(`// ① 亂撒：每一格丟骰子
牆[x][y] = Math.random() < {fill}

// ② 跑一步：每一格數「自己＋周圍 8 格」有幾面牆（出界算牆）
for (每一格 x, y) {
  const n = 數牆(x - 1 ～ x + 1, y - 1 ～ y + 1)
  新的[x][y] = n >= {th}     // 9 格投票：牆多就變牆，不然變空地
}
牆 = 新的                    // 全部算完，才一起換掉

// ③ 從史萊姆開始往外塗（flood fill），塗得到凝膠嗎？`, {
          fill: { value: 0.45, min: 0.3, max: 0.65, step: 0.01 },
          th: { value: 5, min: 1, max: 9, step: 1 },
        }, (v, key) => {
          fill = v.fill; th = v.th;
          if (sl && sl.value !== v.fill) sl.set(v.fill);
          if (ready && key === 'fill') roll();
        }, { title: '細胞自動機（cellular automaton）' });
        sl = T.slider({ label: '填充率', min: 0.3, max: 0.65, step: 0.01, value: 0.45, fmt: (v) => Math.round(v * 100) + '%', on: (x) => c.set('fill', x) });
        T.button('亂撒', roll, 'hot');
        T.button('跑一步（空白鍵）', stepCA);
        T.key((e) => { if (e.code === 'Space') { stepCA(); return true; } return false; });
        T.stat('步數', () => `${steps} 步`);
        T.stat('牆', () => pct(wallPct));

        // 右邊：整張格子圖（綠色 = 從史萊姆塗得到的地方，黃點 = 最短的路）
        const P = T.panel({ w: 340, h: 236, place: 'right' });
        const CP = 7, OX = 2, OY = 36;
        function draw() {
          const g = P.g;
          P.clear('#161834');
          g.font = '12px system-ui'; g.fillStyle = '#a9a7cf'; g.fillText(`第 ${steps} 步 · 牆 ${pct(wallPct)}`, 10, 16);
          g.textAlign = 'right'; g.fillStyle = ok ? '#6ee7a8' : '#fb7185'; g.fillText(ok ? '走得到凝膠 ✓' : '走不到凝膠 ✗', P.w - 10, 16); g.textAlign = 'left';
          g.font = '10px system-ui'; g.fillStyle = 'rgba(169,167,207,.75)'; g.fillText('綠色 = 從史萊姆塗得到的地方（flood fill）', 10, 30);
          for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
            const k = idx(x, y);
            g.fillStyle = wall[k] ? '#6b5a4e' : seen[k] ? '#2f6b4f' : '#1f1d38';
            g.fillRect(OX + x * CP, OY + y * CP, CP - 0.5, CP - 0.5);
          }
          g.fillStyle = '#ffd166';
          for (const k of path) { const x = k % GW, y = (k - x) / GW; g.fillRect(OX + x * CP + 2.5, OY + y * CP + 2.5, 2, 2); }
          g.fillStyle = '#6ee7a8'; g.beginPath(); g.arc(OX + (EX + 0.5) * CP, OY + (EY + 0.5) * CP, 4.5, 0, Math.PI * 2); g.fill();
          slime2d(g, OX + (SX + 0.5) * CP, OY + (SY + 1) * CP, 5, '#a7f3d0');
        }
        ready = true;
        roll();
        return {
          update(dt, t) {
            // 走得到：沿著最短的路走過去把凝膠吃掉，吃完回起點再走一次
            if (ok && path.length > 1) {
              if (eatT < 0) { walkI = Math.min(path.length - 1, walkI + dt * 7); if (walkI >= path.length - 1) eatT = 0; }
              else { eatT += dt; if (eatT > 2) { walkI = 0; eatT = -1; } }
            }
            let px = wx(SX), pz = wz(SY), face = S.g.rotation.y;
            if (path.length > 1) {
              const i0 = Math.min(path.length - 2, Math.floor(walkI)), u = walkI - i0, a = path[i0], b = path[i0 + 1];
              const ax = a % GW, ay = (a - ax) / GW, bx = b % GW, by = (b - bx) / GW;
              px = wx(ax + (bx - ax) * u); pz = wz(ay + (by - ay) * u);
              face = Math.atan2(bx - ax, by - ay);
            }
            const dA = face - S.g.rotation.y;
            S.g.rotation.y += Math.atan2(Math.sin(dA), Math.cos(dA)) * Math.min(1, dt * 12);
            const moving = ok && eatT < 0 && path.length > 1;
            S.g.position.set(px, 0, pz);
            S.lift = moving ? Math.abs(Math.sin(t * 9)) * 0.06 : 0;
            S.sq = moving ? 1 + Math.sin(t * 18) * 0.08 : 1;
            S.happy = eatT >= 0 ? 1 : 0;
            S.sleepy = ok ? 0 : 0.7;
            goo.position.set(wx(EX), 0.16 + Math.sin(t * 3) * 0.03, wz(EY));
            goo.scale.setScalar(eatT >= 0 ? Math.max(0.001, 1 - eatT * 3) : 1);
            lost.show(!ok);
            goal.show(eatT < 0);
            draw();
          },
        };
      },
    },
    // ------------------------------------------------------------ 07
    {
      id: 'autotile', title: '地磚自動拼接',
      say: '畫地圖不用自己挑「這塊要圓角還是直邊」：每塊草地看<b>上、右、下、左</b>是不是草地，<b>上 1、右 2、下 4、左 8</b> 加起來，就是第幾號地磚。在右邊的格子上點一點、拖一拖。',
      task: '畫出<b>一座</b>島，讓 16 種拼法裡<b>至少出現 8 種</b>',
      fact: '4 個鄰居，每個「有／沒有」，2⁴ = 16 種，所以剛好 16 塊地磚。連斜角也看的話是 8 個鄰居、256 種，扣掉看起來一樣的，常用的是 47 塊。',
      studio: { cam: [2.8, 12, 11], target: [2.8, 0, 0.4] },
      run(T) {
        const GW = 14, GH = 9, NC = GW * GH, CS = 0.62;
        const grid = new Uint8Array(NC), mask = new Int8Array(NC).fill(-1), used = new Uint8Array(16), lab = new Int32Array(NC), stk = [];
        const reset = () => { grid.fill(0); for (const [x, y] of [[6, 4], [7, 4], [6, 5], [7, 5]]) grid[y * GW + x] = 1; };
        reset();
        let mg = 0.16, rad = 0.3, showNum = false, dirtyGeo = false, dirtyMap = false, kinds = 0, islands = 0, hover = -1, brush = -1;
        let gG = [], gS = [], oG = [], oS = [];
        const isG = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && grid[y * GW + x] === 1;
        const maskAt = (x, y) => (isG(x, y - 1) ? 1 : 0) + (isG(x + 1, y) ? 2 : 0) + (isG(x, y + 1) ? 4 : 0) + (isG(x - 1, y) ? 8 : 0);
        const sandM = () => Math.max(0.02, mg * 0.3), sandR = () => rad + (mg - sandM()) * 0.8;
        // 一塊地磚 → 3D：把外框擠出厚度（草地厚、沙灘薄），躺平在地上
        const mkGeo = (pts, h) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))), { depth: h, bevelEnabled: false })
          .rotateX(Math.PI / 2).translate(0, h, 0).scale(CS, 1, CS);
        function buildGeo() { // 16 種拼法 × 草地、沙灘：只在岸邊寬、圓角改了的時候重做
          const old = gG.concat(gS);
          oG = []; oS = []; gG = []; gS = [];
          for (let n = 0; n < 16; n++) {
            oG.push(outline(n, mg, rad)); oS.push(outline(n, sandM(), sandR()));
            gG.push(mkGeo(oG[n], 0.2)); gS.push(mkGeo(oS[n], 0.1));
          }
          return old;
        }
        buildGeo();
        T.onDispose(() => { for (const g of gG.concat(gS)) g.dispose(); });
        const gMat = std(0x6fb56a, { roughness: 0.8 }), sMat = std(0xe4c68f, { roughness: 0.9 });
        const cells = [];
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
          const gm = T.add(new THREE.Mesh(gG[0], gMat)), sm = T.add(new THREE.Mesh(gS[0], sMat));
          gm.position.set((x - GW / 2) * CS, 0.03, (y - GH / 2) * CS);
          sm.position.copy(gm.position);
          gm.castShadow = gm.receiveShadow = sm.receiveShadow = true;
          gm.visible = sm.visible = false;
          cells.push({ gm, sm });
        }
        const water = T.add(new THREE.Mesh(new THREE.PlaneGeometry(GW * CS + 1, GH * CS + 1).rotateX(-Math.PI / 2), std(0x3a9fd8, { roughness: 0.2, metalness: 0.05 })));
        water.position.y = 0.06;
        water.receiveShadow = true;

        function countIslands() {
          lab.fill(0);
          let n = 0;
          for (let s = 0; s < NC; s++) {
            if (!grid[s] || lab[s]) continue;
            n++; lab[s] = n; stk.length = 0; stk.push(s);
            while (stk.length) {
              const q = stk.pop(), x = q % GW, y = (q - x) / GW;
              for (const [dx, dy] of D4) { const a = x + dx, b = y + dy; if (isG(a, b) && !lab[b * GW + a]) { lab[b * GW + a] = n; stk.push(b * GW + a); } }
            }
          }
          return n;
        }
        function refresh() {
          used.fill(0);
          for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
            const k = y * GW + x, on = grid[k] === 1, n = on ? maskAt(x, y) : -1, cell = cells[k];
            mask[k] = n;
            cell.gm.visible = cell.sm.visible = on;
            cell.gm.geometry = gG[on ? n : 0]; cell.sm.geometry = gS[on ? n : 0];
            if (on) used[n] = 1;
          }
          kinds = used.reduce((a, b) => a + b, 0);
          islands = countIslands();
          if (islands === 1 && kinds >= 8) T.done();
        }

        T.code(`// 每一塊草地：看上、右、下、左 4 個鄰居是不是草地
let n = 0
if (草地(x, y - 1)) n += 1     // 上
if (草地(x + 1, y)) n += 2     // 右
if (草地(x, y + 1)) n += 4     // 下
if (草地(x - 1, y)) n += 8     // 左
畫(地磚[n], x, y)              // n = 0 ～ 15：16 種拼法

// 地磚長什麼樣：旁邊是水的那一邊縮進去變岸邊
const 岸邊寬 = {mg}
const 圓角 = {rad}             // 兩邊都是水的角，磨圓`, {
          mg: { value: 0.16, min: 0, max: 0.35, step: 0.01 },
          rad: { value: 0.3, min: 0, max: 0.5, step: 0.01 },
        }, (v, key) => { mg = v.mg; rad = v.rad; if (key) dirtyGeo = true; }, { title: '自動拼接（bitmask）' });
        T.toggle({ label: '顯示數字', value: false, on: (v) => { showNum = v; } });
        T.button('重畫', () => { reset(); dirtyMap = true; });
        T.stat('出現了', () => `${kinds} / 16 種`);
        T.stat('島', () => `${islands} 座`);

        // 右邊：可以畫的格子（點水 → 草地、點草地 → 水，可以拖著畫）＋ 下面一排 16 種地磚
        const P = T.panel({ w: 340, h: 252, place: 'right' });
        const CP = 21, OX = 23, OY = 22, BIT = ['上 1', '右 2', '下 4', '左 8'];
        const cellAt = (x, y) => { const i = Math.floor((x - OX) / CP), j = Math.floor((y - OY) / CP); return i >= 0 && j >= 0 && i < GW && j < GH ? j * GW + i : -1; };
        P.on((type, x, y) => {
          const k = cellAt(x, y);
          hover = k;
          if (type === 'down' && k >= 0) brush = grid[k] ? 0 : 1;
          if ((type === 'down' || type === 'drag') && k >= 0 && brush >= 0 && grid[k] !== brush) { grid[k] = brush; dirtyMap = true; }
          if (type === 'up') brush = -1;
        });
        P.cv.addEventListener('pointerleave', () => { if (brush < 0) hover = -1; });
        const poly = (g, pts, x, y, s) => { g.beginPath(); pts.forEach(([u, v], i) => { if (i) g.lineTo(x + u * s, y + v * s); else g.moveTo(x + u * s, y + v * s); }); g.closePath(); };
        function draw() {
          const g = P.g, hn = hover >= 0 ? mask[hover] : -1;
          P.clear('#161834');
          g.font = '12px system-ui'; g.fillStyle = '#a9a7cf';
          let head = '點水變草地、點草地變水（可以拖著畫）';
          if (hover >= 0 && hn < 0) head = '這格是水';
          else if (hn === 0) head = '這格：四周都是水 ＝ 0';
          else if (hn > 0) head = '這格：' + BIT.filter((b, i) => hn & (1 << i)).join(' ＋ ') + ' ＝ ' + hn;
          if (hn >= 0) g.fillStyle = '#ffd166';
          g.fillText(head, OX, 15);
          g.fillStyle = '#2b6f9c'; g.fillRect(OX, OY, GW * CP, GH * CP);
          g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath();
          for (let x = 0; x <= GW; x++) { g.moveTo(OX + x * CP, OY); g.lineTo(OX + x * CP, OY + GH * CP); }
          for (let y = 0; y <= GH; y++) { g.moveTo(OX, OY + y * CP); g.lineTo(OX + GW * CP, OY + y * CP); }
          g.stroke();
          g.textAlign = 'center'; g.font = 'bold 11px system-ui';
          for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
            const n = mask[y * GW + x];
            if (n < 0) continue;
            const px = OX + x * CP, py = OY + y * CP;
            g.fillStyle = '#e4c68f'; poly(g, oS[n], px, py, CP); g.fill();
            g.fillStyle = '#6fb56a'; poly(g, oG[n], px, py, CP); g.fill();
            if (showNum) { g.fillStyle = '#0f2e1a'; g.fillText(String(n), px + CP / 2, py + CP / 2 + 4); }
          }
          if (hover >= 0) { g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.strokeRect(OX + (hover % GW) * CP + 1, OY + Math.floor(hover / GW) * CP + 1, CP - 2, CP - 2); }
          const y0 = OY + GH * CP + 8, s = 18;
          g.font = '9px system-ui';
          for (let n = 0; n < 16; n++) {
            const x = 7 + n * 20.4;
            g.globalAlpha = used[n] ? 1 : 0.28;
            g.fillStyle = '#2b6f9c'; g.fillRect(x, y0, s, s);
            g.fillStyle = '#e4c68f'; poly(g, oS[n], x, y0, s); g.fill();
            g.fillStyle = '#6fb56a'; poly(g, oG[n], x, y0, s); g.fill();
            g.globalAlpha = 1;
            if (n === hn) { g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.strokeRect(x - 1, y0 - 1, s + 2, s + 2); }
            g.fillStyle = used[n] ? '#ffd166' : 'rgba(169,167,207,.5)'; g.fillText(String(n), x + s / 2, y0 + s + 10);
          }
          g.textAlign = 'left';
        }
        refresh();
        return {
          update() {
            if (dirtyGeo) { dirtyGeo = false; const old = buildGeo(); dirtyMap = false; refresh(); for (const g of old) g.dispose(); }
            if (dirtyMap) { dirtyMap = false; refresh(); }
            draw();
          },
        };
      },
    },
  ]);
})();

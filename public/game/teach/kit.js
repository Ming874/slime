'use strict';
/* ============================================================
   F2 教學模式：每個場景拿到的工具箱 T（shell.js 換場景時 new 一個，離開時全部收乾淨）
   全域的 THREE（vendor/three.min.js r158）；整支包在函式裡，不污染 game.js 的全域名字（rnd、clamp…）。

   場景定義（c*.js 用 TEACH.chapter(i, { title, sub }, [場景…]) 註冊）：
     { id, title, say, task, fact, mode: '3d' | 'world', studio: {...}, run(T) { ...; return { update(dt, t), dispose() } } }
     say / task / fact 可以有簡單的 HTML（<b>、<code>）。run 可以是 async。小任務完成時呼叫 T.done()。

   3D 沙盒（mode 預設 '3d'）：T.scene / T.camera（滑鼠拖曳旋轉、滾輪縮放）
     T.studio({ bg, floor, grid, light, cam, target, orbit })   換背景、地板、燈（換場景時先跑一次 L.studio）
     T.view([x,y,z], [tx,ty,tz], { min, max, auto, fly, rotate, zoom })   相機位置與注視點（預設會飛過去）
     T.add(obj…)  T.every((dt, t) => …)  T.onDispose(fn)  T.keep(obj, 'key')（離開時還原）
     T.drag(obj, { plane: 'xz'|'xy'|'yz'|'view', onStart, onMove(pos), onEnd, clamp(pos) })   可以用滑鼠拖的物件
     T.click(objs | null, (hit) => …)   點一下（objs = null：點地板，hit.point 是 y=0 平面上的點，可能是 null）
     T.label(target, html, { cls, dy, dx })   跟著 3D 位置走的標籤（target：Object3D、Vector3 或回傳 Vector3 的函式）
       cls：acc（黃）ok（綠）hot（紅）blu（藍）big mono dot plain；回傳 { set(html), show(bool), el }
   遊戲本身的史萊姆：T.slime('grass' | 'honey' | 'salt' | 'coral' | 'lava' | 'obsid' | 'ice' | 'aurora' …, { scale })
     → 史萊姆（rig）：rig.g 是 Group（已經加進場景；位置、轉向用 rig.g.position / rig.g.rotation.y）
       可以改的數字（每幀自動寫進遊戲的著色器）：
         sq 高度倍率（1 = 原本；<1 壓扁、>1 拉長；寬度自動變成 1/√sq，體積不變）  lx / lz 身體往 x / z 傾斜（±0.45）
         spread 底部攤開  dent 凹陷深度（-0.12～0.3）  rip / ripA 漣漪（rip＝戳下去之後經過幾秒，ripA＝強度）
         blink 0～1 閉眼  happy 0～1 笑眼  surprise 0～1 驚訝  sleepy 0～1 想睡  mouth 0～1 張嘴  blush 0～1 臉紅
         lookX / lookY 眼睛看哪（-1～1）  lift 身體離地高度（公尺，影子留在地上）
         autoBlink（預設 true）自動眨眼  autoLook（預設 true）眼睛看著相機
       rig.poke(worldPoint, power)：戳一下（凹陷 + 漣漪，跟遊戲裡捏下去一樣）
       rig.sp：種類資料（name、color、rar、w 權重、price）
   真實遊戲場景（mode: 'world'）：教室的畫布變透明，底下是停住的遊戲世界；T.camera 是遊戲的相機（W.cam）。
     T.world.step(dt)：讓真正的世界跑一格（會畫一張新的）；T.world.W：遊戲的世界物件（W.slimes、W.cam…）
   控制列（畫面下方）：T.slider / T.toggle / T.choice / T.button / T.stat / T.quiz / T.row()（換行）
   程式碼面板：T.code(src, params, on, o)   src 裡的 {名字} 是可以改的黃色數字（params 說明見 code()）
   2D 畫布：T.panel({ w, h, place: 'center'|'right'|'left'|'bottom', cls }) → { g（2D context）, w, h, el, cv, clear(bg), on(fn) }
   HTML 面板：T.html({ w, place, cls }, html) → el（可以放 textarea、input、按鈕；打字不會觸發教室的按鍵）
   鍵盤：← / → 是換場景（場景不要用）；場景用 A / D / W / S / 空白鍵 / Enter：T.key(e => { if (e.code === 'Space') { …; return true; } })，
     放開：T.keyUp(e => …)。按住不放的重複 keydown 不會傳給場景（要知道「按著」請自己記 keydown → keyUp）
   其他：T.done()（小任務完成）、T.isDone()、T.toast(html, ms)、T.audio()（AudioContext）、T.key(fn)（場景自己的按鍵，回傳 true＝吃掉）
   T.lib：共用的小工具（rnd、clamp、lerp、std 材質、ring、line、arrow、crate、tween、ease、noise2…）
   ============================================================ */
(() => {
  const TEACH = window.TEACH;
  const V3 = THREE.Vector3;
  const _v = new V3(), _v2 = new V3();
  const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const decimals = (step) => { const s = String(step); const i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };
  function capture(el, e) { try { el.setPointerCapture(e.pointerId); } catch (err) { /* 有些來源不能捕捉 */ } }

  // ================= 共用小工具 =================
  const ease = {
    linear: (t) => t,
    inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
    out: (t) => 1 - (1 - t) ** 3,
    in: (t) => t ** 3,
  };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...o });
  // 地上的目標圈
  function ring(r = 0.6, color = 0xffd166, o = {}) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r * (o.inner ?? 0.78), r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o.opacity ?? 0.85, side: THREE.DoubleSide, depthWrite: false }));
    m.position.y = 0.012;
    m.renderOrder = 2;
    return m;
  }
  // 地上的實心圓（範圍、區域）
  function disc(r = 1, color = 0xffd166, opacity = 0.25) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.position.y = 0.01;
    m.renderOrder = 1;
    return m;
  }
  // 線段（兩點或很多點），回傳 THREE.Line；line.set(points) 更新
  function line(points = [new V3(), new V3()], color = 0xffd166, o = {}) {
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = o.dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: o.dash ?? 0.15, gapSize: o.gap ?? 0.1, transparent: true, opacity: o.opacity ?? 1, depthTest: o.depthTest ?? true })
      : new THREE.LineBasicMaterial({ color, transparent: true, opacity: o.opacity ?? 1, depthTest: o.depthTest ?? true });
    const L = new THREE.Line(geo, mat);
    if (o.dashed) L.computeLineDistances();
    L.set = (pts) => {
      const pos = L.geometry.attributes.position;
      if (pos.count !== pts.length) { L.geometry.dispose(); L.geometry = new THREE.BufferGeometry().setFromPoints(pts); }
      else { pts.forEach((p, i) => pos.setXYZ(i, p.x, p.y, p.z)); pos.needsUpdate = true; L.geometry.computeBoundingSphere(); }
      if (o.dashed) L.computeLineDistances();
      return L;
    };
    return L;
  }
  // 粗箭頭（圓柱 + 圓錐）：arrow.set(from, to) 更新；長度 0 時自動藏起來
  function arrow(color = 0xffd166, o = {}) {
    const r = o.r ?? 0.05, g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: o.opacity != null, opacity: o.opacity ?? 1, depthTest: o.depthTest ?? true });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10).translate(0, 0.5, 0), mat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, r * 6, 14).translate(0, -r * 3, 0), mat);
    g.add(shaft, head);
    g.renderOrder = 3;
    const up = new V3(0, 1, 0), d = new V3();
    g.set = (from, to) => {
      d.subVectors(to, from);
      const L = d.length();
      g.visible = L > 1e-4;
      if (!g.visible) return g;
      const hl = Math.min(r * 6, L * 0.5);
      g.position.copy(from);
      g.quaternion.setFromUnitVectors(up, d.normalize());
      shaft.scale.set(1, Math.max(1e-4, L - hl), 1);
      head.position.y = L;
      head.scale.setScalar(hl / (r * 6));
      return g;
    };
    g.color = (c) => { mat.color.set(c); return g; };
    return g;
  }
  // 一盞看得到的小燈泡
  const bulb = (color = 0xfff1c1, r = 0.12) => new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color }));
  // 木箱
  function crate(s = 1, color = 0xa47148) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s).translate(0, s / 2, 0), std(color, { roughness: 0.85 }));
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  // 一棵卡通樹（樹幹 + 兩層圓錐）
  function tree(h = 1.6, color = 0x4ade80) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * h, 0.1 * h, 0.45 * h, 8).translate(0, 0.225 * h, 0), std(0x8b5a3c, { roughness: 0.9 }));
    const leaf = std(color, { roughness: 0.75 });
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.42 * h, 0.7 * h, 10).translate(0, 0.72 * h, 0), leaf);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.3 * h, 0.5 * h, 10).translate(0, 1.02 * h, 0), leaf);
    for (const m of [trunk, c1, c2]) { m.castShadow = true; g.add(m); }
    return g;
  }
  // 熱氣球（球皮 + 吊籃），原點在吊籃底部
  function balloon(color = 0xfb7185) {
    const g = new THREE.Group();
    const env = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 18).scale(1, 1.15, 1).translate(0, 2.05, 0), std(color, { roughness: 0.5 }));
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.805, 24, 18, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.16).scale(1, 1.15, 1).translate(0, 2.05, 0), std(0xfff3d6, { roughness: 0.5 }));
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.3, 12).translate(0, 0.15, 0), std(0xa47148, { roughness: 0.9 }));
    for (const m of [env, stripe, basket]) { m.castShadow = true; g.add(m); }
    const rope = new THREE.LineBasicMaterial({ color: 0x5b4636 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(Math.cos(a) * 0.22, 0.3, Math.sin(a) * 0.22), new V3(Math.cos(a) * 0.5, 1.25, Math.sin(a) * 0.5)]), rope));
    }
    return g;
  }
  // 漸進動畫：每幀呼叫 step(k 0..1)，結束呼叫 end
  function tween(T, dur, step, end) {
    let t = 0, alive = true;
    T.every((dt) => {
      if (!alive) return;
      t = Math.min(1, t + dt / dur);
      step(t);
      if (t >= 1) { alive = false; if (end) end(); }
    });
    return { stop() { alive = false; } };
  }
  // 可以重現的亂數（同一個 seed 每次都一樣）
  function rng(seed = 1) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  // 平滑的 2D 數值雜訊（value noise），0..1；seed 換一張圖
  function noise2(x, y, seed = 0) {
    const h = (i, j) => { let n = (i * 374761393 + j * 668265263 + seed * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
  }
  // 圓角矩形（2D 畫布）
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  // 在 2D 畫布上畫一隻小史萊姆（x, y 是底部中心）
  function slime2d(g, x, y, r, color = '#6ee7a8', o = {}) {
    const sq = o.sq ?? 1, w = r / Math.sqrt(sq), h = r * sq;
    g.save();
    g.translate(x, y);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-w * 1.05, 0);
    g.bezierCurveTo(-w * 1.1, -h * 0.9, -w * 0.55, -h * 1.55, 0, -h * 1.55);
    g.bezierCurveTo(w * 0.55, -h * 1.55, w * 1.1, -h * 0.9, w * 1.05, 0);
    g.quadraticCurveTo(0, h * 0.12, -w * 1.05, 0);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.beginPath(); g.ellipse(-w * 0.42, -h * 1.12, w * 0.22, h * 0.13, -0.5, 0, Math.PI * 2); g.fill();
    if (o.eyes !== false) {
      g.fillStyle = '#1c1917';
      const ey = -h * 0.78, look = o.look || 0;
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * w * 0.32 + look * w * 0.15, ey, r * 0.09, o.blink ? r * 0.02 : r * 0.13, 0, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
  }
  // 2D 畫布的箭頭
  function arrow2d(g, x1, y1, x2, y2, color = '#ffd166', w = 2.5) {
    const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1), hl = Math.min(12, L * 0.4);
    g.strokeStyle = g.fillStyle = color; g.lineWidth = w;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - Math.cos(a) * hl * 0.6, y2 - Math.sin(a) * hl * 0.6); g.stroke();
    g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - Math.cos(a - 0.42) * hl, y2 - Math.sin(a - 0.42) * hl); g.lineTo(x2 - Math.cos(a + 0.42) * hl, y2 - Math.sin(a + 0.42) * hl); g.closePath(); g.fill();
  }
  // 史萊姆的種類資料（遊戲的 SPECIES；沒有的話用備用的）
  const SPEC0 = { grass: ['青草史萊姆', '#6ee7a8', 1, 10, 12], honey: ['蜂蜜史萊姆', '#fbbf24', 2, 4, 22], salt: ['海鹽史萊姆', '#38bdf8', 1, 10, 14], coral: ['珊瑚史萊姆', '#fb7185', 3, 3, 38], lava: ['熔岩史萊姆', '#f97316', 2, 8, 28], obsid: ['黑曜史萊姆', '#8b5cf6', 3, 3, 50], ice: ['冰晶史萊姆', '#bae6fd', 2, 8, 30], aurora: ['極光史萊姆', '#34d399', 4, 1, 90] };
  function species(id) {
    try { if (typeof SP !== 'undefined' && SP[id]) return SP[id]; } catch (e) { /* 遊戲還沒載入 */ }
    const s = SPEC0[id] || SPEC0.grass;
    return { id, name: s[0], color: s[1], rar: s[2], w: s[3], price: s[4] };
  }

  const lib = { esc, clamp, lerp, rnd, ease, std, ring, disc, line, arrow, bulb, crate, tree, balloon, tween, rng, noise2, rrect, slime2d, arrow2d, species, V3 };
  TEACH.lib = lib;

  // ================= 簡單的軌道相機（拖曳旋轉、滾輪縮放、阻尼） =================
  class Orbit {
    constructor(cam, el) {
      this.cam = cam; this.el = el; this.target = new V3();
      this.enabled = true; this.enableRotate = true; this.enableZoom = true;
      this.minDistance = 1; this.maxDistance = 40; this.minPolarAngle = 0; this.maxPolarAngle = Math.PI * 0.49;
      this.autoRotate = false; this.autoRotateSpeed = 0.8;
      this.sph = new THREE.Spherical(); this.dTheta = 0; this.dPhi = 0; this.zoom = 1; this.drag = null;
      el.addEventListener('pointerdown', (e) => {
        if (!this.enabled || !this.enableRotate || e.button !== 0 || this.block?.()) return;
        this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
        capture(el, e);
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId || !this.enabled) return;
        const h = el.clientHeight || 600;
        this.dTheta -= ((e.clientX - d.x) / h) * Math.PI * 1.4;
        this.dPhi -= ((e.clientY - d.y) / h) * Math.PI * 1.4;
        d.x = e.clientX; d.y = e.clientY;
      });
      const end = (e) => { if (this.drag && this.drag.id === e.pointerId) this.drag = null; };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('wheel', (e) => {
        if (!this.enabled || !this.enableZoom) return;
        e.preventDefault();
        this.zoom *= e.deltaY > 0 ? 1.1 : 1 / 1.1;
      }, { passive: false });
    }
    update(dt = 1 / 60) {
      const off = _v.copy(this.cam.position).sub(this.target);
      this.sph.setFromVector3(off);
      if (this.autoRotate && !this.drag) this.dTheta -= ((Math.PI * 2) / 60) * this.autoRotateSpeed * dt;
      const k = 1 - Math.pow(0.0001, dt); // 阻尼：拖完會再滑一點點
      const dt0 = this.dTheta * k, dp0 = this.dPhi * k;
      this.sph.theta += dt0; this.sph.phi += dp0;
      this.dTheta -= dt0; this.dPhi -= dp0;
      this.sph.phi = clamp(this.sph.phi, Math.max(0.01, this.minPolarAngle), Math.min(Math.PI - 0.01, this.maxPolarAngle));
      const zk = Math.pow(this.zoom, Math.min(1, dt * 12));
      this.sph.radius = clamp(this.sph.radius * zk, this.minDistance, this.maxDistance);
      this.zoom /= zk;
      off.setFromSpherical(this.sph);
      this.cam.position.copy(this.target).add(off);
      this.cam.lookAt(this.target);
    }
    stop() { this.dTheta = this.dPhi = 0; this.zoom = 1; this.drag = null; }
  }
  TEACH.Orbit = Orbit;

  // 沙盒的環境反射（史萊姆的果凍光澤）：自己做一間有幾盞亮板的房間，每個渲染器做一次
  let envTex = null;
  function roomEnv(R) {
    if (envTex) return envTex;
    const s = new THREE.Scene();
    const box = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x3a3f66, side: THREE.BackSide }));
    s.add(box);
    const panel = (c, x, y, z, w, h, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
    panel(0xffffff, 0, 2.9, 0, 5, 5, 0, Math.PI / 2);
    panel(0xfff1d6, 4.9, 1, 0, 3, 2.5, -Math.PI / 2);
    panel(0xd6e8ff, -4.9, 1.2, 1, 2.5, 2, Math.PI / 2);
    panel(0xffd6e8, 0, 1, -4.9, 3, 1.6);
    const pm = new THREE.PMREMGenerator(R);
    envTex = pm.fromScene(s, 0.04).texture;
    pm.dispose();
    box.geometry.dispose();
    return envTex;
  }

  // ================= 史萊姆（遊戲本身的模型與著色器） =================
  function fallbackSlime(color) { // 遊戲還沒載入（或模型出錯）時的替身：一顆軟糖
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28).scale(1.06, 0.72, 1.06).translate(0, 0.62, 0), std(color, { roughness: 0.2, transparent: true, opacity: 0.92 }));
    body.castShadow = true;
    g.add(body);
    const em = new THREE.MeshBasicMaterial({ color: 0x1c1917 });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), em); e.position.set(s * 0.32, 0.8, 0.92); body.add(e); }
    g.userData = { body, U: null, F: null };
    return g;
  }
  let SLH = 1.22;
  try { if (typeof SL_H === 'number') SLH = SL_H; } catch (e) { /* 遊戲還沒載入 */ }
  function makeRig(T, id, o = {}) {
    const sp = species(id);
    let g = null;
    try { if (typeof slimeMesh === 'function') g = slimeMesh(sp); } catch (e) { console.warn('[teach] slimeMesh', e); g = null; }
    if (!g) g = fallbackSlime(sp.color);
    g.userData.shared = true; // 身體的形狀是全遊戲共用的：離開場景時不釋放
    const ud = g.userData, U = ud.U, body = ud.body;
    if (U) {
      U.uNight = { value: 0 }; // 遊戲的夜晚發光是全部史萊姆共用的；教室裡的自己一份（還沒編譯著色器之前換掉）
      U.uRip.value.z = 0.012;
    }
    if (ud.shadow) ud.shadow.visible = true;
    const sc = o.scale ?? 1;
    g.scale.setScalar(sc);
    const rig = {
      g, sp, U, body, sc,
      sq: 1, lx: 0, lz: 0, spread: 0.02, dent: 0, rip: 9, ripA: 0,
      blink: 0, happy: 0, surprise: 0, sleepy: 0, mouth: 0, blush: 0.42, lookX: 0, lookY: 0, lift: 0,
      autoBlink: true, autoLook: true, _bl: 0, _blT: rnd(1, 3),
      poke(pt, power = 1) {
        if (U) {
          const p = g.worldToLocal(_v2.copy(pt));
          p.y -= rig.lift / (g.scale.y || 1);
          U.uDent.value.set(p.x, p.y, p.z, U.uDent.value.w);
        }
        rig.dent = Math.min(0.3, rig.dent + 0.16 * power);
        rig.rip = 0; rig.ripA = 0.05 * power;
      },
      update(dt, t) {
        if (rig.autoBlink) {
          rig._blT -= dt;
          if (rig._blT < 0) { rig._bl = 0.16; rig._blT = rnd(1.8, 4.2); }
          if (rig._bl > 0) rig._bl -= dt;
        }
        const bl = Math.max(rig.blink, rig._bl > 0 ? Math.sin((1 - rig._bl / 0.16) * Math.PI) : 0);
        rig.rip += dt;
        const cam = T.camera;
        g.updateMatrixWorld();
        const cl = g.worldToLocal(_v2.copy(cam.position));
        cl.y -= rig.lift / (g.scale.y || 1);
        if (rig.autoLook) {
          const hd = Math.hypot(cl.x, cl.z) || 1;
          rig.lookX = clamp((cl.x / hd) * 1.6, -1, 1);
          rig.lookY = clamp(((cl.y - 0.65) / hd) * 1.2, -1, 1);
        }
        body.position.y = rig.lift / (g.scale.y || 1);
        if (ud.shadow) ud.shadow.scale.setScalar(((1 + rig.spread * 0.8) / Math.sqrt(Math.max(rig.sq, 0.3))) * Math.max(0.45, 1 - rig.lift * 0.4));
        if (!U) { // 替身：用整個身體的縮放表現
          const sxz = 1 / Math.sqrt(Math.max(rig.sq, 0.3));
          body.scale.set(sxz, rig.sq, sxz);
          return;
        }
        U.uT.value = t;
        U.uSq.value.set(rig.sq, rig.lx, rig.lz, rig.spread);
        U.uDent.value.w = rig.dent;
        U.uRip.value.x = rig.rip; U.uRip.value.y = rig.ripA;
        U.uFace.value.set(bl, rig.happy, rig.surprise, rig.sleepy);
        U.uFace2.value.set(rig.lookX, rig.lookY, rig.mouth, rig.blush);
        U.uCam.value.set(cl.x, cl.y, cl.z);
        if (U.uMisc) U.uMisc.value.w = rig.sleepy;
        const sxz = 1 / Math.sqrt(Math.max(rig.sq, 0.3));
        if (ud.F) { ud.F.matrix.set(sxz, rig.lx / SLH, 0, 0, 0, rig.sq, 0, 0, 0, rig.lz / SLH, sxz, 0, 0, 0, 0, 1); ud.F.matrixWorldNeedsUpdate = true; }
        if (ud.halo) ud.halo.rotation.y = t;
        if (ud.orbit) ud.orbit.rotation.y = t * 1.5;
      },
    };
    rig.update(0, 0);
    return rig;
  }

  // ================= 工具箱 =================
  class Kit {
    constructor(sh, L) {
      this.sh = sh;
      this.L = L;
      this.THREE = THREE;
      this.lib = lib;
      this.ease = ease;
      this.world = L.mode === 'world' ? sh.worldApi : null;
      this.scene = new THREE.Scene();
      this.camera = this.world ? sh.worldCam() : sh.cam;
      this.t = 0;
      this._fx = []; this._off = []; this._keeps = []; this._labels = []; this._stats = []; this._drags = []; this._clicks = []; this._rigs = [];
      this._grab = null;
      this._camTw = null;
      this.done = this.done.bind(this);
      this._bindPointer();
    }

    // ---------------- 場景 ----------------
    studio(o = {}) {
      const s = this.scene;
      for (const c of [...s.children]) if (c.userData.studio) s.remove(c);
      const bg = o.bg ?? 0x1b2142;
      s.background = o.bg === null ? null : new THREE.Color(bg);
      s.fog = o.fog ? new THREE.Fog(bg, o.fog[0], o.fog[1]) : null;
      if (o.env !== false && o.light !== 'dark') { s.environment = roomEnv(this.sh.R); } else s.environment = null;
      const tag = (x) => { x.userData.studio = true; s.add(x); return x; };
      if (o.light !== 'none') {
        const dark = o.light === 'dark';
        this.hemi = tag(new THREE.HemisphereLight(0xdfe8ff, 0x2a2440, dark ? 0.08 : 1.0));
        const k = (this.sun = tag(new THREE.DirectionalLight(0xfff2e0, dark ? 0 : 2.0)));
        k.position.set(4, 8, 5);
        k.castShadow = true;
        k.shadow.mapSize.set(1024, 1024);
        const sc = k.shadow.camera;
        const r = o.shadowR ?? 9;
        sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 0.5; sc.far = 40;
        k.shadow.bias = -0.0005;
        k.shadow.normalBias = 0.02;
      }
      if (o.floor !== false) {
        const fs = o.floorSize ?? 14;
        const fl = (this.floor = tag(new THREE.Mesh(new THREE.CircleGeometry(fs, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: o.floorColor ?? 0x2b335c, roughness: 0.95 }))));
        fl.receiveShadow = true;
        fl.userData.ground = true;
        if (o.grid !== false) {
          const g = tag(new THREE.GridHelper(fs * 2, fs * 2, 0x4b5590, 0x363f72));
          g.position.y = 0.002;
          g.material.transparent = true;
          g.material.opacity = 0.5;
        }
      }
      this.view(o.cam || [4.5, 3.2, 6], o.target || [0, 1, 0], { fly: false, ...(o.orbit || {}) });
      return this;
    }

    view(pos, target = [0, 0, 0], o = {}) {
      const sh = this.sh, oc = sh.orbit, cam = sh.cam;
      if (this.world) return;
      oc.minDistance = o.min ?? 1;
      oc.maxDistance = o.max ?? 40;
      oc.autoRotate = !!o.auto;
      oc.autoRotateSpeed = o.autoSpeed ?? 0.8;
      oc.enableRotate = o.rotate ?? true;
      oc.enableZoom = o.zoom ?? true;
      oc.minPolarAngle = o.minPolar ?? 0;
      oc.maxPolarAngle = o.maxPolar ?? Math.PI * 0.49;
      const P = new V3(...pos), Tg = new V3(...target);
      // 窄畫面（直的、方的）：鏡頭往後退，左右才裝得下
      const asp = cam.aspect || 1.6;
      if (asp < 1.45 && o.fit !== false) P.sub(Tg).multiplyScalar(Math.min(1.8, (1.45 / asp) ** 0.85)).add(Tg);
      if (o.fov) { cam.fov = o.fov; cam.updateProjectionMatrix(); }
      oc.stop();
      if (o.fly === false) { cam.position.copy(P); oc.target.copy(Tg); cam.lookAt(Tg); this._camTw = null; return; }
      this._camTw = { p0: cam.position.clone(), t0: oc.target.clone(), p1: P, t1: Tg, t: 0, dur: o.dur ?? 0.9 };
    }

    add(...objs) { for (const o of objs) this.scene.add(o); return objs[0]; }
    every(fn) { this._fx.push(fn); return fn; }
    onDispose(fn) { this._off.push(fn); }
    keep(obj, key) { if (obj) this._keeps.push([obj, key, obj[key]]); return obj ? obj[key] : undefined; }
    slime(id = 'grass', o = {}) {
      const rig = makeRig(this, id, o);
      this._rigs.push(rig);
      this.scene.add(rig.g);
      return rig;
    }
    audio() { return this.sh.audio(); }

    // ---------------- 互動：拖曳、點擊 ----------------
    drag(obj, o = {}) { this._drags.push({ obj, ...o }); return obj; }
    click(objs, fn) { this._clicks.push({ objs: objs ? [].concat(objs) : null, fn }); }
    ray(e) {
      const r = this.sh.ui.cv.getBoundingClientRect();
      _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      _ray.setFromCamera(_ndc, this.camera);
      return _ray;
    }
    ground(e, y = 0) {
      const ray = this.ray(e).ray;
      if (Math.abs(ray.direction.y) < 1e-6) return null;
      const t = (y - ray.origin.y) / ray.direction.y;
      return t > 0 ? ray.origin.clone().addScaledVector(ray.direction, t) : null;
    }
    _hit(e, list) {
      const objs = list.map((d) => d.obj).filter((o) => o.visible !== false);
      if (!objs.length) return null;
      const h = this.ray(e).intersectObjects(objs, true)[0];
      if (!h) return null;
      let o = h.object;
      while (o && !objs.includes(o)) o = o.parent;
      return { ...h, entry: list.find((d) => d.obj === o) };
    }
    _bindPointer() {
      const cv = this.sh.ui.cv, sh = this.sh;
      let down = null;
      const plane = new THREE.Plane(), off = new V3(), p = new V3();
      const onDown = (e) => {
        if (e.button !== 0) return;
        down = { x: e.clientX, y: e.clientY };
        const h = this._drags.length ? this._hit(e, this._drags) : null;
        if (!h) return;
        const d = h.entry, obj = d.obj;
        obj.getWorldPosition(p);
        const n = d.plane === 'xy' ? _v.set(0, 0, 1) : d.plane === 'yz' ? _v.set(1, 0, 0) : d.plane === 'view' ? this.camera.getWorldDirection(_v).negate() : _v.set(0, 1, 0);
        plane.setFromNormalAndCoplanarPoint(n.clone(), h.point);
        off.copy(p).sub(h.point);
        this._grab = { d, obj };
        capture(cv, e);
        cv.style.cursor = 'grabbing';
        if (d.onStart) d.onStart(obj);
        e.stopImmediatePropagation();
      };
      const onMove = (e) => {
        const g = this._grab;
        if (g) {
          if (this.ray(e).ray.intersectPlane(plane, p)) {
            p.add(off);
            if (g.obj.parent && g.obj.parent !== this.scene) g.obj.parent.worldToLocal(p);
            if (g.d.clamp) g.d.clamp(p);
            g.obj.position.copy(p);
            if (g.d.onMove) g.d.onMove(g.obj.position, g.obj);
          }
          return;
        }
        if (e.buttons) return;
        const canDrag = this._drags.length && this._hit(e, this._drags);
        const canClick = !canDrag && this._clicks.some((c) => c.objs) && this._hit(e, this._clicks.flatMap((c) => (c.objs || []).map((obj) => ({ obj }))));
        cv.style.cursor = canDrag ? 'grab' : canClick || this._clicks.some((c) => !c.objs) ? 'pointer' : '';
      };
      const onUp = (e) => {
        const g = this._grab;
        if (g) {
          this._grab = null;
          cv.style.cursor = 'grab';
          if (g.d.onEnd) g.d.onEnd(g.obj.position, g.obj);
          down = null;
          return;
        }
        if (!down) return;
        const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        down = null;
        if (moved > 6) return;
        for (const c of this._clicks) {
          if (!c.objs) { c.fn({ point: this.ground(e), ray: this.ray(e).ray.clone(), event: e }); continue; }
          const h = this.ray(e).intersectObjects(c.objs.filter((o) => o.visible !== false), true)[0];
          if (h) { let o = h.object; while (o && !c.objs.includes(o)) o = o.parent; c.fn({ ...h, target: o, event: e }); }
        }
      };
      cv.addEventListener('pointerdown', onDown, true);
      cv.addEventListener('pointermove', onMove);
      cv.addEventListener('pointerup', onUp);
      this._off.push(() => {
        cv.removeEventListener('pointerdown', onDown, true);
        cv.removeEventListener('pointermove', onMove);
        cv.removeEventListener('pointerup', onUp);
        cv.style.cursor = '';
      });
    }

    // ---------------- 標籤 ----------------
    label(target, html, o = {}) {
      const el = document.createElement('div');
      el.className = 'tl ' + (o.cls || '');
      el.innerHTML = html;
      this.sh.ui.lbl.appendChild(el);
      const L = { el, target, dy: o.dy || 0, dx: o.dx || 0, hide: false, _h: html, set: (h) => { if (h !== L._h) { L._h = h; el.innerHTML = h; } return L; }, show: (v) => { L.hide = !v; return L; } };
      this._labels.push(L);
      return L;
    }

    // ---------------- 控制列 ----------------
    _ctl(cls, html) {
      const el = document.createElement('div');
      el.className = 'ctl ' + cls;
      el.innerHTML = html;
      this.sh.ui.dock.appendChild(el);
      return el;
    }
    slider({ label, min = 0, max = 1, step = 0.01, value = min, fmt, on, unit = '' }) {
      const f = fmt || ((v) => (+v).toFixed(decimals(step)) + unit);
      const el = this._ctl('sl', `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"><b>${f(value)}</b>`);
      const inp = el.querySelector('input'), out = el.querySelector('b');
      const paint = () => { const k = (inp.value - min) / (max - min || 1); inp.style.setProperty('--k', (k * 100).toFixed(1) + '%'); };
      inp.addEventListener('input', () => { const v = +inp.value; out.textContent = f(v); paint(); if (on) on(v); });
      paint();
      if (on) on(+inp.value);
      return { el, get value() { return +inp.value; }, set: (v) => { inp.value = v; out.textContent = f(+inp.value); paint(); if (on) on(+inp.value); } };
    }
    toggle({ label, value = false, on }) {
      const el = this._ctl('tg', `<button type="button"><i></i>${label}</button>`);
      const b = el.querySelector('button');
      let v = !!value;
      const paint = () => b.classList.toggle('on', v);
      b.onclick = () => { v = !v; paint(); if (on) on(v); };
      paint();
      if (on) on(v);
      return { el, get value() { return v; }, set: (x) => { v = !!x; paint(); if (on) on(v); } };
    }
    choice({ label, options, value, on }) {
      const opts = options.map((o) => (typeof o === 'object' ? o : { v: o, t: String(o) }));
      const el = this._ctl('ch', `${label ? `<span>${label}</span>` : ''}${opts.map((o, i) => `<button type="button" data-i="${i}">${o.t}</button>`).join('')}`);
      let cur = value ?? opts[0].v;
      const paint = () => { for (const b of el.querySelectorAll('button')) b.classList.toggle('on', opts[+b.dataset.i].v === cur); };
      el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur = opts[+b.dataset.i].v; paint(); if (on) on(cur); });
      paint();
      if (on) on(cur);
      return { el, get value() { return cur; }, set: (v) => { cur = v; paint(); if (on) on(cur); } };
    }
    button(label, fn, cls = '') {
      const el = this._ctl('bt ' + cls, `<button type="button">${label}</button>`);
      const b = el.querySelector('button');
      b.onclick = () => { if (fn) fn(b); };
      return { el, btn: b, set: (h) => { b.innerHTML = h; } };
    }
    stat(label, fn, cls = '') {
      const el = this._ctl('st ' + cls, `<span>${label}</span><b></b>`);
      const b = el.querySelector('b');
      const s = { el, fn, b, last: null };
      this._stats.push(s);
      return s;
    }
    quiz({ q, options, answer, on, why }) {
      const el = this._ctl('qz', `<span>${q}</span>${options.map((o, i) => `<button type="button" data-i="${i}">${o}</button>`).join('')}`);
      let solved = false;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || solved) return;
        const i = +b.dataset.i, ok = typeof answer === 'function' ? answer(i) : i === answer;
        if (ok) { solved = true; b.classList.add('yes'); el.classList.add('solved'); if (why) this.toast(why, 3200); if (on) on(true, i); this.done(); }
        else { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); if (on) on(false, i); }
      });
      return el;
    }
    row() { return this._ctl('br', ''); }

    // ---------------- 程式碼面板：{名字} 是可以改的值 ----------------
    // params[名字] = { value, min, max, step }（數字：左右拖、滾輪）| { value, type: 'color', options:[…] }（點一下換色）
    //              | { value, options: […], fmt }（點一下換下一個）| { value, type: 'bool' }
    // on(vals, key)：一開始呼叫一次（key = null），之後每次改值呼叫
    // o：{ title（面板上方的小字）, hint, wide, shift: false（不把 3D 畫面往右挪） }
    // 回傳 { vals, get(k), set(k, v), src(新的程式碼), mark(行號 | null), el }
    code(src, params = {}, on, o = {}) {
      const box = this.sh.ui.code;
      box.innerHTML = '';
      box.classList.add('on');
      box.classList.toggle('wide', !!o.wide);
      if (!this.world && o.shift !== false) this.sh.setShift(true);
      const vals = {};
      for (const k in params) vals[k] = params[k].value;
      const PH = /\{(\w+)\}/g;
      const tok = /(\/\/[^\n]*)|('[^'\n\u0001]*'|"[^"\n\u0001]*")|\u0001(\w+)\u0002|\b(const|let|new|function|return|for|if|else|true|false|of|while|import|from|class|null)\b|(\b\d+\.?\d*\b)|\b([A-Z][A-Za-z0-9]*)\b|(\w+)(?=\()/g;
      const fmtV = (k) => {
        const p = params[k], v = vals[k];
        if (p.type === 'color') { const hex = typeof v === 'number' ? v : parseInt(String(v).replace('#', ''), 16); return `<i class="sw" style="background:#${hex.toString(16).padStart(6, '0')}"></i>0x${hex.toString(16).padStart(6, '0')}`; }
        if (p.type === 'bool') return String(!!v);
        if (p.options) return esc(p.fmt ? p.fmt(v) : v);
        return (+v).toFixed(p.dec ?? decimals(p.step ?? 1));
      };
      if (o.title) { const h = document.createElement('div'); h.className = 'cf'; h.innerHTML = o.title; box.appendChild(h); }
      const pre = document.createElement('pre');
      box.appendChild(pre);
      const hint = document.createElement('div');
      hint.className = 'ch-hint';
      hint.innerHTML = o.hint ?? '<b>黃色</b>的值可以改：數字左右拖、其他點一下';
      box.appendChild(hint);
      let markLine = null;
      const render = () => {
        const marked = src.replace(PH, (m, k) => (k in params ? `\u0001${k}\u0002` : m));
        let out = '', last = 0;
        marked.replace(tok, (m, com, str, ph, kw, num, typ, fn, idx) => {
          out += esc(marked.slice(last, idx));
          last = idx + m.length;
          if (com) out += `<i class="c">${esc(com).replace(/\u0001(\w+)\u0002/g, (q, k) => `<span class="v" data-k="${k}">${fmtV(k)}</span>`)}</i>`;
          else if (str) out += `<i class="s">${esc(str)}</i>`;
          else if (ph) { const p = params[ph]; out += `<span class="v ${p.type === 'color' ? 'col' : p.options || p.type === 'bool' ? 'opt' : 'num'}" data-k="${ph}">${fmtV(ph)}</span>`; }
          else if (kw) out += `<i class="k">${kw}</i>`;
          else if (num) out += `<i class="n">${num}</i>`;
          else if (typ) out += `<i class="t">${typ}</i>`;
          else if (fn) out += `<i class="f">${fn}</i>`;
          return m;
        });
        out += esc(marked.slice(last));
        pre.innerHTML = out.split('\n').map((l, i) => `<span class="ln${i === markLine ? ' hl' : ''}">${l || ' '}</span>`).join('');
      };
      const set = (k, v, fire = true) => {
        const p = params[k];
        if (!p) return;
        if (p.min != null) v = clamp(v, p.min, p.max ?? Infinity);
        if (p.step && !p.options && p.type !== 'color' && p.type !== 'bool') v = +(Math.round(v / p.step) * p.step).toFixed(8);
        if (vals[k] === v) return;
        vals[k] = v;
        const els = pre.querySelectorAll(`.v[data-k="${k}"]`);
        els.forEach((el, i) => { el.innerHTML = fmtV(k); if (i === 0) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } });
        if (fire && on) on(vals, k);
      };
      let drag = null;
      pre.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.v');
        if (!el) return;
        e.preventDefault();
        const k = el.dataset.k, p = params[k];
        if (p.type === 'color' || p.options || p.type === 'bool') {
          if (p.type === 'bool') set(k, !vals[k]);
          else { const list = p.options || [0xfb7185, 0xffd166, 0x6ee7a8, 0x38bdf8, 0xa78bfa, 0xf8fafc]; const i = list.indexOf(vals[k]); set(k, list[(i + 1) % list.length]); }
          return;
        }
        const range = (p.max ?? (+vals[k] + 10)) - (p.min ?? (+vals[k] - 10));
        drag = { k, x: e.clientX, v0: +vals[k], per: (p.step ?? 1) / Math.max(0.5, Math.min(8, 220 / (range / (p.step ?? 1)))) };
        capture(pre, e);
        el.classList.add('drag');
        document.body.style.cursor = 'ew-resize';
      });
      pre.addEventListener('pointermove', (e) => { if (drag) set(drag.k, drag.v0 + (e.clientX - drag.x) * drag.per); });
      const end = () => { if (!drag) return; const el = pre.querySelector(`.v[data-k="${drag.k}"]`); if (el) el.classList.remove('drag'); drag = null; document.body.style.cursor = ''; };
      pre.addEventListener('pointerup', end);
      pre.addEventListener('pointercancel', end);
      pre.addEventListener('wheel', (e) => {
        const el = e.target.closest('.v.num');
        if (!el) return;
        e.preventDefault();
        const p = params[el.dataset.k];
        set(el.dataset.k, +vals[el.dataset.k] + (e.deltaY < 0 ? 1 : -1) * (p.step ?? 1));
      }, { passive: false });
      render();
      if (on) on(vals, null);
      return {
        vals, el: box,
        get: (k) => vals[k],
        set: (k, v) => set(k, v),
        src: (s2) => { src = s2; render(); pre.scrollTop = pre.scrollHeight; },
        mark: (i) => { if (i !== markLine) { markLine = i; render(); } },
      };
    }

    // ---------------- 2D 畫布 ----------------
    panel({ w = 420, h = 260, place = 'center', cls = '' } = {}) {
      const el = document.createElement('div');
      el.className = `pn pn-${place} ${cls}`;
      const cv = document.createElement('canvas');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = w + 'px';
      cv.style.aspectRatio = `${w} / ${h}`;
      el.appendChild(cv);
      this.sh.ui.pnl.appendChild(el);
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const P = {
        el, cv, g, w, h,
        clear(bg) { g.clearRect(0, 0, w, h); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } },
        // on((type, x, y, e) => …)：type = 'down' | 'move' | 'drag' | 'up'；x / y 是畫布座標（px）
        on(fn) {
          let held = false;
          const xy = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h]; };
          cv.addEventListener('pointerdown', (e) => { held = true; capture(cv, e); fn('down', ...xy(e), e); });
          cv.addEventListener('pointermove', (e) => fn(held ? 'drag' : 'move', ...xy(e), e));
          cv.addEventListener('pointerup', (e) => { held = false; fn('up', ...xy(e), e); });
          cv.addEventListener('pointercancel', (e) => { held = false; fn('up', ...xy(e), e); });
          return P;
        },
      };
      return P;
    }

    // ---------------- HTML 面板（要打字、要按鈕清單的時候）----------------
    // T.html({ w, place, cls }, html) → el（.pn.html）；裡面的 input / textarea / button 可以直接用（打字不會觸發教室的按鍵）
    html({ w = 380, place = 'right', cls = '' } = {}, html = '') {
      const el = document.createElement('div');
      el.className = `pn pn-${place} html ${cls}`;
      el.style.width = w + 'px';
      el.innerHTML = html;
      this.sh.ui.pnl.appendChild(el);
      return el;
    }

    // 鍵盤：教室開著時只有 ←/→/Esc/F2/Home 有固定用途，其他鍵交給場景。fn(e) 回傳 true 表示吃掉；
    // 場景要知道放開：T.keyUp(fn)
    key(fn) { (this._keyFns || (this._keyFns = [])).push(fn); }
    keyUp(fn) { (this._keyUpFns || (this._keyUpFns = [])).push(fn); }
    _key(e) { for (const f of this._keyFns || []) if (f(e)) { e.preventDefault(); return true; } return false; }
    _keyUp(e) { for (const f of this._keyUpFns || []) f(e); }

    // ---------------- 回饋 ----------------
    done() { return this.sh.complete(this.L.id); }
    isDone() { return this.sh.isDone(this.L.id); }
    toast(html, ms) { this.sh.toast(html, ms); }

    // ---------------- 內部：每幀、標籤、收拾 ----------------
    _tick(dt) {
      this.t += dt;
      const tw = this._camTw;
      if (tw) {
        tw.t = Math.min(1, tw.t + dt / tw.dur);
        const e = ease.inOut(tw.t), sh = this.sh;
        sh.cam.position.lerpVectors(tw.p0, tw.p1, e);
        sh.orbit.target.lerpVectors(tw.t0, tw.t1, e);
        if (tw.t >= 1) this._camTw = null;
      }
      for (const f of this._fx) f(dt, this.t);
      for (const r of this._rigs) r.update(dt, this.t);
      if ((this._st = (this._st || 0) - dt) <= 0 && this._stats.length) {
        this._st = 0.12;
        for (const s of this._stats) {
          let v;
          try { v = s.fn(); } catch (e) { v = '—'; }
          if (v !== s.last) { s.last = v; s.b.innerHTML = v; }
        }
      }
    }
    _afterRender(cam) {
      if (!this._labels.length) return;
      const w = window.innerWidth, h = window.innerHeight;
      cam.updateMatrixWorld();
      for (const L of this._labels) {
        let p = L.target;
        if (typeof p === 'function') p = p();
        if (p && p.isObject3D) p = p.getWorldPosition(_v);
        if (!p || L.hide) { L.el.style.display = 'none'; continue; }
        _v.copy(p);
        _v.y += L.dy;
        _v.project(cam);
        if (_v.z > 1 || _v.z < -1) { L.el.style.display = 'none'; continue; }
        L.el.style.display = '';
        L.el.style.transform = `translate(${((_v.x + 1) / 2) * w + L.dx}px, ${((1 - _v.y) / 2) * h}px) translate(-50%, -100%)`;
      }
    }
    _dispose() {
      for (const f of this._off.splice(0).reverse()) { try { f(); } catch (e) { console.warn('[teach] off', e); } }
      for (const [o, k, v] of this._keeps.splice(0).reverse()) o[k] = v;
      const seen = new Set();
      const walk = (o) => {
        if (o.userData && o.userData.shared) return;
        if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); if (o.geometry.dispose) o.geometry.dispose(); }
        for (const m of [].concat(o.material || [])) if (m && !seen.has(m)) { seen.add(m); if (m.map && m.map.userData && m.map.userData.own && m.map.dispose) m.map.dispose(); if (m.dispose) m.dispose(); }
        for (const c of o.children) walk(c);
      };
      for (const c of this.scene.children) walk(c);
      this.scene.clear();
      this.sh.orbit.autoRotate = false;
    }
  }
  TEACH.Kit = Kit;
})();

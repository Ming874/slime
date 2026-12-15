/* 管理員的效能面板（/fps）：渲染方式（顯示卡或 CPU 軟體繪圖）、每格時間（主執行緒 JS、render、顯示卡）、瓶頸判斷、
   畫面負載（draw call、三角形、著色器、貼圖）、畫質狀態（解析度倍率、省電畫質、陰影、自動降畫質）、記憶體、長卡頓。
   「複製」把整份數據（JSON）放進剪貼簿，貼給開發者分析。
   量測方式：
   - 主執行緒 JS：包住 requestAnimationFrame，量每一格所有 rAF 回呼（遊戲主迴圈 loop 就是其中一個）花的時間。面板關著時只多一個函式呼叫
   - render：包住 W.r.render（含陰影貼圖那一趟）
   - 顯示卡時間：EXT_disjoint_timer_query_webgl2（多數瀏覽器基於安全關掉，拿不到就顯示「瀏覽器不提供」）
   - 長卡頓：PerformanceObserver 的 long-animation-frame（Chrome 123+），沒有就用每格間隔 > 100 ms 估
   在 game.js 之前載入；用到的 W、GFX、DRS、QL、LOW、S 都是開面板之後才讀（那時 game.js 早就跑完了） */
(() => {
  const PH = window.PERF_HUD = { on: false, el: null, frames: [], js: [], rd: [], gpu: [], long: [], cur: 0, gq: null, gpuOk: null, lastT: 0, tick: 0 };
  const now = () => performance.now();

  // 每一格的 rAF 回呼總時間
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => { if (!PH.on) return cb(t); const a = now(); try { return cb(t); } finally { PH.cur += now() - a; } });
  // 每格開頭（第一個被叫到的回呼）結算上一格
  const frame = t => {
    raf(frame); if (!PH.on) { PH.lastT = 0; return; }
    if (PH.lastT) { PH.frames.push(t - PH.lastT); PH.js.push(PH.cur); if (PH.frames.length > 240) { PH.frames.shift(); PH.js.shift(); } if (t - PH.lastT > 100 && !PH.loaf) PH.long.push([now(), t - PH.lastT]); }
    PH.lastT = t; PH.cur = 0;
    if (++PH.tick % 15 === 0) draw();
  };
  raf(frame);
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (PH.on && e.duration > 100) PH.long.push([e.startTime + e.duration, e.duration]); }).observe({ type: 'long-animation-frame' }); PH.loaf = true; } catch (e) { PH.loaf = false; }

  // render 計時與顯示卡計時：第一次開面板時包住 W.r.render
  function hookRender() {
    if (PH.hooked || typeof W === 'undefined' || !W.r) return; PH.hooked = true;
    const r = W.r, gl = r.getContext(), ext = gl.getExtension && gl.getExtension('EXT_disjoint_timer_query_webgl2'), o = r.render.bind(r);
    PH.gpuOk = !!ext && typeof gl.createQuery === 'function';
    const pend = [];
    r.render = (s, c) => {
      if (!PH.on || s !== W.scene) return o(s, c);
      let q = null; if (PH.gpuOk && !PH.gq) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); PH.gq = q; }
      const a = now(); try { return o(s, c); } finally {
        PH.rd.push(now() - a); if (PH.rd.length > 240) PH.rd.shift();
        if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); pend.push(q); PH.gq = null; }
        for (let i = pend.length - 1; i >= 0; i--) { const p = pend[i]; if (!gl.getQueryParameter(p, gl.QUERY_RESULT_AVAILABLE)) continue;
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { PH.gpu.push(gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6); if (PH.gpu.length > 120) PH.gpu.shift(); }
          gl.deleteQuery(p); pend.splice(i, 1); }
      }
    };
  }

  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1), k = v => v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'k' : String(v);

  // 渲染方式：顯示卡名稱、後端、是否軟體繪圖（CPU）
  function backend() {
    const gpu = (typeof GFX !== 'undefined' && GFX.gpu) || '', g = gpu.toLowerCase();
    const soft = (typeof GFX !== 'undefined' && GFX.weak === 'soft') || /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/.test(g);
    const api = /direct3d11|d3d11/.test(g) ? 'Direct3D 11' : /direct3d9|d3d9/.test(g) ? 'Direct3D 9' : /metal/.test(g) ? 'Metal' : /vulkan/.test(g) ? 'Vulkan' : /opengl/.test(g) ? 'OpenGL' : '';
    const name = (gpu.match(/ANGLE \([^,]*, (.+?)(?: \(0x[0-9a-f]+\))?(?: Direct3D\S*| OpenGL\S*| Metal\S*| Vulkan\S*)?(?: vs_\S+ ps_\S+)?(?:, [^)]*)?\)$/i) || [])[1] || gpu || '（瀏覽器沒有提供）'; // ANGLE (廠商, 顯示卡 (0x代碼) 後端, …) → 顯示卡
    const gl = typeof W !== 'undefined' && W.r && W.r.getContext();
    return { mode: soft ? 'CPU（軟體繪圖）' : 'GPU（顯示卡）', soft, name: name.trim(), api, webgl: gl ? (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 'WebGL 2' : 'WebGL 1') : '', raw: gpu };
  }

  function stats() {
    const r = typeof W !== 'undefined' && W.r, inf = r ? r.info : null, fr = PH.frames, dt = avg(fr), js = avg(PH.js), rd = avg(PH.rd), gp = PH.gpu.length ? avg(PH.gpu) : null;
    const t = now(); PH.long = PH.long.filter(l => t - l[0] < 10000);
    const b = backend(), cv = r && r.domElement, pr = r ? r.getPixelRatio() : 0;
    // 瓶頸判斷：看一格的時間花在哪裡
    let neck = '順暢';
    if (dt > 0 && 1000 / dt < 50) {
      if (b.soft) neck = 'CPU 軟體繪圖：瀏覽器沒有用顯示卡（請開啟硬體加速）';
      else if (gp != null && gp > dt * .7) neck = '顯示卡（GPU）：降低解析度、關陰影會有幫助';
      else if (js > dt * .7) neck = 'CPU（JavaScript）：' + (rd > js * .55 ? 'render 準備畫面（物件、draw call 太多）' : '遊戲邏輯') + '；降解析度幫助不大';
      else neck = '顯示卡或瀏覽器排程（JS 只用了 ' + Math.round(js / dt * 100) + '%）：降低解析度、關陰影試試';
    }
    let objs = 0, vis = 0; if (typeof W !== 'undefined' && W.scene && PH.tick % 60 === 0) { W.scene.traverse(o => { objs++; }); W.scene.traverseVisible(o => { vis++; }); PH.objs = [objs, vis]; }
    const mem = performance.memory;
    return {
      render: { ...b },
      frame: { fps: dt ? +(1000 / dt).toFixed(1) : 0, ms: +f1(dt), p95: +f1(pct(fr, .95)), max: +f1(fr.length ? Math.max(...fr) : 0), js: +f1(js), render: +f1(rd), gpu: gp == null ? null : +f1(gp), neck },
      load: inf ? { draws: inf.render.calls, tris: inf.render.triangles, points: inf.render.points, lines: inf.render.lines, programs: inf.programs ? inf.programs.length : 0, geometries: inf.memory.geometries, textures: inf.memory.textures, objects: (PH.objs || [0, 0])[0], visible: (PH.objs || [0, 0])[1] } : null,
      quality: {
        size: cv ? cv.width + '×' + cv.height : '', pixelRatio: +pr.toFixed(2), dpr: devicePixelRatio, drs: typeof DRS !== 'undefined' ? +DRS.k.toFixed(2) : null,
        low: typeof LOW !== 'undefined' ? LOW : null, lowWhy: typeof GFX !== 'undefined' ? GFX.why || '' : '', pick: typeof GFX !== 'undefined' ? GFX.pick : '',
        shadows: r ? (r.shadowMap.enabled && W.sun && W.sun.castShadow ? (W.sun.shadow.mapSize.x + 'px') : '關') : '', autoLevel: typeof QL !== 'undefined' ? QL.lvl : null, antialias: r ? !!r.getContextAttributes().antialias : null,
      },
      device: { cores: navigator.hardwareConcurrency || 0, memGB: navigator.deviceMemory || null, heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null, heapLimitMB: mem ? Math.round(mem.jsHeapSizeLimit / 1048576) : null, ua: navigator.userAgent },
      mirror: typeof cabMirrorInfo === 'function' ? cabMirrorInfo() : null, // 計程車後照鏡（taxi-cab.js）：模式、每次多花幾 ms、小圖大小
      long10s: { n: PH.long.length, max: PH.long.length ? Math.round(Math.max(...PH.long.map(l => l[1]))) : 0 },
      where: typeof P !== 'undefined' && P ? { x: Math.round(P.x), y: Math.round(P.y), z: Math.round(P.z), zone: typeof W !== 'undefined' ? W.zoneNow : '' } : null,
    };
  }

  const row = (a, b, warn) => `<div class="ap-r${warn ? ' warn' : ''}"><span>${a}</span><b>${b}</b></div>`;
  function draw() {
    if (!PH.on || !PH.el) return; hookRender(); const s = stats(); PH.last = s; const F = s.frame, L = s.load, Q = s.quality, R = s.render;
    PH.el.querySelector('.ap-body').innerHTML =
      `<div class="ap-h">渲染</div>` + row('方式', R.mode, R.soft) + row('顯示卡', R.name) + row('後端', [R.webgl, R.api].filter(Boolean).join(' · ') || '—') +
      `<div class="ap-h">每格</div>` + row('FPS', F.fps + `（${F.ms} ms，95%：${F.p95}，最慢 ${F.max}）`, F.fps < 30) +
      row('主執行緒 JS', F.js + ' ms') + row('其中 render', F.render + ' ms') + row('顯示卡時間', F.gpu == null ? (PH.gpuOk === false ? '瀏覽器不提供' : '量測中…') : F.gpu + ' ms') +
      row('瓶頸', F.neck, F.neck !== '順暢') +
      (L ? `<div class="ap-h">畫面負載</div>` + row('draw call', L.draws, L.draws > 400) + row('三角形', k(L.tris)) + row('著色器', L.programs, L.programs > 200) + row('幾何／貼圖', L.geometries + ' / ' + L.textures) + row('物件（看得到）', L.objects + '（' + L.visible + '）') : '') +
      `<div class="ap-h">畫質</div>` + row('畫布', Q.size + `（倍率 ${Q.pixelRatio}，動態 ${Q.drs}）`, Q.drs != null && Q.drs < .8) +
      row('省電畫質', Q.low ? '開' + (Q.lowWhy ? `（${Q.lowWhy}）` : '') : '關') + row('陰影', Q.shadows) + row('自動降畫質', Q.autoLevel ? '第 ' + Q.autoLevel + ' 級' : '沒有') + row('抗鋸齒', Q.antialias ? '開' : '關') +
      `<div class="ap-h">其他</div>` + row('CPU 核心／記憶體', s.device.cores + ' 核' + (s.device.memGB ? ' / ' + s.device.memGB + ' GB' : '')) + (s.device.heapMB != null ? row('JS 記憶體', s.device.heapMB + ' MB') : '') +
      (s.mirror && s.mirror.mode !== '—' ? row('後照鏡', { real: '真的反射', lite: '省電反射', fake: '替代畫法' }[s.mirror.mode] + (s.mirror.mode !== 'fake' ? `（${s.mirror.ms} ms，${s.mirror.rt}）` : '')) : '') +
      row('10 秒內長卡頓', s.long10s.n ? s.long10s.n + ' 次（最久 ' + s.long10s.max + ' ms）' : '沒有', s.long10s.n > 0);
  }

  // 面板（管理員指令 /fps 開關）
  window.perfHud = on => {
    PH.on = !!on;
    if (on && !PH.el) {
      const el = PH.el = document.createElement('div'); el.id = 'admPerf';
      el.innerHTML = '<div class="ap-top"><b>效能監測</b><button type="button" class="ap-copy">複製</button></div><div class="ap-body">量測中…</div>';
      el.querySelector('.ap-copy').addEventListener('click', e => { e.stopPropagation(); const t = JSON.stringify(PH.last || stats(), null, 1); const done = () => { e.target.textContent = '已複製'; setTimeout(() => { e.target.textContent = '複製'; }, 1200); };
        if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, () => { prompt('複製這段效能數據：', t); }); else prompt('複製這段效能數據：', t); });
      document.body.appendChild(el);
    }
    if (PH.el) PH.el.hidden = !on;
    PH.frames.length = PH.js.length = PH.rd.length = PH.gpu.length = PH.long.length = 0; PH.lastT = 0;
  };
})();

'use strict';
/* ============================================================
   F2 教學模式：教室（teach.js 第一次按 F2 時載入）
   - 自己一個 WebGL 畫布（疊在遊戲畫布上）：沙盒場景畫在這裡；真實遊戲場景（mode: 'world'）把它清成透明，
     底下是停住的遊戲世界（game.js 的 teachHold），這張畫布只疊輔助線與標籤
   - 自己的 requestAnimationFrame：遊戲主迴圈在教學模式時整個停住，不會跑出史萊姆、不會扣時間
   - 遊戲畫面上的其他介面（HUD、筆記本、工作站…）用 html.teach-on 藏起來，關掉時原樣回來
   - 進度（完成小任務的場景、上次看到哪）存在這台電腦的 localStorage
   ============================================================ */
(() => {
  const TEACH = window.TEACH;
  const STORE = 'slime.teach.v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } };
  const save = (o) => { try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* 無痕模式 */ } };
  const pad = (n) => String(n).padStart(2, '0');
  const esc = TEACH.lib.esc;
  function capture(el, e) { try { el.setPointerCapture(e.pointerId); } catch (err) { /* 沒關係 */ } }

  TEACH.createShell = function createShell() {
    const CHAPTERS = TEACH.chapters.filter(Boolean);
    const LESSONS = CHAPTERS.flatMap((c, ch) => c.list.map((l) => ({ ...l, ch })));
    TEACH.lessons = LESSONS;

    const root = document.createElement('div');
    root.id = 'teach';
    root.innerHTML = `
      <canvas class="tv"></canvas>
      <div class="lbl"></div>
      <div class="pnl"></div>
      <header class="top">
        <span class="brand"><kbd>F2</kbd><span>史萊姆製作課</span></span>
        <span class="chap"></span>
        <div class="bar"></div>
        <button class="b-toc" type="button" title="全部場景（Home）">目錄</button>
        <button class="b-x" type="button" title="回到遊戲（F2 / Esc）">✕</button>
      </header>
      <section class="head"><b class="no"></b><div><h2></h2><p></p></div></section>
      <aside class="side">
        <div class="task"><em>小任務</em><span></span><i class="ck"></i></div>
        <div class="fact"><em>冷知識</em><span></span></div>
      </aside>
      <div class="code"></div>
      <div class="dock"></div>
      <button class="nav prev" type="button" title="上一個（←）">‹</button>
      <button class="nav next" type="button" title="下一個（→）">›</button>
      <div class="toc"><div class="toc-in"></div></div>
      <div class="card"></div>
      <div class="err"></div>
      <div class="tst"></div>`;
    document.body.appendChild(root);
    const $ = (s) => root.querySelector(s);
    const ui = {
      root, cv: $('.tv'), lbl: $('.lbl'), pnl: $('.pnl'), chap: $('.chap'), bar: $('.bar'), head: $('.head'), no: $('.head .no'), h2: $('.head h2'), say: $('.head p'),
      side: $('.side'), task: $('.task'), taskTx: $('.task span'), fact: $('.fact'), factTx: $('.fact span'), code: $('.code'), dock: $('.dock'),
      prev: $('.prev'), next: $('.next'), toc: $('.toc'), tocIn: $('.toc-in'), card: $('.card'), err: $('.err'), tst: $('.tst'),
    };
    root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    // ---- 教室自己的渲染器與相機 ----
    const R = new THREE.WebGLRenderer({ canvas: ui.cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFSoftShadowMap;
    const cam = new THREE.PerspectiveCamera(50, 1, 0.05, 400);
    const orbit = new TEACH.Orbit(cam, ui.cv);
    // shift：左邊有程式碼面板時，把 3D 畫面的中心往右挪（setViewOffset），東西不會被面板蓋住
    let shift = false;
    const resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      R.setSize(w, h, false);
      cam.aspect = w / h;
      if (shift && w > 700) cam.setViewOffset(w, h, -Math.min(210, w * 0.16), 0, w, h); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    };
    window.addEventListener('resize', resize);
    resize();
    const setShift = (on) => { if (shift !== on) { shift = on; resize(); } };

    // ---- 版面自動避讓：每 0.25 秒量一次標題（head）、右上的小任務／冷知識（side）、下方的控制列（dock）、左邊的程式碼（code），
    // 控制列躲到程式碼右邊、程式碼不壓到控制列、2D 面板縮放或挪到剩下的空間。只用 offsetWidth／Height（不受 transform 影響）量自然大小，
    // 所以不用先把樣式還原；值沒變就不寫，避免一直重排。手機版（≤ 680 px）照 CSS 的直排，不動。
    const setS = (el, k, v) => { if (el.style[k] !== v) el.style[k] = v; };
    function fitLayout() {
      const vw = innerWidth, vh = innerHeight, { code, dock, pnl, head, side } = ui;
      const pre = code.querySelector('pre');
      const pns = [...pnl.children].filter((p) => p.offsetParent);
      if (vw <= 680) {
        for (const el of [dock, code, pre, ...pns]) if (el) for (const k of ['left', 'top', 'bottom', 'maxWidth', 'maxHeight', 'transform', 'transformOrigin']) setS(el, k, '');
        return;
      }
      const hb = head.getBoundingClientRect().bottom;
      let sd = null;
      for (const d of side.children) if (d.classList.contains('on')) { const r = d.getBoundingClientRect(); sd = sd ? { left: Math.min(sd.left, r.left), bottom: Math.max(sd.bottom, r.bottom) } : { left: r.left, bottom: r.bottom }; }
      const codeOn = code.classList.contains('on');
      const cL = codeOn ? code.offsetLeft : 0, cR = codeOn ? cL + code.offsetWidth : 0;
      // 控制列：跟程式碼面板撞到的話，搬到程式碼右邊那一塊的中間（太窄就不搬，改縮程式碼）
      const kids = [...dock.children];
      let dr = null;
      if (kids.length) {
        const need = kids.reduce((a, k) => a + k.offsetWidth, 0) + 8 * (kids.length - 1);
        const w0 = Math.min(need, 1000, vw - 150);
        const x0 = vw / 2 - w0 / 2, rw = vw - 76 - (cR + 14);
        // 照寬度一個一個排，算會排成幾行（搬過去多一行以上就不搬：太高會蓋住中間的 3D 畫面）
        const rows = (W) => { let n = 1, x = 0; for (const k of kids) { const kw = k.offsetWidth; if (x > 0 && x + 8 + kw > W) { n++; x = kw; } else x += (x > 0 ? 8 : 0) + kw; } return n; };
        if (codeOn && x0 < cR + 10 && rw >= Math.min(need, 360) && rows(rw) <= rows(Math.min(1000, vw - 150))) {
          setS(dock, 'left', `${Math.round((cR + 14 + vw - 76) / 2)}px`);
          setS(dock, 'maxWidth', `${Math.round(rw)}px`);
        } else { setS(dock, 'left', ''); setS(dock, 'maxWidth', ''); }
        dr = dock.getBoundingClientRect();
      }
      const hitsDock = (l, r) => dr && dr.left < r + 6 && dr.right > l - 6;
      // 程式碼面板：夾在標題下面、控制列上面；太長就在面板裡捲動
      if (codeOn && pre) {
        const T0 = hb + 12, B0 = hitsDock(cL, cR) ? dr.top - 10 : vh - 14;
        const chrome = code.offsetHeight - pre.offsetHeight;
        const nat = chrome + pre.scrollHeight;
        const avail = Math.max(160, B0 - T0);
        setS(pre, 'maxHeight', `${Math.round(Math.max(90, avail - chrome))}px`);
        const H = Math.min(nat, avail);
        const top = Math.max(T0, Math.min(vh / 2 - 0.4 * H, B0 - H));
        setS(code, 'top', `${Math.round(top)}px`);
        setS(code, 'transform', 'none');
      }
      // 2D／HTML 面板
      for (const p of pns) {
        const w = p.offsetWidth, h = p.offsetHeight, html = p.classList.contains('html');
        const sc = (s) => (s >= 0.995 ? '' : ` scale(${s.toFixed(3)})`);
        if (p.classList.contains('pn-right')) {
          const T = sd ? sd.bottom + 10 : 58, xl = vw - 16 - w;
          const B = hitsDock(xl, vw - 16) ? dr.top - 10 : vh - 14;
          let s = html ? 1 : Math.min(1, (B - T) / h);
          if (codeOn && vw - 16 - w * s < cR + 10) s = Math.min(s, (vw - 26 - cR) / w);
          s = Math.max(0.45, s);
          if (html) setS(p, 'maxHeight', `${Math.round(Math.max(120, (B - T) / s))}px`);
          const hh = Math.min(h, html ? (B - T) / s : h) * s;
          setS(p, 'top', `${Math.round(Math.max(T, Math.min(vh / 2 - 0.36 * hh, B - hh)))}px`);
          setS(p, 'transformOrigin', 'top right');
          setS(p, 'transform', sc(s).trim() || 'none');
        } else if (p.classList.contains('pn-left')) {
          const T = hb + 10, B = hitsDock(22, 22 + w) ? dr.top - 10 : vh - 14;
          const s = html ? 1 : Math.max(0.45, Math.min(1, (B - T) / h));
          if (html) setS(p, 'maxHeight', `${Math.round(Math.max(120, B - T))}px`);
          const hh = Math.min(h, B - T) * (html ? 1 : s);
          setS(p, 'top', `${Math.round(Math.max(T, Math.min(vh / 2 - 0.4 * hh, B - hh)))}px`);
          setS(p, 'transformOrigin', 'top left');
          setS(p, 'transform', sc(s).trim() || 'none');
        } else if (p.classList.contains('pn-center')) {
          const L = codeOn ? cR + 12 : 16, Rr = vw - 16, T = hb + 10;
          const B = hitsDock(L, Rr) ? dr.top - 10 : vh - 14;
          const fitIn = (r, t) => Math.min(1, (r - L) / w, html ? 1 : (B - t) / h);
          let r = Rr, t = T, s = fitIn(Rr, T);
          if (sd && sd.bottom > T) { // 右上的小任務擋到：看是「讓出右邊」還是「讓出上面」縮得比較少
            const sA = fitIn(sd.left - 12, T), sB = fitIn(Rr, sd.bottom + 10);
            if (sA >= sB) { r = sd.left - 12; s = sA; } else { t = sd.bottom + 10; s = sB; }
          }
          s = Math.max(0.4, s);
          if (html) setS(p, 'maxHeight', `${Math.round(Math.max(120, (B - t) / s))}px`);
          setS(p, 'left', `${Math.round((L + r) / 2)}px`);
          setS(p, 'top', `${Math.round((t + B) / 2)}px`);
          setS(p, 'transform', `translate(-50%, -50%)${sc(s)}`);
        } else if (p.classList.contains('pn-bottom')) {
          const B = dr ? dr.top - 10 : vh - 76, T = hb + 10;
          const s = html ? 1 : Math.max(0.45, Math.min(1, (B - T) / h));
          setS(p, 'left', `${Math.round(codeOn ? (cR + 12 + vw - 16) / 2 : vw / 2)}px`);
          setS(p, 'bottom', `${Math.round(vh - B)}px`);
          setS(p, 'transformOrigin', 'bottom center');
          setS(p, 'transform', `translateX(-50%)${sc(s)}`);
        }
      }
    }
    let fitT = 0;
    window.addEventListener('resize', () => { fitT = 0; });

    const prog = load();
    const done = new Set(prog.done || []);
    const sh = {
      R, cam, orbit, ui, setShift,
      i: Math.max(0, LESSONS.findIndex((l) => l.id === prog.at)),
      kit: null, mode: '3d', token: 0, raf: 0, last: 0, isOpen: false, ac: null,
    };
    orbit.block = () => !!(sh.kit && sh.kit._grab) || sh.mode === 'world';

    // ---- 真實遊戲場景：遊戲的相機與「跑一格」 ----
    const gameW = () => { try { return typeof W !== 'undefined' ? W : null; } catch (e) { return null; } };
    sh.worldCam = () => { const w = gameW(); return (w && w.cam) || cam; };
    sh.worldApi = {
      get W() { return gameW(); },
      step(dt) { try { window.SlimeGame.teachStep(dt); } catch (e) { console.warn('[teach] world step', e); } },
    };

    // ---------- 開關 ----------
    sh.open = () => {
      sh.isOpen = true;
      document.documentElement.classList.add('teach-on');
      root.classList.add('on');
      buildBar();
      go(sh.i, 0, true);
      sh.last = performance.now();
      cancelAnimationFrame(sh.raf);
      sh.raf = requestAnimationFrame(frame);
    };
    sh.close = () => {
      sh.isOpen = false;
      cancelAnimationFrame(sh.raf);
      sh.raf = 0;
      teardown();
      root.classList.remove('on', 'world', 'toc-on');
      document.documentElement.classList.remove('teach-on');
      if (sh.ac && sh.ac.state === 'running') sh.ac.suspend().catch(() => { });
    };

    // ---------- 主迴圈 ----------
    function frame(now) {
      sh.raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - sh.last) / 1000));
      sh.last = now;
      try { update(dt); render(); } catch (e) { console.error('[teach] frame', e); showErr(e); }
      if ((fitT -= dt) <= 0) { fitT = 0.25; try { fitLayout(); } catch (e) { console.warn('[teach] fit', e); } }
    }
    function update(dt) {
      if (sh.mode !== 'world') orbit.update(dt);
      if (sh.kit) sh.kit._tick(dt);
    }
    function render() {
      const k = sh.kit;
      if (sh.mode === 'world') {
        const wc = sh.worldCam();
        R.setClearColor(0x000000, 0);
        R.clear();
        if (k && k.scene.children.length) R.render(k.scene, wc);
        if (k) k._afterRender(wc);
        return;
      }
      if (k) { R.render(k.scene, cam); k._afterRender(cam); }
    }

    // ---------- 換場景 ----------
    function teardown() {
      const k = sh.kit;
      sh.kit = null;
      if (k) { try { k._dispose(); } catch (e) { console.warn('[teach] dispose', e); } }
      ui.code.innerHTML = ''; ui.dock.innerHTML = ''; ui.lbl.innerHTML = ''; ui.pnl.innerHTML = '';
      ui.code.classList.remove('on', 'wide'); ui.err.classList.remove('on'); ui.tst.classList.remove('on');
      setShift(false);
    }

    async function go(i, dir = 1, first = false) {
      i = Math.max(0, Math.min(LESSONS.length - 1, i));
      const prevCh = sh.kit ? LESSONS[sh.i].ch : -1;
      teardown();
      const L0 = LESSONS[i];
      sh.i = i;
      if (cam.fov !== 50) { cam.fov = 50; resize(); }
      const tok = ++sh.token;
      prog.at = L0.id;
      save({ ...prog, done: [...done] });
      const chap = CHAPTERS[L0.ch];
      ui.chap.innerHTML = `<b>${L0.ch + 1}</b>${esc(chap.title)}`;
      ui.no.textContent = pad(i + 1);
      ui.h2.textContent = L0.title;
      ui.say.innerHTML = L0.say || '';
      ui.task.classList.toggle('on', !!L0.task);
      ui.task.classList.toggle('ok', done.has(L0.id));
      ui.taskTx.innerHTML = L0.task || '';
      ui.fact.classList.toggle('on', !!L0.fact);
      ui.factTx.innerHTML = L0.fact || '';
      ui.prev.disabled = i === 0;
      ui.next.disabled = i === LESSONS.length - 1;
      ui.next.classList.remove('pulse');
      root.classList.remove('toc-on');
      markBar();
      root.classList.remove('enter');
      void root.offsetWidth;
      root.classList.add('enter');
      root.style.setProperty('--dir', dir < 0 ? -1 : 1);
      if (first || L0.ch !== prevCh) showCard(L0.ch);
      const mode = L0.mode === 'world' && gameW() && gameW().ready ? 'world' : '3d';
      sh.mode = mode;
      root.classList.toggle('world', mode === 'world');
      orbit.enabled = mode !== 'world';
      const kit = new TEACH.Kit(sh, { ...L0, mode });
      sh.kit = kit;
      if (mode === '3d') kit.studio(L0.studio || {});
      try {
        const r = L0.run(kit);
        const res = r && typeof r.then === 'function' ? await r : r;
        if (tok !== sh.token) return; // 等待中已經換場景
        if (res && res.update) kit.every(res.update);
        if (res && res.dispose) kit.onDispose(res.dispose);
        fitT = 0;
      } catch (e) {
        console.error('[teach] lesson', L0.id, e);
        if (tok === sh.token) showErr(e);
      }
    }
    sh.go = go;

    function showErr(e) {
      ui.err.innerHTML = `<b>這個場景出了點問題</b><small>${esc((e && e.message) || e)}</small>`;
      ui.err.classList.add('on');
    }

    sh.complete = (id) => {
      if (done.has(id)) return false;
      done.add(id);
      save({ ...prog, done: [...done] });
      if (LESSONS[sh.i] && LESSONS[sh.i].id === id) {
        ui.task.classList.add('ok');
        ui.task.classList.remove('pop'); void ui.task.offsetWidth; ui.task.classList.add('pop');
        if (sh.i < LESSONS.length - 1) ui.next.classList.add('pulse');
      }
      chime();
      markBar();
      return true;
    };
    sh.isDone = (id) => done.has(id);

    // ---------- 上方進度條與目錄 ----------
    function buildBar() {
      if (ui.bar.childElementCount) { markBar(); return; }
      let html = '';
      CHAPTERS.forEach((c, ci) => {
        html += `<span class="grp" title="${esc(c.title)}">`;
        LESSONS.forEach((l, i) => { if (l.ch === ci) html += `<i data-i="${i}" title="${pad(i + 1)} ${esc(l.title)}"></i>`; });
        html += '</span>';
      });
      ui.bar.innerHTML = html;
      markBar();
    }
    function markBar() {
      for (const el of ui.bar.querySelectorAll('i')) {
        const i = +el.dataset.i;
        el.classList.toggle('cur', i === sh.i);
        el.classList.toggle('ok', done.has(LESSONS[i].id));
      }
    }
    ui.bar.addEventListener('click', (e) => { const el = e.target.closest('i[data-i]'); if (el) go(+el.dataset.i, +el.dataset.i < sh.i ? -1 : 1); });
    function openToc() {
      let html = '';
      CHAPTERS.forEach((c, ci) => {
        const ls = LESSONS.map((l, i) => [l, i]).filter(([l]) => l.ch === ci);
        const n = ls.filter(([l]) => done.has(l.id)).length;
        html += `<section><h3><b>${ci + 1}</b>${esc(c.title)}<small>${n} / ${ls.length}</small><i>${esc(c.sub || '')}</i></h3><div>`;
        for (const [l, i] of ls) html += `<button type="button" data-i="${i}" class="${i === sh.i ? 'cur' : ''} ${done.has(l.id) ? 'ok' : ''}"><b>${pad(i + 1)}</b><span>${esc(l.title)}</span>${l.mode === 'world' ? '<em>遊戲世界</em>' : ''}</button>`;
        html += '</div></section>';
      });
      ui.tocIn.innerHTML = `<header><h2>全部場景</h2><span>${done.size} / ${LESSONS.length} 完成</span><button type="button" class="reset">重新開始</button></header>${html}`;
      root.classList.add('toc-on');
    }
    ui.tocIn.addEventListener('click', (e) => {
      if (e.target.closest('.reset')) {
        if (!ui.tocIn.querySelector('.reset.sure')) { e.target.closest('.reset').classList.add('sure'); e.target.closest('.reset').textContent = '再按一次：清掉全部勾勾'; return; }
        done.clear(); save({ at: LESSONS[0].id, done: [] }); buildBar(); go(0, -1); return;
      }
      const b = e.target.closest('button[data-i]');
      if (b) go(+b.dataset.i, +b.dataset.i < sh.i ? -1 : 1);
    });
    ui.toc.addEventListener('click', (e) => { if (e.target === ui.toc) root.classList.remove('toc-on'); });
    $('.b-toc').onclick = () => (root.classList.contains('toc-on') ? root.classList.remove('toc-on') : openToc());
    $('.b-x').onclick = () => TEACH.close(true);
    ui.prev.onclick = () => go(sh.i - 1, -1);
    ui.next.onclick = () => go(sh.i + 1, 1);

    let cardT = 0;
    function showCard(ci) {
      const c = CHAPTERS[ci];
      ui.card.innerHTML = `<small>第 ${ci + 1} 章</small><b>${esc(c.title)}</b><span>${esc(c.sub || '')}</span>`;
      ui.card.classList.remove('on'); void ui.card.offsetWidth; ui.card.classList.add('on');
      clearTimeout(cardT);
      cardT = setTimeout(() => ui.card.classList.remove('on'), 1500);
    }

    sh.toast = (text, ms = 1800) => {
      ui.tst.innerHTML = text;
      ui.tst.classList.add('on');
      clearTimeout(sh._tt);
      sh._tt = setTimeout(() => ui.tst.classList.remove('on'), ms);
    };

    // ---------- 聲音（教室自己的 AudioContext；遊戲的聲音在教學模式時暫停）----------
    sh.audio = () => {
      if (!sh.ac) { try { sh.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
      if (sh.ac.state === 'suspended') sh.ac.resume().catch(() => { });
      return sh.ac;
    };
    function chime() {
      const ac = sh.audio();
      if (!ac) return;
      const t = ac.currentTime;
      [[784, 0], [1175, 0.09], [1568, 0.18]].forEach(([f, d]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + d);
        g.gain.linearRampToValueAtTime(0.1, t + d + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.45);
        o.connect(g).connect(ac.destination);
        o.start(t + d); o.stop(t + d + 0.5);
      });
    }

    // ---------- 鍵盤（teach.js 轉過來；其他按鍵已被吞掉）----------
    sh.key = (e) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (root.classList.contains('toc-on')) root.classList.remove('toc-on');
        else TEACH.close(false);
        return;
      }
      if (e.code === 'Home') { e.preventDefault(); if (!e.repeat) (root.classList.contains('toc-on') ? root.classList.remove('toc-on') : openToc()); return; }
      if (root.classList.contains('toc-on')) return;
      if (sh.kit && !e.repeat && sh.kit._key(e)) return; // 場景自己的按鍵（A/D/W/S、空白鍵…）
      if (sh.kit && e.repeat && e.code === 'Space') { e.preventDefault(); return; }
      if (e.code === 'ArrowRight' || e.code === 'PageDown') { e.preventDefault(); if (sh.i < LESSONS.length - 1) go(sh.i + 1, 1); }
      else if (e.code === 'ArrowLeft' || e.code === 'PageUp') { e.preventDefault(); if (sh.i > 0) go(sh.i - 1, -1); }
    };
    sh.keyUp = (e) => { if (sh.kit) sh.kit._keyUp(e); };

    // 除錯：TEACH.sh.go(n) 跳到第 n+1 個場景；TEACH.sh.tick(dt) 手動跑一幀（分頁在背景時 rAF 很慢）
    sh.tick = (dt = 1 / 60) => { update(dt); render(); };
    sh.LESSONS = LESSONS;
    TEACH.sh = sh;
    return sh;
  };
})();

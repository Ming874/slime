'use strict';
/* ============================================================
   F2 教學模式（遊戲製作課）：一個知識點一個場景，←/→ 切換、目錄跳轉，讓學生自己動手改、看畫面怎麼變。
   這支檔案只有按鍵攔截與載入（很小，開機就載入，比其他模組早註冊捕獲監聽器）；
   教室介面與 50 個場景（public/game/teach/）第一次按 F2 時才下載。
   開著時：遊戲世界完全停住（game.js 的 teachHold：主迴圈不跑、不畫、音效暫停），教室用自己的畫布與 requestAnimationFrame；
   最後一課（慢動作）才借用真正的世界一格一格跑。多人連線時不開（世界不能停）。
   鍵盤：開著時吞掉所有按鍵（stopImmediatePropagation，拉桿照常用方向鍵），只留教室自己的 ←/→/Home/Esc/F2。
   ============================================================ */
(() => {
  const TEACH = window.TEACH = window.TEACH || {};
  const me = document.currentScript;
  let ver = '';
  try { ver = new URL(me.src, location.href).searchParams.get('v') || ''; } catch (e) { /* 沒有版本也沒關係 */ }
  const base = (me && me.src ? me.src.replace(/teach\.js(\?.*)?$/, '') : '/game/') + 'teach/';
  // 教室的檔案（依序執行）：工具箱、教室、各章場景
  const FILES = ['kit.js', 'shell.js', 'c1_body.js', 'c2_vector.js', 'c3_world.js', 'c4_feel.js', 'c5_physics.js', 'c6_brain.js', 'c7_systems.js', 'c8_more.js', 'c8_finale.js'];
  Object.assign(TEACH, { open: false, loading: false, shell: null, base, ver, chapters: [], lessons: [], toggle, close });
  // 各章的檔案呼叫 TEACH.chapter(第幾章, { title, sub }, [場景…])
  TEACH.chapter = (i, info, list) => { TEACH.chapters[i] = { ...info, list: [...list, ...((TEACH.chapters[i] && TEACH.chapters[i].list) || [])] }; };
  TEACH.more = (i, list) => { const c = TEACH.chapters[i] || (TEACH.chapters[i] = { title: '', list: [] }); c.list.push(...list); }; // 接在某一章的最後

  addEventListener('keydown', onKeyDown, true);
  addEventListener('keyup', (e) => { if (!TEACH.open) return; e.stopImmediatePropagation(); if (TEACH.shell) TEACH.shell.keyUp(e); }, true);

  function onKeyDown(e) {
    if (e.code === 'F2') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) toggle();
      return;
    }
    if (!TEACH.open) return;
    e.stopImmediatePropagation();
    // 打字的欄位：按鍵留給欄位（Esc 除外）；拉桿只留方向鍵／PageUp／Home／End 微調，其他（A/D/空白鍵…）照樣給場景
    const f = e.code !== 'Escape' && e.target && e.target.closest ? e.target.closest('input, textarea, select') : null;
    if (f && !(f.type === 'range' && !/^(Arrow|Page|Home|End)/.test(e.code))) return;
    if (TEACH.shell) TEACH.shell.key(e);
  }

  const url = (f) => base + f + (ver ? '?v=' + ver : '');
  function loadScript(f) {
    return new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = url(f); s.async = false;
      s.onload = () => ok(); s.onerror = () => bad(new Error(f));
      document.body.appendChild(s);
    });
  }
  function loadCss(f) {
    return new Promise((ok) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = url(f);
      l.onload = l.onerror = () => ok();
      document.head.appendChild(l);
    });
  }
  let loaded = null;
  const loadAll = () => loaded || (loaded = Promise.all([loadCss('teach.css'), ...FILES.map(loadScript)]).catch((e) => { loaded = null; throw e; }));

  async function toggle() {
    if (TEACH.loading) return;
    if (TEACH.open) { close(true); return; }
    const G = window.SlimeGame;
    if (!G || !G.teachWhy) { say('遊戲還在載入，等一下再按 F2'); return; }
    const why = G.teachWhy();
    if (why) { say(why); return; }
    TEACH.loading = true;
    try {
      if (!TEACH.shell) {
        say('教學模式載入中…', 1400);
        await loadAll();
        TEACH.shell = TEACH.createShell();
      }
      const why2 = G.teachWhy(); // 下載的時候玩家可能打開了別的畫面
      if (why2) { say(why2); return; }
      TEACH.open = true;
      G.teachHold(true);
      TEACH.shell.open();
    } catch (err) {
      console.error('[teach]', err);
      say('教學模式載入失敗，請重新整理頁面');
      if (TEACH.open) { TEACH.open = false; try { G.teachHold(false, false); } catch (e) { /* 盡量回到遊戲 */ } }
    } finally { TEACH.loading = false; }
  }

  // relock：F2／✕（使用者手勢）→ 直接回到操控；Esc → 打開暫停選單（瀏覽器不讓 Esc 重新鎖定滑鼠）
  function close(relock = true) {
    if (!TEACH.open) return;
    TEACH.open = false;
    try { if (TEACH.shell) TEACH.shell.close(); } finally { if (window.SlimeGame) window.SlimeGame.teachHold(false, relock); }
  }

  let el = null, tm = 0;
  function say(text, ms = 2000) {
    if (!el) {
      el = document.createElement('div');
      el.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483600;padding:9px 18px;border-radius:999px;background:rgba(24,22,48,.94);color:#f6f2ff;font:600 14px/1.4 "Noto Sans TC","PingFang TC",system-ui,sans-serif;letter-spacing:1px;border:1px solid rgba(255,209,102,.45);pointer-events:none;transition:opacity .2s;opacity:0';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.opacity = '1';
    clearTimeout(tm);
    tm = setTimeout(() => { el.style.opacity = '0'; }, ms);
  }
  TEACH.say = say;
})();

'use strict';
/* ===== 第 8 章最後一課：慢動作（真實遊戲世界）=====
   mode: 'world'：教室的畫布變透明，底下是按 F2 時停住的遊戲世界。這一課用 T.world.step(dt) 讓真正的世界一格一格跑
   （game.js 的 teachStep → worldStep，主選單打開的則是 titleStep），dt 先乘上學生選的倍率。
   標籤標在附近的史萊姆身上（W.slimes），顯示牠們的彈簧值 sqY——就是第 1 章那根彈簧。 */
(() => {
  const { clamp } = TEACH.lib;
  const SCALES = [0, 0.1, 0.25, 0.5, 1, 2];

  TEACH.more(7, [
    {
      id: 'timescale', mode: 'world', title: '慢動作：讓真正的遊戲一格一格走',
      say: '這是你按 F2 時停住的遊戲世界。遊戲每一格都把<b>經過的時間 dt</b> 交給所有系統：史萊姆的彈簧、AI、風、水…。把 dt 乘上一個數字，整個世界就變慢、變快、停住。拖曳畫面可以轉頭。',
      task: '先用 <b>0.1 倍</b>看史萊姆慢慢彈（2 秒），再按<b>暫停</b>，用「下一格」走 <b>10 格</b>',
      fact: '遊戲的「打擊停頓」就是這招：捏到史萊姆的瞬間，史萊姆的時間只剩 6%，持續 0.09 秒（game.js 的 W.hitstop）。主迴圈也把 dt 夾在 0.1 秒以內，電腦卡一下，史萊姆也不會瞬間移動。',
      run(T) {
        if (!T.world) { // 遊戲世界還沒準備好（例如還在載入）：只留說明
          T.toast('遊戲世界還沒準備好：回到遊戲之後再打開這一課', 3600);
          T.slime('grass').g.position.set(0, 0, 0);
          return {};
        }
        const Wd = T.world.W;
        let scale = 1, slowT = 0, slowOK = false, steps = 0, pending = 0, lastDt = 0, chips = [];
        const c = T.code(`function loop(now) {
  let dt = (now - lastT) / 1000  // 真正經過幾秒
  dt = Math.min(dt, 0.1)         // 卡住也最多算 0.1 秒
  dt = dt * {scale}              // 教室加的：時間倍率

  slimeStep(dt)    // 史萊姆：彈簧、跳躍、AI
  envStep(dt)      // 風、水、雲
  cameraStep(dt)   // 鏡頭
  render()         // 畫出這一格
}`, { scale: { value: 1, options: SCALES, fmt: (v) => (v === 0 ? '0（暫停）' : String(v)) } }, (v) => { scale = v.scale; if (scale !== 0.1) slowT = 0; for (const b of chips) b.classList.toggle('on', +b.dataset.s === scale); }, { title: 'game.js · 主迴圈（簡化）', hint: '點<b>黃色</b>的倍率換下一個，或用下面的按鈕' });
        const chipBox = T.choice({ label: '時間', options: SCALES.map((s) => ({ v: s, t: s === 0 ? '⏸ 暫停' : s + '×' })), value: 1, on: (v) => { if (c && c.get('scale') !== v) c.set('scale', v); } });
        chips = [...chipBox.el.querySelectorAll('button')];
        chips.forEach((b, i) => { b.dataset.s = SCALES[i]; });
        T.button('下一格 ▶|', () => {
          if (scale !== 0) c.set('scale', 0);
          pending++;
        }, 'hot');
        T.stat('這一格的 dt', () => `${lastDt.toFixed(4)} 秒`);
        T.stat('走了', () => `${steps} 格`);

        // 附近的史萊姆：標出牠們的彈簧值（第 1 章的 sq）
        const near = [];
        const tags = [0, 1, 2, 3].map((i) => T.label(() => {
          const s = near[i];
          if (!s || !s.m) return null;
          return s.m.position.clone().setY(s.m.position.y + 1.75 * (s.sc || 0.75) + (s.air || 0));
        }, '', { cls: 'acc mono' }));
        let pickT = 0;
        const pick = () => {
          const cam = T.camera, fw = new THREE.Vector3();
          cam.getWorldDirection(fw);
          const list = (Wd && Wd.slimes) || [];
          const cand = [];
          for (const s of list) {
            if (!s || !s.m || !s.m.visible || !s.m.parent) continue;
            const dx = s.m.position.x - cam.position.x, dy = s.m.position.y - cam.position.y, dz = s.m.position.z - cam.position.z;
            const d = Math.hypot(dx, dy, dz);
            if (d > 26 || d < 1.5 || (dx * fw.x + dy * fw.y + dz * fw.z) / d < 0.55) continue;
            cand.push([d, s]);
          }
          cand.sort((a, b) => a[0] - b[0]);
          near.length = 0;
          for (const [, s] of cand.slice(0, 4)) near.push(s);
        };

        // 拖曳畫面＝轉頭（主選單打開的就不能轉，鏡頭在自己繞圈）
        const cv = T.sh.ui.cv;
        let drag = null;
        const canLook = () => { try { return typeof P !== 'undefined' && P && !(typeof TITLE !== 'undefined' && TITLE.on); } catch (e) { return false; } };
        const down = (e) => { if (e.button !== 0 || !canLook()) return; drag = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 沒關係 */ } cv.style.cursor = 'grabbing'; };
        const move = (e) => {
          if (!drag) return;
          P.yaw -= (e.clientX - drag.x) * 0.0042;
          P.pitch = clamp(P.pitch - (e.clientY - drag.y) * 0.0042, -1.4, 1.4);
          drag.x = e.clientX; drag.y = e.clientY;
          if (scale === 0) pending = Math.max(pending, 0.0001); // 暫停中也重畫一張（世界不動，只轉頭）
        };
        const up = () => { drag = null; cv.style.cursor = canLook() ? 'grab' : ''; };
        cv.addEventListener('pointerdown', down);
        cv.addEventListener('pointermove', move);
        cv.addEventListener('pointerup', up);
        cv.addEventListener('pointercancel', up);
        cv.style.cursor = canLook() ? 'grab' : '';
        T.onDispose(() => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.style.cursor = ''; });

        return {
          update(dt) {
            let step = 0;
            if (scale > 0) step = dt * scale;
            else if (pending >= 1) { step = 1 / 60; pending -= 1; steps++; }
            else if (pending > 0) { step = 1e-4; pending = 0; } // 只轉頭：極小的一步，讓鏡頭重畫
            if (step > 0) { T.world.step(step); lastDt = step < 1e-3 ? 0 : step; }
            if (scale === 0.1) { slowT += dt; if (slowT >= 2) slowOK = true; }
            if (slowOK && steps >= 10) T.done();
            if ((pickT -= dt) <= 0) { pickT = 0.25; pick(); }
            tags.forEach((L, i) => {
              const s = near[i];
              if (!s) { L.show(false); return; }
              L.show(true);
              const sq = typeof s.sqY === 'number' ? s.sqY : 1;
              L.set(`sq ${sq.toFixed(2)}${s.air > 0 ? ' · 空中' : ''}`);
            });
          },
        };
      },
    },
  ]);
})();

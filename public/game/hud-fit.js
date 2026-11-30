'use strict';
/* =====================================================================
   左上的錢／粉絲／流行／房間小牌：放不下（碰到指南針）時一階一階縮短，外觀在 app/hud.css 的 #stats.f1～f4。
     f1＝粉絲、流行拿掉小圖示，留白收窄　f2＝房間小牌只留小房子＋人數　f3＝連流行的「×1.35」也拿掉
     f4＝流行只留色點（多人連線、視窗又窄、名字又長時才會用到）
   流行色的名字有長有短、連線時多一張房間小牌、指南針的寬度跟著視窗變，用 CSS 斷點猜不準，所以實際量：
   小牌或指南針的大小一變（ResizeObserver），下一格從原樣開始試，碰到指南針就往下一階，直到放得下（最多 f4）。
   只切換 #stats 的 class，不碰遊戲邏輯。最上層只放函式與資料（照 regions.js 的規則），載入完成（slime:ready）才開始量。
   ===================================================================== */
const HUDFIT = { ro: null, raf: 0, gap: 16, max: 4 }; // gap：小牌右緣（含糖邊陰影）和指南針左緣至少留的距離

function hudFitNow() {
  HUDFIT.raf = 0;
  const st = document.getElementById('stats'), cp = document.getElementById('compass'); if (!st || !cp) return;
  // 指南針不在同一列（直拿的手機在下面）、或還沒顯示時，一律算放得下
  const ok = () => { const a = st.getBoundingClientRect(), b = cp.getBoundingClientRect(); return !a.width || !b.width || b.top >= a.bottom - 1 || a.right + HUDFIT.gap <= b.left; };
  const set = n => { for (let i = 1; i <= HUDFIT.max; i++) st.classList.toggle('f' + i, i <= n); };
  let lv = 0; set(0);
  while (lv < HUDFIT.max && !ok()) set(++lv);
}

// ResizeObserver 的回呼裡直接改大小會觸發「loop completed with undelivered notifications」錯誤，所以排到下一格再量
function hudFitQueue() { if (!HUDFIT.raf) HUDFIT.raf = requestAnimationFrame(hudFitNow); }

function hudFitInit() {
  const st = document.getElementById('stats'), cp = document.getElementById('compass');
  if (!st || !cp || HUDFIT.ro || typeof ResizeObserver === 'undefined') return;
  HUDFIT.ro = new ResizeObserver(hudFitQueue); HUDFIT.ro.observe(st); HUDFIT.ro.observe(cp);
  hudFitNow();
}

addEventListener('slime:ready', () => { try { hudFitInit(); } catch (e) { console.error('HUD 小牌', e); } });

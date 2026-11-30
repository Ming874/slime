/* =====================================================================
   背包（B 打開；I、Tab 照舊相容）：格子的排列、拖曳換位置、一鍵整理、分類口袋、背包的聲音。
   畫面是 React（components/stations/Inventory.tsx），外觀在 app/bag.css；背包從畫面下方拿出來、掀開蓋子（StationLayer 的 satchel）。
   排列存在 S.bag：每一格放什麼——'g:<種類 id>'＝一疊凝膠、'p:<捏捏 id>'＝一個捏捏、null＝空格；第 0～8 格是快捷列（背包下緣的腰帶）。
   東西本身仍在 S.gel／S.stock（加工、裝飾、直播、網站上架、送朋友都照舊用 id 或種類拿），S.bag 只記「放在哪一格」：
   每次讀背包（game.js 的 invItems → bagItems）都對一次帳——不見的東西留下空格、新來的放進第一個空格，
   用完又撿回來的凝膠回到原本那一格（BAG.mem，只記在這次遊玩裡）。
   S.bagSort＝上次整理的方式（kind 種類／rare 稀有度／count 數量）；S.bagPin＝整理時快捷列不動。
   這個檔案在 game.js 之前載入：函式裡才用到 game.js 的 S、SPECIES、GUI、ui…（執行時都已經在了）。
   ===================================================================== */
const BAG_MIN = 27, BAG_MAX = 90; // 至少三排（快捷列＋兩排收納）；東西多了一次加一排
const BAG_SORTS = { kind: '種類', rare: '稀有度', count: '數量' };
const bagSortOk = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(BAG_SORTS, k); // 'constructor'、'__proto__' 這種繼承來的名字不算
const BAG_POCKETS = ['all', 'gel', 'prod', 'part', 'gear', 'note'];
const BAG = { f: 'all', hov: -1, mem: new Map(), kind: '', svT: 0, eatT: 0, land: -1, landT: 0 };
const BAGD = { st: null }; // 拖曳中的那一格（滑鼠按住拖、手機長按拖）

// 讀檔時清理（game.js 的 sanitize 呼叫）：只留看得懂的格子字串，其餘當空格；長度上限 BAG_MAX
function bagSan(v) { return (Array.isArray(v) ? v : []).slice(0, BAG_MAX).map(k => typeof k === 'string' && /^(g:[a-z0-9_]{1,24}|p:\d{1,9})$/.test(k) ? k : null); }
const bagKeyOf = it => !it ? null : it.t === 'gel' ? 'g:' + it.sp : 'p:' + it.p.id;

// 對帳＋依格子排好的物品（稀疏陣列：空格是「洞」，forEach／map／filter 會跳過，[i] 讀到 undefined）
function bagItems() {
  const m = new Map();
  for (const s of SPECIES) if (S.gel[s.id] > 0) m.set('g:' + s.id, { t: 'gel', sp: s.id, n: S.gel[s.id] });
  for (const p of S.stock) m.set('p:' + p.id, { t: 'prod', p });
  if (!Array.isArray(S.bag)) S.bag = [];
  const b = S.bag, used = new Set();
  for (let i = 0; i < b.length; i++) {
    const k = b[i];
    if (k == null) { b[i] = null; continue; }
    if (!m.has(k) || used.has(k)) { if (!used.has(k)) { BAG.mem.set(k, i); if (BAG.mem.size > 120) BAG.mem.delete(BAG.mem.keys().next().value); } b[i] = null; } else used.add(k);
  }
  for (const k of m.keys()) {
    if (used.has(k)) continue;
    const j = BAG.mem.get(k); let i = j != null && j < b.length && b[j] == null ? j : b.indexOf(null);
    if (i < 0) i = b.length; b[i] = k; used.add(k); BAG.mem.delete(k);
  }
  let last = -1, filled = 0; for (let i = b.length - 1; i >= 0; i--) if (b[i] != null) { if (last < 0) last = i; filled++; }
  let n = Math.max(BAG_MIN, Math.ceil((last + 1) / 9) * 9); if (n - filled < 3 && n < BAG_MAX) n += 9; // 快滿了：多一排空格，拖曳時才有地方放
  if (b.length !== n) { const o = b.length; b.length = n; for (let i = o; i < n; i++) b[i] = null; }
  const out = new Array(n); for (let i = 0; i < n; i++) if (b[i] != null) out[i] = m.get(b[i]);
  return out;
}
const bagList = () => bagItems().filter(Boolean); // 不管位置、只要東西的時候用

// 存檔：連續拖好幾下只存一次（關背包時 closeGui 也會存）
function bagSave() { clearTimeout(BAG.svT); BAG.svT = setTimeout(() => { try { save(); } catch (e) { } }, 450); }
function bagRedraw() { try { hbSig = ''; renderHotbar(true); } catch (e) { } if (GUI.kind === 'inv') ui('inv'); }

// 兩格互換（拖曳、數字鍵）：跟著那一格的說明小卡一起換到新位置
function bagMove(a, b) {
  bagItems(); const B = S.bag;
  if (a === b || !(a >= 0 && b >= 0 && a < B.length && b < B.length) || B[a] == null) return false;
  const t = B[a]; B[a] = B[b]; B[b] = t;
  if (GUI.kind === 'inv') { invSel = b; BAG.hov = -1; }
  bagRedraw(); bagSave(); return true;
}

// 一鍵整理：依種類／稀有度／數量排好、往前靠攏；S.bagPin 時第 1～9 格（快捷列）不動
function bagSortKey(mode) {
  const ix = id => { const i = SPECIES.findIndex(s => s.id === id); return i < 0 ? 999 : i; }, rar = id => (SP[id] && SP[id].rar) || 0;
  const gv = it => it.t !== 'prod' ? 0 : it.p.crude ? 1 : 2 + 'CBAS'.indexOf(gradeOf(it.p).g); // 粗製 < C < B < A < S
  const items = bagList(), per = {}; for (const it of items) if (it.t === 'prod') per[it.p.sp] = (per[it.p.sp] || 0) + 1;
  const sp = it => it.t === 'gel' ? it.sp : it.p.sp, cnt = it => it.t === 'gel' ? it.n : per[it.p.sp] || 1;
  const base = (a, b) => ix(sp(a)) - ix(sp(b)) || (a.t === 'gel' ? 0 : 1) - (b.t === 'gel' ? 0 : 1) || gv(b) - gv(a) || (b.t === 'prod' ? b.p.dur : 0) - (a.t === 'prod' ? a.p.dur : 0) || (a.t === 'prod' ? a.p.id : 0) - (b.t === 'prod' ? b.p.id : 0);
  if (mode === 'rare') return (a, b) => rar(sp(b)) - rar(sp(a)) || gv(b) - gv(a) || base(a, b);
  if (mode === 'count') return (a, b) => cnt(b) - cnt(a) || base(a, b);
  return (a, b) => (a.t === 'gel' ? 0 : 1) - (b.t === 'gel' ? 0 : 1) || base(a, b); // 種類：先凝膠（照圖鑑順序）、再捏捏（同種類放一起，等級高的在前）
}
function bagSort(mode) {
  if (bagSortOk(mode)) S.bagSort = mode; else mode = bagSortOk(S.bagSort) ? S.bagSort : 'kind';
  const items = bagItems(), keep = S.bagPin ? 9 : 0, list = [];
  for (let i = keep; i < items.length; i++) if (items[i]) list.push(items[i]);
  list.sort(bagSortKey(mode));
  const before = bagRects(), was = S.bag.join(',');
  S.bag = S.bag.slice(0, keep).concat(list.map(bagKeyOf)); bagItems();
  if (GUI.kind === 'inv') { invSel = null; BAG.hov = -1; }
  bagRedraw(); bagSave();
  if (S.bag.join(',') === was) { bagSnd.tap(); return false; }
  bagFlip(before, 34); bagSnd.sort(); return true;
}

// 整理時每個東西從原本那一格滑到新的格子（FLIP）：先記下每樣東西在畫面上的位置，重畫之後從舊位置滑過去
function bagRects() { const m = new Map(); document.querySelectorAll('#p-inv .rx-slot[data-k]').forEach(el => m.set(el.dataset.k, el.getBoundingClientRect())); return m; }
function bagFlip(before, stag = 0, only) {
  if (RM()) return; let n = 0;
  document.querySelectorAll('#p-inv .rx-slot[data-k]').forEach(el => {
    const k = el.dataset.k, r0 = before.get(k); if (!r0 || (only && !only.includes(k))) return;
    const r = el.getBoundingClientRect(), dx = r0.left - r.left, dy = r0.top - r.top; if (Math.abs(dx) + Math.abs(dy) < 2) return;
    const inn = el.querySelector('.bag-in'); if (!inn || !inn.animate) return;
    inn.animate([{ transform: `translate(${dx}px,${dy}px) scale(1.06)`, zIndex: 5 }, { transform: 'translate(0,0) scale(1)', zIndex: 5 }],
      { duration: 300 + Math.min(220, Math.hypot(dx, dy) * .35), delay: Math.min(n++ * stag, 260), easing: 'cubic-bezier(.3,1.25,.5,1)', fill: 'backwards' });
  });
}

// 分類口袋（全部、凝膠、作品、零件、裝備、手帳）；換口袋時把抽出來重讀的紙放回去
function bagPocket(f) {
  if (!BAG_POCKETS.includes(f) || BAG.f === f) return; BAG.f = f; BAG.hov = -1;
  if (typeof CLIP !== 'undefined' && CLIP.i >= 0) { CLIP.i = -1; CLIP.flip = 0; }
  bagSnd.tab(); ui('inv'); const b = document.getElementById('gbody'); if (b) b.scrollTop = 0;
}

/* ---------- 背包的聲音：布料的沙沙、扣環的「喀」、東西放進布格子的悶悶一聲 ---------- */
const bagSnd = {
  ok: () => { try { return S.sound && typeof audio === 'function'; } catch (e) { return false; } },
  open() { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; noise(ac, t, .22, 1500, .7, .05, 'bandpass', .8); noise(ac, t + .16, .03, 4200, 3, .05, 'highpass'); tone(1900, t + .17, .04, .018, 'triangle'); },
  close() { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; noise(ac, t, .16, 1300, .7, .045, 'bandpass', 1.1); noise(ac, t + .14, .06, 260, 1, .06, 'lowpass'); noise(ac, t + .15, .025, 3800, 3, .04, 'highpass'); },
  lift() { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; noise(ac, t, .08, 2600, 1.2, .035, 'bandpass', 1.3); sweep(420, 640, t, .07, .02, 'triangle'); },
  drop(swap) { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; noise(ac, t, .07, 420, 1, .07, 'lowpass'); tone(700, t + .01, .09, .028, 'triangle'); if (swap) { noise(ac, t + .07, .05, 520, 1, .04, 'lowpass'); tone(560, t + .08, .08, .018, 'triangle'); } },
  back() { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; noise(ac, t, .12, 1200, .8, .03, 'bandpass', .8); },
  tab() { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; noise(ac, t, .07, 2000, 1, .03, 'bandpass', 1.2); },
  tap() { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; noise(ac, t, .04, 600, 1, .04, 'lowpass'); },
  sort() { if (!bagSnd.ok()) return; const ac = audio(), t = ac.currentTime; for (let i = 0; i < 6; i++) { noise(ac, t + i * .045, .05, 380 + i * 60, 1, .045, 'lowpass'); } noise(ac, t, .3, 1600, .7, .03, 'bandpass', .9); tone(880, t + .3, .1, .022, 'triangle'); tone(1320, t + .36, .12, .018, 'triangle'); },
};

/* ---------- 拖曳：滑鼠按住拖一點點就拿起來；觸控長按 0.26 秒才拿起來（短按＝選取、滑動＝捲動） ----------
   拿起來：格子留下一個布凹痕，東西放大、帶陰影、跟著手指晃；放下：飛進新格子、彈一下，原本那格的東西換回來（也是滑過去）。
   背包裡的格子之間（含腰帶的 1～9）都可以拖；沒開介面時，畫面下方的快捷列也可以長按拖曳排列。 */
const bagSlotEl = (t, hud) => t && t.closest ? t.closest(hud ? '#hotbar .slot[data-i]' : '#p-inv .rx-slot[data-i]') : null;
addEventListener('pointerdown', e => {
  if (BAGD.st || (e.pointerType === 'mouse' && e.button !== 0)) return;
  let el = bagSlotEl(e.target, false), hud = false;
  if (!el) { el = bagSlotEl(e.target, true); hud = true; }
  if (!el || typeof GUI === 'undefined' || (hud ? GUI.kind : GUI.kind !== 'inv' || tab !== 'inv')) return;
  const i = +el.dataset.i; if (!bagItems()[i]) return;
  const touch = e.pointerType !== 'mouse';
  BAGD.st = { i, el, hud, id: e.pointerId, touch, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, on: false, over: -1, vx: 0, px: e.clientX, tilt: 0, raf: 0,
    t: touch ? setTimeout(() => { if (BAGD.st && !BAGD.st.on) bagDragStart(); }, 260) : 0 };
  if (touch) el.classList.add('bag-press');
}, true);
addEventListener('pointermove', e => {
  const s = BAGD.st; if (!s || e.pointerId !== s.id) return; s.x = e.clientX; s.y = e.clientY;
  if (!s.on) { const d = Math.hypot(s.x - s.x0, s.y - s.y0); if (s.touch ? d > 10 : d > 6) { if (s.touch) bagDragClear(); else bagDragStart(); } return; }
  if (!s.raf) s.raf = requestAnimationFrame(bagDragMove);
}, true);
addEventListener('pointerup', e => { const s = BAGD.st; if (!s || e.pointerId !== s.id) return; if (s.on) { s.x = e.clientX; s.y = e.clientY; bagDragTarget(); bagDrop(); } else bagDragClear(); }, true);
addEventListener('pointercancel', e => { const s = BAGD.st; if (!s || e.pointerId !== s.id) return; if (s.on) bagDragBack(); else bagDragClear(); }, true);
// 拿起來之後手指移動不捲動背包：非 passive 的 touchmove 只掛在背包（#gui）和快捷列（#hotbar）上，
// 不掛在整個視窗（那樣全頁的觸控捲動都要等主執行緒，手帳、商店清單滑起來會慢半拍）
const bagHooked = new WeakSet();
function bagTouchHook() {
  let n = 0;
  for (const id of ['gui', 'hotbar']) {
    const el = document.getElementById(id); if (!el) continue; n++;
    if (bagHooked.has(el)) continue; bagHooked.add(el);
    el.addEventListener('touchmove', e => { if (BAGD.st && BAGD.st.on) e.preventDefault(); }, { passive: false });
  }
  return n === 2;
}
if (!bagTouchHook()) addEventListener('DOMContentLoaded', bagTouchHook, { once: true });
addEventListener('contextmenu', e => { if (BAGD.st) e.preventDefault(); }, true);
// 拖完放開的那一下不算點擊（不會選到格子、也不會關掉背包）
addEventListener('click', e => { if (performance.now() - BAG.eatT < 350) { e.stopPropagation(); e.preventDefault(); BAG.eatT = 0; } }, true);
// 點背包外面（上面的世界）＝把背包收起來
addEventListener('click', e => { if (typeof GUI !== 'undefined' && GUI.kind === 'inv' && e.target && e.target.id === 'gui') closeGui(); });

function bagDragClear() { const s = BAGD.st; if (!s) return; clearTimeout(s.t); if (s.raf) cancelAnimationFrame(s.raf); s.el.classList.remove('bag-press', 'bag-lift'); BAGD.st = null; document.documentElement.classList.remove('bag-dragging'); bagOver(-1); }
function bagDragStart() {
  const s = BAGD.st; if (!s || s.on) return; clearTimeout(s.t); s.on = true; s.el.classList.remove('bag-press');
  // 拿起來的那個掛在 #hud／#gui 底下（不放進快捷列或格子裡：那裡每秒可能整個重畫）
  const r = s.el.getBoundingClientRect(), host = document.getElementById(s.hud ? 'hud' : 'gui');
  const g = document.createElement('div'); g.className = (s.hud ? 'slot hud-ghost' : 'rx-slot') + ' bag-ghost'; g.setAttribute('aria-hidden', 'true');
  g.innerHTML = s.el.innerHTML; g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; host.appendChild(g);
  const o = g.getBoundingClientRect(); s.cx = o.left; s.cy = o.top; // 外層有 transform 時 position:fixed 的原點不是視窗左上角：量一次扣掉
  s.g = g; s.w = r.width; s.h = r.height; s.dx = s.x0 - (r.left + r.width / 2); s.dy = s.y0 - (r.top + r.height / 2);
  s.el.classList.add('bag-lift'); document.documentElement.classList.add('bag-dragging');
  bagSnd.lift(); if (s.touch && navigator.vibrate) try { navigator.vibrate(12); } catch (e) { }
  bagDragMove();
}
function bagDragMove() {
  const s = BAGD.st; if (!s || !s.on) return; s.raf = 0;
  s.vx = s.vx * .6 + (s.x - s.px) * .4; s.px = s.x; s.tilt += (clamp(s.vx * 1.2, -14, 14) - s.tilt) * .35; // 跟著手的速度晃（像提著一個軟軟的東西）
  const x = s.x - s.w / 2 - s.cx - s.dx * .4, y = s.y - s.h / 2 - s.cy - s.dy * .4 - (s.touch ? 26 : 4); // 觸控時舉在手指上面一點，不會被手指蓋住
  s.g.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${(s.tilt - 3).toFixed(1)}deg) scale(1.18)`;
  bagDragTarget(); const edge = bagEdgeScroll();
  // 只從這裡排下一格（一格最多一次）：還在晃、或停在上下緣要繼續捲
  if ((Math.abs(s.vx) > .2 || Math.abs(s.tilt) > .3 || edge) && !s.raf) s.raf = requestAnimationFrame(bagDragMove);
}
function bagDragTarget() {
  const s = BAGD.st; if (!s) return;
  if (s.touch && !s.moved && Math.hypot(s.x - s.x0, s.y - s.y0) >= 10) s.moved = true; // 長按後原地放開＝放回去（不會換到上面那格）
  let y = s.y - (s.touch && s.moved ? 26 : 0);
  if (s.hud) {
    // 畫面下方的快捷列很矮：手指在那一排附近（上下各留一點）就只看 x 挑格子（格子之間的縫也算最近那格），不會因為判定點舉高了一點就落空
    const hb = document.getElementById('hotbar'), r = hb && hb.getBoundingClientRect();
    if (!r || s.y < r.top - 56 || s.y > r.bottom + 40 || s.x < r.left - 20 || s.x > r.right + 20) return bagOver(-1);
    let best = -1, bd = 1e9;
    hb.querySelectorAll('.slot[data-i]').forEach(el => { const q = el.getBoundingClientRect(), d = Math.abs(q.left + q.width / 2 - s.x); if (d < bd) { bd = d; best = +el.dataset.i; } });
    return bagOver(best);
  }
  const t = bagSlotEl(document.elementFromPoint(s.x, y), false);
  bagOver(t ? +t.dataset.i : -1);
}
function bagOver(i) {
  const s = BAGD.st; if (s) s.over = i;
  document.querySelectorAll('.bag-over').forEach(el => { if (+el.dataset.i !== i) el.classList.remove('bag-over'); });
  if (i < 0 || !s) return; const el = document.querySelector(`${s.hud ? '#hotbar .slot' : '#p-inv .rx-slot'}[data-i="${i}"]`); if (el && i !== s.i) el.classList.add('bag-over');
}
// 拖到背包內頁的上下緣：慢慢捲動（東西多、背包要往下翻的時候）
function bagEdgeScroll() {
  // 背包下緣在畫面外：用看得到的下緣算。停在邊緣 0.35 秒才開始捲（只是要放進最下面那排的時候不會捲走）
  const s = BAGD.st; if (!s || s.hud) return false; const b = document.getElementById('gbody'); if (!b || b.scrollHeight <= b.clientHeight + 2) return false;
  const r = b.getBoundingClientRect(), top = Math.max(r.top, 0), bot = Math.min(r.bottom, innerHeight), m = 30;
  const v = s.y < top + m ? -(top + m - s.y) : s.y > bot - m ? s.y - (bot - m) : 0, now = performance.now();
  if (!v) { s.edgeT = 0; return false; } if (!s.edgeT) s.edgeT = now;
  if (now - s.edgeT > 350) b.scrollTop += clamp(v * .3, -10, 10);
  return true; // 還在邊緣：bagDragMove 會排下一格繼續捲（這裡不自己排，免得一格跑好幾次）
}
function bagSlotAt(hud, i) { return document.querySelector(`${hud ? '#hotbar .slot' : '#p-inv .rx-slot'}[data-i="${i}"]`); }
// 放下：飛進目標格子；原本在目標格的東西（有的話）滑回拿起來的那一格
function bagDrop() {
  const s = BAGD.st, t = s.over; if (t < 0 || t === s.i || (s.touch && !s.moved)) return bagDragBack();
  const before = bagRects(), swapK = S.bag[t], ok = bagMove(s.i, t); if (!ok) return bagDragBack();
  BAG.eatT = performance.now();
  const el = bagSlotAt(s.hud, t), g = s.g; bagDragClear();
  if (swapK && !s.hud) bagFlip(before, 0, [swapK]);
  else if (swapK && s.hud) { const o = bagSlotAt(true, s.i); if (o && o.animate && !RM()) o.animate([{ transform: 'scale(.7)', opacity: .4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-out' }); }
  bagSnd.drop(!!swapK);
  if (!el || !g.animate || RM()) { g.remove(); bagLand(el); return; }
  el.classList.add('bag-wait'); const r = el.getBoundingClientRect(), x = r.left - s.cx, y = r.top - s.cy;
  const a = g.animate([{ transform: g.style.transform }, { transform: `translate3d(${x}px,${y}px,0) rotate(0deg) scale(1)` }], { duration: 150, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' });
  a.onfinish = () => { g.remove(); const e2 = bagSlotAt(s.hud, t); if (e2) { e2.classList.remove('bag-wait'); bagLand(e2); } };
  setTimeout(() => { if (g.isConnected) g.remove(); const e2 = bagSlotAt(s.hud, t); if (e2) e2.classList.remove('bag-wait'); }, 600);
}
function bagLand(el) { if (!el || RM()) return; el.classList.remove('bag-land'); void el.offsetWidth; el.classList.add('bag-land'); setTimeout(() => el.classList.remove('bag-land'), 420); }
// 沒放到格子上（或被取消）：飛回原本的格子
function bagDragBack() {
  const s = BAGD.st; if (!s) return; const g = s.g, el = s.el; BAG.eatT = s.on ? performance.now() : BAG.eatT; bagDragClear(); if (!g) return;
  bagSnd.back(); if (!g.animate || RM() || !el.isConnected) { g.remove(); return; }
  el.classList.add('bag-lift'); const r = el.getBoundingClientRect(), x = r.left - s.cx, y = r.top - s.cy;
  const a = g.animate([{ transform: g.style.transform }, { transform: `translate3d(${x}px,${y}px,0) rotate(0deg) scale(1)` }], { duration: 200, easing: 'cubic-bezier(.3,.8,.4,1)', fill: 'forwards' });
  a.onfinish = () => { g.remove(); el.classList.remove('bag-lift'); bagLand(el); };
  setTimeout(() => { if (g.isConnected) g.remove(); el.classList.remove('bag-lift'); }, 600);
}

/* ---------- 滑鼠停在格子上：說明小卡換成那一格（手機用點的） ---------- */
addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse' || BAGD.st || typeof GUI === 'undefined' || GUI.kind !== 'inv') return;
  const el = bagSlotEl(e.target, false), i = el && !el.classList.contains('empty') ? +el.dataset.i : -1;
  if (i === BAG.hov || (i < 0 && e.target.closest && e.target.closest('.bag-side, .bag-grid'))) return; // 經過格子之間的縫、空格，或移到吊牌上看說明：維持剛剛那一格（吊牌不會一直晃）
  BAG.hov = i; ui('inv');
});

/* ---------- 鍵盤：背包開著時，滑鼠指著（或選著）的東西按 1～9＝放進快捷列那一格；拖曳中 Esc＝放回去 ---------- */
addEventListener('keydown', e => {
  if (typeof GUI === 'undefined') return;
  if (BAGD.st && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (BAGD.st.on) bagDragBack(); else bagDragClear(); return; }
  if (GUI.kind !== 'inv' || tab !== 'inv' || e.repeat || !/^Digit[1-9]$/.test(e.code) || (e.target && e.target.tagName === 'INPUT')) return;
  const items = bagItems(), from = BAG.hov >= 0 && items[BAG.hov] ? BAG.hov : invSel != null && items[invSel] ? invSel : -1, to = +e.code.slice(5) - 1;
  if (from < 0 || from === to) return; e.preventDefault();
  const before = bagRects(), k = S.bag[from], k2 = S.bag[to];
  if (bagMove(from, to)) { bagFlip(before, 0, [k, k2].filter(Boolean)); bagSnd.drop(!!k2); }
}, true);

// 背包拿出來／收起來：每次打開都從「全部」那一層開始（讀完紙按 B 是直接翻到手帳）；聲音是布料＋扣環
addEventListener('slime:gui', e => {
  const d = e.detail || {}, was = BAG.kind;
  if (d.open) {
    BAG.kind = d.kind || '';
    if (d.kind === 'inv' && was !== 'inv') { BAG.f = typeof W !== 'undefined' && W.jrTo ? 'note' : 'all'; BAG.hov = -1; invSel = null; bagSnd.open(); } // 吊牌先給手上拿的那個（上次選的那格可能早就換了東西）
  } else { BAG.kind = ''; if (was === 'inv') bagSnd.close(); if (BAGD.st) bagDragClear(); document.querySelectorAll('.bag-ghost').forEach(g => g.remove()); }
});

// React（Inventory.tsx）讀的介面狀態與動作
window.SlimeBag = {
  get f() { return BAG.f; }, get hov() { return BAG.hov; }, get sort() { return bagSortOk(S.bagSort) ? S.bagSort : 'kind'; }, get pin() { return !!S.bagPin; },
  sorts: BAG_SORTS, pockets: BAG_POCKETS,
};
// 口袋、整理、排序方式、快捷列不動：按鈕帶 data-bag（不經過 game.js 的 data-act）
addEventListener('click', e => {
  const el = e.target && e.target.closest && e.target.closest('[data-bag]'); if (!el || typeof GUI === 'undefined' || GUI.kind !== 'inv') return;
  const a = el.dataset.bag, k = el.dataset.k;
  if (a === 'f') bagPocket(k);
  else if (a === 'sort') bagSort();
  else if (a === 'mode') { if (bagSortOk(k)) { S.bagSort = k; bagSort(k); } }
  else if (a === 'pin') { S.bagPin = !S.bagPin; bagSnd.tap(); ui('inv'); bagSave(); }
});

'use client';
/* 大地圖：按 M（觸控：點小地圖）從小地圖的位置攤開的一張手繪地圖；M／Esc／點外面收回，世界照樣在動。
   開關、記號的資料在 public/game/minimap.js（window.SlimeMap）；這裡畫紙、拖曳、縮放。
   - 地圖本身是以前筆記本地圖頁的那一面（NoteMap.tsx 的 ValleySheet／SkySheet／MapSheet：淡彩、貼紙、地名、鉛筆圈、小秘密、走過幾成、空島那一面），
     另外多一面「大城市」（街道與店家）；上緣的索引貼換面，攤開時是自己所在的那一面
   - 拖曳移動、滾輪（觸控：兩指）縮放、雙擊放大；角落的小按鈕：放大、縮小、看全區、找自己、找目標。鍵盤：＋／－、0 看全區、C 找自己、G 找目標、方向鍵移動
   - 地圖上的記號：目前目標（紅旗）、其他玩家（彩色圓點）、計程車站、熱氣球站；圖例下面是目標與小地圖的設定（北朝上、顯示小地圖）
   排版：紙的大小跟著畫面（手機橫拿時圖例窄一點）；地圖照實際寬度排字（MapSheet 的 layout），放大時字不跟著變大，只是看得到更多細節 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { G, type MapView } from './game';
import { KeyMe, MapSheet, SkySheet, STAR, ValleySheet, ZC, type BigProps, type Box, type OverCtx } from './NoteMap';
import { isleData, skyMapDraw, type IsleMapData } from './IslePages';

type Face = 'valley' | 'isle' | 'city';
type Mark = { id: string; k: 'goal' | 'pl' | 'taxi' | 'balloon'; n: string; c?: string; x: number; y: number };
type Goal = { t: string; d: string; m: number | null; w: string } | null; // m：距離（公尺；目標不在同一個地方時是 null）；w：目標在哪裡（「在月光谷」…）
type SlimeMap = {
  big: boolean; seq: number; face: Face; north: boolean; hide: boolean; touch: boolean; here: Face;
  faces: () => Face[]; marks: (f: Face) => Mark[]; goal: () => Goal; city: () => MapView; cityDraw: (c: HTMLCanvasElement) => void;
  open: (f?: Face) => void; close: () => void; setFace: (f: Face) => void; setNorth: (v: boolean) => void; setHide: (v: boolean) => void;
};
declare global {
  interface Window { SlimeMap?: SlimeMap; SlimeSkyPaper?: (cv: HTMLCanvasElement) => boolean | null }
}

// 小地圖在空島上時借用筆記本空島頁的畫法（IslePages.tsx 的 skyMapDraw，範圍 x、z −72～72 m，畫布寬 864＝每公尺 6 px）
if (typeof window !== 'undefined') {
  window.SlimeSkyPaper = (cv) => {
    const d = isleData<IsleMapData>('core:map'); if (!d || !Array.isArray(d.isles) || !Array.isArray(d.bridges)) return null;
    skyMapDraw(cv, d, G()?.isleSt || 0); return true;
  };
}

const FACE_T: Record<Face, string> = { valley: '月光谷', isle: '空島', city: '大城市' };
const ASPECT: Record<Face, number> = { valley: 344 / 264, isle: 144 / 132, city: 184 / 92 }; // 各面地圖的寬高比（map.js 的 NMAP、IslePages.tsx 的 SKY_VIEW、minimap.js 的 MM_CITY）
const ZMAX = 5;
const cl = (a: number, v: number, b: number) => Math.min(b, Math.max(a, v));

// 小圖（24×24）：計程車、熱氣球（和小地圖 minimap.js 的 MM_ART 同一套）；大城市的店家
// 角落小按鈕的圖示（直拿的手機只顯示圖示）：看全區（四個角）、找我（鉛筆圈＋箭頭）、找目標（小紅旗）
const IC_FIT = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const IC_ME = <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#c2410c" strokeWidth="2" /><path d="M12 6.8l3.4 8-3.4-2-3.4 2z" fill="#2b2f3a" /></svg>;
const IC_GOAL = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V4" stroke="#5b4636" strokeWidth="2.2" strokeLinecap="round" /><path d="M7.6 4.2c4.4-.8 7 .6 10.6.2-1.4 2.4-1.4 4.2 0 6.8-3.6.5-6.2-.9-10.6-.1z" fill="#dc2626" /></svg>;
const TAXI = <><path d="M10 5.6h4v2.6h-4z" fill="#fde047" /><path d="M3.6 15l1.7-4.9c.3-.9 1.1-1.5 2-1.5h9.4c.9 0 1.7.6 2 1.5l1.7 4.9V18H3.6z" fill="#facc15" /><path d="M7.2 13.4l1-3.2h7.6l1 3.2z" fill="#334155" /><circle cx="7.3" cy="18.6" r="1.7" fill="#1f2937" /><circle cx="16.7" cy="18.6" r="1.7" fill="#1f2937" /></>;
const BALLOON = <><path d="M12 2.4c4.3 0 7 3 7 6.7 0 3.5-3.4 5.9-4.9 8.3H9.9C8.4 15 5 12.6 5 9.1c0-3.7 2.7-6.7 7-6.7z" fill="#fb7185" /><path d="M12 2.4c-1.7 2-2.4 4.4-2.4 6.9 0 3 .6 5.6 1 8.1h2.8c.4-2.5 1-5.1 1-8.1 0-2.5-.7-4.9-2.4-6.9z" fill="#fde68a" /><path d="M9.6 17.4l.6 2.2M14.4 17.4l-.6 2.2" stroke="#78350f" strokeWidth="1.1" /><path d="M9.6 19.4h4.8V22H9.6z" fill="#a16207" /></>;
const CITY_ART: Record<string, ReactNode> = {
  mach: <><circle cx="12" cy="12" r="6.2" fill="#94a3b8" /><path d="M10.8 3h2.4v4h-2.4zM10.8 17h2.4v4h-2.4zM3 10.8h4v2.4H3zM17 10.8h4v2.4h-4z" fill="#94a3b8" /><path d="M10.8 3h2.4v4h-2.4zM10.8 17h2.4v4h-2.4zM3 10.8h4v2.4H3zM17 10.8h4v2.4h-4z" fill="#94a3b8" transform="rotate(45 12 12)" /><circle cx="12" cy="12" r="2.4" fill="#fffdf6" /></>,
  mall: <><path d="M5.5 9h13l-1.2 11.5H6.7z" fill="#34d399" /><path d="M9 9V7.2a3 3 0 0 1 6 0V9" fill="none" stroke="#0f766e" strokeWidth="1.6" strokeLinecap="round" /><path d="M5.5 9h13l-.2 2H5.7z" fill="#10b981" /></>,
  gear: <><path d="M9 5.5h6l1 2H8z" fill="#7c3aed" /><path d="M3.5 7.5h17v11h-17z" fill="#a78bfa" /><circle cx="12" cy="13" r="3.8" fill="#1f1b2e" /><circle cx="12" cy="13" r="1.6" fill="#f472b6" /></>,
  arms: <><path d="M20.5 3.5v3l-9 9-3-3 9-9z" fill="#cbd5e1" /><path d="M12.3 13.2l-1.5 1.5" stroke="#94a3b8" strokeWidth="1" /><path d="M5.6 12.4l6 6-1.4 1.4-6-6z" fill="#a16207" /><path d="M6.2 16.3l1.5 1.5-3 3-1.5-1.5z" fill="#78350f" /></>,
  hosp: <><path d="M4 5h16v15H4z" fill="#f8fafc" /><path d="M10 7.5h4v4h4v4h-4v4h-4v-4H6v-4h4z" fill="#ef4444" /></>,
  taxi: TAXI,
  tunnel: <><path d="M4.5 20v-6.5a7.5 7.5 0 0 1 15 0V20z" fill="#7c739e" /><path d="M8.6 20v-5.2a3.4 3.4 0 0 1 6.8 0V20z" fill="#2e2848" /><path d="M3 20h18v1.6H3z" fill="#8a7b6e" /></>,
};
// 自己在空島上的位置（地圖寬高的百分比；範圍同 SKY_VIEW）
const skyMe = () => { const d = isleData<IsleMapData>('core:map'); return d?.me && d.me.on ? { x: ((d.me.x + 72) / 144) * 100, y: ((d.me.z + 72) / 132) * 100 } : null; };
// 目標旗的位置（px，相對目標那一點）：旗子插在目標上（目標就在某張貼紙上時，改插在貼紙的邊上，不蓋住貼紙），
// 紙籤寫在旗子的右上、左上、右下、左下，挑蓋到最少地名、貼紙、名字、鉛筆圈的那一個（MapSheet 的 layout 給已經占掉的框）
const area = (a: Box, b: Box) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
function goalPlace(x: number, y: number, label: string, c: OverCtx, more: Box[]) {
  const tw = label.length * 14.6 + 18, th = 22, R = c.sd / 2 + 3, on = c.stk.find((s) => Math.hypot(s.x - x, s.y - y) < R + 3);
  const anchors: [number, number][] = [[0, 0]];
  if (on) { const ox = on.x - x, oy = on.y - y, d = R * 0.72; anchors.unshift([ox + d, oy - d], [ox - d - 10, oy - d], [ox + R + 3, oy + 4], [ox - R - 16, oy + 4]); }
  const tags: [number, number][] = [[15, -36], [-10 - tw, -36], [13, 5], [-10 - tw, 5]], obst = [...c.obst, ...more], map: Box = { l: 2, t: 2, r: c.W - 2, b: c.H - 2 };
  let best = { dx: 0, dy: 0, l: 15, t: -36 }, bs = Infinity;
  anchors.forEach(([ax, ay], i) => tags.forEach(([tl, tt], j) => {
    const fx = x + ax, fy = y + ay, fb: Box = { l: fx - 7, t: fy - 27, r: fx + 17, b: fy + 1 }, tb: Box = { l: fx + tl, t: fy + tt, r: fx + tl + tw, b: fy + tt + th };
    let sc = (i + j) * 4 + (tw * th - area(tb, map)) * 3 + (24 * 28 - area(fb, map)) * 3; // 照順序偏好右上；跑出地圖外的部分加重扣分
    for (const o of obst) sc += area(fb, o) + area(tb, o) * 1.5;
    if (sc < bs) { bs = sc; best = { dx: ax, dy: ay, l: ax + tl, t: ay + tt }; }
  }));
  return best;
}
const FLAG = <svg viewBox="0 0 24 28" aria-hidden="true"><path d="M7 26V4" stroke="#5b4636" strokeWidth="2.2" strokeLinecap="round" /><path d="M7.6 4.2c5-.8 8 .6 12 .2-1.6 2.6-1.6 4.6 0 7.4-4 .5-7-.9-12-.1z" fill="#dc2626" stroke="#fffdf6" strokeWidth="1.4" strokeLinejoin="round" /></svg>;

// 大城市那一面（資料 minimap.js 的 bmCityView：店家貼紙、地名、鉛筆圈、找到的小秘密）
function CitySheet({ bm }: { bm: BigProps }) {
  const m = window.SlimeMap!, v = m.city();
  return (
    <MapSheet v={v} draw={(c) => m.cityDraw(c)} title="大城市" gateT="" aria="大城市的手繪地圖" art={CITY_ART} cls="city" {...bm}
      where={(at) => (v.me ? (at ? `我在${at}旁邊` : '我在這裡') : '我不在城裡')}
      side={(where) => (
        <>
          <h3 className="nb-h">我的地圖</h3>
          <p className="nm-pct"><span>大街上的</span> <b>{v.stickers.filter((s) => !['taxi', 'tunnel', 'hosp'].includes(s.kind)).length}</b> <span>間店</span></p>
          <ul className="nm-key">
            <li><KeyMe />{where}</li>
            <li><svg className="k k-st" viewBox="0 0 24 24" aria-hidden="true">{CITY_ART.mall}</svg>店家</li>
            <li><svg className="k k-st" viewBox="0 0 24 24" aria-hidden="true">{TAXI}</svg>計程車招呼站</li>
            <li><svg className="k k-st" viewBox="0 0 24 24" aria-hidden="true">{CITY_ART.tunnel}</svg>回月光谷的隧道</li>
            {v.eggT > 0 && <li><svg className="k k-egg" viewBox="0 0 20 20" aria-hidden="true"><path d={STAR} fill={ZC.city} /></svg>小秘密 {v.eggN}/{v.eggT}</li>}
          </ul>
          {bm.extra}
        </>
      )} />
  );
}

export default function BigMap() {
  const m = typeof window !== 'undefined' ? window.SlimeMap : undefined, g = G();
  const vp = useRef<HTMLDivElement | null>(null), ro = useRef<ResizeObserver | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [z, setZ] = useState(1);
  const want = useRef<{ fx: number; fy: number; cx: number; cy: number; z: number } | null>(null); // 縮放之後要讓地圖上的 (fx, fy)（0～1）落在框裡的 (cx, cy)
  const opened = useRef('');
  const ptr = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef<{ d: number; z: number } | null>(null), moved = useRef(0);

  const big = !!m?.big, seq = m?.seq ?? 0, touch = !!m?.touch;
  const faces = m ? m.faces() : (['valley'] as Face[]);
  const face: Face = m && faces.includes(m.face) ? m.face : 'valley';
  const asp = ASPECT[face], fitW = box.w > 0 && box.h > 0 ? Math.min(box.w, box.h * asp) : 0, mw = Math.round(fitW * z), mh = Math.round(mw / asp);
  const marks = m && big ? m.marks(face) : [];
  const goal = m ? m.goal() : null, goalMk = marks.find((k) => k.k === 'goal');
  const v = g?.mapView?.();

  // 框（可以拖曳的那一塊）掛上、換面時重新量大小
  const setVp = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect(); ro.current = null; vp.current = el; if (!el) return;
    const f = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    f(); ro.current = new ResizeObserver(f); ro.current.observe(el);
  }, []);
  const off = () => [Math.max(0, (box.w - mw) / 2), Math.max(0, (box.h - mh) / 2)];
  // 以框裡的 (cx, cy) 為中心縮放
  const zoomAt = (nz: number, cx: number, cy: number) => {
    const el = vp.current; if (!el || !mw) return; nz = cl(1, nz, ZMAX); if (Math.abs(nz - z) < 1e-3) return;
    const [ox, oy] = off(); want.current = { fx: (el.scrollLeft + cx - ox) / mw, fy: (el.scrollTop + cy - oy) / mh, cx, cy, z: nz }; setZ(nz);
  };
  // 把地圖上的某一點（百分比）移到框的正中間（順便換縮放）
  const centerOn = (p: { x: number; y: number } | null | undefined, nz = z) => {
    if (!p || !box.w) return; want.current = { fx: p.x / 100, fy: p.y / 100, cx: box.w / 2, cy: box.h / 2, z: cl(1, nz, ZMAX) };
    if (Math.abs(want.current.z - z) > 1e-3) setZ(want.current.z); else apply();
  };
  const meAt = () => (face === 'city' ? m?.city().me : face === 'isle' ? skyMe() : g?.isle ? null : v?.me) || null;
  const act = (a: string, dx = 0, dy = 0) => {
    const el = vp.current; if (!el) return;
    if (a === 'in') zoomAt(z * 1.45, box.w / 2, box.h / 2);
    else if (a === 'out') zoomAt(z / 1.45, box.w / 2, box.h / 2);
    else if (a === 'fit') centerOn({ x: 50, y: 50 }, 1);
    else if (a === 'me') centerOn(meAt(), Math.max(z, 1.6));
    else if (a === 'goal') centerOn(goalMk, Math.max(z, 1.6));
    else if (a === 'pan') el.scrollBy({ left: dx * box.w * 0.25, top: dy * box.h * 0.25, behavior: 'smooth' });
  };
  // 縮放後（或要置中時）把捲動位置對好：寬度要先變成新的縮放
  function apply() {
    const el = vp.current, w = want.current; if (!el || !w || !mw || Math.abs(w.z - z) > 1e-3) return;
    want.current = null; const [ox, oy] = off(); el.scrollLeft = w.fx * mw + ox - w.cx; el.scrollTop = w.fy * mh + oy - w.cy;
  }
  // 攤開、換面：鉛筆圈在正中間，放大一點（大城市整張看得到）
  useLayoutEffect(() => {
    if (!big || !fitW || !m) return; const key = `${seq}|${face}`; if (opened.current === key) return; opened.current = key;
    const z0 = face === 'city' ? 1 : touch ? 1.5 : 1.7, me = meAt();
    want.current = { fx: (me ? me.x : 50) / 100, fy: (me ? me.y : 50) / 100, cx: box.w / 2, cy: box.h / 2, z: me ? z0 : 1 }; setZ(want.current.z);
  });
  useLayoutEffect(apply);
  // 鍵盤（minimap.js 轉過來的 slime:bm）
  const actRef = useRef(act); actRef.current = act;
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent<{ a: string; dx?: number; dy?: number }>).detail; actRef.current(d.a, d.dx, d.dy); }; addEventListener('slime:bm', on); return () => removeEventListener('slime:bm', on); }, []);
  // 滾輪：滑鼠滾輪＝縮放；觸控板兩指滑＝移動、兩指捏＝縮放（ctrlKey）。要擋掉瀏覽器自己的縮放，所以用 passive: false 的原生監聽
  const wheelRef = useRef<(e: WheelEvent) => void>(() => { });
  wheelRef.current = (e: WheelEvent) => {
    const el = vp.current; if (!el) return; e.preventDefault(); const r = el.getBoundingClientRect();
    const zoom = e.ctrlKey || (e.deltaX === 0 && Math.abs(e.deltaY) >= 40) || e.deltaMode !== 0;
    if (zoom) zoomAt(z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top); else { el.scrollLeft += e.deltaX; el.scrollTop += e.deltaY; }
  };
  useEffect(() => { const el = vp.current; if (!el) return; const f = (e: WheelEvent) => wheelRef.current(e); el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); });

  if (!m || !g) return null;

  // 拖曳（一指或滑鼠左鍵）、兩指縮放
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = 0;
    if (ptr.current.size === 2) { const [a, b] = [...ptr.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z }; }
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = ptr.current.get(e.pointerId), el = vp.current; if (!p || !el) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptr.current.size === 1) {
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 4) { if (!el.hasPointerCapture(e.pointerId)) try { el.setPointerCapture(e.pointerId); } catch { /* 已經放開的指標（或程式送的事件）不能抓 */ } el.classList.add('drag'); el.scrollLeft -= dx; el.scrollTop -= dy; }
    } else if (ptr.current.size === 2 && pinch.current) {
      const [a, b] = [...ptr.current.values()], r = el.getBoundingClientRect();
      zoomAt((pinch.current.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    }
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => { ptr.current.delete(e.pointerId); if (ptr.current.size < 2) pinch.current = null; if (!ptr.current.size) vp.current?.classList.remove('drag'); };
  const dbl = (e: React.MouseEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); zoomAt(z * 1.8, e.clientX - r.left, e.clientY - r.top); };

  const wrap = (map: ReactNode) => (
    <div className={`bm-frame${z >= 2.4 ? ' near' : ''}`}>{/* near：放大到看得清楚時，計程車站、熱氣球站才寫名字（工坊旁邊三張貼紙擠在一起） */}
      <div ref={setVp} className="bm-view" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={dbl}>
        <div className="bm-pan" style={{ width: mw || undefined, height: mh || undefined }}>{map}</div>
      </div>
      <div className="bm-ctl" role="group" aria-label="地圖縮放">
        <button type="button" onClick={() => act('in')} disabled={z >= ZMAX - 1e-3} aria-label="放大">＋</button>
        <button type="button" onClick={() => act('out')} disabled={z <= 1.001} aria-label="縮小">－</button>
        <button type="button" className="w" onClick={() => act('fit')} aria-label="看全區">{IC_FIT}<span>全區</span></button>
        {meAt() && <button type="button" className="w" onClick={() => act('me')} aria-label="找我">{IC_ME}<span>找我</span></button>}
        {goalMk && <button type="button" className="w goal" onClick={() => act('goal')} aria-label="找目標">{IC_GOAL}<span>目標</span></button>}
      </div>
    </div>
  );
  // 疊在地圖上的記號：目標旗照排好的版面避開地名與貼紙（goalPlace），其他照百分比放
  const over = (c: OverCtx) => {
    const px = (k: Mark) => [(k.x / 100) * c.W, (k.y / 100) * c.H] as const;
    const more: Box[] = marks.filter((k) => k.k !== 'goal').map((k) => { const [x, y] = px(k); return { l: x - 14, t: y - 14, r: x + 14, b: y + 14 }; });
    return marks.map((k) => {
      const n = k.k === 'goal' && k.n.length > 14 ? k.n.slice(0, 13) + '…' : k.n, [gx, gy] = px(k), gp = k.k === 'goal' ? goalPlace(gx, gy, n, c, more) : null;
      return (
        <span key={k.id} className={`bm-mk ${k.k}${!gp && k.x > 72 ? ' end' : ''}`} title={k.n}
          style={{ left: `${k.x}%`, top: `${k.y}%`, '--c': k.c || '#38bdf8', ...(gp ? { '--dx': `${gp.dx}px`, '--dy': `${gp.dy}px` } : null) } as CSSProperties}>
          {k.k === 'goal' ? FLAG : k.k === 'pl' ? <i aria-hidden="true" /> : <svg viewBox="0 0 24 24" aria-hidden="true">{k.k === 'taxi' ? TAXI : BALLOON}</svg>}
          <b style={gp ? { left: gp.l, top: gp.t, right: 'auto' } : undefined}>{n}</b>
        </span>
      );
    });
  };
  // 拼回古地圖（海岸的主線，石台的 mapg）：找碎片、拼地圖的進度也記在地圖旁邊（拼好之後就不寫）
  const q = face === 'valley' ? g.qState?.() : null, frag = q && q.frags.length > 0 && q.map.some((r) => r !== 0) ? q.frags.length : 0;
  // 小地圖的設定（北朝上、顯示小地圖）：平常在圖例下面；矮的畫面（手機橫拿）圖例要捲動，改放在標題列「收起」旁邊（CSS 決定顯示哪一份）
  const opts = (cls: string, short: boolean) => (
    <div className={cls}>
      <button type="button" role="switch" aria-checked={m.north} aria-label="小地圖北朝上" className={m.north ? 'on' : ''} onClick={() => m.setNorth(!m.north)}><i aria-hidden="true" />{short ? '北朝上' : '小地圖北朝上'}</button>
      <button type="button" role="switch" aria-checked={!m.hide} aria-label="顯示小地圖" className={!m.hide ? 'on' : ''} onClick={() => m.setHide(!m.hide)}><i aria-hidden="true" />{short ? '小地圖' : '顯示小地圖'}</button>
    </div>
  );
  const extra = (
    <div className="bm-more">
      {frag > 0 && <p className="bm-frag">古地圖碎片 <b>{frag}/5</b>{frag >= 5 ? '：到古地圖石台拼回去' : ''}</p>}
      {goal && (
        <div className="bm-goal">
          <h4>目前目標</h4>
          <p>{goal.t}</p>
          {goal.m != null ? <small>{goal.m >= 1000 ? `${(goal.m / 1000).toFixed(1)} 公里` : `${goal.m} 公尺`}</small> : goal.w ? <small>{goal.w}</small> : null}
        </div>
      )}
      {opts('bm-opts', false)}
      <p className="nm-tip">{touch ? '拖曳移動、兩指縮放；點右上的「收起」或地圖外面收回。' : <>拖曳移動・滾輪縮放<br /><kbd>M</kbd> 或 <kbd>Esc</kbd> 收起</>}</p>
    </div>
  );
  const bm: BigProps = { wrap, over, extra, still: true, big: true };
  const sheet = face === 'isle' ? <SkySheet key="isle" seq={v?.seq ?? 0} bm={bm} /> : face === 'city' ? <CitySheet key="city" bm={bm} /> : v ? <ValleySheet key="valley" v={v} bm={bm} /> : null;
  return (
    <div className={`bm-sheet f-${face}${touch ? ' touch' : ''}`} aria-hidden={!big} role="dialog" aria-label="地圖">
      <div className="bm-paper">
        <i className="bm-crease" aria-hidden="true" />
        <header className="bm-head">
          {faces.length > 1 && (
            <nav className="bm-tabs" role="tablist" aria-label="地圖">
              {faces.map((f) => <button key={f} type="button" role="tab" aria-selected={f === face} className={`${f}${f === face ? ' on' : ''}`} onClick={() => m.setFace(f)}>{FACE_T[f]}</button>)}
            </nav>
          )}
          {opts('bm-opts bm-hopts', true)}
          <button type="button" className="bm-x" onClick={() => m.close()} aria-label="收起地圖">收起{!touch && <kbd>M</kbd>}</button>
        </header>
        <div className="bm-body">{sheet}</div>
      </div>
    </div>
  );
}

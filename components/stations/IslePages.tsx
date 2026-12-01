'use client';
/* ============================================================
   第 5 堂空島的介面（A8）：筆記本的空島頁、雲港任務板、博物館展台、留言簿、圖鑑的「博物館工程」、手帳的裝備與探索日誌、
   操作說明的「空島」一組、明信片與信上的空島插圖。設計見 drafts/ui.md 第 10 章；分工與資料合約見 docs/lesson5-impl-plan.md 2.16。

   資料：一律透過 SlimeGame.isleUi('<模組>:<鍵>') 讀「純 JSON」（計畫書 2.16），**不直接讀 S.sky**——存檔格式改了介面也不會壞。
     提供的模組還沒做好（回 null、或少了下面標「選用」的欄位）時每一頁都照預設畫得出來：沒有資料的那一塊不畫、不丟例外（2.4.1 的容忍規則）。
     「選用」欄位是 A8 多支援的：提供者給了就畫得更完整（交給主控的回報裡列了要誰補哪個欄位）。
   點擊：會改遊戲狀態的按鈕一律帶 data-act="isle" data-k="<模組>:<指令>:<參數>"，由 game.js 的點擊分派交給 isleCmd（H69）→ 模組的 cmd。
     這個檔案只改「畫面上的」狀態（翻到第幾頁、選了哪位朋友、放大哪一張單子），不碰存檔。
   代入感（使用者固定的偏好，計畫書 0.1-6）：
     - 任務板、展台、留言簿是世界裡的東西：對著它按 E，game.js 用現有的 face 模式把鏡頭推到那個面（GUIS 的 isleBoard／isleMus／isleBook，
       道具 cork／vitrine／isleBook），介面一開始貼在物件表面上再展開。這裡只畫內容：不在畫面中央跳卡片、不加 toast、不暫停世界。
     - 筆記本的空島頁＝Esc 筆記本「地圖」那一頁的另一面（NoteMap.tsx 上緣的兩張索引貼「月光谷｜空島」），人在空島上按 M 直接翻到空島；
       換面用筆記本本來的翻頁動畫（StationLayer 的 .st-flip），不硬切。
     - 字：紙類一律手寫字型 "Slime Hand"（app/sky.css 的 --hand）。別人寫的字（朋友的名字、留言）一律當文字節點放
       （React 的文字子節點＝textContent），這個檔案沒有任何 dangerouslySetInnerHTML。
       排版照 NoteMap.tsx 的避讓規則：字碰到東西就換邊、全部都碰到就不寫（不被擋、不被裁）；窄螢幕（< 560 px）改上下排或一次一頁。
   效能（計畫書 2.18）：全部是 DOM＋2D canvas，世界的繪製次數 +0。空島頁的畫布（864 × 792）只在「走過的格子、步數、到過的島、橋的段數」
     變了才重畫（簽名記在 canvas 的 data-sig）；任務板的小地圖用同一份畫法裁一小塊（192 × 128）。量測見 $SP/tests/ui.js。
   ============================================================ */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { G, pct, prodName, type Game, type MapView, type Product } from './game';
import { SlimeArt } from './Art';
import { GradeStamp } from './Items';
import { Exhibit } from './Museum';

/* ---------- 共用 ---------- */
type Pt = [number, number];
type SkySpecies = { id: string; sky?: string };
const SKY_ACC = '#c4b5fd'; // 空島的代表色（淡紫）：圖鑑分組、目標列、字卡同一個（ui.md 10.16-3）
// 讀一份介面資料：模組沒登記、回傳壞掉都當成沒有（null），不讓介面整頁掛掉
export function isleData<T>(k: string): T | null {
  try { const v = G()?.isleUi?.(k); return v == null ? null : (v as T); } catch { return null; }
}
const stOf = (g: Game) => g.isleSt || 0;
// 這位玩家看不看得到空島的介面：人在空島上（開發者傳送也算），或空島已經對一般玩家開放（ISLE_LIVE）而且到過雲港（st ≥ 1）
export const skyAvail = (g: Game) => !!g.isle || (!!g.isleLive && stOf(g) >= 1);
// 「今天」的日子（game.js 的 localDay：玩家時區的第幾天）→ 「11.29」
const dayStr = (d: number) => { if (!(d >= 0)) return ''; const t = new Date(d * 864e5); return `${t.getUTCMonth() + 1}.${t.getUTCDate()}`; };
const hashF = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return ((h >>> 0) % 1000) / 1000; };
// 這一頁的寬度（px）：版面要依實際寬度換（手機直拿、橫拿、桌機），只看 media query 不夠（筆記本的紙比畫面窄）
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null), [w, setW] = useState(0);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, w];
}
const NARROW = 560; // 窄於這個寬度（px）：任務板、展台改上下排，留言簿一次一頁（ui.md 10.8、10.9、10.10）

/* =====================================================================
   1. 筆記本的空島頁（手繪地圖；ui.md 10.2）
   資料 core:map（A0，sky.js 的 isleUi）＋選用欄位。畫法：雲海淡彩與波浪 → 每座島的鉛筆虛線外框、還沒修好的橋（灰虛線）→
   走過的格子才上色（島色淡彩＋往西北打光＋兩圈等高線＋墨線外框、修好的橋＝鉛筆實線加木板短橫、島上的步道＝棕色虛線、上升氣流＝藍色螺旋）。
   貼紙、島名、「雲海」、「往下・工坊」、鉛筆圈、小秘密的星星是疊在上面的 DOM，排版交給 NoteMap.tsx 的 layout（同一套避讓規則）。
   ===================================================================== */
export type IsleMapData = {
  bits: string; // 走過的格子：32×32 位元圖的 base64（S.sky.map，格式同 S.map）
  isles: { id: string; name: string; c: Pt; a: Pt; open: number; seen: boolean; of?: string }[]; // 中心、外框半軸（m）；of＝附屬於哪座島（選用：展望浮石 'n' 屬於雲港）
  bridges: { id: string; pts: Pt[]; done: boolean; seg?: number; n?: number; name?: string }[]; // 中心線轉折點；seg／n（選用）＝總段數／已經接上的段數
  me: { x: number; z: number; yaw: number; on: boolean } | null;
  grid?: { x0: number; z0: number; cell: number; n: number }; // 選用：走過格子的範圍（沒給＝SKY_GRID）
  drafts?: { id: string; c: Pt; r: number; on?: boolean }[]; // 選用：上升氣流（中心、觸發半徑；on＝醒著，通天風柱步 3 前是 false）
  eggs?: { id: string; name: string; x: number; z: number }[]; eggT?: number; // 選用：找到的空島小秘密（sky_ 彩蛋）、總數
  gate?: Pt; // 選用：下山跳台（「往下・工坊」的箭頭；沒給＝雲港北緣，map.md 2.9.1 的 P2）
};
const SKY_GRID = { x0: -72, z0: -72, cell: 4.5, n: 32 }; // 走過格子的範圍：照 sky.js 的 ISLE_MAPG（x、z ∈ [−72, 72] m、一格 4.5 m、32×32）；core:map 有 grid 時以它為準
const SKY_VIEW = { x0: -72, z0: -72, w: 144, h: 132, cw: 864, ch: 792 }; // 地圖範圍（m，北＝−z）與畫布（每公尺 6 px）：ui.md 表 10-1，涵蓋六座島、風暴台與展望浮石
const SKY_COL: Record<string, string> = { P: '#e7e5e4', n: '#e7e5e4', R: '#bbf7d0', W: '#fecdd3', B: '#99f6e4', S: '#cbd5e1', M: '#ddd6fe' }; // 島色（ui.md 10.2 畫法第 3 條）
const SKY_COL_CLEAR = '#e0f2fe'; // 風暴台放晴之後（步 6 完成，st ≥ 6）的顏色
const SKY_STORM_ST = 6, SKY_DOME_ST = 7, SKY_LIFT_ST = 3; // 風暴台放晴、穹頂蓋好、通天風柱醒來的步數（quest.md 6.2：步 6、步 7、步 3 完成）
const SKY_TRAIL = ['cliff', 'stair']; // ISLE_MAP.bridges 裡「同一座島上」的步道（崖壁步道、登頂石階）：畫成棕色虛線的小徑，不算橋
const SKY_BR_HW = 1.6; // 橋面半寬（m）：算「島橋格」時中心線左右各取這麼寬（雲橋可走寬 3.2 m，map.md 表 2-4）
const SKY_WALK_R = 1.05; // 走過的格子畫成多大的一團（格子邊長的倍數）：邊緣是一團一團的鉛筆淡彩，不是方格
const SKY_NEAR_LIFT = 9; // 通天風柱的貼紙：附近 9 m 內有走過的格子才貼（ui.md 10.2 的「那一格走過」）
// 每座島一張貼紙：種類（SKY_ART 的鍵）、名字預設寫在哪一邊（碰到東西 layout 會換邊）
const SKY_ST: Record<string, { kind: string; lb: string }> = { P: { kind: 'port', lb: 'r' }, R: { kind: 'ranch', lb: 'b' }, W: { kind: 'falls', lb: 'b' }, B: { kind: 'bells', lb: 'r' }, S: { kind: 'storm', lb: 'b' }, M: { kind: 'peak', lb: 'l' } };
const SKY_SEA_AT: Pt[] = [[-20, 55], [60, 20], [-66, 0]]; // 地名「雲海」可以寫的位置（照順序挑第一個什麼都不碰、底下全是雲海的）
const SKY_STAR = '#8b5cf6'; // 空島小秘密星星的顏色（ui.md 10.2：NoteMap 的 ZC.sky）

// 貼紙的小圖（24×24；ui.md 10.2 的 SVG）：雲港的熱氣球、牧場的雲、彩虹瀑布、風鈴、風暴台（放晴前後）、月光之巔（工棚／穹頂）、通天風柱
export const SKY_ART: Record<string, ReactNode> = {
  port: <><circle cx="12" cy="9" r="6.5" fill="#f87171" /><path d="M12 2.5v13" stroke="#fde68a" strokeWidth="1.6" /><path d="M8.5 13.5l2 4.5h3l2-4.5" fill="none" stroke="#8b5e3c" /><path d="M10 18h4v3h-4z" fill="#a16207" /></>,
  ranch: <path d="M6 17a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.5 3.5 0 0 1 17.5 17z" fill="#f8fafc" stroke="#a5b4fc" strokeWidth="1.2" />,
  falls: <><path d="M3 18a9 9 0 0 1 18 0" fill="none" stroke="#f87171" strokeWidth="2" /><path d="M5.5 18a6.5 6.5 0 0 1 13 0" fill="none" stroke="#facc15" strokeWidth="2" /><path d="M8 18a4 4 0 0 1 8 0" fill="none" stroke="#60a5fa" strokeWidth="2" /></>,
  bells: <><path d="M12 4a1.5 1.5 0 0 1 1.5 1.5c3 .8 4.5 3.5 4.5 7v3l1.5 2h-15L6 15.5v-3c0-3.5 1.5-6.2 4.5-7A1.5 1.5 0 0 1 12 4z" fill="#5eead4" /><circle cx="12" cy="19.5" r="1.6" fill="#fde68a" /></>,
  storm: <><path d="M6 14a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17.5 14z" fill="#94a3b8" /><path d="M12.5 14l-2.5 4h2.5l-1.5 4 4-5.5h-2.5l1.5-2.5z" fill="#fde047" /></>,
  stormC: <><path d="M6 14a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17.5 14z" fill="#f8fafc" stroke="#cbd5e1" /><circle cx="17" cy="6" r="3" fill="#fde047" /></>,
  peak: <><path d="M4 19l8-12 8 12z" fill="#fcd34d" /><path d="M12 7v12" stroke="#a16207" /></>,
  dome: <><path d="M5 20v-7a7 7 0 0 1 14 0v7z" fill="#e2e8f0" /><path d="M4 20h16v1.5H4z" fill="#a8a29e" /><circle cx="12" cy="6" r="1.4" fill="#fde68a" /></>,
  lift: <><path d="M12 20c-4 0-6-2-6-4.5S8 11 12 11s5 1.5 5 3.5-2 3-4 3" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" /><path d="M12 11V3M9.5 5.5L12 3l2.5 2.5" fill="none" stroke="#38bdf8" strokeWidth="1.6" /></>,
};

// 位元圖：base64（128 bytes）→ 32×32 的 0／1（同 map.js 的 nmDec；壞掉的字串當白紙）
const bitsCache = { s: '\u0000', b: new Uint8Array(1024) };
function walkBits(s: string, n: number) {
  if (bitsCache.s === s && bitsCache.b.length === n * n) return bitsCache.b;
  const b = new Uint8Array(n * n);
  try { const t = s ? atob(s) : ''; if (t.length * 8 >= n * n) for (let k = 0; k < n * n; k++) b[k] = (t.charCodeAt(k >> 3) >> (k & 7)) & 1; } catch { /* 壞掉的字串：白紙 */ }
  bitsCache.s = s; bitsCache.b = b; return b;
}
// 橋的中心線：轉折點之間用 Catmull-Rom 平滑（和 A1 建橋的曲線一致，計畫書附錄 A），每段取 8 點
function smooth(pts: Pt[]): Pt[] {
  if (pts.length < 3) return pts.slice();
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < 8; s++) {
      const t = s / 8, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)) as Pt);
    }
  }
  out.push(pts[pts.length - 1]); return out;
}
const segDist = (x: number, z: number, a: Pt, b: Pt) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
const inEll = (x: number, z: number, c: Pt, a: Pt) => ((x - c[0]) / a[0]) ** 2 + ((z - c[1]) / a[1]) ** 2 <= 1;
// 「島橋格」：每格 4×4 個取樣點有 ≥ 5 點落在島面或橋面上（照 map.js 的 nmWalk）；幾何沒變就不重算
const cellCache = { sig: '', c: new Uint8Array(0), tot: 0 };
function isleCells(d: IsleMapData, gr: typeof SKY_GRID) {
  const sig = JSON.stringify([gr, d.isles.map((i) => [i.c, i.a]), d.bridges.map((b) => b.pts)]);
  if (cellCache.sig === sig) return cellCache;
  const lines = d.bridges.map((b) => smooth(b.pts)), c = new Uint8Array(gr.n * gr.n); let tot = 0;
  for (let j = 0; j < gr.n; j++) for (let i = 0; i < gr.n; i++) {
    let k = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const x = gr.x0 + (i + (a + 0.5) / 4) * gr.cell, z = gr.z0 + (j + (b + 0.5) / 4) * gr.cell;
      if (d.isles.some((s) => inEll(x, z, s.c, s.a)) || lines.some((l) => l.some((p, q) => q > 0 && segDist(x, z, l[q - 1], p) <= SKY_BR_HW))) k++;
    }
    if (k >= 5) { c[j * gr.n + i] = 1; tot++; }
  }
  cellCache.sig = sig; cellCache.c = c; cellCache.tot = tot; return cellCache;
}
// 走過幾成：走過的島橋格 ÷ 全部島橋格（雲海格不算；雲橋沒修好的那幾格去不了，所以步 6 之後才可能 100%）
export function skyPct(d: IsleMapData | null) {
  if (!d) return 0; const gr = d.grid || SKY_GRID, cl = isleCells(d, gr), b = walkBits(d.bits, gr.n); let got = 0;
  for (let k = 0; k < cl.c.length; k++) if (cl.c[k] && b[k]) got++;
  return cl.tot ? Math.round((got / cl.tot) * 100) : 0;
}
// 給暫停選單（Pause.tsx，A0）用：「翻到空島地圖・走過 n%」
export const skyMapPct = () => skyPct(isleData<IsleMapData>('core:map'));
const walkedNear = (d: IsleMapData, x: number, z: number, r: number) => {
  const gr = d.grid || SKY_GRID, b = walkBits(d.bits, gr.n);
  for (let j = 0; j < gr.n; j++) for (let i = 0; i < gr.n; i++) if (b[j * gr.n + i] && Math.hypot(gr.x0 + (i + 0.5) * gr.cell - x, gr.z0 + (j + 0.5) * gr.cell - z) < r + gr.cell * 0.71) return true;
  return false;
};
const gateOf = (d: IsleMapData): Pt | null => { if (d.gate) return d.gate; const P = d.isles.find((i) => i.id === 'P'); return P ? [P.c[0] - 1.3, P.c[1] - P.a[1] - 1] : null; }; // 沒給：雲港北緣、碼頭棧橋旁（現在的座標正好是 map.md 的 P2 (14.7, 29.0)）

export type SkyView = MapView & { kind: 'isle'; riding: boolean; on: boolean; drafts: boolean };
// core:map → NoteMap.tsx 的 MapView（位置換成地圖寬高的百分比），貼紙、地名、鉛筆圈都照同一套 layout 排
export function skyMapView(d: IsleMapData, o: { seq: number; st: number; touch: boolean; riding: boolean }): SkyView {
  const V = SKY_VIEW, at = (x: number, z: number) => ({ x: ((x - V.x0) / V.w) * 100, y: ((z - V.z0) / V.h) * 100 });
  const stickers: MapView['stickers'] = [];
  for (const s of d.isles) {
    const def = SKY_ST[s.id]; if (!def || !s.seen) continue; // 沒到過的島只有虛線外框，沒有名字
    const kind = s.id === 'S' && o.st >= SKY_STORM_ST ? 'stormC' : s.id === 'M' && o.st >= SKY_DOME_ST ? 'dome' : def.kind;
    stickers.push({ id: s.id, kind, name: s.name, lb: def.lb, ...at(s.c[0], s.c[1]) });
  }
  const lift = d.drafts?.find((f) => f.id === 'U6');
  if (lift && o.st >= SKY_LIFT_ST && walkedNear(d, lift.c[0], lift.c[1], SKY_NEAR_LIFT)) stickers.push({ id: 'lift', kind: 'lift', name: '通天風柱', lb: 't', ...at(lift.c[0], lift.c[1]) });
  const P = d.isles.find((i) => i.id === 'P'), gp = gateOf(d);
  const gate = gp && (P?.seen || o.riding) ? at(gp[0], gp[1]) : null;
  // 「雲海」：字的底下不能有島（字約 2 個字寬、5 m 高，四周再留 2 m）
  const seaOK = ([x, z]: Pt) => !d.isles.some((s) => [[-7, -3], [7, -3], [-7, 3], [7, 3], [0, 0]].some(([dx, dz]) => inEll(x + dx, z + dz, s.c, [s.a[0] + 2, s.a[1] + 2])));
  const labels = [{ id: 'sea', t: '雲海', c: SKY_SEA_AT.filter(seaOK).map(([x, z]) => at(x, z)) }].filter((l) => l.c.length);
  const me = d.me && d.me.on ? { ...at(d.me.x, d.me.z), rot: (-d.me.yaw * 180) / Math.PI } : null;
  const eggs = (d.eggs || []).map((e) => ({ id: e.id, name: e.name, zone: 'sky', ...at(e.x, e.z) }));
  return {
    kind: 'isle', w: V.w, h: V.h, cw: V.cw, ch: V.ch, seq: o.seq, pct: skyPct(d), city: o.riding && !me, cave: false, touch: o.touch,
    me, gate, labels, stickers, eggs, eggN: eggs.length, eggT: d.eggT ?? eggs.length, lmN: stickers.length, lmT: Object.keys(SKY_ST).length + 1,
    riding: o.riding, on: !!d.me?.on, drafts: !!d.drafts?.length,
  };
}

// 在 ctx 上畫空島（整頁或裁一小塊）：view＝要畫的世界範圍（m），s＝每公尺幾 px
type DrawView = { x0: number; z0: number; w: number; h: number };
let SCRATCH: HTMLCanvasElement | null = null, MASK: HTMLCanvasElement | null = null;
const scratch = (c: HTMLCanvasElement | null, w: number, h: number) => { const v = c || document.createElement('canvas'); if (v.width !== w) v.width = w; if (v.height !== h) v.height = h; return v; };
function paintSky(ctx: CanvasRenderingContext2D, d: IsleMapData, st: number, vw: DrawView, s: number) {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = s / 6, X = (x: number) => (x - vw.x0) * s, Y = (z: number) => (z - vw.z0) * s; // k：線寬照整頁地圖（每公尺 6 px）等比
  const gr = d.grid || SKY_GRID, bits = walkBits(d.bits, gr.n);
  const ell = (c: CanvasRenderingContext2D, ce: Pt, a: Pt, f = 1) => { c.beginPath(); c.ellipse(X(ce[0]), Y(ce[1]), Math.max(.5, a[0] * s * f), Math.max(.5, a[1] * s * f), 0, 0, Math.PI * 2); };
  const line = (c: CanvasRenderingContext2D, p: Pt[]) => { c.beginPath(); p.forEach(([x, z], i) => (i ? c.lineTo(X(x), Y(z)) : c.moveTo(X(x), Y(z)))); };
  ctx.clearRect(0, 0, W, H);
  // 1. 雲海：整頁淡彩＋每 9 m 一條波浪鉛筆線（站在任何一座島上都看得到雲海，所以一開始就畫）
  ctx.fillStyle = 'rgba(238,242,255,.42)'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(148,163,184,.30)'; ctx.lineWidth = 1.5 * k; ctx.lineCap = 'round';
  for (let z = Math.ceil(vw.z0 / 9) * 9; z < vw.z0 + vw.h + 9; z += 9) {
    ctx.beginPath(); for (let x = vw.x0 - 2; x <= vw.x0 + vw.w + 2; x += 1.5) { const y = z + Math.sin(x / 2.1 + z * 0.7) * 0.7; x === vw.x0 - 2 ? ctx.moveTo(X(x), Y(y)) : ctx.lineTo(X(x), Y(y)); } ctx.stroke();
  }
  // 2. 外框：每座島的鉛筆虛線（從雲港看得到每一座島，所以先有輪廓）、每條橋的灰色虛線（還沒長出來的段）
  ctx.setLineDash([6 * k, 5 * k]); ctx.strokeStyle = 'rgba(93,104,128,.5)'; ctx.lineWidth = 1.8 * k;
  for (const i of d.isles) { ell(ctx, i.c, i.a); ctx.stroke(); }
  ctx.setLineDash([3.5 * k, 6 * k]); ctx.strokeStyle = 'rgba(148,163,184,.95)'; ctx.lineWidth = 3 * k;
  for (const b of d.bridges) if (!SKY_TRAIL.includes(b.id)) { line(ctx, smooth(b.pts)); ctx.stroke(); }
  ctx.setLineDash([]);
  // 3. 走過的範圍：先在離屏畫布畫好「全部走過的話」的樣子，再用走過的格子當遮罩
  const L = (SCRATCH = scratch(SCRATCH, W, H)), c = L.getContext('2d')!; c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
  for (const i of d.isles) {
    const col = i.id === 'S' && st >= SKY_STORM_ST ? SKY_COL_CLEAR : SKY_COL[i.id] || SKY_COL.P;
    ell(c, i.c, i.a); c.fillStyle = col; c.globalAlpha = 0.92; c.fill(); c.globalAlpha = 1;
    const g = c.createRadialGradient(X(i.c[0] - i.a[0] * 0.4), Y(i.c[1] - i.a[1] * 0.5), 0, X(i.c[0]), Y(i.c[1]), Math.max(i.a[0], i.a[1]) * s * 1.25); // 往西北打光（照 map.js 的淡彩）
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(34,49,79,.16)');
    ell(c, i.c, i.a); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(93,104,128,.34)'; c.lineWidth = 1.4 * k; // 兩圈等高線（往打光的方向偏一點，像山頂）
    for (const f of [0.68, 0.4]) { ell(c, [i.c[0] - i.a[0] * (1 - f) * 0.18, i.c[1] - i.a[1] * (1 - f) * 0.22], i.a, f); c.stroke(); }
    c.strokeStyle = 'rgba(61,72,99,.75)'; c.lineWidth = 2.2 * k; ell(c, i.c, i.a); c.stroke(); // 走過的島邊描上墨線
  }
  for (const b of d.bridges) {
    const p = smooth(b.pts);
    if (SKY_TRAIL.includes(b.id)) { if (!b.done) continue; c.setLineDash([7 * k, 6 * k]); c.strokeStyle = 'rgba(146,98,58,.85)'; c.lineWidth = 2.4 * k; line(c, p); c.stroke(); c.setLineDash([]); continue; } // 島上的小徑：棕色虛線
    let frac = b.done ? 1 : b.seg && b.n ? Math.max(0, Math.min(1, b.n / b.seg)) : 0; if (frac <= 0) continue;
    // 接上的段：從起點量到 frac 的長度，鉛筆實線＋每 2.4 m 一條木板短橫
    const seg: number[] = [0]; for (let q = 1; q < p.length; q++) seg.push(seg[q - 1] + Math.hypot(p[q][0] - p[q - 1][0], p[q][1] - p[q - 1][1]));
    const len = seg[seg.length - 1] * frac, part: Pt[] = [p[0]];
    for (let q = 1; q < p.length; q++) { if (seg[q] <= len) { part.push(p[q]); continue; } const t = (len - seg[q - 1]) / (seg[q] - seg[q - 1] || 1); part.push([p[q - 1][0] + (p[q][0] - p[q - 1][0]) * t, p[q - 1][1] + (p[q][1] - p[q - 1][1]) * t]); break; }
    c.strokeStyle = 'rgba(255,253,246,.95)'; c.lineWidth = 9 * k; c.lineCap = 'round'; line(c, part); c.stroke(); // 橋面（紙色，蓋掉底下的虛線）
    c.strokeStyle = 'rgba(61,72,99,.85)'; c.lineWidth = 2.2 * k; line(c, part); c.stroke();
    c.lineWidth = 1.6 * k; c.beginPath();
    for (let m = 1.2; m < len; m += 2.4) {
      let q = 1; while (q < seg.length - 1 && seg[q] < m) q++; const t = (m - seg[q - 1]) / (seg[q] - seg[q - 1] || 1);
      const x = p[q - 1][0] + (p[q][0] - p[q - 1][0]) * t, z = p[q - 1][1] + (p[q][1] - p[q - 1][1]) * t, dx = p[q][0] - p[q - 1][0], dz = p[q][1] - p[q - 1][1], dl = Math.hypot(dx, dz) || 1, nx = -dz / dl * 0.75, nz = dx / dl * 0.75;
      c.moveTo(X(x - nx), Y(z - nz)); c.lineTo(X(x + nx), Y(z + nz));
    }
    c.stroke();
  }
  for (const f of d.drafts || []) { // 上升氣流：藍色鉛筆螺旋（半徑＝觸發半徑；通天風柱醒來之前是一圈細虛線）
    const R = Math.max(7 * k, f.r * s), cx = X(f.c[0]), cy = Y(f.c[1]);
    c.strokeStyle = 'rgba(56,189,248,.85)'; c.lineWidth = 1.9 * k;
    if (f.on === false) { c.setLineDash([3 * k, 4 * k]); c.beginPath(); c.arc(cx, cy, R * 0.7, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); continue; }
    c.beginPath(); for (let t = 0; t <= Math.PI * 5; t += 0.2) { const r = (R * t) / (Math.PI * 5); t ? c.lineTo(cx + r * Math.cos(t), cy + r * Math.sin(t)) : c.moveTo(cx, cy); } c.stroke();
  }
  // 遮罩：走過的格子畫成一團一團（半徑約一格，邊緣有一點亂），只留下遮罩裡的部分
  const M = (MASK = scratch(MASK, W, H)), m = M.getContext('2d')!; m.clearRect(0, 0, W, H); m.fillStyle = '#000';
  for (let j = 0; j < gr.n; j++) for (let i = 0; i < gr.n; i++) {
    if (!bits[j * gr.n + i]) continue; const x = gr.x0 + (i + 0.5) * gr.cell, z = gr.z0 + (j + 0.5) * gr.cell;
    if (x < vw.x0 - gr.cell * 2 || x > vw.x0 + vw.w + gr.cell * 2 || z < vw.z0 - gr.cell * 2 || z > vw.z0 + vw.h + gr.cell * 2) continue;
    m.beginPath(); m.arc(X(x), Y(z), gr.cell * s * (SKY_WALK_R + (hashF(`${i},${j}`) - 0.5) * 0.3), 0, Math.PI * 2); m.fill();
  }
  c.globalCompositeOperation = 'destination-in'; c.drawImage(M, 0, 0); c.globalCompositeOperation = 'source-over';
  ctx.drawImage(L, 0, 0);
}
// 整頁的畫布：簽名（走過的格子、步數、到過的島、橋的段數、畫布大小）沒變就不重畫
export function skyMapDraw(cv: HTMLCanvasElement, d: IsleMapData, st: number) {
  const sig = JSON.stringify([d.bits, st, d.isles.map((i) => [i.id, i.c, i.a, i.seen ? 1 : 0]), d.bridges.map((b) => [b.id, b.done ? 1 : 0, b.n ?? -1]), (d.drafts || []).map((f) => f.on), cv.width, cv.height]);
  if (cv.dataset.sig === sig) return false;
  const ctx = cv.getContext('2d'); if (!ctx) return false;
  const t0 = performance.now();
  paintSky(ctx, d, st, SKY_VIEW, cv.width / SKY_VIEW.w);
  cv.dataset.sig = sig; cv.dataset.ms = (performance.now() - t0).toFixed(1); // 量測用（$SP/tests/ui.js 讀）
  return true;
}
// 圖例的小圖：修好的雲橋（實線加短橫）、還沒修好的雲橋（灰虛線）、上升氣流（藍螺旋）
export const KeyBridge = () => <svg className="k" viewBox="0 0 26 20" aria-hidden="true"><path d="M2 10h22" stroke="#fffdf6" strokeWidth="7" /><path d="M2 10h22" stroke="#3d4863" strokeWidth="2" /><path d="M6 6.5v7M12 6.5v7M18 6.5v7" stroke="#3d4863" strokeWidth="1.4" /></svg>;
export const KeyBroken = () => <svg className="k" viewBox="0 0 26 20" aria-hidden="true"><path d="M2 10h22" stroke="#94a3b8" strokeWidth="2.6" strokeDasharray="2.5 4" strokeLinecap="round" /></svg>;
export const KeyDraft = () => <svg className="k" viewBox="-13 -10 26 20" aria-hidden="true"><path d="M0 0c1-1 2.5 0 2 1.5S-1 4-2.5 2.5-3-2 .5-3 5.5-.5 5 2.5" fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" /></svg>;

// 任務板的小地圖：從同一份畫法裁出目的地附近 30 × 20 m，紅鉛筆打一個叉；那一帶還沒走過就只寫一行字（ui.md 10.8）
const MINI = { w: 30, h: 20, cw: 192, ch: 128 }; // 裁的範圍（m）、畫布（px；畫面上 96 × 64）
function IsleMini({ at }: { at: { x: number; z: number; n?: string } }) {
  const d = isleData<IsleMapData>('core:map'), cv = useRef<HTMLCanvasElement>(null), st = stOf(G());
  const seen = !!d && walkedNear(d, at.x, at.z, 10);
  useEffect(() => {
    const el = cv.current, ctx = el?.getContext('2d'); if (!el || !ctx || !d) return;
    paintSky(ctx, d, st, { x0: at.x - MINI.w / 2, z0: at.z - MINI.h / 2, w: MINI.w, h: MINI.h }, MINI.cw / MINI.w);
    const x = MINI.cw / 2, y = MINI.ch / 2; ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 4; ctx.lineCap = 'round'; // 紅鉛筆的叉
    ctx.beginPath(); ctx.moveTo(x - 9, y - 8); ctx.lineTo(x + 9, y + 9); ctx.moveTo(x + 8, y - 9); ctx.lineTo(x - 8, y + 8); ctx.stroke();
  });
  if (!d) return at.n ? <figure className="isle-where"><figcaption>{at.n}</figcaption></figure> : null;
  return (
    <figure className={`isle-where${seen ? '' : ' unseen'}`}>
      <canvas ref={cv} width={MINI.cw} height={MINI.ch} role="img" aria-label={at.n ? `在哪裡：${at.n}` : '在哪裡'} />
      {at.n && <figcaption>{at.n}</figcaption>}
    </figure>
  );
}

/* =====================================================================
   2. 工程單（任務板與手帳的探索日誌共用，ui.md 10.8）：標題、要放的東西（凝膠瓶剪影＋「雲朵 7/10」）、在哪裡（小地圖）、一行說明
   ===================================================================== */
export type IsleNeed = { t: string; ok?: boolean; n?: number; of?: number; sp?: string; c?: string; ic?: 'gel' | 'money' | 'fans' | 'check'; lock?: boolean };
export type IsleTask = { k: string; t: string; ok?: boolean; sub?: string; need?: IsleNeed[]; at?: { x: number; z: number; n?: string } };
// 要放的東西前面的小圖：凝膠瓶（種類的顏色）、錢、粉絲、打勾
function NeedIc({ n }: { n: IsleNeed }) {
  const g = G(), sp = n.sp ? g.SP[n.sp] : null, ic = n.ic || (sp || n.c ? 'gel' : /¥|營收|訂料/.test(n.t) ? 'money' : /粉絲/.test(n.t) ? 'fans' : 'check');
  if (ic === 'gel') return <svg className="isle-ic" viewBox="0 0 20 24" aria-hidden="true"><path d="M7 2h6v3l3 4v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9l3-4z" fill={sp?.color || n.c || '#e2e8f0'} stroke="#3d4863" strokeWidth="1.4" strokeLinejoin="round" /><path d="M7 5h6" stroke="#3d4863" strokeWidth="1.4" /><path d="M6.5 12c1 1.5 2.5 2 4 1.6" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity=".8" /></svg>;
  if (ic === 'money') return <svg className="isle-ic" viewBox="0 0 20 24" aria-hidden="true"><circle cx="10" cy="13" r="7.5" fill="#fde68a" stroke="#a16207" strokeWidth="1.4" /><path d="M7 9.5l3 3.5 3-3.5M10 13v5M7.5 14.5h5" fill="none" stroke="#a16207" strokeWidth="1.3" /></svg>;
  if (ic === 'fans') return <svg className="isle-ic" viewBox="0 0 20 24" aria-hidden="true"><path d="M10 20c-5-3.4-7.5-6.4-7.5-9.4A3.8 3.8 0 0 1 10 8.6a3.8 3.8 0 0 1 7.5 2c0 3-2.5 6-7.5 9.4z" fill="#fda4af" stroke="#be123c" strokeWidth="1.3" /></svg>;
  return <i className="rx-check" aria-hidden="true" />;
}
function NeedRow({ n }: { n: IsleNeed }) {
  const has = n.of != null && n.of > 0, v = Math.max(0, n.n || 0);
  if (n.lock) return <li className="lock"><svg className="isle-ic" viewBox="0 0 20 24" aria-hidden="true"><rect x="4" y="11" width="12" height="9" rx="2" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.3" /><path d="M7 11V8a3 3 0 0 1 6 0v3" fill="none" stroke="#64748b" strokeWidth="1.3" /></svg><span>？？？</span></li>;
  return (
    <li className={n.ok ? 'on' : ''}>
      <NeedIc n={n} /><span>{n.t}</span>
      {has && <em>{v.toLocaleString()}/{n.of!.toLocaleString()}</em>}
      {n.ok && <i className="isle-tick" aria-label="夠了" />}
      {has && <span className="rx-bar"><i style={{ width: `${Math.min(100, (v / n.of!) * 100)}%` }} /></span>}
    </li>
  );
}
export function IsleOrder({ task, compact, pin, onClick, big }: { task: IsleTask; compact?: boolean; pin?: 'red' | 'yellow'; onClick?: () => void; big?: boolean }) {
  const need = task.need || [], body = (
    <>
      {pin && <i className={`isle-pin ${pin}`} aria-hidden="true" />}
      <h4 className="isle-order-t">{task.t}</h4>
      {need.length > 0 && <ul className="isle-need">{need.map((n, i) => <NeedRow key={i} n={n} />)}</ul>}
      {!compact && task.at && <IsleMini at={task.at} />}
      {task.sub && <p className="isle-order-d">{task.sub}</p>}
      {task.ok && <span className="isle-stamp" aria-label="完成">完成</span>}
    </>
  );
  const cls = `isle-order${task.ok ? ' done' : ''}${compact ? ' compact' : ''}${big ? ' big' : ''}`;
  return onClick ? <button type="button" className={cls} onClick={onClick} aria-label={`${task.t}${task.ok ? '（完成）' : ''}`}>{body}</button> : <article className={cls}>{body}</article>;
}

/* =====================================================================
   3. 雲港任務板（GUIS.isleBoard，道具 cork；ui.md 10.8、quest.md 6.11.4）
   左 60%：這一步的工程單（開館之後換成今天的收藏家委託單）；右 40%：做完的單子疊在一起（縮小、交錯歪一點、最新的在最上面，最多 7 張）。
   做完的那張點一下放大到左邊看，再點一下放回。板子只負責「看」：沒有任何會改遊戲狀態的按鈕。窄於 560 px 時上下排。
   ===================================================================== */
export type IsleBoardData = {
  d?: string | number; // 一行說明（字串時畫在板子底下；計畫書 2.16 的 d 若是日子（數字）就不畫）
  tasks: IsleTask[]; // 工程單（照步驟的順序；ok＝做完了）
  pin?: number; // 選用：1＝這一步還沒看過板子（紅圖釘），0＝看過（黃圖釘）
  col?: IsleTask & { who?: string; c?: string }; // 選用：開館之後今天的收藏家委託單（誰、想要什麼、切法、最低等級）
  wk?: { t: string; n?: number; of?: number }; // 選用：本週輪展的海報（主題＋「5/8」）
};
const BOARD_DONE = 7; // 右邊最多疊幾張做完的單子
export function IsleBoard() {
  const d = isleData<IsleBoardData>('quest:board'), [ref, w] = useWidth<HTMLDivElement>(), [open, setOpen] = useState<string | null>(null);
  const tasks = Array.isArray(d?.tasks) ? d!.tasks.filter((t) => t && t.t) : [];
  const cur = tasks.find((t) => !t.ok) || null, done = tasks.filter((t) => t.ok).slice(-BOARD_DONE).reverse(); // 最新做完的在最上面
  const big = (open && done.find((t) => t.k === open)) || d?.col || cur;
  return (
    <div ref={ref} className={`isle-board${w && w < NARROW ? ' narrow' : ''}`}>
      {!big && !done.length ? <p className="isle-empty">板子上還沒有工程單。</p> : (
        <>
          <div className="isle-board-main">
            {big && <IsleOrder big task={big} pin={big === cur && !open ? (d?.pin ? 'red' : 'yellow') : undefined} onClick={open ? () => setOpen(null) : undefined} />}
            {open && <p className="isle-board-tip">再點一下放回去</p>}
          </div>
          {(done.length > 0 || d?.wk) && (
            <div className="isle-board-side">
              {d?.wk && <div className="isle-poster" style={{ '--r': '2.2deg' } as CSSProperties}><b>本週：{d.wk.t}</b>{d.wk.of != null && <span>{d.wk.n ?? 0}/{d.wk.of}</span>}</div>}
              <div className="isle-stack">
                {done.map((t, i) => (
                  <div key={t.k} className="isle-slip" style={{ '--r': `${((i % 2 ? 1 : -1) * (1.5 + hashF(t.k) * 2.5)).toFixed(1)}deg`, zIndex: BOARD_DONE - i } as CSSProperties}>
                    <IsleOrder compact task={t} onClick={() => setOpen(open === t.k ? null : t.k)} />
                  </div>
                ))}
              </div>
            </div>
          )}
          {typeof d?.d === 'string' && d.d && <p className="isle-board-d">{d.d}</p>}
        </>
      )}
    </div>
  );
}

/* =====================================================================
   4. 博物館的展台（GUIS.isleMus，道具 vitrine；ui.md 10.9、quest.md 6.10.1）
   對著哪一座就只處理那一座（at）：左邊是這座台座現在的作品（聚光燈、銅牌三行、等級章、「收回背包」），右邊是背包裡可以放的作品。
   點一件就放上去／點「收回背包」就收回：指令交給 A7b 博物館（museum:mus:put:<格>:<作品 id>、museum:mus:take:<格>），0.5 s 後收起介面，
   鏡頭退回時看見作品落在台座上（世界裡的回饋，不在介面裡演）。沒有 at（A7 還沒做好對準哪一座）時列出 9 格，點一格再挑。
   ===================================================================== */
export type IsleMusData = { at?: number; slots: { i: number; p: Product | null; name?: string }[]; pick: Product[]; fpm?: number; wk?: { t?: string; sp?: string[] } };
const MUS_MOON = 8; // 第 9 格（索引 8）是月光台（開館後「今晚的主角」，quest.md 6.10.2）
const musName = (i: number, n?: string) => n || (i === MUS_MOON ? '月光台' : `展台 ${i + 1}`);
// 銅牌的三行：「冰晶捏捏・星形」「酥脆 92%」「2026.11.29」（舊作品沒有製作日期就寫「很久以前」，quest.md 6.10.1）
const plaque = (g: Game, p: Product & { t?: number }) => {
  const cut = p.cut ? g.CUTS[p.cut] : null, t = p.t ? new Date(p.t) : null;
  return [`${prodName(g, p)}捏捏${cut ? `・${cut.n}` : ''}`, `酥脆 ${pct(g.effCrisp(p))}`, t ? `${t.getFullYear()}.${t.getMonth() + 1}.${t.getDate()}` : '很久以前'];
};
export function IsleMus() {
  const g = G(), d = isleData<IsleMusData>('museum:mus'), [ref, w] = useWidth<HTMLDivElement>(), [sel, setSel] = useState<number | null>(null);
  const slots = Array.isArray(d?.slots) ? d!.slots : [], pick = Array.isArray(d?.pick) ? d!.pick : [];
  const at = d?.at != null && slots[d.at] ? d.at : sel != null && slots[sel] ? sel : null, wk = new Set(d?.wk?.sp || []);
  if (!slots.length) return <div ref={ref} className="isle-mus"><p className="isle-empty">展台還在搭，過幾天再來。</p></div>;
  if (at == null) { // 沒有指定哪一座：9 格都列出來，點一格再挑
    return (
      <div ref={ref} className={`isle-mus all${w && w < NARROW ? ' narrow' : ''}`}>
        <p className="rx-note-line">點一座台座，看看上面的作品或擺一件上去。</p>
        <div className="rx-pedestals isle-ped9">
          {slots.map((s) => s.p
            ? <button key={s.i} type="button" className="isle-pedpick" onClick={() => setSel(s.i)} aria-label={`${musName(s.i, s.name)}：${prodName(g, s.p)}`}><Exhibit p={s.p} lines={plaque(g, s.p)} label={musName(s.i, s.name)} /></button>
            : <button key={s.i} type="button" className="isle-pedpick" onClick={() => setSel(s.i)}><div className="rx-exhibit empty"><span className="rx-stand" /><span className="rx-plaque">{musName(s.i, s.name)}・空著</span></div></button>)}
        </div>
      </div>
    );
  }
  const s = slots[at], name = musName(at, s.name);
  return (
    <div ref={ref} className={`isle-mus${w && w < NARROW ? ' narrow' : ''}`}>
      <section className="isle-mus-here" aria-label={name}>
        <h4 className="isle-mus-h">{name}{sel != null && d?.at == null && <button type="button" className="isle-mus-back" onClick={() => setSel(null)}>← 其他台座</button>}</h4>
        {s.p ? (
          <>
            <Exhibit p={s.p} lines={plaque(g, s.p)} />
            <button type="button" className="btn sm ghost isle-mus-take" data-act="isle" data-k={`museum:mus:take:${at}`}>收回背包</button>
          </>
        ) : <div className="rx-exhibit empty isle-mus-empty"><span className="rx-stand" /><span className="rx-plaque">空著</span></div>}
      </section>
      <section className="isle-mus-pick">
        <h4 className="isle-mus-h">從背包挑一件放上來{s.p ? <small>（會換下現在這件）</small> : null}</h4>
        {pick.length ? (
          <div className="rx-tiles">
            {pick.map((p) => {
              const sp = g.SP[p.sp], cut = p.cut ? g.CUTS[p.cut] : null; if (!sp) return null;
              return (
                <button key={p.id} type="button" className="rx-tile" data-act="isle" data-k={`museum:mus:put:${at}:${p.id}`}>
                  <SlimeArt kind="prod" color={sp.color} color2={sp.color2} cut={p.cut} size={52} />
                  <span className="rx-tile-body"><b>{prodName(g, p)}{cut && <small style={{ color: cut.col }}> {cut.n}</small>}</b><span>酥脆 {pct(g.effCrisp(p))} · 耐久 {Math.round(p.dur)}%</span><span>{p.deco.length ? `裝飾 ${p.deco.length}` : '無裝飾'}</span></span>
                  <GradeStamp p={p} />
                  {wk.has(p.sp) && <em className="isle-wk">本週</em>}
                </button>
              );
            })}
          </div>
        ) : <p className="isle-empty">背包裡沒有捏捏。回工坊做一個吧。</p>}
      </section>
      {d?.fpm != null && d.fpm > 0 && <p className="isle-mus-foot">展出中的作品每分鐘約 <b>+{d.fpm.toFixed(1)}</b> 粉絲</p>}
    </div>
  );
}

/* =====================================================================
   5. 留言簿（GUIS.isleBook，道具 isleBook：攤開的一本簿子；ui.md 10.10、quest.md 7.8）
   左右兩頁、每頁 3 筆（名字＝簽名的人的顏色、句子、日期「11.29」；居民的名字旁多一個小圓章）；打開時停在最新的那一頁。
   翻頁：左下「← 前一頁」、右下「後一頁 →」、中間「p.3/4」。窄於 560 px 一次一頁。
   替朋友簽名：A7 給 friends（你的世界裡、留言簿 10 m 內的朋友，最多 2 位）時，右頁最底下多一條「寫一句給朋友：」；點名字再點一句就送出
   （museum:book:sign:<句子>:<朋友 id>）。8 句固定句子，不開放自由輸入。名字一律當文字放（朋友改名成 <b>x</b> 也照字面顯示）。
   ===================================================================== */
export type IsleBookData = { list: { n: string; c?: string; w: number; d?: number; npc?: boolean | string }[]; lines: string[]; friends?: { id: string; n: string; c?: string; done?: boolean }[] };
const BOOK_PER = 3; // 每頁幾筆（世界裡兩頁各寫 3 個最新的名字，介面裡同一個分頁法）
const safeCol = (c?: string) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#3d4863'); // 顏色只收 #rrggbb（存檔清過，這裡再擋一次）
export function IsleBook() {
  const d = isleData<IsleBookData>('museum:book'), [ref, w] = useWidth<HTMLDivElement>();
  const list = Array.isArray(d?.list) ? d!.list : [], lines = Array.isArray(d?.lines) ? d!.lines : [], one = w > 0 && w < NARROW, per = one ? 1 : 2;
  const pages: (typeof list)[] = []; for (let i = 0; i < Math.max(1, list.length); i += BOOK_PER) pages.push(list.slice(i, i + BOOK_PER));
  const spreads = Math.max(1, Math.ceil(pages.length / per)), [sp, setSp] = useState<number | null>(null), [fr, setFr] = useState<string | null>(null);
  const cur = sp == null ? spreads - 1 : Math.min(sp, spreads - 1); // 打開時停在最新的那一頁
  const friends = (d?.friends || []).slice(0, 2), pick = friends.find((f) => f.id === fr) || (friends.length === 1 ? friends[0] : null);
  const page = (pi: number) => {
    const rows = pages[pi] || [];
    return (
      <div className={`isle-book-pg${pi % 2 ? ' r' : ' l'}`} key={pi}>
        {rows.length ? rows.map((e, i) => (
          <div className="isle-sig" key={i}>
            <b style={{ color: safeCol(e.c) }}>{String(e.n || '').slice(0, 12)}{e.npc ? <i className="isle-seal" style={{ background: safeCol(typeof e.npc === 'string' ? e.npc : e.c) }} aria-label="居民" /> : null}</b>
            <span>{lines[e.w] ?? ''}</span>
            {e.d != null && <small>{dayStr(e.d)}</small>}
          </div>
        )) : <p className="isle-book-none">{pi === 0 ? '還沒有人簽名。參觀的人會在這裡留下一句話。' : ''}</p>}
        <span className="isle-book-no" aria-hidden="true">{pi + 1}</span>
      </div>
    );
  };
  const shown = Array.from({ length: per }, (_, i) => cur * per + i); // 兩頁攤開時最後一攤的右頁可能是空白的一頁（照樣畫紙）
  return (
    <div ref={ref} className={`isle-book${one ? ' one' : ''}`}>
      <div className="isle-book-spread" key={cur}>
        {shown.map(page)}
        {!one && <i className="isle-book-gutter" aria-hidden="true" />}
        <i className="isle-quill" aria-hidden="true" />
      </div>
      <nav className="isle-book-nav" aria-label="翻頁">
        <button type="button" onClick={() => setSp(Math.max(0, cur - 1))} disabled={cur <= 0}>← 前一頁</button>
        <span>p.{cur + 1}/{spreads}</span>
        <button type="button" onClick={() => setSp(Math.min(spreads - 1, cur + 1))} disabled={cur >= spreads - 1}>後一頁 →</button>
      </nav>
      {friends.length > 0 && (
        <section className="isle-book-sign" aria-label="寫一句給朋友">
          <b>寫一句給朋友：</b>
          <span className="isle-book-fr">
            {friends.map((f) => (
              <button key={f.id} type="button" className={`isle-tape${pick?.id === f.id ? ' on' : ''}`} onClick={() => setFr(f.id)} aria-pressed={pick?.id === f.id} disabled={!!f.done} style={{ '--fc': safeCol(f.c) } as CSSProperties}>
                {String(f.n || '').slice(0, 12)}
              </button>
            ))}
          </span>
          {pick && (pick.done
            ? <p className="isle-book-done">簽好了：寫在 {String(pick.n || '').slice(0, 12)} 的留言簿</p>
            : <span className="isle-book-lines">{lines.slice(0, 8).map((t, i) => <button key={i} type="button" className="isle-slipbtn" data-act="isle" data-k={`museum:book:sign:${i}:${pick.id}`}>{t}</button>)}</span>)}
        </section>
      )}
    </div>
  );
}

/* =====================================================================
   6. 圖鑑頂端的「博物館工程」（ui.md 10.7；資料 quest:project）：isleLive 時取代夢想清單與「完成夢想」按鈕，唯讀
   四個階段（地基、展廳、穹頂、開館），每階段一個小標＋幾行條件；數字的那一行有進度條；目前在做的階段小標畫螢光筆、做完的蓋紅色「完工」章。
   還沒到空島的條件寫「？？？」加小鎖（lock）。
   ===================================================================== */
export type IsleProjData = { live?: boolean; lead?: string; rows: { k: string; name: string; done: boolean; need: IsleNeed[] }[] };
// 說明那一句：A7 給 lead 就用它；沒給就照步數換（ui.md 10.7）
const projLead = (st: number, all: boolean) => all ? '博物館開館了。門會一直開著。' : st >= 4 ? '奶奶的藍圖：在月光之巔蓋一座博物館。' : st >= 1 ? '雲港的人說，月光之巔上有一間舊工棚。' : '奶奶說，博物館要蓋在離月亮最近的地方。';
export function IsleProject({ d, fallback }: { d: IsleProjData | null; fallback: ReactNode }) {
  const g = G(), rows = Array.isArray(d?.rows) ? d!.rows : [];
  const all = rows.length > 0 && rows.every((r) => r.done), curI = rows.findIndex((r) => !r.done);
  return (
    <section className="rx-dream isle-proj">
      <div className="rx-dream-hd"><b>夢想清單</b><span>開設「夢想捏捏博物館」</span></div>
      <p className="rx-note-line">{d?.lead || projLead(stOf(g), all)}</p>
      {rows.length ? (
        <ol className="isle-proj-rows">
          {rows.map((r, i) => (
            <li key={r.k} className={`isle-proj-row${r.done ? ' done' : ''}${i === curI ? ' cur' : ''}`}>
              <h5><span>{r.name}</span>{r.done && <i className="isle-done-stamp" aria-label="完工">完工</i>}</h5>
              <ul className="isle-need">{(r.need || []).map((n, j) => <NeedRow key={j} n={r.done ? { ...n, ok: true } : n} />)}</ul>
            </li>
          ))}
        </ol>
      ) : fallback}
    </section>
  );
}

/* =====================================================================
   7. 手帳：裝備的兩行、探索日誌「空島」（ui.md 10.6.3）
   ===================================================================== */
type EquipRow = { k: string; has: boolean; where?: string; owe?: boolean; name?: string };
const EQUIP_NAME: Record<string, string> = { umb: '雲朵傘', bow: '雲杉獵弓' }; // 模組還沒登記 OWN 時的名字（計畫書 2.5 的 isleAddOwn）
// core:equip（A0）：st ≥ 1 或擁有才列；owe（選用）＝傘錢還沒付（不寫數字、不催）
export function IsleEquip() {
  const g = G(), rows = isleData<EquipRow[]>('core:equip');
  if (!Array.isArray(rows) || !rows.length) return null;
  return <>{rows.map((r) => (
    <li key={r.k} className={r.has ? 'on' : ''}><i className="rx-check" aria-hidden="true" /><span>{r.name || g.OWN[r.k]?.name || EQUIP_NAME[r.k] || r.k}</span><small>{r.has ? (r.owe ? '已擁有・傘錢下次再付' : '已擁有') : r.where || '雲港的雲朵商店'}</small></li>
  ))}</>;
}
// 探索日誌：月光谷四區都開了（nextQuest() 是 null）而且到過雲港以後，放任務板上同一張「這一步的工程單」（開館之後放今天的收藏家委託）
export function IsleLog() {
  const g = G(); if (!skyAvail(g) || stOf(g) < 1) return null;
  const d = isleData<IsleBoardData>('quest:board'), tasks = Array.isArray(d?.tasks) ? d!.tasks : [], cur = d?.col || tasks.find((t) => t && !t.ok);
  if (!d || !tasks.length) return null; // 任務線（sky-quest.js）還沒做：沒有工程單就不顯示（最小可玩版本）
  return (
    <div className="rx-quest isle-log">
      <b>探索日誌：空島</b>
      {cur ? <IsleOrder compact task={cur} /> : <p>雲港的任務板上釘著這一步的工程單。</p>}
    </div>
  );
}

/* =====================================================================
   8. 操作說明的「空島」一組（ui.md 10.3；資料 move:help、bow:help，有那件裝備才回）
   模組還沒做好說明（回 null）時，照 core:equip 的「有沒有」用 ui.md 的預設說明（沒傘沒弓＝和現在一模一樣）。
   ===================================================================== */
export type HelpRow = { k: string; t: string; touch?: string; tt?: string }; // k＝鍵（例「按住空白鍵」）、t＝做什麼；touch／tt＝觸控版的對照與說明（選用）
const HELP_DEF: Record<string, HelpRow[]> = { // ui.md 表（照抄）：鍵盤版與觸控版
  umb: [{ k: '在空中按住空白鍵', t: '撐開雲朵傘，放開＝收起', touch: '箭頭（在空中按住）', tt: '撐開雲朵傘；按著拖曳＝轉方向' }, { k: '低頭', t: '撐著傘往下看飄得比較快；鑽進雲海就回工坊' }],
  bow: [{ k: 'R', t: '拿出／收起弓', touch: '弓', tt: '拿出／收起弓' }, { k: '按住左鍵', t: '拉弓，弓尖亮了再放開', touch: '手掌（拿著弓）', tt: '按住拉弓、拖曳瞄準、放開射出；拖到 × 取消' }, { k: '右鍵', t: '拉弓的時候取消' }],
};
export function isleHelp(): { rows: HelpRow[]; bow: boolean } {
  const eq = isleData<EquipRow[]>('core:equip') || [], has = (k: string) => eq.some((r) => r.k === k && r.has);
  const pick = (mod: string, k: string) => { const r = isleData<HelpRow[]>(`${mod}:help`); return Array.isArray(r) ? r.filter((x) => x && x.k && x.t) : has(k) ? HELP_DEF[k] : []; };
  const umb = pick('move', 'umb'), bow = pick('bow', 'bow');
  return { rows: [...umb, ...bow], bow: bow.length > 0 };
}
// 觸控版的對照：模組沒給 touch 的那一組，用預設的觸控說明（鍵盤的 R、右鍵在手機上沒有意義）
export function isleTouchRows(): [string, string][] {
  const { rows } = isleHelp(), out: [string, string][] = [];
  const t = rows.filter((r) => r.touch), src = t.length ? t : [];
  for (const r of src) out.push([r.touch!, r.tt || r.t]);
  if (!t.length) { const eq = isleData<EquipRow[]>('core:equip') || []; for (const k of ['umb', 'bow']) if (eq.some((r) => r.k === k && r.has)) for (const r of HELP_DEF[k]) if (r.touch) out.push([r.touch, r.tt || r.t]); }
  return out;
}
// 鍵的字串拆成「說明的字」與「鍵帽」：「在空中按住空白鍵」→ 在空中・按住・[空白鍵]
const HELP_WORD = /(在空中|按住|點兩下|點一下|低頭|拖曳|或)/;
export function HelpKeys({ k, K }: { k: string; K: (p: { children: ReactNode; w?: number }) => ReactNode }) {
  const parts = k.split(HELP_WORD).filter(Boolean);
  return <>{parts.map((p, i) => HELP_WORD.test(p) ? <i key={i}>{p}</i> : <K key={i} w={p.length >= 3 ? 5 : p.length === 2 ? 2.6 : undefined}>{p}</K>)}</>;
}

/* =====================================================================
   9. 紙上的空島插圖（Paper.tsx 用）：明信片正面（pc_sky）、郵票上的熱氣球、奶奶的藍圖（isle_plan）、放晴的那一天（isle_storm）、月光祭（fest）
   game.js 的 postcardArt 不認得 'sky'（會畫成森林），所以空島的明信片正面在這裡用 SVG 畫（ui.md 10.6.4 的構圖：天空漸層、下方三層雲海、
   三座島的剪影、左邊一顆紅色熱氣球、不寫字）。漸層的 id 用 useId：手上的紙與剪貼區同時畫也不會撞號。
   ===================================================================== */
export function IsleCardArt({ className }: { className?: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return (
    <svg className={`isle-card ${className || ''}`} viewBox="0 0 640 420" role="img" aria-label="空島的風景">
      <defs><linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#93c5fd" /><stop offset=".7" stopColor="#e0f2fe" /></linearGradient></defs>
      <rect width="640" height="420" fill={`url(#s${id})`} />
      <circle cx="540" cy="70" r="34" fill="#fef3c7" opacity=".9" />
      <path d="M380 150q40-60 70-62t60 40l-20 10q-30 40-70 30z" fill="#c4b5fd" opacity=".55" />{/* 最遠最高：月光之巔 */}
      <path d="M392 150h108q-10 30-54 56q-44-26-54-56z" fill="#a78bfa" opacity=".45" />
      <path d="M440 92q0-22 16-22t16 22z" fill="#f8fafc" opacity=".85" />
      <path d="M500 214h80q-8 18-40 34q-32-16-40-34z" fill="#7dd3c0" opacity=".6" /><path d="M500 214q40-16 80 0z" fill="#99f6e4" opacity=".75" />{/* 右邊一座小的 */}
      <path d="M150 268q90-34 230-10q-24 44-112 74q-90-28-118-64z" fill="#a8a29e" /><path d="M150 268q100-46 230-10q-118 16-230 10z" fill="#bbf7d0" />{/* 最近最大：雲港 */}
      <path d="M232 252v-16h22v16zM228 238l15-12 15 12z" fill="#fca5a5" /><path d="M300 246v-12a12 12 0 0 1 24 0v12z" fill="#f1f5f9" />
      <g transform="translate(96 120)"><ellipse rx="34" ry="40" fill="#f87171" /><path d="M0-40v80M-20-34q-10 34 0 68M20-34q10 34 0 68" stroke="#fde68a" strokeWidth="5" fill="none" /><path d="M-12 38l6 22h12l6-22" stroke="#8b5e3c" strokeWidth="3" fill="none" /><rect x="-10" y="58" width="20" height="14" rx="2" fill="#a16207" /></g>
      <path d="M0 330q60-22 120 0t120 0 120 0 120 0 160 0V420H0z" fill="#ffffff" opacity=".8" />
      <path d="M0 356q50-18 100 0t100 0 100 0 100 0 100 0 140 0V420H0z" fill="#f8fafc" opacity=".95" />
      <path d="M0 384q70-16 140 0t140 0 140 0 220 0V420H0z" fill="#eef2ff" />
    </svg>
  );
}
// 郵票：熱氣球（Paper.tsx 的 Mark 依區域畫地標，空島＝熱氣球）
export const IsleMark = () => <svg viewBox="0 0 40 48" aria-hidden="true"><path d="M20 4c-8 0-13 6-13 13 0 8 8 13 10 17h6c2-4 10-9 10-17 0-7-5-13-13-13z" /><path d="M17 34l1 6h4l1-6M17 40h6v5h-6z" /><path d="M20 4v30M13 10c-2 8 1 17 4 24M27 10c2 8-1 17-4 24" className="pp-red" /></svg>;
// 信、便條底下的小塗鴉：奶奶的藍圖（圓廳的平面圖＋穹頂的立面、8 座台座、紅筆圈起月光台）、放晴（灰雲裂開、太陽、弓）、月光祭（月亮、燈籠一串）
export function IslePaperArt({ id }: { id: string }) {
  if (id === 'isle_plan') return (
    <svg className="isle-doodle plan" viewBox="0 0 200 92" aria-hidden="true">
      <path d="M8 84h76M14 84V56a32 32 0 0 1 64 0v28M24 84V60M68 84V60M46 24v-8M42 16h8" /><path d="M14 56h64" strokeDasharray="3 3" />
      <circle cx="146" cy="50" r="34" /><circle cx="146" cy="50" r="5" className="pp-red" />
      {Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return <rect key={i} x={146 + Math.cos(a) * 24 - 3} y={50 + Math.sin(a) * 24 - 3} width="6" height="6" />; })}
      <path d="M112 50h-8M180 50h8M146 12V8" /><path d="M118 24c-6-4-6-12 2-14" className="pp-red" />
    </svg>
  );
  if (id === 'isle_storm') return (
    <svg className="isle-doodle storm" viewBox="0 0 200 80" aria-hidden="true">
      <path d="M30 52a14 14 0 0 1 2-28 20 20 0 0 1 38 4 12 12 0 0 1 2 24z" /><path d="M60 24l-6 12h8l-6 12" strokeDasharray="2 3" />
      <circle cx="120" cy="34" r="12" className="pp-red" /><path d="M120 14v-6M120 60v-6M100 34h-6M146 34h-6M106 20l-4-4M134 20l4-4M106 48l-4 4M134 48l4 4" className="pp-red" />
      <path d="M164 14c12 10 12 40 0 52M164 14v52M154 40h28M176 36l6 4-6 4" />
    </svg>
  );
  if (id === 'fest') return (
    <svg className="isle-doodle fest" viewBox="0 0 200 80" aria-hidden="true">
      <path d="M34 10a14 14 0 1 0 14 20 11 11 0 1 1-14-20z" /><path d="M70 22q60 30 120 0" />
      {[86, 110, 134, 158].map((x, i) => <g key={x}><path d={`M${x} ${26 + (i === 1 || i === 2 ? 6 : 2)}v5`} /><rect x={x - 5} y={31 + (i === 1 || i === 2 ? 6 : 2)} width="10" height="13" rx="4" className="pp-red" /></g>)}
      <path d="M20 70h160" strokeDasharray="4 4" /><path d="M96 70v-10a10 10 0 0 1 20 0v10" />
    </svg>
  );
  return null;
}
// 虹片的存量（slimes:hue，A4）：裝飾桌的按鈕寫「×n」；鍵是 hue0～hue6（slimes.md 5.10），對不到就照 DECO 裡 pack:'hue' 的順序
export function hueStock(): number[] | null { const h = isleData<number[]>('slimes:hue'); return Array.isArray(h) ? h.map((v) => Math.max(0, Math.floor(+v || 0))) : null; }

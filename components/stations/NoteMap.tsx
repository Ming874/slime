'use client';
/* 手繪地圖的一面（月光谷／空島）：以前是 Esc 筆記本的「地圖」頁，現在地圖不放在筆記本裡了——按 M（觸控：點小地圖）攤開的大地圖
   （BigMap.tsx、public/game/minimap.js）用這裡的 ValleySheet／SkySheet／MapSheet，再包上拖曳、縮放與目標、其他玩家的記號。
   以下是原本地圖頁的說明（設計分析 9.2），排版、避讓規則都沒變：
   淡彩、等高線、小徑、山洞畫在 canvas（public/game/map.js 的 nmDraw）；貼紙、地名、鉛筆圈是疊在上面的 DOM，字用手寫字型。右邊（窄螢幕在下面）是圖例與「走過幾成」。
   排版照地圖實際的寬度算（layout）：手機上地圖只有三百多 px，字有最小字級，相對大很多，固定的位置會疊在一起，所以——
   - 貼紙的名字寫在預設的那一邊，會碰到別的貼紙、鉛筆圈或地圖邊緣就換一邊；
   - 地名（map.js 的 NM_REGIONS）每區有幾個位置，照順序挑第一個不碰到貼紙、名字、星星、「往大城市」、標題與別的地名的，全部都碰到就不寫（字不被擋、不被裁）；
   - 鉛筆圈（朝向的小箭頭畫在圈裡）蓋到地標貼紙時（例如剛出生在工坊門口）改成圈住那張貼紙，箭頭貼在圈外，名字往外讓開。
   小秘密的星星沒有字：滑過或點一下才在旁邊寫出名字（手機也點得到）。翻到這一頁（NMAP.seq 換號）時鉛筆圈重畫一次，窄螢幕把自己的位置捲進畫面。
   第 5 堂空島（ui.md 10.2）：這一頁多一面「空島」（IslePages.tsx 的 skyMapView／skyMapDraw，同一套排版 MapSheet）。到過雲港（或人在空島上）之後，
   地圖上緣多兩張索引貼「月光谷｜空島」，點一下翻到另一面（筆記本的翻頁動畫）；人在空島上翻到這一頁（M）直接是空島那一面。
   看不到空島的玩家（ISLE_LIVE 還沒開、沒去過）這一頁和以前一模一樣。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { G, type MapView } from './game';
import { KeyBridge, KeyBroken, KeyDraft, SKY_ART, isleData, skyAvail, skyMapDraw, skyMapView, type IsleMapData, type SkyView } from './IslePages';

// 地標貼紙的小圖（24×24，一面一個顏色）：工坊、森林巨樹、燈塔、火山口、冰晶塔
const ART: Record<string, ReactNode> = {
  home: <><path d="M6 11h12v9H6z" fill="#fde7c3" /><path d="M3 12l9-8 9 8z" fill="#e2674f" /><path d="M10.5 14.5h3V20h-3z" fill="#8b5e3c" /><path d="M15 6.5h2v3.2l-2-1.7z" fill="#a8483a" /></>,
  tree: <><path d="M11 13h2.2v7.5H11z" fill="#8b5e3c" /><circle cx="12" cy="10" r="7" fill="#4fae6c" /><circle cx="9.6" cy="7.8" r="2.6" fill="#7fd296" /></>,
  light: <><path d="M6.5 20h11v1.6h-11z" fill="#8a7b6e" /><path d="M9 20l1.2-12h3.6L15 20z" fill="#fff" /><path d="M9.6 14.5h4.8l.35 3H9.25zM10.05 10.2h3.9l.2 2.2h-4.3z" fill="#d8493c" /><path d="M9.8 5h4.4v3H9.8z" fill="#fde047" /><path d="M9 5l3-2.6L15 5z" fill="#c2453a" /></>,
  crater: <><circle cx="9" cy="4.5" r="2" fill="#d9d4cf" /><circle cx="12.5" cy="3.4" r="1.6" fill="#e7e3df" /><path d="M2.5 20.5L9 8.5h6l6.5 12z" fill="#8a6a5c" /><path d="M9 8.5h6l-1 2h-4z" fill="#f97316" /><path d="M11 10.5h2l-.4 5h-1.2z" fill="#fb923c" /></>,
  ice: <><path d="M12 2.5l3 6.5-.8 11.5H9.8L9 9z" fill="#c8ecfd" /><path d="M12 2.5l3 6.5-.8 11.5H12z" fill="#9fd6f3" /><path d="M5 9.5l2.6 2.4.4 8.6H5.6L4.4 12z" fill="#b5e1f7" /><path d="M19 8l.9 4-1.3 8.5h-2.2l.3-9.4z" fill="#a7dbf5" /></>,
};
export const STAR = 'M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z';
// 星星的顏色：各區的主色，但比地上的淡彩深、彩度高（淡藍的雪地上用薰衣草紫、沙灘與小湖上用深一點的海藍，綠地上用深綠），白邊之外也一眼看得到
export const ZC: Record<string, string> = { forest: '#3f9f58', plain: '#3f9f58', coast: '#2b7fd4', volcano: '#e8743b', snow: '#7c6fe6', sky: '#8b5cf6', city: '#db2777' }; // sky：空島的小秘密；city：大城市的小秘密（大地圖的大城市那一面）（雲海的淡紫上用深紫）
// 每張貼紙固定歪一點（同一張每次都一樣）
const tilt = (id: string, a = 9) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h % 1000) / 1000) * a; };
const cl = (a: number, v: number, b: number) => Math.min(b, Math.max(a, v));

// 大小（px）都跟著地圖寬度 W：排版要先知道東西多大才排得開，所以在這裡算，再用 CSS 變數交給 app/menus.css（.nm-map）
function sizes(W: number) {
  return {
    st: cl(24, W * 0.054, 38), // 地標貼紙的直徑
    fn: cl(12, W * 0.025, 17), // 貼紙的名字、「往大城市」
    fl: cl(15, W * 0.034, 24), // 地名
    fe: cl(14, W * 0.03, 21), // 小秘密的星星
    me: cl(10.5, W * 0.0215, 15), // 鉛筆圈的半徑
    ft: cl(18, W * 0.046, 32), // 標題「月光谷」
    fN: cl(12, W * 0.024, 17), // 「北」
    ga: cl(18, W * 0.038, 26), // 往大城市的箭頭寬（高是 2.2 倍）
  };
}
export type Box = { l: number; t: number; r: number; b: number };
const hit = (a: Box, b: Box, pad = 2) => a.l < b.r + pad && b.l < a.r + pad && a.t < b.b + pad && b.t < a.b + pad;
const around = (x: number, y: number, w: number, h: number): Box => ({ l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2 });
type Side = 'r' | 'l' | 'b' | 't';
const SIDES: Side[] = ['r', 'l', 'b', 't'];

// 排版：所有位置都換成 px（地圖左上角是 0,0）
function layout(v: MapView, W: number, title = '月光谷', gateT = '往大城市') {
  const z = sizes(W), H = (W * v.h) / v.w, px = (p: { x: number; y: number }) => [(p.x / 100) * W, (p.y / 100) * H] as const;
  const inside = (b: Box, m = 2) => b.l >= m && b.t >= m && b.r <= W - m && b.b <= H - m;
  // 固定不動的：標題、北、往大城市（箭頭與字；字寫在箭頭左邊，右邊留給南山）
  const fixed: Box[] = [
    { l: W * 0.02, t: H * 0.025, r: W * 0.02 + title.length * z.ft * 1.32, b: H * 0.025 + z.ft },
    { l: W * 0.98 - Math.max(z.fN, W * 0.02), t: H * 0.02, r: W * 0.98, b: H * 0.02 + W * 0.02 * 1.375 + 1 + z.fN },
  ];
  let gate = null as null | { x: number; y: number; tx: number; ty: number };
  if (v.gate) {
    const [x, y] = px(v.gate), tx = x - z.ga * 0.45, ty = y + z.ga * 0.8;
    gate = { x, y, tx, ty };
    fixed.push({ l: x - z.ga / 2, t: y, r: x + z.ga / 2, b: y + z.ga * 2.2 }, { l: tx - gateT.length * z.fn, t: ty, r: tx, b: ty + z.fn });
  }
  const st = v.stickers.map((s) => { const [x, y] = px(s); return { ...s, px: x, py: y, disk: around(x, y, z.st + 4, z.st + 4) }; });
  // 鉛筆圈：蓋到某張貼紙的話，改成圈住那張貼紙（圈的半徑比貼紙大一點），箭頭貼在圈外
  let me = null as null | { x: number; y: number; R: number; A: number; rot: number; at: string | null; city: boolean };
  if (v.me) {
    const [x, y] = px(v.me); let best = null as null | (typeof st)[number], bd = Infinity;
    for (const s of st) { const d = Math.hypot(s.px - x, s.py - y); if (d < z.st / 2 + 4 + z.me && d < bd) { best = s; bd = d; } } // 圈會碰到貼紙
    const R = best ? z.st / 2 + 4 : z.me;
    me = { x: best ? best.px : x, y: best ? best.py : y, R, A: best ? Math.max(6, R * 0.5) : 0, rot: v.me.rot, at: best ? best.id : null, city: false };
  } else if (v.city && gate) me = { x: gate.x, y: gate.y + z.ga * 2.2 + z.me - 2, R: z.me, A: 0, rot: 0, at: null, city: true }; // 在大城市：圈在箭頭的尖端
  const meBox = me ? around(me.x, me.y, 2 * (me.R + me.A) + 2, 2 * (me.R + me.A) + 2) : null;
  // 小秘密的星星：整顆留在地圖裡（貼在最邊上的會往裡挪一點）
  const eggs = v.eggs.map((e) => { const [x, y] = px(e); return { ...e, px: cl(z.fe / 2 + 1, x, W - z.fe / 2 - 1), py: cl(z.fe / 2 + 1, y, H - z.fe / 2 - 1) }; });
  const eggBoxes = eggs.map((e) => around(e.px, e.py, z.fe * 1.3, z.fe * 1.3)); // 星星歪了最多 20°，外框大三成
  // 貼紙的名字：預設那一邊碰到東西就換一邊；寫在星星上面字不會被擋，但星星會被蓋住，所以也盡量找沒有星星的一邊
  const names: Record<string, { side: Side; off: number }> = {}, nameBoxes: Box[] = [];
  for (const s of st) {
    const tw = s.name.length * z.fn * 1.06, th = z.fn * 1.1, here = me && me.at === s.id, off = here ? me!.R + me!.A + 3 : z.st / 2 + 6;
    const box = (sd: Side): Box => sd === 'r' ? { l: s.px + off, t: s.py - th / 2, r: s.px + off + tw, b: s.py + th / 2 } : sd === 'l' ? { l: s.px - off - tw, t: s.py - th / 2, r: s.px - off, b: s.py + th / 2 }
      : sd === 'b' ? { l: s.px - tw / 2, t: s.py + off - 1, r: s.px + tw / 2, b: s.py + off - 1 + th } : { l: s.px - tw / 2, t: s.py - off + 1 - th, r: s.px + tw / 2, b: s.py - off + 1 };
    const order = [s.lb as Side, ...SIDES.filter((x) => x !== s.lb)];
    const ok = (sd: Side) => { const b = box(sd); return inside(b) && !fixed.some((f) => hit(b, f)) && !st.some((o) => o.id !== s.id && hit(b, o.disk)) && !nameBoxes.some((n) => hit(b, n)) && !(meBox && !here && hit(b, meBox, 1)); };
    const side = order.find((sd) => ok(sd) && !eggBoxes.some((e) => hit(box(sd), e, 0))) ?? order.find(ok) ?? (s.lb as Side);
    names[s.id] = { side, off }; nameBoxes.push(box(side));
  }
  // 地名：照順序挑第一個什麼都不碰的位置；只碰到鉛筆圈的位置當備用；都不行就不寫
  const labels: { id: string; t: string; x: number; y: number }[] = [], lbBoxes: Box[] = [];
  for (const r of v.labels) {
    const w = r.t.length * z.fl * 1.3 - z.fl * 0.3, h = z.fl; let soft = null as null | { x: number; y: number; b: Box };
    let pick = null as null | { x: number; y: number; b: Box };
    for (const c of r.c) {
      const [x, y] = px(c), b = around(x, y, w, h);
      if (!inside(b, 3) || fixed.some((f) => hit(b, f, 3)) || st.some((s) => hit(b, s.disk, 3)) || nameBoxes.some((n) => hit(b, n, 3)) || eggBoxes.some((e) => hit(b, e)) || lbBoxes.some((l) => hit(b, l, 6))) continue;
      if (meBox && hit(b, meBox, 1)) { soft = soft || { x, y, b }; continue; }
      pick = { x, y, b }; break;
    }
    pick = pick || soft; if (!pick) continue;
    labels.push({ id: r.id, t: r.t, x: pick.x, y: pick.y }); lbBoxes.push(pick.b);
  }
  // 已經占掉的地方（大地圖的目標旗與紙籤要避開）：標題、北、往大城市、貼紙、貼紙的名字、地名、星星、鉛筆圈
  const obst = [...fixed, ...st.map((s) => s.disk), ...nameBoxes, ...lbBoxes, ...eggBoxes, ...(meBox ? [meBox] : [])];
  return { z, H, gate, me, st, names, eggs, labels, obst };
}

const RING = 'M-2 -11.2C6.5-12.4 11.6-6 11.3 1.2 11 8.6 4.6 12.3-1.6 11.6-8.4 10.9-12 5-11.2-1.8-10.4-8.6-4.2-12.6 3.4-10.9'; // 半徑約 11.4 的手畫圓（座標全是絕對值，可以整條等比放大）
// 鉛筆圈：一筆畫的圓，頭尾多畫一點（像手畫的一樣沒有接好）＋朝向：尾巴凹進去的實心小箭頭（R＝圈的半徑，px）。
// 平常箭頭畫在圈裡（畫在圈外、朝東北的時候整個像「♂」）；圈住地標貼紙時圈裡是貼紙，箭頭改貼在圈外（A＝圈外箭頭的長）
function Me({ R, A, rot, city, out }: { R: number; A: number; rot: number; city: boolean; out: boolean }) {
  const s = R / 11.4, S = Math.ceil(R + (out ? A : 0) + 4), w = A * 0.62;
  const arrow = out ? `M${-w} ${-(R + 1.6)}L0 ${-(R + A + 1)}L${w} ${-(R + 1.6)}L0 ${-(R + 1.6 + A * 0.3)}z` : `M0 ${-R * 0.62}L${R * 0.44} ${R * 0.46}L0 ${R * 0.2}L${-R * 0.44} ${R * 0.46}z`;
  return (
    <svg viewBox={`${-S} ${-S} ${2 * S} ${2 * S}`} style={{ width: 2 * S, height: 2 * S }} aria-hidden="true">
      <path className="o" pathLength={100} d={RING.replace(/-?\d*\.?\d+/g, (n) => (parseFloat(n) * s).toFixed(2))} />
      {!city && <g style={{ transform: `rotate(${rot}deg)` }}><path className="a" d={arrow} /></g>}
    </svg>
  );
}

// 一面手繪地圖（月光谷或空島）：畫布（draw）＋疊在上面的 DOM（layout 排好的貼紙、地名、鉛筆圈、星星）＋右邊的圖例（side）
// 大地圖（BigMap.tsx）借用這一面時多給的：wrap＝把地圖包進可以拖曳、縮放的框；over＝疊在地圖上的記號（目標、其他玩家…，位置用百分比）；
// extra＝圖例下面多放的東西（目標、設定）；big＝圖例裡的說明換成大地圖的（M 收起）；still＝不要自己把鉛筆圈捲進畫面（大地圖自己置中）
// over 也可以是函式：拿到排好的版面（地圖寬高 px、貼紙直徑與中心、已經占掉的框），自己避開地名與貼紙
export type OverCtx = { W: number; H: number; sd: number; stk: { x: number; y: number }[]; obst: Box[] };
export type BigProps = { wrap?: (map: ReactNode) => ReactNode; over?: ReactNode | ((c: OverCtx) => ReactNode); extra?: ReactNode; still?: boolean; big?: boolean };
type SheetProps = { v: MapView; draw: (c: HTMLCanvasElement) => void; title: string; gateT: string; aria: string; art: Record<string, ReactNode>; head?: ReactNode;
  where: (at: string | null) => string; side: (where: string) => ReactNode; cls?: string } & BigProps;
export function MapSheet({ v, draw, title, gateT, aria, art, head, where: whereOf, side, cls, wrap, over, still }: SheetProps) {
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), me = useRef<HTMLSpanElement>(null), seq = v.seq;
  const [W, setW] = useState(0);
  // 地圖的寬度：第一次畫之前量一次（不會先閃一下排錯的版面），之後跟著畫面大小
  useLayoutEffect(() => {
    const el = box.current; if (!el) return; const f = () => setW(el.clientWidth); f();
    const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => { if (cv.current) draw(cv.current); });
  // 翻到這一頁：窄螢幕（地圖比頁面高）把自己的位置捲進畫面；showSec 畫完會把頁面捲回最上面，所以等下一格再捲
  useEffect(() => { if (still) return; const id = requestAnimationFrame(() => me.current?.scrollIntoView({ block: 'center', inline: 'nearest' })); return () => cancelAnimationFrame(id); }, [seq, W > 0, still]);
  const L = W > 0 ? layout(v, W, title, gateT) : null, z = L?.z;
  const at = L?.me?.at ? L.st.find((s) => s.id === L.me!.at) : null;
  const where = whereOf(at ? at.name : null);
  const vars = z && ({ '--st': `${z.st}px`, '--fn': `${z.fn}px`, '--fl': `${z.fl}px`, '--fe': `${z.fe}px`, '--ft': `${z.ft}px`, '--fN': `${z.fN}px`, '--ga': `${z.ga}px` } as CSSProperties);
  const map = (
      <div ref={box} className="nm-map" style={{ aspectRatio: `${v.w} / ${v.h}`, ...vars }}>
        <canvas ref={cv} width={v.cw} height={v.ch} role="img" aria-label={aria} />
        {L && z && <>
          <b className="nm-title" aria-hidden="true">{title}</b>
          <span className="nm-north" aria-hidden="true"><svg viewBox="0 0 16 22"><path d="M8 20V3M3 8l5-5.5L13 8" /></svg>北</span>
          {L.gate && (
            <span className="nm-gate" style={{ left: L.gate.x, top: L.gate.y }} aria-hidden="true">
              <svg viewBox="0 0 20 44"><path d="M10 2c-1 9 1 19 0 34M4 29l6 8 6-8" /></svg><b style={{ right: L.gate.x - L.gate.tx, top: L.gate.ty - L.gate.y }}>{gateT}</b>
            </span>
          )}
          {L.eggs.map((e) => (
            <i key={e.id} className={`nm-egg${e.px > W * 0.72 ? ' end' : ''}`} style={{ left: e.px, top: e.py, '--r': `${tilt(e.id, 40) - 20}deg` } as CSSProperties} data-n={e.name} tabIndex={0} aria-label={`小秘密：${e.name}`}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d={STAR} fill={ZC[e.zone] || '#fbbf24'} /></svg>
            </i>
          ))}
          {L.labels.map((l) => <span key={l.id} className="nm-lb" style={{ left: l.x, top: l.y }} aria-hidden="true">{l.t}</span>)}
          {L.st.map((s) => {
            const n = L.names[s.id], o = n.off;
            const nb: CSSProperties = n.side === 'r' ? { left: o, top: 0, transform: 'translateY(-50%)' } : n.side === 'l' ? { right: o, top: 0, transform: 'translateY(-50%)' }
              : n.side === 'b' ? { top: o - 1, left: 0, transform: 'translateX(-50%)' } : { bottom: o - 1, left: 0, transform: 'translateX(-50%)' };
            return (
              <span key={s.id} className="nm-st" style={{ left: s.px, top: s.py, '--r': `${tilt(s.id) - 4.5}deg` } as CSSProperties} title={s.name}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{art[s.kind]}</svg><b style={nb}>{s.name}</b>
              </span>
            );
          })}
          {L.me && (
            <span ref={me} key={seq} className={`nm-me${L.me.city ? ' city' : ''}`} style={{ left: L.me.x, top: L.me.y }} title={where}>
              <Me R={L.me.R} A={L.me.A} rot={L.me.rot} city={L.me.city} out={!!L.me.at} />
            </span>
          )}
        </>}
        {typeof over === 'function' ? (L && z ? over({ W, H: L.H, sd: z.st, stk: L.st.map((s) => ({ x: s.px, y: s.py })), obst: L.obst }) : null) : over}
      </div>
  );
  return (
    <div className={`nm${cls ? ' ' + cls : ''}`}>
      {head}
      {wrap ? wrap(map) : map}
      <aside className="nm-side">{side(where)}</aside>
    </div>
  );
}
export const KeyMe = () => <svg className="k k-me" viewBox="-20 -20 40 40" aria-hidden="true"><circle r="10" /><path d="M0-6.2L4.4 4.6 0 2-4.4 4.6z" /></svg>;

// 月光谷那一面（和以前一樣；人在空島上時不畫鉛筆圈，圖例寫「我在空島上」）
export function ValleySheet({ v, head, bm }: { v: MapView; head?: ReactNode; bm?: BigProps }) {
  const g = G(), up = !!g.isle, vv = up ? { ...v, me: null } : v;
  return (
    <MapSheet v={vv} draw={(c) => g.mapDraw?.(c)} title="月光谷" gateT="往大城市" aria={`月光谷的手繪地圖：走過 ${v.pct}%`} art={ART} head={head} {...bm}
      where={(at) => up ? '我在空島上' : v.city ? '我在大城市' : v.cave ? '我在山洞裡' : at ? `我在${at}旁邊` : '我在這裡'}
      side={(where) => (
        <>
          <h3 className="nb-h">我的地圖</h3>
          <p className="nm-pct">走過 <b>{v.pct}%</b> <span>的月光谷</span></p>
          <ul className="nm-key">
            <li><KeyMe />{where}</li>
            <li><i className="k k-path" aria-hidden="true" />小徑</li>
            <li><i className="k k-cave" aria-hidden="true" />走過的山洞</li>
            <li><svg className="k k-st" viewBox="0 0 24 24" aria-hidden="true">{ART.home}</svg>地標 {v.lmN}/{v.lmT}</li>
            <li><svg className="k k-egg" viewBox="0 0 20 20" aria-hidden="true"><path d={STAR} fill="#fbbf24" /></svg>小秘密 {v.eggN}/{v.eggT}</li>
          </ul>
          <p className="nm-tip">空白的地方還沒去過，走過就會畫上去。</p>
          {bm?.extra ?? (!v.touch && <p className="nm-tip"><kbd>M</kbd> 隨時翻到這一頁</p>)}
        </>
      )} />
  );
}
// 空島那一面（ui.md 10.2）：資料 core:map（A0）；畫法在 IslePages.tsx
export function SkySheet({ seq, head, bm }: { seq: number; head?: ReactNode; bm?: BigProps }) {
  const g = G(), d = isleData<IsleMapData>('core:map'), st = g.isleSt || 0;
  if (!d || !Array.isArray(d.isles) || !Array.isArray(d.bridges)) return <div className="nm isle">{head}<p className="nm-tip">空島的地圖還在畫。</p></div>;
  const riding = !!g.riding && g.rideDir === 'isle', v: SkyView = skyMapView(d, { seq, st, touch: !!g.TOUCH, riding });
  return (
    <MapSheet v={v} draw={(c) => skyMapDraw(c, d, st)} title="空島" gateT="往下・工坊" aria={`空島的手繪地圖：走過 ${v.pct}%`} art={SKY_ART} head={head} cls="isle" {...bm}
      where={(at) => v.riding ? '我在熱氣球上' : !v.on ? '我在地面上' : at ? `我在${at}旁邊` : '我在這裡'}
      side={(where) => (
        <>
          <h3 className="nb-h">我的地圖</h3>
          <p className="nm-pct">走過 <b>{v.pct}%</b> <span>的空島</span></p>
          <ul className="nm-key">
            <li><KeyMe />{where}</li>
            <li><KeyBridge />修好的雲橋</li>
            <li><KeyBroken />還沒修好的雲橋</li>
            {v.drafts && <li><KeyDraft />上升氣流</li>}
            <li><svg className="k k-st" viewBox="0 0 24 24" aria-hidden="true">{SKY_ART.port}</svg>島 {v.lmN}/{v.lmT}</li>
            {v.eggT > 0 && <li><svg className="k k-egg" viewBox="0 0 20 20" aria-hidden="true"><path d={STAR} fill={ZC.sky} /></svg>小秘密 {v.eggN}/{v.eggT}</li>}
          </ul>
          <p className="nm-tip">空白的地方還沒去過，走過就會畫上去。</p>
          {bm?.extra ?? (!v.touch && <p className="nm-tip"><kbd>M</kbd> 隨時翻到這一頁</p>)}
        </>
      )} />
  );
}

// 筆記本的「地圖」頁：月光谷或空島那一面。翻到這一頁（seq 換號）時，人在空島上就是空島那一面，否則月光谷；之後點索引貼換面
type Face = 'valley' | 'isle';
export default function NoteMap() {
  const g = G(), v = g.mapView?.(), seq = v?.seq ?? 0, sky = !!v && skyAvail(g);
  const [st, setSt] = useState<{ seq: number; f: Face }>({ seq: -1, f: 'valley' });
  const face: Face = !sky ? 'valley' : st.seq === seq ? st.f : g.isle ? 'isle' : 'valley';
  if (st.seq !== seq) setSt({ seq, f: face }); // 每翻到這一頁一次就重新決定（React：依上一次畫的資料更新狀態）
  if (!v) return null;
  const turn = (f: Face) => { if (f === face) return; setSt({ seq, f }); dispatchEvent(new CustomEvent('slime:tab', { detail: { kind: 'pause', tab: 'map', flip: true } })); }; // 筆記本的翻頁動畫（StationLayer 的 .st-flip）
  const head = sky ? (
    <div className="nm-pages" role="tablist" aria-label="地圖">
      <button type="button" role="tab" aria-selected={face === 'valley'} className={face === 'valley' ? 'on' : ''} onClick={() => turn('valley')}>月光谷</button>
      <button type="button" role="tab" aria-selected={face === 'isle'} className={`isle${face === 'isle' ? ' on' : ''}`} onClick={() => turn('isle')}>空島</button>
    </div>
  ) : undefined;
  return face === 'isle' ? <SkySheet key="isle" seq={seq} head={head} /> : <ValleySheet key="valley" v={v} head={head} />;
}
// 給以後的獨立分頁用（GUIS.pause 的 tabs 加 'isle' 時，Panels.tsx 登記成 isle）：直接是空島那一面
export function NoteIsle() {
  const v = G().mapView?.();
  return <SkySheet seq={v?.seq ?? 0} />;
}

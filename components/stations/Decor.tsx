'use client';
/* 裝飾桌：庫存列（選一個捏捏來裝飾）、零件盤、選中零件的大小與旋轉。
   3D 預覽 #decorCv 仍由 game.js 負責；滑桿帶 data-r，由 game.js 的 input 事件即時套用。
   第 5 堂空島（slimes.md 5.10、5.11、表 5-2；IslePages.tsx 的 hueStock）：
   - 虹片（DECO 的 isle:1、pack 'hue'，鍵 hue0～hue6）不是零件包：和苔光一樣，存量有幾片就能放幾片，按鈕寫「紅虹片 ×3」（存量 slimes:hue）；
   - 雲朵零件包（PACKS 的 isle:1）只在雲港的雲朵商店賣：鎖住時的提示指到那裡，不指到網購；
   - 還沒到過雲港（st < 1）、身上也沒有的話，這兩種按鈕整個不出現（不劇透）。 */
import { G, type Product } from './game';
import { Empty, ProdTile } from './Items';
import { hueStock } from './IslePages';

type IsleDeco = { n: string; c: string; pack: string; v: number; isle?: number };
// 虹片在 slimes:hue 的第幾格：鍵 hue0～hue6 的數字；對不到就照 DECO 裡 pack 'hue' 的順序
const hueIdx = (k: string, keys: string[]) => { const m = /^hue(\d)$/.exec(k); return m ? +m[1] : keys.indexOf(k); };

type DecoPiece = { k: string; s: number; r: number };
type DecorGame = { D: { id: number | null }; decorSel: { p: (Product & { deco: DecoPiece[] }) | null; sel: number }; decoBonus: (p: Product) => number };

export function DecorStock() {
  const g = G(), S = g.S, D = (g as unknown as DecorGame).D;
  if (!S.stock.length) return <Empty>背包裡沒有捏捏，先到加工產線做一個吧。</Empty>;
  return <div className="rx-strip">{S.stock.map((p) => <ProdTile key={p.id} p={p} act="decoSel" sel={D.id === p.id} />)}</div>;
}

export function DecoTools() {
  const g = G(), S = g.S, x = g as unknown as DecorGame, p = x.decorSel.p, sel = x.decorSel.sel;
  if (!p) return <Empty>選擇捏捏後即可擺放裝飾零件（拖曳零件移動、拖曳空白處旋轉）。</Empty>;
  const d = p.deco[sel], bonus = Math.round(x.decoBonus(p) * 100), packName = (k: string) => g.PACKS[k]?.name || '';
  const hue = hueStock(), hueKeys = Object.keys(g.DECO).filter((k) => g.DECO[k].pack === 'hue'), st = g.isleSt || 0;
  const packs = g.PACKS as Record<string, { name: string; cost: number; isle?: number }>;
  return (
    <div className="rx-decotools">
      <div className="rx-deco-hd">
        <b>零件 {p.deco.length}/6</b>
        <span className="rx-deco-meter" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} className={i < p.deco.length ? 'on' : ''} />)}</span>
        <em>售價與人氣 +{bonus}%・直播 {g.fmt(g.priceOf(p, 'live'))}</em>
      </div>
      <div className="rx-palette">
        {Object.entries(g.DECO as Record<string, IsleDeco>).map(([k, dc]) => {
          // 苔光（第 4 堂）不是零件包：在山洞裡摘到幾份就能放幾個；虹片（第 5 堂空島）同樣看存量
          const cave = dc.pack === 'cave', moss = (S as { cave?: { mossN?: number } }).cave?.mossN || 0;
          const shard = !!dc.isle && !packs[dc.pack], hn = shard ? hue?.[hueIdx(k, hueKeys)] || 0 : 0, isleP = !!packs[dc.pack]?.isle; // shard＝虹片；isleP＝雲朵零件包的零件
          const has = cave ? moss > 0 : shard ? hn > 0 : S.packs.includes(dc.pack);
          if ((shard || isleP) && st < 1 && !has) return null; // 還沒到過雲港：不出現
          const tip = cave ? (has ? `加上${dc.n}（還有 ${moss} 份）` : '到山洞裡摘發光苔蘚，就能做成苔光') : shard ? (has ? `加上${dc.n}（還有 ${hn} 片）` : '在彩虹瀑布島收集虹片，就能貼上去')
            : has ? `加上${dc.n}（售價 +${Math.round(dc.v * 100)}%）` : isleP ? `需要${packName(dc.pack)}（雲港的雲朵商店）` : `需要${packName(dc.pack)}（工作電腦的網購／器材行）`;
          return (
            <button key={k} type="button" className={`rx-part${has ? '' : ' locked'}`} data-act="addDeco" data-k={k} disabled={!has || p.deco.length >= 6}
              title={tip} style={{ '--pc': dc.c } as React.CSSProperties}>
              <i aria-hidden="true" /><span>{dc.n}{cave ? ` ×${moss}` : shard ? ` ×${hn}` : ''}</span>
            </button>
          );
        })}
      </div>
      {d ? (
        <div className="rx-deco-edit" key={sel}>
          <div className="rx-deco-edit-hd"><b>選中：{g.DECO[d.k]?.n || '零件'}</b><button type="button" className="btn sm red" data-act="delDeco">移除</button></div>
          <label className="rx-range"><span>大小</span><input type="range" min="0.5" max="2" step="0.05" defaultValue={d.s} data-r="s" /></label>
          <label className="rx-range"><span>旋轉</span><input type="range" min="-3.14" max="3.14" step="0.05" defaultValue={d.r} data-r="r" /></label>
        </div>
      ) : <p className="rx-note-line">點選捏捏上的零件，可以調整大小、旋轉或移除。</p>}
      <button type="button" className="btn sm ghost" data-act="photo">拍照（下載圖片）</button>
    </div>
  );
}

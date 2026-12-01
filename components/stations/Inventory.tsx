'use client';
/* 背包（B 打開；帆布背包從畫面下方拿出來，外觀在 app/bag.css，排列與拖曳在 public/game/bag.js）：
   上緣一排縫上去的布標籤＝分類口袋（全部、凝膠、作品、零件、裝備、手帳）；縫線格子是收納，最下面一條皮革腰帶是快捷列 1～9；
   右邊用麻繩綁著的牛皮紙吊牌＝指著（手機點一下）的東西的說明。格子可以拖曳換位置（手機長按拖曳），「整理」依種類／稀有度／數量排好。
   點格子＝data-act="hb"（game.js 選取它；快捷列那一排也會換成拿在手上）；口袋、整理等按鈕帶 data-bag（bag.js 處理）。
   g.invItems() 是依格子排的稀疏陣列：第 i 個＝第 i 格，空格是 undefined。
   第 5 堂空島（ui.md 10.6.3；IslePages.tsx）：裝備多雲朵傘、雲杉獵弓兩行（core:equip：到過雲港或擁有才列）；月光谷四區都開了之後，
   探索日誌換成「空島」這一步的工程單（和雲港任務板上同一張）；小秘密的區名多「空島」；空島的明信片縮圖用空島的畫。 */
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { G, pct, prodName, type Game, type InvItem } from './game';
import { SlimeArt } from './Art';
import { PaperView } from './Paper';
import { GradeStamp } from './Items';
import { IsleCardArt, IsleEquip, IsleLog, hueStock, skyAvail } from './IslePages';

// bag.js 的 window.SlimeBag：目前打開的口袋、滑鼠指著哪一格、整理方式
type BagUi = { f: string; hov: number; sort: string; pin: boolean; sorts: Record<string, string> };
const BAG0: BagUi = { f: 'all', hov: -1, sort: 'kind', pin: false, sorts: { kind: '種類', rare: '稀有度', count: '數量' } };
const bagUi = (): BagUi => (typeof window !== 'undefined' && (window as unknown as { SlimeBag?: BagUi }).SlimeBag) || BAG0;
const POCKETS: [string, string][] = [['all', '全部'], ['gel', '凝膠'], ['prod', '作品'], ['part', '零件'], ['gear', '裝備'], ['note', '手帳']];
const fits = (f: string, it?: InvItem) => !it || (f === 'gel' ? it.t === 'gel' : f === 'prod' ? it.t === 'prod' : true);
const keyOf = (it?: InvItem) => (!it ? undefined : it.t === 'gel' ? `g:${it.sp}` : `p:${it.p.id}`);

export default function Inventory() {
  const g = G(), S = g.S, B = bagUi(), f = B.f, items = g.invItems(), n = Math.max(27, items.length);
  const sel = g.invSel ?? S.hb, show = B.hov >= 0 && items[B.hov] ? B.hov : sel, grid = f === 'all' || f === 'gel' || f === 'prod';
  const slot = (i: number) => <Slot key={i} it={items[i]} i={i} sel={i === sel} hb={i === S.hb} dim={!fits(f, items[i])} />;
  const gel = Object.values(S.gel).reduce((a, b) => a + b, 0);
  return (
    <div className={`rx-inv bag-f-${f}`}>
      {/* 整理列：桌機放在格子上面（有「收納」小標）；手機（矮螢幕）放到口袋那一排的右邊，省下一排高度讓快捷列露出來（app/bag.css 切換） */}
      <div className="bag-top"><Pockets f={f} items={items} />{grid && <SortBar B={B} top />}</div>
      {grid && (
        <div className="bag-main">
          <div className="bag-grid">
            <SortBar B={B} />
            <div className="rx-satchel bag-store" aria-label="背包的格子">{Array.from({ length: n - 9 }, (_, j) => slot(j + 9))}</div>
            <div className="bag-belt" aria-label="快捷列 1～9">
              <span className="bag-belt-tag" aria-hidden="true">快捷列</span>
              <div className="bag-belt-row">{Array.from({ length: 9 }, (_, i) => slot(i))}</div>
            </div>
            <div className="rx-satchel-foot"><span>捏捏 <b>{S.stock.length}</b>/{g.cap()}</span><span>凝膠 <b>{gel}</b> 份</span><span className="bag-howto">{g.TOUCH ? '長按拖曳換位置' : '拖曳換位置・指著東西按 1～9 放進快捷列'}</span></div>
          </div>
          <div className="bag-side">
            <Detail it={items[show]} i={show} hb={S.hb} />
            {f === 'all' && <Equip />}
          </div>
        </div>
      )}
      {f === 'part' && <Parts />}
      {f === 'gear' && <div className="bag-gear"><Equip /></div>}
      {(f === 'all' || f === 'note') && (
        <div className="bag-note">
          <Today />
          <Quest />
          <Eggs />
          <Sketches />
          <Clips />
        </div>
      )}
    </div>
  );
}

// 分類口袋：縫在背包內緣的布標籤，旁邊寫著件數；手帳有新收進來的紙時多一個紅色墨點
function Pockets({ f, items }: { f: string; items: InvItem[] }) {
  const g = G(), S = g.S, papers = g.papers?.() ?? [];
  const cnt: Record<string, number> = {
    all: items.filter(Boolean).length, gel: Object.values(S.gel).reduce((a, b) => a + b, 0), prod: S.stock.length,
    part: partRows(g).filter((r) => r.has).length, gear: ['coat', 'sword', 'umb', 'bow'].filter((k) => S.own[k]).length, note: papers.length,
  };
  const fresh = papers.some((c) => c.isNew);
  return (
    <div className="bag-pockets" role="tablist" aria-label="背包的口袋">
      {POCKETS.map(([k, nm]) => (
        <button key={k} type="button" role="tab" aria-selected={f === k} className={`bag-pk pk-${k}${f === k ? ' on' : ''}${k === 'note' && fresh ? ' new' : ''}`} data-bag="f" data-k={k}>
          <i aria-hidden="true" /><span>{nm}</span>{cnt[k] > 0 && <em>{cnt[k]}</em>}
        </button>
      ))}
    </div>
  );
}

// 整理：一顆木頭小章「整理」＋三種方式（選了就照那個方式整理一次）＋別針「快捷列不動」
function SortBar({ B, top }: { B: BagUi; top?: boolean }) {
  return (
    <div className={`bag-sort${top ? ' top' : ''}`}>
      <b className="bag-sort-hd">收納</b>
      <span className="bag-modes" role="radiogroup" aria-label="整理方式">
        {Object.entries(B.sorts).map(([k, v]) => (
          <button key={k} type="button" role="radio" aria-checked={B.sort === k} className={B.sort === k ? 'on' : ''} data-bag="mode" data-k={k}>{v}</button>
        ))}
      </span>
      <button type="button" className={`bag-pin${B.pin ? ' on' : ''}`} data-bag="pin" aria-pressed={B.pin} aria-label="整理時快捷列 1～9 不動"><i aria-hidden="true" /><span className="bag-pin-l">快捷列不動</span><span className="bag-pin-s" aria-hidden="true">固定1-9</span></button>
      <button type="button" className="bag-tidy" data-bag="sort" aria-label={`整理背包（依${B.sorts[B.sort] ?? '種類'}）`}><i aria-hidden="true" />整理</button>
    </div>
  );
}

// 零件（裝飾桌用）：依零件包分成一格一格的小鐵盒；有的亮著、沒有的寫去哪裡買。規則和 Decor.tsx 的零件盤一致（苔光、虹片看存量；雲朵零件包沒到過雲港不出現）
type PartDeco = { n: string; c: string; pack: string; v: number; isle?: number };
type PartRow = { k: string; dc: PartDeco; has: boolean; n: number; grp: string; where: string };
const hueIdx = (k: string, keys: string[]) => { const m = /^hue(\d)$/.exec(k); return m ? +m[1] : keys.indexOf(k); };
function partRows(g: Game): PartRow[] {
  const S = g.S, DECO = g.DECO as Record<string, PartDeco>, packs = g.PACKS as Record<string, { name: string; cost: number; isle?: number }>;
  const hue = hueStock(), hueKeys = Object.keys(DECO).filter((k) => DECO[k].pack === 'hue'), st = g.isleSt || 0, moss = (S as { cave?: { mossN?: number } }).cave?.mossN || 0;
  const out: PartRow[] = [];
  for (const [k, dc] of Object.entries(DECO)) {
    const cave = dc.pack === 'cave', shard = !!dc.isle && !packs[dc.pack], hn = shard ? hue?.[hueIdx(k, hueKeys)] || 0 : 0, isleP = !!packs[dc.pack]?.isle;
    const has = cave ? moss > 0 : shard ? hn > 0 : S.packs.includes(dc.pack);
    if ((shard || isleP) && st < 1 && !has) continue;
    const grp = dc.pack === 'base' ? '基本零件' : cave ? '苔光' : shard ? '虹片' : packs[dc.pack]?.name || '零件';
    const where = cave ? '到山洞裡摘發光苔蘚' : shard ? '在彩虹瀑布島收集虹片' : isleP ? '雲港的雲朵商店' : '工作電腦的網購／器材行';
    out.push({ k, dc, has, n: cave ? moss : shard ? hn : 0, grp, where });
  }
  return out;
}
function Parts() {
  const rows = partRows(G()), grps: string[] = [];
  for (const r of rows) if (!grps.includes(r.grp)) grps.push(r.grp);
  return (
    <div className="bag-parts">
      <p className="bag-hint">零件在裝飾桌上用：把零件貼到捏捏上，售價和人氣都會提高。</p>
      {grps.map((gn) => {
        const rs = rows.filter((r) => r.grp === gn), any = rs.some((r) => r.has);
        return (
          <section key={gn} className={`bag-tin${any ? '' : ' locked'}`}>
            <header><b>{gn}</b><small>{any ? (rs[0].n || rs.some((r) => r.n) ? '用掉就沒了，再去收集' : '可以一直用') : rs[0].where}</small></header>
            <ul>
              {rs.map((r) => (
                <li key={r.k} className={r.has ? 'on' : ''} style={{ '--pc': r.dc.c } as CSSProperties}>
                  <i aria-hidden="true" /><span>{r.dc.n}</span>{r.n > 0 && <em>×{r.n}</em>}<small>+{Math.round(r.dc.v * 100)}%</small>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// 今天（5.4）：玩家沒在做事時發生的事不再跳字，記在手帳的這一頁——今天的流行色、網站賣了幾件、小店的客人、企業訂單、養殖槽。
// 手寫字、橫線紙；同一類的小事 15 分鐘內併成一行（game.js 的 note），新的在上面，最多列 12 行
function Today() {
  const g = G(), td = g.today?.(), out = g.outbox?.() ?? 0;
  if (!td) return null;
  const sp = g.trend.sp ? g.SP[g.trend.sp] : null, rows = td.log.filter((r) => r.k !== 'trend').slice(-12).reverse();
  const hm = (t: number) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const day = new Date(), wk = '日一二三四五六'[day.getDay()];
  return (
    <div className="rx-today">
      <div className="rx-today-hd"><b>今天</b><span>{day.getMonth() + 1} 月 {day.getDate()} 日（{wk}）</span></div>
      <p className="rx-today-sum">
        {sp && <span className="rx-today-flag"><i style={{ background: sp.color2 ? `linear-gradient(135deg,${sp.color},${sp.color2})` : sp.color }} />流行色：{sp.name}（售價 ×1.35・屋頂的旗子）</span>}
        <span>網站賣出 {td.web} 件{td.inc > 0 ? `，+${g.fmt(td.inc)}` : ''}{out > 0 ? `　出貨箱裡還有 ${out} 個包裹` : ''}</span>
      </p>
      {rows.length ? (
        <ul>{rows.map((r, i) => <li key={`${r.t}${r.k}${i}`}><em>{hm(r.t)}</em><i className={`k-${r.k.replace(/Away|Left|Late/, '')}`} aria-hidden="true" /><span>{r.m}</span></li>)}</ul>
      ) : <p className="rx-today-none">今天還很安靜。把捏捏擺上網站貨架，賣出去的會記在這裡。</p>}
    </div>
  );
}

// 一格：縫線的小布袋（快捷列那排是腰帶上的皮環，左上角是黃銅鉚釘上的數字）。東西包在 .bag-in 裡（key＝那樣東西）：整理、換位置時 bag.js 讓它從舊位置滑過來
// 不用 title（瀏覽器的小提示框像網站）：說明看右邊的吊牌
function Slot({ it, i, sel, hb, dim }: { it?: InvItem; i: number; sel: boolean; hb: boolean; dim: boolean }) {
  const g = G();
  const sp = it ? g.SP[it.t === 'gel' ? it.sp : it.p.sp] : null, k = keyOf(it);
  const name = it && sp ? (it.t === 'gel' ? `${sp.name}凝膠 ${it.n} 份` : `${prodName(g, it.p)}捏捏`) : '空格';
  return (
    <button type="button" className={`rx-slot${sel ? ' sel' : ''}${hb ? ' hb' : ''}${it ? '' : ' empty'}${dim ? ' dim' : ''}`} data-act="hb" data-i={i} data-k={k} aria-label={i < 9 ? `快捷列 ${i + 1}：${name}` : name}>
      {i < 9 && <span className="rx-k">{i + 1}</span>}
      {it && sp && (
        <span className="bag-in" key={k}>
          <SlimeArt kind={it.t === 'gel' ? 'gel' : 'prod'} color={sp.color} color2={sp.color2} cut={it.t === 'prod' ? it.p.cut : undefined} />
          {it.t === 'gel' && <span className="rx-n">{it.n}</span>}
          {it.t === 'prod' && !it.p.crude && <span className={`rx-sgr g${g.gradeOf(it.p).g}`}>{g.gradeOf(it.p).g}</span>}
          {it.t === 'prod' && <span className="rx-dur"><i style={{ width: `${it.p.dur}%`, background: it.p.dur > 50 ? '#34d399' : it.p.dur > 20 ? '#fbbf24' : '#fb7185' }} /></span>}
        </span>
      )}
    </button>
  );
}

function Meter({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <div className="rx-meter"><span>{label}</span><span className="rx-bar"><i style={{ width: `${Math.round(v * 100)}%`, background: color }} /></span><b>{pct(v)}</b></div>
  );
}

// 說明吊牌：牛皮紙、打了一個孔、麻繩綁在背包的扣環上（app/bag.css）；標題用手寫字，數字用清楚的粗體
function Detail({ it, i, hb }: { it?: InvItem; i: number; hb: number }) {
  const g = G(), S = g.S;
  // 手機沒有數字鍵：說「點下面的快捷列」而不是「按 N」
  const where = i < 9 ? `放在快捷列第 ${i + 1} 格${i === hb ? '・正拿在手上' : g.TOUCH ? '・點下面的快捷列拿出來' : '・按 ' + (i + 1) + ' 拿出來'}` : `收在背包裡${g.TOUCH ? '・長按拖到快捷列就能隨手拿' : '・指著它按 1～9 放進快捷列'}`;
  if (!it) {
    return (
      <div className="rx-detail bag-tag none">
        <b className="rx-detail-ttl">我的背包</b>
        <p>凝膠和做好的捏捏都收在這裡。{g.TOUCH ? '點一下看看是什麼；長按就能拿起來換位置。' : '指著格子看看是什麼；按住拖曳就能換位置。'}</p>
        <p>最下面那條皮帶是快捷列：放在 1～9 的東西，走在路上也能隨時拿出來。</p>
        <p className="bag-where">捏捏 {S.stock.length}/{g.cap()}・凝膠 {Object.values(S.gel).reduce((a, b) => a + b, 0)} 份</p>
      </div>
    );
  }
  if (it.t === 'gel') {
    const sp = g.SP[it.sp], rar = g.RAR?.[sp.rar], zone = g.ZONES.find((z) => z.id === sp.zone)?.name;
    return (
      <div className="rx-detail bag-tag" key={`g:${it.sp}`}>
        <div className="rx-detail-hd"><SlimeArt kind="gel" color={sp.color} color2={sp.color2} size={64} /><div><b className="rx-detail-ttl">{sp.name}凝膠</b><span className="bag-qty">× <b>{it.n}</b> 份</span></div></div>
        <p className="bag-meta">{rar && <span className="bag-rar" style={{ '--rc': rar.c } as CSSProperties}>{rar.n}</span>}{zone && <span>來自{zone}</span>}{sp.night && <span>夜行</span>}</p>
        <p className="bag-desc">帶到工坊的加工產線，每 2 份可做成 1 個酥脆捏捏；手作台也能捏出粗製捏捏。</p>
        <p className="bag-where">{where}</p>
      </div>
    );
  }
  const p = it.p, sp = g.SP[p.sp], cut = p.cut ? g.CUTS[p.cut] : null;
  return (
    <div className="rx-detail bag-tag" key={`p:${p.id}`}>
      <div className="rx-detail-hd">
        <SlimeArt kind="prod" color={sp.color} color2={sp.color2} cut={p.cut} size={64} />
        <div><b className="rx-detail-ttl">{prodName(g, p)}捏捏</b><span className="rx-dim">{cut ? `${cut.n}切 · ` : ''}{p.deco.length ? `裝飾 ${p.deco.length} 個` : '無裝飾'}</span></div>
      </div>
      <Meter label="酥脆" v={g.effCrisp(p)} color="#f59e0b" />
      <Meter label="耐久" v={p.dur / 100} color={p.dur > 50 ? '#34d399' : p.dur > 20 ? '#fbbf24' : '#fb7185'} />
      <p className="rx-detail-pr"><GradeStamp p={p} big /><span><span>直播 <b>{g.fmt(g.priceOf(p, 'live'))}</b>{p.played || p.dur < 100 ? '・捏過了，網站不收' : <>・網站 <b>{g.fmt(g.priceOf(p, 'web'))}</b></>}</span><small>{g.priceWhy(p, 'live')}{p.dur < 100 && !p.crude ? `（等級看做好時的酥脆 ${pct(p.crisp)}）` : ''}</small></span></p>
      <p className="bag-desc">可到裝飾桌加上零件（售價再提高），或到直播台／工作電腦販售。拿在手上{g.TOUCH ? '長按手掌' : '按住 E '}可以捏一捏：捏過會變軟、也不能上架網站了；等級章看做好時的酥脆，不會變。</p>
      <p className="bag-where">{where}</p>
    </div>
  );
}

function Equip() {
  const g = G(), S = g.S, ship = g.ship ?? [];
  const row = (has: boolean, name: string, note: string) => (
    <li className={has ? 'on' : ''}><i className="rx-check" aria-hidden="true" /><span>{name}</span><small>{has ? '已擁有' : note}</small></li>
  );
  return (
    <div className="rx-equip">
      <b>裝備</b>
      <ul>
        {row(!!S.own.coat, '保暖衣', '大城市武器店')}
        {row(!!S.own.sword, '長劍', '大城市武器店')}
        <IsleEquip />
      </ul>
      {ship.length > 0 && (
        <>
          <b className="rx-ship-hd">宅配中</b>
          <ul className="rx-ship-list">
            {ship.map((e) => <li key={e.k}><span>{g.OWN[e.k]?.name}</span><small>{e.via === 'web' ? '關上電腦就降落' : '回到中央平地就降落'}</small></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

// 月光谷的小秘密（彩蛋，登記與發現在 game.js 的 regEgg／foundEgg）：找到的寫名字，還沒找到的只給一句提示
const EGG_ZONE: Record<string, string> = { home: '工坊', forest: '中央平地', plain: '中央平地', coast: '海岸', volcano: '火山', snow: '雪原', cave: '山洞', city: '大城市', sky: '空島' };
function Eggs() {
  const list = G().eggs?.() ?? [];
  if (!list.length) return null;
  const n = list.filter((e) => e.found).length;
  return (
    <div className="rx-eggs">
      <div className="rx-eggs-hd"><b>月光谷的小秘密</b><span>已找到 {n} / {list.length}</span></div>
      <ul>
        {list.map((e) => (
          <li key={e.id} className={e.found ? 'on' : ''}>
            <i className="rx-egg-ic" aria-hidden="true">{e.found ? '✦' : '?'}</i>
            <span className="rx-egg-tx">
              <b>{e.found ? e.name : '？？？'}</b>
              {!e.found && e.hint && <small>{e.hint}</small>}
            </span>
            <em>{EGG_ZONE[e.id.split('_')[0]] ?? ''}</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

// 信、卡片與紙條（手上的紙收起來的地方：信、明信片、便條、撕碎的紙條、導覽小卡、收據、傳單）：迷你的紙交錯旋轉、貼一條紙膠帶，新的貼紅色「新」；點一下就在手帳中央抽出來重讀，再點一下或按 E 放回
const CLIP_R = (id: string) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return (h % 9) - 4; };
// 小標兩行時只在「地名｜導覽小卡」之間換行（balance 不認得中文的詞，會把「燈塔」拆成兩行）
const clipName = (n: string) => { if (n.includes("：")) return n.split("：").map((t, i, a) => <span key={i}>{t}{i < a.length - 1 ? "：" : ""}</span>); const m = /^(.+?)(導覽小卡|的明信片)$/.exec(n); return m ? <><span>{m[1]}</span><span>{m[2]}</span></> : n; };
function Clips() {
  // 只有手帳開著時才把重讀的紙畫進 #gwin：#gwin 是所有介面共用的框，換成別的介面時不能留著；旅行速寫另外一區（Sketches），抽出來看也走這裡
  const g = G(), list = (g.papers?.() ?? []).filter((c) => c.v !== 'sketch'), ci = g.kind === 'inv' ? g.clip?.() ?? -1 : -1, cur = ci >= 0 ? g.paperAt?.(ci) : null;
  const host = typeof document !== 'undefined' ? document.getElementById('gwin') : null;
  const view = cur && host ? createPortal(
    <div className="rx-clipview" data-act="clipClose" role="dialog" aria-label={`重讀：${cur.name}`} data-v={cur.v}>
      <div className="rx-clipview-in"><PaperView p={cur} /></div>
      <small className="rx-clipview-tip">{cur.touch ? '點一下放回' : '點一下或按 E 放回'}</small>
    </div>, host) : null;
  if (!list.length) return view;
  return (
    <div className="rx-clips">
      <div className="rx-clips-hd"><b>信、卡片與紙條</b><span>{list.length} 張</span></div>
      <div className="rx-clip-row">
        {list.map((c) => (
          <button key={c.i} type="button" className={`rx-clip v-${c.v}${c.gift ? ' gift' : ''}${c.torn ? ' torn' : ''}${c.gn ? ' gn' : ''}${c.isNew ? ' new' : ''}`} data-act="clipOpen" data-k={c.i} style={{ '--r': `${CLIP_R(c.id + c.t)}deg`, ...(c.acc ? { '--acc': c.acc } : {}) } as CSSProperties} aria-label={`重讀：${c.name}`}>
            <span className="rx-clip-p" aria-hidden="true">{c.v === 'postcard' && c.zone === 'sky' ? <IsleCardArt /> : c.v === 'postcard' && g.postcardImg ? <img src={g.postcardImg(c.zone)} alt="" draggable={false} /> : <i />}</span>
            <small>{clipName(c.name)}</small>
            {c.isNew && <em>新</em>}
          </button>
        ))}
      </div>
      {view}
    </div>
  );
}

// 旅行速寫（第一次到一區時，換區的地名字卡收進手帳的那一頁，game.js 的 zcShow）：速寫本的一頁一頁，照第一次去的順序；點一下在手帳中央抽出來看（和剪貼區共用 clipOpen）
function Sketches() {
  const g = G(), list = (g.papers?.() ?? []).filter((c) => c.v === 'sketch').reverse();
  if (!list.length) return null;
  return (
    <div className="rx-sketches">
      <div className="rx-clips-hd"><b>旅行速寫</b><span>{list.length} / {Object.keys(g.ZSK ?? {}).length || 5} 頁</span></div>
      <div className="rx-clip-row">
        {list.map((c) => {
          const nm = g.ZSK?.[c.zone]?.name ?? c.name;
          return (
            <button key={c.i} type="button" className={`rx-clip v-sketch${c.isNew ? ' new' : ''}`} data-act="clipOpen" data-k={c.i} style={{ '--r': `${CLIP_R(c.id + c.t) * .6}deg` } as CSSProperties} aria-label={`看看速寫：${nm}`}>
              <span className="rx-clip-p" aria-hidden="true" dangerouslySetInnerHTML={{ __html: g.skSvg?.(c.zone) ?? '' }} />
              <small>{nm}</small>
              {c.isNew && <em>新</em>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 探索日誌：下一個要解開的區域與線索（內容規則在 game.js 的 QUEST）
function Quest() {
  const g = G(), k = g.nextQuest(), q = g.qState();
  if (!k) return skyAvail(g) && (g.isleSt || 0) >= 1 && g.isleUi?.('quest:board') ? <IsleLog /> : <div className="rx-quest"><b>探索日誌</b><p>你已經發現了月光谷的所有區域。</p></div>; // 月光谷都找到了：到過雲港之後換成空島這一步的工程單
  const Q = g.QUEST[k], ready = g.questReady(k), made = g.madeIn(Q.from), from = g.ZONES.find((z) => z.id === Q.from)?.name;
  return (
    <div className="rx-quest">
      <b>探索日誌：{Q.title}</b>
      <p dangerouslySetInnerHTML={{ __html: Q.hint }} />
      {!ready && <p className="rx-dim">線索目前被封印：先用{from}的史萊姆做出 {Q.need} 個捏捏，目前 {made}/{Q.need}。</p>}
      {k === 'coast' && (
        <>
          <div className="qprog">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={q.frags.includes(i) ? 'on' : ''} />)}</div>
          <p className="rx-dim">古地圖碎片 {q.frags.length}/5</p>
        </>
      )}
      {k === 'volcano' && ready && (
        <>
          <p className="rx-dim">紙條 {q.notes.length}/3　已點亮 {q.tide.length}/4</p>
          <div dangerouslySetInnerHTML={{ __html: g.tideStepsHTML() + g.hintBlock('tide') }} />
        </>
      )}
    </div>
  );
}

'use client';
/* 沉浸式工作站：game.js 打開介面時會發出 slime:gui（哪一種道具）、切換分頁時發出 slime:tab。
   這裡把道具的外觀（書皮、書頁、螢幕邊框、手機瀏海、機器鉚釘、捲軸…）用 portal 放進介面視窗 #gwin，
   開關與翻頁的動畫在 app/stations.css。視窗裡的內容仍由 game.js 負責。 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type State = { open: boolean; kind: string; prop: string; tab: string; flip: number };

// 各分頁在「電腦」裡的網址（大城市的四間店是走進店裡拿起來看、到櫃台結帳，沒有型錄介面）
const URLS: Record<string, string> = { web: 'shop.squish.tw/my-store', weekly: 'squish.tw/weekly', eshop: 'buy.squish.tw', branch: 'squish.tw/business', codex: 'wiki.squish.tw/slimes' };

export default function StationLayer() {
  const [st, setSt] = useState<State>({ open: false, kind: '', prop: '', tab: '', flip: 0 });
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.getElementById('gwin'));
    const onGui = (e: Event) => {
      const d = (e as CustomEvent<{ open: boolean; kind?: string; prop?: string }>).detail;
      setSt((s) => (d.open ? { ...s, open: true, kind: d.kind || '', prop: d.prop || 'card' } : { ...s, open: false }));
    };
    const onTab = (e: Event) => {
      const d = (e as CustomEvent<{ tab: string; flip: boolean }>).detail;
      setSt((s) => ({ ...s, tab: d.tab, flip: d.flip ? s.flip + 1 : s.flip }));
    };
    addEventListener('slime:gui', onGui);
    addEventListener('slime:tab', onTab);
    return () => { removeEventListener('slime:gui', onGui); removeEventListener('slime:tab', onTab); };
  }, []);

  if (!host || !st.prop) return null;
  return createPortal(<Decor key={st.prop} {...st} />, host);
}

function owner() {
  try { return window.SlimeCloud?.user?.name || ''; } catch { return ''; }
}
const clock = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
// 筆記本頁首的日期章：今天的日期＋遊戲裡的時段（白天、黃昏…）
const stampDay = () => { const d = new Date(), g = window.SlimeGame, ph = g?.DN && g.DN_PHASE ? g.DN_PHASE[g.DN.phase] || '' : ''; return `${d.getMonth() + 1}/${d.getDate()} ${ph}`.trim(); };

function Decor({ prop, tab, flip, kind }: State) {
  const f0 = useRef(flip).current; // 換成這個道具時已經累積的翻頁數：筆記本只在打開之後換頁才翻（不在拿出來的那一刻翻）
  switch (prop) {
    case 'satchel': // 背包（B）：帆布背包從畫面下方拿出來，皮革蓋子往後掀開（app/bag.css）；兩條扣帶、邊上掛著一直晃的史萊姆吊飾；換分頁（背包⇄圖鑑）時內襯的布翻一下
      return (
        <>
          <div className="st-flap" aria-hidden="true"><i className="st-buckle" /></div>
          <div className="st-strap l" aria-hidden="true"><i /></div>
          <div className="st-strap r" aria-hidden="true"><i /></div>
          <div className="st-charm" aria-hidden="true"><i /></div>
          {flip > f0 && <div className="st-rustle" key={flip} aria-hidden="true" />}
        </>
      );
    case 'journal': // 背包＋圖鑑：工坊手帳，皮革書皮翻開，左頁是扉頁，右頁是內容；換分頁時翻頁
      return (
        <>
          <div className="st-left" aria-hidden="true">
            <div className="st-stamp">SQUISH LAB</div>
            <div className="st-book-title">工坊手帳</div>
            <div className="st-owner">{owner() ? `${owner()} 的` : '我的'}採集與收藏紀錄</div>
            <div className="st-doodle"><i /><i /><em /></div>
            <ul className="st-index">
              <li className={tab === 'inv' ? 'on' : ''}>背包・持有物品</li>
              <li className={tab === 'codex' ? 'on' : ''}>圖鑑・發現的史萊姆</li>
            </ul>
            <div className="st-foot">月光谷 · 第一冊</div>
          </div>
          <div className="st-spine" aria-hidden="true" />
          <div className="st-ribbon" aria-hidden="true" />
          <div className="st-cover" aria-hidden="true"><span>工坊手帳</span></div>
          {flip > 0 && <div className="st-flip" key={flip} aria-hidden="true" />}
        </>
      );
    case 'notebook': // 暫停選單：3D 的手把線圈筆記本拿到眼前翻開，這裡是接手後的線圈與邊線外的小塗鴉（12 個線圈和 game.js 的 3D 模型一致）；換頁（選單 ⇄ 地圖）時上一頁往上翻過線圈
      return (
        <>
          {flip > f0 && <div className="st-flip" key={flip} aria-hidden="true" />}
          <div className="st-rings" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>
          <i className="st-star" aria-hidden="true">★</i>
          <i className="st-doodle" aria-hidden="true" />
          <div className="st-stamp" aria-hidden="true"><b>月光谷</b><span>{stampDay()}</span></div>
        </>
      );
    case 'cork': // 公告欄：軟木塞板上的圖釘
      return (
        <>
          <i className="st-pin l" aria-hidden="true" />
          <i className="st-pin r" aria-hidden="true" />
        </>
      );
    case 'monitor': // 工作電腦：螢幕開機，分頁是瀏覽器分頁
      return (
        <>
          <div className="st-url" aria-hidden="true"><i /><span>{URLS[tab] || 'squish.tw'}</span></div>
          <div className="st-glass" aria-hidden="true" />
          <div className="st-boot" aria-hidden="true"><b>SQUISH OS</b></div>
          <div className="st-brand" aria-hidden="true">SQUISH<i /></div>
          <div className="st-stand" aria-hidden="true" />
        </>
      );
    case 'phone': // 直播台：拿起手機
      return (
        <>
          <div className="st-status" aria-hidden="true"><span>{clock()}</span><i className="st-island" /><span className="st-sig"><i /><i /><i /><i /></span><span className="st-bat" /></div>
          <div className="st-home" aria-hidden="true" />
          <div className="st-btn a" aria-hidden="true" /><div className="st-btn b" aria-hidden="true" /><div className="st-btn c" aria-hidden="true" />
        </>
      );
    case 'machine': // 加工產線：控制面板從機器上翻起
      return (
        <>
          <div className="st-hazard" aria-hidden="true" />
          {['tl', 'tr', 'bl', 'br'].map((c) => <i key={c} className={`st-rivet ${c}`} aria-hidden="true" />)}
          <div className="st-leds" aria-hidden="true"><i /><i /><i /></div>
          <div className="st-plate" aria-hidden="true">SQUISH LINE · MK-II</div>
        </>
      );
    case 'mat': // 手作台、裝飾桌：鏡頭俯看桌面上的切割墊
      return (
        <>
          <div className="st-ruler" aria-hidden="true" />
          <div className="st-tool pen" aria-hidden="true" />
          <div className="st-tool knife" aria-hidden="true" />
          <div className="st-label" aria-hidden="true">{kind === 'decor' ? 'DECO MAT' : 'CRAFT MAT'} · A3</div>
        </>
      );
    case 'parchment': // 古地圖石台：羊皮紙從捲軸展開
      return (
        <>
          <div className="st-rod top" aria-hidden="true" />
          <div className="st-rod bottom" aria-hidden="true" />
          <div className="st-compass" aria-hidden="true">N</div>
        </>
      );
    case 'vitrine': // 展示場：展示櫃的玻璃門往兩旁滑開、聚光燈亮起
      return (
        <>
          <div className="st-light" aria-hidden="true" />
          <div className="st-door l" aria-hidden="true" />
          <div className="st-door r" aria-hidden="true" />
          <div className="st-base" aria-hidden="true">SQUISH MUSEUM</div>
        </>
      );
    default:
      return null;
  }
}

'use client';
/* 圖鑑：手帳裡是一頁頁的標本紀錄（依區域分組，貼著照片、蓋上稀有度印章、用正字記數）；
   在工作電腦裡則像百科網站。上方是終局目標「夢想清單」。
   第 5 堂空島（ui.md 10.7）：空島對一般玩家開放（isleLive）之後，夢想清單換成唯讀的「博物館工程」四階段（IslePages.tsx 的 IsleProject，
   資料 quest:project），沒有「完成夢想」按鈕（開館由月光祭的剪綵完成）；最下面多一組「空島」（雲朵、彩虹、風鈴；月光史萊姆照舊在中央平地那一組）。
   空島種的 zone 是 'forest'（計畫書 A2），所以各區那一圈一律排除 s.sky。isleLive 還沒開時，空島種整個不出現（數字也不算），和以前一模一樣。 */
import { G, clamp, type Species } from './game';
import { SlimeArt } from './Art';
import { IsleProject, isleData, type IsleProjData } from './IslePages';

type SkySp = Species & { sky?: string };
const SKY_ZONE = { id: 'sky', name: '空島', acc: '#c4b5fd' }; // 圖鑑的空島分組（不加進 ZONES：存檔摘要的「區域 n/4」、sanitize 會壞，計畫書 2.14）

export default function Codex() {
  const g = G(), S = g.S, live = !!g.isleLive, all = g.SPECIES as SkySp[];
  const skySp = all.filter((s) => s.sky), list = live ? all : all.filter((s) => !s.sky); // 還沒開放：空島種不出現、不算數
  const made = list.filter((s) => (S.codex[s.id]?.made || 0) > 0).length;
  const spGoal = live ? g.GOAL.species : Math.max(1, g.GOAL.species - skySp.length); // GOAL.species＝SPECIES.length（含空島種，主筆裁定 D5）；還沒開放時不算空島種
  const goals: [string, number, number][] = [['製作過所有種類', made, spGoal], ['粉絲數', Math.floor(S.fans), g.GOAL.fans], ['累積營收', Math.floor(S.earned), g.GOAL.earned]];
  const ok = goals.every(([, v, m]) => v >= m);
  const found = list.filter((s) => S.codex[s.id]).length;
  const dreamList = (
    <ul>
      {goals.map(([label, v, m]) => (
        <li key={label} className={v >= m ? 'done' : ''}>
          <i className="rx-check" aria-hidden="true" />
          <span>{label}</span>
          <em>{v.toLocaleString()} / {m.toLocaleString()}</em>
          <span className="rx-bar"><i style={{ width: `${clamp((v / m) * 100, 0, 100)}%` }} /></span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="rx-codex">
      {live ? <IsleProject d={isleData<IsleProjData>('quest:project')} fallback={dreamList} /> : (
        <section className="rx-dream">
          <div className="rx-dream-hd"><b>夢想清單</b><span>開設「夢想捏捏博物館」</span></div>
          <p className="rx-note-line">探索月光谷的所有區域，讓全世界都聽見史萊姆的酥脆聲。</p>
          {dreamList}
          <button className="btn" data-act="finish" disabled={!ok || S.done}>{S.done ? '夢想已達成' : '完成夢想'}</button>
        </section>
      )}

      <div className="rx-codex-hd"><h3>史萊姆圖鑑</h3><span>已發現 {found}/{list.length}</span></div>
      {g.ZONES.map((z) => <Zone key={z.id} z={z} open={S.zones.includes(z.id)} specs={list.filter((s) => s.zone === z.id && !s.sky)} />)}
      {live && skySp.length > 0 && <Zone z={SKY_ZONE} open={(g.isleSt || 0) >= 1} specs={skySp} />}
    </div>
  );
}

// 一個區域的標本頁
function Zone({ z, open, specs }: { z: { id: string; name: string; acc: string }; open: boolean; specs: Species[] }) {
  const g = G(), S = g.S;
  return (
    <section className={`rx-zone${open ? '' : ' closed'}${z.id === 'sky' ? ' isle-zone' : ''}`} style={{ '--zc': z.acc } as React.CSSProperties}>
      <h4><i aria-hidden="true" />{z.name}{!open && <small>尚未開放</small>}</h4>
      <div className="rx-specs">
        {specs.map((s) => {
          const c = S.codex[s.id], rar = g.RAR[s.rar]!, q = g.QUIRK?.[s.id], mn = g.MASTER_N || 10; // q：加工個性的小牌子（產線上的那句）；代工記憶＝親手做的 A 級以上件數
          return (
            <article key={s.id} className={`rx-spec ${c ? 'found' : open ? 'unseen' : 'locked'}`}>
              <div className="rx-spec-pic">
                {c ? <SlimeArt kind="slime" color={s.color} color2={s.color2} size={78} title={s.name} /> : <SlimeArt kind={open ? 'ghost' : 'lock'} size={64} />}
              </div>
              <div className="rx-spec-info">
                <b>{c ? s.name : '？？？'}</b>
                <span className="rx-rar" style={{ '--rc': rar.c } as React.CSSProperties}>{rar.n}</span>
                <small>{c ? `已製作 ${c.made} 個` : open ? `在${z.name}還沒遇過` : '區域尚未開放'}</small>
                {c && c.made > 0 && <Tally n={c.made} />}
                {c && c.made > 0 && q && <small className="rx-spec-craft">{q.tag}・代工記憶 {Math.min(mn, c.a || 0)}/{mn}</small>}
              </div>
              {c && <span className="rx-seal" aria-hidden="true">收錄</span>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

// 正字記數（每 5 個一組，最多畫 4 組）
function Tally({ n }: { n: number }) {
  const groups = Math.min(4, Math.ceil(n / 5));
  return (
    <span className="rx-tally" aria-label={`已製作 ${n} 個`}>
      {Array.from({ length: groups }, (_, i) => <i key={i} data-n={Math.min(5, n - i * 5)} />)}
      {n > 20 && <em>+{n - 20}</em>}
    </span>
  );
}

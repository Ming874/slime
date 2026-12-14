'use client';
/* 暫停選單＝手寫筆記本的一頁。按 Esc 時第一人稱的手把筆記本拿到眼前翻開（game.js 的 heldStep），這一頁的字才浮現；
   線圈、橫線、邊線與日期章在 StationLayer.tsx 與 app/stations.css，這一頁的排版在 app/menus.css。
   左欄：回到遊戲（便利貼）、待辦（儲存、操作說明＝翻到第 1 頁、遊戲製作課＝F2 教學模式、回中央平地；地圖不放在筆記本裡，按 M 或點小地圖攤開）、多人房間；右欄：我的資料（頭像、暱稱、雲端存檔）、設定（音效、小地圖、靈敏度、音量、畫質）、開發者工具。
   按鈕帶 data-act 由 game.js 處理；暱稱輸入框 #acctName 給 game.js 讀。膠帶、印章、塗鴉只放在留白處，不蓋到任何字。 */
import Icon from '@/components/admin/Icon';
import { useState } from 'react';
import { G } from './game';
import { NotebookPage } from './NotePages';

export default function Pause() {
  const g = G(), S = g.S, C = window.SlimeCloud, user = C?.user, status = C?.status() || '';
  const sync = /失敗|連不上|失效/.test(status) ? 'err' : /上傳|秒內|等待/.test(status) ? 'wait' : 'ok';
  const net = g.NET as typeof g.NET & { room?: string; host?: boolean };
  const [pick, setPick] = useState(false), av = g.AVATARS?.find((a) => a.id === S.avatar) || g.AVATARS?.[0];
  const q = S.quality || 'auto';
  // 小地圖的設定（public/game/minimap.js 的 window.SlimeMap）：筆記本裡不再有地圖入口，但「顯示小地圖」關掉之後觸控玩家要有地方打開回來
  const [, bump] = useState(0), mmp = typeof window !== 'undefined' ? window.SlimeMap : undefined;
  if (g.nb?.pg) return <NotebookPage />; // 筆記本翻到別頁：操作說明（第 1 頁的手繪鍵位圖）、刪除我的資料／登出的確認頁（NotePages.tsx）

  return (
    <div className="rx-pause">
      <div className="rx-pcol">
        <button type="button" className="rx-resume" data-act="closeGui">
          <Icon name="play" /><b>回到遊戲</b><kbd>Esc</kbd>
        </button>

        <h3 className="nb-h">待辦</h3>
        <div className="nb-list">
          {g.cfl && <button type="button" data-act="nbPage" data-k="conflict" className="nb-cfl"><Icon name="cloudOff" /><b>雲端存檔</b><small>另一台裝置有較新的進度，選要留哪一份</small></button> /* 雲端存檔衝突還沒選（game.js 的 CFL）：翻到那一頁 */}
          <button type="button" data-act="saveNow"><Icon name="save" /><b>儲存遊戲</b><small>上次 {g.fmtTime(S.last)}</small></button>
          <button type="button" data-act="help"><Icon name="keyboard" /><b>操作說明</b><small>鍵盤與觸控</small></button>
          <button type="button" data-act="teach"><Icon name="school" /><b>遊戲製作課</b><small>50 堂互動小課 · F2</small></button>
          <button type="button" data-act="home" disabled={!!g.riding || !!g.isleAir}><Icon name="home" /><b>{g.isleAir ? '正在滑翔回去' : g.isle ? '搭熱氣球回中央平地' : (g.riding ? g.rideDir === 'c2v' : g.inCity) ? '搭計程車回月光谷' : '回到中央平地'}</b><small>{g.isleAir ? '撐著傘慢慢落下' : g.isle ? '從雲港的碼頭下去' : g.riding ? '已經在車上了' : g.inCity ? '直接坐進招呼站的車' : '回到入口'}</small></button>
          {user?.admin && <a href="/admin" target="_blank" rel="noopener"><Icon name="shield" /><b>管理後台</b><small>允許名單與玩家</small></a>}
        </div>

        {net.on && (
          <section className="rx-room nb-card">
            <div className="rx-room-hd"><b>多人房間 {net.room}</b>{net.host && <span className="tag">你是房主</span>}</div>
            <p className="rx-dim">把房間代碼分享給朋友，就能一起玩。</p>
            <ul>
              {[...net.players.values()].map((p, i) => (
                <li key={i}><i className="rx-dot" style={{ background: p.color || '#22d3ee' }} />{p.name || '玩家'}{(p as { live?: { on?: boolean } }).live?.on && <span className="tag">直播中</span>}</li>
              ))}
            </ul>
            <button type="button" className="nb-btn red" data-act="netLeave">離開房間</button>
          </section>
        )}
      </div>

      <div className="rx-pcol">
        {user && (
          <>
            <h3 className="nb-h">我的資料</h3>
            <section className="rx-acct">
              <button type="button" className={`rx-avatar slime${pick ? ' on' : ''}`} onClick={() => setPick(!pick)} aria-expanded={pick} aria-label="更換頭像" title="點一下更換頭像">
                <span dangerouslySetInnerHTML={{ __html: g.avatarSVG?.(S.avatar || 'mint') || '' }} /><i className="rx-av-edit" aria-hidden="true">換</i>
              </button>
              <div className="rx-acct-main">
                <div className="rx-name-edit">
                  <span className="nb-lbl" aria-hidden="true">暱稱</span>
                  <input id="acctName" key={user.name} defaultValue={user.name} maxLength={12} aria-label="暱稱" autoComplete="off" />
                  <button type="button" className="nb-btn" data-act="acctName">改暱稱</button>
                </div>
                <div className={`rx-sync ${sync}`}><Icon name={sync === 'err' ? 'cloudOff' : 'cloud'} />{status}</div>
              </div>
            </section>
            {pick && g.AVATARS && (
              <section className="rx-avpick" aria-label="選擇頭像">
                <div className="rx-avpick-hd"><b>選一個史萊姆頭像</b><small>目前：{av?.n}史萊姆</small></div>
                <div className="rx-avpick-grid">
                  {g.AVATARS.map((a) => (
                    <button key={a.id} type="button" data-act="avatar" data-k={a.id} className={a.id === (S.avatar || 'mint') ? 'on' : ''} aria-label={a.n + '史萊姆'} aria-pressed={a.id === (S.avatar || 'mint')}>
                      <span dangerouslySetInnerHTML={{ __html: g.avatarSVG?.(a.id) || '' }} /><small>{a.n}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        <h3 className="nb-h">設定</h3>
        <section className="nb-set" aria-label="音效、靈敏度、音量與畫質">
          <button type="button" data-act="sound" className={`nb-row${S.sound ? ' on' : ''}`} aria-pressed={!!S.sound}>
            <i className="nb-check" aria-hidden="true" /><b>音效</b><small>{S.sound ? '開啟' : '關閉'}</small>
          </button>
          {mmp && (
            <>
              <button type="button" className={`nb-row${!mmp.hide ? ' on' : ''}`} aria-pressed={!mmp.hide} onClick={() => { mmp.setHide(!mmp.hide); bump((n) => n + 1); }}>
                <i className="nb-check" aria-hidden="true" /><b>小地圖</b><small>{mmp.touch ? (mmp.hide ? '折成小圓，點它攤開大地圖' : '點它攤開大地圖，放不下時折成小圓') : mmp.hide ? '收起來' : '按 M 攤開大地圖'}</small>
              </button>
              <button type="button" className={`nb-row${mmp.north ? ' on' : ''}`} aria-pressed={mmp.north} onClick={() => { mmp.setNorth(!mmp.north); bump((n) => n + 1); }}>
                <i className="nb-check" aria-hidden="true" /><b>小地圖北朝上</b><small>{mmp.north ? '北固定在上面' : '跟著我轉'}</small>
              </button>
            </>
          )}
          <button type="button" data-act="sens" className="nb-row">
            <b>滑鼠靈敏度</b>
            <span className="rx-pips3" aria-hidden="true">{g.SENS_N.map((n, i) => <i key={n} className={i <= S.sens ? 'on' : ''} />)}</span>
            <small>{g.SENS_N[S.sens]}（點一下切換）</small>
          </button>
          <label className="nb-row"><b>音樂</b><input type="range" min={0} max={100} step={5} defaultValue={Math.round((S.vol?.music ?? .6) * 100)} data-vol="music" aria-label="音樂音量" /></label>
          <label className="nb-row"><b>音效音量</b><input type="range" min={0} max={100} step={5} defaultValue={Math.round((S.vol?.sfx ?? .9) * 100)} data-vol="sfx" aria-label="音效音量" /></label>
          <div className="rx-qual nb-row" role="group" aria-label="畫質"><b>畫質</b>{(['auto', 'high', 'low'] as const).map((k) => (
            <button key={k} type="button" data-act="quality" data-k={k} className={q === k ? 'on' : ''} aria-pressed={q === k}>{{ auto: '自動', high: '高', low: '低' }[k]}</button>
          ))}</div>
          {(() => { /* 畫質是這台裝置的（game.js 的 GFX）：省電畫質（LOW）的原因；換了要重新載入才套用（世界照畫質建，玩到一半不能換） */
            const gi = g.gfx?.(); if (!gi) return null;
            return <div className="nb-row rx-gfx"><small>{gi.reload ? (gi.next ? '重新載入後換成省電畫質' : '重新載入後換成完整畫質') : gi.low ? `目前是省電畫質${gi.why ? `（${gi.why}）` : ''}` : '目前是完整畫質，太卡會自動調低'}</small>
              {gi.reload && <button type="button" data-act="gfxReload">現在重新載入</button>}</div>;
          })()}
          {(() => { /* 第 5 堂空島：弓的輔助瞄準（public/game/sky-bow.js 的 ui.aim；買了弓才有這一列；自動＝手機大、桌機小） */
            const a = g.isleUi?.('bow:aim') as { v: number; auto: string; opts: [number, string][] } | null | undefined;
            return a ? <div className="rx-qual nb-row" role="group" aria-label="弓的輔助瞄準" style={{ flexWrap: 'wrap' }}><b>輔助瞄準</b>{a.opts.map(([v, t]) => (
              <button key={v} type="button" data-act="isle" data-k={`bow:aim:${v}`} className={a.v === v ? 'on' : ''} aria-pressed={a.v === v} title={v === -1 ? `自動＝${a.auto}` : undefined}>{t}</button>
            ))}</div> : null;
          })()}
          {(() => { /* 第 5 堂空島：風暴王的陪伴模式（public/game/sky-boss.js 的 ui.set／cmd.comp；和輔助瞄準一樣，買了弓才有這一列） */
            const b = g.isleUi?.('bow:aim') ? (g.isleUi?.('boss:set') as { comp: number } | null | undefined) : null;
            return b ? <div className="rx-qual nb-row" role="group" aria-label="風暴王的陪伴模式" style={{ flexWrap: 'wrap' }}><b>陪伴模式</b>{([[0, '自動'], [1, '一直開'], [2, '不要']] as const).map(([v, t]) => (
              <button key={v} type="button" data-act="isle" data-k={`boss:comp:${v}`} className={b.comp === v ? 'on' : ''} aria-pressed={b.comp === v} title={v === 0 ? '自動＝被雲接住兩次之後打開' : undefined}>{t}</button>
            ))}</div> : null;
          })()}
          {g.creditsHTML?.() ? <div className="rx-credits" dangerouslySetInnerHTML={{ __html: g.creditsHTML() }} /> : null}
        </section>

        {user?.dev && (
          <section className="rx-dev nb-sticky" aria-label="開發者工具">
            <div className="rx-room-hd"><b>開發者工具</b><span className="tag">測試用</span></div>
            <p className="rx-dim">已解鎖 {g.ZONES.filter((z) => S.zones.includes(z.id)).map((z) => z.name).join('、')}（{S.zones.length}/{g.ZONES.length}）</p>
            <button type="button" className="nb-btn" data-act="devZones" disabled={S.zones.length >= g.ZONES.length && !!S.own.coat}>
              {S.zones.length >= g.ZONES.length && S.own.coat ? '全部地圖都已解鎖' : '解鎖全部地圖（含保暖衣）'}
            </button>
            {/* 第二幕「月光回來」（story.js）：一根一根點亮遺跡的石柱（照樣飛光點、敲鐘）；四根都亮了就撥到入夜、演一次巨樹開花（可以重演） */}
            <button type="button" className="nb-btn" data-act="devMoon">
              {(() => { const n = [0, 1, 2, 3].filter((i) => ((S.moon?.l ?? 0) >> i) & 1).length; return n < 4 ? `月光：點亮遺跡的下一根石柱（${n}/4）` : '月光：撥到入夜、演一次巨樹開花'; })()}
            </button>
            {/* 第 5 堂空島（public/game/sky.js 的 isleDev）：傳送、跳主線步數、風暴王、時間、效能數字、重設 */}
            <div className="rx-room-hd"><b>空島</b><span className="tag">{g.isle ? `在空島上・第 ${g.isleSt ?? 0} 步` : `主線第 ${g.isleSt ?? 0} 步`}</span></div>
            <div className="rx-dev-row">
              {[['tp:P', '雲港'], ['tp:R', '牧場'], ['tp:W', '彩虹'], ['tp:B', '風鈴'], ['tp:S', '風暴台'], ['tp:M', '月光之巔'], ['tp:G', '回地面']].map(([k, t]) => <button key={k} type="button" className="nb-btn" data-act="devSky" data-k={k}>{t}</button>)}
            </div>
            <div className="rx-dev-row">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => <button key={n} type="button" className="nb-btn" data-act="devSky" data-k={`st:${n}`} aria-pressed={(g.isleSt ?? 0) === n}>步 {n}</button>)}
            </div>
            <div className="rx-dev-row">
              {[['boss:0', '風暴王一'], ['boss:1', '風暴王二'], ['boss:2', '風暴王三'], ['bwin', '打贏'], ['time:day', '白天'], ['time:dusk', '黃昏'], ['time:night', '夜晚'], ['perf', '效能數字'], ['reset', '重設空島']].map(([k, t]) => <button key={k} type="button" className="nb-btn" data-act="devSky" data-k={k}>{t}</button>)}
            </div>
          </section>
        )}
      </div>

      <footer className="rx-pfoot">
        <button type="button" className="rx-quit" data-act="toTitle"><Icon name="exit" />儲存並回到主選單</button>
        <div className="rx-pause-links">
          <span>按 Esc、切換畫面、開關介面時都會自動儲存</span>
          <span>
            {user && <><button type="button" data-act="logout">登出</button>·<button type="button" data-act="delMe">刪除我的資料</button>·</>}
            <a href="/privacy" target="_blank" rel="noopener">隱私權政策</a>
          </span>
        </div>
      </footer>
    </div>
  );
}

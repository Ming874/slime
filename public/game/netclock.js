'use strict';
/* ============================================================
   多人連線的共同時鐘：同一個房間看到同一個天色
   日夜（game.js 的 dnUpdate）原本各自用自己裝置的 Date.now()＋W.dnOff。每台電腦的時鐘差幾秒到幾分鐘（或有人用開發者工具撥過），
   同一個房間裡一個人還在黃昏、另一個人已經入夜，月光洞窟、星空、配樂都對不上。現在：
   - 客人連上房主後做 NTP 式的來回量測：客人送 a＝送出當下的 performance.now()，房主立刻回 h＝房主的 Date.now() 與 o＝房主的撥時，
     客人收到時記 p2。來回延遲 rtt＝p2 − a，時鐘差 th＝h − (a + p2) / 2（房主的 Date.now 減客人的 performance.now）。
     單程不對稱最多造成 ±rtt/2 的誤差，所以保留最近 8 次、取延遲最小的那次；剛連上時連發 6 次（約 1 秒），之後每 5 秒一次追漂移。
   - 客人用 performance.now()（單調時鐘，不受系統時間影響）＋th 推算房主的時間：客人自己的系統時鐘被撥動也不會跟著跳。
     房主的系統時鐘跳了（被撥、筆電睡醒）時房主立刻廣播（j）；客人量到的新樣本跟估計值對不上（±rtt/2 解釋不了）也當成跳動，清掉舊樣本重量。
   - 房主撥時間（W.dnOff：開發者工具、月光祭的重演、空島的 isleDev）會立刻廣播新的 o，客人跟著走；
     客人自己撥的時間在房間裡不生效（提示一次），離開房間才換回自己的時間。
   - 天色一律寫成「斜率 1 的直線＋校正量」：秒數 = performance.now()/1000 + k + corr，k 是目前的基準
     （自己：系統時鐘＋撥時；客人：房主的時鐘＋房主的撥時）。基準換了（加入房間、離開房間、房主撥時間、量測修正）就把前後的差吸收進 corr，
     corr 依差距大小在 0.25～3.5 秒內用 smoothstep 收回 0：天色是一段很快的縮時，不會瞬間跳過去；差值取最短的方向（一天 600 秒，最多 ±300 秒）。
     自己（單人或房主）撥時間照舊立刻生效（開發者工具要馬上看到）。
   - 意外斷線、game.js 的 netLost 正在自動重連時，先沿用房主的時鐘最多 25 秒（重連上就不會來回擺）；
     只在重連真的排著（NET.retryT 計時中或 netJoin 正在連）才沿用：重連放棄（找不到房間）、回標題、登出都立刻開始慢慢回到自己的時間。
   效能：每格幾次加減；網路上每 5 秒一則十幾個位元組的量測。
   訊息：只有一種 { t: 'clk' }，經 netClean（game.js 的 RELAY.clk → nclkClean）清洗；它是點對點的量測，房主收到後回給送的人、不轉發，
   客人只聽房主送來的（hostRecv／clientRecv 各一行攔下來）。
   這個檔案在 game.js 之前載入：最上層只放函式與資料，用到的 game.js 全域（W、NET、DAY_LEN、bcast、toast…）都在函式被呼叫時才讀。
   ============================================================ */
const NCLK = {
  mode: 'own',      // 'own'＝自己的時鐘；'host'＝房主的時鐘（客人量好之後，或斷線重連中）
  pm: 'own',        // nclkPick 這一格選的模式（寫在這裡，不回傳陣列：每格都跑，不配置記憶體）
  k: null,          // 目前的基準（秒）：天色秒數 = performance.now()/1000 + k
  c0: 0, cT: 0, cD: 1, // 校正量：起始值（秒）、開始時間（performance.now 毫秒）、收回 0 的長度（秒）
  sess: '',         // 量測屬於哪個房間（NET.room）；換房間或離開就作廢
  smp: [],          // 量測樣本 { th, rtt, at }
  th: null, rtt: 0, // 採用的時鐘差（毫秒：房主的 Date.now ≈ performance.now() + th）與它的來回延遲
  o: 0,             // 房主的撥時（秒，0～600）
  ok: false,        // 量好了，可以改用房主的時鐘
  pingAt: 0, sent: 0, lostAt: 0,
  myOff: null,      // 客人：加入時自己的 W.dnOff（在房間裡又撥了就提示一次）
  hO: null, hDp: null, // 房主：上次廣播的撥時、Date.now − performance.now（偵測系統時鐘跳動）
  rate: new Map(),  // 房主：每位客人的量測次數限制
  off: false,       // 測試用：true＝回到舊的算法（各自的時鐘，不同步）
};
const NCLK_BURST = 6, NCLK_GAP = 160, NCLK_EVERY = 5000, NCLK_HOLD = 25000, NCLK_KEEP = 8;
const nclkMod = x => ((x % DAY_LEN) + DAY_LEN) % DAY_LEN;
const nclkWrap = x => nclkMod(x + DAY_LEN / 2) - DAY_LEN / 2; // 最短的方向：−300～+300 秒
const nclkFin = v => typeof v === 'number' && Number.isFinite(v);

// 校正量（秒）：c0 在 cD 秒內用 smoothstep 收回 0
function nclkCorr(p) {
  if (!NCLK.c0) return 0;
  const u = (p - NCLK.cT) / 1000 / NCLK.cD; if (u >= 1) { NCLK.c0 = 0; return 0; }
  return u <= 0 ? NCLK.c0 : NCLK.c0 * (1 - u * u * (3 - 2 * u));
}
// 基準從 k1 換成 k2（d＝k1 − k2）：畫面上的時間這一刻不變，差值交給 corr 慢慢收掉；差越多收得越久（最多 3.5 秒）
function nclkBlend(d, p) {
  const c = nclkWrap(d + nclkCorr(p)), a = Math.abs(c);
  NCLK.c0 = a < 1e-4 ? 0 : c; NCLK.cT = p; NCLK.cD = a < 1 ? .25 + a * .5 : Math.min(3.5, .8 + a / 110);
}
function nclkReset(room) {
  Object.assign(NCLK, { sess: room, smp: [], th: null, rtt: 0, ok: false, pingAt: 0, sent: 0, lostAt: 0, myOff: room ? (W.dnOff || 0) : null });
}
// 現在該用誰的時鐘：回傳基準 k，模式寫進 NCLK.pm（'own'／'host'）。dnUpdate 每格都會跑到這裡，所以不建新陣列或物件
function nclkPick(p) {
  const own = (Date.now() - p) / 1000 + (W.dnOff || 0);
  NCLK.pm = 'own'; if (NCLK.off) return own;
  let cli = false, host = false;
  try {
    cli = NET.on && !NET.host;
    if (cli && NET.room !== NCLK.sess) nclkReset(NET.room); // 換了房間：舊的量測不能用
    if (cli && NCLK.ok) { host = true; NCLK.lostAt = 0; }
    // 意外斷線、重連真的還排著（netLost 的計時器 NET.retryT 還在，或 netJoin 正在連 NET.peer）：先沿用房主的時鐘。
    // 重連放棄（找不到房間、連不上）、回標題、登出都會經過 netLeave（retryT 歸零、peer 清掉），這裡就馬上開始縮時回到自己的時間，不會再等滿 25 秒
    else if (!NET.on && NCLK.ok && NET.retry > 0 && (NET.peer || NET.retryT) && NET.room === NCLK.sess) {
      if (!NCLK.lostAt) NCLK.lostAt = p;
      host = p - NCLK.lostAt < NCLK_HOLD;
    }
  } catch (_) { return own; } // game.js 還沒跑到 NET（不會發生，保險）
  if (!host && !cli && NCLK.sess) nclkReset(''); // 離開房間、重連失敗或自己開了房間：量測作廢
  if (!host) return own;
  NCLK.pm = 'host'; return NCLK.th / 1000 + NCLK.o;
}
/* 日夜用的秒數（game.js 的 dnUpdate 取 600 秒的餘數）：單人、房主＝Date.now()/1000 + W.dnOff（跟以前一模一樣）；客人＝房主的這個數字 */
function dnNow() {
  const p = performance.now(), k = nclkPick(p), mode = NCLK.pm;
  if (NCLK.k != null && k !== NCLK.k && (mode !== 'own' || NCLK.mode !== 'own')) nclkBlend(NCLK.k - k, p); // 自己撥時間、系統時鐘：照舊立刻生效
  NCLK.k = k; NCLK.mode = mode;
  return p / 1000 + k + nclkCorr(p);
}
/* 共同的「現在」（毫秒）：客人＝房主的 Date.now()，其他＝自己的。給要跟房間一致、又不是天色的東西用（週末市集開不開） */
function netNow() { return NCLK.mode === 'host' && NCLK.th != null ? performance.now() + NCLK.th : Date.now(); }

/* ---------- 訊息 ---------- */
// RELAY.clk：a＝客人的 performance.now（毫秒）、h＝房主的 Date.now（毫秒）、o＝房主的撥時（0～600 秒）、j＝房主的系統時鐘剛跳過
function nclkClean(m) {
  const o = { t: 'clk' };
  if (nclkFin(m.a) && m.a >= 0 && m.a < 1e12) o.a = m.a;
  if (nclkFin(m.h) && m.h > 1e12 && m.h < 1e14) o.h = m.h;
  if (nclkFin(m.o)) o.o = nclkMod(m.o);
  if (m.j) o.j = 1;
  return o;
}
// 房主：客人來量時間，馬上回（不轉發給別人）；每位客人每秒最多 12 次
function nclkHost(id, m) {
  const c = NET.conns.get(id); if (!c || !c.open || m.a == null) return;
  const now = performance.now(), r = NCLK.rate.get(id) || { t: now, n: 0 };
  if (now - r.t > 1000) { r.t = now; r.n = 0; } if (++r.n > 12) return; NCLK.rate.set(id, r);
  if (NCLK.rate.size > 32) for (const [k, v] of NCLK.rate) if (now - v.t > 5000) NCLK.rate.delete(k);
  try { c.send({ t: 'clk', a: m.a, h: Date.now(), o: nclkMod(W.dnOff || 0) }); } catch (_) { }
}
// 客人：收到房主的回覆（量測樣本）或廣播（撥時、時鐘跳動）
function nclkRecv(m, from) {
  if (!m || NCLK.off || !NET.on || NET.host) return;
  if (from && from !== 'squishlab-' + String(NET.room || '').toLowerCase()) return; // 只聽房主的
  if (NET.room !== NCLK.sess) nclkReset(NET.room);
  if (m.o != null) NCLK.o = m.o; // 同一條可靠、照順序的連線：最後收到的就是最新的
  if (m.j) { NCLK.smp = []; NCLK.sent = 0; NCLK.pingAt = 0; } // 房主的時鐘跳了：舊樣本作廢，下一個節拍就重新連發
  if (m.a == null || m.h == null) return;
  const p2 = performance.now(), rtt = p2 - m.a; if (!(rtt >= 0 && rtt < 10000)) return; // 不是這一輪送出去的
  const s = { th: m.h - (m.a + p2) / 2, rtt, at: p2 };
  // 跟目前的估計對不上（±rtt/2 解釋不了）：房主的時鐘跳過，或這台電腦睡過一覺（performance.now 停過）
  if (NCLK.th != null && Math.abs(s.th - NCLK.th) > (rtt + NCLK.rtt) / 2 + 300) NCLK.smp = [];
  NCLK.smp.push(s); if (NCLK.smp.length > NCLK_KEEP) NCLK.smp.shift();
  let b = s; for (const q of NCLK.smp) if (p2 - q.at < 60000 && q.rtt < b.rtt) b = q; // 延遲最小的那次；一分鐘前的不算
  NCLK.th = b.th; NCLK.rtt = b.rtt;
  if (NCLK.smp.length >= 3) NCLK.ok = true;
}
/* 網路節拍（game.js 的 netTick，每 0.1 秒）：客人送量測；房主發現自己撥了時間或系統時鐘跳了就廣播 */
function nclkTick() {
  if (NCLK.off || !NET.on) return; const p = performance.now();
  if (NET.host) {
    const o = nclkMod(W.dnOff || 0), dp = Date.now() - p, jump = NCLK.hDp != null && Math.abs(dp - NCLK.hDp) > 500;
    if (NCLK.hO == null || Math.abs(nclkWrap(o - NCLK.hO)) > .01 || jump) { if (NCLK.hO != null && NET.conns.size) bcast({ t: 'clk', h: Date.now(), o, j: jump ? 1 : 0 }); NCLK.hO = o; }
    NCLK.hDp = dp; return;
  }
  NCLK.hO = NCLK.hDp = null;
  if (!NET.hc || !NET.hc.open) return;
  if (NET.room !== NCLK.sess) nclkReset(NET.room);
  const n = NCLK.smp.length, gap = n < NCLK_BURST && NCLK.sent - n < 10 ? NCLK_GAP : NCLK_EVERY; // 舊版房主不回：連發 10 次沒回音就放慢
  if (p - NCLK.pingAt >= gap) { NCLK.pingAt = p; NCLK.sent++; try { NET.hc.send({ t: 'clk', a: p }); } catch (_) { } }
  if (!NCLK.ok && n && p - NCLK.smp[0].at > 1200) NCLK.ok = true; // 掉了幾次回覆：一兩個樣本也先用（之後每 5 秒會再修正）
  const mo = W.dnOff || 0;
  if (NCLK.myOff != null && mo !== NCLK.myOff) { NCLK.myOff = mo; toast('多人房間的天色跟著房主走；你撥的時間離開房間後才會生效'); }
}
// 測試與除錯：目前的同步狀態
function nclkInfo() {
  const p = performance.now();
  return { mode: NCLK.mode, ok: NCLK.ok, n: NCLK.smp.length, sent: NCLK.sent, th: NCLK.th, rtt: NCLK.rtt, o: NCLK.o, corr: nclkCorr(p), sess: NCLK.sess };
}

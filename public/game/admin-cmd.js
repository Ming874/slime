'use strict';
/* ============================================================
   管理員指令列（用打的指令）
   - 管理員按 / ：指令列從畫面下方滑出（像遊戲的聊天列），遊戲照常在動，不開畫面中央的卡片。
   - 輸入時上方那張筆記紙列出可用指令（名稱、參數、一句說明），隨輸入即時篩選；打到參數時改列參數的候選
     （/tp 的地點、/time 的時段、/give 的物品與史萊姆種類…）。輸入框裡淡色的字＝目前的補全。
   - 鍵：Tab 接受目前的補全；↑↓ 選擇（輸入框只有 / 、或正在翻歷史時＝叫回之前的指令）；Enter 執行（Shift＋Enter 執行但不關）；Esc 關閉。
   - 執行結果用一行小字回饋在指令列上方（關掉之後在原處留幾秒）；執行期間 toast 暫時接到回饋列，不洗版。
   - 非管理員按 / ：整場遊戲只提示一次「只有管理員可以使用指令」。
   - 多人聊天（T／Enter）：指令列開著時借用 CHAT.open（滑鼠不會被鎖回去、合作模式的空白鍵不會被吃掉、聊天列不會同時打開）；
     管理員在聊天列打的第一個字是 / ，就直接換成指令列。
   - 觸控：筆記本「管理員」分頁的「指令列」鈕（data-act="admCmd"）打開；候選可以點，右邊有「執行」與關閉鈕。
   這個檔案在 game.js 之前載入：最上層只放函式與資料，用到的 game.js 全域（S、P、W、GUI、CHAT、toast、admAct…）都在函式被呼叫時才讀（regions.js 檔頭的規則）。
   game.js 只有一個掛勾：bindInput 的 keydown 按 / 時呼叫 admCmdKey(e)。樣式在 app/admin-cmd.css。
   ============================================================ */
const ACMD = { el: null, inp: null, on: false, sel: 0, nav: false, ctx: null, hist: null, hi: -1, draft: '', told: false, booted: false, echoT: 0, chat: false, spd: false };
const ACMD_HKEY = 'slime.acmd.hist';
const ACMD_TIMES = [['day', '白天', ['白天', '早上']], ['dusk', '黃昏', ['黃昏', '傍晚']], ['night', '夜晚', ['夜晚', '晚上']], ['dawn', '黎明', ['黎明', '清晨']], ['real', '回到真實時間', ['真實', '現在']]];
// 地點的別名（英文、口語）；地面的鍵是 game.js 的 ADM_TP，空島的鍵是 ISLE_MAP.isles
const ACMD_GROUND_K = { base: ['home', 'workshop', '工坊', '平地'], coast: ['beach', 'sea', '海邊'], volcano: ['lava', 'fire'], snow: ['ice', '雪地'], city: ['town', '城市'] };
const ACMD_ISLE_K = { P: ['port', 'cloud'], n: ['view', 'lookout'], R: ['ranch', 'farm'], W: ['waterfall', 'rainbow'], B: ['bell', 'chime'], S: ['storm'], M: ['moon', 'peak'] };
const ACMD_ISLE_SUB = [['st', '空島進度：第 0～8 步'], ['tp', '傳送到某座島（P R W B S M n，G＝回地面）'], ['perf', '開關空島效能框'], ['time', '空島的時段 day｜dusk｜night｜dawn'],
  ['own', '拿一件空島裝備'], ['gel', '空島凝膠：種類 數量'], ['pad', '測試踏板 on｜off'], ['reset', '重設空島進度（小心）']];

// 指令表：n＝名稱、a＝參數說明、d＝一句說明、k＝中文別名（也拿來篩選）、need＝必填參數個數、max＝最多幾個參數、args(j, a)＝第 j 個參數的候選、run(a)＝執行
const ACMD_CMDS = [
  { n: 'help', a: '[指令]', d: '列出全部指令，或看某個指令的用法', k: ['說明', '幫助', '指令'], max: 1,
    args: j => j === 0 ? ACMD_CMDS.map(c => ({ v: c.n, label: '/' + c.n, a: c.a, d: c.d })) : [], run: a => acmdHelp(a[0]) },
  { n: 'god', a: '[on｜off]', d: '開關上帝視角（從天上看整個世界）', k: ['上帝', '俯瞰', '空拍'], max: 1,
    args: j => j === 0 ? [{ v: 'on', d: '打開' }, { v: 'off', d: '關掉' }] : [], run: a => acmdGod(a[0]) },
  { n: 'tp', a: '<地點｜x z [y]>', d: '傳送到地點或座標（含空島）', k: ['傳送', '瞬移'], need: 1, max: 3, args: (j, a) => acmdTpArgs(j, a), run: a => acmdTp(a) },
  { n: 'time', a: '<day｜dusk｜night｜dawn｜real>', d: '撥到白天、黃昏、夜晚、黎明，或回到真實時間', k: ['時間', '時段'], need: 1, max: 1,
    args: j => j === 0 ? ACMD_TIMES.map(t => ({ v: t[0], d: t[1], k: t[2] })) : [], run: a => acmdTime(a[0]) },
  { n: 'give', a: '<money｜gel｜own> …', d: '給自己資金、凝膠或設備', k: ['給', '資金', '凝膠', '設備'], need: 1, max: 3, args: (j, a) => acmdGiveArgs(j, a), run: a => acmdGive(a) },
  { n: 'fans', a: '[數量]', d: '粉絲加上數量（預設 100）', k: ['粉絲'], max: 1, args: j => j === 0 ? acmdNums([100, 1000, 10000]) : [], run: a => acmdFans(a[0]) },
  { n: 'xp', a: '[數量｜lv]', d: '加經驗；不給數量＝直接升一級', k: ['經驗', '升級', '等級'], max: 1,
    args: j => j === 0 ? [{ v: 'lv', d: '升一級' }, ...acmdNums([50, 200, 1000])] : [], run: a => acmdXp(a[0]) },
  { n: 'unlock', a: '', d: '解鎖全部地圖：四個區域、能量門、山洞與保暖衣', k: ['解鎖', '地圖'], run: () => acmdQuiet(() => devUnlockZones(), '已解鎖全部地圖') },
  { n: 'sky', a: '<st｜tp｜perf｜…> [參數]', d: '空島的開發者工具（轉給 isleDev）', k: ['空島'], need: 1, max: 4, args: (j, a) => acmdSkyArgs(j, a), run: a => acmdSky(a) },
  { n: 'speed', a: '[倍數]', d: '走路速度倍率（1＝正常，最多 6）；不給數字＝看目前的倍率', k: ['速度', '跑快'], max: 1,
    args: j => j === 0 ? [{ v: '1', d: '正常' }, { v: '1.5', d: '快一點' }, { v: '2', d: '兩倍' }, { v: '3', d: '三倍' }, { v: '5', d: '飛快' }] : [], run: a => acmdSpeed(a[0]) },
  { n: 'save', a: '', d: '立刻存檔並上傳雲端', k: ['存檔', '儲存'], run: () => acmdSave() },
  { n: 'heal', a: '', d: '體溫回滿、解除凍僵', k: ['解凍', '體溫', '回復'], run: () => acmdAdm('warm') },
  { n: 'slimes', a: '[數量]', d: '在身邊生成史萊姆（預設 5 隻）', k: ['史萊姆', '生成'], max: 1, args: j => j === 0 ? acmdNums([5, 10, 20]) : [], run: a => acmdSlimes(a[0]) },
  { n: 'fps', a: '', d: '顯示／隱藏效能監測（FPS、GPU 或 CPU 繪圖、每格時間、瓶頸）', k: ['效能', '幀率', '效能監測', 'GPU', 'CPU'], run: () => acmdAdm('fps') },
];

/* ---------- 小工具 ---------- */
const acmdOk = (m, keep) => ({ ok: 'ok', m, keep });
const acmdWarn = m => ({ ok: 'warn', m });
const acmdNo = m => ({ ok: 'err', m });
const acmdIsNum = s => s != null && s !== '' && /^[-+]?\d*\.?\d+$/.test(String(s));
const acmdNums = ns => ns.map(n => ({ v: String(n) }));
const acmdEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const acmdLow = s => String(s || '').toLowerCase();
// 找指令：名稱或別名完全相同優先，其次唯一的開頭相同（/ti＝/time，和 Enter、補全一致）
function acmdFind(name) {
  const q = acmdLow(name).replace(/^\//, ''); if (!q) return null;
  const c = ACMD_CMDS.find(c => c.n === q) || ACMD_CMDS.find(c => (c.k || []).includes(q)); if (c) return c;
  const pre = ACMD_CMDS.filter(c => c.n.startsWith(q)); return pre.length === 1 ? pre[0] : null;
}
// 從候選裡找一個：完全相同（名稱或別名）優先，其次唯一的開頭相同；回傳 { hit } 或 { many }
function acmdPick(list, q) {
  const s = acmdLow(q); if (!s) return {};
  const eq = list.find(c => acmdLow(c.v) === s || (c.k || []).some(k => acmdLow(k) === s)); if (eq) return { hit: eq };
  const pre = list.filter(c => acmdLow(c.v).startsWith(s) || (c.k || []).some(k => acmdLow(k).startsWith(s)));
  return pre.length === 1 ? { hit: pre[0] } : pre.length ? { many: pre } : {};
}
// 執行期間把 toast 接過來：回傳最後一則訊息（沒有就用 fb）
function acmdQuiet(fn, fb) {
  const t0 = window.toast, out = []; window.toast = m => { out.push(String(m)); };
  let r; try { r = fn(); } finally { window.toast = t0; }
  const m = out.length ? out[out.length - 1] : fb, o = /只有|沒有這|裡沒有|已經是最高|無法/.test(m || '') ? acmdWarn(m) : acmdOk(m != null ? m : '完成');
  o.r = r; return o;
}
const acmdAdm = k => typeof admAct === 'function' ? acmdQuiet(() => admAct(k)) : acmdNo('控制台還沒載入');
// 換場：用空島的雲殼（不硬切）；雲殼正在用就回 false
function acmdFlash(to, fn) { if (typeof isleFlash === 'function') return isleFlash(to, 'tp', fn); fn(); return true; }
// 傳送：fn 回 false＝雲殼正忙（剛載入、別的傳送還沒散開），每 0.1 秒再試，最多 4 秒
function acmdGo(fn, msg) {
  if (fn() !== false) return acmdOk(msg);
  let n = 40; const again = () => { if (fn() === false && --n > 0) setTimeout(again, 100); }; setTimeout(again, 100);
  return acmdOk(msg + '（等這一陣雲散開）');
}

/* ---------- 各指令 ---------- */
function acmdHelp(name) {
  if (name) { const c = acmdFind(name); if (!c) return acmdNo(`沒有「/${name}」這個指令`); acmdSet('/' + c.n + (c.max ? ' ' : '')); return acmdOk(`/${c.n} ${c.a} — ${c.d}`, true); }
  acmdSet('/'); return acmdOk(`共 ${ACMD_CMDS.length} 個指令：Tab 補全、↑↓ 選擇、Enter 執行、Esc 關閉`, true);
}
// 上帝視角：admin-god.js 的 godToggle(want)（want 省略＝切換）；狀態看 GOD.on 且在飛（ph 'fly'；關掉後的緩降不算開著）
function acmdGodOn() { return typeof GOD !== 'undefined' && !!GOD && !!GOD.on && GOD.ph === 'fly'; }
function acmdGod(arg) {
  if (typeof godToggle !== 'function') return acmdWarn('上帝視角還沒裝好（admin-god.js 沒有載入）');
  const want = arg == null || arg === '' ? undefined : /^(on|1|開|打開|true)$/i.test(arg) ? true : /^(off|0|關|關掉|false)$/i.test(arg) ? false : null;
  if (want === null) return acmdNo('用法：/god [on｜off]');
  const was = acmdGodOn(); if (want === was) return acmdOk(was ? '上帝視角本來就開著' : '上帝視角本來就關著');
  const r = acmdQuiet(() => godToggle(want)), on = acmdGodOn(); if (on === was) return acmdWarn(r.m !== '完成' ? r.m : '上帝視角現在不能切換');
  return acmdOk(on ? '上帝視角：開（WASD 飛、空白上升、C 下降；再打 /god 落地）' : '上帝視角：關，正在落地');
}
function acmdPlaces() {
  const out = [], tp = typeof ADM_TP === 'object' ? ADM_TP : {}, im = typeof ISLE_MAP === 'object' && ISLE_MAP.isles;
  for (const [k, d] of Object.entries(tp)) if (k !== 'sky' || !im) out.push({ v: d[0].replace(/（.*）/, ''), d: k === 'sky' ? '空島' : '地面', k: [k, ...(ACMD_GROUND_K[k] || [])], g: k });
  if (im) {
    out.push({ v: '熱氣球站', d: '地面（雲殼送回）', k: ['balloon', 'G', '氣球'], i: 'G' });
    for (const [id, m] of Object.entries(im)) out.push({ v: m.name, a: id, d: m.of ? `空島（${im[m.of].name}旁）` : '空島', k: [id, ...(ACMD_ISLE_K[id] || [])], i: id });
  }
  return out;
}
function acmdTpArgs(j, a) {
  if (j === 0) return acmdPlaces();
  return [];
}
function acmdTpHint(j, a) { return acmdIsNum(a[0]) ? ['x 座標', 'z 座標', 'y 高度（可省略；100 以上＝空島）'][j] || '' : j > 0 ? '地點後面不用再加參數' : ''; }
function acmdSkyNear(x, z) { let best = 'P', bd = Infinity; for (const id of ISLE_IDS) { const c = ISLE_MAP.isles[id].c, d = (c[0] - x) ** 2 + (c[1] - z) ** 2; if (d < bd) { bd = d; best = id; } } return best; }
function acmdTp(a) {
  if (RIDE.on) return acmdWarn('搭車中不能傳送');
  W.camAway = false; if (GUI.kind) closeGui();
  if (acmdIsNum(a[0]) || acmdIsNum(a[1])) {
    if (!acmdIsNum(a[0]) || !acmdIsNum(a[1])) return acmdNo('座標要給 x 與 z：/tp x z [y]');
    const x = +a[0], z = +a[1], y = acmdIsNum(a[2]) ? +a[2] : null;
    if (Math.abs(x) > 4000 || Math.abs(z) > 4000) return acmdNo('座標太遠了（x、z 要在 ±4000 以內）');
    const seaY = typeof ISLE_MAP === 'object' ? ISLE_MAP.sea.y : 100, sky = typeof isleDev === 'function' && (y != null ? y > seaY : ISLE.on);
    if (sky) {
      const yy = y != null ? y : G(x, z, 1e4); if (!(yy > seaY)) return acmdNo('那裡沒有空島的地面；要回地面請打 /tp 中央平地，或給 y');
      const id = acmdSkyNear(x, z); return acmdGo(() => acmdQuiet(() => isleDev('tp', id, x, z, yy)).r, `傳送到空島 (${x}, ${z}, ${+yy.toFixed(1)})`);
    }
    return acmdGo(() => acmdFlash('ground', () => isleTpTo(x, z, y)), `傳送到 (${x}, ${z})`);
  }
  const q = a.join(''), pk = acmdPick(acmdPlaces(), q);
  if (pk.many) return acmdNo(`「${q}」可能是：${pk.many.map(p => p.v).join('、')}（按 Tab 選）`);
  const p = pk.hit; if (!p) return acmdNo(`沒有「${q}」這個地點（打 /tp 再按 ↑↓ 看全部）`);
  if (p.i) return acmdGo(() => acmdQuiet(() => isleDev('tp', p.i)).r, '傳送到' + p.v);
  if (p.g === 'sky') return acmdQuiet(() => admTeleport('sky'));
  const go = () => { if (typeof ISLE === 'object' && ISLE.on && typeof isleTpTo === 'function') isleTpTo(16.0, 21.5, null); acmdQuiet(() => admTeleport(p.g)); };
  return acmdGo(() => acmdFlash('ground', go), '傳送到' + p.v);
}
function acmdTime(arg) {
  const t = ACMD_TIMES.find(t => t[0] === acmdLow(arg) || t[2].includes(arg) || t[1] === arg);
  return t ? acmdAdm('time:' + t[0]) : acmdNo('用法：/time day｜dusk｜night｜dawn｜real');
}
function acmdSpecies() { return SPECIES.map(s => ({ v: s.id, label: s.name, d: s.sky ? '空島' : (typeof ZONES === 'object' && (ZONES.find(z => z.id === s.zone) || {}).name) || '', k: [s.name, s.name.replace(/史萊姆$/, '')], c: s.color })); }
function acmdOwnList() {
  const out = Object.entries(OWN).map(([k, o]) => ({ v: k, label: o.name, d: '設備', k: [o.name] }));
  if (typeof ISLE_OWN === 'object') for (const [k, o] of Object.entries(ISLE_OWN)) if (!OWN[k]) out.push({ v: k, label: o.name || k, d: '空島裝備', k: o.name ? [o.name] : [] });
  return out;
}
function acmdGiveArgs(j, a) {
  const sub = acmdLow(a[0]);
  if (j === 0) return [{ v: 'money', d: '資金', k: ['錢', '資金'] }, { v: 'gel', d: '凝膠', k: ['凝膠'] }, { v: 'own', d: '設備', k: ['設備'] }];
  if (sub === 'money' || sub === '錢' || sub === '資金') return j === 1 ? acmdNums([1000, 10000, 100000]) : [];
  if (sub === 'gel' || sub === '凝膠') return j === 1 ? [{ v: 'all', d: '每種已解鎖的' }, ...acmdSpecies()] : j === 2 ? acmdNums([10, 50, 99]) : [];
  if (sub === 'own' || sub === '設備') return j === 1 ? [{ v: 'all', d: '全部設備' }, ...acmdOwnList()] : [];
  return [];
}
function acmdRefresh() { renderTop(); renderHotbar(true); save(); ui('inv'); ui('admin'); }
function acmdGive(a) {
  const sub = acmdLow(a[0]);
  if (sub === 'money' || sub === '錢' || sub === '資金') { const n = a[1] == null ? 1000 : +a[1]; if (!acmdIsNum(a[1] == null ? 1 : a[1]) || !(n > 0) || n > 1e9) return acmdNo('數量要是 1～1,000,000,000'); return acmdAdm('money:' + Math.round(n)); }
  if (sub === 'gel' || sub === '凝膠') {
    const n = a[2] == null ? 10 : Math.round(+a[2]); if (!(n >= 1 && n <= 999)) return acmdNo('數量要是 1～999');
    const w = a[1] == null ? 'all' : a[1];
    if (acmdLow(w) === 'all') { const l = unlockedSpecies(); l.forEach(s => S.gel[s.id] = (S.gel[s.id] || 0) + n); acmdRefresh(); return acmdOk(`每種已解鎖的凝膠 +${n}（${l.length} 種）`); }
    const pk = acmdPick(acmdSpecies(), w); if (pk.many) return acmdNo(`「${w}」可能是：${pk.many.slice(0, 6).map(s => s.label).join('、')}`); if (!pk.hit) return acmdNo(`沒有「${w}」這種史萊姆`);
    const s = SP[pk.hit.v]; S.gel[s.id] = (S.gel[s.id] || 0) + n; acmdRefresh(); return acmdOk(`${s.name}的凝膠 +${n}（共 ${S.gel[s.id]}）`);
  }
  if (sub === 'own' || sub === '設備') {
    const w = a[1] == null ? 'all' : a[1]; if (acmdLow(w) === 'all') return acmdAdm('own');
    const pk = acmdPick(acmdOwnList(), w); if (pk.many) return acmdNo(`「${w}」可能是：${pk.many.slice(0, 6).map(s => s.label).join('、')}`); if (!pk.hit) return acmdNo(`沒有「${w}」這件設備`);
    S.own[pk.hit.v] = true; refreshBase(); refreshCold(); acmdRefresh(); return acmdOk('取得' + pk.hit.label);
  }
  return acmdNo('用法：/give money [數量]｜gel [種類|all] [數量]｜own [設備|all]');
}
function acmdFans(arg) { const n = arg == null ? 100 : +arg; if (!acmdIsNum(arg == null ? 1 : arg) || !(n > 0) || n > 1e7) return acmdNo('數量要是 1～10,000,000'); return acmdAdm('fans:' + Math.round(n)); }
function acmdXp(arg) {
  if (arg == null || acmdLow(arg) === 'lv') return acmdAdm('lv');
  const n = Math.round(+arg); if (!acmdIsNum(arg) || !(n > 0) || n > 1e6) return acmdNo('用法：/xp [數量|lv]');
  const r = acmdQuiet(() => gainXP(n, '管理員')); renderTop(); save(); ui('admin');
  return acmdOk(`經驗 +${n}（Lv ${xpLevel(S.xp)}）`);
}
function acmdSkyArgs(j, a) {
  if (j === 0) {
    const out = ACMD_ISLE_SUB.map(([v, d]) => ({ v, d }));
    if (typeof ISLE_MODS === 'object') for (const m of ISLE_MODS) if (m.dev) for (const k of Object.keys(m.dev)) if (typeof m.dev[k] === 'function' && !out.some(o => o.v === k)) out.push({ v: k, d: `${m.name || '模組'} 的工具` });
    return out;
  }
  const sub = acmdLow(a[0]);
  if (sub === 'st' && j === 1) return Array.from({ length: 9 }, (_, i) => ({ v: String(i), d: i ? `第 ${i} 步` : '還沒開始' }));
  if (sub === 'tp' && j === 1 && typeof ISLE_MAP === 'object') return [{ v: 'G', d: '回地面（熱氣球站）' }, ...Object.entries(ISLE_MAP.isles).map(([id, m]) => ({ v: id, d: m.name, k: [m.name] }))];
  if (sub === 'time' && j === 1) return ACMD_TIMES.slice(0, 4).map(t => ({ v: t[0], d: t[1] }));
  if (sub === 'pad' && j === 1) return [{ v: 'on', d: '顯示' }, { v: 'off', d: '隱藏' }];
  if (sub === 'own' && j === 1 && typeof ISLE_OWN === 'object') return Object.entries(ISLE_OWN).map(([k, o]) => ({ v: k, d: o.name || '' }));
  if (sub === 'gel' && j === 1) return acmdSpecies().filter(s => SP[s.v] && SP[s.v].sky);
  return [];
}
function acmdSky(a) {
  if (typeof isleDev !== 'function') return acmdNo('空島還沒載入');
  const sub = a[0], rest = a.slice(1);
  if (acmdLow(sub) === 'tp' && rest[0] && typeof ISLE_MAP === 'object') { const e = Object.entries(ISLE_MAP.isles).find(([, m]) => m.name === rest[0]); if (e) rest[0] = e[0]; W.camAway = false; if (GUI.kind) closeGui(); }
  const r = acmdQuiet(() => isleDev(sub, ...rest)); if (r.ok !== 'ok' || /^(沒有|只有)/.test(r.m)) return r.ok === 'ok' ? acmdWarn(r.m) : r;
  const v = r.r;
  if (sub === 'st') return acmdOk(`空島進度設為第 ${v} 步`);
  if (sub === 'perf') return acmdOk(v ? '空島效能框：開' : '空島效能框：關');
  if (sub === 'tp') return v === false ? acmdWarn('正在換場，等一下再傳送') : acmdOk('空島傳送：' + rest.join(' '));
  if (r.m !== '完成') return r;
  const s = v === undefined ? '完成' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return acmdOk(`空島 ${sub}：${s.length > 120 ? s.slice(0, 120) + '…' : s}`);
}
// 走路速度：包一層 caves.js 的 caveSpeed（game.js 的 playerStep 每格乘上它），不必改 game.js；空島的滑翔等由空島自己決定速度
function acmdSpeed(arg) {
  if (arg == null) return acmdOk(`目前走路速度 ×${W.admSpd || 1}`);
  const n = acmdLow(arg) === 'reset' ? 1 : +arg; if (!acmdIsNum(acmdLow(arg) === 'reset' ? 1 : arg) || !(n >= .2 && n <= 6)) return acmdNo('倍數要在 0.2～6 之間');
  if (!ACMD.spd && typeof caveSpeed === 'function') { const f = caveSpeed; caveSpeed = run => f(run) * (W.admSpd || 1); ACMD.spd = true; }
  W.admSpd = n; return acmdOk(n === 1 ? '走路速度回到正常' : `走路速度 ×${n}（/speed 1 回到正常）`);
}
function acmdSave() { const fz = window.SlimeCloud && SlimeCloud.frozen; acmdQuiet(() => saveCloud()); return fz ? acmdWarn('存檔目前暫停中（另一個分頁或裝置在玩這個存檔？）') : acmdOk('已存檔（本機＋雲端）'); }
function acmdSlimes(arg) {
  const n = arg == null ? 5 : Math.round(+arg); if (!(n >= 1 && n <= 20)) return acmdNo('數量要是 1～20');
  if (typeof ISLE === 'object' && ISLE.on) return acmdWarn('空島上不生成地面的史萊姆（會掉進雲海）');
  const zid = inCity() ? null : domBiome(P.x, P.z); if (!zid) return acmdWarn('大城市裡沒有史萊姆');
  for (let i = 0; i < n; i++) { const t = rnd(0, PI2), r = rnd(4, 9); spawnSlime(zid, [P.x + Math.cos(t) * r, P.z + Math.sin(t) * r]); }
  return acmdOk(`在附近生成 ${n} 隻史萊姆`);
}

/* ---------- 解析與補全 ---------- */
// 現在輸入到哪：toks＝切好的字（最後一個是正在打的，可能是空字串）、i＝第幾個字（0＝指令名稱）、cands＝候選（已篩選、排序）
function acmdCtx(v) {
  const s = String(v).replace(/^\s*\/?\s*/, ''), toks = s.split(/\s+/), i = toks.length - 1, q = toks[i];
  let cmd = null, cands = [], hint = '';
  if (i === 0) cands = ACMD_CMDS.map(c => ({ v: c.n, label: '/' + c.n, a: c.a, d: c.d, k: c.k, cmd: c }));
  else { cmd = acmdFind(toks[0]); if (cmd && cmd.args) cands = cmd.args(i - 1, toks.slice(1)) || []; if (cmd && cmd.n === 'tp') hint = acmdTpHint(i - 1, toks.slice(1)); }
  const ql = acmdLow(q), sc = c => { // 0＝開頭相同、1＝別名開頭相同、2＝包含、3＝說明裡有；-1＝不符
    if (!ql) return 0; const v = acmdLow(c.v), ks = (c.k || []).map(acmdLow);
    return v.startsWith(ql) ? 0 : ks.some(k => k.startsWith(ql)) ? 1 : v.includes(ql) || acmdLow(c.label).includes(ql) ? 2 : ks.some(k => k.includes(ql)) || String(c.d || '').includes(q) ? 3 : -1;
  };
  cands = cands.map((c, n) => ({ c, s: sc(c), n })).filter(o => o.s >= 0).sort((x, y) => x.s - y.s || x.n - y.n).map(o => o.c);
  return { toks, i, q, cmd, cands, hint, unknown: i > 0 && !cmd };
}
function acmdNeedOk(cmd, args) { return !cmd || args.filter(x => x !== '').length >= (cmd.need || 0); }
// 接受一個候選：換掉正在打的那個字；後面還能接參數就補一個空白
function acmdAccept(c) {
  const x = ACMD.ctx; if (!c || !x) return false;
  const toks = x.toks.slice(); toks[x.i] = c.v;
  const cmd = x.i === 0 ? c.cmd : x.cmd, j = x.i - 1, more = x.i === 0 ? !!cmd.max : j + 1 < (cmd.max || 0) && !(cmd.n === 'tp' && !acmdIsNum(toks[1]));
  acmdSet('/' + toks.join(' ') + (more ? ' ' : '')); return true;
}
function acmdSet(v) { const inp = ACMD.inp; if (!inp) return; inp.value = v; ACMD.sel = 0; ACMD.nav = false; try { inp.setSelectionRange(v.length, v.length); } catch (_) { } acmdRender(); }

/* ---------- 畫面 ---------- */
const ACMD_ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="b" d="M16 5c3 0 4.5 3.2 6.6 5.6C25 13.3 28 15.4 28 19.6 28 24.8 22.7 28 16 28S4 24.8 4 19.6c0-4.2 3-6.3 5.4-9C11.5 8.2 13 5 16 5z"/><ellipse class="h" cx="11.6" cy="13.6" rx="2.6" ry="1.6" transform="rotate(-30 11.6 13.6)"/><circle class="e" cx="12.6" cy="19.4" r="1.7"/><circle class="e" cx="19.4" cy="19.4" r="1.7"/><path class="m" d="M14.4 22.6q1.6 1.3 3.2 0"/></svg>';
function acmdBuild() {
  if (ACMD.el) return ACMD.el;
  const el = document.createElement('div'); el.id = 'acmd'; el.className = 'acmd';
  el.innerHTML = `<div class="acmd-pane" role="dialog" aria-label="管理員指令列">
    <div class="acmd-sug"><div class="acmd-head"></div><div class="acmd-list" id="acmdList" role="listbox"></div><div class="acmd-more" hidden></div>
      <div class="acmd-keys"><span><kbd>Tab</kbd>補全</span><span><kbd>↑</kbd><kbd>↓</kbd><b class="acmd-ud">選擇</b></span><span><kbd>Enter</kbd>執行</span><span><kbd>Esc</kbd>關閉</span></div></div>
    <div class="acmd-say" aria-live="polite"></div>
    <div class="acmd-bar"><span class="acmd-drop">${ACMD_ICON}</span>
      <div class="acmd-field"><div class="acmd-ghost" aria-hidden="true"><span></span><i></i></div>
        <input id="acmdIn" type="text" maxlength="120" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" role="combobox" aria-autocomplete="list" aria-controls="acmdList" aria-expanded="true" placeholder="打指令，例如 /tp 雲港"></div>
      <button type="button" class="acmd-go">執行</button><button type="button" class="acmd-x" aria-label="關閉指令列"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  </div><div class="acmd-echo" aria-live="polite"></div>`;
  ($('#hud') || document.body).appendChild(el);
  const inp = el.querySelector('#acmdIn'); ACMD.el = el; ACMD.inp = inp;
  inp.addEventListener('input', () => { ACMD.hi = -1; ACMD.sel = 0; ACMD.nav = false; acmdRender(); });
  inp.addEventListener('keydown', acmdKeyIn);
  inp.addEventListener('keyup', e => e.stopPropagation());
  inp.addEventListener('blur', () => setTimeout(() => { if (ACMD.on && document.hasFocus() && !el.contains(document.activeElement)) acmdClose(); }, 150)); // 點到別的地方＝收起（切換視窗不算）
  inp.addEventListener('click', () => acmdPaintSel());
  // 點候選、按鈕都不讓輸入框失焦（手機的鍵盤不會收起來又跳出來）
  for (const ev of ['pointerdown', 'mousedown']) el.addEventListener(ev, e => { if (e.target !== inp) e.preventDefault(); });
  el.addEventListener('click', e => {
    if (e.target.closest('.acmd-more')) { const l = el.querySelector('.acmd-list'); l.scrollBy({ top: l.clientHeight * .8, behavior: 'smooth' }); return; }
    const row = e.target.closest('.acmd-row'); if (row && ACMD.ctx) { acmdAccept(ACMD.ctx.cands[+row.dataset.i]); inp.focus(); return; }
    if (e.target.closest('.acmd-go')) { acmdRun(); return; }
    if (e.target.closest('.acmd-x')) acmdClose();
  });
  el.querySelector('.acmd-list').addEventListener('scroll', () => acmdMore(), { passive: true });
  if (window.visualViewport) { const vv = window.visualViewport, f = () => acmdKb(); vv.addEventListener('resize', f); vv.addEventListener('scroll', f); }
  addEventListener('resize', () => { if (ACMD.on) acmdFit(); });
  return el;
}
// 手機的螢幕鍵盤：指令列貼在鍵盤上面
function acmdKb() {
  const el = ACMD.el, vv = window.visualViewport; if (!el) return;
  const kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
  if (kb > 60) el.style.setProperty('--acmd-b', `${Math.round(kb + 8)}px`); else el.style.removeProperty('--acmd-b');
  acmdFit();
}
// 紙的高度：量上方 HUD 實際的下緣（時間條換到第二排、上帝視角的膠囊、目標便條都會變），清單只長到它們下面，字不被擋。
// 放不下時先收起標題（.tight）；螢幕鍵盤彈出時可以蓋過上方的 HUD，但不超出看得到的範圍；連一行候選都放不下就整張紙收起來（.tiny）。
const ACMD_TOP = ['#stats', '#objective', '#compass', '#cmpDeg', '#dnClock', '#godHud .gp', '#topbtns'];
function acmdFit() {
  const el = ACMD.el; if (!el || !ACMD.on) return;
  const pane = el.querySelector('.acmd-pane'), list = el.querySelector('.acmd-list'), vv = window.visualViewport;
  el.classList.remove('tight', 'tiny');
  const L = el.getBoundingClientRect(), hard = (vv ? vv.offsetTop : 0) + 12, kb = !!el.style.getPropertyValue('--acmd-b');
  let soft = hard;
  for (const q of ACMD_TOP) for (const o of document.querySelectorAll(q)) {
    const r = o.getBoundingClientRect(); if (r.height < 1 || r.right <= L.left || r.left >= L.right || r.bottom > L.bottom - 60) continue;
    const cs = getComputedStyle(o); if (cs.visibility === 'hidden' || +cs.opacity < .05) continue;
    soft = Math.max(soft, r.bottom + 16); // 紙膠帶凸出紙上緣 10px，再留一點縫
  }
  const row = TOUCH ? 46 : 34, rest = () => pane.offsetHeight - (list.hidden ? 0 : list.offsetHeight); // 清單以外（標題、按鍵說明、回饋、輸入列）的高度
  let room = L.bottom - soft - rest();
  if (room < row * 2) {
    el.classList.add('tight'); room = L.bottom - soft - rest();
    if (room < row && kb) room = L.bottom - hard - rest();
    if (room < row - 6) el.classList.add('tiny');
  }
  list.style.maxHeight = Math.max(0, Math.min(300, Math.floor(room))) + 'px';
  acmdMore();
}
// 清單下面還有幾個沒露出來：最後一截淡出＋「↓ 還有 N 個」的小籤
function acmdMore() {
  const el = ACMD.el; if (!el) return; const list = el.querySelector('.acmd-list'), m = el.querySelector('.acmd-more');
  const edge = list.scrollTop + list.clientHeight; let n = 0;
  if (!list.hidden && list.scrollHeight > list.clientHeight + 2) for (const r of list.children) if (r.offsetTop + r.offsetHeight / 2 > edge) n++;
  list.classList.toggle('more', n > 0); m.hidden = !n || el.classList.contains('tiny');
  if (n) { m.innerHTML = `<i>↓</i>還有 ${n} 個`; m.style.top = Math.round(list.offsetTop + list.offsetHeight - 20) + 'px'; }
}
function acmdHl(text, q) { // 把開頭相同的部分標出來
  const t = String(text), i = q ? acmdLow(t).indexOf(acmdLow(q)) : -1;
  return i < 0 ? acmdEsc(t) : acmdEsc(t.slice(0, i)) + '<u>' + acmdEsc(t.slice(i, i + q.length)) + '</u>' + acmdEsc(t.slice(i + q.length));
}
function acmdRender() {
  const el = ACMD.el, inp = ACMD.inp; if (!el) return;
  const v = inp.value, x = ACMD.ctx = acmdCtx(v), head = el.querySelector('.acmd-head'), list = el.querySelector('.acmd-list');
  if (ACMD.sel >= x.cands.length) ACMD.sel = 0;
  // 標題：打指令名稱時是「指令」，打參數時是這個指令的用法（正在打的那一格畫底線）
  if (x.i === 0) head.innerHTML = `<b>指令</b><span>${x.cands.length ? x.cands.length + ' 個' : '沒有符合的指令'}</span>`;
  else if (x.unknown) head.innerHTML = `<b class="bad">沒有「/${acmdEsc(x.toks[0])}」這個指令</b><span>打 /help 看全部</span>`;
  else {
    const parts = (x.cmd.a || '').split(' ').filter(Boolean), j = x.i - 1;
    const use = parts.map((p, n) => n === Math.min(j, parts.length - 1) ? `<em>${acmdEsc(p)}</em>` : acmdEsc(p)).join(' ');
    head.innerHTML = `<b>/${x.cmd.n}</b> <span class="use">${use}</span><span class="d">${acmdEsc(x.hint || x.cmd.d)}</span>`;
  }
  list.innerHTML = x.cands.map((c, n) => `<div class="acmd-row${c.cmd ? ' cmd' : ''}" role="option" data-i="${n}" id="acmdO${n}">`
    + `<span class="l">${c.c ? `<i class="dot" style="--c:${acmdEsc(c.c)}"></i>` : ''}<b class="n">${acmdHl(c.label || c.v, x.i === 0 ? x.q : (c.label ? '' : x.q))}</b>`
    + `${c.a ? `<span class="a">${acmdEsc(c.a)}</span>` : ''}${c.label && !c.cmd ? `<span class="a">${acmdEsc(c.v)}</span>` : ''}</span>`
    + `${c.d ? `<span class="d">${acmdEsc(c.d)}</span>` : ''}</div>`).join('');
  list.hidden = !x.cands.length;
  el.querySelector('.acmd-ud').textContent = ACMD.hi >= 0 ? '歷史' : acmdUseHist(1) ? '歷史／選擇' : '選擇';
  acmdFit(); acmdPaintSel();
}
function acmdPaintSel() {
  const el = ACMD.el, x = ACMD.ctx, inp = ACMD.inp; if (!el || !x) return;
  const show = ACMD.nav || !acmdBare(); // 只有 / 的時候先不標（↓ 才開始選），打了字就標第一個＝Tab 會補的那個
  el.querySelectorAll('.acmd-row').forEach(r => r.classList.toggle('sel', show && +r.dataset.i === ACMD.sel));
  const cur = el.querySelector('.acmd-row.sel'); if (cur) { inp.setAttribute('aria-activedescendant', cur.id); if (ACMD.nav) cur.scrollIntoView({ block: 'nearest' }); } else inp.removeAttribute('aria-activedescendant');
  // 輸入框裡的淡色補全：目前那個候選和正在打的字開頭相同、游標在最後才畫
  const c = x.cands[ACMD.sel], g = el.querySelector('.acmd-ghost'), q = x.q || '';
  const rest = c && (q || ACMD.nav) && acmdLow(c.v).startsWith(acmdLow(q)) && c.v.length > q.length && inp.selectionStart === inp.value.length && ACMD.hi < 0 ? c.v.slice(q.length) : '';
  g.firstChild.textContent = inp.value; g.lastChild.textContent = rest;
  g.hidden = !rest || inp.scrollWidth > inp.clientWidth + 1;
}
// ↑↓ 這一下是翻歷史還是選候選：正在翻歷史就繼續翻；輸入框只有 / 、還沒選過候選時 ↑＝歷史、↓＝進到候選；沒有候選也翻歷史
function acmdUseHist(d) {
  const h = acmdLoadHist(), x = ACMD.ctx; if (!h.length) return false; if (ACMD.hi >= 0 || !x || !x.cands.length) return true;
  return d > 0 && !ACMD.nav && acmdBare();
}
const acmdBare = () => /^\s*\/?\s*$/.test(ACMD.inp ? ACMD.inp.value : ''); // 輸入框只有 / （還沒開始打）
function acmdSay(m, kind) {
  const el = ACMD.el; if (!el) return; const s = el.querySelector('.acmd-say');
  s.textContent = m || ''; s.className = 'acmd-say' + (kind ? ' ' + kind : ''); s.hidden = !m;
  acmdFit();
}
function acmdEcho(m, kind) { // 指令列關掉之後，回饋在原處多留幾秒
  const el = ACMD.el; if (!el) return; const e = el.querySelector('.acmd-echo');
  e.textContent = m; e.className = 'acmd-echo show ' + (kind || ''); clearTimeout(ACMD.echoT); ACMD.echoT = setTimeout(() => e.classList.remove('show'), 4200);
}

/* ---------- 開關與按鍵 ---------- */
function acmdLoadHist() { if (ACMD.hist) return ACMD.hist; try { const h = JSON.parse(localStorage.getItem(ACMD_HKEY) || '[]'); ACMD.hist = Array.isArray(h) ? h.filter(s => typeof s === 'string').slice(-50) : []; } catch (_) { ACMD.hist = []; } return ACMD.hist; }
function acmdPushHist(line) { const h = acmdLoadHist(); if (h[h.length - 1] !== line) h.push(line); while (h.length > 50) h.shift(); try { localStorage.setItem(ACMD_HKEY, JSON.stringify(h)); } catch (_) { } }
function acmdOpen(v = '/') {
  if (!isAdmin()) { acmdNotAdmin(); return false; }
  if (TITLE.on || RIDE.on || !$('#modal').hidden) return false;
  acmdBuild(); acmdLoadHist();
  if (!ACMD.on) {
    ACMD.on = true; ACMD.chat = !CHAT.open; CHAT.open = true; // 借用聊天的旗標（先設好，closeGui 才不會把滑鼠鎖回去）
    if (GUI.kind) closeGui();
    KEYS.clear(); IN.holdE = false; unlockMouse(); $('#startHint').hidden = true;
    ACMD.el.classList.add('on'); document.body.classList.add('acmd-on'); ACMD.el.querySelector('.acmd-echo').classList.remove('show'); acmdSay('');
    ACMD.hi = -1; acmdKb();
    clearInterval(ACMD.fitT); ACMD.fitT = setInterval(acmdFit, 1000); // 上方 HUD 會自己移（上帝視角的膠囊每秒重新擺、時間條換排）：開著時每秒再量一次
  }
  acmdSet(v); const inp = ACMD.inp; inp.focus({ preventScroll: true }); requestAnimationFrame(() => { if (ACMD.on) { inp.focus({ preventScroll: true }); acmdPaintSel(); } });
  return true;
}
function acmdClose() {
  if (!ACMD.on) return; ACMD.on = false; ACMD.hi = -1; clearInterval(ACMD.fitT);
  ACMD.el.classList.remove('on'); document.body.classList.remove('acmd-on'); ACMD.inp.blur(); acmdSay('');
  if (ACMD.chat) CHAT.open = false; ACMD.chat = false;
  if (!GUI.kind && !TITLE.on) lockMouse();
  $('#startHint').hidden = TOUCH || locked() || !!GUI.kind || TITLE.on;
}
// 只有 acmdOpen 用（管理員面板的「打字指令」按鈕、主控台）；遊戲中按 / 的一般玩家不會走到這裡
function acmdNotAdmin() { if (ACMD.told) return; ACMD.told = true; toast('只有管理員可以使用指令'); }
function acmdRun(keep) {
  const inp = ACMD.inp, line = inp.value.trim(), x = acmdCtx(line);
  if (!line || line === '/') { acmdClose(); return; }
  // Enter 和畫面上標示的補全一致：指令名稱、有候選清單的參數，只打了開頭但只有一個相符＝就是它（數字不換；/tp 自己會比對地點）
  let cmd = acmdFind(x.toks[0]);
  if (!cmd) {
    const pk = acmdPick(ACMD_CMDS.map(c => ({ v: c.n, k: c.k, cmd: c })), x.toks[0].replace(/^\//, ''));
    if (pk.many) { acmdSay(`「/${x.toks[0]}」可能是：${pk.many.map(c => '/' + c.v).join('、')}（按 Tab 選）`, 'err'); return; }
    if (!pk.hit) { acmdSay(`沒有「/${x.toks[0]}」這個指令（打 /help 看全部）`, 'err'); return; }
    cmd = pk.hit.cmd;
  }
  const args = x.toks.slice(1).filter(s => s !== '');
  if (cmd.args && cmd.n !== 'tp') for (let j = 0; j < args.length; j++) {
    if (acmdIsNum(args[j])) continue;
    const pk = acmdPick(cmd.args(j, args) || [], args[j]); if (pk.hit) args[j] = pk.hit.v;
    else if (pk.many) { acmdSay(`「${args[j]}」可能是：${pk.many.slice(0, 6).map(c => c.label || c.v).join('、')}（按 Tab 選）`, 'err'); return; }
  }
  // 參數還不夠（例如只打了 /tp）：像 Tab 一樣補一個空白、列出候選，不報錯
  if (!acmdNeedOk(cmd, args)) {
    const v = '/' + [cmd.n, ...args].join(' ') + ' ';
    if (inp.value !== v) { acmdSet(v); acmdSay(''); } else acmdSay(`還要給參數：/${cmd.n} ${cmd.a}`, 'warn');
    return;
  }
  acmdPushHist('/' + [cmd.n, ...args].join(' ')); ACMD.hi = -1;
  let r; try { r = cmd.run(args) || acmdOk('完成'); } catch (e) { console.error('[指令] /' + cmd.n, e); r = acmdNo('執行失敗：' + (e && e.message || e)); }
  if (r.ok === 'err' || r.keep) { acmdSay(r.m, r.ok); return; }
  if (keep) { acmdSet('/'); acmdSay(r.m, r.ok); return; }
  acmdClose(); acmdEcho(r.m, r.ok);
}
function acmdKeyIn(e) {
  e.stopPropagation(); // 打字不觸發遊戲的快捷鍵（game.js 的 keydown 在 window 上）
  if (e.isComposing || e.keyCode === 229) return; // 注音、倉頡選字中：Enter、方向鍵交給輸入法
  const x = ACMD.ctx, k = e.key;
  if (k === 'Escape') { e.preventDefault(); acmdClose(); return; }
  if (k === 'Tab') { e.preventDefault(); if (x && x.cands.length) acmdAccept(x.cands[ACMD.sel] || x.cands[0]); return; }
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault(); const d = k === 'ArrowUp' ? 1 : -1;
    if (acmdUseHist(d)) { // 叫回之前的指令
      const h = acmdLoadHist();
      if (ACMD.hi < 0) { if (d < 0) return; ACMD.draft = ACMD.inp.value; }
      const hi = Math.min(h.length - 1, ACMD.hi + d);
      if (hi < 0) { ACMD.hi = -1; acmdSet(ACMD.draft || '/'); return; }
      ACMD.hi = hi; const v = h[h.length - 1 - hi], inp = ACMD.inp; inp.value = v; try { inp.setSelectionRange(v.length, v.length); } catch (_) { } ACMD.sel = 0; ACMD.nav = false; acmdRender(); return;
    }
    if (!x || !x.cands.length) return;
    const n = x.cands.length; if (!ACMD.nav && d < 0 && acmdBare()) { ACMD.sel = 0; ACMD.nav = true; acmdRender(); return; } ACMD.sel = ((ACMD.sel - d) % n + n) % n; ACMD.nav = true; acmdPaintSel(); return;
  }
  if (k === 'Enter') {
    e.preventDefault();
    // 用 ↑↓ 選過候選：先補上；補完參數夠了才執行
    if (ACMD.nav && x && x.cands[ACMD.sel] && acmdLow(x.cands[ACMD.sel].v) !== acmdLow(x.q)) {
      acmdAccept(x.cands[ACMD.sel]); const y = ACMD.ctx, cmd = y.cmd || acmdFind(y.toks[0]);
      if (!cmd || !acmdNeedOk(cmd, y.toks.slice(1).filter(s => s !== ''))) return;
    }
    acmdRun(e.shiftKey); return;
  }
  if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End') requestAnimationFrame(acmdPaintSel);
}
// game.js 的掛勾：按 / 。回傳 true＝這一下被指令列用掉了
function admCmdKey(e) {
  // 美式鍵盤的 / ；開著中文輸入法時（注音的 ㄥ、選字中的 Process）也認那顆鍵；其他排列那顆位置不是 / 就不搶
  if (!(e.key === '/' || e.code === 'NumpadDivide' || (e.code === 'Slash' && /^(Process|ㄥ|Unidentified)$/.test(e.key)))) return false;
  // 一般玩家按 / ：當作沒這回事（不跳提示，不讓人知道有隱藏的指令；按住也不吃掉按鍵）
  if (!isAdmin()) return false;
  if (e.repeat) return true;
  if (GUI.kind && GUI.kind !== 'pause') return false; // 拿著紙、開著工作站時不搶；筆記本開著就收起來換成指令列
  e.preventDefault(); return acmdOpen('/');
}
function acmdBoot() {
  if (ACMD.booted) return; ACMD.booted = true;
  // 聊天列打的第一個字是 / ：管理員直接換成指令列（不送出聊天）
  const ci = $('#chatIn');
  if (ci) ci.addEventListener('input', () => { if (ci.value === '/' && isAdmin()) { $('#chatBar').hidden = true; ci.value = ''; ci.blur(); CHAT.open = false; acmdOpen('/'); } });
  // 筆記本「管理員」分頁的「指令列」鈕（觸控也能打開）
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-act="admCmd"]'); if (b) { e.preventDefault(); acmdOpen('/'); } });
}
if (typeof regionBuild === 'function') regionBuild(() => acmdBoot());

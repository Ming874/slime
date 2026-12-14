'use strict';
/* ============================================================
   小地圖（畫面左下角；手機在左上角、比較小）與按 M 攤開的大地圖（components/stations/BigMap.tsx）
   - 小地圖＝筆記本那張手繪地圖折起來、放在手邊的一角：同一份淡彩、等高線、小徑、高山（map.js 的 NMAP），走過、看過的地方才上色。
     沒去過的地方是「還沒畫完的紙」（米色紙＋很淡的鉛筆斜線），不是霧：這張地圖是自己一步一步畫出來的，沒去過的地方本來就還不知道長什麼樣子
     （和大地圖、以前筆記本的地圖頁一致；走到哪畫到哪，邊緣是暈開的水彩）。
   - 以玩家為中心、跟著朝向轉（大地圖裡可以改成北朝上）；外圈的「北」跟著轉。圖示是貼紙（和筆記本地圖同一套小圖）：工坊、計程車站、
     山洞口、地標、熱氣球站；目前目標是紅旗（在圈外就貼在圈邊上指方向）；多人時其他玩家是彩色圓點。
   - 底圖開機後趁閒置一段一段畫好（不卡）；之後每格只畫玩家附近那一圈與圖示（MM.ms 是每格花的時間）。走過的範圍有新的格子時，只重算那幾格附近
   - 大城市：街道、店家、廣場、公園、隧道的平面圖；山洞裡：地圖淡掉、寫「山洞裡」，只清楚畫出正在走的這條洞；空島上：筆記本空島頁那張
     （IslePages.tsx 的 skyMapDraw，經 BigMap.tsx 登記的 window.SlimeSkyPaper）
   - 讓位：工作站、筆記本、背包、手上的紙、對話、搭車、開場、主選單時淡出。手機上放不下（目標便條展開著）或在設定裡收起時，折成一枚「地圖」小圓（mmMini），
     點它照樣攤開大地圖（觸控沒有 M 鍵，地圖的入口不能不見）
   - 大地圖：M（觸控：點小地圖）從小地圖的位置攤開；M／Esc／點外面收回。不開 GUI、世界照樣在動，只是玩家停下腳步、滑鼠放開好拖曳地圖。
     地圖不再是筆記本的一頁（Esc 筆記本、背包都不再放地圖）；以前地圖頁的內容（走過幾成、地標、小秘密、空島那一面）都在大地圖裡
   這個檔案在 game.js 之前載入：最上層只放資料與函式，game.js 的全域（W、P、S、GUI、K、NMAP…）都在函式被呼叫時才讀；開機等 slime:ready。
   ============================================================ */
const MM = {
  el: null, cv: null, g: null, nEl: null, tagEl: null, bm: null, D: 0, css: 0,
  R: 62, // 小地圖看得到多遠（半徑，公尺）
  on: false, mode: '', north: false, hide: false, tag: '',
  col: null, ink: null, fog: null, fogI: null, fogB: new Uint8Array(128), fogS: null, paper: null, pat: null,
  city: null, sky: null, skyV: null, skyT: 0, icons: {}, caveBox: null, step: 0,
  big: false, bseq: 0, bT: 0, face: 'valley',
  ms: 0, msMax: 0, msSum: 0, msN: 0, err: 0, sig: '',
};
const MM_CITY = { x0: -100, z0: -44, w: 184, h: 92, s: 4 }; // 大城市平面圖的範圍（相對 CITY，公尺）與每公尺幾 px
const MM_SKY = { x0: -72, z0: -72, w: 144, h: 132 }; // 空島地圖的範圍（公尺；同 IslePages.tsx 的 SKY_VIEW）

/* ---------- 小圖示：圓形的模切貼紙（24×24 的路徑，地標五張和筆記本地圖 NoteMap.tsx 的 ART 同一套） ---------- */
const MM_ART = {
  home: [['M6 11h12v9H6z', '#fde7c3'], ['M3 12l9-8 9 8z', '#e2674f'], ['M10.5 14.5h3V20h-3z', '#8b5e3c'], ['M15 6.5h2v3.2l-2-1.7z', '#a8483a']],
  tree: [['M11 13h2.2v7.5H11z', '#8b5e3c'], ['M5 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0z', '#4fae6c'], ['M7 7.8a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0z', '#7fd296']],
  light: [['M6.5 20h11v1.6h-11z', '#8a7b6e'], ['M9 20l1.2-12h3.6L15 20z', '#fff'], ['M9.6 14.5h4.8l.35 3H9.25zM10.05 10.2h3.9l.2 2.2h-4.3z', '#d8493c'], ['M9.8 5h4.4v3H9.8z', '#fde047'], ['M9 5l3-2.6L15 5z', '#c2453a']],
  crater: [['M7 4.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', '#d9d4cf'], ['M10.9 3.4a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', '#e7e3df'], ['M2.5 20.5L9 8.5h6l6.5 12z', '#8a6a5c'], ['M9 8.5h6l-1 2h-4z', '#f97316'], ['M11 10.5h2l-.4 5h-1.2z', '#fb923c']],
  ice: [['M12 2.5l3 6.5-.8 11.5H9.8L9 9z', '#c8ecfd'], ['M12 2.5l3 6.5-.8 11.5H12z', '#9fd6f3'], ['M5 9.5l2.6 2.4.4 8.6H5.6L4.4 12z', '#b5e1f7'], ['M19 8l.9 4-1.3 8.5h-2.2l.3-9.4z', '#a7dbf5']],
  taxi: [['M10 5.6h4v2.6h-4z', '#fde047'], ['M3.6 15l1.7-4.9c.3-.9 1.1-1.5 2-1.5h9.4c.9 0 1.7.6 2 1.5l1.7 4.9V18H3.6z', '#facc15'], ['M7.2 13.4l1-3.2h7.6l1 3.2z', '#334155'], ['M5.6 18.6a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0zM15 18.6a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0z', '#1f2937']],
  balloon: [['M12 2.4c4.3 0 7 3 7 6.7 0 3.5-3.4 5.9-4.9 8.3H9.9C8.4 15 5 12.6 5 9.1c0-3.7 2.7-6.7 7-6.7z', '#fb7185'], ['M12 2.4c-1.7 2-2.4 4.4-2.4 6.9 0 3 .6 5.6 1 8.1h2.8c.4-2.5 1-5.1 1-8.1 0-2.5-.7-4.9-2.4-6.9z', '#fde68a'], ['M9.6 17.4l.6 2.2M14.4 17.4l-.6 2.2', '#78350f'], ['M9.6 19.4h4.8V22H9.6z', '#a16207']],
  cave: [['M4.5 20v-6.5a7.5 7.5 0 0 1 15 0V20z', '#7c739e'], ['M8.6 20v-5.2a3.4 3.4 0 0 1 6.8 0V20z', '#2e2848'], ['M3 20h18v1.6H3z', '#8a7b6e']],
};

/* ---------- 設定：北朝上、收起小地圖（每位玩家自己的偏好，存在這台瀏覽器） ---------- */
function mmPref(save) {
  try {
    if (save) localStorage.setItem('slime_minimap', JSON.stringify({ north: MM.north, hide: MM.hide }));
    else { const o = JSON.parse(localStorage.getItem('slime_minimap') || '{}'); MM.north = !!o.north; MM.hide = !!o.hide; }
  } catch (e) { }
  // body.mmhid：收起小地圖（桌機矮視窗的體溫條看這個決定放不放在小地圖上面，minimap.css）
  document.body.classList.toggle('mmhid', MM.hide);
}

/* ---------- 開機：建 DOM、等 map.js 把淡彩與線稿算好，再一段一段畫底圖 ---------- */
function mmInit() {
  if (MM.el || !document.getElementById('hud')) return;
  mmPref();
  const el = document.createElement('div'); el.id = 'mmap'; el.className = 'off';
  // .mm-fold、.mm-lbl：折成小圓（mmMini）時的那張折起來的地圖與「地圖」小字牌，平常是透明的
  el.innerHTML = '<div class="mm-disc"><canvas></canvas><i class="mm-fold" aria-hidden="true"></i></div><i class="mm-nr" aria-hidden="true"><i class="mm-n">北</i></i><b class="mm-tag" aria-hidden="true"></b><b class="mm-lbl" aria-hidden="true">地圖</b>';
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', '小地圖：點一下攤開大地圖（M）');
  document.getElementById('hud').appendChild(el);
  MM.el = el; MM.cv = el.querySelector('canvas'); MM.g = MM.cv.getContext('2d'); MM.nEl = el.querySelector('.mm-nr'); MM.tagEl = el.querySelector('.mm-tag');
  // 點小地圖＝攤開大地圖（觸控；桌機放開滑鼠時也可以點）。遊戲的觸控轉視角／搖桿掛在畫布上，小地圖不在畫布裡，接不到這一下
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); bmOpen(); });
  // 大地圖的位置（React 畫在 data-rx="bigmap"）：蓋在 HUD 與介面上面，點外面（暗角）收回
  const bm = document.createElement('div'); bm.id = 'bigmap';
  bm.innerHTML = '<div class="bm-dim"></div><div class="rx bm-mount" data-rx="bigmap"></div>';
  (document.getElementById('game') || document.body).appendChild(bm); MM.bm = bm;
  // 不擋事件往上傳：React（拖曳、按鈕）掛在 document 上；遊戲的轉視角、搖桿、滾輪換快捷列掛在畫布上，大地圖不在畫布裡
  bm.addEventListener('pointerdown', e => { if (MM.big && !e.target.closest('.bm-sheet')) { e.preventDefault(); bmClose(); } });
  mmSize(); addEventListener('resize', () => { MM.plT = 0; mmSize(); });
  // 大小滑完（手機上 mmPlace 換了大小）再照新的大小重配畫布，不然滑的時候一直重配
  // 折成小圓時不重配（mmPlace 的 put）：留著原本的解析度
  el.addEventListener('transitionend', e => { if (e.target === el && e.propertyName === 'width' && !MM.mini) { mmSize(); MM.sig = ''; } });
  mmWatch();
  mmBuild();
  requestAnimationFrame(mmFrame);
}
// 觸控：小地圖放在左上的小牌與目標便條下面、搖桿（休息的位置與觸控區：畫面左下 45%×60%）上面；放不下就縮小（最小 60 px）。
// 直拿：放在右邊、指南針與時鐘條的下面。目標便條、小牌一變（mmWatch）下一格就量；平常每半秒保險量一次；位置變了才改 CSS 變數（CSS 讓它滑過去）
// 連 60 px 都放不下（橫拿的手機、目標便條展開著）或在設定裡收起小地圖：折成一枚小圓（mmMini），點它照樣攤開大地圖——觸控沒有 M 鍵，地圖的入口不能不見
const MM_MINI = 44;
function mmPlace() {
  if (!MM.el) return;
  // 換回滑鼠鍵盤：用桌機的位置
  if (!TOUCH) { mmMini(false); if (MM.plK) { MM.plK = ''; for (const v of ['--mmX', '--mmY', '--mm']) MM.el.style.removeProperty(v); mmSize(); } return; }
  const now = performance.now(); if (now - (MM.plT || 0) < 500) return; MM.plT = now; if (MM.watch) MM.watch(); // 時鐘條是 game.js 之後才建的：補掛
  const vis = mmRect, st = vis('#stats'), ob = vis('#objective'), jb = vis('#joyBase'), H = innerHeight;
  const put = (key, x, y, sz) => {
    if (key === MM.plK) { if (!MM.mini) mmSize(); return; } MM.plK = key;
    if (x == null) MM.el.style.removeProperty('--mmX'); else MM.el.style.setProperty('--mmX', `${Math.round(x)}px`);
    MM.el.style.setProperty('--mmY', `${Math.round(y)}px`);
    if (sz == null) MM.el.style.removeProperty('--mm'); else MM.el.style.setProperty('--mm', `${Math.round(sz)}px`);
    // 折成小圓時畫布不跟著縮：留著原本的解析度與畫好的圖，攤回來的時候馬上是清楚的
    if (!MM.mini) mmSize();
  };
  // 直拿：指南針、時鐘條的下緣再往下 16 px（上面留給「北」的小牌）；大小照 CSS，收起來時就地折成小圓
  if (innerWidth < 641) {
    mmMini(MM.hide); MM.miniIn = MM.hide;
    const cm = vis('#compass'), ck = vis('#dnClock'), top = Math.max(cm ? cm.bottom : 118, ck ? ck.bottom : 0) + 16;
    return put(`p${Math.round(top)}|${MM.hide ? 1 : 0}`, null, top, MM.hide ? MM_MINI : null);
  }
  // base：錢的小牌與目標便條的下緣；小地圖再往下 16 px（上面留給「北」的小牌，凸出 14 px）
  const base = Math.max(st ? st.bottom : 40, ob && ob.left < 160 ? ob.bottom : 0), top = base + 16;
  const floor = Math.min(H * .4 + 26, jb ? jb.top - 6 : H); // 搖桿觸控區的上緣（畫面 40%）往下一點點也還好：小地圖自己接住點擊，不會變成搖桿
  // 下緣再留 12 px：「北」的小牌轉到下面時凸出來的那一截，不碰到搖桿底座
  const room = floor - top - 12;
  if (room >= 60 && !MM.hide) {
    mmMini(false);
    const sz = Math.min(104, room);
    return put(`${Math.round(top)}|${Math.round(sz)}`, null, top, sz);
  }
  // 小圓沒有「北」的小牌，離便條 8 px 就好；左邊放得下（連下緣凸出 11 px 的「地圖」小字牌，不超過搖桿底座上面 6 px）＝就在原來的位置折小；
  // 放不下（便條展開成好幾行）＝滑到目標便條右邊，不壓在搖桿上
  const mt = base + 8; MM.miniIn = mt + MM_MINI + 11 <= floor; mmMini(true);
  if (MM.miniIn) return put(`m${Math.round(mt)}`, null, mt, MM_MINI);
  const [x, y] = mmMiniAt(st, ob, floor);
  put(`m${x}|${y}`, x, y, MM_MINI);
}
// 量畫面上的 HUD 元件（沒顯示、沒大小就是 null）
function mmRect(q) { const e = document.querySelector(q); if (!e || e.offsetParent === null) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; }
// 小圓滑到哪裡：目標便條（或錢的小牌）右邊、和它的上緣對齊；碰到錢的小牌、指南針、方位、時鐘條、右上的按鈕就往下移到它們下面。
// 間隔各留 10 px（小圓外圈的奶油邊凸出 4.5 px，看起來還有 5 px 以上的縫）；「地圖」小字牌掛在小圓下緣、凸出 11 px，也算進去
function mmMiniAt(st, ob, floor) {
  const S = MM_MINI, g = 10, avoid = ['#stats', '#compass', '#cmpDeg', '#dnClock', '#topbtns'].map(mmRect).filter(Boolean);
  const host = ob && ob.left < 160 ? ob : st;
  let x = host ? host.right + g + 2 : 14, y = host ? host.top : 52;
  for (let i = 0; i < 6; i++) {
    const hit = avoid.filter(r => x < r.right + g && x + S > r.left - g && y < r.bottom + g && y + S + 11 > r.top - g); if (!hit.length) break;
    y = Math.max(...hit.map(r => r.bottom)) + g + 2;
  }
  // 右邊擠不下（很窄的橫拿）或被推到搖桿觸控區裡：退回左邊、便條下面（小圓自己接住點擊，不會變成搖桿）
  if (x + S > innerWidth - 12 || y + S > floor + 24) { x = 14; y = Math.max(st ? st.bottom : 40, ob && ob.left < 160 ? ob.bottom : 0) + 8; }
  return [Math.round(x), Math.round(y)];
}
// 折成小圓（minimap.css 的 #mmap.mini：畫布淡掉、換成折起來的地圖圖示＋「地圖」小字牌，大小與位置用 CSS 滑過去）；攤回來時重畫一次
function mmMini(on) {
  if (!MM.el || on === !!MM.mini) return; MM.mini = on; MM.el.classList.toggle('mini', on);
  if (!on) { MM.sig = ''; MM.miniIn = false; }
}
// 手機橫拿（寬 641 以上，小地圖在左上）：雪原的體溫條改成橫的一條，貼在小地圖（或就地折成的小圓）右邊、和它的中心同高；小圓滑到便條右邊時貼左邊、目標便條下面。
// 以前直的條子從小地圖底下穿過去（「體溫」兩個字落在圓裡），矮的畫面上又壓在左下的搖桿上。位置給 #hud 的 --wmX／--wmY（minimap.css 的 body.touch #warm）。
// 只在雪原（#warm 顯示）時量；工作站、大地圖開著時不量，留著上一次的位置
function mmWarm(show) {
  const w = document.getElementById('warm'), hud = document.getElementById('hud');
  if (!TOUCH || innerWidth < 641 || !w || w.hidden || !hud || !MM.el || GUI.kind || MM.big) return;
  const now = performance.now(); if (now - (MM.wmT || 0) < 200) return; MM.wmT = now;
  const st = mmRect('#stats'), ob = mmRect('#objective'); if (!st && !ob) return;
  // base：錢的小牌與目標便條的下緣（和 mmPlace 同一個量法）；小地圖的上緣是 base + 16
  const base = Math.max(st ? st.bottom : 40, ob && ob.left < 160 ? ob.bottom : 0);
  const mm = show && (!MM.mini || MM.miniIn) ? parseFloat(MM.el.style.getPropertyValue('--mm')) || MM.el.offsetWidth : 0;
  const my = parseFloat(MM.el.style.getPropertyValue('--mmY')) || base + 16;
  // 橫條的中心：有小地圖＝小地圖右邊 20 px（「北」的小牌轉到右邊時凸出 12 px；小圓沒有「北」，留 14 px）、小地圖的中心高度；沒有＝貼左邊、便條下緣往下 22 px（進雪原的小紙條比橫條高，斜貼時上緣不碰到便條）
  const x = mm ? mm + (MM.mini ? 14 : 20) : 0, y = mm ? my + mm / 2 : base + 22;
  const key = `${Math.round(x)}|${Math.round(y)}`; if (key === MM.wmK) return; MM.wmK = key;
  hud.style.setProperty('--wmX', `${Math.round(x)}px`); hud.style.setProperty('--wmY', `${Math.round(y)}px`);
}
// 手機：目標便條、錢的小牌、指南針、時鐘條的大小或顯示一變，下一格就重新量位置（不等半秒，不會和便條疊在一起）
function mmWatch() {
  if (MM.ro || typeof ResizeObserver === 'undefined') return; const kick = () => { MM.plT = 0; };
  MM.ro = new ResizeObserver(kick); MM.mo = new MutationObserver(kick); MM.seen = new Set();
  MM.watch = () => { for (const id of ['stats', 'objective', 'compass', 'dnClock']) { const e = document.getElementById(id); if (!e || MM.seen.has(e)) continue; MM.seen.add(e); MM.ro.observe(e); MM.mo.observe(e, { attributes: true, attributeFilter: ['hidden', 'class'] }); } };
  MM.watch(); MM.mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
// 小地圖的大小跟著 CSS（#mmap 的 --mm），畫布照裝置像素（最多 2 倍）
function mmSize() {
  if (!MM.cv) return; const css = Math.round(MM.cv.parentNode.clientWidth || 160), dpr = Math.min(typeof LOW !== 'undefined' && LOW ? 1.5 : 2, devicePixelRatio || 1), D = Math.max(64, Math.round(css * dpr));
  if (D !== MM.D) { MM.D = D; MM.css = css; MM.cv.width = MM.cv.height = D; MM.icons = {}; MM.sig = ''; }
}

// 底圖：等 map.js 的 nmWarm 算好淡彩（NMAP.base）與線稿（NMAP.lines），之後每次閒置畫一段
function mmBuild() {
  const later = (f, ms) => (ms || !window.requestIdleCallback) ? setTimeout(f, ms || 120) : requestIdleCallback(f, { timeout: 1500 });
  const FW = () => NMAP.FW, FH = () => NMAP.FH;
  const steps = [
    () => !!(W.ready && NMAP.base && NMAP.lines && NMAP.noise) || 'wait',
    () => { // 淡彩（每個基礎單位一點）
      const { col } = NMAP.base, c = document.createElement('canvas'); c.width = FW(); c.height = FH(); const g = c.getContext('2d'), im = g.createImageData(FW(), FH()), d = im.data;
      for (let k = 0, n = FW() * FH(); k < n; k++) { d[k * 4] = col[k * 3]; d[k * 4 + 1] = col[k * 3 + 1]; d[k * 4 + 2] = col[k * 3 + 2]; d[k * 4 + 3] = 255; }
      g.putImageData(im, 0, 0); MM.col = c;
    },
    () => { // 整張地圖：淡彩墊底＋等高線、海岸線、小徑（還沒被走過的範圍裁掉）
      const c = document.createElement('canvas'); c.width = NMAP.CW; c.height = NMAP.CH; const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(MM.col, 0, 0, NMAP.CW, NMAP.CH); g.drawImage(NMAP.lines, 0, 0); MM.ink = c;
    },
    () => { nmPeaks(MM.ink.getContext('2d'), NMAP.base.col, new Uint8Array(128).fill(255)); }, // 外圈的高山（一座座小山形）
    () => { // 走過的範圍（只要透明度）：先建空的，下面分兩段算
      const c = document.createElement('canvas'); c.width = FW(); c.height = FH(); MM.fog = c; MM.fogI = c.getContext('2d').createImageData(FW(), FH());
      const d = MM.fogI.data; for (let k = 0; k < d.length; k += 4) { d[k] = d[k + 1] = d[k + 2] = 255; }
      nmBits(); MM.fogB.set(NMAP.bits); MM.fogS = S.map || '';
    },
    () => mmFogRect(0, 0, NMAP.n - 1, NMAP.n / 2),
    () => mmFogRect(0, NMAP.n / 2, NMAP.n - 1, NMAP.n - 1),
    () => { MM.paper = mmPaper(); MM.step = -1; },
  ];
  const run = () => {
    if (MM.step < 0) return;
    try {
      const r = steps[MM.step](); if (r === 'wait') return later(run, 400); if (MM.step < 0) return; // 最後一段把 MM.step 設成 −1＝畫好了
      MM.step++; if (MM.step < steps.length) later(run);
    } catch (e) { console.error('小地圖底圖', e); MM.step = -1; }
  };
  later(run);
}
// 走過的範圍：格子 ci0～ci1、cj0～cj1（含）附近的點重算（和 map.js 的 nmDraw 同一個式子：格子中心 0／1 的雙線性內插＋雜訊，取 0.4～0.6 當邊緣）
function mmFogRect(ci0, cj0, ci1, cj1) {
  const { FW, FH, n } = NMAP, nz = NMAP.noise, b = MM.fogB, d = MM.fogI.data;
  const x0 = Math.max(0, Math.floor((ci0 - 1) * FW / n)), x1 = Math.min(FW, Math.ceil((ci1 + 2) * FW / n)), y0 = Math.max(0, Math.floor((cj0 - 1) * FH / n)), y1 = Math.min(FH, Math.ceil((cj1 + 2) * FH / n));
  const at = (i, j) => { i = i < 0 ? 0 : i >= n ? n - 1 : i; j = j < 0 ? 0 : j >= n ? n - 1 : j; const k = j * n + i; return (b[k >> 3] >> (k & 7)) & 1; };
  for (let j = y0; j < y1; j++) {
    const fy = (j + .5) / FH * n - .5, j0 = Math.floor(fy), ty = fy - j0;
    for (let i = x0; i < x1; i++) {
      const fx = (i + .5) / FW * n - .5, i0 = Math.floor(fx), tx = fx - i0, k = j * FW + i;
      const v = (at(i0, j0) * (1 - tx) + at(i0 + 1, j0) * tx) * (1 - ty) + (at(i0, j0 + 1) * (1 - tx) + at(i0 + 1, j0 + 1) * tx) * ty + nz[k];
      const t = v <= .4 ? 0 : v >= .6 ? 1 : (v - .4) / .2; d[k * 4 + 3] = t * t * (3 - 2 * t) * 255;
    }
  }
  if (x1 > x0 && y1 > y0) MM.fog.getContext('2d').putImageData(MM.fogI, 0, 0, x0, y0, x1 - x0, y1 - y0);
}
// 存檔的走過範圍變了（新的格子、讀了別的存檔）：找出變了的格子，只重算那一塊
function mmFogSync() {
  if (!MM.fogI || MM.step >= 0) return; const s = S.map || ''; if (s === MM.fogS) return;
  const b = nmBits(), o = MM.fogB, n = NMAP.n; let i0 = n, j0 = n, i1 = -1, j1 = -1;
  for (let k = 0; k < n * n; k++) if (((o[k >> 3] >> (k & 7)) & 1) !== ((b[k >> 3] >> (k & 7)) & 1)) { const i = k % n, j = (k / n) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  o.set(b); MM.fogS = s; if (i1 >= 0) mmFogRect(i0, j0, i1, j1);
}
// 還沒畫完的紙：米色紙、細細的紙纖維、很淡的鉛筆斜線（一小塊，重複鋪）
function mmPaper() {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), r = seeded(404);
  g.fillStyle = '#f4ecda'; g.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 260; i++) { g.fillStyle = r() < .5 ? 'rgba(120,96,60,.06)' : 'rgba(255,255,255,.35)'; g.fillRect(r() * 96, r() * 96, 1 + r() * 2, 1); }
  g.strokeStyle = 'rgba(110,98,84,.07)'; g.lineWidth = 1; g.beginPath(); for (let k = -96; k < 96; k += 12) { g.moveTo(k, 96); g.lineTo(k + 96, 0); } g.stroke();
  return c;
}
// 貼紙（device px 邊長 px）：白邊圓貼紙＋小圖，畫一次留著
function mmIcon(kind, px) {
  const key = kind + px; if (MM.icons[key]) return MM.icons[key];
  const c = document.createElement('canvas'); c.width = c.height = px + 4; const g = c.getContext('2d'), s = px / 24, h = (px + 4) / 2;
  g.translate(h, h); g.fillStyle = 'rgba(34,49,80,.28)'; g.beginPath(); g.arc(0, px * .04, px / 2 + .5, 0, Math.PI * 2); g.fill(); // 一點影子
  g.fillStyle = '#fffdf6'; g.beginPath(); g.arc(0, 0, px / 2, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(84,70,58,.55)'; g.lineWidth = Math.max(1, px / 26); g.stroke();
  g.scale(s * .8, s * .8); g.translate(-12, -12);
  for (const [d, f] of MM_ART[kind] || []) { const p = new Path2D(d); if (/^M9\.6 17\.4/.test(d)) { g.strokeStyle = f; g.lineWidth = 1.1; g.stroke(p); } else { g.fillStyle = f; g.fill(p); } }
  return (MM.icons[key] = c);
}

/* ---------- 大城市的平面圖（相對 CITY，一次畫好）：人行道、柏油路與標線、北邊一排店、南邊的廣場、兩座小公園、西邊回月光谷的隧道 ---------- */
function mmCityInk() {
  if (MM.city) return MM.city; const C = MM_CITY, c = document.createElement('canvas'); c.width = C.w * C.s; c.height = C.h * C.s;
  const g = c.getContext('2d'), X = x => (x - C.x0) * C.s, Z = z => (z - C.z0) * C.s, R = (x0, z0, x1, z1) => [X(x0), Z(z0), (x1 - x0) * C.s, (z1 - z0) * C.s], r = seeded(77);
  g.fillStyle = '#ece4d2'; g.fillRect(0, 0, c.width, c.height); // 人行道（米色的方磚）
  g.fillStyle = 'rgba(150,130,100,.12)'; for (let i = 0; i < 400; i++) g.fillRect(r() * c.width, r() * c.height, 2, 2);
  g.fillStyle = '#d8d1c3'; g.fillRect(...R(-100, -44, 84, -15)); // 北邊的街廓（大樓）
  g.fillStyle = '#cfe0bf'; g.fillRect(...R(-100, -44, -86, 44)); // 隧道那頭的小山
  g.fillStyle = '#a2abb6'; g.fillRect(...R(-88, -7, 84, 7)); g.fillStyle = '#8b95a1'; g.fillRect(...R(-88, -7.3, 84, -7)); g.fillRect(...R(-88, 7, 84, 7.3)); // 柏油路與路緣
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(X(-86), Z(0)); g.lineTo(X(84), Z(0)); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(255,255,255,.8)'; for (const x0 of [-11, 11]) for (let z = -6; z < 6; z += 1.6) g.fillRect(...R(x0 - 1.6, z, x0 + 1.6, z + .8)); // 斑馬線
  // 店（路北側）：店色淡淡的一塊＋墨線外框；醫院白底紅十字
  const shops = [...Object.entries(SHOPS).map(([id, o]) => ({ id, x: o.x, w: o.w, col: o.col })), { id: 'hosp', x: -34, w: 11, col: '#f8fafc' }];
  for (const s of shops) {
    g.fillStyle = s.col; g.globalAlpha = .55; g.fillRect(...R(s.x - s.w / 2, -26, s.x + s.w / 2, -14)); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(60,52,44,.7)'; g.lineWidth = 2; g.strokeRect(...R(s.x - s.w / 2, -26, s.x + s.w / 2, -14));
    g.fillStyle = 'rgba(60,52,44,.55)'; g.fillRect(...R(s.x - 1.2, -14.6, s.x + 1.2, -14)); // 門
  }
  g.fillStyle = '#ef4444'; g.fillRect(...R(-35.8, -22, -32.2, -21)); g.fillRect(...R(-34.5, -23.3, -33.5, -19.7));
  // 廣場：暖色的石板、四棵樹；兩座小公園
  g.fillStyle = '#efe0bf'; g.fillRect(...R(-14, 12, 14, 33)); g.strokeStyle = 'rgba(120,96,60,.45)'; g.lineWidth = 1.5; g.strokeRect(...R(-14, 12, 14, 33));
  g.fillStyle = '#cfe5f1'; g.beginPath(); g.arc(X(0), Z(25.5), 3.2 * C.s, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(58,112,160,.5)'; g.stroke();
  for (const [x, z] of [[-56.5, 29], [56.5, 29]]) { g.fillStyle = '#c4e0b0'; g.beginPath(); g.ellipse(X(x), Z(z), 11 * C.s, 8 * C.s, 0, 0, Math.PI * 2); g.fill(); }
  for (const [x, z] of [[-12.6, 22.4], [12.6, 22.4], [-12.5, 29.8], [12.5, 29.8], [-60, 26], [-53, 31], [53, 27], [60, 31], [-45.5, -10.5], [-19.5, -10.5], [19.5, -10.5], [45.5, -10.5], [-32.5, 10.5], [32.5, 10.5]]) {
    g.fillStyle = '#6fb06f'; g.beginPath(); g.arc(X(x), Z(z), 1.5 * C.s, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(X(x) - 2, Z(z) - 2, .6 * C.s, 0, Math.PI * 2); g.fill();
  }
  // 隧道口（西端）：拱門
  g.fillStyle = '#4b5563'; g.beginPath(); g.moveTo(X(-88), Z(-7)); g.lineTo(X(-84), Z(-7)); g.lineTo(X(-84), Z(7)); g.lineTo(X(-88), Z(7)); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(60,52,44,.65)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(X(-84), Z(-8)); g.lineTo(X(-84), Z(8)); g.stroke();
  return (MM.city = c);
}
// 大城市的貼紙與地名（相對 CITY，公尺）：小地圖畫字、大地圖排版都用這一份
function mmCityPois() {
  const T = TAXI.cStand, o = [...Object.entries(SHOPS).map(([id, s]) => ({ id, kind: id, name: s.name, x: s.x, z: -20 })), { id: 'hosp', kind: 'hosp', name: '醫院', x: -34, z: -20 },
    { id: 'taxi', kind: 'taxi', name: '招呼站', x: T[0], z: T[1] }, { id: 'tunnel', kind: 'cave', name: '往月光谷', x: -86, z: 0 }];
  if (typeof armsOpen === 'function' && !armsOpen()) { const a = o.find(p => p.id === 'arms'); if (a) a.name = '武器店（未開）'; }
  return o;
}

/* ---------- 每格：畫玩家附近那一圈 ---------- */
function mmMode() { return ISLE.on ? 'sky' : inCity() ? 'city' : (typeof CV !== 'undefined' && CV.c) ? 'cave' : 'valley'; }
// 什麼時候讓位：介面（工作站、筆記本、背包、手上的紙）、對話、搭車（計程車、熱氣球）、開場、主選單、大地圖攤開著
function mmShow() {
  // 收起小地圖：桌機整個收起來（按 M 照樣攤開）；觸控沒有 M 鍵，折成小圓留著（mmPlace）
  return !!(W.ready && P && !TITLE.on && !INTRO.on && !GUI.kind && !RIDE.on && !(typeof TK !== 'undefined' && TK.on) && !MM.big && !(MM.hide && !TOUCH) && MM.step < 0 && $('#modal').hidden);
}
function mmFrame() {
  requestAnimationFrame(mmFrame);
  // 省電畫質（game.js 的 LOW）：小地圖隔一格才看要不要重畫（每秒最多 30 次；走路時原本幾乎每格都在重畫整張旋轉的地圖）
  if (typeof LOW !== 'undefined' && LOW && (MM.fr = (MM.fr || 0) + 1) & 1) return;
  const t0 = performance.now();
  try { mmTick(); } catch (e) { if (MM.err++ < 3) console.error('小地圖', e); }
  const ms = performance.now() - t0; MM.ms = ms; if (MM.on) { MM.msSum += ms; MM.msN++; if (ms > MM.msMax) MM.msMax = ms; }
}
function mmTick() {
  if (!MM.el) return;
  if (MM.big) { // 大地圖攤開著：該讓位的時候收起來；世界在動，鉛筆圈與其他玩家每 0.3 秒跟著更新
    if (!W.ready || TITLE.on || INTRO.on || GUI.kind || (typeof TK !== 'undefined' && TK.on) || !$('#modal').hidden) bmClose(true);
    else if (performance.now() - MM.bT > 300) { MM.bT = performance.now(); ui('bigmap'); }
  }
  const show = mmShow(); if (show) mmPlace();
  // 雪原的體溫條跟著小地圖的位置（小地圖收起來時也要量）
  if (show || MM.hide) mmWarm(show);
  if (show !== MM.on) { MM.on = show; MM.el.classList.toggle('off', !show); document.body.classList.toggle('mmon', show); if (show) { mmSize(); MM.sig = ''; } }
  if (!show) return;
  // 折成小圓的時候看不到地圖，不用重畫
  if (MM.mini) return;
  const mode = mmMode(); if (mode !== MM.mode) { MM.mode = mode; MM.sig = ''; MM.el.dataset.mode = mode; }
  if (mode === 'valley' || mode === 'cave') mmFogSync();
  if (mode === 'sky' && performance.now() - MM.skyT > 1000) { MM.skyT = performance.now(); mmSkySync(); }
  // 什麼都沒變（站著不動、沒轉頭、其他玩家也沒動）就不重畫
  // 其他玩家：人數＋每個人量化到 0.25 m 的位置（與在不在空島）混成一個數字，房裡有人但大家都站著時也不每格重畫
  let pl = 0; if (NET.on) { pl = NET.players.size; for (const q of NET.players.values()) if (q) pl = (Math.imul(pl, 31) + Math.imul((q.x * 4) | 0, 7919) + ((q.z * 4) | 0) + (q.y > 90 ? 104729 : 0)) | 0; }
  const o = W.obj, sig = `${mode}|${(P.x * 8) | 0}|${(P.z * 8) | 0}|${MM.north ? 0 : (P.yaw * 300) | 0}|${o && o.x != null ? ((o.x * 2) | 0) + ',' + ((o.z * 2) | 0) : ''}|${MM.fogS}|${MM.D}|${pl}|${MM.skyT}`;
  if (sig === MM.sig && !MM.anim) return; MM.sig = sig; MM.anim = false;
  mmDraw(mode);
}
// 空島：請 React 用筆記本空島頁的畫法畫一張（簽名沒變它就不重畫）
function mmSkySync() {
  if (typeof window.SlimeSkyPaper !== 'function') return;
  if (!MM.sky) { MM.sky = document.createElement('canvas'); MM.sky.width = 864; MM.sky.height = 792; }
  try { MM.skyV = window.SlimeSkyPaper(MM.sky) || null; } catch (e) { MM.skyV = null; }
}
function mmDraw(mode) {
  const g = MM.g, D = MM.D, r = D / 2, s = D / (2 * MM.R), dpr = D / MM.css, rot = MM.north ? 0 : P.yaw, co = Math.cos(rot), si = Math.sin(rot), cx = P.x, cz = P.z;
  const toS = (x, z) => { const dx = x - cx, dz = z - cz; return [r + s * (co * dx - si * dz), r + s * (si * dx + co * dz)]; };
  const world = () => g.setTransform(s * co, s * si, -s * si, s * co, r - s * (co * cx - si * cz), r - s * (si * cx + co * cz));
  const Rv = MM.R * 1.45; // 看得到的範圍（正方形畫布的四角，圓形外框會裁掉）
  // 把一張「蓋住世界上 [X0, Z0, WW, HH] 公尺」的圖畫上去：只取看得到的那一塊
  const blit = (img, X0, Z0, WW, HH) => {
    const ax = Math.max(X0, cx - Rv), bx = Math.min(X0 + WW, cx + Rv), az = Math.max(Z0, cz - Rv), bz = Math.min(Z0 + HH, cz + Rv); if (bx <= ax || bz <= az) return false;
    const kx = img.width / WW, kz = img.height / HH; g.drawImage(img, (ax - X0) * kx, (az - Z0) * kz, (bx - ax) * kx, (bz - az) * kz, ax, az, bx - ax, bz - az); return true;
  };
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, D, D);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  world();
  const VX = NMAP.x0 * K, VZ = NMAP.z0 * K, VW = NMAP.w * K, VH = NMAP.h * K;
  let tag = '';
  if (mode === 'city') {
    const C = MM_CITY; blit(mmCityInk(), CITY.x + C.x0, CITY.z + C.z0, C.w, C.h);
  } else if (mode === 'sky') {
    if (MM.sky && MM.skyV) { blit(MM.sky, MM_SKY.x0, MM_SKY.z0, MM_SKY.w, MM_SKY.h); mmSkyInk(g, s, dpr); } else mmSkyFallback(g, s);
    tag = '空島';
  } else { // 月光谷（山洞裡也畫，只是淡掉）：淡彩＋線稿，用走過的範圍裁
    if (blit(MM.ink, VX, VZ, VW, VH)) { g.globalCompositeOperation = 'destination-in'; if (!blit(MM.fog, VX, VZ, VW, VH)) g.clearRect(-1e5, -1e5, 2e5, 2e5); }
  }
  // 還沒畫完的紙（墊在底下；紙紋跟著地圖一起轉、一起滑）
  g.globalCompositeOperation = 'destination-over';
  if (!MM.pat) { MM.pat = g.createPattern(MM.paper || mmPaper(), 'repeat'); }
  if (mode === 'sky') { g.fillStyle = '#e8eef6'; } else { MM.pat.setTransform && MM.pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0])); g.fillStyle = MM.pat; }
  g.fillRect(cx - Rv, cz - Rv, Rv * 2, Rv * 2);
  g.globalCompositeOperation = 'source-over';
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (mode === 'cave') { g.fillStyle = 'rgba(244,236,218,.66)'; g.fillRect(0, 0, D, D); tag = '山洞裡'; } // 在山的底下：地面那張圖淡掉
  // 山洞：走過的（和正在走的）畫紫灰色的點線（山洞在山的底下，不受走過的範圍影響）；正在走的這條在山洞裡畫得清楚一點
  if (mode === 'valley' || mode === 'cave') mmCaves(g, toS, dpr, mode === 'cave');
  // 貼紙：工坊、計程車站、熱氣球站、山洞口、地標（看過那一格才貼）；大城市是店家與招呼站
  const busy = [[r - 9 * dpr, r - 11 * dpr, r + 9 * dpr, r + 9 * dpr]], names = []; // 店名要避開的框（先放自己的箭頭）與要寫的店名
  const icon = Math.round(17 * dpr), lim2 = (r - icon * .55) * (r - icon * .55), put = (kind, x, z) => { const [X, Y] = toS(x, z); if ((X - r) ** 2 + (Y - r) ** 2 > lim2) return; const im = mmIcon(kind, icon); g.drawImage(im, X - im.width / 2, Y - im.height / 2); };
  if (mode === 'valley') {
    const seen = (x, z) => nmSeenAt(x / K, z / K);
    for (const c of (typeof CAVES !== 'undefined' ? CAVES : [])) for (const e of c.def.dead ? [0] : [0, c.n - 1]) if (seen(c.X[e], c.Z[e])) put('cave', c.X[e], c.Z[e]);
    for (const l of LMS) if (MM_ART[l.id] && seen(l.x, l.z)) put(l.id, l.x, l.z);
    if (seen(TAXI.vStand[0], TAXI.vStand[1])) put('taxi', TAXI.vStand[0], TAXI.vStand[1]);
    const st = mmBalloon(); if (st && seen(st[0], st[1])) put('balloon', st[0], st[1]);
    put('home', 0, 0);
  } else if (mode === 'city') { // 店名先記下來，等貼紙、旗子都畫好再寫（才知道要避開哪裡）
    for (const p of mmCityPois()) {
      const [X, Y] = toS(CITY.x + p.x, CITY.z + p.z); if ((X - r) ** 2 + (Y - r) ** 2 > (r - 6 * dpr) ** 2) continue;
      if (p.kind === 'taxi' || p.kind === 'cave') { put(p.kind, CITY.x + p.x, CITY.z + p.z); busy.push([X - icon / 2, Y - icon / 2, X + icon / 2, Y + icon / 2]); continue; }
      names.push([p.name.replace(/（.*）/, ''), X, Y]);
    }
  }
  const fb = mmMarks(g, toS, r, dpr, mode); if (fb) busy.push(fb);
  if (names.length) mmCityNames(g, names, busy, r, dpr);
  mmMe(g, r, dpr, rot);
  // 外圈的「北」：跟著地圖轉（北朝上時固定在正上方）
  const na = Math.round(rot * 1000) / 1000; if (MM.nA !== na) { MM.nA = na; MM.nEl.style.setProperty('--a', `${na}rad`); }
  if (tag !== MM.tag) { MM.tag = tag; MM.tagEl.textContent = tag; MM.el.classList.toggle('tagged', !!tag); }
}
// 目前目標在哪裡（'valley'／'city'／'sky'）：空島和月光谷用同一套座標。目標有高度（y）時照高度分——熱氣球的路線（sky-ride.js 的 route）
// 把目標換成雲港碼頭時會給 y，和其他玩家的圓點同一條線（90 m 以上是空島）；沒有高度時，人在空島上、
// 是空島任務給的目標（sky-quest.js 的 isleObjective）才算在島上；半秒問一次
function mmObjRealm() {
  const o = W.obj; if (!o || o.x == null) return ''; if (o.x > 1500) return 'city';
  if (o.y != null) return o.y > 90 ? 'sky' : 'valley';
  if (!ISLE.on) return 'valley';
  const now = performance.now(); if (MM.orO === o && now - MM.orT < 500) return MM.or;
  let r = 'valley'; try { const so = typeof isleObjective === 'function' ? isleObjective(true) : null; if (so && so.t === o.t) r = 'sky'; } catch (e) { }
  MM.orO = o; MM.orT = now; return (MM.or = r);
}
// 熱氣球站（第 5 堂）：空島開放、或已經到過雲港才畫
function mmBalloon() {
  if (typeof ISLE_MAP === 'undefined' || !ISLE_MAP.station) return null;
  if (!(ISLE_LIVE || ISLE.on || (S.sky && S.sky.st > 0))) return null;
  return ISLE_MAP.station.c;
}
function mmCaves(g, toS, dpr, inCave) {
  if (typeof CAVES === 'undefined') return;
  if (!MM.caveBox) MM.caveBox = new Map();
  const R2 = MM.R * 1.5;
  g.lineCap = g.lineJoin = 'round';
  for (const c of CAVES) {
    if (!(c === CV.c || nmCaveSeen(c))) continue;
    let bb = MM.caveBox.get(c); if (!bb) { bb = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < c.n; i++) { bb[0] = Math.min(bb[0], c.X[i]); bb[1] = Math.min(bb[1], c.Z[i]); bb[2] = Math.max(bb[2], c.X[i]); bb[3] = Math.max(bb[3], c.Z[i]); } MM.caveBox.set(c, bb); }
    if (P.x < bb[0] - R2 || P.x > bb[2] + R2 || P.z < bb[1] - R2 || P.z > bb[3] + R2) continue;
    const cur = inCave && c === CV.c;
    g.setLineDash([1 * dpr, (cur ? 5 : 6) * dpr]); g.strokeStyle = cur ? 'rgba(76,62,140,.95)' : 'rgba(88,74,150,.8)'; g.lineWidth = (cur ? 3.4 : 2.6) * dpr; g.beginPath();
    for (let i = 0; i < c.n; i += 2) { const [X, Y] = toS(c.X[i], c.Z[i]); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }
    { const [X, Y] = toS(c.X[c.n - 1], c.Z[c.n - 1]); g.lineTo(X, Y); } g.stroke(); g.setLineDash([]);
  }
}
// 目標（紅旗）與其他玩家（彩色圓點）：在圈外的貼在圈邊上，指出方向
function mmMarks(g, toS, r, dpr, mode) {
  const edge = (X, Y, m) => { const dx = X - r, dy = Y - r, d = Math.hypot(dx, dy), lim = r - m; return d > lim ? [r + dx / d * lim, r + dy / d * lim, true, Math.atan2(dy, dx)] : [X, Y, false, 0]; };
  const realm = (x, y) => x > 1500 ? 'city' : (y != null && y > 90) ? 'sky' : 'valley', here = mode === 'city' ? 'city' : mode === 'sky' ? 'sky' : 'valley';
  if (NET.on) for (const [id, pl] of NET.players) {
    if (id === NET.me || !pl || realm(pl.x, pl.y) !== here) continue;
    const [X0, Y0] = toS(pl.x, pl.z), [X, Y, out] = edge(X0, Y0, 6 * dpr);
    g.fillStyle = pl.color || '#38bdf8'; g.strokeStyle = '#fffdf6'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(X, Y, (out ? 3.4 : 4.6) * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  const o = W.obj; if (!o || o.x == null || mmObjRealm() !== here) return null;
  const [X0, Y0] = toS(o.x, o.z), [X, Y, out, a] = edge(X0, Y0, 9 * dpr), t = performance.now() / 1000; MM.anim = !out; // 圈裡的目標有漣漪：每格都畫
  if (out) { // 圈邊上的小三角＋旗子：目標在那個方向
    g.save(); g.translate(X, Y); g.rotate(a); g.fillStyle = '#dc2626'; g.beginPath(); g.moveTo(7 * dpr, 0); g.lineTo(0, -4.5 * dpr); g.lineTo(0, 4.5 * dpr); g.closePath(); g.fill(); g.restore();
  } else { g.strokeStyle = `rgba(220,38,38,${.45 - (t % 1.4) / 1.4 * .45})`; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(X, Y, (4 + (t % 1.4) / 1.4 * 9) * dpr, 0, Math.PI * 2); g.stroke(); } // 一圈一圈的漣漪
  const fx = out ? X - Math.cos(a) * 7 * dpr : X, fy = out ? Y - Math.sin(a) * 7 * dpr : Y;
  g.lineCap = 'round'; g.strokeStyle = '#5b4636'; g.lineWidth = 1.8 * dpr; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy - 13 * dpr); g.stroke();
  g.fillStyle = '#dc2626'; g.strokeStyle = '#fffdf6'; g.lineWidth = 1.4 * dpr;
  g.beginPath(); g.moveTo(fx, fy - 13 * dpr); g.quadraticCurveTo(fx + 6 * dpr, fy - 12.5 * dpr, fx + 9 * dpr, fy - 10 * dpr); g.quadraticCurveTo(fx + 5 * dpr, fy - 8.5 * dpr, fx, fy - 7 * dpr); g.closePath(); g.stroke(); g.fill();
  return [fx - 3 * dpr, fy - 15 * dpr, fx + 11 * dpr, fy + 3 * dpr]; // 旗子占的框（大城市的店名要避開）
}
// 大城市的店名：最後才寫（白邊描字）；碰到貼紙、旗子、自己的箭頭或別的店名就往下（再不行往上）挪一行，都不行就這一格不寫
function mmCityNames(g, names, busy, r, dpr) {
  g.font = `700 ${Math.round(11.5 * dpr)}px "Slime Hand",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const h = 13 * dpr, hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], lim = (r - 4 * dpr) ** 2;
  for (const [t, X, Y0] of names) {
    const w = g.measureText(t).width + 4 * dpr;
    for (const dy of [0, h, -h]) {
      const Y = Y0 + dy, b = [X - w / 2, Y - h / 2, X + w / 2, Y + h / 2];
      if (busy.some(o => hit(b, o)) || (Math.max(Math.abs(b[0] - r), Math.abs(b[2] - r)) ** 2 + (Y - r) ** 2 > lim)) continue;
      g.strokeStyle = 'rgba(255,253,246,.92)'; g.lineWidth = 3.2 * dpr; g.strokeText(t, X, Y); g.fillStyle = '#22314f'; g.fillText(t, X, Y); busy.push(b); break;
    }
  }
}
// 自己：鉛筆畫的實心小箭頭（和筆記本地圖的鉛筆圈同一個箭頭）＋前方淡淡的視野
function mmMe(g, r, dpr, rot) {
  const a = rot - P.yaw; // 畫面上的朝向（跟著轉的時候永遠朝上）
  g.save(); g.translate(r, r); g.rotate(a);
  const R = MM.R * .55 * (MM.D / (2 * MM.R)), gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, 'rgba(255,253,246,.55)'); gr.addColorStop(1, 'rgba(255,253,246,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - .55, -Math.PI / 2 + .55); g.closePath(); g.fill();
  const u = 1.25 * dpr; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, -8 * u); g.lineTo(5.6 * u, 6 * u); g.lineTo(0, 2.6 * u); g.lineTo(-5.6 * u, 6 * u); g.closePath();
  g.strokeStyle = '#fffdf6'; g.lineWidth = 3.4 * dpr; g.stroke(); g.fillStyle = '#2b2f3a'; g.fill();
  g.restore();
}
// 空島：筆記本那張（每公尺 6 px）縮到小地圖會縮掉四成以上，細的虛線、橋幾乎看不見——照 ISLE_MAP 再描一次島的外框與雲橋，線寬照裝置像素
// （看過的島：墨線；還沒看過的：鉛筆虛線；通了的橋：紙色橋面＋墨線；還沒通的：灰虛線）。崖壁步道、登頂石階是島上的小徑，紙上已經有，不描
function mmSkyInk(g, s, dpr) {
  if (typeof ISLE_MAP === 'undefined' || typeof ISLE_IDS === 'undefined') return;
  const st = isleStOpen(), seen = (S.sky && S.sky.seen) || 0, u = dpr / s;
  g.lineCap = g.lineJoin = 'round';
  ISLE_IDS.forEach((id, n) => {
    const i = ISLE_MAP.isles[id]; if (!i) return; const ok = seen & (1 << n);
    g.setLineDash(ok ? [] : [4 * u, 3.5 * u]); g.strokeStyle = ok ? 'rgba(61,72,99,.85)' : 'rgba(93,104,128,.75)'; g.lineWidth = (ok ? 1.7 : 1.4) * u;
    g.beginPath(); g.ellipse(i.c[0], i.c[1], i.a[0], i.a[1], 0, 0, Math.PI * 2); g.stroke();
  });
  g.setLineDash([]);
  for (const id in ISLE_MAP.bridges) {
    if (id === 'cliff' || id === 'stair') continue; const b = ISLE_MAP.bridges[id], p = mmSpline(b.pts), done = st >= b.open;
    const path = () => { g.beginPath(); p.forEach(([x, z], k) => k ? g.lineTo(x, z) : g.moveTo(x, z)); };
    if (done) { path(); g.strokeStyle = 'rgba(255,253,246,.95)'; g.lineWidth = 4.5 * u; g.stroke(); g.strokeStyle = 'rgba(61,72,99,.9)'; g.lineWidth = 1.7 * u; g.stroke(); }
    else { path(); g.setLineDash([2.5 * u, 4 * u]); g.strokeStyle = 'rgba(120,134,158,.95)'; g.lineWidth = 2 * u; g.stroke(); g.setLineDash([]); }
  }
}
// 橋的中心線（Catmull-Rom，同 IslePages.tsx 的 smooth：每段 8 點）；算一次留著
function mmSpline(pts) {
  if (!MM.spl) MM.spl = new WeakMap(); const had = MM.spl.get(pts); if (had) return had;
  if (pts.length < 3) { const o = pts.map(p => [p[0], p[1]]); MM.spl.set(pts, o); return o; }
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  const e = pts[pts.length - 1]; out.push([e[0], e[1]]); MM.spl.set(pts, out); return out;
}
// 空島：React 還沒登記畫法時，照 ISLE_MAP 畫幾個淡淡的橢圓（島）與線（橋）
function mmSkyFallback(g, s) {
  if (typeof ISLE_MAP === 'undefined') return; const st = isleStOpen();
  g.fillStyle = '#e8eef6'; g.fillRect(P.x - 200, P.z - 200, 400, 400);
  for (const k in ISLE_MAP.isles) { const i = ISLE_MAP.isles[k]; g.fillStyle = i.open <= Math.max(1, st) ? '#f6f1e4' : 'rgba(246,241,228,.5)'; g.strokeStyle = 'rgba(84,70,58,.6)'; g.lineWidth = 1.6 / s; g.beginPath(); g.ellipse(i.c[0], i.c[1], i.a[0], i.a[1], 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  for (const k in ISLE_MAP.bridges) { const b = ISLE_MAP.bridges[k]; g.strokeStyle = b.open <= st ? 'rgba(84,70,58,.8)' : 'rgba(148,163,184,.8)'; g.setLineDash(b.open <= st ? [] : [2 / s, 3 / s]); g.lineWidth = 2 / s; g.beginPath(); b.pts.forEach(([x, z], n) => n ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); g.setLineDash([]); }
}

/* ---------- 大地圖：攤開、收回（畫面在 components/stations/BigMap.tsx） ---------- */
// 大地圖有哪幾面：月光谷一定有；空島＝人在空島上或到過雲港（同 IslePages.tsx 的 skyAvail）；大城市＝人在城裡或搭過計程車
function bmFaces() {
  const f = ['valley']; if (ISLE.on || (ISLE_LIVE && S.sky && S.sky.st >= 1)) f.push('isle'); if (inCity() || (S.rideN || 0) > 0) f.push('city'); return f;
}
const bmHere = () => ISLE.on ? 'isle' : inCity() ? 'city' : 'valley';
function bmCan() { return !!(W.ready && P && !TITLE.on && !INTRO.on && $('#modal').hidden && !(typeof TK !== 'undefined' && TK.on)); }
// 攤開：從小地圖的位置長出來（小地圖收起來或讓位時，從左下角）
function bmOpen(face) {
  if (MM.big || !MM.bm || !bmCan()) return;
  if (GUI.kind === 'paper' || (GUI.kind === 'line' && M.active && !M.auto)) return; // 手上的紙、正在操作的產線：照舊不理
  MM.big = true; // 先標記：下面關介面時 lockMouse 不會把滑鼠鎖回去
  if (GUI.kind) closeGui();
  MM.face = typeof face === 'string' && bmFaces().includes(face) ? face : bmHere(); MM.bseq++; NMAP.seq++; MM.bT = performance.now();
  KEYS.clear(); IN.hold = IN.holdE = false; if (P) P.vx = P.vz = 0; // 停下腳步再攤開地圖（觸控：搖桿與轉視角也放開）
  if (IN.joy) { IN.joy = null; IN.jx = IN.jy = 0; const jb = $('#joyBase'); if (jb) jb.classList.remove('on'); } IN.look = null;
  unlockMouse(); $('#startHint').hidden = true;
  try { sfx.paper('unfold'); } catch (e) { }
  const bm = MM.bm; bm.classList.remove('on'); ui('bigmap'); // React 同步畫好（Panels.tsx 用 flushSync）
  bmFrom(); void bm.offsetWidth; bm.classList.add('on'); document.body.classList.add('bigmap');
  if (MM.on) { MM.on = false; MM.el.classList.add('off'); document.body.classList.remove('mmon'); }
}
// 攤開／收回的起點（終點）：小地圖的中心與大小，換成大地圖那張紙的位移與縮放（CSS 變數，game.css 外的 minimap.css 用）
function bmFrom() {
  const sh = MM.bm && MM.bm.querySelector('.bm-sheet'); if (!sh) return;
  // 紙的版面位置（offset 不含 transform：收起來的時候量也準）；小地圖讓位（淡出）時位置還在，收起來（不顯示）時從角落
  const a = MM.el && (!MM.hide || TOUCH) ? MM.el.querySelector('.mm-disc').getBoundingClientRect() : null, w = sh.offsetWidth, h = sh.offsetHeight; if (!w) return;
  const ok = a && a.width > 0, ax = ok ? a.left + a.width / 2 : (TOUCH ? 70 : 100), ay = ok ? a.top + a.height / 2 : (TOUCH ? 70 : innerHeight - 100), as = ok ? a.width : 110;
  const sc = Math.max(.05, as / (.72 * Math.sqrt((w * w + h * h) / 2))); // 收起來時紙被裁成 circle(36%)：縮到和小地圖一樣大
  sh.style.setProperty('--fx', `${Math.round(ax - (sh.offsetLeft + w / 2))}px`); sh.style.setProperty('--fy', `${Math.round(ay - (sh.offsetTop + h / 2))}px`); sh.style.setProperty('--fs', sc.toFixed(3));
}
function bmClose(quiet) {
  if (!MM.big) return; MM.big = false;
  const bm = MM.bm; bmFrom(); bm.classList.remove('on'); document.body.classList.remove('bigmap');
  if (!quiet) { try { sfx.paper('fold'); } catch (e) { } }
  lockMouse(); $('#startHint').hidden = locked() || TOUCH || !!GUI.kind || TITLE.on;
  ui('bigmap');
}
// 大地圖上的記號（位置是地圖寬高的百分比）：目標、其他玩家、計程車站、熱氣球站
function bmMarks(face) {
  const V = face === 'isle' ? MM_SKY : face === 'city' ? { x0: CITY.x + MM_CITY.x0, z0: CITY.z + MM_CITY.z0, w: MM_CITY.w, h: MM_CITY.h } : { x0: NMAP.x0 * K, z0: NMAP.z0 * K, w: NMAP.w * K, h: NMAP.h * K };
  const at = (x, z) => ({ x: (x - V.x0) / V.w * 100, y: (z - V.z0) / V.h * 100 }), ok = p => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100, out = [];
  const realm = (x, y) => x > 1500 ? 'city' : (y != null && y > 90) ? 'isle' : 'valley';
  if (face === 'valley') {
    const T = TAXI.vStand; if (nmSeenAt(T[0] / K, T[1] / K)) out.push({ id: 'taxi', k: 'taxi', n: '計程車站', ...at(T[0], T[1]) });
    const st = mmBalloon(); if (st && nmSeenAt(st[0] / K, st[1] / K)) out.push({ id: 'balloon', k: 'balloon', n: '熱氣球站', ...at(st[0], st[1]) });
  }
  if (NET.on) for (const [id, pl] of NET.players) if (id !== NET.me && pl && realm(pl.x, pl.y) === face) { const p = at(pl.x, pl.z); if (ok(p)) out.push({ id: 'pl' + id, k: 'pl', n: pl.name, c: pl.color, ...p }); }
  const o = W.obj; if (o && o.x != null && ({ city: 'city', sky: 'isle', valley: 'valley' })[mmObjRealm()] === face) { const p = at(o.x, o.z); if (ok(p)) out.push({ id: 'goal', k: 'goal', n: bmGoal().t, ...p }); }
  return out;
}
// 目前目標（便利貼）：同一個地方才寫距離；目標在別的地方（人在空島、目標在地面…）寫「在月光谷」
function bmGoal() {
  const o = W.obj; if (!o || !o.t) return null; const tx = String(o.t).replace(/<[^>]*>/g, ''), dd = String(o.d || '').replace(/<[^>]*>/g, '');
  const rl = o.x != null ? mmObjRealm() : '', here = ISLE.on ? 'sky' : inCity() ? 'city' : 'valley';
  const m = rl && rl === here && P ? Math.round(Math.hypot(o.x - P.x, o.z - P.z)) : null;
  return { t: tx, d: dd, m, w: rl && rl !== here ? ({ valley: '在月光谷', city: '在大城市', sky: '在空島' })[rl] : '' };
}
// 大城市那一面（給 MapSheet 排版）：店家是貼紙、「大街」「廣場」是地名、自己是鉛筆圈
function bmCityView() {
  const C = MM_CITY, at = (x, z) => ({ x: (x - C.x0) / C.w * 100, y: (z - C.z0) / C.h * 100 }), lb = { mach: 'b', mall: 'b', gear: 'b', arms: 'b', hosp: 'b', taxi: 'b', tunnel: 'r' };
  const stickers = mmCityPois().map(p => ({ id: p.id, kind: p.kind === 'cave' ? 'tunnel' : p.kind, name: p.name, lb: lb[p.id] || 'b', ...at(p.x, p.z) }));
  const found = [...EGGS.values()].filter(e => e.id.startsWith('city_')), got = found.filter(e => S.eggs.includes(e.id));
  const eggs = got.map(e => { const p = nmEggPos(e.id); return p && { id: e.id, name: e.name, zone: 'city', ...at(p[0] * K - CITY.x, p[1] * K - CITY.z) }; }).filter(p => p && p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
  const me = inCity() && P ? { ...at(P.x - CITY.x, P.z - CITY.z), rot: -P.yaw * 180 / Math.PI } : null;
  return { w: C.w, h: C.h, cw: C.w * C.s, ch: C.h * C.s, seq: NMAP.seq, pct: 0, me, city: false, cave: false, gate: null,
    labels: [{ id: 'street', t: '大街', c: [at(-58, 0), at(54, 0), at(-2, 0)] }, { id: 'plaza', t: '廣場', c: [at(0, 37), at(0, 17)] }, { id: 'park', t: '公園', c: [at(-56.5, 40), at(56.5, 40)] }],
    stickers, eggs, eggN: got.length, eggT: found.length, lmN: stickers.length, lmT: stickers.length, touch: TOUCH };
}
function bmCityDraw(cv) {
  if (!cv) return; const src = mmCityInk(); if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; cv._mmSig = ''; }
  if (cv._mmSig === 'city') return; cv._mmSig = 'city'; cv.getContext('2d').drawImage(src, 0, 0);
}

/* ---------- 鍵盤：M 攤開／收回；攤開時鍵盤只給地圖（縮放、移動、找自己），不會走出去也不會打開別的介面 ---------- */
addEventListener('keydown', e => {
  if (typeof W === 'undefined' || !W.ready || !MM.el) return;
  const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
  if (TITLE.on || !$('#modal').hidden) return;
  const k = e.code;
  if (MM.big) {
    e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey) return;
    if (k === 'KeyM' || k === 'Escape') { e.preventDefault(); if (!e.repeat) bmClose(); return; }
    const act = { Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out', Digit0: 'fit', Numpad0: 'fit', KeyF: 'fit', KeyC: 'me', Space: 'me', KeyG: 'goal' }[k];
    const pan = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[k];
    if (act || pan || k === 'Tab') e.preventDefault();
    if (act || pan) dispatchEvent(new CustomEvent('slime:bm', { detail: act ? { a: act } : { a: 'pan', dx: pan[0], dy: pan[1] } }));
    return;
  }
  if (k === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (GUI.kind === 'paper' || (GUI.kind === 'line' && M.active)) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) bmOpen();
  }
}, true);
// 筆記本（選單）裡的「攤開地圖」：收起筆記本、攤開大地圖
document.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('[data-act="bigmap"]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); bmOpen(b.dataset.face);
}, true);

// 給 React（BigMap.tsx）
window.SlimeMap = {
  get big() { return MM.big; }, get seq() { return MM.bseq; }, get face() { return MM.face; }, get north() { return MM.north; }, get hide() { return MM.hide; },
  get touch() { return typeof TOUCH !== 'undefined' && TOUCH; }, get here() { return bmHere(); },
  faces: bmFaces, marks: bmMarks, goal: bmGoal, city: bmCityView, cityDraw: bmCityDraw,
  open: f => bmOpen(f), close: () => bmClose(),
  setFace: f => { if (bmFaces().includes(f) && f !== MM.face) { MM.face = f; NMAP.seq++; try { sfx.paper('flip'); } catch (e) { } ui('bigmap'); } },
  setNorth: v => { MM.north = !!v; mmPref(true); MM.sig = ''; ui('bigmap'); },
  setHide: v => { MM.hide = !!v; mmPref(true); MM.plT = 0; ui('bigmap'); },
  stats: () => ({ ms: MM.ms, avg: MM.msN ? MM.msSum / MM.msN : 0, max: MM.msMax, n: MM.msN, step: MM.step, on: MM.on, mode: MM.mode }),
};
addEventListener('slime:ready', () => { try { mmInit(); } catch (e) { console.error('小地圖', e); } });

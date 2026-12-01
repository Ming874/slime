'use strict';
/* ============================================================
   第 5 堂空島：A6 風暴王（sky-boss.js）：風暴台上的灰雲、風暴鈴、聚雲演出、三階段、核心外露、泡泡、被雲接住、陪伴模式、放晴演出、再打一場、多人同步。
   設計出處：drafts/boss.md 5.6～5.16（外形、平常、風暴台與空域、狀態機、三階段時間軸、核心外露、閃電紋、傷害、泡泡、失敗與陪伴模式、放晴、多人）；
   計畫書 docs/lesson5-impl-plan.md 2.14（存檔 boss、core）、2.15（boss、bev、isleH hit／ouch）、2.18（風暴戰 ≤ 12／LOW ≤ 10 次，含弓、箭、泡泡）、A16、4.2 K-1～K-6。

   設計：
   - 風暴王＝一團鬧脾氣的雷雨雲，中間包著一顆「雷雲結」（果凍球，不是史萊姆、不進圖鑑）。身體 0 傷害，只有核心外露時、而且滿弓打中才算；
     血量＝看得見的「閃電紋」（單人每階段 4 條；多人 4＋2(n−1)；陪伴模式少 1 條），打中一次熄一條，數到 0 換階段。沒有 2D 血條、沒有傷害數字。
   - 三個階段（5.9）：雨雲（來回飄、兩波雨滴彈、吸氣 1 s、外露 4 s）→ 雷雲（換位、長出小雲、每 4 s 一波落雷，小雲全散才外露 5 s）
     → 旋風雲（來回、雨滴彈、落雷、起風預警 1 s、颳橫風 3 s 同時外露 4 s）。每打完一階段剝掉一層雲（外層的雲團飄走、整團變小）、存階段存檔點 S.sky.boss.ph。
   - 外露前一定先「吸氣」1.0 s（鼓起、轉正面朝台心、正面的雲往兩旁分開、往上滑的音）；外露時停住不動、不發新的攻擊；收合的 0.3 s 內到的箭還算。
   - 玩家被打到：不扣血條，手邊的三顆「晴天泡泡」（鏡頭的子物件，在世界裡、不在 HUD）破一顆＋一層只有邊緣亮的泡泡殼閃一下（畫面中央看不到，不做全畫面閃光）；
     1.5 s 無敵、15 s 沒被打到回 1 顆、換階段補滿。泡泡用完：move.api.catchNow('boss', 南入口內側) 被一朵雲托回去（全程在台內、鏡頭不切），
     單人時本階段熄掉的紋路一條一條亮回來（看得見的進度被吹回來＝張力），落地 4 s 後（或走回台心 9 m 內、拉弓）從本階段第一個循環重來。
     不扣錢、不扣東西、已過的階段保留。累計被接住 2 次自動開「陪伴模式」（風暴王打呵欠：外露窗長、攻擊疏、雨滴慢、落雷預警長、小雲少、風小）。
   - 放晴（5.15）：8 s 演出不搶鏡頭（不切畫面、不鎖視角）：雲變白、台心上方一道光、雲橋③從台的西口一段一段接起來（st＝5 時）、雷雲結變成發光的風暴核心飄到手上；
     一打贏就寫 S.sky.boss.done＝1、S.sky.core＝1（第一次）並存檔；手帳一頁 isle_storm（演完 3 s 被風吹到手上）、一顆泡泡都沒破＝彩蛋 sky_nohit；
     st＝5 時呼叫 quest.api.advance(6)（只有任務模組能寫 st）。之後變成台心上方的小晴（4 m 小白雲），搖鈴可以再打一場（只加 wins）。
     朋友打贏時自己還沒到步 5：核心先收著，自己的步 5 完成時演 4 s 的「接橋」再 advance(6)。不給錢、不給可賣的凝膠（5.15.2）。
   - 風暴鈴（世界模組畫的木架；互動、提示是這裡的）：步 5 前鈴舌被灰雲纏住，只有悶悶的「咚」；沒有弓時鈴不響（只輕輕「叩」），風暴王轉過來看你、吹一口軟風把你往南推 2 m，
     鈴架上多一塊氣球師傅阿雲的木牌「要一把弓／雲港的雲朵商店有賣」（textSprite，在世界裡）。有弓時鈴響三聲 → 召喚 3 s → 從存檔的階段開打。
   - 軟雲牆（5.7）：世界模組只畫了台緣一圈 1.2 m 高的雲（沒有登記成表面）；這裡在 moved() 擋：腳低於牆頂、往外超過牆內緣（13.15 m 與島緣 −0.35 m 取小）
     → 沿半徑推回來（只修掉往外的那一份＝沿牆滑）；南入口（165° ± 7.2°）不擋、st ≥ 6 後西口（252.5° ± 5.5°）不擋；颳風推的那一份連南入口也擋（雲簾）。
   - 多人（5.16，房主權威）：房主（或單人）跑「腦」（循環、攻擊產生、閃電紋），10 Hz 廣播 boss 狀態、攻擊用 bev 事件；每個人自己判斷有沒有被打到（回報 ouch）、
     自己的箭有沒有打到核心／小雲（isleH hit → 房主檢查：在台上、0.5 s 一則、核心 1 s 一則、滿弓、那一輪真的外露過、收合後 1.0 s 寬限）。
     客人偽造的 boss／bev 被核心擋掉（from: 'host'）。打贏時每個人自己判斷（在台上、被托著、或這一場打中過核心）、各自存（D6）。
   圖層與效能（2.18、A16：風暴戰 A6＋A5 ≤ 12／LOW ≤ 10 次）：全部第 4 層、不投影、不加光源。
     雲（身體雲團＋小雲＋雨滴彈＋鈴上的灰雲＋風絲＋接橋的雲，同一個 InstancedMesh，每格只寫用到的實例）1、雷雲結（低面數史萊姆身體＋slimeMat，和空島史萊姆共用 program，外露時才畫）1、
     發光條帶（閃電紋＋臉＋閃電，風暴王群組的子物件，每格改頂點）1、落雷預警（圈＋光柱，InstancedMesh 5）1、泡泡（鏡頭子物件，3 顆）1、泡泡殼（只在被打到的 0.35 s）1
     ＝戰鬥中 ≤ 6，加弓 2 ＝ 8；放晴演出多光柱 1、彩虹 1（那時攻擊、預警、核心都已收掉）。平常只有雲 1（＋70 m 內的臉 1）；70 m 外只畫內層 10（LOW 8）團。
     三角形：雲一般 IcosahedronGeometry(1, 2)＝180／LOW (1, 1)＝80 × 實例數（身體 22／14）。粒子只用現有的 W.goo（不新增粒子系統）。
     新著色器 key：isleStorm（雲的邊緣亮光）、isleBolt（預警圈與光柱）、isleBub（泡泡）、isleBubS（泡泡殼）；網格開機就掛進場景（藏著），introPrewarm 的 compile 一起編。
     熱路徑不 new：暫存的 Vector3／Matrix4／Color、臉的點、玩家清單都在 build 建好重複用；攻擊用固定大小的池。
   和核心的掛勾：isleModule('boss')：build、late、step、moved、exit、refresh、save（boss、core）、net（boss、bev、hit、ouch、sbell）、busy、api、dev、ui／cmd。
   不改 game.js：被雲托走用 sky-move 的 catchNow（多一個目的地參數）；牆、風、鈴的推力都在 moved() 裡用 tryMove／直接修正位置。
   ============================================================ */
(() => {
  /* ---------- 常數（drafts/boss.md；單位：公尺、秒、度） ---------- */
  const SM = ISLE_MAP.storm, D2R = Math.PI / 180;
  const PLAT = { cx: SM.c[0], cz: SM.c[1], y: SM.y, r: SM.r, onR: 14.5, onY: 3, netR: 16, netY: 6, eye: 1.62 }; // 風暴台：台心、台面 y、半徑；「在台上」＝水平 ≤ 14.5 m、腳在台面 ±3 m（5.7）；房主檢查放寬到 16 m、±6 m（5.16.3）；眼高
  const WALL = { h: SM.wall[0], pr: .35, inR: 13.15, south: [SM.south.az, 7.2], west: [SM.west.az, 5.5], grab: 1.6, bumpCd: 1 }; // 軟雲牆：高 1.2 m、玩家半徑、內緣（13.5 − 0.35）、南入口與西口（方位、半角：asin(1.65÷13.15)、asin(1.25÷13.15)，5.7）、牆外 1.6 m 內的人推回來、碰牆的聲音間隔（s）
  const ARC = { a0: SM.arc.az[0] - 360, a1: SM.arc.az[1] };                    // 風暴王的空域：方位 300°（＝−60°）→ 0° → 120°（map.md 2.10；r、h 照各階段）
  const IDLE = { az: 0, r: 27, h: 12, turn: 90 };                              // 待著的位置（θ 0°、r 27 m、h＋12 m，5.6.3）、轉頭最快（°/s，5.6.1）
  const SIZE0 = 9;                                                              // 群組比例 1＝第一階段直徑 9 m（雲團、臉、紋的區域座標以這個為準）
  const PHS = [ // 三階段（5.6.1、5.9.1、5.9.2）：直徑、雲的顏色、r、h、移動、外露窗、雲團轉速
    { d: 9.0, col: '#56657d', r: 27, h: 11, spd: 4.2, bob: .5, bobT: 4, ex: 4.0 },                       // 雨雲：2 m/s（4.2°/s）來回、上下 ±0.5 m／4 s
    { d: 7.5, col: '#4a4c78', r: [24, 28], h: [10, 12.5], jump: [20, 30], move: 2.5, ex: 5.0 },          // 雷雲：每循環換位一次（θ 跳 20°～30°、2.5 s smoothstep、最高速 ≤ 9.3 m/s）
    { d: 6.0, col: '#6c8aa6', r: 26, h: 10, spd: 11, ex: 4.0, spin: 60, spinRM: 20 },                    // 旋風雲：5 m/s（11°/s），雲團繞垂直軸 60°/s（減少動態 20°/s）
  ];
  const CALM = { d: 4.0, col: '#f8fafc', h: 8 };                                // 小晴：4 m 白雲、台心上方 h＋8 m（5.6.3）
  const STREAK = { base: 4, comp: 3, per: 2, cap: 6, w: .28, wLow: .36, seg: 8, max: 14, off: .4, rad: 4.35 }; // 閃電紋：單人 4、陪伴 3、多 1 人 +2（人數上限算 6）、條帶寬（m；觸控／LOW 寬一點）、每條 8 段、最多 14 條、熄掉 0.4 s、貼在半徑 4.35（區域座標）（5.6.1、5.11.1）
  const RAIN = { v: 8, vc: 6, r: .4, hit: .75, life: 6, fan: 12, warn: .8, lead: 8, leadR: 12.5, n: 3, cap: 9 }; // 雨滴彈：8 m/s（陪伴 6）、半徑 0.4、判定 0.75 m、最多飛 6 s、扇形 ±12°、預警 0.8 s、預判最多 8 m、夾在 r ≤ 12.5、每波 3 顆、池 9 顆（5.9.3）
  const BOLT = { r: 2.5, warn: 1.6, warnC: 2.2, net: .3, live: .25, gap: .4, wave: 4.0, sep: 5.5, near: [4.5, 8], fan: 40, fanT: 18, fan2: 60, cap: 5, h: 8 }; // 落雷：半徑 2.5、預警 1.6 s（陪伴 2.2、多人 +0.3）、落下判定 0.25 s、同波間隔 0.4 s、每 4 s 一波、圈心互相 ≥ 5.5、面前 4.5～8 m、扇形 ±40°（直拿 ±18°、放不下放寬到 ±60°）、最多 5 道、光柱 8 m
  const GUST = { v: 2.5, vc: 1.5, vRM: 1.2, warn: 1, dur: 3, eye: 2, lee: .15, leeD: 4, leeA: 35 }; // 橫風：2.5 m/s（陪伴 1.5、減少動態 1.2）、預警 1 s、颳 3 s、颱風眼 2 m、雲丘背風 ×0.15（下風 4 m、夾角 35° 內）（5.9.3）
  const MINI = { off: 5.5, hitR: 1.15, bob: .2, bobT: 3, grow: .5 };            // 小雲：在本體左、右、下 5.5 m，判定 1.15 m、上下 ±0.2 m／3 s、長出來 0.5 s（5.9.3）
  const CORE = { r: 1.0, hitR: 1.15, full: .99, warm: '#fff7d6' };              // 雷雲結：半徑 1.0 m（直徑 2 m）、判定 1.15 m、只認滿弓（5.10.3）、外露時變暖白
  const HURT = { n: 3, inv: 1.5, regen: 15, capY0: .1, capY1: 1.7 };          // 泡泡 3 顆、無敵 1.5 s、15 s 回 1 顆、玩家膠囊（腳＋0.1～＋1.7；半徑 0.35 算在判定 0.75 裡，5.11.3）
  const T = { summon: 3, trans: 4, win: 8, brew: 10, link: 4, inhale: 1, close: .3, pause: 30, resume: 3, ui: .5, restart: 4, restartR: 9, relight: .4, grace: 1, confirm: 1.5, send: .1, end: 6, rainbow: 60 }; // 各段時間（5.8～5.16；restartR 是公尺）
  const COMPK = { atk: 1.5, ex: 1.5 };                                          // 陪伴模式：攻擊段 ×1.5、外露窗 +1.5 s（5.14.2）
  const SAFE = (() => { const s = ISLE_MAP.isles.S.safe; return { x: s[0], z: s[1], y: s[2] }; })(); // 被接住送到哪：南入口內側（map.md 2.8）
  const BELL = { x: SM.bell[0], z: SM.bell[1], net: 3.6, push: 2, pushT: 1, think: 60, cd: 1.2 }; // 風暴鈴：房主檢查距離、沒弓時往南推 2 m／1 s、想法雲 60 s 不重複、搖鈴間隔（s）
  const VIS = { far: 170, face: 70, faceLow: 50, rum: 80 };                     // 多遠開始畫風暴王、臉與紋多遠內才畫（70 m 外雲團也只畫內層）、悶雷 80 m 內聽得到
  const B3 = ISLE_MAP.bridges.b3.pts;                                           // 雲橋③：風暴台西口 → 月光之巔山腳台（接橋演出的雲團沿這條線）
  const MODEC = ['none', 'wait', 'brew', 'idle', 'summon', 'fight', 'trans', 'pause', 'win', 'calm', 'link']; // 網路上的狀態編號（boss.s）
  const FIGHT = { summon: 1, fight: 1, trans: 1, pause: 1, win: 1 };           // 算「戰鬥中」的狀態
  const MAXI = 64;                                                              // 雲 InstancedMesh 容量（身體 22＋小雲 6＋雨滴 9＋鈴 3＋風絲 10＋接橋 6＋餘裕）

  /* ---------- 狀態 ---------- */
  const ST = {
    mode: 'none', t: 0, tt: 0, az: IDLE.az, r: IDLE.r, h: IDLE.h, hb: 0, yaw: Math.PI, s: 1, sT: 1, tw: null, dir: 1, revT: 1,
    ph: 0, hp: 0, hm: 4, cy: 0, ct: 0, ct0: -1, fresh: true, sub: '', subT: 0, moved: false, comp: false, compNext: false, n: 1,
    exOn: false, exT: 0, exLen: 0, closeT: 0, exK: 0, inK: 0, inhaling: false, squint: 0, yawn: 0, whiten: 0, waveT: 0, wid: 0,
    gustOn: false, gustT: 0, gustWarn: 0, lost: false, lostT: 0, relT: 0, pauseT: 0, resumeT: -1, uiT: 0, sumT: T.summon,
    tgI: 0, tgTry: -1, seq: 0, sendT: 0, endSend: 0, net: null, auth: true, flashT: 6, flash: 0, rumT: 14, onT: 0, bellT: -9, bellWob: 0, look: 0, push: null, wallT: 0,
    phMax: 0, linkDone: false, linkAdv: false, coneK: 0, rainbowT: 0, gemT: -1, bridgeT: -1, bridgeOn: false, calmMove: false, advDone: false, payPaper: false,
    log: null, fights: [], hintOn: false, thinkT: -99, camD: 999, lblT: 0, lastHit: '',
  };
  const PL = { on: false, b: HURT.n, inv: 0, regen: 0, carry: false, carryT: 0, noHit: true, core: 0, shell: 0, sent: '', pred: 0, predT: 0 }; // 自己：在打、泡泡、無敵、回泡泡計時、被托著、沒破過泡泡、這一場打中核心幾次、泡泡殼、上次回報、預測熄掉的紋
  const RAINS = [], BOLTS = [], MINIS = [];                // 攻擊池（build 時建）
  const ROST = new Map(), HITL = new Map();                // 房主：每位客人的泡泡／托著／介面開著、上次 hit 的時間
  let EXW = null;                                           // 房主：最近一次外露窗 { cy, t0, t1 }（performance.now 毫秒）
  const R = {};                                             // 網格與暫存（build 時建）
  const TG = { body: null, core: null, minis: [], rains: [], reg: false }; // 給弓的目標
  const PS = [], PSO = [];                                  // players() 的回傳（重複用，呼叫的人當下用完）
  for (let i = 0; i < 9; i++) PSO.push({ id: '', x: 0, y: 0, z: 0, yaw: 0, me: false });

  /* ---------- 小工具 ---------- */
  const azX = (az, r) => PLAT.cx + r * Math.sin(az * D2R), azZ = (az, r) => PLAT.cz - r * Math.cos(az * D2R);
  const azOf = (x, z) => { const a = Math.atan2(x - PLAT.cx, -(z - PLAT.cz)) / D2R; return a < 0 ? a + 360 : a; }; // 方位角（0＝北、90＝東，順時針）
  const angD = (a, b) => ((a - b) % 360 + 540) % 360 - 180;           // a − b（−180～180）
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const rr = (a, b) => a + Math.random() * (b - a);
  const B = () => S.sky.boss;
  const stOpen = () => isleStOpen();
  const fightOn = () => !!FIGHT[ST.mode];
  const auth = () => !NET.on || !!NET.host;
  const onPlat = (x, y, z) => Math.hypot(x - PLAT.cx, z - PLAT.cz) <= PLAT.onR && y >= PLAT.y - PLAT.onY && y <= PLAT.y + PLAT.onY;
  const onPlatNet = p => !!p && Math.hypot(p.x - PLAT.cx, p.z - PLAT.cz) <= PLAT.netR && Math.abs(p.y - PLAT.y) <= PLAT.netY;
  const meOn = () => !!P && ISLE.on && onPlat(P.x, P.y, P.z);
  const moveApi = () => ISLE.mod.move && ISLE.mod.move.api;
  const bowApi = () => ISLE.mod.bow && ISLE.mod.bow.api;
  const catching = () => { const m = moveApi(); return !!(m && m.catching && m.catching()); };
  const hasBow = () => !!(S.own && S.own.bow);
  const uiOpen = () => !!GUI.kind || (typeof TK !== 'undefined' && !!TK.on);
  const think = t => { try { if (typeof SELF !== 'undefined') bark(SELF, t); } catch (e) { } };
  const au = f => { if (!S || !S.sound) return; try { const ac = audio(); f(ac, ac.currentTime); } catch (e) { } };
  const bell = (m, v = .05, dt = 0) => au((ac, t) => INST.bell(master, t + dt, m, v));
  const snd = (k, ...a) => { try { if (sfx[k]) sfx[k](...a); } catch (e) { } };
  const rumble = (v = .05) => au((ac, t) => { noise(ac, t, 1.6, 85, .7, v, 'lowpass'); noise(ac, t + .15, 1.1, 160, .9, v * .5, 'lowpass'); }); // 悶雷（比一般音效低 6 dB，5.17）
  const stepNow = () => { const q = ISLE.mod.quest && ISLE.mod.quest.api; const v = q && q.step ? +q.step() : NaN; return isFinite(v) ? v : (S.sky ? +S.sky.st || 0 : 0); };
  function bowUp() { const bw = bowApi(); try { if (bw && bw.raise && hasBow() && meOn()) bw.raise(true); } catch (e) { } } // 開打、落地：弓自動拿出來（5.8.4）
  function anyAtk() { for (const d of RAINS) if (d.on) return true; for (const b of BOLTS) if (b.on) return true; return false; }
  function miniMask() { let s = 0; for (let i = 0; i < 3; i++) if (MINIS[i] && MINIS[i].on && MINIS[i].alive) s |= 1 << i; return s; }
  function roCarry() { for (const r of ROST.values()) if (r.carry) return true; return false; }

  /* ---------- 純函式（單元測試用 def.pure） ---------- */
  // 每階段幾條閃電紋：4＋2(n−1)（陪伴模式 3＋2(n−1)），人數上限算 6（5.11.1）
  const streaksFor = (n, comp) => (comp ? STREAK.comp : STREAK.base) + STREAK.per * (Math.min(STREAK.cap, Math.max(1, n | 0)) - 1);
  // 外露窗：4／5／4 s，陪伴模式 +1.5 s（5.10.4、5.14.2）
  const exLen = (ph, comp) => PHS[ph].ex + (comp ? COMPK.ex : 0);
  // 開口：南入口永遠開、西口 st ≥ 6；雲簾（颳風推的那一份）兩個都當牆
  function inGap(az, st6, curtain) {
    if (curtain) return false;
    if (Math.abs(angD(az, WALL.south[0])) <= WALL.south[1]) return true;
    return !!st6 && Math.abs(angD(az, WALL.west[0])) <= WALL.west[1];
  }
  // 牆：位置 (x, z)、腳高出台面 fy、這個方向的內緣 lim → 要修正就回 [x, z]，不用就回 null（5.7）
  function wallFix(x, z, fy, lim, st6, curtain) {
    const dx = x - PLAT.cx, dz = z - PLAT.cz, r = Math.hypot(dx, dz);
    if (r <= lim || r > lim + WALL.grab || fy > WALL.h - .02 || fy < -1.5) return null;
    if (inGap(azOf(x, z), st6, curtain)) return null;
    const k = lim / r; return [PLAT.cx + dx * k, PLAT.cz + dz * k];
  }
  // 房主檢查一則 isleH hit（5.16.3）：'' ＝通過，否則回原因。now 毫秒；pl＝房主手上那位的位置（ps 狀態，不信訊息自己帶的座標）；ex＝最近一次外露窗；last＝{ a: 上次任何 hit, c: 上次核心 }；mi＝還在的小雲位元
  function hitCheck(m, now, pl, ex, last, mi, on) {
    if (!on) return 'off';
    if (!m || !onPlatNet(pl)) return 'far';
    if (now - last.a < 500) return 'rate';
    if (m.part === 'core') {
      if (now - last.c < 1000) return 'rate';
      if (!(m.p >= CORE.full)) return 'weak';
      if (!ex || m.cy !== ex.cy || now < ex.t0 - 50 || now > ex.t1 + T.grace * 1000) return 'closed';
      return '';
    }
    if (m.part === 'mini') return (mi & (1 << (m.i | 0))) ? '' : 'gone';
    return 'body';
  }
  // 落雷圈心：第一道在目標腳下，其餘在目標面前的扇形（方位＝面向 ± fan、離 4.5～8 m、圈心互相 ≥ 5.5 m、都在 r ≤ 12.5 內）；rnd 可以換成固定亂數（測試）
  function boltSpots(tx, tz, yaw, n, portrait, rnd = Math.random) {
    const out = [], lim = RAIN.leadR, ok = (x, z) => Math.hypot(x - PLAT.cx, z - PLAT.cz) <= lim && out.every(p => Math.hypot(p[0] - x, p[1] - z) >= BOLT.sep);
    const dx0 = tx - PLAT.cx, dz0 = tz - PLAT.cz, r0 = Math.hypot(dx0, dz0);
    out.push(r0 > lim ? [PLAT.cx + dx0 * lim / r0, PLAT.cz + dz0 * lim / r0] : [tx, tz]);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // 鏡頭的水平前方（game.js 的 yaw：0＝看北）
    for (let k = 1; k < n; k++) {
      let put = false;
      for (const fan of [portrait ? BOLT.fanT : BOLT.fan, BOLT.fan2]) {
        for (let i = 0; i < 20 && !put; i++) {
          const a = (rnd() * 2 - 1) * fan * D2R, d = lerp(BOLT.near[0], BOLT.near[1], rnd()), c = Math.cos(a), s = Math.sin(a);
          const x = tx + (fx * c - fz * s) * d, z = tz + (fz * c + fx * s) * d;
          if (ok(x, z)) { out.push([x, z]); put = true; }
        }
        if (put) break;
      }
    }
    return out;
  }

  /* ---------- 存檔（2.14）：讀檔時就會呼叫，只用 ctx、這個檔的常數 ---------- */
  const FRESH = () => ({ boss: { seen: 0, done: 0, pf: 0, wins: 0, tries: 0, ph: 0, lose: 0, comp: 0 }, core: 0 });
  function san(o, c) {
    const b = c.obj(o.boss);
    return {
      boss: { // seen 聚雲演過、done 放晴過、pf 沒破泡泡放晴過、wins 放晴次數、tries 第一次放晴前搖鈴開打幾次、ph 階段存檔點、lose 上次放晴後被接住幾次、comp 陪伴模式設定（0 自動、1 一直開、2 不要）
        seen: c.int(b.seen, 0, 1, 0), done: b.done === true ? 1 : c.int(b.done, 0, 1, 0), pf: c.int(b.pf != null ? b.pf : b.perf, 0, 1, 0),
        wins: c.int(b.wins, 0, 9999, 0), tries: c.int(b.tries != null ? b.tries : b.n, 0, 9999, 0), ph: c.int(b.ph, 0, 2, 0),
        lose: c.int(b.lose, 0, 99, 0), comp: c.int(b.comp, 0, 2, 0),
      },
      core: c.int(o.core, 0, 2, 0), // 0 沒有、1 拿到；2＝任務模組寫的「放上托座」（quest.md 的寫法，保留不動）
    };
  }
  // 跨欄位（所有 san 之後才跑）：st ≥ 6 → 打贏過；打贏過 → 階段存檔點歸 0、聚雲算看過；
  // 核心：材料架已經有（rack[4]）或 st ≥ 7（穹頂用掉了）→ 手上沒有；打贏過但手上、架上都沒有 → 補 1
  function fix(sky) {
    const b = sky.boss || (sky.boss = FRESH().boss), st = +sky.st || 0, rk = Array.isArray(sky.rack) && +sky.rack[4] >= 1;
    if (st >= 6) b.done = 1;
    if (b.done) { b.ph = 0; b.seen = 1; }
    let c = +sky.core || 0;
    if (c === 1 && (rk || st >= 7)) c = 0;
    else if (c === 0 && b.done && !rk && st < 7) c = 1;
    sky.core = c;
  }

  /* ---------- 手帳的紙（載入時登記） ---------- */
  isleAddPaper('isle_storm', {
    v: 'note', name: '放晴的那一天', b: ['聽說天上的壞天氣被你哄好了。', '奶奶年輕時也去哄過，沒成功呢。'],
    get sig() { const b = (typeof S !== 'undefined' && S && S.sky && S.sky.boss) || {}; return `第 ${Math.max(1, b.tries || 1)} 次就放晴了` + (b.pf ? '　・一顆泡泡都沒破' : ''); }, // 不寫秒數（不給計時壓力）
  });

  /* ---------- 網格 ---------- */
  function puffLayout() { // 雲團（區域座標，第一階段直徑 9 m）：內層組成約 4 m 半徑的球（小晴只剩這些），外層只放在側面、後面、上下（離正面 70° 以外），剝掉時正面的臉不會懸空
    const rd = seeded(61), nIn = LOW ? 8 : 10, nOut = LOW ? 6 : 12, out = [];
    for (let i = 0; i < nIn; i++) { const y = 1 - (i + .5) / nIn * 2, q = Math.sqrt(1 - y * y), th = i * 2.39996, d = 2.0 + rd() * .3; out.push({ x: Math.cos(th) * q * d, y: y * d * .78, z: Math.sin(th) * q * d, s: 1.8 + rd() * .3, ry: rd() * 6 }); }
    for (let i = 0; i < nOut; i++) {
      let x, y, z, l; do { x = rd() * 2 - 1; y = (rd() * 2 - 1) * .8; z = rd() * 2 - 1; l = Math.hypot(x, y, z); } while (l > 1 || l < .3 || z / l > .34);
      const d = 3.0 + rd() * .4; out.push({ x: x / l * d, y: y / l * d * .75, z: z / l * d, s: 1.3 + rd() * .3, ry: rd() * 6 });
    }
    const n = nIn + nOut, k = LOW ? 2 : 4;
    return { list: out, nIn, cnt: [n, n - k, n - 2 * k, nIn] }; // 每階段（含小晴）用幾團：一般 22／18／14／10、LOW 14／12／10／8（5.6.1）
  }
  function warnGeo() { // 落雷預警：台面上的虛線圈（48 段）＋同半徑 8 m 高的開口光柱（12 段），頂點屬性 aP＝(部位, 角度比例或高度比例)、實例屬性 aW＝(填滿, 不透明度, 落下閃光)
    const pos = [], ap = [], ri = TOUCH ? 2.2 : 2.32, ro = TOUCH ? 2.62 : 2.56; // 觸控把虛線加粗 1.5 倍（大小、判定不變，5.17）
    const px = (a, r) => Math.sin(a) * r, pz = (a, r) => -Math.cos(a) * r;
    for (let k = 0; k < 48; k++) {
      const a0 = k / 48 * PI2, a1 = (k + 1) / 48 * PI2, u0 = k / 48, u1 = (k + 1) / 48;
      pos.push(px(a0, ri), 0, pz(a0, ri), px(a0, ro), 0, pz(a0, ro), px(a1, ro), 0, pz(a1, ro), px(a0, ri), 0, pz(a0, ri), px(a1, ro), 0, pz(a1, ro), px(a1, ri), 0, pz(a1, ri));
      ap.push(0, u0, 0, u0, 0, u1, 0, u0, 0, u1, 0, u1);
    }
    for (let k = 0; k < 12; k++) {
      const a0 = k / 12 * PI2, a1 = (k + 1) / 12 * PI2, r = BOLT.r, h = BOLT.h;
      pos.push(px(a0, r), 0, pz(a0, r), px(a1, r), 0, pz(a1, r), px(a1, r), h, pz(a1, r), px(a0, r), 0, pz(a0, r), px(a1, r), h, pz(a1, r), px(a0, r), h, pz(a0, r));
      ap.push(1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(ap, 2));
    g.setAttribute('aW', new THREE.InstancedBufferAttribute(new Float32Array(BOLT.cap * 3), 3).setUsage(THREE.DynamicDrawUsage)); return g;
  }
  function build() {
    R.v = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()); R.m = new THREE.Matrix4(); R.q = new THREE.Quaternion(); R.sc = new THREE.Vector3(); R.c = new THREE.Color(); R.c2 = new THREE.Color(); R.up = new THREE.Vector3(0, 1, 0);
    R.cols = { body: PHS.map(p => new THREE.Color(p.col)), calm: new THREE.Color(CALM.col), white: new THREE.Color('#ffffff'), rain: new THREE.Color('#bfdbfe'), mini: new THREE.Color('#e2e8f0'), bell: new THREE.Color('#8f99b0'), wisp: new THREE.Color('#dfe6f2'), bridge: new THREE.Color('#f4f7fd'),
      streak: new THREE.Color('#fde68a'), eye: new THREE.Color('#f8fafc'), eye2: new THREE.Color('#fef3c7'), pupil: new THREE.Color('#1e1b4b'), brow: new THREE.Color('#2f3550'), mouth: new THREE.Color('#1f2937'), bolt: new THREE.Color('#fef9c3') };
    R.pts = []; for (let i = 0; i < 16; i++) R.pts.push({ x: 0, y: 0, z: 0 }); // 臉、閃電的暫存點
    R.puff = puffLayout();
    // 雲（身體、小雲、雨滴彈、鈴上的灰雲、風絲、接橋的雲）：1 個 InstancedMesh；不透明、邊緣亮光（isleStorm），讓雨滴彈對著天空有白邊
    const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, emissive: '#3b4256', emissiveIntensity: .35 });
    cm.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float rim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.2); outgoingLight += mix(diffuseColor.rgb, vec3(.86, .9, .97), .65) * rim * 0.5; }\n#include <opaque_fragment>');
    };
    cm.customProgramCacheKey = () => 'isleStorm';
    R.cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, LOW ? 1 : 2), cm, MAXI); R.cloud.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    R.cloud.setColorAt(0, R.cols.white); R.cloud.instanceColor.setUsage(THREE.DynamicDrawUsage); R.cloud.count = 0; R.cloud.name = 'isleStorm';
    R.cloud.boundingSphere = new THREE.Sphere(new THREE.Vector3(PLAT.cx, PLAT.y + 8, PLAT.cz), 48);
    isleObj(R.cloud, { layer: 'sky', shadow: false }); R.cloud.visible = false;
    // 風暴王群組（位置、朝向、階段比例）：發光條帶是它的子物件（區域座標）
    R.g = new THREE.Group(); R.g.name = 'isleStormKing'; W.scene.add(R.g);
    const NV = 1800; R.gp = new Float32Array(NV * 3); R.gc = new Float32Array(NV * 3); R.gmax = NV;
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(R.gp, 3).setUsage(THREE.DynamicDrawUsage)); gg.setAttribute('color', new THREE.BufferAttribute(R.gc, 3).setUsage(THREE.DynamicDrawUsage));
    gg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -8, 0), 40); gg.setDrawRange(0, 0);
    R.glow = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, fog: false }));
    R.glow.name = 'isleStormGlow'; R.g.add(R.glow); isleObj(R.glow, { layer: 'sky', shadow: false }); R.glow.visible = false;
    // 雷雲結：低面數史萊姆身體＋slimeMat（A16；和空島史萊姆共用 program）。史萊姆的臉在 +z 那面：每格讓 +z 朝雲的裡面，臉永遠藏在雲裡
    const C = k => new THREE.Color(k);
    R.U = { uT: { value: 0 }, uSq: { value: new THREE.Vector4(1, 0, 0, 0) }, uDent: { value: new THREE.Vector4(0, .7, 1, 0) }, uRip: { value: new THREE.Vector4(9, 0, .012, 1.3) },
      uNight: typeof NIGHT_U !== 'undefined' ? NIGHT_U : { value: 0 }, uC1: { value: C('#3b3f8f') }, uC2: { value: C('#6366f1') }, uC3: { value: C('#1e1b4b') }, uLine: { value: C('#1e1b4b').multiplyScalar(.3) }, uIris: { value: C('#312e81') },
      uRimC: { value: C('#a5b4fc') }, uSSS: { value: C('#3b3f8f').multiplyScalar(.7) }, uCoreC: { value: C('#fde68a') }, uCam: { value: new THREE.Vector3(0, 2, 5) },
      uFace: { value: new THREE.Vector4(1, 0, 0, 1) }, uFace2: { value: new THREE.Vector4(0, 0, 0, .5) }, uCore: { value: new THREE.Vector4(.9, 1, 0, 0) }, uMisc: { value: new THREE.Vector4(0, .9, .4, 0) },
      uBub: { value: [0, 1, 2, 3].map(i => new THREE.Vector4(-.3 + i * .2, i * .25, -.1, .06)) } };
    R.c1 = R.U.uC1.value.clone();
    R.corePiv = new THREE.Group(); R.corePiv.name = 'isleStormCore';
    R.core = new THREE.Mesh(slimeGeo(true), slimeMat(R.U)); R.core.scale.set(.95, 1.35, .95); R.core.position.y = -.6 * 1.35; // 史萊姆身體是圓頂：拉高一點，看起來是一顆球 R.core.castShadow = R.core.receiveShadow = false; R.corePiv.add(R.core);
    W.scene.add(R.corePiv); isleObj(R.corePiv, { layer: 'sky', shadow: false }); R.corePiv.visible = false;
    // 落雷預警：圈＋光柱（isleBolt）。圈用深靛虛線、順時針一格一格填成亮黃（用形狀倒數，色盲也看得出來，5.17）
    const wm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: 'attribute vec3 aW; attribute vec2 aP; varying vec3 vW; varying vec2 vP;\nvoid main() { vW = aW; vP = aP; vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }',
      fragmentShader: 'varying vec3 vW; varying vec2 vP;\nvoid main() { vec3 hi = vec3(.992, .902, .541), lo = vec3(.118, .106, .294);\nif (vP.x < .5) { if (fract(vP.y * 24.0) > .62) discard; vec3 c = vP.y <= vW.x ? hi : lo; gl_FragColor = vec4(mix(c, vec3(1.0), vW.z), .9 * vW.y); }\nelse { float a = (mix(.08, .3, vW.x) + vW.z * .6) * (1.0 - vP.y) * vW.y; gl_FragColor = vec4(mix(hi, vec3(1.0), vW.z), a); } }',
    });
    wm.customProgramCacheKey = () => 'isleBolt';
    R.warn = new THREE.InstancedMesh(warnGeo(), wm, BOLT.cap); R.warn.instanceMatrix.setUsage(THREE.DynamicDrawUsage); R.warn.count = 0; R.warn.name = 'isleStormWarn'; R.warn.renderOrder = 5;
    R.warn.boundingSphere = new THREE.Sphere(new THREE.Vector3(PLAT.cx, PLAT.y + 4, PLAT.cz), 20); isleObj(R.warn, { layer: 'sky', shadow: false }); R.warn.visible = false;
    // 晴天泡泡（鏡頭子物件；isleBub）與泡泡殼（isleBubS：只有邊緣亮，畫面中央幾乎看不到）
    const bm = new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7dd3fc', emissiveIntensity: .35, roughness: .15, metalness: 0 });
    bm.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float rim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0); outgoingLight += vec3(.85, .95, 1.0) * rim; }\n#include <opaque_fragment>'); };
    bm.customProgramCacheKey = () => 'isleBub';
    R.bub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), bm, HURT.n); R.bub.instanceMatrix.setUsage(THREE.DynamicDrawUsage); R.bub.frustumCulled = false; R.bub.name = 'isleBubbles';
    R.bub.layers.mask = 17; R.bub.visible = false; R.bub.renderOrder = 8000; R.bub.count = 0; W.cam.add(R.bub);
    const shm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, uniforms: { uO: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV;\nvoid main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uO; varying vec3 vN; varying vec3 vV;\nvoid main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(.86, .95, 1.0, uO * pow(f, 1.4)); }' });
    shm.customProgramCacheKey = () => 'isleBubS';
    R.shell = new THREE.Mesh(new THREE.IcosahedronGeometry(.5, 2), shm); R.shell.frustumCulled = false; R.shell.layers.mask = 17; R.shell.visible = false; R.shell.renderOrder = 8001; R.shell.name = 'isleBubShell'; W.cam.add(R.shell);
    // 放晴：台心上方一道光（加法混色的圓錐，不加光源）、雲海上的彩虹環（七色、加法混色、60 s）
    R.cone = new THREE.Mesh(new THREE.CylinderGeometry(.6, 6.5, 34, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    R.cone.position.set(PLAT.cx, PLAT.y + 17, PLAT.cz); R.cone.name = 'isleStormCone'; isleObj(R.cone, { layer: 'sky', shadow: false }); R.cone.visible = false;
    const rg = new THREE.RingGeometry(260.6, 279.7, 128, 7), rc = [], RC = ['#9b5de5', '#4f6bed', '#38bdf8', '#4ade80', '#facc15', '#fb923c', '#f87171'].map(k => new THREE.Color(k)), pa = rg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const rad = Math.hypot(pa.getX(i), pa.getY(i)), k = cl(Math.floor((rad - 260.6) / (279.7 - 260.6) * 7), 0, 6); rc.push(RC[k].r, RC[k].g, RC[k].b); }
    rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
    R.rbow = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    R.rbow.frustumCulled = false; R.rbow.name = 'isleStormRainbow'; isleObj(R.rbow, { layer: 'sky', shadow: false }); R.rbow.visible = false;
    // 攻擊池
    for (let i = 0; i < RAIN.cap; i++) RAINS.push({ on: false, st: 0, t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), k: 0, w: 0, aim: 'now', tg: '' });
    for (let i = 0; i < BOLT.cap; i++) BOLTS.push({ on: false, x: 0, z: 0, gy: PLAT.y, t: 0, warn: BOLT.warn, hit: false, struck: false, seed: 0 });
    for (let i = 0; i < 3; i++) MINIS.push({ on: false, alive: false, t: 0, p: new THREE.Vector3(), pred: 0 });
    // 給弓的目標（c 每格更新；r＝0 時打不到）。hit 回 true＝箭停在那裡
    // （sky-bow.js：hit 回 true＝箭插在那裡、'gone'＝化成一團暖光消失、'drop'＝「叮」彈開往下掉、其他＝穿過去；assist＝輔助瞄準吸過去）
    TG.body = { c: new THREE.Vector3(), r: 0, isle: 'S', kind: 'stormBody', assist: false, on: () => TG.body.r > 0, hit: a => tgBody(a) };
    TG.core = { c: new THREE.Vector3(), r: 0, isle: 'S', kind: 'stormCore', assist: () => TG.core.r > 0, on: () => TG.core.r > 0, hit: a => tgCore(a) };
    for (let i = 0; i < 3; i++) TG.minis.push({ c: MINIS[i].p, r: 0, isle: 'S', kind: 'stormMini', assist: () => TG.minis[i].r > 0, on: () => TG.minis[i].r > 0, hit: a => tgMini(i, a) });
    for (let i = 0; i < RAIN.cap; i++) TG.rains.push({ c: RAINS[i].p, r: 0, isle: 'S', kind: 'stormRain', assist: false, on: () => TG.rains[i].r > 0, hit: () => tgRain(i) });
    // 風暴鈴的互動（木架是世界模組畫的：這裡只放看不見的互動盒）
    R.bellHit = hitBox(1.4, 2.8, 1.4, BELL.x + .15, PLAT.y + 1.4, BELL.z, W.scene);
    R.bellIt = isleInter(R.bellHit, 'isleStormBell', '風暴鈴', { act: () => bellAct(), label: '搖風暴鈴' }, 'S');
    if (typeof regEgg === 'function') regEgg('sky_nohit', '一顆泡泡都沒破', '聽說有人跟天上那團雷雨雲玩到最後，一顆泡泡都沒破。', '泡泡都沒破');
  }
  // 沒弓時鈴架上的木牌（氣球師傅阿雲留的；textSprite：字不擠扁、不被裁切）
  function hintSign() {
    if (R.hint) return R.hint;
    R.hint = isleSign('要一把弓', BELL.x + .1, BELL.z, PLAT.y + 3.5, 180, { sub: '雲港的雲朵商店有賣・阿雲', isle: 'S', color: '#0c4a6e', scale: .72 }); // 掛在鈴架的屋頂（頂 ≈ 台面＋3.1 m）上方：不被柱子擋、不和準心的提示字疊在一起
    R.hint.visible = false; return R.hint;
  }

  /* ---------- 風暴鈴 ---------- */
  function bellAct() {
    if (!S.sky || ST.tt - ST.bellT < BELL.cd) return; ST.bellT = ST.tt;
    VM.swing = .35;
    if (fightOn() || ST.mode === 'brew' || ST.mode === 'link') { au((ac, t) => tone(330, t, .2, .03, 'triangle')); return; } // 正在打、正在演：鈴舌晃一下
    if (ST.mode === 'none' || ST.mode === 'wait') { // 步 5 前：鈴舌被灰雲纏住，只有悶悶的「咚」（不跳字，5.6.3）
      au((ac, t) => { tone(98, t, .35, .07, 'triangle'); noise(ac, t, .18, 260, .8, .05, 'lowpass'); }); ST.bellWob = 1; return;
    }
    if (!hasBow()) { // 沒有弓：鈴不響（只「叩」一聲），風暴王轉過來看你、吹一口軟風把你往南推 2 m，鈴架上出現阿雲的木牌（K-1）
      au((ac, t) => { tone(523, t, .08, .025, 'triangle'); noise(ac, t, .05, 1800, 1.2, .02, 'bandpass'); });
      const dx = P.x - PLAT.cx, dz = P.z - PLAT.cz, l = Math.hypot(dx, dz) || 1, sx = Math.sin(WALL.south[0] * D2R), sz = -Math.cos(WALL.south[0] * D2R), k = BELL.push / BELL.pushT;
      ST.push = { t: 0, vx: (sx * .7 + dx / l * .3) * k, vz: (sz * .7 + dz / l * .3) * k };
      ST.look = 2.5; snd('gust'); ST.hintOn = true; hintSign();
      if (ST.tt - ST.thinkT > BELL.think) { ST.thinkT = ST.tt; think('空手搆不到那麼高的雲……要一把弓。'); }
      return;
    }
    [77, 74, 70].forEach((m, i) => bell(m, .06, i * .2)); // 鈴響三聲往下的音
    if (!auth()) { isleSend('sbell', { ok: true, bow: true }, { host: true }); return; }
    summon();
  }

  /* ---------- 狀態機（權威端：單人或房主；沒在打的狀態每個人自己跑） ---------- */
  function restMode() { // 沒在打的時候該是哪一種：小晴（打贏過）、待著（步 5 後、看過聚雲）、等著被看見（步 5 後還沒演聚雲）、沒有
    const b = S.sky && S.sky.boss; if (!b) return 'none';
    if (b.done) return 'calm';
    if (stOpen() >= 5) return b.seen ? 'idle' : 'wait';
    return 'none';
  }
  function setMode(m) { ST.mode = m; ST.t = 0; }
  function stopAtk() { clearAtk(true); ST.exOn = false; ST.closeT = 0; ST.gustOn = false; ST.gustWarn = 0; ST.inK = 0; ST.inhaling = false; }
  function rest(why) { // 回到平常（待著／小晴）：搭熱氣球、走開太久、房主結束、斷線；階段存檔點保留（5.14.4）
    stopAtk(); ST.lost = false; PL.on = false; PL.carry = false; ST.yawn = 0;
    const m = restMode(); if (m === 'calm') tween(0, 0, CALM.h, 3); else tween(IDLE.az, IDLE.r, IDLE.h, 3);
    setMode(m); ST.sT = m === 'calm' ? CALM.d / SIZE0 : 1;
    if (ST.log) logEnd(why);
    if (NET.on && NET.host) { isleSend('bev', { e: 'end' }); ST.endSend = 2; }
  }
  function tween(az, r, h, T0) { ST.tw = { a0: ST.az, r0: ST.r, h0: ST.h, a1: az, r1: r, h1: h, t: 0, T: Math.max(.01, T0) }; }
  function tweenStep(dt) {
    const w = ST.tw; if (!w) return false; w.t += dt; const k = sm(0, 1, w.t / w.T);
    ST.az = lerp(w.a0, w.a1, k); ST.r = lerp(w.r0, w.r1, k); ST.h = lerp(w.h0, w.h1, k);
    if (w.t >= w.T) ST.tw = null; return true;
  }
  function compWant() { const b = B(); return b.comp === 1 || (b.comp === 0 && b.lose >= 2); } // 陪伴模式：設定「一直開」或「自動」而且上次放晴後被接住 ≥ 2 次（5.14.2）
  function summon(quick) { // 召喚 3 s：飄到 θ 0°、r 27、h＋11；小晴從台心上方飄回去、一邊長回三層（5.8.4、5.15.3）
    if (!S.sky || fightOn()) return;
    const b = B(), calm = ST.mode === 'calm';
    if (!b.done) b.tries = Math.min(9999, b.tries + 1);
    ST.comp = compWant(); ST.compNext = false;
    const ph = b.done ? 0 : b.ph; ST.ph = ph; ST.phMax = ph;
    if (calm) { ST.az = 0; ST.r = 0; ST.h = CALM.h; }
    setMode('summon'); ST.sumT = quick ? 0 : T.summon; tween(0, 27, 11, ST.sumT || .01); ST.sT = PHS[ph].d / SIZE0;
    PL.b = HURT.n; PL.inv = 0; PL.regen = 0; PL.noHit = true; PL.core = 0; PL.carry = false; PL.on = true; PL.sent = '';
    ST.log = { t0: ST.tt, ph: [0, 0, 0], phT: ST.tt, hits: 0, catches: 0, core: 0, bounce: 0, comp: ST.comp, n: 1, start: ph };
    au((ac, t) => sweep(220, 440, t, .9, .04, 'triangle')); bowUp();
    if (NET.on && NET.host) isleSend('bev', { e: 'start', i: ph });
  }
  function players() { // 在台上、還在打的人（自己＋房主看得到的客人）：{ id, x, y, z, yaw, me }；回傳共用陣列，呼叫的人當下用完
    PS.length = 0; let k = 0;
    if (P && ISLE.on && onPlat(P.x, P.y, P.z) && !PL.carry && !catching() && !(NET.on && GUI.kind)) { const o = PSO[k++]; o.id = NET.me || 'me'; o.x = P.x; o.y = P.y; o.z = P.z; o.yaw = P.yaw; o.me = true; PS.push(o); }
    if (NET.on && NET.host) for (const [id, pl] of NET.players) {
      if (k >= PSO.length) break; if (id === NET.me || !onPlatNet(pl)) continue; const r = ROST.get(id); if (r && (r.carry || r.ui)) continue;
      const o = PSO[k++]; o.id = id; o.x = +pl.x; o.y = +pl.y; o.z = +pl.z; o.yaw = +pl.yaw || 0; o.me = false; PS.push(o);
    }
    return PS;
  }
  function onCount() { let n = meOn() ? 1 : 0; if (NET.on && NET.host) for (const [id, pl] of NET.players) if (id !== NET.me && onPlatNet(pl)) n++; return n; }
  function fightBegin(ph) {
    ST.ph = ph; ST.n = Math.max(1, onCount()); ST.hm = ST.hp = streaksFor(ST.n, ST.comp); ST.cy = 0; nextCycle(true); setMode('fight');
    PL.on = true; ST.phMax = Math.max(ST.phMax, ph); ST.sT = PHS[ph].d / SIZE0; ST.whiten = 0; ST.tw = null;
    if (ST.log) { ST.log.n = ST.n; ST.log.phT = ST.tt; }
    if (NET.on && NET.host) isleSend('bev', { e: 'phase', i: ph });
  }
  function nextCycle(first) {
    if (!first) ST.cy++;
    ST.ct = 0; ST.ct0 = -1; ST.fresh = true; ST.sub = ST.ph === 1 ? 'move' : 'atk'; ST.subT = 0; ST.moved = false; ST.waveT = 0;
    if (ST.compNext) { ST.compNext = false; ST.comp = true; ST.hm = streaksFor(ST.n, true); ST.hp = Math.min(ST.hp, ST.hm); ST.yawn = 2.2; think('它好像也累了。'); } // 打一個大呵欠（不出現「簡單模式」之類的字）
  }
  const crossed = x => ST.ct0 < x && ST.ct >= x;
  function brain(dt) {
    ST.t += dt;
    switch (ST.mode) {
      case 'wait': waitStep(dt); break;
      case 'brew': brewStep(dt); break;
      case 'idle': case 'none': idleStep(dt); break;
      case 'calm': calmStep(dt); break;
      case 'link': linkStep(); break;
      case 'summon': tweenStep(dt); faceTarget(dt, false); if (ST.t >= ST.sumT) fightBegin(ST.ph); break;
      case 'trans': transStep(dt); break;
      case 'win': winStep(dt); break;
      case 'pause': pauseStep(dt); break;
      case 'fight': fightStep(dt); break;
    }
  }
  function idleStep(dt) {
    tweenStep(dt);
    if (ST.mode === 'idle') {
      if ((ST.flashT -= dt) <= 0) { ST.flashT = rr(5, 9); ST.flash = .35; } // 每 5～9 s 閃電紋閃一下（5.6.3）
      if ((ST.rumT -= dt) <= 0) { ST.rumT = rr(12, 20); if (P && Math.hypot(P.x - azX(ST.az, ST.r), P.z - azZ(ST.az, ST.r)) < VIS.rum) rumble(.035); } // 每 12～20 s 一聲悶悶的轟隆
    }
    if (restMode() !== ST.mode) rest('state');
  }
  function calmStep(dt) {
    tweenStep(dt);
    if (restMode() !== 'calm') return rest('state');
    if (!ST.linkDone && stepNow() === 5 && B().done && ISLE.on && ST.camD < 120) { ST.linkDone = true; setMode('link'); ST.bridgeT = 0; } // 朋友打贏過、自己的步 5 剛完成、人在附近：演 4 s 的接橋再 advance(6)（5.8.1；人不在附近時任務模組自己推）
  }
  function linkStep() {
    if (ST.t >= T.link * .85 && !ST.linkAdv) { ST.linkAdv = true; advance6(); }
    if (ST.t >= T.link) { ST.linkAdv = false; setMode('calm'); }
  }
  function advance6() { // 只有任務模組能寫 st：沒有它就不推（開發者可以用 isleDev('st', 6)）；世界模組照 st 重建雲橋③、開西口
    const q = ISLE.mod.quest && ISLE.mod.quest.api;
    try { if (q && q.advance && stepNow() === 5) q.advance(6, 'boss'); } catch (e) { isleErr(e, 'boss.advance'); }
    const w = ISLE.mod.world && ISLE.mod.world.api; try { if (w && w.stepRebuild) w.stepRebuild(); } catch (e) { isleErr(e, 'boss.stepRebuild'); }
  }
  // 聚雲：看見才演（風暴台在畫面中央 80% 以內而且 120 m 內，或人站上風暴台 1 s），沒有逾時（5.8.2）
  function waitStep(dt) {
    if (restMode() !== 'wait') return rest('state');
    if (!P || !ISLE.on) return;
    ST.onT = meOn() ? ST.onT + dt : 0;
    let see = ST.onT >= 1;
    if (!see) { const v = R.v[0].set(PLAT.cx, PLAT.y + 4, PLAT.cz); if (v.distanceTo(W.cam.position) < 120) { v.project(W.cam); see = v.z < 1 && Math.abs(v.x) < .8 && Math.abs(v.y) < .8; } }
    if (see) { setMode('brew'); ST.az = 0; ST.r = 60; ST.h = 22; ST.s = .25; tween(IDLE.az, IDLE.r, IDLE.h, 8); ST.sT = 1; rumble(.05); }
  }
  function brewStep(dt) { // 10 s：北方的灰雲一團一團被吸過來 → 5～8 s 閃電紋亮三下、悶雷 → 8～10 s 臉睜開、皺眉（減少動態：不閃）
    tweenStep(dt);
    if (!RM() && ST.t > 5 && ST.t < 8 && Math.floor(ST.t) !== Math.floor(ST.t - dt)) { ST.flash = .3; rumble(.045); }
    if (ST.t >= T.brew) { B().seen = 1; try { save(); } catch (e) { } setMode('idle'); }
  }
  function present() { return PL.carry || catching() || meOn() || (NET.on && NET.host && (onCount() > 0 || roCarry())); } // 台上有沒有人（被托著的人算在台上）
  function fightStep(dt) {
    if (!present()) { setMode('pause'); ST.pauseT = 0; ST.resumeT = -1; stopAtk(); return; } // 台上沒有人 → 暫停；30 s 內回來 3 s 後接著打（5.14.3）
    if (NET.on && NET.host && !ST.lost && players().length === 0 && (PL.carry || roCarry())) teamLost(); // 多人：還在打的人變 0、而且有人被托走 → 整隊輸（5.16.5）
    if (ST.lost) return lostStep(dt);
    if (!NET.on && uiOpen()) { ST.uiT = T.ui; return; } // 單人開著介面：循環計時暫停，攻擊停在空中；關上 0.5 s 後接著走（5.8.5）。多人房主不停
    if (ST.uiT > 0) { ST.uiT -= dt; return; }
    ST.ct0 = ST.fresh ? -1 : ST.ct; ST.fresh = false; ST.ct += dt; ST.subT += dt;
    if (ST.exOn) ST.exT += dt;
    if (ST.closeT > 0) ST.closeT = Math.max(0, ST.closeT - dt);
    if (ST.ph === 0) phase0(dt); else if (ST.ph === 1) phase1(dt); else phase2(dt);
    if (ST.mode === 'fight') faceTarget(dt, ST.exOn || ST.inhaling);
  }
  function moveArc(dt, spd, bobA, bobT) { // 在空域裡來回：端點 1 s 緩停、反向後 1 s 緩起
    const dEnd = ST.dir > 0 ? ARC.a1 - ST.az : ST.az - ARC.a0, k = Math.min(1, Math.max(.15, dEnd / spd), .15 + ST.revT);
    ST.revT += dt; ST.az += ST.dir * spd * k * dt;
    if (ST.az >= ARC.a1) { ST.az = ARC.a1; ST.dir = -1; ST.revT = 0; } else if (ST.az <= ARC.a0) { ST.az = ARC.a0; ST.dir = 1; ST.revT = 0; }
    ST.hb = bobA ? bobA * Math.sin(ST.tt * PI2 / bobT) : 0;
  }
  function phase0(dt) { // 雨雲：11 s 一循環（陪伴 ×1.5）：兩波雨滴彈 → 吸氣 1 s → 外露 4 s → 收合 0.3 s（5.9.2）
    const P0 = PHS[0], k = ST.comp ? COMPK.atk : 1, tB = 2.0 * k, tIn = 4.6 * k, tEx = tIn + T.inhale, tCl = tEx + exLen(0, ST.comp), tEnd = tCl + T.close + 1.1 * k;
    if (crossed(0)) rainWarn('now'); if (crossed(tB)) rainWarn('lead');
    if (crossed(tIn)) inhale(); if (crossed(tEx)) exposeOn(tCl - tEx); if (crossed(tCl)) exposeClose();
    if (ST.ct < tIn || ST.ct >= tCl + T.close) { ST.r += (P0.r - ST.r) * Math.min(1, dt); ST.h += (P0.h - ST.h) * Math.min(1, dt); moveArc(dt, P0.spd, P0.bob, P0.bobT); }
    else ST.hb *= Math.max(0, 1 - dt * 4); // 吸氣、外露、收合時停住（上下起伏也停）
    if (ST.ct >= tEnd) nextCycle();
  }
  function phase1(dt) { // 雷雲：換位 2.5 s → 小雲 → 每 4 s 一波落雷 → 小雲全散 ＋0.5 s → 吸氣 1 s → 外露 5 s → 收合 0.3 s（5.9.2）
    const P1 = PHS[1], k = ST.comp ? COMPK.atk : 1;
    if (ST.sub === 'move') {
      if (!ST.moved) { ST.moved = true; let a = ST.az + ST.dir * rr(P1.jump[0], P1.jump[1]); if (a > ARC.a1 || a < ARC.a0) { ST.dir = -ST.dir; a = ST.az + ST.dir * rr(P1.jump[0], P1.jump[1]); } tween(cl(a, ARC.a0, ARC.a1), rr(P1.r[0], P1.r[1]), rr(P1.h[0], P1.h[1]), P1.move); }
      tweenStep(dt); ST.hb = 0;
      if (ST.subT >= P1.move) { ST.tw = null; ST.sub = 'mini'; ST.subT = 0; miniSpawn(); ST.waveT = MINI.grow; }
    } else if (ST.sub === 'mini') {
      if ((ST.waveT -= dt) <= 0) { ST.waveT = BOLT.wave * k; boltWave(); }
      if (!miniMask()) { ST.sub = 'post'; ST.subT = 0; }
    } else if (ST.sub === 'post') { if (ST.subT >= .5) { ST.sub = 'inhale'; ST.subT = 0; inhale(); } } // 已經在預警的雷照樣落下
    else if (ST.sub === 'inhale') { if (ST.subT >= T.inhale) { ST.sub = 'ex'; ST.subT = 0; exposeOn(exLen(1, ST.comp)); } }
    else if (ST.sub === 'ex') { if (ST.subT >= ST.exLen) { ST.sub = 'close'; ST.subT = 0; exposeClose(); } }
    else if (ST.sub === 'close') { if (ST.subT >= T.close) nextCycle(); }
  }
  function phase2(dt) { // 旋風雲：11.3 s：雨滴彈 → 落雷 → 起風預警 1 s（＝吸氣）→ 颳風 3 s＋外露 4 s → 收合（5.9.2）
    const P2 = PHS[2], k = ST.comp ? COMPK.atk : 1, tR = .5 * k, tB = 2.5 * k, tW = 6.0 * k, tEx = tW + GUST.warn, tCl = tEx + exLen(2, ST.comp), tEnd = tCl + T.close;
    if (crossed(tR)) rainWarn('now');
    if (crossed(tB)) boltWave();
    if (crossed(tW)) { inhale(); ST.gustWarn = GUST.warn; if (NET.on && NET.host) isleSend('bev', { e: 'gust', i: 0, dt: GUST.warn * 1000 }); }
    if (crossed(tEx)) { exposeOn(tCl - tEx); gustOn(); }
    if (crossed(tCl)) exposeClose();
    if (ST.ct < tW) { ST.r += (P2.r - ST.r) * Math.min(1, dt); ST.h += (P2.h - ST.h) * Math.min(1, dt); moveArc(dt, P2.spd, 0, 1); } else ST.hb = 0;
    if (ST.ct >= tEnd) nextCycle();
  }
  function inhale() { ST.inhaling = true; au((ac, t) => { for (let i = 0; i < 5; i++) tone(392 * Math.pow(2, i / 12), t + i * .19, .2, .022, 'sine'); }); } // 往上滑的音（5 個半音、1.0 s）
  function exposeOn(len) {
    ST.exOn = true; ST.exT = 0; ST.exLen = len; ST.inhaling = false; ST.closeT = 0;
    const now = performance.now(); EXW = { cy: ST.cy, t0: now, t1: now + (len + T.close) * 1000 };
    au((ac, t) => tone(1568, t, .25, .035, 'triangle')); // 「叮」
  }
  function exposeClose() { ST.exOn = false; ST.closeT = T.close; }
  const hittable = () => ST.mode === 'fight' && !ST.lost && (ST.exOn || ST.closeT > 0);
  function faceTarget(dt, center) { // 平常臉朝台上離它最近的玩家；吸氣起轉成正面朝台心（每秒最多 90°，5.6.1）
    const bx = azX(ST.az, ST.r), bz = azZ(ST.az, ST.r); let tx = PLAT.cx, tz = PLAT.cz;
    if (!center) { const ps = players(); let best = 1e9; for (const p of ps) { const d = Math.hypot(p.x - bx, p.z - bz); if (d < best) { best = d; tx = p.x; tz = p.z; } } if (!ps.length && ST.look > 0 && P) { tx = P.x; tz = P.z; } }
    if (Math.hypot(tx - bx, tz - bz) < .5) return;
    const want = Math.atan2(tx - bx, tz - bz), d = Math.atan2(Math.sin(want - ST.yaw), Math.cos(want - ST.yaw)), mx = IDLE.turn * D2R * dt;
    ST.yaw += cl(d, -mx, mx);
  }
  // 打中核心（5.11）：熄一條紋；最後一條熄掉 → 換階段（第三階段＝放晴）
  function applyCore() {
    if (!hittable() || ST.hp <= 0) return false;
    ST.hp--; ST.squint = .3; ST.whiten = Math.min(1, ST.whiten + 1 / Math.max(1, ST.hm * 3)); if (ST.log) ST.log.core++;
    bell([65, 69, 72, 77][cl(ST.hm - ST.hp - 1, 0, 3)], .06); // 鐘聲往上一個音（F4、A4、C5、F5）
    if (ST.hp <= 0) { if (ST.ph >= 2) winBegin(); else transBegin(); }
    return true;
  }
  function transBegin() { // 換階段 4 s：攻擊全部清掉、剝掉一層、泡泡補滿、存階段存檔點（5.9、5.14.4）
    stopAtk(); setMode('trans'); const nx = ST.ph + 1;
    const b = B(); if (!b.done) { b.ph = Math.max(b.ph, nx); try { save(); } catch (e) { } }
    ST.phMax = Math.max(ST.phMax, nx); PL.b = HURT.n; PL.regen = 0;
    ST.sT = PHS[nx].d / SIZE0; rumble(.06); au((ac, t) => sweep(180, 90, t, .8, .05, 'sawtooth'));
    if (ST.log) ST.log.ph[ST.ph] = +(ST.tt - ST.log.phT).toFixed(1);
    if (NET.on && NET.host) isleSend('bev', { e: 'phase', i: nx, dt: T.trans * 1000 });
  }
  function transStep(dt) {
    const P1 = PHS[ST.ph + 1], r = Array.isArray(P1.r) ? 26 : P1.r, h = Array.isArray(P1.h) ? 11 : P1.h;
    ST.r += (r - ST.r) * Math.min(1, dt); ST.h += (h - ST.h) * Math.min(1, dt); ST.hb = 0; faceTarget(dt, false);
    if (ST.t >= T.trans) fightBegin(ST.ph + 1);
  }
  function pauseStep(dt) {
    ST.pauseT += dt; tweenStep(dt);
    const back = present();
    if (back && ST.resumeT < 0) ST.resumeT = T.resume; else if (!back) ST.resumeT = -1;
    if (ST.resumeT >= 0 && (ST.resumeT -= dt) <= 0) { setMode('fight'); nextCycle(); return; }
    if (ST.pauseT >= T.pause) rest('away');
  }
  // 整隊輸了（單人＝自己被托走）：攻擊停、本階段熄掉的紋一條一條亮回來；落地後 4 s／走回台心 9 m／拉弓，從本階段第一個循環重來（5.14.1）
  function teamLost() {
    if (ST.lost) return; ST.lost = true; ST.lostT = 0; ST.relT = 0; stopAtk();
    if (NET.on && NET.host) isleSend('bev', { e: 'reset' });
  }
  function lostStep(dt) {
    ST.lostT += dt;
    if (ST.hp < ST.hm && (ST.relT += dt) >= T.relight) { ST.relT = 0; ST.hp++; au((ac, t) => tone(330 - 20 * ST.hp, t, .25, .03, 'triangle')); } // 每 0.4 s 亮回一條、往下的音
    if (PL.carry || catching() || roCarry()) { ST.lostT = 0; return; }
    const near = meOn() && Math.hypot(P.x - PLAT.cx, P.z - PLAT.cz) < T.restartR, bw = bowApi(), drawn = !!(bw && bw.drawK && bw.drawK() > .3);
    if (ST.lostT >= T.restart || near || drawn) { ST.lost = false; ST.hp = ST.hm; nextCycle(); }
  }

  /* ---------- 攻擊 ---------- */
  function clearAtk(drizzle) { // 雨滴彈化成毛毛雨、預警淡掉、小雲散掉
    for (const d of RAINS) if (d.on) { if (drizzle && W.goo && d.st === 1) W.goo.emit(d.p, 3, '#dbeafe', { size: .05, up: .4, speed: .5 }); d.on = false; }
    for (const b of BOLTS) b.on = false; for (const m of MINIS) { m.on = false; m.alive = false; }
  }
  function pickTarget() { const ps = players(); if (!ps.length) return null; ST.tgI = (ST.tgI + 1) % ps.length; return ps[ST.tgI]; } // 多人：每一波輪流瞄一位還在打的人
  function bossPos(v) { return v.set(azX(ST.az, ST.r), PLAT.y + ST.h + (ST.hb || 0), azZ(ST.az, ST.r)); }
  // 雨滴彈：預警 0.8 s（身體下方鼓起、三顆水珠成形、「咕嚕」往上的聲音）→ 發射（瞄準目標當下的胸口，或預判位置）
  function rainWarn(aim) {
    const tg = pickTarget(); if (!tg) return;
    const w = ++ST.wid; let k = -1;
    for (const d of RAINS) { if (d.on || k > 1) continue; d.on = true; d.st = 0; d.t = 0; d.k = k++; d.w = w; d.aim = aim; d.tg = tg.id; }
    au((ac, t) => sweep(300, 620, t, .45, .03, 'sine'));
  }
  function rainFire(w, aim, tgId) { // 一波三顆一起發：起點＝身體下方、正中那顆瞄目標、兩旁 ±12°
    const ps = players(); let tg = null; for (const p of ps) if (p.id === tgId) tg = p; if (!tg) tg = ps[0];
    const bp = bossPos(R.v[1]), o = R.v[2].set(bp.x, bp.y - 4.5 * ST.s * .85, bp.z);
    let ax = PLAT.cx, ay = PLAT.y + 1, az = PLAT.cz;
    if (tg) {
      ax = tg.x; ay = tg.y + 1.0; az = tg.z; // 胸口（腳＋1.0 m）
      if (aim === 'lead') { // 預判：現在的位置＋水平速度 × 飛行時間，偏移最多 8 m，夾在 r ≤ 12.5 m
        const vx = tg.me ? P.vx : 0, vz = tg.me ? P.vz : 0, ft = Math.hypot(ax - o.x, az - o.z) / (ST.comp ? RAIN.vc : RAIN.v); let lx = vx * ft, lz = vz * ft; const ll = Math.hypot(lx, lz); if (ll > RAIN.lead) { lx *= RAIN.lead / ll; lz *= RAIN.lead / ll; }
        ax += lx; az += lz; const dx = ax - PLAT.cx, dz = az - PLAT.cz, r = Math.hypot(dx, dz); if (r > RAIN.leadR) { ax = PLAT.cx + dx * RAIN.leadR / r; az = PLAT.cz + dz * RAIN.leadR / r; }
      }
    }
    launch(w, o.x, o.y, o.z, ax, ay, az);
    if (NET.on && NET.host) isleSend('bev', { e: 'rain', o: [+o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2)], d: [+ax.toFixed(2), +ay.toFixed(2), +az.toFixed(2)] });
  }
  function launch(w, ox, oy, oz, ax, ay, az) { // 一波（w）的三顆往瞄準點飛：水平 −12°／0°／＋12°
    const v = ST.comp ? RAIN.vc : RAIN.v, dx = ax - ox, dy = ay - oy, dz = az - oz, l = Math.hypot(dx, dy, dz) || 1, ux = dx / l, uz = dz / l;
    for (const d of RAINS) {
      if (!d.on || d.w !== w) continue;
      const a = d.k * RAIN.fan * D2R, c = Math.cos(a), s = Math.sin(a);
      d.st = 1; d.t = 0; d.p.set(ox + d.k * .6, oy, oz); d.v.set((ux * c - uz * s) * v, dy / l * v, (uz * c + ux * s) * v);
    }
  }
  function spawnRain(ox, oy, oz, ax, ay, az) { // 客人：房主發的一波直接飛
    const w = ++ST.wid; let k = -1;
    for (const d of RAINS) { if (d.on || k > 1) continue; d.on = true; d.k = k++; d.w = w; }
    launch(w, ox, oy, oz, ax, ay, az);
  }
  function boltWave() { // 落雷：第一道在目標腳下，其餘在面前（5.9.3、5.16.4）；同一波間隔 0.4 s 依序出現
    const ps = players(); if (!ps.length) return;
    const multi = NET.on && ps.length > 1, n = ST.ph === 1 ? Math.min(BOLT.cap, (ST.comp ? 2 : 3) + (NET.on ? ps.length - 1 : 0)) : Math.min(BOLT.cap, NET.on ? ps.length : 1);
    const warn = (ST.comp ? BOLT.warnC : BOLT.warn) + (NET.on ? BOLT.net : 0); // 多人時所有預警多 0.3 s（抵銷延遲）
    let spots;
    if (multi) { // 先替每一位還在打的人各打一道（不到 5.5 m 的共用），剩下的放在輪到的那位面前
      spots = []; for (const p of ps) if (spots.length < n && spots.every(s => Math.hypot(s[0] - p.x, s[1] - p.z) >= BOLT.sep)) spots.push([p.x, p.z]);
      const tg = ps[ST.tgI % ps.length], more = boltSpots(tg.x, tg.z, tg.yaw, n - spots.length + 1, false);
      for (let i = 1; i < more.length; i++) if (spots.length < n && spots.every(q => Math.hypot(q[0] - more[i][0], q[1] - more[i][1]) >= BOLT.sep)) spots.push(more[i]);
    } else { const tg = ps[0]; spots = boltSpots(tg.x, tg.z, tg.yaw, n, innerHeight > innerWidth); }
    for (let i = 0; i < spots.length; i++) spawnBolt(spots[i][0], spots[i][1], warn, -i * BOLT.gap);
    if (NET.on && NET.host) isleSend('bev', { e: 'bolt', at: spots.map(s => [+s[0].toFixed(2), +s[1].toFixed(2)]), dt: Math.round(warn * 1000) });
  }
  function spawnBolt(x, z, warn, t0) {
    let b = null; for (const o of BOLTS) if (!o.on) { b = o; break; } if (!b) return;
    const gy = isleG(x, z, PLAT.y + 1); b.on = true; b.x = x; b.z = z; b.gy = gy == null ? PLAT.y : gy; b.t = t0 || 0; b.warn = warn; b.hit = false; b.struck = false; b.seed = Math.random() * 99;
    au((ac, t) => noise(ac, t + Math.max(0, -b.t), .5, 3200, 2, .015, 'highpass')); // 劈啪聲
  }
  function miniSpawn() { // 小雲：單人桌機 3、LOW 2、多人 3、陪伴 2（5.9.3、5.14.2）
    const n = ST.comp ? 2 : NET.on ? 3 : LOW ? 2 : 3;
    for (let i = 0; i < 3; i++) { const m = MINIS[i]; m.on = i < n; m.alive = i < n; m.t = 0; m.pred = 0; }
    if (NET.on && NET.host) isleSend('bev', { e: 'mini', i: n });
  }
  function killMini(i) { const m = MINIS[i]; if (!m || !m.alive) return false; m.alive = false; m.t = 0; if (W.goo) W.goo.emit(m.p, 8, '#f1f5f9', { size: .09, up: .8, speed: 1.4 }); snd('pop', .7); return true; }
  function gustOn() { ST.gustOn = true; ST.gustT = GUST.dur; ST.gustWarn = 0; snd('gust'); if (NET.on && NET.host) isleSend('bev', { e: 'gust', i: 1, dt: GUST.dur * 1000 }); }
  const gustV = () => RM() ? GUST.vRM : ST.comp ? GUST.vc : GUST.v;
  const canHurt = () => PL.on && !PL.carry && PL.inv <= 0 && !catching() && meOn() && ST.mode === 'fight' && !ST.lost && !(NET.on && GUI.kind);
  // 攻擊每格（權威端與客人都跑：位置、生命；被打到只判斷自己）
  function atkStep(dt) {
    const frozen = !NET.on && uiOpen() && ST.mode === 'fight';
    const bp = bossPos(R.v[3]);
    for (const d of RAINS) {
      if (!d.on) continue;
      if (frozen) { d.p.y += Math.cos(ST.tt * 6 + d.k) * .05 * dt * 6; continue; } // 介面開著：停在空中輕輕上下晃（±0.05 m）
      d.t += dt;
      if (d.st === 0) { // 成形：身體下方，三顆排開
        d.p.set(bp.x + d.k * .7 * ST.s, bp.y - 4.5 * ST.s * .85 - .2, bp.z);
        if (d.t >= RAIN.warn && d.k === -1 && ST.auth) rainFire(d.w, d.aim, d.tg);
        else if (d.t > RAIN.warn + .5) d.on = false;
        continue;
      }
      d.p.addScaledVector(d.v, dt);
      if (d.t > RAIN.life || d.p.y < PLAT.y + RAIN.r * .5) { if (W.goo && d.p.y < PLAT.y + 1 && Math.hypot(d.p.x - PLAT.cx, d.p.z - PLAT.cz) < PLAT.r) W.goo.emit(d.p, 5, '#bfdbfe', { gy: PLAT.y + .02, up: 1.2, speed: .9, size: .05 }); d.on = false; continue; }
      for (const c of SM.cover) if (Math.hypot(d.p.x - c[0], d.p.z - c[1]) < SM.coverR && d.p.y < PLAT.y + SM.coverH) { d.on = false; if (W.goo) W.goo.emit(d.p, 4, '#bfdbfe', { size: .05, up: .8, speed: .8 }); break; } // 雲丘擋雨滴彈
      if (!d.on) continue;
      if (P && canHurt()) { const fy = cl(d.p.y, P.y + HURT.capY0, P.y + HURT.capY1); if (Math.hypot(d.p.x - P.x, d.p.y - fy, d.p.z - P.z) < RAIN.hit) { d.on = false; hurt('rain'); } }
    }
    for (const b of BOLTS) {
      if (!b.on || frozen) continue;
      b.t += dt;
      if (b.t >= b.warn && !b.struck) { b.struck = true; au((ac, t) => { noise(ac, t, .6, 110, .7, .06, 'lowpass'); noise(ac, t, .12, 2600, 1, .04, 'bandpass'); }); }
      if (b.struck && b.t < b.warn + BOLT.live && !b.hit && P && canHurt() && Math.hypot(P.x - b.x, P.z - b.z) < BOLT.r) { b.hit = true; hurt('bolt'); } // 腳的水平位置離圈心 < 2.5 m（不加玩家半徑）
      if (b.t > b.warn + .45) b.on = false;
    }
    for (let i = 0; i < 3; i++) { const m = MINIS[i]; if (!m.on) continue; m.t += dt; if (!m.alive && m.t > .6) m.on = false; if (m.pred > 0) m.pred -= dt; }
    if (ST.gustWarn > 0) ST.gustWarn -= dt;
    if (ST.gustOn && !frozen && (ST.gustT -= dt) <= 0) ST.gustOn = false;
  }

  /* ---------- 自己：泡泡、被打到、被托走 ---------- */
  function hurt() {
    PL.b = Math.max(0, PL.b - 1); PL.inv = HURT.inv; PL.regen = 0; PL.noHit = false; PL.shell = RM() ? 0 : .35; if (ST.log) ST.log.hits++;
    VM.swing = RM() ? .18 : .35; snd('pop'); au((ac, t) => noise(ac, t, .25, 900, .8, .05, 'bandpass')); // 手往下一縮、「啵」＋水花聲
    try { if (navigator.vibrate && TOUCH) navigator.vibrate([18, 30, 18]); } catch (e) { }
    if (W.goo && R.bub) { R.bub.updateMatrixWorld(); const v = bubPos(PL.b, R.v[4]); R.bub.localToWorld(v); W.goo.emit(v, 8, '#bfdbfe', { size: .012, up: .6, speed: .4, gy: v.y - 2 }); } // 破掉的泡泡噴出 8 顆小水滴
    if (PL.b <= 0) caught();
    ouch();
  }
  function caught() { // 泡泡用完：被雲托到南入口內側（5.14.1）；不扣任何東西
    PL.carry = true; PL.carryT = 0; if (ST.log) ST.log.catches++;
    const bw = bowApi(); try { if (bw && bw.raise) bw.raise(false); } catch (e) { } // 弓自動放下（取消拉弓）
    const b = B(); b.lose = Math.min(99, b.lose + 1);
    if (!ST.comp && b.comp === 0 && b.lose >= 2) ST.compNext = true; // 從下一個循環起開陪伴模式
    const m = moveApi(); let ok = false;
    try { ok = !!(m && m.catchNow && m.catchNow('boss', { x: SAFE.x, z: SAFE.z, y: SAFE.y, id: 'S' })); } catch (e) { isleErr(e, 'boss.catch'); }
    if (!ok) isleFlash('sky', 'safety', () => isleTpTo(SAFE.x, SAFE.z, SAFE.y, Math.atan2(-(PLAT.cx - SAFE.x), -(PLAT.cz - SAFE.z)))); // 移動模組不在：雲殼一下就到
    if (ST.auth && !NET.on) teamLost();
    try { save(); } catch (e) { }
  }
  function ouch() { // 客人回報房主：泡泡、托著、介面開著（狀態變了才送）
    if (!NET.on || NET.host) return;
    const k = PL.b + '|' + PL.carry + '|' + !!GUI.kind; if (k === PL.sent) return; PL.sent = k;
    isleSend('ouch', { b: PL.b, carry: PL.carry, ui: !!GUI.kind }, { host: true });
  }
  function localStep(dt) {
    if (PL.inv > 0) PL.inv -= dt; if (PL.shell > 0) PL.shell -= dt;
    if (PL.carry) {
      PL.carryT += dt;
      if ((PL.carryT > .6 && !catching()) || PL.carryT > 12) { PL.carry = false; PL.b = HURT.n; PL.inv = 1; snd('pop', .5); ouch(); bowUp(); } // 落地：泡泡補滿、弓拿回來
    } else if (PL.on && ST.mode === 'fight' && PL.b < HURT.n && (PL.regen += dt) >= HURT.regen) { PL.regen = 0; PL.b++; snd('pop', .4); ouch(); } // 15 s 沒被打到回 1 顆
    if (NET.on && !NET.host && PL.on) ouch();
    if (PL.predT > 0 && (PL.predT -= dt) <= 0) PL.pred = 0;
  }

  /* ---------- 弓的目標 ---------- */
  function tgBody() { // 身體 0 傷害（箭插進雲裡，跟著雲走）；外露中身體不擋箭（回 false：箭穿過去，才打得到核心）
    if (hittable() || !fightOn() || TG.body.r <= 0) return false;
    if (W.goo) W.goo.emit(TG.body.c.clone().lerp(W.cam.position, .25), 3, '#cbd5e1', { size: .08, up: .2, speed: .6 });
    au((ac, t) => noise(ac, t, .15, 500, .7, .03, 'lowpass')); return true;
  }
  function tgCore(a) {
    if (!hittable()) return false;
    if (!a || !(a.full || a.p >= CORE.full)) { au((ac, t) => { tone(2093, t, .12, .03, 'triangle'); tone(1568, t + .05, .1, .02, 'triangle'); }); if (ST.log) ST.log.bounce++; return 'drop'; } // 沒拉滿：「叮」彈開
    PL.core++;
    if (ST.auth) applyCore();
    else { // 客人：先在本機演（紋熄一條），等房主確認；1.5 s 沒確認就亮回來（5.16.3）
      PL.pred = 1; PL.predT = T.confirm; ST.squint = .3; bell([65, 69, 72, 77][cl(ST.hm - ST.hp, 0, 3)], .06);
      isleSend('hit', { part: 'core', p: a.full ? 1 : a.p, cy: ST.cy, s: (++ST.seq) & 65535 }, { host: true });
    }
    return 'gone'; // 箭化成一團暖光
  }
  function tgMini(i, a) {
    const m = MINIS[i]; if (!m.on || !m.alive || m.pred > 0) return false;
    if (ST.auth) killMini(i);
    else { m.pred = T.confirm; if (W.goo) W.goo.emit(m.p, 8, '#f1f5f9', { size: .09, up: .8, speed: 1.4 }); snd('pop', .7); isleSend('hit', { part: 'mini', i, p: a ? +a.p || 0 : 0, cy: ST.cy, s: (++ST.seq) & 65535 }, { host: true }); }
    return 'gone';
  }
  function tgRain(i) { const d = RAINS[i]; if (!d.on || d.st !== 1) return false; d.on = false; if (W.goo) W.goo.emit(d.p, 6, '#bfdbfe', { size: .05, up: .5, speed: 1 }); snd('pop', .5); return 'gone'; } // 打破雨滴彈（防守的選項，各自本機）
  function tgSync() {
    const fight = ST.mode === 'fight' && !ST.lost, bp = bossPos(TG.body.c);
    TG.body.r = fight && !hittable() ? 4.5 * ST.s * .92 : 0;
    TG.core.r = hittable() && ST.exK > .3 ? CORE.hitR : 0; TG.core.c.copy(R.corePiv.position);
    for (let i = 0; i < 3; i++) TG.minis[i].r = MINIS[i].on && MINIS[i].alive && MINIS[i].t > MINI.grow * .5 ? MINI.hitR : 0;
    for (let i = 0; i < RAIN.cap; i++) TG.rains[i].r = RAINS[i].on && RAINS[i].st === 1 ? RAIN.r + .1 : 0;
    if (!TG.reg && (ST.tt | 0) !== ST.tgTry) { // 弓的模組登記好 addTarget 才掛（每秒試一次）
      ST.tgTry = ST.tt | 0; const bw = bowApi();
      if (bw && bw.addTarget) { try { bw.addTarget(TG.body); bw.addTarget(TG.core); for (const t of TG.minis) bw.addTarget(t); for (const t of TG.rains) bw.addTarget(t); TG.reg = true; } catch (e) { isleErr(e, 'boss.addTarget'); } }
    }
    return bp;
  }

  /* ---------- 牆、風、鈴的推力（playerStep 結尾） ---------- */
  let shapeS = null;
  function wallLim(x, z) { // 這個方向玩家中心能到的最遠半徑：13.15 m 與「島緣 − 0.6 − 0.35」取小（島緣有起伏，世界模組的 shape('S')）
    if (shapeS == null) { const w = ISLE.mod.world && ISLE.mod.world.api; shapeS = (w && w.shape && w.shape('S')) || false; }
    let lim = WALL.inR; if (shapeS && shapeS.rim) lim = Math.min(lim, shapeS.ax * shapeS.rim(x, z) - .6 - WALL.pr);
    return Math.max(10, lim);
  }
  function moved(info, dt) {
    if (!P || !ISLE.on || RIDE.on || catching() || dt <= 0) return;
    const dx0 = P.x - PLAT.cx, dz0 = P.z - PLAT.cz; if (dx0 * dx0 + dz0 * dz0 > 400) { ST.push = null; return; } // 20 m 外不用管
    if (ST.push) { const p = ST.push; p.t += dt; try { tryMove(p.vx * dt, 0); tryMove(0, p.vz * dt); } catch (e) { } if (p.t >= BELL.pushT) ST.push = null; } // 沒弓搖鈴：軟風往南推
    if (ST.gustOn && PL.on && !PL.carry && meOn()) windPush(dt);
    const f = wallFix(P.x, P.z, P.y - PLAT.y, wallLim(P.x, P.z), stOpen() >= 6, false);
    if (f) wallHit(f);
  }
  function wallHit(f) { // 推回牆內緣；只拿掉往外的速度（沿著牆走會自然滑過去）
    const dx = P.x - PLAT.cx, dz = P.z - PLAT.cz, r = Math.hypot(dx, dz) || 1, ux = dx / r, uz = dz / r, vr = P.vx * ux + P.vz * uz;
    P.x = f[0]; P.z = f[1]; if (vr > 0) { P.vx -= vr * ux; P.vz -= vr * uz; }
    if (ST.tt - ST.wallT > WALL.bumpCd && vr > 1) { ST.wallT = ST.tt; au((ac, t) => noise(ac, t, .12, 420, .8, .03, 'lowpass')); } // 碰到牆：「噗」（不扣泡泡）
  }
  // 第三階段的橫風：順時針繞台心 2.5 m/s；颱風眼 2 m 內線性減到 0；雲丘背風處 ×0.15；推的那一份連南入口也擋（雲簾）
  function windPush(dt) {
    const dx = P.x - PLAT.cx, dz = P.z - PLAT.cz, r = Math.hypot(dx, dz); if (r < .01) return;
    const az = Math.atan2(dx, -dz), wx = Math.cos(az), wz = Math.sin(az); let v = gustV() * Math.min(1, r / GUST.eye);
    for (const c of SM.cover) { const cx = P.x - c[0], cz = P.z - c[1], d = Math.hypot(cx, cz); if (d < GUST.leeD && d > .01 && (cx * wx + cz * wz) / d > Math.cos(GUST.leeA * D2R)) { v *= GUST.lee; break; } }
    try { tryMove(wx * v * dt, 0); tryMove(0, wz * v * dt); } catch (e) { P.x += wx * v * dt; P.z += wz * v * dt; }
    const f = wallFix(P.x, P.z, P.y - PLAT.y, wallLim(P.x, P.z), stOpen() >= 6, true); if (f) { P.x = f[0]; P.z = f[1]; }
  }

  /* ---------- 放晴（5.15） ---------- */
  function winBegin() {
    stopAtk(); setMode('win'); ST.gemT = 0; ST.bridgeT = -1; ST.bridgeOn = stepNow() === 5; ST.calmMove = false; ST.advDone = false;
    [65, 69, 72].forEach(m => bell(m, .055)); // F 大調和弦
    if (ST.log) ST.log.ph[2] = +(ST.tt - ST.log.phT).toFixed(1);
    if (NET.on && NET.host) isleSend('bev', { e: 'win' });
    reward(true);
  }
  function reward(ok) { // 每個人各自存：done、wins、core（第一次）、手帳、沒破泡泡的彩蛋；不給錢、不給可賣的凝膠（5.15.2）
    if (!ok || !S.sky) return;
    const b = B(), first = !b.done, sky = S.sky, rk = Array.isArray(sky.rack) && +sky.rack[4] >= 1;
    b.done = 1; b.seen = 1; b.wins = Math.min(9999, b.wins + 1); b.lose = 0; b.ph = 0;
    if (first && !sky.core && !rk && (+sky.st || 0) < 7) sky.core = 1;
    if (PL.noHit && PL.on) { b.pf = 1; try { eggHit('sky_nohit', '一顆泡泡都沒破！'); } catch (e) { } }
    ST.payPaper = first || !hasPaper('isle_storm');
    if (ST.log) logEnd('win');
    try { save(); } catch (e) { }
  }
  function winStep(dt) { // 8 s：0～2 雲變白、放鬆散開、瞇眼笑；2～6 台心上方一道光；3～6 雲橋③接上（st＝5）；5～8 風暴核心飄到手上、小晴飄到台心上方
    const t = ST.t;
    ST.whiten = Math.min(1, ST.whiten + dt / 2); ST.coneK = t < 2 ? 0 : t < 4 ? (t - 2) / 2 : t < 6 ? 1 : Math.max(0, 1 - (t - 6) / 2);
    if (ST.bridgeOn && t >= 3 && ST.bridgeT < 0) ST.bridgeT = 0;
    if (t >= 5 && !ST.calmMove) { ST.calmMove = true; tween(ST.az, 0, CALM.h, 3); ST.sT = CALM.d / SIZE0; }
    tweenStep(dt);
    if (t >= 6.2 && ST.bridgeOn && !ST.advDone) { ST.advDone = true; advance6(); }
    if (t >= T.win) {
      PL.on = false; setMode('calm'); ST.rainbowT = T.rainbow; ST.linkDone = true; ST.coneK = 0; ST.gemT = -1;
      if (ST.payPaper && typeof PAPERS !== 'undefined' && PAPERS.isle_storm) { ST.payPaper = false; setTimeout(() => { try { openPaper(PAPERS.isle_storm, 'wind', { soft: true }); } catch (e) { } }, 3000); } // 3 s 後被風吹到手上
      if (S.sky && B().wins === 1) think('牆外的雲海上有一大道彩虹。');
      snd('collect');
    }
  }
  function logEnd(why) {
    const L = ST.log; if (!L) return; ST.log = null;
    L.dur = +(ST.tt - L.t0).toFixed(1); L.why = why; L.phMax = ST.phMax; delete L.phT; delete L.t0;
    ST.fights.push(L); if (ST.fights.length > 20) ST.fights.shift();
  }

  /* ---------- 多人（2.15、5.16） ---------- */
  const NET_F = { // 欄位綱要（isleClean）；boss／bev 只有房主能發（核心擋掉遠端冒充、客人檢查 from）
    boss: { on: 'b', s: ['i', 0, 10], ph: ['i', 0, 2], hp: ['i', 0, 99], hm: ['i', 0, 99], a: ['n', -3.15, 3.15], r: ['n', 0, 40], y: ['n', 100, 260], ex: ['i', 0, 8000], cy: ['i', 0, 9999], cm: 'b', n: ['i', 1, 8], mi: ['i', 0, 7], lo: 'b' },
    bev: { e: ['e', ['rain', 'bolt', 'gust', 'phase', 'win', 'reset', 'mini', 'start', 'end']], o: ['v3', -1e4, 1e4], d: ['v3', -1e4, 1e4], at: ['pts', 5, -1e4, 1e4], dt: ['i', 0, 8000], i: ['i', 0, 9], sd: ['i', 0, 2147483647] },
    hit: { part: ['e', ['core', 'mini', 'body']], i: ['i', 0, 3], p: ['n', 0, 1], cy: ['i', 0, 9999], s: ['i', 0, 65535] },
    ouch: { b: ['i', 0, 3], carry: 'b', ui: 'b' },
    sbell: { ok: 'b', bow: 'b' },
  };
  function netSend(dt) { // 房主：戰鬥中 10 Hz 廣播狀態（網路塞住就跳過）
    if (!NET.on || !NET.host) return;
    const on = fightOn(); if (!on && ST.endSend <= 0) return; if (!on) ST.endSend -= dt;
    if ((ST.sendT -= dt) > 0) return; ST.sendT = T.send;
    let a = ST.az * D2R; a = Math.atan2(Math.sin(a), Math.cos(a));
    const ex = ST.exOn ? Math.max(0, Math.round((ST.exLen - ST.exT) * 1000)) + 300 : ST.closeT > 0 ? Math.round(ST.closeT * 1000) : 0;
    isleSend('boss', { on, s: MODEC.indexOf(ST.mode), ph: ST.ph, hp: ST.hp, hm: ST.hm, a, r: ST.r, y: PLAT.y + ST.h + (ST.hb || 0), ex: Math.min(8000, ex), cy: ST.cy, cm: ST.comp, n: ST.n, mi: miniMask(), lo: ST.lost }, { rt: true });
  }
  function recvBoss(m) { // 客人：照房主的狀態（位置平滑跟上；閃電紋、外露、階段直接用）
    if (NET.host) return;
    const was = fightOn(), mode = MODEC[m.s] || 'idle';
    ST.net = { t: ST.tt, a: (+m.a || 0) / D2R, r: +m.r || 0, h: (+m.y || PLAT.y) - PLAT.y };
    if (!m.on) { if (was && ST.mode !== 'win') rest('host'); return; }
    if (!was) { PL.b = HURT.n; PL.noHit = true; PL.core = 0; PL.on = true; PL.sent = ''; ST.phMax = m.ph | 0; ST.az = ST.net.a; ST.r = ST.net.r; ST.h = ST.net.h; ST.log = { t0: ST.tt, ph: [0, 0, 0], phT: ST.tt, hits: 0, catches: 0, core: 0, bounce: 0, comp: !!m.cm, n: m.n, start: m.ph }; }
    if (ST.mode !== mode && !(ST.mode === 'win' || (ST.mode === 'calm' && mode === 'win'))) { ST.mode = mode; ST.t = 0; }
    const nh = m.hp | 0; if (PL.pred && nh < ST.hp) { PL.pred = 0; PL.predT = 0; } ST.hp = nh; ST.hm = m.hm | 0;
    ST.ph = m.ph | 0; ST.phMax = Math.max(ST.phMax, ST.ph); ST.cy = m.cy | 0; ST.comp = !!m.cm; ST.n = m.n | 0; ST.lost = !!m.lo;
    const exOn = (m.ex | 0) > 0; if (exOn && !ST.exOn) { ST.exT = 0; au((ac, t) => tone(1568, t, .25, .035, 'triangle')); } ST.exOn = exOn; ST.closeT = 0; ST.exLen = (m.ex | 0) / 1000;
    for (let i = 0; i < 3; i++) { const al = !!((m.mi | 0) & (1 << i)), mm = MINIS[i]; if (al && !mm.alive && mm.pred <= 0) { mm.on = true; mm.alive = true; mm.t = 0; } else if (!al && mm.alive) { mm.alive = false; mm.t = 0; } }
    ST.sT = PHS[ST.ph].d / SIZE0;
    const b = B(); if (!b.done && ST.ph > b.ph) b.ph = ST.ph; // 每個人的階段存檔點＝這一場到過的最高階段（5.16.7）
  }
  function recvBev(m) {
    if (NET.host) return;
    switch (m.e) {
      case 'rain': if (m.o && m.d) spawnRain(m.o[0], m.o[1], m.o[2], m.d[0], m.d[1], m.d[2]); break;
      case 'bolt': (m.at || []).forEach((s, i) => spawnBolt(s[0], s[1], (m.dt || BOLT.warn * 1000) / 1000, -i * BOLT.gap)); break;
      case 'gust': if (m.i) { ST.gustOn = true; ST.gustT = (m.dt || 3000) / 1000; snd('gust'); } else ST.gustWarn = (m.dt || 1000) / 1000; break;
      case 'mini': for (let i = 0; i < 3; i++) { const mm = MINIS[i]; mm.on = i < (m.i | 0); mm.alive = mm.on; mm.t = 0; mm.pred = 0; } break;
      case 'phase': clearAtk(true); PL.b = HURT.n; PL.regen = 0; ST.gustOn = false; break;
      case 'reset': clearAtk(true); ST.gustOn = false; break;
      case 'win': { // 自己在台上（含被托著）或這一場打中過核心 → 各自存（D6）
        const ok = (P && onPlatNet(P)) || PL.carry || PL.core > 0; clearAtk(true); setMode('win'); ST.bridgeOn = stepNow() === 5; ST.bridgeT = -1; ST.gemT = ok ? 0 : -1; ST.calmMove = false; ST.advDone = false;
        [65, 69, 72].forEach(n => bell(n, .055)); if (ok) reward(true); else ST.bridgeOn = false; break;
      }
      case 'end': if (fightOn() && ST.mode !== 'win') rest('host'); break;
    }
  }
  function hostHit(id, m, pl) { // 房主：客人說他打中了什麼 → 檢查（hitCheck）通過才算；被擋的不記時間（灌爆也擋不住正常的那一箭）
    const now = performance.now(), L = HITL.get(id) || { a: -1e9, c: -1e9 };
    const why = hitCheck(m, now, pl, EXW, L, miniMask(), ST.mode === 'fight' && !ST.lost);
    ST.lastHit = why || 'ok'; if (why) return;
    L.a = now; if (m.part === 'core') L.c = now; HITL.set(id, L);
    if (m.part === 'core') applyCore(); else if (m.part === 'mini') killMini(m.i | 0);
  }
  function hostOuch(id, m) { ROST.set(id, { b: m.b | 0, carry: !!m.carry, ui: !!m.ui, t: performance.now() }); }
  function hostBell(id, m, pl) { // 客人搖鈴：房主檢查他離鈴 ≤ 3.6 m、有弓、自己的主線到了 → 召喚（房主的主線沒到也照樣出現，5.16.6）
    if (!m.ok || !m.bow || !pl || Math.hypot(pl.x - BELL.x, pl.z - BELL.z) > BELL.net || Math.abs(pl.y - PLAT.y) > PLAT.netY || fightOn()) return;
    summon();
  }
  function netWatch() { // 客人：房主 6 s 沒消息或離開房間 → 回到自己的世界（階段存檔點保留，5.16.7）
    if (!fightOn() || ST.mode === 'win') return;
    if (!NET.on || !ST.net || ST.tt - ST.net.t > T.end) rest('lost');
  }

  /* ---------- 畫面（每格） ---------- */
  let IMN = 0;
  function put(x, y, z, sx, sy, sz, c, ry) { // 寫一個雲的實例
    if (IMN >= MAXI) return; R.q.setFromAxisAngle(R.up, ry || 0); R.sc.set(sx, sy, sz); R.v[5].set(x, y, z); R.m.compose(R.v[5], R.q, R.sc);
    R.cloud.setMatrixAt(IMN, R.m); R.cloud.setColorAt(IMN, c); IMN++;
  }
  function hideAll() {
    R.cloud.visible = R.glow.visible = R.corePiv.visible = R.warn.visible = R.cone.visible = R.rbow.visible = R.bub.visible = R.shell.visible = false;
    if (R.hint) R.hint.visible = false;
  }
  function draw(dt) {
    if (!ISLE.on) { hideAll(); return; }
    const c = W.cam.position; ST.camD = Math.hypot(c.x - PLAT.cx, c.z - PLAT.cz);
    if (ST.camD > VIS.far) { hideAll(); return; }
    // 位置與比例（客人跟著房主的狀態平滑走）
    if (!ST.auth && ST.net && fightOn() && ST.mode !== 'win') { const k = Math.min(1, dt * 8), n = ST.net; ST.az += angD(n.a, ST.az) * k; ST.r += (n.r - ST.r) * k; ST.h += (n.h - ST.h) * k; ST.hb = 0; faceTarget(dt, ST.exOn); }
    if (ST.mode === 'idle' || ST.mode === 'calm' || ST.mode === 'pause') { const k = ST.look > 0 ? 1 : .25; faceTarget(dt * k, false); }
    if (ST.look > 0) ST.look -= dt;
    ST.s += (ST.sT * (ST.mode === 'win' && ST.t < 5 ? 1.3 : 1) - ST.s) * Math.min(1, dt * 1.2);
    const exWant = ST.exOn || ST.closeT > 0 ? 1 : ST.inhaling ? .25 : 0; ST.exK += (exWant - ST.exK) * Math.min(1, dt * (exWant > ST.exK ? 5 : 8));
    ST.inK += ((ST.inhaling || ST.exOn ? 1 : 0) - ST.inK) * Math.min(1, dt * 4);
    if (ST.squint > 0) ST.squint -= dt; if (ST.yawn > 0) ST.yawn -= dt; if (ST.flash > 0) ST.flash -= dt; if (ST.bellWob > 0) ST.bellWob -= dt * 2;
    const bp = tgSync();
    const show = ST.mode !== 'none' && ST.mode !== 'wait';
    const g = R.g; g.position.copy(bp); g.rotation.set(0, ST.yaw, 0); g.scale.setScalar(Math.max(.05, ST.s * (1 + .08 * ST.inK))); g.updateMatrixWorld(true); // 吸氣鼓起 8%
    IMN = 0; const v = R.v[5], col = R.c, cnt = R.puff.cnt;
    if (show) {
      const calm = ST.mode === 'calm' || ST.mode === 'link', ph = calm ? 3 : cl(ST.ph, 0, 2), far = !fightOn() && ST.camD > VIS.face;
      let np = ST.mode === 'win' ? cnt[2] : cnt[ph]; if (far) np = Math.min(np, cnt[3]);
      const peel = ST.mode === 'trans' ? Math.min(1, ST.t / 1.5) : 0, np2 = ST.mode === 'trans' ? cnt[ph + 1] : np; // 換階段：外層那幾團飄走、變小
      col.copy(calm ? R.cols.calm : R.cols.body[ph]).lerp(R.cols.white, calm ? 0 : ST.whiten * .85);
      if (DN.night > 0) col.multiplyScalar(1 - .3 * DN.night);
      const spin = ph === 2 && ST.mode !== 'win' ? (RM() ? PHS[2].spinRM : PHS[2].spin) * D2R * ST.tt : 0; // 旋風雲的雲團繞垂直軸轉（其他時候不轉：外層的雲團不會轉到臉前面）
      const cs = Math.cos(spin), sn = Math.sin(spin), al = Math.atan2(PLAT.y + PLAT.eye - bp.y, Math.max(1, ST.r)), ay = Math.sin(al), az = Math.cos(al); // 開口軸（區域座標，朝台心眼高）
      const sc = g.scale.x, wb = ST.mode === 'win' ? Math.min(1, ST.t / 2) : 0;
      for (let i = 0; i < np && i < R.puff.list.length; i++) {
        const p = R.puff.list[i]; let x = p.x * cs - p.z * sn, z = p.x * sn + p.z * cs, y = p.y, ps = 1;
        if (ST.exK > .01) { const l = Math.hypot(x, y, z) || 1, dd = (y * ay + z * az) / l; if (dd > .3) { const k = ST.exK * (dd - .3) / .7; x += (x >= 0 ? 1 : -1) * (ST.exK * 1.2 + k * 3.4); ps = 1 - .3 * k; } } // 正面的雲團往兩旁分開、縮小，露出直徑約 4 m 的開口
        if (wb > 0) { x *= 1 + .25 * wb; y *= 1 + .25 * wb; z *= 1 + .25 * wb; } // 放晴：放鬆散開
        if (i >= np2) { x *= 1 + peel * .8; y *= 1 + peel * .8; z *= 1 + peel * .8; ps *= 1 - peel; if (ps <= .02) continue; }
        v.set(x, y, z).applyMatrix4(g.matrixWorld); const s = p.s * sc * ps;
        put(v.x, v.y, v.z, s * 1.15, s * .82, s, col, p.ry + ST.yaw);
      }
      // 小雲（第二階段）：本體的左、右、下 5.5 m（以「本體 → 台心」為前方）
      const fx = PLAT.cx - bp.x, fz = PLAT.cz - bp.z, fl = Math.hypot(fx, fz) || 1, rx = -fz / fl, rz = fx / fl;
      for (let i = 0; i < 3; i++) {
        const m = MINIS[i]; if (!m.on) continue;
        const ox = i === 0 ? rx : i === 1 ? -rx : 0, oz = i === 0 ? rz : i === 1 ? -rz : 0, oy = i === 2 ? -1 : 0, bob = MINI.bob * Math.sin(ST.tt * PI2 / MINI.bobT + i);
        m.p.set(bp.x + ox * MINI.off, bp.y + oy * MINI.off + bob, bp.z + oz * MINI.off);
        const k = m.alive ? Math.min(1, m.t / MINI.grow) : Math.max(0, 1 - m.t / .5) * (1 + m.t);
        if (k <= .01 || m.pred > 0) continue;
        put(m.p.x, m.p.y, m.p.z, 1.15 * k, .8 * k, 1.05 * k, R.cols.mini, i); put(m.p.x + .55 * k, m.p.y - .2 * k, m.p.z + .3 * k, .7 * k, .55 * k, .7 * k, R.cols.mini, i + 2);
      }
    }
    for (const d of RAINS) { if (!d.on) continue; const k = d.st === 0 ? Math.min(1, d.t / RAIN.warn) : 1; put(d.p.x, d.p.y, d.p.z, RAIN.r * k, RAIN.r * k * 1.08, RAIN.r * k, R.cols.rain, 0); }
    if ((ST.mode === 'none' || ST.mode === 'wait') && ST.camD < VIS.face) { // 鈴舌被一團灰雲纏住（步 5 前）
      const y = PLAT.y + 2.3, w = ST.bellWob > 0 ? Math.sin(ST.tt * 30) * .06 * ST.bellWob : 0;
      put(BELL.x + .3 + w, y, BELL.z, .42, .3, .4, R.cols.bell, 1); put(BELL.x + .05 + w, y + .15, BELL.z + .1, .3, .22, .28, R.cols.bell, 2); put(BELL.x + .55 + w, y - .1, BELL.z - .1, .28, .2, .26, R.cols.bell, 3);
    }
    if ((ST.gustWarn > 0 || ST.gustOn) && !RM()) { // 風絲：繞著台心順時針流（起風預警就出現；減少動態不畫）
      const k = ST.gustOn ? 1 : Math.max(0, 1 - ST.gustWarn / GUST.warn), nw = LOW ? 6 : 10;
      for (let i = 0; i < nw; i++) { const a = (i / nw) * 360 + ST.tt * 70, r = 6 + (i % 4) * 2.2; put(azX(a, r), PLAT.y + .9 + (i % 3) * .5, azZ(a, r), .9 * k, .12 * k, .25 * k, R.cols.wisp, -a * D2R); }
    }
    if (ST.bridgeT >= 0) { // 接橋：沿雲橋③從西口一段一段長出雲（每 0.5 s 一段、6 段）；真的橋建好後淡掉
      ST.bridgeT += dt; const a = B3[0], b = B3[B3.length - 1], fade = Math.max(0, 1 - Math.max(0, ST.bridgeT - 5) / 2);
      for (let i = 0; i < 6; i++) { const k = cl((ST.bridgeT - i * .5) / .5, 0, 1) * fade; if (k <= .01) continue; const f = (i + .5) / 6; put(lerp(a[0], b[0], f), lerp(a[2], b[2], f) - .3, lerp(a[1], b[1], f), 1.6 * k, .55 * k, 1.4 * k, R.cols.bridge, i); }
      if (ST.bridgeT > 7) ST.bridgeT = -1;
    }
    const im = R.cloud; im.count = IMN; if (IMN) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } im.visible = IMN > 0;
    coreDraw(bp, show);
    glowDraw(show, dt);
    warnDraw();
    bubDraw();
    R.cone.visible = ST.coneK > .01 && ST.mode === 'win'; if (R.cone.visible) { R.cone.material.opacity = .32 * ST.coneK; R.cone.material.color.set(DN.night > .5 ? '#dbe7ff' : '#fff3c4'); } // 夜裡是月光色
    rainbowDraw(dt);
    if (R.hint) R.hint.visible = ST.hintOn && !hasBow() && ST.camD < 40;
  }
  function coreDraw(bp, show) {
    const cp = R.corePiv;
    if (ST.mode === 'win' && ST.gemT >= 0) { // 解開的雷雲結變成發光的風暴核心，5～8 s 飄到右手上
      cp.visible = ST.t >= 4.5 && ST.t < 8; if (!cp.visible) return;
      const k = sm(5, 8, ST.t), v = R.v[4].set(.32, -.25, -.8); W.cam.localToWorld(v);
      cp.position.copy(bp).lerp(v, k); cp.scale.setScalar(lerp(.9, .08, k)); R.U.uC1.value.set('#ffffff'); R.U.uCore.value.x = 1.5;
    } else {
      const vis = show && ST.exK > .02 && (ST.mode === 'fight' || ST.mode === 'trans'); cp.visible = vis; if (!vis) return;
      const al = Math.atan2(PLAT.y + PLAT.eye - bp.y, Math.max(1, ST.r)), v = R.v[4].set(0, Math.sin(al), Math.cos(al)).multiplyScalar(4.8 * ST.exK); // 沿開口的軸推出約 1.0 × 身體半徑（區域座標 4.8，雲面在 4.1～4.4）：一半以上露在雲外
      v.applyMatrix4(R.g.matrixWorld); cp.position.copy(v);
      cp.scale.setScalar(CORE.r * (ST.squint > 0 ? .85 : 1) * (1 + .04 * Math.sin(ST.tt * PI2)));
      R.U.uC1.value.copy(R.c1).lerp(R.c2.set(CORE.warm), ST.exOn ? .55 + .2 * Math.sin(ST.tt * PI2) : 0); R.U.uCore.value.x = .9 + (ST.exOn ? .6 : 0) * (.5 + .5 * Math.sin(ST.tt * PI2)); // 暖白、每秒脈動一次
    }
    cp.lookAt(bp); cp.updateMatrixWorld(true); R.U.uT.value = ST.tt; // +z（史萊姆身體的臉那一面）朝雲的裡面
    const c = R.v[4].copy(W.cam.position); R.core.worldToLocal(c); R.U.uCam.value.copy(c);
  }
  // 發光條帶：每格重寫（≤ 1,800 個頂點）；群組的區域座標（比例跟著階段）
  let GN = 0;
  function gv(x, y, z, c, k) { if (GN >= R.gmax) return; const i = GN * 3; R.gp[i] = x; R.gp[i + 1] = y; R.gp[i + 2] = z; R.gc[i] = c.r * k; R.gc[i + 1] = c.g * k; R.gc[i + 2] = c.b * k; GN++; }
  function gseg(a, b, hw, c, k) { // 一段有寬度的條帶（側向＝線段方向 × 半徑方向）
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mz = (a.z + b.z) / 2, tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z;
    let sx = ty * mz - tz * my, sy = tz * mx - tx * mz, sz = tx * my - ty * mx; const l = Math.hypot(sx, sy, sz) || 1; sx *= hw / l; sy *= hw / l; sz *= hw / l;
    gv(a.x - sx, a.y - sy, a.z - sz, c, k); gv(a.x + sx, a.y + sy, a.z + sz, c, k); gv(b.x + sx, b.y + sy, b.z + sz, c, k);
    gv(a.x - sx, a.y - sy, a.z - sz, c, k); gv(b.x + sx, b.y + sy, b.z + sz, c, k); gv(b.x - sx, b.y - sy, b.z - sz, c, k);
  }
  const fz = (x, y, z0) => Math.sqrt(Math.max(.01, z0 * z0 - x * x - y * y));
  function fp(i, x, y, z0, dz) { const o = R.pts[i]; o.x = x; o.y = y; o.z = fz(x, y, z0) + dz; return o; } // 臉上的點：貼在半徑 z0 的球面前方
  function gfan(cx, cy, rx, ry, n, c, k, z0) { // 臉上的橢圓
    for (let i = 0; i < n; i++) { const a0 = i / n * PI2, a1 = (i + 1) / n * PI2, x0 = cx + Math.cos(a0) * rx, y0 = cy + Math.sin(a0) * ry, x1 = cx + Math.cos(a1) * rx, y1 = cy + Math.sin(a1) * ry;
      gv(cx, cy, fz(cx, cy, z0), c, k); gv(x0, y0, fz(x0, y0, z0), c, k); gv(x1, y1, fz(x1, y1, z0), c, k); }
  }
  const STK = { n: -1, pts: [] }, STL = []; // 閃電紋的位置、每條的亮度動畫（0～1 亮著的比例）
  function streakPts(N) { // 正面半球、離前方 30°～66°，平均繞一圈（上、左、右、下）；每條是 8 段的鋸齒
    STK.n = N; STK.pts = [];
    for (let i = 0; i < N; i++) {
      const ph = (i / N) * PI2 + .6, th0 = (i % 2 ? 30 : 38) * D2R, th1 = (i % 2 ? 58 : 66) * D2R, line = [];
      for (let k = 0; k <= STREAK.seg; k++) { const f = k / STREAK.seg, th = lerp(th0, th1, f), a = ph + (k % 2 ? .12 : -.12), r = STREAK.rad; line.push({ x: Math.sin(th) * Math.cos(a) * r, y: Math.sin(th) * Math.sin(a) * r * .85, z: Math.cos(th) * r }); }
      STK.pts.push(line);
    }
  }
  function glowDraw(show, dt) {
    GN = 0;
    const near = ST.camD < (LOW ? VIS.faceLow : VIS.face), fight = fightOn();
    if (show && (near || fight)) {
      const sc = R.g.scale.x, dark = 1 - .5 * DN.night;
      // 閃電紋（數紋路就知道還剩多少；熄掉＝0.4 s 內沿線收掉）
      const N = Math.min(STREAK.max, ST.hm || 4); if (STK.n !== N) streakPts(N);
      const hpShow = Math.max(0, ST.hp - (PL.pred && !ST.auth ? 1 : 0)), showStreak = (fight && ST.mode !== 'win') || ST.flash > 0;
      if (showStreak) {
        const hw = (TOUCH || LOW ? STREAK.wLow : STREAK.w) / 2 / Math.max(.2, sc), sp = dt / STREAK.off;
        for (let i = 0; i < N; i++) {
          const want = fight ? (i < hpShow ? 1 : 0) : 1; let a = STL[i] == null ? want : STL[i]; a += cl(want - a, -sp, sp); STL[i] = a;
          if (a <= .01) continue;
          const line = STK.pts[i], segN = Math.ceil(STREAK.seg * a), fl = !fight ? 1 : .85 + .15 * Math.sin(ST.tt * 9 + i);
          for (let k = 0; k < segN; k++) gseg(line[k], line[k + 1], hw, R.cols.streak, fl);
        }
      }
      // 臉（5.6.1）：眼睛、瞳孔、眉毛、嘴；外露中閉眼、小晴瞇眼笑、陪伴模式打呵欠（眉毛垂下來）
      const z0 = 4.45, calm = ST.mode === 'calm' || ST.mode === 'link' || (ST.mode === 'win' && ST.t > 1.5), closed = ST.exOn || ST.closeT > 0 || ST.squint > 0 || ST.inK > .6, ph = ST.ph;
      const ex = 1.25, ey = .75;
      for (let s = 0; s < 2; s++) {
        const sx = s ? 1 : -1, x = sx * ex;
        if (calm) { const a = fp(0, x - .4, ey, z0, .02), b = fp(1, x, ey + .25, z0, .02), c = fp(2, x + .4, ey, z0, .02); gseg(a, b, .07, R.cols.mouth, 1); gseg(b, c, .07, R.cols.mouth, 1); continue; } // ^ ^ 瞇眼
        if (closed) { gseg(fp(0, x - .42, ey, z0, .02), fp(1, x + .42, ey, z0, .02), .06, R.cols.mouth, 1); continue; }
        gfan(x, ey, .45, .3, 12, ph === 1 ? R.cols.eye2 : R.cols.eye, ph === 1 ? 1.15 : dark, z0); // 雷雲：眼睛發亮
        const pa = ph === 2 ? ST.tt * 5 * sx : 0; gfan(x + (ph === 2 ? Math.cos(pa) * .14 : 0), ey - .06 + (ph === 2 ? Math.sin(pa) * .1 : 0), .16, .16, 8, R.cols.pupil, 1, z0 + .03); // 旋風雲：眼睛轉圈
        const yb = ey + .52, slope = ST.yawn > 0 ? -.12 : .18; gseg(fp(0, x - sx * .1, yb - slope, z0, .04), fp(1, x + sx * .55, yb + slope, z0, .04), .1, R.cols.brow, dark); // 眉毛：內側壓低＝皺眉
      }
      if (ST.exK < .3) { // 嘴（外露時開口在嘴的位置，不畫）
        const my = -.55;
        if (ST.yawn > 0) gfan(0, my - .15, .45, .38 * Math.min(1, ST.yawn), 12, R.cols.mouth, 1, z0 + .02);
        else { const cur = calm ? -.18 : .15; for (let k = 0; k <= 6; k++) { const f = k / 6 - .5, x = f * 1.3, y = my + cur * (1 - 4 * f * f) + (ph === 1 && !calm ? (k % 2 ? .05 : -.05) : 0); fp(3 + k, x, y, z0, .02); } for (let k = 0; k < 6; k++) gseg(R.pts[3 + k], R.pts[4 + k], .06, R.cols.mouth, 1); } // 嘴往下（皺眉）／往上（笑）；雷雲咬緊
      }
      // 閃電：從身體下方打到圈心（落下的 0.2 s；減少動態時只亮光柱）
      if (!RM()) for (const b of BOLTS) {
        if (!b.on || !b.struck || b.t > b.warn + .2) continue;
        const e = R.v[1].set(b.x, b.gy, b.z); R.g.worldToLocal(e);
        let prev = fp(10, 0, -3.2, 99, 0); prev.z = 1.2; const hw = .1 / Math.max(.2, sc), seed = b.seed + Math.floor(ST.tt * 20);
        for (let k = 1; k <= 12; k++) { const f = k / 12, j = k < 12 ? Math.sin(seed * 7.1 + k * 3.7) * .9 / Math.max(.2, sc) : 0, q = R.pts[11 + (k & 1)]; q.x = lerp(0, e.x, f) + j; q.y = lerp(-3.2, e.y, f); q.z = lerp(1.2, e.z, f) + j * .6; gseg(prev, q, hw, R.cols.bolt, 1.3); const t = R.pts[10]; t.x = q.x; t.y = q.y; t.z = q.z; prev = t; }
      }
    }
    const geo = R.glow.geometry; geo.setDrawRange(0, GN); R.glow.visible = GN > 0;
    if (GN) { const p = geo.attributes.position, c = geo.attributes.color; p.needsUpdate = c.needsUpdate = true; p.updateRange.offset = c.updateRange.offset = 0; p.updateRange.count = c.updateRange.count = GN * 3; }
  }
  function warnDraw() {
    let n = 0; const aw = R.warn.geometry.attributes.aW;
    for (const b of BOLTS) {
      if (!b.on || b.t < 0) continue;
      const fill = cl(b.t / b.warn, 0, 1), alpha = b.t > b.warn + .25 ? Math.max(0, 1 - (b.t - b.warn - .25) / .2) : Math.min(1, b.t / .15), fl = b.struck && b.t < b.warn + .1 ? 1 : 0; // 落下的閃光只亮 0.1 s（光敏感，5.17）
      R.m.makeTranslation(b.x, b.gy + .1, b.z); R.warn.setMatrixAt(n, R.m);
      aw.array[n * 3] = fill; aw.array[n * 3 + 1] = alpha; aw.array[n * 3 + 2] = fl; n++;
    }
    R.warn.count = n; R.warn.visible = n > 0; if (n) { R.warn.instanceMatrix.needsUpdate = true; aw.needsUpdate = true; }
  }
  const BUBA = { x: .25, y: -.17, z: -.55 }; // 泡泡繞的中心（鏡頭座標）：桌機＝握弓的右手腕附近；觸控＝弓臂上端（弓模組的 tip()，每格更新）
  function bubPos(i, v) { // 泡泡在鏡頭座標的位置（在按鍵區外，5.13）；只剩 1 顆時轉得慢
    const rad = TOUCH ? .05 : .07, sp = PL.b === 1 ? .6 : 1, a = ST.tt * PI2 / 3 * sp + i * PI2 / 3;
    return v.set(BUBA.x + Math.cos(a) * rad, BUBA.y + Math.sin(a) * rad * .6, BUBA.z + Math.sin(a) * rad * .4);
  }
  function bubAnchor() {
    BUBA.x = TOUCH ? .2 : .25; BUBA.y = TOUCH ? .02 : -.17; BUBA.z = -.55;
    const bw = bowApi(), f = bw && (TOUCH ? bw.tip : bw.grip); if (typeof f !== 'function') return; // 觸控：上弓臂尖端；桌機：握弓的手腕（弓收著時用上面的預設位置）
    const v = R.v[2]; let ok = false; try { ok = f.call(bw, v); } catch (e) { } if (!ok) return;
    W.cam.worldToLocal(v); if (v.z < -.1) { const k = -.55 / v.z; BUBA.x = v.x * k; BUBA.y = v.y * k + (TOUCH ? .03 : 0); } // 拉回 0.55 m 深（同一個畫面位置）
  }
  function bubDraw() {
    const on = PL.on && (meOn() || PL.carry) && ST.mode !== 'win' && ST.mode !== 'calm';
    if (on) {
      bubAnchor();
      let n = 0; const blink = PL.inv > 0 && Math.floor(ST.tt * 10) % 2 === 0; // 無敵的 1.5 s 剩下的泡泡閃爍
      if (!blink) for (let i = 0; i < PL.b && i < HURT.n; i++) { const v = bubPos(i, R.v[4]), s = .022 * (PL.b === 1 ? 1.15 + .1 * Math.sin(ST.tt * Math.PI) : 1); R.sc.set(s, s, s); R.q.identity(); R.m.compose(v, R.q, R.sc); R.bub.setMatrixAt(n++, R.m); }
      R.bub.count = n; R.bub.visible = n > 0; if (n) R.bub.instanceMatrix.needsUpdate = true;
    } else R.bub.visible = false;
    R.shell.visible = PL.shell > 0; if (R.shell.visible) R.shell.material.uniforms.uO.value = .3 * PL.shell / .35;
  }
  function rainbowDraw(dt) { // 彩虹：反日方向 300 m、半徑 42°（主虹），面向鏡頭；只在放晴後 60 s
    if (ST.rainbowT > 0) ST.rainbowT -= dt;
    const on = ST.rainbowT > 0 && !!W.sun; R.rbow.visible = on; if (!on) return;
    const s = R.v[0].copy(W.sun.position); if (W.sun.target) s.sub(W.sun.target.position); s.normalize().negate();
    R.rbow.position.copy(W.cam.position).addScaledVector(s, 300); R.rbow.lookAt(W.cam.position); R.rbow.updateMatrixWorld(true);
    R.rbow.material.opacity = .45 * Math.min(1, ST.rainbowT / 6, (T.rainbow - ST.rainbowT) / 3) * (DN.night > .5 ? .5 : 1); // 夜裡是淡白的月虹
  }

  /* ---------- 模組 ---------- */
  isleModule('boss', {
    order: 60,
    build() { build(); },
    late() { ST.mode = restMode(); if (ST.mode === 'calm') { ST.az = 0; ST.r = 0; ST.h = CALM.h; ST.sT = ST.s = CALM.d / SIZE0; ST.linkDone = stepNow() >= 6; } },
    step(dt) {
      if (!R.cloud || !S.sky || !P) return;
      dt = Math.min(dt, .1); ST.tt += dt; ST.auth = auth();
      if (fightOn() && ST.mode !== 'win' && ST.auth && !NET.on && (!ISLE.on || (RIDE.on && RIDE.dir === 'isle'))) rest('leave'); // 搭熱氣球、回地面：回到平常（階段存檔點保留；放晴演出照演完，獎勵已經存了）
      if (ST.auth || !fightOn()) brain(dt); else { ST.t += dt; netWatch(); if (ST.mode === 'win') winStep(dt); }
      if (fightOn() || anyAtk()) atkStep(dt);
      localStep(dt);
      netSend(dt);
      draw(dt);
      if ((ST.lblT -= dt) <= 0 && R.bellIt) { ST.lblT = .5; R.bellIt.label = ST.mode === 'none' || ST.mode === 'wait' ? '搖搖風暴鈴（鈴舌被灰雲纏住了）' : fightOn() ? '風暴鈴' : ST.mode === 'calm' ? '搖風暴鈴（再玩一場）' : '搖風暴鈴'; }
    },
    moved,
    exit() { if (fightOn() && ST.mode !== 'win' && !NET.on) rest('leave'); },
    refresh() { // 跳步、讀檔：沒在打的話換成該有的樣子
      if (fightOn() || ST.mode === 'brew' || ST.mode === 'link') return;
      const m = restMode(); if (m === ST.mode) return; ST.mode = m; ST.t = 0; ST.tw = null;
      if (m === 'calm') { ST.az = 0; ST.r = 0; ST.h = CALM.h; ST.sT = CALM.d / SIZE0; ST.linkDone = stepNow() >= 6; } else { ST.az = IDLE.az; ST.r = IDLE.r; ST.h = IDLE.h; ST.sT = 1; }
    },
    busy: () => (fightOn() || ST.mode === 'brew' || ST.mode === 'link') && (meOn() || PL.carry), // 戰鬥中、演出中：手帳不飛到手上
    save: { keys: ['boss', 'core'], fresh: FRESH, san, fix },
    net: {
      boss: { from: 'host', f: NET_F.boss, recv: m => recvBoss(m) },
      bev: { from: 'host', f: NET_F.bev, recv: m => recvBev(m) },
      hit: { to: 'host', f: NET_F.hit, host: (id, m, pl) => hostHit(id, m, pl) },
      ouch: { to: 'host', f: NET_F.ouch, host: (id, m) => hostOuch(id, m) },
      sbell: { to: 'host', f: NET_F.sbell, host: (id, m, pl) => hostBell(id, m, pl) },
    },
    api: {
      active: () => fightOn() || ST.mode === 'link',                     // 戰鬥中（召喚、打、換階段、暫停）或放晴／接橋演出中（任務模組等演完才推 st）
      beaten: () => !!(S.sky && S.sky.boss && S.sky.boss.done),          // 放晴過
      mode: () => ST.mode, phase: () => ST.ph, streaks: () => [ST.hp, ST.hm],
      onPlat: (x, y, z) => onPlat(x, y, z),
    },
    ui: { set: () => ({ comp: S.sky ? S.sky.boss.comp : 0 }) },
    cmd: { comp: a => { const v = cl(Math.round(+a) || 0, 0, 2); if (S.sky) { S.sky.boss.comp = v; save(); try { ui('pause'); } catch (e) { } } } }, // 陪伴模式設定：0 自動、1 一直開、2 不要（筆記本設定欄）
    dev: {
      // isleDev('boss', n)：n＝0～2（第幾階段，0 起算）。不在風暴台就先用雲殼傳送到台心南 2 m（面向北、抬頭），然後直接開打（K-1：3 s 內）
      boss(n) {
        const ph = cl(Math.round(+n) || 0, 0, 2);
        const go = () => { if (fightOn()) rest('dev'); summon(true); ST.ph = ph; ST.phMax = ph; ST.s = PHS[ph].d / SIZE0; ST.az = 0; ST.r = 27; ST.h = 11; ST.tw = null; fightBegin(ph); };
        const tp = k => { if (isleFlash('sky', 'tp', () => { isleTpTo(PLAT.cx, PLAT.cz + 2, PLAT.y, 0); P.pitch = .3; ISLE.cur = 'S'; go(); })) return; if (k > 0) setTimeout(() => tp(k - 1), 120); }; // 別的雲殼傳送還在跑：等它跑完再試（最多約 2.4 s）
        if (meOn()) { isleTpTo(PLAT.cx, PLAT.cz + 2, PLAT.y, 0); P.pitch = .3; go(); } else tp(20); // 已經在台上：直接走到台心（同一個模式，不用雲殼）
        return ph;
      },
      bwin() { if (!fightOn()) { summon(true); fightBegin(2); } PL.noHit = false; ST.ph = 2; setMode('fight'); ST.lost = false; ST.exOn = true; ST.hp = 1; return applyCore(); }, // 直接放晴（不給沒破泡泡的彩蛋）
      bossHit(p = 1) { return tgCore({ p: +p, pos: TG.core.c, dir: R.v[0].set(0, 0, -1) }); },   // 主控台：模擬一支打到核心的箭（弓還沒好時測）
      bossMini(i = 0) { return tgMini(cl(+i || 0, 0, 2), { p: 1 }); },
      bossLog: () => ST.fights.slice(),                                                            // 每一場：時長、每階段秒數、被打中、被接住、打中核心、彈開（K-3）
      bossTg: () => ({ core: TG.core ? [TG.core.c.x, TG.core.c.y, TG.core.c.z, TG.core.r] : null, minis: TG.minis.map(t => [t.c.x, t.c.y, t.c.z, t.r]) }), // 弓的靶現在在哪（[x, y, z, r]；r 0＝現在打不到）：整合測試用 isleDev('bow', 'shoot', …) 真的射
      bossSt: () => ({ mode: ST.mode, ph: ST.ph, hp: ST.hp, hm: ST.hm, cy: ST.cy, ct: +ST.ct.toFixed(2), sub: ST.sub, ex: ST.exOn, exK: +ST.exK.toFixed(2), comp: ST.comp, lost: ST.lost, az: +ST.az.toFixed(1), r: +ST.r.toFixed(1), h: +ST.h.toFixed(1), bub: PL.b, carry: PL.carry, on: PL.on, rains: RAINS.filter(d => d.on).length, bolts: BOLTS.filter(b => b.on).length, minis: miniMask(), gust: ST.gustOn, reg: TG.reg, lastHit: ST.lastHit, save: S.sky && Object.assign({ core: S.sky.core }, S.sky.boss) }),
      shots: { storm: [PLAT.cx, PLAT.cz + 5, PLAT.y, 0, .34], stormBell: [BELL.x - 1.5, BELL.z + 2.2, PLAT.y, -.6, .05] }, // ISLE.dev.shot('storm')：台心南 5 m 往北仰望風暴王
    },
    pure: { streaksFor, exLen, inGap, wallFix, hitCheck, boltSpots, azOf, san, fix, FRESH, NET_F, PLAT, WALL },
  });
})();

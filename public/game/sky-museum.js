'use strict';
/* ============================================================
   第 5 堂空島：A7b 博物館與典禮（sky-museum.js）。月光之巔的夢想捏捏博物館每一階段長出來的建築（看見才演）、展台 9 格、照片牆、留言簿、
   參觀者與收藏家、每週輪展、夜晚（月亮、島上的燈、流星許願）、月光祭＝開館典禮（剪綵、大合照）、和 story.js 第三幕／DREAM 的銜接、多人社交。
   設計出處：docs/lesson5-impl-plan.md（A14、A15、A20、2.14、2.15 sign／cut、2.16、2.18 情境 ④⑤、4.2 Q-5～Q-9）、drafts/quest.md 6.7～6.10、7.1～7.12。
   主線步數 S.sky.st 只有 sky-quest.js 能寫：這裡只讀 st，典禮結束呼叫 quest.api.advance(8)。

   設計：
   - 建築的「單位」（UNITS，共 55 個）：地基 1、牆 10 圈（每 80 粉絲一圈）、展廳 1、拱肋 1、珍珠板 40 片（累積營收每 ¥1,000 一片）、穹頂 1、開館 1。
     條件一到（unitTarget：看 st、S.fans、S.earned）就算「可以長」，但要等玩家看見工地才演（quest.md 6.7.1）：站上月光之巔頂台（腳 y > 205）、
     工地在 60 m 內、在畫面中央 80% 以內、沒開介面、不在搭乘。開始演之後轉開視線照樣演完（排著的單位依序演）；減少動態時直接就位（仍然等看見）。
     演到第幾個單位存在 S.sky.sh（0～55，整數）；重新整理照 sh 放好，sh 以後的照樣等看見。還沒看見時每 20 s 從工地傳來敲打聲，第一次再加一朵想法雲。
   - 外殼（地板、牆、窗、拱門、台座、照片牆框、帆布屋頂、拱肋、珍珠板、月光細條、天窗、招牌、布旗、講台、展櫃、海報板、月光台、鷹架、木樁、木箱、
     各座橋與登頂石階的小燈）全部合成 1 個網格、1 種材質（著色器 isleMus）。每個零件帶頂點屬性 aK＝(第幾個單位出現, 第幾個單位拿掉, 同一單位裡的先後, 發光)：
     uShow（＝演到哪裡的浮點數）經過那個單位時零件從下面 2.5 m 升上來、拿掉的零件沉下去；還沒輪到的頂點收成一點（不畫）。
     零件依「出現的單位」排序，drawRange 只畫到目前演到的單位（三角形數字照實際算）。發光＝頂點色 × aK.w × uDome（開館典禮時 0→1）× 夜晚，
     橋燈（aK.w > 1）只乘夜晚 NIGHT_U；不加光源、不另開發光材質。
   - 世界模組（sky-world.js）原本在月光之巔 L1 放了一座固定的工地（地基、半截圓牆、鷹架、穹頂骨架）：這個模組登記了就不建那幾樣（塔吊、舊工棚、
     材料架、月光草地照舊歸世界）。地板是一塊走得上去的表面（isleSurface，中間平、外緣 6.5～8.6 m 順著地形接下去，跨得上）；
     牆、台座、講台、展櫃、月光台、鷹架、木箱都有碰撞（isleCol），還沒長出來的把高度範圍設成碰不到（yr＝[1e9, 1e9]），長出來才打開。
   - 圓廳裡面（展品、名牌、照片牆、感謝名牌）只在人站在圓廳裡（離中心 < 9.5 m、腳 y > 205）時畫（Q-5「圓廳外不畫內部」）。
     展品 9 件合成 1 個網格（果凍本體＋裝飾零件，頂點色，作品換了才重建）；字（名牌、照片牆、感謝名牌、招牌、輪展海報、留言簿書頁）
     畫在一張圖集畫布上（一般 1024²、LOW 512²，手寫字型 "Slime Hand"），圓廳裡、圓廳外各 1 個網格。招牌是貼在牆上的固定平面（不轉向鏡頭）。
   - 展台：對著台座按 E → openGui('isleMus')（face 模式，鏡頭推近台座；介面 IslePages.tsx 的 IsleMus，資料 museum:mus、指令 museum:mus:put／take）。
     作品從庫存拿走、不會被賣掉（S.sky.mus 9 格固定位置，0～7 台座、8 月光台＝開館後）；展出的作品照地面展示場的速率漲粉絲（開館後 ×1.5、本週主題 ×2）。
   - 照片牆（12 格，S.sky.ph＝已經貼上的格）：里程碑達成後，人在圓廳裡看著照片牆時一張一張貼上。
   - 留言簿：門廊的講台，按 E 翻開自己的留言簿（openGui('isleBook')，資料 museum:book）。8 句固定句子；替朋友簽名在簿子裡點（museum:book:sign），
     送 isle 小類 sign；居民參觀者每天自動簽 1 筆、開館那天每位賓客各簽 1 筆。
   - 月光祭＝開館典禮（S.sky.fest：0 還沒、1 等那一天、2 祭典中、3 結束）：步 7 完成而且第二幕開過花（S.moon.b）→ fest 1、同一刻決定賓客（聊過 ≥ 3 次的居民，
     不夠就補小宇、安娜、小芸；陳伯伯不上山）；下一次 DN.t 經過 210 s → fest 2。fest 2 的每一夜 DN.t 383～540 s 賓客在剪綵廣場（從月光的光點變回人），
     515 s 前在剪綵位置（離彩帶 ≤ 3.5 m、離圓廳中心 ≥ 14.5 m）按 E 剪綵：22 s 的時間軸（彩帶斷、彩紙、門柱收進地面、月光從月亮那一側落進天窗、
     穹頂亮、招牌與感謝名牌的布掀開、月亮變大、排隊大合照、喀嚓）→ 奶奶的信 PAPERS.fest 被風吹來 → 收進手帳那一刻同時設 S.done、S.dreamSeen＝1、
     fest＝3、quest.api.advance(8)（dreamPump 不會再演一次地面的氣球與 dream 信），舊存檔的地面招牌換回「展示場」（game.js H74 的條件）。
     錯過不扣：515 s 以後賓客說「明晚再剪吧」，540 s 化成光點回去，隔天照樣。
   - 夜晚：月亮 1 張貼片（只在空島模式、第 5 層），每格放在鏡頭＋SUN_D × 560 m（和天空著色器的月亮同方向、蓋在上面），隨眼睛高度變大、
     每夜 DN.t 450 s 最大、典禮時再 ×1.35；有深度測試，島與穹頂會擋住它。島上的流星許願（地面的流星彩蛋在島上不觸發，game.js H32）：
     抬頭 2 s、冷卻 12 s、生成時避開島的包圍球；流星出現到消失後 1.5 s 內對著它按 E（或點它）許願：1 份隨機凝膠寄到雲港信箱（quest.api.mail），
     每天 5 份（S.sky.wish）。開館後夜裡（或月光祭的夜裡）巨樹下的月光落點：站進去按 E，用雲殼送到剪綵廣場（月光接引的簡化版；開館後要拿著月光凝膠）。
   - 參觀者與收藏家（開館後）：白天圓廳裡最多 1 位參觀者（LOW 0）在台座前停下來說一句評語；每天一位收藏家站在留言簿旁，對他按 E 用對話卡交作品
     （只能按數字或點卡，talk.js:9），報酬 addMoney(2 × fair)（累積營收跟著加）、粉絲 +5。每週輪展：門廊海報寫主題與符合件數，
     8 座台座有 ≥ 6 件符合就蓋章、外牆 8 條布旗換那個主題的顏色；海報按 E 可以換成還沒蓋過章的主題。
   - 人：賓客、參觀者、收藏家都是城市居民（NPC_DEF），npcMesh 的零件合成 1 個網格（每位 1 次繪製；不走路擺腿，走路時身體上下晃）。
   - 多人：sign（替朋友簽名）、cut（一起剪綵：收到的人自己也符合條件就同一刻開始）；朋友在你的圓廳裡累計 30 s → 你的粉絲 +3（同一位一天一次，S.sky.vis）。

   圖層：外殼、展品、圖集、燈籠、光柱、賓客、彩紙 'sky'（4）；月亮、流星 'heaven'（5）；巨樹下的月光圈在地面（0）。
   效能（2.18，A7 的配額）：平常 外殼 1＋圖集（外）1＋月亮 1（夜裡）；圓廳裡 再加 圖集（內）1、展品 1、月光台的光柱 1（夜裡）、參觀者 ≤ 1；
     情境 ④（剪綵廣場夜裡）＝外殼 1、圖集 1、月亮 1、燈籠 1、光柱 1、光暈 1、彩紙 1、門柱 1、三腳架 1、賓客 6（LOW 3）＝15（LOW 12）。
     外殼約 4,300 個三角形（LOW 約 2,600），賓客每位約 1,200（LOW 約 700）。粒子 120（LOW 30）。新程式 1 個（isleMus，開機暖機）。
   掛勾：isleModule('museum', { order: 75, build, late, step, env, draw, refresh, save, net, ui, cmd, dev, api, objective })。
   ============================================================ */
(() => {
  /* ---------- 常數 ---------- */
  const C = { x: 2.0, z: -33.6 };      // 圓廳中心（世界公尺；quest.md 6.7.2、ISLE_MAP.deco.M.site）
  const MU = { r: 8, r0: 7.8, r1: 8.2, ring: .6, rings: 10, door: 306, doorW: 2.4, doorH: 3.0, ped: 5.5, pedAz: 328.5, flat: 6.5, rim: 8.6, sky: 1.25 }; // 圓廳：半徑、牆內外緣、每圈牆高、圈數、入口方位（°）、門寬、門高、台座半徑、第一座台座方位、地板平的半徑、地板外緣（m）、天窗半徑（6.7.2、6.7.3）
  const EYE = 1.62;                    // 眼睛離腳（game.js 的眼高）
  const PLAZA = { r: 16.1, y: 210.4 }; // 剪綵廣場中心（軸座標 r）與腳的高度（M3 (−11.0, −43.1, 210.4)、ISLE_MAP.isles.M.safe）
  const RIB = { r: 13.0, w: 1.2, cutMin: 14.5, cutR: 3.5 }; // 彩帶門：離中心 13 m、門柱在 s ±1.2；剪綵的人要離中心 ≥ 14.5 m、離彩帶 ≤ 3.5 m（6.8.4：月亮才不會被穹頂擋掉）
  const BOOK = [9.5, 2.2], CASE = [9.5, -2.2], POSTER_AZ = 326, TRIPOD = [18.8, 1.0]; // 門廊的留言簿、朋友的展櫃、輪展海報（外牆方位）、三腳架相機（軸座標 r, s；6.7.2）
  const PHOTO_AZ = 126, CREDIT_AZ = 171, // 平的照片牆（3.85 m）、感謝名牌（1.7 m）離弧形內牆 0.36／0.14 m，整片才在牆前面
        WIN_AZ = [351, 36, 81, 216, 261]; // 照片牆、感謝名牌、5 扇窗在內牆的方位（6.7.2）
  const GUEST_RS = [[15.3, 3.1], [15.3, -3.1], [14.1, 3.5], [14.1, -3.5], [16.6, 2.7], [16.6, -2.7]]; // 賓客站位（軸座標；6.8.4 表）
  const LINE_S = [-.8, .8, -1.6, 1.6, -2.4, 2.4], LINE_R = 11.5; // 大合照的一排：r 11.5、s ±0.8／±1.6／±2.4（6.8.4 第 14 s）
  const FEST = { start: 210, lant: 365, up: 383, cutEnd: 515, leave: 540 }; // 月光祭的時間表（DN.t 秒；6.8.2）：開始、燈籠升空、賓客到廣場、最後可以剪綵、賓客回去
  const CUT_T = { posts: 1, beam: 2, dome: 6, moon0: 6, moon1: 16, line: 14, beep: 17, snap: 20, letter: 22 }; // 剪綵時間軸（秒；6.8.4 表）
  const MOON = { d: 560, deg: 6, near: [100, 210], hi: .25, night: .2, fest: 1.35 }; // 月亮：放在多遠（m，far 700 內）、角直徑（°）、隨眼睛高度變大的範圍與倍率、每夜 450 s 最大 +20%、典禮再 ×1.35（7.1.1）
  const WISH = { look: 2, cd: 12, fly: 1.1, win: 1.5, max: 5, d: 260, pitch: .5, w: [['cloud', 3], ['chime', 3], ['rainbow', 2], ['moonl', 2]] }; // 流星：抬頭幾秒、冷卻、劃過幾秒、消失後還能許願幾秒、每天上限、畫在多遠、抬頭角（rad）、隨機凝膠的權重（7.2）
  const SEE = { y: 205, d: 60, box: .8, knock: 20 }; // 看見工地：腳 y、3D 距離、畫面中央比例、沒看見時多久敲一次（6.7.1）
  const INSIDE = 9.5;                  // 離中心多近算「在圓廳裡」（m）：畫展品、名牌、照片牆
  const FANS_K = .004, OPEN_K = 1.5, THEME_K = 2; // 展出的粉絲速率（Σ 有效酥脆 × 0.004 /s，game.js:9744）、開館後倍率、本週主題倍率（6.10.1、6.10.5）
  const VIS = { r: 8, t: 30, fans: 3 }; // 朋友在你的圓廳裡（3D 8 m）累計幾秒、給幾個粉絲（7.7）
  const MAX = { book: 24, guests: 6, guestsLow: 3, ph: 12, vis: 7, cracks: 6 }; // 存檔上限：留言簿筆數、賓客、照片牆、今天來過的朋友、展品的裂痕保留幾條（S.sky 塞滿 ≤ 6,000 字）
  const FX_N = 120, FX_N_LOW = 30;     // 彩紙、雲團、光點共用的粒子數（2.18：典禮的彩紙 120／LOW 30）
  const LANT_N = 24, LANT_N_LOW = 12;  // 燈籠環（6.8.2）
  const BOOK_LINES = ['好療癒！', '展品好漂亮', '下次再來', '我也想要一座', '喀滋聲最棒', '月亮好近', '謝謝招待', '一起捏吧']; // 留言簿的 8 句（7.8；不開放自由輸入）
  const NPC12 = ['yun', 'chen', 'zhe', 'mei', 'jie', 'lin', 'yu', 'leo', 'kai', 'wang', 'zhang', 'anna']; // 居民 id（同 game.js NPC_IDS；san 在 game.js:244 讀檔時跑，不能碰後面的常數，所以抄一份）
  const GUEST_FILL = ['yu', 'anna', 'yun']; // 聊過 3 次的居民不到 6 位時，聽到傳聞自己來的（6.8.2）
  // 每週輪展的 6 個主題（6.10.5）：名稱、布旗兩色、哪些種類符合
  const THEMES = [
    { n: '海的顏色', c: ['#38bdf8', '#a5f3fc'], f: s => s.zone === 'coast' && !s.sky },
    { n: '火山的顏色', c: ['#f97316', '#fbbf24'], f: s => s.zone === 'volcano' },
    { n: '雪與冰', c: ['#7dd3fc', '#e0f2fe'], f: s => s.zone === 'snow' },
    { n: '森林與月光', c: ['#86efac', '#c4b5fd'], f: s => s.zone === 'forest' && !s.sky },
    { n: '天上來的', c: ['#c4b5fd', '#f8fafc'], f: s => !!s.sky },
    { n: '夜裡發光', c: ['#818cf8', '#a5f3fc'], f: s => !!s.night },
  ];
  // 收藏家（6.10.4 表；陳伯伯不上山，不排進來）：想要的種類、切法（null＝不限）、最低酥脆、裝飾數、說的話
  const COLLECT = {
    yun: { sp: ['honey', 'coral', 'nightcoral'], cut: 'heart', min: .45, deco: 0, t: '想擺一個花色的捏捏在店門口。', w: '花色的愛心捏捏（B 級以上）' },
    zhe: { sp: ['grass', 'salt'], cut: 'thick', min: .7, deco: 0, t: '要有手感的，放辦公桌。', w: '青草或海鹽的厚塊捏捏（A 級以上）' },
    mei: { sp: ['coral'], cut: 'star', min: .45, deco: 3, t: '粉紅色、亮晶晶的那種！', w: '珊瑚星形捏捏、裝飾 3 個以上' },
    jie: { sp: ['lava', 'charc'], cut: 'thick', min: .45, deco: 0, t: '耐摔一點的，我常常在路上跑。', w: '熔岩或炭火的厚塊捏捏' },
    lin: { sp: ['salt', 'honey'], cut: null, min: .45, deco: 0, t: '給小孩的，不用太貴。', w: '海鹽或蜂蜜捏捏（B 級以上）' },
    yu: { sp: ['cloud'], cut: null, min: .45, deco: 0, t: '會飛的那種史萊姆！', w: '雲朵捏捏' },
    leo: { sp: ['chime'], cut: 'star', min: .7, deco: 0, t: '直播用，要會叮噹響的。', w: '風鈴星形捏捏（A 級以上）' },
    kai: { sp: ['chime', 'frostb'], cut: null, min: .7, deco: 0, t: '我想聽它的聲音寫一首歌。', w: '風鈴或霜鈴捏捏（A 級以上）' },
    wang: { sp: null, rar: 3, cut: null, min: .7, deco: 0, t: '市集的客人最愛稀有的。', w: '稀有度 3 以上的捏捏（A 級以上）' },
    zhang: { sp: ['obsid', 'ember'], cut: 'thick', min: .7, deco: 0, t: '穩重一點的顏色。', w: '黑曜或餘燼熔岩的厚塊捏捏' },
    anna: { sp: ['rainbow'], cut: 'heart', min: .7, deco: 6, t: '帶回國的紀念品！', w: '彩虹愛心捏捏、裝飾 6 個' },
  };
  const COL_ORDER = ['yun', 'zhe', 'mei', 'jie', 'lin', 'yu', 'leo', 'kai', 'wang', 'zhang', 'anna']; // 收藏家輪流的順序（沒收藏過的先來）
  // 照片牆 12 格（6.10.6）：說明與條件（sk＝S.sky）
  const PHOTOS = [
    ['抵達雲港', sk => sk.st >= 1], ['往風鈴島的雲橋', sk => sk.st >= 2], ['通天風柱醒來', sk => sk.st >= 3], ['奶奶的藍圖', sk => !!sk.plan || sk.st >= 4],
    ['地基', sk => sk.st >= 4], ['展廳', sk => sk.st >= 5], ['風暴台放晴', sk => sk.st >= 6], ['穹頂', sk => sk.st >= 7],
    ['開館大合照', sk => sk.fest >= 3], ['第一位收藏家', sk => sk.col.got.length >= 1], ['六個輪展主題', sk => sk.wk.got.length >= 6], ['收藏家名冊集滿', sk => sk.col.got.length >= COL_ORDER.length],
  ];
  // 建築的單位（6.7.3、6.7.4）：need＝st 到這個數字就一定長；partial＝st＝need−1 時看粉絲／營收的門檻
  const UNITS = (() => {
    const u = [{ k: 'base', need: 4, dur: 8 }];
    for (let i = 1; i <= MU.rings; i++) u.push({ k: 'ring', i, need: 5, fans: 80 * i, dur: 2 }); // 粉絲每滿 80 人一圈（GOAL.fans 800 ÷ 10）
    u.push({ k: 'hall', need: 5, dur: 8 }, { k: 'ribs', need: 6, dur: 8 });
    for (let i = 1; i <= 40; i++) u.push({ k: 'pan', i, need: 7, earned: 1000 * i, dur: .4 }); // 累積營收每滿 ¥1,000 一片（GOAL.earned 40,000 ÷ 40）
    u.push({ k: 'dome', need: 7, dur: 8 }, { k: 'open', need: 8, dur: 1.5 });
    return u;
  })();
  const UN = UNITS.length;                                   // 55
  const UI_ = { base: 0, hall: 11, ribs: 12, dome: 53, open: 54 }; // 各單位的索引
  const OFF = 999;
  const MET_TRY = [[0, 0]]; for (let k = 5; k <= 40; k += 5) MET_TRY.push([k, 0], [0, k], [0, -k], [k, k], [k, -k]); // 流星生成方向的候選（往上 pitch°、往旁邊 yaw°）                                            // 「不會拿掉」的單位號

  /* ---------- 純函式（單元測試 scripts/sky-museum.test.mjs 用） ---------- */
  // 條件到哪個單位了（前面連續成立的單位數）。fest ≥ 3（開過館）視同 st 8
  function unitTarget(st, fans, earned, fest) {
    st = Math.max(+st || 0, fest >= 3 ? 8 : 0); fans = +fans || 0; earned = +earned || 0; let n = 0;
    for (const u of UNITS) { const ok = st >= u.need || (st === u.need - 1 && ((u.fans && fans >= u.fans) || (u.earned && earned >= u.earned))); if (!ok) break; n++; }
    return n;
  }
  // 博物館蓋到哪（api.stage）：0 沒有、1 地基、2 展廳、3 穹頂、4 開館（看主線的真相 st，不看演出）
  const stageOf = (st, fest) => (st >= 8 || fest >= 3) ? 4 : st >= 7 ? 3 : st >= 5 ? 2 : st >= 4 ? 1 : 0;
  // 賓客名單：聊過 ≥ 3 次的居民（陳伯伯不上山），依次數由多到少；不夠就補小宇、安娜、小芸（6.8.2）
  function pickGuests(npc) {
    const n = id => (npc && npc[id] && +npc[id].n) || 0;
    const out = NPC12.filter(id => id !== 'chen' && n(id) >= 3).sort((a, b) => n(b) - n(a)).slice(0, MAX.guests);
    for (const id of GUEST_FILL) if (out.length < MAX.guests && !out.includes(id)) out.push(id);
    return out;
  }
  // 收藏家要不要這件（sp：SP 表）
  function colWants(w, p, sp) {
    if (!w || !p || !sp) return false;
    if (w.sp ? !w.sp.includes(p.sp) : !(sp.rar >= (w.rar || 1))) return false;
    if (w.cut && p.cut !== w.cut) return false;
    if ((+p.crisp || 0) < w.min - 1e-9) return false;
    return (Array.isArray(p.deco) ? p.deco.length : 0) >= (w.deco || 0);
  }
  // 今天輪到誰：沒收藏過的先來；全部收過就照日子輪
  function colPick(got, day) { const left = COL_ORDER.filter(id => !got.includes(id)); return left.length ? left[0] : COL_ORDER[day % COL_ORDER.length]; }
  // 本週主題：預設 weekNo % 6；蓋過章的換成第一個還沒蓋過的
  function themeDefault(week, got) { const k = week % THEMES.length; if (!got.includes(k)) return k; const f = THEMES.findIndex((_, i) => !got.includes(i)); return f < 0 ? k : f; }
  // 依權重挑一種凝膠（r：0～1）
  function wishPick(r) { const tot = WISH.w.reduce((a, w) => a + w[1], 0); let x = r * tot; for (const [sp, w] of WISH.w) { if ((x -= w) < 0) return sp; } return WISH.w[WISH.w.length - 1][0]; }
  // 射線（o 起點、d 單位方向、L 長度）有沒有穿過球（c 中心、r 半徑）
  function rayHitsSphere(ox, oy, oz, dx, dy, dz, L, cx, cy, cz, r) {
    const px = cx - ox, py = cy - oy, pz = cz - oz, t = Math.max(0, Math.min(L, px * dx + py * dy + pz * dz)), qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
    return qx * qx + qy * qy + qz * qz < r * r;
  }
  // 存檔清洗（計畫書 2.14；game.js:244 讀檔時跑：只用這個檔案的常數與 ctx，不碰 OWN／PAPERS／nStr／localDay／W）
  function san(o, c) {
    const s = c.s || {}, int = (v, a, b) => c.int(v, a, b, a), ids = new Set();
    for (const k of ['stock', 'web', 'show']) for (const p of (Array.isArray(s[k]) ? s[k] : [])) if (p && isFinite(+p.id)) ids.add(Math.floor(+p.id));
    let maxId = 0;
    const mus = []; const m0 = Array.isArray(o.mus) ? o.mus : [];
    for (let i = 0; i < 9; i++) { // 9 格固定位置：壞的那一格放 null，不往前擠（月光台的作品不會跑到台座上）
      let p = m0[i]; if (!p || !c.okP(p)) { mus.push(null); continue; }
      try { p = c.fixP(Object.assign({}, p)); } catch (e) { mus.push(null); continue; } // 複製一份再修（同一個物件放在兩格時不互相改到 id）
      if (!p || typeof p !== 'object') { mus.push(null); continue; }
      p.id = Math.floor(+p.id); if (Array.isArray(p.cracks)) p.cracks = p.cracks.slice(-MAX.cracks);
      if (p.t != null) { const t = Math.floor(+p.t); if (isFinite(t) && t > 0 && t < 1e14) p.t = t; else delete p.t; }
      if (ids.has(p.id) || !(p.id >= 0)) p.id = -1; else ids.add(p.id);
      maxId = Math.max(maxId, p.id); mus.push(p);
    }
    if (mus.some(p => p && p.id < 0) || maxId >= (+s.nextId || 0)) { // 撞號的作品發新號（和 game.js:186 一樣）；nextId 一定比所有作品大
      s.nextId = Math.max(Math.floor(+s.nextId) || 1, maxId + 1); for (const p of mus) if (p && p.id < 0) p.id = s.nextId++;
    }
    const col = c.obj(o.col), wk = c.obj(o.wk), wish = c.obj(o.wish), vis = c.obj(o.vis), ph0 = c.arr(o.ph, 40);
    const book = c.arr(o.book, 200).filter(e => e && typeof e === 'object').map(e => {
      const n = c.str(e.n, 12), cc = c.col(e.c), r = NPC12.includes(e.r) ? e.r : '';
      return n && cc ? Object.assign({ n, c: cc, w: int(e.w, 0, 7), d: c.day(e.d) }, r ? { r } : {}) : null;
    }).filter(Boolean).slice(-MAX.book);
    const pho = c.obj(o.photo);
    const photo = o.photo && isFinite(+pho.t) && +pho.t > 0 && Array.isArray(pho.g) && Array.isArray(pho.f)
      ? { t: Math.floor(Math.min(+pho.t, 1e14)), g: [...new Set(pho.g.filter(id => NPC12.includes(id)))].slice(0, MAX.guests), f: pho.f.filter(f => f && c.col(f.c)).slice(0, 7).map(f => ({ c: c.col(f.c), n: c.str(f.n, 2) })) } : null;
    return {
      fest: int(o.fest, 0, 3), gUp: int(o.gUp, 0, 1),
      guests: [...new Set(c.arr(o.guests, 20).filter(id => NPC12.includes(id)))].slice(0, MAX.guests),
      mus, ph: [...new Set(ph0.map(v => Math.round(+v)).filter(v => v >= 1 && v <= MAX.ph))].slice(0, MAX.ph),
      book,
      col: { d: c.day(col.d), who: COL_ORDER.includes(col.who) ? col.who : '', done: int(col.done, 0, 1), got: [...new Set(c.arr(col.got, 30).filter(id => COL_ORDER.includes(id)))].slice(0, COL_ORDER.length) },
      wk: { w: c.day(wk.w), k: int(wk.k, 0, THEMES.length - 1), s: int(wk.s, 0, 1), got: [...new Set(c.arr(wk.got, 20).map(v => Math.round(+v)).filter(v => v >= 0 && v < THEMES.length))] },
      wish: { d: c.day(wish.d), n: int(wish.n, 0, WISH.max) },
      vis: { d: c.day(vis.d), ids: [...new Set(c.arr(vis.ids, 20).map(v => c.str(v, 20)).filter(Boolean))].slice(0, MAX.vis) },
      sh: int(o.sh, 0, UN), photo,
    };
  }
  // 跨欄位修正（2.14）：st === 8 → fest 3；st < 7 → fest 0、沒有賓客；fest < 3 → 沒有大合照；演到的單位不超過條件
  function fix(sky, c) {
    const st = +sky.st || 0;
    if (st >= 8) sky.fest = 3; else if (st < 7) sky.fest = 0;
    if (!sky.fest) sky.guests = [];
    if (sky.fest !== 2) sky.gUp = 0;
    if (sky.fest < 3) sky.photo = null;
    const s = (c && c.s) || {};
    sky.sh = Math.min(sky.sh || 0, unitTarget(st, s.fans, s.earned, sky.fest));
  }
  const fresh = () => ({ fest: 0, gUp: 0, guests: [], mus: [null, null, null, null, null, null, null, null, null], ph: [], book: [], col: { d: 0, who: '', done: 0, got: [] }, wk: { w: 0, k: 0, s: 0, got: [] }, wish: { d: 0, n: 0 }, vis: { d: 0, ids: [] }, sh: 0, photo: null });
  const KEYS = Object.keys(fresh());

  /* ---------- 狀態 ---------- */
  const MS = {
    built: false, Y0: 210.4, YF: 210.6, YD: 216.6, wallBot: 210, vis: null, // 地形高度、地板高度、穹頂球心高度、牆底
    show: 0, tgt: 0, playing: false, seeing: false, knockT: 0, hinted: false, sec: 0, stOpen: -1, wkSig: '',
    shell: null, geo: null, offs: null, U: { show: { value: 0 }, dome: { value: 0 } }, mat: null,
    inside: false, near: false, near2: false, dirty: false, at: null, signed: new Set(), cols: {}, floorOn: false, colN: -1,
    exM: null, exSig: '', atIn: null, atOut: null, atTex: null, atCv: null, atDirty: true, atSig: '', fontOk: false,
    moon: null, moonK: 1, met: null, wishIt: null, wishHit: null, look: 0, cd: 0, mt: -1, mb: null, wishFull: 0,
    lant: null, pillar: null, halo: null, fx: null, rib: null, ribIt: null, tri: null, flash: null,
    peds: [], bookIt: null, posterIt: null, colIt: null, liftIt: null, lift: null,
    npc: new Map(), act: [], gUp: 0, gK: 0, lastT: -1, barkT: 0, visT: new Map(), bookDay: -1, visitor: null, colBark: 0,
    phT: 0, sumC: 0, sumK: 0,
  };
  const CER = { on: false, t: 0, done: 0, src: '', letter: 0 };
  const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), M1 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const D2R = Math.PI / 180;
  const azX = (az, r) => C.x + Math.sin(az * D2R) * r, azZ = (az, r) => C.z - Math.cos(az * D2R) * r; // 方位角（0＝北，順時針）→ 世界座標
  const rsX = (r, s) => C.x + Math.sin(MU.door * D2R) * r + Math.sin(36 * D2R) * s, rsZ = (r, s) => C.z - Math.cos(MU.door * D2R) * r - Math.cos(36 * D2R) * s; // 軸座標 (r 沿 306°、s 沿 36°)
  const vis = (x, z) => { try { return MS.vis ? MS.vis(x, z) : ISLE_MAP.isles.M.y; } catch (e) { return ISLE_MAP.isles.M.y; } };
  const yawAz = az => -az * D2R;          // 面向方位 az 時的 P.yaw
  const rotAz = az => Math.PI - az * D2R; // 物件的 +z 朝方位 az 時的 rotation.y
  const sk = () => S.sky;
  const think = t => { try { if (typeof SELF !== 'undefined') bark(SELF, t); } catch (e) { } };
  const snd = f => { try { if (!S.sound) return; const ac = audio(); f(ac, ac.currentTime); } catch (e) { } };
  const dist3 = (x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c);
  const qApi = () => (ISLE.mod.quest && ISLE.mod.quest.api) || {};
  const devOk = () => { try { return isDev(); } catch (e) { return false; } };
  const plazaX = () => rsX(PLAZA.r, 0), plazaZ = () => rsZ(PLAZA.r, 0);

  /* ---------- 外殼的幾何：零件依「出現的單位」分桶 ---------- */
  const COL = {};
  const col = h => COL[h] || (COL[h] = new THREE.Color(h));
  function GB() { return { p: [], c: [], k: [] }; }
  let BKT = null; // 桶：index＝出現的單位＋1（−1＝一開始就有）
  const bk = kin => BKT[kin + 1] || (BKT[kin + 1] = GB());
  function vtx(B, x, y, z, c, K) { B.p.push(x, y, z); B.c.push(c.r, c.g, c.b); B.k.push(K[0], K[1], K[2], K[3]); }
  function tri(c, K, a, b, d) { const B = bk(K[0]); vtx(B, a[0], a[1], a[2], c, K); vtx(B, b[0], b[1], b[2], c, K); vtx(B, d[0], d[1], d[2], c, K); }
  function quad(c, K, a, b, d, e) { tri(c, K, a, b, d); tri(c, K, a, d, e); }
  function part(geo, hex, m, K) { // 一個 three 幾何（套矩陣）放進那個單位的桶
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m);
    const a = g.attributes.position.array, c = col(hex), B = bk(K[0]); for (let i = 0; i < a.length; i += 3) vtx(B, a[i], a[i + 1], a[i + 2], c, K); g.dispose();
  }
  const P3 = (az, r, y) => [azX(az, r), y, azZ(az, r)];
  // 一段圓弧牆（外、內、頂；ends＝兩端要不要封口）
  function wallSeg(a0, a1, r0, r1, y0, y1, hex, K, ends) {
    const c = col(hex);
    quad(c, K, P3(a0, r1, y0), P3(a1, r1, y0), P3(a1, r1, y1), P3(a0, r1, y1));
    quad(c, K, P3(a1, r0, y0), P3(a0, r0, y0), P3(a0, r0, y1), P3(a1, r0, y1));
    quad(c, K, P3(a0, r0, y1), P3(a0, r1, y1), P3(a1, r1, y1), P3(a1, r0, y1));
    if (ends & 1) quad(c, K, P3(a0, r0, y0), P3(a0, r1, y0), P3(a0, r1, y1), P3(a0, r0, y1));
    if (ends & 2) quad(c, K, P3(a1, r1, y0), P3(a1, r0, y0), P3(a1, r0, y1), P3(a1, r1, y1));
  }
  // 從 a 到 b 的方管（截面 w × w）
  function beam(a, b, w, hex, K) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
    V1.set(dx / L, dy / L, dz / L); Q1.setFromUnitVectors(UPV, V1);
    part(GEO.box, hex, M1.compose(V2.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Q1, V3.set(w, L, w)), K);
  }
  const GEO = {};
  const E1 = new THREE.Euler(), Q2 = new THREE.Quaternion();
  const BOXM = (x, y, z, ry, sx, sy, sz, rx = 0) => new THREE.Matrix4().compose(V2.set(x, y, z), Q2.setFromEuler(E1.set(rx, ry, 0, 'YXZ')), V3.set(sx, sy, sz)); // 先繞自己的 x 軸仰（rx），再轉朝向（ry）
  // 圓頂上（方位 az、仰角 e）那一點：球心 (C, YD)、半徑 R
  const DP = (az, e, R) => [azX(az, Math.cos(e) * R), MS.YD + Math.sin(e) * R, azZ(az, Math.cos(e) * R)];
  const RIB_AZ = i => (MU.pedAz + 22.5 + 45 * i) % 360; // 8 根拱肋在台座之間（351°、36°、…、306°）
  const E_MAX = Math.acos(MU.sky / MU.r);                 // 拱肋到天窗邊的仰角（rad，約 81°）
  // 地板高度：中間平（YF），6.5～8.6 m 順著地形接下去（跨得上：坡度 ≤ 0.5）
  function floorY(x, z) {
    const r = Math.hypot(x - C.x, z - C.z); if (r > MU.rim + .05) return null;
    if (r <= MU.flat) return MS.YF; const k = sm(MU.flat, MU.rim, r); return MS.YF + (vis(x, z) + .08 - MS.YF) * k;
  }

  function buildShell() {
    BKT = []; const L = LOW, Y = MS.YF, NW = L ? 20 : 32, gapD = MU.doorW / 2 / MU.r / D2R; // 牆一圈幾段、門的半角（°）
    // 步 3：奶奶的木樁一圈（地基長出來時拿掉）
    for (let i = 0; i < 8; i++) {
      const a = MU.pedAz + 45 * i, x = azX(a, MU.r), z = azZ(a, MU.r), y = vis(x, z), K = [-1, UI_.base, i / 8, 0];
      part(GEO.box, '#8b6544', BOXM(x, y + .4, z, 0, .1, .95, .1), K);
      const b = MU.pedAz + 45 * (i + 1), x2 = azX(b, MU.r), z2 = azZ(b, MU.r); beam([x, y + .75, z], [x2, vis(x2, z2) + .75, z2], .025, '#d6c49a', K);
    }
    // 地基（單位 0）：石頭地板、8 個台座底、鷹架、木箱堆
    { const K = r => [UI_.base, OFF, r, 0], N = L ? 16 : 24, RR = [0, 2.2, 4.4, MU.flat, 7.6, MU.rim];
      for (let j = 0; j < N; j++) { const a0 = j / N * 360, a1 = (j + 1) / N * 360;
        for (let q = 0; q < RR.length - 1; q++) {
          const p = (a, r) => { const x = azX(a, r), z = azZ(a, r); return [x, floorY(x, z) ?? Y, z]; }, hex = (j + q) % 2 ? '#ece8f2' : '#e3dded';
          if (q === 0) tri(col(hex), K(0), p(a0, 0), p(a1, RR[1]), p(a0, RR[1])); else quad(col(hex), K(q / 6), p(a0, RR[q]), p(a1, RR[q]), p(a1, RR[q + 1]), p(a0, RR[q + 1]));
        }
        const xa = azX(a0, MU.rim), za = azZ(a0, MU.rim), xb = azX(a1, MU.rim), zb = azZ(a1, MU.rim);
        quad(col('#d4cde0'), K(.8), [xa, floorY(xa, za) - .01, za], [xb, floorY(xb, zb) - .01, zb], [xb, vis(xb, zb) - .3, zb], [xa, vis(xa, za) - .3, za]); // 外緣的側面
      }
      for (let i = 0; i < 8; i++) { const a = MU.pedAz + 45 * i; part(GEO.cyl(L ? 6 : 10), '#d8d0e3', M4(azX(a, MU.ped), Y + .15, azZ(a, MU.ped), 0, 0, 0, .5, .3, .5), K(.3 + i / 16)); }
      const SC = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5], sr = 9.0; // 鷹架：圓牆外一圈 8 根（避開入口）、兩層橫桿、上層木板；穹頂完成時拿掉
      SC.forEach((a, i) => { const x = azX(a, sr), z = azZ(a, sr), y = vis(x, z), K2 = [UI_.base, UI_.dome, .4 + i / 20, 0]; part(GEO.box, '#c9b8a0', BOXM(x, y + 3.5, z, 0, .14, 7, .14), K2);
        const b = SC[(i + 1) % 8]; if (i === 6) return; // 入口（292.5°～337.5° 之間）那一段不接橫桿、不鋪木板
        const x2 = azX(b, sr), z2 = azZ(b, sr), y2 = vis(x2, z2);
        for (const h of [2.4, 4.8]) beam([x, y + h, z], [x2, y2 + h, z2], .06, '#b7a68d', K2);
        const mx = (x + x2) / 2, mz = (z + z2) / 2, ln = Math.hypot(x2 - x, z2 - z); part(GEO.box, '#a07850', BOXM(mx, (y + y2) / 2 + 4.9, mz, -Math.atan2(z2 - z, x2 - x), ln, .06, .45), K2); });
      const cx = -15.91, cz = -40.43, cy = vis(cx, cz); // 木箱堆（6.3.4：雲朵貨船吊來的木箱）
      [[0, 0, 1.2, '#c9a46b'], [1.3, .2, 1.0, '#b88f55'], [.5, -1.1, .9, '#d1ad74']].forEach(([dx, dz, s, h], i) => part(GEO.box, h, BOXM(cx + dx, cy + s / 2 - .05, cz + dz, i * .4, s, s, s), K(.6 + i * .05)));
      part(GEO.box, '#b88f55', BOXM(cx + .2, cy + 1.2 + .4, cz + .1, .7, .8, .8, .8), K(.7));
    }
    // 牆 10 圈（單位 1～10）：一段一段沿圓周排上去；前 5 圈留門（2.4 × 3.0 m）
    for (let i = 1; i <= MU.rings; i++) {
      const y0 = i === 1 ? MS.wallBot : Y + MU.ring * (i - 1), y1 = Y + MU.ring * i, door = i <= Math.ceil(MU.doorH / MU.ring), a0 = door ? MU.door + gapD : MU.door, span = door ? 360 - 2 * gapD : 360, n = door ? NW - 1 : NW;
      for (let j = 0; j < n; j++) { const a = a0 + span * j / n, b = a0 + span * (j + 1) / n; wallSeg(a, b, MU.r0, MU.r1, y0, y1, (i + j) % 2 ? '#ece7f3' : '#e2dcec', [i, OFF, j / n, 0], door ? (j === 0 ? 1 : 0) | (j === n - 1 ? 2 : 0) : 0); }
    }
    // 展廳（單位 11）：5 扇拱窗（夜裡發光）、入口拱門、8 座台座與銅牌框、照片牆框、平的帆布屋頂（拱肋合攏時收起）
    { const H = UI_.hall;
      WIN_AZ.forEach((a, i) => { const x = azX(a, MU.r), z = azZ(a, MU.r), K = [H, OFF, .05 + i * .06, .85];
        part(GEO.box, '#bfdcf5', BOXM(x, Y + 1.2 + 1.3, z, rotAz(a), 1.3, 2.6, .5), K); part(GEO.cyl(L ? 6 : 10), '#bfdcf5', BOXM(x, Y + 3.8, z, rotAz(a), .65, .5, .65, Math.PI / 2), K);
        part(GEO.box, '#d6cce4', BOXM(x, Y + 1.15, z, rotAz(a), 1.6, .12, .62), [H, OFF, .05 + i * .06, 0]); });
      for (const s of [-1, 1]) { const a = MU.door + s * (gapD + 1.6); part(GEO.box, '#f3eff8', BOXM(azX(a, MU.r), Y + 1.6, azZ(a, MU.r), rotAz(a), .4, 3.3, .62), [H, OFF, .35, 0]); }
      part(GEO.box, '#f3eff8', BOXM(azX(MU.door, MU.r + .02), Y + 3.2, azZ(MU.door, MU.r + .02), rotAz(MU.door), 3.1, .4, .62), [H, OFF, .4, 0]);
      for (let i = 0; i < 8; i++) { const a = MU.pedAz + 45 * i, x = azX(a, MU.ped), z = azZ(a, MU.ped), K = [H, OFF, .45 + i * .03, 0];
        part(GEO.cyl(L ? 6 : 10), '#f3eef8', M4(x, Y + .65, z, 0, 0, 0, .42, .7, .42), K); part(GEO.cyl(L ? 6 : 10), '#e2d8ee', M4(x, Y + 1.03, z, 0, 0, 0, .48, .06, .48), K);
        const r2 = MU.ped - .43; part(GEO.box, '#b08d57', BOXM(azX(a, r2), Y + .62, azZ(a, r2), rotAz(a + 180), .56, .34, .03, -.35), K); }
      { const a = PHOTO_AZ, r2 = MU.r0 - .36; part(GEO.box, '#8b6544', BOXM(azX(a, r2), Y + 2.2 + 1.01, azZ(a, r2), rotAz(a + 180), 3.85, 2.25, .05), [H, OFF, .7, 0]); }
      { const N = L ? 12 : 16; for (let j = 0; j < N; j++) { const a0 = j / N * 360, a1 = (j + 1) / N * 360, top = MS.YD + .08, mid = MS.YD - .32; // 帆布屋頂：中間下垂 0.4 m
        const p = (a, r, y) => [azX(a, r), y, azZ(a, r)]; tri(col(j % 2 ? '#f4ead7' : '#efe2c8'), [H, UI_.ribs, .9, 0], [C.x, mid, C.z], p(a0, MU.r1 + .1, top), p(a1, MU.r1 + .1, top)); } }
    }
    // 拱肋（單位 12）：8 根從牆頂合攏到天窗
    { const n = L ? 4 : 6, w = .32;
      for (let i = 0; i < 8; i++) { const a = RIB_AZ(i); let prev = null;
        for (let j = 0; j <= n; j++) { const e = E_MAX * j / n, p = DP(a, e, MU.r + .05); if (prev) beam(prev, p, w, '#cfd6e6', [UI_.ribs, OFF, i / 10 + j / n * .2, 0]); prev = p; } }
      part(GEO.torus, '#cfd6e6', M4(C.x, MS.YD + Math.sin(E_MAX) * MU.r, C.z, Math.PI / 2, 0, 0, MU.sky + .1, MU.sky + .1, 1.6), [UI_.ribs, OFF, .9, 0]); // 天窗的圈
    }
    // 珍珠板（單位 13～52）：8 格 × 5 排，由下往上
    { const na = L ? 2 : 3, ne = L ? 1 : 2, R = MU.r - .06;
      for (let idx = 1; idx <= 40; idx++) { const row = Math.floor((idx - 1) / 8), sec = (idx - 1) % 8, A0 = RIB_AZ(sec) + 1.5, A1 = RIB_AZ(sec) + 45 - 1.5, E0 = E_MAX * row / 5, E1 = E_MAX * (row + 1) / 5, K = [UI_.ribs + idx, OFF, 0, .55], hex = (sec + row) % 2 ? '#f3f0fa' : '#ebe5f5', c = col(hex);
        for (let u = 0; u < na; u++) for (let v = 0; v < ne; v++) { const a0 = A0 + (A1 - A0) * u / na, a1 = A0 + (A1 - A0) * (u + 1) / na, e0 = E0 + (E1 - E0) * v / ne, e1 = E0 + (E1 - E0) * (v + 1) / ne;
          quad(c, K, DP(a0, e0, R), DP(a1, e0, R), DP(a1, e1, R), DP(a0, e1, R)); } }
    }
    // 穹頂（單位 53）：拱肋上的月光細條、天窗發光圈、招牌（蓋著布）、感謝名牌（蓋著布）；鷹架同時拿掉
    { const D = UI_.dome, n = L ? 5 : 8;
      for (let i = 0; i < 8; i++) { const a = RIB_AZ(i), c = col('#e0e8ff'), K = [D, OFF, i / 10, 1];
        for (let j = 0; j < n; j++) { const e0 = E_MAX * j / n, e1 = E_MAX * (j + 1) / n, R = MU.r + .24, w = .7; quad(c, K, DP(a - w, e0, R), DP(a + w, e0, R), DP(a + w, e1, R), DP(a - w, e1, R)); } }
      part(GEO.torus, '#e0e8ff', M4(C.x, MS.YD + Math.sin(E_MAX) * MU.r + .12, C.z, Math.PI / 2, 0, 0, MU.sky + .05, MU.sky + .05, 1.2), [D, OFF, .85, 1]);
      const sa = MU.door; part(GEO.box, '#27315a', BOXM(azX(sa, MU.r1 + .06), Y + 5.0, azZ(sa, MU.r1 + .06), rotAz(sa), 2.7, .95, .1), [D, OFF, .5, 0]);
      part(GEO.box, '#f8fafc', BOXM(azX(sa, MU.r1 + .16), Y + 5.0, azZ(sa, MU.r1 + .16), rotAz(sa), 2.9, 1.08, .06), [D, UI_.open, .55, 0]); // 蓋著的白布
      const ca = CREDIT_AZ, r2 = MU.r0 - .14; part(GEO.box, '#b08d57', BOXM(azX(ca, r2), Y + 1.8, azZ(ca, r2), rotAz(ca + 180), 1.7, 1.3, .05), [D, OFF, .6, 0]);
      part(GEO.box, '#f8fafc', BOXM(azX(ca, r2 - .06), Y + 1.8, azZ(ca, r2 - .06), rotAz(ca + 180), 1.85, 1.45, .04), [D, UI_.open, .65, 0]);
    }
    // 開館（單位 54）：外牆 8 條布旗（本週主題蓋過章就換顏色）、留言簿講台、朋友的展櫃、輪展海報板、月光台
    { const O = UI_.open, k = sk() && sk().wk && sk().wk.s ? THEMES[sk().wk.k].c : ['#a5b4fc', '#f9a8d4'];
      for (let i = 0; i < 8; i++) { const a = MU.pedAz + 45 * i; part(GEO.box, k[i % 2], BOXM(azX(a, MU.r1 + .06), Y + 4.3, azZ(a, MU.r1 + .06), rotAz(a), .7, 2.4, .04), [O, OFF, i / 10, 0]); part(GEO.box, '#8b6544', BOXM(azX(a, MU.r1 + .1), Y + 5.55, azZ(a, MU.r1 + .1), rotAz(a), .9, .06, .06), [O, OFF, i / 10, 0]); }
      { const x = rsX(...BOOK), z = rsZ(...BOOK), y = vis(x, z); part(GEO.box, '#8b6544', BOXM(x, y + .5, z, rotAz(MU.door), .14, 1.0, .14), [O, OFF, .3, 0]); part(GEO.box, '#a07850', BOXM(x, y + 1.04, z, rotAz(MU.door), .72, .06, .5, .45), [O, OFF, .35, 0]); }
      { const x = rsX(...CASE), z = rsZ(...CASE), y = vis(x, z), ry = rotAz(MU.door), ux = Math.cos(ry), uz = -Math.sin(ry);
        for (const s of [-1, 1]) part(GEO.box, '#8b6544', BOXM(x + ux * .58 * s, y + .65, z + uz * .58 * s, ry, .05, 1.3, .5), [O, OFF, .4, 0]);
        for (const h of [.05, .5, .95, 1.3]) part(GEO.box, '#a07850', BOXM(x, y + h, z, ry, 1.2, .04, .5), [O, OFF, .42, 0]); }
      { const a = POSTER_AZ; part(GEO.box, '#7c5a3a', BOXM(azX(a, MU.r1 + .04), Y + 1.7, azZ(a, MU.r1 + .04), rotAz(a), 1.15, 1.55, .05), [O, OFF, .5, 0]); }
      part(GEO.cyl(L ? 8 : 14), '#eef0fb', M4(C.x, Y + .5, C.z, 0, 0, 0, .6, 1.0, .6), [O, OFF, .2, 0]);
      part(GEO.torus, '#dfe6ff', M4(C.x, Y + 1.0, C.z, Math.PI / 2, 0, 0, .6, .6, .6), [O, OFF, .25, .9]);
    }
    // 橋與登頂石階的小燈（一開始就有；只放已經通的橋；夜裡亮，7.1.3）
    { const op = isleStOpen(), step = 9; let n = 0;
      for (const b of Object.values(ISLE_MAP.bridges)) { if (b.open > Math.max(op, 1)) continue; const pts = b.pts; let acc = step / 2;
        for (let i = 0; i < pts.length - 1; i++) { const [x0, z0, y0] = pts[i], [x1, z1, y1] = pts[i + 1], Lg = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / Lg, nz = (x1 - x0) / Lg;
          for (; acc < Lg; acc += step) { const t = acc / Lg, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t, s = (n % 2 ? 1 : -1) * (b.w / 2 + .75); n++;
            if (L && n % 2) continue; const lx = x + nx * s, lz = z + nz * s;
            part(GEO.box, '#5b4b3a', BOXM(lx, y + .4, lz, 0, .06, .8, .06), [-1, OFF, 0, 0]); part(GEO.oct, '#ffe2a8', M4(lx, y + .9, lz, 0, 0, 0, .12, .16, .12), [-1, OFF, 0, 2]); }
          acc -= Lg; } }
    }
    // 合成：依桶排好、記下每個桶結束的頂點數（drawRange 用）
    let total = 0; for (let i = 0; i <= UN + 1; i++) total += BKT[i] ? BKT[i].p.length / 3 : 0;
    const pos = new Float32Array(total * 3), cl = new Float32Array(total * 3), kk = new Float32Array(total * 4), offs = new Int32Array(UN + 3); let o = 0;
    for (let i = 0; i <= UN + 1; i++) { const B = BKT[i]; if (B) { pos.set(B.p, o * 3); cl.set(B.c, o * 3); kk.set(B.k, o * 4); o += B.p.length / 3; } offs[i + 1] = o; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setAttribute('aK', new THREE.BufferAttribute(kk, 4)); g.computeVertexNormals(); g.computeBoundingSphere();
    BKT = null;
    if (MS.geo) MS.geo.dispose(); MS.geo = g; MS.offs = offs;
    if (!MS.shell) { MS.shell = new THREE.Mesh(g, MS.mat); MS.shell.name = 'isleMuseum'; MS.shell.frustumCulled = false; MS.shell.receiveShadow = !LOW; isleObj(MS.shell, { layer: 'sky', isle: 'M' }); }
    else MS.shell.geometry = g;
    MS.stOpen = isleStOpen(); MS.wkSig = wkSig(); drawRange();
  }
  const wkSig = () => { const w = sk() && sk().wk; return w && w.s ? 's' + w.k : '-'; };
  function drawRange() { if (!MS.geo || !MS.offs) return; const b = Math.min(UN + 1, Math.ceil(MS.show - 1e-6) + 1); MS.geo.setDrawRange(0, MS.offs[Math.max(0, b)]); MS.U.show.value = MS.show; }
  function shellMat() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .85, metalness: 0, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'isleMus';
    m.onBeforeCompile = sh => {
      sh.uniforms.uShow = MS.U.show; sh.uniforms.uDome = MS.U.dome; sh.uniforms.uNight = NIGHT_U;
      sh.vertexShader = 'attribute vec4 aK;\nuniform float uShow;\nvarying float vGl;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float kIn = clamp((uShow - aK.x - aK.z * .7) / .3, 0., 1.), kOut = clamp((uShow - aK.y - aK.z * .7) / .3, 0., 1.), kk = kIn * (1. - kOut);
        kk = kk * kk * (3. - 2. * kk); transformed.y -= (1. - kk) * 2.5;
        if (kk <= 0.) transformed = vec3(0., -9999., 0.);
        vGl = aK.w;`);
      sh.fragmentShader = 'uniform float uDome, uNight;\nvarying float vGl;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * (vGl > 1.5 ? uNight * 1.6 : vGl * uDome * (.2 + .9 * uNight));`);
    };
    return m;
  }

  /* ---------- 碰撞與地板 ---------- */
  const OFFYR = [1e9, 1e9];
  function colsBuild() {
    const Y = MS.YF, c = MS.cols, gapD = MU.doorW / 2 / MU.r / D2R + 1;
    c.wall = []; for (let a = 0; a < 360; a += 5.5) { const d = Math.abs(((a - MU.door + 540) % 360) - 180); if (d < gapD) continue; c.wall.push(isleCol(azX(a, MU.r), azZ(a, MU.r), .42, ...OFFYR)); } // 牆：每 0.77 m 一根柱子（入口留空）
    c.ped = []; for (let i = 0; i < 8; i++) { const a = MU.pedAz + 45 * i; c.ped.push(isleCol(azX(a, MU.ped), azZ(a, MU.ped), .5, ...OFFYR)); }
    c.moon = [isleCol(C.x, C.z, .65, ...OFFYR)];
    c.porch = [isleCol(rsX(...BOOK), rsZ(...BOOK), .35, ...OFFYR), isleCol(rsX(...CASE), rsZ(...CASE), .45, ...OFFYR), isleCol(rsX(CASE[0], CASE[1] - .4), rsZ(CASE[0], CASE[1] - .4), .3, ...OFFYR), isleCol(rsX(CASE[0], CASE[1] + .4), rsZ(CASE[0], CASE[1] + .4), .3, ...OFFYR)];
    c.scaf = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map(a => isleCol(azX(a, 9), azZ(a, 9), .15, ...OFFYR));
    c.crate = [isleCol(-15.6, -40.4, .9, ...OFFYR)];
    MS.colN = -1; colsSet();
  }
  const yr = (o, on, a, b) => { if (!o) return; if (on) { o.yr = [a, b]; } else o.yr = OFFYR; };
  function colsSet() {
    const n = Math.floor(MS.show + 1e-6); if (n === MS.colN || !MS.cols.wall) return; MS.colN = n;
    const Y = MS.YF, rings = Math.max(0, Math.min(MU.rings, n - 1));
    MS.cols.wall.forEach(o => yr(o, rings > 0, MS.wallBot - .5, Y + rings * MU.ring + .1));
    MS.cols.ped.forEach(o => yr(o, n > UI_.hall, Y - .3, Y + 1.1));
    MS.cols.moon.forEach(o => yr(o, n > UI_.open, Y - .3, Y + 1.0));
    MS.cols.porch.forEach(o => yr(o, n > UI_.open, Y - 1.5, Y + 1.4));
    MS.cols.scaf.forEach(o => yr(o, n >= 1 && n <= UI_.dome, Y - 1.5, Y + 7));
    MS.cols.crate.forEach(o => yr(o, n >= 1, Y - 1.5, Y + 1.8));
    MS.floorOn = n >= 1;
  }

  /* ---------- 展品（圓廳裡；9 件合成 1 個網格） ---------- */
  function jellyGeo(p) {
    const sp = SP[p.sp] || {}, cut = p.cut && CUTS[p.cut], shp = cut && cut.shape; let g;
    if (shp === 'star' || shp === 'heart') {
      const s = new THREE.Shape();
      if (shp === 'star') for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? .48 : 1.05; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      else { s.moveTo(0, -.95); s.bezierCurveTo(.4, -.55, 1.1, -.2, 1.0, .35); s.bezierCurveTo(.92, .85, .25, .95, 0, .5); s.bezierCurveTo(-.25, .95, -.92, .85, -1.0, .35); s.bezierCurveTo(-1.1, -.2, -.4, -.55, 0, -.95); }
      g = new THREE.ExtrudeGeometry(s, { depth: .8, bevelEnabled: true, bevelThickness: .16, bevelSize: .1, bevelSegments: 1, curveSegments: 4 }); g.translate(0, .1, -.4); // 立起來、正面朝圓廳中央：站著看得出星形、愛心（平放的話從側面只看到一塊方塊）
    } else {
      const seg = LOW ? 2 : 3; g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg); const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), cx = Math.max(-.7, Math.min(.7, x)), cy = Math.max(-.7, Math.min(.7, y)), cz = Math.max(-.7, Math.min(.7, z)); let dx = x - cx, dy = y - cy, dz = z - cz; const l = Math.hypot(dx, dy, dz) || 1; a.setXYZ(i, cx + dx / l * .3, cy + dy / l * .3, cz + dz / l * .3); }
      if (p.cut === 'thin') g.scale(1, .55, 1);
    }
    if (g.index) { const g2 = g.toNonIndexed(); g.dispose(); g = g2; } const a = g.attributes.position, n = a.count, cl = new Float32Array(n * 3), c1 = new THREE.Color(sp.color || '#a3e635'), c2 = new THREE.Color(sp.color2 || sp.color || '#a3e635'), t = new THREE.Color(), wh = col('#ffffff');
    for (let i = 0; i < n; i++) { const x = a.getX(i), y = a.getY(i); t.copy(c1).lerp(c2, Math.max(0, Math.min(1, (x + y) / 4 + .5))).lerp(wh, Math.max(0, Math.min(.2, y * .12 + .05))); cl[i * 3] = t.r; cl[i * 3 + 1] = t.g; cl[i * 3 + 2] = t.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
  }
  function exhibitsBuild() {
    const m = sk().mus, sig = m.map(p => p ? p.id + p.sp + (p.cut || '') + (p.deco || []).length : '-').join(); if (sig === MS.exSig && MS.exM) return; MS.exSig = sig;
    const parts = [], Y = MS.YF, S0 = .22;
    m.forEach((p, i) => {
      if (!p || !SP[p.sp]) return; const a = MU.pedAz + 45 * i, x = i < 8 ? azX(a, MU.ped) : C.x, z = i < 8 ? azZ(a, MU.ped) : C.z, y = Y + (i < 8 ? 1.06 : 1.0) + S0 * .95, ry = i < 8 ? rotAz(a + 180) : 0;
      const g = jellyGeo(p); g.applyMatrix4(M4(x, y, z, 0, ry, 0, S0, S0, S0)); parts.push(g);
      for (const d of (p.deco || []).slice(0, 6)) { const dd = DECO[d.k]; if (!dd) continue; const s = .22 * (+d.s || 1) * S0; const gg = GEO.ico.clone(); gg.applyMatrix4(M4(x + (+d.x || 0) * S0, y + (1.0 + .17 * (+d.s || 1)) * S0, z + (+d.z || 0) * S0, 0, 0, 0, s, s, s));
        const nn = gg.attributes.position.count, cl = new Float32Array(nn * 3), c = col(dd.c); for (let k = 0; k < nn; k++) { cl[k * 3] = c.r; cl[k * 3 + 1] = c.g; cl[k * 3 + 2] = c.b; } gg.setAttribute('color', new THREE.BufferAttribute(cl, 3)); parts.push(gg); }
    });
    if (MS.exM) { MS.exM.geometry.dispose(); }
    let n = 0; for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(Math.max(3, n * 3)), cl = new Float32Array(Math.max(3, n * 3)); let o = 0;
    for (const g of parts) { pos.set(g.attributes.position.array, o * 3); cl.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3)); geo.computeVertexNormals(); geo.setDrawRange(0, n);
    if (!MS.exM) { MS.exM = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: 0 })); MS.exM.name = 'isleExhibits'; MS.exM.frustumCulled = false; MS.exM.visible = false; isleObj(MS.exM, { layer: 'sky', isle: 'M' }); }
    else MS.exM.geometry = geo;
    MS.exM.userData.n = n;
    MS.sumC = m.reduce((acc, p) => acc + (p && SP[p.sp] ? effCrisp(p) : 0), 0); MS.atDirty = true;
  }

  /* ---------- 圖集（字）：名牌、照片牆、感謝名牌、招牌、輪展海報、留言簿 ---------- */
  const HAND = '"Slime Hand","LXGW WenKai TC","Kaiti TC","BiauKai",serif';
  const AT = { sign: [0, 0, 512, 160], poster: [512, 0, 256, 352], credits: [768, 0, 256, 192], book: [0, 160, 512, 192], photo: [0, 352, 512, 288], plate: i => i < 8 ? [512 + (i % 2) * 256, 352 + (i >> 1) * 128, 256, 128] : [0, 640, 256, 128] };
  function fitTxt(g, t, x, y, px, maxW, fill, wt) { g.font = (wt || '400') + ' ' + px + 'px ' + HAND; const w = g.measureText(t).width; if (w > maxW) { px = Math.max(8, Math.floor(px * maxW / w)); g.font = (wt || '400') + ' ' + px + 'px ' + HAND; } g.fillStyle = fill; g.fillText(t, x, y); }
  const prodLine = p => { const sp = SP[p.sp], cut = p.cut && CUTS[p.cut]; return (sp ? sp.name.replace('史萊姆', '') : '') + '捏捏' + (cut ? '・' + cut.n : ''); };
  const dateLine = p => { if (!p.t) return '很久以前'; const d = new Date(p.t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
  function atlasDraw() {
    const cv = MS.atCv, g = cv.getContext('2d'), s = cv.width / 1024, sky = sk(); g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle';
    // 招牌
    { const [x, y, w, h] = AT.sign; g.fillStyle = '#27315a'; g.fillRect(x, y, w, h); g.strokeStyle = '#e9c46a'; g.lineWidth = 6; g.strokeRect(x + 8, y + 8, w - 16, h - 16); fitTxt(g, '夢想捏捏博物館', x + w / 2, y + h / 2 + 4, 76, w - 48, '#fde68a', '700'); }
    // 輪展海報
    { const [x, y, w, h] = AT.poster, wk = sky.wk, th = THEMES[wk.k], n = themeCount(wk.k); g.fillStyle = '#fbf6ea'; g.fillRect(x, y, w, h); g.fillStyle = th.c[0]; g.fillRect(x, y, w, 46);
      fitTxt(g, '本週展覽', x + w / 2, y + 25, 30, w - 20, '#1f2937', '700'); fitTxt(g, th.n, x + w / 2, y + 100, 44, w - 24, '#3b2a14', '700'); fitTxt(g, `${n} / 8`, x + w / 2, y + 160, 40, w - 24, n >= 6 ? '#15803d' : '#57534e');
      fitTxt(g, wk.s ? '本週蓋章了！' : '6 件就能蓋章', x + w / 2, y + 205, 24, w - 24, '#6b5a44');
      for (let i = 0; i < THEMES.length; i++) { const cx = x + 38 + (i % 3) * 90, cy = y + 258 + Math.floor(i / 3) * 56; g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); if (wk.got.includes(i)) { g.fillStyle = THEMES[i].c[0]; g.fill(); } g.strokeStyle = '#a8a29e'; g.lineWidth = 3; g.stroke(); } }
    // 感謝名牌
    { const [x, y, w, h] = AT.credits, ids = (sky.photo && sky.photo.g.length ? sky.photo.g : sky.guests).slice(0, 6); g.fillStyle = '#c9a46b'; g.fillRect(x, y, w, h); g.strokeStyle = '#7c5a3a'; g.lineWidth = 6; g.strokeRect(x + 4, y + 4, w - 8, h - 8);
      fitTxt(g, '感謝', x + w / 2, y + 28, 32, w - 20, '#3b2a14', '700'); const names = ids.map(id => (NPC_DEF.find(d => d.id === id) || {}).name).filter(Boolean);
      for (let i = 0; i < names.length; i += 3) fitTxt(g, names.slice(i, i + 3).join('、'), x + w / 2, y + 66 + (i / 3) * 30, 22, w - 20, '#3b2a14');
      fitTxt(g, '奶奶　還有　' + ((typeof NET !== 'undefined' && NET.name) || '你'), x + w / 2, y + 132, 24, w - 20, '#3b2a14'); fitTxt(g, '配樂授權見筆記本的「製作名單」', x + w / 2, y + 168, 14, w - 20, '#5b4b3a'); }
    // 留言簿兩頁（最新 6 筆）
    { const [x, y, w, h] = AT.book, L = sky.book.slice(-6); g.fillStyle = '#f6efdc'; g.fillRect(x, y, w, h); g.fillStyle = '#d6c7a6'; g.fillRect(x + w / 2 - 2, y, 4, h);
      L.forEach((e, i) => { const px = x + (i < 3 ? w / 4 : w * 3 / 4), py = y + 36 + (i % 3) * 58; fitTxt(g, e.n, px, py, 28, w / 2 - 24, e.c || '#3d4863', '700'); fitTxt(g, BOOK_LINES[e.w] || '', px, py + 24, 18, w / 2 - 24, '#57534e'); });
      if (!L.length) fitTxt(g, '還沒有人簽名', x + w / 4, y + h / 2, 22, w / 2 - 20, '#a8a29e'); }
    // 照片牆
    { const [x, y, w, h] = AT.photo; g.fillStyle = '#5b4632'; g.fillRect(x, y, w, h); const cw = w / 4, ch = h / 3;
      for (let i = 0; i < 12; i++) { const cx = x + (i % 4) * cw + 6, cy = y + Math.floor(i / 4) * ch + 6, W2 = cw - 12, H2 = ch - 12;
        if (!sky.ph.includes(i + 1)) { g.strokeStyle = '#8b7355'; g.setLineDash([6, 6]); g.lineWidth = 2; g.strokeRect(cx, cy, W2, H2); g.setLineDash([]); continue; }
        g.fillStyle = '#fffdf6'; g.fillRect(cx, cy, W2, H2); photoArt(g, i, cx + 5, cy + 5, W2 - 10, H2 - 30); fitTxt(g, PHOTOS[i][0], cx + W2 / 2, cy + H2 - 12, 15, W2 - 8, '#3b2a14'); } }
    // 名牌
    for (let i = 0; i < 9; i++) { const [x, y, w, h] = AT.plate(i), p = sky.mus[i]; g.fillStyle = '#b08d57'; g.fillRect(x, y, w, h); g.strokeStyle = '#6b4f2a'; g.lineWidth = 5; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
      if (!p) { fitTxt(g, i === 8 ? '月光台・空著' : `展台 ${i + 1}・空著`, x + w / 2, y + h / 2, 24, w - 24, '#4a3820'); continue; }
      fitTxt(g, prodLine(p), x + w / 2, y + 34, 28, w - 22, '#2b1b0e', '700'); fitTxt(g, `酥脆 ${Math.round(effCrisp(p) * 100)}%`, x + w / 2, y + 70, 24, w - 22, '#2b1b0e'); fitTxt(g, dateLine(p), x + w / 2, y + 102, 20, w - 22, '#3b2a14'); }
    MS.atTex.needsUpdate = true; MS.atDirty = false;
  }
  // 照片的小插圖（照 drawPhotos 的畫法：色塊＋簡單的形）
  function photoArt(g, i, x, y, w, h) {
    const sky = g.createLinearGradient(0, y, 0, y + h); sky.addColorStop(0, i === 8 ? '#1b2552' : '#9cc8ee'); sky.addColorStop(1, i === 8 ? '#3b3f7a' : '#e8f2fb'); g.fillStyle = sky; g.fillRect(x, y, w, h);
    const cx = x + w / 2, by = y + h; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const cloud = (px, py, r, c) => { g.fillStyle = c || '#ffffff'; for (const [dx, dy, k] of [[-1, 0, .8], [0, -.4, 1], [1, 0, .8]]) { g.beginPath(); g.arc(px + dx * r, py + dy * r, r * k, 0, Math.PI * 2); g.fill(); } };
    const dome = (c) => { g.fillStyle = '#ece7f3'; g.fillRect(cx - 26, by - 30, 52, 22); g.fillStyle = c || '#f3f0fa'; g.beginPath(); g.arc(cx, by - 30, 26, Math.PI, 0); g.fill(); };
    if (i === 0) { cloud(cx, by - 12, 14); g.fillStyle = '#fca5a5'; g.beginPath(); g.arc(cx + 18, y + 22, 10, 0, Math.PI * 2); g.fill(); }
    else if (i === 1) { cloud(x + 18, by - 10, 10); cloud(x + w - 18, by - 14, 10); g.strokeStyle = '#f8fafc'; g.lineWidth = 6; g.beginPath(); g.moveTo(x + 18, by - 14); g.quadraticCurveTo(cx, by - 40, x + w - 18, by - 18); g.stroke(); }
    else if (i === 2) { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(cx - 7, y, 14, h); cloud(cx, by - 6, 12); }
    else if (i === 3) { g.fillStyle = '#3b82f6'; g.fillRect(cx - 28, y + 8, 56, h - 16); g.strokeStyle = '#dbeafe'; g.lineWidth = 2; g.beginPath(); g.arc(cx, by - 14, 16, Math.PI, 0); g.stroke(); }
    else if (i === 4) { g.fillStyle = '#d8d0e3'; g.fillRect(cx - 30, by - 12, 60, 8); }
    else if (i === 5) { g.fillStyle = '#ece7f3'; g.fillRect(cx - 26, by - 34, 52, 26); g.fillStyle = '#bfdcf5'; g.fillRect(cx - 6, by - 28, 12, 16); }
    else if (i === 6) { g.fillStyle = '#fde68a'; g.beginPath(); g.arc(cx, y + h / 2, 14, 0, Math.PI * 2); g.fill(); cloud(cx - 20, by - 8, 9); }
    else if (i === 7) dome();
    else if (i === 8) { g.fillStyle = '#eef2ff'; g.beginPath(); g.arc(cx + 22, y + 16, 9, 0, Math.PI * 2); g.fill(); dome('#e0e8ff'); const ph = sk().photo, cols = ph ? [...ph.g.map(id => (NPC_DEF.find(d => d.id === id) || {}).top || '#f9a8d4'), ...ph.f.map(f => f.c)] : []; cols.splice(Math.floor(cols.length / 2), 0, (typeof NET !== 'undefined' && NET.color) || '#22d3ee'); cols.slice(0, 9).forEach((c, k, a) => { const px = cx + (k - (a.length - 1) / 2) * 9; g.fillStyle = c; g.fillRect(px - 3, by - 10, 6, 8); g.fillStyle = '#f3cfb0'; g.fillRect(px - 2.5, by - 15, 5, 5); }); }
    else if (i === 9) { g.fillStyle = '#c9a46b'; g.fillRect(cx - 8, by - 14, 16, 12); g.fillStyle = '#f9a8d4'; g.fillRect(cx - 24, by - 22, 10, 20); }
    else if (i === 10) { for (let k = 0; k < 6; k++) { g.fillStyle = THEMES[k].c[0]; g.beginPath(); g.arc(x + 14 + k * (w - 28) / 5, y + h / 2, 7, 0, Math.PI * 2); g.fill(); } }
    else { g.fillStyle = '#7c5a3a'; g.fillRect(cx - 20, by - 30, 40, 26); g.fillStyle = '#fbf6ea'; g.fillRect(cx - 17, by - 27, 16, 20); g.fillRect(cx + 1, by - 27, 16, 20); }
    g.restore();
  }
  // 一塊貼著圖集的平面：中心、朝向（方位、往後仰）、寬高、圖集區塊
  function atQuad(B, x, y, z, az, tilt, w, h, rg) {
    const fa = az * D2R, fx = Math.sin(fa), fz = -Math.cos(fa), rx = fz, rz = -fx; // 面朝 az；右＝上 × 面；tilt＞0＝上緣往後仰
    const ux = -fx * Math.sin(tilt), uy = Math.cos(tilt), uz = -fz * Math.sin(tilt);
    const [ax, ay, aw, ah] = rg, u0 = ax / 1024, u1 = (ax + aw) / 1024, v0 = 1 - (ay + ah) / 1024, v1 = 1 - ay / 1024;
    const P = (sx, sy) => [x + rx * sx * w / 2 + ux * sy * h / 2, y + uy * sy * h / 2, z + rz * sx * w / 2 + uz * sy * h / 2];
    const a = P(-1, -1), b = P(1, -1), c = P(1, 1), d = P(-1, 1);
    for (const [p, uv] of [[a, [u0, v0]], [b, [u1, v0]], [c, [u1, v1]], [a, [u0, v0]], [c, [u1, v1]], [d, [u0, v1]]]) { B.p.push(...p); B.uv.push(...uv); }
  }
  function atGeo(B) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p.length ? B.p : [0, -9999, 0, 0, -9999, 0, 0, -9999, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv.length ? B.uv : [0, 0, 0, 0, 0, 0], 2)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
  function atlasMeshes() {
    const n = Math.floor(MS.show + 1e-6), Y = MS.YF, sig = [n > UI_.hall, n > UI_.dome, n > UI_.open, sk().mus.map(p => p ? 1 : 0).join('')].join(); if (sig === MS.atSig && MS.atIn) return; MS.atSig = sig;
    const I = { p: [], uv: [] }, O = { p: [], uv: [] };
    if (n > UI_.hall) {
      for (let i = 0; i < 8; i++) { const a = MU.pedAz + 45 * i, r2 = MU.ped - .455; atQuad(I, azX(a, r2), Y + .62, azZ(a, r2), a + 180, .35, .5, .25, AT.plate(i)); }
      atQuad(I, azX(PHOTO_AZ, MU.r0 - .4), Y + 2.2 + 1.01, azZ(PHOTO_AZ, MU.r0 - .4), PHOTO_AZ + 180, 0, 3.6, 2.025, AT.photo);
    }
    if (n > UI_.open) {
      atQuad(I, azX(CREDIT_AZ, MU.r0 - .18), Y + 1.8, azZ(CREDIT_AZ, MU.r0 - .18), CREDIT_AZ + 180, 0, 1.5, 1.125, AT.credits);
      atQuad(I, C.x + .62 * Math.sin(MU.door * D2R), Y + .62, C.z - .62 * Math.cos(MU.door * D2R), MU.door, .35, .5, .25, AT.plate(8));
      atQuad(O, azX(MU.door, MU.r1 + .12), Y + 5.0, azZ(MU.door, MU.r1 + .12), MU.door, 0, 2.5, .78, AT.sign);
      atQuad(O, azX(POSTER_AZ, MU.r1 + .08), Y + 1.7, azZ(POSTER_AZ, MU.r1 + .08), POSTER_AZ, 0, 1.0, 1.375, AT.poster);
      const bx = rsX(...BOOK), bz = rsZ(...BOOK); atQuad(O, bx, vis(bx, bz) + 1.08, bz, MU.door, 1.12, .66, .25, AT.book);
    }
    const mk = (B, old, name) => { const g = atGeo(B); if (old) { old.geometry.dispose(); old.geometry = g; return old; } const m = new THREE.Mesh(g, MS.atMat); m.name = name; m.frustumCulled = false; isleObj(m, { layer: 'sky', isle: 'M' }); return m; };
    MS.atIn = mk(I, MS.atIn, 'isleMusIn'); MS.atOut = mk(O, MS.atOut, 'isleMusOut'); MS.atOut.visible = O.p.length > 0;
  }

  /* ---------- 人：居民合成 1 個網格 ---------- */
  function npcEnt(id) {
    if (MS.npc.has(id)) return MS.npc.get(id);
    const d = NPC_DEF.find(n => n.id === id); if (!d) return null;
    const m = npcMesh(Object.assign({}, d, { still: 1 })); m.root.updateMatrixWorld(true);
    const ms = []; m.root.traverse(o => { if (o.isMesh && o !== m.hb) ms.push(o); });
    let n = 0; for (const o of ms) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cl = new Float32Array(n * 3), nm = new THREE.Matrix3(); let k = 0;
    for (const o of ms) { const g0 = o.geometry, g = g0.index ? g0.toNonIndexed() : g0; nm.getNormalMatrix(o.matrixWorld); const P0 = g.attributes.position, N0 = g.attributes.normal, C0 = g.attributes.color;
      for (let i = 0; i < P0.count; i++, k++) { V1.fromBufferAttribute(P0, i).applyMatrix4(o.matrixWorld); pos[k * 3] = V1.x; pos[k * 3 + 1] = V1.y; pos[k * 3 + 2] = V1.z;
        if (N0) { V1.fromBufferAttribute(N0, i).applyMatrix3(nm).normalize(); nor[k * 3] = V1.x; nor[k * 3 + 1] = V1.y; nor[k * 3 + 2] = V1.z; }
        if (C0) { cl[k * 3] = C0.getX(i); cl[k * 3 + 1] = C0.getY(i); cl[k * 3 + 2] = C0.getZ(i); } else { cl[k * 3] = cl[k * 3 + 1] = cl[k * 3 + 2] = .8; } }
      if (g !== g0) g.dispose(); g0.dispose(); }
    m.hb.geometry.dispose();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3)); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, W.npcMat); mesh.castShadow = !LOW; mesh.visible = false; mesh.name = 'isleNpc:' + id; isleObj(mesh, { layer: 'sky', isle: 'M' }); mesh.castShadow = !LOW;
    const e = { id, d, mesh, x: 0, z: 0, y: 0, yaw: 0, tx: 0, tz: 0, tyaw: 0, k: 0, kt: 0, walk: 0, role: '', ph: Math.random() * 6, stop: 0, said: 0 };
    e.who = { id: 'isleNpc:' + id, k: 'say', name: d.name, role: d.role, col: d.tag || d.top, at: v => v.set(e.x, e.y + 2.05 * (d.kid || 1), e.z), mouth: v => v.set(e.x, e.y + 1.55 * (d.kid || 1), e.z), xz: () => [e.x, e.z], r: 9, vo: [d.kid && d.kid < 1 ? 1.35 : d.slow ? .8 : 1, d.slow ? 46 : d.fast ? 25 : 32], bye: d.bye || '', tg: t => !!t && !!t.it && t.it.id === 'isleCol' };
    MS.npc.set(id, e); return e;
  }
  // 這一刻要在場的人：月光祭的賓客、開館後的收藏家與參觀者
  function cast() {
    const sky = sk(), out = [];
    if (sky.fest === 2 && (MS.gUp || CER.on)) { sky.guests.slice(0, LOW ? MAX.guestsLow : MAX.guests).forEach((id, i) => out.push([id, 'guest', i])); return out; }
    if (CER.on || (sky.fest >= 3 && CER.letter)) { (sky.photo ? sky.photo.g : sky.guests).slice(0, LOW ? MAX.guestsLow : MAX.guests).forEach((id, i) => out.push([id, 'guest', i])); return out; }
    if (sky.fest >= 3 && sky.col.d === localDay() && sky.col.who && !sky.col.done) out.push([sky.col.who, 'col', 0]);
    if (!LOW && MS.show > UI_.hall && DN.night < .5 && MS.visitor && !out.some(o => o[0] === MS.visitor)) out.push([MS.visitor, 'vis', 0]);
    return out;
  }
  function npcPlace(e, role, i) {
    const Y = MS.YF;
    if (role === 'guest') {
      if (CER.on && CER.t >= CUT_T.line) { const s = LINE_S[i] || 0; e.tx = rsX(LINE_R, s); e.tz = rsZ(LINE_R, s); e.tyaw = rotAz(MU.door); }
      else { const [r, s] = GUEST_RS[i] || GUEST_RS[0]; e.tx = rsX(r, s); e.tz = rsZ(r, s); e.tyaw = Math.atan2(rsX(RIB.r, 0) - e.tx, rsZ(RIB.r, 0) - e.tz); }
    } else if (role === 'col') { e.tx = rsX(BOOK[0], BOOK[1] + 1.3); e.tz = rsZ(BOOK[0], BOOK[1] + 1.3); e.tyaw = rotAz(MU.door); }
    else if (role === 'vis') {
      if (e.stop > 0) return; const occ = sk().mus.map((p, k) => p && k < 8 ? k : -1).filter(k => k >= 0), k = occ.length ? occ[Math.floor(Math.random() * occ.length)] : Math.floor(Math.random() * 8), a = MU.pedAz + 45 * k;
      e.tx = azX(a, MU.ped - 1.3); e.tz = azZ(a, MU.ped - 1.3); e.tyaw = rotAz(a); e.slot = k; e.stop = 6 + Math.random() * 4;
    }
    e.ty = floorY(e.tx, e.tz) ?? vis(e.tx, e.tz); if (e.ty == null || !isFinite(e.ty)) e.ty = Y;
  }
  const NPC_NONE = [], NPC_KEEP = new Set(); // 每格重用（人在島上每格都跑；離博物館遠時不配置新陣列）
  function npcStep(dt) {
    const want = MS.near ? cast() : NPC_NONE, keep = NPC_KEEP; keep.clear();
    for (const [id, role, i] of want) {
      const e = npcEnt(id); if (!e) continue; keep.add(e);
      if (!e.mesh.visible || e.role !== role) { e.role = role; e.stop = 0; npcPlace(e, role, i); if (!e.mesh.visible) { e.x = e.tx; e.z = e.tz; e.y = e.ty; e.yaw = e.tyaw; e.k = 0; e.mesh.visible = true; if (role === 'guest' && MS.near) puff(e.x, e.y + 1, e.z, 10, '#dfe6ff', 1.2); } }
      else if (role === 'guest' || role === 'col') npcPlace(e, role, i);
      if (role === 'vis') { e.stop -= dt; if (e.stop <= 0 && Math.hypot(e.tx - e.x, e.tz - e.z) < .2) npcPlace(e, role, i); }
      const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz), v = 1.2 * dt;
      if (d > .05) { const s = Math.min(1, v / d); e.x += dx * s; e.z += dz * s; e.yaw = Math.atan2(dx, dz); e.walk += dt * 7; e.y = floorY(e.x, e.z) ?? vis(e.x, e.z); }
      else { e.yaw += (((e.tyaw - e.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 4); e.walk = 0; e.y = e.ty; }
      e.k = Math.min(1, e.k + dt * 1.5); const s = e.k < 1 ? .2 + .8 * e.k : 1;
      e.mesh.position.set(e.x, e.y + (d > .05 ? Math.abs(Math.sin(e.walk)) * .05 : 0), e.z); e.mesh.rotation.set(0, e.yaw, d > .05 ? Math.sin(e.walk) * .04 : 0); e.mesh.scale.setScalar(s);
      if (role === 'vis' && d <= .05 && !e.said && P && Math.hypot(P.x - e.x, P.z - e.z) < 8) { e.said = 1; const p = sk().mus[e.slot]; if (p) bark(e.who, visitLine(p)); }
      if (role === 'vis' && d > .5) e.said = 0;
    }
    for (const e of MS.npc.values()) if (!keep.has(e) && e.mesh.visible) { e.mesh.visible = false; if (e.role === 'guest' && MS.near && !CER.on) puff(e.x, e.y + 1, e.z, 8, '#dfe6ff', 1.2); e.role = ''; }
    MS.act = want;
    // 收藏家的互動框跟著人
    const ce = want.find(w => w[1] === 'col'), e = ce && MS.npc.get(ce[0]);
    if (MS.colIt) { MS.colIt.off = !e; if (e) { MS.colHit.position.set(e.x, e.y + .95, e.z); MS.colHit.updateMatrixWorld(); MS.colIt.wp.set(e.x, e.y + .95, e.z); MS.colIt.label = `跟${e.d.name}聊聊`; MS.colIt.n = e; } }
  }
  function visitLine(p) {
    const sp = SP[p.sp] || {}, th = THEMES[sk().wk.k];
    if (sk().fest >= 3 && th.f(sp)) return '這週的主題就是這個吧！';
    if (p.crisp >= .9) return '這個酥脆度太誇張了！'; if (p.cut === 'star') return '星星切得好整齊。'; if (sp.sky) return '天上的史萊姆耶！'; if ((p.deco || []).length >= 4) return '好多亮晶晶的。';
    return '好可愛的捏捏，捏起來一定很舒服。';
  }

  /* ---------- 粒子（彩紙、雲團、光點共用） ---------- */
  function fxBuild() {
    const N = LOW ? FX_N_LOW : FX_N, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3).fill(-9999), cl = new Float32Array(N * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .16, vertexColors: true, transparent: true, depthWrite: false })); pts.frustumCulled = false; pts.visible = false; pts.name = 'isleMusFx'; isleObj(pts, { layer: 'sky' });
    MS.fx = { pts, pos, cl, v: new Float32Array(N * 3), life: new Float32Array(N), g0: new Float32Array(N), N, k: 0, n: 0 };
  }
  function emit(x, y, z, vx, vy, vz, life, hex, grav) {
    const F = MS.fx; if (!F) return; const i = F.k; F.k = (F.k + 1) % F.N; const c = col(hex);
    F.pos[i * 3] = x; F.pos[i * 3 + 1] = y; F.pos[i * 3 + 2] = z; F.v[i * 3] = vx; F.v[i * 3 + 1] = vy; F.v[i * 3 + 2] = vz; F.life[i] = life; F.g0[i] = grav; F.cl[i * 3] = c.r; F.cl[i * 3 + 1] = c.g; F.cl[i * 3 + 2] = c.b; F.n = F.N;
  }
  function puff(x, y, z, n, hex, sp) { for (let i = 0; i < n; i++) emit(x + (Math.random() - .5) * sp, y + Math.random() * .4, z + (Math.random() - .5) * sp, (Math.random() - .5) * 1.2, .6 + Math.random(), (Math.random() - .5) * 1.2, .8 + Math.random() * .6, hex, -.5); }
  function fxStep(dt) {
    const F = MS.fx; if (!F || !F.n) { if (F) F.pts.visible = false; return; }
    let alive = 0; for (let i = 0; i < F.N; i++) { if (F.life[i] <= 0) continue; F.life[i] -= dt; if (F.life[i] <= 0) { F.pos[i * 3 + 1] = -9999; continue; } alive++;
      F.v[i * 3 + 1] -= F.g0[i] * dt; F.v[i * 3] *= 1 - dt * .8; F.v[i * 3 + 2] *= 1 - dt * .8; F.pos[i * 3] += F.v[i * 3] * dt; F.pos[i * 3 + 1] += F.v[i * 3 + 1] * dt; F.pos[i * 3 + 2] += F.v[i * 3 + 2] * dt; }
    F.n = alive; F.pts.visible = alive > 0; const g = F.pts.geometry; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }

  /* ---------- 看見才演 ---------- */
  function seeing() {
    if (!ISLE.on || !P || P.y < SEE.y || GUI.kind || RIDE.on || TITLE.on) return false;
    const cam = W.cam, ty = MS.YF + 3; if (dist3(cam.position.x, cam.position.y, cam.position.z, C.x, ty, C.z) > SEE.d) return false;
    V1.set(C.x, ty, C.z).project(cam); return V1.z < 1 && Math.abs(V1.x) < SEE.box && Math.abs(V1.y) < SEE.box;
  }
  function showStep(dt) {
    if (CER.on || MS.show >= MS.tgt) { MS.playing = false; return; }
    if (!MS.playing) { if (!MS.seeing) return; MS.playing = true; if (RM()) { MS.show = MS.tgt; commit(); return; } }
    const u = UNITS[Math.min(UN - 1, Math.floor(MS.show + 1e-6))], f0 = Math.floor(MS.show + 1e-6);
    MS.show = Math.min(MS.tgt, MS.show + dt / u.dur);
    if (Math.random() < dt * (u.k === 'pan' ? 6 : 3)) { const a = Math.random() * 360, r = u.k === 'pan' || u.k === 'ribs' || u.k === 'dome' ? MU.r : u.k === 'ring' ? MU.r : Math.random() * MU.r, y = u.k === 'ring' ? MS.YF + MU.ring * u.i : u.k === 'pan' || u.k === 'dome' || u.k === 'ribs' ? MS.YD + Math.random() * 6 : MS.YF + .3; puff(azX(a, r), y, azZ(a, r), 4, '#ffffff', .8); }
    if (Math.floor(MS.show + 1e-6) !== f0 || MS.show >= MS.tgt) { commit(); if (u.k !== 'pan' && u.k !== 'ring') snd((ac, t) => { tone(523, t, .12, .03, 'triangle'); tone(784, t + .1, .18, .03, 'triangle'); }); }
    drawRange();
  }
  function commit() { const sky = sk(), n = Math.floor(MS.show + 1e-6); if (sky.sh !== n) { sky.sh = n; MS.atDirty = true; MS.dirty = true; } drawRange(); colsSet(); atlasMeshes(); } // 存檔交給 slow（演珍珠板時一秒會跨好幾個單位）

  /* ---------- 月光祭與開館典禮 ---------- */
  const cutPos = () => { if (!P) return false; const d = Math.hypot(P.x - C.x, P.z - C.z), dr = Math.hypot(P.x - rsX(RIB.r, 0), P.z - rsZ(RIB.r, 0)); return P.y > SEE.y && d >= RIB.cutMin && dr <= RIB.cutR; };
  function cutReady(msg) {
    const sky = sk(); if (CER.on || sky.fest !== 2 || !MS.gUp) return false;
    if (DN.phase !== 'night' || DN.t > FEST.cutEnd) { if (msg) think('今晚月亮快下去了，明晚再剪吧。'); return false; }
    if (GUI.kind || RIDE.on || (typeof TK !== 'undefined' && TK.on)) return false;
    if (!cutPos()) { if (msg && P && Math.hypot(P.x - C.x, P.z - C.z) < RIB.cutMin) think('退後一步再剪，大家才看得到月亮。'); return false; }
    return true;
  }
  function cutStart(src) {
    if (!cutReady(src === 'me')) return false;
    Object.assign(CER, { on: true, t: 0, done: 0, src, letter: 0 });
    const rx = rsX(RIB.r, 0), rz = rsZ(RIB.r, 0), ry = vis(rx, rz) + 1.2, PAST = ['#fda4af', '#fde68a', '#a5f3fc', '#bbf7d0', '#ddd6fe', '#ffffff'];
    for (let i = 0; i < (LOW ? 26 : 90); i++) emit(rx, ry + .3, rz, (Math.random() - .5) * 5, 2 + Math.random() * 4, (Math.random() - .5) * 5, 2.5 + Math.random() * 1.5, PAST[i % PAST.length], 3.2);
    sfx.level(); snd((ac, t) => { for (let i = 0; i < 14; i++) noise(ac, t + i * .07 + Math.random() * .05, .05, 1600, 1, .05, 'bandpass'); });
    ribbonSet('cut');
    if (src === 'me') isleSend('cut', {});
    return true;
  }
  function cerStep(dt) {
    if (!CER.on) return; CER.t += dt; const t = CER.t, sky = sk();
    if (typeof MUS !== 'undefined') MUS.duck = Math.min(MUS.duck, .45);
    if (t >= CUT_T.posts && !(CER.done & 1)) CER.done |= 1;
    if (MS.rib) { const k = sm(CUT_T.posts, CUT_T.posts + 1, t); MS.rib.position.y = -2.2 * k; MS.rib.visible = k < 1; MS.rib.updateMatrixWorld(); }
    if (t >= CUT_T.beam && !(CER.done & 2)) { CER.done |= 2; snd((ac, tt) => { tone(1046, tt, 1.6, .03, 'sine'); tone(1568, tt + .05, 1.4, .02, 'sine'); }); }
    MS.beamK = t >= CUT_T.beam ? Math.min(1, (t - CUT_T.beam) / 2) * (1 - sm(CUT_T.moon1, CUT_T.moon1 + 3, t)) : 0;
    if (t >= CUT_T.dome) { MS.U.dome.value = Math.max(MS.U.dome.value, sm(CUT_T.dome, CUT_T.dome + 4, t)); if (MS.show < UN) { MS.show = Math.min(UN, UI_.open + sm(CUT_T.dome, CUT_T.dome + 1.5, t)); drawRange(); if (MS.show >= UN) commitCer(); } }
    MS.moonK = 1 + (MOON.fest - 1) * sm(CUT_T.moon0, CUT_T.moon0 + 3, t);
    if (t >= CUT_T.beep && !(CER.done & 4)) { CER.done |= 4; snd((ac, tt) => [0, 1, 2].forEach(i => tone(1760, tt + i, .08, .03, 'square'))); }
    if (t >= CUT_T.snap && !(CER.done & 8)) { CER.done |= 8; try { sfx.shutter(); } catch (e) { } if (MS.flash) { MS.flash.visible = true; MS.flashT = .35; } photoTake(); }
    if (t >= CUT_T.letter && !(CER.done & 16)) { CER.done |= 16; CER.letter = 1; openPaper(PAPERS.fest, 'wind'); }
    if (CER.letter && sky.fest >= 3 && t > CUT_T.letter + 4) { CER.on = false; MS.moonK = 1; }
  }
  function commitCer() { const sky = sk(); sky.sh = UN; drawRange(); colsSet(); atlasMeshes(); MS.atDirty = true; }
  function photoTake() {
    const sky = sk(), g = sky.guests.slice(0, LOW ? MAX.guestsLow : MAX.guests), f = [];
    if (typeof NET !== 'undefined' && NET.on) NET.players.forEach((pl, id) => { if (id === NET.me || f.length >= 7) return; if (dist3(pl.x, pl.y, pl.z, plazaX(), PLAZA.y, plazaZ()) <= 20) f.push({ c: pl.color, n: String(pl.name || '').slice(0, 2) }); });
    sky.photo = { t: Date.now(), g, f }; MS.atDirty = true; save();
  }
  // 信收進手帳那一刻：開館（兩個旗子一定要同時設，dreamPump 才不會再演一次地面的開幕）
  function festDone() {
    const sky = S.sky; if (!sky || sky.fest >= 3) return;
    sky.fest = 3; sky.gUp = 0; S.done = true; S.dreamSeen = 1; if (typeof DREAM !== 'undefined') DREAM.wait = 0;
    if (sky.sh < UN) { MS.show = UN; commitCer(); }
    const d = localDay(); (sky.photo ? sky.photo.g : sky.guests).forEach((id, i) => { const nd = NPC_DEF.find(n => n.id === id); if (nd) bookAdd(nd.name, nd.top, (i * 3 + 1) % 8, d, id); }); // 開館那天每位賓客各簽 1 筆
    if (!sky.ph.includes(9)) MS.atDirty = true;
    try { const a = qApi().advance; if (a) a(8, 'fest'); else isleErr(new Error('quest.api.advance 還沒有：st 沒有前進到 8'), 'museum.festDone'); } catch (e) { isleErr(e, 'museum.advance'); }
    groundSign(); try { note('mus', '夢想捏捏博物館在月光之巔開館了'); } catch (e) { }
    MS.U.dome.value = 1; objSig = ''; saveCloud();
  }
  // 地面展示場的招牌（game.js H74 的條件）：開館後舊存檔換回「展示場」
  function groundSign() {
    if (!W.musLabel || !W.musLabel.parent) return; const want = S.done && !(ISLE_LIVE && S.sky && S.sky.fest >= 3) ? '夢想捏捏博物館' : '展示場'; if (W.musLabel.name === want) return;
    const p = W.musLabel.position.clone(), par = W.musLabel.parent; dropObj(W.musLabel); W.musLabel = textSprite(want, '#fbbf24'); W.musLabel.position.copy(p); par.add(W.musLabel);
  }
  function festSlow() {
    const sky = sk(), t = DN.t, prev = MS.lastT; MS.lastT = t;
    if (sky.fest === 0 && sky.st >= 7 && S.moon && S.moon.b) { sky.fest = 1; sky.guests = pickGuests(S.npc); objSig = ''; save(); }
    if (sky.fest === 1 && prev >= 0 && prev < FEST.start && t >= FEST.start) { sky.fest = 2; objSig = ''; save(); }
    const up = sky.fest === 2 && t >= FEST.up && t < FEST.leave ? 1 : 0;
    if (up !== MS.gUp) { MS.gUp = up; sky.gUp = up; objSig = ''; if (!up && MS.near && !CER.on) think('賓客化成光點，跟著月光回去了。明晚再來。'); }
    if (sky.fest === 2 && MS.gUp && t >= FEST.cutEnd && !CER.on && P && Math.hypot(P.x - plazaX(), P.z - plazaZ()) < 12 && MS.barkT < performance.now()) { const e = MS.npc.get(sky.guests[0]); if (e && e.mesh.visible) { bark(e.who, '今晚月亮快下去了，明晚再剪吧。'); MS.barkT = performance.now() + 30000; } }
    else if (sky.fest === 2 && MS.gUp && t < FEST.cutEnd && !CER.on && P && Math.hypot(P.x - plazaX(), P.z - plazaZ()) < 9 && MS.barkT < performance.now()) { const e = MS.npc.get(sky.guests[0]); if (e && e.mesh.visible) { bark(e.who, S.own && S.own.sword ? '用你的長劍剪綵吧！' : '請剪綵！'); MS.barkT = performance.now() + 25000; } }
    if (sky.fest === 3 && !S.done) { S.done = true; S.dreamSeen = 1; } // 開發者跳到 st 8：開館的旗子補齊
  }

  /* ---------- 彩帶門、三腳架、光柱、燈籠、月亮、流星 ---------- */
  function ribbonSet(k) {
    if (!MS.rib) return; if (MS.rib.userData.k === k) return; MS.rib.userData.k = k;
    const x = rsX(RIB.r, 0), z = rsZ(RIB.r, 0), y = vis(x, z), ry = rotAz(MU.door), ux = Math.cos(ry), uz = -Math.sin(ry), parts = [];
    for (const s of [-1, 1]) parts.push([GEO.box, '#f8fafc', M4(x + ux * RIB.w * s, y + 1.0, z + uz * RIB.w * s, 0, ry, 0, .14, 2.0, .14)], [GEO.oct, '#fde68a', M4(x + ux * RIB.w * s, y + 2.08, z + uz * RIB.w * s, 0, 0, 0, .14, .16, .14)]);
    if (k === 'cut') for (const s of [-1, 1]) parts.push([GEO.box, '#ef4444', M4(x + ux * RIB.w * s * .82, y + .9, z + uz * RIB.w * s * .82, 0, ry, s * .35, .5, .08, .02)]);
    else parts.push([GEO.box, '#ef4444', M4(x, y + 1.2, z, 0, ry, 0, RIB.w * 2, .1, .02)], [GEO.box, '#fbbf24', M4(x + ux * RIB.w * .98, y + 1.6, z + uz * RIB.w * .98, 0, ry, .5, .05, .22, .03)]); // 彩帶、掛在門柱上的金剪刀
    const g = mergeParts(parts); if (MS.rib.geometry) MS.rib.geometry.dispose(); MS.rib.geometry = g;
  }
  function beamSet(ax, ay, az, bx, by, bz, op) {
    const m = MS.pillar; if (!m) return; const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < .01 || op <= .01) { m.visible = false; return; }
    m.visible = true; m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); V1.set(dx / L, dy / L, dz / L); m.quaternion.setFromUnitVectors(UPV, V1); m.scale.set(1, L, 1); m.material.opacity = op; m.updateMatrixWorld();
  }
  function lightStep(dt) {
    const sky = sk(), top = MS.YD + Math.sin(E_MAX) * MU.r + .2, t = DN.t;
    // 月光的光柱：典禮時從月亮那一側落進天窗；開館後的夜裡從天窗照在月光台上
    if (CER.on && MS.beamK > 0) { const L = 60 * MS.beamK; beamSet(C.x + SUN_D.x * 60, top + SUN_D.y * 60, C.z + SUN_D.z * 60, C.x + SUN_D.x * (60 - L), top + SUN_D.y * (60 - L), C.z + SUN_D.z * (60 - L), .32); }
    else if (sky.fest >= 3 && DN.night > .5 && MS.near && Math.hypot(P.x - C.x, P.z - C.z) < 30) beamSet(C.x, top, C.z, C.x, MS.YF + 1.0, C.z, .18 * DN.night);
    else if (MS.pillar) MS.pillar.visible = false;
    if (MS.halo) { const k = CER.on ? MS.beamK : 0; MS.halo.visible = k > .02; if (MS.halo.visible) { MS.halo.material.opacity = .6 * k; MS.halo.position.set(C.x, top + 4, C.z); MS.halo.scale.setScalar(8 * k); MS.halo.updateMatrixWorld(); } }
    if (MS.flash && MS.flash.visible) { MS.flashT -= dt; MS.flash.material.opacity = Math.max(0, MS.flashT / .35); if (MS.flashT <= 0) MS.flash.visible = false; }
    // 燈籠環：fest 2 的夜裡（365 s 起從雲海升上來）、典禮中；開館後只在夜裡（入夜時從 2.5 m 下面由小變大升起，天亮前收起來；白天不畫）
    const L = MS.lant; if (L) {
      const nk = sky.fest >= 3 && !CER.on ? sm(.15, .6, DN.night) : 1;
      const on = (sky.fest === 2 && t >= FEST.lant && t < FEST.leave) || CER.on || (sky.fest >= 3 && nk > .01); L.visible = on && MS.near2;
      if (L.visible) { const rise = sky.fest === 2 && !CER.on ? Math.max(0, FEST.lant + 15 - t) * 7 : 0, n = L.count, tt = W.t || 0;
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + .13, r = 11 + (i * 37 % 20) / 10, y = MS.YD + 1.6 + (i * 53 % 50) / 10 + Math.sin(tt * .8 + i) * .15 - rise * (1 + (i % 5) * .08) - (1 - nk) * 2.5;
          M1.makeScale(nk, nk, nk).setPosition(C.x + Math.cos(a) * r, y, C.z + Math.sin(a) * r); L.setMatrixAt(i, M1); }
        L.instanceMatrix.needsUpdate = true; const k = (.35 + .85 * DN.night) * (CER.on ? 1 + .5 * sm(CUT_T.moon0, CUT_T.moon0 + 3, CER.t) : 1); L.material.color.setRGB(1 * k, .83 * k, .55 * k); }
    }
    // 彩帶門：步 7 完成到開館之前
    if (MS.rib) { const show = sky.st >= 7 && sky.fest < 3 && MS.show >= UI_.dome + 1 - 1e-6; if (!CER.on) { MS.rib.visible = show && MS.near2; if (show) ribbonSet('whole'); MS.rib.position.y = 0; } if (MS.ribIt) MS.ribIt.off = !show || CER.on; }
    if (MS.tri) MS.tri.visible = MS.near2 && sky.fest === 2 && (MS.gUp || CER.on) && !(CER.on && CER.t > CUT_T.snap + 3);
  }
  function moonTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), r = g.createRadialGradient(64, 64, 10, 64, 64, 62);
    r.addColorStop(0, 'rgba(250,252,255,1)'); r.addColorStop(.72, 'rgba(232,238,255,1)'); r.addColorStop(.86, 'rgba(210,222,255,.55)'); r.addColorStop(1, 'rgba(200,215,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(160,175,215,.35)'; for (const [x, y, s] of [[48, 50, 9], [76, 70, 12], [60, 84, 6], [82, 44, 5]]) { g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function moonDraw() {
    const m = MS.moon; if (!m) return; const cam = W.cam, n = DN.night;
    m.visible = ISLE.on && n > .01; if (!m.visible) return;
    let k = 1 + MOON.hi * sm(MOON.near[0], MOON.near[1], cam.position.y); if (DN.t >= 360 && DN.t <= 540) k *= 1 + MOON.night * Math.sin(Math.PI * (DN.t - 360) / 180); k *= MS.moonK;
    const sz = 2 * MOON.d * Math.tan(MOON.deg / 2 * D2R) * k; m.position.copy(cam.position).addScaledVector(SUN_D, MOON.d); m.scale.set(sz, sz, 1); m.material.opacity = n; m.updateMatrixWorld();
  }
  // 流星：抬頭 2 s、冷卻 12 s；生成時起訖兩點的視線不經過任何島的包圍球（7.2）
  function wishStep(dt) {
    MS.cd = Math.max(0, MS.cd - dt);
    const ok = ISLE.on && DN.night > .7 && P.pitch > WISH.pitch && !GUI.kind && !RIDE.on; MS.look = ok ? MS.look + dt : 0;
    if (MS.look > WISH.look && MS.mt < 0 && !MS.cd) { MS.cd = WISH.cd; meteorSpawn(); }
    if (MS.mt >= 0) { MS.mt += dt; if (MS.mt > WISH.fly + WISH.win) MS.mt = -1; }
    if (MS.wishIt) MS.wishIt.off = !(MS.mt >= 0);
  }
  function meteorSpawn() {
    const cam = W.cam, c = cam.position; V1.set(0, 0, -1).applyQuaternion(cam.quaternion); V2.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const tryDir = (pitch, yaw) => { // 基準方向往上 pitch、往旁邊 yaw（rad）轉；起點、終點都不被島擋
      const f = V3.copy(V1).applyAxisAngle(V2, pitch).applyAxisAngle(UPV, yaw).normalize(), r = new THREE.Vector3().crossVectors(f, UPV).normalize(), u = new THREE.Vector3().crossVectors(r, f).normalize();
      const a = f.clone().multiplyScalar(WISH.d).addScaledVector(r, -45).addScaledVector(u, 18), b = f.clone().multiplyScalar(WISH.d).addScaledVector(r, 45).addScaledVector(u, -12);
      for (const p of [a, b]) { const L = p.length(), dx = p.x / L, dy = p.y / L, dz = p.z / L; for (const id of ISLE_IDS) { const m = ISLE_MAP.isles[id], cy = (m.y + m.tip) / 2, r = Math.max(m.a[0], m.a[1], (m.y - m.tip) / 2) + 6; if (dist3(c.x, c.y, c.z, m.c[0], cy, m.c[1]) < r) continue; if (rayHitsSphere(c.x, c.y, c.z, dx, dy, dz, L, m.c[0], cy, m.c[1], r)) return null; } } // 腳下這座（鏡頭在它的包圍球裡）不算：抬頭看天，自己的島在下面
      return [a.add(c), b.add(c)];
    };
    let ab = null; for (const [p, y] of MET_TRY) { ab = tryDir(p * D2R, y * D2R); if (ab) break; } // 被擋就往上或往旁邊轉 5°，最多 40°
    if (!ab) return; MS.mb = ab; MS.mt = 0;
  }
  function meteorDraw() {
    const m = MS.met; if (!m) return; if (MS.mt < 0 || MS.mt > WISH.fly || !MS.mb) { m.visible = false; } else {
      const k = MS.mt / WISH.fly, [a, b] = MS.mb; m.visible = true; m.position.lerpVectors(a, b, k); m.material.opacity = Math.sin(Math.PI * k); m.scale.set(22, 4, 1); m.updateMatrixWorld(); }
    if (MS.wishHit && MS.mt >= 0 && MS.mb) { const cam = W.cam.position, tgt = MS.mt <= WISH.fly ? m.position : MS.mb[1]; V1.copy(tgt).sub(cam).normalize(); MS.wishHit.position.copy(cam).addScaledVector(V1, 4.2); MS.wishHit.updateMatrixWorld(); MS.wishIt.wp.copy(MS.wishHit.position); }
  }
  function wishDo() {
    const sky = sk(), d = localDay(); if (sky.wish.d !== d) { sky.wish.d = d; sky.wish.n = 0; MS.wishFull = 0; }
    MS.mt = -1; if (MS.wishIt) MS.wishIt.off = true; VM.sq = .3;
    if (sky.wish.n >= WISH.max) { if (!MS.wishFull) { MS.wishFull = 1; think('今天的願望夠多了，留一些給明天。'); } return; }
    const sp = wishPick(Math.random()); sky.wish.n++;
    let ok = false; try { const q = qApi(), f = q.mailAdd || q.mail; if (f) ok = f(sp, 1, 'wish') !== false; } catch (e) { isleErr(e, 'museum.wish.mail'); } // 寄到雲港信箱（quest.api.mailAdd）
    if (!ok) { try { const g = ISLE.mod.slimes && ISLE.mod.slimes.api && ISLE.mod.slimes.api.give; if (g) ok = g(sp, 1, 'wish') !== false; } catch (e) { } }
    if (!ok && SP[sp]) { S.gel[sp] = (S.gel[sp] || 0) + 1; ui('inv'); }
    const b = MS.mb ? MS.mb[1] : null, mail = ISLE_MAP.spots.P.mail;
    if (b) for (let i = 0; i < 10; i++) { V1.set(mail[0], mail[2] + 1.2, mail[1]).sub(b).multiplyScalar(1 / 2.5); emit(b.x, b.y, b.z, V1.x * (1 + i * .02), V1.y * (1 + i * .02), V1.z * (1 + i * .02), 2.5, '#fef9c3', 0); }
    try { note('mus', `流星的願望：雲港的信箱多了 1 份${SP[sp] ? SP[sp].name.replace('史萊姆', '') : ''}凝膠`); } catch (e) { }
    snd((ac, t) => { tone(1318, t, .3, .03, 'sine'); tone(1976, t + .12, .4, .02, 'sine'); }); save();
  }

  /* ---------- 展台、留言簿、海報、收藏家、照片牆、輪展、朋友參觀 ---------- */
  const themeCount = k => sk().mus.slice(0, 8).filter(p => p && SP[p.sp] && THEMES[k].f(SP[p.sp])).length;
  function wkCur() { const sky = sk(), w = weekNo(); if (sky.wk.w !== w) { sky.wk = { w, k: themeDefault(w, sky.wk.got), s: 0, got: sky.wk.got }; MS.atDirty = true; } return sky.wk; }
  function fansRate() { const sky = sk(), open = sky.fest >= 3, th = THEMES[sky.wk.k]; let s = 0; sky.mus.forEach(p => { if (p && SP[p.sp]) s += effCrisp(p) * (open && th.f(SP[p.sp]) ? THEME_K : 1); }); return s * FANS_K * (open ? OPEN_K : 1); }
  function bookAdd(n, c, w, d, r) { const sky = sk(); if (sky.book.some(e => e.n === n && e.c === c && e.d === d)) return false; sky.book.push(Object.assign({ n: String(n).slice(0, 12), c: /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '#3d4863', w, d }, r ? { r } : {})); if (sky.book.length > MAX.book) sky.book.splice(0, sky.book.length - MAX.book); MS.atDirty = true; return true; }
  function bookFriends() {
    if (typeof NET === 'undefined' || !NET.on) return []; const bx = rsX(...BOOK), bz = rsZ(...BOOK), by = vis(bx, bz) + 1, out = [];
    NET.players.forEach((pl, id) => { if (id === NET.me || out.length >= 2) return; if (dist3(pl.x, pl.y, pl.z, bx, by, bz) <= 10 || dist3(P.x, P.y, P.z, bx, by, bz) <= 10 && dist3(pl.x, pl.y, pl.z, P.x, P.y, P.z) <= 10) out.push({ id, n: pl.name, c: pl.color, done: MS.signed.has(id) }); });
    return out;
  }
  function slotPut(i, id) {
    const sky = sk(); if (!(i >= 0 && i < 9) || (i === 8 && sky.fest < 3) || MS.show <= UI_.hall) return;
    const p = stockById(id); if (!p) return; const old = sky.mus[i];
    S.stock = S.stock.filter(q => q !== p); if (Array.isArray(p.cracks)) p.cracks = p.cracks.slice(-MAX.cracks); sky.mus[i] = p; if (old) S.stock.push(old);
    try { sfx.pop(); } catch (e) { } exhibitsBuild(); MS.atDirty = true; renderHotbar(true); save(); ui('isleMus'); ui('inv');
    setTimeout(() => { if (GUI.kind === 'isleMus') closeGui(); }, 500);
  }
  function slotTake(i) {
    const sky = sk(), p = sky.mus[i]; if (!p) return;
    if (stockFull()) { think('背包滿了，先整理一下再收回來。'); return; }
    sky.mus[i] = null; S.stock.push(p); exhibitsBuild(); MS.atDirty = true; renderHotbar(true); save(); ui('isleMus'); ui('inv');
    setTimeout(() => { if (GUI.kind === 'isleMus') closeGui(); }, 500);
  }
  function posterAct() {
    const wk = wkCur(), th = THEMES[wk.k], left = THEMES.map((_, i) => i).filter(i => !wk.got.includes(i) && i !== wk.k), nx = left.length ? left[(MS.posterN = ((MS.posterN || 0) + 1)) % left.length] : -1;
    const who = spotWho('isleMusPoster', '輪展海報', [azX(POSTER_AZ, MU.r1 + .4), MS.YF + 2.7, azZ(POSTER_AZ, MU.r1 + .4)], [azX(POSTER_AZ, MU.r1 + .2), MS.YF + 2.0, azZ(POSTER_AZ, MU.r1 + .2)], { col: th.c[0] });
    const opt = []; if (nx >= 0 && !wk.s) opt.push({ t: `換成「${THEMES[nx].n}」`, sub: '還沒蓋過章', f: () => { wk.k = nx; MS.atDirty = true; save(); return [`本週改成「${THEMES[nx].n}」。台座上有 6 件就能蓋章。`]; } });
    opt.push({ t: '維持本週主題', e: 1, f: () => [] });
    talk(who, [{ t: wk.s ? `本週「${th.n}」已經蓋章了。下週再換新主題。` : `本週：${th.n}　${themeCount(wk.k)}/8。`, opt: wk.s ? undefined : opt }]);
  }
  function colAct(it) {
    const sky = sk(), e = it.n, w = e && COLLECT[e.id]; if (!w) return;
    const ok = S.stock.filter(p => colWants(w, p, SP[p.sp])).slice(0, 2);
    const opt = ok.map(p => { const price = Math.round(fair(p, 'shop') * 2); return { t: `交出${prodLine(p)}`, sub: fmt(price), f: () => colGive(e, p, price) }; });
    opt.push({ t: '下次再說', e: 1, f: () => ['好，我今天都在這裡。'] });
    talk(e.who, [{ t: w.t + (ok.length ? '' : `｜我在找${w.w}。`), opt }]);
  }
  function colGive(e, p, price) {
    const sky = sk(); if (!S.stock.includes(p) || sky.col.done) return ['……咦，東西呢？'];
    S.stock = S.stock.filter(q => q !== p); addMoney(price); S.fans += 5; sky.col.done = 1; const first = !sky.col.got.length; if (!sky.col.got.includes(e.id)) sky.col.got.push(e.id);
    try { sfx.coin(); } catch (er) { } renderHotbar(true); MS.atDirty = true; save(); try { note('mus', `${e.d.name}收藏了你的${prodLine(p)}（+${fmt(price)}）`); } catch (er) { }
    if (first) setTimeout(() => openPaper(PAPERS.isle_col, 'wind'), 1800);
    return [{ t: '太好了！我會好好珍惜。謝謝你！', emo: 'heart' }];
  }
  function photoSlow() { // 照片牆：人在圓廳裡、看著照片牆時，一張一張貼上
    const sky = sk(); if (!MS.inside || MS.show <= UI_.hall || GUI.kind) return; const due = PHOTOS.findIndex((p, i) => !sky.ph.includes(i + 1) && p[1](sky)); if (due < 0) return;
    const wx = azX(PHOTO_AZ, MU.r0), wz = azZ(PHOTO_AZ, MU.r0), wy = MS.YF + 3.2; V1.set(wx, wy, wz).project(W.cam); if (!(V1.z < 1 && Math.abs(V1.x) < .7 && Math.abs(V1.y) < .7)) return;
    if (performance.now() < MS.phT) return; MS.phT = performance.now() + 800; sky.ph.push(due + 1); MS.atDirty = true; save();
    try { sfx.shutter(); } catch (e) { } const cx = (due % 4 - 1.5) * .9, cy = (1 - Math.floor(due / 4)) * .675; puff(wx - Math.sin(PHOTO_AZ * D2R) * .3 + Math.cos(PHOTO_AZ * D2R) * cx, wy + cy, wz + Math.cos(PHOTO_AZ * D2R) * .3 + Math.sin(PHOTO_AZ * D2R) * cx, 5, '#fffbeb', .3);
  }
  function dailySlow() { // 收藏家、參觀者、參觀者的簽名、輪展蓋章、朋友參觀
    const sky = sk(), d = localDay();
    if (sky.fest >= 3 && MS.near && P.y > SEE.y && sky.col.d !== d) { sky.col = { d, who: colPick(sky.col.got, d), done: 0, got: sky.col.got }; save(); }
    if (MS.show > UI_.hall && MS.near && P.y > SEE.y && MS.bookDay !== d) {
      MS.bookDay = d; const pool = NPC12.filter(id => id !== 'chen' && id !== sky.col.who); MS.visitor = pool[(d * 7) % pool.length];
      if (!sky.book.some(e => e.d === d && e.r)) { const nd = NPC_DEF.find(n => n.id === MS.visitor); if (nd) { bookAdd(nd.name, nd.top, d % 8, d, nd.id); save(); } }
    }
    if (sky.fest >= 3) { const wk = wkCur(); if (!wk.s && themeCount(wk.k) >= 6) { wk.s = 1; if (!wk.got.includes(wk.k)) wk.got.push(wk.k); MS.atDirty = true; save(); try { sfx.level(); note('mus', `本週展覽「${THEMES[wk.k].n}」蓋章了`); } catch (e) { } if (MS.inside || MS.near) think('海報蓋上了章，外牆的布旗也換了顏色。'); } }
    if (typeof NET !== 'undefined' && NET.on) { // 朋友在你的圓廳裡累計 30 s → 粉絲 +3（同一位一天一次；名字＋顏色當 key）
      if (sky.vis.d !== d) sky.vis = { d, ids: [] };
      NET.players.forEach((pl, id) => { if (id === NET.me) return; const key = String(pl.name || '').slice(0, 12) + (pl.color || ''); if (sky.vis.ids.includes(key)) return;
        if (pl.y > SEE.y && dist3(pl.x, pl.y, pl.z, C.x, MS.YF + 1.6, C.z) <= VIS.r) { const t = (MS.visT.get(key) || 0) + .5; MS.visT.set(key, t); if (t >= VIS.t && sky.vis.ids.length < MAX.vis) { sky.vis.ids.push(key); S.fans += VIS.fans; save(); try { note('mus', `${pl.name} 來參觀你的博物館（粉絲 +${VIS.fans}）`); } catch (e) { } } } });
    }
  }
  // 巨樹下的月光落點（地面）：fest 2 的夜裡、開館後的夜裡亮著；站進去按 E，用雲殼送到剪綵廣場（6.8.3 的簡化版）
  const LIFT = [44.1, 37.5];
  function liftOn() { const sky = sk(); return !ISLE.on && ((sky.fest === 2 && DN.t >= 345 && DN.t < FEST.leave) || (sky.fest >= 3 && DN.night > .5)); }
  function liftAct() {
    const sky = sk(); if (!liftOn() || RIDE.on) return; const h = held();
    if (sky.fest >= 3 && !(h && h.t === 'gel' && h.sp === 'moonl')) { think('月光照在身上暖暖的……好像要帶著月光凝膠。'); return; }
    snd((ac, t) => { tone(784, t, .5, .03, 'sine'); tone(1175, t + .15, .7, .025, 'sine'); });
    isleFlash('sky', 'moon', () => { isleTpTo(plazaX(), plazaZ(), PLAZA.y, yawAz(126)); P.pitch = .25; }, { up: .6, down: .8 });
  }

  /* ---------- 建造（regionBuild） ---------- */
  function build() {
    const sh = ISLE.mod.world && ISLE.mod.world.api && ISLE.mod.world.api.shape ? ISLE.mod.world.api.shape('M') : null; MS.vis = sh && sh.vis ? sh.vis : null;
    MS.Y0 = vis(C.x, C.z); let mx = -1e9, mn = 1e9; for (let r = 0; r <= MU.rim; r += 1.1) for (let a = 0; a < 360; a += 15) { const v = vis(azX(a, r), azZ(a, r)); if (r <= MU.flat) mx = Math.max(mx, v); if (r >= MU.r0 - .3 && r <= MU.r1 + .3) mn = Math.min(mn, v); }
    MS.YF = mx + .12; MS.YD = MS.YF + MU.ring * MU.rings; MS.wallBot = Math.min(mn, MS.YF) - .3;
    GEO.box = new THREE.BoxGeometry(1, 1, 1); GEO.oct = new THREE.OctahedronGeometry(1, 0); GEO.ico = new THREE.IcosahedronGeometry(1, 0); GEO.torus = new THREE.TorusGeometry(1, .08, 4, LOW ? 12 : 20); GEO.cy = {}; GEO.cyl = n => GEO.cy[n] || (GEO.cy[n] = new THREE.CylinderGeometry(1, 1, 1, n, 1));
    MS.mat = shellMat(); islePrewarm(MS.mat);
    // 圖集
    const cv = MS.atCv = document.createElement('canvas'); cv.width = cv.height = LOW ? 512 : 1024; MS.atTex = new THREE.CanvasTexture(cv); MS.atTex.colorSpace = THREE.SRGBColorSpace; MS.atTex.anisotropy = LOW ? 1 : 4;
    MS.atMat = new THREE.MeshStandardMaterial({ map: MS.atTex, emissiveMap: MS.atTex, emissive: '#ffffff', emissiveIntensity: .18, roughness: .9, metalness: 0 }); islePrewarm(MS.atMat);
    // 地板（走得上去的表面）
    isleSurface('M', (x, z) => MS.floorOn ? floorY(x, z) : null, [C.x - MU.rim, C.z - MU.rim, C.x + MU.rim, C.z + MU.rim], 'rock', (x, z, t) => t - .4);
    colsBuild();
    // 月亮、流星、光柱、光暈、閃光、燈籠、彩帶門、三腳架、粒子
    const mt = moonTex();
    MS.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false })); MS.moon.renderOrder = 1; MS.moon.visible = false; MS.moon.frustumCulled = false; MS.moon.name = 'isleMoon'; isleObj(MS.moon, { layer: 'heaven' });
    { const c2 = document.createElement('canvas'); c2.width = 128; c2.height = 32; const g = c2.getContext('2d'), gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.85, 'rgba(230,240,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 13, 128, 6); const t = new THREE.CanvasTexture(c2);
      MS.met = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, rotation: -.35 })); MS.met.visible = false; MS.met.frustumCulled = false; MS.met.renderOrder = 2; MS.met.name = 'isleMeteor'; isleObj(MS.met, { layer: 'heaven' }); MS.met.layers.mask = 16 | 32; }
    MS.pillar = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.4, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#dfe6ff', transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); MS.pillar.visible = false; MS.pillar.frustumCulled = false; MS.pillar.name = 'isleMoonBeam'; isleObj(MS.pillar, { layer: 'sky' });
    MS.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 })); MS.halo.visible = false; MS.halo.name = 'isleHalo'; isleObj(MS.halo, { layer: 'sky' });
    MS.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); MS.flash.visible = false; MS.flash.scale.setScalar(.9); { const x = rsX(...TRIPOD), z = rsZ(...TRIPOD); MS.flash.position.set(x, vis(x, z) + 1.45, z); } MS.flash.name = 'isleFlash'; isleObj(MS.flash, { layer: 'sky' }); MS.flash.updateMatrixWorld();
    { const n = LOW ? LANT_N_LOW : LANT_N, g = mergeParts([[new THREE.CylinderGeometry(.32, .26, .55, LOW ? 6 : 8, 1), '#ffd28a'], [new THREE.CylinderGeometry(.18, .18, .06, 6, 1), '#7c5a3a', M4(0, .3, 0)], [new THREE.CylinderGeometry(.16, .16, .05, 6, 1), '#7c5a3a', M4(0, -.3, 0)]]);
      MS.lant = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), n); MS.lant.frustumCulled = false; MS.lant.visible = false; MS.lant.name = 'isleLanterns'; isleObj(MS.lant, { layer: 'sky', isle: 'M' }); }
    MS.rib = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: 0 })); MS.rib.visible = false; MS.rib.name = 'isleRibbon'; isleObj(MS.rib, { layer: 'sky', isle: 'M' }); ribbonSet('whole');
    { const x = rsX(...TRIPOD), z = rsZ(...TRIPOD), y = vis(x, z), parts = []; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; parts.push([GEO.box, '#334155', M4(x + Math.cos(a) * .22, y + .65, z + Math.sin(a) * .22, Math.sin(a) * .18, 0, -Math.cos(a) * .18, .04, 1.35, .04)]); }
      parts.push([GEO.box, '#1f2937', M4(x, y + 1.42, z, 0, rotAz(126), 0, .32, .22, .2)], [GEO.cyl(8), '#0f172a', M4(x + Math.sin(126 * D2R) * .15, y + 1.42, z - Math.cos(126 * D2R) * .15, Math.PI / 2, -rotAz(126), 0, .07, .12, .07)]);
      MS.tri = new THREE.Mesh(mergeParts(parts), MS.rib.material); MS.tri.visible = false; MS.tri.name = 'isleTripod'; isleObj(MS.tri, { layer: 'sky', isle: 'M' }); }
    fxBuild();
    // 互動：9 座台座、留言簿、輪展海報、彩帶、收藏家、流星許願、巨樹下的月光
    const hitBox = (w, h, d, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, y, z); m.rotation.y = ry || 0; W.scene.add(m); m.updateMatrixWorld(); return m; };
    for (let i = 0; i < 9; i++) { const a = MU.pedAz + 45 * i, x = i < 8 ? azX(a, MU.ped) : C.x, z = i < 8 ? azZ(a, MU.ped) : C.z, it = isleInter(hitBox(1.0, 1.35, 1.0, x, MS.YF + .68, z, i < 8 ? rotAz(a) : 0), 'isleMus' + i, i < 8 ? `展台 ${i + 1}` : '月光台', { act: () => { MS.at = i; openGui('isleMus'); }, label: '擺一件作品上去' }, 'M'); it.off = true; MS.peds.push(it); }
    { const x = rsX(...BOOK), z = rsZ(...BOOK); MS.bookIt = isleInter(hitBox(.9, 1.3, .7, x, vis(x, z) + .7, z, rotAz(MU.door)), 'isleBook', '留言簿', { act: () => openGui('isleBook'), label: '翻開留言簿' }, 'M'); MS.bookIt.off = true; }
    { const a = POSTER_AZ, x = azX(a, MU.r1 + .3), z = azZ(a, MU.r1 + .3); MS.posterIt = isleInter(hitBox(1.2, 1.6, .4, x, MS.YF + 1.7, z, rotAz(a)), 'isleMusPoster', '輪展海報', { act: () => posterAct(), label: '看看本週的展覽海報' }, 'M'); MS.posterIt.off = true; }
    { const x = rsX(RIB.r, 0), z = rsZ(RIB.r, 0); MS.ribIt = isleInter(hitBox(2.8, 2.0, .6, x, vis(x, z) + 1.0, z, rotAz(MU.door)), 'isleRibbon', '彩帶', { act: () => cutStart('me'), label: '剪綵' }, 'M'); MS.ribIt.off = true; }
    MS.colHit = hitBox(.8, 1.9, .8, 0, -999, 0); MS.colIt = isleInter(MS.colHit, 'isleCol', '收藏家', { act: it => colAct(it), label: '聊聊' }, 'M'); MS.colIt.off = true; MS.colIt.wp = new THREE.Vector3(0, -999, 0);
    MS.wishHit = new THREE.Mesh(new THREE.SphereGeometry(1.9, 8, 6)); W.scene.add(MS.wishHit); MS.wishIt = isleInter(MS.wishHit, 'isleWish', '流星', { act: () => wishDo(), label: '許願' }); MS.wishIt.off = true; MS.wishIt.wp = new THREE.Vector3();
    { const [x, z] = LIFT, y = G(x, z) + .03; MS.lift = new THREE.Mesh(new THREE.CircleGeometry(1.2, 24), new THREE.MeshBasicMaterial({ color: '#dfe6ff', transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); MS.lift.rotation.x = -Math.PI / 2; MS.lift.position.set(x, y, z); MS.lift.visible = false; MS.lift.name = 'isleMoonLift'; W.scene.add(MS.lift);
      const hb = new THREE.Mesh(new THREE.BoxGeometry(2.4, .5, 2.4)); hb.position.set(x, y + .25, z); W.scene.add(hb); hb.updateMatrixWorld(); MS.liftIt = addInter(hb, 'station', 'isleMoonLift', '月光', { act: () => liftAct(), label: '站進月光，跟著月光上去' }); MS.liftIt.off = true; }
    isleJob('museum', (function* () { buildShell(); yield; MS.built = true; })(), 6);
  }
  function late() {
    guiReg(); const sky = sk(); if (!sky) return;
    for (const k of KEYS) if (sky[k] == null) sky[k] = fresh()[k];
    MS.tgt = unitTarget(sky.st, S.fans, S.earned, sky.fest); MS.show = Math.min(sky.sh || 0, MS.tgt); MS.gUp = 0; MS.lastT = DN.t; MS.U.dome.value = sky.fest >= 3 ? 1 : 0;
    if (sky.st >= 8 && sky.fest >= 3 && !S.done) { S.done = true; S.dreamSeen = 1; }
    groundSign(); wkCur(); exhibitsBuild(); MS.atDirty = true;
    try { document.fonts.load('400 40px "Slime Hand"').then(() => { MS.atDirty = true; }).catch(() => { }); } catch (e) { }
  }
  // 展台、留言簿的介面：GUIS／RENDER／PROP 加兩種、#gbody 補兩塊 section（Panels.tsx 收到不認得的位置會重新找）
  function guiReg() {
    try {
      const add = (k, t, prop) => { if (!GUIS[k]) GUIS[k] = { t, tabs: [k] }; if (!RENDER[k]) RENDER[k] = () => ui(k); if (!TABN[k]) TABN[k] = t; if (!PROP[k]) PROP[k] = prop;
        const gb = document.getElementById('gbody'); if (gb && !document.getElementById('p-' + k)) { const s = document.createElement('section'); s.className = 'panel'; s.id = 'p-' + k; const d = document.createElement('div'); d.className = 'rx'; d.dataset.rx = k; s.appendChild(d); gb.appendChild(s); } };
      add('isleMus', '博物館展台', 'vitrine'); add('isleBook', '留言簿', 'isleBook');
    } catch (e) { isleErr(e, 'museum.guiReg'); }
  }

  /* ---------- 每格 ---------- */
  function slow() {
    const sky = sk(); MS.tgt = unitTarget(sky.st, S.fans, S.earned, sky.fest);
    if (MS.show > MS.tgt + 1e-6 && !CER.on && sky.fest < 3) { MS.show = MS.tgt; commit(); } // 開發者往回跳步
    if (isleStOpen() !== MS.stOpen || wkSig() !== MS.wkSig) buildShell();
    const dC = P ? Math.hypot(P.x - C.x, P.z - C.z) : 1e9;
    MS.near = ISLE.on && P.y > 150 && dC < 80; MS.near2 = ISLE.on && dC < 150; MS.inside = ISLE.on && P.y > SEE.y && dC < INSIDE;
    MS.seeing = seeing();
    if (MS.tgt > MS.show && !MS.seeing && ISLE.on && P.y > SEE.y && dC < SEE.d) { if ((MS.knockT -= .5) <= 0) { MS.knockT = SEE.knock; snd((ac, t) => { for (let i = 0; i < 3; i++) noise(ac, t + i * .22, .06, 900, 2, .06, 'bandpass'); }); if (!MS.hinted) { MS.hinted = true; think('工地那邊好像有動靜……'); } } }
    if (sky.fest >= 3 && !MS.near && !CER.on) CER.letter = 0; // 開館後走遠了：賓客散去
    festSlow(); dailySlow(); photoSlow(); exhibitsBuild(); atlasMeshes();
    if (MS.dirty && (!MS.playing || MS.show >= MS.tgt)) { MS.dirty = false; save(); }
    const n = Math.floor(MS.show + 1e-6), open = sky.fest >= 3;
    MS.peds.forEach((it, i) => { it.off = !ISLE.on || n <= UI_.hall || (i === 8 && !open); const p = sky.mus[i]; it.label = p ? `看看展台上的${prodLine(p)}` : '擺一件作品上去'; });
    if (MS.bookIt) MS.bookIt.off = !ISLE.on || n <= UI_.open; if (MS.posterIt) MS.posterIt.off = !ISLE.on || n <= UI_.open;
    if (MS.liftIt) { const on = liftOn(); MS.liftIt.off = !on; MS.lift.visible = on; }
    if (MS.atDirty && (MS.near2 || !MS.fontOk)) { atlasDraw(); MS.fontOk = true; }
  }
  function step(dt, t) {
    if (!MS.built || !S || !S.sky) return;
    if ((MS.sec += dt) >= .5) { MS.sec = 0; slow(); }
    const sky = sk(); if (sky.mus.some(Boolean)) S.fans += dt * fansRate();
    if (MS.lift && MS.lift.visible) MS.lift.material.opacity = .35 + .2 * Math.sin((W.t || 0) * 2.4);
    if (!ISLE.on) { if (MS.exM) MS.exM.visible = false; if (MS.atIn) MS.atIn.visible = false; return; }
    showStep(dt); cerStep(dt); npcStep(dt); fxStep(dt); wishStep(dt); lightStep(dt);
    if (MS.exM) MS.exM.visible = MS.inside && MS.exM.userData.n > 0; if (MS.atIn) MS.atIn.visible = MS.inside && MS.show > UI_.hall;
  }
  function env(dt) { const sky = S.sky; if (!sky) return; if (!CER.on) MS.U.dome.value += ((sky.fest >= 3 ? 1 : 0) - MS.U.dome.value) * Math.min(1, dt * 2); }
  function draw() { moonDraw(); meteorDraw(); }

  /* ---------- 目標列（quest 在 st ≥ 7 時先問 api.objective） ---------- */
  function musObjective(early) {
    const sky = S.sky; if (!sky || sky.st < 7) return null; if (early && !ISLE.on) return null; if (!early && !ISLE_LIVE && !ISLE.on) return null;
    const c = '#c4b5fd', pz = { x: plazaX(), z: plazaZ(), y: PLAZA.y };
    if (sky.fest === 0 && !(S.moon && S.moon.b)) return { t: '等巨樹開花', d: '穹頂的天窗在等月光。回月光谷，讓巨樹在夜裡開花（第二幕）。', x: 48, z: 35.2, c, n: '月光巨樹' };
    if (sky.fest === 1) return Object.assign({ t: '月光祭快到了', d: '城裡的人說要辦月光祭：下午開始，入夜後到月光之巔剪綵。', c, n: '剪綵廣場' }, pz);
    if (sky.fest === 2) {
      if (CER.on) return null;
      if (DN.t >= FEST.cutEnd) return Object.assign({ t: '明晚剪綵', d: '今晚月亮快下去了。明晚入夜，賓客還會在剪綵廣場等你。', c, n: '剪綵廣場' }, pz);
      if (DN.t < FEST.start) return Object.assign({ t: '今晚剪綵', d: '月光祭下午開始。入夜後，賓客會在月光之巔的剪綵廣場等你。', c, n: '剪綵廣場' }, pz); // 白天（隔天早上）不說「今晚月亮快下去了」
      if (!MS.gUp) return Object.assign({ t: '月光祭', d: '入夜後，賓客會跟著月光到月光之巔的剪綵廣場，等你剪綵。', c, n: '剪綵廣場' }, pz);
      { const E = TOUCH ? '點擊' : '按 E'; return { t: '去剪綵', d: `賓客都到了。站到彩帶前、離博物館遠一點（月亮才看得到），${E}剪綵。`, x: rsX(RIB.r + 2, 0), z: rsZ(RIB.r + 2, 0), y: PLAZA.y, c, n: '彩帶', here: `站在彩帶前${E}。` }; }
    }
    if (sky.fest >= 3) {
      if (sky.col.d === localDay() && sky.col.who && !sky.col.done && COLLECT[sky.col.who]) { const nd = NPC_DEF.find(n => n.id === sky.col.who); return { t: '今天的收藏家', d: `${nd ? nd.name : ''}想要${COLLECT[sky.col.who].w}。`, x: rsX(BOOK[0] + 1, BOOK[1] + 1.3), z: rsZ(BOOK[0] + 1, BOOK[1] + 1.3), y: PLAZA.y, c, n: '收藏家', quiet: 1 }; }
      const wk = sky.wk; if (wk.w === weekNo() && !wk.s) return { t: '本週展覽：' + THEMES[wk.k].n, d: `台座上符合的作品 ${themeCount(wk.k)}/8，6 件就能蓋章。`, x: C.x, z: C.z, y: MS.YF, c, n: '博物館', quiet: 1 };
      return early ? null : { t: '逛逛月光谷', d: '' };
    }
    return null;
  }

  /* ---------- 登記 ---------- */
  isleAddPaper('fest', { v: 'letter', name: '奶奶的信・月光祭', head: '親愛的孩子：', get b() { return [(typeof DREAM_TXT !== 'undefined' && (DREAM_TXT[S.branch] || DREAM_TXT.shop)) || '', '月光把博物館點亮了，奶奶的夢想也是。', '博物館的門會一直開著，想捏就回來吧。']; }, sig: '——奶奶', onFile: () => festDone() });
  isleAddPaper('isle_col', { v: 'note', name: '收藏家名冊', get b() { const n = S.sky ? S.sky.col.got.length : 0; return [`來過的收藏家：${n} 位`, '每一位都在名冊上蓋了自己的印章。']; }, sig: '——月光之巔的博物館' });
  const def = isleModule('museum', {
    order: 75,
    build, late, step, env, draw,
    refresh() { if (!MS.built || !S.sky) return; MS.tgt = unitTarget(S.sky.st, S.fans, S.earned, S.sky.fest); if (S.sky.fest < 3 && MS.show > MS.tgt) MS.show = MS.tgt; MS.show = Math.max(MS.show, Math.min(S.sky.sh || 0, MS.tgt)); buildShell(); commit(); MS.U.dome.value = S.sky.fest >= 3 ? 1 : 0; },
    save: { keys: KEYS, fresh, san, fix },
    net: {
      sign: { f: { to: ['s', 64], a: ['i', 0, 7] }, rate: 2, recv(m, pl) { // 朋友替你簽名：to 是你、他離留言簿 ≤ 10 m（位置用房主轉發的狀態）
        if (!pl || !S.sky || typeof NET === 'undefined' || m.to !== NET.me || m.a == null) return; const bx = rsX(...BOOK), bz = rsZ(...BOOK);
        if (dist3(pl.x, pl.y, pl.z, bx, vis(bx, bz) + 1, bz) > 10) return;
        if (bookAdd(pl.name || '朋友', pl.color, m.a, localDay())) { save(); try { note('mus', `${pl.name} 在你的留言簿寫了「${BOOK_LINES[m.a]}」`); fx3(V1.set(pl.x, pl.y + 2.2, pl.z), '♥', '#f472b6'); } catch (e) { } if (GUI.kind === 'isleBook') ui('isleBook'); } } },
      cut: { f: {}, rate: 5, recv(m, pl) { if (!pl || !S.sky) return; if (dist3(pl.x, pl.y, pl.z, plazaX(), PLAZA.y + 1, plazaZ()) > 20) return; if (cutReady(false)) cutStart('net'); } },
    },
    ui: {
      mus() {
        const sky = S.sky; if (!sky || MS.show <= UI_.hall) return { slots: [], pick: [] }; const open = sky.fest >= 3, wk = wkCur(), th = THEMES[wk.k];
        const slots = []; for (let i = 0; i < (open ? 9 : 8); i++) slots.push({ i, p: sky.mus[i] || null, name: i === 8 ? '月光台' : `展台 ${i + 1}` });
        return { at: MS.at != null && MS.at < slots.length ? MS.at : undefined, slots, pick: S.stock.slice(), fpm: fansRate() * 60, wk: open ? { t: th.n, sp: SPECIES.filter(s => th.f(s)).map(s => s.id) } : undefined };
      },
      book() { const sky = S.sky; if (!sky) return null; return { list: sky.book.map(e => Object.assign({ n: e.n, c: e.c, w: e.w, d: e.d }, e.r ? { npc: (NPC_DEF.find(n => n.id === e.r) || {}).top || true } : {})), lines: BOOK_LINES.slice(), friends: bookFriends() }; },
    },
    cmd: {
      mus(arg) { const [k, a, b] = String(arg || '').split(':'); if (k === 'put') slotPut(+a, +b); else if (k === 'take') slotTake(+a); },
      book(arg) { const [k, a, ...rest] = String(arg || '').split(':'), id = rest.join(':'); if (k !== 'sign' || !(+a >= 0 && +a <= 7) || !id || MS.signed.has(id)) return; if (isleSend('sign', { to: id, a: +a })) { MS.signed.add(id); try { sfx.paper('slide'); } catch (e) { } } ui('isleBook'); },
    },
    dev: {
      // quest 的 isleDev('st', n) 跳步時呼叫：月光祭與開館的欄位照「第 n 步剛完成」設（建築照樣等看見才演）
      st(n) { const sky = S.sky; n = Math.max(0, Math.min(8, Math.round(+n || 0))); sky.fest = n >= 8 ? 3 : n === 7 ? (S.moon && S.moon.b ? 1 : 0) : 0; sky.guests = sky.fest ? (sky.guests.length ? sky.guests : pickGuests(S.npc)) : []; sky.gUp = 0; if (sky.fest < 3) sky.photo = null; if (n >= 8) { S.done = true; S.dreamSeen = 1; } CER.on = false; CER.letter = 0; MS.gUp = 0; MS.U.dome.value = sky.fest >= 3 ? 1 : 0; return sky.fest; },
      fest(n) { const sky = S.sky; sky.fest = Math.max(0, Math.min(3, Math.round(+n || 0))); if (sky.fest && !sky.guests.length) sky.guests = pickGuests(S.npc); if (sky.fest === 3) festDone(); objSig = ''; save(); return sky.fest; },
      cut() { const sky = S.sky; if (DN.t < FEST.up || DN.t >= FEST.cutEnd) W.dnOff = (W.dnOff || 0) + (((420 - DN.t) % DAY_LEN) + DAY_LEN) % DAY_LEN; if (sky.fest !== 2) { sky.fest = 2; if (!sky.guests.length) sky.guests = pickGuests(S.npc); } MS.gUp = sky.gUp = 1; isleTpTo(rsX(14.9, 0), rsZ(14.9, 0), PLAZA.y, yawAz(126)); P.pitch = .5; return 'ok'; },
      show(n) { MS.tgt = unitTarget(S.sky.st, S.fans, S.earned, S.sky.fest); MS.show = n === 'all' || n == null ? MS.tgt : Math.max(0, Math.min(MS.tgt, +n)); commit(); return MS.show; },
      musFill() { const ids = ['ice', 'coral', 'lava', 'honey', 'salt', 'aurora', 'grass', 'obsid']; S.sky.mus = S.sky.mus.map((p, i) => p || (i < 8 ? { id: S.nextId++, sp: ids[i], crisp: .6 + i * .05, dur: 100, deco: [], cracks: [], cut: ['star', 'heart', 'thick', null][i % 4] || undefined, t: Date.now() } : null)); exhibitsBuild(); save(); return S.sky.mus.filter(Boolean).length; },
      wish() { MS.cd = 0; MS.look = WISH.look + 1; MS.mt = -1; meteorSpawn(); return !!MS.mb; },
      musState() { return { show: MS.show, tgt: MS.tgt, playing: MS.playing, seeing: MS.seeing, inside: MS.inside, near: MS.near, gUp: MS.gUp, cer: Object.assign({}, CER), YF: MS.YF, YD: MS.YD, wallBot: MS.wallBot, sh: S.sky.sh, fest: S.sky.fest, act: MS.act.map(a => a.join(':')), tris: MS.geo ? MS.geo.drawRange.count / 3 : 0 }; },
      shots: { // ISLE.dev.shot(名)：[x, z, y, yaw, pitch]
        museum: [-11.0, -43.1, 210.4, -126 * D2R, .12],  // 剪綵廣場往 126° 看博物館
        cutmoon: [rsX(14.9, 0), rsZ(14.9, 0), 210.4, -126 * D2R, .65], // 剪綵位置抬頭：月亮在穹頂上方
        rotunda: [C.x - 2 * Math.sin(126 * D2R), C.z + 2 * Math.cos(126 * D2R), 210.7, -126 * D2R, .1], // 圓廳裡往照片牆看
        peds: [C.x, C.z, 210.7, -(MU.pedAz + 180) * D2R, -.1], // 圓廳中央往 148.5° 的台座看
        porch: [rsX(11.2, .5), rsZ(11.2, .5), 210.4, -126 * D2R, .0], // 門廊：留言簿、展櫃、海報、招牌
      },
    },
    api: {
      stage: () => S.sky ? stageOf(S.sky.st, S.sky.fest) : 0,
      festOn: () => !!(S.sky && S.sky.fest === 2),
      objective: early => musObjective(early),
      gUp: () => MS.gUp,
      shown: () => MS.show,
      cutting: () => CER.on,
    },
    objective(early) { const q = ISLE.mod.quest; if (q && typeof q.objective === 'function') return null; return musObjective(early); }, // quest 自己會先問 api.objective；quest 還沒有 objective 時才由這裡回
  });
  def._t = { UNITS, UN, unitTarget, stageOf, pickGuests, colWants, colPick, themeDefault, wishPick, rayHitsSphere, san, fix, fresh, KEYS, BOOK_LINES, THEMES, COLLECT };
})();

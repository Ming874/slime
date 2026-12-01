// 第 5 堂空島 A4 史萊姆（sky-slimes.js）的單元測試：種類登記、存檔 sl 吃亂資料與舊存檔、風鈴合奏的訊息綱要與房主檢查、純函式（題目、上限、彩虹夾角）
// 依據：docs/lesson5-impl-plan.md 4.2 A4（L-1、L-3、L-5、L-6、L-7 的程式部分）、drafts/slimes.md 5.6、5.7、5.9、5.17
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSky } from './sky-vm.mjs';

const SP = { grass: {}, honey: {}, ice: {}, moonl: {}, cloud: {}, rainbow: {}, chime: {} };
const NET = { on: true, host: false, room: 'ABC', me: 'squishlab-me', players: new Map() };
const K = loadSky({ SP, NET });
const M = K.ISLE.mod.slimes, PU = M.pure;
const J = o => o === undefined ? o : JSON.parse(JSON.stringify(o)); // vm 裡的物件原型不同：比內容就好
const deq = (a, b, m) => assert.deepEqual(J(a), J(b), m);
const ctx = () => { // 和 sky.js isleCtx 一樣的工具（只拿來直接測 sanSl）
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  return {
    int: (v, a, b, d) => { v = +v; return isFinite(v) ? clamp(Math.round(v), a, b) : d; }, obj: v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {},
    day: v => { v = Math.floor(+v); return isFinite(v) && v >= 0 ? Math.min(v, 1e7) : 0; },
    bits: (v, n) => { v = Math.floor(+v); const m = Math.pow(2, n || 16) - 1; return isFinite(v) && v >= 0 ? Math.min(v, m) : 0; },
  };
};

function checkSl(o) {
  assert.equal(typeof o, 'object');
  deq(Object.keys(o).sort(), ['bell', 'd', 'f', 'hue', 'n', 'pen', 'q', 'seed', 'song', 'vial'].sort(), '未知欄位或缺欄位');
  assert.ok(Number.isInteger(o.d) && o.d >= 0);
  for (const [k, a] of [['cloud', 999], ['rainbow', 999], ['bell', 99]]) assert.ok(Number.isInteger(o.n[k]) && o.n[k] >= 0 && o.n[k] <= a, 'n.' + k);
  for (const k of ['cloud', 'rainbow', 'chime']) assert.ok(Number.isInteger(o.q[k]) && o.q[k] >= 0 && o.q[k] <= 99, 'q.' + k);
  assert.equal(o.hue.length, 7); for (const v of o.hue) assert.ok(Number.isInteger(v) && v >= 0 && v <= 999);
  assert.ok(o.vial >= 0 && o.vial <= 127); assert.ok(o.bell >= 0 && o.bell <= 99999); assert.ok(o.seed >= 0 && o.seed <= 2147483646);
  assert.ok(o.song === 0 || o.song === 1); assert.ok(o.pen >= 0 && o.pen <= 99999); assert.ok(o.f >= 0 && o.f <= 65535);
  assert.ok(!('owe' in o), 'owe 移到 S.sky.shop（計畫書 2.14）');
}

test('L-1 種類：接在最後的順序 cloud／rainbow／chime、zone forest、w 0、sky＝島代號、rar 1～4', () => {
  deq(K.ISLE_SPECIES.map(s => s.id), ['cloud', 'rainbow', 'chime']);
  const want = { cloud: 'R', rainbow: 'W', chime: 'B' };
  for (const s of K.ISLE_SPECIES) { assert.equal(s.zone, 'forest'); assert.equal(s.w, 0); assert.equal(s.sky, want[s.id]); assert.ok(s.rar >= 1 && s.rar <= 4); }
  const by = Object.fromEntries(K.ISLE_SPECIES.map(s => [s.id, s]));
  assert.equal(by.cloud.price, 34); assert.equal(by.rainbow.price, 54); assert.equal(by.chime.price, 50); // 表 5-1
  assert.equal(by.cloud.wear, .5); assert.equal(by.rainbow.wild, 1); assert.equal(by.chime.fanK, 2); assert.equal(by.rainbow.grad.length, 7); // 表 5-10a
});

test('L-6 資料：虹片 hue0～hue6（isle:1、pack hue、v .08）、雲朵零件包（isle:1、¥2,400）、加工個性只用現有參數、雲圈便條', () => {
  for (let i = 0; i < 7; i++) { const d = K.ISLE_DECO['hue' + i]; assert.ok(d, 'hue' + i); assert.equal(d.isle, 1); assert.equal(d.pack, 'hue'); assert.equal(d.v, .08); assert.match(d.n, /虹片$/); }
  assert.ok(!K.ISLE_PACKS.hue, '虹片不是零件包（Decor.tsx 用這個分辨）');
  deq(K.ISLE_PACKS.sky && [K.ISLE_PACKS.sky.cost, K.ISLE_PACKS.sky.isle, K.ISLE_PACKS.sky.open], [2400, 1, 3]);
  for (const k of ['skypuff', 'skybow', 'skybell']) { assert.equal(K.ISLE_DECO[k].pack, 'sky'); assert.ok(!K.ISLE_DECO[k].isle, '零件包的零件不扣存量'); assert.ok(K.ISLE_DECO[k].v <= .09); }
  const ok = new Set(['m', 'tag', 't', 'tol', 'dur', 'pf', 'peek', 'zs', 'swing', 'lag', 'acc', 'w', 'still', 'grow', 'breathe', 'ts', 'tw', 'hot', 'jump', 'rise']);
  for (const [k, q] of Object.entries(K.ISLE_QUIRK)) { for (const f of Object.keys(q)) assert.ok(ok.has(f), k + '.' + f); assert.ok([0, 1, 2].includes(q.m)); }
  deq(Object.keys(K.ISLE_LOOK).sort(), ['chime', 'cloud', 'rainbow']);
  const pen = K.ISLE_PAPERS.isle_pen; assert.ok(pen && pen.v === 'note'); assert.ok(pen.b.join('').length <= 40, '便條 ≤ 40 字');
});

test('模組登記：存檔鍵只有 sl、slime 掛勾齊全、net 三個小類、ui hue、api give', () => {
  assert.equal(M.order, 40);
  deq(M.save.keys, ['sl']);
  for (const k of ['spawn', 'move', 'vis', 'steer', 'y', 'hit', 'label', 'holdT', 'feat', 'jelly', 'slice', 'decoUse']) assert.equal(typeof M.slime[k], 'function', k);
  deq(Object.keys(M.net).sort(), ['bell', 'breset', 'note']);
  assert.equal(M.net.bell.from, 'host');
  assert.equal(typeof M.ui.hue, 'function'); assert.equal(typeof M.api.give, 'function');
  for (const n of ['clouds', 'rainbow', 'chime', 'moongrass']) assert.equal(M.dev.shots[n].length, 5, n);
});

test('存檔 sl：fresh 合法；吃亂資料不丟例外、結果在範圍內；沒有 sl 的舊存檔＝預設；正常的讀檔不變', () => {
  checkSl(K.isleFresh().sl);
  const bad = [undefined, null, 0, 'x', [], [1, 2], true, { d: -5, n: 'x', q: [], hue: [1, 2, 3], vial: 999, bell: -1, seed: 1e12, song: 7, pen: NaN, f: 1e9, owe: 300 },
    { n: { cloud: 1e9, rainbow: -1, bell: '3' }, q: { cloud: 1e9, chime: 'a' }, hue: ['5', null, {}, 1e9, -3, 2.6, Infinity, 9], vial: '127', seed: '42' },
    { d: '20000', hue: '1,2,3', vial: 128.7, f: -1 }, { __proto__: { n: { cloud: 5 } } }, { evil: '<script>', hue: Array(1000).fill(3) }];
  for (const o of bad) { let r; assert.doesNotThrow(() => { r = K.isleSan({ sl: o }, {}); }); checkSl(r.sl); }
  const r = K.isleSan({ sl: { hue: [1, 2, 3], owe: 300, vial: 999, seed: 1e12 } }, {}).sl;
  deq(r.hue, [1, 2, 3, 0, 0, 0, 0]); assert.equal(r.vial, 127); assert.equal(r.seed, 2147483646); assert.ok(!('owe' in r));
  deq(K.isleSan({}, {}).sl, PU.slFresh());                 // 沒有 S.sky.sl（M0 之前的存檔、v0）
  deq(K.isleSan(undefined, {}).sl, PU.slFresh());          // 沒有 S.sky
  const good = { d: 20420, n: { cloud: 12, rainbow: 3, bell: 2 }, q: { cloud: 21, rainbow: 5, chime: 11 }, hue: [1, 0, 4, 0, 2, 0, 9], vial: 37, bell: 5, seed: 123456, song: 1, pen: 3, f: 257 };
  deq(K.isleSan({ sl: good }, {}).sl, good);                 // 正常的 sl 讀檔後完全不變
  deq(K.isleSan(K.isleSan({ sl: good }, {}), {}).sl, good);  // 再存再讀一次也不變
  assert.ok(JSON.stringify(PU.sanSl({ hue: Array(7).fill(999), n: { cloud: 999, rainbow: 999, bell: 99 }, q: { cloud: 99, rainbow: 99, chime: 99 }, bell: 99999, seed: 2147483646, pen: 99999, vial: 127, f: 65535, d: 1e7, song: 1 }, ctx())).length < 300);
});

test('存檔 sl：sanitize 不碰 localDay／OWN／PAPERS（暫時死區，1.3）', () => {
  const boom = w => () => { throw new Error('sanitize 碰了 ' + w); };
  const T = loadSky({ SP, NET, localDay: boom('localDay'), nStr: boom('nStr') }); // OWN／PAPERS 在 vm 裡本來就沒有：碰了就是 ReferenceError
  assert.doesNotThrow(() => T.isleSan({ sl: { d: 3, n: { cloud: 5 } } }, {}));
  assert.equal(T.isleSan({ sl: { d: 3, n: { cloud: 5 } } }, {}).sl.n.cloud, 5);
});

test('L-7 多人：note／bell／breset 經 isleClean 只留綱要欄位、夾住範圍', () => {
  deq(K.isleClean({ t: 'isle', k: 'note', a: 99, x: 5, from: 'evil' }), { t: 'isle', k: 'note', a: 7 });
  deq(K.isleClean({ t: 'isle', k: 'note', a: -3 }), { t: 'isle', k: 'note', a: 0 });
  deq(K.isleClean({ t: 'isle', k: 'note', a: 'x' }), { t: 'isle', k: 'note' });          // 型別錯：丟欄位
  deq(K.isleClean({ t: 'isle', k: 'bell', sd: 1e12, junk: '<b>' }), { t: 'isle', k: 'bell', sd: 2147483647 });
  deq(K.isleClean({ t: 'isle', k: 'bell', sd: 4.6 }), { t: 'isle', k: 'bell', sd: 5 });
  deq(K.isleClean({ t: 'isle', k: 'breset', a: 3, b: [1] }), { t: 'isle', k: 'breset' });
  assert.equal(K.isleClean({ t: 'isle', k: 'bellSeed', seed: 3 }), null);                              // 草稿的舊名字：不認得
  for (const m of [null, 5, 'note', { t: 'isle' }, { k: 'note' }, { t: 'isleH', k: 'note', a: 1 }]) assert.doesNotThrow(() => K.isleClean(m));
});

test('L-7 多人：房主檢查（bell 只有房主能發；遠端送來的 bell 被丟掉；note／breset 照常轉發）', () => {
  const T = loadSky({ SP, NET: { on: true, host: true, room: 'ABC', me: 'squishlab-abc', players: new Map() } });
  assert.equal(T.isleHost('p1', { t: 'isle', k: 'bell', sd: 9 }, {}, true), true);   // 遠端冒充房主：丟掉
  assert.equal(T.isleHost('p2', { t: 'isle', k: 'note', a: 1 }, {}, true), false);   // 交給 game.js 照舊轉發
  assert.equal(T.isleHost('p3', { t: 'isle', k: 'breset' }, {}, true), false);
  assert.equal(T.isleHost('p4', { t: 'isleH', k: 'note', a: 1 }, {}, true), true);   // isleH 不轉發
});

test('L-7 多人：收到的 bell 只認房主送的（isleNet 檢查 from）', () => {
  const got = [];
  const T = loadSky({ SP, NET: { on: true, host: false, room: 'ABC', me: 'squishlab-me', players: new Map() } });
  const def = T.ISLE.mod.slimes.net.bell, orig = def.recv; def.recv = (m) => got.push(m.sd);
  T.isleNet({ t: 'isle', k: 'bell', sd: 11, from: 'squishlab-zzz' }); // 不是房主
  T.isleNet({ t: 'isle', k: 'bell', sd: 13, from: 'squishlab-abc' }); // 房主（房號小寫）
  T.isleNet({ t: 'isle', k: 'bell', sd: 15 });                        // 沒有 from
  deq(got, [13]);
  def.recv = orig;
});

test('合奏的 sd：seed 和隻數一起編，解得回來', () => {
  for (const [seed, n] of [[1, 8], [123456, 5], [1073741822, 8], [7, 5]]) { const d = PU.sdDec(PU.sdEnc(seed, n)); assert.equal(d.seed, seed); assert.equal(d.n, n); }
  assert.ok(PU.sdEnc(2147483646, 8) <= 2147483647);
});

test('風鈴題目：100 個 seed 都是 0～n−1 的排列、|τ| ≤ 0.5；同一個 seed 同一題；保底的 τ', () => {
  for (const n of [8, 5]) for (let s = 1; s <= 100; s++) {
    const p = PU.bellLayout(s * 7919, n); deq([...p].sort((a, b) => a - b), [...Array(n).keys()]);
    assert.ok(Math.abs(PU.kendall(p)) <= .5, `seed ${s} τ ${PU.kendall(p)}`);
    deq(PU.bellLayout(s * 7919, n), p);
  }
  assert.ok(Math.abs(PU.kendall([3, 7, 0, 5, 2, 6, 1, 4])) <= .5); assert.ok(Math.abs(PU.kendall([2, 4, 0, 3, 1])) <= .5);
  assert.equal(PU.kendall([0, 1, 2, 3]), 1); assert.equal(PU.kendall([3, 2, 1, 0]), -1);
});

test('風鈴的長短（表 5-7a）：排名越低（音越低）越長；r＝0 的身體底離步道 0.97 m、鈴舌 ≥ 0.72 m', () => {
  for (const lw of [false, true]) {
    const n = lw ? 5 : 8; let prev = Infinity;
    for (let r = 0; r < n; r++) { const tot = PU.ropeOf(r, lw) + PU.lenOf(r, lw); assert.ok(tot < prev); prev = tot; const bottom = PU.CH.bar - tot; assert.ok(bottom >= .96, `r ${r} 底 ${bottom}`); assert.ok(bottom - PU.CH.clap >= .71); }
  }
  assert.ok(Math.abs(PU.CH.bar - PU.ropeOf(0, false) - PU.lenOf(0, false) - .97) < .02);
});

test('L-5 每日上限：任務還缺的份數加在當天；換日才重算；所有收成都算', () => {
  const b = { st: 1, br: [0, 0, 0], rack: [0, 0, 0, 0, 0] }, c = PU.slFresh();
  assert.equal(PU.needLeft(b, 'cloud'), 21); assert.equal(PU.needLeft(b, 'chime'), 11); assert.equal(PU.needLeft(b, 'rainbow'), 5);
  assert.equal(PU.needLeft({ st: 3, br: [10, 6, 6], rack: [2, 1, 0] }, 'cloud'), 3);
  assert.equal(PU.needLeft({ st: 5, rack: [5, 5, 5] }, 'chime'), 0); assert.equal(PU.needLeft(null, 'cloud'), 0);
  assert.equal(PU.dayRoll(c, 100, b), true); assert.equal(PU.dayRoll(c, 100, b), false);
  assert.equal(PU.capOf(c, 'cloud'), 51); assert.equal(PU.capOf(c, 'rainbow'), 17); assert.equal(PU.capOf(c, 'chime'), 3 + 2); // 例：st 1、雲朵還缺 21 → 當天 51 份
  c.n.cloud = 50; assert.equal(PU.capOK(c, 'cloud'), true); c.n.cloud = 51; assert.equal(PU.capOK(c, 'cloud'), false);
  b.br[0] = 10; assert.equal(PU.capOf(c, 'cloud'), 51);   // 中途交了／做成捏捏：當天的量不變
  c.f = 7 | 256; PU.dayRoll(c, 101, { st: 8 });             // 現實的日子換了：歸零、重算、今天的提示旗標清掉（七色瓶的不清）
  deq(c.n, { cloud: 0, rainbow: 0, bell: 0 }); assert.equal(PU.capOf(c, 'cloud'), 30); assert.equal(PU.capOf(c, 'chime'), 3); assert.equal(c.f, 256);
  c.n.bell = 3; assert.equal(PU.capOK(c, 'chime'), false); assert.equal(PU.capOK(c, 'moonl'), true); // 月光不設上限
  const d = PU.slFresh(); PU.dayRoll(d, 5, { st: 2, br: [10, 6, 1], rack: [0, 0, 0] }); assert.equal(PU.capOf(d, 'chime'), 3 + Math.ceil(10 / 6)); // st 2、風鈴還缺 5（雲橋②）＋5（展廳）
});

test('彩虹（5.6）：驗算表的站位夾角、帶子的淡入淡出、白天的頭尾', () => {
  const th = PU.antiAng(-48.8, 150.8, -15.0, -45.6, 152.02, -12.7); assert.ok(Math.abs(th - 39.0) < .6, '東南岸 ' + th);
  const th2 = PU.antiAng(-49.0, 150.2, -18.5, -44.2, 152.02, -17.1); assert.ok(Math.abs(th2 - 39.1) < .6, '東岸 ' + th2);
  const th3 = PU.antiAng(-51.5, 150.5, -14.0, -51.0, 152.02, -10.2); assert.ok(th3 > 47.5, '南岸太高 ' + th3);
  assert.equal(PU.bandK(42), 1); assert.equal(PU.bandK(30), 0); assert.equal(PU.bandK(50), 0); assert.ok(PU.bandK(37) > 0 && PU.bandK(37) < 1);
  assert.equal(PU.dayK(150), 1); assert.equal(PU.dayK(400), 0); assert.equal(PU.dayK(0), 0); assert.ok(PU.dayK(5) > 0 && PU.dayK(5) < 1);
});

test('隻數（表 5-3）：每座島 ≤ 8（LOW ≤ 5），月光 4／3', () => {
  for (const [k, [a, b]] of Object.entries(PU.NUM)) { assert.ok(a <= 8 && b <= 5, k); }
  deq(PU.NUM.M, [4, 3]);
  assert.equal(PU.CL.split[0].reduce((a, b) => a + b, 0), PU.NUM.R[0]); assert.equal(PU.CL.split[1].reduce((a, b) => a + b, 0), PU.NUM.R[1]);
});

test('ui hue：沒有存檔時回 7 個 0（不丟例外）', () => {
  deq(M.ui.hue(), [0, 0, 0, 0, 0, 0, 0]);
});

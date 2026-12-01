// 第 5 堂空島 A7b 博物館與典禮（sky-museum.js）的單元測試：save.san 吃亂資料與舊存檔、fix 規則、net 綱要經 isleClean、純函式。
// 讀檔時（game.js:244）的暫時死區：sky-vm.mjs 的環境裡沒有 OWN、PAPERS、nStr、localDay、W、NPC_IDS——用到就會丟例外，這裡也會失敗。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSky } from './sky-vm.mjs';

const K = loadSky({ SP: { grass: { zone: 'forest', rar: 1 }, honey: { zone: 'forest', rar: 2 }, ice: { zone: 'snow', rar: 2 }, moonl: { zone: 'forest', rar: 4 }, coral: { zone: 'coast', rar: 3 }, cloud: { zone: 'forest', sky: 'R', rar: 2 }, chime: { zone: 'forest', sky: 'B', rar: 3 } } });
const MOD = K.ISLE.mod.museum, T = MOD._t;
const okP = p => !!(p && typeof p === 'object' && ['grass', 'honey', 'ice', 'moonl', 'coral', 'cloud', 'chime'].includes(p.sp) && isFinite(+p.id));
const fixP = p => { p.crisp = Math.max(0, Math.min(1, +p.crisp || .5)); p.deco = Array.isArray(p.deco) ? p.deco : []; p.cracks = Array.isArray(p.cracks) ? p.cracks.slice(-30) : []; return p; };
const san = (o, s = {}) => K.isleSan(o, s, okP, fixP);
const deq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); // vm 裡的物件和這裡的原型不同：比 JSON

function checkMus(o) {
  for (const k of T.KEYS) assert.ok(k in o, '少了 ' + k);
  assert.ok([0, 1, 2, 3].includes(o.fest)); assert.ok([0, 1].includes(o.gUp));
  assert.ok(Array.isArray(o.guests) && o.guests.length <= 6);
  assert.ok(Array.isArray(o.mus) && o.mus.length === 9, 'mus 一定 9 格');
  for (const p of o.mus) assert.ok(p === null || (okP(p) && Number.isInteger(p.id) && p.id >= 0));
  const ids = o.mus.filter(Boolean).map(p => p.id); assert.equal(new Set(ids).size, ids.length, '展品 id 不重複');
  assert.ok(o.ph.every(v => Number.isInteger(v) && v >= 1 && v <= 12) && new Set(o.ph).size === o.ph.length);
  assert.ok(o.book.length <= 24); for (const e of o.book) { assert.ok(typeof e.n === 'string' && e.n.length <= 12 && !/[<>]/.test(e.n)); assert.match(e.c, /^#[0-9a-f]{6}$/); assert.ok(e.w >= 0 && e.w <= 7); assert.ok(Number.isInteger(e.d) && e.d >= 0); }
  assert.ok(Array.isArray(o.col.got) && o.col.got.length <= 11 && Number.isInteger(o.col.d) && [0, 1].includes(o.col.done));
  assert.ok(o.wk.k >= 0 && o.wk.k <= 5 && [0, 1].includes(o.wk.s) && o.wk.got.every(v => v >= 0 && v <= 5));
  assert.ok(o.wish.n >= 0 && o.wish.n <= 5);
  assert.ok(o.vis.ids.length <= 7 && o.vis.ids.every(v => typeof v === 'string' && v.length <= 20));
  assert.ok(Number.isInteger(o.sh) && o.sh >= 0 && o.sh <= T.UN);
  assert.ok(o.photo === null || (Number.isInteger(o.photo.t) && o.photo.g.length <= 6 && o.photo.f.length <= 7));
}

test('登記：存檔鍵、訊息、介面、指令、api', () => {
  deq([...MOD.save.keys].sort(), [...T.KEYS].sort());
  for (const k of ['fest', 'gUp', 'guests', 'mus', 'ph', 'book', 'col', 'wk', 'wish', 'vis']) assert.ok(MOD.save.keys.includes(k), '計畫書的鍵 ' + k);
  assert.ok(MOD.net.sign && MOD.net.cut); assert.ok(MOD.ui.mus && MOD.ui.book); assert.ok(MOD.cmd.mus && MOD.cmd.book);
  for (const f of ['stage', 'festOn', 'objective']) assert.equal(typeof MOD.api[f], 'function');
  assert.ok(K.ISLE_PAPERS.fest && K.ISLE_PAPERS.isle_col, '月光祭的信、收藏家名冊');
});

test('fresh 與沒有欄位的舊存檔', () => {
  const f = K.isleFresh(); checkMus(f); deq(f.mus, Array(9).fill(null));
  for (const o of [undefined, null, {}, { st: 3 }, { v: 1, at: 'P', seen: 3, st: 2 }, { arr: 1, bridge: [1, 1], museum: 4 }]) { const r = san(o); checkMus(r); assert.equal(r.fest, 0); assert.equal(r.sh, 0); }
});

test('save.san 吃亂資料不丟例外、結果在範圍內', () => {
  const cyc = {}; cyc.self = cyc;
  const bad = [
    { fest: 99, gUp: 'x', guests: 'yun', mus: 'x', ph: [0, 13, '5', 5, 5, -1], book: [null, 1, { n: '<b>x</b>', c: 'red' }], col: [], wk: 5, wish: { n: 99, d: -4 }, vis: { ids: [1, '<a>'] }, sh: 1e9, photo: 'x' },
    { fest: -1, guests: ['yun', 'yun', 'bad', 'chen', 'anna', 'leo', 'kai', 'wang', 'zhang', 'mei'], mus: [{ id: 1, sp: 'nope' }, { id: 'a', sp: 'ice' }, null, { id: 2, sp: 'ice', crisp: 9 }, 7, [], { id: 3, sp: 'honey', t: 'x' }, {}, { id: 4, sp: 'grass' }, { id: 5, sp: 'grass' }, { id: 6, sp: 'grass' }] },
    { book: Array.from({ length: 80 }, (_, i) => ({ n: '朋友' + i + '\u0000', c: '#AABBCC', w: i, d: i, r: i % 2 ? 'yun' : 'evil' })) },
    { col: { d: 'x', who: 'chen', done: 5, got: ['yun', 'yun', 'evil', 'chen'] }, wk: { w: -1, k: 9, s: 3, got: [9, 1, 1, '2'] }, vis: { d: 3, ids: Array(30).fill('a'.repeat(50)) } },
    { photo: { t: 123, g: ['yun', 'x', 'yun'], f: [{ c: '#123456', n: '<小明>' }, { c: 'bad' }, null] }, fest: 3, st: 8 },
    { mus: Array(9).fill({ id: 1, sp: 'ice', cracks: Array(40).fill([0, 0, 1, 1]) }) },
    cyc, [], 'museum', 42, true,
  ];
  for (const o of bad) { let r; assert.doesNotThrow(() => { r = san(o, { stock: [], web: [], show: [], nextId: 1 }); }); checkMus(r); assert.ok(JSON.stringify(r).length <= 6000, '太大：' + JSON.stringify(r).length); }
  const r = san(bad[2]); assert.equal(r.book.length, 24); assert.equal(r.book[23].n, '朋友79'); assert.equal(r.book[23].r, 'yun'); assert.ok(!('r' in r.book[22]));
  const b = san(bad[0]); deq(b.ph, [5]); assert.equal(b.book.length, 0);
  const g = san(Object.assign({}, bad[1], { st: 7, fest: 1 })); deq(g.guests, ['yun', 'chen', 'anna', 'leo', 'kai', 'wang']);
});

test('mus：9 格固定位置、壞的格子留 null、id 和庫存撞號就發新號', () => {
  const s = { stock: [{ id: 5, sp: 'ice' }], web: [{ id: 6, sp: 'ice' }], show: [], nextId: 10 };
  const mus = [null, { id: 5, sp: 'ice' }, { id: 'x', sp: 'ice' }, { id: 7, sp: 'grass', t: 1700000000000 }, { id: 7, sp: 'honey' }, null, null, null, { id: 30, sp: 'moonl' }];
  const r = san({ mus }, s);
  assert.equal(r.mus.length, 9); assert.equal(r.mus[0], null); assert.equal(r.mus[2], null, '壞的那一格不往前擠');
  assert.equal(r.mus[8].sp, 'moonl', '月光台的作品留在第 9 格'); assert.equal(r.mus[3].id, 7); assert.equal(r.mus[3].t, 1700000000000);
  assert.ok(r.mus[1].id !== 5 && r.mus[1].id !== 6, '和庫存撞號改發新號'); assert.ok(r.mus[4].id !== 7, '展品之間撞號也改');
  assert.ok(s.nextId > Math.max(...r.mus.filter(Boolean).map(p => p.id)), 'nextId 比所有作品大');
});

test('fix：st 8 → fest 3；st < 7 → fest 0、沒賓客；fest < 3 → 沒有大合照；演到的單位不超過條件', () => {
  assert.equal(san({ st: 8, fest: 0 }).fest, 3);
  const a = san({ st: 6, fest: 2, gUp: 1, guests: ['yun'], photo: { t: 5, g: [], f: [] } }); assert.equal(a.fest, 0); deq(a.guests, []); assert.equal(a.gUp, 0); assert.equal(a.photo, null);
  assert.equal(san({ st: 7, fest: 2, gUp: 1 }).fest, 2);
  assert.equal(san({ st: 7, fest: 1, photo: { t: 5, g: [], f: [] } }).photo, null);
  assert.equal(san({ st: 3, sh: 40 }).sh, 0);
  assert.equal(san({ st: 4, sh: 40 }, { fans: 250 }).sh, 4, '地基＋3 圈牆');
  assert.equal(san({ st: 8, sh: 99 }).sh, T.UN);
});

test('unitTarget：粉絲每 80 一圈、營收每 1,000 一片', () => {
  const U = T.unitTarget;
  assert.equal(U(3, 9999, 99999), 0); assert.equal(U(4, 0, 0), 1); assert.equal(U(4, 79, 0), 1); assert.equal(U(4, 80, 0), 2); assert.equal(U(4, 800, 0), 11);
  assert.equal(U(5, 0, 0), 12); assert.equal(U(6, 0, 999), 13); assert.equal(U(6, 0, 1000), 14); assert.equal(U(6, 0, 40000), 53);
  assert.equal(U(7, 0, 0), 54); assert.equal(U(8, 0, 0), 55); assert.equal(U(7, 0, 0, 3), 55, '開過館視同 st 8');
  assert.equal(T.UNITS[11].k, 'hall'); assert.equal(T.UNITS[53].k, 'dome'); assert.equal(T.UNITS[54].k, 'open');
  deq([0, 3, 4, 5, 6, 7, 8].map(s => T.stageOf(s, 0)), [0, 0, 1, 2, 2, 3, 4]); assert.equal(T.stageOf(7, 3), 4);
});

test('賓客名單、收藏家、輪展、流星', () => {
  deq(T.pickGuests({}), ['yu', 'anna', 'yun']);
  deq(T.pickGuests({ chen: { n: 99 }, zhe: { n: 5 }, mei: { n: 9 }, kai: { n: 2 } }), ['mei', 'zhe', 'yu', 'anna', 'yun'], '陳伯伯不上山、聊不到 3 次的不算');
  const w = T.COLLECT.mei, coral = { zone: 'coast', rar: 3 };
  assert.ok(T.colWants(w, { sp: 'coral', cut: 'star', crisp: .5, deco: [1, 2, 3] }, coral));
  assert.ok(!T.colWants(w, { sp: 'coral', cut: 'star', crisp: .5, deco: [1] }, coral)); assert.ok(!T.colWants(w, { sp: 'coral', cut: 'heart', crisp: .9, deco: [1, 2, 3] }, coral));
  assert.ok(T.colWants(T.COLLECT.wang, { sp: 'coral', crisp: .8 }, coral)); assert.ok(!T.colWants(T.COLLECT.wang, { sp: 'coral', crisp: .6 }, coral));
  assert.equal(T.colPick([], 5), 'yun'); assert.equal(T.colPick(['yun', 'zhe'], 5), 'mei');
  assert.equal(T.themeDefault(7, []), 1); assert.equal(T.themeDefault(7, [1]), 0); assert.equal(T.themeDefault(7, [0, 1, 2, 3, 4, 5]), 1);
  const n = {}; for (let i = 0; i < 1000; i++) { const sp = T.wishPick(i / 1000); n[sp] = (n[sp] || 0) + 1; }
  deq(Object.keys(n).sort(), ['chime', 'cloud', 'moonl', 'rainbow']); assert.ok(Math.abs(n.cloud - 300) <= 2 && Math.abs(n.rainbow - 200) <= 2);
  assert.ok(T.rayHitsSphere(0, 0, 0, 0, 0, -1, 100, 0, 0, -50, 5)); assert.ok(!T.rayHitsSphere(0, 0, 0, 0, 0, -1, 30, 0, 0, -50, 5), '球在線段之外');
  assert.ok(!T.rayHitsSphere(0, 0, 0, 0, 1, 0, 100, 0, 0, -50, 5));
});

test('net 綱要經 isleClean：sign 截字、夾住；cut 沒有欄位', () => {
  const a = K.isleClean({ t: 'isle', k: 'sign', to: '<x>' + 'y'.repeat(100), a: 99, from: 'spoof', evil: 1 });
  deq(Object.keys(a).sort(), ['a', 'k', 't', 'to']); assert.equal(a.a, 7); assert.equal(a.to.length, 64); assert.ok(!/[<>]/.test(a.to));
  assert.equal(K.isleClean({ t: 'isle', k: 'sign', to: 'p1', a: -3 }).a, 0);
  deq(K.isleClean({ t: 'isle', k: 'cut', x: 1, from: 'h' }), { t: 'isle', k: 'cut' });
  assert.equal(K.isleClean({ t: 'isle', k: 'museumEvil' }), null);
  assert.equal(MOD.net.sign.from, undefined, '任何人都能發（不是房主限定）'); assert.ok(MOD.net.sign.rate > 0 && MOD.net.cut.rate > 0, '有限速');
});

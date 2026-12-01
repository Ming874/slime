// 第 5 堂空島 A7a 主線（sky-quest.js）的單元測試：存檔清洗（亂資料、舊存檔、v0、sky-move 暫管時的 shop）、跨欄位修正、
// 多人訊息 brick／rack 的綱要（經 isleClean）與收到時的檢查（netSlot、netNear）、還要交幾份（needLeft）、島與島的路（hop）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSky } from './sky-vm.mjs';

const K = loadSky();
const Q = K.ISLE_MODS.find(m => m.name === 'quest');
const T = Q.t;
const J = v => JSON.parse(JSON.stringify(v)); // vm 裡的陣列原型不同：一律用 JSON 比
const KEYS = ['ul', 'st', 'br', 'plan', 'paid', 'rack', 'board', 'mail', 'shop', 'qfx'];

function checkQ(o) {
  assert.ok(Number.isInteger(o.st) && o.st >= 0 && o.st <= 8, 'st ' + o.st);
  assert.ok(o.ul === 0 || o.ul === 1, 'ul');
  assert.equal(o.br.length, 3); assert.ok(o.br[0] >= 0 && o.br[0] <= 10 && o.br[1] >= 0 && o.br[1] <= 6 && o.br[2] >= 0 && o.br[2] <= 6, 'br ' + o.br);
  assert.ok(o.br.every(Number.isInteger));
  assert.ok(o.plan === 0 || o.plan === 1); assert.ok(o.paid === 0 || o.paid === 1);
  assert.equal(o.rack.length, 5); for (let i = 0; i < 4; i++) assert.ok(Number.isInteger(o.rack[i]) && o.rack[i] >= 0 && o.rack[i] <= 5); assert.ok(o.rack[4] === 0 || o.rack[4] === 1);
  assert.ok(o.board && Number.isInteger(o.board.d) && o.board.d >= 0 && Array.isArray(o.board.k) && o.board.k.length <= 3 && o.board.f >= 0 && o.board.f <= 7);
  for (const k of o.board.k) assert.match(k, /^[a-z0-9_]{1,16}$/);
  assert.ok(Array.isArray(o.mail) && o.mail.length <= 10); for (const m of o.mail) { assert.equal(typeof m.sp, 'string'); assert.ok(Number.isInteger(m.n) && m.n >= 1 && m.n <= 5); }
  assert.ok(o.shop && (o.shop.owe === 0 || o.shop.owe === 300), 'owe ' + (o.shop && o.shop.owe));
  assert.ok(Number.isInteger(o.qfx) && o.qfx >= 0 && o.qfx < 2 ** 24);
  // 跨欄位修正一定成立
  if (o.st >= 1) assert.equal(o.ul, 1);
  if (o.st >= 2) assert.equal(o.br[0], 10);
  if (o.st >= 3) assert.deepEqual(J(o.br), [10, 6, 6]);
  if (o.st >= 4) { assert.equal(o.plan, 1); assert.equal(o.paid, 1); }
  if (o.paid) assert.equal(o.plan, 1);
  if (o.st >= 5) assert.deepEqual(J(o.rack.slice(0, 3)), [5, 5, 5]);
  if (o.st >= 7) assert.deepEqual(J(o.rack), [5, 5, 5, 5, 1]);
  assert.ok(!/[<>]/.test(JSON.stringify(o)));
}

test('登記：存檔鍵、訊息、只有 quest 有 shop 鍵', () => {
  assert.deepEqual(J(Q.save.keys), KEYS);
  const owners = K.ISLE_MODS.filter(m => m.save && m.save.keys.includes('shop')).map(m => m.name);
  assert.deepEqual(J(owners), ['quest']);
  const mv = K.ISLE_MODS.find(m => m.name === 'move'); assert.ok(!mv.save.keys.includes('shop'), 'sky-move.js 不再登記 shop');
  assert.ok(Q.net.brick && Q.net.rack && Q.api.advance && Q.api.step && Q.api.need && Q.dev.st);
  assert.ok(K.ISLE_PAPERS.pc_sky && K.ISLE_PAPERS.isle_plan, '手帳的紙');
});

test('isleFresh 的 quest 欄位合法', () => { const f = K.isleFresh(); for (const k of KEYS) assert.ok(k in f, k); checkQ(f); assert.equal(f.st, 0); });

test('isleSan 吃壞資料不丟例外、quest 欄位在範圍內', () => {
  const cyc = {}; cyc.me = cyc;
  const bad = [undefined, null, 7, 'x', [], [1], true, cyc,
    { st: 99, ul: 5, br: 'xx', rack: { 0: 9 }, plan: 'yes', paid: 2, board: [], mail: 'm', shop: 7, qfx: -1 },
    { st: '3', br: [99, -4, '6'], rack: [9, 9, 9, 9, 9, 9], plan: 1, paid: 0, qfx: 2 ** 30 },
    { st: NaN, br: [NaN, Infinity, -Infinity], rack: [null, undefined, {}, [], 'a'], shop: { owe: '<b>' } },
    { st: 2, br: [3, 0, 0], plan: 0, paid: 1 },                                 // 付了錢卻沒藍圖 → plan 1
    { st: 4, board: { d: -5, k: ['ok_1', 'BAD', 'a'.repeat(17), 'ok_1', 3, 'x2', 'y3'], f: 99 } },
    { mail: [{ sp: 'grass', n: 9 }, { sp: 'nope', n: 1 }, 'x', null, { sp: 'moonl', n: 0 }, { sp: 'honey', n: '2' }, ...Array(20).fill({ sp: 'ice', n: 1 })] },
    { evil: '<script>', __proto__: { st: 8 } },
  ];
  for (const o of bad) { let r; assert.doesNotThrow(() => { r = K.isleSan(o, {}); }); checkQ(r); }
  const r1 = K.isleSan({ st: 2, br: [3, 0, 0], plan: 0, paid: 1 }, {}); assert.equal(r1.plan, 1); assert.equal(r1.br[0], 10);
  const r2 = K.isleSan({ st: 4, board: { d: -5, k: ['ok_1', 'BAD', 'a'.repeat(17), 'ok_1', 3, 'x2'], f: 99 } }, {}); assert.deepEqual(J(r2.board), { d: 0, k: ['ok_1'], f: 7 });
  const r3 = K.isleSan({ mail: [{ sp: 'grass', n: 9 }, { sp: 'nope', n: 1 }, 'x', null, { sp: 'moonl', n: 0 }, { sp: 'honey', n: '2' }, ...Array(20).fill({ sp: 'ice', n: 1 })] }, {});
  assert.equal(r3.mail.length, 10); assert.deepEqual(J(r3.mail.slice(0, 2)), [{ sp: 'grass', n: 5 }, { sp: 'honey', n: 2 }]);
  const r4 = K.isleSan({ st: '3', br: [99, -4, '6'] }, {}); assert.equal(r4.st, 3); assert.deepEqual(J(r4.br), [10, 6, 6]);
});

test('舊存檔：sky-move.js 暫管時的 shop.owe 不會丟；沒有 S.sky 的存檔', () => {
  assert.equal(K.isleSan({ st: 1, shop: { owe: 300 } }, {}).shop.owe, 300);
  assert.equal(K.isleSan({ st: 1, shop: { owe: 600 } }, {}).shop.owe, 300); // 以前 ¥600 的版本：欠的就是一把傘
  assert.equal(K.isleSan({ st: 1, shop: { owe: 0 } }, {}).shop.owe, 0);
  assert.equal(K.isleSan({ st: 1, mv: { tut: 3 }, shop: { owe: 300 } }, {}).mv.tut, 3);
  const r = K.isleSan(undefined, {}); checkQ(r); assert.equal(r.st, 0); assert.equal(r.shop.owe, 0);
});

test('v0（單檔 sky.js）存檔換成步數後，任務欄位照 st 補齊', () => {
  const r = K.isleSan({ arr: 1, bridge: [1, 1, 1], museum: 4, boss: { done: 1, tries: 3 } }, {});
  checkQ(r); assert.equal(r.st, 6); assert.deepEqual(J(r.br), [10, 6, 6]); assert.equal(r.plan, 1); assert.equal(r.paid, 1); assert.deepEqual(J(r.rack), [5, 5, 5, 0, 0]);
  const r2 = K.isleSan({ arr: 1, bridge: [1, 0, 0] }, {}); assert.equal(r2.st, 2); assert.deepEqual(J(r2.br), [10, 0, 0]); assert.equal(r2.ul, 1);
});

test('跨欄位修正：st 0～8 各一次', () => {
  for (let st = 0; st <= 8; st++) { const r = K.isleSan({ st }, {}); checkQ(r); assert.equal(r.st, st); }
  const f = T.fix({ st: 7, br: [0, 0, 0], rack: [0, 0, 0, 0, 0], plan: 0, paid: 0, ul: 0 });
  assert.deepEqual(J(f), { st: 7, br: [10, 6, 6], rack: [5, 5, 5, 5, 1], plan: 1, paid: 1, ul: 1 });
});

test('多人 brick／rack：綱要經 isleClean', () => {
  const c = K.isleClean({ t: 'isle', k: 'brick', a: 9, sp: 'grass', x: 1, from: 'evil', name: '<b>' });
  assert.deepEqual(J(c), { t: 'isle', k: 'brick', a: 2, sp: 'grass' });
  assert.deepEqual(J(K.isleClean({ t: 'isle', k: 'brick', a: -3, sp: 'nope' })), { t: 'isle', k: 'brick', a: 1 });
  assert.deepEqual(J(K.isleClean({ t: 'isle', k: 'rack', a: '3', sp: 'moonl' })), { t: 'isle', k: 'rack', a: 3, sp: 'moonl' });
  assert.deepEqual(J(K.isleClean({ t: 'isle', k: 'rack', a: 1e9 })), { t: 'isle', k: 'rack', a: 4 });
  for (const m of [null, { t: 'isle', k: 'brick', a: { valueOf: () => 1 } }, { t: 'isleH', k: 'rack' }, { t: 'isle', k: 'brick', sp: ['cloud'] }, { t: 'isle', k: 'rack', a: NaN, sp: 5 }]) {
    let r; assert.doesNotThrow(() => { r = K.isleClean(m); }); if (r) { assert.ok(['brick', 'rack'].includes(r.k)); for (const k of Object.keys(r)) assert.ok(['t', 'k', 'a', 'sp'].includes(k), k); }
  }
});

test('多人：收到朋友的一份要加在哪一格（netSlot）', () => {
  const s = (st, br = [0, 0, 0], rack = [0, 0, 0, 0, 0], ex = {}) => Object.assign({ st, br, rack }, ex);
  assert.equal(T.netSlot('brick', 1, 'cloud', s(1)), 0);
  assert.equal(T.netSlot('brick', 1, 'cloud', s(1, [10, 0, 0])), -1);  // 滿了
  assert.equal(T.netSlot('brick', 1, 'chime', s(1)), -1);              // 橋①只收雲朵
  assert.equal(T.netSlot('brick', 1, 'cloud', s(2)), -1);              // 自己不在修這座橋
  assert.equal(T.netSlot('brick', 2, 'cloud', s(2)), 1);
  assert.equal(T.netSlot('brick', 2, 'chime', s(2)), 2);
  assert.equal(T.netSlot('brick', 2, 'chime', s(2, [10, 0, 6])), -1);
  assert.equal(T.netSlot('brick', 2, 'cloud', s(1)), -1);
  assert.equal(T.netSlot('rack', 0, 'cloud', s(4)), 0);
  assert.equal(T.netSlot('rack', 2, 'rainbow', s(4)), 2);
  assert.equal(T.netSlot('rack', 2, 'cloud', s(4)), -1);              // 種類和格子不合
  assert.equal(T.netSlot('rack', 1, 'chime', s(4, [10, 6, 6], [5, 5, 5, 0, 0])), -1);
  assert.equal(T.netSlot('rack', 3, 'moonl', s(6)), 3);
  assert.equal(T.netSlot('rack', 3, 'moonl', s(4)), -1);
  assert.equal(T.netSlot('rack', 4, 'moonl', s(6, undefined, undefined, { core: 1 })), 4);
  assert.equal(T.netSlot('rack', 4, 'moonl', s(6, undefined, [0, 0, 0, 0, 1], { core: 1 })), -1);
  assert.equal(T.netSlot('rack', 4, 'moonl', s(6)), -1);              // 自己沒有核心
  assert.equal(T.netSlot('nope', 1, 'cloud', s(1)), -1);
});

test('多人：位置檢查（發送者 ≤ 8 m、自己 ≤ 12 m、同一層）', () => {
  const o = [0, 0, 120];
  assert.equal(T.netNear({ x: 5, z: 5, y: 120 }, { x: 10, z: 0, y: 121 }, o), true);
  assert.equal(T.netNear({ x: 9, z: 0, y: 120 }, { x: 0, z: 0, y: 120 }, o), false);
  assert.equal(T.netNear({ x: 1, z: 0, y: 120 }, { x: 13, z: 0, y: 120 }, o), false);
  assert.equal(T.netNear({ x: 1, z: 0, y: 0.4 }, { x: 0, z: 0, y: 120 }, o), false); // 朋友在地面（正下方）不算
  assert.equal(T.netNear(null, { x: 0, z: 0, y: 120 }, o), false);
  assert.equal(T.netNear({ x: NaN, z: 0, y: 120 }, { x: 0, z: 0, y: 120 }, o), false);
});

test('還要交幾份（給每日上限的例外）', () => {
  const f = T.fix;
  assert.equal(T.needLeft('cloud', f({ st: 0, br: [0, 0, 0], rack: [0, 0, 0, 0, 0] })), 10 + 6 + 5);
  assert.equal(T.needLeft('chime', f({ st: 1, br: [4, 0, 0], rack: [0, 0, 0, 0, 0] })), 6 + 5);
  assert.equal(T.needLeft('cloud', f({ st: 2, br: [10, 2, 6], rack: [0, 0, 0, 0, 0] })), 4 + 5);
  assert.equal(T.needLeft('rainbow', f({ st: 4, br: [0, 0, 0], rack: [5, 5, 2, 0, 0] })), 3);
  assert.equal(T.needLeft('cloud', f({ st: 5, br: [0, 0, 0], rack: [0, 0, 0, 0, 0] })), 0);
  assert.equal(T.needLeft('moonl', f({ st: 6, br: [0, 0, 0], rack: [0, 0, 0, 3, 0] })), 2);
  assert.equal(T.needLeft('moonl', f({ st: 7, br: [0, 0, 0], rack: [0, 0, 0, 0, 0] })), 0);
  assert.equal(T.needLeft('grass', f({ st: 1, br: [0, 0, 0], rack: [0, 0, 0, 0, 0] })), 0);
});

test('島與島的路：只走接通的橋，風柱只能從彩虹瀑布島上去', () => {
  assert.equal(T.hop('P', 'R', 1).n, '牧場橋頭');
  assert.equal(T.hop('P', 'B', 1), null);                 // 雲橋①還沒修
  assert.equal(T.hop('P', 'B', 2).n, '雲橋①橋頭');
  assert.equal(T.hop('P', 'W', 3).n, '牧場橋頭');          // 先走牧場橋
  assert.equal(T.hop('R', 'W', 3).n, '雲橋②橋頭');
  const m = T.hop('W', 'M', 3); assert.equal(m.n, '起風台'); assert.equal(m.umb, true);
  assert.equal(T.hop('P', 'M', 3).n, '牧場橋頭');
  assert.equal(T.hop('M', 'W', 3), null);                 // 風柱不能往下坐
  assert.equal(T.hop('S', 'M', 5).n, '風暴台南口');       // 雲橋③還沒通：繞 B→P→R→W 再搭風柱，第一段先走回風鈴島
  assert.equal(T.hop('S', 'M', 6).n, '雲橋③橋頭');
  assert.equal(T.hop('P', 'P', 8), null);
});

test('塞滿的 quest 欄位 JSON 不大', () => {
  const r = K.isleSan({ st: 8, mail: Array(10).fill({ sp: 'grass', n: 5 }), board: { d: 1e7, k: ['a'.repeat(16), 'b'.repeat(16), 'c'.repeat(16)], f: 7 }, qfx: 2 ** 24 - 1 }, {});
  const q = {}; for (const k of KEYS) q[k] = r[k];
  assert.ok(JSON.stringify(q).length < 700, JSON.stringify(q).length);
});

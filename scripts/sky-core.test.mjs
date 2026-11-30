// 第 5 堂空島核心的單元測試：isleSan 吃壞資料不丟例外、結果在範圍內；isleClean 吃壞訊息不丟例外（docs/lesson5-impl-plan.md M0-2）
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSky } from './sky-vm.mjs';

const K = loadSky();
const CORE = ['v', 'at', 'seen', 'map', 'fx'];
const allowed = () => new Set([...CORE, 'st', 'ul', ...K.ISLE_MODS.flatMap(m => (m.save && m.save.keys) || [])]);

function checkSky(o) {
  assert.equal(typeof o, 'object');
  assert.equal(o.v, 1);
  assert.ok(K.ISLE_IDS.includes(o.at), 'at ' + o.at);
  assert.ok(Number.isInteger(o.seen) && o.seen >= 0 && o.seen <= 63, 'seen ' + o.seen);
  assert.equal(typeof o.map, 'string');
  assert.ok(Number.isInteger(o.fx) && o.fx >= 0 && o.fx <= 65535);
  if ('st' in o) assert.ok(Number.isInteger(o.st) && o.st >= 0 && o.st <= 8, 'st ' + o.st);
  const ok = allowed(); for (const k of Object.keys(o)) assert.ok(ok.has(k), '未知欄位 ' + k);
  assert.ok(!/[<>]/.test(JSON.stringify(o)), '字串裡有 < >');
  assert.ok(JSON.stringify(o).length <= 6000, '太大');
}

test('isleFresh 合法', () => { checkSky(K.isleFresh()); });

test('isleSan 吃 14 種壞資料不丟例外、結果在範圍內', () => {
  const huge = { at: 'Z'.repeat(1e5) }, cyc = {}; cyc.self = cyc;
  const bad = [undefined, null, 0, 'sky', [], [1, 2], true,
    { at: 'X', seen: -5, map: 123, fx: 1e9, st: 99 },
    { at: 'M', st: 0 },                      // 月光之巔在第 0 步還沒開 → 回雲港
    { seen: '63', st: '3', at: 'W' },        // 字串數字
    { seen: NaN, fx: Infinity, st: -Infinity },
    { evil: '<script>', __proto__: { at: 'B' } },
    huge, cyc];
  for (const o of bad) { let r; assert.doesNotThrow(() => { r = K.isleSan(o, {}); }); checkSky(r); }
  assert.equal(K.isleSan({ at: 'M', st: 0 }, {}).at, 'P');
  assert.equal(K.isleSan({ at: 'W', st: 3 }, {}).at, 'W');
  assert.equal(K.isleSan({ seen: '63' }, {}).seen, 63);
});

test('isleClean 吃 30 種壞訊息不丟例外', () => {
  // 測試用：登記一個有各種欄位綱要的小模組
  K.isleModule('ztest', { order: 999, net: { zt: { f: { a: ['i', 0, 4], n: ['n', -1, 1], s: ['s', 8], sp: 'sp', e: ['e', ['x', 'y']], v: ['v3', -10, 10], p: ['pts', 2, -5, 5], b: 'b' } } } });
  const bad = [null, undefined, 1, 'x', [], {}, { t: 'isle' }, { t: 'other', k: 'zt' }, { t: 'isle', k: 'nope' }, { t: 'isle', k: 5 },
    { t: 'isle', k: 'zt', a: 'x' }, { t: 'isle', k: 'zt', a: 1e9 }, { t: 'isle', k: 'zt', a: -3.7 }, { t: 'isle', k: 'zt', n: 'NaN' },
    { t: 'isle', k: 'zt', s: '<b>'.repeat(20) }, { t: 'isle', k: 'zt', s: 7 }, { t: 'isle', k: 'zt', sp: 'nope' }, { t: 'isle', k: 'zt', sp: 'grass' },
    { t: 'isle', k: 'zt', e: 'z' }, { t: 'isle', k: 'zt', v: [1, 2] }, { t: 'isle', k: 'zt', v: [1, 'a', 3] }, { t: 'isle', k: 'zt', v: [1e9, 0, -1e9] },
    { t: 'isle', k: 'zt', p: 'pts' }, { t: 'isle', k: 'zt', p: [[1, 2], [3], [9, 9], [1, 1]] }, { t: 'isle', k: 'zt', b: 'yes' },
    { t: 'isle', k: 'zt', extra: 1, from: 'me', name: 'x' }, { t: 'isleH', k: 'zt', a: 2 }, { t: 'isle', k: 'zt', a: { valueOf: () => 2 } },
    { t: 'isle', k: '__proto__' }, { t: 'isle', k: 'constructor' }];
  assert.equal(bad.length, 30);
  for (const m of bad) { let r; assert.doesNotThrow(() => { r = K.isleClean(m); }); if (r) { assert.ok(['t', 'k', 'a', 'n', 's', 'sp', 'e', 'v', 'p', 'b'].includes(...Object.keys(r).filter(k => !['t', 'k', 'a', 'n', 's', 'sp', 'e', 'v', 'p', 'b'].includes(k)).concat('t'))); assert.ok(!/[<>]/.test(JSON.stringify(r))); } }
  const r = K.isleClean({ t: 'isle', k: 'zt', a: 1e9, s: '<b>hi</b>', v: [1e9, 0, -1e9], p: [[1, 2], [3], [9, 9], [1, 1]], extra: 1 });
  // vm 裡的陣列原型不同，用 JSON 比
  assert.equal(r.a, 4); assert.equal(r.s, 'bhi/b'); assert.equal(JSON.stringify(r.v), "[10,0,-10]"); assert.equal(JSON.stringify(r.p), "[[1,2],[5,5]]");
  assert.equal(r.extra, undefined);
  assert.equal(K.isleClean({ t: 'isle', k: 'nope' }), null);
  assert.equal(K.isleClean({ t: 'isle', k: '__proto__' }), null);
});

test('登記 API 擋掉不合規則的資料', () => {
  const n0 = K.ISLE_SPECIES.length;
  K.isleAddSpecies([{ id: 'Bad Id', name: 'x' }, { id: 'zz9', name: '測試', zone: 'snow', w: 5, rar: 9 }]);
  assert.equal(K.ISLE_SPECIES.length, n0 + 1);
  const s = K.ISLE_SPECIES[K.ISLE_SPECIES.length - 1]; assert.equal(s.zone, 'forest'); assert.equal(s.w, 0); assert.equal(s.rar, 4);
  K.isleAddPaper('evil', { v: 'note' }); assert.equal(K.ISLE_PAPERS.evil, undefined);
  K.isleAddPaper('isle_ok', { v: 'note' }); assert.ok(K.ISLE_PAPERS.isle_ok);
});

test('v0（改版前的單檔 sky.js）存檔換算成主線步數', () => {
  assert.equal(K.isleSan({ arr: 1, bridge: [0, 0, 0], museum: 0 }, {}).st, 1);
  assert.equal(K.isleSan({ arr: 1, bridge: [1, 1, 0], museum: 2 }, {}).st, 3);
  assert.equal(K.isleSan({ arr: 1, bridge: [1, 1, 1], museum: 4, boss: { done: 1 } }, {}).st, 6);
  assert.equal(K.isleSan({ arr: 0, bridge: [0, 0, 0], museum: 4 }, {}).st, 0); // 完成夢想的老玩家（v0 自動設 museum 4）不跳過主線
  checkSky(K.isleSan({ arr: 1, bridge: 'x', boss: 5, museum: 'z' }, {}));
});

// 第 5 堂空島 A5 弓（sky-bow.js）的單元測試：存檔清洗（亂資料、沒有 bow／range 的舊存檔、v0）、多人 arw 的綱要（經 isleClean、房主照轉發）、
// 純函式（蓄力、初速、直飛段、彈道下墜、線段對球、靶面與判定圈、輔助瞄準等級、靶的晃動）、商品登記（¥1,500、不走木箱、st ≥ 1 才能買）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSky } from './sky-vm.mjs';

const ctx = { S: { sky: { st: 0 }, own: {} }, fmt: n => '¥' + n };
const K = loadSky(ctx);
const B = K.ISLE_MODS.find(m => m.name === 'bow');
const T = B._t;
const J = v => JSON.parse(JSON.stringify(v)); // vm 裡的物件原型不同：一律用 JSON 比

function checkBow(o) {
  const b = o.bow, r = o.range;
  assert.ok(b && typeof b === 'object', 'bow');
  assert.ok(Number.isInteger(b.aim) && b.aim >= -1 && b.aim <= 2, 'aim ' + b.aim);
  assert.ok(b.tog === 0 || b.tog === 1, 'tog ' + b.tog);
  assert.ok(Number.isInteger(b.tut) && b.tut >= 0 && b.tut <= 3, 'tut ' + b.tut);
  assert.ok(b.trail === 0 || b.trail === 1, 'trail ' + b.trail);
  assert.deepEqual(Object.keys(b).sort(), ['aim', 'tog', 'trail', 'tut']);
  assert.ok(r && Number.isInteger(r.bull) && r.bull >= 0 && r.bull <= 7, 'bull ' + (r && r.bull));
  assert.deepEqual(Object.keys(r), ['bull']);
}

test('模組登記：order 50、存檔鍵 bow／range、只有弓登記 input', () => {
  assert.ok(B, '沒有 bow 模組');
  assert.equal(B.order, 50);
  assert.deepEqual(J(B.save.keys), ['bow', 'range']);
  assert.ok(B.input && ['key', 'down', 'up', 'btn', 'kn'].every(k => typeof B.input[k] === 'function'));
  for (const m of K.ISLE_MODS) if (m.name !== 'bow') assert.ok(!m.input, m.name + ' 不能登記 input');
  for (const k of ['holding', 'drawK', 'addTarget', 'dropTarget', 'raise', 'tip', 'arrows', 'owned']) assert.equal(typeof B.api[k], 'function', 'api.' + k);
});

test('isleFresh：弓的預設（自動輔助、按住、沒看過提示、有光痕）、靶場沒有紅心', () => {
  const f = K.isleFresh(); checkBow(f);
  assert.deepEqual(J(f.bow), { aim: -1, tog: 0, tut: 0, trail: 1 });
  assert.deepEqual(J(f.range), { bull: 0 });
});

test('isleSan：亂資料不丟例外、結果在範圍內', () => {
  const cyc = {}; cyc.self = cyc;
  const bad = [undefined, null, 0, 'x', [], true, cyc,
    { bow: 'x', range: 5 }, { bow: [], range: [] }, { bow: null, range: null },
    { bow: { aim: 99, tog: 7, tut: -3, trail: 'yes', evil: '<b>' }, range: { bull: 255, d: 9, n: 9 } },
    { bow: { aim: -9, tog: -1, tut: 1e9, trail: -5 }, range: { bull: -1 } },
    { bow: { aim: NaN, tog: Infinity, tut: '2', trail: '0' }, range: { bull: '5' } },
    { bow: { aim: '2' }, range: { bull: 3.7 } }];
  for (const o of bad) { let r; assert.doesNotThrow(() => { r = K.isleSan(o, {}); }); checkBow(r); }
  const r = K.isleSan({ bow: { aim: 99, tog: 7, tut: -3, trail: 'yes' }, range: { bull: 255 } }, {});
  assert.deepEqual(J(r.bow), { aim: 2, tog: 1, tut: 0, trail: 1 }); assert.equal(r.range.bull, 7);
  assert.equal(K.isleSan({ bow: { aim: NaN } }, {}).bow.aim, -1);
  assert.equal(K.isleSan({ bow: { tut: '2' } }, {}).bow.tut, 2);
  assert.equal(K.isleSan({ range: { bull: '5' } }, {}).range.bull, 5);
});

test('舊存檔：沒有 bow／range（M0 之前、v0）→ 預設；v0 的 range 不帶過來', () => {
  const a = K.isleSan({ v: 1, at: 'P', st: 1 }, {}); checkBow(a); assert.deepEqual(J(a.bow), { aim: -1, tog: 0, tut: 0, trail: 1 });
  const v0 = K.isleSan({ arr: 1, bridge: [1, 0, 0], museum: 4, range: 3, boss: { done: 0 } }, {}); checkBow(v0); assert.equal(v0.range.bull, 0);
  const keep = K.isleSan({ bow: { aim: 0, tog: 1, tut: 3, trail: 0 }, range: { bull: 6 } }, {}); assert.deepEqual(J(keep.bow), { aim: 0, tog: 1, tut: 3, trail: 0 }); assert.equal(keep.range.bull, 6);
  assert.ok(JSON.stringify(keep.bow).length + JSON.stringify(keep.range).length < 80, '弓的存檔很小');
});

test('多人 arw：經 isleClean 只留綱要欄位、夾住範圍；壞的整則丟或丟欄位', () => {
  const c = K.isleClean({ t: 'isle', k: 'arw', o: [1, 2, 3], d: [0, 0, -1], p: 0.75, from: 'x', evil: '<i>', hp: 0 });
  assert.deepEqual(J(c), { t: 'isle', k: 'arw', o: [1, 2, 3], d: [0, 0, -1], p: 0.75 });
  const big = K.isleClean({ t: 'isle', k: 'arw', o: [1e9, -1e9, 5], d: [9, -9, 0], p: 7 });
  assert.deepEqual(J(big), { t: 'isle', k: 'arw', o: [1e4, -1e4, 5], d: [1, -1, 0], p: 1 });
  const bad = K.isleClean({ t: 'isle', k: 'arw', o: [1, 2], d: 'x', p: 'NaN' });
  assert.deepEqual(J(bad), { t: 'isle', k: 'arw' });
  assert.equal(K.isleClean({ t: 'isle', k: 'arrow', o: [1, 2, 3] }), null);
  for (const m of [null, 1, 'x', [], { t: 'isle' }, { t: 'isle', k: 5 }, { t: 'isle', k: 'arw', o: [NaN, 1, 2], d: [Infinity, 0, 0], p: -3 }]) assert.doesNotThrow(() => K.isleClean(m));
  assert.equal(K.isleClean({ t: 'isle', k: 'arw', p: -3 }).p, 0);
});

test('多人 arw：房主照常轉發（不是 isleH、不是房主專用）；isleH 的 arw 不轉發', () => {
  const def = B.net.arw;
  assert.ok(!def.from && !def.to && !def.host, 'arw 是「射的人→全部」');
  assert.equal(def.rate, 0.5);
  assert.equal(K.ISLE_MODS.filter(m => m.net && m.net.arw).length, 1, '只有弓登記 arw');
  // isleHost：t 'isle'＋arw → false（照 game.js 的 netClean 轉發）；t 'isleH'＋arw → true（吃掉，不轉發）；同一人一秒超過 20 則 → 吃掉
  assert.equal(K.isleHost('p1', { t: 'isle', k: 'arw', o: [0, 0, 0], d: [0, 0, -1], p: 1 }, null, true), false);
  assert.equal(K.isleHost('p2', { t: 'isleH', k: 'arw', o: [0, 0, 0], d: [0, 0, -1], p: 1 }, null, true), true);
  let eaten = 0; for (let i = 0; i < 30; i++) if (K.isleHost('p3', { t: 'isle', k: 'arw', p: 1 }, null, true)) eaten++;
  assert.equal(eaten, 10);
});

test('蓄力：按住 0.20 s 以下是 0、0.80 s 拉滿；初速 20～40 m/s、直飛段 10～40 m（5.4.1）', () => {
  assert.equal(T.drawC(0), 0); assert.equal(T.drawC(0.2), 0); assert.ok(Math.abs(T.drawC(0.5) - 0.5) < 1e-9); assert.equal(T.drawC(0.8), 1); assert.equal(T.drawC(3), 1);
  assert.equal(T.speedOf(0), 20); assert.equal(T.speedOf(1), 40); assert.equal(T.speedOf(0.5), 30);
  assert.equal(T.straightOf(0), 10); assert.equal(T.straightOf(1), 40); assert.equal(T.straightOf(0.5), 25);
});

// 水平射出，算到水平距離 x 時往下掉了多少（每格 1/60 s，和遊戲同一個 adv）
function dropAt(c, x, dt = 1 / 60) {
  const v = T.speedOf(c), a = { px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, vx: 0, vy: 0, vz: -v, s: 0, sp: T.straightOf(c) };
  for (let i = 0; i < 1000; i++) { T.adv(a, dt); if (-a.pz >= x) { const k = (x + a.qz) / (a.qz - a.pz); return -(a.qy + (a.py - a.qy) * k); } }
  return Infinity;
}
test('彈道：滿弓 40 m 內不下墜；表 5.4.2 的下墜（c 0：26 m 2.9、40 m 10.1；c 0.5：40 m 1.1）', () => {
  assert.ok(Math.abs(dropAt(1, 12)) < 1e-9); assert.ok(Math.abs(dropAt(1, 24)) < 1e-9); assert.ok(dropAt(1, 40) < 0.02, '滿弓 40 m ' + dropAt(1, 40));
  assert.ok(Math.abs(dropAt(0, 26) - 2.9) < 0.25, 'c0 26m ' + dropAt(0, 26));
  assert.ok(Math.abs(dropAt(0, 40) - 10.1) < 0.6, 'c0 40m ' + dropAt(0, 40));
  assert.ok(Math.abs(dropAt(0.5, 40) - 1.1) < 0.2, 'c.5 40m ' + dropAt(0.5, 40));
  assert.ok(dropAt(0.5, 26) < 0.05, 'c.5 26m ' + dropAt(0.5, 26));
});

test('線段對球：最早碰到的比例；起點在球裡＝0；沒碰到＝−1', () => {
  assert.ok(Math.abs(T.segSphere(0, 0, 0, 10, 0, 0, 5, 0, 0, 1) - 0.4) < 1e-9);
  assert.equal(T.segSphere(0, 0, 0, 10, 0, 0, 5, 2, 0, 1), -1);
  assert.equal(T.segSphere(5, 0, 0, 10, 0, 0, 5, 0, 0, 1), 0);
  assert.equal(T.segSphere(0, 0, 0, 3, 0, 0, 5, 0, 0, 1), -1);       // 還沒到
  assert.equal(T.segSphere(7, 0, 0, 10, 0, 0, 5, 0, 0, 1), -1);      // 已經過了
  assert.equal(T.segSphere(0, 0, 0, 0, 0, 0, 5, 0, 0, 1), -1);       // 線段長 0
  assert.ok(T.segSphere(0, 0.99, 0, 10, 0.99, 0, 5, 0, 0, 1) > 0);  // 擦邊
});

test('靶面與判定圈（5.5.1：紅心 ≤ 0.45、中圈 ≤ 0.85、外圈 ≤ 1.35，含箭）', () => {
  const o = { t: 0, d: 0 };
  const q = T.segDisc(-34, 139.1, 50, -34, 139.6, 60, -34, 139.1, 56, o); assert.ok(q && Math.abs(q.t - 0.6) < 1e-9 && Math.abs(q.d - 0.3) < 1e-9);
  assert.equal(T.segDisc(0, 0, 0, 0, 0, 4, 0, 0, 5, o), null); assert.equal(T.segDisc(0, 0, 0, 3, 0, 0, 0, 0, 5, o), null);
  assert.equal(T.ringOf(0), 'bull'); assert.equal(T.ringOf(0.45), 'bull'); assert.equal(T.ringOf(0.46), 'mid'); assert.equal(T.ringOf(0.85), 'mid');
  assert.equal(T.ringOf(1.2), 'out'); assert.equal(T.ringOf(1.35), 'out'); assert.equal(T.ringOf(1.36), null);
  // 草稿表：24 m 靶的中圈看起來 4.1°（含判定）＝風暴王核心 5.5° 的參考
  assert.ok(Math.abs(2 * Math.atan(0.85 / 24) * 180 / Math.PI - 4.1) < 0.1);
});

test('輔助瞄準等級：自動＝手機大、桌機小；設定值夾在 0～2（計畫書 B-4）', () => {
  assert.equal(T.aimLv(-1, true), 2); assert.equal(T.aimLv(-1, false), 1); assert.equal(T.aimLv(undefined, false), 1);
  assert.equal(T.aimLv(0, true), 0); assert.equal(T.aimLv(1, true), 1); assert.equal(T.aimLv(2, false), 2); assert.equal(T.aimLv(9, false), 2);
  assert.deepEqual(J(T.AIMS), [null, [2.5, 1.25, 1], [5, 2.5, 0.7]]);
});

test('靶的晃動（5.5.1）：12 m 不動；24 m 左右 ±0.5／4 s；40 m 左右 ±1、上下 ±0.3', () => {
  const o = { x: 0, y: 0 };
  for (let t = 0; t < 12; t += 0.37) { T.tgOff(0, t, o); assert.equal(o.x, 0); assert.equal(o.y, 0); }
  let mx = 0; for (let t = 0; t < 8; t += 0.01) { T.tgOff(1, t, o); mx = Math.max(mx, Math.abs(o.x)); assert.equal(o.y, 0); } assert.ok(Math.abs(mx - 0.5) < 1e-3);
  let ax = 0, ay = 0; for (let t = 0; t < 30; t += 0.01) { T.tgOff(2, t, o); ax = Math.max(ax, Math.abs(o.x)); ay = Math.max(ay, Math.abs(o.y)); } assert.ok(Math.abs(ax - 1) < 1e-3 && Math.abs(ay - 0.3) < 1e-3);
  T.tgOff(1, 1, o); assert.ok(Math.abs(o.x - 0.5) < 1e-9); // 週期 4 s：1 s 在最右
});

test('商品：雲杉獵弓 ¥1,500、武器店＋雲朵商店、帶走不走木箱、st ≥ 1 才能買', () => {
  const o = K.ISLE_OWN.bow;
  assert.ok(o, '沒有登記 bow');
  assert.equal(o.cost, 1500); assert.equal(o.city, 'arms'); assert.equal(o.cloud, 1); assert.equal(o.go, 'bag'); assert.equal(o.name, '雲杉獵弓');
  assert.ok(o.tag.length <= 18, '吊牌 ≤ 18 字');
  assert.ok(o.pick['own:bow'].length <= 28, '店員台詞 ≤ 28 字');
  ctx.S.sky.st = 0; assert.equal(o.why(), 'later'); assert.equal(o.flyer(), '');
  ctx.S.sky.st = 1; assert.equal(o.why(), ''); assert.match(o.flyer(), /1500/);
  ctx.S.sky = undefined; assert.equal(o.why(), 'later'); ctx.S.sky = { st: 0 };
});

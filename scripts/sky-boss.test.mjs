// 第 5 堂空島 A6 風暴王（sky-boss.js）的單元測試：存檔清洗（亂資料、v0 舊存檔、跨欄位修正）、多人訊息的綱要（經 isleClean）、
// 房主檢查 isleH hit（限速、滿弓、外露窗、在台上）、客人偽造的房主訊息被核心擋掉、閃電紋條數、牆、落雷圈心的位置。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSky } from './sky-vm.mjs';

const K = loadSky();
const BM = K.ISLE_MODS.find(m => m.name === 'boss');
const U = BM.pure;
const J = v => JSON.parse(JSON.stringify(v)); // vm 裡的陣列原型不同：一律用 JSON 比

function checkBoss(o) {
  const b = o.boss;
  assert.ok(b && typeof b === 'object', 'boss');
  for (const [k, hi] of Object.entries({ seen: 1, done: 1, pf: 1, wins: 9999, tries: 9999, ph: 2, lose: 99, comp: 2 })) assert.ok(Number.isInteger(b[k]) && b[k] >= 0 && b[k] <= hi, k + ' ' + b[k]);
  assert.deepEqual(J(Object.keys(b).sort()), ['comp', 'done', 'lose', 'pf', 'ph', 'seen', 'tries', 'wins']);
  assert.ok(Number.isInteger(o.core) && o.core >= 0 && o.core <= 2, 'core ' + o.core);
  const st = o.st | 0, rk = Array.isArray(o.rack) && o.rack[4] >= 1;
  if (st >= 6) assert.equal(b.done, 1, 'st ≥ 6 → done');
  if (b.done) { assert.equal(b.ph, 0, 'done → ph 0'); assert.equal(b.seen, 1); }
  if (rk || st >= 7) assert.notEqual(o.core, 1, '核心已經上架（或穹頂用掉）就不在手上');
  if (b.done && !rk && st < 7) assert.ok(o.core >= 1, '打贏過、架上沒有 → 手上有');
}

test('登記：boss 模組的存檔鍵、訊息', () => {
  assert.ok(BM, 'boss 模組');
  assert.deepEqual(J(BM.save.keys), ['boss', 'core']);
  for (const k of ['boss', 'bev', 'hit', 'ouch', 'sbell']) assert.ok(BM.net[k], k);
  assert.equal(BM.net.boss.from, 'host'); assert.equal(BM.net.bev.from, 'host');
  assert.ok(K.ISLE_PAPERS.isle_storm, '手帳 isle_storm');
  assert.equal(K.ISLE_PAPERS.isle_storm.sig, '第 1 次就放晴了'); // 讀檔前 S 還沒有：不丟例外
});

test('isleFresh／isleSan：boss、core 合法；吃壞資料不丟例外', () => {
  checkBoss(K.isleFresh());
  const cyc = {}; cyc.self = cyc;
  const bad = [undefined, null, 7, 'x', [], { boss: 'x' }, { boss: [] }, { boss: { done: 'yes', ph: 9, lose: -3, comp: 7, wins: 1e9, tries: NaN } }, { core: 99 }, { core: -1, boss: { done: 1 } },
    { boss: { done: true, perf: 1, n: 5 } }, { boss: { evil: '<script>', __proto__: { done: 1 } } }, cyc, { boss: cyc }, { st: 6, boss: {} }, { st: 7, core: 1, boss: { done: 1 } },
    { st: 6, rack: [5, 5, 5, 0, 1], core: 1 }, { st: '8' }, { boss: { ph: 2 }, st: 3 }];
  for (const o of bad) { let r; assert.doesNotThrow(() => { r = K.isleSan(o, {}); }); checkBoss(r); assert.ok(!/[<>]/.test(JSON.stringify(r.boss))); }
});

test('跨欄位修正：st、done、ph、core', () => {
  // st 6 → 打贏過、核心在手上
  let r = K.isleSan({ st: 6, boss: { ph: 2 }, core: 0 }, {}); assert.equal(r.boss.done, 1); assert.equal(r.boss.ph, 0); assert.equal(r.core, 1);
  // 核心已經放上材料架（rack[4]）→ 手上沒有
  r = K.isleSan({ st: 6, rack: [5, 5, 5, 2, 1], core: 1 }, {}); assert.equal(r.core, 0);
  // st 7（穹頂用掉了）→ 手上沒有
  r = K.isleSan({ st: 7, core: 1 }, {}); assert.equal(r.core, 0);
  // 還沒打贏：階段存檔點留著、沒有核心
  r = K.isleSan({ st: 5, boss: { ph: 2, seen: 1, lose: 3 } }, {}); assert.equal(r.boss.ph, 2); assert.equal(r.boss.done, 0); assert.equal(r.core, 0); assert.equal(r.boss.lose, 3);
  // 朋友打贏（自己的主線還在 2）：done 存著、核心先收著
  r = K.isleSan({ st: 2, boss: { done: 1, wins: 1 } }, {}); assert.equal(r.boss.done, 1); assert.equal(r.core, 1);
  // 任務模組寫的 2（放上托座）不動
  r = K.isleSan({ st: 6, core: 2 }, {}); assert.equal(r.core, 2);
  // 每一步各試一次
  for (let st = 0; st <= 8; st++) checkBoss(K.isleSan({ st, boss: { done: st % 2, ph: 1 }, core: 1 }, {}));
});

test('v0（改版前的單檔 sky.js）存檔：boss 的 done／tries／perfect 換過來', () => {
  const r = K.isleSan({ arr: 1, bridge: [1, 1, 1], museum: 4, boss: { done: 1, tries: 7, perfect: 1 } }, {});
  assert.equal(r.st, 6); assert.equal(r.boss.done, 1); assert.equal(r.boss.tries, 7); assert.equal(r.boss.pf, 1); assert.equal(r.boss.wins, 1); assert.equal(r.core, 1);
  const r2 = K.isleSan({ arr: 1, bridge: [0, 0, 0], boss: { done: 0, tries: 3 } }, {});
  assert.equal(r2.boss.done, 0); assert.equal(r2.boss.tries, 3); assert.equal(r2.core, 0);
});

test('多人：boss／bev／hit／ouch／sbell 的綱要經 isleClean（夾範圍、丟多的欄位、列舉）', () => {
  const b = K.isleClean({ t: 'isle', k: 'boss', on: true, s: 99, ph: 7, hp: -5, hm: 1e9, a: 9, r: 99, y: 5, ex: 1e9, cy: 'x', cm: 1, n: 0, mi: 255, from: 'evil', name: '<b>', extra: 1 });
  assert.deepEqual(J(b), { t: 'isle', k: 'boss', on: true, s: 10, ph: 2, hp: 0, hm: 99, a: 3.15, r: 40, y: 100, ex: 8000, cm: false, n: 1, mi: 7 });
  const e = K.isleClean({ t: 'isle', k: 'bev', e: 'boom', o: [1, 2], d: [1e9, 0, -1e9], at: [[1, 2], [3], [4, 5], [6, 7], [8, 9], [10, 11], [12, 13]], dt: -1, i: 3.6 });
  assert.equal(e.e, undefined); assert.equal(e.o, undefined); assert.deepEqual(J(e.d), [1e4, 0, -1e4]); assert.equal(e.at.length, 5); assert.equal(e.dt, 0); assert.equal(e.i, 4);
  assert.equal(K.isleClean({ t: 'isle', k: 'bev', e: 'win' }).e, 'win');
  const h = K.isleClean({ t: 'isleH', k: 'hit', part: 'core', p: 7, cy: 3, s: 1e6, i: -2, hp: 0 });
  assert.deepEqual(J(h), { t: 'isleH', k: 'hit', part: 'core', i: 0, p: 1, cy: 3, s: 65535 });
  assert.equal(K.isleClean({ t: 'isleH', k: 'hit', part: 'boss' }).part, undefined);
  assert.deepEqual(J(K.isleClean({ t: 'isleH', k: 'ouch', b: 9, carry: 'yes', ui: true })), { t: 'isleH', k: 'ouch', b: 3, carry: false, ui: true });
  assert.deepEqual(J(K.isleClean({ t: 'isleH', k: 'sbell', ok: true, bow: 1 })), { t: 'isleH', k: 'sbell', ok: true, bow: false });
});

test('多人：客人偽造房主才能發的 boss／bev 被核心擋掉（isleHost 回 true＝不轉發）；isleH 不轉發、不丟例外', () => {
  for (const m of [{ t: 'isle', k: 'boss', on: true, hp: 0 }, { t: 'isle', k: 'bev', e: 'win' }]) assert.equal(K.isleHost('guest1', m, { x: 40, y: 160.4, z: -52 }, true), true);
  for (const m of [{ t: 'isleH', k: 'hit', part: 'core', p: 1, cy: 0 }, { t: 'isleH', k: 'ouch', b: 0, carry: true }, { t: 'isleH', k: 'sbell', ok: true, bow: true }, { t: 'isleH', k: 'hit' }])
    assert.equal(K.isleHost('guest2', m, null, true), true);
});

test('房主檢查 hit：在台上、0.5 s 一則、核心 1 s 一則、滿弓、那一輪真的外露過、收合後 1.0 s 寬限', () => {
  const pl = { x: 41, y: 160.4, z: -50 }, ex = { cy: 4, t0: 10000, t1: 14300 }, fresh = () => ({ a: -1e9, c: -1e9 });
  const core = (p = 1, cy = 4) => ({ part: 'core', p, cy });
  assert.equal(U.hitCheck(core(), 11000, pl, ex, fresh(), 0, true), '');
  assert.equal(U.hitCheck(core(), 11000, pl, ex, fresh(), 0, false), 'off');
  assert.equal(U.hitCheck(core(), 11000, { x: 70, y: 160.4, z: -52 }, ex, fresh(), 0, true), 'far');   // 不在台上
  assert.equal(U.hitCheck(core(), 11000, { x: 41, y: 120, z: -50 }, ex, fresh(), 0, true), 'far');     // 高度不對
  assert.equal(U.hitCheck(core(), 11000, null, ex, fresh(), 0, true), 'far');
  assert.equal(U.hitCheck(core(.6), 11000, pl, ex, fresh(), 0, true), 'weak');                       // 沒拉滿
  assert.equal(U.hitCheck(core(1, 3), 11000, pl, ex, fresh(), 0, true), 'closed');                   // 別的循環
  assert.equal(U.hitCheck(core(), 9000, pl, ex, fresh(), 0, true), 'closed');                        // 還沒外露
  assert.equal(U.hitCheck(core(), 15200, pl, ex, fresh(), 0, true), '');                             // 收合後 0.9 s（延遲 300 ms 的最後一箭）
  assert.equal(U.hitCheck(core(), 15400, pl, ex, fresh(), 0, true), 'closed');                       // 收合後 1.1 s
  assert.equal(U.hitCheck(core(), 11000, pl, null, fresh(), 0, true), 'closed');
  assert.equal(U.hitCheck({ part: 'mini', i: 1 }, 11000, pl, ex, fresh(), 0b010, true), '');
  assert.equal(U.hitCheck({ part: 'mini', i: 1 }, 11000, pl, ex, fresh(), 0b101, true), 'gone');      // 那朵已經散了
  assert.equal(U.hitCheck({ part: 'body' }, 11000, pl, ex, fresh(), 0, true), 'body');                // 身體 0 傷害
  // 客人 1 s 送 10 次：房主最多算 2 次（小雲）／1 次（核心）；被擋的不記時間
  for (const [mk, max] of [[() => ({ part: 'mini', i: 0 }), 2], [() => core(), 1]]) {
    const last = fresh(); let ok = 0;
    for (let k = 0; k < 10; k++) { const now = 11000 + k * 100, m = mk(); if (U.hitCheck(m, now, pl, ex, last, 0b111, true) === '') { ok++; last.a = now; if (m.part === 'core') last.c = now; } }
    assert.equal(ok, max, mk().part);
  }
});

test('閃電紋條數、外露窗', () => {
  assert.equal(U.streaksFor(1, false), 4); assert.equal(U.streaksFor(2, false), 6); assert.equal(U.streaksFor(3, false), 8); assert.equal(U.streaksFor(4, false), 10);
  assert.equal(U.streaksFor(8, false), 14); assert.equal(U.streaksFor(0, false), 4);   // 人數上限算 6、至少 1
  assert.equal(U.streaksFor(1, true), 3); assert.equal(U.streaksFor(2, true), 5);       // 陪伴模式少 1 條
  assert.deepEqual([0, 1, 2].map(p => U.exLen(p, false)), [4, 5, 4]);
  assert.deepEqual([0, 1, 2].map(p => U.exLen(p, true)), [5.5, 6.5, 5.5]);
});

test('軟雲牆：往外推回內緣；南入口不擋、西口 st ≥ 6 才開；雲簾連南入口也擋；跳得比牆高不擋', () => {
  const { cx, cz } = U.PLAT, at = (az, r) => [cx + r * Math.sin(az * Math.PI / 180), cz - r * Math.cos(az * Math.PI / 180)];
  const lim = 13.15;
  assert.equal(U.wallFix(...at(0, 12), 0, lim, false, false), null);                  // 牆內
  const f = U.wallFix(...at(0, 13.8), 0, lim, false, false); assert.ok(f); assert.ok(Math.abs(Math.hypot(f[0] - cx, f[1] - cz) - lim) < 1e-9); assert.ok(Math.abs(U.azOf(f[0], f[1])) < 1e-6 || Math.abs(U.azOf(f[0], f[1]) - 360) < 1e-6);
  assert.equal(U.wallFix(...at(165, 13.8), 0, lim, false, false), null);              // 南入口
  assert.equal(U.wallFix(...at(171, 13.8), 0, lim, false, false), null);              // 南入口邊（±7.2°）
  assert.ok(U.wallFix(...at(174, 13.8), 0, lim, false, false));                       // 南入口外
  assert.ok(U.wallFix(...at(165, 13.8), 0, lim, false, true));                        // 雲簾（颳風推的那一份）
  assert.ok(U.wallFix(...at(252.5, 13.8), 0, lim, false, false));                     // 西口打贏前是牆
  assert.equal(U.wallFix(...at(252.5, 13.8), 0, lim, true, false), null);             // st ≥ 6 開門
  assert.equal(U.wallFix(...at(90, 13.8), 1.25, lim, false, false), null);            // 腳高過牆頂（1.2 m）
  assert.ok(U.wallFix(...at(90, 13.8), 1.17, lim, false, false));                     // 跳到最高 1.178 m 也翻不過
  assert.equal(U.wallFix(...at(90, 16), 0, lim, false, false), null);                 // 牆外 1.6 m 以外不管（掉下去的人交給移動模組）
  assert.ok(U.inGap(165, false, false)); assert.ok(!U.inGap(165, false, true)); assert.ok(!U.inGap(252.5, false, false)); assert.ok(U.inGap(252.5, true, false));
});

test('落雷圈心：第一道在腳下、其餘在面前、互相 ≥ 5.5 m、都在 r ≤ 12.5 內', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { cx, cz } = U.PLAT;
  for (let k = 0; k < 200; k++) {
    const r0 = rnd() * 12.5, a0 = rnd() * Math.PI * 2, tx = cx + Math.sin(a0) * r0, tz = cz - Math.cos(a0) * r0, yaw = rnd() * Math.PI * 2 - Math.PI, n = 1 + (k % 5), portrait = k % 3 === 0;
    const s = U.boltSpots(tx, tz, yaw, n, portrait, rnd);
    assert.ok(s.length >= 1 && s.length <= n);
    assert.ok(Math.hypot(s[0][0] - tx, s[0][1] - tz) < 1e-9);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (let i = 0; i < s.length; i++) {
      assert.ok(Math.hypot(s[i][0] - cx, s[i][1] - cz) <= 12.5 + 1e-9, 'r');
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(s[i][0] - s[j][0], s[i][1] - s[j][1]) >= 5.5 - 1e-9, 'sep');
      if (i) { const dx = s[i][0] - tx, dz = s[i][1] - tz, d = Math.hypot(dx, dz), c = (dx * fx + dz * fz) / d; assert.ok(d >= 4.5 - 1e-9 && d <= 8 + 1e-9, 'd ' + d); assert.ok(c >= Math.cos(60.01 * Math.PI / 180), '在面前 ±60° 內'); }
    }
  }
  // 台外的人：第一道夾回台內
  const s = U.boltSpots(cx + 20, cz, 0, 1, false, rnd); assert.ok(Math.abs(Math.hypot(s[0][0] - cx, s[0][1] - cz) - 12.5) < 1e-9);
});

test('塞滿的 boss 欄位 JSON 很小', () => {
  const r = K.isleSan({ st: 6, boss: { seen: 1, done: 1, pf: 1, wins: 9999, tries: 9999, ph: 2, lose: 99, comp: 2 }, core: 2 }, {});
  assert.ok(JSON.stringify({ boss: r.boss, core: r.core }).length < 120);
});

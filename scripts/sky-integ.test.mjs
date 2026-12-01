// 第 5 堂空島 M2 整合的單元測試：模組之間的合約（跨模組 api、介面鍵、存檔鍵、訊息）、載入時不能用 game.js 的全域、
// 做得出捏捏的種類（isleCraftSpecies）、裝飾零件的形狀轉接（isleDecoGeo）。docs/lesson5-impl-plan.md 2.4.1、2.14～2.16、4.3
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSky } from './sky-vm.mjs';

const K = loadSky();
const mod = n => K.ISLE_MODS.find(m => m.name === n);
const arr = a => [...a]; // vm 裡的陣列是另一個 realm 的 Array：轉成這邊的再比

test('八個模組都登記了，order 照 2.4（museum 75 接在 quest 後面）', () => {
  assert.deepEqual(arr(K.ISLE_MODS.map(m => m.name)), ['world', 'ride', 'move', 'slimes', 'bow', 'boss', 'quest', 'museum']);
});

test('載入時不碰 game.js 的全域：假環境不給 clamp 也一樣登記成功、沒有錯誤', () => {
  const errs = [];
  const k = loadSky({ clamp: undefined, console: { ...console, error: (...a) => errs.push(a.join(' ')) } });
  assert.equal(k.ISLE_MODS.length, 8);
  assert.deepEqual(arr(k.ISLE_SPECIES.map(s => s.id)), ['cloud', 'rainbow', 'chime']);
  assert.deepEqual(errs, []);
});

test('跨模組 api：別的模組會呼叫的函式都在（2.4.1＋這一輪新增）', () => {
  const need = {
    world: ['shape', 'bridge', 'bridgeGrow', 'stepRebuild', 'mouth'],
    move: ['inDraft', 'umbOpen', 'catchNow', 'catching'],
    slimes: ['give', 'capLeft'],
    bow: ['holding', 'drawK', 'addTarget', 'dropTarget', 'raise', 'tip', 'arrows', 'owned'],
    boss: ['active', 'beaten'],
    quest: ['step', 'advance', 'need', 'needLeft', 'shop', 'shopAct', 'mailAdd', 'gui'],
    museum: ['stage', 'festOn', 'objective', 'gUp'],
  };
  for (const [m, fs] of Object.entries(need)) for (const f of fs) assert.equal(typeof (mod(m).api || {})[f], 'function', `${m}.api.${f}`);
  assert.equal(typeof mod('museum').dev.st, 'function', 'quest 的 dev.st 會呼叫 museum.dev.st');
  assert.equal(typeof mod('slimes').decoGeo, 'function', 'game.js decoGeo → isleDecoGeo → slimes.decoGeo');
});

test('介面讀的鍵都有人提供（IslePages／Codex／Inventory／Decor／Pause）', () => {
  const keys = ['quest:project', 'quest:board', 'museum:mus', 'museum:book', 'slimes:hue', 'bow:help', 'bow:aim', 'boss:set', 'move:help'];
  for (const k of keys) { const [m, f] = k.split(':'); assert.equal(typeof (mod(m).ui || {})[f], 'function', k); }
  const cmds = ['quest:board', 'museum:mus', 'museum:book', 'bow:aim', 'boss:comp'];
  for (const k of cmds) { const [m, f] = k.split(':'); assert.equal(typeof (mod(m).cmd || {})[f], 'function', k); }
});

test('存檔鍵：照 2.14 拆給各模組、沒有重複；shop 歸 quest（sky-move 只剩 mv）', () => {
  const by = Object.fromEntries(K.ISLE_MODS.map(m => [m.name, arr((m.save && m.save.keys) || [])]));
  assert.deepEqual(by.move, ['mv']);
  assert.deepEqual(by.quest, ['ul', 'st', 'br', 'plan', 'paid', 'rack', 'board', 'mail', 'shop', 'qfx']);
  for (const k of ['fest', 'gUp', 'guests', 'mus', 'ph', 'book', 'col', 'wk', 'wish', 'vis']) assert.ok(by.museum.includes(k), 'museum ' + k);
  assert.deepEqual(by.slimes, ['sl']); assert.deepEqual(by.bow, ['bow', 'range']); assert.deepEqual(by.boss, ['boss', 'core']);
  const all = Object.values(by).flat(); assert.equal(new Set(all).size, all.length, '重複的鍵');
});

test('舊存檔（sky-move 時代）的 shop.owe 讀檔後還在', () => {
  const s = K.isleSan({ v: 1, st: 1, ul: 1, shop: { owe: 300 }, mv: { tut: 3, glide: 1 } }, {});
  assert.equal(s.shop.owe, 300);
  assert.equal(s.mv.tut, 3);
});

test('多人訊息：2.15 的名字＋sbell 都登記了、一個 k 只有一個模組', () => {
  const owner = {}; for (const m of K.ISLE_MODS) for (const k of Object.keys(m.net || {})) { assert.ok(!owner[k], '重複 ' + k); owner[k] = m.name; }
  const want = { brick: 'quest', rack: 'quest', note: 'slimes', bell: 'slimes', breset: 'slimes', sign: 'museum', cut: 'museum', arw: 'bow', boss: 'boss', bev: 'boss', hit: 'boss', ouch: 'boss', sbell: 'boss' };
  for (const [k, m] of Object.entries(want)) assert.equal(owner[k], m, k);
});

test('isleCraftSpecies：地面解鎖的種類＋有凝膠或圖鑑裡有的空島種', () => {
  const SPECIES = [{ id: 'grass', zone: 'forest' }, { id: 'ice', zone: 'snow' }, { id: 'cloud', zone: 'forest', sky: 'R' }, { id: 'rainbow', zone: 'forest', sky: 'W' }, { id: 'chime', zone: 'forest', sky: 'B' }];
  const S = { zones: ['forest'], gel: { cloud: 2, rainbow: 0 }, codex: { chime: { made: 0 } } };
  const k = loadSky({ SPECIES, S, unlockedSpecies: () => SPECIES.filter(s => S.zones.includes(s.zone) && !s.sky) });
  assert.deepEqual(arr(k.isleCraftSpecies().map(s => s.id)), ['grass', 'cloud', 'chime']);
});

test('isleDecoGeo：不認得的零件回 null（game.js 照舊用預設的小球）', () => {
  assert.equal(K.isleDecoGeo('bead'), null);
  assert.equal(K.isleDecoGeo('nope'), null);
});

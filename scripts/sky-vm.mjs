// 第 5 堂空島：在 node:vm 裡載入 public/game/sky*.js（假的 THREE、regionBuild…），給單元測試用。
// 只測純函式（isleSan、isleClean、登記 API）；用到 W、場景的東西不在這裡測（那些用無頭瀏覽器測，見 docs/lesson5-impl-plan.md 4.x）。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SKY_FILES = ['sky.js', 'sky-map.js', 'sky-world.js', 'sky-ride.js', 'sky-move.js', 'sky-slimes.js', 'sky-bow.js', 'sky-boss.js', 'sky-quest.js', 'sky-museum.js'];

export function loadSky(extra = {}) {
  const noop = () => {};
  const Fake = class { constructor() { } set() { return this; } copy() { return this; } lerp() { return this; } };
  const ctx = {
    console, Math, JSON, Object, Array, Set, Map, Number, String, Boolean, Error, RegExp, isFinite, parseInt, parseFloat, performance: { now: () => 0 },
    THREE: { Color: Fake, Vector3: Fake, Vector4: Fake, Matrix4: Fake, Quaternion: Fake, Euler: Fake },
    regionBuild: noop, regionStep: noop, regionWalk: noop, regionWalkStrip: noop, regionClear: noop, REGION: { walk: [] },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    SP: { grass: {}, honey: {}, ice: {}, moonl: {} },
    nmSan: v => (typeof v === 'string' && /^[A-Za-z0-9+/]{171}=$/.test(v) ? v : ''),
    ...extra,
  };
  vm.createContext(ctx);
  // 每個檔案都是一般 script：最上層的 const／function 進同一個全域語彙環境（和瀏覽器一樣），最後一個 script 再把要測的拿出來
  const src = SKY_FILES.map(f => fs.readFileSync(path.join(ROOT, 'public', 'game', f), 'utf8'));
  for (let i = 0; i < src.length; i++) vm.runInContext(src[i], ctx, { filename: SKY_FILES[i] });
  vm.runInContext('globalThis.__sky = { ISLE, ISLE_IDS, ISLE_MAP, ISLE_MODS, isleFresh, isleSan, isleClean, isleHost, isleNet, isleModule, isleAddSpecies, isleAddPaper, isleAddOwn, isleCraftSpecies, isleDecoGeo, ISLE_SPECIES, ISLE_PAPERS, ISLE_OWN, ISLE_DECO, ISLE_PACKS, ISLE_QUIRK, ISLE_LOOK };', ctx);
  return ctx.__sky;
}

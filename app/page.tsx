// 遊戲頁：3D 世界與工作站介面由 game.js 直接操作（game/dom.html 的畫面元件）；進遊戲前的登入、選存檔、載入畫面是 React（LoginGate），
// 工作站的道具外觀與開關動畫（StationLayer）、大部分工作站的內容（components/stations/）也是 React。
// 建置時（next build，靜態匯出）讀檔：每個 script 網址帶內容雜湊，檔案一改網址就換，Cloudflare／瀏覽器不會給舊版。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { preload } from 'react-dom';
import LoginGate from '@/components/LoginGate';
import StationLayer from '@/components/StationLayer';
import Panels from '@/components/stations/Panels';
import './game.css';
import './stations.css';
import './station-content.css';
import './menus.css';
import './talk.css'; // 世界裡的對話：泡泡、回話卡、想法雲（public/game/talk.js）
import './sky.css'; // 第 5 堂空島：熱氣球、弓鍵、筆記本空島頁等新元件的樣式（public/game/sky*.js）
import './admin-cmd.css'; // 管理員指令列（public/game/admin-cmd.js：按 / 從下方滑出）
import './hud.css'; // HUD 的外觀（奶油軟糖風的小牌、按鈕、指南針、時間條、快捷列、觸控鍵）；規則都以 #hud 開頭，載入順序不影響
import './god.css'; // 管理員的上帝視角（public/game/admin-god.js）：左上角的狀態膠囊、手機的上升／下降鈕
import './bag.css'; // 背包（B）：從畫面下方拿出來的帆布背包、縫線格子、腰帶快捷列、拖曳整理（public/game/bag.js、components/stations/Inventory.tsx）
import './minimap.css'; // 小地圖（左下角，手機在左上角）與按 M 攤開的大地圖（public/game/minimap.js、components/stations/BigMap.tsx）

const ROOT = process.cwd();
const versioned = (p: string) => `/${p}?v=${crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'public', p))).digest('hex').slice(0, 12)}`;
// F2 教學模式：teach.js 開機就載入（只有按鍵攔截），教室本身（public/game/teach/ 底下的檔案）第一次按 F2 才下載。
// 雜湊包含整個資料夾，teach.js 再把自己的 ?v= 接到那些檔案的網址上：任何一個檔案改了，全部換新網址
const teachVersioned = () => {
  const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'public/game/teach.js'))), dir = path.join(ROOT, 'public/game/teach');
  for (const f of fs.readdirSync(dir).sort()) { h.update(f); h.update(fs.readFileSync(path.join(dir, f))); }
  return `/game/teach.js?v=${h.digest('hex').slice(0, 12)}`;
};

export default function Game() {
  const html = fs.readFileSync(path.join(ROOT, 'game', 'dom.html'), 'utf8');
  const scripts = ['vendor/three.min.js', 'game/three-perf.js', 'vendor/peerjs.min.js', 'game/teach.js', 'game/caves.js', 'game/talk.js', 'game/regions.js', 'game/region-plain.js', 'game/region-coast.js', 'game/region-volcano.js', 'game/region-snow.js', 'game/igloo.js', 'game/map.js', 'game/blossom.js', 'game/story.js','game/netclock.js',
    // 第 5 堂空島（sky.js 是核心，其他是各模組；順序見 docs/lesson5-impl-plan.md 1.3）
    'game/sky.js', 'game/sky-map.js', 'game/sky-world.js', 'game/sky-ride.js', 'game/sky-move.js', 'game/sky-slimes.js', 'game/sky-bow.js', 'game/sky-boss.js', 'game/sky-quest.js', 'game/sky-museum.js', 'game/admin-cmd.js', 'game/admin-god.js', 'game/bag.js', 'game/taxi-cab.js', 'game/city-3d.js', 'game/city-rooms.js', 'game/minimap.js', 'game/hud-fit.js', 'game/perf-hud.js', 'game/game.js'].map((p) => (p === 'game/teach.js' ? teachVersioned() : versioned(p))); // teach.js（F2 教學模式的按鍵攔截，要比其他模組的捕獲監聽器早註冊）、caves.js（第 4 堂山洞）、talk.js（世界裡的對話）、regions.js 與各區檔案、map.js（筆記本的手繪地圖）、story.js（主線；用 regions.js 的鉤子）都要在 game.js 之前
  for (const s of scripts) preload(s, { as: 'script' }); // 登入的同時就開始下載
  return (
    <>
      <div id="slime" dangerouslySetInnerHTML={{ __html: html }} />
      <LoginGate scripts={scripts} />
      <StationLayer />
      <Panels />
    </>
  );
}

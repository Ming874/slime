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

const ROOT = process.cwd();
const versioned = (p: string) => `/${p}?v=${crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'public', p))).digest('hex').slice(0, 12)}`;

export default function Game() {
  const html = fs.readFileSync(path.join(ROOT, 'game', 'dom.html'), 'utf8');
  const scripts = ['vendor/three.min.js', 'vendor/peerjs.min.js', 'game/caves.js', 'game/talk.js', 'game/regions.js', 'game/region-plain.js', 'game/region-coast.js', 'game/region-volcano.js', 'game/region-snow.js', 'game/map.js', 'game/story.js',
    // 第 5 堂空島（sky.js 是核心，其他是各模組；順序見 docs/lesson5-impl-plan.md 1.3）
    'game/sky.js', 'game/sky-map.js', 'game/sky-world.js', 'game/sky-ride.js', 'game/sky-move.js', 'game/sky-slimes.js', 'game/sky-bow.js', 'game/sky-boss.js', 'game/sky-quest.js', 'game/game.js'].map(versioned); // caves.js（第 4 堂山洞）、talk.js（世界裡的對話）、regions.js 與各區檔案、map.js（筆記本的手繪地圖）、story.js（主線；用 regions.js 的鉤子）都要在 game.js 之前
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

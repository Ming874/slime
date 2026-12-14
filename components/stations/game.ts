/* game.js 的 window.SlimeGame：遊戲狀態與計算函式（定義在 public/game/game.js 的「給 React 介面用」）。
   規則（價格、需求、訂單…）只有 game.js 一份，這裡只讀不改；要改資料就讓按鈕帶 data-act，由 game.js 的點擊處理。 */

export type Species = { id: string; name: string; zone: string; color: string; color2?: string; rar: number; price: number; night?: boolean };
export type Deco = { k: string };
export type Product = { id: number; sp: string; crisp: number; dur: number; deco: Deco[]; cut?: string; cq?: number; wonky?: boolean; crude?: boolean; played?: boolean };
// 成品的等級章（game.js 的 GRADES）：看做好時的酥脆（p.crisp，捏過也不變），m＝售價倍率
export type Grade = { g: 'S' | 'A' | 'B' | 'C'; min: number; m: number };
export type InvItem = { t: 'gel'; sp: string; n: number } | { t: 'prod'; p: Product };
export type Order = { id: number; sp: string; cut: string | null; n: number; min: number; reward: number; fans: number };
export type Review = { s: number; who: string; t: string; sp: string };
export type State = {
  money: number; fans: number; earned: number; xp: number; gel: Record<string, number>; stock: Product[]; web: Product[]; show: Product[];
  zones: string[]; packs: string[]; up: Record<string, number>; own: Record<string, boolean>; codex: Record<string, { made: number; a?: number }>; // a＝親手做的 A 級以上件數（熟練代工）
  ship?: Ship[]; wish?: Record<string, number>; shopSeen?: Record<string, number>;
  moon?: { l: number; b: number }; // 第二幕「月光回來」（public/game/story.js）：遺跡四根石柱亮了哪幾根（位元）、巨樹開過花沒
  sky?: SkyState; // 第 5 堂空島（public/game/sky.js 的 isleFresh／isleSan；欄位總表見 docs/lesson5-impl-plan.md 2.14）
  reviews: Review[]; hb: number; done: boolean; wk: { w: number; done: number[] }; name?: string; last: number; sound: boolean; sens: number; vol?: { music: number; sfx: number }; quality?: string; avatar?: string;
};
// 空島存檔：核心欄位固定，其餘由各模組登記（介面只透過 SlimeGame.isleUi 讀，不直接依賴這些欄位）
export type SkyState = { v: number; at: string; seen: number; map: string; fx: number; st?: number; ul?: number; [k: string]: unknown };
type Up = { name: string; desc: string; max: number; mach?: number; need?: string };
type Own = { name: string; cost: number; shop: string; desc: string };

export type Game = {
  S: State; M: { sp: string | null; active?: boolean }; BN: { busy: boolean; gift?: number }; NET: { on: boolean; me: string; players: Map<string, { name: string; color: string; show?: { sp: string; cut?: string; cr: number }[] }> };
  trend: { sp: string | null }; invSel: number | null; tab: string; kind: string | null; likeT: () => Record<string, number>;
  title: { on: boolean; mp?: boolean; pg?: string; slot?: number }; inCity?: boolean; riding?: boolean; rideDir?: string; isle?: boolean; isleAir?: boolean; isleLive?: boolean; isleSt?: number; isleUi?: (k: string) => unknown; ISLE_IDS?: string[]; /* 第 5 堂空島（public/game/sky.js） */ hasSave: () => boolean; saveCount?: () => number; fmtTime: (t?: number) => string; SENS_N: string[]; XP_LV: number[]; xpLevel: (xp: number) => number;
  SP: Record<string, Species>; SPECIES: Species[]; ZONES: { id: string; name: string; acc: string }[]; RAR: ({ n: string; c: string } | null)[];
  UPS: Record<string, Up>; OWN: Record<string, Own>; PACKS: Record<string, { name: string; cost: number }>;
  DECO: Record<string, { n: string; c: string; pack: string; v: number }>; CUTS: Record<string, { n: string; col: string; desc: string; pm: number }>;
  TOUCH: boolean; gfx?: () => { low: boolean; why: string; next: boolean; reload: boolean }; GRADES: Grade[]; GOAL: { species: number; fans: number; earned: number }; SHOP_UPS: Record<string, string[]>;
  QUEST: Record<string, { title: string; hint: string; from: string; need: number }>; WEEK_MS: number;
  fmt: (n: number) => string; cap: () => number; slots: () => number; upCost: (k: string) => number; effCrisp: (p: Product) => number;
  fair: (p: Partial<Product> & { sp: string }, ch: string) => number; rating: () => number; priceOf: (p: Product, ch: string) => number;
  weeklyOrders: () => Order[]; wkItems: (o: Order) => Product[]; weekNo: () => number; invItems: () => InvItem[]; short: (id: string) => string;
  farmLeft: () => number; fmtSec: (s: number) => string; unlockedSpecies: () => Species[]; craftSpecies?: () => Species[]; // craftSpecies：產線、手作台列的種類（含有凝膠的空島種，sky.js isleCraftSpecies）
  gradeOf: (p: Partial<Product> & { sp: string }) => Grade; priceWhy: (p: Product, ch: string) => string; packPct: (k: string) => string;
  qState: () => { map: number[]; frags: number[]; notes: number[]; tide: number[]; read: Record<string, boolean> };
  nextQuest: () => string | null; questReady: (k: string) => boolean; madeIn: (zone: string) => number;
  hintBlock: (k: string) => string;
  DN?: { phase: string; night: number; p: number }; DN_PHASE?: Record<string, string>; creditsHTML?: () => string;
  AVATARS?: { id: string; n: string; c: string; d: string }[]; avatarSVG?: (id: string) => string; ADM_TP?: Record<string, unknown[]>;
  tideStepsHTML: () => string; mapImage: () => string; enter: () => string;
  eggs?: () => Egg[];
  mapView?: () => MapView; mapDraw?: (c: HTMLCanvasElement) => void; // 筆記本的手繪地圖（public/game/map.js）
  QUIRK?: Record<string, { m: number; tag: string; t: string }>; MASTER_N?: number; // 加工個性（產線上的小牌子與奶奶的便條）、熟練代工要幾件 A 級以上
  ship?: Ship[]; wareState?: (t: string, k: string) => WareState | null;
  paper?: () => PaperData | null; papers?: () => PaperRow[]; paperAt?: (i: number) => PaperData | null; paperOf?: (id: string) => PaperData | null; rcptView?: (d: Rcpt) => PaperData;
  clip?: () => number; hasPaper?: (id: string) => boolean; postcardImg?: (z: string) => string;
  ZSK?: Record<string, { name: string; sub: string[]; acc: string }>; skSvg?: (z: string) => string; // 換區的地名字卡與手帳的旅行速寫（區名、副標、鉛筆線稿的 SVG 字串）
  today?: () => Today; outbox?: () => number;
  // 筆記本的其他頁與確認頁（NotePages.tsx）：nb.pg＝Esc 筆記本翻到哪一頁、cf＝確認頁的打勾／蓋章、brPick＝電腦上正在簽的事業、saves＝主選單的存檔
  nb?: { pg: string }; MAX_SAVES?: number; cf?: { ok: number; t: number; done: number }; brPick?: string; saves?: () => SaveRow[];
  cfl?: { at: number; here: string } | null; // 雲端存檔衝突（還沒選）：另一台裝置的存檔時間、這台進度的摘要
};
export type SaveRow = { slot: number; label: string; html: string };
// 手帳的「今天」（game.js 的 note）：玩家沒在做事時發生的事；k＝web／webAway／trend／shop／shopLeft／corp／corpLate／farm，n＝併成一行的件數
export type TodayRow = { t: number; k: string; m: string; n: number; inc: number };
export type Today = { d: number; log: TodayRow[]; web: number; inc: number };
// 手上的紙（game.js 的 paperView）：v＝letter／note／postcard／receipt／flyer／sketch／scrap（撕碎的紙條拼回去）／guide（告示牌的導覽小卡）；b＝內文每一行；rev＝字已經寫好；live＝要跑墨水；hint＝右下按鍵提示的透明度；art＝速寫的線稿（SVG 字串）
export type Rcpt = { n: number; inc: number; tip: number; fan: number; sec: number; t: number; torn?: number };
// 撕碎的紙條（scrapView）：pcs＝三格（on＝撿到了、r＝歪幾度、top／bot＝撕邊的鋸齒點 [x 比例, 往內縮幾 px]），pi＝剛撿到的那片，last＝最後一行
export type Scrap = { pi: number; all: boolean; last: string; pcs: { t: string; on: boolean; r: number; top: [number, number][]; bot: [number, number][] }[] };
export type PaperData = {
  id: string; v: string; name: string; head: string; b: string[]; sig: string; zone: string; zoneName: string; acc: string; art?: string; gift: boolean; torn?: boolean; roll?: boolean; sc?: Scrap | null; d: Rcpt | null;
  gn: boolean; pg: number; dd: string; stamp: string; // 奶奶的筆記：筆記本的一頁、頁碼、左下的小塗鴉、蓋在紙上的小秘密章
  who: string; day: string; touch: boolean; rm: boolean; rev: number; flip: number; live: number; hint: number | boolean; seq: number;
};
// 手帳剪貼區的一張（i＝S.papers 的索引，新的在前）
export type PaperRow = { i: number; id: string; v: string; name: string; zone: string; acc?: string; gift: boolean; torn?: boolean; gn?: boolean; t: number; isNew: boolean };
// 付了錢、還沒演的到貨（氣球木箱）；商品狀態（城市與網購共用的規則）
export type Ship = { k: string; via: 'city' | 'web'; at: number };
export type WareState = { id: string; t: string; k: string; name: string; cost: number; can: boolean; why: '' | 'has' | 'max' | 'need' | 'poor'; d: number; lv: number; max: number; need: string; go: 'ship' | 'bag' | 'wear' };
// 筆記本的手繪地圖（map.js 的 nmView）：x、y 是地圖寬高的百分比；w、h＝地圖範圍（基礎單位，決定長寬比）、cw、ch＝畫布像素；
// seq＝第幾次翻到這一頁；me＝鉛筆圈（rot＝朝向，度）；gate＝谷口「往大城市」的箭頭；lb＝名字預設寫在貼紙哪一邊；labels[].c＝地名可以寫的位置（照順序，NoteMap.tsx 挑不碰到東西的那個）
export type MapPt = { x: number; y: number };
export type MapView = {
  w: number; h: number; cw: number; ch: number; seq: number; pct: number; city: boolean; cave: boolean; touch: boolean;
  me: (MapPt & { rot: number }) | null; gate: MapPt | null; labels: { id: string; t: string; c: MapPt[] }[];
  stickers: (MapPt & { id: string; kind: string; name: string; lb: string })[]; eggs: (MapPt & { id: string; name: string; zone: string })[];
  eggN: number; eggT: number; lmN: number; lmT: number;
};
// 月光谷的小秘密（彩蛋）：id 開頭是區域（forest_／coast_／volcano_／snow_／city_；奶奶的筆記另有 home_ 工坊、cave_ 山洞）
export type Egg = { id: string; name: string; hint: string; found: boolean };

declare global {
  interface Window { SlimeGame?: Game }
}

export const G = () => window.SlimeGame as Game;

// 捏捏的名字：歪歪／粗製＋種類（切法另外標）
export const prodName = (g: Game, p: Product) => `${p.wonky ? '歪歪' : ''}${p.crude ? '粗製' : ''}${g.short(p.sp)}`;
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const stars = (r: number) => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));

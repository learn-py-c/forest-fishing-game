// Fish species, baits, rod skins, achievements and leisure tasks.
import type { HabitatKind } from "./habitat";

export type BaitId =
  | "worm" | "corn" | "lure" | "bread"
  | "bloodworm" | "dough" | "shrimp" | "minnow" | "spoon"
  | "jerkbait" | "softworm" | "fly" | "snail";
export type TimeOfDay = "morning" | "noon" | "dusk" | "night";
export type Weather = "sunny" | "cloudy" | "rain" | "fog";
export type Season = "spring" | "summer" | "autumn" | "winter";

export interface Bait {
  id: BaitId;
  name: string;
  desc: string;
  cost: number; // points to unlock, 0 = available from the start
  color: string;
  /** water layer the bait fishes */
  layer: "水面" | "中层" | "底层";
}

/** 13 baits (V2.4.0): natural baits + lure family, each with its
 *  own weight/size/scent/layer in BAIT_PHYSICS (fishing.ts). */
export const BAITS: Bait[] = [
  { id: "worm", name: "蚯蚓", desc: "万能饵，鲫鱼鲶鱼都爱", cost: 0, color: "#b5654a", layer: "底层" },
  { id: "bread", name: "面包屑", desc: "招小鱼，白条成群来", cost: 0, color: "#e8d9ae", layer: "水面" },
  { id: "bloodworm", name: "红虫", desc: "冬季与小鱼杀手，鲫鱼马口溪哥最爱", cost: 60, color: "#c0392b", layer: "底层" },
  { id: "dough", name: "面饵", desc: "雾化诱鱼，鲫鲤鳊鲮都吃", cost: 80, color: "#e6d7b8", layer: "底层" },
  { id: "corn", name: "甜玉米", desc: "鲤鱼草鱼青鱼的最爱", cost: 100, color: "#f2c230", layer: "底层" },
  { id: "snail", name: "螺肉", desc: "青鱼甲鱼的专属大餐，腥味沉底", cost: 160, color: "#7a6a4a", layer: "底层" },
  { id: "shrimp", name: "活虾", desc: "活蹦乱跳，翘嘴鲈鱼鳜鱼都追", cost: 180, color: "#e8a88a", layer: "中层" },
  { id: "minnow", name: "小鱼", desc: "活饵挂钩，黑鱼鲶鱼鳗鱼难抗拒", cost: 220, color: "#a8c4c9", layer: "中层" },
  { id: "fly", name: "飞蝇", desc: "水面漂浮，虹鳟马口白条抬头就咬", cost: 200, color: "#8a6a3a", layer: "水面" },
  { id: "spoon", name: "亮片", desc: "旋转反光，翘嘴马口虹鳟远距离被吸引", cost: 240, color: "#d9c25a", layer: "中层" },
  { id: "lure", name: "拟饵", desc: "路亚假饵，专攻掠食鱼", cost: 250, color: "#c0c8d0", layer: "中层" },
  { id: "jerkbait", name: "米诺", desc: "抽停泳姿像受伤小鱼，鲈鱼翘嘴专杀", cost: 320, color: "#7fb5c9", layer: "中层" },
  { id: "softworm", name: "软虫", desc: "德州钓组钻草，黑鱼鳜鱼贴底咬", cost: 300, color: "#5d8a4a", layer: "底层" },
];

export interface RodSkin {
  id: string;
  name: string;
  cost: number;
  rod: string; // rod shaft color
  grip: string;
  line: string;
}

export const ROD_SKINS: RodSkin[] = [
  { id: "wood", name: "原木竿", cost: 0, rod: "#7a5230", grip: "#4a3220", line: "rgba(240,248,255,0.85)" },
  { id: "bamboo", name: "竹青竿", cost: 150, rod: "#5d8a4a", grip: "#3c5c30", line: "rgba(230,255,235,0.85)" },
  { id: "gold", name: "晨光金竿", cost: 400, rod: "#d9a441", grip: "#8a5f1e", line: "rgba(255,244,214,0.9)" },
  { id: "glow", name: "夜光竿", cost: 700, rod: "#3ec6b8", grip: "#1d5c55", line: "rgba(190,255,246,0.95)" },
];

export interface FishSpecies {
  id: string;
  name: string;
  rarity: 1 | 2 | 3 | 4 | 5; // 1 common ... 5 legendary
  rarityLabel: string;
  weightKg: [number, number];
  lengthCm: [number, number];
  power: number; // struggle strength while reeling (0.6 - 1.8)
  stamina: number; // how long the fight lasts (0.7 - 2.0)
  body: string; // main color
  belly: string;
  fin: string;
  pattern: "plain" | "stripes" | "spots" | "mottled" | "scales" | "whiskers" | "koi";
  shape: "round" | "long" | "flat" | "catfish";
  intro: string;
  // relative attraction per bait
  baitWeights: Partial<Record<BaitId, number>>;
  // preferred cast distance 0 (near) .. 1 (far)
  depthPref: number;
  // activity multiplier per time of day
  timeWeights: Record<TimeOfDay, number>;
  // activity multiplier per season (V2.1.0 ecology)
  seasonWeights: Record<Season, number>;
  // underwater-structure preference (V2.1.1): multiplier when the cast
  // lands at that habitat; missing kinds are neutral (1).
  habitatWeights: Partial<Record<HabitatKind, number>>;
  habitatLabel: string;
}

export const FISH: FishSpecies[] = [
  {
    id: "baitiao", name: "白条", rarity: 1, rarityLabel: "常见",
    weightKg: [0.02, 0.15], lengthCm: [8, 18], power: 0.55, stamina: 0.6,
    body: "#c9d4d6", belly: "#eef3f2", fin: "#9fb3b5", pattern: "plain", shape: "long",
    intro: "水面上的小精灵，成群结队追着面包屑跑，是湖边最热闹的居民。",
    baitWeights: { worm: 1.2, bread: 3.2, corn: 0.4, lure: 0.8 },
    depthPref: 0.15, timeWeights: { morning: 1.2, noon: 1.4, dusk: 1.1, night: 0.3 },
    seasonWeights: { spring: 1.25, summer: 1.45, autumn: 1.0, winter: 0.35 },
    habitatWeights: { riffle: 2.2, gravel: 1.9, sand: 1.8, weed_sparse: 1.4, open: 1.25, weed_dense: 0.45, mud: 0.6, deep_pool: 0.55 },
    habitatLabel: "浅滩碎石 · 沙底水面",
  },
  {
    id: "jiyu", name: "鲫鱼", rarity: 1, rarityLabel: "常见",
    weightKg: [0.1, 0.9], lengthCm: [12, 32], power: 0.8, stamina: 0.9,
    body: "#8a9a7b", belly: "#d8dec9", fin: "#6d7d5f", pattern: "scales", shape: "round",
    intro: "湖里的老住户，胆小又机灵，浮漂轻啄多半是它在试探。",
    baitWeights: { worm: 3.0, bread: 1.4, corn: 1.2, lure: 0.2 },
    depthPref: 0.35, timeWeights: { morning: 1.5, noon: 0.8, dusk: 1.4, night: 0.9 },
    seasonWeights: { spring: 1.55, summer: 1.15, autumn: 1.35, winter: 0.72 },
    habitatWeights: { weed_medium: 2.2, reed_root: 2.0, weed_sparse: 1.7, lily: 1.6, mud: 1.3, reef: 0.75, riffle: 0.7 },
    habitatLabel: "中等水草 · 芦苇根边",
  },
  {
    id: "liyu", name: "鲤鱼", rarity: 2, rarityLabel: "普通",
    weightKg: [0.5, 4.5], lengthCm: [25, 65], power: 1.25, stamina: 1.4,
    body: "#b08a4f", belly: "#e3cf9f", fin: "#8a6a38", pattern: "scales", shape: "round",
    intro: "力气大、耐力足，咬钩后第一冲最猛，溜它要有耐心。",
    baitWeights: { worm: 1.6, bread: 0.7, corn: 3.2, lure: 0.1 },
    depthPref: 0.6, timeWeights: { morning: 1.4, noon: 0.9, dusk: 1.3, night: 1.0 },
    seasonWeights: { spring: 1.65, summer: 1.15, autumn: 1.45, winter: 0.62 },
    habitatWeights: { weed_medium: 1.9, log: 1.8, mud: 1.7, weed_dense: 1.5, lily: 1.4, sand: 1.1, riffle: 0.55 },
    habitatLabel: "水草边 · 沉木与泥底",
  },
  {
    id: "caoyu", name: "草鱼", rarity: 2, rarityLabel: "普通",
    weightKg: [0.8, 6.0], lengthCm: [35, 80], power: 1.3, stamina: 1.5,
    body: "#7d8f66", belly: "#dde3cb", fin: "#5f7050", pattern: "scales", shape: "long",
    intro: "爱在芦苇边啃嫩草，个头大却性子温和，玉米粒一投一个准。",
    baitWeights: { worm: 0.8, bread: 0.9, corn: 3.4, lure: 0.1 },
    depthPref: 0.45, timeWeights: { morning: 1.3, noon: 1.1, dusk: 1.2, night: 0.6 },
    seasonWeights: { spring: 1.35, summer: 1.55, autumn: 1.15, winter: 0.42 },
    habitatWeights: { lily: 2.5, weed_dense: 2.3, weed_medium: 1.9, reed_root: 1.6, open: 0.7, reef: 0.55, deep_pool: 0.6 },
    habitatLabel: "荷塘 · 茂密水草",
  },
  {
    id: "bianyu", name: "鳊鱼", rarity: 2, rarityLabel: "普通",
    weightKg: [0.3, 1.8], lengthCm: [20, 45], power: 0.95, stamina: 1.0,
    body: "#a8b0a4", belly: "#e6eae0", fin: "#7e8a7c", pattern: "plain", shape: "flat",
    intro: "身子扁扁像一片银叶子，喜欢在开阔水面中层巡游。",
    baitWeights: { worm: 1.4, bread: 1.2, corn: 2.0, lure: 0.3 },
    depthPref: 0.55, timeWeights: { morning: 1.2, noon: 1.0, dusk: 1.2, night: 0.5 },
    seasonWeights: { spring: 1.3, summer: 1.25, autumn: 1.2, winter: 0.55 },
    habitatWeights: { open: 1.8, ledge: 1.8, sand: 1.4, weed_sparse: 1.2, weed_dense: 0.55, log: 0.8 },
    habitatLabel: "开阔水 · 陡坎中层",
  },
  {
    id: "luyu", name: "鲈鱼", rarity: 3, rarityLabel: "稀有",
    weightKg: [0.4, 2.8], lengthCm: [25, 55], power: 1.35, stamina: 1.1,
    body: "#6f8272", belly: "#e8ece2", fin: "#4d5f50", pattern: "spots", shape: "long",
    intro: "黄昏时最活跃的猎手，拟饵一落水它就从水草里窜出来。",
    baitWeights: { worm: 0.7, bread: 0.1, corn: 0.2, lure: 3.6 },
    depthPref: 0.5, timeWeights: { morning: 1.3, noon: 0.6, dusk: 2.0, night: 0.8 },
    seasonWeights: { spring: 1.35, summer: 1.3, autumn: 1.65, winter: 0.5 },
    habitatWeights: { log: 2.5, reef: 2.4, weed_medium: 1.9, dock_pile: 1.9, ledge: 1.7, fallen_crown: 2.1, sand: 0.7, mud: 0.8 },
    habitatLabel: "沉木礁石边 · 水草边缘",
  },
  {
    id: "guiyu", name: "鳜鱼", rarity: 3, rarityLabel: "稀有",
    weightKg: [0.4, 2.5], lengthCm: [22, 50], power: 1.2, stamina: 1.15,
    body: "#9a8a56", belly: "#ddd2a8", fin: "#6e613c", pattern: "mottled", shape: "flat",
    intro: "桃花流水鳜鱼肥。花纹像水墨画，躲在石缝边守株待兔。",
    baitWeights: { worm: 1.0, bread: 0.05, corn: 0.1, lure: 3.0 },
    depthPref: 0.65, timeWeights: { morning: 1.1, noon: 0.7, dusk: 1.6, night: 1.2 },
    seasonWeights: { spring: 1.45, summer: 1.05, autumn: 1.55, winter: 0.58 },
    habitatWeights: { reef: 2.6, log: 2.2, ledge: 2.0, fallen_crown: 2.0, dock_pile: 1.7, sand: 0.55, riffle: 0.6 },
    habitatLabel: "礁石缝 · 沉木与陡坎",
  },
  {
    id: "heiyu", name: "黑鱼", rarity: 3, rarityLabel: "稀有",
    weightKg: [0.6, 3.8], lengthCm: [30, 70], power: 1.55, stamina: 1.3,
    body: "#4a5548", belly: "#a9b3a0", fin: "#333d33", pattern: "mottled", shape: "long",
    intro: "芦苇荡里的霸主，咬钩凶猛，挣扎起来像一头小水牛。",
    baitWeights: { worm: 1.2, bread: 0.05, corn: 0.1, lure: 3.2 },
    depthPref: 0.3, timeWeights: { morning: 1.4, noon: 0.9, dusk: 1.5, night: 0.7 },
    seasonWeights: { spring: 1.25, summer: 1.65, autumn: 1.2, winter: 0.38 },
    habitatWeights: { weed_dense: 2.6, reed_root: 2.4, lily: 2.1, weed_medium: 1.8, open: 0.45, sand: 0.5, deep_pool: 0.7 },
    habitatLabel: "茂密水草 · 芦苇荡荷塘",
  },
  {
    id: "nianyu", name: "鲶鱼", rarity: 3, rarityLabel: "稀有",
    weightKg: [0.5, 5.5], lengthCm: [30, 85], power: 1.45, stamina: 1.6,
    body: "#5c5a4e", belly: "#c9c4ae", fin: "#403e34", pattern: "whiskers", shape: "catfish",
    intro: "夜幕降临后才出来觅食，长须探路，蚯蚓的腥味它最敏感。",
    baitWeights: { worm: 3.4, bread: 0.3, corn: 0.4, lure: 0.8 },
    depthPref: 0.7, timeWeights: { morning: 0.7, noon: 0.4, dusk: 1.4, night: 2.2 },
    seasonWeights: { spring: 1.15, summer: 1.55, autumn: 1.25, winter: 0.65 },
    habitatWeights: { mud: 2.4, deep_pool: 2.3, log: 1.9, fallen_crown: 1.8, dock_pile: 1.5, sand: 0.55, riffle: 0.5 },
    habitatLabel: "深潭泥底 · 沉木下",
  },
  {
    id: "hongzun", name: "虹鳟", rarity: 4, rarityLabel: "珍贵",
    weightKg: [0.3, 2.2], lengthCm: [25, 55], power: 1.4, stamina: 1.2,
    body: "#7a9a8e", belly: "#f0e6da", fin: "#c96f5a", pattern: "spots", shape: "long",
    intro: "身侧一道彩虹色带，只在清澈凉爽的深水区出现，雨天更活跃。",
    baitWeights: { worm: 1.2, bread: 0.2, corn: 0.3, lure: 2.6 },
    depthPref: 0.85, timeWeights: { morning: 1.6, noon: 0.8, dusk: 1.3, night: 0.4 },
    seasonWeights: { spring: 1.55, summer: 0.72, autumn: 1.45, winter: 1.05 },
    habitatWeights: { riffle: 2.6, deep_pool: 2.2, gravel: 2.1, reef: 1.5, ledge: 1.4, weed_dense: 0.45, mud: 0.55, lily: 0.5 },
    habitatLabel: "溪流浅滩 · 深潭碎石",
  },
  {
    id: "jinyu", name: "锦鲤", rarity: 4, rarityLabel: "珍贵",
    weightKg: [0.8, 4.0], lengthCm: [30, 70], power: 1.15, stamina: 1.35,
    body: "#e8e2d4", belly: "#f6f1e4", fin: "#d96a4a", pattern: "koi", shape: "round",
    intro: "红白花纹如锦缎，据说是多年前有人放生的，见到它就是好运气。",
    baitWeights: { worm: 0.8, bread: 1.6, corn: 1.8, lure: 0.1 },
    depthPref: 0.5, timeWeights: { morning: 1.2, noon: 1.1, dusk: 1.2, night: 0.6 },
    seasonWeights: { spring: 1.35, summer: 1.2, autumn: 1.1, winter: 0.55 },
    habitatWeights: { lily: 2.1, weed_medium: 1.8, sand: 1.6, weed_sparse: 1.5, reef: 0.7, deep_pool: 0.75 },
    habitatLabel: "荷塘 · 水草与沙底",
  },
  {
    id: "jinse", name: "金色传说鱼", rarity: 5, rarityLabel: "传说",
    weightKg: [1.5, 6.5], lengthCm: [40, 90], power: 1.7, stamina: 1.9,
    body: "#e8b44a", belly: "#fbe9b8", fin: "#c98a26", pattern: "scales", shape: "round",
    intro: "湖边老人们口口相传的金色身影，只在远水深处、好天气与好运气交汇时现身。",
    baitWeights: { worm: 0.5, bread: 0.5, corn: 0.9, lure: 0.9 },
    depthPref: 0.95, timeWeights: { morning: 1.5, noon: 0.7, dusk: 1.6, night: 1.0 },
    seasonWeights: { spring: 1.45, summer: 1.0, autumn: 1.55, winter: 0.72 },
    habitatWeights: { ledge: 2.4, dock_pile: 2.1, deep_pool: 1.9, open: 1.5, log: 1.4, weed_dense: 0.5, sand: 0.6 },
    habitatLabel: "深水陡坎 · 栈道木桩",
  },
  // ---- V2.4.0 expansion: 9 more species (21 total) ----
  {
    id: "qingyu", name: "青鱼", rarity: 3, rarityLabel: "稀有",
    weightKg: [1.0, 8.0], lengthCm: [40, 95], power: 1.5, stamina: 1.7,
    body: "#4d5f52", belly: "#c9cfc0", fin: "#37463c", pattern: "scales", shape: "long",
    intro: "四大家鱼之首，青黑色的大家伙专吃螺蛳，力气是鲤鱼的两倍。",
    baitWeights: { snail: 3.6, corn: 2.2, worm: 1.2, dough: 1.0, lure: 0.05 },
    depthPref: 0.75, timeWeights: { morning: 1.3, noon: 0.8, dusk: 1.3, night: 1.0 },
    seasonWeights: { spring: 1.4, summer: 1.3, autumn: 1.5, winter: 0.55 },
    habitatWeights: { deep_pool: 2.4, ledge: 2.0, mud: 1.9, log: 1.6, dock_pile: 1.6, riffle: 0.4 },
    habitatLabel: "深潭陡坎 · 螺蛳泥底",
  },
  {
    id: "qiaozui", name: "翘嘴", rarity: 3, rarityLabel: "稀有",
    weightKg: [0.3, 2.6], lengthCm: [25, 60], power: 1.35, stamina: 1.05,
    body: "#b9c6bd", belly: "#f2f4ee", fin: "#8a9a8e", pattern: "plain", shape: "long",
    intro: "嘴巴朝上翘，水面掠食的快枪手，亮片一拖它就追着咬。",
    baitWeights: { spoon: 3.4, jerkbait: 3.2, shrimp: 2.8, lure: 2.6, minnow: 2.4, fly: 1.2, worm: 0.4 },
    depthPref: 0.55, timeWeights: { morning: 1.6, noon: 0.9, dusk: 1.8, night: 0.6 },
    seasonWeights: { spring: 1.4, summer: 1.35, autumn: 1.5, winter: 0.45 },
    habitatWeights: { open: 2.2, ledge: 1.9, riffle: 1.6, weed_sparse: 1.5, mud: 0.5, weed_dense: 0.6 },
    habitatLabel: "开阔水面 · 陡坎上方",
  },
  {
    id: "makou", name: "马口", rarity: 1, rarityLabel: "常见",
    weightKg: [0.03, 0.3], lengthCm: [8, 20], power: 0.6, stamina: 0.65,
    body: "#c98a4a", belly: "#f2e2c4", fin: "#a86a34", pattern: "stripes", shape: "long",
    intro: "溪流里的小彩鱼，繁殖季身侧泛着橙红，抢食凶猛。",
    baitWeights: { bloodworm: 3.0, fly: 2.8, spoon: 2.4, worm: 2.0, bread: 1.6, lure: 1.2 },
    depthPref: 0.2, timeWeights: { morning: 1.4, noon: 1.2, dusk: 1.3, night: 0.3 },
    seasonWeights: { spring: 1.5, summer: 1.4, autumn: 1.1, winter: 0.4 },
    habitatWeights: { riffle: 2.8, gravel: 2.4, sand: 1.7, weed_sparse: 1.3, mud: 0.45, deep_pool: 0.6 },
    habitatLabel: "溪流浅滩 · 碎石水面",
  },
  {
    id: "xige", name: "溪哥", rarity: 2, rarityLabel: "普通",
    weightKg: [0.05, 0.45], lengthCm: [10, 24], power: 0.7, stamina: 0.75,
    body: "#6a9a8e", belly: "#e2ece4", fin: "#c96a5a", pattern: "stripes", shape: "long",
    intro: "宽鳍鱲的俗名，鳍边带红，溪水越清它越漂亮。",
    baitWeights: { bloodworm: 2.8, fly: 2.6, worm: 2.2, spoon: 1.8, bread: 1.2 },
    depthPref: 0.22, timeWeights: { morning: 1.5, noon: 1.1, dusk: 1.3, night: 0.25 },
    seasonWeights: { spring: 1.55, summer: 1.3, autumn: 1.15, winter: 0.45 },
    habitatWeights: { riffle: 2.9, gravel: 2.5, reef: 1.5, sand: 1.4, mud: 0.4, lily: 0.4 },
    habitatLabel: "清溪碎石 · 浅滩激流",
  },
  {
    id: "niqiu", name: "泥鳅", rarity: 1, rarityLabel: "常见",
    weightKg: [0.02, 0.18], lengthCm: [10, 26], power: 0.5, stamina: 0.8,
    body: "#8a7a52", belly: "#d9cfb2", fin: "#6a5c3c", pattern: "mottled", shape: "catfish",
    intro: "泥底里钻来钻去的小滑头，咬钩后扭成一团，雨天最活跃。",
    baitWeights: { worm: 3.2, bloodworm: 2.6, dough: 1.6, bread: 0.8 },
    depthPref: 0.3, timeWeights: { morning: 1.0, noon: 0.8, dusk: 1.4, night: 1.6 },
    seasonWeights: { spring: 1.3, summer: 1.5, autumn: 1.1, winter: 0.5 },
    habitatWeights: { mud: 2.9, weed_dense: 1.9, reed_root: 1.8, weed_medium: 1.6, sand: 0.7, reef: 0.4 },
    habitatLabel: "泥底水草 · 芦苇根",
  },
  {
    id: "huangsang", name: "黄颡鱼", rarity: 2, rarityLabel: "普通",
    weightKg: [0.1, 0.9], lengthCm: [15, 38], power: 0.95, stamina: 1.0,
    body: "#c9a84a", belly: "#f2e4b8", fin: "#9a7c34", pattern: "whiskers", shape: "catfish",
    intro: "黄澄澄的小鲶鱼，背鳍带刺，夜里贴着石缝找食。",
    baitWeights: { worm: 3.0, shrimp: 2.6, bloodworm: 2.2, minnow: 1.6, snail: 1.2 },
    depthPref: 0.6, timeWeights: { morning: 0.8, noon: 0.5, dusk: 1.5, night: 2.0 },
    seasonWeights: { spring: 1.35, summer: 1.45, autumn: 1.2, winter: 0.6 },
    habitatWeights: { reef: 2.3, log: 2.0, mud: 1.8, ledge: 1.7, sand: 0.8, lily: 0.6 },
    habitatLabel: "礁石缝 · 沉木泥底",
  },
  {
    id: "lingyu", name: "鲮鱼", rarity: 2, rarityLabel: "普通",
    weightKg: [0.2, 1.6], lengthCm: [18, 42], power: 1.05, stamina: 1.1,
    body: "#9aa894", belly: "#e8ece0", fin: "#77846f", pattern: "scales", shape: "round",
    intro: "嘴巴朝下刮食藻类，咬口轻得像风吹线，提竿要快。",
    baitWeights: { dough: 3.2, corn: 2.0, bread: 1.8, worm: 1.0, bloodworm: 1.4 },
    depthPref: 0.5, timeWeights: { morning: 1.4, noon: 1.0, dusk: 1.3, night: 0.6 },
    seasonWeights: { spring: 1.3, summer: 1.5, autumn: 1.25, winter: 0.35 },
    habitatWeights: { sand: 2.0, gravel: 1.9, weed_sparse: 1.7, open: 1.4, mud: 1.2, deep_pool: 0.7 },
    habitatLabel: "沙底碎石 · 稀疏水草",
  },
  {
    id: "manyu", name: "鳗鱼", rarity: 4, rarityLabel: "珍贵",
    weightKg: [0.3, 2.4], lengthCm: [35, 85], power: 1.3, stamina: 1.55,
    body: "#5d5342", belly: "#c9bfa4", fin: "#453d2f", pattern: "plain", shape: "long",
    intro: "蛇一样的身子，夜里从石缝滑出来，缠线本领一流。",
    baitWeights: { minnow: 3.2, worm: 2.8, shrimp: 2.2, snail: 1.4, softworm: 1.2 },
    depthPref: 0.7, timeWeights: { morning: 0.5, noon: 0.3, dusk: 1.5, night: 2.4 },
    seasonWeights: { spring: 1.2, summer: 1.5, autumn: 1.35, winter: 0.5 },
    habitatWeights: { reef: 2.5, log: 2.3, fallen_crown: 2.1, mud: 1.9, deep_pool: 1.7, sand: 0.5 },
    habitatLabel: "石缝沉木 · 深潭夜行",
  },
  {
    id: "jiaoyu", name: "甲鱼", rarity: 4, rarityLabel: "珍贵",
    weightKg: [0.5, 4.5], lengthCm: [20, 48], power: 1.25, stamina: 1.8,
    body: "#6d7a52", belly: "#d9dcbc", fin: "#4d583c", pattern: "mottled", shape: "flat",
    intro: "特殊钓获：不是鱼，是湖里的老甲鱼。咬住就不松口，拉起来像挂了块石头。",
    baitWeights: { snail: 3.4, minnow: 2.6, worm: 2.2, shrimp: 1.8, corn: 0.3 },
    depthPref: 0.65, timeWeights: { morning: 1.1, noon: 1.3, dusk: 1.2, night: 0.9 },
    seasonWeights: { spring: 1.25, summer: 1.6, autumn: 1.15, winter: 0.25 },
    habitatWeights: { mud: 2.6, sand: 2.2, log: 1.9, weed_medium: 1.5, deep_pool: 1.3, riffle: 0.3 },
    habitatLabel: "泥沙底 · 沉木边晒背",
  },
];

/** Bait attraction for baits a species does not list explicitly:
 *  derived from its known tastes (corn=loves plant bait, lure=
 *  predator, worm=bottom feeder) and body size. */
export function baitWeightFor(fish: FishSpecies, bait: BaitId): number {
  const explicit = fish.baitWeights[bait];
  if (explicit !== undefined) return explicit;
  const midKg = (fish.weightKg[0] + fish.weightKg[1]) / 2;
  const corn = fish.baitWeights.corn ?? 0.5;
  const lure = fish.baitWeights.lure ?? 0.3;
  const worm = fish.baitWeights.worm ?? 0.8;
  switch (bait) {
    case "bloodworm": return midKg < 0.4 ? 2.8 : midKg < 1.6 ? 1.7 : 0.7;
    case "dough": return Math.max(0.3, corn * 0.85);
    case "snail": return fish.depthPref >= 0.55 && worm >= 1.4 ? 2.0 : 0.5;
    case "shrimp": return lure >= 2 ? 2.5 : worm >= 2 ? 1.7 : 1.0;
    case "minnow": return Math.max(0.2, lure * 0.92);
    case "fly": return fish.depthPref <= 0.4 || fish.id === "hongzun" ? 2.2 : 0.45;
    case "spoon": return Math.max(0.15, lure * 1.02);
    case "jerkbait": return Math.max(0.15, lure * 0.95);
    case "softworm": return Math.max(0.15, lure * 0.88);
    default: return 0.6;
  }
}

export const RARITY_BASE_WEIGHT: Record<number, number> = {
  1: 100, 2: 55, 3: 26, 4: 9, 5: 2.2,
};

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  reward: number;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first", name: "开张啦", desc: "钓到第一条鱼", reward: 20 },
  { id: "ten", name: "小有收获", desc: "累计钓获 10 条", reward: 50 },
  { id: "fifty", name: "湖边常客", desc: "累计钓获 50 条", reward: 150 },
  { id: "rare", name: "稀有访客", desc: "钓到一条稀有或更珍贵的鱼", reward: 80 },
  { id: "legend", name: "传说成真", desc: "钓到金色传说鱼", reward: 500 },
  { id: "night", name: "夜钓人", desc: "在夜晚钓到一条鱼", reward: 60 },
  { id: "big", name: "大物", desc: "钓到一条 2kg 以上的鱼", reward: 100 },
  { id: "release10", name: "放生功德", desc: "累计放生 10 条鱼", reward: 80 },
  { id: "perfect10", name: "眼疾手快", desc: "完美提竿 10 次", reward: 100 },
  { id: "collector", name: "图鉴大师", desc: "解锁全部 21 种鱼", reward: 400 },
  { id: "ecologist", name: "生态观察者", desc: "记录 8 种生态观察条目", reward: 160 },
  { id: "four_seasons", name: "四季湖边", desc: "亲历春、夏、秋、冬四季景象", reward: 240 },
  { id: "fine_line_big", name: "细线擒大鱼", desc: "用细线（拉力弱的线）钓起一条 2kg 以上的鱼", reward: 220 },
  { id: "hardcore_big", name: "硬核猎手", desc: "硬核难度下钓起一条稀有或更珍贵的鱼", reward: 260 },
  { id: "campfire", name: "篝火晚餐", desc: "在湖边营地篝火边烤鱼休息一次", reward: 60 },
  { id: "photographer", name: "湖边摄影师", desc: "用拍照模式拍下第一张照片", reward: 80 },
  { id: "chef", name: "篝火大厨", desc: "在篝火边做出 4 种不同的鱼料理", reward: 200 },
];

/**
 * Campfire recipe book (V2.4.0): one dish per species. Resting at
 * the campfire cooks a species from your collection (the one you
 * have caught most, rotating to uncooked ones first) and records
 * it here; the dex panel shows the recipe book.
 */
export const RECIPES: Record<string, { dish: string; desc: string }> = {
  baitiao: { dish: "炭烤白条串", desc: "小鱼串起来撒盐，烤到金黄酥脆，连骨头都能吃" },
  jiyu: { dish: "篝火鲫鱼汤", desc: "吊锅里慢炖，汤色奶白，姜片去腥" },
  liyu: { dish: "松枝烤鲤鱼", desc: "肚子里塞香草，松枝烟熏出林子的味道" },
  caoyu: { dish: "石板煎草鱼", desc: "烧热的石板上滋滋作响，鱼皮焦香" },
  bianyu: { dish: "清蒸鳊鱼", desc: "荷叶包着蒸，清甜不腻" },
  luyu: { dish: "盐烤鲈鱼", desc: "粗盐壳里焖烤，敲开壳肉质细嫩" },
  guiyu: { dish: "野葱烧鳜鱼", desc: "湖边野葱配鳜鱼，鲜上加鲜" },
  heiyu: { dish: "炭火黑鱼片", desc: "片成薄片串烤，紧实弹牙" },
  nianyu: { dish: "蒜香烤鲶鱼", desc: "蒜蓉铺满，油脂香气四溢" },
  hongzun: { dish: "黄油煎虹鳟", desc: "黄油和柠檬草，皮脆肉嫩" },
  jinyu: { dish: "锦鲤观赏宴", desc: "锦鲤不下锅——摆在盘里欣赏完就放生，橘猫表示遗憾" },
  jinse: { dish: "传说金鱼宴", desc: "金光闪闪的一餐，吃完感觉运气都变好了" },
  qingyu: { dish: "炭烤青鱼段", desc: "厚切鱼段慢烤，肉质紧实像牛肉" },
  qiaozui: { dish: "清蒸翘嘴", desc: "肉质细嫩，蒸八分钟刚好" },
  makou: { dish: "油炸马口", desc: "小鱼裹粉炸酥，连头都能吃" },
  xige: { dish: "溪哥鱼汤", desc: "清溪小鱼煮汤，鲜甜清爽" },
  niqiu: { dish: "干煸泥鳅", desc: "煸到金黄，越嚼越香" },
  huangsang: { dish: "黄颡鱼豆腐汤", desc: "奶白汤底，豆腐吸满鱼鲜" },
  lingyu: { dish: "香煎鲮鱼", desc: "煎到两面金黄，配姜丝" },
  manyu: { dish: "蒲烧鳗鱼", desc: "甜酱慢烤，油脂香气扑鼻" },
  jiaoyu: { dish: "甲鱼观赏宴", desc: "老甲鱼不下锅——拍照留念后放回湖里，橘猫再次表示遗憾" },
};


export interface EcoEntry {
  id: string;
  name: string;
  icon: string;
  group: "动物" | "昆虫与水生" | "四季景象";
  intro: string;
  hint: string;
}

export const ECO_ENTRIES: EcoEntry[] = [
  { id: "deer", name: "鹿群", icon: "🦌", group: "动物", intro: "两三只结伴吃草，轮流抬头警戒；小鹿紧跟母鹿，受惊时一起蹦进林子。", hint: "清晨或黄昏去东边林间空地，夜里它们更警觉；只有真看见时才会记录" },
  { id: "rabbit", name: "野兔与洞穴", icon: "🐇", group: "动物", intro: "在草地蹦跳啃草，竖耳听一会儿再低头；受惊会直奔自己的洞口。", hint: "小径边的草地，慢慢靠近" },
  { id: "squirrel", name: "红松鼠", icon: "🐿️", group: "动物", intro: "抱着松果坐在树下啃，秋季还会把食物埋进土里藏起来。", hint: "出生点附近的大树下，秋季最忙" },
  { id: "bird", name: "林间鸟群", icon: "🐦", group: "动物", intro: "枝头跳动鸣叫，清晨和黄昏会成群飞起绕湖一周再落回枝头。", hint: "清晨听鸟鸣，雨天它们躲在枝叶下" },
  { id: "heron", name: "苍鹭", icon: "🪶", group: "动物", intro: "站在浅滩一动不动地等鱼，展开大翅膀时贴着湖面滑翔。冬季它会离开湖边。", hint: "芦苇湾西侧浅滩，春夏清晨" },
  { id: "duck", name: "绿头鸭", icon: "🦆", group: "动物", intro: "在湖面游弋，身后拖出细细的尾迹，时不时把头扎进水里找食。", hint: "湖面开阔处，冬季也会留下" },
  { id: "turtle", name: "锦龟晒背", icon: "🐢", group: "动物", intro: "爬上岸边石头晒太阳暖身子，受惊便滑进水里不见踪影。冬天它在水底冬眠。", hint: "晴天正午，芦苇湾岸边石头" },
  { id: "fox", name: "赤狐", icon: "🦊", group: "动物", intro: "林边潜行的稀客，耳朵转来转去听动静；一发现人就窜进灌木。", hint: "黄昏或夜里，西边林缘，目击靠运气" },
  { id: "owl", name: "仓鸮", icon: "🦉", group: "动物", intro: "夜里停在枝头，脑袋左右转动听猎物；白天在枝叶间打盹。", hint: "夜晚抬头看湖边大树，听它的叫声" },
  { id: "frog", name: "青蛙合唱", icon: "🐸", group: "昆虫与水生", intro: "蹲在荷叶上鼓着喉囊鸣叫，雨天和夏夜会此起彼伏地合唱。", hint: "荷叶区，雨天或夜晚最热闹" },
  { id: "butterfly", name: "蝴蝶绕花", icon: "🦋", group: "昆虫与水生", intro: "在野花间慢慢扇翅，晴天正午最活跃；下雨和冬天不见踪影。", hint: "春夏晴天，花丛边" },
  { id: "bee", name: "蜜蜂采蜜", icon: "🐝", group: "昆虫与水生", intro: "在花丛间嗡嗡穿梭采蜜，夏季正午最忙碌。", hint: "夏季晴天，花开的地方" },
  { id: "dragonfly", name: "蜻蜓点水", icon: "🪰", group: "昆虫与水生", intro: "贴着水面悬停又猛地窜出，尾巴轻点水面泛起小涟漪。", hint: "夏季湖岸与溪流边" },
  { id: "fish_school", name: "鱼群巡游", icon: "🐟", group: "昆虫与水生", intro: "水下鱼影成群巡游，抛竿落点附近会聚过来；清晨黄昏还会跃出水面。", hint: "看水下鱼影，鱼影越密咬口越快" },
  { id: "fireflies", name: "萤火虫", icon: "✨", group: "昆虫与水生", intro: "夏夜草丛间一明一灭的光点，是湖边夜晚的信号灯。", hint: "夏季夜晚，草地与湖岸" },
  { id: "spring_scene", name: "春水新芽", icon: "🌸", group: "四季景象", intro: "溪流涨水更急，嫩芽新绿，野花成片开放，鱼也开始活跃觅食。", hint: "切换到春季，或等季节轮换" },
  { id: "summer_scene", name: "夏荷蝉鸣", icon: "🪷", group: "四季景象", intro: "荷花开放、蜻蜓点水，正午鱼躲阴凉，黄昏咬口最猛。", hint: "切换到夏季" },
  { id: "autumn_scene", name: "秋叶满溪", icon: "🍂", group: "四季景象", intro: "树叶转金红，落叶漂满溪流，松鼠忙着埋藏过冬的食物。", hint: "切换到秋季，去溪流边看" },
  { id: "winter_scene", name: "冬湖薄冰", icon: "❄️", group: "四季景象", intro: "湖面结起局部薄冰，栈道边留着冰钓口；雪落林间，动物大多安静下来。", hint: "切换到冬季，去深水栈道冰钓" },
  { id: "fog_scene", name: "湖面晨雾", icon: "🌫️", group: "四季景象", intro: "雾把远山和对岸藏起来，只剩近处的水声和鸟叫。", hint: "切换到雾天" },
  { id: "rainbow", name: "雨后彩虹", icon: "🌈", group: "四季景象", intro: "雨停后阳光穿过水汽，湖面上空偶尔架起一道彩虹。", hint: "小雨转晴时留意天空" },
];

export interface TaskDef {
  id: string;
  scope: "daily" | "weekly";
  name: string;
  target: number;
  reward: number;
  // evaluated against a catch event
  match: (c: CatchEvent) => boolean;
}

export interface CatchEvent {
  speciesId: string;
  weightKg: number;
  rarity: number;
  timeOfDay: TimeOfDay;
  weather: Weather;
  season: Season;
  released: boolean;
}

export const TASK_POOL: TaskDef[] = [
  { id: "d_catch3", scope: "daily", name: "今日钓 3 条鱼", target: 3, reward: 40, match: () => true },
  { id: "d_catch5", scope: "daily", name: "今日钓 5 条鱼", target: 5, reward: 70, match: () => true },
  { id: "d_big", scope: "daily", name: "钓一条 1kg 以上的鱼", target: 1, reward: 60, match: (c) => c.weightKg >= 1 },
  { id: "d_big2", scope: "daily", name: "钓一条 2kg 以上的鱼", target: 1, reward: 110, match: (c) => c.weightKg >= 2 },
  { id: "d_dusk_luyu", scope: "daily", name: "黄昏时钓一条鲈鱼", target: 1, reward: 120, match: (c) => c.timeOfDay === "dusk" && c.speciesId === "luyu" },
  { id: "d_release2", scope: "daily", name: "放生 2 条鱼", target: 2, reward: 50, match: (c) => c.released },
  { id: "d_night", scope: "daily", name: "夜晚钓一条鱼", target: 1, reward: 70, match: (c) => c.timeOfDay === "night" },
  { id: "d_rain", scope: "daily", name: "雨天钓 2 条鱼", target: 2, reward: 70, match: (c) => c.weather === "rain" },
  { id: "d_rare", scope: "daily", name: "钓一条稀有鱼", target: 1, reward: 100, match: (c) => c.rarity >= 3 },
  { id: "w_catch15", scope: "weekly", name: "本周钓 15 条鱼", target: 15, reward: 180, match: () => true },
  { id: "w_species5", scope: "weekly", name: "本周钓到 5 个不同鱼种", target: 5, reward: 220, match: () => true },
  { id: "w_big3", scope: "weekly", name: "钓一条 3kg 以上的鱼", target: 1, reward: 260, match: (c) => c.weightKg >= 3 },
  { id: "w_release8", scope: "weekly", name: "本周放生 8 条鱼", target: 8, reward: 200, match: (c) => c.released },
];

// Deterministic pick of tasks for a period key (date / week).
export function pickTasks(scope: "daily" | "weekly", periodKey: string, count: number): TaskDef[] {
  const pool = TASK_POOL.filter((t) => t.scope === scope);
  let seed = 0;
  for (const ch of periodKey + scope) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  const shuffled = [...pool].sort(() => rand() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function weekKey(d = new Date()): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

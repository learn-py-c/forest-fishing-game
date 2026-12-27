// V2.3.0 fishing depth: environment interference, fight choreography
// and rod/line/bait synergy. Pure logic + data only (no Three.js), so
// the probe can sample cast offsets / gear matching / fight profiles
// numerically. App.tsx owns the state machine, world3d.ts the visuals.
//
// No timing text anywhere: wind is read from grass sway, falling
// leaves, water streaks and bobber drift (plus a small compass chip);
// fight moves are read from rod bend, line tremble, splashes and the
// fish's silhouette — exactly like the bite itself.

import type { BaitId, FishSpecies, Season, TimeOfDay, Weather } from "./data";

// ---------- Difficulty ----------
export type Difficulty = "casual" | "standard" | "hardcore";

export interface DifficultyParams {
  id: Difficulty;
  label: string;
  desc: string;
  /** multiplier on wind drift of the cast */
  wind: number;
  /** multiplier on cast scatter */
  scatter: number;
  /** multiplier on bobber drift while waiting (wind + current) */
  drift: number;
  /** multiplier on fight move intensity / tension gain */
  fight: number;
  /** multiplier on the bite hook window */
  biteWindow: number;
  /** multiplier on over-tension grace before the line snaps */
  snapGrace: number;
  /** multiplier on slack grace before the fish shakes free */
  slackGrace: number;
  /** how strictly gear mismatch is punished (exponent) */
  gearStrict: number;
  /** multiplier on structure snag risk */
  snag: number;
}

export const DIFFICULTIES: DifficultyParams[] = [
  {
    id: "casual", label: "休闲",
    desc: "风和水流只是轻轻推一把，鱼挣扎温和，搭配宽容，适合慢慢玩",
    wind: 0.35, scatter: 0.5, drift: 0.4, fight: 0.72,
    biteWindow: 1.3, snapGrace: 1.6, slackGrace: 1.7, gearStrict: 0.5, snag: 0.55,
  },
  {
    id: "standard", label: "标准",
    desc: "真实的风偏、流速带漂与挣扎阶段，竿线饵搭配开始讲究（默认）",
    wind: 1, scatter: 1, drift: 1, fight: 1,
    biteWindow: 1, snapGrace: 1, slackGrace: 1, gearStrict: 1, snag: 1,
  },
  {
    id: "hardcore", label: "硬核",
    desc: "全干扰：风偏散布拉满、大鱼多阶段爆冲钻底、搭配不当就断线脱钩",
    wind: 1.45, scatter: 1.5, drift: 1.4, fight: 1.3,
    biteWindow: 0.8, snapGrace: 0.7, slackGrace: 0.65, gearStrict: 1.5, snag: 1.35,
  },
];

export function difficultyParams(id: Difficulty | undefined): DifficultyParams {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1]!;
}

// ---------- Rod types (length / power / action) ----------
export interface RodType {
  id: string;
  name: string;
  lengthM: number;
  action: string; // 调性
  /** control force against a running fish */
  power: number;
  /** cast distance multiplier */
  castMul: number;
  /** landing precision (higher = tighter scatter) */
  accuracy: number;
  /** how much the blank cushions tension spikes (soft rod protects line) */
  cushion: number;
  cost: number;
  desc: string;
}

export const ROD_TYPES: RodType[] = [
  {
    id: "stream", name: "溪流短竿", lengthM: 2.7, action: "软调",
    power: 0.8, castMul: 0.82, accuracy: 1.3, cushion: 1.35, cost: 120,
    desc: "短而软，近岸落点精准、护线一流；抛不远，控大鱼吃力",
  },
  {
    id: "allround", name: "通用中竿", lengthM: 3.6, action: "中调",
    power: 1, castMul: 1, accuracy: 1, cushion: 1, cost: 0,
    desc: "长短硬度均衡，湖边溪边都能打，默认装备",
  },
  {
    id: "surf", name: "远投硬竿", lengthM: 4.5, action: "硬调",
    power: 1.32, castMul: 1.24, accuracy: 0.78, cushion: 0.78, cost: 300,
    desc: "抛得远、控鱼狠，深水大鱼专用；落点散、细线容易被它拉断",
  },
];

export function rodType(id: string | undefined): RodType {
  return ROD_TYPES.find((r) => r.id === id) ?? ROD_TYPES[1]!;
}

// ---------- Lines (号数 / strength / stealth) ----------
export interface LineType {
  id: string;
  name: string;
  gauge: string;
  /** breaking strength: tension gain divisor + snap threshold */
  strength: number;
  /** invisibility in water: wary fish bite more readily */
  stealth: number;
  /** tension level where over-tension starts counting toward a snap */
  snapAt: number;
  cost: number;
  desc: string;
}

export const LINE_TYPES: LineType[] = [
  {
    id: "fine", name: "细线", gauge: "0.8 号",
    strength: 0.76, stealth: 1.32, snapAt: 84, cost: 0,
    desc: "隐蔽性最好，胆小稀有鱼更敢咬；拉力弱，大鱼爆冲易断",
  },
  {
    id: "std", name: "标准线", gauge: "1.5 号",
    strength: 1, stealth: 1, snapAt: 93, cost: 0,
    desc: "拉力与隐蔽均衡，默认装备",
  },
  {
    id: "heavy", name: "大力线", gauge: "2.5 号",
    strength: 1.3, stealth: 0.7, snapAt: 97, cost: 180,
    desc: "硬拉大鱼钻草绕桩都不怕；线粗显眼，小鱼稀有鱼咬口变差",
  },
];

export function lineType(id: string | undefined): LineType {
  return LINE_TYPES.find((l) => l.id === id) ?? LINE_TYPES[1]!;
}

// ---------- Bait physics (weight / size / scent) ----------
export interface BaitPhysics {
  /** grams: heavier bait resists wind and lands where aimed */
  weightG: number;
  size: "S" | "M" | "L";
  /** 0..1 scent trail strength (bottom feeders follow it) */
  scent: number;
  label: string;
}

export const BAIT_PHYSICS: Record<BaitId, BaitPhysics> = {
  bread: { weightG: 2, size: "S", scent: 0.5, label: "轻 · 小 · 雾化招小鱼，最怕风" },
  worm: { weightG: 6, size: "M", scent: 0.85, label: "中重 · 腥味浓，底栖鱼顺味而来" },
  corn: { weightG: 9, size: "M", scent: 0.7, label: "偏重 · 甜香，抗风不错" },
  lure: { weightG: 15, size: "L", scent: 0.2, label: "最重 · 大拟饵，抗风精准，靠反光招掠食鱼" },
};

// ---------- Wind ----------
export interface WindState {
  /** compass degrees the wind blows TOWARD (0 = north/-z, 90 = east/+x) */
  deg: number;
  /** m/s, gusting */
  speed: number;
  /** unit vector in world space */
  x: number;
  z: number;
}

export function windVector(deg: number): { x: number; z: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), z: -Math.cos(rad) };
}

/** Base wind speed by weather/time/season before gusts. */
export function baseWindSpeed(weather: Weather, time: TimeOfDay, season: Season): number {
  let speed = { sunny: 1.7, cloudy: 2.7, rain: 4.3, fog: 0.7 }[weather];
  speed += { morning: 0.2, noon: 0.9, dusk: 0.3, night: -0.6 }[time];
  speed += { spring: 0.5, summer: 0.1, autumn: 0.4, winter: 0.7 }[season];
  return Math.max(0.25, speed);
}

/**
 * Advance the wind: direction veers slowly (random walk pulled toward
 * a prevailing south-westerly), speed gusts around the base. Pure
 * given the injected random source so probes can replay it.
 */
export function stepWind(
  prev: { deg: number; gustPhase: number },
  dt: number,
  weather: Weather,
  time: TimeOfDay,
  season: Season,
  rand: () => number = Math.random,
): { wind: WindState; gustPhase: number } {
  const prevailing = 55; // blows toward the north-east off the lake
  let deg = prev.deg + (rand() - 0.5) * 14 * dt;
  let pull = prevailing - deg;
  while (pull > 180) pull -= 360;
  while (pull < -180) pull += 360;
  deg += pull * 0.012 * dt * 10;
  deg = ((deg % 360) + 360) % 360;
  const gustPhase = prev.gustPhase + dt * (0.35 + rand() * 0.12);
  const gust = 0.72 + 0.28 * Math.sin(gustPhase * 2.1) + 0.18 * Math.sin(gustPhase * 5.7 + 1.3);
  const speed = Math.max(0.1, baseWindSpeed(weather, time, season) * gust);
  const v = windVector(deg);
  return { wind: { deg, speed, x: v.x, z: v.z }, gustPhase };
}

// ---------- Cast interference ----------
export interface CastOffset {
  dx: number;
  dz: number;
  /** the wind-drift component alone (what the player can compensate) */
  windDx: number;
  windDz: number;
  /** random scatter magnitude in metres */
  scatterM: number;
  totalM: number;
}

function gaussian(rand: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Where the bait actually lands relative to the aim point: wind pushes
 * it downwind during flight (light bait suffers most), charge power
 * and rain widen the scatter, an accurate rod tightens it.
 */
export function castOffset(opts: {
  power: number; // 0..1 charge
  wind: WindState;
  bait: BaitId;
  rod: RodType;
  weather: Weather;
  difficulty: DifficultyParams;
  rand?: () => number;
}): CastOffset {
  const rand = opts.rand ?? Math.random;
  const phys = BAIT_PHYSICS[opts.bait];
  const windResist = 10 / (phys.weightG + 4); // bread 1.67, lure 0.53
  const drift = opts.wind.speed * 0.34 * windResist
    * (0.65 + opts.power * 0.7) * opts.difficulty.wind;
  const windDx = opts.wind.x * drift;
  const windDz = opts.wind.z * drift;
  const sigma = ((0.22 + opts.power * 0.6) / opts.rod.accuracy)
    * (opts.weather === "rain" ? 1.7 : opts.weather === "fog" ? 1.15 : 1)
    * opts.difficulty.scatter
    * Math.sqrt(12 / (phys.weightG + 6));
  const sx = gaussian(rand) * sigma;
  const sz = gaussian(rand) * sigma;
  return {
    dx: windDx + sx,
    dz: windDz + sz,
    windDx,
    windDz,
    scatterM: Math.hypot(sx, sz),
    totalM: Math.hypot(windDx + sx, windDz + sz),
  };
}

// ---------- Gear synergy ----------
const SCENT_FEEDERS = new Set(["jiyu", "liyu", "nianyu", "caoyu", "jinyu"]);
const PREDATORS = new Set(["luyu", "guiyu", "heiyu", "hongzun"]);

/**
 * How well the current rod/line/bait combo suits a species, as a bite
 * multiplier: fine line fools wary fish, bait size must fit the mouth,
 * scent draws bottom feeders, a big lure flashes for predators.
 * Difficulty strictness exponentiates the deviation from 1.
 */
export function gearBiteMul(
  fish: FishSpecies,
  line: LineType,
  bait: BaitId,
  difficulty: DifficultyParams,
): number {
  const phys = BAIT_PHYSICS[bait];
  let mul = Math.pow(line.stealth, 0.35 + fish.rarity * 0.24);
  const midKg = (fish.weightKg[0] + fish.weightKg[1]) / 2;
  const sizeScore = { S: 0, M: 1, L: 2 }[phys.size];
  const wantSize = midKg < 0.35 ? 0 : midKg < 1.6 ? 1 : 2;
  mul *= 1 - Math.abs(sizeScore - wantSize) * 0.16;
  if (SCENT_FEEDERS.has(fish.id)) mul *= 1 + (phys.scent - 0.45) * 0.42;
  if (PREDATORS.has(fish.id) && bait === "lure") mul *= 1.12;
  if (PREDATORS.has(fish.id) && phys.size === "S") mul *= 0.8;
  mul = Math.min(1.65, Math.max(0.5, mul));
  return Math.pow(mul, difficulty.gearStrict);
}

/**
 * Fight control: rod power + line strength against the fish. >1 means
 * the gear dominates (progress fast, tension tame); <1 the fish does.
 */
export function gearControl(rod: RodType, line: LineType, fishPower: number): number {
  return (rod.power * 0.62 + line.strength * 0.38) / Math.max(0.4, fishPower);
}

/** Human-readable combo verdict for the gear panel. */
export function comboAdvice(rod: RodType, line: LineType, bait: BaitId): string {
  const phys = BAIT_PHYSICS[bait];
  const notes: string[] = [];
  if (rod.id === "surf" && line.id === "fine") notes.push("硬竿配细线：抛得远但一发力就容易拉断，溜大鱼全程松线");
  else if (rod.id === "stream" && line.id === "fine") notes.push("软竿细线：护线隐蔽，专攻胆小稀有鱼，代价是抛不远、控鱼慢");
  else if (rod.id === "surf" && line.id === "heavy") notes.push("重型组合：深水大鱼、钻草绕桩都不怕，小鱼咬口会明显变差");
  else if (rod.id === "stream" && line.id === "heavy") notes.push("软竿配大力线有点浪费：线拉不断，但竿子控不住大鱼");
  else notes.push("搭配均衡，湖边各钓点都能打");
  if (phys.weightG <= 3) notes.push("饵很轻，起风时落点会被吹偏，逆风站位或换重饵");
  else if (phys.weightG >= 12) notes.push("饵重抗风，落点指哪打哪，适合风天精准贴结构边");
  if (phys.scent >= 0.8) notes.push("腥味饵顺水扩散，溪流里抛上游、让味道漂向鱼");
  return notes.join("；") + "。";
}

/** Per-species gear recommendation shown in the dex. */
export function speciesGearAdvice(fish: FishSpecies): string {
  const bestBait = (Object.entries(fish.baitWeights) as [BaitId, number][])
    .sort((a, b) => b[1] - a[1])[0]?.[0] ?? "worm";
  const baitName = { worm: "蚯蚓", bread: "面包屑", corn: "甜玉米", lure: "拟饵" }[bestBait];
  const lineName = fish.rarity >= 4 ? "细线（隐蔽）" : fish.power >= 1.4 ? "大力线（防爆冲）" : "标准线";
  const rodName = fish.depthPref >= 0.75 ? "远投硬竿" : fish.power >= 1.4 ? "硬调竿控鱼" : fish.depthPref <= 0.35 ? "溪流短竿近岸精准" : "通用中竿";
  return `${baitName} · ${lineName} · ${rodName}`;
}

// ---------- Fight choreography ----------
export type MoveId =
  | "calm" | "burst" | "dive" | "cross" | "leap" | "roll" | "structure" | "final";

export interface FightMove {
  id: MoveId;
  name: string;
  /** what the player should do: release / hold steady / steer with the run */
  response: "release" | "hold" | "steer";
  /** tension gain multiplier while holding through the move */
  tensionMul: number;
  /** progress gain multiplier while responding correctly */
  progressMul: number;
  /** lateral run strength (cross/structure) */
  veer: number;
  splashMul: number;
  dur: [number, number];
}

export const FIGHT_MOVES: Record<MoveId, FightMove> = {
  calm: { id: "calm", name: "喘息", response: "hold", tensionMul: 0.75, progressMul: 1.3, veer: 0.3, splashMul: 0.5, dur: [1.2, 2.0] },
  burst: { id: "burst", name: "爆冲", response: "release", tensionMul: 2.35, progressMul: 0.2, veer: 0.4, splashMul: 1.5, dur: [0.8, 1.25] },
  dive: { id: "dive", name: "钻底", response: "release", tensionMul: 2.0, progressMul: 0.35, veer: 0.2, splashMul: 0.45, dur: [1.0, 1.6] },
  cross: { id: "cross", name: "横冲", response: "steer", tensionMul: 1.55, progressMul: 0.75, veer: 1.6, splashMul: 1.0, dur: [0.9, 1.4] },
  leap: { id: "leap", name: "跃水洗鳃", response: "hold", tensionMul: 1.3, progressMul: 1.15, veer: 0.5, splashMul: 1.9, dur: [0.7, 1.1] },
  roll: { id: "roll", name: "翻滚", response: "hold", tensionMul: 1.5, progressMul: 0.9, veer: 0.6, splashMul: 1.3, dur: [0.9, 1.4] },
  structure: { id: "structure", name: "绕桩钻草", response: "steer", tensionMul: 1.95, progressMul: 0.4, veer: 1.3, splashMul: 0.8, dur: [1.0, 1.5] },
  final: { id: "final", name: "近岸最后一冲", response: "release", tensionMul: 2.65, progressMul: 0.08, veer: 0.5, splashMul: 1.8, dur: [0.9, 1.3] },
};

/**
 * Per-species struggle repertoire (weighted). Every species fights
 * differently, extending the V2.2.4 per-species animation profiles
 * into actual mechanics: mandarin/catfish dive and hug structure,
 * trout/bass leap, snakehead rolls, carp bursts then dives.
 */
export const FIGHT_PROFILES: Record<string, { move: MoveId; weight: number }[]> = {
  baitiao: [
    { move: "cross", weight: 5 }, { move: "leap", weight: 3 }, { move: "calm", weight: 3 },
  ],
  jiyu: [
    { move: "cross", weight: 4 }, { move: "roll", weight: 3 }, { move: "calm", weight: 3 }, { move: "burst", weight: 1 },
  ],
  liyu: [
    { move: "burst", weight: 5 }, { move: "dive", weight: 4 }, { move: "cross", weight: 2 }, { move: "calm", weight: 2 },
  ],
  caoyu: [
    { move: "cross", weight: 5 }, { move: "burst", weight: 3 }, { move: "roll", weight: 2 }, { move: "calm", weight: 2 },
  ],
  bianyu: [
    { move: "cross", weight: 4 }, { move: "roll", weight: 4 }, { move: "leap", weight: 2 }, { move: "calm", weight: 2 },
  ],
  luyu: [
    { move: "leap", weight: 5 }, { move: "burst", weight: 3 }, { move: "structure", weight: 3 }, { move: "cross", weight: 2 },
  ],
  guiyu: [
    { move: "dive", weight: 5 }, { move: "structure", weight: 4 }, { move: "burst", weight: 2 }, { move: "calm", weight: 1 },
  ],
  heiyu: [
    { move: "roll", weight: 5 }, { move: "burst", weight: 4 }, { move: "structure", weight: 3 }, { move: "leap", weight: 2 },
  ],
  nianyu: [
    { move: "dive", weight: 5 }, { move: "structure", weight: 3 }, { move: "burst", weight: 3 }, { move: "roll", weight: 2 },
  ],
  hongzun: [
    { move: "leap", weight: 6 }, { move: "cross", weight: 4 }, { move: "burst", weight: 3 },
  ],
  jinyu: [
    { move: "cross", weight: 4 }, { move: "calm", weight: 4 }, { move: "roll", weight: 2 }, { move: "burst", weight: 1 },
  ],
  jinse: [
    { move: "burst", weight: 4 }, { move: "dive", weight: 3 }, { move: "leap", weight: 3 },
    { move: "structure", weight: 3 }, { move: "cross", weight: 3 }, { move: "roll", weight: 2 },
  ],
};

export function pickFightMove(
  speciesId: string,
  nearStructure: boolean,
  rand: () => number = Math.random,
): MoveId {
  const profile = FIGHT_PROFILES[speciesId] ?? FIGHT_PROFILES.jiyu!;
  let total = 0;
  const weighted = profile.map((entry) => {
    // A fish hooked beside logs/weed/reef tries to reach it.
    const w = entry.weight * (entry.move === "structure" && nearStructure ? 2.2 : 1);
    total += w;
    return { move: entry.move, w };
  });
  let roll = rand() * total;
  for (const entry of weighted) {
    roll -= entry.w;
    if (roll <= 0) return entry.move;
  }
  return "calm";
}

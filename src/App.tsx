import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "./safe-area";
import * as THREE from "three";
import { api } from "./api";
import {
  BRIDGES, CLEARINGS, DOCK, LAKE, OUTFLOW_POINTS, PATHS, POND,
  POND_OUTLET_POINTS, SPOTS3D, STREAM_POINTS, WETLAND, World3D,
  type Phase, type QualityMode, type SpotId,
} from "./game/world3d";
import { WATER_STRUCTURES, type HabitatInfo } from "./game/habitat";
import { DEFAULT_FISH_ANIM, FISH_ANIM, FISH_MODEL_MAP, MODEL_CREDITS, MODEL_URLS, applyFishShader, loadModels, placeModel } from "./game/models";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { gameAudio } from "./game/audio";
import {
  BAIT_PHYSICS, DIFFICULTIES, FIGHT_MOVES, FIGHT_PROFILES, LINE_TYPES, ROD_TYPES,
  castOffset, comboAdvice, difficultyParams, gearBiteMul, gearControl,
  lineType, pickFightMove, rodType, speciesGearAdvice, stepWind,
  type Difficulty, type MoveId, type WindState,
} from "./game/fishing";
import {
  ACHIEVEMENTS, BAITS, ECO_ENTRIES, FISH, RARITY_BASE_WEIGHT, RECIPES, ROD_SKINS, baitWeightFor,
  dayKey, pickTasks, weekKey,
  type BaitId, type CatchEvent, type FishSpecies, type Season, type TimeOfDay, type Weather,
} from "./game/data";

// ---------- Save document ----------
interface TaskState {
  day: string;
  week: string;
  progress: Record<string, number>;
  claimed: string[];
  weekSpecies: string[];
}

/** One saved rod/line/bait scheme (V2.5.0 main-page gear dock). */
interface GearPreset {
  id: string;
  name: string;
  rodTypeId: string;
  lineId: string;
  baitId: BaitId;
  custom?: boolean;
}

const DEFAULT_GEAR_PRESETS: GearPreset[] = [
  { id: "preset-taidiao", name: "台钓鲫鲤", rodTypeId: "allround", lineId: "fine", baitId: "worm" },
  { id: "preset-xiliu", name: "溪流小鱼", rodTypeId: "stream", lineId: "fine", baitId: "bread" },
  { id: "preset-luya", name: "路亚掠食", rodTypeId: "ml", lineId: "cb12", baitId: "lure" },
  { id: "preset-shenshui", name: "深水大物", rodTypeId: "surf", lineId: "heavy", baitId: "corn" },
  { id: "preset-yediao", name: "夜钓底栖", rodTypeId: "allround", lineId: "std", baitId: "worm" },
];

interface SaveData {
  points: number;
  totalCaught: number;
  totalReleased: number;
  perfectHooks: number;
  collection: Record<string, { count: number; maxWeight: number }>;
  achievements: string[];
  unlockedBaits: BaitId[];
  unlockedRods: string[];
  rodSkinId: string;
  baitId: BaitId;
  muted: boolean;
  ambienceVolume: number;
  ambienceVersion?: number;
  tutorialSeen: boolean;
  timeOfDay: TimeOfDay;
  weather: Weather;
  season: Season;
  autoSeason: boolean;
  autoTime: boolean;
  timeSpeed: number;
  eco: Record<string, number>;
  quality: QualityMode;
  // V2.3.0 fishing depth (all optional in old saves, migrated below)
  difficulty: Difficulty;
  rodTypeId: string;
  lineId: string;
  unlockedRodTypes: string[];
  unlockedLines: string[];
  restedCasts: number;
  // V2.4.0 campfire recipe book + photo mode (optional in old saves)
  cooked: Record<string, number>;
  photos: number;
  // V2.5.0 gear schemes on the main page (optional in old saves)
  gearPresets: GearPreset[];
  activePresetId: string | null;
  pos?: { x: number; z: number; yaw: number } | null;
  tasks: TaskState;
}

function defaultSave(): SaveData {
  return {
    points: 0, totalCaught: 0, totalReleased: 0, perfectHooks: 0,
    collection: {}, achievements: [],
    unlockedBaits: ["worm", "bread"], unlockedRods: ["wood"],
    rodSkinId: "wood", baitId: "worm", muted: false, ambienceVolume: 0.28, ambienceVersion: 2, tutorialSeen: false,
    timeOfDay: "morning", weather: "sunny", season: "summer",
    autoSeason: true, autoTime: true, timeSpeed: 1, eco: {}, quality: "auto", pos: null,
    difficulty: "standard", rodTypeId: "allround", lineId: "std",
    unlockedRodTypes: ["allround"], unlockedLines: ["fine", "std"], restedCasts: 0,
    cooked: {}, photos: 0,
    gearPresets: DEFAULT_GEAR_PRESETS, activePresetId: "preset-taidiao",
    tasks: { day: dayKey(), week: weekKey(), progress: {}, claimed: [], weekSpecies: [] },
  };
}

function parseSave(raw: string | null): SaveData {
  const base = defaultSave();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const merged: SaveData = {
      ...base, ...parsed,
      collection: parsed.collection ?? {},
      achievements: parsed.achievements ?? [],
      unlockedBaits: parsed.unlockedBaits?.length ? parsed.unlockedBaits : base.unlockedBaits,
      unlockedRods: parsed.unlockedRods?.length ? parsed.unlockedRods : base.unlockedRods,
      season: parsed.season ?? "summer",
      autoSeason: parsed.autoSeason ?? true,
      autoTime: parsed.autoTime ?? true,
      timeSpeed: parsed.timeSpeed ?? 1,
      eco: parsed.eco ?? {},
      quality: parsed.quality ?? "auto",
      // V2.2.4: default ambience dropped 45% -> 28%; migrate an
      // existing slider value proportionally (x0.62) once so the
      // game does not suddenly get louder or silent.
      ambienceVolume: typeof parsed.ambienceVolume === "number"
        ? Math.min(1, Math.max(0, parsed.ambienceVolume
          * (parsed.ambienceVersion === 2 ? 1 : 0.62)))
        : 0.28,
      ambienceVersion: 2,
      pos: parsed.pos ?? null,
      // V2.3.0 migration: old saves keep their skins/baits and gain
      // the default rod type + standard/fine lines, standard difficulty.
      difficulty: parsed.difficulty ?? "standard",
      rodTypeId: parsed.rodTypeId ?? "allround",
      lineId: parsed.lineId ?? "std",
      unlockedRodTypes: parsed.unlockedRodTypes?.length ? parsed.unlockedRodTypes : ["allround"],
      unlockedLines: parsed.unlockedLines?.length ? parsed.unlockedLines : ["fine", "std"],
      restedCasts: parsed.restedCasts ?? 0,
      cooked: parsed.cooked ?? {},
      photos: parsed.photos ?? 0,
      gearPresets: parsed.gearPresets?.length ? parsed.gearPresets : DEFAULT_GEAR_PRESETS,
      activePresetId: parsed.activePresetId ?? null,
      tasks: { ...base.tasks, ...(parsed.tasks ?? {}) },
    };
    if (merged.tasks.day !== dayKey()) {
      merged.tasks = { ...merged.tasks, day: dayKey(), progress: keepWeekly(merged.tasks.progress), claimed: merged.tasks.claimed.filter((id) => id.startsWith("w_")) };
    }
    if (merged.tasks.week !== weekKey()) {
      merged.tasks = { ...merged.tasks, week: weekKey(), progress: keepDaily(merged.tasks.progress), claimed: merged.tasks.claimed.filter((id) => id.startsWith("d_")), weekSpecies: [] };
    }
    return merged;
  } catch {
    return base;
  }
}
function keepWeekly(p: Record<string, number>) {
  return Object.fromEntries(Object.entries(p).filter(([k]) => k.startsWith("w_")));
}
function keepDaily(p: Record<string, number>) {
  return Object.fromEntries(Object.entries(p).filter(([k]) => k.startsWith("d_")));
}

// ---------- Fish artwork (SVG, colored per species) ----------
export function FishArt({ fish, locked = false, className }: { fish: FishSpecies; locked?: boolean; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const body = locked ? "#5a665e" : fish.body;
  const belly = locked ? "#78847b" : fish.belly;
  const fin = locked ? "#46524a" : fish.fin;
  const bodyPath =
    fish.shape === "flat"
      ? "M28 55 Q70 8 128 18 Q168 26 176 55 Q168 84 128 92 Q70 102 28 55 Z"
      : fish.shape === "long" || fish.shape === "catfish"
        ? "M16 55 Q70 30 140 38 Q172 43 182 55 Q172 67 140 72 Q70 80 16 55 Z"
        : "M24 55 Q66 20 126 26 Q166 32 178 55 Q166 78 126 84 Q66 90 24 55 Z";
  return (
    <svg viewBox="0 0 200 110" className={className} role="img" aria-label={locked ? "未解锁的鱼" : fish.name}>
      <defs>
        <clipPath id={`clip-${uid}`}><path d={bodyPath} /></clipPath>
        <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={body} />
          <stop offset="62%" stopColor={body} />
          <stop offset="100%" stopColor={belly} />
        </linearGradient>
      </defs>
      <path d="M30 55 L4 32 Q12 55 4 78 Z" fill={fin} opacity="0.92" />
      <path d={fish.shape === "flat" ? "M70 22 Q105 2 140 20 Q105 14 70 22 Z" : "M78 34 Q108 14 138 34 Q108 27 78 34 Z"} fill={fin} opacity="0.85" />
      <path d={bodyPath} fill={`url(#grad-${uid})`} />
      <g clipPath={`url(#clip-${uid})`}>
        {!locked && fish.pattern === "stripes" && [52, 78, 104, 130].map((x) => (
          <path key={x} d={`M${x} 8 Q${x + 9} 55 ${x} 102 L${x + 13} 102 Q${x + 20} 55 ${x + 13} 8 Z`} fill={fin} opacity="0.5" />
        ))}
        {!locked && fish.pattern === "spots" && [
          [60, 42], [88, 34], [116, 44], [76, 58], [104, 60], [134, 52], [48, 58], [92, 48],
        ].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 4.4 : 3.1} fill={fin} opacity="0.55" />)}
        {!locked && fish.pattern === "mottled" && [
          [58, 40, 17], [96, 58, 21], [132, 40, 15], [76, 74, 13], [148, 64, 12],
        ].map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx={r} ry={(r ?? 10) * 0.62} fill={fin} opacity="0.42" />)}
        {!locked && fish.pattern === "koi" && [
          [64, 42, 19], [118, 66, 22], [150, 38, 13],
        ].map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx={r} ry={(r ?? 10) * 0.66} fill="#d96a4a" opacity="0.88" />)}
        {!locked && fish.pattern === "scales" && [0, 1, 2, 3, 4, 5].map((row) =>
          [0, 1, 2, 3, 4, 5, 6, 7].map((col) => (
            <path
              key={`${row}-${col}`}
              d={`M${34 + col * 18 + (row % 2) * 9} ${26 + row * 11} q9 9 18 0`}
              fill="none" stroke={fin} strokeWidth="1.5" opacity="0.4"
            />
          )),
        )}
        <ellipse cx="105" cy="88" rx="86" ry="26" fill={belly} opacity="0.55" />
      </g>
      <path d="M118 66 Q104 84 92 84 Q104 68 118 66 Z" fill={fin} opacity="0.9" />
      <path d="M142 34 Q132 55 142 76" fill="none" stroke={fin} strokeWidth="2.4" opacity="0.65" />
      {!locked && fish.pattern === "whiskers" && (
        <g stroke={fin} strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M178 50 Q194 44 198 34" />
          <path d="M178 60 Q194 64 198 74" />
        </g>
      )}
      <circle cx="158" cy="48" r="4.6" fill="#fff" />
      <circle cx="159.5" cy="48" r="2.7" fill="#1c2420" />
      <path d="M176 58 Q170 61 164 59" fill="none" stroke={fin} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// ---------- Game types ----------
interface CaughtFish { species: FishSpecies; weightKg: number; lengthCm: number; perfect: boolean }
interface Toast { id: number; text: string; kind: "info" | "reward" | "warn" }

const TIME_OPTIONS: { id: TimeOfDay; label: string; icon: string }[] = [
  { id: "morning", label: "清晨", icon: "🌅" },
  { id: "noon", label: "正午", icon: "☀️" },
  { id: "dusk", label: "黄昏", icon: "🌇" },
  { id: "night", label: "夜晚", icon: "🌙" },
];
const WEATHER_OPTIONS: { id: Weather; label: string; icon: string }[] = [
  { id: "sunny", label: "晴", icon: "🌤️" },
  { id: "cloudy", label: "多云", icon: "☁️" },
  { id: "rain", label: "小雨", icon: "🌧️" },
  { id: "fog", label: "雾", icon: "🌁" },
];
const SEASON_OPTIONS: { id: Season; label: string; icon: string; desc: string }[] = [
  { id: "spring", label: "春", icon: "🌸", desc: "溪流涨水、野花开放，鲫鱼鲤鱼活跃" },
  { id: "summer", label: "夏", icon: "🪷", desc: "荷花蜻蜓多，正午鱼躲阴凉、黄昏咬口猛" },
  { id: "autumn", label: "秋", icon: "🍂", desc: "落叶满溪，鲈鱼鳜鱼贴秋膘最活跃" },
  { id: "winter", label: "冬", icon: "❄️", desc: "湖面薄冰，栈道边可冰钓，虹鳟相对活跃" },
];
const SEASON_ORDER: Season[] = ["spring", "summer", "autumn", "winter"];
const TIME_ORDER: TimeOfDay[] = ["morning", "noon", "dusk", "night"];
const QUALITY_OPTIONS: { id: QualityMode; label: string }[] = [
  { id: "auto", label: "自动" },
  { id: "high", label: "高" },
  { id: "medium", label: "中" },
  { id: "low", label: "低" },
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const SPOT_WEIGHTS: Record<SpotId, Record<string, number>> = {
  stream: { hongzun: 2.4, makou: 2.6, xige: 2.6, jiyu: 1.6, nianyu: 1.5, baitiao: 1.3, luyu: 0.7, heiyu: 0.6, qingyu: 0.4, jiaoyu: 0.3 },
  wetland: { heiyu: 2.2, jiyu: 1.9, niqiu: 2.0, caoyu: 1.6, liyu: 1.4, nianyu: 1.2, jiaoyu: 1.4, hongzun: 0.35 },
  reed: { heiyu: 2.3, caoyu: 1.9, jiyu: 1.6, luyu: 1.4, guiyu: 1.2, hongzun: 0.4, jinse: 0.5 },
  lotus: { caoyu: 2.3, jinyu: 2.0, jiyu: 1.6, heiyu: 1.5, liyu: 1.3, hongzun: 0.35 },
  reef: { luyu: 2.2, guiyu: 2.3, huangsang: 2.0, manyu: 1.8, heiyu: 1.2, hongzun: 1.1, baitiao: 0.7, caoyu: 0.6 },
  dock: { luyu: 1.7, bianyu: 1.8, hongzun: 1.8, jinse: 2.2, qingyu: 2.0, qiaozui: 1.8, liyu: 1.5, guiyu: 1.4, baitiao: 0.6, jiyu: 0.7 },
  ice: { hongzun: 2.2, jiyu: 1.9, luyu: 1.1, jinse: 1.2, baitiao: 0.5, heiyu: 0.4 },
  logbay: { luyu: 2.2, guiyu: 2.0, manyu: 1.9, huangsang: 1.7, nianyu: 1.9, heiyu: 1.4, liyu: 1.3, baitiao: 0.6 },
  plunge: { hongzun: 2.6, makou: 1.8, xige: 1.8, manyu: 1.6, nianyu: 1.8, jiyu: 1.2, baitiao: 1.1, caoyu: 0.5, heiyu: 0.5 },
  outflow: { baitiao: 1.9, qiaozui: 2.0, makou: 1.7, luyu: 1.7, jiyu: 1.5, hongzun: 1.4, guiyu: 1.2, jinse: 0.7 },
  pond: { nianyu: 2.0, heiyu: 1.9, jinyu: 1.8, jiaoyu: 1.9, niqiu: 1.8, caoyu: 1.6, jiyu: 1.5, hongzun: 0.3 },
};

function rollSpecies(
  bait: BaitId, dist: number, time: TimeOfDay, weather: Weather, spot: SpotId,
  season: Season = "summer", habitat?: HabitatInfo,
  gear?: { lineId: string; difficulty: Difficulty },
): FishSpecies {
  const weighted = FISH.map((f) => {
    let w = (RARITY_BASE_WEIGHT[f.rarity] ?? 10) * baitWeightFor(f, bait) * f.timeWeights[time]
      * f.seasonWeights[season];
    w *= Math.exp(-Math.pow(dist - f.depthPref, 2) / 0.09);
    if (weather === "rain") w *= f.id === "nianyu" || f.id === "hongzun" ? 1.9 : 1.18;
    if (weather === "cloudy") w *= 1.08;
    if (weather === "fog") w *= f.id === "nianyu" || f.id === "guiyu" ? 1.45 : 1.05;
    if (season === "winter" && (spot === "dock" || spot === "ice")) {
      w *= f.id === "hongzun" || f.id === "jiyu" ? 1.5 : 0.9;
    }
    w *= SPOT_WEIGHTS[spot][f.id] ?? 1;
    // Rod/line/bait synergy (V2.3.0): line stealth vs wariness,
    // bait size vs mouth, scent vs bottom feeders.
    if (gear) w *= gearBiteMul(f, lineType(gear.lineId), bait, difficultyParams(gear.difficulty));
    // Underwater structure the cast actually landed on (V2.1.1):
    // primary habitat full weight, secondary structures dampened.
    if (habitat) {
      habitat.kinds.forEach((kind, i) => {
        const hw = f.habitatWeights[kind] ?? 1;
        w *= i === 0 ? hw : Math.sqrt(hw);
      });
    }
    return { f, w };
  });
  const total = weighted.reduce((s, x) => s + x.w, 0);
  let roll = Math.random() * total;
  for (const { f, w } of weighted) {
    roll -= w;
    if (roll <= 0) return f;
  }
  return FISH[1] ?? FISH[0]!;
}

function rollSize(f: FishSpecies, dist: number): { weightKg: number; lengthCm: number } {
  const t = Math.pow(Math.random(), 1.55) * (0.72 + dist * 0.5);
  const weightKg = clamp(
    f.weightKg[0] + (f.weightKg[1] - f.weightKg[0]) * Math.min(1.12, t),
    f.weightKg[0], f.weightKg[1] * 1.12,
  );
  const ratio = (weightKg - f.weightKg[0]) / Math.max(0.01, f.weightKg[1] - f.weightKg[0]);
  const lengthCm = f.lengthCm[0] + (f.lengthCm[1] - f.lengthCm[0]) * clamp(ratio, 0, 1) * rand(0.94, 1.05);
  return { weightKg: Math.round(weightKg * 100) / 100, lengthCm: Math.round(lengthCm) };
}

const CARDINALS = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];

// ---------- Map drawing (minimap + big map share scene coordinates) ----------
const MAP_BOUND = 116;
function drawMapScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  opts: {
    labels: boolean;
    player: { x: number; z: number };
    headingDeg: number;
    spot: SpotId | null;
    season: Season;
    marker?: { x: number; z: number } | null;
    reject?: { x: number; z: number } | null;
  },
) {
  const mx = (x: number) => ((x + MAP_BOUND) / (MAP_BOUND * 2)) * W;
  const mz = (z: number) => ((z + MAP_BOUND) / (MAP_BOUND * 2)) * H;
  const sx = W / (MAP_BOUND * 2);
  const sz = H / (MAP_BOUND * 2);
  const u = Math.max(0.55, W / 232); // symbol scale
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = opts.labels ? "#24402e" : "rgba(24,44,30,0.88)";
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, opts.labels ? 18 : 14);
  ctx.fill();
  // Forest texture dots.
  ctx.fillStyle = "rgba(90,140,90,0.35)";
  for (let i = 0; i < (opts.labels ? 260 : 70); i++) {
    const a = (i * 137.5) % 360;
    const r = 18 + ((i * 53) % 92);
    const x = Math.cos((a * Math.PI) / 180) * r;
    const z = -4 + Math.sin((a * Math.PI) / 180) * r * 0.94;
    ctx.beginPath();
    ctx.arc(mx(x), mz(z), (opts.labels ? 3.2 : 1.6) * u, 0, Math.PI * 2);
    ctx.fill();
  }
  // Clearings.
  ctx.fillStyle = "rgba(168,198,128,0.5)";
  for (const c of CLEARINGS) {
    ctx.beginPath();
    ctx.ellipse(mx(c.x), mz(c.z), c.r * sx, c.r * sz, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Paths.
  ctx.strokeStyle = "rgba(201,168,122,0.8)";
  ctx.lineWidth = Math.max(1.2, 1.6 * u);
  ctx.lineCap = "round";
  for (const path of PATHS) {
    ctx.beginPath();
    path.forEach(([x, z], i) => {
      if (i === 0) ctx.moveTo(mx(x), mz(z));
      else ctx.lineTo(mx(x), mz(z));
    });
    ctx.stroke();
  }
  const water = "rgba(74,150,170,0.95)";
  const shallow = "rgba(120,185,195,0.9)";
  // Wetland marsh.
  ctx.fillStyle = shallow;
  ctx.beginPath();
  ctx.ellipse(mx(WETLAND.x), mz(WETLAND.z), WETLAND.rx * sx, WETLAND.rz * sz, 0, 0, Math.PI * 2);
  ctx.fill();
  // Main lake + forest pond.
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(mx(LAKE.x), mz(LAKE.z), LAKE.rx * sx, LAKE.rz * sz, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(mx(POND.x), mz(POND.z), POND.rx * sx, POND.rz * sz, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rivers: inflow stream, outflow, pond outlet.
  ctx.strokeStyle = "rgba(120,190,205,0.95)";
  for (const [points, width] of [
    [STREAM_POINTS, 2.6], [OUTFLOW_POINTS, 2.4], [POND_OUTLET_POINTS, 1.8],
  ] as const) {
    ctx.lineWidth = Math.max(1.6, width * u);
    ctx.beginPath();
    points.forEach(([x, z], i) => {
      if (i === 0) ctx.moveTo(mx(x), mz(z));
      else ctx.lineTo(mx(x), mz(z));
    });
    ctx.stroke();
  }
  // Plunge pool below the falls.
  ctx.fillStyle = "rgba(52,120,150,0.95)";
  ctx.beginPath();
  ctx.ellipse(mx(-41), mz(-6.5), 5.2 * sx, 4.4 * sz, 0, 0, Math.PI * 2);
  ctx.fill();
  // Winter ice + ice hole.
  if (opts.season === "winter") {
    ctx.fillStyle = "rgba(220,238,244,0.72)";
    ctx.beginPath();
    ctx.ellipse(mx(LAKE.x), mz(LAKE.z), LAKE.rx * sx * 0.94, LAKE.rz * sz * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(mx(POND.x), mz(POND.z), POND.rx * sx * 0.92, POND.rz * sz * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#17404e";
    ctx.beginPath();
    ctx.arc(mx(33.8), mz(-43.2), 3.4 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  // Underwater structure symbols.
  for (const zone of WATER_STRUCTURES) {
    const cx = mx(zone.x);
    const cy = mz(zone.z);
    const r = Math.max(2, zone.radius * sx);
    if (zone.kind.startsWith("weed")) {
      ctx.fillStyle = zone.kind === "weed_dense"
        ? "rgba(46,120,62,0.85)" : zone.kind === "weed_medium"
          ? "rgba(70,150,80,0.65)" : "rgba(110,180,105,0.5)";
      const dots = zone.kind === "weed_dense" ? 9 : zone.kind === "weed_medium" ? 6 : 3;
      for (let i = 0; i < dots; i++) {
        const a = (i / dots) * Math.PI * 2 + zone.x;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.45, Math.max(1.1, 1.7 * u), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (zone.kind === "log" || zone.kind === "fallen_crown") {
      ctx.strokeStyle = "#7a5a38";
      ctx.lineWidth = Math.max(1.6, 2.4 * u);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.7, cy + r * 0.25);
      ctx.lineTo(cx + r * 0.7, cy - r * 0.25);
      ctx.stroke();
    } else if (zone.kind === "reef" || zone.kind === "ledge") {
      ctx.fillStyle = "rgba(150,158,150,0.95)";
      for (const [ox, oy] of [[-0.4, 0.2], [0.1, -0.25], [0.45, 0.3]] as const) {
        ctx.beginPath();
        ctx.moveTo(cx + ox * r, cy + oy * r - 2.4 * u);
        ctx.lineTo(cx + ox * r + 2.6 * u, cy + oy * r + 2 * u);
        ctx.lineTo(cx + ox * r - 2.6 * u, cy + oy * r + 2 * u);
        ctx.closePath();
        ctx.fill();
      }
    } else if (zone.kind === "lily") {
      ctx.fillStyle = "rgba(90,170,95,0.9)";
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.6, 2.6 * u), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f2a7c3";
      ctx.beginPath();
      ctx.arc(cx + 2 * u, cy - 2 * u, Math.max(0.9, 1.3 * u), 0, Math.PI * 2);
      ctx.fill();
    } else if (zone.kind === "reed_root") {
      ctx.strokeStyle = "rgba(140,175,95,0.95)";
      ctx.lineWidth = Math.max(1, 1.3 * u);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 2.4 * u, cy + 2.6 * u);
        ctx.lineTo(cx + i * 3 * u, cy - 3.2 * u);
        ctx.stroke();
      }
    } else if (zone.kind === "deep_pool") {
      ctx.fillStyle = "rgba(28,84,112,0.75)";
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.72, r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (zone.kind === "sand") {
      ctx.fillStyle = "rgba(216,196,147,0.75)";
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.8, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (zone.kind === "mud") {
      ctx.fillStyle = "rgba(62,61,48,0.7)";
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.8, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (zone.kind === "gravel" || zone.kind === "riffle") {
      ctx.fillStyle = "rgba(190,185,170,0.9)";
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(cx + ((i * 37) % 11 - 5) * u * 0.7, cy + ((i * 23) % 9 - 4) * u * 0.7, Math.max(0.8, 1.1 * u), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Dock + bridges.
  ctx.strokeStyle = "#c9a87a";
  ctx.lineWidth = Math.max(2, 3 * u);
  ctx.beginPath();
  ctx.moveTo(mx((DOCK.x0 + DOCK.x1) / 2), mz(DOCK.z1));
  ctx.lineTo(mx((DOCK.x0 + DOCK.x1) / 2), mz(DOCK.z0));
  ctx.stroke();
  for (const bridge of BRIDGES) {
    const dx = Math.cos(bridge.angle) * bridge.length / 2;
    const dz = -Math.sin(bridge.angle) * bridge.length / 2;
    ctx.beginPath();
    ctx.moveTo(mx(bridge.x - dx), mz(bridge.z - dz));
    ctx.lineTo(mx(bridge.x + dx), mz(bridge.z + dz));
    ctx.stroke();
  }
  // Water labels on the big map.
  if (opts.labels) {
    ctx.fillStyle = "rgba(240,248,250,0.95)";
    ctx.font = `bold ${Math.round(W * 0.042)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("主湖", mx(-6), mz(-72));
    ctx.fillText("林间池塘", mx(POND.x), mz(POND.z - 1));
    ctx.font = `bold ${Math.round(W * 0.03)}px sans-serif`;
    ctx.fillText("湿地芦苇荡", mx(WETLAND.x), mz(WETLAND.z));
    ctx.fillText("瀑布潭", mx(-41), mz(-12.5));
    ctx.save();
    ctx.translate(mx(-58), mz(18));
    ctx.rotate(-0.72);
    ctx.fillText("入湖溪流", 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(mx(63), mz(-27));
    ctx.rotate(0.85);
    ctx.fillText("出水口小河", 0, 0);
    ctx.restore();
  }
  // Fishing spots.
  ctx.textAlign = "center";
  SPOTS3D.forEach((sp, i) => {
    if (sp.id === "ice" && opts.season !== "winter" && !opts.labels) return;
    const active = opts.spot === sp.id;
    ctx.fillStyle = active ? "#ffd23e" : "#f4f1e6";
    ctx.strokeStyle = "rgba(20,40,26,0.85)";
    ctx.lineWidth = Math.max(1, 1.2 * u);
    ctx.beginPath();
    ctx.arc(mx(sp.x), mz(sp.z), (active ? 5 : 3.8) * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (opts.labels) {
      const fs = Math.round(W * 0.029);
      ctx.font = `bold ${fs}px sans-serif`;
      const label = sp.id === "ice" ? "冰钓口（冬）" : sp.name;
      const offsets: Record<string, [number, number]> = {
        stream: [-34, -16], wetland: [-30, 30], reed: [-6, -18], lotus: [16, 32],
        reef: [30, -18], dock: [36, 26], ice: [44, -34], logbay: [-40, -14],
        plunge: [-42, 26], outflow: [34, 30], pond: [0, -20],
      };
      const [odx, ody] = offsets[sp.id] ?? [0, i % 2 === 0 ? -16 : 28];
      const k = W / 760;
      const lx = mx(sp.x) + odx * k * 2.2;
      const ly = mz(sp.z) + ody * k * 2.2;
      ctx.strokeStyle = "rgba(244,241,230,0.55)";
      ctx.lineWidth = Math.max(1, W * 0.002);
      ctx.beginPath();
      ctx.moveTo(mx(sp.x), mz(sp.z));
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.fillStyle = "rgba(16,34,22,0.78)";
      const w = ctx.measureText(label).width + fs * 0.7;
      ctx.beginPath();
      ctx.roundRect(lx - w / 2, ly - fs * 0.78, w, fs * 1.35, fs * 0.45);
      ctx.fill();
      ctx.fillStyle = active ? "#ffd23e" : "#f4f1e6";
      ctx.fillText(label, lx, ly + fs * 0.34);
    } else if (active) {
      ctx.font = `bold ${Math.round(9 * u)}px sans-serif`;
      ctx.fillStyle = "#ffd23e";
      ctx.fillText(sp.name.slice(0, 2), mx(sp.x), mz(sp.z) - 8 * u);
    }
  });
  // Observation marker: brief gold pulse where the animal was seen.
  if (opts.marker) {
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.012);
    ctx.strokeStyle = `rgba(255,210,62,${0.55 + pulse * 0.45})`;
    ctx.lineWidth = Math.max(1.4, 2 * u);
    ctx.beginPath();
    ctx.arc(mx(opts.marker.x), mz(opts.marker.z), (5 + pulse * 3) * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffd23e";
    ctx.beginPath();
    ctx.arc(mx(opts.marker.x), mz(opts.marker.z), 2.2 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rejected map click: red X, never silent.
  if (opts.reject) {
    const rx = mx(opts.reject.x);
    const ry = mz(opts.reject.z);
    const r = 7 * u;
    ctx.strokeStyle = "#ff5a4e";
    ctx.lineWidth = Math.max(2, 2.6 * u);
    ctx.beginPath();
    ctx.moveTo(rx - r, ry - r);
    ctx.lineTo(rx + r, ry + r);
    ctx.moveTo(rx + r, ry - r);
    ctx.lineTo(rx - r, ry + r);
    ctx.stroke();
  }
  // Player arrow (heading 0 = north = up).
  const px = mx(opts.player.x);
  const py = mz(opts.player.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((opts.headingDeg * Math.PI) / 180);
  ctx.fillStyle = "#ff7a59";
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = Math.max(1, 1.2 * u);
  ctx.beginPath();
  ctx.moveTo(0, -8 * u);
  ctx.lineTo(5 * u, 6 * u);
  ctx.lineTo(0, 2.8 * u);
  ctx.lineTo(-5 * u, 6 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // North.
  ctx.fillStyle = "rgba(244,241,230,0.95)";
  ctx.font = `bold ${Math.round(opts.labels ? W * 0.04 : 10 * u)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("北 ↑", W - 24 * u, 20 * u);
}

export function App() {
  const saveQuery = useQuery({ queryKey: ["save"], queryFn: () => api.getSave({}) });
  const [save, setSave] = useState<SaveData | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [panel, setPanel] = useState<null | "dex" | "eco" | "tasks" | "achievements" | "gear" | "settings">(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [caught, setCaught] = useState<CaughtFish | null>(null);
  const [observe, setObserve] = useState<{ id: number; text: string } | null>(null);
  const [hint, setHint] = useState("沿小径往湖边走，走到水边长按左键蓄力抛竿");
  const [locked, setLocked] = useState(false);
  const [lookMode, setLookMode] = useState<"drag" | "lock">("drag");
  const [lockSupported, setLockSupported] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [mapReject, setMapReject] = useState<{ x: number; z: number } | null>(null);
  const [teleportFade, setTeleportFade] = useState(false);
  const [loadProgress, setLoadProgress] = useState<{ done: number; total: number } | null>(null);
  const [worldReady, setWorldReady] = useState(false);
  const [gearTab, setGearTab] = useState<"preset" | "rod" | "line" | "bait">("preset");
  const [dockOpen, setDockOpen] = useState(true);
  const [ui, setUi] = useState({
    phase: "idle" as Phase, charge: 0, tension: 0, progress: 0,
    surge: false, spotName: "森林小径", canFish: false,
    heading: 0, tier: 2, fps: 60, pixelRatio: 1, dynScale: 1,
    triangles: 0, drawCalls: 0, textureMB: 0, shadowMapSize: 0,
    visibleChunks: 0, chunkMeshes: 0, frameMs: 0,
    platformLabel: "", targetFps: 60, anisotropy: 1, lodSwitchM: 60,
    ringNear: 0, ringMid: 0, ringFar: 0,
    windRelDeg: 0, windSpeed: 0, stamina: 100, campDist: 999,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<World3D | null>(null);
  const saveRef = useRef<SaveData | null>(null);
  saveRef.current = save;
  const blockedRef = useRef(false);
  blockedRef.current = Boolean(caught || panel || showTutorial || mapOpen);
  const observeMarkerRef = useRef<{ x: number; z: number; until: number } | null>(null);
  const bigMapRef = useRef<HTMLCanvasElement | null>(null);

  const game = useRef({
    phase: "idle" as Phase,
    charge: 0, chargeDir: 1,
    castT: 0, dist: 0,
    target: null as THREE.Vector3 | null,
    waitElapsed: 0, biteAt: 5, nibbles: [] as number[], nibbleFired: new Set<number>(),
    lastNibbleAt: -10, biteStart: 0, biteWindow: 1, biteRippleAt: 0,
    species: null as FishSpecies | null, weightKg: 0, lengthCm: 0, perfect: false,
    progress: 0, tension: 0, holding: false,
    surgeAt: 3, surgeUntil: 0, fightElapsed: 0,
    overTension: 0, slack: 0, reelClickAt: 0,
    fightPos: null as THREE.Vector3 | null,
    keys: new Set<string>(),
    joy: { f: 0, s: 0 },
    spotId: null as SpotId | null,
    habitat: null as HabitatInfo | null,
    snagAt: -1, snagUntil: 0,
    announcedSpot: null as SpotId | null,
    catchT: 0, pendingCaught: null as CaughtFish | null,
    streamAudioAt: 0, stateAt: 0, minimapAt: 0,
    // V2.3.0 wind field + cast/fight records (probe-readable)
    windDeg: 55, windGustPhase: 0,
    wind: { deg: 55, speed: 1.6, x: 0.82, z: -0.57 } as WindState,
    lastCast: null as null | {
      aim: { x: number; z: number }; landed: { x: number; z: number };
      offsetM: number; windOffsetM: number; scatterM: number;
      windSpeed: number; windDeg: number; bait: BaitId; rodTypeId: string;
      difficulty: Difficulty; power: number;
    },
    // V2.3.0 fight choreography
    move: null as MoveId | null, moveDir: 1, moveUntil: 0, nextMoveAt: 0,
    stamina: 100, staminaMax: 100, finalDone: false,
    moveLog: [] as { move: MoveId; at: number; correct: number; wrong: number }[],
    moveCorrect: 0, moveWrong: 0,
    grillUntil: 0,
  });

  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }, []);

  useEffect(() => {
    if (save === null && saveQuery.data) {
      const parsed = parseSave(saveQuery.data.data);
      setSave(parsed);
      if (!parsed.tutorialSeen) setShowTutorial(true);
    }
  }, [saveQuery.data, save]);

  const putSave = useMutation({
    mutationFn: (data: string) => api.putSave({ data }),
    onError: () => toast("存档保存失败，请检查网络后继续游玩", "warn"),
  });
  const putSaveRef = useRef(putSave.mutate);
  putSaveRef.current = putSave.mutate;

  const firstSave = useRef(true);
  useEffect(() => {
    if (!save) return;
    if (firstSave.current) { firstSave.current = false; return; }
    const timer = window.setTimeout(() => putSaveRef.current(JSON.stringify(save)), 450);
    return () => window.clearTimeout(timer);
  }, [save]);

  const updateSave = useCallback((fn: (s: SaveData) => SaveData) => {
    setSave((prev) => (prev ? fn(prev) : prev));
  }, []);

  const recordEco = useCallback((ecoId: string | undefined, text?: string) => {
    if (!ecoId) return;
    const entry = ECO_ENTRIES.find((e) => e.id === ecoId);
    if (!entry) return;
    const current = saveRef.current;
    const first = !current?.eco[ecoId];
    const ecoAfter = { ...(current?.eco ?? {}), [ecoId]: (current?.eco[ecoId] ?? 0) + 1 };
    const achievementNames = ACHIEVEMENTS.filter((ach) =>
      !current?.achievements.includes(ach.id)
      && ((ach.id === "ecologist" && Object.keys(ecoAfter).length >= 8)
        || (ach.id === "four_seasons"
          && ["spring_scene", "summer_scene", "autumn_scene", "winter_scene"].every((id) => ecoAfter[id]))),
    ).map((ach) => ach.name);
    let newAchievements: string[] = [];
    let bonus = 0;
    updateSave((prev) => {
      const eco = { ...prev.eco, [ecoId]: (prev.eco[ecoId] ?? 0) + 1 };
      const next: SaveData = { ...prev, eco };
      const checks: Record<string, boolean> = {
        ecologist: Object.keys(eco).length >= 8,
        four_seasons: ["spring_scene", "summer_scene", "autumn_scene", "winter_scene"]
          .every((id) => eco[id]),
      };
      const unlocked = [...prev.achievements];
      for (const ach of ACHIEVEMENTS) {
        if (checks[ach.id] && !unlocked.includes(ach.id)) {
          unlocked.push(ach.id);
          if (!newAchievements.includes(ach.name)) newAchievements.push(ach.name);
          bonus += ach.reward;
        }
      }
      next.achievements = unlocked;
      next.points += bonus;
      return next;
    });
    if (first) {
      window.setTimeout(() => toast(`生态图鉴新记录：${entry.icon} ${entry.name}`, "reward"), 350);
      gameAudio.reward();
    }
    for (const name of achievementNames) {
      window.setTimeout(() => toast(`成就解锁：${name}`, "reward"), 800);
    }
    void text;
  }, [updateSave, toast]);

  const setPhase = useCallback((phase: Phase) => {
    game.current.phase = phase;
    if (worldRef.current) worldRef.current.view.phase = phase;
  }, []);

  // ---------- Fishing actions ----------
  const startCharge = useCallback(() => {
    gameAudio.ensure();
    const world = worldRef.current;
    if (!world || game.current.phase !== "idle" || blockedRef.current) return;
    if (!world.getState().canFish && !world.facingWater()) {
      world.rejectAtRay(0, 0);
      setHint("沿小径走到水边钓点：溪口、湿地、芦苇湾、荷塘、礁石滩、沉木湾、深潭、出水口或池塘");
      return;
    }
    game.current.charge = 0;
    game.current.chargeDir = 1;
    setPhase("charging");
  }, [setPhase]);

  const releaseCast = useCallback(() => {
    const g = game.current;
    const world = worldRef.current;
    if (!world || g.phase !== "charging") return;
    const power = clamp(g.charge, 0.06, 1);
    const s = saveRef.current;
    const rod = rodType(s?.rodTypeId);
    const diff = difficultyParams(s?.difficulty);
    const aim = world.castTargetFor(power, rod.castMul);
    // Environment interference (V2.3.0): wind drift + scatter move
    // the real landing point away from the aim point. Heavy bait and
    // an accurate rod fight it; rain and hardcore amplify it.
    const offset = castOffset({
      power, wind: g.wind, bait: s?.baitId ?? "worm", rod,
      weather: s?.weather ?? "sunny", difficulty: diff,
    });
    const target = aim.target.clone();
    target.x += offset.dx;
    target.z += offset.dz;
    const distNorm = aim.distNorm;
    const inWater = world.isWaterPoint(target.x, target.z);
    g.lastCast = {
      aim: { x: aim.target.x, z: aim.target.z },
      landed: { x: target.x, z: target.z },
      offsetM: Math.round(offset.totalM * 100) / 100,
      windOffsetM: Math.round(Math.hypot(offset.windDx, offset.windDz) * 100) / 100,
      scatterM: Math.round(offset.scatterM * 100) / 100,
      windSpeed: Math.round(g.wind.speed * 100) / 100,
      windDeg: Math.round(g.wind.deg),
      bait: s?.baitId ?? "worm", rodTypeId: rod.id,
      difficulty: diff.id, power: Math.round(power * 100) / 100,
    };
    if (!inWater) {
      setPhase("idle");
      world.view.charge = 0;
      world.showRejectAt(new THREE.Vector3(target.x, 0.8, target.z));
      setHint("面对湖水或溪流，长按左键蓄力抛竿");
      return;
    }
    g.dist = distNorm;
    g.target = target;
    g.castT = 0;
    world.view.castTarget = target;
    world.view.castT = 0;
    setPhase("casting");
    gameAudio.cast();
  }, [setPhase]);

  const landBobber = useCallback(() => {
    const g = game.current;
    const world = worldRef.current;
    if (!world || !g.target) return;
    world.addRipple(g.target, true);
    world.burstSplash(g.target, 16);
    gameAudio.splash(false);
    const s = saveRef.current;
    const spot = g.spotId ?? "reed";
    world.attractFish(g.target);
    const fishActivity = world.fishActivityAt(g.target);
    const habitat = world.habitatAt(g.target.x, g.target.z);
    g.habitat = habitat;
    const diff = difficultyParams(s?.difficulty);
    g.species = rollSpecies(
      s?.baitId ?? "worm", g.dist, s?.timeOfDay ?? "morning", s?.weather ?? "sunny", spot,
      s?.season ?? "summer", habitat,
      { lineId: s?.lineId ?? "std", difficulty: diff.id },
    );
    const size = rollSize(g.species, g.dist + (spot === "dock" || spot === "ice" ? 0.15 : 0));
    g.weightKg = size.weightKg;
    g.lengthCm = size.lengthCm;
    let biteIn = rand(3.2, 8.5);
    if (s?.baitId === "lure") biteIn *= 0.72;
    if (s?.baitId === "bread") biteIn *= 0.82;
    if (s?.weather === "rain") biteIn *= 0.8;
    if (s?.weather === "fog") biteIn *= 0.92;
    if (s?.timeOfDay === "noon") biteIn *= 1.3;
    if (s?.timeOfDay === "dusk" || s?.timeOfDay === "morning") biteIn *= 0.88;
    // Season + visible fish-school density drive the wait (V2.1.0).
    const seasonK = { spring: 0.86, summer: 1, autumn: 0.9, winter: 1.55 }[s?.season ?? "summer"];
    biteIn *= seasonK / clamp(fishActivity, 0.35, 1.45);
    // Gear synergy shortens/lengthens the wait for this species, and
    // a campfire rest makes the next few casts calmer (V2.3.0).
    biteIn /= clamp(gearBiteMul(g.species, lineType(s?.lineId), s?.baitId ?? "worm", diff), 0.6, 1.5);
    if ((s?.restedCasts ?? 0) > 0) {
      biteIn *= 0.82;
      updateSave((prev) => ({ ...prev, restedCasts: Math.max(0, prev.restedCasts - 1) }));
    }
    biteIn = clamp(biteIn, 1.6, 15);
    g.biteAt = biteIn;
    // Snag risk in the middle of dense weed / logs / reef: the line
    // tightens and trembles, then snaps — graphic only, no text.
    g.snagAt = Math.random() < habitat.snagRisk * 0.85 * diff.snag
      ? rand(1.1, Math.max(1.4, biteIn * 0.8))
      : -1;
    g.snagUntil = 0;
    g.waitElapsed = 0;
    g.nibbles = [biteIn - rand(1.5, 2.1), biteIn - rand(0.6, 0.95)].filter((n) => n > 0.8);
    g.nibbleFired = new Set();
    g.lastNibbleAt = -10;
    // Wary fish on a visible line give a shorter window; difficulty
    // scales the whole thing (casual forgiving, hardcore tight).
    g.biteWindow = (g.species.rarity >= 4 ? 1.35 : 1.7)
      * diff.biteWindow
      // Rod sensitivity (V2.4.0): a lively tip telegraphs the bite
      // earlier, widening the hook window; a numb H rod narrows it.
      * clamp(0.82 + rodType(s?.rodTypeId).sensitivity * 0.18, 0.9, 1.12)
      * clamp(0.82 + lineType(s?.lineId).stealth * 0.18, 0.9, 1.12);
    world.view.bobberDip = 0;
    world.view.nibbleStrength = 0;
    world.view.biteStrength = 0;
    setPhase("waiting");
  }, [setPhase]);

  const endAttempt = useCallback((kind: "early" | "retrieve" | "late" | "snap" | "slack" | "snag" = "retrieve") => {
    const world = worldRef.current;
    const g = game.current;
    if (world) {
      const pos = g.fightPos ?? g.target;
      world.triggerLineEvent(kind === "retrieve" ? "tap" : kind === "snag" ? "snap" : kind, pos);
      world.view.bobberDip = 0;
      world.view.nibbleStrength = 0;
      world.view.biteStrength = 0;
      world.view.fightPos = null;
      world.view.catchSpecies = null;
      world.view.holding = false;
      world.view.surge = false;
      world.view.fightMove = null;
    }
    g.holding = false;
    g.move = null;
    g.pendingCaught = null;
    g.fightPos = null;
    setPhase("idle");
    setHint(kind === "snag"
      ? "贴着水草/沉木/礁石的边缘抛，咬口好又不容易挂底"
      : "走到水边长按左键蓄力抛竿；也能四处走走看看动物");
  }, [setPhase]);

  const hookFish = useCallback((reaction: number) => {
    const g = game.current;
    const world = worldRef.current;
    if (!world || !g.target || !g.species) return;
    g.perfect = reaction <= 0.32;
    g.progress = g.perfect ? 14 : 4;
    g.tension = g.perfect ? 34 : 46;
    g.fightElapsed = 0;
    g.surgeAt = rand(2.0, 3.4);
    g.surgeUntil = 0;
    // V2.3.0 struggle choreography: stamina pool by species + size,
    // first move after a short settle, final surge near the bank.
    const sizeK = 0.7 + g.weightKg / Math.max(0.4, g.species.weightKg[1]) * 0.6;
    g.staminaMax = 100 * g.species.stamina * sizeK;
    g.stamina = g.staminaMax;
    g.move = null;
    g.moveDir = 1;
    g.moveUntil = 0;
    g.nextMoveAt = rand(1.4, 2.2);
    g.finalDone = false;
    g.moveLog = [];
    g.moveCorrect = 0;
    g.moveWrong = 0;
    world.view.fightMove = null;
    g.overTension = 0;
    g.slack = 0;
    g.fightPos = g.target.clone();
    world.view.fightPos = g.fightPos;
    world.view.catchSpecies = {
      id: g.species.id,
      body: g.species.body, belly: g.species.belly, fin: g.species.fin,
      shape: g.species.shape, lengthCm: g.lengthCm,
    };
    world.view.tension = g.tension;
    world.view.biteStrength = 0;
    world.view.nibbleStrength = 0;
    setPhase("reeling");
    gameAudio.hook();
    world.addRipple(g.target, true);
    world.burstSplash(g.target, 22);
  }, [setPhase]);

  const pressAction = useCallback(() => {
    gameAudio.ensure();
    const g = game.current;
    if (blockedRef.current) return;
    if (g.phase === "idle") startCharge();
    else if (g.phase === "waiting") {
      if (g.waitElapsed - g.lastNibbleAt < 0.5) {
        gameAudio.escape();
        endAttempt("early");
      } else {
        endAttempt("retrieve");
      }
    } else if (g.phase === "bite") {
      hookFish((performance.now() - g.biteStart) / 1000);
    } else if (g.phase === "reeling") {
      g.holding = true;
      if (worldRef.current) worldRef.current.view.holding = true;
    }
  }, [startCharge, endAttempt, hookFish]);

  const releaseAction = useCallback(() => {
    const g = game.current;
    if (g.phase === "charging") releaseCast();
    if (g.phase === "reeling") {
      g.holding = false;
      if (worldRef.current) worldRef.current.view.holding = false;
    }
  }, [releaseCast]);

  // ---------- Catch resolution ----------
  const resolveCatch = useCallback((released: boolean) => {
    if (!caught) return;
    const { species, weightKg, perfect } = caught;
    const s = saveRef.current;
    if (!s) return;
    let points = species.rarity * 10 + Math.round(weightKg * 8) + (perfect ? 15 : 0);
    if (released) points = Math.round(points * 1.5);
    const event: CatchEvent = {
      speciesId: species.id, weightKg, rarity: species.rarity,
      timeOfDay: s.timeOfDay, weather: s.weather, season: s.season, released,
    };
    const newAchievements: string[] = [];
    let bonus = 0;
    updateSave((prev) => {
      const collection = { ...prev.collection };
      const entry = collection[species.id] ?? { count: 0, maxWeight: 0 };
      collection[species.id] = { count: entry.count + 1, maxWeight: Math.max(entry.maxWeight, weightKg) };
      const next: SaveData = {
        ...prev,
        points: prev.points + points,
        totalCaught: prev.totalCaught + 1,
        totalReleased: prev.totalReleased + (released ? 1 : 0),
        perfectHooks: prev.perfectHooks + (perfect ? 1 : 0),
        collection,
      };
      const tasks: TaskState = {
        ...prev.tasks,
        progress: { ...prev.tasks.progress },
        weekSpecies: prev.tasks.weekSpecies.includes(species.id)
          ? prev.tasks.weekSpecies
          : [...prev.tasks.weekSpecies, species.id],
      };
      for (const def of [...pickTasks("daily", tasks.day, 3), ...pickTasks("weekly", tasks.week, 2)]) {
        if (def.id === "w_species5") tasks.progress[def.id] = tasks.weekSpecies.length;
        else if (def.match(event)) tasks.progress[def.id] = (tasks.progress[def.id] ?? 0) + 1;
      }
      next.tasks = tasks;
      const checks: Record<string, boolean> = {
        first: next.totalCaught >= 1,
        ten: next.totalCaught >= 10,
        fifty: next.totalCaught >= 50,
        rare: species.rarity >= 3,
        legend: species.id === "jinse",
        night: s.timeOfDay === "night",
        big: weightKg >= 2,
        release10: next.totalReleased >= 10,
        perfect10: next.perfectHooks >= 10,
        collector: Object.keys(collection).length >= FISH.length,
        fine_line_big: lineType(s.lineId).strength <= 0.82 && weightKg >= 2,
        hardcore_big: s.difficulty === "hardcore" && species.rarity >= 3,
      };
      const unlocked = [...prev.achievements];
      for (const ach of ACHIEVEMENTS) {
        if (checks[ach.id] && !unlocked.includes(ach.id)) {
          unlocked.push(ach.id);
          if (!newAchievements.includes(ach.name)) newAchievements.push(ach.name);
          bonus += ach.reward;
        }
      }
      next.achievements = unlocked;
      next.points += bonus;
      return next;
    });
    toast(released ? `放生${species.name}，+${points} 积分` : `${species.name}收入鱼篓，+${points} 积分`, "reward");
    for (const name of newAchievements) {
      window.setTimeout(() => toast(`成就解锁：${name}`, "reward"), 500);
    }
    if (newAchievements.length) gameAudio.reward();
    setCaught(null);
    if (worldRef.current) {
      worldRef.current.view.catchSpecies = null;
      worldRef.current.view.fightPos = null;
    }
    game.current.fightPos = null;
    setPhase("idle");
    setHint("走到水边长按左键蓄力抛竿；也能四处走走看看动物");
  }, [caught, updateSave, toast, setPhase]);

  // ---------- Campfire rest + recipe book (V2.3.0 / V2.4.0) ----------
  const restAtCampfire = useCallback(() => {
    const world = worldRef.current;
    if (!world || game.current.phase !== "idle") return;
    gameAudio.ensure();
    world.view.grilling = true;
    game.current.grillUntil = performance.now() + 7000;
    const first = !saveRef.current?.achievements.includes("campfire");
    // Cook one species from the collection: uncooked ones first,
    // then the most-caught. Records into the recipe book.
    const current = saveRef.current;
    const caughtIds = current
      ? FISH.filter((f) => (current.collection[f.id]?.count ?? 0) > 0)
      : [];
    const uncooked = caughtIds.filter((f) => !(current?.cooked[f.id] ?? 0));
    const cookFish = (uncooked.length ? uncooked : caughtIds)
      .sort((a, b) => (current?.collection[b.id]?.count ?? 0)
        - (current?.collection[a.id]?.count ?? 0))[0];
    let chefUnlocked = false;
    updateSave((prev) => {
      const next: SaveData = { ...prev, restedCasts: 3 };
      if (cookFish) {
        next.cooked = { ...prev.cooked, [cookFish.id]: (prev.cooked[cookFish.id] ?? 0) + 1 };
      }
      const unlocked = [...prev.achievements];
      if (!unlocked.includes("campfire")) {
        unlocked.push("campfire");
        next.points += 60;
      }
      if (!unlocked.includes("chef")
        && Object.keys(next.cooked ?? prev.cooked).length >= 4) {
        unlocked.push("chef");
        next.points += 200;
        chefUnlocked = true;
      }
      next.achievements = unlocked;
      return next;
    });
    toast(cookFish
      ? `🔥 篝火料理「${RECIPES[cookFish.id]?.dish ?? cookFish.name}」出锅：接下来 3 次抛竿咬口更快、溜鱼更稳`
      : "🔥 在篝火边休息：接下来 3 次抛竿咬口更快、溜鱼更稳，橘猫在旁边陪着", "reward");
    if (first) window.setTimeout(() => toast("成就解锁：篝火晚餐 +60 积分", "reward"), 600);
    if (chefUnlocked) window.setTimeout(() => toast("成就解锁：篝火大厨 +200 积分", "reward"), 900);
    gameAudio.reward();
  }, [updateSave, toast]);

  // ---------- Photo mode (V2.4.0) ----------
  const takePhoto = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    gameAudio.ensure();
    const url = world.capturePhoto();
    if (!url) {
      toast("拍照失败，换个角度再试", "warn");
      return;
    }
    setPhotoUrl(url);
    let unlockedNow = false;
    updateSave((prev) => {
      const next: SaveData = { ...prev, photos: prev.photos + 1 };
      if (!prev.achievements.includes("photographer")) {
        next.achievements = [...prev.achievements, "photographer"];
        next.points += 80;
        unlockedNow = true;
      }
      return next;
    });
    gameAudio.reward();
    if (unlockedNow) {
      window.setTimeout(() => toast("成就解锁：湖边摄影师 +80 积分", "reward"), 500);
    }
  }, [updateSave, toast]);

  // ---------- World setup (downloaded CC0 models first) ----------
  const saveLoaded = save !== null;
  useEffect(() => {
    if (!saveLoaded) return;
    const canvas = canvasRef.current;
    if (!canvas || worldRef.current) return;
    let cancelled = false;
    let world: World3D | null = null;
    const onResize = () => world?.resize();
    void (async () => {
      setLoadProgress({ done: 0, total: Object.keys(MODEL_URLS).length });
      const loadStartedAt = performance.now();
      const { models, failed, loadMs, softwareGL } = await loadModels((done, total) => {
        if (!cancelled) setLoadProgress({ done, total });
      });
      if (cancelled) return;
      if (failed.length) {
        toast(`有 ${failed.length} 个模型加载失败，已用程序化素材降级`, "warn");
      }
      const s = saveRef.current;
      const rodSkin = ROD_SKINS.find((r) => r.id === s?.rodSkinId) ?? ROD_SKINS[0]!;
      world = new World3D(canvas, {
        onObserve: (text, ecoId, pos) => {
          const id = Date.now() + Math.random();
          setObserve({ id, text });
          if (pos) observeMarkerRef.current = { x: pos.x, z: pos.z, until: Date.now() + 6000 };
          recordEco(ecoId, text);
          window.setTimeout(() => setObserve((prev) => (prev?.id === id ? null : prev)), 3200);
        },
        onEcoScene: (ecoId, text) => {
          const id = Date.now() + Math.random();
          setObserve({ id, text });
          recordEco(ecoId, text);
          window.setTimeout(() => setObserve((prev) => (prev?.id === id ? null : prev)), 3800);
        },
        onFootstep: (surface) => gameAudio.footstep(surface),
      }, rodSkin, models);
      worldRef.current = world;
      if (s?.pos) world.teleport(s.pos.x, s.pos.z, s.pos.yaw);
      if (s) {
        world.setEnvironment(s.timeOfDay, s.weather, s.season);
        world.setQualityMode(s.quality);
        world.view.baitColor = BAITS.find((b) => b.id === s.baitId)?.color ?? "#b5654a";
        world.setRodSkin(rodSkin);
      }
      world.start();
      window.addEventListener("resize", onResize);
      (window as unknown as { __forestGame?: unknown }).__forestGame = {
        world, game: game.current, pressAction, releaseAction, audio: gameAudio,
        // V2.3.0 fishing-depth evidence: pure-logic samplers + live
        // wind/cast/fight records, readable via the probe.
        fishing: {
          castOffset, gearBiteMul, gearControl, difficultyParams,
          rodType, lineType, pickFightMove,
          difficulties: DIFFICULTIES, rodTypes: ROD_TYPES, lineTypes: LINE_TYPES,
          baitPhysics: BAIT_PHYSICS, fightMoves: FIGHT_MOVES, fightProfiles: FIGHT_PROFILES,
          getState: () => ({
            wind: game.current.wind,
            lastCast: game.current.lastCast,
            move: game.current.move,
            moveLog: game.current.moveLog,
            stamina: game.current.stamina,
            staminaMax: game.current.staminaMax,
            tension: game.current.tension,
            progress: game.current.progress,
            save: saveRef.current
              ? {
                  difficulty: saveRef.current.difficulty,
                  rodTypeId: saveRef.current.rodTypeId,
                  lineId: saveRef.current.lineId,
                  unlockedRodTypes: saveRef.current.unlockedRodTypes,
                  unlockedLines: saveRef.current.unlockedLines,
                  restedCasts: saveRef.current.restedCasts,
                }
              : null,
          }),
          // Stage a real fight (species repertoire + stamina) without
          // waiting for a random bite. Probe-only, not in the UI.
          debugHook: (speciesId: string, weightKg?: number) => {
            const species = FISH.find((f) => f.id === speciesId) ?? FISH[2]!;
            const g = game.current;
            const w = worldRef.current;
            if (!w) return { error: "world not ready" };
            w.teleport(2, -20.5, 0.04, -0.22);
            g.species = species;
            g.weightKg = weightKg ?? (species.weightKg[0] + species.weightKg[1]) / 2;
            g.lengthCm = Math.round((species.lengthCm[0] + species.lengthCm[1]) / 2);
            g.target = new THREE.Vector3(2.4, 0.05, -29);
            g.spotId = "reed";
            g.habitat = w.habitatAt(2.4, -29);
            hookFish(0.2);
            return { speciesId: species.id, weightKg: g.weightKg, staminaMax: g.staminaMax };
          },
        },
        // V2.2.4 performance evidence for the probe/report.
        perf: {
          modelLoadMs: loadMs,
          softwareGL,
          readyMs: Math.round(performance.now() - loadStartedAt),
        },
      };
      setLoadProgress(null);
      setWorldReady(true);
    })();
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      world?.stop();
      if (worldRef.current === world) worldRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveLoaded]);

  // Settings -> world/audio sync.
  useEffect(() => {
    if (!save) return;
    const world = worldRef.current;
    if (world) {
      world.setEnvironment(save.timeOfDay, save.weather, save.season);
      world.setQualityMode(save.quality);
      const rodSkin = ROD_SKINS.find((r) => r.id === save.rodSkinId) ?? ROD_SKINS[0]!;
      world.view.rodSkin = rodSkin;
      world.view.baitColor = BAITS.find((b) => b.id === save.baitId)?.color ?? "#b5654a";
      world.setRodSkin(rodSkin);
    }
    gameAudio.setMuted(save.muted);
    gameAudio.setAmbienceVolume(save.ambienceVolume);
    gameAudio.setScene(save.timeOfDay, save.weather, save.season);
  }, [save]);

  // Season / night scenes enter the ecology dex when actually seen.
  const lastSeasonScene = useRef<string>("");
  useEffect(() => {
    if (!save || !worldReady) return;
    const sceneId = `${save.season}_scene`;
    if (lastSeasonScene.current !== sceneId) {
      lastSeasonScene.current = sceneId;
      recordEco(sceneId);
    }
    if (save.timeOfDay === "night" && save.season === "summer") recordEco("fireflies");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save?.season, save?.timeOfDay, worldReady]);

  // Auto day/season flow (adjustable / pausable in settings).
  useEffect(() => {
    if (!save) return;
    const timers: number[] = [];
    if (save.autoTime && save.timeSpeed > 0) {
      timers.push(window.setInterval(() => {
        updateSave((prev) => {
          if (!prev.autoTime) return prev;
          const idx = TIME_ORDER.indexOf(prev.timeOfDay);
          return { ...prev, timeOfDay: TIME_ORDER[(idx + 1) % TIME_ORDER.length]! };
        });
      }, Math.round(240_000 / save.timeSpeed)));
    }
    if (save.autoSeason) {
      timers.push(window.setInterval(() => {
        updateSave((prev) => {
          if (!prev.autoSeason) return prev;
          const idx = SEASON_ORDER.indexOf(prev.season);
          const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length]!;
          const opt = SEASON_OPTIONS.find((o) => o.id === next);
          window.setTimeout(() => toast(`季节轮换：${opt?.icon} ${opt?.label}季——${opt?.desc}`, "info"), 0);
          return { ...prev, season: next };
        });
      }, 720_000));
    }
    return () => timers.forEach((timer) => window.clearInterval(timer));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save?.autoTime, save?.autoSeason, save?.timeSpeed]);

  // ---------- Main game loop ----------
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let uiAt = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden) return;
      const g = game.current;
      const world = worldRef.current;
      if (!world) return;

      // Movement input: keys + virtual joystick.
      let f = g.joy.f;
      let s = g.joy.s;
      if (g.keys.has("w") || g.keys.has("arrowup")) f += 1;
      if (g.keys.has("s") || g.keys.has("arrowdown")) f -= 1;
      if (g.keys.has("a") || g.keys.has("arrowleft")) s -= 1;
      if (g.keys.has("d") || g.keys.has("arrowright")) s += 1;
      world.input.f = clamp(f, -1, 1);
      world.input.s = clamp(s, -1, 1);
      world.input.run = g.keys.has("shift") || Math.hypot(g.joy.f, g.joy.s) > 0.92;

      // V2.3.0 wind field: veers and gusts with weather/time/season;
      // the world shows it through sway, leaves and the campfire.
      {
        const sv = saveRef.current;
        const stepped = stepWind(
          { deg: g.windDeg, gustPhase: g.windGustPhase }, dt,
          sv?.weather ?? "sunny", sv?.timeOfDay ?? "morning", sv?.season ?? "summer",
        );
        g.windDeg = stepped.wind.deg;
        g.windGustPhase = stepped.gustPhase;
        g.wind = stepped.wind;
        world.setWind(stepped.wind.x, stepped.wind.z, stepped.wind.speed, stepped.wind.deg);
        if (g.grillUntil && now > g.grillUntil) {
          g.grillUntil = 0;
          world.view.grilling = false;
        }
      }

      // Spot / stream audio / state sync (~7fps is plenty).
      if (now - g.stateAt > 140) {
        g.stateAt = now;
        const state = world.getState();
        g.spotId = state.spot;
        if (state.spot && state.spot !== g.announcedSpot && g.phase === "idle") {
          g.announcedSpot = state.spot;
          const def = SPOTS3D.find((sp) => sp.id === state.spot);
          if (def) {
            const winterDock = def.id === "dock" && saveRef.current?.season === "winter";
            setHint(winterDock
              ? "📍 深水栈道——湖面结了薄冰，朝栈道左侧冰洞抛竿冰钓"
              : `📍 ${def.name}——${def.desc}。面对湖水长按左键蓄力抛竿`);
          }
        }
        if (!state.spot) g.announcedSpot = null;
        if (now - g.streamAudioAt > 320) {
          g.streamAudioAt = now;
          gameAudio.setWaterLevels(state.waterAudio);
        }
        setUi((prev) => ({
          ...prev,
          spotName: state.spot
            ? SPOTS3D.find((sp) => sp.id === state.spot)?.name ?? "湖边"
            : state.canFish ? "湖边" : "森林小径",
          canFish: state.canFish,
          heading: state.headingDeg,
          tier: state.tier,
          fps: state.fps,
          pixelRatio: state.visual.pixelRatio,
          dynScale: state.visual.dynScale,
          triangles: state.visual.triangles,
          drawCalls: state.visual.drawCalls,
          textureMB: state.visual.textureMB,
          shadowMapSize: state.visual.shadowMapSize,
          visibleChunks: state.visual.visibleChunks,
          chunkMeshes: state.visual.chunkMeshes,
          frameMs: state.visual.frameMs,
          platformLabel: state.visual.platformLabel,
          targetFps: state.visual.targetFps,
          anisotropy: state.visual.anisotropy,
          lodSwitchM: state.visual.lodSwitchM,
          ringNear: state.visual.ringChunks.near,
          ringMid: state.visual.ringChunks.mid,
          ringFar: state.visual.ringChunks.far,
          windRelDeg: Math.round(((g.wind.deg - state.headingDeg) % 360 + 360) % 360),
          windSpeed: Math.round(g.wind.speed * 10) / 10,
          campDist: state.campfire.dist,
        }));
        drawMinimap(state.pos, state.headingDeg, state.spot, state.observationMarker);
      }

      if (g.phase === "charging") {
        g.charge += g.chargeDir * dt * 0.85;
        if (g.charge >= 1) { g.charge = 1; g.chargeDir = -1; }
        if (g.charge <= 0) { g.charge = 0; g.chargeDir = 1; }
        world.view.charge = g.charge;
      } else {
        world.view.charge = 0;
      }

      if (g.phase === "casting") {
        g.castT += dt / 0.82;
        world.view.castT = Math.min(1, g.castT);
        if (g.castT >= 1) landBobber();
      }

      if (g.phase === "waiting" && g.target) {
        g.waitElapsed += dt;
        // V2.3.0 bobber drift: stream current carries the rig
        // downstream, wind pushes it across the lake. Drifting into
        // structure raises snag risk; the player compensates by
        // casting upstream / upwind of the target structure.
        {
          const diff = difficultyParams(saveRef.current?.difficulty);
          const current = world.currentAt(g.target.x, g.target.z);
          const driftX = (current.x + g.wind.x * g.wind.speed * 0.045) * diff.drift;
          const driftZ = (current.z + g.wind.z * g.wind.speed * 0.045) * diff.drift;
          const nx = g.target.x + driftX * dt;
          const nz = g.target.z + driftZ * dt;
          if (world.isWaterPoint(nx, nz)) {
            g.target.x = nx;
            g.target.z = nz;
            world.view.castTarget = g.target;
            const hab = world.habitatAt(nx, nz);
            if (hab.snagRisk > (g.habitat?.snagRisk ?? 0) + 0.18 && g.snagAt < 0
              && Math.random() < dt * 0.5 * diff.snag) {
              g.snagAt = g.waitElapsed + rand(0.4, 1.2);
            }
            g.habitat = hab;
          }
        }
        // Snagged on structure: line tightens + trembles, bobber held,
        // then it snaps free. Graphic only — no timing text.
        if (g.snagAt > 0 && g.waitElapsed >= g.snagAt) {
          if (!g.snagUntil) {
            g.snagUntil = g.waitElapsed + 0.78;
            world.addRipple(g.target, false);
          }
          const k = clamp((g.waitElapsed - g.snagAt) / 0.78, 0, 1);
          world.view.biteStrength = 0.35 + k * 0.6;
          world.view.bobberDip = 0.55 + k * 0.5;
          world.view.nibbleStrength = Math.sin(now * 0.09) * 0.5 + 0.5;
          if (g.waitElapsed >= g.snagUntil) {
            gameAudio.snap();
            endAttempt("snag");
          }
        } else {
        g.nibbles.forEach((nibbleAt, i) => {
          if (g.waitElapsed >= nibbleAt && !g.nibbleFired.has(i)) {
            g.nibbleFired.add(i);
            g.lastNibbleAt = g.waitElapsed;
            gameAudio.nibble();
            world.addRipple(g.target!, false);
          }
        });
        const sinceNibble = g.waitElapsed - g.lastNibbleAt;
        const nibble = sinceNibble < 0.5 ? Math.sin((sinceNibble / 0.5) * Math.PI) : 0;
        world.view.nibbleStrength = nibble;
        world.view.bobberDip = nibble * 0.42;
        if (g.waitElapsed >= g.biteAt) {
          // Bite window and the physical pull start in the same frame.
          g.biteStart = performance.now();
          g.biteRippleAt = 0;
          world.view.nibbleStrength = 0;
          world.view.biteStrength = 0.08;
          world.view.bobberDip = 0.1;
          setPhase("bite");
          gameAudio.bite();
          world.addRipple(g.target, true);
          world.burstSplash(g.target, 18);
        }
        }
      }

      if (g.phase === "bite" && g.target) {
        const biteElapsed = (now - g.biteStart) / 1000;
        const strength = Math.min(1, biteElapsed / 0.13) * (0.94 + Math.sin(now * 0.035) * 0.06);
        world.view.biteStrength = strength;
        world.view.bobberDip = 1.18 * strength;
        if (now - g.biteRippleAt > 300) {
          g.biteRippleAt = now;
          world.addRipple(g.target, false);
        }
        if (biteElapsed > g.biteWindow) {
          gameAudio.escape();
          endAttempt("late");
        }
      }

      if (g.phase === "reeling" && g.species && g.fightPos) {
        // V2.3.0 struggle choreography: species repertoire of moves
        // (burst / dive / cross / leap / roll / structure / final),
        // each read from rod bend, line tremble and splashes. Correct
        // response drains stamina and gains line; wrong response
        // spikes tension (holding through a burst), slackens the hook
        // (releasing through a leap/roll) or lets the fish reach
        // structure (steering against a cross run).
        g.fightElapsed += dt;
        const sv = saveRef.current;
        const diff = difficultyParams(sv?.difficulty);
        const rod = rodType(sv?.rodTypeId);
        const line = lineType(sv?.lineId);
        const power = g.species.power * (0.75 + g.weightKg / Math.max(0.4, g.species.weightKg[1]) * 0.55);
        const control = gearControl(rod, line, power);
        const staminaK = 0.45 + 0.55 * clamp(g.stamina / Math.max(1, g.staminaMax), 0, 1);
        const nearStructure = (g.habitat?.snagRisk ?? 0) > 0.15;

        // Move scheduling: final surge once, near the bank, if the
        // fish still has strength; otherwise repertoire picks with
        // calmer gaps as stamina drains.
        if (!g.move && g.fightElapsed >= g.nextMoveAt) {
          let moveId: MoveId;
          if (!g.finalDone && g.progress >= 80 && g.stamina > g.staminaMax * 0.22
            && g.species.power >= 0.95) {
            moveId = "final";
            g.finalDone = true;
          } else if (g.stamina < g.staminaMax * 0.18 && Math.random() < 0.55) {
            moveId = "calm";
          } else {
            moveId = pickFightMove(g.species.id, nearStructure);
          }
          const def = FIGHT_MOVES[moveId];
          g.move = moveId;
          g.moveDir = Math.random() < 0.5 ? -1 : 1;
          g.moveUntil = g.fightElapsed + rand(def.dur[0], def.dur[1]) / Math.max(0.6, diff.fight * 0.9);
          g.moveCorrect = 0;
          g.moveWrong = 0;
          g.moveLog.push({ move: moveId, at: Math.round(g.fightElapsed * 10) / 10, correct: 0, wrong: 0 });
          world.view.fightMove = moveId;
          world.view.fightDir = g.moveDir;
          world.addRipple(g.fightPos, moveId !== "dive");
          world.burstSplash(g.fightPos, Math.round(14 * def.splashMul));
          if (moveId === "burst" || moveId === "final" || moveId === "leap") {
            gameAudio.splash(true);
          }
        }
        if (g.move && g.fightElapsed >= g.moveUntil) {
          const log = g.moveLog[g.moveLog.length - 1];
          if (log) { log.correct = g.moveCorrect; log.wrong = g.moveWrong; }
          g.move = null;
          world.view.fightMove = null;
          g.nextMoveAt = g.fightElapsed + rand(0.9, 2.1) * (1.25 - staminaK * 0.45) / diff.fight;
        }
        const move = g.move ? FIGHT_MOVES[g.move] : null;
        const surging = Boolean(move && move.id !== "calm");
        g.surgeUntil = surging ? g.fightElapsed + 0.1 : 0;

        // Player response: hold/release + steering (mouse slide /
        // A,D / joystick). Steering with the run is correct.
        const keySteer = (g.keys.has("d") || g.keys.has("arrowright") ? 1 : 0)
          - (g.keys.has("a") || g.keys.has("arrowleft") ? 1 : 0);
        const steer = clamp(world.rodSide * 1.5 + keySteer + g.joy.s, -1, 1);
        let correct = true;
        if (move) {
          if (move.response === "release") correct = !g.holding;
          else if (move.response === "hold") correct = g.holding;
          else correct = Math.sign(steer) === g.moveDir && Math.abs(steer) > 0.22;
          if (correct) g.moveCorrect += dt; else g.moveWrong += dt;
        }

        const restedK = (sv?.restedCasts ?? 0) > 0 ? 0.92 : 1;
        if (g.holding) {
          let tensionRate = 16 * power * diff.fight * staminaK * restedK
            / (line.strength * rod.cushion * line.stretch);
          if (move) {
            tensionRate *= move.tensionMul * (correct ? 0.72 : 1.18);
            if (move.id === "structure" && !correct) {
              tensionRate += 30 * (g.habitat?.snagRisk ?? 0.3) * diff.snag;
            }
          }
          if (nearStructure && surging) {
            tensionRate += 20 * (g.habitat?.snagRisk ?? 0) * diff.snag;
          }
          g.tension += dt * tensionRate;
          const safe = g.tension < line.snapAt - 5;
          const progressRate = (10.5 / g.species.stamina)
            * clamp(control, 0.55, 1.5)
            * (move ? move.progressMul * (correct ? 1.15 : 0.35) : 1)
            * (safe ? 1 : 0.4)
            * (1.25 - staminaK * 0.4);
          g.progress += dt * progressRate;
          if (correct) g.stamina -= dt * (7 + progressRate * 0.9) * (move ? 1.25 : 1);
          if (now - g.reelClickAt > 95) { g.reelClickAt = now; gameAudio.reelClick(); }
        } else {
          // Releasing through a burst/dive is correct and safe;
          // releasing through a leap/roll lets the hook slacken.
          const slacky = move && move.response === "hold";
          g.tension -= dt * (move?.response === "release" ? 38 : 30);
          g.progress -= dt * (move?.id === "burst" || move?.id === "final" ? 2.6 : 1.1) * staminaK;
          if (slacky) g.slack += dt * 0.9;
          if (move?.response === "release") g.stamina -= dt * 3.2;
        }
        g.stamina = clamp(g.stamina, 0, g.staminaMax);
        g.tension = clamp(g.tension, 0, 100);
        g.progress = clamp(g.progress, 0, 100);
        world.view.tension = g.tension;
        world.view.surge = surging;
        world.view.holding = g.holding;
        // Fish is pulled toward the angler as progress rises; cross
        // and structure moves run sideways hard, bursts drag it back.
        const state = world.getState();
        const player = state.pos;
        const start = g.target ?? g.fightPos;
        const pull = g.progress / 100;
        const anchor = new THREE.Vector3(
          player.x + -Math.sin(state.yaw) * 2.4,
          start.y,
          player.z + -Math.cos(state.yaw) * 2.4,
        );
        const base = start.clone().lerp(anchor, Math.pow(pull, 0.85));
        const side = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
        let veer = Math.sin(g.fightElapsed * 1.55) * (1.5 * (1 - pull) + 0.25) * power;
        if (move && (move.id === "cross" || move.id === "structure")) {
          veer += g.moveDir * move.veer * (correct ? 0.55 : 1.25) * (1 - pull * 0.6);
        }
        base.addScaledVector(side, veer);
        if (move?.id === "burst" || move?.id === "final") base.lerp(start, 0.2);
        else if (surging) base.lerp(start, 0.1);
        base.y = start.y;
        g.fightPos.lerp(base, 1 - Math.exp(-dt * 3.2));
        world.view.fightPos = g.fightPos;

        if (g.tension >= line.snapAt) {
          g.overTension += dt;
          if (g.overTension > 0.55 * diff.snapGrace * rod.cushion * line.stretch) {
            gameAudio.snap();
            endAttempt("snap");
          }
        } else g.overTension = Math.max(0, g.overTension - dt * 2);

        if (g.phase === "reeling" && g.tension <= 6 && g.progress < 96) {
          g.slack += dt;
          if (g.slack > 1.15 * diff.slackGrace) {
            gameAudio.escape();
            endAttempt("slack");
          }
        } else if (!(move && move.response === "hold" && !g.holding)) {
          g.slack = Math.max(0, g.slack - dt * 2);
        }

        if (g.phase === "reeling" && g.progress >= 100) {
          world.addRipple(g.fightPos, true);
          world.burstSplash(g.fightPos, 30);
          gameAudio.catchFanfare(g.species.rarity >= 3);
          if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
          g.pendingCaught = { species: g.species, weightKg: g.weightKg, lengthCm: g.lengthCm, perfect: g.perfect };
          g.catchT = 0;
          world.view.catchT = 0;
          g.holding = false;
          world.view.holding = false;
          world.view.fightMove = null;
          g.move = null;
          setPhase("caught");
        }
      }

      if (g.phase === "caught") {
        g.catchT += dt / 1.0;
        world.view.catchT = Math.min(1, g.catchT);
        if (g.catchT >= 1 && g.pendingCaught) {
          setCaught(g.pendingCaught);
          g.pendingCaught = null;
        }
      }

      if (now - uiAt > 50) {
        uiAt = now;
        setUi((prev) => ({
          ...prev,
          phase: g.phase, charge: g.charge, tension: g.tension, progress: g.progress,
          surge: g.phase === "reeling" && Boolean(g.move && g.move !== "calm"),
          stamina: g.staminaMax > 0 ? Math.round((g.stamina / g.staminaMax) * 100) : 100,
        }));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landBobber, endAttempt, setPhase]);

  const drawMinimap = useCallback((
    player: THREE.Vector3, headingDeg: number, spot: SpotId | null,
    marker?: { x: number; z: number } | null,
  ) => {
    const canvas = minimapRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const refMarker = observeMarkerRef.current;
    drawMapScene(ctx, canvas.width, canvas.height, {
      labels: false,
      player, headingDeg, spot,
      season: saveRef.current?.season ?? "summer",
      marker: marker ?? (refMarker && Date.now() < refMarker.until ? refMarker : null),
    });
  }, []);

  // Big map: redraw while open so the player arrow stays truthful.
  useEffect(() => {
    if (!mapOpen) return;
    const draw = () => {
      const canvas = bigMapRef.current;
      const ctx = canvas?.getContext("2d");
      const world = worldRef.current;
      if (!canvas || !ctx || !world) return;
      const state = world.getState();
      drawMapScene(ctx, canvas.width, canvas.height, {
        labels: true,
        player: state.pos, headingDeg: state.headingDeg, spot: state.spot,
        season: saveRef.current?.season ?? "summer",
        marker: state.observationMarker,
        reject: mapReject,
      });
    };
    draw();
    const timer = window.setInterval(draw, 450);
    return () => window.clearInterval(timer);
  }, [mapOpen, mapReject]);

  const openMap = useCallback(() => {
    gameAudio.ensure();
    gameAudio.uiClick();
    worldRef.current?.stopMoving();
    game.current.keys.clear();
    setMapReject(null);
    setMapOpen(true);
  }, []);

  const onBigMapClick = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (((e.clientX - rect.left) / rect.width) * 2 - 1) * MAP_BOUND;
    const z = (((e.clientY - rect.top) / rect.height) * 2 - 1) * MAP_BOUND;
    const phaseNow = game.current.phase;
    if (phaseNow !== "idle") {
      // Fishing in progress: view-only map, graphic rejection.
      setMapReject({ x, z });
      setHint("正在钓鱼，先收竿再点地图定位");
      gameAudio.uiClick();
      return;
    }
    setTeleportFade(true);
    window.setTimeout(() => {
      const result = world.teleportToMap(x, z);
      if (!result) {
        setTeleportFade(false);
        setMapReject({ x, z });
        setHint("那里太远了，点森林和水边范围内的位置");
        return;
      }
      setMapReject(null);
      setMapOpen(false);
      updateSave((prev) => ({
        ...prev,
        pos: { x: Math.round(result.x * 10) / 10, z: Math.round(result.z * 10) / 10, yaw: result.yaw },
      }));
      const spot = SPOTS3D.find((sp) => Math.hypot(sp.x - result.x, sp.z - result.z) < sp.radius);
      setHint(spot
        ? `📍 ${spot.name}——${spot.desc}。面对水面长按左键蓄力抛竿`
        : result.adjusted
          ? "已到最近的岸边，面对水面长按左键蓄力抛竿；左键点击地面移动"
          : "已到达，左键点击地面移动，右键拖动转视角");
      game.current.announcedSpot = spot?.id ?? null;
      window.setTimeout(() => setTeleportFade(false), 240);
    }, 190);
  };

  // ---------- Keyboard + pointer lock ----------
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === " " || key === "spacebar") {
        e.preventDefault();
        if (!e.repeat) pressAction();
        return;
      }
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s", "shift"].includes(key)) {
        game.current.keys.add(key);
        if (game.current.phase === "reeling" && worldRef.current) {
          if (key === "a" || key === "arrowleft") worldRef.current.rodSide = clamp(worldRef.current.rodSide - 0.25, -1, 1);
          if (key === "d" || key === "arrowright") worldRef.current.rodSide = clamp(worldRef.current.rodSide + 0.25, -1, 1);
        }
        if (key.startsWith("arrow")) e.preventDefault();
      }
      if (key === "m") updateSave((s) => ({ ...s, muted: !s.muted }));
      if (key === "e" && !blockedRef.current) {
        gameAudio.ensure();
        worldRef.current?.clickStartle(0, 0);
      }
      if (key === "escape") { setPanel(null); setConfirmReset(false); setMapOpen(false); }
      const baitIndex = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].indexOf(key);
      if (baitIndex >= 0) {
        const bait = BAITS[baitIndex];
        const s = saveRef.current;
        if (bait && s?.unlockedBaits.includes(bait.id)) updateSave((prev) => ({ ...prev, baitId: bait.id }));
      }
    };
    const up = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === " " || key === "spacebar") releaseAction();
      game.current.keys.delete(key);
    };
    const onLockChange = () => setLocked(document.pointerLockElement === canvasRef.current);
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === canvasRef.current) {
        worldRef.current?.look(e.movementX, e.movementY);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    document.addEventListener("pointerlockchange", onLockChange);
    window.addEventListener("mousemove", onMouseMove);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      document.removeEventListener("pointerlockchange", onLockChange);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, [pressAction, releaseAction, updateSave]);

  // Pointer lock is unavailable in some embedded environments: detect
  // up front and offer the drag-look mode instead of an error toast.
  useEffect(() => {
    const el = document.documentElement as HTMLElement & { requestPointerLock?: unknown };
    const policy = (document as Document & {
      featurePolicy?: { allowsFeature?: (name: string) => boolean };
    }).featurePolicy;
    let allowed: boolean | undefined;
    try { allowed = policy?.allowsFeature?.("pointer-lock"); } catch { allowed = undefined; }
    setLockSupported(Boolean(el.requestPointerLock) && allowed !== false);
  }, []);

  const requestLock = useCallback(() => {
    gameAudio.ensure();
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
      setLookMode("drag");
      return;
    }
    if (!lockSupported) {
      // Drag-look mode: left-drag or right-drag turns the view.
      setLookMode("drag");
      showRing(window.innerWidth / 2, window.innerHeight / 2, "look");
      window.setTimeout(() => setPressRing(null), 420);
      setHint("拖动转视角：按住左键或右键拖动画面；左键点击地面移动");
      return;
    }
    try {
      const result = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      setLookMode("lock");
      if (result && typeof result.catch === "function") {
        result.catch(() => {
          setLockSupported(false);
          setLookMode("drag");
          setHint("拖动转视角：按住左键或右键拖动画面；左键点击地面移动");
        });
      }
    } catch {
      setLockSupported(false);
      setLookMode("drag");
      setHint("拖动转视角：按住左键或右键拖动画面；左键点击地面移动");
    }
  }, [lockSupported]);

  useEffect(() => {
    if ((panel || caught || showTutorial || mapOpen) && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [panel, caught, showTutorial, mapOpen]);

  const dailyTasks = useMemo(() => (save ? pickTasks("daily", save.tasks.day, 3) : []), [save]);
  const weeklyTasks = useMemo(() => (save ? pickTasks("weekly", save.tasks.week, 2) : []), [save]);
  const unlockedCount = save ? Object.keys(save.collection).length : 0;

  // ---------- Stage pointer: left click move / long-press cast,
  // right-drag look, touch equivalents ----------
  // Root-cause fixes for "sometimes clicks do nothing" (V1.1.2):
  // overlays are pointer-events-none except real controls; movement is
  // judged by max distance from press point (not accumulated jitter);
  // every press shows a ring immediately; bite/waiting act on press-down;
  // long holds always resolve; sky/unreachable clicks get a red X.
  const [pressRing, setPressRing] = useState<{ x: number; y: number; mode: "press" | "look" | "flash" } | null>(null);
  const [cursor, setCursor] = useState<"crosshair" | "pointer" | "grabbing">("crosshair");
  const pressRingTimer = useRef<number | null>(null);
  const gestureRef = useRef<{
    id: number;
    touch: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    maxDist: number;
    at: number;
    longTimer: number | null;
    chargeStarted: boolean;
    reelHold: boolean;
    immediate: boolean;
    suppressed: boolean;
    touchLook: boolean;
    eligible: boolean;
  } | null>(null);
  const lookDragRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const showRing = useCallback((x: number, y: number, mode: "press" | "look" | "flash") => {
    if (pressRingTimer.current) window.clearTimeout(pressRingTimer.current);
    setPressRing({ x, y, mode });
    if (mode === "flash") {
      pressRingTimer.current = window.setTimeout(() => setPressRing(null), 240);
    }
  }, []);

  const clearGesture = useCallback(() => {
    const gesture = gestureRef.current;
    if (gesture?.longTimer) window.clearTimeout(gesture.longTimer);
    gestureRef.current = null;
  }, []);

  const isUiControl = (target: EventTarget | null) =>
    target instanceof Element && Boolean(target.closest("button, input, select, textarea, a, [data-ui-control]"));

  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    gameAudio.ensure();
    const world = worldRef.current;
    if (e.pointerType === "mouse" && e.button === 2) {
      e.preventDefault();
      if (blockedRef.current || !world) return;
      // Right button: drag to look, even while charging / over overlays.
      lookDragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (gestureRef.current && !gestureRef.current.chargeStarted) {
        gestureRef.current.suppressed = true;
        if (gestureRef.current.longTimer) window.clearTimeout(gestureRef.current.longTimer);
        gestureRef.current.longTimer = null;
      }
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is best-effort */ }
      setCursor("grabbing");
      showRing(e.clientX, e.clientY, "look");
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (blockedRef.current || !world) return;
    if (isUiControl(e.target)) return;
    // A second touch while one is down becomes a look-drag.
    if (gestureRef.current && e.pointerType !== "mouse") {
      lookDragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      gestureRef.current.suppressed = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* best-effort */ }
      showRing(e.clientX, e.clientY, "look");
      return;
    }
    if (gestureRef.current) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* best-effort */ }
    const g = game.current;
    const gesture = {
      id: e.pointerId, touch: e.pointerType !== "mouse",
      startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY,
      maxDist: 0, at: performance.now(),
      longTimer: null as number | null, chargeStarted: false, reelHold: false,
      immediate: false, suppressed: false, touchLook: false, eligible: false,
    };
    gestureRef.current = gesture;
    setCursor("pointer");
    showRing(e.clientX, e.clientY, "press");
    if (g.phase === "reeling") {
      gesture.reelHold = true;
      gesture.immediate = true;
      g.holding = true;
      world.view.holding = true;
      return;
    }
    if (g.phase === "bite" || g.phase === "waiting") {
      // Act on press-down, not release: the bite window cannot expire
      // while the button is travelling down.
      gesture.immediate = true;
      pressAction();
      return;
    }
    if (g.phase === "casting" || g.phase === "caught" || g.phase === "charging") {
      gesture.immediate = g.phase !== "charging";
      if (g.phase !== "charging") world.triggerLineEvent("tap", g.target);
      return;
    }
    if (g.phase === "idle") {
      gesture.eligible = world.getState().canFish || world.facingWater();
      if (gesture.eligible) {
        gesture.longTimer = window.setTimeout(() => {
          if (gestureRef.current === gesture && !gesture.suppressed
            && gesture.maxDist <= 16 && game.current.phase === "idle") {
            gesture.chargeStarted = true;
            setPressRing(null);
            pressAction();
          }
        }, 350);
      }
    }
  };

  const onStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const world = worldRef.current;
    if (!world) return;
    const look = lookDragRef.current;
    if (look && look.id === e.pointerId) {
      const dx = e.clientX - look.x;
      const dy = e.clientY - look.y;
      look.x = e.clientX;
      look.y = e.clientY;
      if (dx || dy) world.look(dx * 2.1, dy * 2.1);
      const gesture = gestureRef.current;
      if (gesture && gesture.id === e.pointerId) {
        gesture.lastX = e.clientX;
        gesture.lastY = e.clientY;
      }
      return;
    }
    const gesture = gestureRef.current;
    if (!gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.lastX;
    const dy = e.clientY - gesture.lastY;
    gesture.lastX = e.clientX;
    gesture.lastY = e.clientY;
    gesture.maxDist = Math.max(
      gesture.maxDist,
      Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY),
    );
    if (game.current.phase === "reeling" && gesture.reelHold) {
      world.rodSide = clamp(world.rodSide + dx * 0.006, -1, 1);
      return;
    }
    if (gesture.maxDist > (gesture.touch ? 18 : 14)) {
      if (gesture.longTimer) window.clearTimeout(gesture.longTimer);
      gesture.longTimer = null;
      if ((gesture.touch || lookMode === "drag") && !gesture.chargeStarted && !gesture.immediate
        && game.current.phase === "idle") {
        // Drag-look mode (touch always): drag turns the view, a short
        // click still walks, a long press still casts.
        gesture.touchLook = true;
        world.look(dx * 2.0, dy * 2.0);
        showRing(e.clientX, e.clientY, "look");
      } else if (!gesture.touch) {
        showRing(e.clientX, e.clientY, "press");
      }
    } else if (gesture.touchLook) {
      world.look(dx * 2.0, dy * 2.0);
    }
  };

  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const world = worldRef.current;
    if (e.pointerType === "mouse" && e.button === 2) {
      if (lookDragRef.current?.id === e.pointerId) lookDragRef.current = null;
      if (!gestureRef.current) {
        setCursor("crosshair");
        showRing(e.clientX, e.clientY, "flash");
      } else {
        setCursor("pointer");
      }
      return;
    }
    if (lookDragRef.current?.id === e.pointerId && gestureRef.current?.id !== e.pointerId) {
      lookDragRef.current = null;
      showRing(e.clientX, e.clientY, "flash");
      return;
    }
    const gesture = gestureRef.current;
    if (!gesture || gesture.id !== e.pointerId) return;
    const heldMs = performance.now() - gesture.at;
    const wasCharge = gesture.chargeStarted;
    const wasReel = gesture.reelHold;
    const wasImmediate = gesture.immediate;
    const wasSuppressed = gesture.suppressed;
    const wasTouchLook = gesture.touchLook;
    const maxDist = gesture.maxDist;
    const eligible = gesture.eligible;
    clearGesture();
    setCursor(lookDragRef.current ? "grabbing" : "crosshair");
    showRing(e.clientX, e.clientY, "flash");
    if (!world || blockedRef.current) {
      if (game.current.phase === "charging") releaseAction();
      game.current.holding = false;
      if (world) world.view.holding = false;
      return;
    }
    const g = game.current;
    if (wasCharge || g.phase === "charging") {
      releaseAction();
      return;
    }
    if (wasReel || g.phase === "reeling") {
      g.holding = false;
      world.view.holding = false;
      return;
    }
    if (wasImmediate || wasSuppressed || wasTouchLook) return;
    if (g.phase !== "idle") return;
    if (cancelled) {
      world.rejectAtRay(0, 0);
      return;
    }
    // Long hold at the water whose timer was somehow missed still casts;
    // a long hold elsewhere still resolves as a move click. Never silent.
    if (eligible && heldMs >= 350 && maxDist <= 16) {
      pressAction();
      releaseAction();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    world.handleClick(ndcX, ndcY);
  };

  const onStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => finishPointer(e, false);
  const onStagePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => finishPointer(e, true);

  // Blur / tab-hide must never leave a stuck gesture, charge or reel.
  useEffect(() => {
    const reset = () => {
      clearGesture();
      lookDragRef.current = null;
      game.current.keys.clear();
      game.current.joy = { f: 0, s: 0 };
      if (game.current.phase === "charging") releaseAction();
      game.current.holding = false;
      if (worldRef.current) worldRef.current.view.holding = false;
      setCursor("crosshair");
      setPressRing(null);
    };
    const onVisibility = () => { if (document.hidden) reset(); };
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [clearGesture, releaseAction]);

  // ---------- Main-page gear dock (V2.5.0) ----------
  // Rod/line/bait schemes live on the main page now: preset schemes
  // one-click, rod/line/bait tabs for single swaps. Gear is locked
  // once the cast starts (charging onwards) until the attempt ends.
  const gearLocked = game.current.phase !== "idle";
  const applyGear = useCallback((next: { rodTypeId?: string; lineId?: string; baitId?: BaitId }, presetId?: string | null) => {
    if (game.current.phase !== "idle") {
      toast("已抛竿，先收竿再换钓具方案", "warn");
      return false;
    }
    gameAudio.ensure(); gameAudio.uiClick();
    updateSave((prev) => ({
      ...prev,
      rodTypeId: next.rodTypeId ?? prev.rodTypeId,
      lineId: next.lineId ?? prev.lineId,
      baitId: next.baitId ?? prev.baitId,
      activePresetId: presetId !== undefined ? presetId : null,
    }));
    return true;
  }, [toast]);
  const applyPreset = useCallback((preset: GearPreset) => {
    const sv = saveRef.current;
    if (!sv) return;
    const missing: string[] = [];
    const next: { rodTypeId?: string; lineId?: string; baitId?: BaitId } = {};
    if (sv.unlockedRodTypes.includes(preset.rodTypeId)) next.rodTypeId = preset.rodTypeId;
    else missing.push(rodType(preset.rodTypeId).name);
    if (sv.unlockedLines.includes(preset.lineId)) next.lineId = preset.lineId;
    else missing.push(lineType(preset.lineId).name);
    if (sv.unlockedBaits.includes(preset.baitId)) next.baitId = preset.baitId;
    else missing.push(BAITS.find((b) => b.id === preset.baitId)?.name ?? preset.baitId);
    if (applyGear(next, preset.id)) {
      setHint(missing.length
        ? `方案「${preset.name}」已应用已解锁部分；未解锁：${missing.join("、")}（钓具页或下方标签里用积分解锁）`
        : `方案「${preset.name}」：${rodType(preset.rodTypeId).name} · ${lineType(preset.lineId).name} · ${BAITS.find((b) => b.id === preset.baitId)?.name}`);
    }
  }, [applyGear]);
  const saveCurrentPreset = useCallback(() => {
    const sv = saveRef.current;
    if (!sv) return;
    if (sv.gearPresets.length >= 10) { toast("方案已满（10 套），删掉一套自定义方案再保存", "warn"); return; }
    const n = sv.gearPresets.filter((g) => g.custom).length + 1;
    const preset: GearPreset = {
      id: `preset-custom-${Date.now()}`, name: `我的方案${n}`,
      rodTypeId: sv.rodTypeId, lineId: sv.lineId, baitId: sv.baitId, custom: true,
    };
    updateSave((prev) => ({ ...prev, gearPresets: [...prev.gearPresets, preset], activePresetId: preset.id }));
    toast(`已保存方案「${preset.name}」`, "reward");
  }, [toast]);
  const deletePreset = useCallback((preset: GearPreset) => {
    updateSave((prev) => ({
      ...prev,
      gearPresets: prev.gearPresets.filter((g) => g.id !== preset.id),
      activePresetId: prev.activePresetId === preset.id ? null : prev.activePresetId,
    }));
    toast(`已删除方案「${preset.name}」`, "info");
  }, [toast]);

  if (!save) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-6 text-center">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <div>
          <p className="font-display text-xl text-[#f4f1e6]">正在走进森林湖边…</p>
          {saveQuery.isError && (
            <>
              <p className="mt-3 text-sm text-[#cfe0d2]">存档读取失败，可能是网络问题。</p>
              <button
                type="button"
                className="mt-4 rounded-full bg-[var(--gold)] px-5 py-2 font-medium text-[#3a2a08]"
                onClick={() => void saveQuery.refetch()}
              >
                重新读取
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const phase = ui.phase;
  const cardinal = CARDINALS[Math.round(ui.heading / 45) % 8] ?? "北";

  // Gear dock summary: combo score + best target species for the
  // current rod/line/bait (bait attraction x gear synergy).
  const dockRod = rodType(save.rodTypeId);
  const dockLine = lineType(save.lineId);
  const dockBait = BAITS.find((b) => b.id === save.baitId);
  const comboScore = Math.round(Math.min(100, Math.max(35,
    (dockRod.accuracy * 18 + dockRod.sensitivity * 16 + dockRod.power * 18
      + dockLine.stealth * 22 + dockLine.strength * 18
      + Math.min(14, BAIT_PHYSICS[save.baitId].weightG)) * 0.92)));
  const comboGrade = comboScore >= 88 ? "S" : comboScore >= 78 ? "A" : comboScore >= 66 ? "B" : "C";
  const targetFish = [...FISH]
    .map((f) => ({ f, score: baitWeightFor(f, save.baitId) * gearBiteMul(f, dockLine, save.baitId, difficultyParams(save.difficulty)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.f.name)
    .join(" · ");
  const dockChip = (selected: boolean, lockedItem: boolean) =>
    `pointer-events-auto flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] backdrop-blur-sm transition-colors sm:px-3 sm:text-sm ${
      selected ? "bg-[#f4f1e6] font-semibold text-[#1d3b2a]" : "bg-white/10 text-white/92 hover:bg-white/20"
    } ${lockedItem ? "opacity-65" : ""} ${gearLocked ? "cursor-not-allowed" : ""}`;

  return (
    <div
      className="relative h-dvh w-full touch-none overflow-hidden bg-[var(--bg)] select-none"
      style={{ cursor }}
      onPointerDown={onStagePointerDown}
      onPointerMove={onStagePointerMove}
      onPointerUp={onStagePointerUp}
      onPointerCancel={onStagePointerCancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 3D world (input is handled at the root so overlays cannot swallow it) */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-[#7fb2dd] via-[#dcead8] to-[#33502c]"
        role="application"
        aria-label="第一人称森林钓鱼场景：左键点击地面移动，右键拖动转视角，水边长按左键蓄力抛竿，看浮漂与鱼线状态提竿，溜鱼时按住左键收线"
      >
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>

      {/* Crosshair */}
      <div className={`pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 ${photoMode ? "hidden" : ""}`} aria-hidden>
        <div className="flex h-7 w-7 items-center justify-center rounded-full border border-white/55">
          <div className="h-1.5 w-1.5 rounded-full bg-white/85" />
        </div>
      </div>

      {/* Long-press charge ring */}
      {pressRing && (
        <div
          className={`pointer-events-none fixed z-20 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 ${
            pressRing.mode === "look" ? "border-white/85" : "press-ring border-[#e8b44a]/90"
          }`}
          style={{ left: pressRing.x, top: pressRing.y }}
          aria-hidden
        />
      )}

      {/* Model loading overlay */}
      {loadProgress && !worldReady && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#12241a]/92 px-6 backdrop-blur-sm">
          <div className="w-full max-w-sm text-center">
            <p className="font-display text-2xl font-bold text-[#f4f1e6]">正在走进森林…</p>
            <p className="mt-2 text-sm text-[#cfe0d2]">
              加载下载的 3D 模型（树木、鱼、动物，含仓鸮/赤狐/锦龟）{loadProgress.done}/{loadProgress.total}
            </p>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/15" role="progressbar"
              aria-valuenow={loadProgress.done} aria-valuemin={0} aria-valuemax={loadProgress.total}
              aria-label={`模型加载进度 ${loadProgress.done}/${loadProgress.total}`}>
              <div className="h-full rounded-full bg-gradient-to-r from-[#7fb5a8] to-[#e8b44a] transition-[width] duration-200"
                style={{ width: `${(loadProgress.done / Math.max(1, loadProgress.total)) * 100}%` }} />
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#9db3a4]">
              模型来源：Quaternius、Mint 写实英雄树与 ambientCG 地面纹理，均为 CC0 许可；
              详情见设置里的「素材来源」。
            </p>
          </div>
        </div>
      )}

      {/* Top bar */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/45 to-transparent px-3 pt-safe pb-6 sm:px-4 ${photoMode ? "hidden" : ""}`}>
        <div className="pointer-events-none flex flex-wrap items-center gap-1.5 pt-2">
          <span className="rounded-full bg-black/45 px-3 py-1.5 text-sm font-semibold text-[#ffe9b0] backdrop-blur-sm" aria-label={`积分 ${save.points}`}>
            ⭐ {save.points}
          </span>
          <span className="rounded-full bg-black/45 px-3 py-1.5 text-sm text-white/95 backdrop-blur-sm" aria-label={`已钓获 ${save.totalCaught} 条，图鉴 ${unlockedCount}/${FISH.length}`}>
            🐟 {save.totalCaught} · 图鉴 {unlockedCount}/{FISH.length}
          </span>
          <span className="rounded-full bg-black/45 px-3 py-1.5 text-sm text-white/95 backdrop-blur-sm" aria-label={`生态观察 ${Object.keys(save.eco).length}/${ECO_ENTRIES.length}`}>
            🔭 {Object.keys(save.eco).length}/{ECO_ENTRIES.length}
          </span>
          <span className="rounded-full bg-black/45 px-3 py-1.5 text-sm text-white/95 backdrop-blur-sm" aria-label={`当前位置：${ui.spotName}，朝向${cardinal}`}>
            📍 {ui.spotName} · {cardinal}
          </span>
          <span className="rounded-full bg-black/35 px-2.5 py-1.5 text-xs text-white/75 backdrop-blur-sm" aria-label="游戏版本 V2.5.0 独立鱼模与钓具方案">
            V2.5.0
          </span>
          <span
            className="flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1.5 text-xs text-white/95 backdrop-blur-sm"
            aria-label={`风：吹向${CARDINALS[Math.round(((ui.heading + ui.windRelDeg) % 360) / 45) % 8]}，风速约 ${ui.windSpeed} 米每秒。箭头是相对你朝向的风向`}
            title="风向（箭头相对你的朝向）与风速：风会吹偏落点，重饵更抗风"
          >
            <span
              aria-hidden
              className="inline-block text-sm leading-none text-[#a8d8e8] transition-transform duration-500"
              style={{ transform: `rotate(${ui.windRelDeg}deg)` }}
            >
              ↑
            </span>
            <span aria-hidden className="flex items-end gap-[2px]">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`w-[3px] rounded-sm ${ui.windSpeed >= 1.2 + i * 1.3 ? "bg-[#a8d8e8]" : "bg-white/25"}`}
                  style={{ height: `${5 + i * 3}px` }}
                />
              ))}
            </span>
            {ui.windSpeed.toFixed(1)}m/s
          </span>
          {save.restedCasts > 0 && (
            <span className="rounded-full bg-[#7a4a1e]/80 px-2.5 py-1.5 text-xs text-[#ffe9c4] backdrop-blur-sm" aria-label={`篝火休息增益：还剩 ${save.restedCasts} 次抛竿`}>
              🔥×{save.restedCasts}
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <div className="pointer-events-auto flex overflow-hidden rounded-full bg-black/45 backdrop-blur-sm" role="group" aria-label="选择季节">
              {SEASON_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-label={`季节：${opt.label}季，${opt.desc}`}
                  aria-pressed={save.season === opt.id}
                  title={`${opt.label}季：${opt.desc}`}
                  className={`px-2.5 py-1.5 text-sm transition-colors ${save.season === opt.id ? "bg-[#a8d8a8] font-semibold text-[#14301c]" : "text-white/90"}`}
                  onClick={() => {
                    gameAudio.ensure(); gameAudio.uiClick();
                    updateSave((prev) => ({ ...prev, season: opt.id }));
                    setHint(`${opt.icon} ${opt.label}季：${opt.desc}`);
                  }}
                >
                  <span aria-hidden>{opt.icon}</span><span className="ml-1 hidden lg:inline">{opt.label}</span>
                </button>
              ))}
            </div>
            <div className="pointer-events-auto flex overflow-hidden rounded-full bg-black/45 backdrop-blur-sm" role="group" aria-label="选择时段">
              {TIME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-label={`时段：${opt.label}`}
                  aria-pressed={save.timeOfDay === opt.id}
                  className={`px-2.5 py-1.5 text-sm transition-colors ${save.timeOfDay === opt.id ? "bg-[var(--gold)] font-semibold text-[#3a2a08]" : "text-white/90"}`}
                  onClick={() => { gameAudio.ensure(); gameAudio.uiClick(); updateSave((s) => ({ ...s, timeOfDay: opt.id })); }}
                >
                  <span aria-hidden>{opt.icon}</span><span className="ml-1 hidden md:inline">{opt.label}</span>
                </button>
              ))}
            </div>
            <div className="pointer-events-auto flex overflow-hidden rounded-full bg-black/45 backdrop-blur-sm" role="group" aria-label="选择天气">
              {WEATHER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-label={`天气：${opt.label}`}
                  aria-pressed={save.weather === opt.id}
                  className={`px-2.5 py-1.5 text-sm transition-colors ${save.weather === opt.id ? "bg-[#7fb5a8] font-semibold text-[#0d2a24]" : "text-white/90"}`}
                  onClick={() => { gameAudio.ensure(); gameAudio.uiClick(); updateSave((s) => ({ ...s, weather: opt.id })); }}
                >
                  <span aria-hidden>{opt.icon}</span><span className="ml-1 hidden md:inline">{opt.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label={locked
                ? "视角已锁定，点击或按 Esc 释放"
                : lockSupported ? "锁定视角，移动鼠标转视角" : "拖动转视角模式已开启，按住左键或右键拖动画面"}
              aria-pressed={locked || (!lockSupported && lookMode === "drag")}
              className={`pointer-events-auto hidden rounded-full px-3 py-1.5 text-sm backdrop-blur-sm sm:block ${
                locked || (!lockSupported && lookMode === "drag")
                  ? "bg-[#a8d8a8] font-semibold text-[#14301c]"
                  : "bg-black/45 text-white"
              }`}
              onClick={requestLock}
            >
              {locked ? "🎯 已锁定 · Esc释放" : lockSupported ? "🎯 锁定视角" : "🖱️ 拖动转视角"}
            </button>
            <button type="button" aria-label="打开图鉴与任务" className="pointer-events-auto rounded-full bg-black/45 px-3 py-1.5 text-sm text-white backdrop-blur-sm" onClick={() => setPanel("dex")}>
              📖 图鉴
            </button>
            <button type="button" aria-label={save.muted ? "取消静音" : "静音"} className="pointer-events-auto rounded-full bg-black/45 px-3 py-1.5 text-sm text-white backdrop-blur-sm" onClick={() => { gameAudio.ensure(); updateSave((s) => ({ ...s, muted: !s.muted })); }}>
              {save.muted ? "🔇" : "🔊"}
            </button>
            <button
              type="button"
              aria-label="进入拍照模式，隐藏界面拍湖边风景"
              className="pointer-events-auto rounded-full bg-black/45 px-3 py-1.5 text-sm text-white backdrop-blur-sm"
              onClick={() => { gameAudio.ensure(); setPanel(null); setPhotoMode(true); }}
            >
              📷
            </button>
            <button type="button" aria-label="查看玩法帮助" className="pointer-events-auto rounded-full bg-black/45 px-3 py-1.5 text-sm text-white backdrop-blur-sm" onClick={() => setShowTutorial(true)}>
              ❓
            </button>
          </div>
        </div>
      </div>

      {/* Minimap: tap to open the big map and fast-travel */}
      <button
        type="button"
        aria-label="打开放大地图，点地图位置直接定位"
        className={`absolute right-3 top-44 z-10 block rounded-2xl p-0 shadow-lg ring-1 ring-white/25 sm:top-20 ${photoMode ? "hidden" : ""}`}
        onClick={openMap}
      >
        <canvas ref={minimapRef} width={236} height={232} className="block h-auto w-24 rounded-2xl sm:w-[118px]" aria-hidden />
        <span className="pointer-events-none absolute bottom-1 right-1 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] text-white">🗺️ 点开</span>
      </button>

      {/* Teleport fade */}
      <div
        className={`pointer-events-none absolute inset-0 z-30 bg-[#0d1a13] transition-opacity duration-200 ${teleportFade ? "opacity-100" : "opacity-0"}`}
        aria-hidden
      />

      {/* Big map overlay */}
      {mapOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 px-3 py-4 backdrop-blur-[2px]" role="dialog" aria-label="放大地图">
          <div className="catch-pop flex max-h-full w-full max-w-[min(94vw,620px)] flex-col rounded-3xl bg-[#1c2b21]/97 p-3 shadow-2xl sm:p-4">
            <div className="flex items-center gap-2 px-1 pb-2">
              <h2 className="font-display shrink-0 whitespace-nowrap text-base font-bold text-[#f4f1e6] sm:text-lg">🗺️ 水网地图</h2>
              <span className="text-[11px] leading-snug text-[#cfe0d2] sm:text-xs">
                {phase === "idle" ? "点任意位置直接定位，点水面落到最近岸边" : "正在钓鱼：只能看地图，先收竿再定位"}
              </span>
              <button
                type="button"
                aria-label="关闭地图"
                className="ml-auto min-h-11 shrink-0 rounded-full bg-white/12 px-4 py-2 text-sm font-semibold text-white"
                onClick={() => setMapOpen(false)}
              >
                ✕ 关闭
              </button>
            </div>
            <canvas
              ref={bigMapRef}
              width={760}
              height={760}
              className="h-auto w-full cursor-pointer rounded-2xl ring-1 ring-white/20"
              role="button"
              aria-label="地图画布：点击位置定位到那里，红叉表示不可定位"
              onPointerDown={onBigMapClick}
            />
            <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 pt-2 text-[11px] leading-relaxed text-[#cfe0d2]">
              <span>🟢 水草床</span><span>🪵 沉木</span><span>▲ 礁石/陡坎</span>
              <span>🪷 荷塘</span><span>🌾 芦苇根</span><span>🔵 深潭</span>
              <span>⚪ 钓点</span><span>🟡 当前钓点</span><span>➤ 你的位置</span>
              <span>贴结构边缘抛咬口好，抛进沉木/密草中心易挂底</span>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="pointer-events-none absolute inset-x-0 top-20 z-10 flex flex-col items-center gap-1.5 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast-in rounded-full px-4 py-1.5 text-sm font-medium shadow-lg backdrop-blur-sm ${
              t.kind === "reward" ? "bg-[#e8b44a]/95 text-[#3a2a08]"
              : t.kind === "warn" ? "bg-[#8a3b2a]/92 text-[#ffe4da]"
              : "bg-black/60 text-white"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* Animal observation note */}
      {observe && (
        <div className="pointer-events-none absolute inset-x-0 top-36 z-10 flex justify-center px-4 sm:top-auto sm:bottom-64" aria-live="polite">
          <p key={observe.id} className="toast-in rounded-full bg-[#1d3b2a]/88 px-4 py-1.5 text-sm text-[#e6f2e2] shadow-lg backdrop-blur-sm">
            🔭 {observe.text}
          </p>
        </div>
      )}

      {/* Bottom controls */}
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/55 via-black/28 to-transparent px-3 pb-safe pt-10 sm:px-4 ${photoMode ? "hidden" : ""}`}>
        <div className="mx-auto w-full max-w-4xl pb-2">
          {phase === "idle" && (
            <p className="mb-1.5 text-center text-sm font-medium text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] sm:mb-2 sm:text-[15px]" aria-live="polite">
              {hint}
            </p>
          )}

          {phase === "charging" && (
            <div className="mb-2" aria-label={`蓄力 ${Math.round(ui.charge * 100)}%`}>
              <div className="relative h-3.5 overflow-hidden rounded-full bg-black/55">
                <div className="absolute inset-y-0 left-[62%] w-[22%] bg-[#7fb5a8]/50" />
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7fb5a8] via-[#e8b44a] to-[#ff7a59]"
                  style={{ width: `${ui.charge * 100}%` }}
                />
              </div>
            </div>
          )}

          {phase === "reeling" && (
            <div className="mx-auto mb-2 max-w-md space-y-1.5" aria-hidden>
              <div className="relative h-2 overflow-hidden rounded-full bg-black/55">
                <div className="absolute inset-y-0 left-0 w-[7%] bg-[#5a7a8a]/70" />
                <div className="absolute inset-y-0 right-0 w-[12%] bg-[#c0392b]/70" />
                <div
                  className={`h-full rounded-full ${ui.tension > 88 ? "bg-[#ff5544]" : ui.tension < 10 ? "bg-[#8ab4c4]" : "bg-gradient-to-r from-[#7fb5a8] to-[#e8b44a]"}`}
                  style={{ width: `${ui.tension}%` }}
                />
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-black/55">
                <div className="h-full rounded-full bg-[#a8d8a8]" style={{ width: `${ui.progress}%` }} />
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-black/45" aria-hidden>
                <div className="h-full rounded-full bg-[#e8b44a]/85 transition-[width] duration-300" style={{ width: `${ui.stamina}%` }} />
              </div>
            </div>
          )}

          {phase === "idle" && ui.campDist < 4.6 && (
            <div className="mb-2 flex justify-center">
              <button
                type="button"
                aria-label="在篝火边烤鱼休息，接下来 3 次抛竿咬口更快、溜鱼更稳"
                className="pointer-events-auto rounded-full bg-[#7a4a1e]/92 px-5 py-2.5 text-sm font-semibold text-[#ffe9c4] shadow-lg backdrop-blur-sm"
                onClick={restAtCampfire}
              >
                🔥 篝火边烤鱼休息{save.restedCasts > 0 ? `（增益还剩 ${save.restedCasts} 次）` : ""}
              </button>
            </div>
          )}

          {/* Gear dock (V2.5.0): schemes + rod/line/bait on the main page.
              Replaces the old bait strip, virtual joystick and big cast
              button — move with left-click/WASD, cast with left long-press. */}
          <div
            className="pointer-events-auto mx-auto w-full max-w-4xl rounded-3xl bg-[#10231a]/72 p-2 shadow-2xl ring-1 ring-white/15 backdrop-blur-md sm:p-2.5"
            data-ui-control
            aria-label="钓具方案栏：切换方案或单换杆、线、饵"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
              <span className="text-sm font-semibold text-[#ffe9b0]" aria-hidden>🎣</span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-white/95 sm:text-sm" aria-label={`当前搭配：${dockRod.name}，${dockLine.name}，${dockBait?.name ?? ""}，总评 ${comboGrade} ${comboScore} 分，目标鱼 ${targetFish}`}>
                <strong className="font-semibold">{dockRod.name}</strong>
                <span className="text-white/60"> · </span>{dockLine.name}
                <span className="text-white/60"> · </span>{dockBait?.name}
                <span className="ml-2 rounded-full bg-[#e8b44a]/90 px-1.5 py-0.5 text-[11px] font-bold text-[#3a2a08]">{comboGrade} {comboScore}</span>
                <span className="ml-2 hidden text-white/75 md:inline">目标：{targetFish}</span>
                {gearLocked && <span className="ml-2 text-[#ffd9a8]">🔒 已抛竿，收竿后可换</span>}
              </span>
              <button
                type="button"
                aria-label={dockOpen ? "收起钓具方案栏" : "展开钓具方案栏"}
                aria-expanded={dockOpen}
                className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/90"
                onClick={() => setDockOpen((v) => !v)}
              >
                {dockOpen ? "收起 ⌄" : "钓具 ⌃"}
              </button>
            </div>
            {dockOpen && (
              <>
                <div className="mt-1.5 flex items-center gap-1 px-1" role="tablist" aria-label="钓具分类">
                  {([
                    ["preset", "方案"], ["rod", "杆"], ["line", "线"], ["bait", "饵"],
                  ] as const).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={gearTab === tab}
                      aria-label={`钓具分类：${label}`}
                      className={`rounded-full px-3.5 py-1 text-[13px] transition-colors sm:text-sm ${
                        gearTab === tab ? "bg-[#7fb5a8] font-semibold text-[#0d2a24]" : "bg-white/8 text-white/85 hover:bg-white/16"
                      }`}
                      onClick={() => { gameAudio.ensure(); gameAudio.uiClick(); setGearTab(tab); }}
                    >
                      {label}
                    </button>
                  ))}
                  <span className="ml-auto hidden min-w-0 truncate text-xs text-white/65 lg:block" title={comboAdvice(dockRod, dockLine, save.baitId)}>
                    {comboAdvice(dockRod, dockLine, save.baitId)}
                  </span>
                </div>
                <div className="mt-1.5 flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:gap-1.5" role="group" aria-label={gearTab === "preset" ? "选择钓具方案" : gearTab === "rod" ? "选择鱼竿" : gearTab === "line" ? "选择鱼线" : "选择鱼饵"}>
                  {gearTab === "preset" && (
                    <>
                      {save.gearPresets.map((preset) => {
                        const active = save.activePresetId === preset.id
                          && save.rodTypeId === preset.rodTypeId && save.lineId === preset.lineId && save.baitId === preset.baitId;
                        const fullyUnlocked = save.unlockedRodTypes.includes(preset.rodTypeId)
                          && save.unlockedLines.includes(preset.lineId) && save.unlockedBaits.includes(preset.baitId);
                        return (
                          <span key={preset.id} className="flex shrink-0 items-center">
                            <button
                              type="button"
                              aria-label={`方案：${preset.name}，${rodType(preset.rodTypeId).name}，${lineType(preset.lineId).name}，${BAITS.find((b) => b.id === preset.baitId)?.name}${fullyUnlocked ? "" : "，含未解锁钓具"}`}
                              aria-pressed={active}
                              title={`${rodType(preset.rodTypeId).name} · ${lineType(preset.lineId).name} · ${BAITS.find((b) => b.id === preset.baitId)?.name}`}
                              className={dockChip(active, !fullyUnlocked)}
                              onClick={() => applyPreset(preset)}
                            >
                              {preset.name}{!fullyUnlocked && <span aria-hidden> 🔒</span>}
                            </button>
                            {preset.custom && (
                              <button
                                type="button"
                                aria-label={`删除方案：${preset.name}`}
                                className="ml-0.5 shrink-0 rounded-full bg-white/10 px-1.5 py-1 text-[11px] text-white/80"
                                onClick={() => deletePreset(preset)}
                              >
                                ✕
                              </button>
                            )}
                          </span>
                        );
                      })}
                      <button
                        type="button"
                        aria-label="把当前杆线饵搭配保存为一套新方案"
                        className="pointer-events-auto shrink-0 rounded-full border border-dashed border-white/40 px-3 py-1.5 text-[13px] text-white/90 sm:text-sm"
                        onClick={saveCurrentPreset}
                      >
                        ＋ 保存当前搭配
                      </button>
                    </>
                  )}
                  {gearTab === "rod" && ROD_TYPES.map((rod) => {
                    const unlocked = save.unlockedRodTypes.includes(rod.id);
                    const selected = save.rodTypeId === rod.id;
                    return (
                      <button
                        key={rod.id}
                        type="button"
                        aria-label={unlocked ? `鱼竿：${rod.name}，${rod.lengthM} 米 ${rod.hardness} ${rod.action}，${rod.desc}` : `鱼竿：${rod.name}，需 ${rod.cost} 积分解锁`}
                        aria-pressed={selected}
                        title={unlocked ? rod.desc : `${rod.cost} 积分解锁 · ${rod.desc}`}
                        className={dockChip(selected, !unlocked)}
                        onClick={() => {
                          if (gearLocked) { toast("已抛竿，先收竿再换杆", "warn"); return; }
                          if (unlocked) { if (applyGear({ rodTypeId: rod.id })) setHint(`${rod.name} ${rod.lengthM}m ${rod.hardness} ${rod.action}：${rod.desc}`); }
                          else if (save.points >= rod.cost) {
                            updateSave((prev) => ({ ...prev, points: prev.points - rod.cost, unlockedRodTypes: [...prev.unlockedRodTypes, rod.id], rodTypeId: rod.id, activePresetId: null }));
                            toast(`解锁鱼竿：${rod.name}`, "reward"); gameAudio.reward();
                          } else toast(`${rod.name}需要 ${rod.cost} 积分，你有 ${save.points} 分`, "warn");
                        }}
                      >
                        {rod.name}<span className="text-[11px] opacity-75">{rod.hardness}·{rod.lengthM}m</span>
                        {!unlocked && <span className="text-xs">🔒{rod.cost}</span>}
                      </button>
                    );
                  })}
                  {gearTab === "line" && LINE_TYPES.map((line) => {
                    const unlocked = save.unlockedLines.includes(line.id);
                    const selected = save.lineId === line.id;
                    return (
                      <button
                        key={line.id}
                        type="button"
                        aria-label={unlocked ? `鱼线：${line.name}，${line.desc}` : `鱼线：${line.name}，需 ${line.cost} 积分解锁`}
                        aria-pressed={selected}
                        title={unlocked ? line.desc : `${line.cost} 积分解锁 · ${line.desc}`}
                        className={dockChip(selected, !unlocked)}
                        onClick={() => {
                          if (gearLocked) { toast("已抛竿，先收竿再换线", "warn"); return; }
                          if (unlocked) { if (applyGear({ lineId: line.id })) setHint(`${line.name}：${line.desc}`); }
                          else if (save.points >= line.cost) {
                            updateSave((prev) => ({ ...prev, points: prev.points - line.cost, unlockedLines: [...prev.unlockedLines, line.id], lineId: line.id, activePresetId: null }));
                            toast(`解锁鱼线：${line.name}`, "reward"); gameAudio.reward();
                          } else toast(`${line.name}需要 ${line.cost} 积分，你有 ${save.points} 分`, "warn");
                        }}
                      >
                        {line.name}
                        {!unlocked && <span className="text-xs">🔒{line.cost}</span>}
                      </button>
                    );
                  })}
                  {gearTab === "bait" && BAITS.map((bait) => {
                    const unlocked = save.unlockedBaits.includes(bait.id);
                    const selected = save.baitId === bait.id;
                    return (
                      <button
                        key={bait.id}
                        type="button"
                        aria-label={unlocked ? `鱼饵：${bait.name}，${bait.layer}，${bait.desc}` : `鱼饵：${bait.name}，需 ${bait.cost} 积分解锁`}
                        aria-pressed={selected}
                        title={unlocked ? `${bait.layer} · ${BAIT_PHYSICS[bait.id].label}` : `${bait.cost} 积分解锁`}
                        className={dockChip(selected, !unlocked)}
                        onClick={() => {
                          if (gearLocked) { toast("已抛竿，先收竿再换饵", "warn"); return; }
                          gameAudio.ensure();
                          if (unlocked) { if (applyGear({ baitId: bait.id })) setHint(`${bait.name}（${bait.layer}）：${bait.desc}`); }
                          else if (save.points >= bait.cost) {
                            updateSave((prev) => ({ ...prev, points: prev.points - bait.cost, unlockedBaits: [...prev.unlockedBaits, bait.id], baitId: bait.id, activePresetId: null }));
                            toast(`解锁鱼饵：${bait.name}`, "reward"); gameAudio.reward();
                          } else toast(`${bait.name}需要 ${bait.cost} 积分，你有 ${save.points} 分`, "warn");
                        }}
                      >
                        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: bait.color }} aria-hidden />
                        {bait.name}<span className="text-[11px] opacity-75">{bait.layer}</span>
                        {!unlocked && <span className="text-xs">🔒{bait.cost}</span>}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          <p className="mt-1.5 hidden text-center text-xs text-white/75 sm:block">
            左键点地面移动 · 右键拖动转视角 · 水边长按左键蓄力抛竿 · 看浮漂下沉与鱼线绷直时左键提竿 · 溜鱼按住左键收线、左右滑鼠标控竿 · WASD/空格辅助 · E 观察动物
          </p>
        </div>
      </div>

      {/* Caught modal */}
      {caught && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]">
          <div className="catch-pop w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 text-center shadow-2xl">
            <p className="text-sm text-[var(--dim)]">
              钓获！
              {save.collection[caught.species.id] ? "" : " · 图鉴新解锁 🎉"}
            </p>
            <FishPreview speciesId={caught.species.id} speciesName={caught.species.name} />
            <h2 className="font-display text-3xl font-bold text-[var(--text)]">{caught.species.name}</h2>
            <p className="mt-1 text-base text-[var(--dim)]" aria-label={`稀有度 ${caught.species.rarityLabel}`}>
              {"★".repeat(caught.species.rarity)}{"☆".repeat(5 - caught.species.rarity)} {caught.species.rarityLabel}
            </p>
            <div className="mx-auto mt-3 grid max-w-xs grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-black/5 px-3 py-2 dark:bg-white/10">
                <p className="text-xs text-[var(--dim)]">重量</p>
                <p className="text-lg font-bold text-[var(--text)]">{caught.weightKg.toFixed(2)} kg</p>
              </div>
              <div className="rounded-2xl bg-black/5 px-3 py-2 dark:bg-white/10">
                <p className="text-xs text-[var(--dim)]">长度</p>
                <p className="text-lg font-bold text-[var(--text)]">{caught.lengthCm} cm</p>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{caught.species.intro}</p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className="min-h-12 flex-1 rounded-2xl bg-[var(--accent)] text-base font-bold text-[var(--on-accent)]"
                onClick={() => resolveCatch(false)}
              >
                🧺 收入鱼篓
              </button>
              <button
                type="button"
                className="min-h-12 flex-1 rounded-2xl border-2 border-[var(--accent)] text-base font-bold text-[var(--text)]"
                onClick={() => resolveCatch(true)}
              >
                🌊 放生（积分+50%）
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tutorial / help */}
      {showTutorial && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 px-4 backdrop-blur-[2px]">
          <div className="catch-pop max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-[var(--surface)] p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[var(--text)]">🌲 森林湖边钓鱼指南 <span className="text-sm font-normal text-[var(--dim)]">V2.5.0 独立鱼模 · 钓具方案</span></h2>
            <ol className="mt-4 space-y-3 text-[15px] leading-relaxed text-[var(--text)]">
              <li><strong>1. 第一人称探索</strong>：<strong>左键点击地面</strong>人物就自动走过去（金色圆圈是落点，会绕开树木岩石、不到深水，点水面走到最近岸边）；<strong>按住右键拖动</strong>转视角。WASD/方向键与 Shift 小跑是辅助，按下立即接管。手机：点地面移动、拖动转头。双手握着鱼竿一直在画面右下，鱼线垂着浮漂。</li>
              <li><strong>2. 水网与钓点</strong>：主湖连着入湖溪流（上游浅滩、瀑布潭、溪口深潭）、湿地芦苇荡、出水口小河和东边林间池塘，木桥小径串联。钓点有溪流入口、湿地边、芦苇湾、荷塘、礁石滩、深水栈道、沉木湾、溪流深潭、出水口、林间池塘，冬季栈道边还有冰钓口。<strong>点右上角小地图放大，点地图任意位置直接定位</strong>（点水面落最近岸边）；钓鱼中打开地图只能看，先收竿再定位。</li>
              <li><strong>3. 看水下结构选落点</strong>：水清，能看清水草床（稀疏/中等/茂密）、沉木、礁石、碎石、泥底沙底、深浅陡坎、荷叶茎、芦苇根和栈道木桩。鲈鱼鳜鱼守沉木礁石、鲫鱼鲤鱼近水草、草鱼近荷塘、鲶鱼在深潭泥底、白条在浅滩。贴着结构<strong>边缘</strong>抛咬口最好；抛进沉木、密草、礁石中心可能挂底——鱼线绷紧抖动后会脱钩断线，没有文字提示，看线判断。图鉴标注每种鱼的栖息偏好。</li>
              <li><strong>4. 钓具方案栏</strong>：主页面下方就是钓具栏——「方案」一键切换台钓/路亚/溪流等整套搭配（也能把当前搭配保存成自己的方案），「杆/线/饵」分类单换，栏上显示当前搭配总评与目标鱼。抛竿后钓具锁定，收竿后才能换。下方没有方向键和大按钮：移动靠左键点击地面或 WASD，抛竿靠水边长按左键。</li>
              <li><strong>5. 蓄力抛竿</strong>：走到水边面对湖水，<strong>长按左键</strong>（超过约 0.35 秒，出现金色蓄力环）进入蓄力，鱼竿弯起，松开抛竿；短按只移动/交互，不会误抛。蓄力时可按住右键微调方向（蓄力保持）。空格也能蓄力。抛得越远，鱼越大、越稀有。</li>
              <li>
                <strong>5. 看鱼线判断</strong>：没有文字提示，只看浮漂、鱼线和竿尖。
                <span className="mt-2 grid grid-cols-3 gap-2 text-center text-xs text-[var(--dim)]">
                  <span className="rounded-xl bg-black/5 px-1 py-2 dark:bg-white/10">
                    <svg viewBox="0 0 80 44" className="mx-auto h-11 w-full" aria-hidden>
                      <path d="M6 6 Q40 38 66 30" fill="none" stroke="#7fb5a8" strokeWidth="2.5" />
                      <circle cx="68" cy="30" r="4" fill="#e8573a" />
                      <path d="M4 38 H76" stroke="#4a8a8a" strokeWidth="2" strokeDasharray="4 3" />
                    </svg>
                    等待：线垂弧
                  </span>
                  <span className="rounded-xl bg-black/5 px-1 py-2 dark:bg-white/10">
                    <svg viewBox="0 0 80 44" className="mx-auto h-11 w-full" aria-hidden>
                      <path d="M6 6 Q40 28 66 33" fill="none" stroke="#e8b44a" strokeWidth="2.5" />
                      <circle cx="68" cy="34" r="4" fill="#e8573a" />
                      <ellipse cx="68" cy="39" rx="9" ry="2.5" fill="none" stroke="#4a8a8a" strokeWidth="1.6" />
                    </svg>
                    试探：浮漂轻点
                  </span>
                  <span className="rounded-xl bg-black/5 px-1 py-2 dark:bg-white/10">
                    <svg viewBox="0 0 80 44" className="mx-auto h-11 w-full" aria-hidden>
                      <path d="M6 4 L64 34" fill="none" stroke="#ff7a59" strokeWidth="3" />
                      <circle cx="66" cy="36" r="4" fill="#e8573a" />
                      <ellipse cx="66" cy="40" rx="13" ry="3" fill="none" stroke="#4a8a8a" strokeWidth="1.8" />
                    </svg>
                    咬钩：线绷直下沉
                  </span>
                </span>
                鱼试探时浮漂只轻点、鱼线微微抖，别急；浮漂明显下沉斜拉、鱼线瞬间绷直持续抖、竿尖被压弯时，立刻<strong>左键提竿</strong>。太早惊鱼、太晚脱钩。
              </li>
              <li><strong>6. 溜鱼挣扎</strong>：每种鱼挣扎方式不同，全靠看竿弯、线抖和水花判断，没有文字提示。<strong>爆冲/钻底/近岸最后一冲</strong>（竿尖被猛地压下、线绷到发抖、水花大或鱼影沉下去）：<strong>松线</strong>让它冲，硬拉必断。<strong>跃水洗鳃/翻滚</strong>（鱼跳出水面摇头、侧身翻滚）：<strong>稳住收线</strong>别松，松线就脱钩。<strong>横冲/绕桩钻草</strong>（鱼往一侧窜、竿向侧弯）：<strong>左右滑鼠标或 A/D 把竿带向它冲的方向</strong>牵引，反着拉会被它钻进沉木水草挂底。下方三条细条依次是张力、收线进度、鱼的体力（金色）——体力耗尽它就老实了，大鱼接近岸边还会最后一冲。应对对了体力掉得快，应对错了断线、脱钩或挂底。</li>
              <li><strong>7. 风与水流</strong>：顶部风向标箭头是相对你朝向的风向，格子是风速。风会把饵吹偏——看草木摆动幅度、落叶飘向和浮漂漂移也能判断。轻饵（面包屑）最怕风，重饵（拟饵/玉米）抗风；雨天落点更散。溪流里浮漂会被水流带向下游，<strong>抛在目标结构的上游、上风侧</strong>，让饵漂进鱼嘴边；漂进沉木密草中心会挂底。</li>
              <li><strong>8. 竿线饵搭配</strong>：钓具页选<strong>竿</strong>（9 款：UL 微物到 H 大物，硬度×快/中/慢调性）、<strong>线</strong>（13 款：0.4–3.0 号 × 尼龙/碳线/PE，细线隐蔽、碳线隐形、PE 拉力无敌无延展）、<strong>饵</strong>（13 种：红虫面饵螺肉活虾小鱼亮片米诺软虫飞蝇…重量抗风、大小配鱼嘴、腥味招底栖、水层对口）。搭配不当就咬口差、抛不准或断线；图鉴里每种鱼都标了推荐搭配。设置里可切<strong>休闲/标准/硬核</strong>难度（默认标准）。</li>
              <li><strong>9. 观察动物</strong>：鹿群在东边林间空地，野兔、松鼠、鸟群、苍鹭、野鸭、青蛙、晒背的锦龟、林边的赤狐、枝头的仓鸮都在活动。<strong>只有动物真正进入你的视野、持续看见约半秒</strong>，观察提示和生态图鉴才记录——提示出现时动物就在画面里，小地图还会短暂标出金色方向点。点击可见的动物或准星对准按 E 也能互动。</li>
              <li><strong>10. 四季与生态</strong>：右上角可切换<strong>春夏秋冬、时段、天气（含雾）</strong>，季节和时段也会缓慢自动轮换（设置里可关、可调速）。春季溪流涨水野花开、夏季荷花蜻蜓多、秋季落叶满溪、冬季湖面薄冰可去栈道冰洞冰钓。鹿群、野兔、松鼠、鸟群、野鸭、锦龟、赤狐、仓鸮都有自己的作息：清晨鸟鸣、雨天蛙鸣、夜里猫头鹰、冬季苍鹭和乌龟不见踪影。真正看见动物才记入<strong>生态观察图鉴</strong>；水下鱼影越密，咬口越快。</li>
              <li><strong>视角</strong>：<strong>右键拖动转视角</strong>始终可用；支持指针锁定时可点「锁定视角」用鼠标直接转，不支持时按钮就是「拖动转视角」，按住左键或右键拖动画面即可，不会报错。</li>
              <li><strong>营地</strong>：出生点空地有篝火和一只橘猫，走近点「篝火边烤鱼休息」，接下来 3 次抛竿咬口更快、溜鱼更稳，还会用你钓到的鱼做出一道料理记进图鉴的烹饪图谱；夜里抬头能看到银河。</li>
              <li><strong>拍照与鱼王墙</strong>：右上角 📷 进入拍照模式（隐藏界面、拖动取景、拍下保存）；图鉴顶部有鱼王墙，按最大重量接近鱼种上限的程度排名。</li>
              <li><strong>画质</strong>：电脑与手机分开预算，近处渲染更细、远处只保留形状；设置里能看到本机平台、目标帧率与实时性能。</li>
              <li><strong>小贴士</strong>：黄昏鲈鱼活跃、夜里鲶鱼出没、雨天水略浑但鱼口更好、冬季薄冰下结构隐约可见、虹鳟相对活跃。图鉴标注每种鱼的季节、栖息与搭配偏好；设置里可调难度、画质与生态流转。</li>
            </ol>
            <button
              type="button"
              className="mt-5 min-h-12 w-full rounded-2xl bg-[var(--accent)] text-base font-bold text-[var(--on-accent)]"
              onClick={() => {
                gameAudio.ensure();
                setShowTutorial(false);
                updateSave((s) => ({ ...s, tutorialSeen: true }));
              }}
            >
              走进森林 🎣
            </button>
          </div>
        </div>
      )}

      {/* Photo mode bar (V2.4.0): HUD hidden, drag to frame the shot */}
      {photoMode && !photoUrl && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-center gap-3 px-4 pb-safe pt-4">
          <div className="mb-3 flex items-center gap-3">
            <button
              type="button"
              aria-label="退出拍照模式"
              className="rounded-full bg-black/55 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm"
              onClick={() => setPhotoMode(false)}
            >
              ✕ 退出
            </button>
            <button
              type="button"
              aria-label="拍下当前画面"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-2xl shadow-xl ring-4 ring-white/40"
              onClick={takePhoto}
            >
              📷
            </button>
            <span className="rounded-full bg-black/45 px-3 py-2 text-xs text-white/90 backdrop-blur-sm">
              拖动画面取景{save.photos > 0 ? ` · 已拍 ${save.photos} 张` : ""}
            </span>
          </div>
        </div>
      )}
      {photoUrl && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-[2px]" role="dialog" aria-label="照片预览">
          <div className="catch-pop flex max-h-full w-full max-w-2xl flex-col items-center">
            <img src={photoUrl} alt="刚拍下的森林湖边照片" className="max-h-[68dvh] w-auto rounded-2xl shadow-2xl ring-1 ring-white/30" />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <a
                href={photoUrl}
                download={`forest-fishing-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`}
                aria-label="保存这张照片到设备"
                className="rounded-full bg-[#e8b44a] px-5 py-2.5 text-sm font-bold text-[#3a2a08]"
              >
                💾 保存照片
              </a>
              <button
                type="button"
                aria-label="再拍一张"
                className="rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm"
                onClick={() => setPhotoUrl(null)}
              >
                再拍一张
              </button>
              <button
                type="button"
                aria-label="关闭照片预览并退出拍照模式"
                className="rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm"
                onClick={() => { setPhotoUrl(null); setPhotoMode(false); }}
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Panels */}
      {panel && (
        <div className="absolute inset-0 z-20 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center" role="dialog" aria-label="图鉴与任务面板">
          <div className="catch-pop flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-[var(--surface)] shadow-2xl sm:rounded-3xl">
            <div className="flex flex-wrap items-center gap-1.5 px-4 pt-4">
              {([
                ["dex", "📖 鱼图鉴"], ["eco", "🔭 生态"], ["tasks", "🎯 任务"], ["achievements", "🏅 成就"], ["gear", "🎣 钓具"], ["settings", "⚙️ 设置"],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`打开${label}`}
                  aria-pressed={panel === id}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-sm ${panel === id ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]" : "bg-black/5 text-[var(--text)] dark:bg-white/10"}`}
                  onClick={() => setPanel(id)}
                >
                  {label}
                </button>
              ))}
              <button type="button" aria-label="关闭面板" className="ml-auto shrink-0 rounded-full bg-black/5 px-3.5 py-2 text-sm text-[var(--text)] dark:bg-white/10" onClick={() => setPanel(null)}>
                ✕ 关闭
              </button>
            </div>

            <div className="overflow-y-auto px-4 pb-6 pt-3">
              {panel === "dex" && (
                <>
                  <p className="text-sm text-[var(--dim)]">
                    已解锁 {unlockedCount}/{FISH.length} 种 · 累计钓获 {save.totalCaught} 条 · 放生 {save.totalReleased} 条 · 完美提竿 {save.perfectHooks} 次
                  </p>
                  {(() => {
                    const kings = FISH
                      .filter((f) => save.collection[f.id])
                      .map((f) => ({ fish: f, entry: save.collection[f.id]! }))
                      .sort((a, b) => b.entry.maxWeight / b.fish.weightKg[1]
                        - a.entry.maxWeight / a.fish.weightKg[1])
                      .slice(0, 3);
                    if (!kings.length) return null;
                    return (
                      <div className="mt-3 rounded-2xl bg-[#e8b44a]/15 px-4 py-3">
                        <h3 className="font-display text-base font-bold text-[var(--text)]">👑 鱼王墙</h3>
                        <div className="mt-2 grid grid-cols-3 gap-2">
                          {kings.map(({ fish, entry }, i) => (
                            <div key={fish.id} className="rounded-xl bg-black/5 px-2.5 py-2 text-center dark:bg-white/10">
                              <p className="text-lg" aria-hidden>{["🥇", "🥈", "🥉"][i]}</p>
                              <FishArt fish={fish} className="mx-auto w-full max-w-[110px]" />
                              <p className="text-sm font-bold text-[var(--text)]">{fish.name}</p>
                              <p className="text-xs text-[var(--dim)]">
                                最大 {entry.maxWeight.toFixed(2)} kg
                                {entry.maxWeight >= fish.weightKg[1] * 0.92 ? " · 接近鱼王！" : ""}
                              </p>
                            </div>
                          ))}
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--dim)]">按「最大重量 ÷ 该鱼种上限」排名，越接近上限越是鱼王。</p>
                      </div>
                    );
                  })()}
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {FISH.map((fish) => {
                      const entry = save.collection[fish.id];
                      return (
                        <div key={fish.id} className={`rounded-2xl p-3 ${entry ? "bg-black/5 dark:bg-white/10" : "bg-black/[0.03] dark:bg-white/5"}`}>
                          <FishArt fish={fish} locked={!entry} className="w-full" />
                          <p className="font-display mt-1 text-base font-bold text-[var(--text)]">
                            {entry ? fish.name : "？？？"}
                          </p>
                          <p className="text-xs text-[var(--dim)]">
                            {"★".repeat(fish.rarity)}{"☆".repeat(5 - fish.rarity)} {fish.rarityLabel}
                          </p>
                          <p className="mt-1 text-xs text-[var(--dim)]">
                            季节偏好：{SEASON_OPTIONS.map((opt) => `${opt.icon}${fish.seasonWeights[opt.id] >= 1.35 ? "旺" : fish.seasonWeights[opt.id] >= 0.95 ? "平" : "淡"}`).join(" ")}
                          </p>
                          <p className="mt-1 text-xs text-[var(--dim)]">栖息：{fish.habitatLabel}</p>
                          <p className="mt-1 text-xs text-[var(--dim)]">搭配：{speciesGearAdvice(fish)}</p>
                          {entry ? (
                            <p className="mt-1 text-xs text-[var(--dim)]">钓获 {entry.count} 条 · 最大 {entry.maxWeight.toFixed(2)} kg</p>
                          ) : (
                            <p className="mt-1 text-xs text-[var(--dim)]">尚未钓到，换个鱼饵/季节试试</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {panel === "dex" && (
                <div className="mt-4">
                  <h3 className="font-display text-lg font-bold text-[var(--text)]">
                    🍳 篝火烹饪图谱 {Object.keys(save.cooked).length}/{FISH.length}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    在出生点篝火边烤鱼休息，会用你钓到的鱼做出一道料理并记进图谱；做出 4 种解锁「篝火大厨」。
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {FISH.map((fish) => {
                      const times = save.cooked[fish.id] ?? 0;
                      const recipe = RECIPES[fish.id];
                      return (
                        <div key={fish.id} className={`rounded-2xl px-4 py-3 ${times ? "bg-[#e8b44a]/15" : "bg-black/[0.03] opacity-75 dark:bg-white/5"}`}>
                          <p className="text-[15px] font-bold text-[var(--text)]">
                            {times ? "🍳" : "🔒"} {times ? recipe?.dish : "尚未做出"}
                            {times > 0 && <span className="ml-2 text-xs font-normal text-[var(--dim)]">做过 {times} 次</span>}
                          </p>
                          <p className="mt-0.5 text-sm text-[var(--dim)]">
                            {times ? `${fish.name} · ${recipe?.desc}` : `钓到${fish.name}后去篝火边试试`}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {panel === "eco" && (
                <>
                  <p className="text-sm text-[var(--dim)]">
                    已记录 {Object.keys(save.eco).length}/{ECO_ENTRIES.length} 条 · 当前{SEASON_OPTIONS.find((o) => o.id === save.season)?.label}季
                    {TIME_OPTIONS.find((o) => o.id === save.timeOfDay)?.label} ·
                    {WEATHER_OPTIONS.find((o) => o.id === save.weather)?.label}
                    。动物真正进入视野并持续看见约半秒才记录，提示出现时动物就在画面里；亲历季节景象也会记录。
                  </p>
                  {(["动物", "昆虫与水生", "四季景象"] as const).map((group) => (
                    <div key={group} className="mt-4">
                      <h3 className="font-display text-lg font-bold text-[var(--text)]">{group}</h3>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {ECO_ENTRIES.filter((entry) => entry.group === group).map((entry) => {
                          const count = save.eco[entry.id] ?? 0;
                          return (
                            <div key={entry.id} className={`rounded-2xl px-4 py-3 ${count ? "bg-black/5 dark:bg-white/10" : "bg-black/[0.03] opacity-75 dark:bg-white/5"}`}>
                              <p className="text-[15px] font-bold text-[var(--text)]">
                                <span aria-hidden>{count ? entry.icon : "❔"}</span> {count ? entry.name : "尚未记录"}
                                {count > 0 && <span className="ml-2 text-xs font-normal text-[var(--dim)]">目击 {count} 次</span>}
                              </p>
                              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                                {count ? entry.intro : `线索：${entry.hint}`}
                              </p>
                              {count > 0 && <p className="mt-1 text-xs text-[var(--dim)]">观察提示：{entry.hint}</p>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </>
              )}

              {panel === "tasks" && (
                <div className="space-y-4">
                  {([
                    ["今日小任务", dailyTasks],
                    ["本周小任务", weeklyTasks],
                  ] as const).map(([title, tasks]) => (
                    <div key={title}>
                      <h3 className="font-display text-lg font-bold text-[var(--text)]">{title}</h3>
                      <div className="mt-2 space-y-2">
                        {tasks.map((task) => {
                          const progress = Math.min(task.target, save.tasks.progress[task.id] ?? 0);
                          const claimed = save.tasks.claimed.includes(task.id);
                          const done = progress >= task.target;
                          return (
                            <div key={task.id} className="flex items-center gap-3 rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                              <div className="min-w-0 flex-1">
                                <p className="text-[15px] font-medium text-[var(--text)]">{task.name}</p>
                                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                                  <div className="h-full rounded-full bg-[#7fb5a8]" style={{ width: `${(progress / task.target) * 100}%` }} />
                                </div>
                                <p className="mt-1 text-xs text-[var(--dim)]">{progress}/{task.target} · 奖励 {task.reward} 积分</p>
                              </div>
                              <button
                                type="button"
                                aria-label={claimed ? `任务「${task.name}」奖励已领取` : `领取任务「${task.name}」的 ${task.reward} 积分奖励`}
                                disabled={!done || claimed}
                                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                                  claimed ? "bg-black/10 text-[var(--dim)] dark:bg-white/10"
                                  : done ? "bg-[#e8b44a] text-[#3a2a08]"
                                  : "bg-black/10 text-[var(--dim)] dark:bg-white/10"
                                }`}
                                onClick={() => {
                                  updateSave((s) => ({
                                    ...s,
                                    points: s.points + task.reward,
                                    tasks: { ...s.tasks, claimed: [...s.tasks.claimed, task.id] },
                                  }));
                                  toast(`任务完成，+${task.reward} 积分`, "reward");
                                  gameAudio.reward();
                                }}
                              >
                                {claimed ? "已领取" : done ? "领取" : "进行中"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  <p className="text-sm text-[var(--dim)]">休闲任务没有惩罚，慢慢钓就好；每日与每周自动刷新。</p>
                </div>
              )}

              {panel === "achievements" && (
                <>
                <p className="mb-3 text-sm text-[var(--dim)]">
                  🏅 成就墙 {save.achievements.length}/{ACHIEVEMENTS.length} · 累计钓获 {save.totalCaught} 条 ·
                  图鉴 {unlockedCount}/{FISH.length} · 生态 {Object.keys(save.eco).length}/{ECO_ENTRIES.length} ·
                  料理 {Object.keys(save.cooked).length}/{FISH.length} · 照片 {save.photos} 张
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ACHIEVEMENTS.map((ach) => {
                    const unlocked = save.achievements.includes(ach.id);
                    return (
                      <div key={ach.id} className={`rounded-2xl px-4 py-3 ${unlocked ? "bg-[#e8b44a]/20" : "bg-black/5 dark:bg-white/10"}`}>
                        <p className="text-[15px] font-bold text-[var(--text)]">{unlocked ? "🏅" : "🔒"} {ach.name}</p>
                        <p className="mt-0.5 text-sm text-[var(--dim)]">{ach.desc} · 奖励 {ach.reward} 积分</p>
                      </div>
                    );
                  })}
                </div>
                </>
              )}

              {panel === "gear" && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#1d3b2a]/10 px-4 py-3 dark:bg-white/10">
                    <p className="font-display text-base font-bold text-[var(--text)]">
                      当前搭配：{rodType(save.rodTypeId).name} · {lineType(save.lineId).name}（{lineType(save.lineId).gauge} {lineType(save.lineId).material}）· {BAITS.find((b) => b.id === save.baitId)?.name}
                      <span className="ml-2 text-sm font-normal text-[var(--dim)]">{difficultyParams(save.difficulty).label}难度</span>
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                      {comboAdvice(rodType(save.rodTypeId), lineType(save.lineId), save.baitId)}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-[var(--dim)] sm:grid-cols-4">
                      {([
                        ["抛投距离", rodType(save.rodTypeId).castMul],
                        ["落点精度", rodType(save.rodTypeId).accuracy * Math.sqrt(BAIT_PHYSICS[save.baitId].weightG / 8)],
                        ["隐蔽性", lineType(save.lineId).stealth],
                        ["拉力控鱼", rodType(save.rodTypeId).power * lineType(save.lineId).strength],
                      ] as const).map(([label, value]) => (
                        <span key={label}>
                          {label}
                          <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                            <span className="block h-full rounded-full bg-[#7fb5a8]" style={{ width: `${Math.min(100, value * 62)}%` }} />
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[var(--text)]">钓竿（{ROD_TYPES.length} 款 · 长度 · 硬度 UL–H · 调性）</h3>
                    <div className="mt-2 space-y-2">
                      {ROD_TYPES.map((rod) => {
                        const unlocked = save.unlockedRodTypes.includes(rod.id);
                        const selected = save.rodTypeId === rod.id;
                        return (
                          <div key={rod.id} className="flex items-center gap-3 rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-[var(--text)]">{rod.name} <span className="text-sm font-normal text-[var(--dim)]">{rod.lengthM}m · {rod.hardness} 硬度 · {rod.action}</span></p>
                              <p className="text-sm text-[var(--dim)]">{rod.desc}</p>
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                aria-label={`使用钓竿${rod.name}`}
                                aria-pressed={selected}
                                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${selected ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                                onClick={() => updateSave((prev) => ({ ...prev, rodTypeId: rod.id }))}
                              >
                                {selected ? "使用中" : "使用"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`用 ${rod.cost} 积分解锁钓竿${rod.name}`}
                                className="shrink-0 rounded-full bg-[#e8b44a] px-4 py-2 text-sm font-semibold text-[#3a2a08] disabled:opacity-50"
                                disabled={save.points < rod.cost}
                                onClick={() => {
                                  updateSave((prev) => ({ ...prev, points: prev.points - rod.cost, unlockedRodTypes: [...prev.unlockedRodTypes, rod.id], rodTypeId: rod.id }));
                                  toast(`解锁钓竿：${rod.name}`, "reward");
                                  gameAudio.reward();
                                }}
                              >
                                🔒 {rod.cost} 分解锁
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[var(--text)]">鱼线（{LINE_TYPES.length} 款 · 号数 · 尼龙/碳线/PE）</h3>
                    <div className="mt-2 space-y-2">
                      {LINE_TYPES.map((line) => {
                        const unlocked = save.unlockedLines.includes(line.id);
                        const selected = save.lineId === line.id;
                        return (
                          <div key={line.id} className="flex items-center gap-3 rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-[var(--text)]">{line.name} <span className="text-sm font-normal text-[var(--dim)]">{line.gauge} · {line.material}</span></p>
                              <p className="text-sm text-[var(--dim)]">{line.desc}</p>
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                aria-label={`使用鱼线${line.name}`}
                                aria-pressed={selected}
                                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${selected ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                                onClick={() => updateSave((prev) => ({ ...prev, lineId: line.id }))}
                              >
                                {selected ? "使用中" : "使用"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`用 ${line.cost} 积分解锁鱼线${line.name}`}
                                className="shrink-0 rounded-full bg-[#e8b44a] px-4 py-2 text-sm font-semibold text-[#3a2a08] disabled:opacity-50"
                                disabled={save.points < line.cost}
                                onClick={() => {
                                  updateSave((prev) => ({ ...prev, points: prev.points - line.cost, unlockedLines: [...prev.unlockedLines, line.id], lineId: line.id }));
                                  toast(`解锁鱼线：${line.name}`, "reward");
                                  gameAudio.reward();
                                }}
                              >
                                🔒 {line.cost} 分解锁
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[var(--text)]">鱼饵（{BAITS.length} 种 · 当前积分 ⭐ {save.points}）</h3>
                    <div className="mt-2 space-y-2">
                      {BAITS.map((bait) => {
                        const unlocked = save.unlockedBaits.includes(bait.id);
                        return (
                          <div key={bait.id} className="flex items-center gap-3 rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                            <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: bait.color }} aria-hidden />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-[var(--text)]">{bait.name} <span className="text-sm font-normal text-[var(--dim)]">{BAIT_PHYSICS[bait.id].weightG}g · {bait.layer}</span></p>
                              <p className="text-sm text-[var(--dim)]">{bait.desc} · {BAIT_PHYSICS[bait.id].label}</p>
                            </div>
                            {unlocked ? (
                              <button
                                type="button"
                                aria-label={`使用鱼饵${bait.name}`}
                                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${save.baitId === bait.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                                onClick={() => updateSave((s) => ({ ...s, baitId: bait.id }))}
                              >
                                {save.baitId === bait.id ? "使用中" : "使用"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`用 ${bait.cost} 积分解锁鱼饵${bait.name}`}
                                className="shrink-0 rounded-full bg-[#e8b44a] px-4 py-2 text-sm font-semibold text-[#3a2a08] disabled:opacity-50"
                                disabled={save.points < bait.cost}
                                onClick={() => {
                                  updateSave((s) => ({ ...s, points: s.points - bait.cost, unlockedBaits: [...s.unlockedBaits, bait.id], baitId: bait.id }));
                                  toast(`解锁鱼饵：${bait.name}`, "reward");
                                  gameAudio.reward();
                                }}
                              >
                                🔒 {bait.cost} 分解锁
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[var(--text)]">钓竿皮肤</h3>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {ROD_SKINS.map((rod) => {
                        const unlocked = save.unlockedRods.includes(rod.id);
                        const selected = save.rodSkinId === rod.id;
                        return (
                          <button
                            key={rod.id}
                            type="button"
                            aria-label={unlocked ? `使用钓竿皮肤${rod.name}` : `用 ${rod.cost} 积分解锁钓竿皮肤${rod.name}`}
                            aria-pressed={selected}
                            className={`rounded-2xl px-4 py-3 text-left ${selected ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/5 text-[var(--text)] dark:bg-white/10"}`}
                            onClick={() => {
                              if (unlocked) updateSave((s) => ({ ...s, rodSkinId: rod.id }));
                              else if (save.points >= rod.cost) {
                                updateSave((s) => ({ ...s, points: s.points - rod.cost, unlockedRods: [...s.unlockedRods, rod.id], rodSkinId: rod.id }));
                                toast(`解锁钓竿：${rod.name}`, "reward");
                                gameAudio.reward();
                              } else toast(`${rod.name}需要 ${rod.cost} 积分，你有 ${save.points} 分`, "warn");
                            }}
                          >
                            <span className="mb-2 block h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${rod.grip}, ${rod.rod})` }} aria-hidden />
                            <span className="font-medium">{rod.name}</span>
                            <span className="block text-sm opacity-80">{selected ? "使用中" : unlocked ? "点击使用" : `🔒 ${rod.cost} 分`}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {panel === "settings" && (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <p className="font-medium text-[var(--text)]">钓鱼难度</p>
                    <p className="text-sm text-[var(--dim)]">{difficultyParams(save.difficulty).desc}</p>
                    <div className="mt-2 flex gap-1.5" role="group" aria-label="选择钓鱼难度">
                      {DIFFICULTIES.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          aria-label={`难度：${d.label}，${d.desc}`}
                          aria-pressed={save.difficulty === d.id}
                          className={`rounded-full px-4 py-2 text-sm font-semibold ${save.difficulty === d.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                          onClick={() => updateSave((prev) => ({ ...prev, difficulty: d.id }))}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                      难度影响风偏与散布、浮漂漂移、鱼的挣扎强度、提竿窗口和搭配容错；随时可切换，不影响存档与图鉴。
                    </p>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <div>
                      <p className="font-medium text-[var(--text)]">声音</p>
                      <p className="text-sm text-[var(--dim)]">鸟鸣、风声、溪流、脚步与钓鱼音效</p>
                    </div>
                    <button
                      type="button"
                      aria-label={save.muted ? "开启声音" : "关闭声音"}
                      className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
                      onClick={() => { gameAudio.ensure(); updateSave((s) => ({ ...s, muted: !s.muted })); }}
                    >
                      {save.muted ? "🔇 已静音" : "🔊 开启中"}
                    </button>
                  </div>
                  <div className="rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-[var(--text)]">环境声音量</p>
                        <p className="text-sm text-[var(--dim)]">溪流、瀑布、湖面拍岸、风声与鸟鸣；钓鱼音效不受影响</p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-[var(--text)]" aria-hidden>
                        {Math.round(save.ambienceVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(save.ambienceVolume * 100)}
                      aria-label="环境声音量"
                      className="mt-2 w-full accent-[var(--accent)]"
                      onChange={(e) => {
                        gameAudio.ensure();
                        const volume = Number(e.target.value) / 100;
                        gameAudio.setAmbienceVolume(volume);
                        updateSave((prev) => ({ ...prev, ambienceVolume: volume }));
                      }}
                    />
                    <div className="flex justify-between text-xs text-[var(--dim)]" aria-hidden>
                      <span>安静</span>
                      <span>默认 28%</span>
                      <span>响亮</span>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <p className="font-medium text-[var(--text)]">生态流转</p>
                    <p className="text-sm text-[var(--dim)]">
                      当前{SEASON_OPTIONS.find((o) => o.id === save.season)?.icon}
                      {SEASON_OPTIONS.find((o) => o.id === save.season)?.label}季 ·
                      {TIME_OPTIONS.find((o) => o.id === save.timeOfDay)?.label} ·
                      {WEATHER_OPTIONS.find((o) => o.id === save.weather)?.label}。
                      季节约每 12 分钟轮换，时段约每 4 分钟流转（可调速/暂停，也可随时手动切换）。
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        aria-label={save.autoSeason ? "关闭季节自动轮换" : "开启季节自动轮换"}
                        aria-pressed={save.autoSeason}
                        className={`rounded-full px-4 py-2 text-sm font-semibold ${save.autoSeason ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                        onClick={() => updateSave((prev) => ({ ...prev, autoSeason: !prev.autoSeason }))}
                      >
                        季节自动轮换：{save.autoSeason ? "开" : "关"}
                      </button>
                      <button
                        type="button"
                        aria-label={save.autoTime ? "暂停昼夜自动流转" : "开启昼夜自动流转"}
                        aria-pressed={save.autoTime}
                        className={`rounded-full px-4 py-2 text-sm font-semibold ${save.autoTime ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                        onClick={() => updateSave((prev) => ({ ...prev, autoTime: !prev.autoTime }))}
                      >
                        昼夜自动流转：{save.autoTime ? "开" : "暂停"}
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5" role="group" aria-label="昼夜流转速度">
                      <span className="text-sm text-[var(--dim)]">流转速度</span>
                      {[0.5, 1, 2, 4].map((speed) => (
                        <button
                          key={speed}
                          type="button"
                          aria-label={`昼夜流转速度 ${speed} 倍`}
                          aria-pressed={save.timeSpeed === speed}
                          className={`rounded-full px-3.5 py-2 text-sm font-semibold ${save.timeSpeed === speed ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                          onClick={() => updateSave((prev) => ({ ...prev, timeSpeed: speed, autoTime: true }))}
                        >
                          {speed}×
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                      季节影响鱼口：春鲫鲤旺、夏黄昏鲈鱼旺、秋鲈鳜贴秋膘、冬整体慢但虹鳟与冰钓有机会；
                      水下鱼影聚集处咬口更快。动物作息随昼夜、季节与天气变化，生态图鉴里有观察线索。
                    </p>
                  </div>
                  <div className="rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <p className="font-medium text-[var(--text)]">画质</p>
                    <p className="text-sm text-[var(--dim)]">
                      {ui.platformLabel || "本机"}预算 · 当前{["低", "中", "高"][ui.tier]}画质 · 约 {ui.fps} fps（目标 {ui.targetFps}）·
                      渲染分辨率 {ui.pixelRatio.toFixed(2)}×
                      {ui.dynScale < 0.99 ? `（动态缩放 ${Math.round(ui.dynScale * 100)}%）` : ""}。
                      以电脑为主：电脑默认高档，最高档像素比 2×、阴影 2048px、近景纹理 1024px、各向异性 16×、近景草木加密；
                      手机只保基本可玩（自动低档起步、不卡死）。自动档按本机目标帧率调整分辨率、阴影与草木密度；
                      手动最高也有帧率保护，掉帧先降分辨率再降密度，不会硬撑卡顿。
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                      距离分级渲染：近处 25m 内英雄模型+草叶+细节阴影，中景 25–60m 简化模型+草卡，
                      60m 外只保留叶簇形状与颜色层次融入雾里（当前树木区块近 {ui.ringNear} / 中 {ui.ringMid} / 远 {ui.ringFar}，
                      模型切换约 {ui.lodSwitchM}m，各向异性 {ui.anisotropy}×）。走近自动变清晰，走远自动省性能，过渡无跳变。
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]" aria-label="性能预算实测">
                      性能实测：每帧约 {(ui.triangles / 10000).toFixed(1)} 万三角面 · {ui.drawCalls} 次绘制 ·
                      纹理约 {ui.textureMB} MB · 阴影 {ui.shadowMapSize > 0 ? `${ui.shadowMapSize}px` : "关"} ·
                      可见区块 {ui.visibleChunks}/{ui.chunkMeshes} · 帧时约 {ui.frameMs} ms
                    </p>
                    <div className="mt-2 flex gap-1.5" role="group" aria-label="选择画质">
                      {QUALITY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-label={`画质：${opt.label}`}
                          aria-pressed={save.quality === opt.id}
                          className={`rounded-full px-4 py-2 text-sm font-semibold ${save.quality === opt.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-black/10 text-[var(--text)] dark:bg-white/15"}`}
                          onClick={() => updateSave((s) => ({ ...s, quality: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <div>
                      <p className="font-medium text-[var(--text)]">玩法教程</p>
                      <p className="text-sm text-[var(--dim)]">重新查看操作说明</p>
                    </div>
                    <button
                      type="button"
                      aria-label="重新查看玩法教程"
                      className="rounded-full bg-black/10 px-4 py-2 text-sm font-semibold text-[var(--text)] dark:bg-white/15"
                      onClick={() => { setPanel(null); setShowTutorial(true); }}
                    >
                      查看
                    </button>
                  </div>
                  <div className="rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <p className="font-medium text-[var(--text)]">素材来源（下载的 3D 模型）</p>
                    <ul className="mt-2 space-y-2.5">
                      {MODEL_CREDITS.map((credit) => (
                        <li key={credit.url} className="text-sm leading-relaxed text-[var(--dim)]">
                          <span className="font-medium text-[var(--text)]">{credit.name}</span>
                          <br />
                          {credit.source} · {credit.license} · {credit.usedFor}
                          <br />
                          <a href={credit.url} target="_blank" rel="noreferrer" className="break-all text-[#2c6e8a] underline dark:text-[#7fb5c9]">
                            {credit.url}
                          </a>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-[var(--dim)]">
                      模型已下载并打包在游戏内（减面与纹理降采样优化），不依赖运行时外链；草叶、涟漪、鱼线等为程序化辅助。
                    </p>
                  </div>
                  <div className="rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
                    <p className="font-medium text-[var(--text)]">重置存档</p>
                    <p className="text-sm text-[var(--dim)]">清空图鉴、积分、成就与任务进度，从头开始。此操作不可恢复。</p>
                    {!confirmReset ? (
                      <button
                        type="button"
                        aria-label="重置存档"
                        className="mt-2 rounded-full bg-[#c0392b] px-4 py-2 text-sm font-semibold text-white"
                        onClick={() => setConfirmReset(true)}
                      >
                        重置存档
                      </button>
                    ) : (
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          aria-label="确认清空全部存档"
                          className="rounded-full bg-[#c0392b] px-4 py-2 text-sm font-bold text-white"
                          onClick={() => {
                            void api.resetSave({}).catch(() => undefined);
                            firstSave.current = true;
                            setSave(defaultSave());
                            setConfirmReset(false);
                            setPanel(null);
                            setShowTutorial(true);
                            endAttempt();
                            toast("存档已重置，新的周末开始了", "info");
                          }}
                        >
                          确认清空
                        </button>
                        <button
                          type="button"
                          aria-label="取消重置存档"
                          className="rounded-full bg-black/10 px-4 py-2 text-sm font-semibold text-[var(--text)] dark:bg-white/15"
                          onClick={() => setConfirmReset(false)}
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--dim)]">
                    存档保存在这台设备的游戏空间里，刷新页面不会丢失。祝周末愉快，钓到大鱼！
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Rotating 3D preview of the downloaded fish model in the catch modal. */
function FishPreview({ speciesId, speciesName }: { speciesId: string; speciesName: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    const mapping = FISH_MODEL_MAP[speciesId];
    const url = mapping ? MODEL_URLS[mapping.model] : undefined;
    if (!canvas || !mapping || !url) {
      setFailed(true);
      return;
    }
    let raf = 0;
    let disposed = false;
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(300, 176, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 300 / 176, 0.1, 20);
    camera.position.set(0, 0.35, 2.6);
    camera.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xd8ecff, 0x4a5a42, 1.5));
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.55;
      pmrem.dispose();
    } catch { /* preview still lit by sun/hemi */ }
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
    sun.position.set(2, 3, 2.5);
    scene.add(sun);
    const holder = new THREE.Group();
    scene.add(holder);
    const anim = FISH_ANIM[speciesId] ?? DEFAULT_FISH_ANIM;
    const uniforms = {
      uTime: { value: 0 }, uAmp: { value: anim.bendAmp * 1.1 },
      uFreq: { value: anim.tailFreq * 0.82 },
    };
    void new GLTFLoader().loadAsync(url).then((gltf) => {
      if (disposed) return;
      const bounds = new THREE.Box3().setFromObject(gltf.scene);
      const size = bounds.getSize(new THREE.Vector3());
      const model = placeModel(gltf.scene, 0.72);
      model.rotation.y = -Math.PI / 2;
      // Same per-species shaping as the in-world fish (V2.5.0), plus a
      // fit factor so long slim bodies (eel, oarfish, herring) do not
      // overflow the preview canvas when scaled by height alone.
      const renderedLen = (size.z * 0.72 / Math.max(0.001, size.y)) * mapping.lengthScale;
      const fit = Math.min(1, 1.62 / Math.max(0.001, renderedLen));
      model.scale.set(mapping.girth * fit, mapping.height * fit, mapping.lengthScale * fit);
      model.position.y = -0.36 * mapping.height * fit;
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
        mat.color.set(mapping.tint);
        if (mapping.emissive) {
          mat.emissive.set(mapping.emissive);
          mat.emissiveIntensity = mapping.emissiveIntensity ?? 0.4;
        }
        mat.roughness = 0.34;
        mat.envMapIntensity = 1.1;
        if (mat.map) mat.map.anisotropy = 16;
        if (mat.normalMap) mat.normalScale.setScalar(1.15);
        // V2.5.0: same swim-bend + body morph as the in-world fish.
        applyFishShader(mat, mapping, uniforms, Math.max(0.1, size.z / 2));
        mesh.material = mat;
      });
      holder.add(model);
    }).catch(() => { if (!disposed) setFailed(true); });
    const started = performance.now();
    const tick = () => {
      if (disposed) return;
      const t = (performance.now() - started) / 1000;
      uniforms.uTime.value = t;
      holder.rotation.y = Math.sin(t * 0.7) * 0.55;
      holder.position.y = Math.sin(t * (0.9 + anim.leapFreq * 0.14)) * (0.025 + anim.leapHeight * 0.07);
      holder.rotation.z = Math.sin(t * anim.wiggleFreq * 0.55) * anim.rollAmp * 0.14;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, [speciesId]);
  if (failed) {
    const fish = FISH.find((f) => f.id === speciesId);
    return fish ? (
      <div className="fish-leap mx-auto my-1 w-56 max-w-full">
        <FishArt fish={fish} className="w-full" />
      </div>
    ) : null;
  }
  return (
    <canvas
      ref={canvasRef}
      width={300}
      height={176}
      className="mx-auto my-1 block h-44 w-full max-w-[300px]"
      role="img"
      aria-label={`${speciesName}的 3D 模型展示`}
    />
  );
}

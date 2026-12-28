// First-person 3D forest lake (Three.js / WebGL).
// Terrain, lake, stream, multi-species forest, wildlife, dock, and the
// always-visible hands + rod + line view-model. All geometry/textures are
// procedural (see textures.ts) — no external assets, works offline.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  aquaticWeedTexture, barkTexture, carbonTexture, cloudTexture, fabricTexture,
  fishTexture, flowerTexture, grassTexture, groundTexture, leafClusterTexture,
  lilyTexture, litterTexture, mulberry, mushroomTexture, pineNeedleTexture,
  reedTexture, reflectionTexture, rockTexture, skinTexture, softDiscTexture, woodTexture,
} from "./textures";
import groundGrassColorUrl from "../assets/textures/ground-grass-color.jpg";
import groundGrassNormalUrl from "../assets/textures/ground-grass-normal.jpg";
import { WATER_STRUCTURES, habitatAt, type HabitatInfo } from "./habitat";
import { Animals } from "./animals";
import { DEFAULT_FISH_ANIM, FISH_ANIM, FISH_MODEL_MAP, applyFishShader, detectSoftwareGL, isMobileDevice, modelBounds, modelParts, placeModel, platformBudget, type FishAnimProfile, type ModelLibrary, type PlatformBudget } from "./models";
import type { MoveId } from "./fishing";
import type { RodSkin, Season, TimeOfDay, Weather } from "./data";

export type SpotId =
  | "stream" | "reed" | "dock" | "logbay" | "reef" | "lotus"
  | "plunge" | "wetland" | "pond" | "outflow" | "ice";
export type Phase = "idle" | "charging" | "casting" | "waiting" | "bite" | "reeling" | "caught";
export type QualityMode = "auto" | "high" | "medium" | "low";

export interface SpotDef {
  id: SpotId;
  name: string;
  desc: string;
  x: number;
  z: number;
  radius: number;
}

export const SPOTS3D: SpotDef[] = [
  { id: "stream", name: "溪流入口", desc: "溪水汇入湖口的深潭与礁石边，虹鳟和鲫鱼爱在这里等食", x: -31, z: -23, radius: 10 },
  { id: "wetland", name: "湿地边", desc: "芦苇荡与茂密水草，黑鱼鲫鱼藏身；抛进草心容易挂底，贴草边最好", x: -18, z: -21.5, radius: 9 },
  { id: "reed", name: "芦苇湾", desc: "芦苇根与中等水草床，黑鱼草鱼出没", x: 1, z: -22.5, radius: 8.5 },
  { id: "lotus", name: "荷塘", desc: "荷叶茎与密草，草鱼锦鲤最爱；贴荷叶边抛，别抛进叶心", x: 13, z: -22.5, radius: 8 },
  { id: "reef", name: "礁石滩", desc: "水下礁石群，鲈鱼鳜鱼守石缝；石边咬口猛，石心挂底", x: 24, z: -24.5, radius: 8 },
  { id: "dock", name: "深水栈道", desc: "栈道木桩与深水陡坎，大鱼和传说鱼的领地", x: 38, z: -42, radius: 12 },
  { id: "ice", name: "冰钓口", desc: "冬季薄冰下的开口，虹鳟鲫鱼在冰下巡游", x: 36.5, z: -42, radius: 8 },
  { id: "logbay", name: "沉木湾", desc: "横卧沉木与倒树树冠，鲈鱼鳜鱼鲶鱼守木；贴木边抛，木心挂底", x: -40.5, z: -41, radius: 10 },
  { id: "plunge", name: "溪流深潭", desc: "瀑布下深潭与沉木，虹鳟鲶鱼藏身，水流绕石起漩涡", x: -36.5, z: -5.5, radius: 9.5 },
  { id: "outflow", name: "出水口小河", desc: "湖水出水口的深潭、碎石与沉木，白条鲈鱼都来", x: 52, z: -28, radius: 10 },
  { id: "pond", name: "林间池塘", desc: "池塘沉木、荷叶与泥底，鲶鱼黑鱼锦鲤安家", x: 61.5, z: -2, radius: 10 },
];

// V1.1.2 expanded world: explorable radius 66 -> 108 (about 2.7x area),
// with a larger lake, longer stream and paths to clearings/viewpoints.
export const WORLD_CENTER = { x: 0, z: -4 };
export const WORLD_RADIUS = 108;
export const LAKE = { x: 8, z: -64, rx: 56, rz: 38 };
export const STREAM_POINTS: [number, number][] = [
  [-96, 54], [-80, 40], [-66, 25], [-54, 10], [-45, -3], [-37, -14], [-29, -22], [-21, -31],
];
export const DOCK = { x0: 36.7, x1: 39.3, z0: -46, z1: -24, deckY: 0.95 };
// V2.1.1 water network: main lake + inflow stream (riffle / falls pool /
// mouth pool) + outflow river + forest pond + reed wetland, linked by
// paths and wooden bridges.
export const POND = { x: 74, z: -2, rx: 13, rz: 9 };
export const WETLAND = { x: -18, z: -30, rx: 15, rz: 8.5 };
export const OUTFLOW_POINTS: [number, number][] = [
  [48, -41], [55, -36], [61, -30], [66, -23], [70, -14], [73, -6],
];
export const POND_OUTLET_POINTS: [number, number][] = [
  [85, 2], [94, 7], [103, 11],
];
export interface BridgeDef {
  x: number; z: number; angle: number; length: number; width: number; deckY: number;
}
export const BRIDGES: BridgeDef[] = [
  { x: 59, z: -30.5, angle: Math.PI / 2 - 0.35, length: 8.5, width: 2.1, deckY: 0.62 },
  { x: -18, z: -24.5, angle: 0, length: 8, width: 2.1, deckY: 0.5 },
  { x: -42.5, z: -6.5, angle: Math.PI / 2 + 0.5, length: 7.5, width: 2, deckY: 1.05 },
];
export const CLEARINGS = [
  { x: 0, z: 24, r: 7.5 }, { x: -38, z: 32, r: 9 }, { x: 42, z: 30, r: 9 },
  { x: -58, z: 0, r: 8.5 }, { x: 60, z: -2, r: 8.5 }, { x: 0, z: 58, r: 8 },
];

export interface FishingView {
  phase: Phase;
  charge: number;
  castT: number;
  castTarget: THREE.Vector3 | null;
  bobberDip: number;
  nibbleStrength: number;
  biteStrength: number;
  tension: number;
  holding: boolean;
  surge: boolean;
  fightPos: THREE.Vector3 | null;
  catchT: number;
  catchSpecies: { id?: string; body: string; belly: string; fin: string; shape: string; lengthCm: number } | null;
  baitColor: string;
  rodSkin: RodSkin;
  /** V2.3.0 struggle move currently driving the fish presentation. */
  fightMove: MoveId | null;
  /** lateral run direction of cross/structure moves (-1 left, +1 right) */
  fightDir: number;
  /** campfire grill animation (resting at the camp) */
  grilling: boolean;
}

export interface WorldHooks {
  onObserve: (text: string, ecoId?: string, pos?: THREE.Vector3) => void;
  onFootstep: (surface: "grass" | "wood" | "sand") => void;
  onEcoScene?: (ecoId: string, text: string) => void;
}

export const ICE_HOLE = { x: 33.8, z: -43.2 };
/** V2.3.0 lakeside camp: stone fire ring in the spawn clearing. */
export const CAMPFIRE = { x: 5.2, z: 22.6 };

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------- Terrain height field ----------

const streamCurve = new THREE.CatmullRomCurve3(
  STREAM_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
);
const streamSamples = streamCurve.getSpacedPoints(90);
const outflowCurve = new THREE.CatmullRomCurve3(
  OUTFLOW_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
);
const outflowSamples = outflowCurve.getSpacedPoints(60);
const pondOutletCurve = new THREE.CatmullRomCurve3(
  POND_OUTLET_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
);
const pondOutletSamples = pondOutletCurve.getSpacedPoints(30);
const FALLS_POINT = streamCurve.getPoint(0.565);

/** Stream surface profile: high in the hills, a falls step mid-way,
 *  then easing into the lake. */
function streamSurfaceAt(t: number): number {
  const base = lerp(4.94, -0.21, Math.pow(t, 0.82));
  const falls = smoothstep(0.52, 0.6, t) * 1.05;
  return base - falls;
}

/** Stream bed: surface minus depth, with a shallow gravel riffle
 *  upstream, the plunge pool under the falls and a deep mouth pool. */
function streamBedAt(t: number): number {
  let depth = 0.34;
  depth -= Math.exp(-Math.pow(t - 0.36, 2) / 0.004) * 0.16; // riffle
  depth += Math.exp(-Math.pow(t - 0.63, 2) / 0.0035) * 1.15; // plunge pool
  depth += Math.exp(-Math.pow(t - 0.9, 2) / 0.004) * 0.85; // mouth pool
  return streamSurfaceAt(t) - depth;
}

function outflowSurfaceAt(t: number): number {
  return lerp(0.04, 0.0, t);
}
function outflowBedAt(t: number): number {
  let depth = 0.55;
  depth += Math.exp(-Math.pow(t - 0.18, 2) / 0.01) * 0.9; // outflow pool
  depth -= Math.exp(-Math.pow(t - 0.55, 2) / 0.008) * 0.28; // gravel riffle
  return outflowSurfaceAt(t) - depth;
}

function distToSamples(
  samples: THREE.Vector3[], x: number, z: number,
): { dist: number; t: number; x: number; z: number } {
  // Squared distances (V2.2.3): terrainHeight calls this for every
  // scatter candidate and terrain vertex; Math.hypot per sample was
  // a measurable slice of world-build time on throttled CPUs.
  let bestSq = Infinity;
  let bestT = 0;
  let bestX = x;
  let bestZ = z;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]!;
    const dx = p.x - x;
    const dz = p.z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestSq) { bestSq = dSq; bestT = i / (samples.length - 1); bestX = p.x; bestZ = p.z; }
  }
  return { dist: Math.sqrt(bestSq), t: bestT, x: bestX, z: bestZ };
}
function distToStream(x: number, z: number): { dist: number; t: number; x: number; z: number } {
  return distToSamples(streamSamples, x, z);
}
function distToOutflow(x: number, z: number): { dist: number; t: number; x: number; z: number } {
  const a = distToSamples(outflowSamples, x, z);
  const b = distToSamples(pondOutletSamples, x, z);
  return a.dist <= b.dist ? a : { dist: b.dist, t: 1 + b.t, x: b.x, z: b.z };
}

export const PATHS: [number, number][][] = [
  [[0, 58], [0.5, 42], [0, 24], [0.5, 6], [1, -8], [2, -21]],
  [[0.5, 6], [-14, 2], [-28, -8], [-33, -21]],
  [[0.5, 6], [16, -2], [28, -14], [36, -22], [38, -25]],
  [[0, 42], [-18, 36], [-38, 32]],
  [[0.5, 42], [20, 36], [42, 30]],
  [[-14, 2], [-34, 4], [-58, 0]],
  [[16, -2], [38, 2], [60, -2]],
  [[-33, -21], [-16, -23], [2, -21], [20, -20], [36, -22]],
  [[-38, 32], [-30, 52], [0, 58], [30, 52], [42, 30]],
  // V2.1.1 water-network paths: log bay, plunge pool, wetland boardwalk,
  // outflow bridge and forest pond.
  [[-33, -21], [-37, -29], [-39.5, -37], [-40.5, -41]],
  [[-28, -8], [-33, -6.5], [-36.5, -5.5]],
  [[-14, 2], [-30, -2], [-39, -5]],
  [[-16, -23], [-18, -21.5]],
  [[36, -22], [45, -24.5], [52, -28], [59, -30.5], [66, -24], [68, -14], [64, -5], [61.5, -2]],
  [[60, -2], [61.5, -2]],
];

function distToPaths(x: number, z: number): number {
  let bestSq = Infinity;
  for (const path of PATHS) {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i]!;
      const [bx, bz] = path[i + 1]!;
      const abx = bx - ax, abz = bz - az;
      const t = clamp(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz), 0, 1);
      const dx = ax + abx * t - x;
      const dz = az + abz * t - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) bestSq = dSq;
    }
  }
  return Math.sqrt(bestSq);
}

export function lakeNorm(x: number, z: number): number {
  return Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
}
export function pondNorm(x: number, z: number): number {
  return Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);
}
export function wetlandNorm(x: number, z: number): number {
  return Math.hypot((x - WETLAND.x) / WETLAND.rx, (z - WETLAND.z) / WETLAND.rz);
}

export function terrainHeight(x: number, z: number): number {
  const noise =
    Math.sin(x * 0.11 + 1.7) * Math.cos(z * 0.09 - 0.6) * 1.05 +
    Math.sin(x * 0.031 - 2.1) * Math.sin(z * 0.043 + 1.2) * 2.3 +
    Math.sin((x + z) * 0.21) * 0.22 +
    Math.sin(x * 0.35) * Math.cos(z * 0.3) * 0.14;
  const d = lakeNorm(x, z);
  const distFromShore = Math.max(0, d - 1) * 44;
  let land = 1.5 + noise * 0.75 + Math.min(6.5, distFromShore * 0.14);
  // Hills rise to the west (stream source) and far north.
  land += smoothstep(-30, -98, x) * 6.6;
  land += smoothstep(38, 106, z) * 5.6;
  land += smoothstep(48, 110, x) * 4.6;
  land += smoothstep(-88, -128, z) * 5.2;
  // Gentle clearings at spawn, meadows and viewpoints.
  for (const c of CLEARINGS) {
    const clearK = Math.exp(-((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z)) / (c.r * c.r * 2.4));
    land = lerp(land, 1.72, clearK * 0.62);
  }
  // Lake basin blend, with a real drop-off ledge, shallow sand/weed
  // shelf, reef ridge and mud basin instead of one smooth bowl.
  let bed = -0.3 - 2.7 * smoothstep(0.94, 0.42, d);
  bed -= smoothstep(0.86, 0.78, d) * 0.85; // ledge step into deep water
  bed += Math.exp(-Math.pow(d - 0.93, 2) / 0.0016) * 0.34; // shore shelf
  const reefRidge = Math.exp(-(Math.pow(x - 25, 2) + Math.pow(z + 35, 2)) / 42)
    + Math.exp(-(Math.pow(x + 24, 2) + Math.pow(z + 39, 2)) / 34)
    + Math.exp(-(Math.pow(x - 47, 2) + Math.pow(z + 43, 2)) / 30);
  bed += reefRidge * 0.85;
  const logBayDip = Math.exp(-(Math.pow(x + 31, 2) + Math.pow(z + 44, 2)) / 46);
  bed -= logBayDip * 0.55;
  let h = lerp(land, bed, smoothstep(1.16, 0.9, d));
  // Forest pond basin (east), fed by the outflow river.
  const pd = pondNorm(x, z);
  if (pd < 1.35) {
    const pondBed = -0.25 - 1.65 * smoothstep(0.95, 0.35, pd)
      + Math.exp(-(Math.pow(x - 81, 2) + Math.pow(z - 2, 2)) / 26) * 0.7;
    h = lerp(h, pondBed, smoothstep(1.22, 0.92, pd));
  }
  // Reed wetland: shallow marsh with hummocks, joined to the lake.
  const wd = wetlandNorm(x, z);
  if (wd < 1.3) {
    const hummock = Math.max(0, Math.sin(x * 0.55 + 1.3) * Math.cos(z * 0.7)) * 0.42;
    const marshBed = -0.62 + hummock + 0.35 * smoothstep(0.55, 1.05, wd);
    h = Math.min(h, lerp(marshBed, h, smoothstep(0.92, 1.3, wd)));
  }
  // Stream channel carve (wider at the plunge / mouth pools).
  // Bounding-box fast paths (V2.2.3): most of the map is far from
  // both channels, so skip ~180 sample distances there.
  const s = x < -11 && z > -41 && z < 64
    ? distToStream(x, z)
    : { dist: Infinity, t: 0, x, z };
  const poolWiden = 1 + Math.exp(-Math.pow(s.t - 0.63, 2) / 0.004) * 0.85
    + Math.exp(-Math.pow(s.t - 0.9, 2) / 0.005) * 0.6;
  const chanHalf = 4.6 * poolWiden;
  if (s.dist < chanHalf) {
    const bedH = streamBedAt(s.t);
    const channel = bedH + Math.pow(s.dist / chanHalf, 1.7) * 2.5;
    h = Math.min(h, lerp(channel, h, smoothstep(chanHalf * 0.68, chanHalf, s.dist)));
    const inner = 2.2 * poolWiden;
    if (s.dist < inner) h = Math.min(h, bedH + Math.pow(s.dist / inner, 2) * 0.85);
  }
  // Outflow river + pond outlet channel carve (samples x>=48).
  const o = x > 42 ? distToOutflow(x, z) : { dist: Infinity, t: 0, x, z };
  if (o.dist < 4.2) {
    const bedH = o.t <= 1 ? outflowBedAt(o.t) : -0.35;
    const channel = bedH + Math.pow(o.dist / 4.2, 1.7) * 2.1;
    h = Math.min(h, lerp(channel, h, smoothstep(2.8, 4.2, o.dist)));
    if (o.dist < 1.9) h = Math.min(h, bedH + Math.pow(o.dist / 1.9, 2) * 0.7);
  }
  // Soften along paths so walking feels like a trail.
  const pathD = distToPaths(x, z);
  if (pathD < 2.4) h = lerp(h, h * 0.94 + 0.1, (1 - pathD / 2.4) * 0.55);
  return h;
}

function isWaterAt(x: number, z: number): boolean {
  if (lakeNorm(x, z) < 0.985) return true;
  if (pondNorm(x, z) < 0.985) return true;
  if (wetlandNorm(x, z) < 0.96 && terrainHeight(x, z) < 0.12) return true;
  const s = distToStream(x, z);
  const poolWiden = 1 + Math.exp(-Math.pow(s.t - 0.63, 2) / 0.004) * 0.85
    + Math.exp(-Math.pow(s.t - 0.9, 2) / 0.005) * 0.6;
  if (s.dist < 1.5 * poolWiden && s.t > 0.28) return true;
  const o = distToOutflow(x, z);
  return o.dist < 1.55;
}

/** Water surface height at a point (stream pools sit above lake level). */
function waterSurfaceAt(x: number, z: number): number {
  const s = distToStream(x, z);
  if (s.dist < 2.6 && lakeNorm(x, z) >= 0.9) return streamSurfaceAt(s.t);
  return 0.03;
}

/** Approximate distance to the nearest fishable water edge. */
function waterEdgeDistance(x: number, z: number): number {
  const lakeD = Math.abs(lakeNorm(x, z) - 1) * 42;
  const pondD = Math.abs(pondNorm(x, z) - 1) * 11;
  const wetD = Math.abs(wetlandNorm(x, z) - 1) * 11;
  const streamD = Math.max(0, distToStream(x, z).dist - 1.5);
  const outflowD = Math.max(0, distToOutflow(x, z).dist - 1.5);
  return Math.min(lakeD, pondD, wetD, streamD, outflowD);
}

// ---------- Environment presets ----------

interface EnvPreset {
  sunColor: THREE.Color; sunIntensity: number; sunDir: THREE.Vector3;
  hemiSky: THREE.Color; hemiGround: THREE.Color; hemiIntensity: number;
  skyTop: THREE.Color; skyHorizon: THREE.Color; fog: THREE.Color;
  fogNear: number; fogFar: number; exposure: number;
  waterDeep: THREE.Color; waterShallow: THREE.Color; waterSky: THREE.Color;
  stars: number; fireflies: number; lantern: number;
}

const C = (hex: string) => new THREE.Color(hex);
const ENV: Record<TimeOfDay, EnvPreset> = {
  morning: {
    sunColor: C("#ffd9a8"), sunIntensity: 2.7, sunDir: new THREE.Vector3(0.72, 0.34, -0.28).normalize(),
    hemiSky: C("#bcd8ee"), hemiGround: C("#5a6e48"), hemiIntensity: 0.72,
    skyTop: C("#6fa8d8"), skyHorizon: C("#f6e0bc"), fog: C("#dde6d2"),
    fogNear: 72, fogFar: 305, exposure: 1.06,
    waterDeep: C("#1d4a52"), waterShallow: C("#4a8a8a"), waterSky: C("#bcd9e8"),
    stars: 0, fireflies: 0, lantern: 0,
  },
  noon: {
    sunColor: C("#fff2dd"), sunIntensity: 3.15, sunDir: new THREE.Vector3(0.35, 0.92, -0.18).normalize(),
    hemiSky: C("#c4e2f4"), hemiGround: C("#64784e"), hemiIntensity: 0.85,
    skyTop: C("#4f9fd8"), skyHorizon: C("#d9eef2"), fog: C("#d4e6da"),
    fogNear: 82, fogFar: 335, exposure: 1.02,
    waterDeep: C("#17505e"), waterShallow: C("#3f9494"), waterSky: C("#a8d4ec"),
    stars: 0, fireflies: 0, lantern: 0,
  },
  dusk: {
    sunColor: C("#ff9a56"), sunIntensity: 2.25, sunDir: new THREE.Vector3(-0.78, 0.2, -0.42).normalize(),
    hemiSky: C("#8a94c4"), hemiGround: C("#4e5640"), hemiIntensity: 0.52,
    skyTop: C("#4e64a2"), skyHorizon: C("#f6ac72"), fog: C("#e4c4a2"),
    fogNear: 64, fogFar: 275, exposure: 1.08,
    waterDeep: C("#243e56"), waterShallow: C("#5a7a8a"), waterSky: C("#f0b98a"),
    stars: 0.25, fireflies: 0.55, lantern: 0.7,
  },
  night: {
    sunColor: C("#a8c4e8"), sunIntensity: 0.62, sunDir: new THREE.Vector3(-0.4, 0.72, 0.3).normalize(),
    hemiSky: C("#2c3e58"), hemiGround: C("#1c2a20"), hemiIntensity: 0.34,
    skyTop: C("#0a1626"), skyHorizon: C("#22344c"), fog: C("#14202c"),
    fogNear: 48, fogFar: 215, exposure: 1.0,
    waterDeep: C("#0c2432"), waterShallow: C("#1d4252"), waterSky: C("#35506a"),
    stars: 1, fireflies: 1, lantern: 1,
  },
};

function cloneEnv(p: EnvPreset): EnvPreset {
  return {
    ...p,
    sunColor: p.sunColor.clone(), sunDir: p.sunDir.clone(),
    hemiSky: p.hemiSky.clone(), hemiGround: p.hemiGround.clone(),
    skyTop: p.skyTop.clone(), skyHorizon: p.skyHorizon.clone(), fog: p.fog.clone(),
    waterDeep: p.waterDeep.clone(), waterShallow: p.waterShallow.clone(), waterSky: p.waterSky.clone(),
  };
}

function weatherAdjusted(base: EnvPreset, weather: Weather): EnvPreset {
  const p = cloneEnv(base);
  if (weather === "cloudy") {
    p.sunIntensity *= 0.52;
    p.hemiIntensity *= 1.06;
    p.skyTop.lerp(C("#8a9aa8"), 0.55);
    p.skyHorizon.lerp(C("#c4ccd0"), 0.6);
    p.fog.lerp(C("#bcc6c2"), 0.55);
    p.fogFar *= 0.82;
    p.waterSky.lerp(C("#aebec4"), 0.6);
    p.stars *= 0.3;
  } else if (weather === "fog") {
    p.sunIntensity *= 0.42;
    p.hemiIntensity *= 1.02;
    p.skyTop.lerp(C("#9db0b4"), 0.72);
    p.skyHorizon.lerp(C("#ccd6d2"), 0.78);
    p.fog.lerp(C("#c3cfca"), 0.82);
    p.fogNear = Math.min(p.fogNear, 16);
    p.fogFar = Math.min(p.fogFar, 105);
    p.waterSky.lerp(C("#b8c8c4"), 0.72);
    p.stars = 0;
    p.fireflies *= 0.35;
    p.lantern = Math.max(p.lantern, 0.55);
  } else if (weather === "rain") {
    p.sunIntensity *= 0.34;
    p.hemiIntensity *= 0.92;
    p.skyTop.lerp(C("#5e707c"), 0.68);
    p.skyHorizon.lerp(C("#9aa8a8"), 0.68);
    p.fog.lerp(C("#8e9e9a"), 0.62);
    p.fogNear *= 0.55;
    p.fogFar *= 0.6;
    p.waterDeep.lerp(C("#2c4a4e"), 0.4);
    p.waterSky.lerp(C("#8ea4a8"), 0.65);
    p.stars = 0;
    p.fireflies *= 0.25;
    p.lantern = Math.max(p.lantern, 0.45);
  }
  return p;
}


function seasonAdjusted(base: EnvPreset, season: Season): EnvPreset {
  const p = cloneEnv(base);
  if (season === "spring") {
    p.sunColor.lerp(C("#ffe7bd"), 0.35);
    p.hemiGround.lerp(C("#6d8a52"), 0.4);
    p.skyHorizon.lerp(C("#f2e3c2"), 0.28);
    p.waterShallow.lerp(C("#55a08e"), 0.35);
  } else if (season === "summer") {
    p.sunIntensity *= 1.06;
    p.skyTop.lerp(C("#4f9fd8"), 0.22);
    p.hemiGround.lerp(C("#5f7c46"), 0.3);
  } else if (season === "autumn") {
    p.sunColor.lerp(C("#ffb26a"), 0.42);
    p.sunIntensity *= 0.94;
    p.hemiGround.lerp(C("#7a5c38"), 0.45);
    p.skyHorizon.lerp(C("#f0c493"), 0.34);
    p.fog.lerp(C("#dfc9a8"), 0.3);
    p.waterDeep.lerp(C("#274b52"), 0.3);
  } else {
    p.sunColor.lerp(C("#dbe9f5"), 0.5);
    p.sunIntensity *= 0.82;
    p.hemiSky.lerp(C("#c7d8e6"), 0.42);
    p.hemiGround.lerp(C("#aebfc2"), 0.5);
    p.skyTop.lerp(C("#8fb2cc"), 0.34);
    p.skyHorizon.lerp(C("#e6edf0"), 0.42);
    p.fog.lerp(C("#d5e0e4"), 0.42);
    p.fogFar *= 0.86;
    p.waterDeep.lerp(C("#1d3d4a"), 0.35);
    p.waterSky.lerp(C("#c9dbe6"), 0.4);
    p.fireflies = 0;
  }
  return p;
}

// ---------- Shared helpers ----------

/** Shared wind amplitude: setWind() scales every swaying material. */
const WIND_AMP = { value: 1 };

function windify(mat: THREE.MeshStandardMaterial, strength: number, heightRef: number, uniforms: { value: number }[]) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWindAmp = WIND_AMP;
    uniforms.push(shader.uniforms.uTime as { value: number });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWindAmp;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec4 ipos = vec4(0.0);
          #ifdef USE_INSTANCING
            ipos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          #endif
          float hFac = smoothstep(0.4, ${heightRef.toFixed(2)}, position.y);
          // Layered wind (V2.2.0): slow whole-crown sway plus a faster
          // leaf flutter that only bites near the crown surface, and a
          // barely-there trunk lean so trees feel rooted, not rigid.
          float sway = sin(uTime * 1.35 + ipos.x * 0.32 + ipos.z * 0.27 + position.y * 0.55)
                     + 0.55 * sin(uTime * 2.6 + ipos.x * 0.9 - ipos.z * 0.6);
          float flutter = sin(uTime * 5.1 + ipos.x * 1.7 + position.x * 3.1 + position.y * 2.3)
                        * sin(uTime * 3.7 - ipos.z * 1.3 + position.z * 2.6);
          transformed.x += (sway * ${strength.toFixed(3)} * hFac
                         + flutter * ${(strength * 0.34).toFixed(3)} * hFac * hFac) * uWindAmp;
          transformed.z += (sway * ${(strength * 0.62).toFixed(3)} * hFac
                         + flutter * ${(strength * 0.22).toFixed(3)} * hFac * hFac) * uWindAmp;
          transformed.y += flutter * ${(strength * 0.12).toFixed(3)} * hFac;
        }`,
      );
  };
  return mat;
}

function crossedPlanes(w: number, h: number, lift = 0): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(w, h);
  a.translate(0, h / 2 + lift, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  const merged = mergeGeometries([a, b]);
  return merged ?? a;
}

/** Three alpha cards at 60° so grass/leaf clusters have no thin side. */
function triPlanes(w: number, h: number, lift = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(w, h);
    p.translate(0, h / 2 + lift, 0);
    p.rotateY((i / 3) * Math.PI);
    parts.push(p);
  }
  return mergeGeometries(parts) ?? parts[0]!;
}

/**
 * One near-field grass cluster as real tapered blade geometry
 * (V2.2.1): 11 bent blades with root-to-tip vertex colours, instanced
 * along paths/shore/spawn where the player actually looks down.
 */
function bladeClusterGeometry(seed: number): THREE.BufferGeometry {
  const rnd = mulberry(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const root = new THREE.Color("#425f38");
  const tip = new THREE.Color("#a7ba80");
  const tmp = new THREE.Color();
  let base = 0;
  for (let b = 0; b < 15; b++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 0.21;
    const ox = Math.cos(a) * r;
    const oz = Math.sin(a) * r;
    const h = 0.24 + rnd() * 0.3;
    const lean = 0.08 + rnd() * 0.2;
    const lx = Math.cos(a) * lean;
    const lz = Math.sin(a) * lean;
    const w = 0.011 + rnd() * 0.009;
    const px = -Math.sin(a);
    const pz = Math.cos(a);
    const segs = 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const bend = t * t;
      const cx = ox + lx * bend;
      const cz = oz + lz * bend;
      const cy = h * t;
      const half = w * (1 - t * 0.92);
      positions.push(cx - px * half, cy, cz - pz * half, cx + px * half, cy, cz + pz * half);
      tmp.copy(root).lerp(tip, Math.pow(t, 1.4));
      tmp.offsetHSL((b % 5 - 2) * 0.006, 0, ((b * 37) % 7 - 3) * 0.018);
      colors.push(tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b);
      if (s < segs) {
        const i0 = base + s * 2;
        indices.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
      }
    }
    base += (segs + 1) * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colors), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Spatial chunking / LOD (V2.2.4 performance budget) ----------
//
// Root cause of ~10fps on a flagship phone at high quality: every
// InstancedMesh spanned the whole 216m map, so its bounding sphere
// always intersected the frustum and the GPU vertex-processed the
// entire forest every frame (~3.6M tree tris + ~1.2M ground-cover
// tris, twice with the shadow pass). Instances are now split into
// spatial chunks that frustum-cull for real, distance-cull per
// category, and trees swap to a ~20-tri card impostor beyond the
// LOD switch distance. Visible-triangle budget at mobile high:
// <= ~1M including the shadow pass.

/** Per-tier distances [low, medium, high] in metres. */
type TierDist = [number, number, number];

interface ChunkTransform {
  pos: THREE.Vector3; rotY: number; scale: number; tint?: THREE.Color;
  rotX?: number; rotZ?: number; scaleY?: number; scaleZ?: number;
}

interface DensityEntry {
  mesh: THREE.InstancedMesh;
  full: number;
  seasonKind?: string;
  weight?: number;
  /** Chunk centre + radius for distance culling. */
  cx: number;
  cz: number;
  radius: number;
  cull: TierDist;
  /** Triangles per instance (budget accounting). */
  tris: number;
  /** Fixed entries keep their full count at every tier. */
  fixed?: boolean;
  lodGroup?: number;
  lodLevel?: 0 | 1;
}

interface LodGroup {
  cx: number;
  cz: number;
  radius: number;
  switchDist: TierDist;
  high: boolean;
  /** Last measured nearest-edge distance (ring stats / evidence). */
  edge?: number;
}

function geometryTris(geo: THREE.BufferGeometry): number {
  return Math.round((geo.index ? geo.index.count : geo.getAttribute("position").count) / 3);
}

// ============================================================
// World3D
// ============================================================

export class World3D {
  view: FishingView;
  input = { f: 0, s: 0, run: false };
  rodSide = 0;
  private terrainMesh: THREE.Mesh | null = null;
  private dockGroup: THREE.Object3D | null = null;
  private moveTarget: THREE.Vector3 | null = null;
  private moveDeadline = 0;
  private moveMarker: THREE.Group | null = null;
  private rejectMarker: THREE.Group | null = null;
  private markerUntil = 0;
  private rejectUntil = 0;
  private headShakeUntil = 0;
  private lastFeedback = "none";
  private detourTarget: THREE.Vector3 | null = null;
  private detourUntil = 0;
  private detourSide = 1;
  private stuckAt = 0;
  private stuckPos = new THREE.Vector3();
  private lineEventKind = "";
  private lineEventUntil = 0;
  private currentLineSag = 0;
  private currentRodBend = 0;

  private canvas: HTMLCanvasElement;
  private models?: ModelLibrary;
  private hooks: WorldHooks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private raf = 0;
  private running = false;
  private time = 0;
  private rnd = mulberry(987654);

  // Player
  private pos = new THREE.Vector3(0, 0, 24);
  private vel = new THREE.Vector3();
  private yaw = 0.06;
  private pitch = -0.04;
  private eyeY = 3.3;
  private bobPhase = 0;
  private stepAcc = 0;
  private lookVel = { yaw: 0, pitch: 0 };
  private colliders: { x: number; z: number; r: number }[] = [];
  private currentSpot: SpotId | null = null;

  // Environment
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private skyMat: THREE.ShaderMaterial;
  private waterMat!: THREE.ShaderMaterial;
  private envCurrent: EnvPreset;
  private envTarget: EnvPreset;
  private weather: Weather = "sunny";
  private season: Season = "summer";
  private timeOfDay: TimeOfDay = "morning";
  private waterMesh: THREE.Mesh | null = null;
  private reflectionMats: THREE.MeshBasicMaterial[] = [];
  private streamMesh: THREE.Mesh | null = null;
  private extraWaterMeshes: THREE.Mesh[] = [];
  private ribbonMats: THREE.ShaderMaterial[] = [];
  private fallsMats: THREE.ShaderMaterial[] = [];
  private mistSprites: { sprite: THREE.Sprite; base: THREE.Vector3; phase: number }[] = [];
  private driftLeaves: {
    mesh: THREE.InstancedMesh;
    data: { outflow: boolean; t: number; cross: number; phase: number; spin: number; speedK: number }[];
  } | null = null;
  private bridgeGroup: THREE.Group | null = null;
  private occluders: THREE.Object3D[] = [];
  private treeOccluders: THREE.Vector3[] = [];
  private bushOccluders: THREE.Vector3[] = [];
  private observationMarker: { x: number; z: number; until: number } | null = null;
  private structureRippleAnchors: THREE.Vector3[] = [];
  private pendingRainbow = false;
  private rainbowSeenTime = 0;
  private seasonalMats: { mat: THREE.MeshStandardMaterial; kind: string; target: THREE.Color; glow: boolean }[] = [];
  private seasonalMeshes: { mesh: THREE.InstancedMesh; full: number; kind: string }[] = [];
  private seasonFactors: Record<string, number> = {};
  private seasonFactorTargets: Record<string, number> = {};
  private iceGroup: THREE.Group | null = null;
  private iceMats: THREE.MeshStandardMaterial[] = [];
  private iceOpacity = 0;
  private rainbowGroup: THREE.Group | null = null;
  private rainbowMats: THREE.MeshBasicMaterial[] = [];
  private rainbowUntil = 0;
  private rainbowOpacity = 0;
  private snow: THREE.Points | null = null;
  private lotusBlooms: THREE.Group[] = [];
  private stars: THREE.Points;
  private milkyWay: THREE.Points | null = null;
  // V2.3.0 wind + camp
  private windState = { x: 0.6, z: -0.8, speed: 1.6, deg: 55 };
  private campGroup: THREE.Group | null = null;
  private campLight: THREE.PointLight | null = null;
  private campFlames: THREE.Sprite[] = [];
  private campEmbers: THREE.Points | null = null;
  private campGrill: THREE.Group | null = null;
  private catGroup: THREE.Group | null = null;
  private catState = { mode: "sit" as "sit" | "pounce" | "return", t: 0, next: 9, from: new THREE.Vector3(), to: new THREE.Vector3() };
  private fireflies: THREE.Points;
  private rain: THREE.LineSegments;
  private lanternLight: THREE.PointLight;
  private lanternGlow!: THREE.Sprite;
  private clouds: THREE.Sprite[] = [];
  private windUniforms: { value: number }[] = [];
  private waterUniforms: Record<string, THREE.IUniform>;

  // Life
  private animals: Animals;
  private ripples: { mesh: THREE.Mesh; t: number; max: number; active: boolean }[] = [];
  private splashPoints: THREE.Points;
  private splashData: { vel: Float32Array; life: Float32Array };
  private leaves!: THREE.Points;
  private leafData!: { base: Float32Array; phase: Float32Array };
  private motes!: THREE.Points;

  // Rod view-model
  private rodGroup = new THREE.Group();
  private rodSegments: THREE.Mesh[] = [];
  private guides: THREE.Mesh[] = [];
  private reelHandle = new THREE.Group();
  private spool: THREE.Mesh;
  private line: Line2;
  private lineMat: LineMaterial;
  private bobber = new THREE.Group();
  private baitMesh!: THREE.Mesh;
  private fishModel: THREE.Group;
  private fishParts: { tail: THREE.Object3D; bodyMat: THREE.MeshStandardMaterial; finMat: THREE.MeshStandardMaterial };
  private rodBend = 0;
  private rodSway = { x: 0, y: 0, vx: 0, vy: 0 };
  private castFrom = new THREE.Vector3();
  private lastPhase: Phase = "idle";
  private bobberWorld = new THREE.Vector3();
  private rodMats: { blank: THREE.MeshStandardMaterial; grip: THREE.MeshStandardMaterial };

  // Quality
  private qualityMode: QualityMode = "auto";
  private softwareGL = false;
  private mobile = false;
  /** Platform budget (V2.4.0): desktop/Electron vs mobile vs software. */
  private budget: PlatformBudget = platformBudget();
  private tier: 0 | 1 | 2 = 1; // 0 low, 1 medium, 2 high (start medium, auto-upgrade)
  private frameEma = 16;
  private lastFrameAt = 0;
  private qualityTimer = 0;
  private fps = 60;
  // Dynamic resolution + density governor (V2.2.4): even manual
  // "high" gets frame-rate protection — resolution scales down
  // first, then instance density, so a phone never hard-holds 10fps.
  private dynScale = 1;
  private densityMul = 1;
  private governorTimer = 0;
  private governorGoodTime = 0;
  private densityMeshes: DensityEntry[] = [];
  private lodGroups: LodGroup[] = [];
  private chunkTimer = 0;
  private lastChunkX = 1e9;
  private lastChunkZ = 1e9;
  private lowTreeMats: {
    broadCanopy: THREE.MeshStandardMaterial;
    pineCanopy: THREE.MeshStandardMaterial;
    trunk: THREE.MeshStandardMaterial;
  } | null = null;
  private textureBytesEstimate = 0;
  private heroTreeCount = 0;
  private buildMs = 0;
  private lastRenderAt = 0;
  private visualCounts = {
    heroTrees: 0, crownOverlay: 0, bladeGrass: 0, grassCards: 0,
    reflections: 0, groundDetail: 0, streamRocks: 0, driftLeaves: 0,
  };

  constructor(canvas: HTMLCanvasElement, hooks: WorldHooks, rodSkin: RodSkin, models?: ModelLibrary) {
    const buildStartedAt = performance.now();
    this.models = models;
    this.canvas = canvas;
    this.hooks = hooks;
    // V2.2.3: know the rasterizer BEFORE creating the renderer so
    // software GL never pays for MSAA or a shadow map it will not use
    // (both were allocated first and disabled later).
    this.softwareGL = detectSoftwareGL();
    this.mobile = isMobileDevice();
    this.budget = platformBudget();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.softwareGL,
      powerPreference: "high-performance",
    });
    this.renderer.shadowMap.enabled = !this.softwareGL;
    // V2.2.0: soft-edged shadows read as canopy dapple instead of hard
    // cut-outs; image-based ambient gives PBR fish/animal/hero-tree
    // materials believable sheen (intensity follows time of day below).
    // V2.2.4: mobile uses plain PCF (PCFSoft's extra taps are a real
    // fragment cost on phone GPUs); desktop high keeps PCFSoft.
    this.renderer.shadowMap.type = this.softwareGL || this.mobile
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Software rasterizers (audit/headless) choke on PMREM + per-fragment
    // environment sampling across the whole forest; real GPUs get it,
    // software GL keeps the hemi/sun rig (same as pre-V2.2.0).
    if (!this.softwareGL) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environmentIntensity = 0.32;
        pmrem.dispose();
      } catch {
        this.scene.environment = null;
      }
    }
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.05, 640);
    this.camera.rotation.order = "YXZ";
    this.scene.add(this.camera);
    this.scene.fog = new THREE.Fog(0xdde6d2, 72, 305);

    this.envCurrent = cloneEnv(ENV.morning);
    this.envTarget = cloneEnv(ENV.morning);

    // Lights
    this.sun = new THREE.DirectionalLight(0xffd9a8, 2.7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -36;
    this.sun.shadow.camera.right = 36;
    this.sun.shadow.camera.top = 36;
    this.sun.shadow.camera.bottom = -36;
    this.sun.shadow.camera.near = 4;
    this.sun.shadow.camera.far = 190;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcd8ee, 0x5a6e48, 0.72);
    this.scene.add(this.hemi);
    this.lanternLight = new THREE.PointLight(0xffb45e, 0, 13, 1.8);
    this.lanternLight.position.set(DOCK.x1 - 0.35, DOCK.deckY + 2.15, DOCK.z0 + 1.2);
    this.scene.add(this.lanternLight);

    // Sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: C("#6fa8d8") },
        uHorizon: { value: C("#f6e0bc") },
        uSunDir: { value: new THREE.Vector3(0.7, 0.34, -0.28).normalize() },
        uSunColor: { value: C("#ffd9a8") },
        uSunI: { value: 1 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_Position.z = gl_Position.w;
        }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uTop; uniform vec3 uHorizon;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunI;
        void main() {
          float h = clamp(vDir.y, -0.12, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(max(h, 0.0), 0.58));
          float sunAmt = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(sunAmt, 220.0) * 1.5 + pow(sunAmt, 9.0) * 0.32) * uSunI;
          col = mix(col, uHorizon, smoothstep(0.06, -0.12, vDir.y) * 0.7);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(540, 32, 18), this.skyMat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.scene.add(sky);

    // Stars
    {
      const n = 900;
      const positions = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = this.rnd() * Math.PI * 2;
        const e = Math.asin(this.rnd() * 0.96 + 0.04);
        const r = 490;
        positions[i * 3] = Math.cos(a) * Math.cos(e) * r;
        positions[i * 3 + 1] = Math.sin(e) * r;
        positions[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.stars = new THREE.Points(geo, new THREE.PointsMaterial({
        color: "#e8f0ff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false,
      }));
      this.stars.frustumCulled = false;
      this.scene.add(this.stars);
      // V2.3.0 milky way: a dense diagonal band of faint stars with a
      // brighter core, visible on clear nights (opacity follows the
      // same env "stars" factor as the star field).
      const mn = 1500;
      const mpos = new Float32Array(mn * 3);
      const tilt = 0.62;
      for (let i = 0; i < mn; i++) {
        const a = this.rnd() * Math.PI * 2;
        const band = (this.rnd() + this.rnd() + this.rnd() - 1.5) / 1.5; // -1..1, denser core
        const e = Math.asin(clamp(Math.sin(a) * Math.sin(tilt) + band * 0.16, -0.98, 0.98));
        const r = 488;
        mpos[i * 3] = Math.cos(a) * Math.cos(e) * r;
        mpos[i * 3 + 1] = Math.abs(Math.sin(e)) * r * 0.92 + 18;
        mpos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
      }
      const mgeo = new THREE.BufferGeometry();
      mgeo.setAttribute("position", new THREE.BufferAttribute(mpos, 3));
      this.milkyWay = new THREE.Points(mgeo, new THREE.PointsMaterial({
        color: "#cfdcff", size: 1.15, sizeAttenuation: false, transparent: true,
        opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      this.milkyWay.frustumCulled = false;
      this.scene.add(this.milkyWay);
    }

    // Clouds
    {
      const texA = cloudTexture(11);
      const texB = cloudTexture(23);
      for (let i = 0; i < 10; i++) {
        const mat = new THREE.SpriteMaterial({
          map: i % 2 ? texA : texB, transparent: true, opacity: 0.34 + this.rnd() * 0.22,
          depthWrite: false, fog: false,
        });
        const sprite = new THREE.Sprite(mat);
        const a = this.rnd() * Math.PI * 2;
        const r = 190 + this.rnd() * 170;
        sprite.position.set(Math.cos(a) * r, 105 + this.rnd() * 65, Math.sin(a) * r - 40);
        const w = 85 + this.rnd() * 110;
        sprite.scale.set(w, w * 0.36, 1);
        this.scene.add(sprite);
        this.clouds.push(sprite);
      }
    }

    this.buildMountains();
    this.buildTerrain();
    this.waterUniforms = this.buildWater();
    this.buildStream();
    const { treePositions, flowerAnchors, lilyPos } = this.buildVegetation();
    this.treeOccluders = treePositions;
    this.buildReflections(treePositions);
    this.buildUnderwaterStructures();
    this.buildDockAndProps();
    this.buildCamp();
    this.buildOcclusionProxies();
    this.buildParticles();

    // Fireflies
    {
      const n = 130;
      const positions = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const x = (this.rnd() - 0.5) * 130;
        const z = -34 + this.rnd() * 92;
        positions[i * 3] = x;
        positions[i * 3 + 1] = Math.max(0.5, terrainHeight(x, z)) + 0.5 + this.rnd() * 1.8;
        positions[i * 3 + 2] = z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.fireflies = new THREE.Points(geo, new THREE.PointsMaterial({
        map: softDiscTexture(), color: "#ffe98a", size: 0.16, transparent: true,
        opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      this.fireflies.frustumCulled = false;
      this.scene.add(this.fireflies);
    }

    // Rain streaks around the camera
    {
      const n = 650;
      const positions = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) {
        const x = (this.rnd() - 0.5) * 42;
        const y = this.rnd() * 22;
        const z = (this.rnd() - 0.5) * 42;
        positions.set([x, y, z, x + 0.06, y - 0.55, z], i * 6);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
        color: "#c4d8e2", transparent: true, opacity: 0.42,
      }));
      this.rain.visible = false;
      this.rain.frustumCulled = false;
      this.scene.add(this.rain);
    }

    this.buildSeasonalProps();

    // Ripple pool
    {
      const geo = new THREE.RingGeometry(0.42, 0.5, 40);
      geo.rotateX(-Math.PI / 2);
      for (let i = 0; i < 42; i++) {
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: "#eaf4f2", transparent: true, opacity: 0, depthWrite: false,
        }));
        mesh.visible = false;
        mesh.renderOrder = 4;
        this.scene.add(mesh);
        this.ripples.push({ mesh, t: 0, max: 1, active: false });
      }
    }

    // Splash droplets pool
    {
      const n = 420;
      const positions = new Float32Array(n * 3);
      positions.fill(-999);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.splashPoints = new THREE.Points(geo, new THREE.PointsMaterial({
        map: softDiscTexture(), color: "#eaf6fa", size: 0.075, transparent: true,
        opacity: 0.9, depthWrite: false,
      }));
      this.splashPoints.frustumCulled = false;
      this.scene.add(this.splashPoints);
      this.splashData = { vel: new Float32Array(n * 3), life: new Float32Array(n) };
    }

    this.animals = new Animals(
      {
        onObserve: (text, ecoId, pos) => {
          if (pos) this.observationMarker = { x: pos.x, z: pos.z, until: this.time + 6 };
          hooks.onObserve(text, ecoId, pos);
        },
        onSplash: (pos, big) => { this.addRipple(pos, big); this.burstSplash(pos, big ? 26 : 12); },
        terrainHeight,
        isVisible: (pos, maxDist) => this.isPointVisible(pos, maxDist),
        isBlocked: (x, z) => this.isGroundBlocked(x, z),
        isWater: (x, z) => isWaterAt(x, z),
      },
      treePositions, flowerAnchors, lilyPos, models,
    );
    this.scene.add(this.animals.group);

    // Rod view-model + line + bobber + fish
    const rod = this.buildRod(rodSkin);
    this.rodMats = rod.mats;
    this.spool = rod.spool;
    this.camera.add(this.rodGroup);
    this.lineMat = new LineMaterial({
      color: 0xf2f7ff, linewidth: 2.4, transparent: true, opacity: 0.96,
    });
    this.line = new Line2(new LineGeometry(), this.lineMat);
    this.line.frustumCulled = false;
    this.line.renderOrder = 6;
    this.scene.add(this.line);
    this.buildBobber();
    const fish = this.buildFishModel();
    this.fishModel = fish.group;
    this.fishParts = fish.parts;
    this.fishModel.visible = false;
    this.scene.add(this.fishModel);

    {
      // Gold destination marker: ring + centre dot + short light beam, so a
      // click always has an unmistakable visible result.
      const marker = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.34, 0.5, 40),
        new THREE.MeshBasicMaterial({ color: "#ffd76a", transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.13, 24),
        new THREE.MeshBasicMaterial({ color: "#fff3c4", transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }),
      );
      dot.rotation.x = -Math.PI / 2;
      dot.position.y = 0.012;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.09, 1.5, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: "#ffd76a", transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
      );
      beam.position.y = 0.75;
      marker.add(ring, dot, beam);
      marker.visible = false;
      marker.renderOrder = 5;
      this.scene.add(marker);
      this.moveMarker = marker;

      // Red X for sky / unreachable clicks (graphic feedback, no text).
      const reject = new THREE.Group();
      const xMat = new THREE.MeshBasicMaterial({ color: "#ff5a45", transparent: true, opacity: 0.95, depthWrite: false });
      for (const rot of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.11, 0.03), xMat);
        bar.rotation.z = rot;
        reject.add(bar);
      }
      reject.visible = false;
      reject.renderOrder = 7;
      this.scene.add(reject);
      this.rejectMarker = reject;
    }
    this.view = {
      phase: "idle", charge: 0, castT: 0, castTarget: null, bobberDip: 0,
      nibbleStrength: 0, biteStrength: 0,
      tension: 0, holding: false, surge: false, fightPos: null, catchT: 0,
      catchSpecies: null, baitColor: "#b5654a", rodSkin,
      fightMove: null, fightDir: 1, grilling: false,
    };

    this.pos.y = terrainHeight(this.pos.x, this.pos.z);
    this.eyeY = this.pos.y + 1.66;
    this.applySeasonTargets();
    this.resize();
    this.applyTier(this.budget.initialTier, true);
    this.updateChunkVisibility();
    // Texture memory estimate (V2.2.4 budget evidence): unique
    // textures x RGBA bytes x 1.33 for the mipmap chain.
    {
      const seen = new Set<THREE.Texture>();
      let bytes = 0;
      this.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material
          : mesh.material ? [mesh.material] : [];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap]) {
            if (!tex || seen.has(tex)) continue;
            seen.add(tex);
            const img = tex.image as { width?: number; height?: number } | undefined;
            if (img?.width && img?.height) bytes += img.width * img.height * 4 * 1.33;
          }
        }
      });
      this.textureBytesEstimate = Math.round(bytes);
    }
    this.buildMs = Math.round(performance.now() - buildStartedAt);
  }


  private registerSeasonalMat(mat: THREE.MeshStandardMaterial, kind: string, glow = false) {
    if (this.seasonalMats.some((entry) => entry.mat === mat)) return;
    this.seasonalMats.push({ mat, kind, target: mat.color.clone(), glow });
  }

  private buildSeasonalProps() {
    // Winter thin-ice patches around the shore/dock, with an open ice hole.
    const ice = new THREE.Group();
    const iceMat = new THREE.MeshStandardMaterial({
      color: "#dcecf2", transparent: true, opacity: 0, roughness: 0.32, metalness: 0.05,
      depthWrite: false,
    });
    this.iceMats.push(iceMat);
    const patches: [number, number, number, number, number][] = [
      [-34, -38, 17, 9, 0.4], [-8, -34, 20, 8, -0.2], [22, -35, 18, 8, 0.25],
      [45, -48, 15, 10, -0.5], [-42, -58, 16, 12, 0.7], [4, -88, 26, 10, 0.1],
      [38, -72, 18, 11, -0.35], [-24, -76, 18, 10, 0.5],
    ];
    for (const [x, z, rx, rz, rot] of patches) {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(1, 36), iceMat);
      patch.rotation.x = -Math.PI / 2;
      patch.rotation.z = rot;
      patch.scale.set(rx, rz, 1);
      patch.position.set(x, 0.055, z);
      patch.renderOrder = 4;
      ice.add(patch);
    }
    // Crack lines on the ice.
    const crackMat = new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0 });
    this.iceMats.push(crackMat as unknown as THREE.MeshStandardMaterial);
    for (let i = 0; i < 22; i++) {
      const cx = -38 + this.rnd() * 82;
      const cz = -84 + this.rnd() * 48;
      if (lakeNorm(cx, cz) > 0.96) continue;
      const pts: THREE.Vector3[] = [];
      let x = cx, z = cz;
      for (let j = 0; j < 5; j++) {
        pts.push(new THREE.Vector3(x, 0.07, z));
        x += (this.rnd() - 0.5) * 5;
        z += (this.rnd() - 0.5) * 3.4;
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), crackMat);
      line.renderOrder = 5;
      ice.add(line);
    }
    // Open ice-fishing hole beside the dock (dark water + pale rim).
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(1.18, 30),
      new THREE.MeshBasicMaterial({ color: "#102c38", transparent: true, opacity: 0, depthWrite: false }),
    );
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(ICE_HOLE.x, 0.075, ICE_HOLE.z);
    hole.renderOrder = 5;
    ice.add(hole);
    this.iceMats.push(hole.material as unknown as THREE.MeshStandardMaterial);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.09, 8, 30), iceMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(ICE_HOLE.x, 0.08, ICE_HOLE.z);
    rim.renderOrder = 5;
    ice.add(rim);
    ice.visible = false;
    this.scene.add(ice);
    this.iceGroup = ice;

    // Rainbow arcs over the lake (shown after rain clears).
    const rainbow = new THREE.Group();
    const colors = ["#e85a4a", "#f09a3e", "#f2d06b", "#6db56a", "#4a8ac9", "#7a6ac9"];
    colors.forEach((color, i) => {
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0, depthWrite: false, fog: false,
      });
      const arc = new THREE.Mesh(new THREE.TorusGeometry(96 - i * 2.4, 1.05, 8, 72, Math.PI), mat);
      arc.position.set(8, -2, -132);
      arc.scale.y = 0.58;
      arc.renderOrder = -2;
      rainbow.add(arc);
      this.rainbowMats.push(mat);
    });
    rainbow.visible = false;
    this.scene.add(rainbow);
    this.rainbowGroup = rainbow;

    // Snowfall around the camera (winter).
    const n = 650;
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      positions[i * 3] = (this.rnd() - 0.5) * 46;
      positions[i * 3 + 1] = this.rnd() * 24;
      positions[i * 3 + 2] = (this.rnd() - 0.5) * 46;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.snow = new THREE.Points(geo, new THREE.PointsMaterial({
      map: softDiscTexture(), color: "#ffffff", size: 0.14, transparent: true,
      opacity: 0.88, depthWrite: false,
    }));
    this.snow.visible = false;
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  private applySeasonTargets() {
    const season = this.season;
    const palettes: Record<string, Record<Season, [number, number, number]>> = {
      tree: { spring: [0.78, 1.26, 0.66], summer: [1, 1, 1], autumn: [1.5, 0.62, 0.3], winter: [0.6, 0.7, 0.84] },
      pine: { spring: [0.86, 1.14, 0.78], summer: [1, 1, 1], autumn: [1.0, 0.96, 0.72], winter: [0.76, 0.9, 1.06] },
      bush: { spring: [0.82, 1.2, 0.7], summer: [1, 1, 1], autumn: [1.32, 0.74, 0.42], winter: [0.68, 0.78, 0.92] },
      ground: { spring: [0.86, 1.22, 0.72], summer: [1, 1.02, 0.94], autumn: [1.24, 0.86, 0.52], winter: [1.55, 1.6, 1.72] },
      flower: { spring: [1.08, 1.04, 1.02], summer: [1, 1, 1], autumn: [1.02, 0.86, 0.72], winter: [0.9, 0.92, 0.96] },
      reed: { spring: [0.92, 1.1, 0.8], summer: [1, 1, 0.94], autumn: [1.18, 0.94, 0.58], winter: [1.04, 1.0, 0.9] },
      lily: { spring: [0.92, 1.1, 0.84], summer: [1, 1.04, 0.96], autumn: [1.08, 0.92, 0.66], winter: [0.9, 0.96, 1.0] },
      terrain: { spring: [1.32, 1.84, 1.2], summer: [1.58, 1.58, 1.48], autumn: [1.94, 1.32, 0.88], winter: [2.35, 2.45, 2.6] },
    };
    for (const entry of this.seasonalMats) {
      const rgb = palettes[entry.kind]?.[season] ?? [1, 1, 1];
      entry.target.setRGB(rgb[0], rgb[1], rgb[2]);
    }
    this.seasonFactorTargets = {
      tree: season === "winter" ? 0.84 : 1,
      pine: 1,
      bush: season === "winter" ? 0.9 : 1,
      ground: season === "winter" ? 0.58 : season === "autumn" ? 0.88 : 1,
      flower: season === "spring" ? 1 : season === "summer" ? 0.86 : season === "autumn" ? 0.34 : 0.05,
      reed: season === "winter" ? 0.68 : season === "autumn" ? 0.92 : 1,
      lily: season === "summer" ? 1 : season === "spring" ? 0.48 : season === "autumn" ? 0.55 : 0.08,
      leafdrift: season === "autumn" ? 1 : season === "spring" ? 0.38 : season === "summer" ? 0.2 : 0,
    };
    for (const bloom of this.lotusBlooms) {
      bloom.visible = season === "summer" || season === "spring";
      bloom.scale.setScalar(season === "summer" ? 1 : 0.62);
    }
    const leafMat = this.leaves?.material as THREE.PointsMaterial | undefined;
    if (leafMat) {
      if (season === "spring") { leafMat.color.set("#f2c6d4"); leafMat.opacity = 0.72; leafMat.size = 0.1; }
      else if (season === "summer") { leafMat.color.set("#a8c46a"); leafMat.opacity = 0.42; leafMat.size = 0.1; }
      else if (season === "autumn") { leafMat.color.set("#e08a3a"); leafMat.opacity = 0.95; leafMat.size = 0.14; }
      else { leafMat.opacity = 0; }
    }
    const moteMat = this.motes?.material as THREE.PointsMaterial | undefined;
    if (moteMat) {
      moteMat.opacity = season === "winter" ? 0 : season === "spring" ? 0.75 : season === "summer" ? 0.55 : 0.34;
      moteMat.color.set(season === "spring" ? "#fff0f4" : "#fff3cf");
    }
    const waterY = (season === "spring" ? 0.075 : season === "autumn" ? 0.0 : season === "winter" ? -0.01 : 0.02)
      + (this.weather === "rain" ? 0.025 : 0);
    if (this.waterMesh) this.waterMesh.position.y = waterY;
    for (const mesh of this.extraWaterMeshes) mesh.position.y = waterY - 0.004;
    if (this.streamMesh) {
      this.streamMesh.position.y = season === "spring" ? 0.09 : this.weather === "rain" ? 0.06 : season === "winter" ? -0.035 : 0;
    }
    // Clarity: clear enough to read underwater structure from the bank;
    // rain / fog murk it, winter ice still lets shapes show through.
    const clarity = (season === "spring" ? 0.92 : season === "winter" ? 0.8 : season === "autumn" ? 0.95 : 1)
      * (this.weather === "rain" ? 0.52 : this.weather === "fog" ? 0.72 : this.weather === "cloudy" ? 0.9 : 1);
    if (this.waterUniforms?.uClarity) this.waterUniforms.uClarity.value = clarity;
    for (const mat of this.ribbonMats) {
      const su = mat.uniforms;
      su.uFlow!.value = (season === "spring" ? 1.55 : season === "winter" ? 0.55 : season === "autumn" ? 0.92 : 1.05)
        * (this.weather === "rain" ? 1.32 : 1);
      su.uLeaf!.value = season === "autumn" ? 1 : season === "spring" ? 0.28 : season === "summer" ? 0.08 : 0;
      if (su.uClarity) su.uClarity.value = clarity;
    }
    if (this.snow) this.snow.visible = season === "winter";
    if (this.rain) this.rain.visible = this.weather === "rain" && season !== "winter";
  }

  // ---------- Landscape ----------

  private buildMountains() {
    const ridge = (radius: number, baseH: number, amp: number, color: string, seed: number) => {
      const rnd = mulberry(seed);
      const segs = 140;
      const positions: number[] = [];
      const colors: number[] = [];
      const col = new THREE.Color(color);
      const heights: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const h = baseH +
          Math.abs(Math.sin(a * 3 + seed)) * amp * 0.55 +
          Math.abs(Math.sin(a * 7.3 + seed * 2)) * amp * 0.3 +
          Math.abs(Math.sin(a * 15.7 + seed)) * amp * 0.18 +
          rnd() * amp * 0.08;
        heights.push(h);
      }
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const h0 = heights[i]!, h1 = heights[i + 1]!;
        const rIn = radius * 0.82;
        const quad: [number, number, number][] = [
          [Math.cos(a0) * rIn, -2, Math.sin(a0) * rIn - 38],
          [Math.cos(a1) * rIn, -2, Math.sin(a1) * rIn - 38],
          [Math.cos(a0) * radius, h0, Math.sin(a0) * radius - 38],
          [Math.cos(a1) * radius, h1, Math.sin(a1) * radius - 38],
        ];
        const idx = [0, 1, 2, 1, 3, 2];
        for (const j of idx) {
          const v = quad[j]!;
          positions.push(v[0], v[1], v[2]);
          const shade = 0.82 + (v[1] / (baseH + amp)) * 0.4;
          colors.push(col.r * shade, col.g * shade, col.b * shade);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colors), 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 1, flatShading: true,
      }));
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    };
    ridge(305, 24, 52, "#5a7490", 5);
    ridge(232, 14, 34, "#4a6a72", 9);
    ridge(172, 7, 20, "#3d5c46", 13);
  }

  private buildTerrain() {
    const size = 340;
    // Software GL: 118 segs keeps the same silhouette at ~45% of the
    // vertex/fragment load (176 was 62k triangles before anything else).
    const segs = this.softwareGL ? 118 : 176;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.getAttribute("position");
    const colors = new Float32Array(posAttr.count * 3);
    const grassDeep = C("#3c662e");
    const grassMeadow = C("#6d9a48");
    const grassDry = C("#93a856");
    const dirt = C("#9c815a");
    const dirtDark = C("#7d6440");
    const sand = C("#c9b586");
    const mud = C("#4c4a38");
    const rock = C("#7e8078");
    const tmp = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const h = terrainHeight(x, z);
      posAttr.setY(i, h);
      const n = Math.sin(x * 0.53 + z * 0.31) * 0.5 + Math.sin(x * 0.13 - z * 0.47) * 0.5;
      tmp.copy(grassDeep).lerp(grassMeadow, clamp(0.5 + n * 0.55, 0, 1));
      if (n > 0.55) tmp.lerp(grassDry, (n - 0.55) * 0.9);
      const d = lakeNorm(x, z);
      // Sandy shore band, mud under water.
      if (h < 0.62 && (d < 1.3 || pondNorm(x, z) < 1.3 || wetlandNorm(x, z) < 1.25)) {
        tmp.lerp(sand, smoothstep(0.62, 0.18, h) * 0.9);
      }
      if (h < 0.02) tmp.lerp(mud, smoothstep(0.02, -0.7, h) * 0.92);
      // Bottom type readable through clear water: pale sand shelf,
      // dark mud basin, grey-brown gravel, algae-green weed beds.
      if (h < 0.05) {
        const hab = habitatAt(x, z);
        if (hab.bottom === "沙底") tmp.lerp(C("#d8c493"), 0.82);
        else if (hab.bottom === "碎石" || hab.bottom === "浅滩") tmp.lerp(C("#9a9484"), 0.78);
        else if (hab.bottom === "礁石" || hab.bottom === "陡坎") tmp.lerp(C("#6e7268"), 0.72);
        else if (hab.bottom === "水草床" || hab.bottom === "荷塘" || hab.bottom === "芦苇根") tmp.lerp(C("#44543a"), 0.66);
        else if (hab.bottom === "泥底" || hab.bottom === "深潭") tmp.lerp(C("#3e3d30"), 0.8);
        else if (hab.bottom === "沉木") tmp.lerp(C("#54452f"), 0.7);
      }
      // Stream / outflow banks: wet dark earth, gravel in the channel.
      const s = distToStream(x, z);
      if (s.dist < 3.4) tmp.lerp(dirtDark, (1 - s.dist / 3.4) * 0.62);
      if (s.dist < 1.7) tmp.lerp(mud, (1 - s.dist / 1.7) * 0.55);
      const o = distToOutflow(x, z);
      if (o.dist < 3.2) tmp.lerp(dirtDark, (1 - o.dist / 3.2) * 0.58);
      if (o.dist < 1.8 && h < 0.1) tmp.lerp(C("#9a9484"), 0.62);
      // Dirt paths.
      // Natural dirt trail (V2.2.2): narrower, edge broken by noise
      // so it is not a flat brown ribbon; grass tint shows through.
      const pd = distToPaths(x, z);
      const edgeN = Math.sin(x * 1.9 + z * 2.7) * 0.5 + Math.sin(x * 0.7 - z * 1.3) * 0.5;
      const pathHalf = 1.32 + edgeN * 0.34;
      if (pd < pathHalf) {
        tmp.lerp(dirt, smoothstep(pathHalf, 0.55, pd) * 0.8);
        if (pd < 0.55) tmp.lerp(dirtDark, 0.22 + edgeN * 0.1);
      }
      const fine = Math.sin(x * 2.3 + z * 0.8) * Math.sin(z * 1.9 - x * 0.6);
      tmp.offsetHSL(0, 0, fine * 0.016);
      // Rocky high ground.
      if (h > 6.4) tmp.lerp(rock, smoothstep(6.4, 10.5, h) * 0.75);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    // V2.2.0 ground PBR: ambientCG Grass004 (CC0) colour + NormalGL,
    // bundled locally; procedural detail stays as the offline fallback
    // if the texture fails to decode. Vertex colours still separate
    // grass / dirt path / sand shore / mud / gravel bottom.
    const detail = groundTexture(4242);
    detail.repeat.set(88, 88);
    const mat = new THREE.MeshStandardMaterial({
      map: detail, vertexColors: true, roughness: 0.96, metalness: 0,
    });
    mat.color.setRGB(1.22, 1.22, 1.14);
    const texLoader = new THREE.TextureLoader();
    texLoader.load(groundGrassColorUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(96, 96);
      tex.anisotropy = this.budget.anisotropy;
      mat.map = tex;
      mat.needsUpdate = true;
    });
    texLoader.load(groundGrassNormalUrl, (tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(96, 96);
      tex.anisotropy = this.budget.anisotropy;
      mat.normalMap = tex;
      mat.normalScale.setScalar(0.5);
      mat.needsUpdate = true;
    });
    // Canopy dapple: slow-moving light flecks multiplied into the
    // diffuse so the forest floor reads sunlit-through-leaves even
    // where shadow-map resolution runs out.
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      this.windUniforms.push(shader.uniforms.uTime as { value: number });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vDappleWorld;")
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\nvDappleWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vDappleWorld;
          uniform float uTime;
          float dappleNoise(vec2 p) {
            return sin(p.x * 1.7 + sin(p.y * 1.3) * 2.1) * 0.5
                 + sin(p.y * 2.3 + sin(p.x * 0.9) * 1.7) * 0.35
                 + sin((p.x + p.y) * 4.1) * 0.15;
          }`,
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          {
            // Multi-material ground blend: grass vertex colour keeps the
            // green Grass004 detail; dirt path / sand shore / gravel /
            // mud (red >= green) fade the same detail to neutral grit,
            // so one PBR set reads as several ground materials.
            float grassiness = smoothstep(-0.02, 0.09, vColor.g - vColor.r);
            float grit = dot(diffuseColor.rgb, vec3(0.333)) * 1.14;
            diffuseColor.rgb = mix(vec3(grit), diffuseColor.rgb, grassiness);
            // V2.2.1 micro-relief: multi-scale ground mottling, worn
            // path-edge breakup and slope soil so the floor is not a
            // flat printed texture at close range.
            vec2 gp = vDappleWorld.xz;
            float micro = dappleNoise(gp * 2.6) * 0.5 + dappleNoise(gp * 7.5) * 0.32
                        + dappleNoise(gp * 19.0) * 0.18;
            diffuseColor.rgb *= 0.88 + micro * (0.12 + (1.0 - grassiness) * 0.16);
            float edgeNoise = smoothstep(0.25, 0.75, dappleNoise(gp * 3.4) * 0.5 + 0.5);
            diffuseColor.rgb = mix(diffuseColor.rgb,
              diffuseColor.rgb * vec3(0.82, 0.94, 0.72),
              (1.0 - grassiness) * edgeNoise * 0.45);
            vec3 slopeN = normalize(cross(dFdx(vDappleWorld), dFdy(vDappleWorld)));
            float slope = 1.0 - abs(slopeN.y);
            diffuseColor.rgb = mix(diffuseColor.rgb,
              diffuseColor.rgb * vec3(0.78, 0.72, 0.66),
              smoothstep(0.18, 0.55, slope) * 0.55);
            // Underwater caustics on the bed itself: sun lattices that
            // only appear below the waterline, fading with depth.
            float depthK = smoothstep(0.06, -0.25, vDappleWorld.y)
                         * smoothstep(-2.6, -0.7, vDappleWorld.y);
            float ca = sin(gp.x * 6.4 + uTime * 2.1 + sin(gp.y * 4.2 - uTime * 1.3) * 1.7);
            float cb = sin(gp.y * 5.6 - uTime * 1.8 + sin(gp.x * 3.4 + uTime) * 1.7);
            float caustic = pow(max(ca * cb, 0.0), 3.0);
            diffuseColor.rgb += vec3(0.55, 0.68, 0.6) * caustic * depthK * 0.34;
            float dn = dappleNoise(vDappleWorld.xz * 0.55 + vec2(uTime * 0.045, uTime * 0.03));
            float fleck = smoothstep(0.18, 0.85, dn);
            diffuseColor.rgb *= 0.93 + fleck * 0.17;
          }`,
        );
    };
    this.registerSeasonalMat(mat, "terrain");
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.terrainMesh = terrain;
    this.scene.add(terrain);
  }

  private buildWater(): Record<string, THREE.IUniform> {
    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uDeep: { value: C("#1d4a52") },
      uShallow: { value: C("#4a8a8a") },
      uSky: { value: C("#bcd9e8") },
      uSunDir: { value: new THREE.Vector3(0.7, 0.34, -0.28).normalize() },
      uSunColor: { value: C("#ffd9a8") },
      uSunI: { value: 1 },
      uRain: { value: 0 },
      uClarity: { value: 1 },
      uQuality: { value: 1 },
    };
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
        varying vec3 vWorld;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        varying vec3 vWorld;
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunI;
        uniform float uRain; uniform float uClarity; uniform float uQuality;
        float whash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float wnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(whash(i), whash(i + vec2(1.0, 0.0)), u.x),
                     mix(whash(i + vec2(0.0, 1.0)), whash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float waveH(vec2 p, float t) {
          float h = 0.0;
          h += sin(p.x * 1.35 + t * 1.15) * 0.32;
          h += sin(p.y * 1.9 - t * 0.9 + p.x * 0.6) * 0.26;
          h += sin((p.x + p.y) * 3.4 + t * 1.7) * 0.15;
          h += sin(length(p - vec2(8.0, -64.0)) * 1.7 - t * 1.3) * 0.12;
          h += sin(p.x * 8.5 - t * 2.6) * sin(p.y * 7.6 + t * 2.1) * 0.1;
          return h;
        }
        void main() {
          vec2 p = vWorld.xz;
          float e = 0.14;
          float hC = waveH(p, uTime);
          float hX = waveH(p + vec2(e, 0.0), uTime);
          float hZ = waveH(p + vec2(0.0, e), uTime);
          vec3 n = normalize(vec3(-(hX - hC) / e * 0.055, 1.0, -(hZ - hC) / e * 0.055));
          // Wind micro-ripples: two noise fields drifting across each
          // other break the analytic waves into living water (dropped
          // on the low tier / software GL).
          if (uQuality > 0.05) {
            float m1 = wnoise(p * 1.35 + vec2(uTime * 0.32, uTime * 0.19));
            float m2 = wnoise(p * 2.9 - vec2(uTime * 0.24, uTime * 0.41) + 7.0);
            n.xz += vec2(m1 - 0.5, m2 - 0.5) * 0.16 * uQuality;
            n = normalize(n);
          }
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 2.6);
          float radial = length(vUv - 0.5) * 2.0;
          vec3 base = mix(uShallow, uDeep, smoothstep(0.55, 0.98, radial));
          // V2.2.1 reflected scene: the reflected ray picks up sky at
          // steep angles and a dark, vertically-streaked tree line at
          // grazing angles, so the far shore forest mirrors in the lake
          // instead of a flat sky tint.
          vec3 reflDir = reflect(-viewDir, n);
          float treeBand = smoothstep(0.42, 0.08, reflDir.y);
          float streak = sin(atan(reflDir.x, reflDir.z) * 90.0 + sin(p.x * 1.4 + uTime * 0.7) * 2.4)
                       * sin(p.x * 2.2 - uTime * 0.9 + p.y * 1.7);
          vec3 treeRefl = mix(vec3(0.05, 0.13, 0.09), vec3(0.13, 0.26, 0.16),
                              clamp(streak * 0.5 + 0.5, 0.0, 1.0));
          vec3 reflCol = mix(uSky, treeRefl, treeBand * 0.82);
          vec3 col = mix(base, reflCol, clamp(fres * 0.96 + 0.1, 0.0, 1.0));
          vec3 refl = reflect(-normalize(uSunDir), n);
          float spec = pow(max(dot(refl, viewDir), 0.0), 190.0);
          col += uSunColor * spec * 1.7 * uSunI;
          float sparkle = pow(max(dot(refl, viewDir), 0.0), 36.0);
          col += uSunColor * sparkle * 0.16 * uSunI;
          // V2.2.0 caustic glitter: two counter-moving ripple lattices
          // brighten only where they cross, like sun through wavelets.
          float ca = sin(p.x * 5.2 + uTime * 1.9 + sin(p.y * 3.1 - uTime) * 1.6);
          float cb = sin(p.y * 4.6 - uTime * 1.6 + sin(p.x * 2.7 + uTime * 0.8) * 1.6);
          float caustic = pow(max(ca * cb, 0.0), 3.0);
          col += uSunColor * caustic * 0.3 * uSunI * (1.0 - radial * 0.35);
          // Shore foam lace.
          float foamBand = smoothstep(0.965, 0.995, radial);
          float lace = sin(radial * 190.0 - uTime * 1.6 + sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 22.0) * 2.2);
          float foam = foamBand * smoothstep(0.25, 0.95, lace) * 0.55;
          col = mix(col, vec3(0.94, 0.98, 0.97), foam);
          // Shore ripple bands travelling in toward the bank.
          float shoreBand = smoothstep(0.8, 0.97, radial) * smoothstep(1.0, 0.985, radial);
          float shoreWave = sin(radial * 150.0 - uTime * 2.1
            + wnoise(p * 0.8) * 5.0) * 0.5 + 0.5;
          col += vec3(0.75, 0.88, 0.86) * shoreBand * pow(shoreWave, 3.0) * 0.16 * uSunI;
          // Rain stipple: expanding rings in hashed cells.
          if (uRain > 0.01) {
            vec2 cell = floor(p * 2.1);
            vec2 centre = cell + 0.2 + 0.6 * vec2(whash(cell), whash(cell + 19.0));
            float ringR = fract(uTime * 0.85 + whash(cell + 7.0));
            float ringD = length(p * 2.1 - centre);
            float ring = smoothstep(0.06, 0.0, abs(ringD - ringR * 0.55))
              * (1.0 - ringR);
            col += vec3(0.85, 0.93, 0.92) * ring * 0.35 * uRain;
          }
          // Clear water: shallow structure (weed, logs, reef, ledge)
          // reads from the bank; deep centre stays darker. Rain murks it.
          float depthK = smoothstep(0.35, 0.97, radial);
          float alpha = mix(0.24, 0.78, depthK);
          alpha = mix(alpha, 0.92, (1.0 - uClarity) * 0.75);
          alpha = mix(alpha, 0.95, uRain * 0.35);
          alpha = clamp(alpha + fres * 0.16, 0.0, 0.96);
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    const geo = new THREE.CircleGeometry(1, 80);
    geo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(geo, this.waterMat);
    water.scale.set(LAKE.rx * 1.005, 1, LAKE.rz * 1.005);
    water.position.set(LAKE.x, 0.02, LAKE.z);
    water.renderOrder = 3;
    this.waterMesh = water;
    this.scene.add(water);
    // Forest pond + reed wetland surfaces share the clear-water shader.
    for (const body of [POND, WETLAND]) {
      const mesh = new THREE.Mesh(geo, this.waterMat);
      mesh.scale.set(body.rx * 1.01, 1, body.rz * 1.01);
      mesh.position.set(body.x, 0.016, body.z);
      mesh.renderOrder = 3;
      this.scene.add(mesh);
      this.extraWaterMeshes.push(mesh);
    }
    return uniforms;
  }

  /**
   * Dynamic flowing-water material (V2.2.1 rework). Not a scrolling
   * texture: per-vertex flow speed / foam / depth attributes encode
   * riffles (fast, foamy), deep pools (slow, dark), the falls step
   * and rock wakes; the fragment shader advects two-phase procedural
   * noise at the local speed (centre thread faster than the banks),
   * crossfading phases so the pattern never stretches or repeats.
   */
  private ribbonMaterial(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: C("#2a5e66") },
        uSky: { value: C("#bcd9e8") },
        uSunI: { value: 1 },
        uFlow: { value: 1 },
        uLeaf: { value: 0 },
        uClarity: { value: 1 },
        uQuality: { value: 1 },
      },
      vertexShader: `
        attribute float aFlow;
        attribute float aFoam;
        attribute float aDepth;
        attribute float aCross;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vFlow;
        varying float vFoam;
        varying float vDepth;
        varying float vCross;
        uniform float uTime;
        uniform float uFlow;
        void main() {
          vUv = uv;
          vFlow = aFlow;
          vFoam = aFoam;
          vDepth = aDepth;
          vCross = aCross;
          vec3 pos = position;
          // Small standing waves where the current runs fast.
          pos.y += sin(uv.y * 2.6 - uTime * (2.2 + 3.4 * aFlow * uFlow) + aCross * 3.1)
            * 0.014 * (0.35 + aFlow);
          pos.y += sin(uv.y * 6.3 - uTime * (3.6 + 4.5 * aFlow * uFlow) - aCross * 5.0)
            * 0.007 * aFoam;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vFlow;
        varying float vFoam;
        varying float vDepth;
        varying float vCross;
        uniform float uTime;
        uniform vec3 uDeep; uniform vec3 uSky; uniform float uSunI;
        uniform float uFlow; uniform float uLeaf; uniform float uClarity;
        uniform float uQuality;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = vnoise(p) * 0.58;
          v += vnoise(p * 2.13 + 7.3) * 0.28;
          v += vnoise(p * 4.41 + 13.7) * 0.14;
          return v;
        }
        // Two-phase flow advection: each phase slides downstream at the
        // local speed while its weight crossfades, so streaks form,
        // travel and dissolve instead of one pattern translating.
        float flowNoise(vec2 base, float speed, float scale) {
          float adv = speed * 1.9;
          float ph0 = fract(uTime * 0.13);
          float ph1 = fract(uTime * 0.13 + 0.5);
          vec2 warp = vec2(sin(base.y * 0.55 + uTime * 0.22) * 0.22, 0.0);
          float nA = fbm((base + warp + vec2(0.0, -ph0 * adv)) * scale);
          float nB = fbm((base - warp + vec2(0.0, -(ph1 - 0.5) * adv)) * scale);
          float wA = 1.0 - abs(ph0 - 0.5) * 2.0;
          return mix(nB, nA, wA);
        }
        void main() {
          float centreK = 1.0 - vCross * vCross;
          float speed = vFlow * uFlow * (0.42 + 0.78 * centreK);
          vec2 base = vec2(vCross * 1.9, vUv.y * 0.46);
          float n = flowNoise(base, speed, 1.55);
          float detail = uQuality > 0.5
            ? flowNoise(base * vec2(2.6, 1.7) + 4.7, speed * 1.65, 2.3)
            : n;
          float streak = smoothstep(0.42, 0.86, n * 0.62 + detail * 0.55);
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - abs(viewDir.y), 1.8);
          // Depth-graded body colour: shallow riffles run bright and
          // clear over gravel, pools go deep teal and slow.
          vec3 shallowCol = mix(uDeep, vec3(0.36, 0.62, 0.58), 0.55);
          vec3 body = mix(shallowCol, uDeep * 0.72, clamp(vDepth, 0.0, 1.0));
          body = mix(body, uDeep, centreK * 0.22);
          vec3 col = mix(body, uSky, clamp(fres * 0.8 + 0.13 + streak * 0.1, 0.0, 1.0));
          // Bankside tree reflection streaks, broken by the current.
          float bankRefl = smoothstep(0.55, 0.95, abs(vCross));
          col = mix(col, vec3(0.07, 0.17, 0.11),
                    bankRefl * (0.24 + 0.4 * streak) * (0.35 + fres * 0.65));
          // Sun glitter riding the fast thread.
          col += vec3(0.82, 0.92, 0.92) * pow(streak, 3.0) * (0.1 + 0.3 * speed) * uSunI;
          col += vec3(0.95, 0.99, 0.98) * pow(detail, 6.0) * 0.34 * uSunI;
          // Foam: baked-in zones (riffle / falls / rock wakes / banks)
          // gated by advected noise so it boils and breaks up.
          float foamN = flowNoise(base * vec2(3.4, 2.2) + 9.1, speed * 1.35, 2.6);
          float foamGate = foamN * 0.6 + detail * 0.55;
          float foamAmt = clamp(vFoam, 0.0, 1.0);
          float foam = smoothstep(1.02 - foamAmt * 0.78, 1.18 - foamAmt * 0.78, foamGate)
            * clamp(foamAmt * 1.35, 0.0, 1.0);
          float edgeLace = smoothstep(0.86, 1.0, abs(vCross))
            * smoothstep(0.35, 0.85, foamN + sin(vUv.y * 9.0 - uTime * speed * 3.0) * 0.18);
          foam = clamp(foam + edgeLace * 0.55, 0.0, 0.94);
          foam *= mix(0.55, 1.0, uQuality);
          col = mix(col, vec3(0.95, 0.98, 0.97), foam);
          // A few drifting leaf flecks in the shader (real instanced
          // leaves ride on top in autumn/spring).
          float leafCell = hash(vec2(floor(vCross * 4.0), floor(vUv.y * 0.8 - uTime * speed * 0.55)));
          float leaf = step(1.0 - uLeaf * 0.1, leafCell) * centreK;
          col = mix(col, vec3(0.8, 0.44, 0.16), leaf * 0.5);
          float alpha = mix(0.52, 0.88, clamp(vDepth, 0.0, 1.0));
          alpha = mix(alpha, 0.94, 1.0 - uClarity);
          alpha = clamp(alpha + foam * 0.3 + fres * 0.1, 0.0, 0.97);
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    this.ribbonMats.push(mat);
    return mat;
  }

  /** Flow profile along the inflow stream: speed / foam / depth zones. */
  private streamProfile(t: number): { speed: number; foam: number; depth: number } {
    const slope = Math.max(0, streamSurfaceAt(Math.max(0, t - 0.012)) - streamSurfaceAt(Math.min(1, t + 0.012)));
    const gauss = (c: number, w: number) => Math.exp(-Math.pow(t - c, 2) / w);
    let speed = 0.72 + slope * 5.2;
    speed += gauss(0.36, 0.004) * 0.85; // gravel riffle: fast + shallow
    speed += gauss(0.565, 0.0016) * 1.7; // falls step: fastest
    speed -= gauss(0.63, 0.0035) * 0.62; // plunge pool: slow swirl
    speed -= gauss(0.9, 0.004) * 0.42; // mouth pool
    speed -= gauss(0.97, 0.002) * 0.3;
    let foam = 0.1 + slope * 1.1;
    foam += gauss(0.36, 0.004) * 0.72;
    foam += gauss(0.565, 0.0022) * 1.0;
    foam += gauss(0.63, 0.003) * 0.5;
    foam += gauss(0.9, 0.004) * 0.3;
    const depth = clamp((streamSurfaceAt(t) - streamBedAt(t)) / 1.7, 0.06, 1);
    return { speed: clamp(speed, 0.16, 2.6), foam: clamp(foam, 0, 1), depth };
  }

  private outflowProfile(t: number): { speed: number; foam: number; depth: number } {
    const gauss = (c: number, w: number) => Math.exp(-Math.pow(t - c, 2) / w);
    let speed = 0.78;
    speed -= gauss(0.18, 0.01) * 0.45; // deep pool below the lake outlet
    speed += gauss(0.55, 0.008) * 0.8; // gravel riffle
    speed -= gauss(0.92, 0.006) * 0.35; // easing into the pond
    let foam = 0.1 + gauss(0.55, 0.008) * 0.68 + gauss(0.3, 0.006) * 0.3;
    const depth = clamp(0.55 - gauss(0.55, 0.008) * 0.42 + gauss(0.18, 0.01) * 0.45, 0.08, 1);
    return { speed: clamp(speed, 0.2, 1.9), foam: clamp(foam, 0, 1), depth };
  }

  /**
   * Multi-column flowing ribbon with per-vertex flow attributes and
   * baked rock-wake foam (V-shaped tails downstream of each boulder).
   */
  private buildFlowRibbon(
    curve: THREE.CatmullRomCurve3,
    surfaceAt: (t: number) => number,
    halfWidthAt: (t: number) => number,
    uvScale: number,
    profileAt: (t: number) => { speed: number; foam: number; depth: number },
    rocks: { t: number; cross: number; scale: number }[],
    samples: number,
  ) {
    const cols = 9;
    const positions: number[] = [];
    const uvs: number[] = [];
    const flows: number[] = [];
    const foams: number[] = [];
    const depths: number[] = [];
    const crosses: number[] = [];
    const indices: number[] = [];
    const approxLength = uvScale * 2.5;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const pnt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const halfW = halfWidthAt(t);
      const y = surfaceAt(t);
      const prof = profileAt(t);
      for (let j = 0; j < cols; j++) {
        const cross = -1 + (j / (cols - 1)) * 2;
        const px = pnt.x + side.x * cross * halfW;
        const pz = pnt.z + side.z * cross * halfW;
        positions.push(px, y - Math.abs(cross) * 0.02, pz);
        uvs.push((cross + 1) / 2, t * uvScale);
        flows.push(prof.speed);
        depths.push(prof.depth * (0.45 + 0.55 * (1 - cross * cross)));
        crosses.push(cross);
        let foam = prof.foam * (0.4 + 0.6 * (1 - Math.abs(cross)))
          + Math.pow(Math.abs(cross), 6) * 0.3;
        // Rock wakes: foam tail widening downstream of each boulder.
        for (const rock of rocks) {
          const downstream = (t - rock.t) * approxLength;
          if (downstream < -0.4 || downstream > 7) continue;
          const wakeHalf = 0.16 + downstream * 0.09;
          const lateral = Math.abs(cross - rock.cross);
          const tail = Math.exp(-Math.pow(lateral / Math.max(0.08, wakeHalf), 2))
            * Math.exp(-Math.max(0, downstream) / 3.4);
          foam += tail * 0.85;
          // Bow foam just upstream of the rock face.
          if (downstream < 0) foam += Math.exp(-Math.pow(lateral / 0.2, 2)) * 0.5;
        }
        foams.push(clamp(foam, 0, 1));
      }
      if (i < samples) {
        for (let j = 0; j < cols - 1; j++) {
          const a = i * cols + j;
          indices.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
    geo.setAttribute("aFlow", new THREE.BufferAttribute(new Float32Array(flows), 1));
    geo.setAttribute("aFoam", new THREE.BufferAttribute(new Float32Array(foams), 1));
    geo.setAttribute("aDepth", new THREE.BufferAttribute(new Float32Array(depths), 1));
    geo.setAttribute("aCross", new THREE.BufferAttribute(new Float32Array(crosses), 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.ribbonMaterial());
    mesh.renderOrder = 3;
    this.scene.add(mesh);
    return mesh;
  }

  /** Boulders sitting in the current (the wakes above belong to these). */
  private buildStreamRocks(
    curve: THREE.CatmullRomCurve3,
    surfaceAt: (t: number) => number,
    halfWidthAt: (t: number) => number,
    rocks: { t: number; cross: number; scale: number }[],
  ) {
    if (!rocks.length) return;
    const geo = new THREE.DodecahedronGeometry(0.55, 0);
    const posAttr = geo.getAttribute("position");
    const rnd = mulberry(424242);
    for (let i = 0; i < posAttr.count; i++) {
      const k = 0.82 + rnd() * 0.36;
      posAttr.setXYZ(i, posAttr.getX(i) * k, posAttr.getY(i) * k * 0.78, posAttr.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: "#6d6a61", roughness: 0.92, flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, rocks.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    rocks.forEach((rock, i) => {
      const pnt = curve.getPoint(rock.t);
      const tan = curve.getTangent(rock.t);
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const halfW = halfWidthAt(rock.t);
      const pos = new THREE.Vector3(
        pnt.x + side.x * rock.cross * halfW,
        surfaceAt(rock.t) - rock.scale * 0.3,
        pnt.z + side.z * rock.cross * halfW,
      );
      e.set(rnd() * 0.7, rnd() * Math.PI * 2, rnd() * 0.7);
      q.setFromEuler(e);
      m.compose(pos, q, new THREE.Vector3(
        rock.scale * (0.9 + rnd() * 0.5),
        rock.scale * (0.62 + rnd() * 0.4),
        rock.scale * (0.9 + rnd() * 0.5),
      ));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color().setHSL(0.09 + rnd() * 0.04, 0.08 + rnd() * 0.1, 0.34 + rnd() * 0.16));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.visualCounts.streamRocks += rocks.length;
  }

  private buildStream(): THREE.ShaderMaterial {
    const streamHalfW = (t: number) => {
      const poolWiden = 1 + Math.exp(-Math.pow(t - 0.63, 2) / 0.004) * 0.8
        + Math.exp(-Math.pow(t - 0.9, 2) / 0.005) * 0.55;
      return lerp(1.3, 2.25, t) * poolWiden;
    };
    const streamRocks = [
      { t: 0.3, cross: -0.35, scale: 0.75 }, { t: 0.345, cross: 0.42, scale: 0.9 },
      { t: 0.375, cross: -0.1, scale: 0.65 }, { t: 0.42, cross: 0.55, scale: 0.8 },
      { t: 0.48, cross: -0.5, scale: 0.7 }, { t: 0.525, cross: 0.3, scale: 0.85 },
      { t: 0.6, cross: -0.62, scale: 1.05 }, { t: 0.645, cross: 0.58, scale: 0.95 },
      { t: 0.72, cross: -0.4, scale: 0.7 }, { t: 0.8, cross: 0.45, scale: 0.75 },
      { t: 0.87, cross: -0.55, scale: 0.85 }, { t: 0.93, cross: 0.5, scale: 0.7 },
    ];
    const stream = this.buildFlowRibbon(
      streamCurve, streamSurfaceAt, streamHalfW, 46,
      (t) => this.streamProfile(t), streamRocks, 170,
    );
    this.streamMesh = stream;
    this.buildStreamRocks(streamCurve, streamSurfaceAt, streamHalfW, streamRocks);
    // Outflow river: lake -> deep pool -> gravel riffle -> forest pond,
    // then a small outlet leaving the pond eastward.
    const outflowHalfW = (t: number) => lerp(2.3, 1.7, t)
      * (1 + Math.exp(-Math.pow(t - 0.18, 2) / 0.01) * 0.5);
    const outflowRocks = [
      { t: 0.3, cross: 0.4, scale: 0.8 }, { t: 0.5, cross: -0.35, scale: 0.9 },
      { t: 0.58, cross: 0.3, scale: 0.7 }, { t: 0.72, cross: -0.5, scale: 0.75 },
      { t: 0.86, cross: 0.35, scale: 0.65 },
    ];
    this.buildFlowRibbon(
      outflowCurve, outflowSurfaceAt, outflowHalfW, 30,
      (t) => this.outflowProfile(t), outflowRocks, 110,
    );
    this.buildStreamRocks(outflowCurve, outflowSurfaceAt, outflowHalfW, outflowRocks);
    this.buildFlowRibbon(
      pondOutletCurve, () => 0.0, () => 1.25, 14,
      () => ({ speed: 0.55, foam: 0.16, depth: 0.3 }),
      [{ t: 0.45, cross: -0.3, scale: 0.55 }], 50,
    );

    // Falls: animated falling sheet + boiling foam disc + spiral
    // vortex in the plunge pool (all shader-driven, time-fed below).
    const fallsT = 0.565;
    const fp = streamCurve.getPoint(fallsT);
    const ftan = streamCurve.getTangent(fallsT);
    const topY = streamSurfaceAt(0.52);
    const botY = streamSurfaceAt(0.63);
    const fallsNoise = `
      float fhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float fnoise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(fhash(i), fhash(i + vec2(1.0, 0.0)), u.x),
                   mix(fhash(i + vec2(0.0, 1.0)), fhash(i + vec2(1.0, 1.0)), u.x), u.y);
      }`;
    const sheetMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uSunI: { value: 1 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uSunI;
        ${fallsNoise}
        void main() {
          // Streaks accelerating downward, breaking into spray at base.
          float fall = vUv.y + uTime * (1.5 + (1.0 - vUv.y) * 1.6);
          float streak = fnoise(vec2(vUv.x * 16.0, fall * 5.0)) * 0.6
            + fnoise(vec2(vUv.x * 34.0 + 5.0, fall * 10.0)) * 0.4;
          float body = smoothstep(0.28, 0.78, streak);
          float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float spray = smoothstep(0.32, 0.0, vUv.y)
            * smoothstep(0.35, 0.85, fnoise(vec2(vUv.x * 22.0, vUv.y * 9.0 - uTime * 3.4)));
          vec3 col = mix(vec3(0.62, 0.78, 0.8), vec3(0.96, 0.99, 0.98), body * 0.7 + spray * 0.5);
          float alpha = clamp((0.34 + body * 0.55 + spray * 0.4) * edge, 0.0, 0.94);
          gl_FragColor = vec4(col * (0.72 + uSunI * 0.38), alpha);
        }`,
    });
    this.fallsMats.push(sheetMat);
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, Math.max(0.7, topY - botY + 0.35), 1, 6),
      sheetMat,
    );
    sheet.position.set(fp.x, (topY + botY) / 2, fp.z);
    sheet.rotation.y = Math.atan2(ftan.x, ftan.z);
    sheet.rotation.x = 0.32;
    sheet.renderOrder = 4;
    this.scene.add(sheet);
    // Boiling foam where the falls land.
    const foamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uSunI: { value: 1 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uSunI;
        ${fallsNoise}
        void main() {
          vec2 c = vUv - 0.5;
          float r = length(c) * 2.0;
          float ang = atan(c.y, c.x);
          float boil = fnoise(vec2(ang * 3.2 + uTime * 0.7, r * 6.0 - uTime * 2.6)) * 0.62
            + fnoise(c * 18.0 + uTime * 1.3) * 0.38;
          float foam = smoothstep(0.34, 0.82, boil) * smoothstep(1.0, 0.55, r);
          vec3 col = vec3(0.94, 0.98, 0.97) * (0.74 + uSunI * 0.36);
          gl_FragColor = vec4(col, foam * 0.82);
        }`,
    });
    this.fallsMats.push(foamMat);
    const foamDisc = new THREE.Mesh(new THREE.CircleGeometry(2.5, 30), foamMat);
    foamDisc.rotation.x = -Math.PI / 2;
    foamDisc.position.set(fp.x + ftan.x * 1.6, botY + 0.045, fp.z + ftan.z * 1.6);
    foamDisc.renderOrder = 4;
    this.scene.add(foamDisc);
    // Slow spiral vortex downstream of the foam.
    const vortexMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uSunI: { value: 1 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uSunI;
        ${fallsNoise}
        void main() {
          vec2 c = vUv - 0.5;
          float r = length(c) * 2.0;
          float ang = atan(c.y, c.x) + uTime * 0.55 + r * 4.2;
          float arms = sin(ang * 3.0) * 0.5 + 0.5;
          float broken = fnoise(vec2(ang * 2.0, r * 7.0 - uTime * 0.8));
          float foam = smoothstep(0.62, 0.95, arms * 0.55 + broken * 0.55)
            * smoothstep(1.0, 0.6, r) * smoothstep(0.08, 0.34, r);
          vec3 col = vec3(0.92, 0.97, 0.96) * (0.74 + uSunI * 0.36);
          gl_FragColor = vec4(col, foam * 0.66);
        }`,
    });
    this.fallsMats.push(vortexMat);
    const vortex = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), vortexMat);
    vortex.rotation.x = -Math.PI / 2;
    vortex.position.set(fp.x + ftan.x * 3.1, botY + 0.05, fp.z + ftan.z * 3.1);
    vortex.renderOrder = 4;
    this.scene.add(vortex);
    // Mist sprites at the falls base (bob in place; not clouds).
    const mistTex = softDiscTexture();
    for (let i = 0; i < 6; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: mistTex, color: "#eef6f4", transparent: true, opacity: 0.13, depthWrite: false,
      }));
      const base = new THREE.Vector3(
        fp.x + ftan.x * (1.2 + this.rnd() * 1.4) + (this.rnd() - 0.5) * 1.7,
        botY + 0.35 + this.rnd() * 0.85,
        fp.z + ftan.z * (1.2 + this.rnd() * 1.4) + (this.rnd() - 0.5) * 1.7,
      );
      sprite.position.copy(base);
      sprite.scale.setScalar(1.5 + this.rnd() * 1.7);
      this.scene.add(sprite);
      this.mistSprites.push({ sprite, base, phase: this.rnd() * Math.PI * 2 });
    }
    this.buildDriftLeaves();
    return stream.material as THREE.ShaderMaterial;
  }

  /**
   * Real leaves riding the current: instanced quads advected along
   * the stream/outflow curves at the local flow speed, spinning and
   * bobbing. Density follows season (autumn full, winter none) and
   * quality tier via densityMeshes.
   */
  private buildDriftLeaves() {
    const total = 120;
    const geo = new THREE.PlaneGeometry(0.17, 0.24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: "#ffffff", roughness: 0.85, side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, total);
    mesh.renderOrder = 4;
    const rnd = mulberry(918273);
    const data: NonNullable<World3D["driftLeaves"]>["data"] = [];
    const palette = ["#d97c2e", "#c9552c", "#e0a83c", "#a86a2e", "#7d9b3a", "#e8c8d8"];
    for (let i = 0; i < total; i++) {
      data.push({
        outflow: i >= 84,
        t: 0.04 + rnd() * 0.93,
        cross: (rnd() * 2 - 1) * 0.72,
        phase: rnd() * Math.PI * 2,
        spin: (rnd() - 0.5) * 1.6,
        speedK: 0.8 + rnd() * 0.45,
      });
      mesh.setColorAt(i, new THREE.Color(palette[Math.floor(rnd() * palette.length)]!));
    }
    this.scene.add(mesh);
    this.driftLeaves = { mesh, data };
    this.densityMeshes.push({ mesh, full: total, seasonKind: "leafdrift", cx: 0, cz: 0, radius: 400, cull: [999, 999, 999], tris: 2 });
    this.visualCounts.driftLeaves = total;
  }

  private updateDriftLeaves(dt: number, t: number) {
    if (!this.driftLeaves) return;
    const { mesh, data } = this.driftLeaves;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const scale = new THREE.Vector3(1, 1, 1);
    const seasonFlow = this.season === "spring" ? 1.5 : this.season === "winter" ? 0.55 : 1;
    for (let i = 0; i < data.length; i++) {
      const leaf = data[i]!;
      const curve = leaf.outflow ? outflowCurve : streamCurve;
      const prof = leaf.outflow ? this.outflowProfile(leaf.t) : this.streamProfile(leaf.t);
      const length = leaf.outflow ? 62 : 115;
      leaf.t += (dt * prof.speed * 0.82 * leaf.speedK * seasonFlow) / length;
      if (leaf.t > 0.985) {
        leaf.t = 0.03 + this.rnd() * 0.05;
        leaf.cross = (this.rnd() * 2 - 1) * 0.72;
      }
      const pnt = curve.getPoint(leaf.t);
      const tan = curve.getTangent(leaf.t);
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const halfW = leaf.outflow ? 1.9 : lerp(1.3, 2.25, leaf.t);
      const sway = Math.sin(t * 0.7 + leaf.phase) * 0.14;
      const pos = new THREE.Vector3(
        pnt.x + side.x * (leaf.cross + sway) * halfW,
        (leaf.outflow ? outflowSurfaceAt(leaf.t) : streamSurfaceAt(leaf.t))
          + 0.045 + Math.sin(t * 2.1 + leaf.phase * 3) * 0.012,
        pnt.z + side.z * (leaf.cross + sway) * halfW,
      );
      e.set(
        Math.sin(t * 1.7 + leaf.phase) * 0.16,
        Math.atan2(tan.x, tan.z) + leaf.phase + t * leaf.spin * (0.4 + prof.speed * 0.4),
        Math.cos(t * 1.4 + leaf.phase) * 0.14,
      );
      q.setFromEuler(e);
      m.compose(pos, q, scale);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Shoreline tree reflections (V2.2.1): wavy dark canopy streak cards
   * lying on the lake/pond surface, stretched from each shore tree
   * toward open water. Combined with the water shader's grazing-angle
   * tree band, the far forest visibly mirrors in the lake. Opacity
   * follows daylight (updated in updateEnvironment).
   */
  private buildReflections(treePositions: THREE.Vector3[]) {
    const rnd = mulberry(777001);
    type Tr = { pos: THREE.Vector3; rotY: number; scale: number; scaleY?: number; scaleZ?: number; tint?: THREE.Color };
    const list: Tr[] = [];
    for (const t of treePositions) {
      const bodies = [
        { c: LAKE, norm: lakeNorm(t.x, t.z) },
        { c: POND, norm: pondNorm(t.x, t.z) },
        { c: WETLAND, norm: wetlandNorm(t.x, t.z) },
      ];
      for (const body of bodies) {
        if (body.norm < 1.02 || body.norm > 1.38) continue;
        const dx = body.c.x - t.x;
        const dz = body.c.z - t.z;
        const dist = Math.max(0.001, Math.hypot(dx, dz));
        const len = 6 + rnd() * 7;
        const cx = t.x + (dx / dist) * len * 0.42;
        const cz = t.z + (dz / dist) * len * 0.42;
        if (!isWaterAt(cx, cz)) continue;
        list.push({
          pos: new THREE.Vector3(cx, 0.045, cz),
          rotY: Math.atan2(dx, dz),
          scale: 2.6 + rnd() * 2.6,
          scaleZ: len,
          tint: new THREE.Color().setHSL(0.33 + rnd() * 0.04, 0.3, 0.55 + rnd() * 0.3),
        });
        break;
      }
    }
    if (!list.length) return;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: reflectionTexture(60606), transparent: true, opacity: 0.34,
      depthWrite: false, side: THREE.DoubleSide,
    });
    this.reflectionMats.push(mat);
    this.addChunked(geo, mat, list, {
      cell: 52, cull: [70, 100, 130], renderOrder: 4, receiveShadow: false,
    });
    this.visualCounts.reflections = list.length;
  }

  // ---------- Vegetation ----------

  private card(w: number, h: number, pos: THREE.Vector3, rotY: number, tiltX: number): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(w, h);
    const m = new THREE.Matrix4()
      .makeRotationY(rotY)
      .multiply(new THREE.Matrix4().makeRotationX(tiltX))
      .setPosition(pos);
    geo.applyMatrix4(m);
    return geo;
  }

  private branchGeo(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number): THREE.BufferGeometry {
    const dir = to.clone().sub(from);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(r1, r0, len, 7);
    geo.translate(0, len / 2, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    geo.applyQuaternion(quat);
    geo.translate(from.x, from.y, from.z);
    return geo;
  }

  private pineGeometry(seed: number): { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry } {
    const rnd = mulberry(seed);
    const trunkParts: THREE.BufferGeometry[] = [];
    const canopyParts: THREE.BufferGeometry[] = [];
    const height = 6.4 + rnd() * 2.2;
    const lean = (rnd() - 0.5) * 0.5;
    let prev = new THREE.Vector3(0, -0.3, 0);
    const segments = 5;
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const p = new THREE.Vector3(lean * t * t, height * t, (rnd() - 0.5) * 0.16);
      trunkParts.push(this.branchGeo(prev, p, 0.3 * (1 - t * 0.72), 0.3 * (1 - (t + 0.2) * 0.72)));
      prev = p;
    }
    // Root flare.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd();
      trunkParts.push(this.branchGeo(
        new THREE.Vector3(0, 0.55, 0),
        new THREE.Vector3(Math.cos(a) * 0.62, -0.25, Math.sin(a) * 0.62),
        0.13, 0.05,
      ));
    }
    // Whorls of drooping needle sprays.
    const levels = 8;
    for (let l = 0; l < levels; l++) {
      const t = l / (levels - 1);
      const y = height * (0.34 + t * 0.62);
      const spread = lerp(2.15, 0.55, Math.pow(t, 0.8));
      const count = 5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + l * 0.62 + rnd() * 0.5;
        const end = new THREE.Vector3(
          lean * Math.pow(y / height, 2) + Math.cos(a) * spread,
          y - spread * 0.24,
          Math.sin(a) * spread,
        );
        trunkParts.push(this.branchGeo(
          new THREE.Vector3(lean * Math.pow(y / height, 2), y, 0), end, 0.055, 0.018,
        ));
        const cardW = spread * 1.25;
        canopyParts.push(this.card(cardW, cardW * 0.72, end.clone().add(new THREE.Vector3(0, 0.16, 0)), -a + Math.PI / 2, -0.42));
        canopyParts.push(this.card(cardW * 0.8, cardW * 0.6, end.clone().add(new THREE.Vector3(0, 0.34, 0)), -a, -0.2));
      }
    }
    // Leader spike.
    canopyParts.push(this.card(0.9, 1.5, new THREE.Vector3(lean, height + 0.42, 0), rnd() * 3, 0.1));
    canopyParts.push(this.card(0.9, 1.5, new THREE.Vector3(lean, height + 0.42, 0), rnd() * 3 + 1.57, 0.1));
    return {
      trunk: mergeGeometries(trunkParts) ?? trunkParts[0]!,
      canopy: mergeGeometries(canopyParts) ?? canopyParts[0]!,
    };
  }

  private broadleafGeometry(seed: number, birch: boolean): { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry } {
    const rnd = mulberry(seed);
    const trunkParts: THREE.BufferGeometry[] = [];
    const canopyParts: THREE.BufferGeometry[] = [];
    const trunkH = birch ? 4.6 + rnd() * 1.4 : 3.1 + rnd() * 1.1;
    const lean = (rnd() - 0.5) * (birch ? 0.9 : 0.55);
    const baseR = birch ? 0.17 : 0.34;
    let prev = new THREE.Vector3(0, -0.3, 0);
    for (let i = 1; i <= 4; i++) {
      const t = i / 4;
      const p = new THREE.Vector3(lean * t * t, trunkH * t, (rnd() - 0.5) * 0.2);
      trunkParts.push(this.branchGeo(prev, p, baseR * (1 - t * 0.55), baseR * (1 - (t + 0.25) * 0.55)));
      prev = p;
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd();
      trunkParts.push(this.branchGeo(
        new THREE.Vector3(0, 0.5, 0),
        new THREE.Vector3(Math.cos(a) * (birch ? 0.4 : 0.7), -0.25, Math.sin(a) * (birch ? 0.4 : 0.7)),
        baseR * 0.45, 0.04,
      ));
    }
    const crownCenter = new THREE.Vector3(lean, trunkH + (birch ? 1.7 : 1.45), 0);
    const crownR = birch ? 1.85 : 2.5;
    const branchCount = birch ? 6 : 5;
    const clusterCenters: THREE.Vector3[] = [];
    for (let i = 0; i < branchCount; i++) {
      const a = (i / branchCount) * Math.PI * 2 + rnd() * 0.9;
      const reach = crownR * (0.62 + rnd() * 0.4);
      const end = new THREE.Vector3(
        crownCenter.x + Math.cos(a) * reach,
        crownCenter.y + (rnd() - 0.35) * crownR * 0.75,
        Math.sin(a) * reach,
      );
      const start = new THREE.Vector3(lean * 0.72, trunkH * 0.86, 0);
      const mid = start.clone().lerp(end, 0.55).add(new THREE.Vector3(0, 0.34, 0));
      trunkParts.push(this.branchGeo(start, mid, baseR * 0.52, baseR * 0.3));
      trunkParts.push(this.branchGeo(mid, end, baseR * 0.3, 0.035));
      clusterCenters.push(end);
      // Sub-twigs.
      for (let j = 0; j < 3; j++) {
        const twigEnd = end.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.5, rnd() * 0.8, (rnd() - 0.5) * 1.5));
        trunkParts.push(this.branchGeo(end, twigEnd, 0.035, 0.012));
        clusterCenters.push(twigEnd);
      }
    }
    clusterCenters.push(crownCenter.clone().add(new THREE.Vector3(0, crownR * 0.42, 0)));
    for (const center of clusterCenters) {
      const cards = birch ? 3 : 3;
      for (let i = 0; i < cards; i++) {
        const size = (birch ? 1.55 : 2.05) * (0.75 + rnd() * 0.55);
        const pos = center.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.9));
        canopyParts.push(this.card(size, size * 0.86, pos, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.9));
      }
    }
    return {
      trunk: mergeGeometries(trunkParts) ?? trunkParts[0]!,
      canopy: mergeGeometries(canopyParts) ?? canopyParts[0]!,
    };
  }

  private placeInstances(
    mesh: THREE.InstancedMesh,
    transforms: {
      pos: THREE.Vector3; rotY: number; scale: number; tint?: THREE.Color;
      rotX?: number; rotZ?: number; scaleY?: number; scaleZ?: number;
    }[],
  ) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const euler = new THREE.Euler();
    transforms.forEach((tr, i) => {
      euler.set(tr.rotX ?? 0, tr.rotY, tr.rotZ ?? 0, "YXZ");
      q.setFromEuler(euler);
      m.compose(tr.pos, q, new THREE.Vector3(tr.scale, tr.scaleY ?? tr.scale, tr.scaleZ ?? tr.scale));
      mesh.setMatrixAt(i, m);
      if (tr.tint) mesh.setColorAt(i, tr.tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** Split transforms into spatial grid chunks with centre/radius. */
  private chunkTransforms(
    transforms: ChunkTransform[], cell: number,
  ): { list: ChunkTransform[]; cx: number; cz: number; radius: number }[] {
    const buckets = new Map<string, ChunkTransform[]>();
    for (const tr of transforms) {
      const key = `${Math.floor(tr.pos.x / cell)},${Math.floor(tr.pos.z / cell)}`;
      const list = buckets.get(key) ?? [];
      list.push(tr);
      buckets.set(key, list);
    }
    return [...buckets.values()].map((list) => {
      let cx = 0;
      let cz = 0;
      for (const tr of list) { cx += tr.pos.x; cz += tr.pos.z; }
      cx /= list.length;
      cz /= list.length;
      let radius = 0;
      for (const tr of list) {
        radius = Math.max(radius, Math.hypot(tr.pos.x - cx, tr.pos.z - cz));
      }
      return { list, cx, cz, radius: radius + 3 };
    });
  }

  /**
   * Chunked instancing (V2.2.4): one InstancedMesh per spatial cell
   * so frustum culling actually works, registered for per-tier
   * distance culling + density scaling.
   */
  private addChunked(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    transforms: ChunkTransform[],
    opts: {
      cell?: number; cull?: TierDist; castShadow?: boolean;
      receiveShadow?: boolean; customDepthMaterial?: THREE.Material;
      seasonKind?: string; weight?: number; fixed?: boolean;
      renderOrder?: number;
    } = {},
  ): THREE.InstancedMesh[] {
    if (!transforms.length) return [];
    const meshes: THREE.InstancedMesh[] = [];
    const tris = geometryTris(geo);
    for (const chunk of this.chunkTransforms(transforms, opts.cell ?? 40)) {
      const mesh = new THREE.InstancedMesh(geo, mat, chunk.list.length);
      mesh.castShadow = opts.castShadow ?? false;
      mesh.receiveShadow = opts.receiveShadow ?? true;
      if (opts.customDepthMaterial) mesh.customDepthMaterial = opts.customDepthMaterial;
      if (opts.renderOrder !== undefined) mesh.renderOrder = opts.renderOrder;
      this.placeInstances(mesh, chunk.list);
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      this.densityMeshes.push({
        mesh, full: chunk.list.length, seasonKind: opts.seasonKind,
        weight: opts.weight, cx: chunk.cx, cz: chunk.cz,
        radius: chunk.radius, cull: opts.cull ?? [90, 120, 160],
        tris, fixed: opts.fixed,
      });
      meshes.push(mesh);
    }
    return meshes;
  }

  /** Shared matte materials for far-tree card impostors. */
  private getLowTreeMats() {
    if (this.lowTreeMats) return this.lowTreeMats;
    const broadCanopy = windify(new THREE.MeshStandardMaterial({
      map: leafClusterTexture(["#46683a", "#527a42", "#5d8a4a", "#3d5f36", "#6b9455"], 505, 40),
      alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.05,
    }), 0.05, 6, this.windUniforms);
    const pineCanopy = windify(new THREE.MeshStandardMaterial({
      map: pineNeedleTexture(404),
      alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.05,
    }), 0.04, 6.5, this.windUniforms);
    const trunk = new THREE.MeshStandardMaterial({
      map: barkTexture("#5e4630", "#3c2a1a", "#7d5f40", 101),
      roughness: 1, envMapIntensity: 0.05,
    });
    this.registerSeasonalMat(broadCanopy, "tree", true);
    this.registerSeasonalMat(pineCanopy, "pine", true);
    this.lowTreeMats = { broadCanopy, pineCanopy, trunk };
    return this.lowTreeMats;
  }

  /**
   * Distance-cull chunks and swap tree LOD by player position.
   * Rings (V2.4.0): near (0-25m) hero models + blade grass + detail
   * shadows, mid (25-60m) simplified models + grass cards, far
   * (60m+) leaf-card impostors blended into fog — shape and colour
   * only. The LOD swap uses an overlap band: inside switch±band
   * both the model and its impostor render, so crossing the ring
   * boundary cross-fades through the fog/alpha cards instead of
   * popping; hysteresis keeps boundary chunks from flickering.
   * Chunk refresh runs ~5Hz or after 3m of movement, so upgrades
   * stream in a few chunks at a time rather than all at once.
   */
  private updateChunkVisibility() {
    this.lastChunkX = this.pos.x;
    this.lastChunkZ = this.pos.z;
    const band = this.budget.kind === "desktop" ? 5 : 3.5;
    for (const group of this.lodGroups) {
      const edge = Math.hypot(this.pos.x - group.cx, this.pos.z - group.cz) - group.radius;
      const sw = group.switchDist[this.tier];
      if (group.high && edge > sw + band + 3) group.high = false;
      else if (!group.high && edge < sw - band) group.high = true;
      group.edge = edge;
    }
    for (const d of this.densityMeshes) {
      const edge = Math.hypot(this.pos.x - d.cx, this.pos.z - d.cz) - d.radius;
      let visible = edge < d.cull[this.tier];
      if (visible && d.lodGroup !== undefined) {
        const group = this.lodGroups[d.lodGroup];
        const sw = group ? group.switchDist[this.tier] : 60;
        // Overlap band: model fades out only past switch+band,
        // impostor fades in from switch-band; both draw inside it.
        visible = d.lodLevel === 0 ? edge < sw + band : edge > sw - band;
      }
      d.mesh.visible = visible;
    }
  }

  /** Apply tier density fraction x governor density x season factor. */
  private applyDensity() {
    const frac = this.budget.densityFrac[this.tier];
    for (const d of this.densityMeshes) {
      if (d.fixed) { d.mesh.count = d.full; continue; }
      const seasonK = d.seasonKind ? (this.seasonFactors[d.seasonKind] ?? 1) : 1;
      const weightK = this.softwareGL ? (d.weight ?? 1) : 1;
      d.mesh.count = Math.min(d.full, Math.max(0,
        Math.floor(d.full * frac * this.densityMul * weightK * seasonK)));
    }
    for (const d of this.seasonalMeshes) {
      d.mesh.count = Math.min(d.full, Math.max(0,
        Math.floor(d.full * (this.seasonFactors[d.kind] ?? 1))));
    }
  }

  private buildVegetation(): { treePositions: THREE.Vector3[]; flowerAnchors: THREE.Vector3[]; lilyPos: THREE.Vector3 | null } {
    const rnd = mulberry(13579);
    const treePositions: THREE.Vector3[] = [];
    const flowerAnchors: THREE.Vector3[] = [];
    const models = this.models;

    const scatterOk = (x: number, z: number, pathClear = 2.9) => {
      if (lakeNorm(x, z) < 1.06) return false;
      if (pondNorm(x, z) < 1.1 || wetlandNorm(x, z) < 1.08) return false;
      if (distToPaths(x, z) < pathClear) return false;
      if (distToStream(x, z).dist < 4 || distToOutflow(x, z).dist < 3.8) return false;
      // Clearings stay genuinely open (deer herd must be seeable).
      if (CLEARINGS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r * 0.92)) return false;
      if (x > DOCK.x0 - 2 && x < DOCK.x1 + 2 && z > DOCK.z0 - 2 && z < DOCK.z1 + 3) return false;
      return true;
    };

    // Sample tree spots: denser away from the clearing, ring of far forest.
    const spots: { x: number; z: number; far: boolean }[] = [];
    let guard = 0;
    while (spots.length < 472 && guard++ < 26000) {
      const a = rnd() * Math.PI * 2;
      // Bias toward the lived-in centre so spawn/paths read as forest,
      // while still filling the expanded outer woodland.
      const r = rnd() < 0.6
        ? 10 + Math.pow(rnd(), 1.35) * 50
        : 54 + Math.pow(rnd(), 0.8) * 53;
      const x = WORLD_CENTER.x + Math.cos(a) * r;
      const z = 6 + Math.sin(a) * r * 0.96;
      if (!scatterOk(x, z)) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.7)) continue;
      spots.push({ x, z, far: false });
    }
    // Deterministic clusters flanking the paths and clearing edges.
    guard = 0;
    let pathTrees = 0;
    while (pathTrees < 132 && guard++ < 8000) {
      const path = PATHS[Math.floor(rnd() * PATHS.length)]!;
      const seg = Math.floor(rnd() * (path.length - 1));
      const [ax, az] = path[seg]!;
      const [bx, bz] = path[seg + 1]!;
      const t = rnd();
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      const len = Math.max(0.001, Math.hypot(bx - ax, bz - az));
      const side = rnd() < 0.5 ? -1 : 1;
      const off = 4.2 + rnd() * 5.5;
      const x = px + (-(bz - az) / len) * side * off + (rnd() - 0.5) * 2;
      const z = pz + ((bx - ax) / len) * side * off + (rnd() - 0.5) * 2;
      if (!scatterOk(x, z, 3.1)) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.4)) continue;
      spots.push({ x, z, far: false });
      pathTrees++;
    }
    guard = 0;
    let farCount = 0;
    while (farCount < 238 && guard++ < 12000) {
      const a = rnd() * Math.PI * 2;
      const r = 106 + rnd() * 52;
      const x = WORLD_CENTER.x + Math.cos(a) * r;
      const z = WORLD_CENTER.z + Math.sin(a) * r * 0.94;
      if (lakeNorm(x, z) < 1.04) continue;
      spots.push({ x, z, far: true });
      farCount++;
    }
    for (const spot of spots) {
      if (!spot.far) {
        const y = terrainHeight(spot.x, spot.z) - 0.12;
        treePositions.push(new THREE.Vector3(spot.x, y, spot.z));
        this.colliders.push({ x: spot.x, z: spot.z, r: 0.46 });
      }
    }

    type Transform = {
      pos: THREE.Vector3; rotY: number; scale: number; tint?: THREE.Color;
      scaleY?: number; scaleZ?: number;
    };
    const groundScatter = (
      count: number,
      accept: (x: number, z: number, h: number) => boolean,
      radius = 106,
    ): Transform[] => {
      const out: Transform[] = [];
      let tries = 0;
      while (out.length < count && tries++ < count * 8) {
        const a = rnd() * Math.PI * 2;
        const r = Math.pow(rnd(), 0.52) * radius;
        const x = WORLD_CENTER.x + Math.cos(a) * r;
        const z = 6 + Math.sin(a) * r * 0.96;
        const h = terrainHeight(x, z);
        if (pondNorm(x, z) < 1.05 || wetlandNorm(x, z) < 1.03 || distToOutflow(x, z).dist < 2.3) continue;
        if (!accept(x, z, h)) continue;
        out.push({
          pos: new THREE.Vector3(x, h - 0.03, z),
          rotY: rnd() * Math.PI * 2,
          scale: 0.75 + rnd() * 0.7,
          tint: new THREE.Color().setHSL(0.25 + rnd() * 0.06, 0.16, 0.84 + rnd() * 0.16),
        });
      }
      return out;
    };

    /** Instance every primitive of a downloaded model with shared transforms. */
    const instanceModel = (
      key: string,
      transforms: Transform[],
      opts: {
        sway?: number; swayHeight?: number; density?: boolean; shadows?: boolean;
        seasonKind?: string; forceFoliage?: boolean; densityScale?: number;
        cell?: number; cull?: TierDist; lod?: "broad" | "pine";
      } = {},
    ): boolean => {
      const model = models?.get(key);
      if (!model || !transforms.length) return false;
      const parts = modelParts(model);
      // Software-GL density weight by model triangle count (V2.2.3):
      // a 4k-tri tree costs ~40x a grass card, so heavy models thin
      // out first on software rasterizers; real GPUs ignore weight.
      const modelTris = parts.reduce((sum, part) => sum + geometryTris(part.geometry), 0);
      const weight = clamp(1600 / Math.max(1, modelTris), 0.32, 1)
        * (opts.densityScale ?? 1);
      const partMats = parts.map((part) => {
        let material = part.material;
        // Hero trees are single-material whole-tree meshes (no leaf
        // material name), so wind/season handling is forced for them.
        const isFoliage = opts.forceFoliage || /leaf|leaves|flower|fern|grass/i.test(part.name);
        if ((opts.sway && isFoliage) || (opts.seasonKind && isFoliage)) {
          const cloned = (part.material as THREE.MeshStandardMaterial).clone();
          material = opts.sway && isFoliage
            ? windify(cloned, opts.sway, opts.swayHeight ?? 6, this.windUniforms)
            : cloned;
          if (opts.seasonKind) this.registerSeasonalMat(cloned, opts.seasonKind, isFoliage);
        }
        let depthMat: THREE.Material | undefined;
        if (/leaf|leaves/i.test(part.name)) {
          const std = part.material as THREE.MeshStandardMaterial;
          if (std.map) {
            depthMat = new THREE.MeshDepthMaterial({
              depthPacking: THREE.RGBADepthPacking, map: std.map, alphaTest: 0.42,
            });
          }
        }
        return { part, material, depthMat };
      });
      // V2.2.4 chunked instancing + tree LOD: each spatial chunk
      // frustum/distance-culls on its own; tree chunks beyond the
      // switch distance render a ~20-tri card impostor instead of
      // the 1.6k-9.5k-tri downloaded model.
      const chunks = this.chunkTransforms(transforms, opts.cell ?? 44);
      const lowMats = opts.lod ? this.getLowTreeMats() : null;
      const lowCanopyGeo = opts.lod === "pine" ? triPlanes(3.3, 5.6, 1.5)
        : opts.lod === "broad" ? triPlanes(4.6, 3.9, 2.5) : null;
      const lowTrunkGeo = opts.lod
        ? new THREE.CylinderGeometry(0.13, 0.21, opts.lod === "pine" ? 3.6 : 3.0, 6)
        : null;
      if (lowTrunkGeo) lowTrunkGeo.translate(0, (opts.lod === "pine" ? 3.6 : 3.0) / 2, 0);
      for (const chunk of chunks) {
        let lodGroup: number | undefined;
        if (opts.lod) {
          lodGroup = this.lodGroups.length;
          this.lodGroups.push({
            cx: chunk.cx, cz: chunk.cz, radius: chunk.radius,
            switchDist: [...this.budget.lodSwitch] as TierDist,
            high: true,
          });
        }
        const register = (
          mesh: THREE.InstancedMesh, tris: number, lodLevel?: 0 | 1,
        ) => {
          this.placeInstances(mesh, chunk.list);
          mesh.computeBoundingSphere();
          this.scene.add(mesh);
          this.densityMeshes.push({
            mesh, full: chunk.list.length, seasonKind: opts.seasonKind,
            weight, cx: chunk.cx, cz: chunk.cz, radius: chunk.radius,
            cull: opts.cull ?? [90, 120, 160], tris,
            fixed: !opts.density, lodGroup, lodLevel,
          });
        };
        for (const { part, material, depthMat } of partMats) {
          const mesh = new THREE.InstancedMesh(part.geometry, material, chunk.list.length);
          mesh.castShadow = opts.shadows !== false;
          mesh.receiveShadow = true;
          if (depthMat) mesh.customDepthMaterial = depthMat;
          register(mesh, geometryTris(part.geometry), opts.lod ? 0 : undefined);
        }
        if (opts.lod && lowMats && lowCanopyGeo && lowTrunkGeo) {
          const canopy = new THREE.InstancedMesh(
            lowCanopyGeo,
            opts.lod === "pine" ? lowMats.pineCanopy : lowMats.broadCanopy,
            chunk.list.length,
          );
          canopy.receiveShadow = true;
          register(canopy, geometryTris(lowCanopyGeo), 1);
          const trunk = new THREE.InstancedMesh(lowTrunkGeo, lowMats.trunk, chunk.list.length);
          trunk.receiveShadow = true;
          // Trunk takes no instance tint (bark texture carries colour).
          const savedTints = chunk.list.map((tr) => tr.tint);
          chunk.list.forEach((tr) => { tr.tint = undefined; });
          register(trunk, geometryTris(lowTrunkGeo), 1);
          chunk.list.forEach((tr, i) => { tr.tint = savedTints[i]; });
        }
      }
      return true;
    };

    const hasTrees = Boolean(models?.get("tree1") && models?.get("pine1"));
    if (hasTrees) {
      // --- Downloaded Quaternius trees, instanced ---
      const variants: { key: string; share: number; scale: [number, number] }[] = [
        { key: "tree1", share: 0.16, scale: [0.82, 1.22] },
        { key: "tree2", share: 0.15, scale: [0.82, 1.22] },
        { key: "tree3", share: 0.14, scale: [0.95, 1.35] },
        { key: "tree4", share: 0.13, scale: [0.95, 1.4] },
        { key: "pine1", share: 0.13, scale: [1.0, 1.5] },
        { key: "pine2", share: 0.12, scale: [0.9, 1.3] },
        { key: "pine3", share: 0.11, scale: [0.8, 1.15] },
        { key: "twisted1", share: 0.03, scale: [0.42, 0.58] },
        { key: "dead1", share: 0.03, scale: [0.55, 0.8] },
      ];
      const perVariant = new Map<string, Transform[]>();
      const perVariantFar = new Map<string, Transform[]>();
      // V2.2.0 hero trees: downloaded realistic pine/oak (Mint CC0,
      // simplified) take the near spots a player actually walks past —
      // path edges, lakeshore, spawn clearing rim — while the instanced
      // Quaternius forest fills mid/far ground. Hero models are
      // origin-centred, so y offsets use their measured bounds.
      const heroPine: Transform[] = [];
      const heroOak: Transform[] = [];
      // Crown anchors for the V2.2.1 leaf-cluster / branch overlay that
      // breaks up stylized whole-polygon canopies in the near field.
      const crownAnchors: { x: number; y: number; z: number; r: number; pine: boolean; score: number }[] = [];
      const anchorScore = (x: number, z: number) =>
        Math.min(distToPaths(x, z), Math.hypot(x, z - 24) * 0.7,
          Math.max(0, lakeNorm(x, z) - 1) * 55, Math.max(0, pondNorm(x, z) - 1) * 40);
      const hasHero = Boolean(models?.get("hero-pine") && models?.get("hero-oak"));
      for (const spot of spots) {
        if (hasHero && !spot.far && heroPine.length + heroOak.length < Math.round(76 * this.budget.detailScale)) {
          const nearPath = distToPaths(spot.x, spot.z) < 16;
          const nearSpawn = Math.hypot(spot.x, spot.z - 24) < 42;
          const nearShore = lakeNorm(spot.x, spot.z) < 1.45;
          const nearPond = pondNorm(spot.x, spot.z) < 1.9;
          if ((nearPath || nearSpawn || nearShore || nearPond) && rnd() < 0.58) {
            const groundY = terrainHeight(spot.x, spot.z);
            if (rnd() < 0.46) {
              const scale = 4.5 + rnd() * 1.5; // 1.89m model -> 8.5-11.3m
              heroPine.push({
                pos: new THREE.Vector3(spot.x, groundY + 0.949 * scale - 0.18, spot.z),
                rotY: rnd() * Math.PI * 2, scale,
                scaleY: scale * (0.92 + rnd() * 0.2),
                scaleZ: scale * (0.9 + rnd() * 0.2),
                tint: new THREE.Color().setHSL(0.29 + rnd() * 0.04, 0.18, 0.88 + rnd() * 0.14),
              });
              crownAnchors.push({
                x: spot.x, y: groundY + scale * 1.28, z: spot.z,
                r: scale * 0.34, pine: true, score: anchorScore(spot.x, spot.z),
              });
            } else {
              const scale = 4.9 + rnd() * 1.5; // 1.43m model -> 7-9.2m
              heroOak.push({
                pos: new THREE.Vector3(spot.x, groundY + 0.721 * scale - 0.18, spot.z),
                rotY: rnd() * Math.PI * 2, scale,
                scaleY: scale * (0.9 + rnd() * 0.22),
                scaleZ: scale * (0.9 + rnd() * 0.2),
                tint: new THREE.Color().setHSL(0.25 + rnd() * 0.05, 0.16, 0.88 + rnd() * 0.14),
              });
              crownAnchors.push({
                x: spot.x, y: groundY + scale * 1.02, z: spot.z,
                r: scale * 0.42, pine: false, score: anchorScore(spot.x, spot.z),
              });
            }
            continue;
          }
        }
        let pick = rnd();
        let chosen = variants[0]!;
        for (const v of variants) {
          if (pick < v.share) { chosen = v; break; }
          pick -= v.share;
          chosen = v;
        }
        const scale = lerp(chosen.scale[0], chosen.scale[1], rnd()) * (spot.far ? 1.3 : 1);
        const bucket = spot.far ? perVariantFar : perVariant;
        const list = bucket.get(chosen.key) ?? [];
        list.push({
          pos: new THREE.Vector3(spot.x, terrainHeight(spot.x, spot.z) - 0.14, spot.z),
          rotY: rnd() * Math.PI * 2,
          scale,
          // Non-uniform proportions + wider hue spread break up the
          // cloned-tree repetition (V2.2.0).
          scaleY: scale * (0.88 + rnd() * 0.34),
          scaleZ: scale * (0.86 + rnd() * 0.28),
          tint: new THREE.Color().setHSL(0.23 + rnd() * 0.09, 0.12 + rnd() * 0.14, 0.8 + rnd() * 0.22),
        });
        bucket.set(chosen.key, list);
        if (!spot.far && chosen.key !== "dead1") {
          const pine = chosen.key.startsWith("pine");
          crownAnchors.push({
            x: spot.x,
            y: terrainHeight(spot.x, spot.z) + (pine ? 5.1 : 4.5) * scale,
            z: spot.z, r: (pine ? 1.55 : 2.05) * scale,
            pine, score: anchorScore(spot.x, spot.z),
          });
        }
      }
      for (const [key, list] of perVariant) {
        list.sort((a, b) => anchorScore(a.pos.x, a.pos.z) - anchorScore(b.pos.x, b.pos.z));
        instanceModel(key, list, {
          sway: 0.055, swayHeight: 7, density: true, cell: this.budget.treeCell,
          cull: [120, 150, 185],
          lod: key.startsWith("pine") ? "pine" : key.startsWith("tree") ? "broad" : undefined,
          seasonKind: key.startsWith("pine") ? "pine" : key.startsWith("tree") ? "tree" : "bush",
        });
      }
      // Hero trees: whole-tree PBR meshes, gentle crown sway in local
      // units (model is ~1.9 units tall before instance scaling).
      this.heroTreeCount = heroPine.length + heroOak.length;
      this.visualCounts.heroTrees = this.heroTreeCount;
      // Density tiers keep the nearest hero trees first.
      heroPine.sort((a, b) => anchorScore(a.pos.x, a.pos.z) - anchorScore(b.pos.x, b.pos.z));
      heroOak.sort((a, b) => anchorScore(a.pos.x, a.pos.z) - anchorScore(b.pos.x, b.pos.z));
      instanceModel("hero-pine", heroPine, {
        sway: 0.006, swayHeight: 0.95, density: true, cell: this.budget.treeCell + 6,
        cull: [85, 115, 145],
        seasonKind: "pine", forceFoliage: true, densityScale: 1.7,
      });
      instanceModel("hero-oak", heroOak, {
        sway: 0.007, swayHeight: 0.72, density: true, cell: this.budget.treeCell + 6,
        cull: [85, 115, 145],
        seasonKind: "tree", forceFoliage: true, densityScale: 1.7,
      });
      // Far forest ring: same downloaded models, no shadow casting.
      for (const [key, list] of perVariantFar) {
        list.sort((a, b) => anchorScore(a.pos.x, a.pos.z) - anchorScore(b.pos.x, b.pos.z));
        instanceModel(key, list, {
          sway: 0.04, swayHeight: 7, density: true, shadows: false, densityScale: 0.45,
          cell: this.budget.treeCell + 10, cull: [120, 150, 185],
          lod: key.startsWith("pine") ? "pine" : key.startsWith("tree") ? "broad" : undefined,
          seasonKind: key.startsWith("pine") ? "pine" : key.startsWith("tree") ? "tree" : "bush",
        });
      }
      // V2.2.1 crown overlay: layered leaf-cluster cards + visible
      // branch forks + root flares on near/mid trees, so crowns read
      // as layered foliage with hue variation, not one polygon blob.
      crownAnchors.sort((a, b) => a.score - b.score);
      const leafList: Transform[] = [];
      const needleList: Transform[] = [];
      const branchParts: THREE.BufferGeometry[] = [];
      const rootList: Transform[] = [];
      crownAnchors.forEach((anchor, ai) => {
        const clusters = Math.round((anchor.pine ? 4 : 6) * this.budget.detailScale);
        for (let i = 0; i < clusters; i++) {
          const a = rnd() * Math.PI * 2;
          const rr = anchor.r * (0.45 + rnd() * 0.62);
          const px = anchor.x + Math.cos(a) * rr;
          const pz = anchor.z + Math.sin(a) * rr;
          const py = anchor.y + (rnd() - 0.42) * anchor.r * 0.95;
          const tr: Transform = {
            pos: new THREE.Vector3(px, py - 0.8, pz),
            rotY: rnd() * Math.PI * 2,
            scale: (anchor.pine ? 0.62 : 0.78) + rnd() * 0.42,
            tint: new THREE.Color().setHSL(
              (anchor.pine ? 0.3 : 0.24) + rnd() * 0.08,
              0.16 + rnd() * 0.14, 0.52 + rnd() * 0.24,
            ),
          };
          (anchor.pine ? needleList : leafList).push(tr);
          // Visible forked branches on the nearest trees.
          if (ai < 90 && i < 2) {
            const groundY = terrainHeight(anchor.x, anchor.z);
            const start = new THREE.Vector3(anchor.x, groundY + (anchor.y - groundY) * 0.62, anchor.z);
            const end = new THREE.Vector3(px, py, pz);
            const mid = start.clone().lerp(end, 0.55).add(new THREE.Vector3(0, 0.22, 0));
            branchParts.push(this.branchGeo(start, mid, 0.032, 0.022));
            branchParts.push(this.branchGeo(mid, end, 0.022, 0.009));
          }
        }
        if (ai < 420) {
          rootList.push({
            pos: new THREE.Vector3(anchor.x, terrainHeight(anchor.x, anchor.z) - 0.07, anchor.z),
            rotY: rnd() * Math.PI * 2,
            scale: 0.75 + rnd() * 0.65,
            tint: new THREE.Color().setHSL(0.08, 0.24, 0.55 + rnd() * 0.25),
          });
        }
      });
      const overlay = (
        list: Transform[], tex: THREE.Texture, kind: string,
      ) => {
        if (!list.length) return;
        const mat = windify(new THREE.MeshStandardMaterial({
          map: tex, alphaTest: 0.46, side: THREE.DoubleSide, roughness: 1,
          envMapIntensity: 0.05,
        }), 0.075, 6.5, this.windUniforms);
        this.registerSeasonalMat(mat, kind, true);
        this.addChunked(triPlanes(1.5, 1.3, -0.62), mat, list, {
          cell: 40, cull: this.budget.kind === "desktop" ? [56, 80, 108] : [50, 72, 95], seasonKind: kind,
          customDepthMaterial: new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.46,
          }),
        });
      };
      this.visualCounts.crownOverlay = leafList.length + needleList.length;
      overlay(leafList, leafClusterTexture(["#46683a", "#527a42", "#5d8a4a", "#6b9455", "#3d5f36"], 505, 40), "tree");
      overlay(needleList, pineNeedleTexture(404), "pine");
      if (branchParts.length) {
        const branches = new THREE.Mesh(
          mergeGeometries(branchParts) ?? branchParts[0]!,
          new THREE.MeshStandardMaterial({
            map: barkTexture("#5e4630", "#3c2a1a", "#7d5f40", 101),
            color: "#cbb493", roughness: 0.96,
          }),
        );
        branches.castShadow = true;
        branches.receiveShadow = true;
        this.scene.add(branches);
      }
      if (rootList.length) {
        this.addChunked(
          new THREE.CylinderGeometry(0.3, 0.52, 0.3, 9),
          new THREE.MeshStandardMaterial({
            map: barkTexture("#6b5138", "#443322", "#8f7150", 202), roughness: 1,
            envMapIntensity: 0.05,
          }),
          rootList, { cell: 44, cull: [38, 52, 68] },
        );
      }
    } else {
      this.buildProceduralTrees(spots, rnd);
    }

    // --- Downloaded ground cover (with procedural fallbacks) ---
    const coverAccept = (pathClear: number) => (x: number, z: number, h: number) =>
      h > 0.25 && lakeNorm(x, z) > 1.03 && distToPaths(x, z) > pathClear
      && distToStream(x, z).dist > 2.4 && Math.hypot(x, z - 24) > 4.6;

    const bushList = groundScatter(268, coverAccept(2.8));
    bushList.forEach((t) => { t.scale *= 0.4 + rnd() * 0.36; });
    this.bushOccluders = bushList.map((t) => t.pos.clone());
    if (!instanceModel("bush", bushList, { sway: 0.03, swayHeight: 1.4, density: true, seasonKind: "bush", cell: 40, cull: [42, 58, 75] })) {
      this.buildProceduralBushes(bushList, rnd);
    }
    const bushFlowerList = groundScatter(118, coverAccept(2.9));
    bushFlowerList.forEach((t) => { t.scale *= 0.4 + rnd() * 0.34; });
    instanceModel("bushflowers", bushFlowerList, { sway: 0.03, swayHeight: 1.4, density: true, seasonKind: "flower", cell: 40, cull: [42, 58, 75] });

    const fernList = groundScatter(540, coverAccept(2.2));
    fernList.forEach((t) => { t.scale *= 0.11 + rnd() * 0.07; t.pos.y += 0.02; });
    if (!instanceModel("fern", fernList, { sway: 0.035, swayHeight: 0.5, density: true, shadows: false, seasonKind: "ground", cell: 36, cull: [36, 50, 66] })) {
      this.buildProceduralFerns(groundScatter(420, coverAccept(2.2)));
    }

    const plantList = groundScatter(660, coverAccept(2.0));
    plantList.forEach((t) => { t.scale *= 0.34 + rnd() * 0.34; });
    instanceModel("plant", plantList, { sway: 0.04, swayHeight: 0.9, density: true, shadows: false, seasonKind: "ground", cell: 36, cull: [36, 50, 66] });

    const flowerList = groundScatter(395, (x, z, h) =>
      h > 0.3 && lakeNorm(x, z) > 1.02 && distToPaths(x, z) > 1.6 && distToStream(x, z).dist > 2 && Math.hypot(x, z - 24) > 3.6);
    flowerList.forEach((t) => { t.scale *= 0.34 + rnd() * 0.26; });
    if (instanceModel("flowergroup", flowerList, { sway: 0.04, swayHeight: 0.7, density: true, shadows: false, seasonKind: "flower", cell: 36, cull: [36, 50, 66] })) {
      for (let i = 0; i < flowerList.length; i += 16) {
        const p = flowerList[i]!.pos;
        flowerAnchors.push(new THREE.Vector3(p.x, p.y + 0.5, p.z));
      }
    }

    // Mushrooms near tree bases.
    {
      const list: Transform[] = [];
      for (let i = 0; i < 115 && treePositions.length; i++) {
        const t = treePositions[Math.floor(rnd() * treePositions.length)]!;
        const a = rnd() * Math.PI * 2;
        const r = 0.7 + rnd() * 1.6;
        const x = t.x + Math.cos(a) * r;
        const z = t.z + Math.sin(a) * r;
        list.push({
          pos: new THREE.Vector3(x, terrainHeight(x, z) - 0.02, z),
          rotY: rnd() * Math.PI * 2, scale: 0.8 + rnd() * 1.6,
        });
      }
      if (!instanceModel("mushroom", list, { shadows: false, density: true, cell: 36, cull: [28, 40, 52] })) {
        this.buildProceduralMushrooms(list);
      }
    }

    // Rocks: downloaded models along shore / stream / forest.
    {
      const rockKeys = ["rock1", "rock2", "rock3"];
      const perRock = new Map<string, Transform[]>();
      let placed = 0;
      let tries = 0;
      while (placed < 305 && tries++ < 9000) {
        const mode = rnd();
        let x: number, z: number;
        if (mode < 0.42) {
          const a = rnd() * Math.PI * 2;
          const d = 0.985 + rnd() * 0.09;
          x = LAKE.x + Math.cos(a) * LAKE.rx * d;
          z = LAKE.z + Math.sin(a) * LAKE.rz * d;
          if (z > -20) continue;
        } else if (mode < 0.68) {
          const t = rnd();
          const pnt = streamCurve.getPoint(t);
          const side = rnd() < 0.5 ? -1 : 1;
          x = pnt.x + side * (1.5 + rnd() * 1.6);
          z = pnt.z + (rnd() - 0.5) * 2;
        } else {
          const a = rnd() * Math.PI * 2;
          const r = 10 + rnd() * 90;
          x = WORLD_CENTER.x + Math.cos(a) * r;
          z = WORLD_CENTER.z + Math.sin(a) * r * 0.96;
          if (lakeNorm(x, z) < 1.04 || distToPaths(x, z) < 1.7) continue;
        }
        const scale = 0.16 + Math.pow(rnd(), 1.7) * 0.85;
        const key = rockKeys[Math.floor(rnd() * rockKeys.length)]!;
        const list = perRock.get(key) ?? [];
        list.push({
          pos: new THREE.Vector3(x, terrainHeight(x, z) - scale * 0.22, z),
          rotY: rnd() * Math.PI * 2, scale,
          tint: new THREE.Color().setHSL(0.2, 0.05 + rnd() * 0.08, 0.8 + rnd() * 0.2),
        });
        perRock.set(key, list);
        if (scale > 0.62) this.colliders.push({ x, z, r: scale * 1.15 });
        placed++;
      }
      let anyRock = false;
      for (const [key, list] of perRock) {
        if (instanceModel(key, list, { density: true, cell: 44, cull: [55, 80, 110] })) anyRock = true;
      }
      if (!anyRock) this.buildProceduralRocks(rnd);
    }

    // Grass (V2.2.1): the blocky downloaded tuft model is gone.
    // Near field = real tapered blade geometry clustered where the
    // player walks/looks (paths, spawn, shore, clearings); mid/far =
    // three-plane blade alpha cards. Both wind-sway and are sorted
    // nearest-first so low quality tiers keep the close grass.
    {
      const importance = (x: number, z: number) =>
        Math.min(distToPaths(x, z), Math.hypot(x, z - 24) * 0.65,
          Math.max(0, lakeNorm(x, z) - 1) * 48, Math.max(0, pondNorm(x, z) - 1) * 36);
      const nearList: Transform[] = [];
      let guard = 0;
      while (nearList.length < Math.round(2600 * this.budget.detailScale) && guard++ < 52000) {
        let x: number, z: number;
        const mode = rnd();
        if (mode < 0.44) {
          const path = PATHS[Math.floor(rnd() * PATHS.length)]!;
          const seg = Math.floor(rnd() * (path.length - 1));
          const [ax, az] = path[seg]!;
          const [bx, bz] = path[seg + 1]!;
          const t = rnd();
          const len = Math.max(0.001, Math.hypot(bx - ax, bz - az));
          const side = rnd() < 0.5 ? -1 : 1;
          const off = 0.95 + Math.pow(rnd(), 1.6) * 4.6;
          x = ax + (bx - ax) * t + (-(bz - az) / len) * side * off + (rnd() - 0.5) * 1.4;
          z = az + (bz - az) * t + ((bx - ax) / len) * side * off + (rnd() - 0.5) * 1.4;
        } else if (mode < 0.68) {
          const a = rnd() * Math.PI * 2;
          const d = 1.01 + Math.pow(rnd(), 1.7) * 0.16;
          x = LAKE.x + Math.cos(a) * LAKE.rx * d;
          z = LAKE.z + Math.sin(a) * LAKE.rz * d;
        } else if (mode < 0.86) {
          const c = CLEARINGS[Math.floor(rnd() * CLEARINGS.length)]!;
          const a = rnd() * Math.PI * 2;
          const r = Math.sqrt(rnd()) * c.r * 1.25;
          x = c.x + Math.cos(a) * r;
          z = c.z + Math.sin(a) * r;
        } else {
          const a = rnd() * Math.PI * 2;
          const r = Math.pow(rnd(), 0.6) * 58;
          x = Math.cos(a) * r;
          z = 8 + Math.sin(a) * r * 0.95;
        }
        const h = terrainHeight(x, z);
        if (h < 0.14 || lakeNorm(x, z) < 1.005 || pondNorm(x, z) < 1.02
          || distToPaths(x, z) < 0.72 || distToStream(x, z).dist < 1.8) continue;
        nearList.push({
          pos: new THREE.Vector3(x, h - 0.02, z),
          rotY: rnd() * Math.PI * 2,
          scale: 0.8 + rnd() * 0.6,
          scaleY: 0.85 + rnd() * 0.65,
          tint: new THREE.Color().setHSL(0.24 + rnd() * 0.06, 0.17, 0.66 + rnd() * 0.26),
        });
      }
      nearList.sort((a, b) => importance(a.pos.x, a.pos.z) - importance(b.pos.x, b.pos.z));
      const bladeMat = windify(new THREE.MeshStandardMaterial({
        vertexColors: true, side: THREE.DoubleSide, roughness: 1,
        envMapIntensity: 0.04,
      }), 0.05, 0.55, this.windUniforms);
      this.registerSeasonalMat(bladeMat, "ground", true);
      // Blade geometry only inside the near radius; beyond it the
      // ground texture + grass cards carry the read (V2.2.4).
      this.addChunked(bladeClusterGeometry(20261227), bladeMat, nearList, {
        cell: 26, cull: this.budget.kind === "desktop" ? [27, 37, 50] : [23, 31, 40], seasonKind: "ground",
      });
      this.visualCounts.bladeGrass = nearList.length;

      const mat = windify(new THREE.MeshStandardMaterial({
        map: grassTexture(707), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1,
        envMapIntensity: 0.04,
      }), 0.055, 0.52, this.windUniforms);
      const list = groundScatter(Math.round(6400 * this.budget.detailScale), (x, z, h) =>
        h > 0.12 && lakeNorm(x, z) > 1.0 && distToPaths(x, z) > 2.6 && distToStream(x, z).dist > 1.7);
      list.forEach((t) => {
        t.scale *= 0.55 + rnd() * 0.4;
        t.tint = new THREE.Color().setHSL(0.23 + rnd() * 0.07, 0.16, 0.68 + rnd() * 0.26);
      });
      list.sort((a, b) => importance(a.pos.x, a.pos.z) - importance(b.pos.x, b.pos.z));
      this.registerSeasonalMat(mat, "ground", true);
      this.addChunked(triPlanes(0.4, 0.54), mat, list, {
        cell: 34, cull: this.budget.kind === "desktop" ? [40, 56, 76] : [34, 46, 60], seasonKind: "ground",
      });
      this.visualCounts.grassCards = list.length;

      // Forest-floor relief detail: pebbles, fallen twigs, moss mounds
      // concentrated along paths and shore edges (V2.2.1).
      const detailScatter = (count: number): Transform[] => {
        const out: Transform[] = [];
        let tries = 0;
        while (out.length < count && tries++ < count * 14) {
          let x: number, z: number;
          if (rnd() < 0.55) {
            const path = PATHS[Math.floor(rnd() * PATHS.length)]!;
            const seg = Math.floor(rnd() * (path.length - 1));
            const [ax, az] = path[seg]!;
            const [bx, bz] = path[seg + 1]!;
            const t = rnd();
            const len = Math.max(0.001, Math.hypot(bx - ax, bz - az));
            const side = rnd() < 0.5 ? -1 : 1;
            const off = 0.55 + Math.pow(rnd(), 1.5) * 3.4;
            x = ax + (bx - ax) * t + (-(bz - az) / len) * side * off;
            z = az + (bz - az) * t + ((bx - ax) / len) * side * off;
          } else {
            const a = rnd() * Math.PI * 2;
            const r = Math.pow(rnd(), 0.55) * 92;
            x = WORLD_CENTER.x + Math.cos(a) * r;
            z = 4 + Math.sin(a) * r * 0.95;
          }
          const h = terrainHeight(x, z);
          if (h < 0.16 || lakeNorm(x, z) < 1.01 || pondNorm(x, z) < 1.03) continue;
          out.push({
            pos: new THREE.Vector3(x, h, z),
            rotY: rnd() * Math.PI * 2,
            scale: 1,
          });
        }
        out.sort((a, b) => importance(a.pos.x, a.pos.z) - importance(b.pos.x, b.pos.z));
        return out;
      };
      const pebbleList = detailScatter(Math.round(1500 * this.budget.detailScale));
      pebbleList.forEach((t) => {
        const s = 0.04 + Math.pow(rnd(), 1.6) * 0.13;
        t.scale = s;
        t.scaleY = s * (0.45 + rnd() * 0.4);
        t.scaleZ = s * (0.7 + rnd() * 0.6);
        t.pos.y += s * 0.22;
        t.tint = new THREE.Color().setHSL(0.09 + rnd() * 0.08, 0.08 + rnd() * 0.12, 0.38 + rnd() * 0.26);
      });
      this.addChunked(
        new THREE.IcosahedronGeometry(1, 0),
        new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, envMapIntensity: 0.05 }),
        pebbleList, { cell: 30, cull: [20, 28, 38] },
      );

      const twigList = detailScatter(Math.round(650 * this.budget.detailScale));
      twigList.forEach((t) => {
        t.scale = 0.016 + rnd() * 0.014;
        t.scaleY = 0.45 + rnd() * 0.85;
        t.scaleZ = t.scale;
        t.pos.y += 0.025;
        (t as Transform & { rotZ?: number }).rotZ = Math.PI / 2 + (rnd() - 0.5) * 0.24;
        t.tint = new THREE.Color().setHSL(0.07, 0.32, 0.42 + rnd() * 0.3);
      });
      this.addChunked(
        new THREE.CylinderGeometry(0.65, 1, 1, 5),
        new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.05 }),
        twigList, { cell: 30, cull: [20, 28, 38] },
      );

      const mossList = detailScatter(Math.round(650 * this.budget.detailScale));
      mossList.forEach((t) => {
        const s = 0.13 + rnd() * 0.3;
        t.scale = s;
        t.scaleY = s * (0.34 + rnd() * 0.22);
        t.scaleZ = s * (0.7 + rnd() * 0.6);
        t.pos.y += 0.01;
        t.tint = new THREE.Color().setHSL(0.26 + rnd() * 0.06, 0.2, 0.44 + rnd() * 0.24);
      });
      const mossMat = new THREE.MeshStandardMaterial({
        roughness: 1, flatShading: true, envMapIntensity: 0.04,
      });
      this.registerSeasonalMat(mossMat, "ground", true);
      this.addChunked(new THREE.IcosahedronGeometry(1, 1), mossMat, mossList, {
        cell: 30, cull: [20, 28, 38], seasonKind: "ground",
      });
      this.visualCounts.groundDetail = pebbleList.length + twigList.length + mossList.length;
    }

    // Fallen-leaf litter layer (V2.2.0): flat leaf cards clustered
    // under trees and along path edges, tinted per instance.
    {
      const geo = new THREE.PlaneGeometry(1.15, 1.15);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        map: litterTexture(1717), alphaTest: 0.45, roughness: 1,
        envMapIntensity: 0.04,
        polygonOffset: true, polygonOffsetFactor: -1,
      });
      const list: Transform[] = [];
      let tries = 0;
      while (list.length < 1500 && tries++ < 12000) {
        let x: number, z: number;
        if (treePositions.length && rnd() < 0.72) {
          const t = treePositions[Math.floor(rnd() * treePositions.length)]!;
          const a = rnd() * Math.PI * 2;
          const r = 0.5 + Math.pow(rnd(), 0.6) * 3.1;
          x = t.x + Math.cos(a) * r;
          z = t.z + Math.sin(a) * r;
        } else {
          const a = rnd() * Math.PI * 2;
          const r = Math.pow(rnd(), 0.55) * 100;
          x = WORLD_CENTER.x + Math.cos(a) * r;
          z = 6 + Math.sin(a) * r * 0.96;
        }
        const h = terrainHeight(x, z);
        if (h < 0.18 || lakeNorm(x, z) < 1.02 || distToPaths(x, z) < 0.55) continue;
        list.push({
          pos: new THREE.Vector3(x, h + 0.025, z),
          rotY: rnd() * Math.PI * 2,
          scale: 0.5 + rnd() * 0.65,
          tint: new THREE.Color().setHSL(0.08 + rnd() * 0.14, 0.32 + rnd() * 0.3, 0.62 + rnd() * 0.34),
        });
      }
      this.registerSeasonalMat(mat, "ground");
      this.addChunked(geo, mat, list, {
        cell: 34, cull: [24, 34, 46], seasonKind: "ground",
      });
    }

    // Wildflower cards as a supplement + butterfly anchors.
    {
      const geo = crossedPlanes(0.34, 0.5);
      const mat = windify(new THREE.MeshStandardMaterial({
        map: flowerTexture(808), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.05,
      }), 0.045, 0.5, this.windUniforms);
      const petalTints = ["#ffffff", "#f6c6d8", "#f2d06b", "#c9a8e8", "#f29a7a", "#a8c8f0"].map((c) => new THREE.Color(c));
      const list = groundScatter(720, (x, z, h) =>
        h > 0.3 && lakeNorm(x, z) > 1.02 && distToPaths(x, z) > 1.1 && distToStream(x, z).dist > 2);
      list.forEach((t) => { t.tint = petalTints[Math.floor(rnd() * petalTints.length)]!.clone(); });
      this.registerSeasonalMat(mat, "flower");
      this.addChunked(geo, mat, list, {
        cell: 34, cull: [28, 40, 52], seasonKind: "flower", receiveShadow: false,
      });
      if (!flowerAnchors.length) {
        for (let i = 0; i < list.length; i += 40) {
          const p = list[i]!.pos;
          flowerAnchors.push(new THREE.Vector3(p.x, p.y + 0.45, p.z));
        }
      }
    }

    // Reeds along the shoreline and stream mouth (procedural cards).
    {
      const geo = crossedPlanes(0.85, 1.65);
      const mat = windify(new THREE.MeshStandardMaterial({
        map: reedTexture(1515), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.04,
      }), 0.07, 1.65, this.windUniforms);
      const list: Transform[] = [];
      let tries = 0;
      while (list.length < 980 && tries++ < 22000) {
        let x: number, z: number;
        const mode = rnd();
        if (mode < 0.52) {
          const a = rnd() * Math.PI * 2;
          const d = 0.972 + rnd() * 0.045;
          x = LAKE.x + Math.cos(a) * LAKE.rx * d;
          z = LAKE.z + Math.sin(a) * LAKE.rz * d;
          const bayBias = Math.exp(-Math.pow(x - 2, 2) / 260) + Math.exp(-Math.pow(x + 26, 2) / 180)
            + Math.exp(-Math.pow(x + 18, 2) / 160);
          if (rnd() > 0.24 + bayBias * 0.85) continue;
          if (x > DOCK.x0 - 2.4 && x < DOCK.x1 + 2.4 && z > DOCK.z0 - 1) continue;
        } else if (mode < 0.72) {
          // Wetland marsh: dense reed beds around hummocks.
          const a = rnd() * Math.PI * 2;
          const d = 0.55 + rnd() * 0.5;
          x = WETLAND.x + Math.cos(a) * WETLAND.rx * d;
          z = WETLAND.z + Math.sin(a) * WETLAND.rz * d;
        } else if (mode < 0.86) {
          const a = rnd() * Math.PI * 2;
          const d = 0.94 + rnd() * 0.09;
          x = POND.x + Math.cos(a) * POND.rx * d;
          z = POND.z + Math.sin(a) * POND.rz * d;
        } else if (mode < 0.95) {
          const t = 0.4 + rnd() * 0.6;
          const pnt = streamCurve.getPoint(t);
          const side = rnd() < 0.5 ? -1 : 1;
          x = pnt.x + side * (1.5 + rnd() * 1.1);
          z = pnt.z + (rnd() - 0.5) * 2.4;
        } else {
          const t = rnd();
          const pnt = outflowCurve.getPoint(t);
          const side = rnd() < 0.5 ? -1 : 1;
          x = pnt.x + side * (1.7 + rnd() * 1.0);
          z = pnt.z + (rnd() - 0.5) * 2.2;
        }
        const h = terrainHeight(x, z);
        if (h < -0.85 || h > 0.75) continue;
        list.push({
          pos: new THREE.Vector3(x, Math.max(h, -0.28) - 0.05, z),
          rotY: rnd() * Math.PI * 2, scale: 0.8 + rnd() * 0.65,
          tint: new THREE.Color().setHSL(0.23 + rnd() * 0.06, 0.2, 0.66 + rnd() * 0.24),
        });
      }
      this.registerSeasonalMat(mat, "reed");
      this.addChunked(geo, mat, list, {
        cell: 40, cull: [52, 72, 92], seasonKind: "reed",
      });
    }

    // Lily pads + lotus blooms; remember one pad for the frog.
    let lilyPos: THREE.Vector3 | null = null;
    {
      const geo = new THREE.CircleGeometry(0.42, 22);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        map: lilyTexture(1616), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.15,
      });
      const list: Transform[] = [];
      let tries = 0;
      while (list.length < 230 && tries++ < 9000) {
        const pick = rnd();
        const center = pick < 0.42 ? { x: 9, z: -43 }
          : pick < 0.62 ? { x: -27, z: -48 }
          : pick < 0.82 ? { x: 70, z: 4 }
          : { x: -8, z: -43 };
        const x = center.x + (rnd() - 0.5) * 17;
        const z = center.z + (rnd() - 0.5) * 12;
        if (lakeNorm(x, z) > 0.94 && pondNorm(x, z) > 0.92) continue;
        if (x > DOCK.x0 - 1.6 && x < DOCK.x1 + 1.6 && z > DOCK.z0 - 1) continue;
        list.push({
          pos: new THREE.Vector3(x, 0.045, z), rotY: rnd() * Math.PI * 2,
          scale: 0.65 + rnd() * 1.15,
          tint: new THREE.Color().setHSL(0.27, 0.3, 0.78 + rnd() * 0.2),
        });
      }
      this.registerSeasonalMat(mat, "lily");
      this.addChunked(geo, mat, list, {
        cell: 40, cull: [60, 85, 110], seasonKind: "lily",
      });
      const near = list
        .filter((t) => Math.hypot(t.pos.x - 9, t.pos.z + 43) < 7)
        .sort((a, b) => b.scale - a.scale)[0];
      lilyPos = near ? near.pos.clone() : new THREE.Vector3(9, 0.05, -43);
      if (!near) {
        const pad = new THREE.Mesh(geo, mat);
        pad.position.copy(lilyPos);
        pad.scale.setScalar(1.5);
        this.scene.add(pad);
      }
      const petalMat = new THREE.MeshStandardMaterial({ color: "#f2b8cc", roughness: 0.6, side: THREE.DoubleSide });
      const centerMat = new THREE.MeshStandardMaterial({ color: "#f2c230", roughness: 0.7 });
      for (let i = 0; i < 14 && list.length; i++) {
        const base = list[Math.floor(rnd() * list.length)]!.pos;
        const bloom = new THREE.Group();
        for (let p = 0; p < 7; p++) {
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), petalMat);
          petal.scale.set(0.55, 1.15, 0.32);
          const a = (p / 7) * Math.PI * 2;
          petal.position.set(Math.cos(a) * 0.07, 0.07, Math.sin(a) * 0.07);
          petal.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
          petal.castShadow = true;
          bloom.add(petal);
        }
        const center = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), centerMat);
        center.position.y = 0.06;
        bloom.add(center);
        bloom.position.set(base.x + 0.3, 0.06, base.z + 0.2);
        this.scene.add(bloom);
        this.lotusBlooms.push(bloom);
      }
    }

    // Fallen logs and stumps (procedural props).
    {
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTexture("#6b5138", "#443322", "#8f7150", 202), roughness: 0.95,
      });
      const endMat = new THREE.MeshStandardMaterial({ color: "#c9a87a", roughness: 0.9 });
      for (let i = 0; i < 25; i++) {
        let x = 0, z = 0, ok = false;
        for (let t = 0; t < 40 && !ok; t++) {
          const a = rnd() * Math.PI * 2;
          const r = 12 + rnd() * 84;
          x = WORLD_CENTER.x + Math.cos(a) * r;
          z = WORLD_CENTER.z + Math.sin(a) * r * 0.96;
          ok = scatterOk(x, z, 2.1);
        }
        if (!ok) continue;
        const h = terrainHeight(x, z);
        if (i % 3 === 2) {
          const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.62, 12), [barkMat, endMat, barkMat]);
          stump.position.set(x, h + 0.26, z);
          stump.castShadow = true;
          stump.receiveShadow = true;
          this.scene.add(stump);
          this.colliders.push({ x, z, r: 0.5 });
        } else {
          const len = 2.6 + rnd() * 2.2;
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, len, 11), [barkMat, endMat, endMat]);
          log.rotation.z = Math.PI / 2;
          log.rotation.y = rnd() * Math.PI;
          log.position.set(x, h + 0.2, z);
          log.castShadow = true;
          log.receiveShadow = true;
          this.scene.add(log);
        }
      }
    }
    return { treePositions, flowerAnchors, lilyPos };
  }

  // ----- Procedural fallbacks (only if downloaded models fail to load) -----

  private buildProceduralTrees(spots: { x: number; z: number; far: boolean }[], rnd: () => number) {
    const barkPine = barkTexture("#5e4630", "#3c2a1a", "#7d5f40", 101);
    const barkOak = barkTexture("#6b5138", "#443322", "#8f7150", 202);
    const barkBirch = barkTexture("#e6e0d2", "#3a352e", "#f6f2e8", 303, true);
    const kinds = [
      { variants: [this.pineGeometry(11), this.pineGeometry(22)], bark: barkPine, leaf: pineNeedleTexture(404), share: 0.44, sway: 0.05, canopyH: 7 },
      { variants: [this.broadleafGeometry(44, false), this.broadleafGeometry(55, false)], bark: barkOak, leaf: leafClusterTexture(["#3f6b2c", "#4e7f36", "#5f9440", "#35602a"], 505, 52), share: 0.36, sway: 0.075, canopyH: 5.4 },
      { variants: [this.broadleafGeometry(77, true)], bark: barkBirch, leaf: leafClusterTexture(["#6da34a", "#82b45a", "#97c06a"], 606, 34), share: 0.2, sway: 0.09, canopyH: 6.4 },
    ];
    const perVariant = new Map<string, { pos: THREE.Vector3; rotY: number; scale: number; tint: THREE.Color }[]>();
    for (const spot of spots) {
      let pick = rnd();
      let kindIdx = 0;
      for (let i = 0; i < kinds.length; i++) {
        if (pick < kinds[i]!.share) { kindIdx = i; break; }
        pick -= kinds[i]!.share;
        kindIdx = i;
      }
      const kind = kinds[kindIdx]!;
      const variantIdx = Math.floor(rnd() * kind.variants.length);
      const key = `${kindIdx}-${variantIdx}`;
      const scale = (0.82 + rnd() * 0.55) * (spot.far ? 1.35 : 1);
      const list = perVariant.get(key) ?? [];
      list.push({
        pos: new THREE.Vector3(spot.x, terrainHeight(spot.x, spot.z) - 0.12, spot.z),
        rotY: rnd() * Math.PI * 2, scale,
        tint: new THREE.Color().setHSL(0.26 + rnd() * 0.05, 0.32 + rnd() * 0.25, 0.42 + rnd() * 0.2),
      });
      perVariant.set(key, list);
    }
    kinds.forEach((kind, kindIdx) => {
      const trunkMat = new THREE.MeshStandardMaterial({
        map: kind.bark, roughness: 1, envMapIntensity: 0.05,
      });
      const canopyMat = windify(new THREE.MeshStandardMaterial({
        map: kind.leaf, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1,
        envMapIntensity: 0.05,
      }), kind.sway, kind.canopyH, this.windUniforms);
      this.registerSeasonalMat(canopyMat, kindIdx === 0 ? "pine" : "tree");
      kind.variants.forEach((variant, variantIdx) => {
        const list = perVariant.get(`${kindIdx}-${variantIdx}`) ?? [];
        if (!list.length) return;
        this.addChunked(variant.trunk, trunkMat,
          list.map((t) => ({ ...t, tint: undefined })),
          { cell: 52, cull: [120, 150, 185], castShadow: true });
        this.addChunked(variant.canopy, canopyMat, list,
          { cell: 52, cull: [120, 150, 185], castShadow: true });
      });
    });
  }

  private buildProceduralBushes(
    list: { pos: THREE.Vector3; rotY: number; scale: number; tint?: THREE.Color }[],
    rnd: () => number,
  ) {
    const parts: THREE.BufferGeometry[] = [];
    const brnd = mulberry(909);
    for (let i = 0; i < 11; i++) {
      const a = brnd() * Math.PI * 2;
      const r = brnd() * 0.55;
      const size = 0.95 + brnd() * 0.6;
      parts.push(this.card(size, size * 0.82,
        new THREE.Vector3(Math.cos(a) * r, 0.42 + brnd() * 0.5, Math.sin(a) * r),
        brnd() * Math.PI * 2, (brnd() - 0.5) * 0.8));
    }
    const geo = mergeGeometries(parts) ?? parts[0]!;
    const mat = windify(new THREE.MeshStandardMaterial({
      map: leafClusterTexture(["#46683a", "#527a42", "#5d8a4a"], 505, 52),
      alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.05,
    }), 0.035, 1.1, this.windUniforms);
    void rnd;
    this.addChunked(geo, mat, list, { cell: 40, cull: [42, 58, 75], castShadow: true });
  }

  private buildProceduralFerns(
    list: { pos: THREE.Vector3; rotY: number; scale: number; tint?: THREE.Color }[],
  ) {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const geo = new THREE.PlaneGeometry(0.34, 0.85);
      geo.translate(0, 0.4, 0);
      const m = new THREE.Matrix4().makeRotationY(a)
        .multiply(new THREE.Matrix4().makeRotationX(0.62));
      geo.applyMatrix4(m);
      parts.push(geo);
    }
    const geo = mergeGeometries(parts) ?? parts[0]!;
    const mat = windify(new THREE.MeshStandardMaterial({
      map: grassTexture(1111), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1,
      envMapIntensity: 0.04, color: "#7fae62",
    }), 0.04, 0.7, this.windUniforms);
    this.addChunked(geo, mat, list, { cell: 36, cull: [36, 50, 66] });
  }

  private buildProceduralMushrooms(
    list: { pos: THREE.Vector3; rotY: number; scale: number }[],
  ) {
    const stemGeo = new THREE.CylinderGeometry(0.035, 0.055, 0.16, 8);
    stemGeo.translate(0, 0.08, 0);
    const capGeo = new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
    capGeo.translate(0, 0.13, 0);
    this.addChunked(stemGeo, new THREE.MeshStandardMaterial({
      color: "#ece2cc", roughness: 0.95, envMapIntensity: 0.05,
    }), list, { cell: 36, cull: [28, 40, 52] });
    this.addChunked(capGeo, new THREE.MeshStandardMaterial({
      map: mushroomTexture(1212), roughness: 0.9, envMapIntensity: 0.08,
    }), list, { cell: 36, cull: [28, 40, 52], castShadow: true });
  }

  private buildProceduralRocks(rnd: () => number) {
    const mat = new THREE.MeshStandardMaterial({
      map: rockTexture(1313), roughness: 1, flatShading: true, envMapIntensity: 0.05,
    });
    const geo = new THREE.IcosahedronGeometry(0.62, 2);
    const p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const vec = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
      vec.multiplyScalar(1 + Math.sin(vec.x * 5.1) * 0.14 + Math.cos(vec.z * 4.3) * 0.12);
      vec.y *= 0.78;
      p.setXYZ(i, vec.x, vec.y, vec.z);
    }
    geo.computeVertexNormals();
    const list: { pos: THREE.Vector3; rotY: number; scale: number; tint: THREE.Color }[] = [];
    let tries = 0;
    while (list.length < 130 && tries++ < 2400) {
      const a = rnd() * Math.PI * 2;
      const d = 0.985 + rnd() * 0.12;
      const x = LAKE.x + Math.cos(a) * LAKE.rx * d;
      const z = LAKE.z + Math.sin(a) * LAKE.rz * d;
      if (z > -6) continue;
      const scale = 0.35 + Math.pow(rnd(), 1.6) * 1.9;
      list.push({
        pos: new THREE.Vector3(x, terrainHeight(x, z) + scale * 0.14, z),
        rotY: rnd() * Math.PI * 2, scale,
        tint: new THREE.Color().setHSL(0.2, 0.06, 0.55 + rnd() * 0.2),
      });
    }
    this.addChunked(geo, mat, list, { cell: 44, cull: [55, 80, 110], castShadow: true });
  }

  // ---------- Dock & props ----------

  private signTexture(text: string, sub: string): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#7a5c3a";
    ctx.fillRect(0, 0, 512, 192);
    const rnd = mulberry(text.length * 77);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = rnd() < 0.6 ? "rgba(84,58,34,0.5)" : "rgba(196,160,112,0.4)";
      ctx.lineWidth = 1 + rnd() * 2;
      const y = rnd() * 192;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(160, y + (rnd() - 0.5) * 8, 340, y + (rnd() - 0.5) * 8, 512, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(52,36,20,0.8)";
    ctx.lineWidth = 7;
    ctx.strokeRect(9, 9, 494, 174);
    ctx.fillStyle = "#f6ecd4";
    ctx.textAlign = "center";
    ctx.font = "bold 74px 'Noto Serif SC','Songti SC',serif";
    ctx.fillText(text, 256, 96);
    ctx.font = "36px 'Noto Serif SC','Songti SC',serif";
    ctx.fillStyle = "#e4d2ac";
    ctx.fillText(sub, 256, 152);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /** Instance every primitive of a downloaded model (underwater props). */
  private instanceDownloaded(
    key: string,
    transforms: {
      pos: THREE.Vector3; rotY: number; scale: number; tint?: THREE.Color;
      rotX?: number; rotZ?: number; scaleY?: number; scaleZ?: number;
    }[],
    opts: { density?: boolean; shadows?: boolean } = {},
  ): boolean {
    const model = this.models?.get(key);
    if (!model || !transforms.length) return false;
    const parts = modelParts(model);
    const modelTris = parts.reduce((sum, part) => {
      const geo = part.geometry;
      return sum + (geo.index ? geo.index.count : geo.getAttribute("position").count) / 3;
    }, 0);
    const weight = clamp(1600 / Math.max(1, modelTris), 0.32, 1);
    for (const part of parts) {
      this.addChunked(part.geometry, part.material, transforms, {
        cell: 44, cull: [55, 80, 110], castShadow: opts.shadows !== false,
        weight, fixed: !opts.density,
      });
    }
    return true;
  }

  /**
   * Visible underwater structure for every habitat zone: weed beds of
   * three densities, sunken logs, a fallen crown (downloaded dead tree),
   * reef rock (downloaded rocks), gravel, sand/mud bottoms, lily stems,
   * reed-root mats and dock-pile algae. The same zones drive fish
   * habitat preference, bite activity and snag risk (habitat.ts).
   */
  private buildUnderwaterStructures() {
    const rnd = mulberry(24680);
    type Tr = {
      pos: THREE.Vector3; rotY: number; scale: number; tint?: THREE.Color;
      rotX?: number; rotZ?: number; scaleY?: number; scaleZ?: number;
    };
    const scatterIn = (cx: number, cz: number, radius: number, count: number): { x: number; z: number }[] => {
      const out: { x: number; z: number }[] = [];
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * radius;
        out.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r * 0.82 });
      }
      return out;
    };

    // --- Aquatic weed beds (sparse / medium / dense) + lily/reed roots ---
    {
      const geo = crossedPlanes(0.8, 1.55);
      const mat = windify(new THREE.MeshStandardMaterial({
        map: aquaticWeedTexture(3131), alphaTest: 0.26, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.06,
      }), 0.1, 1.55, this.windUniforms);
      this.registerSeasonalMat(mat, "reed");
      const list: Tr[] = [];
      for (const zone of WATER_STRUCTURES) {
        const isWeed = zone.kind.startsWith("weed") || zone.kind === "lily" || zone.kind === "reed_root";
        if (!isWeed) continue;
        const count = Math.round(zone.radius * zone.radius * zone.density * 4.6);
        for (const p of scatterIn(zone.x, zone.z, zone.radius, count)) {
          const bed = terrainHeight(p.x, p.z);
          if (bed > 0.12) continue;
          const depth = Math.max(0.35, waterSurfaceAt(p.x, p.z) - bed);
          list.push({
            pos: new THREE.Vector3(p.x, bed - 0.04, p.z),
            rotY: rnd() * Math.PI * 2,
            scale: 0.55 + rnd() * 0.55,
            scaleY: clamp(depth / 1.55, 0.32, 1.25) * (0.75 + rnd() * 0.45),
            tint: new THREE.Color().setHSL(0.29 + rnd() * 0.05, 0.32, 0.62 + rnd() * 0.3),
          });
        }
      }
      this.addChunked(geo, mat, list, {
        cell: 40, cull: [45, 62, 80], seasonKind: "reed",
      });
    }

    // --- Lily stems from bed to pad ---
    {
      const geo = new THREE.CylinderGeometry(0.022, 0.03, 1, 6);
      geo.translate(0, 0.5, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: "#4a7a42", roughness: 0.95, envMapIntensity: 0.05,
      });
      const list: Tr[] = [];
      for (const zone of WATER_STRUCTURES.filter((z) => z.kind === "lily")) {
        for (const p of scatterIn(zone.x, zone.z, zone.radius * 0.9, 70)) {
          const bed = terrainHeight(p.x, p.z);
          if (bed > -0.15) continue;
          list.push({
            pos: new THREE.Vector3(p.x, bed, p.z),
            rotY: rnd() * Math.PI, rotZ: (rnd() - 0.5) * 0.24,
            scale: 1, scaleY: Math.max(0.3, 0.04 - bed),
          });
        }
      }
      this.addChunked(geo, mat, list, {
        cell: 40, cull: [40, 55, 72], seasonKind: "lily", receiveShadow: false,
      });
    }

    // --- Reed-root mats (dark root plates at the waterline) ---
    {
      const geo = new THREE.CylinderGeometry(0.55, 0.72, 0.16, 9);
      const mat = new THREE.MeshStandardMaterial({
        color: "#4c3d2a", roughness: 1, flatShading: true, envMapIntensity: 0.04,
      });
      const list: Tr[] = [];
      for (const zone of WATER_STRUCTURES.filter((z) => z.kind === "reed_root")) {
        for (const p of scatterIn(zone.x, zone.z, zone.radius, 34)) {
          const bed = terrainHeight(p.x, p.z);
          if (bed > 0.35) continue;
          list.push({
            pos: new THREE.Vector3(p.x, Math.max(bed, -0.22), p.z),
            rotY: rnd() * Math.PI * 2, scale: 0.7 + rnd() * 1.1,
          });
        }
      }
      this.addChunked(geo, mat, list, { cell: 40, cull: [40, 55, 72] });
    }

    // --- Sunken logs with branch stubs ---
    {
      const parts: THREE.BufferGeometry[] = [
        this.branchGeo(new THREE.Vector3(-1.9, 0, 0), new THREE.Vector3(1.9, 0.1, 0.22), 0.24, 0.15),
        this.branchGeo(new THREE.Vector3(-0.7, 0.08, 0.05), new THREE.Vector3(-1.25, 0.62, 0.55), 0.07, 0.025),
        this.branchGeo(new THREE.Vector3(0.35, 0.1, 0.1), new THREE.Vector3(0.05, 0.72, -0.42), 0.065, 0.02),
        this.branchGeo(new THREE.Vector3(1.15, 0.08, 0.16), new THREE.Vector3(1.6, 0.55, 0.62), 0.055, 0.018),
        this.branchGeo(new THREE.Vector3(-1.45, 0.05, 0), new THREE.Vector3(-1.9, 0.42, -0.5), 0.06, 0.02),
      ];
      const geo = mergeGeometries(parts) ?? parts[0]!;
      const mat = new THREE.MeshStandardMaterial({
        map: barkTexture("#5c4630", "#38281a", "#7d6244", 909), roughness: 0.96,
        color: "#8a7a62",
      });
      const list: Tr[] = [];
      for (const zone of WATER_STRUCTURES.filter((z) => z.kind === "log" || z.kind === "fallen_crown")) {
        const logs = zone.kind === "fallen_crown" ? 2 : 4;
        for (let i = 0; i < logs; i++) {
          const a = rnd() * Math.PI * 2;
          const r = rnd() * zone.radius * 0.55;
          const x = zone.x + Math.cos(a) * r;
          const z = zone.z + Math.sin(a) * r * 0.8;
          const bed = terrainHeight(x, z);
          list.push({
            pos: new THREE.Vector3(x, bed + 0.16, z),
            rotY: rnd() * Math.PI * 2,
            rotZ: (rnd() - 0.5) * 0.16,
            scale: 0.85 + rnd() * 0.75,
            tint: new THREE.Color().setHSL(0.08, 0.18, 0.72 + rnd() * 0.24),
          });
          this.structureRippleAnchors.push(new THREE.Vector3(x, waterSurfaceAt(x, z) + 0.03, z));
        }
      }
      this.addChunked(geo, mat, list, {
        cell: 44, cull: [55, 75, 95], castShadow: true, fixed: true,
      });
    }

    // --- Fallen crown: downloaded dead tree lying into the water ---
    {
      const zone = WATER_STRUCTURES.find((z) => z.id === "fallen-crown")!;
      const bed = terrainHeight(zone.x, zone.z);
      const placed = this.instanceDownloaded("dead1", [{
        pos: new THREE.Vector3(zone.x, bed + 0.5, zone.z),
        rotY: 0.7, rotZ: 1.32, scale: 0.62,
      }]) || this.instanceDownloaded("twisted1", [{
        pos: new THREE.Vector3(zone.x, bed + 0.5, zone.z),
        rotY: 0.7, rotZ: 1.32, scale: 0.5,
      }]);
      void placed;
    }

    // --- Reef / ledge rock clusters (downloaded rocks, algae tint) ---
    {
      const perRock = new Map<string, Tr[]>();
      const fallback: Tr[] = [];
      for (const zone of WATER_STRUCTURES.filter(
        (z) => z.kind === "reef" || z.kind === "ledge" || z.kind === "deep_pool",
      )) {
        const count = zone.kind === "reef" ? 30 : 18;
        for (const p of scatterIn(zone.x, zone.z, zone.radius, count)) {
          const bed = terrainHeight(p.x, p.z);
          if (bed > 0.25) continue;
          const scale = 0.28 + Math.pow(rnd(), 1.5) * 0.95;
          const tr: Tr = {
            pos: new THREE.Vector3(p.x, bed + scale * 0.16, p.z),
            rotY: rnd() * Math.PI * 2,
            rotX: (rnd() - 0.5) * 0.5,
            scale,
            tint: new THREE.Color().setHSL(0.26 + rnd() * 0.06, 0.14, 0.66 + rnd() * 0.26),
          };
          const key = ["rock1", "rock2", "rock3"][Math.floor(rnd() * 3)]!;
          const list = perRock.get(key) ?? [];
          list.push(tr);
          perRock.set(key, list);
          fallback.push(tr);
          if (rnd() < 0.3) {
            this.structureRippleAnchors.push(new THREE.Vector3(p.x, waterSurfaceAt(p.x, p.z) + 0.03, p.z));
          }
        }
      }
      let any = false;
      for (const [key, list] of perRock) {
        if (this.instanceDownloaded(key, list, { density: true })) any = true;
      }
      if (!any) {
        this.addChunked(
          new THREE.IcosahedronGeometry(0.62, 1),
          new THREE.MeshStandardMaterial({
            map: rockTexture(1212), roughness: 1, flatShading: true, envMapIntensity: 0.05,
          }),
          fallback, { cell: 44, cull: [55, 80, 110], castShadow: true },
        );
      }
    }

    // --- Gravel / riffle pebbles and sand-mud bottom plates ---
    {
      const pebbleList: Tr[] = [];
      for (const zone of WATER_STRUCTURES.filter(
        (z) => z.kind === "gravel" || z.kind === "riffle" || z.kind === "sand",
      )) {
        for (const p of scatterIn(zone.x, zone.z, zone.radius, 130)) {
          const bed = terrainHeight(p.x, p.z);
          if (bed > 0.3) continue;
          pebbleList.push({
            pos: new THREE.Vector3(p.x, bed + 0.03, p.z),
            rotY: rnd() * Math.PI * 2,
            scale: 0.05 + rnd() * 0.13,
            scaleY: 0.04 + rnd() * 0.07,
            tint: new THREE.Color().setHSL(0.1 + rnd() * 0.05, 0.12, 0.62 + rnd() * 0.3),
          });
        }
      }
      this.addChunked(
        new THREE.IcosahedronGeometry(1, 0),
        new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, envMapIntensity: 0.05 }),
        pebbleList, { cell: 36, cull: [30, 42, 55] },
      );

      const plateGeo = new THREE.CircleGeometry(1, 26);
      plateGeo.rotateX(-Math.PI / 2);
      for (const zone of WATER_STRUCTURES.filter((z) => z.kind === "sand" || z.kind === "mud")) {
        const mat = new THREE.MeshStandardMaterial({
          color: zone.kind === "sand" ? "#d8c493" : "#3e3d30",
          roughness: 1, transparent: true, opacity: 0.72, depthWrite: false,
          polygonOffset: true, polygonOffsetFactor: -1,
        });
        const plate = new THREE.Mesh(plateGeo, mat);
        plate.scale.set(zone.radius, 1, zone.radius * 0.82);
        plate.position.set(zone.x, terrainHeight(zone.x, zone.z) + 0.06, zone.z);
        plate.renderOrder = 1;
        this.scene.add(plate);
      }
    }
  }

  /**
   * Low-poly occlusion proxies for animal line-of-sight raycasts:
   * terrain (coarse), tree trunks/canopies and bushes. Invisible to the
   * renderer, still raycastable.
   */
  private buildOcclusionProxies() {
    const size = 340;
    const segs = 72;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.getAttribute("position");
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setY(i, terrainHeight(posAttr.getX(i), posAttr.getZ(i)));
    }
    geo.computeVertexNormals();
    const terrainProxy = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
    terrainProxy.visible = false;
    this.scene.add(terrainProxy);
    this.occluders.push(terrainProxy);

    const trunkGeo = new THREE.CylinderGeometry(1, 1.25, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const treeProxy = new THREE.InstancedMesh(trunkGeo, new THREE.MeshBasicMaterial(), this.treeOccluders.length);
    this.placeInstances(treeProxy, this.treeOccluders.map((pos) => ({
      pos: new THREE.Vector3(pos.x, pos.y, pos.z),
      rotY: 0, scale: 1.3, scaleY: 8.5, scaleZ: 1.3,
    })));
    treeProxy.visible = false;
    this.scene.add(treeProxy);
    this.occluders.push(treeProxy);

    if (this.bushOccluders.length) {
      const bushProxy = new THREE.InstancedMesh(trunkGeo, new THREE.MeshBasicMaterial(), this.bushOccluders.length);
      this.placeInstances(bushProxy, this.bushOccluders.map((pos) => ({
        pos: pos.clone(), rotY: 0, scale: 0.95, scaleY: 1.5, scaleZ: 0.95,
      })));
      bushProxy.visible = false;
      this.scene.add(bushProxy);
      this.occluders.push(bushProxy);
    }
    if (this.dockGroup) this.occluders.push(this.dockGroup);
    if (this.bridgeGroup) this.occluders.push(this.bridgeGroup);
  }

  /** Frustum + distance + unoccluded-raycast visibility test. */
  private isPointVisible(pos: THREE.Vector3, maxDist: number): boolean {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const dist = cam.position.distanceTo(pos);
    if (dist > maxDist || dist < 0.4) return false;
    const projected = pos.clone().project(cam);
    if (projected.z < -1 || projected.z > 1
      || Math.abs(projected.x) > 0.92 || Math.abs(projected.y) > 0.92) return false;
    // Analytic occlusion (V2.2.1): terrain height sampling + tree/bush
    // cylinder tests along the sight line. The old instanced-proxy
    // raycast checked every tree instance per animal at 8Hz and
    // blocked the main thread on software GL (probe timeouts).
    const from = cam.position;
    const dx = pos.x - from.x;
    const dy = pos.y - from.y;
    const dz = pos.z - from.z;
    const steps = 26;
    for (let i = 2; i < steps - 1; i++) {
      const k = i / steps;
      const x = from.x + dx * k;
      const z = from.z + dz * k;
      const y = from.y + dy * k;
      if (y < terrainHeight(x, z) + 0.12) return false;
    }
    const lenSq = dx * dx + dz * dz;
    if (lenSq > 0.01) {
      for (const tree of this.treeOccluders) {
        const k = ((tree.x - from.x) * dx + (tree.z - from.z) * dz) / lenSq;
        if (k < 0.04 || k > 0.96) continue;
        const px = from.x + dx * k;
        const pz = from.z + dz * k;
        const py = from.y + dy * k;
        const hd = Math.hypot(tree.x - px, tree.z - pz);
        const trunkR = py > tree.y + 3.1 ? 1.5 : 0.8;
        if (hd < trunkR && py > tree.y - 0.2 && py < tree.y + 8.6) return false;
      }
      for (const bush of this.bushOccluders) {
        const k = ((bush.x - from.x) * dx + (bush.z - from.z) * dz) / lenSq;
        if (k < 0.04 || k > 0.96) continue;
        const px = from.x + dx * k;
        const pz = from.z + dz * k;
        const py = from.y + dy * k;
        if (Math.hypot(bush.x - px, bush.z - pz) < 0.75
          && py > bush.y - 0.1 && py < bush.y + 1.45) return false;
      }
    }
    return true;
  }

  /** Debug/probe helper: is this world point currently seeable? */
  debugVisible(x: number, y: number, z: number, maxDist = 30): boolean {
    return this.isPointVisible(new THREE.Vector3(x, y, z), maxDist);
  }

  private isGroundBlocked(x: number, z: number): boolean {
    if (terrainHeight(x, z) < -0.28) return true;
    if (distToStream(x, z).dist < 2.1 || distToOutflow(x, z).dist < 2.1) return true;
    if (pondNorm(x, z) < 1.02 || wetlandNorm(x, z) < 0.98) return true;
    for (const c of this.colliders) {
      const dx = x - c.x;
      const dz = z - c.z;
      const rr = c.r + 0.42;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  }

  private buildDockAndProps() {
    const woodTex = woodTexture(1717);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 });
    const darkWood = new THREE.MeshStandardMaterial({ map: woodTex, color: "#9a7c5c", roughness: 0.94 });
    const group = new THREE.Group();

    // Deck planks running across, from shore out over deep water.
    const deckW = DOCK.x1 - DOCK.x0;
    const deckCx = (DOCK.x0 + DOCK.x1) / 2;
    for (let z = DOCK.z1; z > DOCK.z0; z -= 0.34) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.09, 0.3), woodMat);
      plank.position.set(deckCx + (this.rnd() - 0.5) * 0.03, DOCK.deckY - 0.045, z - 0.17);
      plank.rotation.y = (this.rnd() - 0.5) * 0.012;
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
    }
    // Side beams + posts down into the water.
    for (const x of [DOCK.x0 + 0.14, DOCK.x1 - 0.14]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, DOCK.z1 - DOCK.z0), darkWood);
      beam.position.set(x, DOCK.deckY - 0.19, (DOCK.z0 + DOCK.z1) / 2);
      beam.castShadow = true;
      group.add(beam);
      for (let z = DOCK.z1 - 0.6; z > DOCK.z0; z -= 2.9) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.4, 10), darkWood);
        post.position.set(x, DOCK.deckY - 1.55, z);
        post.castShadow = true;
        group.add(post);
      }
    }
    // Algae bands + cross braces on the submerged piles (structure).
    const algaeMat = new THREE.MeshStandardMaterial({ color: "#4a6b46", roughness: 0.9 });
    for (const x of [DOCK.x0 + 0.14, DOCK.x1 - 0.14]) {
      for (let z = DOCK.z1 - 0.6; z > DOCK.z0; z -= 2.9) {
        for (const y of [-0.25, -0.85]) {
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.035, 7, 14), algaeMat);
          band.rotation.x = Math.PI / 2;
          band.position.set(x, y, z);
          group.add(band);
        }
      }
      for (let z = DOCK.z1 - 0.6; z > DOCK.z0 + 2.9; z -= 2.9) {
        const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.15, 7), darkWood);
        brace.position.set(x, -0.35, z - 1.45);
        brace.rotation.x = 1.12;
        group.add(brace);
      }
    }
    // Rope rail on both sides.
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#b8a888", roughness: 1 });
    for (const x of [DOCK.x0 + 0.1, DOCK.x1 - 0.1]) {
      const railPosts: THREE.Vector3[] = [];
      for (let z = DOCK.z1 - 0.4; z >= DOCK.z0 + 0.3; z -= 2.85) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.92, 9), darkWood);
        post.position.set(x, DOCK.deckY + 0.46, z);
        post.castShadow = true;
        group.add(post);
        railPosts.push(new THREE.Vector3(x, DOCK.deckY + 0.88, z));
      }
      for (let i = 0; i < railPosts.length - 1; i++) {
        const a = railPosts[i]!;
        const b = railPosts[i + 1]!;
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= 0.17;
        const rope = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, 0.028, 6),
          ropeMat,
        );
        rope.castShadow = true;
        group.add(rope);
      }
    }
    // Lantern at the dock end.
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 10), darkWood);
    lampPost.position.set(DOCK.x1 - 0.35, DOCK.deckY + 1.15, DOCK.z0 + 1.2);
    lampPost.castShadow = true;
    group.add(lampPost);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.07), darkWood);
    lampArm.position.set(DOCK.x1 - 0.62, DOCK.deckY + 2.26, DOCK.z0 + 1.2);
    group.add(lampArm);
    const lampGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.16, 0.3, 10),
      new THREE.MeshStandardMaterial({
        color: "#ffd9a0", emissive: "#ffb45e", emissiveIntensity: 0.25,
        transparent: true, opacity: 0.92, roughness: 0.35,
      }),
    );
    lampGlass.position.set(DOCK.x1 - 0.88, DOCK.deckY + 2.02, DOCK.z0 + 1.2);
    group.add(lampGlass);
    const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 10), darkWood);
    lampCap.position.set(DOCK.x1 - 0.88, DOCK.deckY + 2.24, DOCK.z0 + 1.2);
    group.add(lampCap);
    this.lanternLight.position.copy(lampGlass.position);
    this.lanternGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softDiscTexture(), color: "#ffc98a", transparent: true, opacity: 0, depthWrite: false,
    }));
    this.lanternGlow.position.copy(lampGlass.position);
    this.lanternGlow.scale.setScalar(2.4);
    group.add(this.lanternGlow);
    this.scene.userData.lampGlass = lampGlass;
    // Bucket + crate + coiled rope.
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.16, 0.34, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: "#7a8a92", roughness: 0.45, metalness: 0.65, side: THREE.DoubleSide }),
    );
    bucket.position.set(DOCK.x0 + 0.45, DOCK.deckY + 0.17, DOCK.z0 + 2.6);
    bucket.castShadow = true;
    group.add(bucket);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), woodMat);
    crate.position.set(DOCK.x1 - 0.48, DOCK.deckY + 0.21, DOCK.z0 + 3.8);
    crate.rotation.y = 0.4;
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 22), ropeMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(DOCK.x0 + 0.5, DOCK.deckY + 0.05, DOCK.z0 + 7.4);
    coil.castShadow = true;
    group.add(coil);
    this.scene.add(group);
    this.dockGroup = group;

    // Wooden bridges / boardwalk linking the water network.
    {
      const bridges = new THREE.Group();
      for (const bridge of BRIDGES) {
        const bg = new THREE.Group();
        const planks = Math.floor(bridge.length / 0.36);
        for (let i = 0; i < planks; i++) {
          const lx = -bridge.length / 2 + (i + 0.5) * 0.36;
          const arch = Math.sin(((lx / bridge.length) + 0.5) * Math.PI) * 0.16;
          const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, bridge.width), woodMat);
          plank.position.set(lx, arch, 0);
          plank.castShadow = true;
          plank.receiveShadow = true;
          bg.add(plank);
        }
        for (const side of [-1, 1]) {
          const railPts: THREE.Vector3[] = [];
          for (let i = 0; i <= 4; i++) {
            const lx = -bridge.length / 2 + (i / 4) * bridge.length;
            const arch = Math.sin((i / 4) * Math.PI) * 0.16;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.85, 8), darkWood);
            post.position.set(lx, arch + 0.42, side * (bridge.width / 2 - 0.08));
            post.castShadow = true;
            bg.add(post);
            railPts.push(new THREE.Vector3(lx, arch + 0.82, side * (bridge.width / 2 - 0.08)));
          }
          for (let i = 0; i < railPts.length - 1; i++) {
            const a = railPts[i]!;
            const b = railPts[i + 1]!;
            const mid = a.clone().lerp(b, 0.5);
            mid.y -= 0.09;
            const rope = new THREE.Mesh(
              new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 10, 0.026, 6),
              ropeMat,
            );
            bg.add(rope);
          }
          for (const lx of [-bridge.length / 2 + 0.7, 0, bridge.length / 2 - 0.7]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 9), darkWood);
            leg.position.set(lx, -1.15, side * (bridge.width / 2 - 0.25));
            leg.castShadow = true;
            bg.add(leg);
          }
        }
        bg.position.set(bridge.x, bridge.deckY, bridge.z);
        bg.rotation.y = bridge.angle;
        bridges.add(bg);
      }
      this.scene.add(bridges);
      this.bridgeGroup = bridges;
    }

    // Spot signposts.
    const signDefs: [SpotId, number, number, number, string][] = [
      ["stream", -30.8, -20.2, 2.5, "虹鳟 · 鲫鱼"],
      ["wetland", -14.5, -20, 3.0, "黑鱼 · 鲫鱼"],
      ["reed", 5.6, -20.4, 3.05, "黑鱼 · 草鱼"],
      ["lotus", 16.5, -20.4, 3.0, "草鱼 · 锦鲤"],
      ["reef", 27.5, -21.6, 2.9, "鲈鱼 · 鳜鱼"],
      ["dock", 34.8, -21.4, 2.8, "大鱼 · 传说鱼"],
      ["logbay", -37.8, -38.2, 2.2, "鲈鱼 · 鲶鱼"],
      ["plunge", -34.2, -3.2, 2.6, "虹鳟 · 鲶鱼"],
      ["outflow", 48.5, -25.2, 2.7, "白条 · 鲈鱼"],
      ["pond", 58.8, -4.8, 1.8, "黑鱼 · 锦鲤"],
    ];
    const signs = signDefs.map(([id, x, z, rotY, sub]) => ({
      spot: SPOTS3D.find((sp) => sp.id === id)!, x, z, rotY, sub,
    }));
    for (const s of signs) {
      const h = terrainHeight(s.x, s.z);
      const signGroup = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.9, 9), darkWood);
      post.position.y = 0.95;
      post.castShadow = true;
      signGroup.add(post);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.56, 0.07),
        [
          darkWood, darkWood, darkWood, darkWood,
          new THREE.MeshStandardMaterial({ map: this.signTexture(s.spot.name, s.sub), roughness: 0.85 }),
          darkWood,
        ],
      );
      board.position.y = 1.62;
      board.castShadow = true;
      signGroup.add(board);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.07, 0.2), darkWood);
      cap.position.y = 1.95;
      cap.castShadow = true;
      signGroup.add(cap);
      signGroup.position.set(s.x, h, s.z);
      signGroup.rotation.y = s.rotY;
      this.scene.add(signGroup);
      this.colliders.push({ x: s.x, z: s.z, r: 0.32 });
    }

    // Bench + stone fire ring in the spawn clearing.
    {
      const bx = -4.6, bz = 20.4;
      const bh = terrainHeight(bx, bz);
      const bench = new THREE.Group();
      for (const dx of [-0.75, 0.75]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.5), darkWood);
        leg.position.set(dx, 0.23, 0);
        leg.castShadow = true;
        bench.add(leg);
      }
      for (let i = 0; i < 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.15), woodMat);
        slat.position.set(0, 0.48, -0.18 + i * 0.18);
        slat.castShadow = true;
        slat.receiveShadow = true;
        bench.add(slat);
      }
      bench.position.set(bx, bh, bz);
      bench.rotation.y = 0.5;
      this.scene.add(bench);
      this.colliders.push({ x: bx, z: bz, r: 0.85 });

      const fx = 5.2, fz = 22.6;
      const fh = terrainHeight(fx, fz);
      const stoneMat = new THREE.MeshStandardMaterial({ map: rockTexture(1818), roughness: 0.95, flatShading: true });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17 + this.rnd() * 0.1, 1), stoneMat);
        stone.position.set(fx + Math.cos(a) * 0.62, fh + 0.1, fz + Math.sin(a) * 0.62);
        stone.rotation.set(this.rnd() * 3, this.rnd() * 3, this.rnd() * 3);
        stone.castShadow = true;
        this.scene.add(stone);
      }
      for (let i = 0; i < 4; i++) {
        const logMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.85, 9), darkWood);
        logMesh.rotation.z = Math.PI / 2.4;
        logMesh.rotation.y = (i / 4) * Math.PI * 2;
        logMesh.position.set(fx, fh + 0.16, fz);
        logMesh.castShadow = true;
        this.scene.add(logMesh);
      }
      this.colliders.push({ x: fx, z: fz, r: 0.85 });
    }

    // Benches at the two forest viewpoints reached by the side paths.
    for (const [bx, bz, rot] of [[-58, 2.5, 0.4], [60, 0.5, -0.5], [-38, 34.5, 0.2], [42, 32.5, -0.3]] as const) {
      const bench = new THREE.Group();
      for (const dx of [-0.75, 0.75]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.5), darkWood);
        leg.position.set(dx, 0.23, 0);
        leg.castShadow = true;
        bench.add(leg);
      }
      for (let i = 0; i < 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.15), woodMat);
        slat.position.set(0, 0.48, -0.18 + i * 0.18);
        slat.castShadow = true;
        slat.receiveShadow = true;
        bench.add(slat);
      }
      bench.position.set(bx, terrainHeight(bx, bz), bz);
      bench.rotation.y = rot;
      this.scene.add(bench);
      this.colliders.push({ x: bx, z: bz, r: 0.85 });
    }
  }


  /**
   * V2.3.0 lakeside camp: the stone fire ring in the spawn clearing
   * is lit — flickering flame sprites, rising embers, a warm point
   * light, seat logs, a grill skewer, and the downloaded CC0 tabby
   * cat sitting by the fire (occasionally pouncing at a butterfly).
   * All cheap: ~10 sprites + 40 ember points + one 6.5k-tri model,
   * distance-culled beyond 55m.
   */
  private buildCamp() {
    const group = new THREE.Group();
    const fx = CAMPFIRE.x;
    const fz = CAMPFIRE.z;
    const fh = terrainHeight(fx, fz);
    const darkWood = new THREE.MeshStandardMaterial({ map: woodTexture(777), color: "#8a6a4a", roughness: 0.9 });
    // Seat logs around the fire.
    for (const [lx, lz, rot] of [[fx - 1.7, fz + 0.4, 0.4], [fx + 0.3, fz + 1.9, Math.PI / 2 + 0.2], [fx + 1.8, fz - 0.5, -0.5]] as const) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 2.1, 10), darkWood);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rot;
      log.position.set(lx, terrainHeight(lx, lz) + 0.18, lz);
      log.castShadow = true;
      log.receiveShadow = true;
      group.add(log);
      this.colliders.push({ x: lx, z: lz, r: 0.55 });
    }
    // Glowing ember bed.
    const bed = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 18),
      new THREE.MeshBasicMaterial({ color: "#ff7a2e", transparent: true, opacity: 0.85 }),
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(fx, fh + 0.14, fz);
    group.add(bed);
    // Flame sprites (additive soft discs, flicker in updateEffects).
    const flameTex = softDiscTexture();
    const flameDefs: [string, number, number][] = [
      ["#ff6a1e", 0.95, 0.52], ["#ff9a2e", 0.72, 0.66], ["#ffc94a", 0.48, 0.8], ["#fff0b0", 0.26, 0.92],
    ];
    this.campFlames = flameDefs.map(([color, scale, y]) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex, color, transparent: true, opacity: 0.75,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      sprite.position.set(fx, fh + y, fz);
      sprite.scale.set(scale, scale * 1.5, 1);
      sprite.userData.baseScale = scale;
      sprite.userData.baseY = fh + y;
      group.add(sprite);
      return sprite;
    });
    // Rising embers.
    {
      const n = 42;
      const positions = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        positions[i * 3] = fx + (this.rnd() - 0.5) * 0.5;
        positions[i * 3 + 1] = fh + 0.3 + this.rnd() * 1.7;
        positions[i * 3 + 2] = fz + (this.rnd() - 0.5) * 0.5;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.campEmbers = new THREE.Points(geo, new THREE.PointsMaterial({
        map: flameTex, color: "#ffb04a", size: 0.045, transparent: true,
        opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      group.add(this.campEmbers);
    }
    this.campLight = new THREE.PointLight(0xff8a3a, 14, 13, 1.9);
    this.campLight.position.set(fx, fh + 0.9, fz);
    group.add(this.campLight);
    // Grill: forked sticks + skewer with a fish, turns while resting.
    const grill = new THREE.Group();
    for (const dx of [-0.42, 0.42]) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.85, 7), darkWood);
      stick.position.set(dx, 0.4, 0);
      stick.rotation.z = dx > 0 ? -0.18 : 0.18;
      grill.add(stick);
    }
    const skewer = new THREE.Group();
    const rodMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1.15, 6),
      new THREE.MeshStandardMaterial({ color: "#9aa4a8", roughness: 0.35, metalness: 0.8 }),
    );
    rodMesh.rotation.z = Math.PI / 2;
    skewer.add(rodMesh);
    const grillFish = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 10),
      new THREE.MeshStandardMaterial({ color: "#c98a4a", roughness: 0.55 }),
    );
    grillFish.scale.set(1.9, 0.72, 0.42);
    skewer.add(grillFish);
    const tailFin = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: "#a86a34", roughness: 0.6 }),
    );
    tailFin.rotation.z = Math.PI / 2;
    tailFin.position.x = -0.36;
    tailFin.scale.z = 0.35;
    skewer.add(tailFin);
    skewer.position.y = 0.78;
    grill.add(skewer);
    grill.userData.skewer = skewer;
    grill.position.set(fx, fh, fz);
    grill.rotation.y = 0.6;
    group.add(grill);
    this.campGrill = grill;
    // The camp cat (downloaded CC0 tabby, sitting pose).
    const catModel = this.models?.get("animal-cat");
    if (catModel) {
      const cat = placeModel(catModel, 0.44);
      const cx = fx + 2.15;
      const cz = fz - 1.7;
      cat.position.set(cx, terrainHeight(cx, cz), cz);
      cat.rotation.y = Math.atan2(fx - cx, fz - cz) + Math.PI;
      cat.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) mesh.castShadow = true;
      });
      group.add(cat);
      this.catGroup = cat;
      this.catState.from.copy(cat.position);
      this.catState.to.copy(cat.position);
    }
    this.scene.add(group);
    this.campGroup = group;
  }

  /** V2.3.0: App drives the wind; world shows it (sway, leaves, fire). */
  setWind(x: number, z: number, speed: number, deg: number) {
    this.windState = { x, z, speed, deg };
    WIND_AMP.value = clamp(0.45 + speed * 0.22, 0.45, 1.9);
  }

  /**
   * Surface current at a point (V2.3.0): stream/outflow ribbons carry
   * the bobber downstream; the lake itself only drifts with the wind
   * (handled by the caller). Speed in m/s along the ribbon tangent.
   */
  currentAt(x: number, z: number): { x: number; z: number; speed: number } {
    const seasonK = this.season === "spring" ? 1.5 : this.season === "winter" ? 0.55 : 1;
    const rainK = this.weather === "rain" ? 1.35 : 1;
    const probe = (
      samples: THREE.Vector3[], curve: THREE.CatmullRomCurve3, base: number,
    ): { x: number; z: number; speed: number } | null => {
      let best = 1e9;
      let bestI = 0;
      for (let i = 0; i < samples.length; i++) {
        const dx = samples[i]!.x - x;
        const dz = samples[i]!.z - z;
        const d = dx * dx + dz * dz;
        if (d < best) { best = d; bestI = i; }
      }
      const dist = Math.sqrt(best);
      if (dist > 3.4) return null;
      const t = bestI / (samples.length - 1);
      const tan = curve.getTangent(clamp(t, 0, 1));
      const len = Math.max(0.001, Math.hypot(tan.x, tan.z));
      const speed = base * seasonK * rainK * clamp(1.15 - dist / 3.4, 0.25, 1);
      return { x: (tan.x / len) * speed, z: (tan.z / len) * speed, speed };
    };
    return probe(streamSamples, streamCurve, 0.62)
      ?? probe(outflowSamples, outflowCurve, 0.5)
      ?? probe(pondOutletSamples, pondOutletCurve, 0.34)
      ?? { x: 0, z: 0, speed: 0 };
  }

  private buildParticles() {
    // Drifting pollen / dust motes catching the light.
    {
      const n = 260;
      const positions = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const x = (this.rnd() - 0.5) * 150;
        const z = -42 + this.rnd() * 112;
        positions[i * 3] = x;
        positions[i * 3 + 1] = Math.max(0.4, terrainHeight(x, z)) + 0.4 + this.rnd() * 3.4;
        positions[i * 3 + 2] = z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.motes = new THREE.Points(geo, new THREE.PointsMaterial({
        map: softDiscTexture(), color: "#fff3cf", size: 0.055, transparent: true,
        opacity: 0.55, depthWrite: false,
      }));
      this.motes.frustumCulled = false;
      this.scene.add(this.motes);
    }
    // Falling leaves near the canopy.
    {
      const n = 150;
      const positions = new Float32Array(n * 3);
      const base = new Float32Array(n * 3);
      const phase = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (this.rnd() - 0.5) * 160;
        const z = -40 + this.rnd() * 118;
        base[i * 3] = x;
        base[i * 3 + 1] = Math.max(1, terrainHeight(x, z)) + 2 + this.rnd() * 6;
        base[i * 3 + 2] = z;
        phase[i] = this.rnd() * 20;
      }
      positions.set(base);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.leaves = new THREE.Points(geo, new THREE.PointsMaterial({
        map: softDiscTexture(), color: "#a8c46a", size: 0.11, transparent: true,
        opacity: 0.75, depthWrite: false,
      }));
      this.leaves.frustumCulled = false;
      this.scene.add(this.leaves);
      this.leafData = { base, phase };
    }
  }

  // ---------- First-person rod, hands, bobber, fish ----------

  private buildHand(side: 1 | -1, skin: THREE.Material, sleeve: THREE.Material): THREE.Group {
    const hand = new THREE.Group();
    const nailMat = new THREE.MeshStandardMaterial({
      color: "#ffe9dc", roughness: 0.24, envMapIntensity: 0.8,
    });
    const creaseMat = new THREE.MeshStandardMaterial({ color: "#a96f4b", roughness: 0.72 });
    const segment = (from: THREE.Vector3, to: THREE.Vector3, r: number, mat: THREE.Material) => {
      const dir = to.clone().sub(from);
      const len = Math.max(0.001, dir.length());
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat);
      mesh.position.copy(from).lerp(to, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      hand.add(mesh);
      return mesh;
    };
    const joint = (pos: THREE.Vector3, r: number, mat: THREE.Material = skin) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 11), mat);
      mesh.position.copy(pos);
      hand.add(mesh);
      return mesh;
    };

    // Palm, back of hand and the two palm pads (thenar/hypothenar).
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.047, 22, 17), skin);
    palm.scale.set(0.86, 0.94, 1.38);
    palm.position.set(side * 0.013, -0.017, 0.03);
    palm.rotation.z = side * -0.16;
    hand.add(palm);
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.043, 20, 15), skin);
    back.scale.set(0.88, 0.7, 1.26);
    back.position.set(side * 0.017, 0.015, 0.046);
    back.rotation.z = side * -0.12;
    hand.add(back);
    const thenar = joint(new THREE.Vector3(side * 0.034, 0.002, 0.032), 0.026);
    thenar.scale.set(0.82, 0.95, 1.45);
    thenar.rotation.x = 0.35;
    const hypothenar = joint(new THREE.Vector3(side * 0.03, -0.026, 0.055), 0.021);
    hypothenar.scale.set(0.8, 0.85, 1.5);

    // Four fingers, each three phalanges curled around the grip with
    // knuckle joints, crease rings, fingertip pad and nail (V2.2.1).
    // Index/middle/ring/pinky differ in length, girth and spacing.
    const fingers = [
      { z: -0.035, arc: 0.0305, tube: 0.0116 },
      { z: -0.013, arc: 0.0325, tube: 0.0122 },
      { z: 0.009, arc: 0.0305, tube: 0.0114 },
      { z: 0.030, arc: 0.0265, tube: 0.0096 },
    ];
    const startAngle = side > 0 ? 2.28 : 2.28 + Math.PI;
    const sweep = 3.86;
    for (const finger of fingers) {
      const pointAt = (k: number) => {
        const a = startAngle + sweep * k;
        return new THREE.Vector3(Math.cos(a) * finger.arc, Math.sin(a) * finger.arc, finger.z);
      };
      const cuts = [0, 0.34, 0.68, 1];
      for (let s = 0; s < 3; s++) {
        const r = finger.tube * (1 - s * 0.1);
        segment(pointAt(cuts[s]!), pointAt(cuts[s + 1]!), r, skin);
      }
      // Knuckle + interphalangeal joints with crease rings.
      for (const k of [0.34, 0.68, 1]) {
        const p = pointAt(k);
        joint(p, finger.tube * (k === 1 ? 1.08 : 1.16));
        const tangent = pointAt(Math.min(1, k + 0.03)).sub(pointAt(Math.max(0, k - 0.03))).normalize();
        const crease = new THREE.Mesh(
          new THREE.TorusGeometry(finger.tube * 1.04, 0.0015, 6, 18), creaseMat,
        );
        crease.position.copy(p);
        crease.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
        hand.add(crease);
      }
      // Fingertip pad + nail at the start of the arc.
      const tip = pointAt(0.015);
      const radial = tip.clone().setZ(0).normalize();
      const pad = joint(tip.clone().addScaledVector(radial, -0.004), finger.tube * 0.98);
      pad.scale.set(1, 1, 1.25);
      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.011, 14, 10), nailMat);
      nail.scale.set(0.82, 0.34, 1.3);
      nail.position.copy(tip).addScaledVector(radial, finger.tube * 0.92);
      nail.rotation.z = Math.atan2(radial.y, radial.x) - Math.PI / 2;
      hand.add(nail);
      // Finger-base pad where the finger meets the palm.
      const basePad = joint(
        new THREE.Vector3(side * 0.03, 0.027, finger.z), finger.tube * 1.22,
      );
      basePad.scale.set(0.9, 0.82, 1.05);
    }

    // Thumb: two phalanges across the top of the grip + nail.
    const thumbPts = [
      new THREE.Vector3(side * 0.036, 0.006, 0.04),
      new THREE.Vector3(side * 0.02, 0.038, 0.014),
      new THREE.Vector3(side * -0.012, 0.047, -0.016),
      new THREE.Vector3(side * -0.034, 0.034, -0.038),
    ];
    for (let s = 0; s < 3; s++) {
      segment(thumbPts[s]!, thumbPts[s + 1]!, 0.0135 - s * 0.0016, skin);
      joint(thumbPts[s + 1]!, 0.0145 - s * 0.0018);
    }
    const thumbNail = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 14, 10), nailMat);
    thumbNail.scale.set(0.85, 0.34, 1.25);
    thumbNail.position.copy(thumbPts[3]!).add(new THREE.Vector3(side * -0.004, 0.011, -0.004));
    thumbNail.rotation.set(0.35, 0, side * 0.65);
    hand.add(thumbNail);

    // Wrist + sleeved forearm running out of frame, with cuff folds.
    const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.031, 0.05, 6, 14), skin);
    wrist.position.set(side * 0.02, -0.03, 0.1);
    wrist.rotation.x = 1.05;
    hand.add(wrist);
    const forearmDir = new THREE.Vector3(side * 0.52, -0.78, 0.62).normalize();
    const forearmBase = new THREE.Vector3(side * 0.02, -0.035, 0.1);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.3, 8, 16), sleeve);
    forearm.position.copy(forearmDir.clone().multiplyScalar(0.24)).add(forearmBase);
    forearm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forearmDir);
    hand.add(forearm);
    for (let i = 0; i < 3; i++) {
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.044 - i * 0.002, 0.009 - i * 0.002, 8, 20), sleeve,
      );
      cuff.position.copy(forearmDir.clone().multiplyScalar(0.075 + i * 0.026)).add(forearmBase);
      cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), forearmDir);
      hand.add(cuff);
    }
    hand.traverse((o) => { o.castShadow = false; });
    return hand;
  }

  private buildRod(rodSkin: RodSkin): {
    mats: { blank: THREE.MeshStandardMaterial; grip: THREE.MeshStandardMaterial };
    spool: THREE.Mesh;
  } {
    const g = this.rodGroup;
    g.position.set(0.38, -0.38, -0.72);
    const skinTex = skinTexture(4141);
    const skin = new THREE.MeshStandardMaterial({
      map: skinTex, bumpMap: skinTex, bumpScale: 0.16,
      color: "#ffffff", roughness: 0.48, envMapIntensity: 0.65,
      emissive: "#6b4230", emissiveIntensity: 0.16,
    });
    const sleeve = new THREE.MeshStandardMaterial({
      map: fabricTexture(4243), color: "#e2ead6", roughness: 0.96,
    });
    const blankMat = new THREE.MeshStandardMaterial({
      map: carbonTexture(4343), color: rodSkin.rod, roughness: 0.3, metalness: 0.34,
      envMapIntensity: 0.9,
    });
    const gripMat = new THREE.MeshStandardMaterial({ color: rodSkin.grip, roughness: 0.85 });
    const corkMat = new THREE.MeshStandardMaterial({ color: "#c9a06a", roughness: 0.92 });
    const metalMat = new THREE.MeshStandardMaterial({
      color: "#d4d9e0", roughness: 0.17, metalness: 1, envMapIntensity: 1.25,
    });
    const graphiteMat = new THREE.MeshStandardMaterial({
      color: "#2c3136", roughness: 0.36, metalness: 0.68, envMapIntensity: 0.9,
    });

    // Grip axis runs from butt (near camera) up-forward to the blank.
    const butt = new THREE.Vector3(0.025, -0.045, 0.17);
    const gripTop = new THREE.Vector3(-0.028, 0.07, -0.2);
    const gripDir = gripTop.clone().sub(butt);
    const gripLen = gripDir.length();
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, gripLen, 14), corkMat);
    grip.position.copy(butt).lerp(gripTop, 0.5);
    grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), gripDir.clone().normalize());
    g.add(grip);
    const buttCap = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), gripMat);
    buttCap.position.copy(butt);
    buttCap.scale.set(1, 1, 0.72);
    g.add(buttCap);
    // Cork rings on the grip.
    for (let i = 0; i < 7; i++) {
      const t = 0.08 + i * 0.13;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0215 - t * 0.003, 0.0018, 6, 18),
        new THREE.MeshStandardMaterial({ color: "#a87f4e", roughness: 0.95 }));
      ring.position.copy(butt).lerp(gripTop, t);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), gripDir.clone().normalize());
      g.add(ring);
    }
    // Reel seat.
    const seatPos = butt.clone().lerp(gripTop, 0.62);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.075, 14), graphiteMat);
    seat.position.copy(seatPos);
    seat.quaternion.copy(grip.quaternion);
    g.add(seat);

    // Spinning reel hanging below the blank.
    const reel = new THREE.Group();
    reel.position.copy(seatPos).add(new THREE.Vector3(0.004, -0.052, -0.012));
    reel.rotation.x = 0.34;
    const reelFoot = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.045, 0.055), graphiteMat);
    reelFoot.position.y = 0.038;
    reel.add(reelFoot);
    const reelBody = new THREE.Mesh(new THREE.SphereGeometry(0.037, 18, 14), graphiteMat);
    reelBody.scale.set(0.82, 1.05, 1.3);
    reel.add(reelBody);
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 20), metalMat);
    rotor.rotation.x = Math.PI / 2;
    rotor.position.z = -0.045;
    reel.add(rotor);
    // Spool wound with pale line (striped canvas).
    const spoolCanvas = document.createElement("canvas");
    spoolCanvas.width = 128;
    spoolCanvas.height = 64;
    const sctx = spoolCanvas.getContext("2d")!;
    sctx.fillStyle = "#dfe8ee";
    sctx.fillRect(0, 0, 128, 64);
    sctx.strokeStyle = "rgba(120,140,155,0.75)";
    for (let y = 2; y < 64; y += 3) {
      sctx.beginPath();
      sctx.moveTo(0, y);
      sctx.lineTo(128, y + 1.5);
      sctx.stroke();
    }
    const spoolTex = new THREE.CanvasTexture(spoolCanvas);
    spoolTex.colorSpace = THREE.SRGBColorSpace;
    const spool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.033, 0.03, 22),
      new THREE.MeshStandardMaterial({ map: spoolTex, roughness: 0.5 }),
    );
    spool.rotation.x = Math.PI / 2;
    spool.position.z = -0.068;
    reel.add(spool);
    const spoolLip = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.004, 8, 24),
      new THREE.MeshStandardMaterial({ color: "#d8a94e", roughness: 0.22, metalness: 1, envMapIntensity: 1.3 }));
    spoolLip.position.z = -0.084;
    reel.add(spoolLip);
    const dragKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.014, 14), graphiteMat);
    dragKnob.rotation.x = Math.PI / 2;
    dragKnob.position.z = -0.092;
    reel.add(dragKnob);
    // Bail arm arc.
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.0032, 8, 28, 3.6), metalMat);
    bail.position.z = -0.062;
    bail.rotation.z = 2.4;
    reel.add(bail);
    // Crank handle (spins while reeling).
    this.reelHandle = new THREE.Group();
    this.reelHandle.position.set(0.038, -0.004, 0.008);
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.052, 0.014), metalMat);
    crankArm.position.y = -0.026;
    this.reelHandle.add(crankArm);
    const knob = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.03, 6, 12), corkMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(0.02, -0.054, 0);
    this.reelHandle.add(knob);
    reel.add(this.reelHandle);
    g.add(reel);
    g.userData.reel = reel;

    // Blank segments (positioned each frame along the bend curve).
    const segGeo = new THREE.CylinderGeometry(0.74, 1, 1, 10);
    segGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 14; i++) {
      const seg = new THREE.Mesh(segGeo, blankMat);
      seg.frustumCulled = false;
      g.add(seg);
      this.rodSegments.push(seg);
    }
    // Guide rings.
    for (let i = 0; i < 7; i++) {
      const guide = new THREE.Group();
      const r = lerp(0.022, 0.0095, i / 6);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0029, 8, 22), metalMat);
      guide.add(ring);
      const insert = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.8, 0.0016, 6, 20),
        new THREE.MeshStandardMaterial({ color: "#3a4a52", roughness: 0.25, metalness: 0.3 }),
      );
      guide.add(insert);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.004, r * 1.15, 0.014), graphiteMat);
      foot.position.y = r * 0.95;
      guide.add(foot);
      guide.frustumCulled = false;
      g.add(guide);
      this.guides.push(guide as unknown as THREE.Mesh);
    }
    // Hands: right hand behind the reel, left hand on the foregrip.
    const rightHand = this.buildHand(1, skin, sleeve);
    rightHand.scale.setScalar(0.66);
    rightHand.position.copy(butt).lerp(gripTop, 0.34);
    rightHand.quaternion.copy(grip.quaternion);
    rightHand.rotateX(Math.PI / 2);
    g.add(rightHand);
    const leftHand = this.buildHand(-1, skin, sleeve);
    leftHand.scale.setScalar(0.76);
    leftHand.position.copy(butt).lerp(gripTop, 0.88);
    leftHand.position.x -= 0.035;
    leftHand.position.y += 0.012;
    leftHand.quaternion.copy(grip.quaternion);
    leftHand.rotateX(Math.PI / 2);
    leftHand.rotateY(0.25);
    g.add(leftHand);
    // Watch on the left wrist.
    const watch = new THREE.Group();
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 8, 20),
      new THREE.MeshStandardMaterial({ color: "#3a3f45", roughness: 0.7 }));
    watch.add(strap);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.009, 18),
      new THREE.MeshStandardMaterial({ color: "#1d2b22", roughness: 0.3, metalness: 0.4 }));
    face.rotation.x = Math.PI / 2;
    face.position.set(0, 0.042, 0);
    watch.add(face);
    watch.position.copy(butt).lerp(gripTop, 0.88).add(new THREE.Vector3(-0.055, -0.075, 0.085));
    watch.rotation.set(0.7, 0.3, 0.5);
    g.add(watch);

    return { mats: { blank: blankMat, grip: gripMat }, spool };
  }

  private buildBobber() {
    const red = new THREE.MeshStandardMaterial({ color: "#e84a38", roughness: 0.38 });
    const white = new THREE.MeshStandardMaterial({ color: "#f6f2e8", roughness: 0.42 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.037, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), red);
    top.castShadow = true;
    this.bobber.add(top);
    const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.037, 18, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52), white);
    this.bobber.add(bottom);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, 0.1, 8), red);
    antenna.position.y = 0.075;
    this.bobber.add(antenna);
    const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8),
      new THREE.MeshStandardMaterial({ color: "#ffd23e", roughness: 0.4, emissive: "#8a6a10", emissiveIntensity: 0.35 }));
    tipBall.position.y = 0.128;
    this.bobber.add(tipBall);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.07, 8),
      new THREE.MeshStandardMaterial({ color: "#8a6a48", roughness: 0.8 }));
    stem.position.y = -0.055;
    this.bobber.add(stem);
    this.scene.add(this.bobber);
    // Bait hanging below the bobber.
    this.baitMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.016, 0.045, 6, 10),
      new THREE.MeshStandardMaterial({ color: "#b5654a", roughness: 0.65 }),
    );
    this.baitMesh.rotation.z = 0.7;
    this.scene.add(this.baitMesh);
  }

  private buildFishModel(): {
    group: THREE.Group;
    parts: { tail: THREE.Object3D; bodyMat: THREE.MeshStandardMaterial; finMat: THREE.MeshStandardMaterial };
  } {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      map: fishTexture(2020), color: "#8a9a7b", roughness: 0.42, metalness: 0.18,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: "#6d7d5f", roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.92,
    });
    // Lathe profile: tail (y=0) to head (y=1), then rotate to +Z.
    const profile: THREE.Vector2[] = [];
    const shapePts: [number, number][] = [
      [0.012, 0], [0.045, 0.1], [0.085, 0.26], [0.125, 0.45], [0.135, 0.6],
      [0.12, 0.76], [0.09, 0.9], [0.045, 0.98], [0.008, 1],
    ];
    for (const [r, y] of shapePts) profile.push(new THREE.Vector2(r, y));
    const bodyGeo = new THREE.LatheGeometry(profile, 22);
    bodyGeo.rotateX(Math.PI / 2);
    bodyGeo.translate(0, 0, 0.5);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.scale.set(0.58, 1, 1);
    body.castShadow = true;
    group.add(body);
    // Tail fin on a pivot for thrashing.
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.48);
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0.02);
    tailShape.quadraticCurveTo(-0.16, 0.17, -0.21, 0.2);
    tailShape.quadraticCurveTo(-0.13, 0.02, -0.21, -0.2);
    tailShape.quadraticCurveTo(-0.16, -0.17, 0, -0.02);
    const tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape), finMat);
    tail.rotation.y = Math.PI / 2;
    tail.castShadow = true;
    tailPivot.add(tail);
    group.add(tailPivot);
    // Dorsal + pectoral fins.
    const dorsalShape = new THREE.Shape();
    dorsalShape.moveTo(-0.2, 0);
    dorsalShape.quadraticCurveTo(0.02, 0.13, 0.2, 0.015);
    dorsalShape.quadraticCurveTo(0, -0.03, -0.2, 0);
    const dorsal = new THREE.Mesh(new THREE.ShapeGeometry(dorsalShape), finMat);
    dorsal.rotation.y = Math.PI / 2;
    dorsal.position.set(0, 0.115, -0.02);
    group.add(dorsal);
    for (const s of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12, 0, Math.PI), finMat);
      pec.position.set(s * 0.062, -0.045, 0.24);
      pec.rotation.set(0.4, s * 1.15, s * 0.7);
      group.add(pec);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10),
        new THREE.MeshStandardMaterial({ color: "#141a16", roughness: 0.22 }));
      eye.position.set(s * 0.052, 0.038, 0.4);
      group.add(eye);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6),
        new THREE.MeshBasicMaterial({ color: "#ffffff" }));
      glint.position.set(s * 0.062, 0.05, 0.415);
      group.add(glint);
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 8, 16), finMat);
    mouth.position.set(0, -0.012, 0.5);
    group.add(mouth);
    return { group, parts: { tail: tailPivot, bodyMat, finMat } };
  }

  // ---------- Public API ----------

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    const loop = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      // Frame pacing (V2.2.3): on software GL / low tier, rendering
      // every rAF saturates the main thread and starves input, the
      // loading UI and any screenshot/probe. Cap at ~15fps there
      // (dt is clamped in frame(), so motion stays correct) and
      // skip hidden-tab frames entirely.
      if (document.hidden) return;
      const now = performance.now();
      const minInterval = this.softwareGL ? 66 : 0;
      if (minInterval && now - this.lastRenderAt < minInterval) return;
      this.lastRenderAt = now;
      try {
        this.frame();
      } catch (err) {
        // Keep the loop alive; surface once for debugging.
        console.error("[forest3d] frame error", err);
      }
    };
    loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.fov = this.camera.aspect < 0.85 ? 76 : this.camera.aspect < 1.25 ? 70 : 66;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.lineMat.resolution.set(w, h);
    this.applyPixelRatio();
  }

  look(dx: number, dy: number) {
    const sens = 0.0026;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch - dy * sens, -1.28, 1.38);
    this.lookVel.yaw = clamp(this.lookVel.yaw + dx * 0.0016, -0.5, 0.5);
    this.lookVel.pitch = clamp(this.lookVel.pitch + dy * 0.0016, -0.5, 0.5);
  }

  setEnvironment(timeOfDay: TimeOfDay, weather: Weather, season: Season = this.season) {
    const wasRain = this.weather === "rain";
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    this.season = season;
    this.envTarget = seasonAdjusted(weatherAdjusted(ENV[timeOfDay], weather), season);
    this.animals.setEnvironment(season, timeOfDay, weather);
    this.applySeasonTargets();
    // Rain clearing in daylight can leave a rainbow over the lake.
    if (wasRain && (weather === "sunny" || weather === "cloudy")
      && timeOfDay !== "night" && season !== "winter" && this.rnd() < 0.72) {
      this.rainbowUntil = this.time + 55;
      // Recorded only once the player actually turns to face the lake sky.
      this.pendingRainbow = true;
      this.rainbowSeenTime = 0;
    }
    if (weather === "fog") this.hooks.onEcoScene?.("fog_scene", "雾漫湖面，远山和对岸都藏起来了");
  }

  attractFish(pos: THREE.Vector3) {
    this.animals.attractFish(pos);
  }

  fishActivityAt(pos: THREE.Vector3): number {
    // Visible school density x structure-edge activity.
    return this.animals.fishActivityAt(pos) * habitatAt(pos.x, pos.z).activity;
  }

  /**
   * Big-map fast travel: land on the clicked point, or the nearest
   * standable shore/deck when the click is water or an obstacle.
   * Facing turns toward the nearest water. Returns null outside the
   * explorable forest so the map can show a red X instead of silence.
   */
  stopMoving() {
    this.moveTarget = null;
    this.input.f = 0;
    this.input.s = 0;
  }

  teleportToMap(x: number, z: number): { x: number; z: number; yaw: number; adjusted: boolean } | null {
    const dx = x - WORLD_CENTER.x;
    const dz = z - WORLD_CENTER.z;
    const distC = Math.hypot(dx, dz);
    if (distC > WORLD_RADIUS + 14) return null;
    const standable = (px: number, pz: number): boolean => {
      if (Math.hypot(px - WORLD_CENTER.x, pz - WORLD_CENTER.z) > WORLD_RADIUS) return false;
      if (this.onDock(px, pz) || this.onBridge(px, pz)) return true;
      if (terrainHeight(px, pz) < -0.34) return false;
      for (const c of this.colliders) {
        if (Math.hypot(px - c.x, pz - c.z) < c.r + 0.45) return false;
      }
      return true;
    };
    let tx = x;
    let tz = z;
    let adjusted = false;
    if (!standable(tx, tz)) {
      adjusted = true;
      let found = false;
      for (let r = 1.2; r <= 26 && !found; r += 1.2) {
        const steps = Math.max(10, Math.floor(r * 3));
        let bestD = Infinity;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const px = x + Math.cos(a) * r;
          const pz = z + Math.sin(a) * r;
          if (!standable(px, pz)) continue;
          // Prefer shore/deck spots that can actually fish.
          const score = r - (waterEdgeDistance(px, pz) < 8 ? 2.2 : 0)
            - (this.onDock(px, pz) || this.onBridge(px, pz) ? 2.2 : 0);
          if (score < bestD) { bestD = score; tx = px; tz = pz; found = true; }
        }
      }
      if (!found) return null;
    }
    // Face the nearest water so the player arrives ready to cast.
    let yaw = this.yaw;
    let bestWater = Infinity;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      for (let d = 3; d <= 24; d += 3) {
        const px = tx + Math.sin(a) * d;
        const pz = tz - Math.cos(a) * d;
        if (isWaterAt(px, pz) && d < bestWater) {
          bestWater = d;
          yaw = Math.atan2(-(px - tx), -(pz - tz));
        }
        if (isWaterAt(px, pz)) break;
      }
    }
    this.moveTarget = null;
    this.teleport(tx, tz, yaw, -0.06);
    this.showMoveMarker(new THREE.Vector3(tx, this.groundY(tx, tz) + 0.06, tz));
    return { x: tx, z: tz, yaw, adjusted };
  }

  /** Habitat/structure info at a cast landing point (gameplay + probe). */
  habitatAt(x: number, z: number): HabitatInfo {
    return habitatAt(x, z);
  }

  setQualityMode(mode: QualityMode) {
    this.qualityMode = mode;
    // A fresh manual choice starts from full resolution/density;
    // the governor re-engages only if the frame rate demands it.
    this.dynScale = 1;
    this.densityMul = 1;
    this.governorGoodTime = 0;
    // Software rasterizers are hard-capped at the low tier (V2.2.3):
    // a saved "high" preference previously forced full-density
    // forest + 2048px soft shadows onto SwiftShader and hung the
    // page for minutes. Real GPUs honour the manual choice.
    if (this.softwareGL) {
      this.applyTier(0);
      return;
    }
    if (mode === "high") this.applyTier(2);
    else if (mode === "medium") this.applyTier(1);
    else if (mode === "low") this.applyTier(0);
  }

  setRodSkin(skin: RodSkin) {
    this.rodMats.blank.color.set(skin.rod);
    this.rodMats.grip.color.set(skin.grip);
    const match = skin.line.match(/rgba?\(([^)]+)\)/);
    if (match) {
      const parts = match[1]!.split(",").map((v) => parseFloat(v));
      this.lineMat.color.setRGB((parts[0] ?? 240) / 255, (parts[1] ?? 248) / 255, (parts[2] ?? 255) / 255);
      this.lineMat.opacity = parts[3] ?? 0.95;
    }
    (this.baitMesh.material as THREE.MeshStandardMaterial).color.set(this.view.baitColor);
  }

  castTargetFor(power: number, distMul = 1): { target: THREE.Vector3; distNorm: number; inWater: boolean } {
    const onDock = this.onDock(this.pos.x, this.pos.z);
    // V2.3.0 rod length: surf rod reaches farther, stream rod shorter.
    const dist = (4.2 + clamp(power, 0, 1) * 11.5) * distMul + (onDock ? 2.2 : 0);
    const dirX = -Math.sin(this.yaw);
    const dirZ = -Math.cos(this.yaw);
    const target = new THREE.Vector3(this.pos.x + dirX * dist, 0.03, this.pos.z + dirZ * dist);
    target.y = waterSurfaceAt(target.x, target.z);
    // Winter: casts near the dock ice hole drop through the open water.
    if (this.season === "winter"
      && Math.hypot(target.x - ICE_HOLE.x, target.z - ICE_HOLE.z) < 4.6) {
      target.set(ICE_HOLE.x, 0.03, ICE_HOLE.z);
      return { target, distNorm: 0.72, inWater: true };
    }
    return {
      target,
      distNorm: clamp((dist / Math.max(0.5, distMul) - 4.2) / 13.7, 0, 1),
      inWater: isWaterAt(target.x, target.z),
    };
  }

  /** Is this point open water (cast landing check after wind drift)? */
  isWaterPoint(x: number, z: number): boolean {
    if (this.season === "winter"
      && Math.hypot(x - ICE_HOLE.x, z - ICE_HOLE.z) < 4.6) return true;
    return isWaterAt(x, z);
  }

  getState() {
    const inflowNear = distToStream(this.pos.x, this.pos.z);
    const outflowNear = distToOutflow(this.pos.x, this.pos.z);
    const streamNear = inflowNear.dist <= outflowNear.dist ? inflowNear : outflowNear;
    const streamDist = streamNear.dist;
    // Spatial water audio (V2.2.1, steepened V2.2.4): falloff per
    // water body plus stereo bearing. Stream: half level at 4.6 m,
    // ~0.1 at 12 m, ~0.02 at 24 m (deep forest: near-silent). Falls
    // carry a little farther; lake lapping is broad but capped low.
    const atten = (d: number, half: number) => 1 / (1 + Math.pow(d / half, 2.25));
    const panTo = (x: number, z: number) => {
      const dx = x - this.pos.x;
      const dz = z - this.pos.z;
      const len = Math.max(0.001, Math.hypot(dx, dz));
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      return clamp((dx / len) * rightX + (dz / len) * rightZ, -1, 1);
    };
    const fallsDist = Math.hypot(FALLS_POINT.x - this.pos.x, FALLS_POINT.z - this.pos.z);
    const lakeShoreDist = Math.max(0, lakeNorm(this.pos.x, this.pos.z) - 1) * 38;
    const pondShoreDist = Math.max(0, pondNorm(this.pos.x, this.pos.z) - 1) * 11;
    const wetlandShoreDist = Math.max(0, wetlandNorm(this.pos.x, this.pos.z) - 1) * 11;
    const lakeLevel = Math.max(
      atten(lakeShoreDist, 10.5),
      atten(pondShoreDist, 6.5) * 0.8,
      atten(wetlandShoreDist, 6.5) * 0.7,
    );
    const lakePanTarget = lakeShoreDist <= pondShoreDist ? LAKE : POND;
    const waterAudio = {
      stream: atten(Math.max(0, streamDist - 1.2), 4.6),
      falls: atten(fallsDist, 7),
      lake: lakeLevel,
      streamPan: panTo(streamNear.x, streamNear.z),
      fallsPan: panTo(FALLS_POINT.x, FALLS_POINT.z),
      lakePan: panTo(lakePanTarget.x, lakePanTarget.z),
      streamDist: Number(streamDist.toFixed(1)),
      fallsDist: Number(fallsDist.toFixed(1)),
      lakeShoreDist: Number(lakeShoreDist.toFixed(1)),
    };
    return {
      pos: this.pos.clone(),
      yaw: this.yaw,
      pitch: this.pitch,
      spot: this.currentSpot,
      canFish: this.canFishHere(),
      streamLevel: waterAudio.stream,
      waterAudio,
      headingDeg: ((THREE.MathUtils.radToDeg(-this.yaw) % 360) + 360) % 360,
      tier: this.tier,
      fps: Math.round(this.fps),
      bobber: this.bobberWorld.clone(),
      phase: this.view.phase,
      moveTarget: this.moveTarget?.clone() ?? null,
      lastFeedback: this.lastFeedback,
      season: this.season,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      rainbow: this.rainbowOpacity > 0.04,
      iceHole: { ...ICE_HOLE },
      fishActivity: this.fishActivityAt(this.bobberWorld),
      habitat: habitatAt(this.bobberWorld.x, this.bobberWorld.z),
      observationMarker: this.observationMarker && this.time < this.observationMarker.until
        ? { x: this.observationMarker.x, z: this.observationMarker.z }
        : null,
      structureCount: WATER_STRUCTURES.length,
      wind: { ...this.windState },
      campfire: {
        x: CAMPFIRE.x, z: CAMPFIRE.z,
        dist: Math.round(Math.hypot(this.pos.x - CAMPFIRE.x, this.pos.z - CAMPFIRE.z) * 10) / 10,
        grilling: this.view.grilling,
      },
      cat: this.catGroup
        ? {
            x: Math.round(this.catGroup.position.x * 10) / 10,
            z: Math.round(this.catGroup.position.z * 10) / 10,
            mode: this.catState.mode,
          }
        : null,
      fightMove: this.view.fightMove,
      // V2.2.5 self-acceptance: which species is on the line and the
      // exact animation profile driving it, readable via the probe.
      hookedFish: this.view.catchSpecies
        ? {
            id: this.view.catchSpecies.id ?? null,
            lengthCm: this.view.catchSpecies.lengthCm,
            model: this.view.catchSpecies.id
              ? FISH_MODEL_MAP[this.view.catchSpecies.id]?.model ?? null : null,
            anim: { ...this.fishAnim },
            fishVisible: this.fishModel.visible,
            // What is actually in the scene graph right now, not
            // just what the mapping table says (V2.4.0 check).
            renderedModel: this.renderedFishModel,
            renderedTint: this.renderedFishTint,
            fishChildren: this.fishModel.children.length,
          }
        : null,
      visual: {
        ...this.visualCounts,
        densityMeshes: this.densityMeshes.length,
        densityInstances: this.densityMeshes.reduce((sum, d) => sum + d.mesh.count, 0),
        environment: Boolean(this.scene.environment),
        softShadows: this.renderer.shadowMap.type === THREE.PCFSoftShadowMap,
        shadowsOn: this.renderer.shadowMap.enabled,
        softwareGL: this.softwareGL,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        // V2.2.3 performance evidence: build time, frame EMA, pixel
        // ratio and GPU resource counts, readable via the probe.
        buildMs: this.buildMs,
        frameMs: Math.round(this.frameEma * 10) / 10,
        pixelRatio: this.renderer.getPixelRatio(),
        // V2.2.4 performance budget evidence.
        mobile: this.mobile,
        qualityMode: this.qualityMode,
        dynScale: Math.round(this.dynScale * 100) / 100,
        densityMul: Math.round(this.densityMul * 100) / 100,
        shadowMapSize: this.sun.castShadow ? this.sun.shadow.mapSize.x : 0,
        chunkMeshes: this.densityMeshes.length,
        visibleChunks: this.densityMeshes.filter((d) => d.mesh.visible).length,
        lodGroups: this.lodGroups.length,
        lodHighChunks: this.lodGroups.filter((g) => g.high).length,
        // Estimated triangles in distance-visible chunks (before
        // frustum culling, which cuts further); renderer triangles
        // above is the true submitted count incl. shadow pass.
        chunkVisibleTris: this.densityMeshes.reduce(
          (sum, d) => sum + (d.mesh.visible ? d.mesh.count * d.tris : 0), 0),
        textureMB: Math.round(this.textureBytesEstimate / 104857.6) / 10,
        // V2.4.0 platform budget + distance-ring evidence: which
        // budget is active, its caps, and how many tree chunks are
        // currently in the near/mid/far rings around the player.
        platform: this.budget.kind,
        platformLabel: this.budget.label,
        targetFps: this.budget.targetFps,
        anisotropy: this.budget.anisotropy,
        pixelRatioCap: this.budget.pixelRatioCaps[this.tier],
        textureCapPx: this.budget.textureCaps.closeMap,
        lodSwitchM: this.budget.lodSwitch[this.tier],
        rings: { ...this.budget.rings },
        ringChunks: {
          near: this.lodGroups.filter((g) => (g.edge ?? 999) < this.budget.rings.near).length,
          mid: this.lodGroups.filter((g) => (g.edge ?? 999) >= this.budget.rings.near
            && (g.edge ?? 999) < this.budget.rings.mid).length,
          far: this.lodGroups.filter((g) => (g.edge ?? 999) >= this.budget.rings.mid).length,
        },
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        programs: this.renderer.info.programs?.length ?? 0,
      },
      animals: this.animals.getDebugState(),
      line: {
        sag: this.currentLineSag,
        rodBend: this.currentRodBend,
        bobberDip: this.view.bobberDip,
        nibbleStrength: this.view.nibbleStrength,
        biteStrength: this.view.biteStrength,
        tension: this.view.tension,
      },
    };
  }

  /**
   * Photo mode (V2.4.0): render one clean frame and return it as a
   * PNG data URL. The UI hides itself before calling, so the shot
   * is pure scene (rod and line included — they are part of it).
   */
  capturePhoto(): string | null {
    try {
      this.renderer.render(this.scene, this.camera);
      return this.canvas.toDataURL("image/png");
    } catch {
      return null;
    }
  }

  addRipple(pos: THREE.Vector3, big = false) {
    const slot = this.ripples.find((r) => !r.active) ?? this.ripples[0]!;
    slot.active = true;
    slot.t = 0;
    slot.max = big ? 2.6 : 1.35;
    slot.mesh.position.set(pos.x, 0.055, pos.z);
    slot.mesh.visible = true;
  }

  burstSplash(pos: THREE.Vector3, count: number) {
    const posAttr = this.splashPoints.geometry.getAttribute("position");
    let placed = 0;
    for (let i = 0; i < this.splashData.life.length && placed < count; i++) {
      if (this.splashData.life[i]! > 0) continue;
      this.splashData.life[i] = 0.45 + this.rnd() * 0.4;
      posAttr.setXYZ(i, pos.x, Math.max(0.06, pos.y), pos.z);
      const a = this.rnd() * Math.PI * 2;
      const sp = 0.4 + this.rnd() * 1.1;
      this.splashData.vel[i * 3] = Math.cos(a) * sp;
      this.splashData.vel[i * 3 + 1] = 1.4 + this.rnd() * 1.9;
      this.splashData.vel[i * 3 + 2] = Math.sin(a) * sp;
      placed++;
    }
    posAttr.needsUpdate = true;
  }


  groundPointAt(ndcX: number, ndcY: number): THREE.Vector3 | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const targets: THREE.Object3D[] = [];
    if (this.terrainMesh) targets.push(this.terrainMesh);
    if (this.dockGroup) targets.push(this.dockGroup);
    if (this.bridgeGroup) targets.push(this.bridgeGroup);
    const hits = raycaster.intersectObjects(targets, true);
    return hits[0]?.point.clone() ?? null;
  }

  private showMoveMarker(target: THREE.Vector3) {
    if (!this.moveMarker) return;
    this.moveMarker.position.set(target.x, this.groundY(target.x, target.z) + 0.08, target.z);
    this.moveMarker.visible = true;
    this.markerUntil = this.time + 1.2;
  }

  /** Graphic-only rejection: red X + a small head-shake. Never silent. */
  showRejectAt(pos: THREE.Vector3) {
    if (this.rejectMarker) {
      this.rejectMarker.position.copy(pos);
      this.rejectMarker.visible = true;
      this.rejectUntil = this.time + 0.85;
    }
    this.headShakeUntil = this.time + 0.38;
    this.lastFeedback = "rejected";
  }

  rejectAtRay(ndcX: number, ndcY: number) {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const pos = raycaster.ray.at(13, new THREE.Vector3());
    this.showRejectAt(pos);
  }

  /**
   * Resolve one left click to a guaranteed visible outcome:
   * animal reacts, gold marker + walk (shore / beside tree-rock / dock /
   * clamped boundary), or red X + head-shake for sky/unreachable.
   */
  handleClick(ndcX: number, ndcY: number): string {
    const animalPos = this.clickStartle(ndcX, ndcY);
    if (animalPos) {
      this.showMoveMarker(animalPos);
      this.lastFeedback = "animal";
      return "animal";
    }
    const point = this.groundPointAt(ndcX, ndcY);
    if (!point) {
      this.rejectAtRay(ndcX, ndcY);
      return "rejected";
    }
    const target = this.setMoveTarget(point);
    this.lastFeedback = target ? "move" : "rejected";
    return this.lastFeedback;
  }

  setMoveTarget(point: THREE.Vector3): THREE.Vector3 | null {
    let target = point.clone();
    // Clamp into the explorable disc (dense forest / hills form the edge).
    const fromCenter = Math.hypot(target.x - WORLD_CENTER.x, target.z - WORLD_CENTER.z);
    if (fromCenter > WORLD_RADIUS - 2) {
      const k = (WORLD_RADIUS - 2) / fromCenter;
      target.x = WORLD_CENTER.x + (target.x - WORLD_CENTER.x) * k;
      target.z = WORLD_CENTER.z + (target.z - WORLD_CENTER.z) * k;
    }
    const clickedDock = target.x > DOCK.x0 - 0.4 && target.x < DOCK.x1 + 0.4
      && target.z > DOCK.z0 - 0.4 && target.z < DOCK.z1 + 0.8
      && point.y > DOCK.deckY - 0.45;
    if (this.onBridge(target.x, target.z) && point.y > 0.2) {
      // Clicking a bridge deck walks onto the bridge.
    } else if (clickedDock) {
      target.x = clamp(target.x, DOCK.x0 + 0.25, DOCK.x1 - 0.25);
      target.z = clamp(target.z, DOCK.z0 + 0.35, DOCK.z1 + 0.2);
    } else if (terrainHeight(target.x, target.z) < -0.32) {
      if (this.onDock(this.pos.x, this.pos.z)) {
        // Clicking water from the dock walks to the nearest deck point.
        target.x = clamp(target.x, DOCK.x0 + 0.25, DOCK.x1 - 0.25);
        target.z = clamp(target.z, DOCK.z0 + 0.35, DOCK.z1 + 0.2);
      } else {
        // Water click: walk to the nearest reachable shore point.
        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 20; i++) {
          const mid = (lo + hi) / 2;
          const x = this.pos.x + (target.x - this.pos.x) * mid;
          const z = this.pos.z + (target.z - this.pos.z) * mid;
          if (terrainHeight(x, z) < -0.32) hi = mid;
          else lo = mid;
        }
        target = new THREE.Vector3(
          this.pos.x + (target.x - this.pos.x) * lo, 0,
          this.pos.z + (target.z - this.pos.z) * lo,
        );
      }
    }
    // Clicking a tree/rock/prop walks to a reachable point beside it.
    for (let pass = 0; pass < 3; pass++) {
      let adjusted = false;
      for (const c of this.colliders) {
        const dx = target.x - c.x;
        const dz = target.z - c.z;
        const rr = c.r + 0.85;
        const d = Math.hypot(dx, dz);
        if (d < rr) {
          const ux = d > 0.001 ? dx / d : (this.pos.x - c.x) / Math.max(0.001, Math.hypot(this.pos.x - c.x, this.pos.z - c.z));
          const uz = d > 0.001 ? dz / d : (this.pos.z - c.z) / Math.max(0.001, Math.hypot(this.pos.x - c.x, this.pos.z - c.z));
          target.x = c.x + ux * rr;
          target.z = c.z + uz * rr;
          adjusted = true;
        }
      }
      if (!adjusted) break;
    }
    if (!this.onDock(target.x, target.z) && !this.onBridge(target.x, target.z)
      && terrainHeight(target.x, target.z) < -0.45) {
      this.showRejectAt(new THREE.Vector3(target.x, 0.7, target.z));
      return null;
    }
    target.y = this.groundY(target.x, target.z);
    this.moveTarget = target;
    this.detourTarget = null;
    this.stuckAt = this.time;
    this.stuckPos.copy(this.pos);
    this.moveDeadline = this.time + Math.hypot(target.x - this.pos.x, target.z - this.pos.z) / 1.35 + 11;
    this.showMoveMarker(target);
    this.lastFeedback = "move";
    return target;
  }

  cancelMoveTarget() {
    this.moveTarget = null;
    this.detourTarget = null;
    if (this.moveMarker && this.time > this.markerUntil) this.moveMarker.visible = false;
  }

  get hasMoveTarget() {
    return this.moveTarget !== null;
  }

  facingWater(): boolean {
    const dirX = -Math.sin(this.yaw);
    const dirZ = -Math.cos(this.yaw);
    for (let d = 2.5; d <= 19; d += 1.2) {
      if (isWaterAt(this.pos.x + dirX * d, this.pos.z + dirZ * d)) return true;
    }
    return false;
  }

  clickStartle(ndcX: number, ndcY: number): THREE.Vector3 | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    // An animal hidden behind terrain/trees cannot be clicked through them.
    const occluderHits = raycaster.intersectObjects(this.occluders, true);
    const occluderDist = occluderHits[0]?.distance ?? Infinity;
    const animalHits = raycaster.intersectObjects([this.animals.group], true);
    if (!animalHits.length || animalHits[0]!.distance > occluderDist + 0.4) return null;
    return this.animals.raycastStartle(raycaster);
  }

  /** Rod/line-only event feedback (escape, snap, slack, tap): splash,
   *  ripple and a visible line/rod pulse instead of any text. */
  triggerLineEvent(kind: string, pos?: THREE.Vector3 | null) {
    this.lineEventKind = kind;
    this.lineEventUntil = this.time + (kind === "snap" ? 0.8 : 0.6);
    if (pos) {
      this.addRipple(pos, kind !== "tap");
      this.burstSplash(pos, kind === "snap" ? 26 : 16);
    }
    this.lastFeedback = kind;
  }

  teleport(x: number, z: number, yaw: number, pitch = -0.05) {
    this.pos.set(x, terrainHeight(x, z), z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.eyeY = this.groundY(x, z) + 1.66;
    this.camera.position.set(x, this.eyeY, z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.updateChunkVisibility();
  }

  /**
   * Lightweight verification poses (V2.2.1 evidence gate): fixed
   * camera spots for grass/forest/hands/water/animals/fish/seasons so
   * screenshots are comparable without driving the full game. Not
   * exposed in the UI; only reachable via the existing probe handle.
   */
  debugPose(name: string) {
    const poses: Record<string, { x: number; z: number; yaw: number; pitch: number }> = {
      grass: { x: -2, z: 18, yaw: 0.28, pitch: -0.58 },
      forest: { x: 6, z: 30, yaw: -0.52, pitch: 0.1 },
      hands: { x: 0, z: 24, yaw: 0, pitch: -0.16 },
      water: { x: 2, z: -20.5, yaw: 0.04, pitch: -0.1 },
      shallows: { x: 20, z: -21.5, yaw: -0.28, pitch: -0.5 },
      stream: { x: -47.5, z: 2.5, yaw: 1.05, pitch: -0.3 },
      falls: { x: -33.8, z: -2.6, yaw: 0.98, pitch: -0.16 },
      deer: { x: 33.5, z: 21.5, yaw: -2.36, pitch: -0.04 },
      rabbit: { x: -12.5, z: 21.5, yaw: 2.36, pitch: -0.22 },
      squirrel: { x: 0, z: 24, yaw: 0.78, pitch: -0.18 },
      fish: { x: 8, z: -20.5, yaw: 0, pitch: -0.44 },
      season: { x: 4, z: 18, yaw: -0.18, pitch: -0.02 },
      snag: { x: 24, z: -20.5, yaw: -0.12, pitch: -0.34 },
      path: { x: -1.5, z: 21, yaw: 0.12, pitch: -0.42 },
      deerAway: { x: 33.5, z: 21.5, yaw: 0.78, pitch: -0.04 },
      camp: { x: 1.2, z: 25.6, yaw: -0.72, pitch: -0.24 },
      nightsky: { x: 2, z: -20.5, yaw: 0.5, pitch: 0.62 },
    };
    const pose = poses[name] ?? poses.season!;
    this.stopMoving();
    this.teleport(pose.x, pose.z, pose.yaw, pose.pitch);
    let staged: unknown = null;
    if (name === "deer" || name === "deerAway") staged = this.animals.debugStage("deer", 38.5, 26.5, 1.15);
    else if (name === "rabbit") staged = this.animals.debugStage("rabbit", -17, 26, -1.1);
    else if (name === "squirrel") staged = this.animals.debugStage("squirrel", -4.2, 19.8, 0.9);
    else if (name === "fish") staged = this.animals.debugFishAt(8, -29);
    return { pose: name, ...pose, staged, state: this.getState() };
  }

  /**
   * Stage one hooked species in front of the player (V2.2.5
   * self-acceptance): drives the real reeling/caught presentation —
   * downloaded model, tint, size, per-species fight profile — without
   * waiting for a random bite, so each of the 12 species can be
   * verified one by one. Probe-only, not exposed in the UI.
   * Call debugFishClear() to return to idle.
   */
  debugFish(speciesId: string, mode: "reeling" | "caught" = "reeling", lengthCm = 42) {
    const mapping = FISH_MODEL_MAP[speciesId];
    this.stopMoving();
    // South shore facing the lake, fish fighting 6.5m out.
    this.teleport(2, -20.5, 0.04, -0.22);
    this.view.catchSpecies = {
      id: speciesId, body: mapping?.tint ?? "#8aa583", belly: "#e8e4d2",
      fin: "#5f7267", shape: "normal", lengthCm,
    };
    this.view.fightPos = new THREE.Vector3(2.4, 0.05, -27);
    this.view.castTarget = this.view.fightPos.clone();
    this.view.tension = 58;
    this.view.surge = true;
    this.view.holding = true;
    this.view.catchT = mode === "caught" ? 0.85 : 0;
    this.view.phase = mode;
    this.lastFishKey = `${speciesId}-${lengthCm}`;
    // Swap now (not next frame) so a probe screenshot taken right
    // after this call shows this species, and report what was
    // actually put into the scene.
    this.setFishModel(this.view.catchSpecies);
    this.fishModel.visible = true;
    return {
      speciesId, mode, lengthCm,
      model: mapping?.model ?? null,
      renderedModel: this.renderedFishModel,
      tint: mapping?.tint ?? null,
      girth: mapping?.girth ?? null,
      height: mapping?.height ?? null,
      lengthScale: mapping?.lengthScale ?? null,
      anim: { ...(FISH_ANIM[speciesId] ?? DEFAULT_FISH_ANIM) },
    };
  }

  debugFishClear() {
    this.view.phase = "idle";
    this.view.catchSpecies = null;
    this.view.fightPos = null;
    this.view.surge = false;
    this.view.holding = false;
    this.view.tension = 0;
    return { cleared: true };
  }

  // ---------- Internals ----------

  private onDock(x: number, z: number): boolean {
    return x >= DOCK.x0 - 0.05 && x <= DOCK.x1 + 0.05 && z >= DOCK.z0 && z <= DOCK.z1 + 0.4;
  }

  private onBridge(x: number, z: number): BridgeDef | null {
    for (const bridge of BRIDGES) {
      const dx = x - bridge.x;
      const dz = z - bridge.z;
      const cos = Math.cos(-bridge.angle);
      const sin = Math.sin(-bridge.angle);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= bridge.length / 2 + 0.25 && Math.abs(lz) <= bridge.width / 2 + 0.15) {
        return bridge;
      }
    }
    return null;
  }

  private groundY(x: number, z: number): number {
    const bridge = this.onBridge(x, z);
    if (bridge) {
      const dx = x - bridge.x;
      const dz = z - bridge.z;
      const lx = dx * Math.cos(-bridge.angle) - dz * Math.sin(-bridge.angle);
      const arch = Math.sin(clamp(lx / bridge.length + 0.5, 0, 1) * Math.PI) * 0.16;
      return bridge.deckY + arch;
    }
    if (this.onDock(x, z)) return DOCK.deckY;
    // Ramp from shore path up onto the deck.
    if (x >= DOCK.x0 - 0.3 && x <= DOCK.x1 + 0.3 && z > DOCK.z1 + 0.4 && z < DOCK.z1 + 2.6) {
      const t = 1 - (z - (DOCK.z1 + 0.4)) / 2.2;
      return lerp(terrainHeight(x, z), DOCK.deckY, clamp(t, 0, 1));
    }
    return terrainHeight(x, z);
  }

  private canFishHere(): boolean {
    if (this.currentSpot) return true;
    if (this.onDock(this.pos.x, this.pos.z) || this.onBridge(this.pos.x, this.pos.z)) return true;
    const h = terrainHeight(this.pos.x, this.pos.z);
    return h < 1.6 && waterEdgeDistance(this.pos.x, this.pos.z) < 7.5;
  }

  private applyPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    // Platform caps (V2.4.0): desktop high renders at up to 2x
    // (crisp near field on a PC GPU), mobile high stays 1.5 (an
    // iPhone at DPR 3 renders ~1.0M px instead of 3.8M), software
    // GL 0.42. dynScale (frame-rate governor) multiplies the cap
    // down to ~0.55x before density is touched.
    const cap = this.budget.pixelRatioCaps[this.tier];
    this.renderer.setPixelRatio(Math.min(dpr, cap * this.dynScale));
    const parent = this.canvas.parentElement;
    if (parent) this.renderer.setSize(parent.clientWidth, parent.clientHeight, false);
  }

  private applyTier(tier: 0 | 1 | 2, force = false) {
    if (this.softwareGL) tier = 0;
    if (tier === this.tier && !force) return;
    this.tier = tier;
    this.animals?.setQualityTier(tier);
    this.applyPixelRatio();
    // Platform shadow budget (V2.4.0): desktop 2048/1024/512,
    // mobile 1024/768/off, software off. The shadow camera is a
    // small box that follows the player (updateEnvironment), so
    // only near-field chunks ever enter the shadow pass — detail
    // shadows where the player looks, none wasted on the far ring.
    const shadowSize = this.budget.shadowSizes[tier];
    const shadowsOn = shadowSize > 0;
    const shadowType = tier === 2 && !this.mobile
      ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (this.renderer.shadowMap.enabled !== shadowsOn
      || this.renderer.shadowMap.type !== shadowType) {
      this.renderer.shadowMap.enabled = shadowsOn;
      this.renderer.shadowMap.type = shadowType;
      this.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => { m.needsUpdate = true; });
        else if (mat) mat.needsUpdate = true;
      });
    }
    this.sun.castShadow = shadowsOn;
    const extent = this.budget.shadowExtent;
    const shadowCam = this.sun.shadow.camera;
    if (shadowCam.right !== extent) {
      shadowCam.left = -extent;
      shadowCam.right = extent;
      shadowCam.top = extent;
      shadowCam.bottom = -extent;
      shadowCam.updateProjectionMatrix();
    }
    if (shadowsOn && this.sun.shadow.mapSize.x !== shadowSize) {
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.applyDensity();
    this.updateChunkVisibility();
    // Water detail follows tier: low drops the fine flow-noise octave
    // and thins foam; reflections already scale via densityMeshes.
    const waterQ = this.softwareGL ? 0 : tier === 2 ? 1 : tier === 1 ? 0.75 : 0.35;
    for (const mat of this.ribbonMats) {
      if (mat.uniforms.uQuality) mat.uniforms.uQuality.value = waterQ;
    }
    if (this.waterUniforms?.uQuality) this.waterUniforms.uQuality.value = waterQ;
  }

  /**
   * Frame-rate governor (V2.2.4). Runs in every quality mode —
   * manual "high" included — because holding 10fps is never the
   * right answer: first dynamic resolution steps down, then
   * instance density, and both recover slowly when headroom
   * returns. Auto mode additionally moves the tier itself.
   */
  private updateGovernor(frameMs: number) {
    if (this.softwareGL) return;
    const dtSec = frameMs / 1000;
    // Platform targets (V2.4.0): desktop defends 60fps, mobile
    // defends a stable 30fps and keeps its clarity between 30-45fps
    // instead of being stripped chasing a desktop number.
    const b = this.budget;
    // Auto tier: react in ~1s when struggling, upgrade cautiously.
    if (this.qualityMode === "auto") {
      this.qualityTimer += dtSec;
      if (this.qualityTimer > (this.frameEma > b.densityMs ? 0.9 : 2.8)) {
        this.qualityTimer = 0;
        if (this.frameEma > b.degradeMs + 5 && this.tier > 0 && this.dynScale <= 0.72) {
          this.applyTier((this.tier - 1) as 0 | 1);
        } else if (this.frameEma < b.recoverMs - 2 && this.tier < 2 && this.dynScale >= 0.99) {
          this.applyTier((this.tier + 1) as 1 | 2);
        }
      }
    }
    this.governorTimer += dtSec;
    if (this.governorTimer < 0.55) return;
    this.governorTimer = 0;
    const ema = this.frameEma;
    if (ema > b.degradeMs) {
      this.governorGoodTime = 0;
      if (this.dynScale > 0.56) {
        this.dynScale = Math.max(0.55, this.dynScale * (ema > b.densityMs + 7 ? 0.8 : 0.9));
        this.applyPixelRatio();
      } else if (ema > b.densityMs && this.densityMul > 0.52) {
        this.densityMul = Math.max(0.5, this.densityMul * 0.82);
        this.applyDensity();
      }
    } else if (ema < b.recoverMs) {
      this.governorGoodTime += 0.55;
      if (this.governorGoodTime > 2.2) {
        this.governorGoodTime = 0;
        if (this.densityMul < 1) {
          this.densityMul = Math.min(1, this.densityMul * 1.18);
          this.applyDensity();
        } else if (this.dynScale < 1) {
          this.dynScale = Math.min(1, this.dynScale * 1.09);
          this.applyPixelRatio();
        }
      }
    } else {
      this.governorGoodTime = 0;
    }
  }

  private frame() {
    const dt = Math.min(this.softwareGL ? 0.09 : 0.05, this.clock.getDelta());
    const frameMs = Math.min(400, this.clock.oldTime ? performance.now() - this.lastFrameAt : 16);
    this.lastFrameAt = performance.now();
    this.frameEma = this.frameEma * 0.94 + frameMs * 0.06;
    this.fps = 1000 / Math.max(1, this.frameEma);
    this.time += dt;
    const t = this.time;

    this.updateGovernor(frameMs);
    // Chunk culling / LOD refresh: ~5Hz or after moving 3m.
    this.chunkTimer += dt;
    if (this.chunkTimer > 0.18
      || Math.hypot(this.pos.x - this.lastChunkX, this.pos.z - this.lastChunkZ) > 3) {
      this.chunkTimer = 0;
      this.updateChunkVisibility();
    }

    if (this.moveMarker?.visible) {
      const pulse = 1 + Math.sin(t * 5.2) * 0.16;
      this.moveMarker.scale.set(pulse, 1, pulse);
      if (!this.moveTarget && t > this.markerUntil) this.moveMarker.visible = false;
    }
    if (this.rejectMarker?.visible) {
      this.rejectMarker.lookAt(this.camera.position);
      const remain = clamp((this.rejectUntil - t) / 0.85, 0, 1);
      this.rejectMarker.scale.setScalar(0.75 + (1 - remain) * 0.45);
      this.rejectMarker.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) (mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + remain * 0.7;
      });
      if (remain <= 0) this.rejectMarker.visible = false;
    }
    this.updateMovement(dt);
    this.updateEnvironment(dt, t);
    this.animals.update(dt, t, this.pos);
    this.updateEffects(dt, t);
    this.updateRodAndLine(dt, t);
    this.renderer.render(this.scene, this.camera);
  }

  private updateMovement(dt: number) {
    const phase = this.view.phase;
    const canMove = phase === "idle";
    const f = canMove ? this.input.f : 0;
    const s = canMove ? this.input.s : 0;
    const run = this.input.run;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // Forward on the ground plane for yaw (camera looks along -Z rotated).
    let wishX = (-sin) * f + cos * s;
    let wishZ = (-cos) * f + (-sin) * s;
    if (Math.hypot(f, s) > 0.05) {
      this.cancelMoveTarget();
    } else if (canMove && this.moveTarget) {
      const dx = this.moveTarget.x - this.pos.x;
      const dz = this.moveTarget.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.55) {
        this.showMoveMarker(this.moveTarget);
        this.lastFeedback = "arrived";
        this.cancelMoveTarget();
      } else if (this.time > this.moveDeadline) {
        // Never fail silently: red X at the unreachable destination.
        this.showRejectAt(new THREE.Vector3(this.moveTarget.x, this.groundY(this.moveTarget.x, this.moveTarget.z) + 0.8, this.moveTarget.z));
        this.cancelMoveTarget();
      } else {
        // Stuck detection -> sidestep detour, alternating sides.
        if (this.time - this.stuckAt > 1.35) {
          const progressed = Math.hypot(this.pos.x - this.stuckPos.x, this.pos.z - this.stuckPos.z);
          if (progressed < 0.28 && !this.detourTarget) {
            this.detourSide *= -1;
            const ux = dx / dist;
            const uz = dz / dist;
            this.detourTarget = new THREE.Vector3(
              this.pos.x + (-uz * this.detourSide) * 3.2 + ux * 1.4, 0,
              this.pos.z + (ux * this.detourSide) * 3.2 + uz * 1.4,
            );
            this.detourUntil = this.time + 2.6;
            this.moveDeadline += 3;
          }
          this.stuckAt = this.time;
          this.stuckPos.copy(this.pos);
        }
        const goal = this.detourTarget && this.time < this.detourUntil ? this.detourTarget : this.moveTarget;
        if (this.detourTarget && (this.time >= this.detourUntil
          || Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 0.6)) {
          this.detourTarget = null;
        }
        const gx = goal.x - this.pos.x;
        const gz = goal.z - this.pos.z;
        const gdist = Math.max(0.001, Math.hypot(gx, gz));
        wishX = gx / gdist;
        wishZ = gz / gdist;
        // Steer around trees/rocks and away from deep water ahead.
        for (const c of this.colliders) {
          const cx = c.x - this.pos.x;
          const cz = c.z - this.pos.z;
          const cd = Math.hypot(cx, cz);
          const ahead = cd > 0.001 ? (cx * wishX + cz * wishZ) / cd : 0;
          if (cd < c.r + 2.3 && ahead > 0.25) {
            const sideSign = (wishX * cz - wishZ * cx) >= 0 ? 1 : -1;
            const strength = (1 - cd / (c.r + 2.3)) * 1.5;
            wishX += -wishZ * sideSign * strength;
            wishZ += wishX * sideSign * strength * 0.35;
          }
        }
        const aheadX = this.pos.x + wishX * 1.7;
        const aheadZ = this.pos.z + wishZ * 1.7;
        if (!this.onDock(aheadX, aheadZ) && !this.onBridge(aheadX, aheadZ)
          && terrainHeight(aheadX, aheadZ) < -0.42
          && !this.onDock(this.moveTarget.x, this.moveTarget.z)
          && !this.onBridge(this.moveTarget.x, this.moveTarget.z)) {
          const sideSign = this.detourSide;
          const tx = -wishZ * sideSign;
          const tz = wishX * sideSign;
          wishX = wishX * 0.25 + tx;
          wishZ = wishZ * 0.25 + tz;
        }
        const targetYaw = Math.atan2(-wishX, -wishZ);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 4.5);
      }
    }
    if (!canMove) this.cancelMoveTarget();
    const wishLen = Math.hypot(wishX, wishZ);
    const speed = run ? 6.3 : 3.45;
    const targetVx = wishLen > 0.01 ? (wishX / Math.max(1, wishLen)) * speed * Math.min(1, wishLen) : 0;
    const targetVz = wishLen > 0.01 ? (wishZ / Math.max(1, wishLen)) * speed * Math.min(1, wishLen) : 0;
    const accel = 1 - Math.exp(-dt * 9);
    this.vel.x += (targetVx - this.vel.x) * accel;
    this.vel.z += (targetVz - this.vel.z) * accel;

    const tryMove = (nx: number, nz: number): boolean => {
      // World bounds.
      if (Math.hypot(nx - WORLD_CENTER.x, nz - WORLD_CENTER.z) > WORLD_RADIUS) return false;
      const wasDock = this.onDock(this.pos.x, this.pos.z);
      const nowDock = this.onDock(nx, nz);
      const nowBridge = Boolean(this.onBridge(nx, nz));
      // Don't step off the dock sides/end into deep water.
      if (wasDock && !nowDock && nz < DOCK.z1 - 0.15) return false;
      // Deep water block (wading to knees is fine; bridges cross it).
      if (!nowDock && !nowBridge && terrainHeight(nx, nz) < -0.4) return false;
      // Tree / rock / prop collision (circle push-out handled by reject+slide).
      for (const c of this.colliders) {
        const dx = nx - c.x;
        const dz = nz - c.z;
        const rr = c.r + 0.34;
        if (dx * dx + dz * dz < rr * rr) return false;
      }
      return true;
    };

    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.z * dt;
    if (tryMove(nx, nz)) {
      this.pos.x = nx;
      this.pos.z = nz;
    } else if (tryMove(nx, this.pos.z)) {
      this.pos.x = nx;
      this.vel.z = 0;
    } else if (tryMove(this.pos.x, nz)) {
      this.pos.z = nz;
      this.vel.x = 0;
    } else {
      this.vel.x *= 0.4;
      this.vel.z *= 0.4;
    }

    const ground = this.groundY(this.pos.x, this.pos.z);
    this.pos.y = ground;
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const speedFac = clamp(horizSpeed / 3.45, 0, 1.6);
    if (horizSpeed > 0.35) {
      this.bobPhase += dt * (run ? 11.5 : 8.6) * clamp(speedFac, 0.4, 1.4);
      this.stepAcc += horizSpeed * dt;
      const stride = run ? 2.75 : 2.05;
      if (this.stepAcc > stride) {
        this.stepAcc = 0;
        const surface = this.onDock(this.pos.x, this.pos.z) || this.onBridge(this.pos.x, this.pos.z)
          ? "wood"
          : ground < 0.62 && waterEdgeDistance(this.pos.x, this.pos.z) < 5
            ? "sand"
            : "grass";
        this.hooks.onFootstep(surface);
      }
    }
    const targetEye = ground + 1.66 + Math.sin(this.bobPhase * 2) * 0.034 * speedFac;
    this.eyeY += (targetEye - this.eyeY) * (1 - Math.exp(-dt * 11));
    this.camera.position.set(this.pos.x, this.eyeY, this.pos.z);
    const shake = this.time < this.headShakeUntil
      ? Math.sin((this.headShakeUntil - this.time) * 40) * 0.02 * clamp((this.headShakeUntil - this.time) / 0.38, 0, 1)
      : 0;
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bobPhase) * 0.0055 * speedFac + shake);
    this.lookVel.yaw *= Math.exp(-dt * 7);
    this.lookVel.pitch *= Math.exp(-dt * 7);

    // Nearest fishing spot.
    let nearest: SpotId | null = null;
    let bestD = Infinity;
    for (const spot of SPOTS3D) {
      if (spot.id === "ice" && this.season !== "winter") continue;
      const d = Math.hypot(spot.x - this.pos.x, spot.z - this.pos.z);
      if (d < spot.radius && d < bestD) { bestD = d; nearest = spot.id; }
    }
    // The dock / ice spots only count while actually on/near the deck.
    if ((nearest === "dock" || nearest === "ice")
      && !this.onDock(this.pos.x, this.pos.z) && this.pos.z < DOCK.z1 - 1) {
      nearest = null;
    }
    if (this.season === "winter" && this.onDock(this.pos.x, this.pos.z)) nearest = "ice";
    this.currentSpot = nearest;
  }

  private updateEnvironment(dt: number, t: number) {
    const k = 1 - Math.exp(-dt * 1.7);
    const cur = this.envCurrent;
    const tgt = this.envTarget;
    cur.sunColor.lerp(tgt.sunColor, k);
    cur.sunIntensity = lerp(cur.sunIntensity, tgt.sunIntensity, k);
    cur.sunDir.lerp(tgt.sunDir, k).normalize();
    cur.hemiSky.lerp(tgt.hemiSky, k);
    cur.hemiGround.lerp(tgt.hemiGround, k);
    cur.hemiIntensity = lerp(cur.hemiIntensity, tgt.hemiIntensity, k);
    cur.skyTop.lerp(tgt.skyTop, k);
    cur.skyHorizon.lerp(tgt.skyHorizon, k);
    cur.fog.lerp(tgt.fog, k);
    cur.fogNear = lerp(cur.fogNear, tgt.fogNear, k);
    cur.fogFar = lerp(cur.fogFar, tgt.fogFar, k);
    cur.exposure = lerp(cur.exposure, tgt.exposure, k);
    cur.waterDeep.lerp(tgt.waterDeep, k);
    cur.waterShallow.lerp(tgt.waterShallow, k);
    cur.waterSky.lerp(tgt.waterSky, k);
    cur.stars = lerp(cur.stars, tgt.stars, k);
    cur.fireflies = lerp(cur.fireflies, tgt.fireflies, k);
    cur.lantern = lerp(cur.lantern, tgt.lantern, k);

    this.sun.color.copy(cur.sunColor);
    this.sun.intensity = cur.sunIntensity;
    const snap = 2;
    const px = Math.round(this.pos.x / snap) * snap;
    const pz = Math.round(this.pos.z / snap) * snap;
    this.sun.position.set(px + cur.sunDir.x * 95, cur.sunDir.y * 95 + 8, pz + cur.sunDir.z * 95);
    this.sun.target.position.set(px, 0, pz);
    this.hemi.color.copy(cur.hemiSky);
    this.hemi.groundColor.copy(cur.hemiGround);
    this.hemi.intensity = cur.hemiIntensity;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(cur.fog);
    fog.near = cur.fogNear;
    fog.far = cur.fogFar;
    this.renderer.toneMappingExposure = cur.exposure;
    // Environment sheen follows daylight so night stays night.
    this.scene.environmentIntensity = clamp(0.05 + cur.sunIntensity * 0.085, 0.05, 0.3);

    const skyU = this.skyMat.uniforms;
    (skyU.uTop!.value as THREE.Color).copy(cur.skyTop);
    (skyU.uHorizon!.value as THREE.Color).copy(cur.skyHorizon);
    (skyU.uSunDir!.value as THREE.Vector3).copy(cur.sunDir);
    (skyU.uSunColor!.value as THREE.Color).copy(cur.sunColor);
    skyU.uSunI!.value = clamp(cur.sunIntensity / 2.4, 0.12, 1.25);

    const wu = this.waterUniforms;
    wu.uTime!.value = t;
    (wu.uDeep!.value as THREE.Color).copy(cur.waterDeep);
    (wu.uShallow!.value as THREE.Color).copy(cur.waterShallow);
    (wu.uSky!.value as THREE.Color).copy(cur.waterSky);
    (wu.uSunDir!.value as THREE.Vector3).copy(cur.sunDir);
    (wu.uSunColor!.value as THREE.Color).copy(cur.sunColor);
    wu.uSunI!.value = clamp(cur.sunIntensity / 2.4, 0.1, 1.25);
    wu.uRain!.value = this.weather === "rain" ? 1 : 0;
    for (const mat of this.reflectionMats) {
      mat.opacity = clamp(0.08 + cur.sunIntensity * 0.11, 0.08, 0.38)
        * (this.weather === "rain" ? 0.45 : 1);
    }

    for (const mat of this.ribbonMats) {
      const su = mat.uniforms;
      su.uTime!.value = t;
      (su.uDeep!.value as THREE.Color).copy(cur.waterShallow).lerp(cur.waterDeep, 0.45);
      (su.uSky!.value as THREE.Color).copy(cur.waterSky);
      su.uSunI!.value = clamp(cur.sunIntensity / 2.4, 0.15, 1.2);
    }
    for (const mat of this.fallsMats) {
      mat.uniforms.uTime!.value = t;
      mat.uniforms.uSunI!.value = clamp(cur.sunIntensity / 2.4, 0.15, 1.2);
    }
    // Rainbow is recorded only after facing the lake sky for ~0.5s.
    if (this.pendingRainbow) {
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      if (forward.z < -0.35 && this.pitch > -0.55 && this.time < this.rainbowUntil) {
        this.rainbowSeenTime += dt;
        if (this.rainbowSeenTime >= 0.5) {
          this.pendingRainbow = false;
          this.observationMarker = { x: LAKE.x, z: LAKE.z, until: this.time + 6 };
          this.hooks.onEcoScene?.("rainbow", "雨停了，湖面上空架起一道彩虹");
        }
      } else {
        this.rainbowSeenTime = 0;
        if (this.time >= this.rainbowUntil) this.pendingRainbow = false;
      }
    }

    for (const u of this.windUniforms) u.value = t;
    (this.stars.material as THREE.PointsMaterial).opacity = cur.stars * 0.95;
    if (this.milkyWay) {
      (this.milkyWay.material as THREE.PointsMaterial).opacity = cur.stars * 0.62;
    }
    const ff = this.fireflies.material as THREE.PointsMaterial;
    const fireflySeason = this.season === "summer" ? 1 : this.season === "spring" ? 0.32 : 0;
    ff.opacity = cur.fireflies * fireflySeason * (0.55 + 0.45 * Math.sin(t * 2.3));
    this.fireflies.position.y = Math.sin(t * 0.7) * 0.22;
    this.fireflies.position.x = Math.sin(t * 0.23) * 0.8;
    this.lanternLight.intensity = cur.lantern * 26;
    (this.lanternGlow.material as THREE.SpriteMaterial).opacity = cur.lantern * 0.5;
    const lampGlass = this.scene.userData.lampGlass as THREE.Mesh | undefined;
    if (lampGlass) {
      (lampGlass.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25 + cur.lantern * 2.4;
    }
    // Clouds drift and take the sky tint.
    for (const cloud of this.clouds) {
      cloud.position.x += dt * 0.55;
      if (cloud.position.x > 380) cloud.position.x = -380;
      const mat = cloud.material as THREE.SpriteMaterial;
      if (mat.opacity > 0.2) mat.color.copy(cur.skyHorizon).lerp(new THREE.Color("#ffffff"), 0.72);
    }
    // Rain falls around the camera; rings stipple the lake.
    if (this.rain.visible) {
      this.rain.position.set(this.pos.x, this.eyeY - 2, this.pos.z);
      const posAttr = this.rain.geometry.getAttribute("position");
      for (let i = 0; i < posAttr.count; i += 2) {
        let y = posAttr.getY(i) - dt * 13.5;
        if (y < -2) y = 20;
        posAttr.setY(i, y);
        posAttr.setY(i + 1, y - 0.55);
      }
      posAttr.needsUpdate = true;
      if (this.rnd() < 0.5) {
        const a = this.rnd() * Math.PI * 2;
        const r = 3 + this.rnd() * 17;
        const x = this.pos.x + Math.cos(a) * r;
        const z = this.pos.z + Math.sin(a) * r;
        if (isWaterAt(x, z)) this.addRipple(new THREE.Vector3(x, 0.05, z), false);
      }
    }
  }

  private updateEffects(dt: number, t: number) {
    // Seasonal colour / density transitions (smooth, never a hard pop).
    const k = 1 - Math.exp(-dt * 2.6);
    for (const entry of this.seasonalMats) {
      entry.mat.color.lerp(entry.target, k);
      // Leaf translucency: a whisper of emissive in the seasonal hue
      // so backlit crowns glow instead of going flat black-green.
      if (entry.glow) {
        const glowK = entry.kind === "ground" ? 0.028 : 0.055;
        entry.mat.emissive.copy(entry.mat.color).multiplyScalar(glowK);
        entry.mat.emissiveIntensity = 0.5;
      }
    }
    let factorsChanged = false;
    for (const [kind, target] of Object.entries(this.seasonFactorTargets)) {
      const current = this.seasonFactors[kind] ?? 1;
      const next = lerp(current, target, k);
      if (Math.abs(next - current) > 0.002) factorsChanged = true;
      this.seasonFactors[kind] = next;
    }
    if (factorsChanged) this.applyDensity();
    // Ice and rainbow fades.
    const iceTarget = this.season === "winter" ? 0.66 : 0;
    this.iceOpacity = lerp(this.iceOpacity, iceTarget, 1 - Math.exp(-dt * 0.9));
    if (this.iceGroup) {
      this.iceGroup.visible = this.iceOpacity > 0.015;
      for (const mat of this.iceMats) mat.opacity = this.iceOpacity;
    }
    const rainbowTarget = this.time < this.rainbowUntil ? 0.34 : 0;
    this.rainbowOpacity = lerp(this.rainbowOpacity, rainbowTarget, 1 - Math.exp(-dt * 0.55));
    if (this.rainbowGroup) {
      this.rainbowGroup.visible = this.rainbowOpacity > 0.008;
      this.rainbowMats.forEach((mat, i) => { mat.opacity = this.rainbowOpacity * (1 - i * 0.07); });
    }
    // Snowfall drifts around the camera in winter.
    if (this.snow?.visible) {
      this.snow.position.set(this.pos.x, this.eyeY - 2, this.pos.z);
      const posAttr = this.snow.geometry.getAttribute("position");
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - dt * (1.15 + (i % 5) * 0.16);
        if (y < -2) y = 22;
        posAttr.setY(i, y);
        posAttr.setX(i, posAttr.getX(i) + Math.sin(t * 0.9 + i) * dt * 0.35);
      }
      posAttr.needsUpdate = true;
    }
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.t += dt;
      const k = r.t / (r.max > 2 ? 1.7 : 1.25);
      if (k >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const scale = 0.35 + k * r.max * 2.1;
      r.mesh.scale.set(scale, 1, scale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.62;
    }
    // Splash droplets.
    {
      const posAttr = this.splashPoints.geometry.getAttribute("position");
      let any = false;
      for (let i = 0; i < this.splashData.life.length; i++) {
        if (this.splashData.life[i]! <= 0) continue;
        any = true;
        this.splashData.life[i]! -= dt;
        this.splashData.vel[i * 3 + 1]! -= dt * 6.4;
        posAttr.setXYZ(
          i,
          posAttr.getX(i) + this.splashData.vel[i * 3]! * dt,
          posAttr.getY(i) + this.splashData.vel[i * 3 + 1]! * dt,
          posAttr.getZ(i) + this.splashData.vel[i * 3 + 2]! * dt,
        );
        if (this.splashData.life[i]! <= 0) posAttr.setY(i, -999);
      }
      if (any) posAttr.needsUpdate = true;
    }
    // Falling leaves sway down and recycle.
    {
      const posAttr = this.leaves.geometry.getAttribute("position");
      const { base, phase } = this.leafData;
      for (let i = 0; i < phase.length; i++) {
        const fall = ((t * 0.32 + phase[i]!) % 7);
        posAttr.setXYZ(
          i,
          base[i * 3]! + Math.sin(t * 0.9 + phase[i]! * 3) * 0.85
            + this.windState.x * fall * this.windState.speed * 0.16,
          base[i * 3 + 1]! - fall,
          base[i * 3 + 2]! + Math.cos(t * 0.7 + phase[i]! * 2) * 0.7
            + this.windState.z * fall * this.windState.speed * 0.16,
        );
      }
      posAttr.needsUpdate = true;
    }
    this.motes.position.x = Math.sin(t * 0.11) * 1.4;
    this.motes.position.y = Math.sin(t * 0.17) * 0.3;
    // Falls mist bobs and breathes in place.
    for (const mist of this.mistSprites) {
      mist.sprite.position.set(
        mist.base.x + Math.sin(t * 0.32 + mist.phase) * 0.35,
        mist.base.y + Math.sin(t * 0.55 + mist.phase * 2) * 0.16,
        mist.base.z + Math.cos(t * 0.27 + mist.phase) * 0.3,
      );
      (mist.sprite.material as THREE.SpriteMaterial).opacity =
        0.09 + 0.06 * (0.5 + 0.5 * Math.sin(t * 0.8 + mist.phase * 3));
    }
    // V2.3.0 camp: flame flicker leans downwind, embers rise, the
    // grill skewer turns while resting, and the cat occasionally
    // pounces at an invisible butterfly and trots back.
    if (this.campGroup) {
      const campDist = Math.hypot(this.pos.x - CAMPFIRE.x, this.pos.z - CAMPFIRE.z);
      this.campGroup.visible = campDist < 58;
      if (this.campGroup.visible) {
        const flicker = 0.82 + 0.18 * Math.sin(t * 11.3) + 0.12 * Math.sin(t * 23.7 + 1.7);
        for (let i = 0; i < this.campFlames.length; i++) {
          const flame = this.campFlames[i]!;
          const base = flame.userData.baseScale as number;
          const lean = this.windState.speed * 0.035 * (i + 1);
          flame.position.x = CAMPFIRE.x + this.windState.x * lean + Math.sin(t * 7 + i * 2.1) * 0.03;
          flame.position.z = CAMPFIRE.z + this.windState.z * lean + Math.cos(t * 6.2 + i * 1.7) * 0.03;
          flame.position.y = (flame.userData.baseY as number) + Math.sin(t * 9 + i) * 0.03;
          flame.scale.set(base * (2 - flicker) * 0.92, base * 1.5 * flicker, 1);
          (flame.material as THREE.SpriteMaterial).opacity = 0.55 + 0.3 * flicker;
        }
        if (this.campLight) {
          const nightBoost = this.timeOfDay === "night" ? 1.5 : this.timeOfDay === "dusk" ? 1.25 : 0.8;
          this.campLight.intensity = 13 * flicker * nightBoost;
        }
        if (this.campEmbers) {
          const posAttr = this.campEmbers.geometry.getAttribute("position");
          const fh = terrainHeight(CAMPFIRE.x, CAMPFIRE.z);
          for (let i = 0; i < posAttr.count; i++) {
            let y = posAttr.getY(i) + dt * (0.35 + (i % 5) * 0.09);
            if (y > fh + 2.1) y = fh + 0.3;
            posAttr.setY(i, y);
            posAttr.setX(i, posAttr.getX(i) + (this.windState.x * this.windState.speed * 0.14 + Math.sin(t * 3 + i) * 0.05) * dt);
            posAttr.setZ(i, posAttr.getZ(i) + (this.windState.z * this.windState.speed * 0.14 + Math.cos(t * 2.6 + i) * 0.05) * dt);
            if (Math.hypot(posAttr.getX(i) - CAMPFIRE.x, posAttr.getZ(i) - CAMPFIRE.z) > 1.6) {
              posAttr.setX(i, CAMPFIRE.x + (this.rnd() - 0.5) * 0.4);
              posAttr.setZ(i, CAMPFIRE.z + (this.rnd() - 0.5) * 0.4);
              posAttr.setY(i, fh + 0.3);
            }
          }
          posAttr.needsUpdate = true;
        }
        if (this.campGrill) {
          const skewer = this.campGrill.userData.skewer as THREE.Group;
          if (this.view.grilling) skewer.rotation.x += dt * 1.6;
        }
        if (this.catGroup) {
          const cat = this.catState;
          cat.t += dt;
          if (cat.mode === "sit") {
            // Breathing + ear-twitch head tilt; tail is part of the
            // static model, so the whole cat sways very slightly.
            this.catGroup.rotation.z = Math.sin(t * 1.4) * 0.012;
            this.catGroup.scale.y = 1 + Math.sin(t * 2.2) * 0.008;
            if (cat.t > cat.next && this.timeOfDay !== "night") {
              cat.mode = "pounce";
              cat.t = 0;
              cat.from.copy(this.catGroup.position);
              const a = this.rnd() * Math.PI * 2;
              const tx = CAMPFIRE.x + Math.cos(a) * (2.6 + this.rnd() * 1.6);
              const tz = CAMPFIRE.z + Math.sin(a) * (2.6 + this.rnd() * 1.6);
              cat.to.set(tx, terrainHeight(tx, tz), tz);
              this.catGroup.rotation.y = Math.atan2(cat.to.x - cat.from.x, cat.to.z - cat.from.z) + Math.PI;
            }
          } else if (cat.mode === "pounce") {
            const k = clamp(cat.t / 0.85, 0, 1);
            this.catGroup.position.lerpVectors(cat.from, cat.to, k);
            this.catGroup.position.y = lerp(cat.from.y, cat.to.y, k) + Math.sin(k * Math.PI) * 0.42;
            this.catGroup.rotation.x = Math.sin(k * Math.PI) * -0.35;
            if (k >= 1) { cat.mode = "return"; cat.t = 0; }
          } else {
            // Trot back to the fireside spot with a little bounce.
            const home = cat.from;
            const cur = this.catGroup.position;
            const dx = home.x - cur.x;
            const dz = home.z - cur.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.08) {
              cur.copy(home);
              this.catGroup.rotation.x = 0;
              this.catGroup.rotation.y = Math.atan2(CAMPFIRE.x - home.x, CAMPFIRE.z - home.z) + Math.PI;
              cat.mode = "sit";
              cat.t = 0;
              cat.next = 11 + this.rnd() * 16;
            } else {
              const step = Math.min(dist, dt * 1.15);
              cur.x += (dx / dist) * step;
              cur.z += (dz / dist) * step;
              cur.y = terrainHeight(cur.x, cur.z) + Math.abs(Math.sin(t * 9)) * 0.045;
              this.catGroup.rotation.y = Math.atan2(dx, dz) + Math.PI;
              this.catGroup.rotation.x = 0;
            }
          }
        }
      }
    }
    this.updateDriftLeaves(dt, t);
    // Flow ripples: stream mouth, plunge pool, outflow and around
    // logs/rocks where the current splits around structure.
    if (this.rnd() < dt * 0.8) {
      const mouth = streamCurve.getPoint(0.97);
      this.addRipple(new THREE.Vector3(mouth.x + (this.rnd() - 0.5) * 2.4, 0.05, mouth.z + (this.rnd() - 0.5) * 2), false);
    }
    if (this.rnd() < dt * 1.1 && this.structureRippleAnchors.length) {
      const anchor = this.structureRippleAnchors[Math.floor(this.rnd() * this.structureRippleAnchors.length)]!;
      if (Math.hypot(anchor.x - this.pos.x, anchor.z - this.pos.z) < 42) {
        this.addRipple(anchor.clone(), false);
      }
    }
  }

  // ---------- Rod, line, bobber, fish animation ----------

  private lastFishKey = "";
  /** Actual rendered fish model key (V2.4.0 verification evidence). */
  private renderedFishModel: string | null = null;
  private renderedFishTint: string | null = null;
  private fishBendUniforms: {
    uTime: { value: number }; uAmp: { value: number }; uFreq: { value: number };
  } | null = null;
  private fishAnim: FishAnimProfile = DEFAULT_FISH_ANIM;
  private bendDir = new THREE.Vector3(0, -0.4, 0.2);

  private updateRodAndLine(dt: number, t: number) {
    const view = this.view;
    const phase = view.phase;
    if (phase === "casting" && this.lastPhase !== "casting") {
      this.castFrom.copy(this.bobberWorld);
    }
    this.lastPhase = phase;

    // --- Bend target by phase ---
    let bendTarget = 0.05;
    const bendDirTarget = new THREE.Vector3(0.02, -0.35, 0.25);
    if (phase === "charging") {
      bendTarget = 0.12 + view.charge * 0.95;
      bendDirTarget.set(0.05, 0.42, 0.62);
    } else if (phase === "casting") {
      bendTarget = Math.sin(clamp(view.castT, 0, 1) * Math.PI) * -0.85 + view.castT * 0.22;
      bendDirTarget.set(0, -0.55, -0.4);
    } else if (phase === "waiting") {
      // Nibble: rod tip dips a little, in proportion to the probe.
      bendTarget = 0.13 + view.nibbleStrength * 0.2;
      bendDirTarget.set(0, -0.5, -0.1);
    } else if (phase === "bite") {
      // True bite: tip is pulled down hard and keeps trembling.
      bendTarget = (0.2 + view.biteStrength * 0.52) + Math.sin(t * 46) * 0.075 * view.biteStrength;
      bendDirTarget.set(0.04, -0.78, -0.22);
    } else if (phase === "reeling") {
      // Rod bend reads the struggle move: burst/final haul the tip
      // down hard, dive pulls deep and steady, cross bends sideways.
      const move = view.fightMove;
      const moveBend = move === "burst" || move === "final" ? 0.34
        : move === "dive" || move === "structure" ? 0.24
        : move === "roll" || move === "leap" ? 0.16
        : move === "cross" ? 0.12 : 0;
      bendTarget = 0.34 + (view.tension / 100) * 0.92 + moveBend
        + (view.surge ? Math.sin(t * (move === "burst" ? 27 : 21)) * 0.1 : 0);
      bendDirTarget.set(
        move === "cross" || move === "structure" ? view.fightDir * 0.55 : 0.03,
        move === "dive" ? -0.92 : -0.72,
        -0.3,
      );
    } else if (phase === "caught") {
      bendTarget = 0.62;
      bendDirTarget.set(0, -0.5, -0.15);
    }
    const eventPulse = this.time < this.lineEventUntil
      ? Math.sin(clamp((this.lineEventUntil - this.time) / 0.6, 0, 1) * Math.PI)
      : 0;
    if (eventPulse > 0 && phase === "idle") bendTarget += eventPulse * 0.34;
    this.rodBend += (bendTarget - this.rodBend) * (1 - Math.exp(-dt * (phase === "bite" ? 16 : 10)));
    this.currentRodBend = this.rodBend;
    this.bendDir.lerp(bendDirTarget.normalize(), 1 - Math.exp(-dt * 7)).normalize();

    // --- Rod group pose: walk bob, look lag, charge raise ---
    const sway = this.rodSway;
    const springK = 42;
    const damp = Math.exp(-dt * 7.5);
    sway.vx = (sway.vx + (-sway.x * springK - this.lookVel.yaw * 26) * dt) * damp;
    sway.vy = (sway.vy + (-sway.y * springK - this.lookVel.pitch * 22) * dt) * damp;
    sway.x = clamp(sway.x + sway.vx * dt, -0.09, 0.09);
    sway.y = clamp(sway.y + sway.vy * dt, -0.07, 0.07);
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const walkBob = Math.sin(this.bobPhase * 2) * 0.011 * clamp(horizSpeed / 3.45, 0, 1.4);
    const breathe = Math.sin(t * 1.35) * 0.0035;
    const raise = phase === "charging" ? view.charge * 0.3 : phase === "casting" ? -0.16 * Math.sin(clamp(view.castT, 0, 1) * Math.PI) : 0;
    this.rodGroup.position.set(
      0.27 + sway.x + Math.sin(this.bobPhase) * 0.008 * clamp(horizSpeed / 3.45, 0, 1.4),
      -0.29 + sway.y + walkBob + breathe + raise * 0.1,
      -0.64,
    );
    if (phase !== "reeling") this.rodSide *= Math.max(0, 1 - dt * 4);
    this.rodGroup.rotation.set(
      -0.015 + raise + sway.y * 1.6,
      -0.045 + sway.x * 2.1 + this.rodSide * 0.38,
      0.028 + Math.sin(this.bobPhase) * 0.012 * clamp(horizSpeed / 3.45, 0, 1.4) + this.rodSide * 0.22,
    );

    // Reel crank + spool spin while reeling in.
    if (phase === "reeling" && view.holding) {
      this.reelHandle.rotation.x -= dt * 13;
      this.spool.rotation.y += dt * 9;
    }

    // --- Blank curve ---
    const p0 = new THREE.Vector3(-0.028, 0.07, -0.2);
    const tipRest = new THREE.Vector3(-0.3, 0.88, -2.12);
    const bend = this.rodBend;
    const tip = tipRest.clone().addScaledVector(this.bendDir, bend * 0.52);
    const control = p0.clone().lerp(tipRest, 0.52)
      .add(new THREE.Vector3(0, 0.1, 0))
      .addScaledVector(this.bendDir, bend * 0.15);
    const curve = new THREE.QuadraticBezierCurve3(p0, control, tip);
    const curvePts: THREE.Vector3[] = [];
    const segCount = this.rodSegments.length;
    for (let i = 0; i <= segCount; i++) curvePts.push(curve.getPoint(i / segCount));
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < segCount; i++) {
      const a = curvePts[i]!;
      const b = curvePts[i + 1]!;
      const seg = this.rodSegments[i]!;
      const dir = b.clone().sub(a);
      const len = dir.length();
      seg.position.copy(a);
      seg.quaternion.setFromUnitVectors(up, dir.normalize());
      const r = lerp(0.0138, 0.0036, i / (segCount - 1));
      seg.scale.set(r, len * 1.04, r);
    }
    // Guides along the blank, rings facing along the tangent.
    const guideTs = [0.07, 0.19, 0.33, 0.49, 0.65, 0.81, 0.965];
    const guideLocal: THREE.Vector3[] = [];
    guideTs.forEach((gt, i) => {
      const p = curve.getPoint(gt);
      const tangent = curve.getTangent(gt);
      const ringR = lerp(0.022, 0.0095, i / 6);
      const center = p.clone().add(new THREE.Vector3(0, -ringR * 1.02, 0));
      const guide = this.guides[i]! as unknown as THREE.Group;
      guide.position.copy(center);
      guide.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      guideLocal.push(center);
    });

    this.rodGroup.updateMatrixWorld(true);
    const tipWorld = this.rodGroup.localToWorld(tip.clone());
    const guideWorld = guideLocal.map((p) => this.rodGroup.localToWorld(p.clone()));
    const spoolWorld = this.rodGroup.localToWorld(new THREE.Vector3(0.005, -0.115, -0.26));

    // --- Bobber / bait / fish placement by phase ---
    const target = view.castTarget ?? new THREE.Vector3(this.pos.x, 0.03, this.pos.z - 8);
    let lineEnd = new THREE.Vector3();
    let sag = 0.1;
    let showBobber = true;
    let showBait = false;
    let showFish = false;

    if (phase === "idle" || phase === "charging") {
      // Line hangs from the tip with bobber + bait dangling in view.
      const swayX = Math.sin(t * 1.7) * 0.035 + sway.x * 1.7 + Math.sin(t * 13) * 0.05 * eventPulse;
      const swayZ = Math.cos(t * 1.3) * 0.03 + Math.cos(t * 11) * 0.04 * eventPulse;
      const hang = tipWorld.clone().add(new THREE.Vector3(0.045 + swayX, -0.68, 0.05 + swayZ));
      // Never let the hanging rig clip into the ground/water.
      const floorY = Math.max(terrainHeight(hang.x, hang.z), 0.02) + 0.32;
      if (hang.y < floorY) hang.y = floorY;
      this.bobber.position.copy(hang);
      this.bobber.rotation.set(Math.sin(t * 1.7) * 0.16, 0, Math.cos(t * 1.45) * 0.16);
      this.baitMesh.position.copy(hang).add(new THREE.Vector3(swayX * 0.6, -0.21, swayZ * 0.6));
      this.baitMesh.rotation.z = 0.7 + Math.sin(t * 2.1) * 0.3;
      lineEnd = hang.clone();
      sag = 0.045;
      showBait = true;
    } else if (phase === "casting") {
      const ct = clamp(view.castT, 0, 1);
      const from = this.castFrom.lengthSq() > 0 ? this.castFrom : tipWorld;
      const apex = from.clone().lerp(target, 0.45);
      apex.y = Math.max(from.y, target.y) + 2.6 + from.distanceTo(target) * 0.14;
      const pos = new THREE.QuadraticBezierCurve3(from, apex, target).getPoint(ct);
      this.bobber.position.copy(pos);
      this.bobber.rotation.x -= dt * 9;
      this.baitMesh.position.copy(pos).add(new THREE.Vector3(0, -0.14, 0));
      lineEnd = pos.clone();
      sag = 0.34 * (1 - ct) + 0.05;
      showBait = true;
    } else if (phase === "waiting" || phase === "bite") {
      const bob = Math.sin(t * 2.2) * 0.016 + Math.sin(t * 3.7) * 0.007;
      const dipY = view.bobberDip * 0.16;
      const pos = target.clone();
      // Waiting: gentle drift on the ripple. Nibble: a small downward
      // point. Bite: dragged sideways/down toward the fish and held under.
      pos.x += Math.sin(t * 0.7) * 0.045;
      pos.z += Math.cos(t * 0.55) * 0.04;
      if (phase === "bite") {
        const pullX = this.pos.x - target.x;
        const pullZ = this.pos.z - target.z;
        const pullLen = Math.max(0.001, Math.hypot(pullX, pullZ));
        pos.x += (pullX / pullLen) * 0.16 * view.biteStrength + Math.sin(t * 39) * 0.032 * view.biteStrength;
        pos.z += (pullZ / pullLen) * 0.16 * view.biteStrength + Math.cos(t * 34) * 0.032 * view.biteStrength;
      }
      pos.y = 0.035 + bob - dipY;
      this.bobber.position.copy(pos);
      this.bobber.rotation.set(
        Math.sin(t * 2.0) * 0.1 + view.bobberDip * 0.78, 0,
        Math.cos(t * 1.7) * 0.1 + view.biteStrength * 0.42,
      );
      lineEnd = pos.clone().add(new THREE.Vector3(0, 0.05, 0));
      // The core readable signal: slack catenary while waiting, partly
      // lifted by a nibble, pulled straight on a true bite.
      sag = phase === "bite"
        ? lerp(0.3, 0.016, view.biteStrength)
        : lerp(0.36, 0.15, view.nibbleStrength);
    } else if (phase === "reeling") {
      showBobber = false;
      showFish = true;
      const fp = view.fightPos ?? target;
      lineEnd = fp.clone().add(new THREE.Vector3(0, 0.1, 0));
      sag = 0.02 + Math.pow(1 - view.tension / 100, 1.45) * 0.3;
      this.placeFightFish(fp, t, dt);
    } else if (phase === "caught") {
      showBobber = false;
      showFish = true;
      const ct = clamp(view.catchT, 0, 1);
      const ease = 1 - Math.pow(1 - ct, 2.2);
      const from = view.fightPos ?? target;
      const front = this.camera.localToWorld(new THREE.Vector3(0.06, -0.1, -1.28));
      const apex = from.clone().lerp(front, 0.5);
      apex.y += 0.85 + this.fishAnim.leapHeight * 0.9;
      const pos = new THREE.QuadraticBezierCurve3(from, apex, front).getPoint(ease);
      this.fishModel.position.copy(pos);
      const wiggle = Math.sin(t * this.fishAnim.wiggleFreq)
        * this.fishAnim.wiggleAmp * (1 - ct * 0.45);
      this.fishModel.rotation.set(
        -0.5 + ct * 0.35 + Math.sin(t * this.fishAnim.wiggleFreq * 0.63) * 0.16,
        this.yaw + Math.PI + wiggle * 0.4, wiggle);
      if (this.fishParts.tail.parent) {
        this.fishParts.tail.rotation.y = Math.sin(t * this.fishAnim.tailFreq * 1.7) * 0.75;
      }
      lineEnd = pos.clone().add(new THREE.Vector3(0, 0.06, 0));
      sag = 0.06;
    }

    this.bobber.visible = showBobber;
    this.baitMesh.visible = showBait;
    this.fishModel.visible = showFish;
    if (showBobber) this.bobberWorld.copy(this.bobber.position);
    else this.bobberWorld.copy(lineEnd);

    // Fish appearance follows the hooked species: downloaded model with
    // a vertex-bend swim shader, tinted per species.
    if (view.catchSpecies) {
      const key = `${view.catchSpecies.id ?? view.catchSpecies.body}-${view.catchSpecies.lengthCm}`;
      if (key !== this.lastFishKey) {
        this.lastFishKey = key;
        this.setFishModel(view.catchSpecies);
      }
    }
    if (this.fishBendUniforms) {
      this.fishBendUniforms.uTime.value = t;
      const amp = this.fishAnim.bendAmp * (phase === "reeling"
        ? (view.surge ? 1.6 : 1)
        : phase === "caught" ? 1.3 : 0.5);
      this.fishBendUniforms.uAmp.value += (amp - this.fishBendUniforms.uAmp.value) * Math.min(1, dt * 6);
    }

    if (this.lineEventKind === "snap" && eventPulse > 0 && phase === "idle") {
      // Broken line recoils toward the tip.
      lineEnd = lineEnd.clone().lerp(tipWorld, eventPulse * 0.42);
      sag *= 1 - eventPulse * 0.5;
    }
    this.currentLineSag = sag;
    const taut = phase === "bite" ? view.biteStrength
      : phase === "reeling" ? view.tension / 100
      : phase === "waiting" ? view.nibbleStrength * 0.45
      : eventPulse * 0.5;
    this.lineMat.linewidth = 2.3 + clamp(taut, 0, 1) * 1.15;

    // --- Fishing line: spool -> guides -> tip -> sagging span to the rig ---
    const points: number[] = [];
    const push = (v: THREE.Vector3) => points.push(v.x, v.y, v.z);
    push(spoolWorld);
    for (const gw of guideWorld) push(gw);
    push(tipWorld);
    const spanSegs = 13;
    for (let i = 1; i <= spanSegs; i++) {
      const k = i / spanSegs;
      const p = tipWorld.clone().lerp(lineEnd, k);
      p.y -= Math.sin(k * Math.PI) * sag;
      const tremble = phase === "bite" ? 0.017 * view.biteStrength
        : phase === "waiting" ? 0.007 * view.nibbleStrength
        : phase === "reeling" ? (view.surge ? 0.014 : 0.005 + (view.tension / 100) * 0.006)
        : eventPulse * 0.01;
      if (tremble > 0.0005) {
        p.x += Math.sin(t * 44 + k * 9) * tremble * Math.sin(k * Math.PI);
        p.y += Math.cos(t * 51 + k * 7) * tremble * 0.75 * Math.sin(k * Math.PI);
      }
      push(p);
    }
    if (showBait && (phase === "idle" || phase === "charging")) {
      // Short drop from bobber to bait.
      const baitTop = this.baitMesh.position.clone().add(new THREE.Vector3(0, 0.05, 0));
      const mid = lineEnd.clone().lerp(baitTop, 0.5);
      mid.x += Math.sin(t * 1.9) * 0.012;
      push(mid);
      push(baitTop);
    }
    this.line.geometry.setPositions(points);
  }


  private setFishModel(species: { id?: string; body: string; fin: string; shape: string; lengthCm: number }) {
    this.fishAnim = (species.id ? FISH_ANIM[species.id] : undefined) ?? DEFAULT_FISH_ANIM;
    const mapping = species.id ? FISH_MODEL_MAP[species.id] : undefined;
    const model = mapping ? this.models?.get(mapping.model) : undefined;
    // Clear previous inner model / procedural parts.
    while (this.fishModel.children.length) {
      this.fishModel.remove(this.fishModel.children[0]!);
    }
    this.fishBendUniforms = null;
    const len = clamp(species.lengthCm / 100, 0.14, 0.95);
    if (model && mapping) {
      const bounds = modelBounds(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const inner = model.clone(true);
      const uniforms = {
        uTime: { value: 0 }, uAmp: { value: 0.08 },
        uFreq: { value: this.fishAnim.tailFreq },
      };
      inner.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
        mat.color.set(mapping.tint);
        if (mapping.emissive) {
          mat.emissive.set(mapping.emissive);
          mat.emissiveIntensity = mapping.emissiveIntensity ?? 0.4;
        }
        mat.roughness = 0.42;
        mat.metalness = 0.12;
        // V2.5.0: shared swim-bend + per-species body morph shader.
        applyFishShader(mat, mapping, uniforms, Math.max(0.1, size.z / 2));
        mesh.material = mat;
      });
      this.fishBendUniforms = uniforms;
      const scale = (len * mapping.lengthScale) / Math.max(0.001, size.z);
      // Independent thickness/depth shaping separates shared-model
      // species (deep carp vs slim grass carp, bulky mandarin vs
      // slim bass) at a glance.
      inner.scale.set(scale * mapping.girth, scale * mapping.height, scale);
      inner.position.set(
        -center.x * scale * mapping.girth,
        -center.y * scale * mapping.height,
        -center.z * scale,
      );
      this.renderedFishModel = mapping.model;
      this.renderedFishTint = mapping.tint;
      const wrapper = new THREE.Group();
      wrapper.add(inner);
      this.fishModel.add(wrapper);
      this.fishModel.scale.setScalar(1);
    } else {
      this.renderedFishModel = "procedural-fallback";
      this.renderedFishTint = species.body;
      // Procedural fallback fish.
      const fish = this.buildFishModel();
      this.fishParts = fish.parts;
      this.fishParts.bodyMat.color.set(species.body);
      this.fishParts.finMat.color.set(species.fin);
      this.fishModel.add(fish.group);
      const girth = species.shape === "flat" ? 1.22 : species.shape === "long" ? 0.78 : 1;
      this.fishModel.scale.set(len, len * girth, len);
    }
  }

  private placeFightFish(fp: THREE.Vector3, t: number, dt: number) {
    const view = this.view;
    const anim = this.fishAnim;
    const thrash = view.surge ? 1 : 0.55;
    const pos = fp.clone();
    // V2.3.0 move presentation on top of the species character:
    // dive/structure sink the fish deep (only a swirl shows), leap
    // throws it clear, roll spins it, burst/final porpoise hard.
    const move = view.fightMove;
    const leapBoost = move === "leap" ? 2.1 : move === "burst" || move === "final" ? 1.45 : 1;
    const sink = move === "dive" ? -0.34 : move === "structure" ? -0.22 : 0;
    pos.y = 0.02 + sink + Math.abs(Math.sin(t * anim.leapFreq * (view.surge ? 1.25 : 0.8)))
      * anim.leapHeight * (view.surge ? 1.15 : 0.7) * leapBoost;
    this.fishModel.position.copy(pos);
    const toPlayer = Math.atan2(this.pos.x - fp.x, this.pos.z - fp.z);
    this.fishModel.rotation.set(
      Math.sin(t * anim.leapFreq * 0.9) * 0.34 * thrash
        + Math.sin(t * anim.tailFreq * 0.8) * 0.12 * anim.headShake,
      toPlayer + Math.sin(t * (2.2 + anim.headShake * 2.4)) * 0.75 * thrash * (0.6 + anim.headShake * 0.5),
      Math.sin(t * anim.leapFreq * (move === "roll" ? 2.3 : 1.1))
        * anim.rollAmp * thrash * (move === "roll" ? 1.9 : 1),
    );
    if (this.fishParts.tail.parent) {
      this.fishParts.tail.rotation.y = Math.sin(t * anim.tailFreq * (view.surge ? 1.6 : 1.15)) * 0.85;
    }
    const splashMul = move === "leap" || move === "final" ? 1.9
      : move === "burst" ? 1.6 : move === "dive" ? 0.35 : 1;
    if (this.rnd() < dt * (view.surge ? 7 : 2.6)) {
      this.addRipple(fp, view.surge);
      this.burstSplash(fp, Math.round(anim.splash * (view.surge ? 1.2 : 0.55) * splashMul));
    }
  }
}

// Water-network habitat zones (V2.1.1).
//
// The lake is no longer one uniform bowl: weed beds of three densities,
// sunken logs, reef rock, gravel riffles, mud, sand, a drop-off ledge,
// lily stems, reed roots, dock piles and a fallen crown all exist as
// visible geometry (world3d.ts) AND as gameplay zones here. Casting to
// the edge of a structure is the sweet spot (fish hold there); casting
// into the middle of dense weed / logs / reef risks a snag, shown only
// through line tension and tremble — never text.

export type HabitatKind =
  | "open" | "weed_sparse" | "weed_medium" | "weed_dense"
  | "log" | "reef" | "gravel" | "mud" | "sand" | "ledge"
  | "lily" | "reed_root" | "dock_pile" | "fallen_crown"
  | "deep_pool" | "riffle";

export interface WaterStructure {
  id: string;
  kind: HabitatKind;
  name: string;
  x: number;
  z: number;
  radius: number;
  /** 0..1 vegetation / cover density (weed beds, reed roots, lily). */
  density: number;
  /** 0..1 snag risk at the centre of the structure. */
  snag: number;
  /** Bite-activity multiplier at the structure edge. */
  activity: number;
  bottom: "泥底" | "沙底" | "碎石" | "礁石" | "水草床" | "沉木" | "陡坎" | "荷塘" | "芦苇根" | "木桩" | "深潭" | "浅滩" | "开阔水";
}

export const WATER_STRUCTURES: WaterStructure[] = [
  // --- Main lake: weed beds of three densities ---
  { id: "weed-sparse-reed", kind: "weed_sparse", name: "稀疏水草", x: -4, z: -33, radius: 7, density: 0.32, snag: 0.03, activity: 1.22, bottom: "水草床" },
  { id: "weed-medium-reed", kind: "weed_medium", name: "中等水草床", x: 7, z: -41, radius: 8.5, density: 0.62, snag: 0.1, activity: 1.45, bottom: "水草床" },
  { id: "weed-dense-wetland", kind: "weed_dense", name: "茂密水草", x: -18, z: -32, radius: 9, density: 0.92, snag: 0.24, activity: 1.5, bottom: "水草床" },
  { id: "weed-dense-lotus", kind: "weed_dense", name: "荷塘密草", x: 13, z: -39, radius: 8, density: 0.84, snag: 0.2, activity: 1.48, bottom: "水草床" },
  { id: "weed-medium-west", kind: "weed_medium", name: "西岸水草", x: -30, z: -52, radius: 9, density: 0.58, snag: 0.09, activity: 1.36, bottom: "水草床" },
  { id: "weed-sparse-east", kind: "weed_sparse", name: "东岸稀草", x: 48, z: -58, radius: 8, density: 0.3, snag: 0.03, activity: 1.18, bottom: "水草床" },
  // --- Sunken logs / fallen crown ---
  { id: "log-bay", kind: "log", name: "沉木湾沉木", x: -31, z: -44, radius: 7.5, density: 0.55, snag: 0.27, activity: 1.62, bottom: "沉木" },
  { id: "fallen-crown", kind: "fallen_crown", name: "倒树树冠", x: -36, z: -49, radius: 6, density: 0.7, snag: 0.3, activity: 1.55, bottom: "沉木" },
  { id: "log-outflow-mouth", kind: "log", name: "出水口沉木", x: 47, z: -43, radius: 6, density: 0.5, snag: 0.22, activity: 1.5, bottom: "沉木" },
  { id: "log-pond", kind: "log", name: "池塘沉木", x: 71, z: -7, radius: 6, density: 0.52, snag: 0.23, activity: 1.52, bottom: "沉木" },
  { id: "log-stream-pool", kind: "log", name: "深潭沉木", x: -39, z: -12, radius: 4.5, density: 0.45, snag: 0.2, activity: 1.48, bottom: "沉木" },
  // --- Reef rock ---
  { id: "reef-south", kind: "reef", name: "礁石滩", x: 25, z: -35, radius: 7.5, density: 0.42, snag: 0.17, activity: 1.56, bottom: "礁石" },
  { id: "reef-stream-mouth", kind: "reef", name: "溪口礁石", x: -24, z: -39, radius: 6.5, density: 0.4, snag: 0.15, activity: 1.46, bottom: "礁石" },
  { id: "reef-pond", kind: "reef", name: "池塘礁石", x: 81, z: 2, radius: 5.5, density: 0.38, snag: 0.14, activity: 1.42, bottom: "礁石" },
  { id: "reef-north", kind: "reef", name: "北岸礁石", x: -6, z: -88, radius: 9, density: 0.36, snag: 0.13, activity: 1.38, bottom: "礁石" },
  // --- Gravel / sand / mud bottoms ---
  { id: "gravel-stream-mid", kind: "gravel", name: "溪流碎石滩", x: -50, z: 3, radius: 5, density: 0.18, snag: 0.02, activity: 1.3, bottom: "碎石" },
  { id: "gravel-outflow", kind: "gravel", name: "出水口碎石", x: 61, z: -30, radius: 5, density: 0.16, snag: 0.02, activity: 1.28, bottom: "碎石" },
  { id: "gravel-pond-inlet", kind: "gravel", name: "池塘入水碎石", x: 68, z: -13, radius: 5, density: 0.15, snag: 0.02, activity: 1.24, bottom: "碎石" },
  { id: "sand-south", kind: "sand", name: "南岸沙底", x: 17, z: -31, radius: 6.5, density: 0.1, snag: 0.01, activity: 1.14, bottom: "沙底" },
  { id: "sand-pond", kind: "sand", name: "池塘沙滩", x: 65, z: -9, radius: 5.5, density: 0.08, snag: 0.01, activity: 1.12, bottom: "沙底" },
  { id: "mud-basin", kind: "mud", name: "湖心泥底", x: 8, z: -64, radius: 17, density: 0.22, snag: 0.04, activity: 1.2, bottom: "泥底" },
  { id: "mud-pond", kind: "mud", name: "池塘泥底", x: 77, z: -1, radius: 7, density: 0.3, snag: 0.05, activity: 1.26, bottom: "泥底" },
  { id: "mud-wetland", kind: "mud", name: "湿地泥滩", x: -13, z: -27, radius: 6, density: 0.45, snag: 0.08, activity: 1.3, bottom: "泥底" },
  // --- Drop-off ledge / deep pools / riffles ---
  { id: "ledge-dock", kind: "ledge", name: "栈道陡坎", x: 33, z: -49, radius: 9, density: 0.2, snag: 0.06, activity: 1.5, bottom: "陡坎" },
  { id: "ledge-east", kind: "ledge", name: "东岸陡坎", x: 45, z: -56, radius: 8, density: 0.18, snag: 0.05, activity: 1.42, bottom: "陡坎" },
  { id: "pool-plunge", kind: "deep_pool", name: "瀑布下深潭", x: -40, z: -10, radius: 5.5, density: 0.3, snag: 0.08, activity: 1.58, bottom: "深潭" },
  { id: "pool-stream-mouth", kind: "deep_pool", name: "溪口深潭", x: -25, z: -29, radius: 6, density: 0.34, snag: 0.07, activity: 1.52, bottom: "深潭" },
  { id: "pool-outflow", kind: "deep_pool", name: "出水口深潭", x: 55, z: -36, radius: 5, density: 0.28, snag: 0.06, activity: 1.44, bottom: "深潭" },
  { id: "riffle-stream", kind: "riffle", name: "溪流浅滩", x: -54, z: 9, radius: 5.5, density: 0.12, snag: 0.01, activity: 1.34, bottom: "浅滩" },
  { id: "riffle-outflow", kind: "riffle", name: "小河浅滩", x: 66, z: -24, radius: 5, density: 0.1, snag: 0.01, activity: 1.26, bottom: "浅滩" },
  // --- Lily / reed roots / dock piles ---
  { id: "lily-lotus", kind: "lily", name: "荷塘荷叶茎", x: 9, z: -43, radius: 10, density: 0.72, snag: 0.13, activity: 1.46, bottom: "荷塘" },
  { id: "lily-west", kind: "lily", name: "西湾荷叶", x: -27, z: -48, radius: 7, density: 0.55, snag: 0.1, activity: 1.34, bottom: "荷塘" },
  { id: "lily-pond", kind: "lily", name: "池塘荷叶", x: 70, z: 4, radius: 6, density: 0.6, snag: 0.11, activity: 1.38, bottom: "荷塘" },
  { id: "reed-root-reed", kind: "reed_root", name: "芦苇根丛", x: 1, z: -29, radius: 7, density: 0.78, snag: 0.16, activity: 1.44, bottom: "芦苇根" },
  { id: "reed-root-wetland", kind: "reed_root", name: "湿地芦苇根", x: -21, z: -27, radius: 8, density: 0.88, snag: 0.2, activity: 1.48, bottom: "芦苇根" },
  { id: "reed-root-pond", kind: "reed_root", name: "池塘芦苇根", x: 64, z: 3, radius: 5.5, density: 0.7, snag: 0.14, activity: 1.36, bottom: "芦苇根" },
  { id: "dock-piles", kind: "dock_pile", name: "栈道木桩", x: 38, z: -39, radius: 5.5, density: 0.4, snag: 0.12, activity: 1.48, bottom: "木桩" },
];

export interface HabitatInfo {
  /** Strongest structure at the point, or null for open water. */
  primary: WaterStructure | null;
  /** All structures whose radius covers the point, strongest first. */
  structures: WaterStructure[];
  kinds: HabitatKind[];
  /** 0..1 cover density at the point. */
  weedDensity: number;
  /** 0..1 snag probability for this exact landing point. */
  snagRisk: number;
  /** Bite-activity multiplier (>= 1 near structure edges). */
  activity: number;
  bottom: WaterStructure["bottom"];
  label: string;
}

/**
 * Habitat at a cast landing point. Activity peaks at the structure edge
 * (where fish hold and ambush); snag risk peaks in the centre. Open
 * water is neutral (activity 1, no snag).
 */
export function habitatAt(x: number, z: number): HabitatInfo {
  const hits: { s: WaterStructure; d: number; strength: number }[] = [];
  for (const s of WATER_STRUCTURES) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d > s.radius * 1.35) continue;
    const strength = Math.max(0, 1 - d / (s.radius * 1.35));
    hits.push({ s, d, strength });
  }
  hits.sort((a, b) => b.strength * b.s.activity - a.strength * a.s.activity);
  if (!hits.length) {
    return {
      primary: null, structures: [], kinds: ["open"], weedDensity: 0,
      snagRisk: 0, activity: 1, bottom: "开阔水", label: "开阔水",
    };
  }
  let activity = 1;
  let snagRisk = 0;
  let weedDensity = 0;
  for (const { s, d } of hits) {
    const edge = Math.exp(-Math.pow(d / s.radius - 0.92, 2) / 0.16); // peak at edge
    const centre = Math.max(0, 1 - d / s.radius);
    activity = Math.max(activity, 1 + (s.activity - 1) * Math.max(edge, centre * 0.55));
    snagRisk = Math.max(snagRisk, s.snag * Math.pow(centre, 1.35));
    if (s.kind.startsWith("weed") || s.kind === "reed_root" || s.kind === "lily") {
      weedDensity = Math.max(weedDensity, s.density * Math.max(centre, edge * 0.6));
    }
  }
  const primary = hits[0]!.s;
  const kinds = [...new Set(hits.map((h) => h.s.kind))];
  return {
    primary,
    structures: hits.map((h) => h.s),
    kinds,
    weedDensity: Math.min(1, weedDensity),
    snagRisk: Math.min(0.42, snagRisk),
    activity: Math.min(1.85, activity),
    bottom: primary.bottom,
    label: primary.name,
  };
}

/** Fish-school anchor points: schools hold at structures, not mid-lake. */
export const FISH_SCHOOL_HOMES: { x: number; z: number; structureId: string }[] = [
  { x: 5, z: -39, structureId: "weed-medium-reed" },
  { x: -30, z: -44, structureId: "log-bay" },
  { x: 25, z: -36, structureId: "reef-south" },
  { x: 10, z: -44, structureId: "lily-lotus" },
  { x: 34, z: -50, structureId: "ledge-dock" },
  { x: -18, z: -33, structureId: "weed-dense-wetland" },
  { x: 74, z: -3, structureId: "mud-pond" },
  { x: -40, z: -11, structureId: "pool-plunge" },
];

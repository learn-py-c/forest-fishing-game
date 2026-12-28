// Downloaded CC0 model library, bundled with the artifact (no hotlinks).
//
// Sources (all CC0 1.0, verified on the model pages at download time):
// - Quaternius "Stylized Nature MegaKit" via Poly Pizza bundle
//   https://poly.pizza/bundle/Stylized-Nature-MegaKit-T34GZFA0fm
//   (trees, pines, twisted/dead trees, bushes, fern, plants, flowers,
//   mushrooms, rocks, grass) — https://quaternius.com
// - Mint CC0 GLB library https://mint.gg/free-3d-models
//   (realistic fish and forest animals, embedded PBR textures;
//   V2.1.0 added Barn Owl https://mint.gg/free-3d-models/barn-owl,
//   Red Fox https://mint.gg/free-3d-models/red-fox and
//   Painted Turtle https://mint.gg/free-3d-models/painted-turtle)
// Models were optimized offline before bundling: fish/animals simplified
// from ~19.5k to ~5.5-6k triangles (meshoptimizer), textures downsampled
// (base color <=512px, other maps <=192px), vertex compaction.
// V2.2.0 hero trees (near-path / lakeshore landmarks, instanced):
// - Mint Pine Tree https://mint.gg/free-3d-models/pine-tree (CC0 1.0,
//   19,446 tris -> 7,948, diffuse 1024px, ORM/normal 512px)
// - Mint Oak Tree https://mint.gg/free-3d-models/oak-tree (CC0 1.0,
//   18,644 tris -> 6,204, diffuse 1024px, ORM/normal 512px)
// V2.2.0 fish/animal close-ups: all 21 Mint models re-downloaded from
// https://mint.gg/free-3d-models/download/<slug>.glb (CC0 1.0) and
// re-simplified (fish ~6.5k tris, animals ~7.2k) keeping diffuse at
// 1024px and ORM/normal at 512px (previously diffuse <=512px);
// orientation/bounds verified identical to the previous bundle.
// V2.2.0 ground PBR detail: ambientCG Grass004
// https://ambientcg.com/view?id=Grass004 (CC0 1.0, 1K JPG colour +
// NormalGL, downsampled to 512px, colour blended toward luminance so
// terrain vertex colours keep driving grass/dirt/sand/mud hues).

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import tree1Url from "../assets/models/tree1.glb";
import tree2Url from "../assets/models/tree2.glb";
import tree3Url from "../assets/models/tree3.glb";
import tree4Url from "../assets/models/tree4.glb";
import pine1Url from "../assets/models/pine1.glb";
import pine2Url from "../assets/models/pine2.glb";
import pine3Url from "../assets/models/pine3.glb";
import twisted1Url from "../assets/models/twisted1.glb";
import dead1Url from "../assets/models/dead1.glb";
import bushUrl from "../assets/models/bush.glb";
import bushFlowersUrl from "../assets/models/bushflowers.glb";
import fernUrl from "../assets/models/fern.glb";
import mushroomUrl from "../assets/models/mushroom.glb";
import rock1Url from "../assets/models/rock1.glb";
import rock2Url from "../assets/models/rock2.glb";
import rock3Url from "../assets/models/rock3.glb";
import plantUrl from "../assets/models/plant.glb";
import flowerGroupUrl from "../assets/models/flowergroup.glb";
// V2.2.1: the blocky Quaternius grass tuft is no longer loaded; near
// grass is real blade geometry + blade alpha cards (world3d.ts).
import fishCarpUrl from "../assets/models/fish-common-carp.glb";
import fishBassUrl from "../assets/models/fish-largemouth-bass.glb";
import fishKoiUrl from "../assets/models/fish-koi-fish.glb";
import fishCatfishUrl from "../assets/models/fish-channel-catfish.glb";
import fishTroutUrl from "../assets/models/fish-rainbow-trout.glb";
import fishPikeUrl from "../assets/models/fish-northern-pike.glb";
import fishGoldfishUrl from "../assets/models/fish-goldfish.glb";
import fishDiscusUrl from "../assets/models/fish-discus-fish.glb";
import fishSardineUrl from "../assets/models/fish-sardine-fish.glb";
import animalDeerUrl from "../assets/models/animal-deer.glb";
import animalRabbitUrl from "../assets/models/animal-cottontail-rabbit.glb";
import animalSquirrelUrl from "../assets/models/animal-red-squirrel.glb";
import animalFrogUrl from "../assets/models/animal-frog.glb";
import animalBeeUrl from "../assets/models/animal-honey-bee.glb";
import animalDuckUrl from "../assets/models/animal-mallard-duck.glb";
import animalRobinUrl from "../assets/models/animal-robin.glb";
import animalButterflyUrl from "../assets/models/animal-monarch-butterfly.glb";
import animalHeronUrl from "../assets/models/animal-grey-heron.glb";
import animalBarnOwlUrl from "../assets/models/animal-barn-owl.glb";
import animalRedFoxUrl from "../assets/models/animal-red-fox.glb";
import animalPaintedTurtleUrl from "../assets/models/animal-painted-turtle.glb";
import heroPineUrl from "../assets/models/hero-pine.glb";
import heroOakUrl from "../assets/models/hero-oak.glb";
import animalCatUrl from "../assets/models/animal-cat.glb";
// V2.5.0: 12 more Mint CC0 fish models so all 21 species render a
// UNIQUE downloaded model (no shared body plan + tint any more):
// red-snapper, atlantic-herring, giant-grouper, mahi-mahi-fish,
// common-sturgeon, great-barracuda, guppy-fish, neon-tetra-fish,
// oarfish, stonefish, atlantic-cod, european-eel (folded pose
// straightened offline). Each simplified ~19k -> 6.5k tris,
// diffuse 1024px, normal/ORM 512px, CC0 1.0 verified per model page
// https://mint.gg/free-3d-models/<slug> on 2026-12-27.
import fishSnapperUrl from "../assets/models/fish-red-snapper.glb";
import fishHerringUrl from "../assets/models/fish-atlantic-herring.glb";
import fishGrouperUrl from "../assets/models/fish-giant-grouper.glb";
import fishMahiUrl from "../assets/models/fish-mahi-mahi-fish.glb";
import fishSturgeonUrl from "../assets/models/fish-common-sturgeon.glb";
import fishBarracudaUrl from "../assets/models/fish-great-barracuda.glb";
import fishGuppyUrl from "../assets/models/fish-guppy-fish.glb";
import fishNeonTetraUrl from "../assets/models/fish-neon-tetra-fish.glb";
import fishOarfishUrl from "../assets/models/fish-oarfish.glb";
import fishStonefishUrl from "../assets/models/fish-stonefish.glb";
import fishCodUrl from "../assets/models/fish-atlantic-cod.glb";
import fishEelUrl from "../assets/models/fish-european-eel.glb";

export const MODEL_URLS: Record<string, string> = {
  tree1: tree1Url, tree2: tree2Url, tree3: tree3Url, tree4: tree4Url,
  pine1: pine1Url, pine2: pine2Url, pine3: pine3Url,
  twisted1: twisted1Url, dead1: dead1Url,
  bush: bushUrl, bushflowers: bushFlowersUrl, fern: fernUrl,
  mushroom: mushroomUrl, rock1: rock1Url, rock2: rock2Url, rock3: rock3Url,
  plant: plantUrl, flowergroup: flowerGroupUrl,
  "fish-common-carp": fishCarpUrl,
  "fish-largemouth-bass": fishBassUrl,
  "fish-koi-fish": fishKoiUrl,
  "fish-channel-catfish": fishCatfishUrl,
  "fish-rainbow-trout": fishTroutUrl,
  "fish-northern-pike": fishPikeUrl,
  "fish-goldfish": fishGoldfishUrl,
  "fish-discus-fish": fishDiscusUrl,
  "fish-sardine-fish": fishSardineUrl,
  "animal-deer": animalDeerUrl,
  "animal-cottontail-rabbit": animalRabbitUrl,
  "animal-red-squirrel": animalSquirrelUrl,
  "animal-frog": animalFrogUrl,
  "animal-honey-bee": animalBeeUrl,
  "animal-mallard-duck": animalDuckUrl,
  "animal-robin": animalRobinUrl,
  "animal-monarch-butterfly": animalButterflyUrl,
  "animal-grey-heron": animalHeronUrl,
  "animal-barn-owl": animalBarnOwlUrl,
  "animal-red-fox": animalRedFoxUrl,
  "animal-painted-turtle": animalPaintedTurtleUrl,
  "hero-pine": heroPineUrl,
  "hero-oak": heroOakUrl,
  "animal-cat": animalCatUrl,
  "fish-red-snapper": fishSnapperUrl,
  "fish-atlantic-herring": fishHerringUrl,
  "fish-giant-grouper": fishGrouperUrl,
  "fish-mahi-mahi-fish": fishMahiUrl,
  "fish-common-sturgeon": fishSturgeonUrl,
  "fish-great-barracuda": fishBarracudaUrl,
  "fish-guppy-fish": fishGuppyUrl,
  "fish-neon-tetra-fish": fishNeonTetraUrl,
  "fish-oarfish": fishOarfishUrl,
  "fish-stonefish": fishStonefishUrl,
  "fish-atlantic-cod": fishCodUrl,
  "fish-european-eel": fishEelUrl,
};

/**
 * Game fish species -> downloaded model + tint/scale shaping.
 * 9 downloaded models cover 12 species; the 3 shared pairs are
 * pushed apart hard in body proportions and colour so they never
 * read as the same fish (V2.4.0, player feedback):
 * - 鲤鱼 deep-bodied golden carp vs 草鱼 long slim green cylinder
 * - 鲈鱼 slim green bass vs 鳜鱼 deep bulky mottled-brown
 * - 锦鲤 white/red koi vs 金色传说鱼 saturated gold + emissive glow
 * height scales body depth independently of girth (thickness).
 */
export interface FishModelMapping {
  model: string; tint: string; girth: number; height: number;
  lengthScale: number; emissive?: string; emissiveIntensity?: number;
  /**
   * Procedural body morph (V2.5.0) applied in the vertex shader on
   * top of the downloaded model, so near-lookalike body plans still
   * read as different species at catch distance:
   * belly = lower-body depth gain, head = head bulk gain,
   * tail = tail taper (negative = fuller tail fin area).
   */
  morph: { belly: number; head: number; tail: number };
  /** Human-readable model provenance for the dex/report. */
  source: string;
}
export const FISH_MODEL_MAP: Record<string, FishModelMapping> = {
  baitiao: { model: "fish-sardine-fish", tint: "#eef4f2", girth: 0.78, height: 0.82, lengthScale: 1.05, morph: { belly: -0.08, head: -0.12, tail: 0.18 }, source: "Mint 沙丁鱼模型，银白细长" },
  jiyu: { model: "fish-red-snapper", tint: "#b9c0a4", girth: 0.72, height: 0.98, lengthScale: 0.94, morph: { belly: 0.22, head: -0.05, tail: 0.05 }, source: "Mint 红鲷模型深身压扁、橄榄银灰，鲫鱼高背圆腹" },
  liyu: { model: "fish-common-carp", tint: "#f2d492", girth: 1.08, height: 1.18, lengthScale: 0.98, morph: { belly: 0.18, head: 0.06, tail: -0.04 }, source: "Mint 鲤鱼模型，金黄深身厚体" },
  caoyu: { model: "fish-atlantic-herring", tint: "#a9bf92", girth: 0.95, height: 0.92, lengthScale: 1.12, morph: { belly: 0.04, head: -0.08, tail: 0.1 }, source: "Mint 大西洋鲱模型，青绿圆筒长身" },
  bianyu: { model: "fish-discus-fish", tint: "#c8d4c2", girth: 0.5, height: 1.12, lengthScale: 0.9, morph: { belly: 0.1, head: -0.18, tail: -0.1 }, source: "Mint 七彩神仙模型，极扁银叶体" },
  luyu: { model: "fish-largemouth-bass", tint: "#d7e6c8", girth: 0.92, height: 0.94, lengthScale: 1.04, morph: { belly: 0.02, head: 0.14, tail: 0.06 }, source: "Mint 大口鲈模型，大嘴掠食体" },
  guiyu: { model: "fish-giant-grouper", tint: "#c2a15e", girth: 1.05, height: 1.02, lengthScale: 0.98, morph: { belly: 0.14, head: 0.2, tail: -0.06 }, source: "Mint 巨型石斑模型，棕黄斑驳大头宽嘴" },
  heiyu: { model: "fish-northern-pike", tint: "#5f7263", girth: 1.45, height: 1.3, lengthScale: 1.02, morph: { belly: 0.06, head: 0.1, tail: 0.02 }, source: "Mint 狗鱼模型加粗，暗绿长身霸主" },
  nianyu: { model: "fish-channel-catfish", tint: "#b9b4a6", girth: 1.12, height: 0.88, lengthScale: 1.08, morph: { belly: 0.16, head: 0.22, tail: 0.16 }, source: "Mint 斑点叉尾鮰模型，长须扁头" },
  hongzun: { model: "fish-rainbow-trout", tint: "#ffffff", girth: 1, height: 1, lengthScale: 1, morph: { belly: 0, head: -0.04, tail: 0.04 }, source: "Mint 虹鳟模型原色，彩虹侧带" },
  jinyu: { model: "fish-koi-fish", tint: "#ffffff", girth: 0.88, height: 0.96, lengthScale: 1, morph: { belly: 0.08, head: 0, tail: -0.16 }, source: "Mint 锦鲤模型原色，红白锦缎" },
  jinse: {
    model: "fish-mahi-mahi-fish", tint: "#ffcf4d", girth: 0.62, height: 0.78,
    lengthScale: 1.05, emissive: "#8a5a00", emissiveIntensity: 0.5,
    morph: { belly: 0.12, head: 0.24, tail: 0.2 },
    source: "Mint 鲯鳅（鬼头刀）模型，钝额高背染金发光，传说鱼独有轮廓",
  },
  qingyu: { model: "fish-common-sturgeon", tint: "#7d8b7a", girth: 1.05, height: 1.05, lengthScale: 1.08, morph: { belly: 0.1, head: 0.12, tail: 0.08 }, source: "Mint 鲟鱼模型，青黑骨板长吻须，底层大物" },
  qiaozui: { model: "fish-great-barracuda", tint: "#e8ece2", girth: 0.85, height: 0.9, lengthScale: 1.05, morph: { belly: -0.1, head: 0.08, tail: 0.14 }, source: "Mint 大梭鱼模型，银白长身下颌上翘" },
  makou: { model: "fish-guppy-fish", tint: "#f2c184", girth: 0.9, height: 0.95, lengthScale: 0.92, morph: { belly: 0.06, head: -0.1, tail: -0.3 }, source: "Mint 孔雀鱼模型，橙红大尾小彩鱼" },
  xige: { model: "fish-neon-tetra-fish", tint: "#cfe4d8", girth: 0.82, height: 0.92, lengthScale: 0.95, morph: { belly: 0.04, head: -0.12, tail: -0.08 }, source: "Mint 霓虹灯鱼模型，蓝红侧带红鳍边" },
  niqiu: { model: "fish-oarfish", tint: "#a08b5e", girth: 0.72, height: 0.58, lengthScale: 0.9, morph: { belly: -0.14, head: -0.16, tail: 0.3 }, source: "Mint 皇带鱼模型压扁染泥褐，细长滑溜小体" },
  huangsang: { model: "fish-stonefish", tint: "#e0bd62", girth: 0.52, height: 0.55, lengthScale: 0.92, morph: { belly: 0.18, head: 0.26, tail: 0.1 }, source: "Mint 石鱼模型缩小染黄，背鳍棘刺大头" },
  lingyu: { model: "fish-atlantic-cod", tint: "#c9d2ba", girth: 0.88, height: 0.94, lengthScale: 1, morph: { belly: 0.1, head: -0.02, tail: 0.06 }, source: "Mint 大西洋鳕模型，灰绿三背鳍下颌须" },
  manyu: { model: "fish-european-eel", tint: "#9a8a6e", girth: 1.05, height: 1.05, lengthScale: 1, morph: { belly: -0.05, head: -0.06, tail: 0.22 }, source: "Mint 欧洲鳗模型（折叠姿态已程序化拉直），蛇形长身" },
  jiaoyu: { model: "animal-painted-turtle", tint: "#8a9a6a", girth: 1.35, height: 0.6, lengthScale: 0.85, morph: { belly: 0, head: 0, tail: 0 }, source: "Mint 锦龟模型压扁放大，老甲鱼" },
};

/**
 * Shared vertex-shader injection for the hooked/catch fish: tail
 * bend swim + per-species body morph. Used by world3d (in-world
 * fight/catch) and App FishPreview (catch modal) so both render
 * the exact same shaped fish.
 */
export function applyFishShader(
  mat: THREE.MeshStandardMaterial,
  mapping: FishModelMapping,
  uniforms: {
    uTime: { value: number }; uAmp: { value: number }; uFreq: { value: number };
  },
  halfLen: number,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uAmp = uniforms.uAmp;
    shader.uniforms.uFreq = uniforms.uFreq;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
uniform float uTime; uniform float uAmp; uniform float uFreq;
const float FISH_HALF_LEN = ${halfLen.toFixed(3)};
const vec3 FISH_MORPH = vec3(${mapping.morph.belly.toFixed(3)}, ${mapping.morph.head.toFixed(3)}, ${mapping.morph.tail.toFixed(3)});`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          float zn = clamp(position.z / FISH_HALF_LEN, -1.0, 1.0);
          float bellyFac = sin(clamp(zn * 0.5 + 0.5, 0.0, 1.0) * 3.14159);
          if (transformed.y < 0.0) transformed.y *= 1.0 + FISH_MORPH.x * bellyFac;
          float headFac = smoothstep(0.25, 0.95, zn);
          transformed.x *= 1.0 + FISH_MORPH.y * headFac;
          transformed.y *= 1.0 + FISH_MORPH.y * 0.7 * headFac;
          float tailFac2 = smoothstep(-0.25, -0.95, zn);
          transformed.x *= 1.0 - FISH_MORPH.z * tailFac2;
          transformed.y *= 1.0 - FISH_MORPH.z * 0.8 * tailFac2;
          float tailFac = smoothstep(0.55, -0.95, zn);
          transformed.x += sin(uTime * uFreq - zn * 2.6) * uAmp * tailFac;
          transformed.y += sin(uTime * uFreq - zn * 2.6 + 1.2) * uAmp * 0.22 * tailFac;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `fish-${mapping.model}-${mapping.morph.belly}-${mapping.morph.head}-${mapping.morph.tail}`;
}

/**
 * Per-species fight/catch animation character (V2.2.4 supplement:
 * every hooked fish used to thrash identically). tailFreq drives
 * the vertex-bend swim shader; leap/roll/headShake shape the
 * surface fight; wiggle shapes the lift-to-camera catch moment.
 */
export interface FishAnimProfile {
  tailFreq: number;
  bendAmp: number;
  leapHeight: number;
  leapFreq: number;
  rollAmp: number;
  headShake: number;
  splash: number;
  wiggleFreq: number;
  wiggleAmp: number;
}

export const FISH_ANIM: Record<string, FishAnimProfile> = {
  // 白条: tiny, frantic, skitters on the surface.
  baitiao: { tailFreq: 19, bendAmp: 0.07, leapHeight: 0.2, leapFreq: 11, rollAmp: 0.9, headShake: 0.5, splash: 6, wiggleFreq: 23, wiggleAmp: 0.4 },
  // 鲫鱼: quick darts, modest hops.
  jiyu: { tailFreq: 13.5, bendAmp: 0.1, leapHeight: 0.11, leapFreq: 7.5, rollAmp: 0.55, headShake: 0.45, splash: 9, wiggleFreq: 17, wiggleAmp: 0.5 },
  // 鲤鱼: slow powerful surges, big splashes.
  liyu: { tailFreq: 9.5, bendAmp: 0.16, leapHeight: 0.3, leapFreq: 5.2, rollAmp: 0.8, headShake: 0.6, splash: 24, wiggleFreq: 12, wiggleAmp: 0.65 },
  // 草鱼: long-body sway, gentle rolls.
  caoyu: { tailFreq: 8.5, bendAmp: 0.14, leapHeight: 0.17, leapFreq: 4.6, rollAmp: 0.45, headShake: 0.35, splash: 18, wiggleFreq: 10.5, wiggleAmp: 0.5 },
  // 鳊鱼: flat body flutters and planes sideways.
  bianyu: { tailFreq: 12, bendAmp: 0.09, leapHeight: 0.14, leapFreq: 8, rollAmp: 1.15, headShake: 0.4, splash: 10, wiggleFreq: 16, wiggleAmp: 0.7 },
  // 鲈鱼: head-shaking jumps.
  luyu: { tailFreq: 12.5, bendAmp: 0.15, leapHeight: 0.42, leapFreq: 7, rollAmp: 0.7, headShake: 1.1, splash: 20, wiggleFreq: 15, wiggleAmp: 0.6 },
  // 鳜鱼: hugs the bottom, barely breaks surface.
  guiyu: { tailFreq: 10, bendAmp: 0.13, leapHeight: 0.05, leapFreq: 4, rollAmp: 0.35, headShake: 0.8, splash: 8, wiggleFreq: 12.5, wiggleAmp: 0.45 },
  // 黑鱼: violent rolls and lunges.
  heiyu: { tailFreq: 10.5, bendAmp: 0.17, leapHeight: 0.34, leapFreq: 6.4, rollAmp: 1.05, headShake: 0.9, splash: 26, wiggleFreq: 13.5, wiggleAmp: 0.75 },
  // 鲶鱼: slow barrel rolls, no jumping.
  nianyu: { tailFreq: 7.5, bendAmp: 0.18, leapHeight: 0.04, leapFreq: 3.4, rollAmp: 0.95, headShake: 0.3, splash: 14, wiggleFreq: 9, wiggleAmp: 0.55 },
  // 虹鳟: acrobatic leaps.
  hongzun: { tailFreq: 15, bendAmp: 0.12, leapHeight: 0.52, leapFreq: 8.6, rollAmp: 0.65, headShake: 0.7, splash: 16, wiggleFreq: 18, wiggleAmp: 0.6 },
  // 锦鲤: graceful, unhurried.
  jinyu: { tailFreq: 9, bendAmp: 0.11, leapHeight: 0.16, leapFreq: 5, rollAmp: 0.6, headShake: 0.35, splash: 12, wiggleFreq: 11, wiggleAmp: 0.5 },
  // 金色传说鱼: regal leaps with a roll.
  jinse: { tailFreq: 10.5, bendAmp: 0.14, leapHeight: 0.38, leapFreq: 6, rollAmp: 0.85, headShake: 0.55, splash: 22, wiggleFreq: 12, wiggleAmp: 0.6 },
  qingyu: { tailFreq: 8, bendAmp: 0.17, leapHeight: 0.22, leapFreq: 4.2, rollAmp: 0.7, headShake: 0.5, splash: 30, wiggleFreq: 10, wiggleAmp: 0.6 },
  qiaozui: { tailFreq: 16, bendAmp: 0.12, leapHeight: 0.48, leapFreq: 9, rollAmp: 0.8, headShake: 0.9, splash: 16, wiggleFreq: 19, wiggleAmp: 0.65 },
  makou: { tailFreq: 20, bendAmp: 0.08, leapHeight: 0.24, leapFreq: 12, rollAmp: 0.9, headShake: 0.6, splash: 7, wiggleFreq: 24, wiggleAmp: 0.45 },
  xige: { tailFreq: 18, bendAmp: 0.08, leapHeight: 0.2, leapFreq: 11, rollAmp: 0.8, headShake: 0.55, splash: 7, wiggleFreq: 22, wiggleAmp: 0.45 },
  niqiu: { tailFreq: 14, bendAmp: 0.2, leapHeight: 0.03, leapFreq: 5, rollAmp: 1.4, headShake: 0.4, splash: 5, wiggleFreq: 20, wiggleAmp: 0.8 },
  huangsang: { tailFreq: 11, bendAmp: 0.14, leapHeight: 0.08, leapFreq: 5.5, rollAmp: 1.0, headShake: 0.6, splash: 10, wiggleFreq: 14, wiggleAmp: 0.55 },
  lingyu: { tailFreq: 12, bendAmp: 0.11, leapHeight: 0.16, leapFreq: 6.5, rollAmp: 0.6, headShake: 0.7, splash: 11, wiggleFreq: 15, wiggleAmp: 0.5 },
  manyu: { tailFreq: 9, bendAmp: 0.26, leapHeight: 0.05, leapFreq: 4, rollAmp: 1.6, headShake: 0.3, splash: 12, wiggleFreq: 11, wiggleAmp: 0.9 },
  jiaoyu: { tailFreq: 3, bendAmp: 0.02, leapHeight: 0.01, leapFreq: 2, rollAmp: 0.25, headShake: 0.8, splash: 14, wiggleFreq: 6, wiggleAmp: 0.3 },
};

export const DEFAULT_FISH_ANIM: FishAnimProfile = {
  tailFreq: 11, bendAmp: 0.1, leapHeight: 0.14, leapFreq: 6,
  rollAmp: 0.6, headShake: 0.5, splash: 12, wiggleFreq: 15, wiggleAmp: 0.55,
};

export interface ModelCredits {
  name: string;
  source: string;
  url: string;
  license: string;
  usedFor: string;
}

export const MODEL_CREDITS: ModelCredits[] = [
  {
    name: "Stylized Nature MegaKit（树木/松柏/灌木/蕨类/花丛/蘑菇/岩石）",
    source: "Quaternius（经 Poly Pizza 下载）",
    url: "https://poly.pizza/bundle/Stylized-Nature-MegaKit-T34GZFA0fm",
    license: "CC0 1.0",
    usedFor: "成片森林与植被；岩石模型复用为水下礁石/陡坎，枯树模型复用为倒树树冠入水（实例化渲染）",
  },
  {
    name: "写实鱼类模型（21 种鱼各一个独立模型：鲤鱼/鲈鱼/锦鲤/鲶鱼/虹鳟/狗鱼/七彩神仙/沙丁鱼/红鲷/鲱鱼/石斑/鲯鳅/鲟鱼/梭鱼/孔雀鱼/霓虹灯鱼/皇带鱼/石鱼/鳕鱼/欧洲鳗，甲鱼用锦龟）",
    source: "Mint CC0 模型库",
    url: "https://mint.gg/free-3d-fish-models",
    license: "CC0 1.0",
    usedFor: "21 种鱼的溜鱼与钓获 3D 展示（V2.5.0 起每种鱼独立下载模型 + 体型/体色/顶点形态变形区分，摆尾动画按鱼种）",
  },
  {
    name: "森林动物模型（鹿/兔/松鼠/蛙/蜜蜂/野鸭/知更鸟/帝王蝶/苍鹭/仓鸮/赤狐/锦龟）",
    source: "Mint CC0 模型库",
    url: "https://mint.gg/free-3d-models/collection/forest-and-woodland-animals/realistic",
    license: "CC0 1.0",
    usedFor: "场景动物主体（腿部步态顶点变形/蹦跳/飞行）；鱼模型另用于水下鱼群巡游摆尾",
  },
  {
    name: "写实英雄树（松树 Pine Tree / 橡树 Oak Tree，V2.2.0）",
    source: "Mint CC0 模型库",
    url: "https://mint.gg/free-3d-models/pine-tree",
    license: "CC0 1.0",
    usedFor: "小径、湖岸与空地边缘的近景地标树（减面至约 6.2k–7.9k 面后实例化，橡树页 https://mint.gg/free-3d-models/oak-tree ）",
  },
  {
    name: "陪钓小猫 Tabby House Cat（V2.3.0）",
    source: "Mint CC0 模型库",
    url: "https://mint.gg/free-3d-models/tabby-house-cat",
    license: "CC0 1.0",
    usedFor: "营地篝火边的坐姿橘猫（19,540 面减面至 6,499 面、纹理 1024/512px 后打包），偶尔扑蝴蝶",
  },
  {
    name: "地面 PBR 纹理 Grass004（V2.2.0）",
    source: "ambientCG",
    url: "https://ambientcg.com/view?id=Grass004",
    license: "CC0 1.0",
    usedFor: "地形草地细节与法线（512px，颜色与明度混合后叠加顶点色）",
  },
];

export type ModelLibrary = Map<string, THREE.Group>;

let softwareGLCache: boolean | null = null;
let mobileCache: boolean | null = null;

/**
 * Phone/tablet detection for the mobile performance budget (V2.2.4):
 * coarse primary pointer + touch points (covers iPhone and iPad,
 * whose Safari reports a desktop UA), or a mobile UA string. A
 * touchscreen laptop keeps a fine primary pointer and stays desktop.
 */
export function isMobileDevice(): boolean {
  if (mobileCache !== null) return mobileCache;
  try {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    mobileCache = (coarse && navigator.maxTouchPoints > 0)
      || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  } catch {
    mobileCache = false;
  }
  return mobileCache;
}

/**
 * Probe for a software rasterizer (SwiftShader/llvmpipe in headless
 * audit browsers, very low-end devices) BEFORE creating the main
 * renderer or decoding 42 GLBs, so the whole pipeline can budget
 * antialiasing, shadows, texture size and load concurrency for it.
 * The probe context is released immediately.
 */
export function detectSoftwareGL(): boolean {
  if (softwareGLCache !== null) return softwareGLCache;
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as
      WebGLRenderingContext | null;
    if (!gl) {
      softwareGLCache = true;
      return true;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    softwareGLCache = /swiftshader|llvmpipe|software|angle \(google/i.test(name);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    softwareGLCache = false;
  }
  return softwareGLCache;
}

// ---------- Platform performance budgets (V2.4.0) ----------
//
// A desktop / Electron PC is far stronger than a flagship phone, so
// the two no longer share one budget: desktop starts at high tier
// with pixel ratio up to 2, 2048px soft shadows, 1024px near-field
// textures and 16x anisotropy, targeting 60fps; mobile keeps the
// V2.2.4 budget (pixel ratio 1.5, 1024px shadows, 512px vegetation
// textures) targeting a stable 30fps at high. Software rasterizers
// stay hard-capped at the low tier. The frame-rate governor works
// toward each platform's own target instead of one shared number,
// so a phone is not stripped of clarity chasing 60fps it does not
// need, and a PC is not held back by phone limits.

export type PlatformKind = "desktop" | "mobile" | "software";

export interface PlatformBudget {
  kind: PlatformKind;
  /** Player-facing platform label for the settings page. */
  label: string;
  targetFps: number;
  /** Tier the game starts at before the governor has evidence. */
  initialTier: 0 | 1 | 2;
  /** Pixel-ratio caps per tier [low, medium, high]. */
  pixelRatioCaps: [number, number, number];
  /** Shadow map sizes per tier (0 = shadows off). */
  shadowSizes: [number, number, number];
  /** Shadow camera half-extent in metres (near-field detail only). */
  shadowExtent: number;
  anisotropy: number;
  /** Texture caps: diffuse (general / close-up), normal, ORM. */
  textureCaps: { map: number; closeMap: number; normal: number; closeNormal: number; orm: number };
  /** Instance density fraction per tier. */
  densityFrac: [number, number, number];
  /**
   * Tree LOD switch distance per tier, measured to the chunk's
   * nearest edge: inside it the downloaded model renders, beyond
   * it a ~20-tri leaf-card impostor keeps only shape and colour.
   */
  lodSwitch: [number, number, number];
  /** Distance rings: near = hero detail, mid = simplified, far = impostor + fog. */
  rings: { near: number; mid: number };
  /** Near-field detail multiplier baked into instance counts. */
  detailScale: number;
  /** Spatial chunk cell size for trees (finer = tighter culling). */
  treeCell: number;
  /** Governor: degrade resolution above this EMA frame time (ms). */
  degradeMs: number;
  /** Governor: also thin density above this EMA frame time (ms). */
  densityMs: number;
  /** Governor: recover quality below this EMA frame time (ms). */
  recoverMs: number;
}

export const PLATFORM_BUDGETS: Record<PlatformKind, PlatformBudget> = {
  desktop: {
    kind: "desktop", label: "电脑", targetFps: 60, initialTier: 2,
    pixelRatioCaps: [1.0, 1.5, 2.0],
    shadowSizes: [512, 1024, 2048], shadowExtent: 42,
    anisotropy: 16,
    textureCaps: { map: 1024, closeMap: 1024, normal: 512, closeNormal: 512, orm: 512 },
    densityFrac: [0.45, 0.78, 1],
    lodSwitch: [44, 58, 72],
    rings: { near: 25, mid: 60 },
    detailScale: 1.5, treeCell: 30,
    degradeMs: 18.5, densityMs: 27, recoverMs: 14,
  },
  // Mobile is basic-playable only (V2.4.0 player direction: the
  // game is mainly played on PC) — auto starts low and the
  // governor upgrades only with proven headroom; no desktop
  // clarity is traded away for phone budgets.
  mobile: {
    kind: "mobile", label: "手机/平板", targetFps: 30, initialTier: 0,
    pixelRatioCaps: [0.75, 1.0, 1.3],
    shadowSizes: [0, 512, 768], shadowExtent: 28,
    anisotropy: 4,
    textureCaps: { map: 512, closeMap: 1024, normal: 256, closeNormal: 512, orm: 256 },
    densityFrac: [0.38, 0.68, 1],
    lodSwitch: [32, 42, 52],
    rings: { near: 25, mid: 60 },
    detailScale: 0.85, treeCell: 44,
    degradeMs: 34, densityMs: 46, recoverMs: 24,
  },
  software: {
    kind: "software", label: "软件渲染", targetFps: 15, initialTier: 0,
    pixelRatioCaps: [0.42, 0.42, 0.42],
    shadowSizes: [0, 0, 0], shadowExtent: 30,
    anisotropy: 1,
    textureCaps: { map: 256, closeMap: 512, normal: 128, closeNormal: 128, orm: 128 },
    densityFrac: [0.22, 0.22, 0.22],
    lodSwitch: [30, 30, 30],
    rings: { near: 25, mid: 60 },
    detailScale: 0.7, treeCell: 52,
    degradeMs: 999, densityMs: 999, recoverMs: 0,
  },
};

/** True inside the Electron desktop build (exe). */
export function isElectronApp(): boolean {
  try {
    return /electron/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

export function platformKind(): PlatformKind {
  if (detectSoftwareGL()) return "software";
  return isMobileDevice() ? "mobile" : "desktop";
}

export function platformBudget(): PlatformBudget {
  const budget = PLATFORM_BUDGETS[platformKind()];
  // The exe is a desktop by definition; label it as such even if a
  // touchscreen laptop reports a coarse pointer.
  if (budget.kind === "desktop" && isElectronApp()) {
    return { ...budget, label: "电脑（桌面版）" };
  }
  return budget;
}

/** Downscale a decoded GLTF texture in place (texture budget). */
function capTexture(tex: THREE.Texture | null, maxSize: number, keepMipmaps = false) {
  if (!tex) return;
  const img = tex.image as { width?: number; height?: number } | undefined;
  const w = img?.width ?? 0;
  const h = img?.height ?? 0;
  if (!w || !h || Math.max(w, h) <= maxSize) return;
  const k = maxSize / Math.max(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) return;
  ctx2d.drawImage(img as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  tex.image = canvas;
  if (!keepMipmaps) {
    // No CPU mipmap chain for capped textures on software GL.
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  tex.needsUpdate = true;
}

export async function loadModels(
  onProgress: (loaded: number, total: number) => void,
): Promise<{ models: ModelLibrary; failed: string[]; loadMs: number; softwareGL: boolean }> {
  const startedAt = performance.now();
  const softwareGL = detectSoftwareGL();
  const budget = platformBudget();
  const loader = new GLTFLoader();
  // Forest first (the world cannot be built without it), then animals,
  // then fish; bounded concurrency keeps decode memory and the main
  // thread from spiking when 42 GLBs land at once (V2.2.3: the old
  // Promise.all over every model starved the audit browser).
  const rank = (key: string) =>
    key.startsWith("hero-") || key.startsWith("tree") || key.startsWith("pine") ? 0
      : key.startsWith("animal-") ? 2
        : key.startsWith("fish-") ? 3
          : 1;
  const entries = Object.entries(MODEL_URLS)
    .sort((a, b) => rank(a[0]) - rank(b[0]));
  const models: ModelLibrary = new Map();
  const failed: string[] = [];
  let done = 0;
  let cursor = 0;
  const worker = async () => {
    while (cursor < entries.length) {
      const entry = entries[cursor++]!;
      const [key, url] = entry;
    try {
      const gltf = await loader.loadAsync(url);
      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std.isMeshStandardMaterial) {
              if (std.metalness > 0.35) std.metalness = 0.08;
              // V2.2.0 close-up detail: sharper grazing-angle textures,
              // stronger normal relief, environment sheen on wet fish
              // scales / animal coats / hero-tree bark and foliage.
              // Platform texture budget (V2.4.0): desktop keeps
              // 1024px diffuse + 512px normal/ORM everywhere and
              // 16x anisotropy (near-field clarity a PC can afford);
              // mobile keeps 1024px only where the player looks
              // close (hero trees, fish, animals) and 512px for the
              // rest; software GL caps hard and kills anisotropy.
              // Mipmaps stay on real GPUs (minification shimmer +
              // bandwidth); the far field samples the small mips,
              // which is the texture side of near-clear/far-simple.
              const closeUp = key.startsWith("hero-") || key.startsWith("fish-")
                || key.startsWith("animal-");
              const caps = budget.textureCaps;
              capTexture(std.map, closeUp ? caps.closeMap : caps.map, !softwareGL);
              capTexture(std.normalMap, closeUp ? caps.closeNormal : caps.normal, !softwareGL);
              capTexture(std.roughnessMap, caps.orm, !softwareGL);
              capTexture(std.metalnessMap, caps.orm, !softwareGL);
              for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap]) {
                if (tex) tex.anisotropy = budget.anisotropy;
              }
              if (std.normalMap) std.normalScale.setScalar(key.startsWith("hero-") ? 1.25 : 1.12);
              if (key.startsWith("fish-")) {
                std.envMapIntensity = 1.05;
                std.roughness = Math.min(std.roughness, 0.46);
              } else if (key.startsWith("animal-")) {
                std.envMapIntensity = 0.62;
                std.roughness = Math.max(std.roughness, 0.72);
              } else if (key.startsWith("hero-")) {
                // Matte bark/foliage (V2.2.4): the old 0.5 env sheen
                // read as plastic on near crowns.
                std.envMapIntensity = 0.14;
                std.roughness = Math.max(std.roughness, 0.94);
                std.metalness = 0;
              } else {
                // Downloaded vegetation ships roughness 0.58 +
                // metalness 0.08 — the plastic look the player
                // reported. Force a matte, non-metal leaf/bark/rock
                // finish with almost no environment reflection.
                std.roughness = Math.max(std.roughness, 0.95);
                std.metalness = 0;
                std.envMapIntensity = 0.1;
              }
              // Leaf cards: alpha-test instead of blend for depth correctness.
              if (/leaf|leaves|flower|fern|grass/i.test(std.name) && std.map) {
                std.alphaTest = 0.42;
                std.transparent = false;
                std.side = THREE.DoubleSide;
              }
            }
          }
        }
      });
      models.set(key, gltf.scene);
      } catch {
        failed.push(key);
      } finally {
        done++;
        onProgress(done, entries.length);
      }
      // Yield so the loading bar actually paints between decodes.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };
  const concurrency = softwareGL ? 3 : budget.kind === "desktop" ? 8 : 6;
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return {
    models, failed, softwareGL,
    loadMs: Math.round(performance.now() - startedAt),
  };
}

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  name: string;
}

/** Flatten a loaded model into world-baked primitive parts for instancing. */
export function modelParts(model: THREE.Group): ModelPart[] {
  const parts: ModelPart[] = [];
  model.updateMatrixWorld(true);
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // GLTFLoader splits multi-material meshes into groups; our bundled
    // models have one material per primitive, so take the first.
    parts.push({ geometry, material: mats[0]!, name: (mats[0] as THREE.Material).name ?? "" });
  });
  return parts;
}

export function modelBounds(model: THREE.Group): THREE.Box3 {
  return new THREE.Box3().setFromObject(model);
}

/** Clone a model, uniformly scaled so its height equals targetHeight,
 *  feet on y=0, centered on x/z. Returns wrapper group. */
export function placeModel(model: THREE.Group, targetHeight: number): THREE.Group {
  const bounds = modelBounds(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = targetHeight / Math.max(0.001, size.y);
  const inner = model.clone(true);
  inner.scale.setScalar(scale);
  inner.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  const wrapper = new THREE.Group();
  wrapper.add(inner);
  return wrapper;
}

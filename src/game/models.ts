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
};

/** Game fish species -> downloaded model + tint/scale shaping. */
export const FISH_MODEL_MAP: Record<string, { model: string; tint: string; girth: number; lengthScale: number }> = {
  baitiao: { model: "fish-sardine-fish", tint: "#ffffff", girth: 0.9, lengthScale: 1 },
  jiyu: { model: "fish-goldfish", tint: "#b9c4a4", girth: 0.82, lengthScale: 0.95 },
  liyu: { model: "fish-common-carp", tint: "#ffffff", girth: 1, lengthScale: 1 },
  caoyu: { model: "fish-common-carp", tint: "#a8bf92", girth: 0.88, lengthScale: 1.12 },
  bianyu: { model: "fish-discus-fish", tint: "#cfd6c8", girth: 0.62, lengthScale: 0.92 },
  luyu: { model: "fish-largemouth-bass", tint: "#ffffff", girth: 1, lengthScale: 1 },
  guiyu: { model: "fish-largemouth-bass", tint: "#c9b183", girth: 1.08, lengthScale: 0.95 },
  heiyu: { model: "fish-northern-pike", tint: "#7d8a76", girth: 1.25, lengthScale: 1 },
  nianyu: { model: "fish-channel-catfish", tint: "#ffffff", girth: 1, lengthScale: 1.05 },
  hongzun: { model: "fish-rainbow-trout", tint: "#ffffff", girth: 1, lengthScale: 1 },
  jinyu: { model: "fish-koi-fish", tint: "#ffffff", girth: 0.9, lengthScale: 1 },
  jinse: { model: "fish-koi-fish", tint: "#ffd76a", girth: 0.95, lengthScale: 1.08 },
};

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
    name: "写实鱼类模型（鲤鱼/鲈鱼/锦鲤/鲶鱼/虹鳟/狗鱼/金鱼/七彩神仙/沙丁鱼）",
    source: "Mint CC0 模型库",
    url: "https://mint.gg/free-3d-fish-models",
    license: "CC0 1.0",
    usedFor: "12 种鱼的溜鱼与钓获 3D 展示（顶点弯曲摆尾）",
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
  const mobile = isMobileDevice();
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
              // Texture budget (V2.2.3): software rasterizers sample
              // every map on CPU — cap sizes and kill anisotropy
              // there; real GPUs keep the 1024px close-up detail.
              if (softwareGL) {
                capTexture(std.map, key.startsWith("hero-") ? 512 : 256);
                capTexture(std.normalMap, 128);
                capTexture(std.roughnessMap, 128);
                capTexture(std.metalnessMap, 128);
              } else if (mobile) {
                // Mobile texture budget (V2.2.4): 512px diffuse for
                // vegetation/props, 1024px kept only where the player
                // looks close (hero trees, fish, animals); ORM/normal
                // capped at 256px. Mipmaps stay on (minification
                // shimmer + bandwidth), anisotropy 4 instead of 8.
                const closeUp = key.startsWith("hero-") || key.startsWith("fish-")
                  || key.startsWith("animal-");
                capTexture(std.map, closeUp ? 1024 : 512, true);
                capTexture(std.normalMap, closeUp ? 512 : 256, true);
                capTexture(std.roughnessMap, 256, true);
                capTexture(std.metalnessMap, 256, true);
              }
              for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap]) {
                if (tex) tex.anisotropy = softwareGL ? 1 : mobile ? 4 : 8;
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
  const concurrency = softwareGL ? 3 : 6;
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

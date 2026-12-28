// 3D wildlife: deer, rabbit, squirrel, birds, heron, ducks, butterflies,
// dragonflies, frog and fish shadows. Each has a small state machine
// (idle/graze/wander -> startled flee -> return). Proximity or a click
// (raycast) startles them and surfaces an observation note.

import * as THREE from "three";
import { mulberry, wingTexture } from "./textures";
import { modelBounds, placeModel, platformBudget, type ModelLibrary } from "./models";
import { FISH_SCHOOL_HOMES } from "./habitat";
import type { Season, TimeOfDay, Weather } from "./data";

export interface AnimalHooks {
  onObserve: (text: string, ecoId?: string, pos?: THREE.Vector3) => void;
  onSplash: (pos: THREE.Vector3, big: boolean) => void;
  terrainHeight: (x: number, z: number) => number;
  /** True only when the point is inside the camera frustum with an
   *  unoccluded line of sight (world3d raycasts terrain/tree proxies). */
  isVisible: (pos: THREE.Vector3, maxDist: number) => boolean;
  /** Ground-animal obstacle test: trees/rocks/props/deep water. */
  isBlocked: (x: number, z: number) => boolean;
  isWater: (x: number, z: number) => boolean;
}

type Kind = "deer" | "rabbit" | "squirrel" | "bird" | "heron" | "duck" | "frog" | "turtle" | "fox" | "owl";

interface Agent {
  kind: Kind;
  group: THREE.Group;
  home: THREE.Vector3;
  state: "idle" | "wander" | "flee" | "return" | "hidden";
  timer: number;
  heading: number;
  speed: number;
  phase: number;
  startleRadius: number;
  observeText: string;
  parts: Record<string, THREE.Object3D | undefined>;
  target: THREE.Vector3;
  cooldown: number;
  role: string;
  flock: boolean;
  wakeAt: number;
  height: number;
  observeMaxDist: number;
  visible: boolean;
  visibleTime: number;
  gait: { uGaitPhase: { value: number }; uGaitAmp: { value: number } } | null;
  gaitPhase: number;
  speedEst: number;
  lastX: number;
  lastZ: number;
}

const CALM_OBSERVE: Record<Kind, string> = {
  deer: "鹿群在空地上吃草，小鹿紧跟母鹿",
  rabbit: "野兔竖起耳朵听了听，又低头啃草",
  squirrel: "红松鼠抱着松果坐在树下",
  bird: "枝头的鸟跳来跳去，不时鸣叫",
  heron: "苍鹭站在浅滩边，一动不动地等鱼",
  duck: "野鸭游过水面，身后拖出细细尾迹",
  frog: "青蛙蹲在荷叶上鼓着喉囊",
  turtle: "锦龟趴在石头上晒背，一动不动",
  fox: "林边有只赤狐在潜行，耳朵转来转去",
  owl: "枝头的仓鸮转着脑袋，听着周围的动静",
};

const OBSERVE: Record<Kind, string[]> = {
  deer: ["小鹿受惊，蹦跳着钻进了林子", "鹿群耳朵一竖，撒腿跑开"],
  rabbit: ["野兔一蹬后腿，窜进草丛不见了", "兔子被你吓了一跳，蹦远了"],
  squirrel: ["松鼠抱着松果窜上树干", "松鼠尾巴一甩，躲到树后探头看你"],
  bird: ["枝头的鸟扑棱棱惊飞", "鸟群被惊起，在林子上空盘旋"],
  heron: ["苍鹭展开大翅膀，贴着湖面飞走了"],
  duck: ["野鸭嘎嘎叫着游开了"],
  frog: ["青蛙扑通一声跳进水里"],
  turtle: ["锦龟受惊，滑进水里不见了"],
  fox: ["赤狐耳朵一竖，窜进灌木消失了"],
  owl: ["仓鸮无声地扇翅，换到另一根枝头"],
};

function furMaterial(color: string, rough = 0.92) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
}

function capsule(r: number, len: number, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
  m.castShadow = true;
  return m;
}
function ball(r: number, mat: THREE.Material, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}
function limb(r1: number, r2: number, len: number, mat: THREE.Material) {
  const geo = new THREE.CylinderGeometry(r2, r1, len, 8);
  geo.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

// ---------- Model builders (forward = +Z) ----------

function buildDeer(scale = 1, antlers = true) {
  const g = new THREE.Group();
  const coat = furMaterial("#9a6b44");
  const pale = furMaterial("#c8a87e");
  const dark = furMaterial("#5e4028");
  const body = ball(0.42, coat, 0.82, 0.92, 1.55);
  body.position.y = 1.06;
  g.add(body);
  const belly = ball(0.38, pale, 0.74, 0.8, 1.4);
  belly.position.set(0, 0.94, 0.02);
  g.add(belly);
  const chest = ball(0.34, coat, 0.8, 0.95, 0.9);
  chest.position.set(0, 1.08, 0.52);
  g.add(chest);
  // Neck + head group (graze animation pivots here).
  const neck = new THREE.Group();
  neck.position.set(0, 1.28, 0.66);
  const neckMesh = capsule(0.13, 0.42, coat);
  neckMesh.position.set(0, 0.22, 0.08);
  neckMesh.rotation.x = 0.5;
  neck.add(neckMesh);
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0.3);
  const skull = ball(0.155, coat, 0.78, 0.9, 1.25);
  head.add(skull);
  const muzzle = ball(0.1, pale, 0.72, 0.72, 1.35);
  muzzle.position.set(0, -0.045, 0.2);
  head.add(muzzle);
  const nose = ball(0.042, furMaterial("#2c211a", 0.55), 1, 0.8, 0.7);
  nose.position.set(0, -0.03, 0.34);
  head.add(nose);
  for (const s of [-1, 1]) {
    const eye = ball(0.028, furMaterial("#1c1410", 0.3));
    eye.position.set(s * 0.1, 0.045, 0.1);
    head.add(eye);
    const ear = ball(0.11, coat, 0.32, 1, 0.62);
    ear.position.set(s * 0.17, 0.13, -0.04);
    ear.rotation.z = s * -0.85;
    ear.rotation.y = s * 0.35;
    head.add(ear);
    const inner = ball(0.085, pale, 0.2, 0.85, 0.5);
    inner.position.set(s * 0.185, 0.13, -0.015);
    inner.rotation.z = s * -0.85;
    head.add(inner);
    if (antlers) {
      const antlerMat = furMaterial("#c9b18c", 0.8);
      const main = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.07, 0.12, -0.05),
        new THREE.Vector3(s * 0.16, 0.34, -0.13),
        new THREE.Vector3(s * 0.2, 0.58, -0.1),
        new THREE.Vector3(s * 0.17, 0.78, 0.02),
      ]);
      const beam = new THREE.Mesh(new THREE.TubeGeometry(main, 12, 0.022, 6), antlerMat);
      beam.castShadow = true;
      head.add(beam);
      for (const [t, dir] of [[0.3, 0.5], [0.55, 0.75], [0.8, 0.95]] as const) {
        const p = main.getPoint(t);
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.014, 0.24, 6), antlerMat);
        tine.position.copy(p).add(new THREE.Vector3(s * 0.03, 0.1, 0.05));
        tine.rotation.set(-dir, 0, s * -0.35);
        tine.castShadow = true;
        head.add(tine);
      }
    }
  }
  neck.add(head);
  g.add(neck);
  const tail = ball(0.11, coat, 0.55, 1.15, 0.55);
  tail.position.set(0, 1.18, -0.68);
  tail.rotation.x = 0.5;
  g.add(tail);
  const tailUnder = ball(0.09, furMaterial("#f2ead8"), 0.45, 1, 0.4);
  tailUnder.position.set(0, 1.12, -0.72);
  g.add(tailUnder);
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[-0.19, 0.46], [0.19, 0.46], [-0.2, -0.48], [0.2, -0.48]] as const) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.92, z);
    const upper = limb(0.075, 0.045, 0.46, coat);
    hip.add(upper);
    const knee = new THREE.Group();
    knee.position.y = -0.46;
    const lower = limb(0.04, 0.026, 0.44, pale);
    knee.add(lower);
    const hoof = ball(0.045, dark, 0.8, 0.55, 1.25);
    hoof.position.set(0, -0.45, 0.02);
    knee.add(hoof);
    hip.add(knee);
    hip.userData.knee = knee;
    g.add(hip);
    legs.push(hip);
  }
  g.scale.setScalar(scale);
  return { group: g, parts: { neck, head, tail, leg0: legs[0]!, leg1: legs[1]!, leg2: legs[2]!, leg3: legs[3]! } };
}

function buildRabbit() {
  const g = new THREE.Group();
  const coat = furMaterial("#a08b74");
  const pale = furMaterial("#e8dfd2");
  const body = ball(0.17, coat, 0.85, 0.88, 1.35);
  body.position.y = 0.2;
  body.rotation.x = -0.25;
  g.add(body);
  const head = new THREE.Group();
  head.position.set(0, 0.34, 0.2);
  head.add(ball(0.115, coat, 0.88, 0.92, 1));
  const muzzle = ball(0.07, pale, 0.8, 0.7, 0.9);
  muzzle.position.set(0, -0.035, 0.09);
  head.add(muzzle);
  const nose = ball(0.02, furMaterial("#c97a7a", 0.5));
  nose.position.set(0, -0.015, 0.16);
  head.add(nose);
  const ears: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const eye = ball(0.021, furMaterial("#1c1410", 0.3));
    eye.position.set(s * 0.075, 0.035, 0.055);
    head.add(eye);
    const earPivot = new THREE.Group();
    earPivot.position.set(s * 0.05, 0.1, -0.02);
    const ear = ball(0.055, coat, 0.55, 2.6, 0.28);
    ear.position.y = 0.15;
    earPivot.add(ear);
    const inner = ball(0.04, furMaterial("#e0a8a0"), 0.42, 2.3, 0.16);
    inner.position.set(0, 0.15, 0.018);
    earPivot.add(inner);
    earPivot.rotation.z = s * -0.16;
    head.add(earPivot);
    ears.push(earPivot);
  }
  g.add(head);
  const tail = ball(0.07, furMaterial("#f6f1e6"));
  tail.position.set(0, 0.24, -0.26);
  g.add(tail);
  for (const s of [-1, 1]) {
    const hind = ball(0.11, coat, 0.5, 0.85, 1.5);
    hind.position.set(s * 0.13, 0.13, -0.12);
    g.add(hind);
    const foot = ball(0.05, pale, 0.55, 0.4, 2);
    foot.position.set(s * 0.12, 0.035, 0.02);
    g.add(foot);
    const front = limb(0.032, 0.024, 0.17, coat);
    front.position.set(s * 0.07, 0.18, 0.16);
    g.add(front);
  }
  return { group: g, parts: { head, ear0: ears[0]!, ear1: ears[1]! } };
}

function buildSquirrel() {
  const g = new THREE.Group();
  const coat = furMaterial("#a8642f");
  const pale = furMaterial("#e8d3ae");
  const body = ball(0.11, coat, 0.82, 0.95, 1.3);
  body.position.y = 0.15;
  body.rotation.x = -0.35;
  g.add(body);
  const belly = ball(0.09, pale, 0.7, 0.85, 1.1);
  belly.position.set(0, 0.12, 0.035);
  g.add(belly);
  const head = new THREE.Group();
  head.position.set(0, 0.3, 0.13);
  head.add(ball(0.085, coat, 0.9, 0.95, 1));
  const muzzle = ball(0.05, pale, 0.8, 0.7, 1);
  muzzle.position.set(0, -0.03, 0.07);
  head.add(muzzle);
  for (const s of [-1, 1]) {
    const eye = ball(0.018, furMaterial("#1c1410", 0.25));
    eye.position.set(s * 0.055, 0.03, 0.045);
    head.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 8), coat);
    ear.position.set(s * 0.045, 0.11, -0.01);
    ear.rotation.z = s * -0.25;
    ear.castShadow = true;
    head.add(ear);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.07, 6), furMaterial("#7a4520"));
    tuft.position.set(s * 0.058, 0.18, -0.01);
    tuft.rotation.z = s * -0.4;
    head.add(tuft);
    const paw = ball(0.032, coat, 0.7, 1.3, 0.7);
    paw.position.set(s * 0.045, -0.14, 0.06);
    head.add(paw);
  }
  const nut = ball(0.035, furMaterial("#8a5f2e"), 0.85, 1.15, 0.85);
  nut.position.set(0, -0.15, 0.085);
  head.add(nut);
  g.add(head);
  // Big S-curved bushy tail.
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.16, -0.14),
    new THREE.Vector3(0, 0.3, -0.3),
    new THREE.Vector3(0, 0.52, -0.3),
    new THREE.Vector3(0, 0.66, -0.14),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.075, 8), furMaterial("#b5713a"));
  tail.scale.x = 0.72;
  tail.castShadow = true;
  g.add(tail);
  for (const s of [-1, 1]) {
    const hind = ball(0.075, coat, 0.5, 0.8, 1.4);
    hind.position.set(s * 0.085, 0.09, -0.06);
    g.add(hind);
  }
  return { group: g, parts: { head, tail } };
}

function buildBird(bodyColor: string, wingColor: string, bellyColor: string) {
  const g = new THREE.Group();
  const bodyMat = furMaterial(bodyColor, 0.85);
  const body = ball(0.085, bodyMat, 0.82, 0.88, 1.5);
  body.rotation.x = 0.35;
  g.add(body);
  const belly = ball(0.072, furMaterial(bellyColor, 0.85), 0.72, 0.78, 1.3);
  belly.position.set(0, -0.03, 0.03);
  belly.rotation.x = 0.35;
  g.add(belly);
  const head = new THREE.Group();
  head.position.set(0, 0.09, 0.11);
  head.add(ball(0.058, bodyMat, 0.9, 0.95, 1));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 8), furMaterial("#4a3a28", 0.6));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, -0.008, 0.085);
  head.add(beak);
  for (const s of [-1, 1]) {
    const eye = ball(0.011, furMaterial("#14100c", 0.25));
    eye.position.set(s * 0.042, 0.018, 0.032);
    head.add(eye);
  }
  g.add(head);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.012, 0.17), furMaterial(wingColor, 0.85));
  tail.position.set(0, -0.015, -0.17);
  tail.rotation.x = -0.28;
  tail.castShadow = true;
  g.add(tail);
  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.05, 0.045, 0.02);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.07);
    shape.quadraticCurveTo(s * 0.16, 0.1, s * 0.3, 0.01);
    shape.quadraticCurveTo(s * 0.2, -0.07, s * 0.05, -0.09);
    shape.quadraticCurveTo(0, -0.05, 0, 0.07);
    const wing = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: wingColor, roughness: 0.85, side: THREE.DoubleSide }),
    );
    wing.rotation.x = -Math.PI / 2;
    wing.castShadow = true;
    pivot.add(wing);
    pivot.rotation.z = s * 0.12;
    g.add(pivot);
    wings.push(pivot);
  }
  for (const s of [-1, 1]) {
    const leg = limb(0.006, 0.005, 0.07, furMaterial("#6e5638", 0.7));
    leg.position.set(s * 0.03, -0.07, 0.01);
    g.add(leg);
  }
  return { group: g, parts: { head, wing0: wings[0]!, wing1: wings[1]!, tail } };
}

function buildHeron() {
  const g = new THREE.Group();
  const grey = furMaterial("#8d99a4", 0.85);
  const dark = furMaterial("#4c5862", 0.85);
  const body = ball(0.21, grey, 0.78, 0.85, 1.6);
  body.position.y = 0.78;
  body.rotation.x = 0.18;
  g.add(body);
  const wingFold = ball(0.18, dark, 0.7, 0.6, 1.45);
  wingFold.position.set(0, 0.86, -0.06);
  g.add(wingFold);
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.82, 0.3),
    new THREE.Vector3(0, 1.02, 0.2),
    new THREE.Vector3(0, 1.16, 0.34),
    new THREE.Vector3(0, 1.3, 0.44),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 14, 0.045, 8), furMaterial("#dfe3e6", 0.85));
  neck.castShadow = true;
  g.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0.46);
  head.add(ball(0.075, furMaterial("#eef0f2", 0.85), 0.8, 0.85, 1.35));
  const crest = ball(0.05, dark, 0.5, 0.7, 1.5);
  crest.position.set(0, 0.045, -0.05);
  head.add(crest);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.34, 8), furMaterial("#d9a441", 0.55));
  beak.rotation.x = Math.PI / 2 + 0.12;
  beak.position.set(0, -0.02, 0.24);
  head.add(beak);
  for (const s of [-1, 1]) {
    const eye = ball(0.014, furMaterial("#14100c", 0.25));
    eye.position.set(s * 0.05, 0.02, 0.05);
    head.add(eye);
  }
  g.add(head);
  for (const s of [-1, 1]) {
    const leg = limb(0.016, 0.011, 0.72, furMaterial("#5c5648", 0.7));
    leg.position.set(s * 0.08, 0.72, 0.02);
    g.add(leg);
  }
  // Flight wings (folded away until startled).
  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.1, 0.92, 0.05);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.16);
    shape.quadraticCurveTo(s * 0.55, 0.22, s * 0.95, 0.02);
    shape.quadraticCurveTo(s * 0.6, -0.16, s * 0.1, -0.2);
    shape.quadraticCurveTo(0, -0.05, 0, 0.16);
    const wing = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: "#7c8894", roughness: 0.85, side: THREE.DoubleSide }),
    );
    wing.rotation.x = -Math.PI / 2;
    wing.castShadow = true;
    pivot.add(wing);
    pivot.visible = false;
    g.add(pivot);
    wings.push(pivot);
  }
  return { group: g, parts: { head, wing0: wings[0]!, wing1: wings[1]! } };
}

function buildDuck(drake: boolean) {
  const g = new THREE.Group();
  const bodyMat = furMaterial(drake ? "#7a6a58" : "#8a7358", 0.85);
  const body = ball(0.17, bodyMat, 0.85, 0.78, 1.5);
  body.position.y = 0.1;
  g.add(body);
  const chest = ball(0.13, furMaterial(drake ? "#6e3a2e" : "#9a8468", 0.85), 0.8, 0.85, 0.9);
  chest.position.set(0, 0.12, 0.18);
  g.add(chest);
  const head = new THREE.Group();
  head.position.set(0, 0.3, 0.24);
  head.add(ball(0.095, furMaterial(drake ? "#1f6e4a" : "#7a6448", 0.7), 0.9, 0.95, 1.05));
  if (drake) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 8, 18), furMaterial("#f2f0e8", 0.8));
    ring.rotation.x = Math.PI / 2.4;
    ring.position.y = -0.085;
    head.add(ring);
  }
  const bill = ball(0.055, furMaterial("#e8b44a", 0.55), 0.95, 0.38, 1.5);
  bill.position.set(0, -0.025, 0.12);
  head.add(bill);
  for (const s of [-1, 1]) {
    const eye = ball(0.014, furMaterial("#14100c", 0.25));
    eye.position.set(s * 0.065, 0.03, 0.045);
    head.add(eye);
  }
  g.add(head);
  const tail = ball(0.09, bodyMat, 0.7, 0.5, 1.1);
  tail.position.set(0, 0.16, -0.26);
  tail.rotation.x = -0.5;
  g.add(tail);
  return { group: g, parts: { head } };
}

function buildFrog() {
  const g = new THREE.Group();
  const skin = furMaterial("#5c8f3e", 0.55);
  const body = ball(0.09, skin, 1, 0.72, 1.15);
  body.position.y = 0.055;
  g.add(body);
  const belly = ball(0.075, furMaterial("#d8e2b8", 0.6), 0.85, 0.6, 1);
  belly.position.set(0, 0.04, 0.02);
  g.add(belly);
  const throat = ball(0.045, furMaterial("#eef2d8", 0.6), 0.9, 0.8, 0.9);
  throat.position.set(0, 0.045, 0.085);
  g.add(throat);
  for (const s of [-1, 1]) {
    const bump = ball(0.032, skin);
    bump.position.set(s * 0.045, 0.115, 0.05);
    g.add(bump);
    const eye = ball(0.02, furMaterial("#c9a441", 0.3));
    eye.position.set(s * 0.045, 0.13, 0.055);
    g.add(eye);
    const pupil = ball(0.011, furMaterial("#14100c", 0.25));
    pupil.position.set(s * 0.045, 0.138, 0.07);
    g.add(pupil);
    const hind = ball(0.06, skin, 0.55, 0.7, 1.5);
    hind.position.set(s * 0.085, 0.05, -0.03);
    hind.rotation.y = s * 0.5;
    g.add(hind);
    const front = limb(0.016, 0.012, 0.07, skin);
    front.position.set(s * 0.05, 0.07, 0.07);
    g.add(front);
  }
  return { group: g, parts: { throat } };
}


function buildTurtle() {
  const g = new THREE.Group();
  const shell = ball(0.22, furMaterial("#4c5c38", 0.55), 1, 0.52, 1.28);
  shell.position.y = 0.13; g.add(shell);
  const rim = ball(0.23, furMaterial("#7a8448", 0.6), 1.02, 0.28, 1.3);
  rim.position.y = 0.08; g.add(rim);
  const head = ball(0.075, furMaterial("#6d7f4a", 0.6), 0.85, 0.8, 1.15);
  head.position.set(0, 0.11, 0.3); g.add(head);
  for (const [x,z] of [[-0.17,0.16],[0.17,0.16],[-0.18,-0.18],[0.18,-0.18]] as const) {
    const leg = ball(0.06, furMaterial("#5c6e40",0.65), 0.8, 0.55, 1.25);
    leg.position.set(x,0.045,z); g.add(leg);
  }
  return { group: g, parts: { head } };
}
function buildFox() {
  const g = new THREE.Group();
  const coat = furMaterial("#b85c2e"); const pale = furMaterial("#f0e2d0"); const dark = furMaterial("#3a2a22");
  const body = ball(0.24, coat, 0.78, 0.82, 1.55); body.position.y=0.48; g.add(body);
  const head = new THREE.Group(); head.position.set(0,0.68,0.42);
  head.add(ball(0.15, coat, 0.85,0.88,1.05));
  const muzzle=ball(0.085,pale,0.72,0.68,1.35); muzzle.position.set(0,-0.045,0.16); head.add(muzzle);
  for(const side of [-1,1]){
    const ear=new THREE.Mesh(new THREE.ConeGeometry(0.065,0.19,8),coat); ear.position.set(side*0.09,0.17,-0.02); ear.rotation.z=side*-0.18; ear.castShadow=true; head.add(ear);
    const eye=ball(0.02,dark); eye.position.set(side*0.075,0.035,0.1); head.add(eye);
  }
  g.add(head);
  const tail=ball(0.15,coat,0.72,0.82,1.9); tail.position.set(0,0.48,-0.52); tail.rotation.x=0.35; g.add(tail);
  const tip=ball(0.11,pale,0.68,0.75,1.1); tip.position.set(0,0.4,-0.78); g.add(tip);
  for(const [x,z] of [[-0.12,0.26],[0.12,0.26],[-0.12,-0.3],[0.12,-0.3]] as const){const leg=limb(0.04,0.028,0.42,dark);leg.position.set(x,0.43,z);g.add(leg);}
  return { group:g, parts:{head,tail} };
}
function buildOwl() {
  const g=new THREE.Group(); const coat=furMaterial("#9a7a52",0.88); const pale=furMaterial("#f0e6d4",0.88);
  const body=ball(0.17,coat,0.9,1.3,0.82); body.position.y=0.24; g.add(body);
  const face=ball(0.135,pale,0.92,1.05,0.55); face.position.set(0,0.43,0.1); g.add(face);
  for(const side of [-1,1]){
    const eye=ball(0.026,furMaterial("#1c1410",0.3)); eye.position.set(side*0.055,0.46,0.19); g.add(eye);
    const wing=ball(0.13,coat,0.42,1.35,0.78); wing.position.set(side*0.16,0.22,-0.02); wing.rotation.z=side*0.18; g.add(wing);
  }
  const beak=new THREE.Mesh(new THREE.ConeGeometry(0.025,0.07,8),furMaterial("#6e5638",0.6)); beak.rotation.x=Math.PI; beak.position.set(0,0.38,0.2); g.add(beak);
  return {group:g,parts:{}};
}

// ---------- Manager ----------

export class Animals {
  group = new THREE.Group();
  private agents: Agent[] = [];
  private butterflies: { group: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; anchor: THREE.Vector3; phase: number; kind: "butterfly" | "bee"; visibleTime: number }[] = [];
  private dragonflies: { group: THREE.Group; anchor: THREE.Vector3; phase: number; dart: THREE.Vector3; timer: number; visibleTime: number }[] = [];
  private fishShadows: {
    group: THREE.Group; shadow: THREE.Mesh; center: THREE.Vector3; radius: number;
    angle: number; speed: number; leapT: number; school: number;
    offset: THREE.Vector3; surfaceY: number; visibleTime: number;
    bend: { uTime: { value: number }; uAmp: { value: number } } | null;
  }[] = [];
  private qualityTier: 0 | 1 | 2 = 1;
  /** Desktop sees wildlife farther (V2.4.0 platform budget). */
  private cullScale = platformBudget().kind === "desktop" ? 1.3 : 1;
  private wakes: { mesh: THREE.Mesh; t: number; active: boolean }[] = [];
  private env: { season: Season; timeOfDay: TimeOfDay; weather: Weather } = { season: "summer", timeOfDay: "morning", weather: "sunny" };
  private ecoCooldowns = new Map<string, number>();
  private visibilityTimer = 0;
  private visibilityTick = false;
  private lastObservation: { ecoId: string; text: string; at: number; x: number; z: number } | null = null;
  private observationCount = 0;
  private flockTimer = 14;
  private fishAttract: { pos: THREE.Vector3; until: number } | null = null;
  private elapsed = 0;
  private hooks: AnimalHooks;
  private rnd = mulberry(20261227);
  private hitMeshes: THREE.Object3D[] = [];

  constructor(hooks: AnimalHooks, treePositions: THREE.Vector3[], flowerAnchors: THREE.Vector3[], lilyPos: THREE.Vector3 | null, models?: ModelLibrary) {
    this.hooks = hooks;
    const h = hooks.terrainHeight;
    const add = (kind: Kind, built: { group: THREE.Group; parts: Record<string, THREE.Object3D> }, pos: THREE.Vector3, radius: number) => {
      built.group.position.copy(pos);
      built.group.traverse((o) => { o.userData.animalKind = kind; });
      this.group.add(built.group);
      const agent: Agent = {
        kind, group: built.group, home: pos.clone(), state: "idle",
        timer: 1 + this.rnd() * 3, heading: this.rnd() * Math.PI * 2,
        speed: 0, phase: this.rnd() * 10, startleRadius: radius,
        observeText: "", parts: built.parts, target: pos.clone(), cooldown: 0,
        role: "", flock: false, wakeAt: 0,
        height: { deer: 1.5, rabbit: 0.45, squirrel: 0.4, bird: 0.25, heron: 1.2, duck: 0.45, frog: 0.18, turtle: 0.28, fox: 0.65, owl: 0.45 }[kind],
        observeMaxDist: { deer: 22, rabbit: 12, squirrel: 10, bird: 17, heron: 19, duck: 19, frog: 10, turtle: 13, fox: 24, owl: 15 }[kind],
        visible: false, visibleTime: 0,
        gait: null, gaitPhase: this.rnd() * Math.PI * 2,
        speedEst: 0, lastX: pos.x, lastZ: pos.z,
      };
      built.group.userData.agent = agent;
      this.agents.push(agent);
      this.hitMeshes.push(built.group);
      return agent;
    };

    const addModel = (kind: Kind, key: string, height: number, pos: THREE.Vector3, radius: number) => {
      const model = models?.get(key);
      if (!model) return null;
      const wrapper = placeModel(model, height);
      const agent = add(kind, { group: wrapper, parts: {} }, pos, radius);
      // V2.2.1 gait: the downloaded animals are static single meshes,
      // so legs swing via a vertex deformation keyed to the leg region
      // (local y below the body, head toward +Z verified from bounds).
      // Diagonal pairs for walkers, front/back together for the rabbit.
      const gaitKinds: Partial<Record<Kind, { legTop: number; mode: number }>> = {
        deer: { legTop: -0.02, mode: 0 },
        fox: { legTop: -0.02, mode: 0 },
        rabbit: { legTop: -0.34, mode: 1 },
        squirrel: { legTop: -0.3, mode: 0 },
        heron: { legTop: -0.05, mode: 0 },
      };
      const gaitDef = gaitKinds[kind];
      if (gaitDef) {
        const uniforms = {
          uGaitPhase: { value: agent.gaitPhase },
          uGaitAmp: { value: 0 },
        };
        wrapper.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uGaitPhase = uniforms.uGaitPhase;
            shader.uniforms.uGaitAmp = uniforms.uGaitAmp;
            shader.vertexShader = shader.vertexShader
              .replace("#include <common>", "#include <common>\nuniform float uGaitPhase;\nuniform float uGaitAmp;")
              .replace(
                "#include <begin_vertex>",
                `#include <begin_vertex>
                {
                  float legFac = smoothstep(${gaitDef.legTop.toFixed(2)}, ${(gaitDef.legTop - 0.55).toFixed(2)}, position.y);
                  float quad = ${gaitDef.mode === 1
                    ? "(position.z > 0.0 ? 0.0 : 3.14159)"
                    : "((position.z > 0.0 ? 0.0 : 3.14159) + (position.x > 0.0 ? 3.14159 : 0.0))"};
                  float swing = sin(uGaitPhase + quad);
                  transformed.z += swing * uGaitAmp * legFac;
                  transformed.y += max(0.0, cos(uGaitPhase + quad)) * uGaitAmp * 0.38 * legFac;
                }`,
              );
          };
          mat.customProgramCacheKey = () => `gait-${kind}`;
          mesh.material = mat;
        });
        agent.gait = uniforms;
      }
      return agent;
    };

    // Deer herd (two adults + fawn) grazing in the open east clearing,
    // centred where the path enters so they are actually seeable.
    const deerA = addModel("deer", "animal-deer", 1.58, new THREE.Vector3(38.5, h(38.5, 26.5), 26.5), 9.5)
      ?? add("deer", buildDeer(1.04, true), new THREE.Vector3(38.5, h(38.5, 26.5), 26.5), 9.5);
    deerA.role = "adult";
    const deerB = addModel("deer", "animal-deer", 1.28, new THREE.Vector3(44, h(44, 31), 31), 9.5)
      ?? add("deer", buildDeer(0.84, false), new THREE.Vector3(44, h(44, 31), 31), 9.5);
    deerB.role = "mother";
    const fawn = addModel("deer", "animal-deer", 0.86, new THREE.Vector3(42.2, h(42.2, 29.2), 29.2), 8.5)
      ?? add("deer", buildDeer(0.56, false), new THREE.Vector3(42.2, h(42.2, 29.2), 29.2), 8.5);
    fawn.role = "fawn";
    // Rabbits near the path / west meadow.
    if (!addModel("rabbit", "animal-cottontail-rabbit", 0.42, new THREE.Vector3(-17, h(-17, 26), 26), 6)) {
      add("rabbit", buildRabbit(), new THREE.Vector3(-9, h(-9, 10), 10), 5.5);
    }
    if (!addModel("rabbit", "animal-cottontail-rabbit", 0.38, new THREE.Vector3(19, h(19, 34), 34), 6)) {
      add("rabbit", buildRabbit(), new THREE.Vector3(11, h(11, 13), 13), 5.5);
    }
    // Squirrel by a tree near spawn.
    const sqTree = treePositions.length
      ? treePositions.reduce((best, t) => (t.distanceTo(new THREE.Vector3(-9, 0, 14)) < best.distanceTo(new THREE.Vector3(-9, 0, 14)) ? t : best), treePositions[0]!)
      : new THREE.Vector3(-9, 0, 14);
    const squirrelAgent =
      addModel("squirrel", "animal-red-squirrel", 0.34, new THREE.Vector3(sqTree.x + 0.8, h(sqTree.x + 0.8, sqTree.z + 0.6), sqTree.z + 0.6), 4.5) ??
      add("squirrel", buildSquirrel(), new THREE.Vector3(sqTree.x + 0.8, h(sqTree.x + 0.8, sqTree.z + 0.6), sqTree.z + 0.6), 4.5);
    squirrelAgent.target.copy(sqTree);
    // Visible burrow mouths the rabbits flee back to.
    for (const rabbit of this.agents.filter((a) => a.kind === "rabbit")) {
      const mound = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 18, 10),
        new THREE.MeshStandardMaterial({ color: "#7a6248", roughness: 1 }),
      );
      mound.scale.set(1.25, 0.34, 1);
      mound.position.set(rabbit.home.x + 1.6, h(rabbit.home.x + 1.6, rabbit.home.z - 1.2) + 0.05, rabbit.home.z - 1.2);
      mound.receiveShadow = true;
      const hole = new THREE.Mesh(
        new THREE.CircleGeometry(0.34, 20),
        new THREE.MeshBasicMaterial({ color: "#1d150e" }),
      );
      hole.position.set(rabbit.home.x + 1.05, h(rabbit.home.x + 1.05, rabbit.home.z - 0.7) + 0.24, rabbit.home.z - 0.7);
      hole.rotation.set(-0.7, 0.7, 0);
      this.group.add(mound, hole);
      rabbit.target.set(rabbit.home.x + 1.25, h(rabbit.home.x + 1.25, rabbit.home.z - 0.9), rabbit.home.z - 0.9);
    }
    // A pine cone the squirrel carries / buries in autumn.
    const nut = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      new THREE.MeshStandardMaterial({ color: "#7a4a26", roughness: 0.9 }),
    );
    nut.scale.set(0.8, 1.25, 0.8);
    nut.position.set(0, 0.16, 0.2);
    squirrelAgent.group.add(nut);
    squirrelAgent.parts.nut = nut;
    // Birds perched on branches around the clearing.
    const birdColors: [string, string, string][] = [
      ["#5a7a9e", "#46648a", "#e8e2d4"], ["#b5563a", "#8a4028", "#f0e2cc"],
      ["#6d8a4a", "#55703a", "#eef0d8"], ["#8a8a92", "#6a6a72", "#f2f0ea"],
      ["#c98a3a", "#a86e2a", "#f6ecd4"],
    ];
    const perchTrees = treePositions.filter((t) => Math.hypot(t.x, t.z - 4) < 78).slice(0, 70);
    for (let i = 0; i < 5 && perchTrees.length; i++) {
      const t = perchTrees[Math.floor(this.rnd() * perchTrees.length)]!;
      const pos = new THREE.Vector3(t.x + (this.rnd() - 0.5) * 2.4, h(t.x, t.z) + 3.4 + this.rnd() * 2.2, t.z + (this.rnd() - 0.5) * 2.4);
      const colors = birdColors[i % birdColors.length]!;
      if (!addModel("bird", "animal-robin", 0.19, pos, 6)) {
        add("bird", buildBird(colors[0], colors[1], colors[2]), pos, 6);
      }
    }
    // Heron in the wetland shallows.
    if (!addModel("heron", "animal-grey-heron", 1.18, new THREE.Vector3(-16, -0.1, -30), 10)) {
      add("heron", buildHeron(), new THREE.Vector3(-16, -0.08, -30), 10);
    }
    // Ducks on the lake and the forest pond.
    const duckSpots: [boolean, THREE.Vector3][] = [
      [true, new THREE.Vector3(-6, -0.06, -47)],
      [false, new THREE.Vector3(14, -0.06, -46)],
      [false, new THREE.Vector3(74, -0.06, -5)],
    ];
    for (const [drake, pos] of duckSpots) {
      if (!addModel("duck", "animal-mallard-duck", 0.44, pos, 7)) {
        add("duck", buildDuck(drake), pos.clone().setY(0.02), 7);
      }
    }
    // Frogs on lily pads (chorus partners).
    if (lilyPos) {
      if (!addModel("frog", "animal-frog", 0.16, lilyPos.clone().add(new THREE.Vector3(0, 0.04, 0)), 3.6)) {
        add("frog", buildFrog(), lilyPos.clone().add(new THREE.Vector3(0, 0.05, 0)), 3.6);
      }
      const frog2Pos = lilyPos.clone().add(new THREE.Vector3(2.6, 0.04, -1.8));
      if (!addModel("frog", "animal-frog", 0.14, frog2Pos, 3.6)) {
        add("frog", buildFrog(), frog2Pos, 3.6);
      }
    }
    // Painted turtle basking on a flat rock at the reef shore.
    {
      const rock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.2, 0.42, 9),
        new THREE.MeshStandardMaterial({ color: "#7d7f76", roughness: 0.95, flatShading: true }),
      );
      rock.position.set(21.5, 0.1, -27.8);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.group.add(rock);
      const turtlePos = new THREE.Vector3(21.5, 0.32, -27.8);
      const turtle = addModel("turtle", "animal-painted-turtle", 0.24, turtlePos, 5.2)
        ?? add("turtle", buildTurtle(), turtlePos, 5.2);
      turtle.heading = 2.7;
      turtle.target.set(22.5, -0.05, -31.5);
    }
    // Red fox prowling the west forest edge (rare sighting).
    {
      const foxPos = new THREE.Vector3(-44, h(-44, 14), 14);
      const fox = addModel("fox", "animal-red-fox", 0.62, foxPos, 15)
        ?? add("fox", buildFox(), foxPos, 15);
      fox.heading = 1.1;
      fox.target.set(-50, h(-50, 24), 24); // same side of the stream
    }
    // Barn owl roosting on a branch near the lake path.
    {
      const perchTree = treePositions.length
        ? treePositions.reduce((best, t) => (t.distanceTo(new THREE.Vector3(13, 0, 2)) < best.distanceTo(new THREE.Vector3(13, 0, 2)) ? t : best), treePositions[0]!)
        : new THREE.Vector3(13, 0, 2);
      const owlPos = new THREE.Vector3(perchTree.x + 0.7, h(perchTree.x, perchTree.z) + 3.7, perchTree.z + 0.5);
      const owl = addModel("owl", "animal-barn-owl", 0.42, owlPos, 8)
        ?? add("owl", buildOwl(), owlPos, 8);
      owl.heading = 3.1;
      owl.target.copy(owlPos).add(new THREE.Vector3(-5, 0.8, -4));
    }

    // Butterflies around flowers.
    const wingTex = wingTexture(77);
    const tints = ["#e8a13a", "#7a9ec9", "#e8e2f2", "#d96a8a", "#f2d06b", "#9ec97a"];
    for (let i = 0; i < 8; i++) {
      const anchor = flowerAnchors.length
        ? flowerAnchors[Math.floor(this.rnd() * flowerAnchors.length)]!.clone()
        : new THREE.Vector3((this.rnd() - 0.5) * 30, 1, 6 + this.rnd() * 14);
      const modelKey = i < 5 ? "animal-monarch-butterfly" : "animal-honey-bee";
      const flyerModel = models?.get(modelKey);
      if (flyerModel) {
        const g = placeModel(flyerModel, i < 5 ? 0.15 : 0.07);
        g.position.copy(anchor).add(new THREE.Vector3(0, 0.7, 0));
        this.group.add(g);
        const dummy = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01));
        this.butterflies.push({ group: g, wingL: dummy, wingR: dummy, anchor, phase: this.rnd() * 20, kind: i < 5 ? "butterfly" : "bee", visibleTime: 0 });
        continue;
      }
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        map: wingTex, color: tints[i % tints.length], alphaTest: 0.35,
        side: THREE.DoubleSide, roughness: 0.7,
      });
      const wingGeo = new THREE.PlaneGeometry(0.17, 0.15);
      wingGeo.translate(0.085, 0, 0);
      const wingR = new THREE.Mesh(wingGeo, mat);
      wingR.rotation.x = -Math.PI / 2;
      const wingL = new THREE.Mesh(wingGeo, mat);
      wingL.rotation.x = -Math.PI / 2;
      wingL.scale.x = -1;
      const bodyB = capsule(0.012, 0.09, furMaterial("#3a3226", 0.8));
      bodyB.rotation.x = Math.PI / 2;
      g.add(wingR, wingL, bodyB);
      g.position.copy(anchor).add(new THREE.Vector3(0, 0.7, 0));
      this.group.add(g);
      this.butterflies.push({ group: g, wingL, wingR, anchor, phase: this.rnd() * 20, kind: i < 5 ? "butterfly" : "bee", visibleTime: 0 });
    }
    // Dragonflies over the water edge.
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const bodyD = capsule(0.014, 0.16, furMaterial(i % 2 ? "#2e7a8a" : "#3a6ea8", 0.4));
      bodyD.rotation.x = Math.PI / 2;
      g.add(bodyD);
      const wingMat = new THREE.MeshStandardMaterial({
        color: "#dfeef2", transparent: true, opacity: 0.4, side: THREE.DoubleSide, roughness: 0.2, depthWrite: false,
      });
      for (const [sx, sz] of [[-1, 0.03], [1, 0.03], [-1, -0.035], [1, -0.035]] as const) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.035), wingMat);
        w.position.set(sx * 0.085, 0.012, sz);
        w.rotation.x = -Math.PI / 2;
        w.rotation.z = sx * 0.25;
        g.add(w);
      }
      const anchor = new THREE.Vector3(-28 + this.rnd() * 62, 0.55 + this.rnd() * 0.5, -30 - this.rnd() * 16);
      g.position.copy(anchor);
      this.group.add(g);
      this.dragonflies.push({ group: g, anchor, phase: this.rnd() * 20, dart: anchor.clone(), timer: this.rnd() * 2, visibleTime: 0 });
    }
    // Fish schools cruising under the surface (V2.2.1): real downloaded
    // fish models with a vertex-bend tail swim, over a soft contact
    // shadow, holding at underwater structures and leaping at dawn/dusk.
    const fishKeys = [
      "fish-common-carp", "fish-largemouth-bass", "fish-rainbow-trout",
      "fish-koi-fish", "fish-sardine-fish", "fish-goldfish",
    ];
    for (let i = 0; i < 18; i++) {
      const group = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(0.5, 0);
      shape.quadraticCurveTo(0.15, 0.16, -0.3, 0.1);
      shape.lineTo(-0.55, 0.24);
      shape.lineTo(-0.45, 0);
      shape.lineTo(-0.55, -0.24);
      shape.lineTo(-0.3, -0.1);
      shape.quadraticCurveTo(0.15, -0.16, 0.5, 0);
      const shadow = new THREE.Mesh(
        new THREE.ShapeGeometry(shape),
        new THREE.MeshBasicMaterial({ color: "#16303a", transparent: true, opacity: 0.2, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -0.22;
      shadow.renderOrder = 2;
      group.add(shadow);
      let bend: { uTime: { value: number }; uAmp: { value: number } } | null = null;
      const model = models?.get(fishKeys[i % fishKeys.length]!);
      if (model) {
        const bounds = modelBounds(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const inner = model.clone(true);
        const uniforms = { uTime: { value: this.rnd() * 20 }, uAmp: { value: 0.07 } };
        inner.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = false;
          mesh.renderOrder = 2;
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.roughness = 0.38;
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = uniforms.uTime;
            shader.uniforms.uAmp = uniforms.uAmp;
            shader.vertexShader = shader.vertexShader
              .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uAmp;")
              .replace(
                "#include <begin_vertex>",
                `#include <begin_vertex>
                {
                  float tailFac = smoothstep(0.55, -0.95, position.z);
                  transformed.x += sin(uTime * 7.5 - position.z * 2.6) * uAmp * tailFac;
                  transformed.y += sin(uTime * 7.5 - position.z * 2.6 + 1.2) * uAmp * 0.18 * tailFac;
                }`,
              );
          };
          mat.customProgramCacheKey = () => "school-fish-bend";
          mesh.material = mat;
        });
        bend = uniforms;
        const length = 0.46 + this.rnd() * 0.34;
        const scale = length / Math.max(0.001, size.z);
        inner.scale.setScalar(scale);
        inner.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        group.add(inner);
      }
      this.group.add(group);
      const school = i % FISH_SCHOOL_HOMES.length;
      const home = FISH_SCHOOL_HOMES[school]!;
      const surfaceY = home.structureId === "pool-plunge" ? 0.55 : 0.04;
      this.fishShadows.push({
        group, shadow, center: new THREE.Vector3(home.x, surfaceY - 0.36, home.z),
        radius: 1.6 + this.rnd() * 2.8,
        angle: this.rnd() * Math.PI * 2, speed: (0.14 + this.rnd() * 0.16) * (school % 2 ? -1 : 1),
        leapT: -1 - this.rnd() * 14, school,
        offset: new THREE.Vector3((this.rnd() - 0.5) * 3, 0, (this.rnd() - 0.5) * 2.2),
        surfaceY, visibleTime: 0, bend,
      });
    }
    // Duck wake rings.
    {
      const geo = new THREE.RingGeometry(0.32, 0.42, 28);
      geo.rotateX(-Math.PI / 2);
      for (let i = 0; i < 26; i++) {
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: "#e8f4f0", transparent: true, opacity: 0, depthWrite: false,
        }));
        mesh.visible = false;
        mesh.renderOrder = 4;
        this.group.add(mesh);
        this.wakes.push({ mesh, t: 0, active: false });
      }
    }
  }

  setEnvironment(season: Season, timeOfDay: TimeOfDay, weather: Weather) {
    const changed = season !== this.env.season || timeOfDay !== this.env.timeOfDay || weather !== this.env.weather;
    this.env = { season, timeOfDay, weather };
    if (!changed) return;
    // Seasonal residents reappear at their posts when conditions suit them.
    for (const a of this.agents) {
      if ((a.kind === "turtle" || a.kind === "fox" || a.kind === "heron" || a.kind === "owl")
        && this.isActive(a) && a.state === "hidden") {
        a.group.position.copy(a.home);
        a.group.visible = true;
        a.state = "idle";
        a.timer = 2;
        a.cooldown = 3;
      }
    }
    if (timeOfDay === "morning" || timeOfDay === "dusk") this.flockTimer = Math.min(this.flockTimer, 5);
  }

  private isActive(a: Agent): boolean {
    const { season, timeOfDay, weather } = this.env;
    switch (a.kind) {
      case "heron": return season !== "winter";
      case "turtle": return season !== "winter" && timeOfDay !== "night" && weather !== "rain";
      case "fox": return timeOfDay === "dusk" || timeOfDay === "night" || timeOfDay === "morning"
        || season === "autumn" || season === "winter";
      case "owl": return true;
      case "frog": return season !== "winter";
      case "duck": return !(season === "winter" && weather === "rain");
      default: return true;
    }
  }

  /** Cast landing: nearby fish shadows gather toward the bobber. */
  attractFish(pos: THREE.Vector3) {
    this.fishAttract = { pos: pos.clone(), until: this.elapsed + 26 };
    for (const f of this.fishShadows) {
      if (f.center.distanceTo(pos) > 34) continue;
      f.center.lerp(new THREE.Vector3(pos.x, pos.y - 0.36, pos.z), 0.55);
    }
  }

  /** 0..1 fish activity near a point: school density x season/time/weather. */
  fishActivityAt(pos: THREE.Vector3): number {
    const { season, timeOfDay, weather } = this.env;
    let near = 0;
    for (const f of this.fishShadows) {
      const d = Math.hypot(f.group.position.x - pos.x, f.group.position.z - pos.z);
      if (d < 13) near += 1 - d / 13;
    }
    const seasonK = { spring: 1.12, summer: 1.0, autumn: 1.08, winter: 0.55 }[season];
    const timeK = { morning: 1.18, noon: 0.72, dusk: 1.28, night: 0.92 }[timeOfDay];
    const weatherK = weather === "rain" ? 1.16 : weather === "fog" ? 1.05 : weather === "cloudy" ? 1.04 : 1;
    return THREE.MathUtils.clamp((0.35 + near * 0.24) * seasonK * timeK * weatherK, 0.12, 1.45);
  }

  setQualityTier(tier: 0 | 1 | 2) {
    this.qualityTier = tier;
  }

  /** Verification staging: place one animal in front of a debug camera
   *  pose, calm and observable, without changing its home/behaviour. */
  debugStage(kind: Kind, x: number, z: number, heading: number) {
    const agent = this.agents.find((a) => a.kind === kind && (kind !== "deer" || a.role === "adult"))
      ?? this.agents.find((a) => a.kind === kind);
    if (!agent) return null;
    const y = kind === "duck" || kind === "heron"
      ? -0.04
      : this.hooks.terrainHeight(x, z);
    agent.group.position.set(x, y, z);
    agent.group.visible = true;
    agent.group.rotation.set(0, heading, 0);
    agent.heading = heading;
    agent.state = "wander";
    agent.timer = 9;
    agent.cooldown = 9;
    agent.visible = false;
    agent.visibleTime = 0;
    agent.lastX = x;
    agent.lastZ = z;
    agent.speedEst = 0;
    return { kind, x, y, z, heading };
  }

  /** Verification staging: gather the nearest schools at a point. */
  debugFishAt(x: number, z: number) {
    this.fishAttract = { pos: new THREE.Vector3(x, 0.04, z), until: this.elapsed + 30 };
    this.fishShadows.forEach((f, i) => {
      if (i < 8) {
        f.center.set(x + (i % 4 - 1.5) * 1.4, f.surfaceY - 0.36, z + Math.floor(i / 4) * 1.6 - 0.8);
        f.radius = 1.1 + (i % 3) * 0.5;
      }
    });
    return { x, z, fish: this.fishShadows.length };
  }

  getDebugState() {
    return {
      env: { ...this.env },
      agents: this.agents.map((a) => ({
        kind: a.kind, role: a.role, state: a.state, groupVisible: a.group.visible,
        visible: a.visible,
        visibleTime: Math.round(a.visibleTime * 100) / 100,
        x: Math.round(a.group.position.x * 10) / 10,
        y: Math.round(a.group.position.y * 10) / 10,
        z: Math.round(a.group.position.z * 10) / 10,
        heading: Math.round(a.heading * 100) / 100,
        speed: Math.round(a.speedEst * 100) / 100,
        gaitAmp: a.gait ? Math.round(a.gait.uGaitAmp.value * 1000) / 1000 : 0,
        gaitPhase: Math.round(a.gaitPhase * 100) / 100,
      })),
      fishNear: this.fishShadows.length,
      fish: this.fishShadows.slice(0, 8).map((f) => ({
        x: Math.round(f.group.position.x * 10) / 10,
        y: Math.round(f.group.position.y * 10) / 10,
        z: Math.round(f.group.position.z * 10) / 10,
        school: f.school,
        bendAmp: f.bend ? Math.round(f.bend.uAmp.value * 1000) / 1000 : 0,
        visible: f.group.visible,
      })),
      lastObservation: this.lastObservation,
      observationCount: this.observationCount,
    };
  }

  /**
   * Observation prompts and dex unlocks fire ONLY after the animal has
   * been continuously inside the frustum with clear line of sight for
   * ~0.5s (visibleTime). Distance alone never triggers anything — that
   * was the V2.1.0 "deer prompt but no deer" bug.
   */
  private observePassive(ecoId: string, text: string, pos: THREE.Vector3, visibleTime: number) {
    if (visibleTime < 0.5) return;
    const until = this.ecoCooldowns.get(ecoId) ?? 0;
    if (this.elapsed < until) return;
    this.ecoCooldowns.set(ecoId, this.elapsed + 55);
    this.lastObservation = { ecoId, text, at: this.elapsed, x: pos.x, z: pos.z };
    this.observationCount++;
    this.hooks.onObserve(text, ecoId, pos.clone());
  }

  /** Click / crosshair startle. Returns the animal position if one reacted. */
  raycastStartle(raycaster: THREE.Raycaster): THREE.Vector3 | null {
    const hits = raycaster.intersectObjects(this.hitMeshes, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj && !obj.userData.agent) obj = obj.parent;
      if (obj) {
        const agent = obj.userData.agent as Agent;
        if (agent.state !== "flee" && agent.state !== "hidden" && hit.distance < 34) {
          // A click / crosshair hit is by definition on screen; world3d
          // additionally rejects hits occluded by terrain or trees.
          agent.visible = true;
          agent.visibleTime = Math.max(agent.visibleTime, 0.5);
          this.startle(agent, true);
          return agent.group.position.clone();
        }
      }
    }
    return null;
  }

  private startle(a: Agent, seen = false) {
    if (a.state === "flee" || a.state === "hidden" || !a.group.visible) return;
    a.state = "flee";
    a.timer = 0;
    a.flock = false;
    if (seen && a.visibleTime >= 0.5) {
      const texts = OBSERVE[a.kind];
      this.observePassive(
        a.kind, texts[Math.floor(this.rnd() * texts.length)]!,
        a.group.position, a.visibleTime,
      );
    }
    if (a.kind === "frog" || a.kind === "turtle") this.hooks.onSplash(a.group.position.clone(), false);
    // Herd / flock animals react together.
    if (a.kind === "deer" || a.kind === "bird") {
      for (const other of this.agents) {
        if (other !== a && other.kind === a.kind && other.state !== "flee" && other.state !== "hidden") {
          other.state = "flee";
          other.timer = -0.12 - this.rnd() * 0.25;
          other.flock = a.kind === "bird";
        }
      }
    }
  }

  private launchFlock() {
    let launched = false;
    for (const a of this.agents) {
      if (a.kind !== "bird" || a.state === "flee" || a.state === "hidden") continue;
      a.state = "flee";
      a.timer = -this.rnd() * 0.5;
      a.flock = true;
      launched = true;
    }
    // No prompt here: the flock is only recorded once a bird has been
    // continuously visible while flying (see the flee check in update).
    void launched;
  }

  update(dt: number, t: number, player: THREE.Vector3) {
    this.elapsed += dt;
    // Line-of-sight checks are raycasts: run them at ~8Hz, not per frame.
    this.visibilityTimer -= dt;
    this.visibilityTick = this.visibilityTimer <= 0;
    if (this.visibilityTick) this.visibilityTimer = 0.12;
    const h = this.hooks.terrainHeight;
    const { season, timeOfDay, weather } = this.env;
    // Dawn/dusk flock flights around the lake (not only when startled).
    this.flockTimer -= dt;
    if (this.flockTimer <= 0) {
      this.flockTimer = timeOfDay === "morning" || timeOfDay === "dusk" ? 34 + this.rnd() * 26 : 75 + this.rnd() * 50;
      if (weather !== "rain" && timeOfDay !== "night" && season !== "winter") this.launchFlock();
    }
    for (const a of this.agents) {
      a.cooldown = Math.max(0, a.cooldown - dt);
      const pos = a.group.position;
      // Gait follows actual ground speed (measured, not assumed).
      if (dt > 0) {
        const instSpeed = Math.hypot(pos.x - a.lastX, pos.z - a.lastZ) / dt;
        a.speedEst += (Math.min(instSpeed, 9) - a.speedEst) * Math.min(1, dt * 7);
      }
      a.lastX = pos.x;
      a.lastZ = pos.z;
      if (a.gait) {
        const moving = a.state !== "hidden" && a.speedEst > 0.08;
        a.gaitPhase += dt * (moving ? 2.2 + a.speedEst * 2.35 : 0);
        const ampTarget = moving
          ? THREE.MathUtils.clamp(0.035 + a.speedEst * 0.032, 0, 0.21)
          : 0;
        a.gait.uGaitPhase.value = a.gaitPhase;
        a.gait.uGaitAmp.value += (ampTarget - a.gait.uGaitAmp.value) * Math.min(1, dt * 6);
      }
      const distToPlayer = Math.hypot(pos.x - player.x, pos.z - player.z);
      // Distance culling (V2.2.3): downloaded animals are ~7k tris
      // each; beyond the cull radius they are fog-hidden anyway, so
      // skip both rendering and behaviour until the player nears.
      const smallKind = a.kind === "bird" || a.kind === "frog"
        || a.kind === "squirrel" || a.kind === "turtle";
      // V2.2.4: tighter cull radii per tier (animals are ~7.2k tris).
      const cullDist = (smallKind
        ? (this.qualityTier === 2 ? 42 : this.qualityTier === 1 ? 34 : 26)
        : (this.qualityTier === 2 ? 66 : this.qualityTier === 1 ? 56 : 44)) * this.cullScale;
      if (distToPlayer > cullDist && a.state !== "hidden") {
        a.group.visible = false;
        a.visible = false;
        a.visibleTime = 0;
        continue;
      }
      const active = this.isActive(a);
      if (!active && a.state !== "flee") {
        a.group.visible = false;
        continue;
      }
      if (active && a.state !== "hidden") a.group.visible = true;
      // Visibility: frustum + unoccluded raycast + reasonable distance,
      // sustained for ~0.5s before any prompt or dex unlock.
      if (this.visibilityTick) {
        const centre = pos.clone();
        centre.y += a.height * 0.55;
        a.visible = a.group.visible && a.state !== "hidden"
          && distToPlayer < a.observeMaxDist
          && this.hooks.isVisible(centre, a.observeMaxDist);
        a.visibleTime = a.visible ? a.visibleTime + 0.12 : 0;
      }
      if (a.group.visible && a.state !== "hidden" && a.visibleTime >= 0.5) {
        if (a.state === "flee") {
          const text = a.kind === "bird" && a.flock
            ? "鸟群成群飞起，绕着湖面盘旋"
            : OBSERVE[a.kind][0]!;
          this.observePassive(a.kind, text, pos, a.visibleTime);
        } else {
          this.observePassive(a.kind, CALM_OBSERVE[a.kind], pos, a.visibleTime);
        }
      }
      let radius = a.startleRadius;
      if (a.kind === "deer" && timeOfDay === "night") radius *= 1.45;
      if (a.kind === "deer" && timeOfDay === "noon") radius *= 0.82;
      if (a.kind === "owl" && timeOfDay !== "night" && timeOfDay !== "dusk") radius = 3.2;
      if (a.kind === "bird" && weather === "rain") radius *= 0.55;
      if (a.state !== "flee" && a.state !== "hidden" && a.cooldown <= 0 && distToPlayer < radius) {
        // Freeze/alert first: an unseen animal does not bolt (and never
        // prompts) until the player has had a chance to actually see it,
        // unless the player is almost on top of it.
        if (a.visibleTime >= 0.24 || distToPlayer < Math.min(4.2, radius * 0.5)) {
          this.startle(a, a.visibleTime >= 0.5);
        }
      }
      a.timer -= dt;
      const away = Math.atan2(pos.x - player.x, pos.z - player.z);

      switch (a.kind) {
        case "deer": this.updateDeer(a, dt, t, away, h); break;
        case "rabbit": this.updateRabbit(a, dt, t, away, h); break;
        case "squirrel": this.updateSquirrel(a, dt, t, h); break;
        case "bird": this.updateBird(a, dt, t, away); break;
        case "heron": this.updateHeron(a, dt, t, away, h); break;
        case "duck": this.updateDuck(a, dt, t, away); break;
        case "frog": this.updateFrog(a, dt, t); break;
        case "turtle": this.updateTurtle(a, dt, t); break;
        case "fox": this.updateFox(a, dt, t, away, h); break;
        case "owl": this.updateOwl(a, dt, t); break;
      }
    }
    // Duck wakes fade and expand.
    for (const wake of this.wakes) {
      if (!wake.active) continue;
      wake.t += dt;
      const k = wake.t / 1.7;
      if (k >= 1) { wake.active = false; wake.mesh.visible = false; continue; }
      const scale = 0.7 + k * 2.6;
      wake.mesh.scale.set(scale, 1, scale * 1.45);
      (wake.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.42;
    }
    // Butterflies / bees: only in suitable season, weather and daylight.
    for (const b of this.butterflies) {
      const nearPlayer = Math.hypot(b.group.position.x - player.x, b.group.position.z - player.z)
        < (this.qualityTier === 2 ? 42 : this.qualityTier === 1 ? 34 : 26);
      const active = nearPlayer && weather !== "rain" && weather !== "fog" && timeOfDay !== "night"
        && (b.kind === "bee"
          ? (season === "spring" || season === "summer") && timeOfDay !== "dusk"
          : season !== "winter" && (season !== "autumn" || timeOfDay === "noon"));
      b.group.visible = active;
      if (!active) { b.visibleTime = 0; continue; }
      if (this.visibilityTick) {
        const seen = Math.hypot(b.group.position.x - player.x, b.group.position.z - player.z) < 9
          && this.hooks.isVisible(b.group.position, 9);
        b.visibleTime = seen ? b.visibleTime + 0.12 : 0;
      }
      this.observePassive(
        b.kind, b.kind === "bee" ? "蜜蜂在花丛间嗡嗡采蜜" : "蝴蝶绕着野花慢慢扇翅",
        b.group.position, b.visibleTime,
      );
      const p = b.phase + t * (b.kind === "bee" ? 0.95 : 0.55);
      const target = new THREE.Vector3(
        b.anchor.x + Math.sin(p * 1.3) * (b.kind === "bee" ? 1.7 : 2.6) + Math.sin(p * 3.1) * 0.5,
        b.anchor.y + 0.65 + Math.sin(t * 1.7 + b.phase) * 0.35,
        b.anchor.z + Math.cos(p * 1.1) * (b.kind === "bee" ? 1.7 : 2.6),
      );
      const prev = b.group.position.clone();
      b.group.position.lerp(target, Math.min(1, dt * (b.kind === "bee" ? 3.4 : 2.2)));
      const vel = b.group.position.clone().sub(prev);
      if (vel.lengthSq() > 1e-6) b.group.rotation.y = Math.atan2(vel.x, vel.z);
      const flap = Math.sin(t * 17 + b.phase * 3) * 0.95;
      if (b.wingR.parent) b.wingR.rotation.z = flap;
      else b.group.rotation.z = Math.sin(t * 13 + b.phase * 3) * 0.28;
      if (b.wingL.parent) b.wingL.rotation.z = -flap;
    }
    // Dragonflies: summer/autumn hover-dart, dipping to touch the water.
    for (const d of this.dragonflies) {
      const active = (season === "summer" || season === "autumn")
        && weather !== "rain" && timeOfDay !== "night"
        && Math.hypot(d.group.position.x - player.x, d.group.position.z - player.z)
          < (this.qualityTier === 0 ? 34 : 60);
      d.group.visible = active;
      if (!active) { d.visibleTime = 0; continue; }
      if (this.visibilityTick) {
        const seen = Math.hypot(d.group.position.x - player.x, d.group.position.z - player.z) < 11
          && this.hooks.isVisible(d.group.position, 11);
        d.visibleTime = seen ? d.visibleTime + 0.12 : 0;
      }
      this.observePassive("dragonfly", "蜻蜓贴着水面悬停，尾巴轻点水面", d.group.position, d.visibleTime);
      d.timer -= dt;
      if (d.timer <= 0) {
        d.timer = 0.7 + this.rnd() * 1.8;
        const dip = this.rnd() < 0.28;
        d.dart.set(
          d.anchor.x + (this.rnd() - 0.5) * 9,
          dip ? 0.1 : 0.4 + this.rnd() * 0.9,
          d.anchor.z + (this.rnd() - 0.5) * 7,
        );
        if (dip) this.hooks.onSplash(new THREE.Vector3(d.dart.x, 0.05, d.dart.z), false);
      }
      const prev = d.group.position.clone();
      d.group.position.lerp(d.dart, Math.min(1, dt * 5.5));
      d.group.position.y += Math.sin(t * 9 + d.phase) * 0.0016;
      const vel = d.group.position.clone().sub(prev);
      if (vel.lengthSq() > 1e-7) d.group.rotation.y = Math.atan2(vel.x, vel.z);
    }
    // Fish schools hold at underwater structures, gather to a nearby
    // bobber, and leap at dawn/dusk.
    for (let fi = 0; fi < this.fishShadows.length; fi++) {
      const f = this.fishShadows[fi]!;
      // Quality tiers trim the school, never the behaviour; far
      // schools are culled outright (real fish models, ~6.5k tris).
      const fishCull = (this.qualityTier === 2 ? 62 : this.qualityTier === 1 ? 52 : 40) * this.cullScale;
      f.group.visible = fi < (this.qualityTier === 2 ? (this.cullScale > 1 ? 18 : 14) : this.qualityTier === 1 ? 10 : 4)
        && Math.hypot(f.center.x - player.x, f.center.z - player.z) < fishCull;
      if (!f.group.visible) continue;
      const homeDef = FISH_SCHOOL_HOMES[f.school]!;
      const home = new THREE.Vector3(homeDef.x, f.surfaceY - 0.36, homeDef.z);
      const attracted = this.fishAttract && this.elapsed < this.fishAttract.until
        && f.center.distanceTo(this.fishAttract.pos) < 38;
      if (!attracted) f.center.lerp(home, Math.min(1, dt * 0.05));
      else f.center.lerp(
        new THREE.Vector3(this.fishAttract!.pos.x, this.fishAttract!.pos.y - 0.36, this.fishAttract!.pos.z),
        Math.min(1, dt * 0.22),
      );
      const speedK = season === "winter" ? 0.45 : timeOfDay === "noon" ? 0.7 : 1;
      f.angle += f.speed * speedK * dt;
      const x = f.center.x + f.offset.x + Math.cos(f.angle) * f.radius;
      const z = f.center.z + f.offset.z + Math.sin(f.angle) * f.radius * 0.7;
      f.leapT += dt;
      const leapEvery = timeOfDay === "morning" || timeOfDay === "dusk" ? 9 : 22;
      if (this.visibilityTick) {
        const seen = Math.hypot(x - player.x, z - player.z) < 26
          && this.hooks.isVisible(new THREE.Vector3(x, f.surfaceY + 0.12, z), 26);
        f.visibleTime = seen ? f.visibleTime + 0.12 : 0;
      }
      if (season !== "winter" && f.leapT > leapEvery + this.rnd() * 12) {
        f.leapT = 0;
        this.hooks.onSplash(new THREE.Vector3(x, f.surfaceY + 0.03, z), false);
        this.observePassive(
          "fish_school", "鱼影成群巡游，一条鱼跃出了水面",
          new THREE.Vector3(x, f.surfaceY, z), f.visibleTime,
        );
      }
      const leaping = f.leapT >= 0 && f.leapT < 0.75;
      const lift = leaping ? Math.sin((f.leapT / 0.75) * Math.PI) * 0.55 : 0;
      f.group.position.set(x, f.surfaceY - 0.36 + lift, z);
      const dirSign = Math.sign(f.speed) || 1;
      const heading = Math.atan2(
        -Math.sin(f.angle) * dirSign,
        Math.cos(f.angle) * 0.7 * dirSign,
      );
      f.group.rotation.y = heading;
      // Nose-up out of the water, nose-down on re-entry; gentle roll
      // and tail-bend amplitude follow swim speed.
      f.group.rotation.x = leaping
        ? THREE.MathUtils.lerp(-0.78, 0.72, f.leapT / 0.75)
        : Math.sin(t * 1.4 + f.angle * 3) * 0.05;
      f.group.rotation.z = Math.sin(t * 2.1 + f.angle * 2) * 0.07;
      if (f.bend) {
        f.bend.uTime.value += dt * (leaping ? 1.9 : 1);
        const ampTarget = leaping ? 0.15 : 0.055 + Math.abs(f.speed) * 0.16;
        f.bend.uAmp.value += (ampTarget - f.bend.uAmp.value) * Math.min(1, dt * 5);
      }
      (f.shadow.material as THREE.MeshBasicMaterial).opacity =
        season === "winter" ? 0.12 : leaping ? 0.3 : 0.2;
      if (leaping && f.leapT > 0.68 && f.leapT - dt <= 0.68) {
        this.hooks.onSplash(new THREE.Vector3(x, f.surfaceY + 0.03, z), true);
      }
    }
  }

  private moveGround(a: Agent, dt: number, speed: number, h: (x: number, z: number) => number, hop = 0) {
    const pos = a.group.position;
    // Steer around trees/rocks/props and never into deep water: try the
    // desired heading, then progressively wider detours.
    if (a.kind !== "squirrel") {
      const look = Math.max(0.9, speed * 0.42);
      for (const off of [0, 0.55, -0.55, 1.1, -1.1, 1.8, -1.8]) {
        const cand = a.heading + off;
        const nx = pos.x + Math.sin(cand) * look;
        const nz = pos.z + Math.cos(cand) * look;
        if (!this.hooks.isBlocked(nx, nz)) { a.heading = cand; break; }
      }
    }
    pos.x += Math.sin(a.heading) * speed * dt;
    pos.z += Math.cos(a.heading) * speed * dt;
    pos.x = THREE.MathUtils.clamp(pos.x, -102, 102);
    pos.z = THREE.MathUtils.clamp(pos.z, -24, 100);
    const bounce = hop > 0 ? Math.abs(Math.sin(a.phase)) * hop : 0;
    pos.y = h(pos.x, pos.z) + bounce;
    a.group.rotation.y = a.heading;
  }

  private updateDeer(a: Agent, dt: number, t: number, away: number, h: (x: number, z: number) => number) {
    const neck = a.parts.neck;
    const legs = [a.parts.leg0, a.parts.leg1, a.parts.leg2, a.parts.leg3].filter((l): l is THREE.Object3D => Boolean(l));
    if (a.state === "flee") {
      a.heading += THREE.MathUtils.clamp(THREE.MathUtils.euclideanModulo(away - a.heading + Math.PI, Math.PI * 2) - Math.PI, -dt * 3, dt * 3);
      a.phase += dt * 11;
      this.moveGround(a, dt, 6.4, h, 0.16);
      if (neck) neck.rotation.x = -0.25; else a.group.rotation.x = Math.sin(a.phase) * 0.09;
      legs.forEach((leg, i) => {
        const swing = Math.sin(a.phase + (i % 2) * Math.PI + (i > 1 ? 0.7 : 0)) * 0.75;
        leg.rotation.x = swing;
        (leg.userData.knee as THREE.Object3D).rotation.x = Math.max(0, -Math.cos(a.phase + (i % 2) * Math.PI)) * 0.9;
      });
      if (a.timer < -3.4) { a.state = "return"; a.timer = 6; }
      return;
    }
    if (a.state === "return") {
      const toHome = Math.atan2(a.home.x - a.group.position.x, a.home.z - a.group.position.z);
      a.heading += THREE.MathUtils.clamp(THREE.MathUtils.euclideanModulo(toHome - a.heading + Math.PI, Math.PI * 2) - Math.PI, -dt * 2, dt * 2);
      a.phase += dt * 5.5;
      this.moveGround(a, dt, 1.7, h, 0.03);
      legs.forEach((leg, i) => { leg.rotation.x = Math.sin(a.phase + (i % 2) * Math.PI + (i > 1 ? 0.5 : 0)) * 0.4; });
      if (neck) neck.rotation.x = 0.1; else a.group.rotation.x = Math.sin(a.phase) * 0.04;
      if (a.group.position.distanceTo(a.home) < 1.6 || a.timer < 0) {
        a.state = "idle"; a.timer = 2 + this.rnd() * 3; a.cooldown = 7;
        legs.forEach((leg) => { leg.rotation.x = 0; });
      }
      return;
    }
    // Graze in turns: one adult stays alert while the others feed;
    // the fawn keeps close to its mother. Noon = rest in the shade.
    const mother = this.agents.find((x) => x.kind === "deer" && x.role === "mother");
    if (a.role === "fawn" && mother && mother.state !== "flee") {
      const dx = mother.group.position.x - a.group.position.x;
      const dz = mother.group.position.z - a.group.position.z;
      if (Math.hypot(dx, dz) > 2.1) {
        a.heading = Math.atan2(dx, dz);
        a.phase += dt * 8;
        this.moveGround(a, dt, 1.55, h, 0.06);
        a.group.rotation.x = Math.sin(a.phase) * 0.07;
        return;
      }
    }
    const alertTurn = Math.floor(t / 6 + a.phase) % 3 === 0 && a.role === "adult";
    const graze = alertTurn || this.env.timeOfDay === "night"
      ? 0.08
      : (Math.sin(t * 0.32 + a.phase) + 1) / 2;
    if (neck) neck.rotation.x = THREE.MathUtils.lerp(-0.08, 0.92, Math.pow(graze, 1.6));
    else a.group.rotation.x = Math.pow(graze, 1.6) * 0.16;
    if (a.parts.tail) a.parts.tail.rotation.z = Math.sin(t * 2.6 + a.phase) * (graze < 0.3 ? 0.7 : 0.18);
    if (a.timer < 0) {
      a.timer = 2.5 + this.rnd() * 4;
      a.heading += (this.rnd() - 0.5) * 1.6;
      const wanderChance = this.env.timeOfDay === "noon" ? 0.18
        : this.env.timeOfDay === "morning" || this.env.timeOfDay === "dusk" ? 0.68 : 0.42;
      a.state = this.rnd() < wanderChance ? "wander" : "idle";
      // Keep the herd together around the clearing.
      if (Math.hypot(a.group.position.x - 41.5, a.group.position.z - 29) > 9.5) {
        a.heading = Math.atan2(41.5 - a.group.position.x, 29 - a.group.position.z);
      }
    }
    if (a.state === "wander") {
      a.phase += dt * 5;
      this.moveGround(a, dt, 0.75, h, 0.015);
      legs.forEach((leg, i) => { leg.rotation.x = Math.sin(a.phase + (i % 2) * Math.PI + (i > 1 ? 0.5 : 0)) * 0.36; });
      if (neck) neck.rotation.x = 0.05; else a.group.rotation.x = Math.sin(a.phase) * 0.035;
    } else {
      legs.forEach((leg) => { leg.rotation.x *= 0.9; });
      a.group.position.y = h(a.group.position.x, a.group.position.z);
    }
  }

  private updateRabbit(a: Agent, dt: number, t: number, away: number, h: (x: number, z: number) => number) {
    const head = a.parts.head;
    if (a.state === "flee") {
      // Bolt for the burrow mouth, not just away from the player.
      const toBurrow = Math.atan2(a.target.x - a.group.position.x, a.target.z - a.group.position.z);
      a.heading = toBurrow + Math.sin(t * 5 + a.phase) * 0.22;
      void away;
      a.phase += dt * 13;
      this.moveGround(a, dt, 4.6, h, 0.3);
      if (Math.hypot(a.target.x - a.group.position.x, a.target.z - a.group.position.z) < 0.7 && a.timer < -0.5) {
        a.state = "hidden"; a.timer = 3.5; a.group.visible = false;
        return;
      }
      a.group.rotation.x = Math.sin(a.phase) * 0.28;
      if (a.parts.ear0) a.parts.ear0.rotation.x = 0.85;
      if (a.parts.ear1) a.parts.ear1.rotation.x = 0.85;
      if (a.timer < -2.2) {
        a.state = "hidden"; a.timer = 3.5; a.group.visible = false;
      }
      return;
    }
    if (a.state === "hidden") {
      if (a.timer < 0) {
        a.group.position.copy(a.home);
        a.group.visible = true;
        a.state = "idle"; a.timer = 2; a.cooldown = 6;
        a.group.rotation.x = 0;
        if (a.parts.ear0) a.parts.ear0.rotation.x = 0;
        if (a.parts.ear1) a.parts.ear1.rotation.x = 0;
      }
      return;
    }
    // Nibble grass, sit up alert, short hops.
    const alert = Math.sin(t * 0.45 + a.phase) > 0.55;
    if (head) head.rotation.x = alert ? -0.42 : 0.5 + Math.sin(t * 7 + a.phase) * 0.09;
    if (a.parts.ear0) a.parts.ear0.rotation.x = alert ? -0.1 : 0.35;
    if (a.parts.ear1) a.parts.ear1.rotation.x = alert ? -0.1 : 0.35;
    if (a.timer < 0) {
      a.timer = 1.6 + this.rnd() * 3;
      a.state = this.rnd() < 0.5 ? "wander" : "idle";
      a.heading += (this.rnd() - 0.5) * 2.2;
    }
    if (a.state === "wander") {
      a.phase += dt * 9;
      this.moveGround(a, dt, 1.15, h, 0.17);
      a.group.rotation.x = Math.sin(a.phase) * 0.2;
    } else {
      a.group.rotation.x *= 0.9;
      a.group.position.y = h(a.group.position.x, a.group.position.z);
    }
  }

  private updateSquirrel(a: Agent, dt: number, t: number, h: (x: number, z: number) => number) {
    const tree = a.target;
    const pos = a.group.position;
    if (a.parts.tail) a.parts.tail.rotation.x = Math.sin(t * 3.2 + a.phase) * 0.14;
    if (a.state === "flee") {
      // Dash to the trunk and spiral up.
      const toTree = Math.atan2(tree.x - pos.x, tree.z - pos.z);
      const dist = Math.hypot(tree.x - pos.x, tree.z - pos.z);
      if (dist > 0.55) {
        a.heading = toTree;
        a.phase += dt * 16;
        this.moveGround(a, dt, 3.6, h, 0.07);
        a.group.rotation.x = 0;
      } else {
        a.phase += dt * 7;
        const ang = a.phase * 0.9;
        pos.x = tree.x + Math.sin(ang) * 0.42;
        pos.z = tree.z + Math.cos(ang) * 0.42;
        pos.y = Math.min(h(tree.x, tree.z) + 4.6, pos.y + dt * 2.4);
        a.group.rotation.y = ang + Math.PI / 2;
        a.group.rotation.x = -0.5;
      }
      if (a.timer < -3.6) { a.state = "hidden"; a.timer = 4; a.group.visible = false; }
      return;
    }
    if (a.state === "hidden") {
      if (a.timer < 0) {
        pos.copy(a.home);
        a.group.visible = true;
        a.group.rotation.x = 0;
        a.state = "idle"; a.timer = 2.5; a.cooldown = 6;
      }
      return;
    }
    // Autumn: carry a pine cone, dig, bury it, pat the soil down.
    if (a.parts.nut) a.parts.nut.visible = this.env.season === "autumn" || this.env.season === "summer";
    if (this.env.season === "autumn" && a.state === "idle") {
      const dig = Math.sin(t * 7 + a.phase);
      a.group.rotation.x = 0.42 + dig * 0.16;
      a.group.position.y = h(pos.x, pos.z) + Math.abs(dig) * 0.025;
      if (a.parts.nut) a.parts.nut.visible = Math.sin(t * 0.45 + a.phase) > -0.25;
      if (a.timer < 0) {
        a.timer = 2 + this.rnd() * 2.5;
        a.state = "wander";
        a.heading = this.rnd() * Math.PI * 2;
      }
      return;
    }
    // Sit up nibbling a nut, dart a few hops, freeze.
    const sit = Math.sin(t * 0.5 + a.phase) > -0.1;
    a.group.rotation.x = sit ? -0.55 : 0;
    if (a.parts.head) a.parts.head.rotation.x = sit ? 0.35 + Math.sin(t * 11 + a.phase) * 0.08 : 0;
    if (a.timer < 0) {
      a.timer = 1.4 + this.rnd() * 2.6;
      a.state = this.rnd() < 0.45 ? "wander" : "idle";
      a.heading = this.rnd() * Math.PI * 2;
    }
    if (a.state === "wander") {
      a.phase += dt * 15;
      this.moveGround(a, dt, 1.7, h, 0.06);
      // Stay near its tree.
      if (Math.hypot(pos.x - tree.x, pos.z - tree.z) > 5) a.heading = Math.atan2(tree.x - pos.x, tree.z - pos.z);
    } else {
      pos.y = h(pos.x, pos.z);
    }
  }

  private updateBird(a: Agent, dt: number, t: number, away: number) {
    const wingL = a.parts.wing0;
    const wingR = a.parts.wing1;
    if (a.state === "flee" || a.state === "return") {
      a.phase += dt * 16;
      const flap = Math.sin(a.phase) * 0.95;
      if (wingL) wingL.rotation.z = -flap - 0.1;
      if (wingR) wingR.rotation.z = flap + 0.1;
      const pos = a.group.position;
      if (a.state === "flee") {
        if (a.flock) {
          // Circle the lake as a flock before returning to the branches.
          const cx = 8, cz = -52;
          const ang = Math.atan2(pos.x - cx, pos.z - cz) + dt * 0.34;
          const radius = 34 + Math.sin(a.phase) * 5;
          const tx = cx + Math.sin(ang) * radius;
          const tz = cz + Math.cos(ang) * radius * 0.72;
          a.heading = Math.atan2(tx - pos.x, tz - pos.z);
          pos.x += Math.sin(a.heading) * dt * 8.2;
          pos.z += Math.cos(a.heading) * dt * 8.2;
          pos.y += (13 + Math.sin(a.phase * 3) * 2 - pos.y) * Math.min(1, dt * 0.8);
          if (a.timer < -11) { a.state = "return"; a.flock = false; }
        } else {
          a.heading += dt * 0.55;
          pos.x += Math.sin(a.heading) * dt * 6.5;
          pos.z += Math.cos(a.heading) * dt * 6.5;
          pos.y += dt * (a.timer > -1.2 ? 2.2 : 0.2);
          if (a.timer < -4.2) { a.state = "return"; }
        }
      } else {
        const toHome = a.home.clone().sub(pos);
        const dist = toHome.length();
        if (dist < 0.35) {
          pos.copy(a.home);
          a.state = "idle"; a.timer = 2; a.cooldown = 6;
          if (wingL) wingL.rotation.z = 0.12; if (wingR) wingR.rotation.z = -0.12;
          return;
        }
        toHome.normalize();
        pos.addScaledVector(toHome, dt * Math.min(6, 1.5 + dist));
        a.heading = Math.atan2(toHome.x, toHome.z);
      }
      a.group.rotation.y = a.heading;
      a.group.rotation.z = Math.sin(t * 1.3 + a.phase) * 0.18;
      return;
    }
    // Perched: hop-turn, head tilts, tail flicks, preen.
    // Rain: huddle still under leaves. Night: roost asleep.
    if (this.env.weather === "rain" || this.env.timeOfDay === "night") {
      a.group.rotation.x = 0.16;
      if (a.parts.head) a.parts.head.rotation.set(0.42, 0, 0);
      return;
    }
    a.group.rotation.x = 0;
    if (wingL) wingL.rotation.z = 0.12;
    if (wingR) wingR.rotation.z = -0.12;
    a.group.rotation.z = 0;
    if (a.parts.head) a.parts.head.rotation.y = Math.sin(t * 1.8 + a.phase) * 0.65;
    if (a.parts.head) a.parts.head.rotation.x = Math.sin(t * 2.7 + a.phase * 2) > 0.72 ? 0.55 : 0;
    if (a.parts.tail) a.parts.tail.rotation.x = -0.28 + (Math.sin(t * 3.4 + a.phase) > 0.8 ? 0.35 : 0);
    if (a.timer < 0) {
      a.timer = 1.2 + this.rnd() * 2.4;
      a.heading += (this.rnd() - 0.5) * 2.4;
    }
    a.group.rotation.y += THREE.MathUtils.clamp(
      THREE.MathUtils.euclideanModulo(a.heading - a.group.rotation.y + Math.PI, Math.PI * 2) - Math.PI,
      -dt * 6, dt * 6,
    );
    void away;
  }

  private updateHeron(a: Agent, dt: number, t: number, away: number, h: (x: number, z: number) => number) {
    const wingL = a.parts.wing0;
    const wingR = a.parts.wing1;
    if (a.state === "flee" || a.state === "return") {
      if (wingL) wingL.visible = true;
      if (wingR) wingR.visible = true;
      a.phase += dt * 5.2;
      const flap = Math.sin(a.phase) * 0.62;
      if (wingL) wingL.rotation.z = -flap;
      if (wingR) wingR.rotation.z = flap;
      const pos = a.group.position;
      if (a.state === "flee") {
        a.heading += THREE.MathUtils.clamp(
          THREE.MathUtils.euclideanModulo(away + 2.4 - a.heading + Math.PI, Math.PI * 2) - Math.PI, -dt, dt,
        );
        pos.x += Math.sin(a.heading) * dt * 7.5;
        pos.z += Math.cos(a.heading) * dt * 7.5;
        pos.y = Math.min(5.5, pos.y + dt * 1.7);
        if (a.timer < -5) a.state = "return";
      } else {
        const toHome = a.home.clone().sub(pos);
        if (toHome.length() < 0.5) {
          pos.copy(a.home);
          a.state = "idle"; a.timer = 3; a.cooldown = 9;
          if (wingL) wingL.visible = false; if (wingR) wingR.visible = false;
          a.group.rotation.x = 0;
          return;
        }
        toHome.normalize();
        pos.addScaledVector(toHome, dt * 6);
        a.heading = Math.atan2(toHome.x, toHome.z);
      }
      a.group.rotation.y = a.heading;
      a.group.rotation.x = 0.22;
      return;
    }
    // Statue-still fishing pose, slow steps, head strikes at water.
    if (a.parts.head) a.parts.head.rotation.x = Math.sin(t * 0.4 + a.phase) > 0.86 ? 0.7 : Math.sin(t * 0.7 + a.phase) * 0.08;
    if (a.timer < 0) {
      a.timer = 3 + this.rnd() * 4;
      a.state = this.rnd() < 0.5 ? "wander" : "idle";
      a.heading += (this.rnd() - 0.5) * 1.4;
    }
    if (a.state === "wander") {
      const pos = a.group.position;
      const nx = pos.x + Math.sin(a.heading) * dt * 0.32;
      const nz = pos.z + Math.cos(a.heading) * dt * 0.32;
      if (Math.hypot(nx - a.home.x, nz - a.home.z) < 5.5 && this.hooks.isWater(nx, nz)) {
        pos.x = nx;
        pos.z = nz;
      } else {
        a.heading += 1.9;
      }
      pos.y = Math.max(-0.12, h(pos.x, pos.z));
      a.group.rotation.y = a.heading;
      a.group.rotation.z = Math.sin(t * 2.2 + a.phase) * 0.05;
    }
  }

  private updateDuck(a: Agent, dt: number, t: number, away: number) {
    const pos = a.group.position;
    pos.y = 0.02 + Math.sin(t * 1.6 + a.phase) * 0.025;
    a.group.rotation.z = Math.sin(t * 1.3 + a.phase) * 0.05;
    a.group.rotation.x = Math.sin(t * 1.1 + a.phase * 2) * 0.04;
    // Head dips under now and then.
    if (a.parts.head) a.parts.head.rotation.x = Math.sin(t * 0.36 + a.phase) > 0.8 ? 0.85 : Math.sin(t * 2 + a.phase) * 0.07;
    if (a.state === "flee") {
      a.heading += THREE.MathUtils.clamp(
        THREE.MathUtils.euclideanModulo(away - a.heading + Math.PI, Math.PI * 2) - Math.PI, -dt * 2.4, dt * 2.4,
      );
      pos.x += Math.sin(a.heading) * dt * 2.6;
      pos.z += Math.cos(a.heading) * dt * 2.6;
      if (a.timer < -2.6) { a.state = "return"; }
    } else if (a.state === "return") {
      const toHome = Math.atan2(a.home.x - pos.x, a.home.z - pos.z);
      a.heading += THREE.MathUtils.clamp(
        THREE.MathUtils.euclideanModulo(toHome - a.heading + Math.PI, Math.PI * 2) - Math.PI, -dt * 1.6, dt * 1.6,
      );
      pos.x += Math.sin(a.heading) * dt * 1.1;
      pos.z += Math.cos(a.heading) * dt * 1.1;
      if (Math.hypot(a.home.x - pos.x, a.home.z - pos.z) < 1.4) {
        a.state = "idle"; a.timer = 3; a.cooldown = 7;
      }
    } else {
      if (a.timer < 0) {
        a.timer = 3 + this.rnd() * 5;
        a.heading += (this.rnd() - 0.5) * 1.8;
      }
      pos.x += Math.sin(a.heading) * dt * 0.55;
      pos.z += Math.cos(a.heading) * dt * 0.55;
    }
    // Wake trail behind the swimming duck.
    a.wakeAt -= dt;
    if (a.wakeAt <= 0 && this.env.season !== "winter") {
      a.wakeAt = 0.55;
      const wake = this.wakes.find((w) => !w.active);
      if (wake) {
        wake.active = true;
        wake.t = 0;
        wake.mesh.position.set(pos.x - Math.sin(a.heading) * 0.42, 0.055, pos.z - Math.cos(a.heading) * 0.42);
        wake.mesh.rotation.y = a.heading;
        wake.mesh.visible = true;
      }
    }
    if (!this.hooks.isWater(pos.x, pos.z)) {
      // Turn back toward open water instead of swimming onto land.
      const toHome = Math.atan2(a.home.x - pos.x, a.home.z - pos.z);
      a.heading = toHome;
      pos.x += Math.sin(a.heading) * dt * 1.4;
      pos.z += Math.cos(a.heading) * dt * 1.4;
    }
    a.group.rotation.y = a.heading;
  }

  private updateFrog(a: Agent, dt: number, t: number) {
    const throat = a.parts.throat;
    const chorus = this.env.weather === "rain" || this.env.timeOfDay === "night"
      || this.env.timeOfDay === "dusk";
    const pulse = 1 + Math.max(0, Math.sin(t * (chorus ? 3.6 : 2.0) + a.phase)) * (chorus ? 0.55 : 0.3);
    if (throat) throat.scale.set(pulse, pulse, pulse);
    else a.group.scale.setScalar(1 + Math.max(0, Math.sin(t * (chorus ? 3.6 : 2.0) + a.phase)) * 0.035);
    if (a.state === "flee") {
      const k = THREE.MathUtils.clamp(-a.timer / 0.55, 0, 1);
      const pos = a.group.position;
      pos.x = a.home.x + Math.sin(a.heading) * k * 1.1;
      pos.z = a.home.z + Math.cos(a.heading) * k * 1.1;
      pos.y = a.home.y + Math.sin(k * Math.PI) * 0.42 - k * 0.1;
      a.group.rotation.x = -Math.sin(k * Math.PI) * 0.5;
      if (k >= 1) {
        a.state = "hidden"; a.timer = 5; a.group.visible = false;
        this.hooks.onSplash(pos.clone(), false);
      }
      return;
    }
    if (a.state === "hidden" && a.timer < 0) {
      a.group.position.copy(a.home);
      a.group.visible = true;
      a.group.rotation.x = 0;
      a.state = "idle"; a.timer = 2; a.cooldown = 6;
      return;
    }
    // Hop between lily pads now and then.
    if (a.state === "wander") {
      const k = THREE.MathUtils.clamp(1 - a.timer / 0.7, 0, 1);
      const pos = a.group.position;
      pos.lerpVectors(a.home, a.target, k);
      pos.y = a.home.y + Math.sin(k * Math.PI) * 0.34;
      a.group.rotation.y = Math.atan2(a.target.x - a.home.x, a.target.z - a.home.z);
      a.group.rotation.x = -Math.sin(k * Math.PI) * 0.42;
      if (k >= 1) {
        const oldHome = a.home.clone();
        a.home.copy(a.target);
        a.target.copy(oldHome);
        a.state = "idle";
        a.timer = chorus ? 3 + this.rnd() * 5 : 6 + this.rnd() * 8;
        a.group.rotation.x = 0;
        this.hooks.onSplash(pos.clone(), false);
      }
      return;
    }
    if (a.timer < 0 && a.state === "idle") {
      if (!a.target.lengthSq() || a.target.equals(a.home)) {
        a.target.copy(a.home).add(new THREE.Vector3(1.8, 0, -1.2));
      }
      a.state = "wander";
      a.timer = 0.7;
    }
    void dt;
  }

  private updateTurtle(a: Agent, dt: number, t: number) {
    const pos = a.group.position;
    if (a.state === "flee") {
      // Slide off the rock into the water and disappear.
      const toWater = Math.atan2(a.target.x - pos.x, a.target.z - pos.z);
      a.heading = toWater;
      pos.x += Math.sin(a.heading) * dt * 1.5;
      pos.z += Math.cos(a.heading) * dt * 1.5;
      pos.y = Math.max(-0.08, pos.y - dt * 0.55);
      a.group.rotation.y = a.heading;
      a.group.rotation.x = Math.sin(t * 9 + a.phase) * 0.08;
      if (a.timer < -1.5) {
        a.state = "hidden"; a.timer = 9; a.group.visible = false;
        this.hooks.onSplash(pos.clone(), false);
      }
      return;
    }
    if (a.state === "hidden") {
      if (a.timer < 0 && this.isActive(a)) {
        pos.copy(a.home);
        a.group.visible = true;
        a.group.rotation.x = 0;
        a.state = "idle"; a.timer = 3; a.cooldown = 8;
      }
      return;
    }
    // Basking: slow head turns, occasional shuffle on the rock.
    a.group.rotation.y = a.heading + Math.sin(t * 0.22 + a.phase) * 0.16;
    a.group.rotation.x = Math.sin(t * 0.8 + a.phase) * 0.018;
    if (a.parts.head) a.parts.head.rotation.y = Math.sin(t * 0.5 + a.phase) * 0.5;
  }

  private updateFox(a: Agent, dt: number, t: number, away: number, h: (x: number, z: number) => number) {
    const pos = a.group.position;
    if (a.state === "flee") {
      const toBush = Math.atan2(a.target.x - pos.x, a.target.z - pos.z);
      a.heading += THREE.MathUtils.clamp(
        THREE.MathUtils.euclideanModulo(toBush - a.heading + Math.PI, Math.PI * 2) - Math.PI, -dt * 3.4, dt * 3.4,
      );
      void away;
      a.phase += dt * 13;
      this.moveGround(a, dt, 5.6, h, 0.1);
      a.group.rotation.x = Math.sin(a.phase) * 0.08;
      if (Math.hypot(a.target.x - pos.x, a.target.z - pos.z) < 1.2 || a.timer < -3.2) {
        a.state = "hidden"; a.timer = 16; a.group.visible = false;
      }
      return;
    }
    if (a.state === "hidden") {
      if (a.timer < 0 && this.isActive(a)) {
        pos.copy(a.home);
        a.group.visible = true;
        a.state = "idle"; a.timer = 2; a.cooldown = 10;
      }
      return;
    }
    // Prowl the forest edge: walk, freeze, ears up, walk again.
    if (a.timer < 0) {
      a.timer = 2.2 + this.rnd() * 3.4;
      a.state = this.rnd() < 0.62 ? "wander" : "idle";
      a.heading += (this.rnd() - 0.5) * 1.5;
      if (Math.hypot(pos.x + 44, pos.z - 14) > 17) {
        a.heading = Math.atan2(-44 - pos.x, 14 - pos.z);
      }
    }
    if (a.state === "wander") {
      a.phase += dt * 7.5;
      this.moveGround(a, dt, 1.25, h, 0.025);
      a.group.rotation.x = Math.sin(a.phase) * 0.045;
    } else {
      a.group.rotation.y = a.heading + Math.sin(t * 0.7 + a.phase) * 0.34;
      a.group.rotation.x = -0.05;
      pos.y = h(pos.x, pos.z);
    }
  }

  private updateOwl(a: Agent, dt: number, t: number) {
    const pos = a.group.position;
    if (a.state === "flee" || a.state === "return") {
      const goal = a.state === "flee" ? a.target : a.home;
      const toGoal = goal.clone().sub(pos);
      if (toGoal.length() < 0.4 || a.timer < -6) {
        pos.copy(goal);
        if (a.state === "flee") { a.state = "return"; a.timer = 7; }
        else { a.state = "idle"; a.timer = 3; a.cooldown = 8; }
        a.group.rotation.x = 0;
        return;
      }
      toGoal.normalize();
      pos.addScaledVector(toGoal, dt * 5.2);
      pos.y += Math.sin(t * 7 + a.phase) * dt * 0.5;
      a.heading = Math.atan2(toGoal.x, toGoal.z);
      a.group.rotation.y = a.heading;
      a.group.rotation.z = Math.sin(t * 6.5 + a.phase) * 0.22;
      return;
    }
    // Perched: head-turn scanning at night, dozing by day.
    const night = this.env.timeOfDay === "night" || this.env.timeOfDay === "dusk";
    a.group.rotation.y = a.heading + (night ? Math.sin(t * 0.55 + a.phase) * 0.85 : Math.sin(t * 0.16 + a.phase) * 0.18);
    a.group.rotation.x = night ? Math.sin(t * 1.1 + a.phase) * 0.05 : 0.14;
    a.group.rotation.z = 0;
    pos.y = a.home.y + Math.sin(t * 1.4 + a.phase) * 0.012;
  }
}

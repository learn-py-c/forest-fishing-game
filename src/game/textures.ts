// Procedural canvas textures for the 3D forest. No external assets:
// every surface (bark, leaves, grass, wood, rock...) is painted at load
// with layered noise/strokes so the scene reads semi-realistic offline.

import * as THREE from "three";
import { platformBudget } from "./models";

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d")! };
}

function toTexture(c: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Platform anisotropy (V2.4.0): desktop 16x keeps bark/ground
  // crisp at grazing angles, mobile 4x, software GL 1x (CPU cost).
  tex.anisotropy = platformBudget().anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

// Deterministic RNG so the forest looks the same every load.
export function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Vertical bark: deep fissures, plates, moss tint near the base. */
export function barkTexture(base: string, dark: string, light: string, seed: number, birch = false) {
  const { c, ctx } = makeCanvas(256, 512);
  const rnd = mulberry(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 512);
  if (birch) {
    // Pale birch bark with horizontal lenticel dashes and dark patches.
    for (let i = 0; i < 900; i++) {
      const x = rnd() * 256, y = rnd() * 512, w = 6 + rnd() * 26;
      ctx.fillStyle = rnd() < 0.72 ? dark : light;
      ctx.globalAlpha = 0.25 + rnd() * 0.55;
      ctx.fillRect(x, y, w, 1.6 + rnd() * 3.2);
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 256, y = rnd() * 512;
      const g = ctx.createRadialGradient(x, y, 1, x, y, 14 + rnd() * 30);
      g.addColorStop(0, "rgba(38,34,30,0.75)");
      g.addColorStop(1, "rgba(38,34,30,0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(x - 46, y - 46, 92, 92);
    }
  } else {
    // Long vertical plates separated by dark fissures.
    for (let x = 0; x < 256; x += 7 + rnd() * 12) {
      const w = 6 + rnd() * 13;
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, dark);
      grad.addColorStop(0.45, light);
      grad.addColorStop(1, dark);
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, 0, w, 512);
    }
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * 256, y = rnd() * 512, len = 14 + rnd() * 90;
      ctx.strokeStyle = rnd() < 0.55 ? dark : light;
      ctx.globalAlpha = 0.16 + rnd() * 0.4;
      ctx.lineWidth = 0.8 + rnd() * 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 7, y + len);
      ctx.stroke();
    }
    // Knots.
    for (let i = 0; i < 7; i++) {
      const x = rnd() * 256, y = rnd() * 512;
      for (let r = 9; r > 1; r -= 2) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = r % 4 < 2 ? dark : light;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.7, r * 1.25, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Moss creeping up from the base.
    const moss = ctx.createLinearGradient(0, 512, 0, 330);
    moss.addColorStop(0, "rgba(74,110,52,0.55)");
    moss.addColorStop(1, "rgba(74,110,52,0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = moss;
    ctx.fillRect(0, 330, 256, 182);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = rnd() < 0.5 ? "#557c3a" : "#6d9448";
      ctx.globalAlpha = 0.25 + rnd() * 0.5;
      ctx.beginPath();
      ctx.arc(rnd() * 256, 400 + rnd() * 112, 1 + rnd() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  return toTexture(c);
}

function drawLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number, color: string, vein: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.34, -len * 0.30, len, 0);
  ctx.quadraticCurveTo(len * 0.34, len * 0.30, 0, 0);
  ctx.fill();
  ctx.strokeStyle = vein;
  ctx.lineWidth = Math.max(0.7, len * 0.035);
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(len * 0.94, 0);
  ctx.stroke();
  ctx.restore();
}

/** Leaf-cluster alpha card: many individual leaves on twigs. */
export function leafClusterTexture(palette: string[], seed: number, leafLen = 46) {
  const { c, ctx } = makeCanvas(256, 256);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 256, 256);
  // Twigs radiating from center-bottom.
  for (let i = 0; i < 9; i++) {
    const ang = -Math.PI / 2 + (rnd() - 0.5) * 2.1;
    ctx.strokeStyle = "rgba(74,56,38,0.9)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(128, 246);
    ctx.quadraticCurveTo(128 + Math.cos(ang) * 60, 246 + Math.sin(ang) * 60, 128 + Math.cos(ang) * 118, 246 + Math.sin(ang) * 118);
    ctx.stroke();
  }
  for (let i = 0; i < 230; i++) {
    // Cluster density falls off toward the card edges; smaller leaves
    // (V2.2.1) break up the whole-polygon canopy silhouette up close.
    const a = rnd() * Math.PI * 2;
    const r = Math.pow(rnd(), 0.62) * 112;
    const x = 128 + Math.cos(a) * r;
    const y = 122 + Math.sin(a) * r * 0.92;
    const len = leafLen * (0.38 + rnd() * 0.62);
    const color = palette[Math.floor(rnd() * palette.length)] ?? palette[0]!;
    drawLeaf(ctx, x, y, len, rnd() * Math.PI * 2, color, "rgba(30,52,24,0.55)");
  }
  // Sunlit tips.
  for (let i = 0; i < 54; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 60 + rnd() * 58;
    drawLeaf(ctx, 128 + Math.cos(a) * r, 118 + Math.sin(a) * r * 0.9, leafLen * 0.5, rnd() * Math.PI * 2, "rgba(178,196,128,0.8)", "rgba(88,112,58,0.6)");
  }
  const tex = toTexture(c, false);
  return tex;
}

/** Pine needle spray alpha card. */
export function pineNeedleTexture(seed: number) {
  const { c, ctx } = makeCanvas(256, 256);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 256, 256);
  const greens = ["#334f34", "#3d5c3e", "#476a46", "#547a50", "#2d4630"];
  for (let b = 0; b < 15; b++) {
    const ang = -Math.PI / 2 + (b / 14 - 0.5) * 2.3 + (rnd() - 0.5) * 0.2;
    const len = 92 + rnd() * 44;
    const ex = 128 + Math.cos(ang) * len;
    const ey = 240 + Math.sin(ang) * len;
    ctx.strokeStyle = "rgba(84,60,40,0.95)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 246);
    ctx.quadraticCurveTo(128 + Math.cos(ang) * len * 0.5, 246 + Math.sin(ang) * len * 0.55, ex, ey);
    ctx.stroke();
    // Needles along the branch, drooping.
    for (let t = 0.12; t < 1; t += 0.045) {
      const bx = 128 + Math.cos(ang) * len * t;
      const by = 246 + Math.sin(ang) * len * t + t * t * 16;
      for (let n = 0; n < 5; n++) {
        const na = ang + (rnd() - 0.5) * 1.5 + 0.5;
        const nl = 15 + rnd() * 17;
        ctx.strokeStyle = greens[Math.floor(rnd() * greens.length)]!;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + Math.cos(na) * nl * 0.6, by + Math.sin(na) * nl * 0.6, bx + Math.cos(na) * nl, by + Math.sin(na) * nl + 5);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  return toTexture(c, false);
}

/** Grass blade alpha card (V2.2.1): hundreds of tapered individual
 *  blades, dark at the root and sunlit at the tip, replacing the
 *  blocky downloaded tuft model in the near field. */
export function grassTexture(seed: number) {
  const { c, ctx } = makeCanvas(256, 256);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 256, 256);
  const roots = ["rgba(74,116,56,0.55)", "rgba(84,128,62,0.6)", "rgba(96,140,70,0.55)"];
  const tips = ["#7a9a58", "#8aa864", "#9db878", "#6d9050", "#b3c48c"];
  for (let i = 0; i < 104; i++) {
    const x = 8 + rnd() * 240;
    const h = 92 + rnd() * 152;
    const lean = (rnd() - 0.5) * 72;
    const w = 0.9 + rnd() * 1.3;
    const grad = ctx.createLinearGradient(x, 256, x + lean, 256 - h);
    grad.addColorStop(0, roots[Math.floor(rnd() * roots.length)]!);
    grad.addColorStop(0.55, "#67854c");
    grad.addColorStop(1, tips[Math.floor(rnd() * tips.length)]!);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - w, 256);
    ctx.quadraticCurveTo(x - w * 0.4 + lean * 0.3, 256 - h * 0.62, x + lean, 256 - h);
    ctx.quadraticCurveTo(x + w * 0.4 + lean * 0.3, 256 - h * 0.62, x + w, 256);
    ctx.closePath();
    ctx.fill();
    // A few seed heads catch the light above the blades.
    if (rnd() < 0.07) {
      ctx.strokeStyle = "rgba(196,178,116,0.9)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + lean, 256 - h);
      ctx.lineTo(x + lean * 1.08, 256 - h - 12);
      ctx.stroke();
      ctx.fillStyle = "rgba(214,196,132,0.95)";
      ctx.beginPath();
      ctx.ellipse(x + lean * 1.08, 256 - h - 15, 2.4, 6, lean * 0.01, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = toTexture(c, false);
  tex.anisotropy = platformBudget().anisotropy;
  return tex;
}

/** Wildflower alpha card (stem + blossom), tinted per instance. */
export function flowerTexture(seed: number) {
  const { c, ctx } = makeCanvas(64, 128);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 64, 128);
  ctx.strokeStyle = "#4a7a34";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(32, 128);
  ctx.quadraticCurveTo(28, 84, 32, 44);
  ctx.stroke();
  drawLeaf(ctx, 30, 96, 20, -0.5, "#5c8f3e", "rgba(30,52,24,0.5)");
  drawLeaf(ctx, 33, 78, 17, Math.PI + 0.6, "#4a7a34", "rgba(30,52,24,0.5)");
  // Petals in near-white so instance color tints them.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.2;
    ctx.save();
    ctx.translate(32, 34);
    ctx.rotate(a);
    const g = ctx.createRadialGradient(6, 0, 1, 15, 0, 15);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#e8e2d8");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(13, 0, 12, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#f2c230";
  ctx.beginPath();
  ctx.arc(32, 34, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c98a26";
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.arc(32 + (rnd() - 0.5) * 8, 34 + (rnd() - 0.5) * 8, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c, false);
}

/** Reed / cattail alpha card. */
export function reedTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 256);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 128, 256);
  const greens = ["#557c3a", "#67914a", "#46682f", "#7ba355"];
  for (let i = 0; i < 26; i++) {
    const x = 8 + rnd() * 112;
    const h = 150 + rnd() * 100;
    const lean = (rnd() - 0.5) * 26;
    ctx.strokeStyle = greens[Math.floor(rnd() * greens.length)]!;
    ctx.lineWidth = 2.6 + rnd() * 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.quadraticCurveTo(x + lean * 0.25, 256 - h * 0.62, x + lean, 256 - h);
    ctx.stroke();
    if (rnd() < 0.34) {
      // Cattail head.
      const tx = x + lean * 0.86, ty = 256 - h * 0.92;
      ctx.fillStyle = "#6e4a26";
      ctx.beginPath();
      ctx.ellipse(tx, ty, 4.6, 17, lean * 0.012, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#a88a54";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 15);
      ctx.lineTo(tx + lean * 0.1, ty - 34);
      ctx.stroke();
    }
  }
  return toTexture(c, false);
}

/** Ground detail (multiplied over vertex colors): soil, litter, speckles. */
export function groundTexture(seed: number) {
  const { c, ctx } = makeCanvas(512, 512);
  const rnd = mulberry(seed);
  ctx.fillStyle = "#b9bfae";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 150; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 18 + rnd() * 70;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const tone = rnd();
    g.addColorStop(0, tone < 0.4 ? "rgba(96,110,72,0.35)" : tone < 0.7 ? "rgba(140,128,92,0.32)" : "rgba(70,84,56,0.36)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Leaf litter flecks.
  const litter = ["#8a6f42", "#a3804e", "#6d7a44", "#97a05c", "#7c5c36"];
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = litter[Math.floor(rnd() * litter.length)]!;
    ctx.globalAlpha = 0.35 + rnd() * 0.5;
    ctx.save();
    ctx.translate(rnd() * 512, rnd() * 512);
    ctx.rotate(rnd() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, 2 + rnd() * 4.5, 1.2 + rnd() * 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Tiny grass strokes.
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * 512, y = rnd() * 512;
    ctx.strokeStyle = rnd() < 0.5 ? "#5c7a40" : "#75924e";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 4, y - 3 - rnd() * 5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return toTexture(c);
}

/** Weathered dock planks. */
export function woodTexture(seed: number) {
  const { c, ctx } = makeCanvas(256, 256);
  const rnd = mulberry(seed);
  ctx.fillStyle = "#8a6a48";
  ctx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 4; p++) {
    const y = p * 64;
    const tone = 0.86 + rnd() * 0.3;
    ctx.fillStyle = `rgb(${Math.round(138 * tone)},${Math.round(106 * tone)},${Math.round(72 * tone)})`;
    ctx.fillRect(0, y, 256, 62);
    for (let i = 0; i < 46; i++) {
      const gy = y + 3 + rnd() * 58;
      ctx.strokeStyle = rnd() < 0.6 ? "rgba(84,58,34,0.5)" : "rgba(196,160,112,0.45)";
      ctx.lineWidth = 0.8 + rnd() * 1.6;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(80, gy + (rnd() - 0.5) * 5, 170, gy + (rnd() - 0.5) * 5, 256, gy + (rnd() - 0.5) * 4);
      ctx.stroke();
    }
    if (rnd() < 0.8) {
      const kx = rnd() * 256, ky = y + 14 + rnd() * 36;
      for (let r = 6; r > 1; r -= 1.8) {
        ctx.strokeStyle = "rgba(74,50,28,0.65)";
        ctx.beginPath();
        ctx.ellipse(kx, ky, r * 1.5, r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "rgba(40,28,16,0.85)";
    ctx.fillRect(0, y + 62, 256, 2.4);
    // Nails.
    ctx.fillStyle = "#4c4438";
    for (const nx of [14, 242]) {
      ctx.beginPath();
      ctx.arc(nx, y + 31, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return toTexture(c);
}

/** Granite-ish rock with lichen. */
export function rockTexture(seed: number) {
  const { c, ctx } = makeCanvas(256, 256);
  const rnd = mulberry(seed);
  ctx.fillStyle = "#8d8d88";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 6 + rnd() * 42;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const tone = rnd();
    g.addColorStop(0, tone < 0.45 ? "rgba(104,104,100,0.5)" : tone < 0.8 ? "rgba(168,168,158,0.45)" : "rgba(76,78,72,0.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 90; i++) {
    // Cracks.
    let x = rnd() * 256, y = rnd() * 256;
    ctx.strokeStyle = "rgba(52,54,50,0.55)";
    ctx.lineWidth = 0.8 + rnd();
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rnd() - 0.5) * 34;
      y += (rnd() - 0.5) * 34;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = rnd() < 0.6 ? "rgba(122,146,84,0.5)" : "rgba(168,176,120,0.45)";
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 1.5 + rnd() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c);
}

/** Soft round sprite for particles / clouds. */
export function softDiscTexture() {
  const { c, ctx } = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.55, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return toTexture(c, false);
}

/** Puffy cloud sprite. */
export function cloudTexture(seed: number) {
  const { c, ctx } = makeCanvas(256, 128);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 46; i++) {
    const x = 34 + rnd() * 188;
    const y = 44 + rnd() * 44 - Math.abs(x - 128) * 0.12;
    const r = 15 + rnd() * 30;
    const g = ctx.createRadialGradient(x, y - r * 0.25, 1, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.72)");
    g.addColorStop(0.7, "rgba(246,248,252,0.38)");
    g.addColorStop(1, "rgba(246,248,252,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shaded base: soft radial puffs only (no rectangular fill, so the
  // sprite edges fade out completely).
  for (let i = 0; i < 22; i++) {
    const x = 44 + rnd() * 168;
    const y = 74 + rnd() * 22 - Math.abs(x - 128) * 0.08;
    const r = 14 + rnd() * 26;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, "rgba(186,198,214,0.34)");
    g.addColorStop(1, "rgba(186,198,214,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Feather every edge with a destination-out radial mask.
  ctx.globalCompositeOperation = "destination-out";
  const mask = ctx.createRadialGradient(128, 64, 30, 128, 64, 132);
  mask.addColorStop(0, "rgba(0,0,0,0)");
  mask.addColorStop(0.72, "rgba(0,0,0,0)");
  mask.addColorStop(1, "rgba(0,0,0,1)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = "source-over";
  return toTexture(c, false);
}

/** Lily pad top with radial veins and a notch. */
export function lilyTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 128);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "#5d8f46");
  g.addColorStop(0.75, "#4a7a38");
  g.addColorStop(1, "#3a642c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.arc(64, 64, 61, 0.32, Math.PI * 2 - 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(220,240,190,0.4)";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 13; i++) {
    const a = 0.4 + (i / 12) * (Math.PI * 2 - 0.8);
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.quadraticCurveTo(64 + Math.cos(a) * 34, 64 + Math.sin(a) * 34, 64 + Math.cos(a) * 57, 64 + Math.sin(a) * 57);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = rnd() < 0.5 ? "rgba(140,180,90,0.5)" : "rgba(52,92,40,0.5)";
    ctx.beginPath();
    ctx.arc(14 + rnd() * 100, 14 + rnd() * 100, 2 + rnd() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c, false);
}

/** Mushroom cap with spots. */
export function mushroomTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 128);
  const rnd = mulberry(seed);
  ctx.fillStyle = "#b5563a";
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) {
    const x = rnd() * 128, y = rnd() * 128, r = 8 + rnd() * 26;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rnd() < 0.5 ? "rgba(146,64,40,0.55)" : "rgba(206,116,78,0.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.fillStyle = "rgba(246,238,220,0.92)";
  for (let i = 0; i < 34; i++) {
    ctx.beginPath();
    ctx.ellipse(rnd() * 128, rnd() * 128, 2 + rnd() * 5, 1.6 + rnd() * 3.6, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c);
}

/** Fish flank: scale arcs over a vertical gradient, tinted by material color. */
export function fishTexture(seed: number) {
  const { c, ctx } = makeCanvas(256, 128);
  const rnd = mulberry(seed);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#9aa79b");
  g.addColorStop(0.55, "#c3ccc0");
  g.addColorStop(1, "#eef0e6");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 15; col++) {
      const x = col * 18 + (row % 2) * 9;
      const y = 8 + row * 15;
      ctx.strokeStyle = "rgba(70,86,74,0.42)";
      ctx.beginPath();
      ctx.arc(x, y, 10, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.arc(x, y - 2, 10, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rnd() < 0.5 ? "rgba(90,108,92,0.25)" : "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 128, 1 + rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c);
}

/** Butterfly wing (one side), tinted per instance via material color. */
export function wingTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 128);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 128, 128);
  const wing = (cx: number, cy: number, rx: number, ry: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    g.addColorStop(0, "#fdf6e8");
    g.addColorStop(0.65, "#f4e3c2");
    g.addColorStop(1, "#3a3226");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(58,50,38,0.85)";
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc((rnd() - 0.5) * rx * 1.5, (rnd() - 0.5) * ry * 1.5, 2.5 + rnd() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  wing(62, 42, 56, 34, -0.5);
  wing(56, 92, 44, 28, 0.55);
  return toTexture(c, false);
}

/** Submerged weed card: long ribbon blades with leaflets (V2.1.1). */
export function aquaticWeedTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 256);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 128, 256);
  const greens = ["#2e6b3a", "#3d8148", "#265c34", "#4c9455", "#6aa84f"];
  for (let i = 0; i < 30; i++) {
    const x = 6 + rnd() * 116;
    const h = 150 + rnd() * 102;
    const lean = (rnd() - 0.5) * 44;
    ctx.strokeStyle = greens[Math.floor(rnd() * greens.length)]!;
    ctx.lineWidth = 2.2 + rnd() * 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.bezierCurveTo(x + lean * 0.2, 256 - h * 0.38, x + lean * 0.75, 256 - h * 0.72, x + lean, 256 - h);
    ctx.stroke();
    // Fine leaflets along the ribbon.
    ctx.lineWidth = 1.1;
    for (let j = 0; j < 7; j++) {
      const t = 0.22 + j * 0.11;
      const px = x + lean * t * t;
      const py = 256 - h * t;
      const side = j % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + side * 8, py - 5, px + side * (12 + rnd() * 7), py - 11 - rnd() * 6);
      ctx.stroke();
    }
  }
  return toTexture(c, false);
}

/** Carbon-fibre weave for the rod blank (V2.2.0 close-up detail). */
export function carbonTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 128);
  const rnd = mulberry(seed);
  ctx.fillStyle = "#23272b";
  ctx.fillRect(0, 0, 128, 128);
  const cell = 8;
  for (let y = 0; y < 128 / cell; y++) {
    for (let x = 0; x < 128 / cell; x++) {
      const horiz = (x + y) % 2 === 0;
      const g = horiz
        ? ctx.createLinearGradient(x * cell, y * cell, x * cell, (y + 1) * cell)
        : ctx.createLinearGradient(x * cell, y * cell, (x + 1) * cell, y * cell);
      const v = 0.82 + rnd() * 0.36;
      g.addColorStop(0, `rgb(${Math.round(24 * v)},${Math.round(28 * v)},${Math.round(33 * v)})`);
      g.addColorStop(0.5, `rgb(${Math.round(74 * v)},${Math.round(84 * v)},${Math.round(96 * v)})`);
      g.addColorStop(1, `rgb(${Math.round(20 * v)},${Math.round(24 * v)},${Math.round(29 * v)})`);
      ctx.fillStyle = g;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  const tex = toTexture(c);
  tex.repeat.set(3, 26);
  return tex;
}

/** Woven sleeve fabric (V2.2.0). */
export function fabricTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 128);
  const rnd = mulberry(seed);
  ctx.fillStyle = "#55663f";
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const v = 0.78 + rnd() * 0.44;
      ctx.fillStyle = `rgb(${Math.round(85 * v)},${Math.round(102 * v)},${Math.round(63 * v)})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = "#2e3a22";
  for (let i = 0; i < 26; i++) ctx.fillRect(0, rnd() * 128, 128, 1);
  ctx.globalAlpha = 1;
  const tex = toTexture(c);
  tex.repeat.set(4, 4);
  return tex;
}

/** Skin for the hands (V2.2.1): mottling, pores, fine creases and
 *  faint veins so the segmented fingers read at close range. */
export function skinTexture(seed: number) {
  const { c, ctx } = makeCanvas(256, 256);
  const rnd = mulberry(seed);
  ctx.fillStyle = "#f0c096";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 760; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 4 + rnd() * 24;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rnd() < 0.5 ? "rgba(196,132,92,0.20)" : "rgba(238,190,152,0.20)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Pores.
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() < 0.5 ? "rgba(160,102,70,0.20)" : "rgba(246,206,170,0.18)";
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 0.5 + rnd() * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine creases.
  for (let i = 0; i < 150; i++) {
    ctx.strokeStyle = "rgba(170,110,76,0.18)";
    ctx.lineWidth = 0.8;
    const x = rnd() * 256, y = rnd() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 30, x + (rnd() - 0.5) * 52, y + (rnd() - 0.5) * 52);
    ctx.stroke();
  }
  // Faint veins under the back of the hand.
  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = "rgba(120,128,140,0.16)";
    ctx.lineWidth = 1.6 + rnd() * 1.6;
    const x = rnd() * 256, y = rnd() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      x + (rnd() - 0.5) * 70, y + 30 + rnd() * 40,
      x + (rnd() - 0.5) * 90, y + 70 + rnd() * 50,
      x + (rnd() - 0.5) * 110, y + 120 + rnd() * 60,
    );
    ctx.stroke();
  }
  const tex = toTexture(c);
  tex.anisotropy = platformBudget().anisotropy;
  return tex;
}

/** Fallen-leaf litter card lying flat on the forest floor (V2.2.0). */
export function litterTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 128);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 128, 128);
  const tones = ["#8a6f42", "#a3804e", "#7c5c36", "#97a05c", "#6d7a44", "#b08a4e"];
  for (let i = 0; i < 46; i++) {
    const x = 10 + rnd() * 108, y = 10 + rnd() * 108;
    drawLeaf(ctx, x, y, 13 + rnd() * 15, rnd() * Math.PI * 2,
      tones[Math.floor(rnd() * tones.length)]!, "rgba(60,44,24,0.5)");
  }
  return toTexture(c, false);
}

/** Wavy vertical streaks for shoreline tree reflections on the lake
 *  (V2.2.1): dark canopy smears broken by horizontal ripple gaps. */
export function reflectionTexture(seed: number) {
  const { c, ctx } = makeCanvas(128, 256);
  const rnd = mulberry(seed);
  ctx.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 90; i++) {
    const x = 6 + rnd() * 116;
    const w = 2 + rnd() * 7;
    const top = rnd() * 26;
    const len = 120 + rnd() * 126;
    const grad = ctx.createLinearGradient(0, top, 0, top + len);
    grad.addColorStop(0, "rgba(24,48,34,0.85)");
    grad.addColorStop(0.6, "rgba(30,58,40,0.45)");
    grad.addColorStop(1, "rgba(30,58,40,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top);
    for (let y = top; y <= top + len; y += 14) {
      ctx.lineTo(x - w / 2 + Math.sin(y * 0.11 + i) * 3.2, y);
    }
    for (let y = top + len; y >= top; y -= 14) {
      ctx.lineTo(x + w / 2 + Math.sin(y * 0.11 + i + 1.4) * 3.2, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  // Ripple gaps cut across the smear.
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.35 + rnd() * 0.5})`;
    ctx.fillRect(rnd() * 128, rnd() * 256, 8 + rnd() * 34, 1 + rnd() * 2.4);
  }
  ctx.globalCompositeOperation = "source-over";
  const tex = toTexture(c, false);
  tex.anisotropy = Math.min(4, platformBudget().anisotropy);
  return tex;
}

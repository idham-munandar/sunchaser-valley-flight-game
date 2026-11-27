// Sunchaser Valley — the renderer: a perspective projector, a dawn sky
// with sun and drifting clouds, parallax mountain ridges, a mode-7 style
// ground painted from the world's field map, the runway with its
// markings, the glowing course rings, and tree and house billboards.

import { VIEW, WORLD, COLOURS } from './config.js';
import { groundColour, terrainHeight, valleyCentreX } from './world.js';

const FOCAL = (VIEW.width / 2) / Math.tan((VIEW.fovDeg * Math.PI / 180) / 2);
const scratch = { r: 0, g: 0, b: 0 };

// Project a world point into screen space for the camera in `cam`
// ({x, alt, z, heading, pitch, bank}). Returns null when behind.
export function project(cam, wx, wy, wz, out) {
  const dx = wx - cam.x, dy = wy - cam.alt, dz = wz - cam.z;
  const sin = Math.sin(cam.heading), cos = Math.cos(cam.heading);
  const fwd = dx * sin + dz * cos;
  if (fwd < 0.5) return null;
  const rgt = dx * cos - dz * sin;
  const horizon = VIEW.height * VIEW.horizonBase + cam.pitch * FOCAL * 0.9;
  out.x = VIEW.width / 2 + (rgt / fwd) * FOCAL;
  out.y = horizon - (dy / fwd) * FOCAL;
  out.depth = fwd;
  out.scale = FOCAL / fwd;
  return out;
}

function drawSky(ctx, cam, t) {
  const horizon = VIEW.height * VIEW.horizonBase + cam.pitch * FOCAL * 0.9;
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
  g.addColorStop(0, COLOURS.skyTop);
  g.addColorStop(0.55, COLOURS.skyMid);
  g.addColorStop(1, COLOURS.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, Math.max(0, horizon + 1));

  // The sun sits low in the north-east; it swings across the sky as the
  // pilot turns, and glares when you fly at it.
  const sunAz = 0.5; // radians east of north
  let rel = sunAz - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sunX = VIEW.width / 2 + Math.tan(rel) * FOCAL;
  const sunY = horizon - VIEW.height * 0.16;
  if (sunX > -260 && sunX < VIEW.width + 260) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 240);
    glow.addColorStop(0, COLOURS.sunGlow);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
    ctx.fillStyle = COLOURS.sunCore;
    ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();
  }
  return horizon;
}

// Two ridge silhouettes, near and far, built from the valley's own height
// function sampled across the view so the hills you see are the hills
// that are there.
function drawRidges(ctx, cam, horizon) {
  const layers = [
    { dist: 2800, colour: 'rgba(93, 123, 166, 0.9)', lift: 0.42 },
    { dist: 1600, colour: '#476b52', lift: 0.72 },
  ];
  const pt = { x: 0, y: 0, depth: 0, scale: 0 };
  for (const layer of layers) {
    ctx.fillStyle = layer.colour;
    ctx.beginPath();
    ctx.moveTo(-40, horizon + 2);
    let prevY = horizon;
    for (let sx = -40; sx <= VIEW.width + 40; sx += 22) {
      // March a ray out to the layer distance and read the terrain there,
      // averaged over neighbouring rays so the skyline rolls, not spikes.
      let hSum = 0;
      for (const da of [-0.02, 0, 0.02]) {
        const ang = Math.atan2(sx - VIEW.width / 2, FOCAL) + da;
        const wx = cam.x + Math.sin(cam.heading + ang) * layer.dist;
        const wz = cam.z + Math.cos(cam.heading + ang) * layer.dist;
        hSum += terrainHeight(wx, wz);
      }
      const h = (hSum / 3) * layer.lift + 30;
      const angC = Math.atan2(sx - VIEW.width / 2, FOCAL);
      const wx = cam.x + Math.sin(cam.heading + angC) * layer.dist;
      const wz = cam.z + Math.cos(cam.heading + angC) * layer.dist;
      const p = project(cam, wx, h, wz, pt);
      let y = p ? p.y : horizon - 20;
      y = Math.max(horizon - 165, Math.min(y, horizon + 2));
      y = prevY + (y - prevY) * 0.55; // soften step to step
      prevY = y;
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(VIEW.width + 40, horizon + 2);
    ctx.closePath();
    ctx.fill();
  }
}

function drawClouds(ctx, cam, clouds, t) {
  const pt = { x: 0, y: 0, depth: 0, scale: 0 };
  ctx.save();
  for (const c of clouds) {
    const cx = c.x + Math.sin(t * 0.01 + c.z) * c.drift * 8;
    const p = project(cam, cx, c.y, c.z, pt);
    if (!p || p.x < -300 || p.x > VIEW.width + 300) continue;
    const s = c.s * p.scale;
    if (s < 4 || s > 430) continue;
    const fade = Math.max(0.12, Math.min(0.85, 900 / p.depth));
    ctx.fillStyle = `rgba(255, 250, 240, ${fade})`;
    for (const [ox, oy, r] of [[0, 0, 1], [-0.7, 0.14, 0.66], [0.72, 0.12, 0.7], [0.1, -0.3, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, r * s, r * s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(214, 205, 198, ${fade * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.2, s * 0.9, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Mode-7 ground: for each band of screen rows below the horizon, walk
// the world across the view and paint the field map found there. Bands
// grow taller as they near the bottom, where detail matters less than
// speed of drawing.
function drawGround(ctx, cam, horizon) {
  const eyeH = Math.max(cam.alt, 1.2);
  const sin = Math.sin(cam.heading), cos = Math.cos(cam.heading);
  const cols = 128;
  const colW = VIEW.width / cols;
  let y = Math.floor(horizon);
  let band = 2;
  while (y < VIEW.height) {
    const dy = y - horizon + band * 0.5;
    if (dy <= 0.5) { y += band; continue; }
    const dist = (eyeH * FOCAL) / dy;
    if (dist < 8000) {
      const halfSpan = dist * (VIEW.width / 2) / FOCAL;
      const cxw = cam.x + sin * dist, czw = cam.z + cos * dist;
      for (let i = 0; i < cols; i++) {
        const off = -halfSpan + (i + 0.5) * (2 * halfSpan / cols);
        const wx = cxw + cos * off, wz = czw - sin * off;
        const c = groundColour(wx, wz, scratch);
        if (typeof c === 'string') ctx.fillStyle = c;
        else ctx.fillStyle = `rgb(${c.r | 0},${c.g | 0},${c.b | 0})`;
        ctx.fillRect(i * colW - 1, y, colW + 2, band + 1);
      }
    } else {
      ctx.fillStyle = '#6d9a52';
      ctx.fillRect(0, y, VIEW.width, band + 1);
    }
    y += band;
    if (y - horizon > 26) band = 3;
    if (y - horizon > 90) band = 5;
    if (y - horizon > 200) band = 8;
  }
}

// The runway drawn crisply on top of the ground: edges, threshold bars
// and a dashed centreline, all projected from its true corners.
function drawRunway(ctx, cam) {
  const r = WORLD.runway;
  const pt = { x: 0, y: 0, depth: 0, scale: 0 };
  const corner = (x, z) => project(cam, x, 0.15, z, { x: 0, y: 0, depth: 0, scale: 0 });
  const nearL = corner(r.x - r.halfWidth, Math.max(r.zStart, cam.z - 30));
  const nearR = corner(r.x + r.halfWidth, Math.max(r.zStart, cam.z - 30));
  const farL = corner(r.x - r.halfWidth, r.zEnd);
  const farR = corner(r.x + r.halfWidth, r.zEnd);
  if (!farL || !farR) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  if (nearL && nearR) {
    ctx.beginPath(); ctx.moveTo(nearL.x, nearL.y); ctx.lineTo(farL.x, farL.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(nearR.x, nearR.y); ctx.lineTo(farR.x, farR.y); ctx.stroke();
  }
  // Centreline dashes every 60 m of strip.
  ctx.strokeStyle = '#f5f2e6';
  for (let z = r.zStart + 30; z < r.zEnd - 20; z += 60) {
    const a = project(cam, r.x, 0.15, z, pt); if (!a) continue;
    const b = project(cam, r.x, 0.15, z + 26, { x: 0, y: 0, depth: 0, scale: 0 }); if (!b) continue;
    ctx.lineWidth = Math.max(1, Math.min(7, a.scale * 1.1));
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Threshold piano keys at the far end.
  const tz = r.zEnd - 6;
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = project(cam, r.x + i * 4.4, 0.15, tz, pt); if (!a) continue;
    const b = project(cam, r.x + i * 4.4, 0.15, tz - 22, { x: 0, y: 0, depth: 0, scale: 0 }); if (!b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 1.6);
    ctx.strokeStyle = 'rgba(245,242,230,0.9)';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
  void pt;
}

// Course rings: the next one burns gold, the ones after it wait in cyan,
// passed rings are gone. A soft glow and a double hoop sell the size.
export function drawRings(ctx, cam, rings, t) {
  const pt = { x: 0, y: 0, depth: 0, scale: 0 };
  const next = rings.find((r) => !r.passed);
  const sorted = [...rings].filter((r) => !r.passed).sort((a, b) => {
    const da = (a.z - cam.z) ** 2 + (a.x - cam.x) ** 2;
    const db = (b.z - cam.z) ** 2 + (b.x - cam.x) ** 2;
    return db - da;
  });
  for (const ring of sorted) {
    const p = project(cam, ring.x, ring.y, ring.z, pt);
    if (!p) continue;
    const radiusPx = 27 * p.scale;
    if (radiusPx < 3 || radiusPx > 3000) continue;
    const isNext = next && ring.index === next.index;
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(t * 5) : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-cam.bank * 0.55);
    ctx.shadowBlur = isNext ? 26 : 10;
    ctx.shadowColor = isNext ? '#ffb62e' : '#39c2d7';
    ctx.strokeStyle = isNext ? `rgba(255, 182, 46, ${pulse})` : 'rgba(80, 200, 225, 0.75)';
    ctx.lineWidth = Math.max(2, radiusPx * 0.09);
    ctx.beginPath(); ctx.arc(0, 0, radiusPx, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1, radiusPx * 0.03);
    ctx.beginPath(); ctx.arc(0, 0, radiusPx * 0.82, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

// Trees and houses as billboards, far ones first.
function drawScenery(ctx, cam, scenery) {
  const pt = { x: 0, y: 0, depth: 0, scale: 0 };
  const items = [];
  for (const tr of scenery.trees) items.push({ kind: 'tree', ...tr });
  for (const h of scenery.houses) items.push({ kind: 'house', ...h });
  const visible = [];
  for (const it of items) {
    const p = project(cam, it.x, it.y, it.z, pt);
    if (p && p.depth < 2400 && p.x > -80 && p.x < VIEW.width + 80) visible.push({ it, p: { ...p } });
  }
  visible.sort((a, b) => b.p.depth - a.p.depth);
  for (const { it, p } of visible) {
    const s = p.scale * it.s;
    if (it.kind === 'tree') {
      const h = 13 * s;
      if (h < 2) continue;
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(p.x - 0.7 * s, p.y - h * 0.3, 1.4 * s, h * 0.3);
      ctx.fillStyle = '#2e5d33';
      ctx.beginPath(); ctx.arc(p.x, p.y - h * 0.62, h * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38703d';
      ctx.beginPath(); ctx.arc(p.x - h * 0.16, p.y - h * 0.45, h * 0.24, 0, Math.PI * 2); ctx.fill();
    } else {
      const w = 15 * s, h = 9 * s;
      if (w < 3) continue;
      ctx.fillStyle = ['#d8cfc0', '#c9b8a3', '#e3d9c8', '#bfb49e'][it.hue];
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#8a4b38';
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - h);
      ctx.lineTo(p.x, p.y - h * 1.5);
      ctx.lineTo(p.x + w * 0.62, p.y - h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(p.x - w * 0.16, p.y - h * 0.55, w * 0.3, h * 0.3);
    }
  }
}

// One full world frame: sky, ridges, ground, runway, scenery, rings,
// clouds in front of the hills but behind the cockpit.
export function drawWorld(ctx, cam, world, t) {
  const horizon = drawSky(ctx, cam, t);
  drawRidges(ctx, cam, horizon);
  drawGround(ctx, cam, horizon);
  drawRunway(ctx, cam);
  drawScenery(ctx, cam, world.scenery);
  drawRings(ctx, cam, world.rings, t);
  drawClouds(ctx, cam, world.clouds, t);
}

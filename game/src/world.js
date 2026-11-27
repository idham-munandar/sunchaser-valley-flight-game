// Sunchaser Valley — the world itself: seeded terrain, the patchwork fields,
// the river and road painted on the ground, the ring course, the trees and
// houses scattered about, and the height function the flight model crashes
// into. Everything is generated from one seed so every pilot flies the
// same valley and every screenshot shows the same place.

import { WORLD, COURSE } from './config.js';

// Small deterministic PRNG (mulberry32) so the valley is identical on
// every load, on every machine.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) ^ WORLD.seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth value noise for ridges and the valley floor's gentle swell.
function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// The valley runs north along z; its centre wanders gently east and west.
export function valleyCentreX(z) {
  return 190 * Math.sin(z * 0.00042) + 90 * Math.sin(z * 0.0013 + 1.7);
}

// Ground height in metres. The runway strip and the valley floor are flat;
// the walls climb with distance from the centre line, roughened by noise.
export function terrainHeight(x, z) {
  const r = WORLD.runway;
  if (x > r.x - 60 && x < r.x + 60 && z > r.zStart - 80 && z < r.zEnd + 260) return 0;
  const d = Math.abs(x - valleyCentreX(z));
  const floor = 6 * noise2(x * 0.004, z * 0.004);
  if (d < 420) return floor;
  const t = (d - 420) / 700;
  const climb = t * t * 620;
  return floor + climb + 90 * t * noise2(x * 0.0016 + 9, z * 0.0016);
}

// The river follows its own lazy curve, east of the runway.
export function riverX(z) {
  return valleyCentreX(z) + 330 + 120 * Math.sin(z * 0.0009 + 0.6);
}

// The dirt road west of the strip.
export function roadX(z) {
  return valleyCentreX(z) - 260 + 60 * Math.sin(z * 0.0011 + 3.1);
}

const FIELD_PALETTE = [
  '#5d9b47', '#6fae4e', '#87b957', '#4c8a3f',
  '#c9a94e', '#b7c25e', '#7fa653', '#96793f',
  '#699f45', '#d3b95f', '#55853c', '#a9bd6a',
];

// What the ground looks like at a world point: the mode-7 renderer asks
// this for every block it paints. Returns a CSS colour.
export function groundColour(x, z, out) {
  const r = WORLD.runway;
  // The asphalt strip itself.
  if (x >= r.x - r.halfWidth && x <= r.x + r.halfWidth && z >= r.zStart && z <= r.zEnd) {
    return '#4a4d52';
  }
  // Grass apron around the strip.
  if (x > r.x - 60 && x < r.x + 60 && z > r.zStart - 80 && z < r.zEnd + 260) {
    return '#679c46';
  }
  // River water with a lighter sparkle line down its middle.
  const rd = Math.abs(x - riverX(z));
  if (rd < 30) return rd < 7 ? '#7fc4de' : '#4d8fb8';
  if (rd < 40) return '#8aa860'; // muddy bank
  // The dirt road.
  if (Math.abs(x - roadX(z)) < 8) return '#b39b6d';
  // High ground turns rocky, then pale near the tops.
  const h = terrainHeight(x, z);
  if (h > 300) return '#9a938c';
  if (h > 170) return '#7d7a63';
  // Patchwork fields: one crop per cell, plough stripes inside it.
  const cell = 110;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const pick = FIELD_PALETTE[Math.floor(hash2(cx, cz) * FIELD_PALETTE.length)];
  const stripe = Math.sin((x + z) * 0.55) > 0.55 ? 0.9 : 1.0;
  out.r = parseInt(pick.slice(1, 3), 16) * stripe;
  out.g = parseInt(pick.slice(3, 5), 16) * stripe;
  out.b = parseInt(pick.slice(5, 7), 16) * stripe;
  return out;
}

// The eight rings of the course: out along the valley, a swing east over
// the river, then back west so the last ring lines up with the runway.
export function buildCourse() {
  const rings = [];
  const legs = [
    { dx: 40, dz: 1250, alt: 95 },
    { dx: 210, dz: 1750, alt: 130 },
    { dx: 330, dz: 2300, alt: 115 },
    { dx: 420, dz: 2900, alt: 160 },
    { dx: 300, dz: 3500, alt: 140 },
    { dx: 60, dz: 4050, alt: 120 },
    { dx: -180, dz: 3450, alt: 105 },
    { dx: -40, dz: 2650, alt: 85 },
  ];
  // The legs above were authored as absolute x positions along the valley.
  for (let i = 0; i < COURSE.ringCount; i++) {
    rings.push({ index: i, x: legs[i].dx, y: legs[i].alt, z: legs[i].dz, passed: false });
  }
  return rings;
}

// Scenery billboards: pine trees on the lower slopes and a village of
// houses west of the strip. Seeded once; the renderer projects them.
export function buildScenery() {
  const rng = makeRng(WORLD.seed ^ 0x5eed);
  const trees = [];
  for (let i = 0; i < 420; i++) {
    const z = -300 + rng() * 5200;
    const side = rng() < 0.5 ? -1 : 1;
    const x = valleyCentreX(z) + side * (300 + rng() * 700);
    if (Math.abs(x) < 90 && z < 1300) continue;         // keep the strip clear
    if (Math.abs(x - riverX(z)) < 55) continue;          // not in the river
    trees.push({ x, z, s: 0.8 + rng() * 0.9, y: terrainHeight(x, z) });
  }
  const houses = [];
  for (let i = 0; i < 26; i++) {
    const z = 200 + rng() * 1500;
    const x = roadX(z) - 30 - rng() * 90;
    houses.push({ x, z, s: 0.9 + rng() * 0.7, hue: Math.floor(rng() * 4), y: terrainHeight(x, z) });
  }
  return { trees, houses };
}

// Cloud field: soft billboards sailing high over the valley.
export function buildClouds() {
  const rng = makeRng(WORLD.seed ^ 0xc10d);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() - 0.5) * 5200,
      y: 330 + rng() * 260,
      z: -600 + rng() * 6400,
      s: 60 + rng() * 130,
      drift: 1.2 + rng() * 2.2,
    });
  }
  return clouds;
}

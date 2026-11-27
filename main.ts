// Sunchaser Valley — entry program for make.fun's "Make the best flight
// game" bounty (Node 22, standard library only).
//
// The game itself is the static site in game/ (open game/index.html in a
// desktop browser and fly). This program hands it in: it first walks the
// entry and refuses anything the bounty gate would refuse — file counts,
// byte caps, screenshot sizes and image dimensions read from the image
// headers themselves — then copies game/ and screenshots/ to the output
// directory and writes dossier.json with the vendored make.fun library,
// exactly as the gate rebuilds it. A manifest of the entry (paths, sizes
// and a SHA-256 over the sorted inventory) is printed so the hand-in is
// auditable from the run log alone.
//
// Run it:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it: node serve.ts, then open http://localhost:8080

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps, mirrored so a bad entry fails here first, in words.
const LIMITS = {
  gameMaxFiles: 993,
  gameMaxBytes: 50_331_648, // 48 MiB
  gamePathMaxBytes: 1000,
  shotMaxCount: 4,
  shotMaxBytes: 262_144, // 256 KiB
  shotLongSideMax: 1280,
  shotShortSideMin: 480,
  dossierMaxBytes: 1_572_864, // 1.5 MiB
};

type InventoryEntry = { path: string; bytes: number };

function walk(dir: string, base: string, acc: InventoryEntry[]): void {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const rel = relative(base, full);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, base, acc);
    else acc.push({ path: rel, bytes: st.size });
  }
}

// Image dimensions from the file's own header: PNG keeps them at a fixed
// offset; JPEG needs a short walk over its marker segments to the SOF.
function imageSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  throw new Error(`${path}: not a PNG or JPEG the gate would read`);
}

function refuse(message: string): never {
  console.error(`sunchaser: refusing to hand in — ${message}`);
  process.exit(1);
}

function validateEntry(): { game: InventoryEntry[]; shots: InventoryEntry[] } {
  const gameDir = join(here, 'game');
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) refuse('game/index.html is missing');
  const game: InventoryEntry[] = [];
  walk(gameDir, gameDir, game);
  if (game.length > LIMITS.gameMaxFiles) refuse(`game/ holds ${game.length} files, over ${LIMITS.gameMaxFiles}`);
  const gameBytes = game.reduce((n, e) => n + e.bytes, 0);
  if (gameBytes > LIMITS.gameMaxBytes) refuse(`game/ is ${gameBytes} bytes, over ${LIMITS.gameMaxBytes}`);
  for (const e of game) {
    if (Buffer.byteLength(e.path, 'utf8') > LIMITS.gamePathMaxBytes) refuse(`path too long: ${e.path}`);
  }
  const shots: InventoryEntry[] = [];
  if (existsSync(shotsDir)) walk(shotsDir, shotsDir, shots);
  if (shots.length < 3 || shots.length > LIMITS.shotMaxCount) refuse(`screenshots/ holds ${shots.length} images, needs 3 or 4`);
  for (const s of shots) {
    if (s.bytes > LIMITS.shotMaxBytes) refuse(`${s.path} is ${s.bytes} bytes, over ${LIMITS.shotMaxBytes}`);
    const { width, height } = imageSize(join(shotsDir, s.path));
    const long = Math.max(width, height), short = Math.min(width, height);
    if (long > LIMITS.shotLongSideMax) refuse(`${s.path}: long side ${long} over ${LIMITS.shotLongSideMax}`);
    if (short < LIMITS.shotShortSideMin) refuse(`${s.path}: short side ${short} under ${LIMITS.shotShortSideMin}`);
  }
  return { game, shots };
}

const inventory = validateEntry();
const digest = createHash('sha256');
for (const e of [...inventory.game, ...inventory.shots]) digest.update(`${e.path}:${e.bytes}\n`);
console.log(`sunchaser: entry manifest — ${inventory.game.length} game files, ${inventory.shots.length} screenshots, inventory sha256 ${digest.digest('hex')}`);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
if (Buffer.byteLength(dossier, 'utf8') > LIMITS.dossierMaxBytes) refuse('dossier.json would exceed 1.5 MiB');
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`sunchaser: handed in to ${out} (dossier ${Buffer.byteLength(dossier, 'utf8')} bytes)`);

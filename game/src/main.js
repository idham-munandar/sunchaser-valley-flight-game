// Sunchaser Valley — the game shell: states (title, flying, landed,
// crashed), scoring, banners, the title and end screens, the render
// loop, and the staged scenes the screenshots are taken from
// (?shot=takeoff|ring|approach|title freezes a composed frame).

import { VIEW, COURSE } from './config.js';
import { buildCourse, buildScenery, buildClouds } from './world.js';
import { createPlane, bindInput, stepFlight, pressed, keys } from './flight.js';
import { drawWorld } from './render.js';
import { drawCockpit, drawHud } from './cockpit.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();

const world = {
  rings: buildCourse(),
  scenery: buildScenery(),
  clouds: buildClouds(),
};

const game = {
  state: 'title',        // title | play | landed | crashed
  score: 0,
  ringsPassed: 0,
  ringsTotal: world.rings.length,
  time: 0,
  banner: '',
  bannerUntil: 0,
  endTitle: '',
  endDetail: '',
  startedAt: 0,
};

let plane = createPlane();

function resetRun() {
  plane = createPlane();
  world.rings = buildCourse();
  game.score = 0;
  game.ringsPassed = 0;
  game.time = 0;
  game.banner = '';
  game.state = 'play';
  showBanner('Hold W to open the throttle — pull ↑ to lift off', 4.2);
}

function showBanner(text, seconds) {
  game.banner = text;
  game.bannerUntil = performance.now() / 1000 + seconds;
}

function finishRun() {
  const timeBonus = Math.max(0, Math.round((COURSE.parSeconds - game.time) * COURSE.timeBonusPerSecond));
  if (game.state === 'landed') game.score += COURSE.landingBonus + timeBonus;
  game.endDetail =
    `Rings ${game.ringsPassed}/${game.ringsTotal} · Time ${game.time.toFixed(1)}s` +
    (game.state === 'landed' ? ` · Landing + time bonus ${COURSE.landingBonus + timeBonus}` : '');
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'ring') {
      game.ringsPassed++;
      const gained = COURSE.ringScore + (e.centred ? COURSE.cleanRingBonus : 0);
      game.score += gained;
      audio.ring(e.centred);
      showBanner(e.centred ? `Dead centre! +${gained}` : `Ring ${game.ringsPassed} +${gained}`, 1.6);
      if (game.ringsPassed === game.ringsTotal) showBanner('Course complete! Turn back and land on the strip', 4);
    } else if (e.type === 'airborne') {
      showBanner('Airborne! Follow the gold ring', 2.2);
    } else if (e.type === 'crash') {
      game.state = 'crashed';
      game.endTitle = 'CRASHED';
      audio.crash();
      finishRun();
      game.endDetail = `${e.why} ${game.endDetail}`;
    } else if (e.type === 'landed') {
      game.state = 'landed';
      game.endTitle = 'TOUCHDOWN!';
      audio.landed();
      finishRun();
    }
  }
}

// A camera is the plane with its nose attitude, for the renderer.
function cameraOf(p) {
  return { x: p.x, alt: p.alt + 2.1, z: p.z, heading: p.heading, pitch: p.pitch, bank: p.bank };
}

function drawBanner(now) {
  if (now > game.bannerUntil || !game.banner) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '700 30px system-ui, sans-serif';
  const w = ctx.measureText(game.banner).width + 44;
  ctx.fillStyle = 'rgba(10, 16, 22, 0.72)';
  ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - w / 2, 128, w, 48, 10); ctx.fill();
  ctx.fillStyle = '#ffd873';
  ctx.fillText(game.banner, VIEW.width / 2, 161);
  ctx.restore();
}

function drawTitle(t) {
  // A slow scenic pan behind the title card.
  const cam = { x: 60, alt: 120, z: 300 + t * 12, heading: 0.12 * Math.sin(t * 0.1), pitch: 0.02, bank: 0.05 * Math.sin(t * 0.23) };
  drawWorld(ctx, cam, world, t);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 24, 0.42)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffd873';
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillText('SUNCHASER VALLEY', VIEW.width / 2, 240);
  ctx.fillStyle = '#eaf4ff';
  ctx.font = '500 27px system-ui, sans-serif';
  ctx.fillText('Take off at dawn, thread all eight rings, and bring her home.', VIEW.width / 2, 292);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(10,16,22,0.78)';
  ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - 330, 340, 660, 208, 14); ctx.fill();
  ctx.fillStyle = '#cfe3f5';
  ctx.font = '500 22px system-ui, sans-serif';
  const lines = [
    'W / S — throttle      ↑ / ↓ — climb and descend',
    '← / → or A / D — bank and turn',
    'Rotate past 55 knots, chase the gold ring,',
    'then land gently back on the strip.',
    'M — mute      R — restart',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 386 + i * 33));
  ctx.fillStyle = '#8dff9a';
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.fillText('Press ENTER to fly', VIEW.width / 2, 606);
  ctx.restore();
}

function drawEnd(t) {
  drawWorld(ctx, cameraOf(plane), world, t);
  drawCockpit(ctx, plane, t);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 18, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.state === 'landed' ? '#8dff9a' : '#ff7a5c';
  ctx.font = '800 72px system-ui, sans-serif';
  ctx.fillText(game.endTitle, VIEW.width / 2, 300);
  ctx.fillStyle = '#eaf4ff';
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillText(`SCORE ${game.score}`, VIEW.width / 2, 356);
  ctx.font = '500 23px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3f5';
  ctx.fillText(game.endDetail, VIEW.width / 2, 402);
  ctx.fillStyle = '#8dff9a';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText('Press R to fly again', VIEW.width / 2, 470);
  ctx.restore();
}

// Staged scenes for the maker's screenshots: ?shot=<name> freezes a
// composed, representative frame of real gameplay.
function stagedScene(name) {
  const p = createPlane();
  if (name === 'takeoff') {
    p.z = 420; p.speed = 30; p.throttle = 1; p.pitch = 0.1; p.onGround = true;
    game.state = 'play'; game.time = 6.4; game.score = 0;
  } else if (name === 'ring') {
    p.x = 120; p.z = 1560; p.alt = 118; p.speed = 46; p.throttle = 0.85;
    p.heading = 0.22; p.bank = -0.16; p.pitch = 0.03; p.onGround = false; p.sink = 3.1;
    game.state = 'play'; game.time = 38.2; game.score = 1000; game.ringsPassed = 2;
    world.rings[0].passed = true; world.rings[1].passed = true;
  } else if (name === 'approach') {
    p.x = 6; p.z = 1500; p.alt = 64; p.speed = 29; p.throttle = 0.34;
    p.heading = Math.PI + 0.02; p.pitch = -0.05; p.onGround = false; p.sink = -2.6;
    game.state = 'play'; game.time = 121.7; game.score = 5200; game.ringsPassed = 8;
    for (const r of world.rings) r.passed = true;
    showBanner('On final — ease her down onto the strip', 60);
  } else {
    game.state = 'title';
  }
  plane = p;
}

const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  document.body.classList.add('shot');
  stagedScene(shotName);
}

let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000;
  let dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (shotName) dt = 0; // frozen composed frame for screenshots

  if (pressed('Enter') && game.state === 'title') { audio.unlock(); audio.click(); resetRun(); keys.delete('Enter'); }
  if (pressed('KeyR') && game.state !== 'title') { resetRun(); keys.delete('KeyR'); }
  if (pressed('KeyM')) { audio.setMuted(!audio.isMuted()); keys.delete('KeyM'); }

  if (game.state === 'play' && !shotName) {
    game.time += dt;
    const events = [];
    stepFlight(plane, world.rings, dt, events);
    handleEvents(events);
    audio.update(plane);
  }

  if (game.state === 'title') drawTitle(now);
  else if (game.state === 'play') {
    drawWorld(ctx, cameraOf(plane), world, now);
    drawCockpit(ctx, plane, now);
    drawHud(ctx, plane, game);
    drawBanner(now);
  } else drawEnd(now);

  if (shotName && !document.body.dataset.shotReady) {
    document.body.dataset.shotReady = shotName;
    document.title = `shot-ready:${shotName}`;
  }
  requestAnimationFrame(frame);
}

bindInput(window);
// A small handle for automated play-tests and curious pilots alike.
window.sunchaser = { game, world, get plane() { return plane; } };
requestAnimationFrame(frame);

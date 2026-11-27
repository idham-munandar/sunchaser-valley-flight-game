// Sunchaser Valley — the aeroplane and how it flies: state, keyboard
// input, and a forgiving arcade flight model with a real take-off roll,
// stalls, ring detection, landings and crashes.

import { FLIGHT, WORLD, COURSE } from './config.js';
import { terrainHeight } from './world.js';

export function createPlane() {
  return {
    x: WORLD.runway.x, z: WORLD.runway.zStart + 60, alt: 0, // metres above the valley floor
    heading: 0,          // radians, 0 = north (+z), positive turns east
    pitch: 0,            // radians, positive = nose up
    bank: 0,             // radians, positive = right wing down
    speed: 0,            // m/s
    throttle: 0,         // 0..1
    sink: 0,             // m/s vertical speed, positive = climbing
    onGround: true,
    stalled: false,
    crashed: false,
    landed: false,
    propPhase: 0,
  };
}

// Keyboard state, shared by the flight model and the menus.
export const keys = new Set();
export function bindInput(window_) {
  window_.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  window_.addEventListener('keyup', (e) => keys.delete(e.code));
}
export function pressed(code) { return keys.has(code); }

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DEG = Math.PI / 180;

// Advance the flight model by dt seconds. events collects things the
// game shell reacts to: {type:'ring', ring, centred} and {type:'crash'}
// and {type:'landed'}.
export function stepFlight(p, rings, dt, events) {
  if (p.crashed || p.landed) return;

  // Throttle: W/S (or Shift/Ctrl) ease it up and down.
  if (pressed('KeyW') || pressed('ShiftLeft')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (pressed('KeyS') || pressed('ControlLeft')) p.throttle = clamp(p.throttle - dt * 0.7, 0, 1);

  // Controls: arrows (or A/D) bank and pitch the aircraft.
  const bankIn = (pressed('ArrowRight') || pressed('KeyD') ? 1 : 0) - (pressed('ArrowLeft') || pressed('KeyA') ? 1 : 0);
  const pitchInput = (pressed('ArrowUp') ? 1 : 0) - (pressed('ArrowDown') ? 1 : 0);
  const targetBank = bankIn * FLIGHT.maxBankDeg * DEG;
  const bankStep = FLIGHT.bankRateDeg * DEG * dt;
  p.bank += clamp(targetBank - p.bank, -bankStep, bankStep);

  // Speed chases the throttle setting; drag grows with speed squared-ish.
  const thrust = p.throttle * (p.onGround ? FLIGHT.groundRoll : FLIGHT.airAccel);
  const climbDrag = p.onGround ? 0 : Math.max(0, Math.sin(p.pitch)) * 6.5 * (p.speed / FLIGHT.maxSpeed);
  p.speed += (thrust - FLIGHT.drag * p.speed * 0.14 - climbDrag * 0.14) * dt * 3.2;
  p.speed = clamp(p.speed, 0, FLIGHT.maxSpeed * 1.12);
  if (p.onGround && p.throttle === 0) p.speed = Math.max(0, p.speed - 6 * dt);

  const targetPitch = pitchInput * (pitchInput > 0 ? FLIGHT.maxPitchDeg : -FLIGHT.minPitchDeg) * DEG;
  const pitchStep = FLIGHT.pitchRateDeg * DEG * dt;
  p.pitch += clamp(targetPitch - p.pitch, -pitchStep, pitchStep);

  if (p.onGround) {
    // Rolling: steering nudges the nose a little; the strip does the rest.
    p.heading += bankIn * 0.12 * dt * (p.speed / FLIGHT.maxSpeed);
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.alt = 0; p.sink = 0;
    // Rotation: enough speed and a pull on the stick lifts her off.
    if (p.speed > FLIGHT.rotateSpeed && p.pitch > 3 * DEG) {
      p.onGround = false;
      events.push({ type: 'airborne' });
    }
    // Running out of strip still on the ground is a crash into the rough.
    const r = WORLD.runway;
    if (p.z > r.zEnd + 240 || Math.abs(p.x - r.x) > 90) {
      p.crashed = true; events.push({ type: 'crash', why: 'You ran off the end of the strip.' });
    }
    return;
  }

  // Airborne: turning comes from bank, scaled by speed.
  p.heading += Math.tan(p.bank) * FLIGHT.turnFactor * p.speed * dt * 3.4;
  p.stalled = p.speed < FLIGHT.stallSpeed;
  const lift = clamp(p.speed / FLIGHT.rotateSpeed, 0, 1);
  let climb = Math.sin(p.pitch) * p.speed * lift;
  if (p.stalled) climb -= (FLIGHT.stallSpeed - p.speed) * 0.9;
  p.sink = climb;
  p.alt += climb * dt;
  p.x += Math.sin(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.z += Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.alt = Math.min(p.alt, WORLD.ceiling);

  // Rings: crossing a ring's plane inside its hoop scores.
  for (const ring of rings) {
    if (ring.passed) continue;
    const dz = ring.z - p.z;
    if (Math.abs(dz) < Math.max(2.2, p.speed * dt)) {
      const dx = p.x - ring.x, dy = p.alt - ring.y;
      const dist = Math.hypot(dx, dy);
      if (dist < COURSE.ringRadius) {
        ring.passed = true;
        events.push({ type: 'ring', ring, centred: dist < COURSE.ringRadius * 0.45 });
      }
    }
  }

  // The ground: runway forgiveness, everywhere else is a hillside.
  const ground = terrainHeight(p.x, p.z);
  const r = WORLD.runway;
  const overStrip = p.x > r.x - r.halfWidth - 6 && p.x < r.x + r.halfWidth + 6 && p.z > r.zStart - 40 && p.z < r.zEnd + 40;
  if (p.alt <= ground + 0.4 && p.sink <= 0.5) {
    if (overStrip && ground === 0 && p.sink > -FLIGHT.landMaxSink && p.speed < FLIGHT.landMaxSpeed && Math.abs(p.bank) < 14 * DEG) {
      p.alt = 0; p.landed = true;
      events.push({ type: 'landed' });
    } else if (overStrip && ground === 0 && p.speed < FLIGHT.landMaxSpeed && p.sink <= -FLIGHT.landMaxSink) {
      p.crashed = true; events.push({ type: 'crash', why: 'A hard arrival — the gear folded.' });
    } else {
      p.crashed = true;
      events.push({ type: 'crash', why: ground > 4 ? 'You flew into the hillside.' : 'You put her down off the strip.' });
    }
  }
  p.propPhase += dt * (4 + p.throttle * 46);
}

// Compass helpers for the HUD: heading in degrees, 000–359.
export function headingDeg(p) {
  return ((p.heading / DEG) % 360 + 360) % 360;
}
export function speedKnots(p) { return p.speed * 1.944; }
export function altFeet(p) { return p.alt * 3.281; }

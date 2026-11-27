// Sunchaser Valley — the cockpit: a framed canopy, a dark instrument
// panel with four lit gauges, a moving yoke and throttle quadrant, the
// propeller blur ahead, and the HUD readouts the brief asks for —
// altitude, speed and heading always on show.

import { VIEW, COLOURS } from './config.js';
import { headingDeg, speedKnots, altFeet } from './flight.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// One round instrument: bezel, face, ticks, a needle at value01 (0..1 of
// its sweep) and a label under it.
function gauge(ctx, x, y, r, label, value01, needleColour = '#ffb62e') {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  g.addColorStop(0, '#2c313a');
  g.addColorStop(1, '#14171c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#565e6a';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(230,238,245,0.8)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i * (Math.PI * 1.5 / 10);
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.8;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, value01)) * Math.PI * 1.5;
  ctx.strokeStyle = needleColour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
  ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = '#0c0e11';
  ctx.beginPath(); ctx.arc(x, y, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9fb4c4';
  ctx.font = `600 ${Math.round(r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.52);
}

// The artificial horizon: a little world that banks and pitches with
// the real one.
function horizonGauge(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bank);
  const lift = plane.pitch * r * 2.4;
  ctx.fillStyle = '#3f7fbf';
  ctx.fillRect(-r, -r + lift, r * 2, r * 2);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r, lift, r * 2, r * 2);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(-r, lift - 1, r * 2, 2);
  ctx.restore();
  ctx.strokeStyle = '#565e6a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffb62e'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x - r * 0.16, y + r * 0.14);
  ctx.moveTo(x + r * 0.55, y); ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.16, y + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#9fb4c4';
  ctx.font = `600 ${Math.round(r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('ATT', x, y + r * 0.55);
}

export function drawCockpit(ctx, plane, t) {
  const W = VIEW.width, H = VIEW.height;
  const panelTop = H * 0.66;

  // Propeller blur: two soft blades sweeping the nose ahead.
  ctx.save();
  ctx.translate(W / 2, panelTop + 26);
  const blade = (plane.propPhase % (Math.PI)) ;
  ctx.fillStyle = 'rgba(30,30,34,0.10)';
  for (const off of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(blade + off);
    ctx.beginPath();
    ctx.ellipse(0, -48, 10, 50, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Canopy frame: side pillars and a top rail, so the pilot sits inside.
  ctx.fillStyle = '#191d23';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(120, 0); ctx.lineTo(196, H * 0.6); ctx.lineTo(120, H); ctx.lineTo(0, H);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W - 120, 0); ctx.lineTo(W - 196, H * 0.6); ctx.lineTo(W - 120, H); ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 34, W, 3);

  // The dashboard slab.
  const pg = ctx.createLinearGradient(0, panelTop, 0, H);
  pg.addColorStop(0, '#262b33');
  pg.addColorStop(0.12, COLOURS.panel);
  pg.addColorStop(1, '#14171b');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(110, H);
  ctx.lineTo(168, panelTop + 26);
  ctx.quadraticCurveTo(W / 2, panelTop - 26, W - 168, panelTop + 26);
  ctx.lineTo(W - 110, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Glare shield strip with the compass heading tape.
  ctx.fillStyle = '#101216';
  roundRect(ctx, W / 2 - 130, panelTop - 20, 260, 34, 8); ctx.fill();
  ctx.fillStyle = COLOURS.hud;
  ctx.font = '700 21px ui-monospace, monospace';
  ctx.textAlign = 'center';
  const hdg = Math.round(headingDeg(plane));
  ctx.fillText(`HDG ${String(hdg).padStart(3, '0')}°`, W / 2, panelTop + 4);

  // Gauges: airspeed, attitude, altimeter, and a throttle quadrant.
  const gy = panelTop + 92, gr = 52;
  gauge(ctx, W / 2 - 252, gy, gr, 'AIRSPEED', speedKnots(plane) / 160);
  horizonGauge(ctx, W / 2 - 126, gy, gr, plane);
  gauge(ctx, W / 2 + 126, gy, gr, 'ALTIMETER', altFeet(plane) / 3000);
  gauge(ctx, W / 2 + 252, gy, gr, 'VERT SPD', (plane.sink + 12) / 24, '#8dff9a');

  // Digital readouts inside the panel, bright and unambiguous.
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillStyle = COLOURS.hud;
  ctx.fillText(`${Math.round(speedKnots(plane))} KT`, W / 2 - 252, gy + gr + 24);
  ctx.fillText(`${Math.round(altFeet(plane))} FT`, W / 2 + 126, gy + gr + 24);
  ctx.fillStyle = plane.stalled ? '#ff5a4e' : COLOURS.hud;
  ctx.fillText(plane.stalled ? 'STALL' : `${plane.sink >= 0 ? '+' : ''}${Math.round(plane.sink * 197)} FPM`, W / 2 + 252, gy + gr + 24);

  // Yoke: a column and wheel that lean with the controls.
  ctx.save();
  ctx.translate(W / 2 + plane.bank * 120, H - 66 + plane.pitch * 90);
  ctx.rotate(plane.bank * 0.8);
  ctx.strokeStyle = '#0d0f12';
  ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(0, 74); ctx.lineTo(0, 8); ctx.stroke();
  ctx.strokeStyle = '#2e343d';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-52, -6); ctx.quadraticCurveTo(0, 16, 52, -6);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(-52, -8, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(52, -8, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  // Throttle lever on the right of the panel.
  const tx = W - 268, ty = panelTop + 52;
  ctx.fillStyle = '#101216';
  roundRect(ctx, tx, ty, 26, 108, 9); ctx.fill();
  const knobY = ty + 96 - plane.throttle * 84;
  ctx.fillStyle = '#c33';
  roundRect(ctx, tx - 5, knobY - 9, 36, 18, 7); ctx.fill();
  ctx.fillStyle = '#9fb4c4';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('THR', tx + 13, ty + 128);

  // Warning lamps.
  const lamp = (x, label, on, colour) => {
    ctx.fillStyle = on ? colour : '#23262c';
    roundRect(ctx, x, panelTop + 34, 62, 20, 5); ctx.fill();
    ctx.fillStyle = on ? '#14100a' : '#5b636e';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(label, x + 31, panelTop + 48);
  };
  lamp(238, 'STALL', plane.stalled, '#ff5a4e');
  lamp(308, 'GEAR', plane.onGround, '#8dff9a');
  lamp(378, 'LOW ALT', !plane.onGround && plane.alt < 26, '#ffcf6e');
}

// The HUD: bright readouts pinned to the glass, a crosshair, and a
// pitch ladder that slides with the nose.
export function drawHud(ctx, plane, game) {
  const W = VIEW.width;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '700 25px ui-monospace, monospace';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 5;
  ctx.fillStyle = COLOURS.hud;
  ctx.fillText(`ALT ${String(Math.round(altFeet(plane))).padStart(4, ' ')} FT`, 26, 44);
  ctx.fillText(`SPD ${String(Math.round(speedKnots(plane))).padStart(3, ' ')} KT`, 26, 78);
  const hdg = String(Math.round(headingDeg(plane))).padStart(3, '0');
  ctx.fillText(`HDG ${hdg}°`, 26, 112);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.fillText(`SCORE ${game.score}`, W - 26, 44);
  ctx.fillStyle = COLOURS.hud;
  ctx.fillText(`RINGS ${game.ringsPassed}/${game.ringsTotal}`, W - 26, 78);
  ctx.fillText(`TIME ${game.time.toFixed(1)}`, W - 26, 112);

  // Crosshair and a simple pitch ladder.
  const cx = W / 2, cy = VIEW.height * VIEW.horizonBase + plane.pitch * 300;
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(141,255,154,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, VIEW.height * 0.42, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, VIEW.height * 0.42); ctx.lineTo(cx - 18, VIEW.height * 0.42);
  ctx.moveTo(cx + 18, VIEW.height * 0.42); ctx.lineTo(cx + 30, VIEW.height * 0.42);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(141,255,154,0.4)';
  for (const off of [-64, -32, 32, 64]) {
    const y = cy + off;
    if (y < 60 || y > VIEW.height * 0.6) continue;
    ctx.beginPath(); ctx.moveTo(cx - 44, y); ctx.lineTo(cx - 14, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 14, y); ctx.lineTo(cx + 44, y); ctx.stroke();
  }
  ctx.restore();
}

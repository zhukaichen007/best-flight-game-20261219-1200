// hud.js — lit instruments: compass tape, speed and altitude tapes, artificial
// horizon, round gauges, throttle quadrant, minimap, mission card, screens.
import { VIEW, PALETTE, clampNumber, wrapDegrees, compassPoint, formatClock } from './config.js';
import { roundRect } from './render.js';
import { coastLineX } from './world.js';
import { CONTROL_LINES } from './input.js';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PALETTE.panel; roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.6; ctx.stroke();
}
function label(ctx, text, x, y, colour = '#9fc6e8', size = 13, align = 'center') {
  ctx.fillStyle = colour; ctx.font = `bold ${size}px Trebuchet MS, sans-serif`;
  ctx.textAlign = align; ctx.fillText(text, x, y);
}
export function drawCompassTape(ctx, plane) {
  const cx = VIEW.width / 2, y = 14, w = 470, h = 52;
  panel(ctx, cx - w / 2, y, w, h, 12);
  ctx.save(); roundRect(ctx, cx - w / 2, y, w, h, 12); ctx.clip();
  for (let offset = -70; offset <= 70; offset += 5) {
    const heading = wrapDegrees(Math.round((plane.headingDeg + offset) / 5) * 5);
    const exactOffset = ((heading - plane.headingDeg + 540) % 360) - 180;
    const x = cx + exactOffset * 3.1;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? '#eaf6ff' : 'rgba(180,220,250,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, y + h - 8); ctx.lineTo(x, y + h - (major ? 24 : 16)); ctx.stroke();
    if (major) label(ctx, heading === 0 ? 'N' : heading === 90 ? 'E' : heading === 180 ? 'S' : heading === 270 ? 'W'
      : String(heading / 10).padStart(2, '0'), x, y + 24, heading % 90 === 0 ? PALETTE.hudAmber : '#eaf6ff', 17);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath(); ctx.moveTo(cx - 9, y + h + 2); ctx.lineTo(cx + 9, y + h + 2); ctx.lineTo(cx, y + h + 14); ctx.closePath(); ctx.fill();
  panel(ctx, cx - 74, y + h + 15, 148, 34, 9);
  label(ctx, `HDG ${String(Math.round(plane.headingDeg)).padStart(3, '0')}° ${compassPoint(plane.headingDeg)}`,
    cx, y + h + 38, '#ffffff', 19);
}
export function drawSpeedTape(ctx, plane) {
  drawVerticalTape(ctx, 26, 150, plane.speedKt, 10, 'KT', 'IAS',
    plane.stalled ? PALETTE.hudRed : '#ffffff',
    (v) => v < 62 ? 'rgba(255,80,80,0.5)' : v > 185 ? 'rgba(255,184,77,0.5)' : null);
}
export function drawAltitudeTape(ctx, plane) {
  drawVerticalTape(ctx, VIEW.width - 118, 150, plane.altFt, 200, 'FT', 'ALT', '#ffffff', null, 100);
  const vs = Math.round(plane.verticalFpm / 50) * 50;
  panel(ctx, VIEW.width - 128, 92, 112, 44, 10);
  label(ctx, 'V/S', VIEW.width - 72, 110, '#9fc6e8', 12);
  label(ctx, `${vs > 0 ? '+' : ''}${vs}`, VIEW.width - 72, 131,
    vs < -700 ? PALETTE.hudRed : PALETTE.hudGreen, 18);
}
function drawVerticalTape(ctx, x, y, value, step, unit, title, valueColour, bandColour, roundTo = 1) {
  const w = 92, h = 320, cy = y + h / 2;
  panel(ctx, x, y, w, h, 12);
  label(ctx, title, x + w / 2, y + 24, '#9fc6e8', 14);
  ctx.save(); roundRect(ctx, x, y + 30, w, h - 42, 10); ctx.clip();
  const pxPerUnit = (h - 70) / (step * 6);
  const first = Math.floor((value - step * 3.4) / step) * step;
  for (let v = first; v <= value + step * 3.4; v += step) {
    if (v < 0) continue;
    const yy = cy - (v - value) * pxPerUnit;
    const band = bandColour && bandColour(v);
    if (band) { ctx.fillStyle = band; ctx.fillRect(x + 4, yy - step * pxPerUnit / 2, 12, step * pxPerUnit); }
    ctx.strokeStyle = 'rgba(220,240,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w - 20, yy); ctx.lineTo(x + w - 6, yy); ctx.stroke();
    label(ctx, String(v), x + w - 27, yy + 6, '#dcefff', 16, 'right');
  }
  ctx.restore();
  ctx.fillStyle = '#0d2c46'; roundRect(ctx, x + 6, cy - 24, w - 12, 48, 9); ctx.fill();
  ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 2.2; ctx.stroke();
  label(ctx, String(Math.round(value / roundTo) * roundTo), x + w / 2 - 10, cy + 9, valueColour, value >= 1000 ? 22 : 27);
  label(ctx, unit, x + w - 20, cy + 8, PALETTE.hudAmber, 14);
}
export function drawArtificialHorizon(ctx, cx, cy, radius, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.rollDeg * Math.PI / 180);
  const pitchPx = clampNumber(plane.pitchDeg, -32, 32) * radius / 34;
  ctx.fillStyle = '#3d8fd1'; ctx.fillRect(-radius * 1.6, -radius * 1.6 + pitchPx, radius * 3.2, radius * 1.6);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-radius * 1.6, pitchPx, radius * 3.2, radius * 1.6);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-radius * 1.6, pitchPx - 2, radius * 3.2, 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
  for (const deg of [-20, -10, 10, 20]) {
    const yy = pitchPx - deg * radius / 34, w = radius * (Math.abs(deg) === 10 ? 0.34 : 0.22);
    ctx.beginPath(); ctx.moveTo(-w, yy); ctx.lineTo(w, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#d9ecfa'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.62, cy); ctx.lineTo(cx - radius * 0.2, cy); ctx.lineTo(cx - radius * 0.2, cy + 8);
  ctx.moveTo(cx + radius * 0.62, cy); ctx.lineTo(cx + radius * 0.2, cy); ctx.lineTo(cx + radius * 0.2, cy + 8);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'ATT', cx, cy + radius + 17, '#9fc6e8', 12);
}
export function drawRoundGauge(ctx, cx, cy, radius, title, valueText, fraction, colour, warn) {
  ctx.fillStyle = '#0b1c2c'; ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = warn ? PALETTE.hudRed : '#cfe6f8'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(220,240,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * radius * 0.8, cy + Math.sin(a) * radius * 0.8);
    ctx.lineTo(cx + Math.cos(a) * radius * 0.93, cy + Math.sin(a) * radius * 0.93);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clampNumber(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * radius * 0.74, cy + Math.sin(needle) * radius * 0.74); ctx.stroke();
  ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  label(ctx, title, cx, cy + radius * 0.52, '#9fc6e8', 12);
  label(ctx, valueText, cx, cy + radius + 17, warn ? PALETTE.hudRed : '#ffffff', 15);
}
export function drawInstrumentPanel(ctx, plane, state) {
  const y = VIEW.height - 118;
  const grad = ctx.createLinearGradient(0, y, 0, VIEW.height);
  grad.addColorStop(0, 'rgba(13,28,42,0.92)'); grad.addColorStop(1, 'rgba(6,14,22,0.96)');
  ctx.fillStyle = grad; ctx.fillRect(0, y, VIEW.width, 118);
  ctx.fillStyle = 'rgba(150,210,255,0.5)'; ctx.fillRect(0, y, VIEW.width, 2);
  drawArtificialHorizon(ctx, 92, y + 56, 44, plane);
  drawRoundGauge(ctx, 212, y + 54, 40, 'IAS KT', `${Math.round(plane.speedKt)}`, plane.speedKt / 230,
    plane.stalled ? PALETTE.hudRed : PALETTE.hudAmber, plane.stalled);
  drawRoundGauge(ctx, 322, y + 54, 40, 'ALT FT', `${Math.round(plane.altFt / 10) * 10}`, (plane.altFt % 1000) / 1000, '#7dd7ff', false);
  drawRoundGauge(ctx, 432, y + 54, 40, 'FUEL', `${Math.round(plane.fuel)}%`, plane.fuel / 100,
    plane.fuel < 18 ? PALETTE.hudRed : PALETTE.hudGreen, plane.fuel < 18);
  drawRoundGauge(ctx, 542, y + 54, 40, 'HULL', `${Math.round(plane.hull)}%`, plane.hull / 100,
    plane.hull < 45 ? PALETTE.hudRed : '#ffd97d', plane.hull < 45);
  drawThrottleQuadrant(ctx, 640, y, plane);
  drawWarningLights(ctx, 760, y, plane, state);
  label(ctx, 'SKYTHREAD ST-8 · EMBER COAST', 1252, y + 112, 'rgba(159,198,232,0.8)', 12, 'right');
}
function drawThrottleQuadrant(ctx, cx, panelY, plane) {
  label(ctx, 'THR', cx, panelY + 20, '#9fc6e8', 13);
  ctx.fillStyle = '#0b1c2c'; roundRect(ctx, cx - 17, panelY + 28, 34, 66, 8); ctx.fill();
  ctx.strokeStyle = '#cfe6f8'; ctx.lineWidth = 2; ctx.stroke();
  const fillH = plane.throttle * 58;
  const grad = ctx.createLinearGradient(0, panelY + 90, 0, panelY + 30);
  grad.addColorStop(0, '#3fae5a'); grad.addColorStop(0.7, '#ffb84d'); grad.addColorStop(1, '#ff5d5d');
  ctx.fillStyle = grad; roundRect(ctx, cx - 12, panelY + 90 - fillH, 24, fillH, 5); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 20, panelY + 88 - fillH, 40, 5);
  label(ctx, `${Math.round(plane.throttle * 100)}%`, cx, panelY + 112, '#ffffff', 14);
}
function drawWarningLights(ctx, x, panelY, plane, state) {
  const lamps = [
    ['STALL', plane.stalled, PALETTE.hudRed],
    ['FUEL', plane.fuel < 18, PALETTE.hudAmber],
    ['GEAR', state.phase === 'landing', PALETTE.hudGreen],
    ['RING', state.phase === 'rings', '#7dd7ff'],
  ];
  lamps.forEach(([text, lit, colour], i) => {
    const lx = x + (i % 2) * 86, ly = panelY + 24 + Math.floor(i / 2) * 42;
    ctx.fillStyle = lit ? colour : 'rgba(40,60,80,0.85)';
    roundRect(ctx, lx, ly, 76, 32, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    label(ctx, text, lx + 38, ly + 22, lit ? '#12202e' : '#7d9bb8', 15);
  });
}
export function drawMissionCard(ctx, state) {
  panel(ctx, 26, 14, 300, 118, 12);
  label(ctx, state.mission.name.toUpperCase(), 44, 42, PALETTE.hudAmber, 17, 'left');
  const goal = state.phase === 'landing' ? 'LAND ON RWY 36' : `RING ${Math.min(state.ringIndex + 1, 8)} / 8 · ${state.nextRingLabel}`;
  label(ctx, goal, 44, 70, '#ffffff', 19, 'left');
  label(ctx, `SCORE ${state.score}   COMBO ×${state.combo}`, 44, 96, PALETTE.hudGreen, 16, 'left');
  label(ctx, `TIME ${formatClock(state.elapsed)}   PAR ${formatClock(state.mission.parSeconds)}`, 44, 119, '#b9d6ee', 15, 'left');
}
export function drawMinimap(ctx, plane, rings, ringIndex) {
  const x = VIEW.width - 236, y = VIEW.height - 316, w = 210, h = 186;
  panel(ctx, x, y, w, h, 12);
  label(ctx, 'EMBER COAST', x + w / 2, y + 20, '#9fc6e8', 13);
  const mapX = (wx) => x + 12 + (wx + 2400) / 6400 * (w - 24);
  const mapY = (wz) => y + h - 14 - (wz + 2200) / 8600 * (h - 46);
  ctx.save(); roundRect(ctx, x + 6, y + 26, w - 12, h - 34, 8); ctx.clip();
  ctx.fillStyle = '#1d6f8e'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#6fa34e'; ctx.beginPath();
  for (let wz = -2200; wz <= 6400; wz += 400) {
    const px = mapX(coastLineX(wz)), py = mapY(wz);
    wz === -2200 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c9a94e'; ctx.beginPath(); ctx.arc(mapX(1500), mapY(2600), 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f4f7fa'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(mapX(0), mapY(-200)); ctx.lineTo(mapX(0), mapY(1500)); ctx.stroke();
  rings.forEach((ring, i) => {
    ctx.strokeStyle = ring.passed ? PALETTE.hudGreen : i === ringIndex ? PALETTE.hudAmber : 'rgba(160,225,255,0.8)';
    ctx.lineWidth = i === ringIndex ? 3.4 : 2;
    ctx.beginPath(); ctx.arc(mapX(ring.x), mapY(ring.z), i === ringIndex ? 8 : 6, 0, Math.PI * 2); ctx.stroke();
  });
  ctx.restore();
  const px = mapX(plane.x), py = mapY(plane.z), rad = plane.headingDeg * Math.PI / 180;
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#e8641e'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + Math.sin(rad) * 11, py - Math.cos(rad) * 11);
  ctx.lineTo(px - Math.cos(rad) * 7, py - Math.sin(rad) * 7);
  ctx.lineTo(px + Math.cos(rad) * 7, py + Math.sin(rad) * 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  label(ctx, 'N ↑', x + w - 30, y + 20, PALETTE.hudAmber, 14);
}
export function drawCentreReticle(ctx, state, targetScreen) {
  const cx = VIEW.width / 2, cy = 330;
  ctx.strokeStyle = 'rgba(234,246,255,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 21, cy); ctx.moveTo(cx + 21, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 34); ctx.lineTo(cx, cy - 21); ctx.moveTo(cx, cy + 21); ctx.lineTo(cx, cy + 34);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  if (targetScreen) drawTargetArrow(ctx, cx, cy, targetScreen);
  if (state.banner) {
    const alpha = clampNumber(state.bannerTime, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;
    label(ctx, state.banner, cx, 168, PALETTE.hudAmber, 40);
    if (state.bannerSub) label(ctx, state.bannerSub, cx, 200, '#ffffff', 21);
    ctx.restore();
  }
}
function drawTargetArrow(ctx, cx, cy, target) {
  const dx = target.x - cx, dy = target.y - cy;
  if (Math.hypot(dx, dy) < 70) return;
  const angle = Math.atan2(dy, dx);
  const ax = cx + Math.cos(angle) * 74, ay = cy + Math.sin(angle) * 74;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(angle);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-10, -10); ctx.lineTo(-4, 0); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
  ctx.restore();
}
export function drawStallWarning(ctx, plane, timeSeconds) {
  if (!plane.stalled) return;
  if ((timeSeconds % 0.8) > 0.55) return;
  ctx.fillStyle = 'rgba(160,20,20,0.88)'; roundRect(ctx, 520, 250, 240, 52, 12); ctx.fill();
  label(ctx, '⚠ STALL — NOSE DOWN', 640, 284, '#ffffff', 24);
}
export function drawTitleScreen(ctx, state, timeSeconds) {
  ctx.fillStyle = 'rgba(6,16,28,0.44)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  label(ctx, 'SKYTHREAD', 640, 148, '#ffffff', 92);
  label(ctx, 'Ring Runner over Ember Coast', 640, 192, PALETTE.hudAmber, 34);
  label(ctx, 'Thread 8 glowing rings over coast, river, town and ridge — then grease it onto RWY 36.', 640, 232, '#dcefff', 21);
  state.missions.forEach((mission, i) => {
    const x = 250 + i * 270, y = 286, selected = state.missionIndex === i;
    ctx.fillStyle = selected ? 'rgba(232,100,30,0.92)' : 'rgba(10,28,44,0.88)';
    roundRect(ctx, x, y, 250, 118, 14); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd97d' : PALETTE.panelEdge; ctx.lineWidth = selected ? 3.4 : 1.8; ctx.stroke();
    label(ctx, `${i + 1} · ${mission.name}`, x + 125, y + 38, '#ffffff', 20);
    wrapLabel(ctx, mission.brief, x + 125, y + 66, 216, 17, '#e8f3ff');
  });
  const pulse = 0.72 + Math.sin(timeSeconds * 3.4) * 0.28;
  ctx.save(); ctx.globalAlpha = pulse;
  label(ctx, 'PRESS ENTER OR CLICK TO FLY', 640, 472, PALETTE.hudGreen, 34);
  ctx.restore();
  label(ctx, 'Arrows/WASD fly · Shift/Ctrl throttle · Space boost · B brake · hold mouse to steer · C cockpit', 640, 516, '#dcefff', 20);
  label(ctx, 'H help · P pause · R restart · M mute · best score ' + state.bestScore, 640, 548, '#9fc6e8', 18);
}
function wrapLabel(ctx, text, cx, y, maxWidth, size, colour) {
  ctx.font = `bold ${size}px Trebuchet MS, sans-serif`;
  const words = text.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      label(ctx, line, cx, yy, colour, size); line = word; yy += size + 5;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) label(ctx, line, cx, yy, colour, size);
}
export function drawHelpScreen(ctx) {
  ctx.fillStyle = 'rgba(6,16,28,0.78)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 92, 600, 500, 18);
  label(ctx, 'PILOT BRIEFING', 640, 150, PALETTE.hudAmber, 38);
  CONTROL_LINES.forEach(([key, what], i) => {
    label(ctx, key, 560, 204 + i * 36, '#ffffff', 20, 'right');
    label(ctx, what, 584, 204 + i * 36, '#b9d6ee', 20, 'left');
  });
  label(ctx, 'Rings in order. Centre hits and combos pay. Watch fuel, stall and sink rate.', 640, 548, PALETTE.hudGreen, 19);
  label(ctx, 'Press H or Esc to return', 640, 580, '#9fc6e8', 17);
}
export function drawPauseScreen(ctx, state) {
  ctx.fillStyle = 'rgba(6,16,28,0.62)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  label(ctx, 'PAUSED', 640, 300, '#ffffff', 64);
  label(ctx, `${state.mission.name} · score ${state.score} · ${formatClock(state.elapsed)}`, 640, 348, PALETTE.hudAmber, 24);
  label(ctx, 'P / Esc resume · R restart sortie · H help', 640, 394, '#dcefff', 21);
}
export function drawResultsScreen(ctx, state, plane) {
  ctx.fillStyle = 'rgba(6,16,28,0.58)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 390, 108, 500, 452, 20);
  const won = state.outcome === 'landed';
  label(ctx, won ? 'SORTIE COMPLETE' : 'SORTIE ENDED', 640, 172, won ? PALETTE.hudGreen : PALETTE.hudRed, 42);
  label(ctx, state.outcomeLabel, 640, 212, '#ffffff', 23);
  label(ctx, state.grade, 640, 302, PALETTE.hudAmber, 96);
  const rows = [
    ['Rings threaded', `${state.ringsPassed} / 8`],
    ['Ring + combo points', String(state.ringPoints)],
    ['Landing points', String(state.landingPoints)],
    ['Time', `${formatClock(state.elapsed)} (par ${formatClock(state.mission.parSeconds)})`],
    ['Fuel / hull left', `${Math.round(plane.fuel)}% / ${Math.round(plane.hull)}%`],
    ['FINAL SCORE', String(state.score)],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, 600, 352 + i * 32, '#9fc6e8', 20, 'right');
    label(ctx, v, 624, 352 + i * 32, i === rows.length - 1 ? PALETTE.hudAmber : '#ffffff', 21, 'left');
  });
  label(ctx, 'Enter fly again · T title screen', 640, 592, PALETTE.hudGreen, 21);
}
export function drawVignette(ctx) {
  const grad = ctx.createRadialGradient(640, 340, 380, 640, 360, 820);
  grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(4,10,18,0.34)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

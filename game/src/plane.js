// plane.js — the aircraft: flight model (throttle, stall, coordinated turns,
// fuel burn, gusts) and the chase-view drawing of the built-up airframe.
import { PLANE_LIMITS, clampNumber, wrapDegrees } from './config.js';

export function createPlane() {
  return {
    x: 0, z: -1750, altFt: 850, headingDeg: 0, pitchDeg: 2, rollDeg: 0,
    speedKt: 118, throttle: 0.62, verticalFpm: 0,
    fuel: PLANE_LIMITS.fuelStart, hull: PLANE_LIMITS.hullStart,
    stalled: false, onGround: false, propAngle: 0, gustPhase: 0,
  };
}
export function resetPlaneForSortie(plane, mission) {
  Object.assign(plane, createPlane());
  if (mission.id === 'dusk') plane.fuel = 55;
  return plane;
}
// One physics step. steer is pilot intention; wind is the mission's weather.
export function stepFlightModel(plane, steer, dt, wind) {
  const authority = clampNumber(plane.speedKt / 110, 0.35, 1.25); // controls bite with speed
  const targetRoll = steer.roll * PLANE_LIMITS.maxRollDeg;
  plane.rollDeg += (targetRoll - plane.rollDeg) * Math.min(1, dt * 3.2 * authority);
  if (steer.roll === 0) plane.rollDeg += (0 - plane.rollDeg) * Math.min(1, dt * 1.6);
  const targetPitch = steer.pitch * PLANE_LIMITS.maxPitchDeg;
  plane.pitchDeg += (targetPitch - plane.pitchDeg) * Math.min(1, dt * 2.4 * authority);
  if (steer.pitch === 0) plane.pitchDeg += (1.5 - plane.pitchDeg) * Math.min(1, dt * 0.9);

  plane.throttle = clampNumber(plane.throttle + steer.throttleDelta * dt * 0.55, 0, 1);
  const boost = steer.boost && plane.fuel > 1 ? 1 : 0;
  const targetSpeed = 42 + plane.throttle * 128 + boost * 34
    - plane.pitchDeg * 1.15 - (steer.brake ? 46 : 0);
  plane.speedKt += (clampNumber(targetSpeed, 34, PLANE_LIMITS.boostKt) - plane.speedKt) * Math.min(1, dt * 0.55);

  plane.stalled = plane.speedKt < PLANE_LIMITS.stallKt && !plane.onGround;
  if (plane.stalled) plane.pitchDeg -= dt * 26; // the nose drops, as it should

  // Coordinated turn: bank makes heading, faster flight turns wider.
  const turnRate = Math.tan(plane.rollDeg * Math.PI / 180) * 1091 / Math.max(60, plane.speedKt);
  plane.headingDeg = wrapDegrees(plane.headingDeg + turnRate * dt * 1.12);

  const climbFpm = Math.sin(plane.pitchDeg * Math.PI / 180) * plane.speedKt * 101.3
    - (plane.stalled ? 1500 : 0);
  plane.verticalFpm += (climbFpm - plane.verticalFpm) * Math.min(1, dt * 2.2);
  plane.altFt = clampNumber(plane.altFt + plane.verticalFpm / 60 * dt, 0, PLANE_LIMITS.ceilingFt);

  const speedMs = plane.speedKt * 0.5144;
  const rad = plane.headingDeg * Math.PI / 180;
  plane.gustPhase += dt;
  const gust = wind.gustKt * Math.sin(plane.gustPhase * 0.9) * 0.5144;
  plane.x += (Math.sin(rad) * speedMs + wind.eastMs + gust) * dt;
  plane.z += (Math.cos(rad) * speedMs + wind.northMs) * dt;
  plane.propAngle += dt * (14 + plane.throttle * 46);
  plane.fuel = Math.max(0, plane.fuel - dt * (0.16 + plane.throttle * 0.5 + boost * 0.9));
  if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
  return plane;
}
// Touchdown quality: what the landing gear thinks of the arrival.
export function judgeTouchdown(plane, overRunway, inZone) {
  const sink = -plane.verticalFpm;
  const aligned = Math.min(Math.abs(((plane.headingDeg + 180) % 360) - 180), 360 - Math.abs(plane.headingDeg));
  if (!overRunway) return { verdict: 'off-field', damage: sink > 700 ? 55 : 25, label: 'Off-field arrival' };
  if (sink > 950 || plane.speedKt > 165 || Math.abs(plane.rollDeg) > 26)
    return { verdict: 'crash', damage: 100, label: 'Gear collapsed on RWY 36' };
  if (sink > 520 || plane.speedKt > 132)
    return { verdict: 'hard', damage: 34, label: 'Hard landing — check the gear' };
  if (sink < 260 && plane.speedKt < 112 && inZone && aligned < 14)
    return { verdict: 'greased', damage: 0, label: 'Greased it onto the numbers' };
  return { verdict: 'firm', damage: 8, label: 'Firm but fair touchdown' };
}
// ---- drawing the aircraft, seen from behind and slightly above ----
export function drawAircraft(ctx, cx, cy, plane, timeSeconds, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(timeSeconds * 2.1) * 3);
  ctx.rotate(plane.rollDeg * Math.PI / 180 * 0.92);
  ctx.scale(scale, scale * (1 - Math.abs(plane.pitchDeg) * 0.0035));
  const bankShade = clampNumber(1 - plane.rollDeg / 220, 0.8, 1.18);

  // Exhaust shimmer and boost flame behind the tail.
  if (plane.throttle > 0.72) {
    const flame = 26 + plane.throttle * 46 + Math.sin(timeSeconds * 31) * 7;
    const grad = ctx.createLinearGradient(0, 58, 0, 58 + flame);
    grad.addColorStop(0, 'rgba(255,214,130,0.85)');
    grad.addColorStop(0.5, 'rgba(255,130,60,0.45)');
    grad.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(-13, 56); ctx.lineTo(13, 56); ctx.lineTo(0, 58 + flame); ctx.closePath(); ctx.fill();
  }
  drawWing(ctx, -1, bankShade, plane);
  drawWing(ctx, 1, bankShade, plane);
  drawTailplane(ctx, bankShade);
  drawFuselage(ctx, bankShade);
  drawCanopy(ctx);
  drawFinAndRudder(ctx, plane);
  drawPropellerBlur(ctx, plane, timeSeconds);
  drawNavLights(ctx, timeSeconds);
  ctx.restore();
}
function wingPath(ctx, side) {
  ctx.beginPath();
  ctx.moveTo(side * 26, -6);
  ctx.lineTo(side * 196, 26);
  ctx.quadraticCurveTo(side * 212, 32, side * 204, 44);
  ctx.lineTo(side * 30, 34);
  ctx.closePath();
}
function drawWing(ctx, side, shade, plane) {
  wingPath(ctx, side);
  const grad = ctx.createLinearGradient(0, -8, 0, 46);
  grad.addColorStop(0, shadeHex('#f2f5f7', shade));
  grad.addColorStop(0.55, shadeHex('#cfd9e2', shade));
  grad.addColorStop(1, shadeHex('#93a7b8', shade));
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(30,48,66,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Ember-orange tip band and aileron hinge line, deflected with roll input.
  ctx.save(); wingPath(ctx, side); ctx.clip();
  ctx.fillStyle = '#e8641e';
  ctx.fillRect(side > 0 ? 168 : -214, -10, 46, 62);
  ctx.strokeStyle = 'rgba(30,48,66,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(side * 60, 30); ctx.lineTo(side * 196, 40); ctx.stroke();
  ctx.fillStyle = 'rgba(20,34,50,0.75)';
  ctx.font = 'bold 17px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(side < 0 ? 'SKY' : 'THREAD', side * 108, 24);
  ctx.restore();
  // Aileron droop shows the pilot's roll input on the trailing edge.
  const droop = side * plane.rollDeg * 0.09;
  ctx.fillStyle = shadeHex('#b9c8d6', shade);
  ctx.beginPath();
  ctx.moveTo(side * 120, 35); ctx.lineTo(side * 198, 43);
  ctx.lineTo(side * 196, 43 + droop); ctx.lineTo(side * 122, 35 + droop);
  ctx.closePath(); ctx.fill();
}
function drawTailplane(ctx, shade) {
  ctx.fillStyle = shadeHex('#dbe4ec', shade);
  ctx.strokeStyle = 'rgba(30,48,66,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-88, 66); ctx.lineTo(88, 66); ctx.lineTo(74, 84); ctx.lineTo(-74, 84);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8641e'; ctx.fillRect(-88, 66, 20, 18); ctx.fillRect(68, 66, 20, 18);
}
function drawFuselage(ctx, shade) {
  const grad = ctx.createLinearGradient(-34, 0, 34, 0);
  grad.addColorStop(0, shadeHex('#8fa6ba', shade));
  grad.addColorStop(0.32, shadeHex('#f4f7f9', shade));
  grad.addColorStop(0.55, shadeHex('#e8eef3', shade));
  grad.addColorStop(1, shadeHex('#7e95ab', shade));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -86);
  ctx.bezierCurveTo(30, -70, 36, -18, 30, 34);
  ctx.bezierCurveTo(26, 66, 14, 82, 0, 84);
  ctx.bezierCurveTo(-14, 82, -26, 66, -30, 34);
  ctx.bezierCurveTo(-36, -18, -30, -70, 0, -86);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,48,66,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Ember cheatline running the length of the spine.
  ctx.strokeStyle = '#e8641e'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -78); ctx.quadraticCurveTo(3, 0, 0, 76); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-9, -62); ctx.quadraticCurveTo(-13, 0, -8, 58); ctx.stroke();
}
function drawCanopy(ctx) {
  const grad = ctx.createLinearGradient(-20, -58, 20, -8);
  grad.addColorStop(0, '#bfe6ff'); grad.addColorStop(0.45, '#3d7ca8'); grad.addColorStop(1, '#173d5c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.bezierCurveTo(19, -56, 22, -30, 16, -12);
  ctx.bezierCurveTo(8, -4, -8, -4, -16, -12);
  ctx.bezierCurveTo(-22, -30, -19, -56, 0, -64);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(16,34,52,0.8)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-7, -44, 5, 13, 0.35, 0, Math.PI * 2); ctx.fill();
  // Pilot's helmet, just visible through the glass.
  ctx.fillStyle = 'rgba(240,240,235,0.9)';
  ctx.beginPath(); ctx.arc(0, -26, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8641e'; ctx.fillRect(-7.5, -31, 15, 4);
}
function drawFinAndRudder(ctx, plane) {
  ctx.fillStyle = '#e8641e';
  ctx.strokeStyle = 'rgba(90,36,8,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, 30); ctx.lineTo(2, -6); ctx.quadraticCurveTo(16, 2, 15, 34);
  ctx.lineTo(10, 72); ctx.lineTo(-2, 72); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ST-8', 5, 44);
  const rudderKick = clampNumber(plane.rollDeg * 0.12, -7, 7);
  ctx.fillStyle = '#c94f14';
  ctx.beginPath();
  ctx.moveTo(10, 36); ctx.lineTo(15 + rudderKick, 38); ctx.lineTo(12 + rudderKick, 72); ctx.lineTo(10, 72);
  ctx.closePath(); ctx.fill();
}
function drawPropellerBlur(ctx, plane, timeSeconds) {
  // The prop is ahead of the nose; from behind it reads as a translucent disc.
  ctx.save();
  ctx.translate(0, -88);
  ctx.fillStyle = 'rgba(220,235,245,0.16)';
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(240,248,255,0.4)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 15, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.rotate(Math.sin(plane.propAngle) * 0.06);
  ctx.fillStyle = 'rgba(40,52,66,0.55)';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * 38, 0, 36, 5.5, s * 0.05, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#e8641e';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  void timeSeconds;
}
function drawNavLights(ctx, timeSeconds) {
  const blink = (timeSeconds % 1.2) < 0.14;
  glowDot(ctx, -206, 38, '#ff4040', 7);
  glowDot(ctx, 206, 38, '#2bff70', 7);
  if (blink) glowDot(ctx, 0, 84, '#ffffff', 10);
}
function glowDot(ctx, x, y, colour, radius) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.4);
  grad.addColorStop(0, colour); grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2); ctx.fill();
}
export function shadeHex(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => clampNumber(Math.round(v * factor), 0, 255);
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

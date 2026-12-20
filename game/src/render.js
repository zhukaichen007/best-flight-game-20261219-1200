// render.js — pseudo-3D chase camera: sky, projected terrain mesh over
// Ember Coast, runway with markings and lights, glowing rings, landmarks.
import { VIEW, WORLD, PALETTE, clampNumber } from './config.js';
import { terrainHeightFt, biomeAt, biomeColour, hashCell, LANDMARKS, coastLineX } from './world.js';

// Camera sits behind and above the aircraft, looking along its heading.
// World point -> screen point, or null when behind the camera.
export function makeProjector(plane, cameraMode) {
  const rad = plane.headingDeg * Math.PI / 180;
  const fwdX = Math.sin(rad), fwdZ = Math.cos(rad);
  const rightX = fwdZ, rightZ = -fwdX;
  const backM = cameraMode === 'cockpit' ? 0 : 46;
  const camX = plane.x - fwdX * backM;
  const camZ = plane.z - fwdZ * backM;
  const camAltFt = plane.altFt + (cameraMode === 'cockpit' ? 6 : 42);
  const pitchDrop = plane.pitchDeg * 5.2;         // horizon slides as nose moves
  const horizonY = VIEW.horizonY + pitchDrop;
  const rollRad = -plane.rollDeg * Math.PI / 180 * 0.55;
  const cosR = Math.cos(rollRad), sinR = Math.sin(rollRad);
  function project(x, z, altFt) {
    const dx = x - camX, dz = z - camZ;
    const forward = dx * fwdX + dz * fwdZ;
    if (forward < 14) return null;
    const right = dx * rightX + dz * rightZ;
    const upM = (altFt - camAltFt) * 0.3048;
    let sx = VIEW.width / 2 + (right / forward) * VIEW.focal;
    let sy = horizonY - (upM / forward) * VIEW.focal;
    const ox = sx - VIEW.width / 2, oy = sy - horizonY;
    sx = VIEW.width / 2 + ox * cosR - oy * sinR;
    sy = horizonY + ox * sinR + oy * cosR;
    return { x: sx, y: sy, forward, scale: VIEW.focal / forward };
  }
  return { project, horizonY, camX, camZ, fwdX, fwdZ, rightX, rightZ };
}
export function drawSky(ctx, plane, horizonY, dusk) {
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 60));
  if (dusk) { grad.addColorStop(0, '#2c3a6e'); grad.addColorStop(0.55, '#8a5a7a'); grad.addColorStop(1, '#f2a65a'); }
  else { grad.addColorStop(0, PALETTE.skyTop); grad.addColorStop(0.55, PALETTE.skyMid); grad.addColorStop(1, PALETTE.skyLow); }
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawSun(ctx, plane, horizonY, dusk);
  drawDistantRidge(ctx, plane, horizonY, dusk);
}
function drawSun(ctx, plane, horizonY, dusk) {
  // Sun sits in the west; its screen place follows the heading honestly.
  const sunBearing = dusk ? 262 : 238;
  let rel = ((sunBearing - plane.headingDeg + 540) % 360) - 180;
  if (Math.abs(rel) > 75) return;
  const x = VIEW.width / 2 + Math.tan(rel * Math.PI / 180) * VIEW.focal;
  const y = horizonY - (dusk ? 66 : 196);
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 150);
  glow.addColorStop(0, dusk ? 'rgba(255,170,90,0.95)' : 'rgba(255,244,200,0.95)');
  glow.addColorStop(0.25, 'rgba(255,214,140,0.45)');
  glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 150, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dusk ? '#ffb066' : '#fff3c4';
  ctx.beginPath(); ctx.arc(x, y, dusk ? 34 : 27, 0, Math.PI * 2); ctx.fill();
}
function drawDistantRidge(ctx, plane, horizonY, dusk) {
  ctx.fillStyle = dusk ? 'rgba(74,58,96,0.75)' : 'rgba(96,128,158,0.65)';
  ctx.beginPath(); ctx.moveTo(0, horizonY + 4);
  for (let sx = 0; sx <= VIEW.width; sx += 32) {
    const bearing = plane.headingDeg + Math.atan((sx - VIEW.width / 2) / VIEW.focal) * 180 / Math.PI;
    const ridgeH = 26 + Math.max(0, Math.sin(bearing * 0.045)) * 74 + Math.sin(bearing * 0.13) * 18;
    ctx.lineTo(sx, horizonY - ridgeH);
  }
  ctx.lineTo(VIEW.width, horizonY + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let sx = 16; sx <= VIEW.width; sx += 64) {
    const bearing = plane.headingDeg + Math.atan((sx - VIEW.width / 2) / VIEW.focal) * 180 / Math.PI;
    const ridgeH = 26 + Math.max(0, Math.sin(bearing * 0.045)) * 74 + Math.sin(bearing * 0.13) * 18;
    if (ridgeH > 78) { ctx.beginPath(); ctx.moveTo(sx - 13, horizonY - ridgeH + 13); ctx.lineTo(sx, horizonY - ridgeH); ctx.lineTo(sx + 13, horizonY - ridgeH + 13); ctx.closePath(); ctx.fill(); }
  }
}
// Terrain mesh: rows of ground quads from far to near, coloured by biome and
// shaded by height and distance haze. This is the recognisable coast below.
export function drawTerrain(ctx, plane, proj, dusk) {
  const rows = [];
  for (let i = 0; i <= 38; i++) rows.push(55 * Math.pow(1.15, i)); // 55 m .. ~11 km
  const cols = 31, halfSpan = 1.55;
  const grid = [];
  for (const dist of rows) {
    const rowPts = [];
    for (let c = 0; c <= cols; c++) {
      const side = (c / cols * 2 - 1) * dist * halfSpan;
      const wx = proj.camX + proj.fwdX * dist + proj.rightX * side;
      const wz = proj.camZ + proj.fwdZ * dist + proj.rightZ * side;
      const altFt = terrainHeightFt(wx, wz);
      rowPts.push({ wx, wz, altFt, screen: proj.project(wx, wz, altFt) });
    }
    grid.push(rowPts);
  }
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.screen || !b.screen || !d.screen || !e.screen) continue;
      const cx = (a.wx + d.wx) / 2, cz = (a.wz + d.wz) / 2;
      const biome = biomeAt(cx, cz);
      const haze = clampNumber(1 - rows[r] / 13000, 0.45, 1);
      const heightShade = 0.82 + clampNumber((a.altFt + d.altFt) / 5200, 0, 0.35);
      const checker = ((Math.floor(cx / 420) + Math.floor(cz / 420)) & 1) ? 0.94 : 1.05;
      ctx.fillStyle = biomeColour(biome, haze * heightShade * checker * (dusk ? 0.72 : 1));
      ctx.beginPath();
      ctx.moveTo(a.screen.x, a.screen.y); ctx.lineTo(b.screen.x, b.screen.y);
      ctx.lineTo(d.screen.x, d.screen.y); ctx.lineTo(e.screen.x, e.screen.y);
      ctx.closePath(); ctx.fill();
      if (biome === 'sea' && hashCell(c * 3, r) > 0.72) drawWaveGlint(ctx, a.screen, b.screen);
    }
  }
  drawCoastFoam(ctx, proj);
}
function drawWaveGlint(ctx, a, b) {
  ctx.strokeStyle = 'rgba(220,245,255,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 2); ctx.stroke();
}
function drawCoastFoam(ctx, proj) {
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3; ctx.beginPath();
  let started = false;
  for (let z = -1600; z <= 8600; z += 260) {
    const p = proj.project(coastLineX(z), z, 0);
    if (!p || p.x < -200 || p.x > VIEW.width + 200) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}
export function drawRunway(ctx, proj, timeSeconds, landingPhase) {
  const r = WORLD.runway;
  const corners = [
    proj.project(r.x - r.halfWidth, r.zNear, 0), proj.project(r.x + r.halfWidth, r.zNear, 0),
    proj.project(r.x + r.halfWidth, r.zFar, 0), proj.project(r.x - r.halfWidth, r.zFar, 0),
  ];
  if (corners.some((p) => !p)) return;
  // Apron and taxiway first, then the strip itself.
  quad(ctx, [proj.project(r.x - 150, 250, 0), proj.project(r.x + 260, 250, 0),
    proj.project(r.x + 260, 900, 0), proj.project(r.x - 150, 900, 0)], '#7c8894');
  quad(ctx, corners, '#333c46');
  quad(ctx, [proj.project(r.x - r.halfWidth, r.zNear, 0), proj.project(r.x + r.halfWidth, r.zNear, 0),
    proj.project(r.x + r.halfWidth, r.zNear + 26, 0), proj.project(r.x - r.halfWidth, r.zNear + 26, 0)], '#e8edf2');
  // Threshold piano keys, centreline dashes, touchdown bars, big 36.
  ctx.fillStyle = '#f4f7fa';
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    quad(ctx, [proj.project(r.x + i * 8.5 - 2.6, r.zNear + 34, 0), proj.project(r.x + i * 8.5 + 2.6, r.zNear + 34, 0),
      proj.project(r.x + i * 8.5 + 2.6, r.zNear + 108, 0), proj.project(r.x + i * 8.5 - 2.6, r.zNear + 108, 0)], '#f4f7fa');
  }
  for (let z = r.zNear + 190; z < r.zFar - 90; z += 150) {
    quad(ctx, [proj.project(r.x - 2.2, z, 0), proj.project(r.x + 2.2, z, 0),
      proj.project(r.x + 2.2, z + 62, 0), proj.project(r.x - 2.2, z + 62, 0)], '#f4f7fa');
  }
  for (const side of [-1, 1]) {
    quad(ctx, [proj.project(r.x + side * 15 - 3.4, r.zNear + 300, 0), proj.project(r.x + side * 15 + 3.4, r.zNear + 300, 0),
      proj.project(r.x + side * 15 + 3.4, r.zNear + 392, 0), proj.project(r.x + side * 15 - 3.4, r.zNear + 392, 0)], '#f4f7fa');
  }
  const num = proj.project(r.x, r.zNear + 255, 0);
  if (num && num.scale > 0.12) {
    ctx.save(); ctx.translate(num.x, num.y); ctx.scale(num.scale * 2.6, num.scale * 1.5);
    ctx.fillStyle = 'rgba(244,247,250,0.92)'; ctx.font = 'bold 34px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('36', 0, 0); ctx.restore();
  }
  drawRunwayLights(ctx, proj, timeSeconds, landingPhase);
  drawPapiLights(ctx, proj);
}
function quad(ctx, pts, colour) {
  if (pts.some((p) => !p)) return;
  ctx.fillStyle = colour; ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
}
function drawRunwayLights(ctx, proj, timeSeconds, landingPhase) {
  const r = WORLD.runway;
  for (let z = r.zNear; z <= r.zFar; z += 145) {
    for (const side of [-1, 1]) {
      const p = proj.project(r.x + side * (r.halfWidth + 7), z, 2);
      if (!p) continue;
      const radius = clampNumber(p.scale * 3.2, 1.2, 7);
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3);
      grad.addColorStop(0, landingPhase ? '#ffe9a8' : '#cfe8ff');
      grad.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(p.x, p.y, radius * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Approach strobes running toward the threshold.
  for (let i = 0; i < 7; i++) {
    const phase = (timeSeconds * 2.2 + i / 7) % 1;
    if (phase > 0.16) continue;
    const p = proj.project(r.x, r.zNear - 90 - i * 95, 4);
    if (!p) continue;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, clampNumber(p.scale * 5, 1.5, 9), 0, Math.PI * 2); ctx.fill();
  }
}
function drawPapiLights(ctx, proj) {
  const r = WORLD.runway;
  for (let i = 0; i < 4; i++) {
    const p = proj.project(r.x - r.halfWidth - 26 - i * 9, r.zNear + 330, 3);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ff4444' : '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, clampNumber(p.scale * 3.4, 1.4, 6), 0, Math.PI * 2); ctx.fill();
  }
}
// A ring is a true circle in 3D, projected point by point, with a glowing rim.
export function drawRing(ctx, proj, ring, state, timeSeconds) {
  const rad = ring.headingDeg * Math.PI / 180;
  const sideX = Math.cos(rad), sideZ = -Math.sin(rad);
  const pts = [];
  for (let i = 0; i <= 44; i++) {
    const a = i / 44 * Math.PI * 2;
    const x = ring.x + sideX * Math.cos(a) * ring.radiusM;
    const z = ring.z + sideZ * Math.cos(a) * ring.radiusM;
    const altFt = ring.altFt + Math.sin(a) * ring.radiusM / 0.3048;
    pts.push(proj.project(x, z, altFt));
  }
  if (pts.some((p) => !p)) return null;
  const centre = proj.project(ring.x, ring.z, ring.altFt);
  if (!centre) return null; // threading the eye: centre already behind us
  const colours = { next: '#ffb02e', later: 'rgba(140,220,255,0.75)', passed: 'rgba(110,255,150,0.5)' };
  const colour = colours[state] || colours.later;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const [width, alpha] of [[17, 0.16], [10, 0.35], [5.5, 0.95]]) {
    ctx.globalAlpha = alpha; ctx.strokeStyle = colour;
    ctx.lineWidth = width * clampNumber(centre.scale, 0.35, 1.6);
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Orbiting sparkles make the active ring impossible to miss.
  if (state === 'next') {
    for (let i = 0; i < 8; i++) {
      const p = pts[Math.min(43, Math.floor(((timeSeconds * 0.35 + i / 8) % 1) * 44))];
      if (!p) continue;
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    if (centre && centre.forward < 2600) {
      ctx.fillStyle = 'rgba(10,22,34,0.72)';
      const label = `${ring.label} · ${Math.round(centre.forward)} m`;
      ctx.font = 'bold 19px Trebuchet MS, sans-serif';
      const w = ctx.measureText(label).width + 24;
      roundRect(ctx, centre.x - w / 2, centre.y - centre.scale * ring.radiusM - 52, w, 32, 9); ctx.fill();
      ctx.fillStyle = '#ffe2a8'; ctx.textAlign = 'center';
      ctx.fillText(label, centre.x, centre.y - centre.scale * ring.radiusM - 30);
    }
  }
  ctx.restore();
  return centre;
}
export function drawLandmarks(ctx, proj, houses, trees, plane) {
  const items = [];
  for (const lm of LANDMARKS) items.push({ ...lm, dist: Math.hypot(lm.x - plane.x, lm.z - plane.z) });
  for (const h of houses) items.push({ kind: 'house', ...h, dist: Math.hypot(h.x - plane.x, h.z - plane.z) });
  for (const t of trees) items.push({ kind: 'tree', ...t, dist: Math.hypot(t.x - plane.x, t.z - plane.z) });
  items.sort((a, b) => b.dist - a.dist);
  for (const item of items) {
    if (item.dist > 5200) continue;
    const groundFt = terrainHeightFt(item.x, item.z);
    const base = proj.project(item.x, item.z, groundFt);
    if (!base || base.x < -160 || base.x > VIEW.width + 160) continue;
    if (item.kind === 'house') drawHouse(ctx, proj, item, groundFt);
    else if (item.kind === 'tree') drawTree(ctx, base, item.s);
    else drawLandmark(ctx, proj, item, groundFt);
  }
}
function drawHouse(ctx, proj, house, groundFt) {
  const hFt = house.h / 0.3048;
  const bl = proj.project(house.x - house.w / 2, house.z, groundFt);
  const br = proj.project(house.x + house.w / 2, house.z, groundFt);
  const tl = proj.project(house.x - house.w / 2, house.z, groundFt + hFt);
  const tr = proj.project(house.x + house.w / 2, house.z, groundFt + hFt);
  if (!bl || !br || !tl || !tr) return;
  quad(ctx, [bl, br, tr, tl], '#e6dcc8');
  ctx.fillStyle = house.roof; ctx.beginPath();
  ctx.moveTo(tl.x - 3, tl.y); ctx.lineTo((tl.x + tr.x) / 2, tl.y - Math.abs(tr.x - tl.x) * 0.34);
  ctx.lineTo(tr.x + 3, tr.y); ctx.closePath(); ctx.fill();
  if (bl.scale > 0.35) {
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(bl.x + (br.x - bl.x) * 0.24, tl.y + (bl.y - tl.y) * 0.35, 4, 5);
    ctx.fillRect(bl.x + (br.x - bl.x) * 0.64, tl.y + (bl.y - tl.y) * 0.35, 4, 5);
  }
}
function drawTree(ctx, base, size) {
  const h = clampNumber(base.scale * 30 * size, 2, 64);
  if (h < 4) return;
  ctx.fillStyle = '#5a4230'; ctx.fillRect(base.x - h * 0.04, base.y - h * 0.32, h * 0.08, h * 0.32);
  ctx.fillStyle = '#2c6336';
  for (let i = 0; i < 3; i++) {
    const w = h * (0.52 - i * 0.13), y = base.y - h * (0.3 + i * 0.24);
    ctx.beginPath(); ctx.moveTo(base.x - w / 2, y); ctx.lineTo(base.x, y - h * 0.42); ctx.lineTo(base.x + w / 2, y); ctx.closePath(); ctx.fill();
  }
}
function drawLandmark(ctx, proj, lm, groundFt) {
  const topFt = groundFt + lm.heightM / 0.3048;
  const base = proj.project(lm.x, lm.z, groundFt);
  const top = proj.project(lm.x, lm.z, topFt);
  if (!base || !top) return;
  const w = clampNumber(base.scale * 26, 3, 90);
  if (lm.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      const y0 = base.y + (top.y - base.y) * i / 5, y1 = base.y + (top.y - base.y) * (i + 1) / 5;
      ctx.fillStyle = i % 2 ? '#e8641e' : '#f6f2ea';
      ctx.fillRect(base.x - w * (0.34 - i * 0.035), y1, w * (0.68 - i * 0.07), y0 - y1 + 1);
    }
    ctx.fillStyle = '#22303e'; ctx.fillRect(base.x - w * 0.22, top.y - w * 0.3, w * 0.44, w * 0.32);
    const glow = ctx.createRadialGradient(base.x, top.y - w * 0.14, 0, base.x, top.y - w * 0.14, w * 1.5);
    glow.addColorStop(0, 'rgba(255,240,180,0.95)'); glow.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(base.x, top.y - w * 0.14, w * 1.5, 0, Math.PI * 2); ctx.fill();
  } else if (lm.kind === 'hangar') {
    ctx.fillStyle = '#9db3c2'; ctx.beginPath();
    ctx.moveTo(base.x - w * 1.5, base.y); ctx.quadraticCurveTo(base.x, top.y - w * 0.5, base.x + w * 1.5, base.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,48,66,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#31465c'; ctx.fillRect(base.x - w * 0.55, base.y - w * 0.62, w * 1.1, w * 0.62);
  } else if (lm.kind === 'tower') {
    ctx.strokeStyle = '#6d7f8e'; ctx.lineWidth = Math.max(2, w * 0.09);
    ctx.beginPath(); ctx.moveTo(base.x - w * 0.4, base.y); ctx.lineTo(base.x, top.y);
    ctx.moveTo(base.x + w * 0.4, base.y); ctx.lineTo(base.x, top.y); ctx.stroke();
    ctx.fillStyle = '#c8d6e2'; ctx.beginPath(); ctx.ellipse(base.x, top.y, w * 0.55, w * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8641e'; ctx.fillRect(base.x - w * 0.55, top.y - w * 0.08, w * 1.1, w * 0.16);
  } else if (lm.kind === 'chapel') {
    ctx.fillStyle = '#efe6d4'; ctx.fillRect(base.x - w * 0.8, top.y + w * 0.7, w * 1.6, base.y - top.y - w * 0.7);
    ctx.fillStyle = '#8a4a34'; ctx.beginPath();
    ctx.moveTo(base.x - w * 0.95, top.y + w * 0.75); ctx.lineTo(base.x, top.y + w * 0.1); ctx.lineTo(base.x + w * 0.95, top.y + w * 0.75);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#efe6d4'; ctx.fillRect(base.x - w * 0.18, top.y - w * 0.7, w * 0.36, w * 1.1);
    ctx.fillStyle = '#31465c'; ctx.beginPath();
    ctx.moveTo(base.x - w * 0.3, top.y - w * 0.7); ctx.lineTo(base.x, top.y - w * 1.25); ctx.lineTo(base.x + w * 0.3, top.y - w * 0.7);
    ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'crane') {
    ctx.strokeStyle = '#d9772a'; ctx.lineWidth = Math.max(2.5, w * 0.1);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, top.y);
    ctx.lineTo(base.x + w * 1.7, top.y + w * 0.14); ctx.moveTo(base.x, top.y); ctx.lineTo(base.x - w * 0.8, top.y + w * 0.3);
    ctx.moveTo(base.x + w * 1.35, top.y + w * 0.12); ctx.lineTo(base.x + w * 1.35, top.y + w * 1.05); ctx.stroke();
    ctx.fillStyle = '#31465c'; ctx.fillRect(base.x + w * 1.12, top.y + w * 1.05, w * 0.46, w * 0.34);
  }
}
export function drawClouds(ctx, proj, clouds, plane) {
  const sorted = [...clouds].sort((a, b) =>
    Math.hypot(b.x - plane.x, b.z - plane.z) - Math.hypot(a.x - plane.x, a.z - plane.z));
  for (const cloud of sorted) {
    const p = proj.project(cloud.x, cloud.z, cloud.altFt);
    if (!p || p.forward > 9000) continue;
    const w = clampNumber(cloud.size * p.scale, 12, 460);
    ctx.fillStyle = 'rgba(255,255,255,0.66)';
    for (const [ox, oy, s] of [[-0.34, 0.08, 0.55], [0, -0.1, 0.78], [0.36, 0.06, 0.6], [0.08, 0.14, 0.66]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4, w * s * 0.5, w * s * 0.21, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,214,235,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.1, w * 0.44, w * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  }
}
export function drawCockpitFrame(ctx, plane) {
  // Windscreen pillars, glareshield and a slice of nose for cockpit view.
  ctx.fillStyle = '#16222e';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(86, 0); ctx.lineTo(196, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(1280, 0); ctx.lineTo(1194, 0); ctx.lineTo(1084, 720); ctx.lineTo(1280, 720); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, 1280, 44);
  ctx.fillStyle = '#1d2f40';
  ctx.beginPath(); ctx.moveTo(120, 720); ctx.quadraticCurveTo(640, 560, 1160, 720); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8641e';
  ctx.beginPath(); ctx.moveTo(560, 720); ctx.quadraticCurveTo(640, 622, 720, 720); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath(); ctx.moveTo(300, 44); ctx.lineTo(520, 44); ctx.lineTo(380, 560); ctx.lineTo(250, 560); ctx.closePath(); ctx.fill();
  void plane;
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

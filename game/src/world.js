// world.js — Ember Coast geography: shoreline, river, fields, town, ridge,
// the runway, the ring course and every landmark the pilot navigates by.
import { WORLD, RING_COURSE, PALETTE, clampNumber } from './config.js';

// Deterministic hash so fields, trees and houses never move between frames.
export function hashCell(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
export function coastLineX(z) {
  return WORLD.coastX + Math.sin(z * 0.00055) * 260 + Math.sin(z * 0.0017 + 1.3) * 90;
}
export function riverCentreX(z) {
  return 2050 + Math.sin(z * 0.0009 + 0.6) * 420 + Math.sin(z * 0.0026) * 120;
}
// Terrain height in feet: flat coast plain, pine shelf, then the eastern ridge.
export function terrainHeightFt(x, z) {
  const ridge = clampNumber((x - 2350) / 1900, 0, 1);
  const north = clampNumber((z - 5200) / 2600, 0, 1);
  let h = ridge * ridge * 2350 + north * north * 900;
  h += Math.max(0, Math.sin(x * 0.0011 + z * 0.0007)) * 130 * clampNumber((x - 900) / 1600, 0, 1);
  if (x < coastLineX(z)) h = 0;                       // the sea is flat
  const townFlat = Math.hypot(x - WORLD.townCentre.x, z - WORLD.townCentre.z);
  if (townFlat < 750) h = Math.min(h, 60);            // town sits on its terrace
  if (Math.abs(x - WORLD.runway.x) < 420 && z > -900 && z < 2300) h = 0; // airfield plain
  return h;
}
// What the ground is made of at a point — drives the terrain colours.
export function biomeAt(x, z) {
  const coast = coastLineX(z);
  if (x < coast - 60) return 'sea';
  if (x < coast + 130) return 'sand';
  if (Math.abs(x - riverCentreX(z)) < 85 && z > 900) return 'river';
  const h = terrainHeightFt(x, z);
  if (h > 1750) return 'snow';
  if (h > 950) return 'rock';
  if (h > 420) return 'forest';
  const townD = Math.hypot(x - WORLD.townCentre.x, z - WORLD.townCentre.z);
  if (townD < 620) return 'town';
  const fx = Math.floor(x / WORLD.fieldSize), fz = Math.floor(z / WORLD.fieldSize);
  const pick = hashCell(fx, fz);
  if (pick > 0.86) return 'forest';
  return ['fieldA', 'fieldB', 'fieldC', 'fieldD'][(fx + fz) & 3] === 'fieldA' && pick < 0.3
    ? 'fieldC' : ['fieldA', 'fieldB', 'fieldC', 'fieldD'][Math.abs(fx * 3 + fz) % 4];
}
export function biomeColour(biome, shade) {
  const base = {
    sea: PALETTE.sea, river: '#2b84a8', sand: PALETTE.sand, town: PALETTE.town,
    fieldA: PALETTE.fieldA, fieldB: PALETTE.fieldB, fieldC: PALETTE.fieldC, fieldD: PALETTE.fieldD,
    forest: PALETTE.forest, rock: PALETTE.rock, snow: PALETTE.snow,
  }[biome] || PALETTE.fieldA;
  return shadeColour(base, shade);
}
export function shadeColour(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = clampNumber(Math.round(((n >> 16) & 255) * factor), 0, 255);
  const g = clampNumber(Math.round(((n >> 8) & 255) * factor), 0, 255);
  const b = clampNumber(Math.round((n & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}
export function isOverRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.halfWidth && z >= r.zNear && z <= r.zFar;
}
export function runwayTouchdownZone(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.halfWidth && z >= r.zNear + 120 && z <= r.zNear + 620;
}
// Rings face the pilot's approach: each ring's plane is perpendicular to the
// line from the previous ring (or the start) to this one.
export function buildRingCourse() {
  const rings = [];
  let prev = { x: 0, z: -1750 };
  for (const spec of RING_COURSE) {
    const headingDeg = Math.atan2(spec.x - prev.x, spec.z - prev.z) * 180 / Math.PI;
    rings.push({ ...spec, headingDeg, passed: false, flash: 0 });
    prev = spec;
  }
  return rings;
}
// Signed distance along a ring's axis, and lateral offset from its centre.
// Crossing zero with a small offset means the thread went through the eye.
export function ringCrossing(ring, plane) {
  const rad = ring.headingDeg * Math.PI / 180;
  const fx = Math.sin(rad), fz = Math.cos(rad);
  const dx = plane.x - ring.x, dz = plane.z - ring.z;
  const along = dx * fx + dz * fz;
  const side = dx * fz - dz * fx;
  const upM = (plane.altFt - ring.altFt) * 0.3048;
  return { along, offsetM: Math.hypot(side, upM), sideM: side, upM };
}
// Landmarks drawn as billboards: lighthouse, harbour cranes, water tower, chapel.
export const LANDMARKS = [
  { kind: 'lighthouse', x: -880, z: 3150, heightM: 46, label: 'Coast Light' },
  { kind: 'tower', x: 1420, z: 2380, heightM: 38, label: 'Water Tower' },
  { kind: 'chapel', x: 1660, z: 2820, heightM: 30, label: 'Ember Chapel' },
  { kind: 'hangar', x: 210, z: 420, heightM: 22, label: 'Hangar 3' },
  { kind: 'hangar', x: -240, z: 980, heightM: 22, label: 'Hangar 1' },
  { kind: 'crane', x: -760, z: 1250, heightM: 40, label: 'Harbour Crane' },
];
export function scatterTreesAround(cx, cz, radiusM, count) {
  const trees = [];
  const cell = 260;
  for (let ix = Math.floor((cx - radiusM) / cell); ix <= Math.floor((cx + radiusM) / cell); ix++) {
    for (let iz = Math.floor((cz - radiusM) / cell); iz <= Math.floor((cz + radiusM) / cell); iz++) {
      for (let k = 0; k < 3 && trees.length < count; k++) {
        const x = ix * cell + hashCell(ix * 7 + k, iz) * cell;
        const z = iz * cell + hashCell(ix, iz * 11 + k) * cell;
        const biome = biomeAt(x, z);
        if (biome === 'forest' || biome === 'fieldC') trees.push({ x, z, s: 0.8 + hashCell(ix + k, iz - k) * 0.7 });
      }
    }
  }
  return trees;
}
export function scatterHousesInTown() {
  const houses = [];
  for (let i = 0; i < 90; i++) {
    const a = hashCell(i, 41) * Math.PI * 2, d = 90 + hashCell(i, 97) * 480;
    houses.push({
      x: WORLD.townCentre.x + Math.cos(a) * d,
      z: WORLD.townCentre.z + Math.sin(a) * d,
      w: 26 + hashCell(i, 7) * 30, h: 16 + hashCell(i, 13) * 30,
      roof: ['#9c4a34', '#7d5a3c', '#5d6d7e', '#a8643c'][i % 4],
    });
  }
  return houses;
}
export function cloudField() {
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: -3200 + hashCell(i, 3) * 8200, z: -1800 + hashCell(i, 5) * 9800,
      altFt: 2600 + hashCell(i, 9) * 1500, size: 260 + hashCell(i, 15) * 420,
    });
  }
  return clouds;
}

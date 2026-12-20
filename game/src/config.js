// config.js — every tuning number for Skythread in one place.
// World units are metres on the ground; altitude is feet, speed is knots,
// heading is degrees clockwise from north, exactly as the HUD reads them.

export const VIEW = { width: 1280, height: 720, focal: 760, horizonY: 318 };
export const WORLD = {
  seaLevelFt: 0,
  coastX: -1150,          // shoreline: sea to the west, Ember Coast to the east
  fieldSize: 420,         // chequered farm plots
  townCentre: { x: 1500, z: 2600 },
  runway: { x: 0, zNear: -200, zFar: 1500, halfWidth: 34, headingDeg: 0, name: 'RWY 36' },
};
export const PLANE_LIMITS = {
  stallKt: 58, cruiseKt: 128, maxKt: 196, boostKt: 228,
  maxRollDeg: 68, maxPitchDeg: 34, ceilingFt: 6500,
  fuelStart: 100, hullStart: 100,
};
export const SCORING = {
  ringBase: 500, ringCentreBonus: 350, comboStep: 120,
  landingBase: 1500, smoothBonus: 900, timeBonusPerSecond: 6,
};
// The ring course: a thread sewn over coast, river, town and ridge, home to RWY 36.
export const RING_COURSE = [
  { x: 0,     z: 350,   altFt: 850,  radiusM: 95,  label: 'Harbour Gate' },
  { x: 420,   z: 1750,  altFt: 1050, radiusM: 90,  label: 'Field Turn' },
  { x: 1250,  z: 2650,  altFt: 1200, radiusM: 88,  label: 'Town Arch' },
  { x: 2150,  z: 3450,  altFt: 1500, radiusM: 92,  label: 'River Bend' },
  { x: 2500,  z: 4650,  altFt: 1950, radiusM: 96,  label: 'Ridge Eye' },
  { x: 1500,  z: 5550,  altFt: 1750, radiusM: 90,  label: 'Pine Shelf' },
  { x: 250,   z: 5200,  altFt: 1300, radiusM: 88,  label: 'Ember Return' },
  { x: -450,  z: 3400,  altFt: 950,  radiusM: 92,  label: 'Coast Light' },
];
export const MISSIONS = [
  { id: 'thread', name: 'Thread the Ember Coast', brief: 'Fly all 8 rings in order, then land on RWY 36.', parSeconds: 300 },
  { id: 'dusk',   name: 'Dusk Delivery',         brief: 'Same thread, low sun, half fuel. Throttle discipline wins.', parSeconds: 270 },
  { id: 'gale',   name: 'Gale Runner',           brief: 'Crosswind gusts over the ridge. Keep the wings honest.', parSeconds: 330 },
];
export const PALETTE = {
  skyTop: '#2e6fb4', skyMid: '#79b5dd', skyLow: '#f6d9a8',
  sea: '#1d6f8e', seaDeep: '#14536e', sand: '#e8cf9a',
  fieldA: '#7fae4c', fieldB: '#c9a94e', fieldC: '#5d9440', fieldD: '#a8bf57',
  forest: '#2f6b3a', rock: '#8a7f72', snow: '#f4f7f7', town: '#b8a58c',
  hudInk: '#eaf6ff', hudAmber: '#ffb84d', hudGreen: '#7dff9a', hudRed: '#ff5d5d',
  panel: 'rgba(10,22,34,0.82)', panelEdge: 'rgba(150,210,255,0.55)',
};
export function clampNumber(value, lo, hi) { return value < lo ? lo : value > hi ? hi : value; }
export function lerpNumber(a, b, t) { return a + (b - a) * t; }
export function wrapDegrees(deg) { return ((deg % 360) + 360) % 360; }
export function angleDeltaDeg(fromDeg, toDeg) {
  let d = wrapDegrees(toDeg - fromDeg);
  return d > 180 ? d - 360 : d;
}
export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function compassPoint(headingDeg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(wrapDegrees(headingDeg) / 45) % 8];
}

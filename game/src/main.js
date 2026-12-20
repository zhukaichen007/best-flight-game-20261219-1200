// main.js — Skythread boot, game loop, screen flow and deterministic
// screenshot scenes (?shot=cover|cockpit|ring|landing|title|results).
import { VIEW, MISSIONS } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createPlane, resetPlaneForSortie, stepFlightModel, drawAircraft } from './plane.js';
import { scatterHousesInTown, scatterTreesAround, cloudField } from './world.js';
import {
  makeProjector, drawSky, drawTerrain, drawRunway, drawRing,
  drawLandmarks, drawClouds, drawCockpitFrame,
} from './render.js';
import {
  drawCompassTape, drawSpeedTape, drawAltitudeTape, drawInstrumentPanel,
  drawMissionCard, drawMinimap, drawCentreReticle, drawStallWarning,
  drawTitleScreen, drawHelpScreen, drawPauseScreen, drawResultsScreen, drawVignette,
} from './hud.js';
import {
  createSortie, windForMission, updateRingProgress, checkGroundContact,
  showBanner, distanceToNextTarget, finishSortie,
} from './missions.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const houses = scatterHousesInTown();
const trees = scatterTreesAround(900, 3200, 4200, 340);
const clouds = cloudField();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
if (shotName) document.body.classList.add('shot');

let plane = createPlane();
let state = createSortie(0);
state.bestScore = Number(localStorage.getItem('skythread-best') || 0);
let timeSeconds = 0;
let lastTimestamp = performance.now();
let helpReturnScreen = 'title';

function startSortie(missionIndex = state.missionIndex) {
  const best = state.bestScore;
  state = createSortie(missionIndex);
  state.bestScore = best;
  state.screen = 'flying';
  resetPlaneForSortie(plane, state.mission);
  showBanner(state, state.mission.name.toUpperCase(), 'Thread the amber ring — Harbour Gate ahead');
  audio.ensureStarted(); audio.click();
}
function backToTitle() {
  const best = state.bestScore, idx = state.missionIndex;
  state = createSortie(idx); state.bestScore = best;
  resetPlaneForSortie(plane, state.mission);
}
function handleScreenKeys() {
  if (input.wasPressed('KeyM')) { audio.ensureStarted(); showBanner(state, audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON'); }
  if (input.wasPressed('KeyI')) { state.invertedPitch = !state.invertedPitch; showBanner(state, state.invertedPitch ? 'PITCH INVERTED' : 'PITCH NORMAL'); }
  if (state.screen === 'title') {
    if (input.wasPressed('Digit1')) state.missionIndex = 0;
    if (input.wasPressed('Digit2')) state.missionIndex = 1;
    if (input.wasPressed('Digit3')) state.missionIndex = 2;
    state.mission = MISSIONS[state.missionIndex];
    if (input.wasPressed('Enter', 'Space')) startSortie(state.missionIndex);
    if (input.wasPressed('KeyH')) { helpReturnScreen = 'title'; state.screen = 'help'; }
  } else if (state.screen === 'flying') {
    if (input.wasPressed('KeyP', 'Escape')) state.screen = 'paused';
    if (input.wasPressed('KeyH')) { helpReturnScreen = 'flying'; state.screen = 'help'; }
    if (input.wasPressed('KeyC')) {
      state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
      showBanner(state, state.cameraMode === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE VIEW');
    }
    if (input.wasPressed('KeyR')) startSortie(state.missionIndex);
  } else if (state.screen === 'paused') {
    if (input.wasPressed('KeyP', 'Escape', 'Enter')) state.screen = 'flying';
    if (input.wasPressed('KeyR')) startSortie(state.missionIndex);
    if (input.wasPressed('KeyH')) { helpReturnScreen = 'paused'; state.screen = 'help'; }
  } else if (state.screen === 'help') {
    if (input.wasPressed('KeyH', 'Escape', 'Enter')) state.screen = helpReturnScreen;
  } else if (state.screen === 'results') {
    if (input.wasPressed('Enter', 'KeyR')) startSortie(state.missionIndex);
    if (input.wasPressed('KeyT', 'Escape')) backToTitle();
  }
}
canvas.addEventListener('mousedown', () => {
  audio.ensureStarted();
  if (state.screen === 'title' && !shotName) {
    // Clicking a mission card picks it; clicking elsewhere launches.
    const { x, y } = input.mouse;
    let picked = -1;
    for (let i = 0; i < 3; i++) {
      if (x >= 250 + i * 270 && x <= 500 + i * 270 && y >= 286 && y <= 404) picked = i;
    }
    if (picked >= 0 && picked !== state.missionIndex) {
      state.missionIndex = picked; state.mission = MISSIONS[picked]; audio.click();
    } else startSortie(state.missionIndex);
  }
});
function stepGame(dt) {
  handleScreenKeys();
  const flying = state.screen === 'flying' || state.screen === 'title';
  if (state.screen === 'flying') {
    state.elapsed += dt;
    const steer = input.sampleSteering(state.invertedPitch);
    stepFlightModel(plane, steer, dt, windForMission(state.mission));
    const ringEvent = updateRingProgress(state, plane);
    if (ringEvent === 'ring') audio.ringChime(state.combo);
    if (ringEvent === 'ring-centre' || ringEvent === 'to-landing') audio.centreChime();
    const groundEvent = checkGroundContact(state, plane);
    if (groundEvent === 'landed') { audio.thud(false); audio.fanfare(); saveBest(); }
    if (groundEvent === 'crashed') { audio.thud(true); saveBest(); }
    if (plane.stalled && timeSeconds - state.stallBeepAt > 0.85) {
      state.stallBeepAt = timeSeconds; audio.stallWarning();
    }
  } else if (state.screen === 'title') {
    // Attract mode: the aircraft flies itself over the coast behind the title.
    const steer = { pitch: Math.sin(timeSeconds * 0.35) * 0.35, roll: Math.sin(timeSeconds * 0.22) * 0.5,
      throttleDelta: 0, boost: false, brake: false };
    plane.throttle = 0.62;
    stepFlightModel(plane, steer, dt, windForMission(state.mission));
    if (plane.altFt < 620) plane.pitchDeg = 8;
    if (plane.z > 4200 || plane.x > 2600 || plane.x < -1600) resetPlaneForSortie(plane, state.mission);
  }
  if (state.bannerTime > 0) state.bannerTime = Math.max(0, state.bannerTime - dt);
  audio.updateEngine(plane.throttle, plane.speedKt, flying && state.screen === 'flying');
  input.endFrame();
}
function saveBest() {
  if (state.score > Number(localStorage.getItem('skythread-best') || 0)) {
    localStorage.setItem('skythread-best', String(state.score));
  }
}
function drawScene() {
  const proj = makeProjector(plane, state.cameraMode);
  const dusk = state.mission.id === 'dusk';
  drawSky(ctx, plane, proj.horizonY, dusk);
  drawTerrain(ctx, plane, proj, dusk);
  drawRunway(ctx, proj, timeSeconds, state.phase === 'landing');
  drawLandmarks(ctx, proj, houses, trees, plane);
  let targetScreen = null;
  const ringOrder = state.rings.map((ring, i) => ({ ring, i }))
    .sort((a, b) => Math.hypot(b.ring.x - plane.x, b.ring.z - plane.z)
      - Math.hypot(a.ring.x - plane.x, a.ring.z - plane.z));
  for (const { ring, i } of ringOrder) {
    if (ring.passed || i > state.ringIndex + 1) continue; // only the thread ahead
    const ringState = i === state.ringIndex ? 'next' : 'later';
    const centre = drawRing(ctx, proj, ring, ringState, timeSeconds);
    if (i === state.ringIndex && state.phase === 'rings') targetScreen = centre;
  }
  if (state.phase === 'landing') {
    const target = distanceToNextTarget(state, plane);
    targetScreen = proj.project(target.x, target.z, target.altFt);
  }
  drawClouds(ctx, proj, clouds, plane);
  if (state.cameraMode === 'cockpit' && state.screen !== 'title') drawCockpitFrame(ctx, plane);
  else drawAircraft(ctx, VIEW.width / 2, 452 + plane.pitchDeg * 1.1, plane, timeSeconds, 1.06);
  drawVignette(ctx);
  drawHudLayer(targetScreen);
}
function drawHudLayer(targetScreen) {
  if (state.screen === 'title') {
    drawCompassTape(ctx, plane);
    drawTitleScreen(ctx, state, timeSeconds);
    drawInstrumentPanel(ctx, plane, state);
    return;
  }
  drawMissionCard(ctx, state);
  drawCompassTape(ctx, plane);
  drawSpeedTape(ctx, plane);
  drawAltitudeTape(ctx, plane);
  drawMinimap(ctx, plane, state.rings, state.ringIndex);
  drawCentreReticle(ctx, state, targetScreen);
  drawStallWarning(ctx, plane, timeSeconds);
  drawInstrumentPanel(ctx, plane, state);
  if (state.screen === 'paused') drawPauseScreen(ctx, state);
  if (state.screen === 'help') drawHelpScreen(ctx);
  if (state.screen === 'results') drawResultsScreen(ctx, state, plane);
}
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!shotName) { timeSeconds += dt; stepGame(dt); }
  drawScene();
  requestAnimationFrame(frame);
}
// Deterministic scenes for screenshots: real game state, frozen clock.
function applyShotScene(name) {
  timeSeconds = 12.4;
  if (name === 'title') {
    backToTitle();
    Object.assign(plane, { x: -350, z: -1250, altFt: 980, headingDeg: 14, pitchDeg: 3, rollDeg: -13, speedKt: 126, throttle: 0.66 });
  } else if (name === 'cockpit') {
    startSortieQuiet(0);
    Object.assign(plane, { x: 60, z: 1080, altFt: 1010, headingDeg: 28, pitchDeg: 4, rollDeg: 12, speedKt: 138, throttle: 0.72, verticalFpm: 640 });
    state.cameraMode = 'cockpit'; state.ringIndex = 1; state.rings[0].passed = true;
    state.ringsPassed = 1; state.score = 740; state.ringPoints = 740; state.combo = 1; state.elapsed = 47;
  } else if (name === 'ring') {
    startSortieQuiet(0);
    Object.assign(plane, { x: 730, z: 1980, altFt: 1240, headingDeg: 40, pitchDeg: 2, rollDeg: -21, speedKt: 144, throttle: 0.78, verticalFpm: 310 });
    state.rings[0].passed = state.rings[1].passed = true;
    state.ringIndex = 2; state.ringsPassed = 2; state.score = 1620; state.ringPoints = 1620;
    state.combo = 2; state.elapsed = 96;
    showBanner(state, '◎ RING THREADED', '+740 · combo ×2 · Field Turn');
  } else if (name === 'landing') {
    startSortieQuiet(0);
    Object.assign(plane, { x: 10, z: -780, altFt: 310, headingDeg: 2, pitchDeg: -3, rollDeg: 4, speedKt: 94, throttle: 0.34, verticalFpm: -520 });
    state.rings.forEach((ring) => { ring.passed = true; });
    state.ringIndex = 8; state.phase = 'landing'; state.ringsPassed = 8;
    state.score = 5980; state.ringPoints = 5980; state.combo = 5; state.elapsed = 238;
    showBanner(state, 'FINAL · RWY 36', '96 kt · sink 520 fpm · two red, two white');
  } else if (name === 'results') {
    startSortieQuiet(0);
    Object.assign(plane, { x: 4, z: 640, altFt: 8, headingDeg: 1, pitchDeg: 1, rollDeg: 0, speedKt: 54, throttle: 0.12 });
    state.rings.forEach((ring) => { ring.passed = true; });
    state.ringIndex = 8; state.phase = 'landing'; state.ringsPassed = 8;
    state.ringPoints = 5980; state.landingPoints = 2652; state.score = 8632;
    state.combo = 6; state.elapsed = 251;
    finishSortie(state, plane, 'landed', 'Greased it onto the numbers');
  } else { // cover: ring, runway, coast and town all in one glance
    startSortieQuiet(0);
    Object.assign(plane, { x: -46, z: -720, altFt: 862, headingDeg: 4, pitchDeg: 3, rollDeg: -11, speedKt: 132, throttle: 0.74, verticalFpm: 420 });
    state.score = 0; state.elapsed = 9;
    showBanner(state, 'THREAD THE EMBER COAST', 'Harbour Gate ahead · RWY 36 below');
  }
  state.bannerTime = 2.4;
}
function startSortieQuiet(missionIndex) {
  const best = state.bestScore;
  state = createSortie(missionIndex); state.bestScore = best; state.screen = 'flying';
  resetPlaneForSortie(plane, state.mission);
}
if (shotName) applyShotScene(shotName);
// Play-test and automation surface.
window.__game = {
  get state() { return state; },
  get plane() { return plane; },
  start: (i = 0) => startSortie(i),
  title: () => backToTitle(),
  key: (code, down = true) => input.injectKey(code, down),
  step: (seconds) => { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { timeSeconds += 1 / 60; stepGame(1 / 60); } drawScene(); },
  snapshot: () => ({
    screen: state.screen, phase: state.phase, score: state.score, combo: state.combo,
    ringIndex: state.ringIndex, ringsPassed: state.ringsPassed, elapsed: Math.round(state.elapsed),
    x: Math.round(plane.x), z: Math.round(plane.z), altFt: Math.round(plane.altFt),
    headingDeg: Math.round(plane.headingDeg), speedKt: Math.round(plane.speedKt),
    rollDeg: Math.round(plane.rollDeg), pitchDeg: Math.round(plane.pitchDeg),
    throttle: Number(plane.throttle.toFixed(2)), fuel: Math.round(plane.fuel),
    hull: Math.round(plane.hull), stalled: plane.stalled, cameraMode: state.cameraMode,
    outcome: state.outcome, grade: state.grade,
  }),
};
requestAnimationFrame(frame);

// missions.js — sortie rules: ring sequencing, combo scoring, weather per
// mission, landing judgement and the final grade.
import { MISSIONS, SCORING, clampNumber } from './config.js';
import { buildRingCourse, ringCrossing, isOverRunway, runwayTouchdownZone, terrainHeightFt } from './world.js';
import { judgeTouchdown } from './plane.js';

export function createSortie(missionIndex) {
  return {
    mission: MISSIONS[missionIndex], missionIndex, missions: MISSIONS,
    screen: 'title', phase: 'rings', rings: buildRingCourse(), ringIndex: 0,
    score: 0, ringPoints: 0, landingPoints: 0, combo: 0, bestCombo: 0,
    ringsPassed: 0, elapsed: 0, banner: '', bannerSub: '', bannerTime: 0,
    outcome: '', outcomeLabel: '', grade: '—', bestScore: 0,
    prevAlong: null, stallBeepAt: 0, cameraMode: 'chase', invertedPitch: false,
    get nextRingLabel() {
      const ring = this.rings[this.ringIndex];
      return ring ? ring.label : 'RWY 36';
    },
  };
}
export function windForMission(mission) {
  if (mission.id === 'gale') return { eastMs: 7.5, northMs: -2.5, gustKt: 14 };
  if (mission.id === 'dusk') return { eastMs: -2.0, northMs: 1.0, gustKt: 4 };
  return { eastMs: 1.6, northMs: 0.6, gustKt: 2.5 };
}
export function showBanner(state, text, sub = '') {
  state.banner = text; state.bannerSub = sub; state.bannerTime = 2.4;
}
// Returns an event name when something score-worthy happened this step.
export function updateRingProgress(state, plane) {
  if (state.phase !== 'rings') return null;
  const ring = state.rings[state.ringIndex];
  if (!ring) { state.phase = 'landing'; return 'to-landing'; }
  const cross = ringCrossing(ring, plane);
  let event = null;
  if (state.prevAlong !== null && state.prevAlong < 0 && cross.along >= 0) {
    if (cross.offsetM <= ring.radiusM) {
      const centre = cross.offsetM <= ring.radiusM * 0.34;
      state.combo += 1; state.bestCombo = Math.max(state.bestCombo, state.combo);
      const points = SCORING.ringBase + (centre ? SCORING.ringCentreBonus : 0)
        + (state.combo - 1) * SCORING.comboStep;
      state.score += points; state.ringPoints += points; state.ringsPassed += 1;
      ring.passed = true; ring.flash = 1;
      showBanner(state, centre ? '◎ CENTRE HIT!' : '◎ RING THREADED',
        `+${points} · combo ×${state.combo} · ${ring.label}`);
      state.ringIndex += 1;
      event = centre ? 'ring-centre' : 'ring';
      if (state.ringIndex >= state.rings.length) {
        state.phase = 'landing';
        showBanner(state, 'THREAD COMPLETE', 'Turn for home — land on RWY 36, heading north');
        event = 'to-landing';
      }
    } else if (cross.offsetM <= ring.radiusM * 2.4) {
      state.combo = 0;
      showBanner(state, 'MISSED THE EYE', `${ring.label} is still waiting — circle back`);
      event = 'ring-miss';
    }
  }
  state.prevAlong = cross.along;
  return event;
}
export function checkGroundContact(state, plane) {
  const groundFt = terrainHeightFt(plane.x, plane.z);
  if (plane.altFt > groundFt + 6) return null;
  plane.altFt = groundFt;
  const overRunway = isOverRunway(plane.x, plane.z);
  const inZone = runwayTouchdownZone(plane.x, plane.z);
  const verdict = judgeTouchdown(plane, overRunway, inZone);
  plane.hull = clampNumber(plane.hull - verdict.damage, 0, 100);
  plane.onGround = true;
  if (verdict.verdict === 'crash' || plane.hull <= 0) {
    return finishSortie(state, plane, 'crashed', verdict.label);
  }
  if (state.phase === 'landing' && overRunway) {
    const smooth = verdict.verdict === 'greased' ? SCORING.smoothBonus
      : verdict.verdict === 'firm' ? 420 : 120;
    const timeBonus = Math.max(0, Math.round((state.mission.parSeconds - state.elapsed)
      * SCORING.timeBonusPerSecond));
    state.landingPoints = SCORING.landingBase + smooth + timeBonus;
    state.score += state.landingPoints;
    return finishSortie(state, plane, 'landed', verdict.label);
  }
  if (overRunway) {
    showBanner(state, 'TOUCHED DOWN EARLY', 'Rings first, hero — climb away and thread the course');
    plane.altFt = groundFt + 90; plane.onGround = false; plane.pitchDeg = 9;
    return 'bounce';
  }
  return finishSortie(state, plane, 'crashed', verdict.label);
}
export function finishSortie(state, plane, outcome, label) {
  state.outcome = outcome; state.outcomeLabel = label; state.screen = 'results';
  state.grade = gradeForScore(state, outcome);
  state.bestScore = Math.max(state.bestScore, state.score);
  void plane;
  return outcome;
}
export function gradeForScore(state, outcome) {
  if (outcome !== 'landed') return state.ringsPassed >= 6 ? 'C' : state.ringsPassed >= 3 ? 'D' : 'E';
  if (state.score >= 8200) return 'S';
  if (state.score >= 6800) return 'A';
  if (state.score >= 5400) return 'B';
  if (state.score >= 4200) return 'C';
  return 'D';
}
export function distanceToNextTarget(state, plane) {
  const ring = state.rings[state.ringIndex];
  if (state.phase === 'rings' && ring) {
    return { x: ring.x, z: ring.z, altFt: ring.altFt, label: ring.label };
  }
  return { x: 0, z: 120, altFt: 320, label: 'RWY 36 threshold' };
}

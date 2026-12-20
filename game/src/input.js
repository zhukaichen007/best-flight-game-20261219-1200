// input.js — keyboard and mouse, translated into pilot intentions.
// Arrows/WASD pitch and roll, Shift/Ctrl work the throttle, Space boosts,
// B is the airbrake, and holding the mouse steers toward the pointer.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 640, y: 360, down: false, seen: false };
  const steer = { pitch: 0, roll: 0, throttleDelta: 0, boost: false, brake: false, mouseSteer: false };

  function onKeyDown(event) {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (!event.repeat) pressed.add(code);
    keys.add(code);
  }
  function onKeyUp(event) { keys.delete(event.code); }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) / rect.width * canvas.width;
    mouse.y = (event.clientY - rect.top) / rect.height * canvas.height;
    mouse.seen = true;
  }
  function onMouseDown(event) { mouse.down = true; onMouseMove(event); }
  function onMouseUp() { mouse.down = false; }
  function onBlur() { keys.clear(); mouse.down = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  function held(...codes) { return codes.some((c) => keys.has(c)); }
  // One frame of pilot intention; consumed edge-presses are cleared by caller.
  function sampleSteering(invertedPitch) {
    steer.pitch = 0; steer.roll = 0; steer.throttleDelta = 0;
    if (held('ArrowUp', 'KeyW')) steer.pitch += 1;
    if (held('ArrowDown', 'KeyS')) steer.pitch -= 1;
    if (invertedPitch) steer.pitch = -steer.pitch;
    if (held('ArrowLeft', 'KeyA')) steer.roll -= 1;
    if (held('ArrowRight', 'KeyD')) steer.roll += 1;
    if (held('ShiftLeft', 'ShiftRight', 'Equal')) steer.throttleDelta += 1;
    if (held('ControlLeft', 'ControlRight', 'Minus')) steer.throttleDelta -= 1;
    steer.boost = held('Space');
    steer.brake = held('KeyB');
    steer.mouseSteer = mouse.down;
    if (mouse.down) {
      // Pointer above centre climbs, pointer to the side banks toward it.
      steer.pitch = clampUnit((330 - mouse.y) / 190) * (invertedPitch ? -1 : 1);
      steer.roll = clampUnit((mouse.x - 640) / 330);
    }
    return steer;
  }
  function clampUnit(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
  function wasPressed(...codes) { return codes.some((c) => pressed.has(c)); }
  function endFrame() { pressed.clear(); }
  function injectKey(code, down) { // play-test hook: same path as a real key
    if (down) { if (!keys.has(code)) pressed.add(code); keys.add(code); }
    else keys.delete(code);
  }
  return { keys, mouse, sampleSteering, wasPressed, endFrame, injectKey, held };
}
export const CONTROL_LINES = [
  ['Arrows / WASD', 'pitch and roll (Up climbs, I inverts)'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Space / B', 'boost / airbrake'],
  ['Hold mouse', 'steer toward the pointer'],
  ['C', 'chase view / cockpit view'],
  ['P or Esc', 'pause'], ['H', 'help'], ['R', 'restart sortie'],
  ['1 / 2 / 3', 'choose mission on the title screen'],
  ['M', 'mute engine and chimes'],
];

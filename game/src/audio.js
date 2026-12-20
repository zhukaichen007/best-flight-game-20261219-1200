// audio.js — WebAudio engine, wind and chimes, all synthesised, no files.
// Nothing starts until the pilot's first key press or click (browser rule).
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;
  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 72;
    const engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const noise = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 900;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
  }
  function updateEngine(throttle, speedKt, flying) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(58 + throttle * 86 + speedKt * 0.12, t, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.1);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.05, speedKt / 4200) : 0, t, 0.15);
  }
  function tone(freq, seconds, type = 'sine', gain = 0.12, when = 0) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(g).connect(ctx.destination); osc.start(start); osc.stop(start + seconds + 0.02);
  }
  function ringChime(combo) { tone(880 + combo * 60, 0.35); tone(1318 + combo * 60, 0.5, 'sine', 0.1, 0.09); }
  function centreChime() { tone(1568, 0.4); tone(2093, 0.6, 'sine', 0.1, 0.1); }
  function stallWarning() { tone(196, 0.22, 'square', 0.05); }
  function thud(hard) { tone(hard ? 55 : 82, 0.4, 'triangle', 0.22); }
  function fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.13, i * 0.14)); }
  function click() { tone(660, 0.07, 'triangle', 0.06); }
  function toggleMute() {
    muted = !muted;
    if (muted && ctx) { engineGain.gain.value = 0; windGain.gain.value = 0; }
    return muted;
  }
  return { ensureStarted, updateEngine, ringChime, centreChime, stallWarning, thud, fanfare, click, toggleMute, isMuted: () => muted };
}

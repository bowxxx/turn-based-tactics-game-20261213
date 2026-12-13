// Procedural WebAudio: bells, bowstrings, thuds and chimes, all synthesized
// so the game ships no audio files and never touches the network.

let ctx = null;
let master = null;

function ensure(game) {
  if (game?.muted) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(game, freq, dur, type = "sine", gain = 0.2, slideTo = null, delay = 0) {
  const ac = ensure(game);
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(game, dur, gain = 0.15, filterFreq = 900, delay = 0) {
  const ac = ensure(game);
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// A struck bell: fundamental plus inharmonic partials, long decay.
export function bell(game, size = 1) {
  const base = size >= 3 ? 196 : size === 2 ? 262 : 392;
  tone(game, base, 1.6, "sine", 0.32);
  tone(game, base * 2.02, 1.1, "sine", 0.16);
  tone(game, base * 2.74, 0.8, "sine", 0.1);
  tone(game, base * 3.76, 0.5, "sine", 0.05);
  noise(game, 0.06, 0.1, 3200);
}

export function select(game) { tone(game, 880, 0.07, "triangle", 0.08); }
export function step(game) { noise(game, 0.09, 0.05, 500); noise(game, 0.09, 0.04, 420, 0.14); }
export function swing(game) { noise(game, 0.16, 0.12, 1800); }
export function shoot(game, cls) {
  if (cls === "chimearcher") {
    tone(game, 1320, 0.22, "triangle", 0.12, 660);
    tone(game, 1980, 0.3, "sine", 0.06);
  } else if (cls === "bellringer" || cls === "cantor" || cls === "ninth") {
    bell(game, 2);
  } else {
    noise(game, 0.14, 0.1, 2400);
    tone(game, 520, 0.12, "triangle", 0.06, 300);
  }
}
export function volley(game) {
  for (let i = 0; i < 5; i++) {
    tone(game, 1560 - i * 140, 0.25, "triangle", 0.07, 700, i * 0.07);
  }
  noise(game, 0.3, 0.06, 2600, 0.1);
}
export function slam(game) {
  tone(game, 90, 0.5, "sine", 0.4, 45);
  noise(game, 0.35, 0.22, 300);
}
export function hit(game, crit = false) {
  noise(game, 0.14, crit ? 0.3 : 0.2, 700);
  tone(game, crit ? 220 : 160, 0.2, "square", 0.08, 80);
  if (crit) bell(game, 1);
}
export function miss(game) { noise(game, 0.18, 0.07, 3000); }
export function fall(game) {
  tone(game, 330, 0.7, "sine", 0.16, 82);
  noise(game, 0.4, 0.12, 400, 0.05);
}
export function heal(game) {
  tone(game, 784, 0.5, "sine", 0.12);
  tone(game, 1175, 0.6, "sine", 0.1, null, 0.12);
  tone(game, 1568, 0.7, "sine", 0.07, null, 0.24);
}
export function victory(game) {
  [392, 494, 587, 784].forEach((f, i) => tone(game, f, 1.1, "sine", 0.16, null, i * 0.16));
  bell(game, 3);
}
export function defeat(game) {
  [392, 370, 311, 196].forEach((f, i) => tone(game, f, 1.2, "sine", 0.14, null, i * 0.28));
}

// 효과음 (파일 없이 WebAudio로 만들어요)
import { settings } from './progress.js';

let ctx = null;
function ac() {
  if (!settings().sfx) return null;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  if (!ctx) ctx = new C();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, at, dur, type = 'sine', gain = 0.12) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  tap() { tone(560, 0, 0.07, 'sine', 0.06); },
  ok() { tone(660, 0, 0.14); tone(990, 0.1, 0.26); },
  bad() { tone(240, 0, 0.22, 'triangle', 0.14); tone(180, 0.12, 0.3, 'triangle', 0.12); },
  go() { tone(880, 0, 0.08, 'sine', 0.07); },
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.28, 'triangle', 0.1)); },
};

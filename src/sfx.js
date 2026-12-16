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

// The right-answer chime climbs a semitone per answer in a streak (up to an octave)
let streak = 0;
export function setStreak(n) { streak = n; }
const up = () => Math.pow(2, Math.min(streak, 12) / 12);

export const sfx = {
  tap() { tone(560, 0, 0.07, 'sine', 0.06); },
  ok() { const k = up(); tone(660 * k, 0, 0.14); tone(990 * k, 0.1, 0.26); },
  perfect() { const k = up(); [784, 988, 1175, 1568].forEach((f, i) => tone(f * k, i * 0.055, 0.2, 'sine', 0.09)); },
  streak() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.06, 0.22, 'square', 0.04)); },
  soft() { tone(520, 0, 0.12, 'sine', 0.08); tone(620, 0.09, 0.2, 'sine', 0.07); },
  bad() { tone(240, 0, 0.22, 'triangle', 0.14); tone(180, 0.12, 0.3, 'triangle', 0.12); },
  go() { tone(880, 0, 0.08, 'sine', 0.07); },
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.28, 'triangle', 0.1)); },
};

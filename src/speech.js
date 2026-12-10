// 영어 발음 듣기(TTS)와 음성 인식(STT)
import { settings } from './progress.js';
import { verbForms, particleAlternatives } from './data.js';

// ---------- TTS ----------
const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;
let voice = null;
const PREFERRED = ['Samantha', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny', 'Alex', 'Allison', 'Ava', 'Nicky'];

function pickVoice() {
  if (!hasTTS) return;
  const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]US/i.test(v.lang));
  voice = PREFERRED.map((n) => vs.find((v) => v.name.includes(n))).find(Boolean) || vs[0] || null;
}
if (hasTTS) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

export function speak(text, { force = false, rate = 0.92 } = {}) {
  return new Promise((resolve) => {
    if (!hasTTS || !text || (!force && !settings().tts)) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    if (voice) u.voice = voice;
    u.rate = rate;
    let done = false;
    const fin = () => { if (!done) { done = true; resolve(); } };
    u.onend = fin;
    u.onerror = fin;
    setTimeout(fin, 1500 + text.length * 110);
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() { if (hasTTS) speechSynthesis.cancel(); }

// ---------- STT ----------
const getSR = () => typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canRecognize = () => !!getSR();

export function createRecognizer(on) {
  const SR = getSR();
  const rec = new SR();
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 5;
  rec.onstart = () => on.start?.();
  rec.onaudiostart = () => on.audioStart?.();
  rec.onspeechstart = () => on.speechStart?.();
  rec.onresult = (ev) => {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      on.result?.(Array.from(r, (a) => a.transcript), r.isFinal);
    }
  };
  rec.onerror = (ev) => on.error?.(ev.error);
  rec.onend = () => on.end?.();
  return rec;
}

// ---------- 말한 내용이 정답인지 ----------
// 음성 인식이 비슷한 소리로 적는 경우를 너그럽게 받아 줍니다. (buy → by, four → for …)
const SOUNDS_LIKE = {
  by: ['buy', 'bye', 'bi'], for: ['four', 'fore'], to: ['two', 'too'], off: ['of'], of: ['off'],
  in: ['inn'], through: ['threw', 'thru'], around: ['round'], out: ['outt'], up: ['op'],
};

function norm(s) {
  return s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export function voiceMatch(transcripts, entry, maxGap = 2) {
  const verb = entry.verb.toLowerCase();
  const forms = verbForms(verb);
  if (verb === 'x') forms.add('ex');
  const parts = particleAlternatives(entry.particle);
  const glued = [];
  for (const f of forms) for (const p of parts) glued.push(f + p.join(''));

  for (const raw of transcripts) {
    const t = norm(raw);
    if (!t) continue;
    const letters = t.replace(/ /g, '');
    if (glued.some((g) => letters.includes(g))) return true;
    const toks = t.split(' ');
    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i];
      const verbOk = forms.has(tok) || (verb.length >= 5 && lev(tok, verb) <= 1);
      if (!verbOk) continue;
      for (let gap = 0; gap <= maxGap; gap++) {
        const j = i + 1 + gap;
        for (const p of parts) {
          if (p.every((w, k) => toks[j + k] === w || (SOUNDS_LIKE[w] || []).includes(toks[j + k]))) return true;
        }
      }
    }
  }
  return false;
}

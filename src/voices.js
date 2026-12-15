// Pick the most natural-sounding voice the browser offers.
// Browsers only have the voices installed on the device, so the ranking prefers
// high-quality ones (Apple Premium/Enhanced, Microsoft Natural, Google) over
// the small built-in ones, and skips novelty voices (Bubbles, Grandpa…).
const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;

const NOVELTY = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Eddy|Flo|Grandma|Grandpa|Jester|Junior|Organ|Superstar|Ralph|Reed|Rocko|Sandy|Shelley|Fred|Kathy|Good News|Trinoids|Whisper|Zarvox|Hysterical|Deranged|Pipe Organ)\b/i;

export function scoreVoice(v, lang) {
  const name = v.name;
  if (NOVELTY.test(name)) return 1;
  let s = 30;
  if (/premium|프리미엄|고품질/i.test(name)) s = 100;
  else if (/natural|neural/i.test(name)) s = 95; // Microsoft Edge “Online (Natural)” voices
  else if (/enhanced|향상/i.test(name)) s = 90;
  else if (/^google/i.test(name)) s = 80;
  else if (/siri/i.test(name)) s = 85;
  else if (/\b(Samantha|Yuna|Alex|Ava|Allison|Susan|Tom|Nicky|Zoe|Evan|Jamie|Sora|Minsu)\b|유나|미나|수진/.test(name)) s = 50;
  if (v.lang.replace('_', '-') === lang) s += 3; // exact region (en-US over en-GB)
  return s;
}

export const isNatural = (score) => score >= 80;

export function rankVoices(lang) {
  if (!hasTTS) return [];
  const base = lang.split('-')[0];
  return speechSynthesis.getVoices()
    .filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(base))
    .map((v) => ({ voice: v, score: scoreVoice(v, lang) }))
    .filter((x) => x.score > 1)
    .sort((a, b) => b.score - a.score || a.voice.name.localeCompare(b.voice.name));
}

// the saved choice if it's still installed, otherwise the best one
export function chooseVoice(lang, savedName) {
  const list = rankVoices(lang);
  return (savedName && list.find((x) => x.voice.name === savedName)?.voice) || list[0]?.voice || null;
}

export function onVoicesChanged(cb) {
  if (!hasTTS) return;
  cb();
  speechSynthesis.addEventListener?.('voiceschanged', cb);
}

// <select> of the voices for a language, best first (★ = natural-sounding). Refills when voices load.
export function voiceSelect({ lang, value, autoLabel, onChange }) {
  const sel = document.createElement('select');
  sel.className = 'voice-select';
  const fill = () => {
    const list = rankVoices(lang);
    sel.replaceChildren();
    const auto = new Option(`${autoLabel}${list[0] ? ` — ${list[0].voice.name}` : ''}`, '');
    sel.append(auto, ...list.map(({ voice, score }) => new Option(`${isNatural(score) ? '★ ' : ''}${voice.name}`, voice.name)));
    sel.value = list.some((x) => x.voice.name === value) ? value : '';
  };
  fill();
  if (hasTTS) speechSynthesis.addEventListener?.('voiceschanged', fill);
  sel.addEventListener('change', () => { value = sel.value; onChange(sel.value); });
  return sel;
}

export const bestIsNatural = (lang) => isNatural(rankVoices(lang)[0]?.score || 0);

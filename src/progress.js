// 학습 기록과 설정 (이 브라우저에만 저장)
const KEY = 'pv-game.progress.v1';

export const DEFAULT_SETTINGS = {
  tts: true,        // 영어 발음 자동 재생
  sfx: true,        // 효과음
  voiceLimit: 2,    // 2단계 제한 시간(초) — 구동사만
  sentenceLimit: 5, // 2단계 제한 시간(초) — 문장으로 말하기
  voiceKind: 'phrase', // 'phrase' | 'sentence'
  voiceMode: 'mic', // 'mic' | 'self'
  voiceName: '',    // 설정에서 고른 영어 목소리 ('' = 가장 자연스러운 것 자동)
  letters: [],      // 비어 있으면 전체
  wrongOnly: false, // 틀린 것만
  learnedOnly: true, // 2·3단계: 1단계에서 익힌 구동사만
};

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.items) return { items: s.items, settings: s.settings || {} };
  } catch { /* 무시 */ }
  return { items: {}, settings: {} };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장 불가 */ }
}

export function settings() { return { ...DEFAULT_SETTINGS, ...state.settings }; }
export function setSetting(key, value) { state.settings[key] = value; save(); }

export function record(id, stage, ok) {
  const item = (state.items[id] ||= {});
  const s = (item['s' + stage] ||= { c: 0, w: 0, last: null });
  if (ok) s.c++; else s.w++;
  s.last = ok;
  s.at = Date.now();
  save();
}

export function itemStage(id, stage) { return state.items[id]?.['s' + stage] || null; }

export function isWrong(id, stage) {
  const it = state.items[id];
  if (!it) return false;
  return stage ? it['s' + stage]?.last === false : [1, 2, 3].some((n) => it['s' + n]?.last === false);
}

// 1단계(짝 맞추기)에서 한 번이라도 만나 본 구동사
export const learned = (id) => !!itemStage(id, 1);

export function stageSummary(entries, stage) {
  let tried = 0, ok = 0;
  for (const e of entries) {
    const s = itemStage(e.id, stage);
    if (s) { tried++; if (s.last) ok++; }
  }
  return { tried, ok };
}

export function resetProgress() { state.items = {}; save(); }

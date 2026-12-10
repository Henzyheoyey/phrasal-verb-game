// 구글 시트에서 구동사 데이터를 불러오고, 게임에 필요한 형태로 가공합니다.
// 시트 내용은 저작권이 있는 자료라서 파일로 복사해 두지 않고, 실행할 때마다 시트에서 읽어옵니다.
// (오프라인용으로 브라우저 localStorage 에만 캐시합니다.)

export const SHEET_ID = '1NNUYDhNYDR6AQIThvjkVLM4toKN73E8ZG2YYe6Ajb-A';
const CSV_URLS = [
  `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv`,
  `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv`,
];
const CACHE_KEY = 'pv-game.sheet-cache.v1';

// ---------- CSV ----------
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// ---------- 구동사 → 동사 + 짝꿍(전치사/부사) ----------
export function splitPhrasal(phrase) {
  const clean = phrase.trim().replace(/\s+/g, ' ');
  const m = clean.match(/^([A-Za-z]+)[\s-]+(.+)$/);
  if (!m) return { verb: clean, particle: '' };
  return { verb: m[1], particle: m[2] };
}

// "in / out" 처럼 고를 수 있는 짝꿍은 여러 갈래로
export function particleAlternatives(particle) {
  return particle
    .split('/')
    .map((p) => p.trim().toLowerCase().split(/\s+/).filter(Boolean))
    .filter((p) => p.length);
}

function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

export function buildEntries(rows) {
  const headerIdx = rows.findIndex((r) => (r[1] || '').trim() === '구동사');
  const start = headerIdx >= 0 ? headerIdx + 1 : 0;
  const entries = [];
  let letter = '';
  for (const r of rows.slice(start)) {
    const phrase = (r[1] || '').trim();
    const meaning = (r[2] || '').trim();
    const example = (r[4] || '').trim();
    if ((r[0] || '').trim().length === 1) letter = r[0].trim().toUpperCase();
    if (!phrase || !meaning || !/^[A-Za-z]/.test(phrase)) continue;
    const { verb, particle } = splitPhrasal(phrase);
    const ex = splitExample(example);
    const id = phrase.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
    entries.push({
      id,
      letter: letter || phrase[0].toUpperCase(),
      phrase,
      verb: cap(verb.toLowerCase()),
      particle: particle.toLowerCase(),
      meaning,
      tip: (r[3] || '').trim(),
      exampleEn: ex.en,
      exampleKo: ex.ko,
      blank: blankSentence(ex.en, verb, particle),
    });
  }
  return entries;
}

// "You must abide by the rules. (규칙을 반드시 준수해야 합니다.)" → 영어/한글 분리
export function splitExample(s) {
  const m = s.match(/^(.*?)\s*\(([^()]*[가-힣][^()]*)\)\s*$/);
  if (m) return { en: m[1].trim(), ko: m[2].trim() };
  return { en: s.trim(), ko: '' };
}

// ---------- 동사 변화형 ----------
const IRREGULAR = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  bear: ['bore', 'borne', 'born'], beat: ['beaten'], become: ['became'], begin: ['began', 'begun'],
  bend: ['bent'], bet: [], bind: ['bound'], bite: ['bit', 'bitten'], bleed: ['bled'],
  blow: ['blew', 'blown'], break: ['broke', 'broken'], breed: ['bred'], bring: ['brought'],
  build: ['built'], burn: ['burnt'], burst: [], buy: ['bought'], cast: [], catch: ['caught'],
  choose: ['chose', 'chosen'], cling: ['clung'], come: ['came'], cost: [], creep: ['crept'],
  cut: [], deal: ['dealt'], dig: ['dug'], do: ['did', 'done', 'does'], draw: ['drew', 'drawn'],
  dream: ['dreamt'], drink: ['drank', 'drunk'], drive: ['drove', 'driven'], eat: ['ate', 'eaten'],
  fall: ['fell', 'fallen'], feed: ['fed'], feel: ['felt'], fight: ['fought'], find: ['found'],
  fit: [], flee: ['fled'], fling: ['flung'], fly: ['flew', 'flown', 'flies'], forget: ['forgot', 'forgotten'],
  forgive: ['forgave', 'forgiven'], freeze: ['froze', 'frozen'], get: ['got', 'gotten'],
  give: ['gave', 'given'], go: ['went', 'gone', 'goes'], grind: ['ground'], grow: ['grew', 'grown'],
  hang: ['hung'], have: ['has', 'had', 'having'], hear: ['heard'], hide: ['hid', 'hidden'], hit: [],
  hold: ['held'], hurt: [], keep: ['kept'], kneel: ['knelt'], know: ['knew', 'known'],
  lay: ['laid'], lead: ['led'], lean: ['leant'], leap: ['leapt'], learn: ['learnt'], leave: ['left'],
  lend: ['lent'], let: [], lie: ['lay', 'lain', 'lying'], light: ['lit'], lose: ['lost'],
  make: ['made'], mean: ['meant'], meet: ['met'], pay: ['paid'], prove: ['proven'], put: [],
  quit: [], read: [], ride: ['rode', 'ridden'], ring: ['rang', 'rung'], rise: ['rose', 'risen'],
  run: ['ran'], say: ['said'], see: ['saw', 'seen'], seek: ['sought'], sell: ['sold'],
  send: ['sent'], set: [], shake: ['shook', 'shaken'], shine: ['shone'], shoot: ['shot'],
  show: ['shown'], shrink: ['shrank', 'shrunk'], shut: [], sing: ['sang', 'sung'], sink: ['sank', 'sunk'],
  sit: ['sat'], sleep: ['slept'], slide: ['slid'], sling: ['slung'], speak: ['spoke', 'spoken'],
  speed: ['sped'], spend: ['spent'], spill: ['spilt'], spin: ['spun'], spit: ['spat'], split: [],
  spread: [], spring: ['sprang', 'sprung'], stand: ['stood'], steal: ['stole', 'stolen'],
  stick: ['stuck'], sting: ['stung'], stink: ['stank', 'stunk'], strike: ['struck'],
  string: ['strung'], swear: ['swore', 'sworn'], sweep: ['swept'], swim: ['swam', 'swum'],
  swing: ['swung'], take: ['took', 'taken'], teach: ['taught'], tear: ['tore', 'torn'],
  tell: ['told'], think: ['thought'], throw: ['threw', 'thrown'], tread: ['trod', 'trodden'],
  wake: ['woke', 'woken'], wear: ['wore', 'worn'], weave: ['wove', 'woven'], weep: ['wept'],
  win: ['won'], wind: ['wound'], wring: ['wrung'], write: ['wrote', 'written'],
};

const VOWEL = /[aeiou]/;
export function verbForms(base) {
  const v = base.toLowerCase();
  const f = new Set([v, v + 's', v + 'es', v + 'ed', v + 'ing', v + 'd']);
  if (v.endsWith('e')) { f.add(v.slice(0, -1) + 'ing'); }
  if (v.endsWith('ie')) { f.add(v.slice(0, -2) + 'ying'); }
  if (/[^aeiou]y$/.test(v)) { f.add(v.slice(0, -1) + 'ies'); f.add(v.slice(0, -1) + 'ied'); }
  const last = v[v.length - 1];
  if (v.length >= 2 && !VOWEL.test(last) && !'wxy'.includes(last) && VOWEL.test(v[v.length - 2])) {
    f.add(v + last + 'ed'); f.add(v + last + 'ing');
  }
  for (const x of IRREGULAR[v] || []) f.add(x);
  return f;
}

// ---------- 예문에서 구동사 자리 찾아 빈칸 만들기 ----------
// 결과: { parts: [{text, blank?:bool}], answerText: 'asked … out' } 또는 null
export function blankSentence(sentence, verb, particle) {
  if (!sentence) return null;
  const tokens = [...sentence.matchAll(/[A-Za-z]+(?:'[A-Za-z]+)?/g)].map((m) => ({
    word: m[0], lower: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length,
  }));
  const forms = verbForms(verb);
  const alts = particleAlternatives(particle);
  for (let i = 0; i < tokens.length; i++) {
    if (!forms.has(tokens[i].lower)) continue;
    for (let gap = 0; gap <= 3; gap++) {
      const j = i + 1 + gap;
      for (const alt of alts) {
        if (alt.every((w, k) => tokens[j + k] && tokens[j + k].lower === w)) {
          const blanks = [tokens[i], ...alt.map((_, k) => tokens[j + k])];
          return makeParts(sentence, blanks);
        }
      }
    }
  }
  return null;
}

function makeParts(sentence, blankTokens) {
  // 붙어 있는 빈칸(동사+짝꿍이 연달아 나오는 경우)은 하나로 합칩니다.
  const groups = [];
  for (const t of blankTokens) {
    const g = groups[groups.length - 1];
    if (g && /^[\s-]*$/.test(sentence.slice(g.end, t.start))) g.end = t.end;
    else groups.push({ start: t.start, end: t.end });
  }
  const parts = [];
  let pos = 0;
  for (const g of groups) {
    if (g.start > pos) parts.push({ text: sentence.slice(pos, g.start) });
    parts.push({ text: sentence.slice(g.start, g.end), blank: true });
    pos = g.end;
  }
  if (pos < sentence.length) parts.push({ text: sentence.slice(pos) });
  return { parts, answerText: groups.map((g) => sentence.slice(g.start, g.end)).join(' … ') };
}

// ---------- 불러오기 ----------
export async function loadEntries({ force = false } = {}) {
  if (!force) {
    const cached = readCache();
    if (cached) {
      // 백그라운드에서 최신 시트로 갱신
      fetchSheet().then((rows) => writeCache(rows)).catch(() => {});
      return { entries: buildEntries(cached.rows), from: 'cache', savedAt: cached.savedAt };
    }
  }
  try {
    const rows = await fetchSheet();
    writeCache(rows);
    return { entries: buildEntries(rows), from: 'sheet', savedAt: Date.now() };
  } catch (err) {
    const cached = readCache();
    if (cached) return { entries: buildEntries(cached.rows), from: 'cache', savedAt: cached.savedAt };
    throw err;
  }
}

async function fetchSheet() {
  let lastErr;
  for (const url of CSV_URLS) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`시트 응답 ${res.status}`);
      const rows = parseCSV(await res.text());
      if (buildEntries(rows).length < 10) throw new Error('시트에서 구동사를 찾지 못했어요');
      return rows;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function writeCache(rows) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ rows, savedAt: Date.now() })); } catch { /* 저장 공간 없음 */ }
}

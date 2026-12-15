// 문장 모드 문법 점검: 완벽함이 아니라 "큰 실수"만 잡아요.
// 음성 인식 결과(소문자·문장부호 없음)를 규칙으로 봅니다.
//  - 시제: 원문이 과거인데 현재로(또는 반대로) 말함        gave up ↔ give up
//  - 주어-동사 일치: he give up / they gives up / he don't / they is
//  - 조동사·to 뒤 동사원형: didn't gave up / will gives up / to gave up
//  - be·have 뒤 형태: is give up / have give up
import { verbForms, particleAlternatives } from './data.js';

const AUX = new Set(['do', 'does', 'did', 'dont', 'doesnt', 'didnt', 'can', 'could', 'will', 'would', 'shall', 'should',
  'may', 'might', 'must', 'cant', 'cannot', 'wont', 'wouldnt', 'shouldnt', 'couldnt', 'mustnt', 'lets']);
const BE = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'im', 'youre', 'theyre', 'hes', 'shes', 'its']);
const HAVE = new Set(['have', 'has', 'had', 'ive', 'youve', 'weve', 'theyve']);
const ADV = new Set(['not', 'never', 'always', 'often', 'usually', 'really', 'just', 'also', 'finally', 'eventually',
  'already', 'still', 'sometimes', 'quickly', 'actually', 'even', 'only', 'soon', 'easily', 'completely', 'totally']);
const THIRD = new Set(['he', 'she', 'it']);
// 뒤에 to + 동사원형이 와야 하는 동사 (want go → want to go)
const NEEDS_TO = new Set(['want', 'wants', 'wanted', 'need', 'needs', 'needed', 'decide', 'decides', 'decided',
  'plan', 'plans', 'planned', 'hope', 'hopes', 'hoped', 'try', 'tries', 'tried', 'forgot', 'forget', 'learn', 'learned']);
const NON3 = new Set(['i', 'you', 'we', 'they']);
// 과거형이 원형과 같은 동사 (he put off = 과거일 수 있음)
const SAME_PAST = new Set(['put', 'set', 'cut', 'let', 'shut', 'hit', 'quit', 'read', 'cost', 'hurt', 'spread', 'split',
  'bet', 'bid', 'burst', 'cast', 'fit', 'rid', 'shed', 'spit', 'upset', 'broadcast', 'forecast', 'beat']);
// 과거분사가 원형과 같은 동사 (have come up)
const BASE_IS_PP = new Set([...SAME_PAST, 'come', 'become', 'run', 'overcome']);

const tokens = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

function sForm(v) {
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + 'ies';
  if (/(s|x|z|ch|sh|o)$/.test(v)) return v + 'es';
  return v + 's';
}

// 토큰 하나가 동사 v의 어떤 형태인지: base · s · ing · past(과거/과거분사) · null
function formOf(tok, v, forms) {
  if (tok === v) return 'base';
  if (!forms.has(tok)) return null;
  if (tok.endsWith('ing')) return 'ing';
  if (tok === sForm(v) || tok === v + 's' || tok === v + 'es') return 's';
  return 'past';
}

// 문장에서 구동사(동사 + 짝꿍 단어)의 동사 위치 찾기
function locate(toks, entry) {
  const v = entry.verb.toLowerCase();
  const forms = verbForms(v);
  const firsts = particleAlternatives(entry.particle).map((p) => p[0]);
  for (let i = 0; i < toks.length; i++) {
    if (!forms.has(toks[i])) continue;
    if (toks.slice(i + 1, i + 5).some((t) => firsts.includes(t))) return { i, v, forms, form: formOf(toks[i], v, forms) };
  }
  return null;
}

// 동사 앞의 단어 (부사·not은 건너뜀)
function before(toks, i) {
  let j = i - 1;
  while (j >= 0 && ADV.has(toks[j])) j--;
  return { word: toks[j] || '', j };
}

// 불규칙 과거형 / 과거분사 (gave / given)
const irregular = (v, forms) => [...forms].filter((f) => formOf(f, v, forms) === 'past' && !/e?d$/.test(f));
const PAST_OF = (v, forms) => irregular(v, forms)[0] || null;
const PP_OF = (v, forms) => { const l = irregular(v, forms); return l.find((f) => /n$/.test(f)) || l[l.length - 1] || null; };
const disp = (w) => (w === 'i' ? 'I' : w);

export function grammarIssues(said, entry) {
  const toks = tokens(said);
  const out = [];
  const add = (label, text) => { if (!out.some((o) => o.label === label)) out.push({ label, text }); };
  const particle = particleAlternatives(entry.particle)[0].join(' ');

  // --- 전체 문장: be·do 일치 ---
  for (let k = 0; k < toks.length - 1; k++) {
    const [a, b] = [toks[k], toks[k + 1]];
    if (AUX.has(toks[k - 1]) || BE.has(toks[k - 1])) continue; // 의문문 어순(did he…, is it…)은 건너뜀
    if (a === 'i' && (b === 'is' || b === 'are')) add('주어-동사 일치', 'I 다음엔 am → “I am”');
    if (THIRD.has(a) && (b === 'am' || b === 'are')) add('주어-동사 일치', `${a} 다음엔 is → “${a} is”`);
    if ((a === 'you' || a === 'we' || a === 'they') && (b === 'is' || b === 'am' || b === 'was')) add('주어-동사 일치', `${a} 다음엔 are/were → “${a} ${b === 'was' ? 'were' : 'are'}”`);
    if (THIRD.has(a) && b === 'dont') add('주어-동사 일치', `${a} 다음엔 doesn’t → “${a} doesn’t”`);
    if (NON3.has(a) && b === 'doesnt') add('주어-동사 일치', `${a} 다음엔 don’t → “${a} don’t”`);
  }

  // --- 구동사 형태 ---
  const me = locate(toks, entry);
  if (!me || me.v === 'be') return out;
  const { i, v, forms, form } = me;
  const prev = before(toks, i);
  const subjectBefore = toks[prev.j - 1];
  const inverted = (THIRD.has(prev.word) || NON3.has(prev.word)) && (AUX.has(subjectBefore) || BE.has(subjectBefore));
  const base = `${v} ${particle}`;

  if (NEEDS_TO.has(prev.word) && form !== 'ing') {
    add('to 빠짐', `${prev.word} 뒤에는 to + 동사원형 → “${prev.word} to ${base}”`);
    return out;
  }
  if (AUX.has(prev.word)) {
    if (form === 's' || form === 'ing' || (form === 'past' && !SAME_PAST.has(v)))
      add('동사원형', `${prev.word.replace(/nt$/, 'n’t')} 뒤에는 동사원형 → “${prev.word.replace(/nt$/, 'n’t')} ${base}”`);
    return out;
  }
  if (prev.word === 'to') {
    if (form === 's' || (form === 'past' && !SAME_PAST.has(v))) add('동사원형', `to 뒤에는 동사원형 → “to ${base}”`);
    return out;
  }
  if (BE.has(prev.word)) {
    if (form === 'base' && !BASE_IS_PP.has(v)) add('동사 형태', `${prev.word} 뒤에는 -ing나 과거분사 → “${prev.word} ${v.replace(/e$/, '')}ing ${particle}”`);
    return out;
  }
  if (HAVE.has(prev.word)) {
    if ((form === 'base' && !BASE_IS_PP.has(v)) || form === 's' || form === 'ing') add('동사 형태', `${prev.word} 뒤에는 과거분사 → “${prev.word} ${PP_OF(v, forms) || v + 'ed'} ${particle}”`);
    return out;
  }

  // 의문문(did he give up…)은 조동사가 앞에 있으니 동사원형이면 OK
  if (inverted) {
    if (AUX.has(subjectBefore) && (form === 's' || (form === 'past' && !SAME_PAST.has(v))))
      add('동사원형', `${subjectBefore.replace(/nt$/, 'n’t')} … 뒤에는 동사원형 → “${base}”`);
    return out;
  }

  // 여기부터 주어 + 동사(현재·과거) 문장
  const ref = locate(tokens(entry.exampleEn || ''), entry);
  const refPrev = ref ? before(tokens(entry.exampleEn), ref.i).word : '';
  const refSimple = ref && !AUX.has(refPrev) && !BE.has(refPrev) && !HAVE.has(refPrev) && refPrev !== 'to';
  const refPast = refSimple && ref.form === 'past' && !SAME_PAST.has(v);
  const refPresent = refSimple && (ref.form === 'base' || ref.form === 's');
  const pastWord = refPast ? tokens(entry.exampleEn)[ref.i] : (PAST_OF(v, forms) || null);

  if (!inverted && THIRD.has(prev.word) && form === 'base' && !SAME_PAST.has(v))
    add('주어-동사 일치', refPast
      ? `원문은 과거예요 → “${prev.word} ${pastWord} ${particle}”`
      : `주어가 ${prev.word}일 땐 -s → “${prev.word} ${sForm(v)} ${particle}”`);
  if (!inverted && NON3.has(prev.word) && form === 's')
    add('주어-동사 일치', `주어가 ${disp(prev.word)}일 땐 -s 없이 → “${disp(prev.word)} ${base}”`);

  if (!out.some((o) => o.label === '주어-동사 일치')) {
    if (refPast && (form === 'base' || form === 's')) add('시제', `원문은 과거예요 → “${pastWord} ${particle}”`);
    if (refPresent && form === 'past') {
      const refTok = tokens(entry.exampleEn)[ref.i];
      // 명령·부탁(Please drop me off)처럼 주어 없이 동사원형이면 ‘동사원형’으로 안내
      if (ref.form === 'base' && !THIRD.has(refPrev) && !NON3.has(refPrev)) add('동사원형', `원문처럼 동사원형으로 → “${refTok} ${particle}”`);
      else add('시제', `원문은 현재예요 → “${refTok} ${particle}”`);
    }
  }
  return out;
}

// 인식 후보 중 하나라도 문법이 괜찮으면 통과 (인식 오류로 억울하지 않게)
export function bestGrammar(transcripts, entry) {
  let best = null;
  for (const t of transcripts.filter(Boolean)) {
    const issues = grammarIssues(t, entry);
    if (!best || issues.length < best.length) best = issues;
    if (!issues.length) break;
  }
  return best || [];
}

// ---------- 문장 전체 문법: LanguageTool (무료 공개 문법 검사기) ----------
// 내가 말한 문장(인식된 글자)만 보내요. 응답이 늦거나 실패하면 규칙 검사만 써요.
const LT_URL = 'https://api.languagetool.org/v2/check';
const LT_LABEL = (id) => (/AGR|AGREEMENT|BASE_FORM|_VB|_VBZ|HAVE_PART|DID_BASEFORM|MD_BASEFORM|TO_NON_BASE|NON3PRS|3SG/i.test(id) ? '주어-동사 일치' : '문법');

export async function ltIssues(said, entry, timeoutMs = 2500) {
  const text = said.trim().replace(/^./, (c) => c.toUpperCase()).replace(/[.?!]*$/, '.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(LT_URL, {
      method: 'POST', signal: ctrl.signal,
      body: new URLSearchParams({ text, language: 'en-US', enabledOnly: 'false' }),
    });
    if (!res.ok) return [];
    const { matches = [] } = await res.json();
    const forms = verbForms(entry.verb.toLowerCase());
    return matches
      .filter((m) => m.rule?.category?.id === 'GRAMMAR')
      .map((m) => {
        const word = text.slice(m.offset, m.offset + m.length);
        const fix = m.replacements?.[0]?.value;
        return { label: LT_LABEL(m.rule.id), word: word.toLowerCase(), onVerb: forms.has(word.toLowerCase()),
          text: fix ? `‘${word}’ → ‘${fix}’` : `‘${word}’ — ${m.shortMessage || m.message}` };
      });
  } catch { return []; } finally { clearTimeout(timer); }
}

// 규칙 검사 + LanguageTool을 합쳐요 (구동사 자리의 같은 실수는 규칙 쪽 한국어 설명만)
export async function checkGrammar(transcripts, entry) {
  const rules = bestGrammar(transcripts, entry);
  if (typeof fetch !== 'function' || !transcripts[0]) return rules;
  const lt = await ltIssues(transcripts[0], entry);
  const merged = [...rules];
  for (const x of lt) {
    if (x.onVerb && rules.length) continue;
    if (merged.some((m) => m.text === x.text)) continue;
    merged.push({ label: x.label, text: x.text });
  }
  return merged.slice(0, 3);
}

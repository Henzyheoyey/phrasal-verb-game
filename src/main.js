import { loadEntries } from './data.js';
import * as P from './progress.js';
import { h, shuffle, weightedSample } from './util.js';
import { speak, stopSpeaking, pickVoice } from './speech.js';
import { voiceSelect, bestIsNatural } from './voices.js';
import { person } from './characters.js';
import { entryCard, modal, confirmDialog, toast } from './ui.js';
import { sfx, setStreak } from './sfx.js';
import * as F from './fun.js';
import * as stage1 from './stage1.js';
import * as stage2 from './stage2.js';
import * as stage3 from './stage3.js';

const app = document.getElementById('app');
const ROUND_SIZE = 10;
let ALL = [];
const BY_KEY = new Map();
let loadInfo = null;

const STAGES = [
  { n: 1, icon: '💑', title: '짝 맞추기', desc: '한글 뜻을 보고 동사 피켓 남자와 짝꿍 피켓 여자를 이어 주세요',
    why: '동사와 짝꿍이 만나 왜 이 뜻이 되는지, 어근과 뉘앙스로 감 잡기', mod: stage1 },
  { n: 2, icon: '🎤', title: '2초 말하기', desc: '한글 뜻(또는 문장)이 뜨면 2초 안에 영어로 소리 내어 말해요',
    why: '입에 붙어야 실전에서 바로 튀어나와요', mod: stage2 },
  { n: 3, icon: '📝', title: '빈칸 채우기', desc: '영어 예문을 읽고 빈칸에 들어갈 구동사를 골라요',
    why: '원어민 문장 속 쓰임을 익혀 완전히 내 것으로', mod: stage3 },
];

boot();

async function boot(force = false) {
  app.replaceChildren(h('div', { class: 'loading' },
    h('div', { class: 'spinner' }),
    h('p', {}, '구글 시트에서 구동사를 불러오는 중…'),
  ));
  try {
    const r = await loadEntries({ force });
    ALL = r.entries;
    BY_KEY.clear();
    for (const e of ALL) BY_KEY.set(stage1.keyOf(e.verb, e.particle), e);
    loadInfo = r;
    renderHome();
  } catch (err) {
    app.replaceChildren(h('div', { class: 'loading' },
      h('p', { class: 'big-emoji' }, '😢'),
      h('p', {}, '구동사 시트를 불러오지 못했어요'),
      h('p', { class: 'fine' }, String(err?.message || err)),
      h('button', { class: 'btn primary', type: 'button', onclick: () => boot(true) }, '다시 시도'),
    ));
  }
}

function currentPool() {
  const s = P.settings();
  let pool = ALL;
  if (s.letters.length) pool = pool.filter((e) => s.letters.includes(e.letter));
  if (s.wrongOnly) pool = pool.filter((e) => P.isWrong(e.id));
  return pool;
}

// 2·3단계는 1단계에서 익힌 구동사로만 (설정에서 끌 수 있음)
function stagePool(n) {
  let pool = currentPool();
  if (n >= 2 && P.settings().learnedOnly) pool = pool.filter((e) => P.learned(e.id));
  if (n === 3) pool = pool.filter((e) => e.blank);
  return pool;
}

function rangeLabel() {
  const s = P.settings();
  let what = '전체';
  if (s.letters.length) what = s.letters.length <= 5 ? s.letters.join(' · ') : `알파벳 ${s.letters.length}개`;
  if (s.wrongOnly) what += ' · 틀린 것만';
  return `${what} (${currentPool().length}개)`;
}

// ---------- 홈 ----------
function renderHome() {
  stopSpeaking();
  const total = ALL.length;
  const hero = h('div', { class: 'hero-couple', 'aria-hidden': 'true' },
    person('man', 'Give', 0, { interactive: false }),
    h('span', { class: 'hero-heart' }, '💕'),
    person('woman', 'up', 1, { interactive: false }),
  );
  const learnedN = ALL.filter((e) => P.learned(e.id)).length;
  const gate = P.settings().learnedOnly;
  const cards = STAGES.map((st) => {
    const sum = P.stageSummary(ALL, st.n);
    const pct = total ? Math.round((sum.ok / total) * 100) : 0;
    const meta = st.n >= 2 && gate
      ? (learnedN ? `1단계에서 익힌 ${learnedN}개로 연습 · 맞힘 ${sum.ok}` : '🔒 1단계에서 익힌 구동사가 여기 나와요')
      : sum.tried ? `맞힌 구동사 ${sum.ok} / ${total}` : '아직 시작 전';
    return h('button', { class: `stage-card s${st.n}`, type: 'button', onclick: () => startStage(st) },
      h('div', { class: 'sc-icon' }, st.icon),
      h('div', { class: 'sc-main' },
        h('div', { class: 'sc-step' }, `${st.n}단계`),
        h('div', { class: 'sc-title' }, st.title),
        h('div', { class: 'sc-why' }, st.why),
        h('div', { class: 'sc-bar' }, h('div', { class: 'sc-fill', style: `width:${pct}%` })),
        h('div', { class: 'sc-meta' }, meta),
      ),
      h('div', { class: 'sc-go' }, '›'),
    );
  });
  const wrongCount = ALL.filter((e) => P.isWrong(e.id)).length;

  app.replaceChildren(h('div', { class: 'screen home' },
    h('header', { class: 'home-head' },
      h('div', { class: 'badge' }, `🌿 구동사 ${total}개`),
      h('h1', {}, '구동사 짝꿍'),
      h('p', { class: 'tagline' }, '동사와 짝꿍 단어가 만나면 새로운 뜻이 돼요'),
      hero,
    ),
    h('button', { class: 'range-bar', type: 'button', onclick: openRange },
      h('span', { class: 'rb-label' }, '📚 범위'),
      h('b', {}, rangeLabel()),
      h('span', { class: 'rb-change' }, '바꾸기'),
    ),
    h('div', { class: 'flow' },
      h('span', {}, '감 잡기'), h('i', {}, '→'), h('span', {}, '입에 붙이기'), h('i', {}, '→'), h('span', {}, '내 것 만들기'),
    ),
    h('div', { class: 'stage-list' }, cards),
    h('div', { class: 'home-tools' },
      h('button', { class: 'tool-btn', type: 'button', onclick: renderWordList }, '📖 단어장'),
      h('button', {
        class: `tool-btn${P.settings().wrongOnly ? ' on' : ''}`, type: 'button', onclick: openRange,
      }, `📝 오답 ${wrongCount}`),
      h('button', { class: 'tool-btn', type: 'button', onclick: openSettings }, '⚙️ 설정'),
    ),
    h('footer', { class: 'home-foot' },
      h('p', {}, '자료: 🌿 유기농영어 「구동사 333」 구글 시트에서 실행할 때마다 불러와요.'),
      loadInfo?.from === 'cache' && h('p', {}, '지금은 이 기기에 저장해 둔 사본을 쓰고 있어요.'),
      h('button', { class: 'link-btn', type: 'button', onclick: () => boot(true) }, '시트 다시 불러오기'),
    ),
  ));
  window.scrollTo(0, 0);
}

// ---------- 게임 진행 ----------
function pickRound(pool, stageN) {
  return weightedSample(pool, (e) => {
    const s = P.itemStage(e.id, stageN);
    if (!s) return 3;           // 처음 보는 것
    if (s.last === false) return 5; // 최근에 틀린 것
    return 1 / (1 + s.c);       // 맞힌 것은 가끔
  }, Math.min(ROUND_SIZE, pool.length));
}

async function startStage(st, roundOverride) {
  const pool = stagePool(st.n);
  if (!roundOverride && !pool.length) {
    if (st.n >= 2 && P.settings().learnedOnly && currentPool().length) {
      if (await confirmDialog('아직 1단계에서 익힌 구동사가 없어요. 1단계 짝 맞추기부터 해 볼까요?', { yes: '1단계 하기', no: '닫기' })) startStage(STAGES[0]);
    } else toast('이 범위에는 문제가 없어요. 범위를 바꿔 주세요');
    return;
  }
  if (!roundOverride && st.n >= 2 && P.settings().learnedOnly && pool.length < ROUND_SIZE) toast(`1단계에서 익힌 ${pool.length}개로 연습해요`);
  const round = roundOverride || pickRound(pool, st.n);
  stopSpeaking();

  let alive = true;
  const cleanups = [];
  const res = { items: [], total: 0, combo: 0, maxCombo: 0 };

  const fill = h('div', { class: 'prog-fill' });
  const count = h('span', { class: 'prog-count' }, `1 / ${round.length}`);
  const pill = F.scorePill('이번 판 점수');
  setStreak(0);
  const comboEl = h('span', { class: 'combo' });
  const body = h('main', { class: 'stage-body' });

  const quit = () => {
    alive = false;
    cleanups.forEach((f) => { try { f(); } catch { /* 무시 */ } });
    document.querySelectorAll('.sheet-wrap').forEach((n) => n.remove());
    stopSpeaking();
    renderHome();
  };
  const quitBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': '그만하기' }, '✕');
  quitBtn.addEventListener('click', async () => {
    if (!res.items.length || await confirmDialog('이번 판을 그만할까요?', { yes: '그만하기', no: '계속하기' })) quit();
  });

  app.replaceChildren(h('div', { class: `screen game stage-${st.n}` },
    h('header', { class: 'topbar' },
      quitBtn,
      h('div', { class: 'prog' },
        h('div', { class: 'prog-meta' }, h('span', {}, `${st.icon} ${st.n}단계 · ${st.title}`), count),
        h('div', { class: 'prog-track' }, fill),
      ),
      h('div', { class: 'scorebox' }, comboEl, pill.el),
    ),
    body,
  ));
  window.scrollTo(0, 0);

  const ctx = {
    why: st.why,
    all: ALL,
    byKey: BY_KEY,
    round,
    body,
    alive: () => alive,
    onCleanup: (f) => cleanups.push(f),
    setProgress(i) {
      fill.style.width = `${(i / round.length) * 100}%`;
      count.textContent = `${i + 1} / ${round.length}`;
    },
    answer(entry, ok, extra = {}) {
      P.record(entry.id, st.n, ok);
      const score = extra.score || F.make([F.part('정답', ok ? 100 : 0, 100)]);
      res.items.push({ entry, ok, ...extra, score });
      res.total += score.pts;
      pill.set(Math.round(res.total / res.items.length));
      F.floatPoints(extra.anchor, pill.el, score.pts);
      if (score.pts >= 80) { res.combo++; res.maxCombo = Math.max(res.maxCombo, res.combo); } else res.combo = 0;
      setStreak(res.combo);
      comboEl.textContent = res.combo >= 2 ? `🔥${res.combo}` : '';
      comboEl.classList.remove('pop');
      void comboEl.offsetWidth;
      if (res.combo >= 2) comboEl.classList.add('pop');
      if ([3, 5, 10, 15, 20].includes(res.combo)) setTimeout(() => { F.streakBanner(`${res.combo}연속! 🔥`); sfx.streak(); }, 350);
      fill.style.width = `${(res.items.length / round.length) * 100}%`;
    },
  };

  st.mod.play(ctx).then(() => {
    if (alive) { alive = false; cleanups.forEach((f) => { try { f(); } catch { /* */ } }); renderResult(st, res, round); }
  }).catch((err) => {
    console.error(err);
    if (alive) { toast('문제가 생겨서 홈으로 돌아갈게요'); quit(); }
  });
}

// ---------- 결과 ----------
function renderResult(st, res, round) {
  const n = res.items.length || 1;
  const pct = Math.round(res.total / n);
  const stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
  const msg = ['완벽해요!', '거의 완벽해요!', '잘했어요!', '조금씩 늘고 있어요', '괜찮아요, 한 번 더 해 봐요'][pct >= 98 ? 0 : pct >= 85 ? 1 : pct >= 70 ? 2 : pct >= 40 ? 3 : 4];
  const best = P.settings().best || {};
  const prevBest = best[st.n];
  const newBest = prevBest != null && pct > prevBest;
  if (prevBest == null || pct > prevBest) P.setSetting('best', { ...best, [st.n]: pct });
  const perfectN = res.items.filter((x) => x.score.pts >= 100).length;
  const detailed = res.items.some((x) => x.score.parts.length > 1);
  const missed = res.items.filter((x) => !x.ok).map((x) => x.entry);
  const fixes = res.items.filter((x) => x.heard && x.grammar?.length);
  const times = res.items.filter((x) => x.ok && x.time != null).map((x) => x.time);
  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
  if (stars >= 2) setTimeout(() => sfx.fanfare(), 500);
  if (pct >= 80) setTimeout(() => F.confetti(pct >= 95 ? 110 : 70), 700);

  const next = STAGES[st.n];
  // 방금 이 판에서 만난 구동사 그대로 다음 단계로 (3단계는 예문 빈칸이 있는 것만)
  const nextRound = next && shuffle(next.n === 3 ? round.filter((e) => e.blank) : round);
  app.replaceChildren(h('div', { class: 'screen result' },
    h('section', { class: `result-card s${st.n}` },
      h('div', { class: 'result-stage' }, `${st.icon} ${st.n}단계 · ${st.title}`),
      F.resultDial(pct),
      h('div', { class: 'stars' }, [0, 1, 2].map((i) => h('span', { class: i < stars ? 'on' : '', style: `animation-delay:${900 + i * 180}ms` }, '★'))),
      h('p', { class: 'result-msg' }, msg),
      newBest && h('div', { class: 'best-badge' }, '🏆 ', `최고 기록 갱신! (전 ${prevBest}%)`),
      h('div', { class: 'result-meta' },
        perfectN > 0 && h('span', {}, `100점 ${perfectN}개`),
        res.maxCombo >= 2 && h('span', {}, `최고 콤보 🔥${res.maxCombo}`),
        avg != null && h('span', {}, `평균 반응 ${avg.toFixed(1)}초`),
        !newBest && prevBest != null && h('span', {}, `내 최고 ${prevBest}%`)),
    ),
    h('div', { class: 'result-actions' },
      missed.length > 0 && h('button', { class: 'btn primary big', type: 'button', onclick: () => startStage(st, shuffle(missed)) }, `틀린 ${missed.length}개만 다시 풀기`),
      h('button', { class: `btn ${missed.length ? 'ghost' : 'primary'} big`, type: 'button', onclick: () => startStage(st) }, '한 판 더'),
      next && nextRound.length > 0 && h('button', { class: 'btn next big', type: 'button', onclick: () => startStage(next, nextRound) }, `${next.icon} 방금 ${nextRound.length}개로 ${next.n}단계 ${next.title} →`),
      h('button', { class: 'btn ghost big', type: 'button', onclick: renderHome }, '홈으로'),
    ),
    detailed && h('section', { class: 'qscores' }, h('h3', {}, '문제별 점수'),
      res.items.map((x) => h('div', { class: `qs-row ${F.ringClass(x.score.pts)}` },
        h('span', { class: 'qs-label' }, x.entry.phrase),
        h('span', { class: 'qs-bar' }, h('i', { style: `width:${x.score.pts}%` })),
        h('b', { class: 'qs-num' }, x.score.pts)))),
    fixes.length > 0 && h('section', { class: 'missed' }, h('h3', {}, `✏️ 문법 다시 보기 ${fixes.length}개`),
      fixes.map((x) => h('div', { class: 'fix-card' },
        h('div', { class: 'fix-said' }, '🗣️ “', x.heard, '”'),
        stage2.grammarBox(x.grammar),
        h('div', { class: 'fix-model' }, '원문: ', x.entry.exampleEn)))),
    missed.length
      ? h('section', { class: 'missed' }, h('h3', {}, `다시 볼 구동사 ${missed.length}개`), missed.map((e) => entryCard(e)))
      : !fixes.length && h('p', { class: 'all-clear' }, '틀린 문제가 하나도 없어요! 👏'),
  ));
  window.scrollTo(0, 0);
}

// ---------- 오답 목록 ----------
function mistakesSection(onPractice, wrongBtn) {
  const groups = STAGES.map((st) => {
    const items = ALL.filter((e) => P.isWrong(e.id, st.n));
    items.sort((a, b) => (P.itemStage(b.id, st.n).at || 0) - (P.itemStage(a.id, st.n).at || 0));
    return { st, items };
  }).filter((g) => g.items.length);
  const total = new Set(groups.flatMap((g) => g.items.map((e) => e.id))).size;
  return h('section', { class: 'mistakes' },
    h('div', { class: 'mk-head' }, h('h3', {}, `📝 내 오답 (${total}개)`), total > 0 && wrongBtn),
    total
      ? groups.map(({ st, items }) => h('div', { class: 'mk-group' },
        h('div', { class: 'mk-title' }, `${st.icon} ${st.n}단계 · ${st.title}`,
          h('button', { class: 'mk-go', type: 'button', onclick: () => onPractice(st, items) }, `${Math.min(items.length, ROUND_SIZE)}개 다시 풀기 →`)),
        h('div', { class: 'mk-chips' }, items.map((e) => h('button', {
          class: 'mk-chip', type: 'button', title: e.meaning, onclick: () => speak(e.phrase, { force: true }),
        }, h('b', {}, e.phrase), h('small', {}, e.meaning.split(/[,;/]/)[0].trim())))),
      ))
      : h('p', { class: 'fine' }, '아직 틀린 구동사가 없어요. 틀리면 여기에 모여요.'),
  );
}

// ---------- 범위 ----------
function openRange() {
  const s = P.settings();
  const letters = new Set(s.letters);
  let wrongOnly = s.wrongOnly;
  let learnedOnly = s.learnedOnly;
  const counts = {};
  for (const e of ALL) counts[e.letter] = (counts[e.letter] || 0) + 1;
  const keys = Object.keys(counts).sort();
  const wrongN = ALL.filter((e) => P.isWrong(e.id)).length;

  const allChip = h('button', { class: 'chip all', type: 'button' }, `전체 ${ALL.length}개`);
  const chips = keys.map((L) => h('button', { class: 'chip letter', type: 'button' }, h('b', {}, L), h('small', {}, String(counts[L]))));
  const wrongBtn = h('button', { class: 'chip wrong', type: 'button', disabled: !wrongN && !wrongOnly }, `🔁 틀린 것만 출제`);
  const learnedN = ALL.filter((e) => P.learned(e.id)).length;
  const gateBtns = [true, false].map((v) => h('button', { class: 'opt-card', type: 'button', onclick: () => { learnedOnly = v; sync(); } },
    h('b', {}, v ? '🔒 1단계에서 익힌 것만' : '🌐 범위 전체'),
    h('span', {}, v ? `지금 ${learnedN}개 · 추천` : '안 배운 구동사도 나와요')));
  const info = h('p', { class: 'range-info' });

  const sync = () => {
    allChip.classList.toggle('on', letters.size === 0);
    chips.forEach((c, i) => c.classList.toggle('on', letters.has(keys[i])));
    wrongBtn.classList.toggle('on', wrongOnly);
    gateBtns.forEach((b, i) => b.classList.toggle('on', [true, false][i] === learnedOnly));
    let pool = ALL;
    if (letters.size) pool = pool.filter((e) => letters.has(e.letter));
    if (wrongOnly) pool = pool.filter((e) => P.isWrong(e.id));
    info.textContent = `고른 범위: ${pool.length}개`;
  };
  allChip.addEventListener('click', () => { letters.clear(); sync(); });
  chips.forEach((c, i) => c.addEventListener('click', () => {
    if (letters.has(keys[i])) letters.delete(keys[i]); else letters.add(keys[i]);
    sync();
  }));
  wrongBtn.addEventListener('click', () => { wrongOnly = !wrongOnly; sync(); });
  sync();

  const practice = (st, items) => {
    close();
    startStage(st, shuffle(items).slice(0, ROUND_SIZE));
  };
  const close = modal(h('div', { class: 'range-modal' },
    h('h2', {}, '어디까지 공부할까요?'),
    mistakesSection(practice, wrongBtn),
    h('div', { class: 'opt-label' }, '알파벳 (여러 개 고를 수 있어요)'),
    h('div', { class: 'chip-row' }, allChip),
    h('div', { class: 'letter-grid' }, chips),
    info,
    h('div', { class: 'opt-label' }, '2·3단계에 나올 구동사'),
    h('div', { class: 'opt-cards' }, gateBtns),
    h('button', {
      class: 'btn primary big', type: 'button', onclick: () => {
        P.setSetting('letters', [...letters].sort());
        P.setSetting('wrongOnly', wrongOnly);
        P.setSetting('learnedOnly', learnedOnly);
        close();
        renderHome();
      },
    }, '완료'),
  ));
}

// ---------- 설정 ----------
function openSettings() {
  const s = P.settings();
  const row = (key, label, sub) => {
    const sw = h('button', { class: `switch${s[key] ? ' on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(!!s[key]), 'aria-label': label });
    sw.addEventListener('click', () => {
      const v = !P.settings()[key];
      P.setSetting(key, v);
      sw.classList.toggle('on', v);
      sw.setAttribute('aria-checked', String(v));
    });
    return h('div', { class: 'set-row' }, h('div', {}, h('b', {}, label), h('small', {}, sub)), sw);
  };
  const close = modal(h('div', { class: 'settings' },
    h('h2', {}, '설정'),
    row('tts', '영어 발음 자동 재생', '정답이 나오면 원어민 발음으로 읽어 줘요'),
    h('div', { class: 'voice-row' },
      h('b', {}, '🗣️ 영어 목소리'),
      voiceSelect({
        lang: 'en-US', value: s.voiceName, autoLabel: '자동 (가장 자연스러운 것)',
        onChange: (name) => { P.setSetting('voiceName', name); pickVoice(); speak('Never give up. You can pull it off!', { force: true }); },
      }),
      h('small', {}, bestIsNatural('en-US')
        ? '★ = 자연스러운 목소리'
        : '이 기기에는 기본 목소리만 있어요. 크롬·엣지로 열거나, 고품질(Premium) 영어 음성을 내려받으면 훨씬 자연스러워요 (맥: 시스템 설정 → 손쉬운 사용 → 읽기 및 말하기 → 시스템 음성 → 음성 관리 · 아이폰: 설정 → 손쉬운 사용 → 읽기 및 말하기 → 음성 → 영어).'),
    ),
    row('sfx', '효과음', '정답·오답 소리'),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => speak('Never give up. You can pull it off!', { force: true }) }, '🔊 발음 테스트'),
    h('button', {
      class: 'btn danger', type: 'button', onclick: async () => {
        close();
        if (await confirmDialog('학습 기록을 모두 지울까요? 되돌릴 수 없어요.', { yes: '지우기', no: '취소' })) {
          P.resetProgress();
          toast('학습 기록을 지웠어요');
          renderHome();
        }
      },
    }, '학습 기록 초기화'),
    h('button', { class: 'btn primary', type: 'button', onclick: () => close() }, '닫기'),
  ));
}

// ---------- 단어장 ----------
function renderWordList() {
  stopSpeaking();
  const search = h('input', { class: 'search', type: 'search', placeholder: '영어나 한글 뜻으로 찾기', autocomplete: 'off' });
  const list = h('div', { class: 'word-list' });
  const countEl = h('span', { class: 'fine' });
  const dots = (e) => h('span', { class: 'dots', title: '1·2·3단계 최근 결과' }, [1, 2, 3].map((n) => {
    const r = P.itemStage(e.id, n);
    return h('i', { class: r ? (r.last ? 'ok' : 'bad') : '' }, String(n));
  }));
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const items = q ? ALL.filter((e) => e.phrase.toLowerCase().includes(q) || e.meaning.includes(q)) : ALL;
    countEl.textContent = `${items.length}개`;
    list.replaceChildren(...items.map((e) => entryCard(e, { extra: dots(e) })));
  };
  search.addEventListener('input', draw);
  app.replaceChildren(h('div', { class: 'screen words' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': '홈으로', onclick: renderHome }, '←'),
      h('h2', { class: 'words-title' }, '📖 단어장'),
      countEl,
    ),
    search,
    h('p', { class: 'fine legend' }, '오른쪽 동그라미 1·2·3 = 단계별 최근 결과 (초록 맞힘 · 빨강 틀림)'),
    list,
  ));
  draw();
  window.scrollTo(0, 0);
}

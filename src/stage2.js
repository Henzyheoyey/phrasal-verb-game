// 2단계: 한글 뜻(또는 한글 문장)이 뜨면 바로 영어로 소리 내어 말하기
//  - 구동사만: ‘포기하다’ → “give up”
//  - 문장으로: ‘그 사람이 나한테 데이트 신청했어!’ → “He asked me out!” (구동사를 넣어 말하면 통과)
import { h, sleep } from './util.js';
import { speak, stopSpeaking, canRecognize, createRecognizer, voiceMatch } from './speech.js';
import { checkGrammar } from './grammar.js';
import { sfx } from './sfx.js';
import * as F from './fun.js';
import { burst, toast, exampleEl } from './ui.js';
import * as P from './progress.js';

const GRACE_MS = 1800;       // 말을 시작한 뒤 인식 결과가 늦게 오는 것을 기다려 주는 시간
const START_SLACK_MS = 300;  // 말 시작 감지가 살짝 늦는 것 보정
const SENTENCE_SILENCE_MS = 2200; // 문장 모드: 말이 끝난 뒤 이만큼 조용하면 채점
const SENTENCE_MAX_MS = 9000;     // 문장 모드: 말하기 시작 후 최대 듣는 시간

const KINDS = {
  phrase: { limits: [2, 3, 5], setting: 'voiceLimit' },
  sentence: { limits: [3, 5, 8], setting: 'sentenceLimit' },
};

export async function play(ctx) {
  const opts = await intro(ctx);
  if (!opts || !ctx.alive()) return;
  let auto = true;

  for (let i = 0; i < ctx.round.length; i++) {
    if (!ctx.alive()) return;
    ctx.setProgress(i);
    const entry = ctx.round[i];
    // 한글 해석이 없는 예문은 구동사만 말하기로
    const q = { ...opts, kind: opts.kind === 'sentence' && entry.exampleKo && entry.exampleEn ? 'sentence' : 'phrase' };
    if (q.kind !== opts.kind) q.limit = P.settings().voiceLimit;
    const ui = questionUI(ctx, entry, q, () => { auto = !auto; return auto; }, () => auto);

    await sleep(500);
    if (!ctx.alive()) return;

    let r = q.mode === 'mic' ? await askMic(ctx, entry, q, ui) : await askSelf(ctx, entry, q, ui);
    if (!ctx.alive()) return;
    if (r.error) {
      toast(errorText(r.error), 5500);
      opts.mode = q.mode = 'self';
      // 이번 판만 ‘속으로’로 — 저장하지 않아서 다음 판은 다시 🎤로 시작해요
      ui.reset();
      r = await askSelf(ctx, entry, q, ui);
      if (!ctx.alive()) return;
    }

    // 구동사를 놓쳤어도 제대로 된 문장이면 문법도 봐 줘요
    if (q.mode === 'mic' && q.kind === 'sentence' && r.heard && !r.grammar && overlapPct(r.heard, entry.exampleEn) >= 40) {
      ui.setStatus('✏️ 문법 확인 중…');
      r.grammar = await checkGrammar([r.heard], entry);
      if (!ctx.alive()) return;
    }
    const score = scoreOf(entry, q, r);
    ctx.answer(entry, r.ok, { time: r.time, score, grammar: r.grammar, heard: r.heard, anchor: q.mode === 'mic' ? ui.ring : null });
    if (q.mode === 'mic') {
      ui.showResult(r, score);
      const t = F.tierOf(score.pts);
      if (t === 'perfect') { sfx.perfect(); burst(ui.ring, ['⚡', '✨', '💥'], 10); }
      else if (t === 'great') { sfx.ok(); burst(ui.ring, ['✨', '⚡'], 6); }
      else if (t === 'good') sfx.ok();
      else if (t === 'almost') sfx.soft();
      else sfx.bad();
      await sleep(250);
      const say = q.kind === 'sentence' ? entry.exampleEn : entry.phrase;
      await ui.waitNext(auto ? (q.kind === 'sentence' ? 1800 : 1300) : null, speak(say));
    }
  }
}

function errorText(err) {
  const tail = ' — 이번 판은 ‘속으로’로 해요. 문장·문법 채점은 크롬/사파리에서 🎤 마이크로!';
  if (err === 'not-allowed' || err === 'service-not-allowed') return '마이크를 쓸 수 없어요 (권한 차단)' + tail;
  if (err === 'audio-capture') return '마이크를 찾지 못했어요' + tail;
  if (err === 'network') return '음성 인식 서버에 연결하지 못했어요' + tail;
  return '음성 인식을 시작하지 못했어요' + tail;
}

// ---------- 시작 전 안내 ----------
function intro(ctx) {
  const s = P.settings();
  const micOk = canRecognize();
  let mode = micOk ? s.voiceMode : 'self';
  let kind = s.voiceKind;
  const limits = { phrase: s.voiceLimit, sentence: s.sentenceLimit };

  return new Promise((resolve) => {
    const kindBtns = [
      ['phrase', '⚡ 구동사만', '‘포기하다’ → “give up!”'],
      ['sentence', '💬 문장으로', '한글 문장을 보고 구동사를 넣어 영어 문장으로'],
    ].map(([key, title, sub]) => h('button', {
      class: 'opt-card', type: 'button', onclick: () => { kind = key; sync(); },
    }, h('b', {}, title), h('span', {}, sub)));

    const modeBtns = [
      ['mic', '🎤 소리 내어', micOk ? '마이크로 듣고 자동 채점' : '이 브라우저는 음성 인식을 지원하지 않아요 (크롬·사파리 추천)'],
      ['self', '🧠 속으로', '정답을 보고 스스로 채점'],
    ].map(([key, title, sub]) => h('button', {
      class: 'opt-card', type: 'button', disabled: key === 'mic' && !micOk,
      onclick: () => { mode = key; sync(); },
    }, h('b', {}, title), h('span', {}, sub)));

    const limitRow = h('div', { class: 'limit-row' });
    const howto = h('div', { class: 'howto' });

    const sync = () => {
      kindBtns.forEach((b, i) => b.classList.toggle('on', ['phrase', 'sentence'][i] === kind));
      modeBtns.forEach((b, i) => b.classList.toggle('on', ['mic', 'self'][i] === mode));
      const opts = KINDS[kind].limits;
      limitRow.replaceChildren(h('span', {}, '말하기 시작까지'), ...opts.map((n, i) => h('button', {
        class: `chip${limits[kind] === n ? ' on' : ''}`, type: 'button',
        onclick: () => { limits[kind] = n; sync(); },
      }, `${n}초${i === (kind === 'phrase' ? 0 : 1) ? ' (기본)' : ''}`)));
      howto.replaceChildren(...(kind === 'phrase'
        ? ['한글 뜻이 뜨면 ', h('b', {}, `${limits.phrase}초 안에`), ' 영어 구동사를 말하기 시작하세요.',
          h('div', { class: 'score-rule' }, '100점 = 구동사 70 · 속도 30 (절반 시간 안에 시작하면 속도 만점)')]
        : ['한글 문장이 뜨면 ', h('b', {}, `${limits.sentence}초 안에`), ' 영어로 말하기 시작하세요.', h('br'),
          '구동사를 넣어서 말하면 통과! 원문과 얼마나 비슷한지도 알려 줘요.',
          h('div', { class: 'grammar-box rules' },
            h('div', { class: 'gb-title' }, `100점 = 구동사 40 · 원문과 비슷함 25 · 문법 25 · 속도 10${mode === 'mic' ? '' : ' (🎤 마이크 채점일 때)'}`),
            [['시제', '원문이 과거면 과거로 → came up with'],
              ['주어-동사 일치', 'he gives up · they give up · it doesn’t'],
              ['동사원형', 'didn’t / can / to 뒤엔 원형 → didn’t give up'],
              ['동사 형태', 'be·have 뒤 → is giving up · has given up'],
            ].map(([k, v]) => h('div', { class: 'gb-row' }, h('b', {}, k), ' ', v))),
        ]));
    };
    sync();

    ctx.body.replaceChildren(h('section', { class: 'intro-card' },
      h('div', { class: 'intro-emoji' }, '⚡🎤'),
      h('h2', {}, '스피드 말하기'),
      h('p', { class: 'intro-why' }, '🎯 ', ctx.why),
      h('div', { class: 'opt-label' }, '무엇을 말할까요?'),
      h('div', { class: 'opt-cards' }, kindBtns),
      howto,
      h('div', { class: 'opt-label' }, '어떻게 채점할까요?'),
      h('div', { class: 'opt-cards' }, modeBtns),
      limitRow,
      h('p', { class: 'fine' }, '처음 시작하면 브라우저가 마이크 사용을 물어봐요. ‘허용’을 눌러 주세요.'),
      h('button', {
        class: 'btn primary big', type: 'button', onclick: () => {
          P.setSetting('voiceMode', mode);
          P.setSetting('voiceKind', kind);
          P.setSetting('voiceLimit', limits.phrase);
          P.setSetting('sentenceLimit', limits.sentence);
          sfx.go();
          resolve({ mode, kind, limit: limits[kind] });
        },
      }, '시작하기'),
    ));
  });
}

// ---------- 점수 (문제마다 100점) ----------
//  구동사만: 구동사 70 + 속도 30
//  문장으로: 구동사 40 + 원문과 비슷함 25 + 문법 25 + 속도 10
//  늦게 시작하면 구동사 점수는 절반, 속도는 0
function scoreOf(entry, q, r) {
  if (q.mode !== 'mic') return F.make([F.part('스스로 채점', r.ok ? 100 : 0, 100)]);
  const hit = r.ok || r.late;
  const t = r.time ?? r.started;
  const timeNote = t != null && hit ? `${t.toFixed(1)}초` : '';
  const verb = (max) => F.part('구동사', r.ok ? max : r.late ? max / 2 : 0, max, r.ok ? entry.phrase : r.late ? '늦게 시작' : '안 들렸어요');
  if (q.kind === 'phrase') return F.make([verb(70), F.part('속도', r.ok ? F.speedPts(t, q.limit, 30) : 0, 30, timeNote)]);
  const ov = r.heard ? overlapPct(r.heard, entry.exampleEn) : 0;
  const said = hit || ov >= 40;
  const n = r.grammar?.length || 0;
  return F.make([
    verb(40),
    F.part('원문과 비슷함', 25 * Math.min(1, ov / 80), 25, r.heard ? `단어 ${ov}%` : ''),
    F.part('문법', said ? 25 * F.grammarFactor(r.grammar || []) : 0, 25, said ? (n ? `실수 ${n}개` : '깔끔') : ''),
    F.part('속도', r.ok ? F.speedPts(t, q.limit, 10) : 0, 10, timeNote),
  ]);
}

// 원문 단어를 얼마나 썼는지 (0~100)
function overlapPct(said, model) {
  const words = (s) => s.toLowerCase().replace(/[’']/g, '').match(/[a-z]+/g) || [];
  const m = [...new Set(words(model))];
  const sset = new Set(words(said));
  if (!m.length) return 0;
  return Math.round((m.filter((w) => sset.has(w)).length / m.length) * 100);
}

// 문법에서 짚을 부분
export function grammarBox(issues) {
  return h('div', { class: 'grammar-box' },
    h('div', { class: 'gb-title' }, '✏️ 문법 체크'),
    issues.map((x) => h('div', { class: 'gb-row' }, h('b', {}, x.label), ' ', x.text)));
}

// ---------- 문제 화면 ----------
function questionUI(ctx, entry, q, togglePause, isAuto) {
  const sentence = q.kind === 'sentence';
  const R = 52, C = 2 * Math.PI * R;
  const ringFg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  const ringSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ringSvg.setAttribute('viewBox', '0 0 120 120');
  ringSvg.innerHTML = `<circle cx="60" cy="60" r="${R}" class="ring-bg"/>`;
  ringFg.setAttribute('cx', '60'); ringFg.setAttribute('cy', '60'); ringFg.setAttribute('r', String(R));
  ringFg.setAttribute('class', 'ring-fg');
  ringFg.style.strokeDasharray = String(C);
  ringFg.style.strokeDashoffset = '0';
  ringSvg.append(ringFg);
  const num = h('div', { class: 'ring-num' }, '');
  const ring = h('div', { class: `ring${sentence ? ' small' : ''}` }, ringSvg, num);

  const card = sentence
    ? h('section', { class: 'meaning-card voice sentence hidden' },
      h('div', { class: 'mc-label' }, '이 문장을 영어로 말해 보세요!'),
      h('div', { class: 'mc-text' }, entry.exampleKo),
      h('div', { class: 'mc-hint' }, '💡 넣을 구동사: ', h('b', {}, entry.meaning)))
    : h('section', { class: 'meaning-card voice hidden' },
      h('div', { class: 'mc-label' }, '영어로 말해 보세요!'),
      h('div', { class: 'mc-text' }, entry.meaning));
  const status = h('div', { class: 'voice-status' }, '준비…');
  const heard = h('div', { class: 'heard' });
  const result = h('div', { class: 'voice-result' });
  const controls = h('div', { class: 'voice-controls' });

  ctx.body.replaceChildren(card, ring, status, heard, result, controls);

  let raf = 0;
  ctx.onCleanup(() => cancelAnimationFrame(raf));

  const answerBlock = (cls) => sentence
    ? [
      h('div', { class: 'answer-sentence' }, exampleEl(entry)),
      h('div', { class: `answer small ${cls}` }, entry.phrase, h('span', {}, ` = ${entry.meaning}`)),
    ]
    : [
      h('div', { class: `answer ${cls}` }, entry.phrase),
      entry.tip && h('div', { class: 'answer-tip' }, '💡 ', entry.tip),
    ];

  return {
    ring,
    reveal() { card.classList.remove('hidden'); },
    startRing(limitSec) {
      const start = performance.now();
      const total = limitSec * 1000;
      ring.classList.add('running');
      const tick = () => {
        const left = Math.max(0, total - (performance.now() - start));
        ringFg.style.strokeDashoffset = String(C * (1 - left / total));
        num.textContent = (left / 1000).toFixed(1);
        ring.classList.toggle('hurry', left < total * 0.35);
        if (left > 0) raf = requestAnimationFrame(tick);
      };
      tick();
    },
    stopRing() { cancelAnimationFrame(raf); ring.classList.remove('running'); },
    talking() {
      cancelAnimationFrame(raf);
      ring.classList.remove('running', 'hurry');
      ring.classList.add('talking');
      num.textContent = '🗣️';
      status.textContent = '좋아요! 끝까지 말해 보세요…';
    },
    timeUp() { ring.classList.add('over'); num.textContent = '0.0'; },
    setStatus(t) { status.textContent = t; },
    setHeard(t) { heard.textContent = t ? `“${t}”` : ''; },
    reset() {
      cancelAnimationFrame(raf);
      ring.className = `ring${sentence ? ' small' : ''}`;
      ringFg.style.strokeDashoffset = '0';
      num.textContent = '';
      status.textContent = '';
      heard.textContent = '';
      result.replaceChildren();
      controls.replaceChildren();
    },
    showResult(r, score) {
      cancelAnimationFrame(raf);
      ring.classList.remove('running', 'hurry', 'talking');
      ring.classList.add(F.ringClass(score.pts));
      F.countUp(num, 0, score.pts, 550);
      const t = F.tierOf(score.pts);
      const sec = r.time != null ? ` · ${r.time.toFixed(1)}초` : '';
      status.textContent = r.ok
        ? { perfect: `완벽해요!${sec}`, great: `아주 좋아요!${sec}`, good: `통과! 조금만 더 다듬어요${sec}`, almost: `통과! 다듬을 게 있어요${sec}`, miss: '통과' }[t]
        : r.late ? '맞았지만 시작이 늦었어요'
          : r.timeout ? '시간 초과! 다음엔 더 빨리'
            : sentence ? `구동사가 안 들렸어요 → ${entry.phrase}` : '아쉬워요, 정답은…';
      result.replaceChildren(
        ...(score.pts > 0 ? [F.partsBox(score)] : []),
        ...(r.grammar?.length ? [grammarBox(r.grammar)] : []),
        ...answerBlock(r.ok ? 'ok' : 'bad'),
      );
    },
    // 자동으로 넘어가거나, ‘다음’ 버튼을 기다립니다
    waitNext(autoMs, spoken = Promise.resolve()) {
      return new Promise((resolve) => {
        let timer = null, finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          document.removeEventListener('keydown', onKey);
          stopSpeaking();
          resolve();
        };
        // 발음을 다 들려준 뒤에 자동으로 넘어가요
        const arm = (ms) => spoken.then(() => { if (!finished && isAuto()) { clearTimeout(timer); timer = setTimeout(done, ms); } });
        const onKey = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); } };
        document.addEventListener('keydown', onKey);
        ctx.onCleanup(() => { clearTimeout(timer); document.removeEventListener('keydown', onKey); });
        const pauseBtn = h('button', { class: 'btn ghost', type: 'button' }, isAuto() ? '⏸ 자동 넘김 끄기' : '▶ 자동 넘김 켜기');
        pauseBtn.addEventListener('click', () => {
          const nowAuto = togglePause();
          pauseBtn.textContent = nowAuto ? '⏸ 자동 넘김 끄기' : '▶ 자동 넘김 켜기';
          clearTimeout(timer);
          if (nowAuto) arm(900);
        });
        controls.replaceChildren(pauseBtn, h('button', { class: 'btn primary', type: 'button', onclick: done }, '다음 →'));
        if (autoMs != null) arm(autoMs);
      });
    },
    setControls(...els) { controls.replaceChildren(...els); },
    showSelfGrade(onGrade) {
      controls.replaceChildren(
        h('button', { class: 'btn bad', type: 'button', onclick: () => onGrade(false) }, '❌ 못 했어요'),
        h('button', { class: 'btn good', type: 'button', onclick: () => onGrade(true) }, sentence ? '⭕ 구동사 넣어 말했어요' : '⭕ 말했어요'),
      );
    },
    showReveal() {
      controls.replaceChildren();
      result.replaceChildren(...answerBlock(''));
    },
  };
}

// ---------- 마이크로 듣고 채점 ----------
function askMic(ctx, entry, q, ui) {
  const sentence = q.kind === 'sentence';
  const limitMs = q.limit * 1000;
  return new Promise((resolve) => {
    let t0 = null, speechAt = null, done = false, heardText = '', pending = false, grading = false;
    let finals = ''; // 문장 모드: 확정된 문장들을 이어 붙임
    let deadlineTimer = 0, graceTimer = 0, readyTimer = 0, quietTimer = 0, silenceTimer = 0, maxTimer = 0;
    let rec;

    const finish = (r) => {
      if (done) return;
      done = true;
      [deadlineTimer, graceTimer, readyTimer, quietTimer, silenceTimer, maxTimer].forEach(clearTimeout);
      ui.stopRing();
      try { rec.abort(); } catch { /* 이미 끝남 */ }
      resolve({ ...r, heard: heardText, started: speechAt != null ? speechAt / 1000 : null });
    };
    ctx.onCleanup(() => { done = true; try { rec?.abort(); } catch { /* */ } });

    const ready = () => {
      if (t0 != null || done) return;
      t0 = performance.now();
      ui.reveal();
      ui.setStatus('🎤 듣고 있어요… 지금 말하세요!');
      ui.startRing(q.limit);
      deadlineTimer = setTimeout(onDeadline, limitMs);
    };

    const markSpeech = (at) => {
      if (speechAt != null) return;
      speechAt = at;
      if (sentence && speechAt <= limitMs + START_SLACK_MS) {
        ui.talking();
        maxTimer = setTimeout(() => finish({ ok: false }), SENTENCE_MAX_MS);
      }
    };

    function onDeadline() {
      if (done) return;
      if (sentence && speechAt != null) return; // 말하는 중: 끝날 때까지 기다림
      ui.timeUp();
      // 이미 말한 답이 틀렸고 더 말하는 중이 아니면 바로 채점
      if (speechAt != null && !pending) { finish({ ok: false }); return; }
      if (speechAt == null) {
        // 말을 시작했는데 감지가 살짝 늦는 경우만 조금 더 기다림
        quietTimer = setTimeout(() => { if (speechAt == null) finish({ ok: false, timeout: true }); }, 450);
      }
      if (!sentence) graceTimer = setTimeout(() => finish({ ok: false, timeout: speechAt == null }), GRACE_MS);
    }

    const judge = (ok, extra = {}) => {
      if (!ok) return finish({ ok: false });
      if (speechAt <= limitMs + START_SLACK_MS) finish({ ok: true, time: Math.min(speechAt, limitMs) / 1000, ...extra });
      else finish({ ok: false, late: true, ...extra });
    };

    rec = createRecognizer({
      audioStart: ready,
      start: () => { readyTimer = setTimeout(ready, 1200); },
      speechStart: () => { if (t0 != null) { markSpeech(performance.now() - t0); clearTimeout(silenceTimer); } },
      result: (alts, isFinal) => {
        if (t0 == null || done || grading) return;
        const now = performance.now() - t0;
        markSpeech(Math.max(0, now - 450));
        pending = !isFinal;

        if (!sentence) {
          heardText = alts[0]?.trim() || heardText;
          ui.setHeard(heardText);
          if (voiceMatch(alts, entry)) judge(true);
          else if (isFinal && now > limitMs) finish({ ok: false });
          return;
        }

        // 문장 모드: 말을 끝까지 듣고 구동사가 들어 있는지 확인
        clearTimeout(silenceTimer);
        heardText = `${finals} ${alts[0] || ''}`.trim();
        ui.setHeard(heardText);
        if (!isFinal) return;
        const hit = voiceMatch(alts, entry, 3) || voiceMatch([heardText], entry, 3);
        const prevFinals = finals;
        finals = heardText;
        // 문법: 규칙 검사 + 문장 전체 검사(LanguageTool). 인식 후보 중 가장 괜찮은 것으로
        if (hit) {
          grading = true;
          [silenceTimer, maxTimer].forEach(clearTimeout);
          try { rec.abort(); } catch { /* */ }
          ui.setStatus('✏️ 문법 확인 중…');
          checkGrammar([heardText, ...alts.map((a) => `${prevFinals} ${a}`.trim())], entry)
            .then((grammar) => judge(true, { grammar }));
        }
        else silenceTimer = setTimeout(() => finish({ ok: false }), SENTENCE_SILENCE_MS);
      },
      error: (err) => {
        if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(err)) finish({ error: err });
      },
      end: () => {
        if (done || grading) return;
        if (t0 == null) { finish({ error: 'start-failed' }); return; }
        // 아직 시간이 남았는데 인식이 먼저 끝나면 다시 듣기
        const budget = sentence ? limitMs + SENTENCE_MAX_MS : limitMs + GRACE_MS;
        if (performance.now() - t0 < budget) {
          try { rec.start(); } catch { /* 무시 */ }
        }
      },
    });

    try { rec.start(); }
    catch { finish({ error: 'start-failed' }); return; }
    // 권한 팝업에서 오래 머무를 수 있어 넉넉히 기다림
    setTimeout(() => { if (t0 == null && !done) finish({ error: 'start-failed' }); }, 20000);
  });
}

// ---------- 속으로 말하고 스스로 채점 ----------
function askSelf(ctx, entry, q, ui) {
  return new Promise((resolve) => {
    ui.reveal();
    ui.setStatus(q.kind === 'sentence' ? '영어 문장으로 말해 보세요!' : '속으로(또는 소리 내어) 말해 보세요!');
    ui.startRing(q.limit);
    let revealed = false;
    const reveal = () => {
      if (revealed || !ctx.alive()) return;
      revealed = true;
      clearTimeout(timer);
      ui.stopRing();
      ui.timeUp();
      ui.setStatus('정답은…');
      ui.showReveal();
      speak(q.kind === 'sentence' ? entry.exampleEn : entry.phrase);
      ui.showSelfGrade((ok) => {
        stopSpeaking();
        if (ok) sfx.ok(); else sfx.bad();
        resolve({ ok, time: null });
      });
    };
    // 문장은 말할 시간이 더 필요해서 시작 제한 + 4초 뒤에 정답 공개
    const timer = setTimeout(reveal, q.limit * 1000 + (q.kind === 'sentence' ? 4000 : 0));
    ctx.onCleanup(() => clearTimeout(timer));
    // 미리 알았다면 바로 정답 보기
    ui.setControls(h('button', { class: 'btn ghost', type: 'button', onclick: reveal }, '바로 정답 보기'));
  });
}

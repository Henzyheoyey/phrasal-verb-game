// 3단계: 영어 예문을 읽고 빈칸에 알맞은 구동사 고르기
import { h, shuffle, sleep } from './util.js';
import { speak } from './speech.js';
import { sfx } from './sfx.js';
import { feedbackSheet } from './ui.js';

// 보기 4개: 정답 + 같은 동사 1 + 같은 짝꿍 1 + 아무거나 (뜻이 겹치는 것은 빼기)
export function buildChoices(entry, all) {
  const out = [entry];
  const seen = new Set([entry.phrase.toLowerCase()]);
  const meanings = new Set([entry.meaning]);
  const add = (e) => {
    if (!e || out.length >= 4) return;
    const k = e.phrase.toLowerCase();
    if (seen.has(k) || meanings.has(e.meaning)) return;
    out.push(e);
    seen.add(k);
    meanings.add(e.meaning);
  };
  add(shuffle(all.filter((e) => e !== entry && e.verb === entry.verb))[0]);
  add(shuffle(all.filter((e) => e !== entry && e.particle === entry.particle))[0]);
  for (const e of shuffle(all)) { if (out.length >= 4) break; add(e); }
  return shuffle(out);
}

export async function play(ctx) {
  for (let i = 0; i < ctx.round.length; i++) {
    if (!ctx.alive()) return;
    ctx.setProgress(i);
    const entry = ctx.round[i];
    const r = await question(ctx, entry);
    if (!ctx.alive()) return;
    ctx.answer(entry, r.ok);
    await feedbackSheet({
      ok: r.ok,
      entry,
      title: r.ok ? '정답이에요! 🎉' : '아쉬워요, 정답은 이거예요',
      note: r.ok ? null : `내가 고른 ${r.picked.phrase} = ${r.picked.meaning}`,
    });
  }
}

function question(ctx, entry) {
  const choices = buildChoices(entry, ctx.all);
  const blanks = [];
  const sentence = h('p', { class: 'sentence' });
  for (const part of entry.blank.parts) {
    if (part.blank) {
      const b = h('span', { class: 'blank' }, h('span', { class: 'blank-text' }, part.text));
      blanks.push(b);
      sentence.append(b);
    } else sentence.append(part.text);
  }

  const ko = h('p', { class: 'sentence-ko' }, entry.exampleKo);
  const hintBtn = entry.exampleKo
    ? h('button', {
      class: 'chip', type: 'button', onclick: () => {
        ko.classList.toggle('show');
        hintBtn.textContent = ko.classList.contains('show') ? '해석 숨기기' : '🇰🇷 해석 보기';
      },
    }, '🇰🇷 해석 보기')
    : null;

  const btns = choices.map((c, i) => h('button', { class: 'choice', type: 'button' },
    h('span', { class: 'choice-num' }, String(i + 1)),
    h('span', { class: 'choice-text' }, c.phrase),
  ));

  ctx.body.replaceChildren(
    h('section', { class: 'sentence-card' },
      h('div', { class: 'mc-label' }, '빈칸에 들어갈 구동사는?'),
      sentence,
      h('div', { class: 'hint-row' }, hintBtn),
      ko,
    ),
    h('div', { class: 'choices' }, btns),
    h('p', { class: 'kbd-hint' }, '키보드 1~4 로도 고를 수 있어요'),
  );

  return new Promise((resolve) => {
    let locked = false;
    const pick = async (i) => {
      if (locked || !ctx.alive()) return;
      locked = true;
      document.removeEventListener('keydown', onKey);
      const picked = choices[i];
      const ok = picked === entry;
      btns.forEach((b, j) => {
        b.disabled = true;
        if (choices[j] === entry) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
        else b.classList.add('dim');
      });
      blanks.forEach((b) => b.classList.add('filled', ok ? 'ok' : 'fix'));
      if (ok) sfx.ok(); else sfx.bad();
      speak(entry.exampleEn);
      await sleep(ok ? 1100 : 1700);
      resolve({ ok, picked });
    };
    const onKey = (e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= btns.length) pick(n - 1);
    };
    document.addEventListener('keydown', onKey);
    ctx.onCleanup(() => document.removeEventListener('keydown', onKey));
    btns.forEach((b, i) => b.addEventListener('click', () => pick(i)));
  });
}

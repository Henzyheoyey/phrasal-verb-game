// 1단계: 한글 뜻을 보고 동사(남자) + 짝꿍 단어(여자) 짝 맞추기
import { h, shuffle, sleep, uniq } from './util.js';
import { person } from './characters.js';
import { particleAlternatives } from './data.js';
import { speak } from './speech.js';
import { sfx } from './sfx.js';
import { feedbackSheet, burst } from './ui.js';

const COMMON_PARTICLES = ['up', 'out', 'off', 'down', 'on', 'in', 'back', 'over', 'away', 'into', 'through', 'around', 'for', 'with', 'at', 'by', 'apart', 'along'];

export const keyOf = (verb, particle) => `${verb.toLowerCase()}|${particle.toLowerCase()}`;

function overlaps(p, q) {
  const a = particleAlternatives(p).map((x) => x.join(' '));
  const b = particleAlternatives(q).map((x) => x.join(' '));
  return a.some((x) => b.includes(x));
}

// 남자 4명(동사), 여자 4명(짝꿍). 같은 동사의 다른 짝꿍, 같은 짝꿍의 다른 동사를 섞어서 헷갈리게!
export function buildOptions(entry, all, byKey) {
  const V = entry.verb, P = entry.particle;
  for (let attempt = 0; attempt < 30; attempt++) {
    const sameVerbParts = shuffle(uniq(all.filter((e) => e.verb === V && e.particle !== P).map((e) => e.particle)));
    const otherParts = shuffle(uniq([...COMMON_PARTICLES, ...all.map((e) => e.particle)]));
    const parts = [P];
    for (const p of [...sameVerbParts.slice(0, 2), ...otherParts]) {
      if (parts.length >= 4) break;
      if (!parts.some((q) => overlaps(p, q))) parts.push(p);
    }
    const sameParticleVerbs = shuffle(uniq(all.filter((e) => e.particle === P && e.verb !== V).map((e) => e.verb)));
    const otherVerbs = shuffle(uniq(all.map((e) => e.verb)));
    const verbs = [V];
    for (const v of [...sameParticleVerbs.slice(0, 2), ...otherVerbs]) {
      if (verbs.length >= 4) break;
      if (!verbs.includes(v)) verbs.push(v);
    }
    // 정답 말고 같은 뜻이 되는 조합이 또 있으면 다시 섞기
    const clash = verbs.some((v) => parts.some((p) => {
      if (v === V && p === P) return false;
      const e = byKey.get(keyOf(v, p));
      return e && e.meaning === entry.meaning;
    }));
    if (!clash || attempt === 29) return { verbs: shuffle(verbs), parts: shuffle(parts) };
  }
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
      title: r.ok ? '짝꿍 성공! 💕' : r.second ? '두 번째에 성공! 👍' : '정답은 이 짝이에요',
      note: r.second ? '한 번 틀린 단어는 복습 목록에 넣어 둘게요.' : r.note,
      why: true,
    });
  }
}

function question(ctx, entry) {
  const { verbs, parts } = buildOptions(entry, ctx.all, ctx.byKey);
  const slotV = h('div', { class: 'slot verb' }, '동사');
  const slotP = h('div', { class: 'slot part' }, '짝꿍');
  const msg = h('div', { class: 'zone-msg' }, '남자 한 명, 여자 한 명을 골라 짝을 지어 주세요');
  const zone = h('div', { class: 'zone' }, h('div', { class: 'zone-pair' }, slotV, h('span', { class: 'zone-heart' }, '♥'), slotP), msg);
  const men = verbs.map((v, i) => person('man', v, i));
  const women = parts.map((p, i) => person('woman', p, i));

  ctx.body.replaceChildren(
    h('section', { class: 'meaning-card' },
      h('div', { class: 'mc-label' }, '이 뜻이 되는 짝꿍을 찾아 주세요'),
      h('div', { class: 'mc-text' }, entry.meaning),
    ),
    h('div', { class: 'crowd-label verb' }, '동사'),
    h('div', { class: 'crowd men' }, men),
    zone,
    h('div', { class: 'crowd women' }, women),
    h('div', { class: 'crowd-label part' }, '전치사 · 부사'),
  );

  return new Promise((resolve) => {
    let sv = -1, sp = -1, tries = 0, locked = false, note = '';

    const refresh = () => {
      men.forEach((m, i) => m.classList.toggle('sel', i === sv));
      women.forEach((w, i) => w.classList.toggle('sel', i === sp));
      slotV.textContent = sv >= 0 ? verbs[sv] : '동사';
      slotP.textContent = sp >= 0 ? parts[sp] : '짝꿍';
      slotV.classList.toggle('filled', sv >= 0);
      slotP.classList.toggle('filled', sp >= 0);
    };

    men.forEach((m, i) => m.addEventListener('click', () => {
      if (locked) return;
      sfx.tap();
      sv = sv === i ? -1 : i;
      refresh();
      check();
    }));
    women.forEach((w, i) => w.addEventListener('click', () => {
      if (locked) return;
      sfx.tap();
      sp = sp === i ? -1 : i;
      refresh();
      check();
    }));

    async function check() {
      if (sv < 0 || sp < 0) return;
      locked = true;
      await sleep(280);
      if (!ctx.alive()) return;
      const v = verbs[sv], p = parts[sp];
      const hit = ctx.byKey.get(keyOf(v, p));

      if (hit && hit.meaning === entry.meaning) {
        zone.classList.add('love');
        msg.textContent = `${entry.phrase} = ${entry.meaning}`;
        men[sv].classList.add('win');
        women[sp].classList.add('win');
        sfx.ok();
        burst(zone);
        speak(entry.phrase);
        await sleep(1200);
        resolve({ ok: tries === 0, second: tries > 0 });
        return;
      }

      tries++;
      zone.classList.add('nope');
      men[sv].classList.add('shake');
      women[sp].classList.add('shake');
      msg.textContent = hit
        ? `${hit.phrase}은(는) ‘${hit.meaning}’ 라는 뜻이에요`
        : `${v} ${p}… 이런 짝은 없어요 🙅`;
      if (hit) note = `참고로 ${hit.phrase} = ${hit.meaning}`;
      sfx.bad();
      await sleep(1400);
      if (!ctx.alive()) return;
      zone.classList.remove('nope');
      men[sv]?.classList.remove('shake');
      women[sp]?.classList.remove('shake');

      if (tries >= 2) {
        sv = verbs.indexOf(entry.verb);
        sp = parts.indexOf(entry.particle);
        refresh();
        zone.classList.add('reveal');
        msg.textContent = `정답은 ${entry.phrase}`;
        men[sv].classList.add('win');
        women[sp].classList.add('win');
        speak(entry.phrase);
        await sleep(1400);
        resolve({ ok: false, note });
      } else {
        sv = -1; sp = -1;
        refresh();
        msg.textContent = '한 번 더! 다른 짝을 찾아보세요';
        locked = false;
      }
    }
  });
}

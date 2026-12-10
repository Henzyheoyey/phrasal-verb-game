// 여러 화면에서 같이 쓰는 UI 조각
import { h } from './util.js';
import { speak } from './speech.js';

export function speakBtn(text, label = '발음 듣기') {
  return h('button', {
    class: 'speak-btn', type: 'button', 'aria-label': label, title: label,
    onclick: (e) => { e.stopPropagation(); speak(text, { force: true }); },
  }, '🔊');
}

// 예문 (구동사 부분 강조)
export function exampleEl(entry) {
  const p = h('p', { class: 'ex-en' });
  if (entry.blank) for (const part of entry.blank.parts) p.append(part.blank ? h('mark', {}, part.text) : part.text);
  else p.append(entry.exampleEn);
  return p;
}

export function entryCard(entry, { extra, why = false } = {}) {
  return h('div', { class: 'entry-card' },
    h('div', { class: 'ec-top' },
      h('span', { class: 'ec-phrase' }, entry.phrase),
      speakBtn(entry.phrase),
      extra || null,
    ),
    h('div', { class: 'ec-meaning' }, entry.meaning),
    entry.tip && (why
      ? h('div', { class: 'ec-why' }, h('div', { class: 'ec-why-title' }, `🧩 왜 ${entry.verb} + ${entry.particle} = ‘${entry.meaning.split(',')[0]}’ 일까?`), entry.tip)
      : h('div', { class: 'ec-tip' }, h('b', {}, '💡 뉘앙스 '), entry.tip)),
    entry.exampleEn && h('div', { class: 'ec-ex' },
      h('div', { class: 'ec-ex-row' }, exampleEl(entry), speakBtn(entry.exampleEn, '예문 듣기')),
      entry.exampleKo && h('p', { class: 'ex-ko' }, entry.exampleKo),
    ),
  );
}

// 정답/오답 뒤에 올라오는 아래 시트
export function feedbackSheet({ ok, title, note, entry, nextLabel = '다음 →', why = false }) {
  return new Promise((resolve) => {
    const btn = h('button', { class: 'btn primary big', type: 'button', onclick: () => close() }, nextLabel);
    const sheet = h('div', { class: `sheet ${ok ? 'ok' : 'bad'}`, role: 'dialog', 'aria-live': 'polite' },
      h('div', { class: 'sheet-title' }, title || (ok ? '정답이에요! 🎉' : '아쉬워요 😢')),
      note && h('p', { class: 'sheet-note' }, note),
      entryCard(entry, { why }),
      btn,
    );
    const wrap = h('div', { class: 'sheet-wrap' }, sheet);
    document.body.append(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); }
    };
    const t = setTimeout(() => { document.addEventListener('keydown', onKey); btn.focus({ preventScroll: true }); }, 350);
    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      wrap.classList.remove('show');
      setTimeout(() => wrap.remove(), 220);
      resolve();
    }
  });
}

export function modal(content, { onClose } = {}) {
  const box = h('div', { class: 'modal', role: 'dialog' }, content);
  const wrap = h('div', { class: 'modal-wrap', onclick: (e) => { if (e.target === wrap) close(); } }, box);
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    wrap.classList.remove('show');
    setTimeout(() => wrap.remove(), 200);
    onClose?.();
  }
  return close;
}

export function confirmDialog(message, { yes = '네', no = '아니요' } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const close = modal(h('div', { class: 'confirm' },
      h('p', {}, message),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => close() }, no),
        h('button', { class: 'btn primary', type: 'button', onclick: () => { answer = true; close(); } }, yes),
      ),
    ), { onClose: () => resolve(answer) });
  });
}

export function toast(message, ms = 2600) {
  const el = h('div', { class: 'toast' }, message);
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, ms);
}

// 하트/반짝이 터뜨리기
export function burst(anchor, icons = ['💕', '💖', '💗', '✨'], n = 9) {
  const r = anchor.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const x = r.left + r.width / 2 + (Math.random() - 0.5) * r.width * 0.6;
    const y = r.top + r.height / 2;
    const s = h('span', {
      class: 'burst',
      style: `left:${x}px;top:${y}px;--dx:${((Math.random() - 0.5) * 120).toFixed(0)}px;--rot:${((Math.random() - 0.5) * 60).toFixed(0)}deg;animation-delay:${i * 45}ms`,
    }, icons[i % icons.length]);
    document.body.append(s);
    setTimeout(() => s.remove(), 1700);
  }
}

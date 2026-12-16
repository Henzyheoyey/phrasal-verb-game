// Scoring + game feel, shared by both games (same file in phrasal-game and hangul-game).
// Every question is worth 0–100. The round score is the average, shown as a percent.
import { h } from './util.js';

// ---------- scoring ----------
export const part = (label, got, max, note) => ({ label, got: Math.round(Math.max(0, Math.min(max, got))), max, note });
export function make(parts) {
  const list = parts.filter(Boolean);
  return { pts: list.reduce((a, p) => a + p.got, 0), parts: list };
}
// Starting within half the time limit earns full speed points, then it fades to 0 at the limit.
export function speedPts(t, limit, max) {
  if (t == null || t > limit) return 0;
  const r = t / limit;
  return r <= 0.5 ? max : max * (1 - r) / 0.5;
}
// No grammar slip → full, one slip → half, two or more → nothing
export const grammarFactor = (issues) => (!issues ? 0 : issues.length === 0 ? 1 : issues.length === 1 ? 0.5 : 0);
export const tierOf = (pts) => (pts >= 100 ? 'perfect' : pts >= 85 ? 'great' : pts >= 60 ? 'good' : pts > 0 ? 'almost' : 'miss');
export const ringClass = (pts) => (pts >= 80 ? 'good' : pts >= 40 ? 'half' : 'over');

// ---------- numbers that count up ----------
export function countUp(el, from, to, ms = 600, fmt = (v) => String(v)) {
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- header: live percent gauge ----------
export function scorePill(label) {
  const num = h('b', {}, '–');
  const el = h('div', { class: 'score-pill', title: label, 'aria-label': label },
    h('span', { class: 'sp-gauge' }), h('span', { class: 'sp-num' }, num, h('small', {}, '%')));
  let cur = null;
  return {
    el,
    set(pct) {
      countUp(num, cur ?? 0, pct, 650);
      el.style.setProperty('--p', pct);
      el.classList.toggle('hi', pct >= 80);
      el.classList.toggle('mid', pct >= 50 && pct < 80);
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      cur = pct;
    },
  };
}

// "+85" flies from where you answered up into the gauge
export function floatPoints(fromEl, toEl, pts) {
  const a = (fromEl || document.querySelector('.stage-body'))?.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();
  if (!a || !pts) return; // nothing to fly for a miss
  const x = a.left + a.width / 2, y = a.top + Math.min(a.height / 2, 140);
  const s = h('span', {
    class: `float-pts t-${tierOf(pts)}`,
    style: `left:${x}px;top:${y}px;--dx:${(b.left + b.width / 2 - x).toFixed(0)}px;--dy:${(b.top + b.height / 2 - y).toFixed(0)}px`,
  }, `+${pts}`);
  document.body.append(s);
  setTimeout(() => s.remove(), 1300);
}

// Big streak call-out ("3 in a row!") that pops and leaves
export function streakBanner(text) {
  document.querySelectorAll('.streak-banner').forEach((n) => n.remove());
  const s = h('div', { class: 'streak-banner' }, text);
  document.body.append(s);
  setTimeout(() => s.remove(), 1500);
}

// ---------- confetti ----------
const COLORS = ['#FF5A36', '#FFC531', '#1FA968', '#2F6BFF', '#FF7EB6', '#14B8A6'];
export function confetti(n = 70) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const wrap = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    wrap.append(h('i', {
      style: `left:${Math.random() * 100}%;background:${COLORS[i % COLORS.length]};`
        + `--dx:${((Math.random() - 0.5) * 160).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;`
        + `animation-delay:${(Math.random() * 400).toFixed(0)}ms;animation-duration:${(1400 + Math.random() * 1100).toFixed(0)}ms;`
        + `width:${6 + Math.random() * 6}px;height:${10 + Math.random() * 8}px`,
    }));
  }
  document.body.append(wrap);
  setTimeout(() => wrap.remove(), 3200);
}

// ---------- where the points came from ----------
export function partsBox(score) {
  return h('div', { class: 'parts' }, score.parts.map((p) => {
    const k = p.max ? p.got / p.max : 0;
    return h('div', { class: `pt ${k >= 0.99 ? 'full' : k > 0 ? 'some' : 'none'}` },
      h('span', { class: 'pt-label' }, p.label, p.note && h('small', {}, p.note)),
      h('span', { class: 'pt-bar' }, h('i', { style: `width:${Math.round(k * 100)}%` })),
      h('span', { class: 'pt-num' }, `${p.got}`, h('small', {}, `/${p.max}`)));
  }));
}

// ---------- result: big percent dial ----------
export function resultDial(pct) {
  const R = 54, C = 2 * Math.PI * R;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 128 128');
  svg.setAttribute('class', 'dial-svg');
  const mk = (cls) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', '64'); c.setAttribute('cy', '64'); c.setAttribute('r', String(R)); c.setAttribute('class', cls);
    svg.append(c);
    return c;
  };
  mk('dial-bg');
  const fg = mk('dial-fg');
  fg.style.strokeDasharray = String(C);
  fg.style.strokeDashoffset = String(C);
  const num = h('b', {}, '0');
  const el = h('div', { class: `dial ${ringClass(pct)}` }, svg, h('div', { class: 'dial-num' }, num, h('small', {}, '%')));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    fg.style.strokeDashoffset = String(C * (1 - pct / 100));
    countUp(num, 0, pct, 1100);
  }));
  return el;
}

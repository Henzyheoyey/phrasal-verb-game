// 피켓을 든 사람들 (동사 = 남자, 짝꿍 단어 = 여자)
import { h } from './util.js';

const SKIN = ['#F6CFAE', '#E9B48C', '#F3D6BC', '#D9A176'];
const MAN = {
  shirt: ['#3E6BE0', '#2E95D3', '#5560DB', '#2B7DE9'],
  hair: ['#2B2A33', '#5A3A22', '#3A2A22', '#1F1F28'],
};
const WOMAN = {
  dress: ['#EC5578', '#F2775B', '#DE4F92', '#F06464'],
  hair: ['#4A2E1E', '#2B2A33', '#7A4A2A', '#5B3B2B'],
};

const face = (skin) => `
  <rect x="36" y="42" width="8" height="9" rx="3" fill="${skin}"/>
  <circle cx="40" cy="32" r="14" fill="${skin}"/>`;
const features = `
  <circle cx="35" cy="33" r="1.7" fill="#23212B"/><circle cx="45" cy="33" r="1.7" fill="#23212B"/>
  <path d="M35.5 38.5 Q40 42.5 44.5 38.5" stroke="#23212B" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <circle cx="31" cy="37.5" r="2.6" fill="#FF8FA3" opacity=".45"/><circle cx="49" cy="37.5" r="2.6" fill="#FF8FA3" opacity=".45"/>`;
const arms = (skin) => `
  <path d="M28 54 L17 9" stroke="${skin}" stroke-width="7" stroke-linecap="round"/>
  <path d="M52 54 L63 9" stroke="${skin}" stroke-width="7" stroke-linecap="round"/>
  <circle cx="17" cy="8" r="5" fill="${skin}"/><circle cx="63" cy="8" r="5" fill="${skin}"/>`;

function manSVG(i) {
  const skin = SKIN[i % 4], shirt = MAN.shirt[i % 4], hair = MAN.hair[i % 4];
  return `<svg viewBox="0 0 80 104" aria-hidden="true">
    ${arms(skin)}
    <rect x="30" y="76" width="8.5" height="22" rx="3" fill="#2F3550"/>
    <rect x="41.5" y="76" width="8.5" height="22" rx="3" fill="#2F3550"/>
    <ellipse cx="33" cy="99" rx="6" ry="3.2" fill="#23212B"/><ellipse cx="47" cy="99" rx="6" ry="3.2" fill="#23212B"/>
    <path d="M25 52 Q40 45 55 52 L54 80 Q40 83 26 80 Z" fill="${shirt}"/>
    <path d="M28 54 L24 41" stroke="${shirt}" stroke-width="9.5" stroke-linecap="round"/>
    <path d="M52 54 L56 41" stroke="${shirt}" stroke-width="9.5" stroke-linecap="round"/>
    ${face(skin)}
    <path d="M26 31 Q25 16 40 16 Q55 16 54 31 Q52 24 46 23 Q40 26 33 23 Q28 25 26 31 Z" fill="${hair}"/>
    ${features}
  </svg>`;
}

function womanSVG(i) {
  const skin = SKIN[(i + 2) % 4], dress = WOMAN.dress[i % 4], hair = WOMAN.hair[i % 4];
  return `<svg viewBox="0 0 80 104" aria-hidden="true">
    ${arms(skin)}
    <rect x="32.5" y="80" width="6" height="18" rx="3" fill="${skin}"/>
    <rect x="41.5" y="80" width="6" height="18" rx="3" fill="${skin}"/>
    <ellipse cx="35" cy="99" rx="5.5" ry="3" fill="#7A2E3F"/><ellipse cx="45" cy="99" rx="5.5" ry="3" fill="#7A2E3F"/>
    <path d="M25 33 Q23 14 40 15 Q57 14 55 33 L57 51 Q48 55 40 53 Q32 55 23 51 Z" fill="${hair}"/>
    <path d="M28 51 Q40 45 52 51 L59 84 Q40 88 21 84 Z" fill="${dress}"/>
    <path d="M28 53 L24.5 42" stroke="${dress}" stroke-width="9" stroke-linecap="round"/>
    <path d="M52 53 L55.5 42" stroke="${dress}" stroke-width="9" stroke-linecap="round"/>
    ${face(skin)}
    <path d="M26 30 Q27 17 40 17 Q53 17 54 30 Q47 22 40 24 Q33 22 26 30 Z" fill="${hair}"/>
    <circle cx="51.5" cy="20" r="3.2" fill="#FFB72B"/><circle cx="56" cy="21.5" r="2.6" fill="#FFB72B"/>
    ${features}
  </svg>`;
}

export function person(kind, word, idx = 0, { interactive = true } = {}) {
  const el = h(interactive ? 'button' : 'div', {
    class: `person ${kind}`,
    style: `--d:${((idx * 0.53) % 2).toFixed(2)}s`,
    type: interactive ? 'button' : null,
    'aria-label': word,
  });
  const len = word.length;
  const board = h('div', { class: `board${len > 9 ? ' xlong' : len > 6 ? ' long' : ''}` }, word);
  const fig = h('div', { class: 'fig' });
  fig.innerHTML = kind === 'man' ? manSVG(idx) : womanSVG(idx);
  el.append(board, fig);
  return el;
}

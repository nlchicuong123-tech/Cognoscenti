const VALID_STATES = new Set(['idle', 'talking', 'thinking', 'happy', 'celebrate', 'encourage']);
const STATE_ALIASES = { wave: 'happy', waving: 'happy' };
const spriteAvailability = new Map();
const stateTimers = new WeakMap();
const speechActive = new WeakMap();

export const CHARACTER_SPRITES = Object.freeze({
  mai: Object.freeze({
    idle: '/assets/characters/mai/idle.png',
    thinking: '/assets/characters/mai/thinking.png',
    happy: '/assets/characters/mai/happy.png',
    celebrate: '/assets/characters/mai/happy.png',
    encourage: '/assets/characters/mai/encourage.png'
  }),
  khoa: Object.freeze({
    idle: '/assets/characters/khoa/idle.png',
    thinking: '/assets/characters/khoa/thinking.png',
    happy: '/assets/characters/khoa/happy.png',
    celebrate: '/assets/characters/khoa/happy.png',
    encourage: '/assets/characters/khoa/encourage.png'
  })
});

const CHARACTER_LABELS = Object.freeze({
  mai: 'Ms. Mai, HR Strategy Lecturer',
  khoa: 'Mr. Khoa, Practice Coach'
});

export async function preloadMascotSprites() {
  const paths = [...new Set(Object.values(CHARACTER_SPRITES).flatMap((sprites) => Object.values(sprites)))];
  return Promise.all(paths.map((src) => new Promise((resolve) => {
    if (spriteAvailability.has(src)) return resolve(spriteAvailability.get(src));
    const image = new Image();
    image.onload = () => { spriteAvailability.set(src, true); resolve(true); };
    image.onerror = () => { spriteAvailability.set(src, false); resolve(false); };
    image.src = src;
  })));
}

export function renderMascotStage(character, { id = '', alt = '' } = {}) {
  const name = CHARACTER_SPRITES[character] ? character : 'khoa';
  const label = alt || CHARACTER_LABELS[name];
  const stageId = id ? ` id="${escapeHTML(id)}"` : '';
  return `<div${stageId} class="mascot-stage" data-character="${name}" data-state="idle" role="img" aria-label="${escapeHTML(label)}">
    <span class="mascot-shadow" aria-hidden="true"></span>
    <img class="mascot-sprite" src="${CHARACTER_SPRITES[name].idle}" alt="${escapeHTML(label)}" draggable="false" decoding="async" />
  </div>`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function resolveStage(containerOrId) {
  if (typeof containerOrId === 'string') {
    const direct = document.getElementById(containerOrId.replace(/^#/, ''));
    if (direct?.classList?.contains('mascot-stage')) return direct;
    return direct?.querySelector?.('.mascot-stage') || document.querySelector(containerOrId);
  }
  if (containerOrId?.classList?.contains('mascot-stage')) return containerOrId;
  return containerOrId?.querySelector?.('.mascot-stage') || null;
}

function spriteFor(stage, state) {
  const sprites = CHARACTER_SPRITES[stage.dataset.character] || CHARACTER_SPRITES.khoa;
  const desired = sprites[state] || sprites.idle;
  return spriteAvailability.get(desired) === false ? sprites.idle : desired;
}

export function setMascotState(containerOrId, state, revertMs = 0) {
  const stage = resolveStage(containerOrId);
  if (!stage) return false;
  const nextState = STATE_ALIASES[state] || (VALID_STATES.has(state) ? state : 'idle');
  clearTimeout(stateTimers.get(stage));
  if (stage.dataset.state === nextState && ['talking', 'happy', 'celebrate', 'encourage'].includes(nextState)) {
    stage.dataset.state = 'idle';
    void stage.offsetWidth;
  }
  stage.dataset.state = nextState;
  const image = stage.querySelector('.mascot-sprite');
  if (image) {
    const nextSrc = spriteFor(stage, nextState);
    if (image.getAttribute('src') !== nextSrc) image.setAttribute('src', nextSrc);
    image.onerror = () => {
      const idleSrc = CHARACTER_SPRITES[stage.dataset.character]?.idle || CHARACTER_SPRITES.khoa.idle;
      if (image.getAttribute('src') !== idleSrc) image.setAttribute('src', idleSrc);
    };
  }
  if (revertMs > 0 && nextState !== 'idle' && nextState !== 'talking') {
    const timer = setTimeout(() => {
      if (stage.isConnected && stage.dataset.state === nextState) setMascotState(stage, 'idle');
    }, revertMs);
    stateTimers.set(stage, timer);
  }
  return true;
}

export function setInstructorSpeechActive(active) {
  const stage = document.querySelector('#teacher-figure-slot .mascot-stage');
  if (!stage) return;
  speechActive.set(stage, Boolean(active));
  setMascotState(stage, active ? 'talking' : 'idle');
}

export function setInstructorState(state, revertMs = 0) {
  return setMascotState(document.querySelector('#teacher-figure-slot .mascot-stage'), state, revertMs);
}

export function initMascot() {
  return document.querySelectorAll('.mascot-stage');
}

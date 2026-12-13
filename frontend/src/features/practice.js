import { renderMascotStage, setMascotState } from './mascot.js';
import { persistPracticeSession } from '../lib/store.js';

export function interleaveQuestionsByPart(questions, parts) {
  const queues = parts.map((part) => questions.filter((question) => String(question.partId) === String(part.id)));
  const mixed = [];
  while (queues.some((queue) => queue.length)) {
    for (const queue of queues) if (queue.length) mixed.push(queue.shift());
  }
  return mixed;
}

export function calculateCalibrationPct(answers) {
  const values = Object.values(answers || {});
  if (!values.length) return 0;
  const calibratedCount = values.filter(({ confidence, isCorrect }) =>
    (confidence === 'confident' && isCorrect) || (confidence === 'unsure' && !isCorrect)
  ).length;
  return Math.round((calibratedCount / values.length) * 100);
}

export function setPracticeCoachState(state, revertMs = 0) {
  return setMascotState(document.querySelector('#khoa-figure-slot .mascot-stage'), state, revertMs);
}

export function syncPracticeSession(course, session) {
  return persistPracticeSession(course, session);
}

export function reactPracticeAnswer({ isCorrect, confidence = 'confident', streak = 0, clue = '' }) {
  const state = !isCorrect ? 'encourage' : (streak >= 2 ? 'celebrate' : 'happy');
  const message = !isCorrect
    ? `This one is a useful clue: ${clue || 'compare the key distinction, then try again.'}`
    : state === 'celebrate' ? 'That was a strong retrieval—your confidence is getting sharper!' : 'Correct—nice work spotting the key idea!';
  const text = document.getElementById('khoa-speech-text');
  if (text) text.textContent = message;
  setPracticeCoachState(state, 1450);
  if (state === 'celebrate') {
    const rig = document.querySelector('#khoa-figure-slot .mascot-stage');
    const rect = rig?.getBoundingClientRect();
    if (rect) window.spawnSparkleBurst?.(rect.left + rect.width / 2, rect.top + rect.height / 3, 12);
  }
}

export function initPractice(){const view=document.getElementById('view-practice');const slot=document.getElementById('khoa-figure-slot');if(slot)slot.innerHTML=renderMascotStage('khoa',{id:'practice-khoa-stage',alt:'Mr. Khoa, Practice Coach'});view?.addEventListener('practice:step',event=>view.dataset.step=String(event.detail?.step||1));return view}

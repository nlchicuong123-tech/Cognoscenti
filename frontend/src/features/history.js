import { averageRetrievability } from '../lib/fsrs.js';

export function getHistoryLearningMetrics({ courseId, parts, sessions }) {
  const calibrationSessions = sessions.filter((session) => Number.isFinite(session.calibrationPct));
  const calibrationPct = calibrationSessions.length
    ? Math.round(calibrationSessions.reduce((total, session) => total + session.calibrationPct, 0) / calibrationSessions.length)
    : 0;
  return { memoryRetrievabilityPct: averageRetrievability(courseId, parts), calibrationPct };
}

export function initHistory(){const view=document.getElementById('view-history');const refresh=()=>window.renderScoreHistory?.();window.addEventListener('cognoscenti:practice-finished',refresh);window.addEventListener('cognoscenti:fsrs-updated',refresh);window.addEventListener('cognoscenti:cloud-data',refresh);return view}

const STORAGE_KEY = 'cognoscenti-fsrs-v1';
const RATING_MULTIPLIER = { forgot: 0.38, hard: 1.18, easy: 2.15 };

export function loadPartReviews() {
  try {
    const records = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (!records || typeof records !== 'object') return {};
    const legacyPrefix = 'hrm1118e-job-analysis:';
    const coursePrefix = '11181118-1118-4118-8118-111811181118:';
    let migrated = false;
    for (const [key, value] of Object.entries(records)) {
      if (!key.startsWith(legacyPrefix)) continue;
      const nextKey = coursePrefix + key.slice(legacyPrefix.length);
      if (!records[nextKey]) records[nextKey] = value;
      delete records[key];
      migrated = true;
    }
    if (migrated) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); } catch {}
    }
    return records;
  } catch {
    return {};
  }
}

export function getPartReview(courseId, partId) {
  return loadPartReviews()[`${courseId}:${partId}`] || null;
}

export function calculateRetrievability(record, now = Date.now()) {
  if (!record?.lastReviewedAt || !Number.isFinite(Number(record.stabilityDays))) return 0;
  const elapsedDays = Math.max(0, (now - Date.parse(record.lastReviewedAt)) / 86_400_000);
  const stability = Math.max(0.1, Number(record.stabilityDays));
  const factor = 19 / 81;
  return Math.max(0, Math.min(1, (1 + factor * elapsedDays / stability) ** -0.5));
}

export function recordPartReview({ courseId, partId, rating, accuracy, now = new Date() }) {
  if (!courseId || partId == null) return null;
  const records = loadPartReviews();
  const key = `${courseId}:${partId}`;
  const previous = records[key] || { stabilityDays: 1, difficulty: 5 };
  const resolvedRating = ['forgot', 'hard', 'easy'].includes(rating)
    ? rating
    : (Number.isFinite(accuracy) ? (accuracy < 0.5 ? 'forgot' : accuracy < 0.8 ? 'hard' : 'easy') : 'hard');
  const difficultyShift = resolvedRating === 'forgot' ? 0.8 : resolvedRating === 'easy' ? -0.55 : 0.15;
  const difficulty = Math.max(1, Math.min(10, Number(previous.difficulty || 5) + difficultyShift));
  const accuracyFactor = Number.isFinite(accuracy) ? 0.65 + Math.max(0, Math.min(1, accuracy)) * 0.7 : 1;
  const stabilityDays = Math.max(0.25, Number(previous.stabilityDays || 1) * RATING_MULTIPLIER[resolvedRating] * accuracyFactor);
  const intervalDays = Math.max(1, Math.round(stabilityDays * (1.45 - difficulty * 0.035)));
  const reviewedAt = new Date(now);
  const nextReview = new Date(reviewedAt);
  nextReview.setDate(nextReview.getDate() + intervalDays);
  const record = {
    stabilityDays: Number(stabilityDays.toFixed(2)),
    difficulty: Number(difficulty.toFixed(2)),
    lastReviewedAt: reviewedAt.toISOString(),
    nextReviewAt: nextReview.toISOString(),
    lastRating: resolvedRating,
    ...(Number.isFinite(accuracy) ? { lastQuizAccuracy: Math.round(accuracy * 100) } : {})
  };
  records[key] = record;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); } catch {}
  window.dispatchEvent(new CustomEvent('cognoscenti:fsrs-updated', { detail: { courseId, partId, record } }));
  return record;
}

export function getDueReviews(subjects = [], now = Date.now()) {
  const records = loadPartReviews();
  return subjects.flatMap((course) => {
    const courseId = course.id || course.courseMeta?.courseCode;
    return (course.studyParts || []).map((part, partIndex) => {
      const record = records[`${courseId}:${part.id}`] || null;
      return { course, courseId, part, partId: part.id, partIndex, record };
    }).filter((item) => Boolean(item.record?.nextReviewAt) && Date.parse(item.record.nextReviewAt) <= now);
  });
}

export function averageRetrievability(courseId, parts = [], now = Date.now()) {
  if (!parts.length) return 0;
  const records = loadPartReviews();
  const total = parts.reduce((sum, part) => sum + calculateRetrievability(records[`${courseId}:${part.id}`], now), 0);
  return Math.round(total / parts.length * 100);
}

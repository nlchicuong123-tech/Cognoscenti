const stripTags = (value) => value.replace(/<[^>]+>/g, ' ').replace(/[\t\f\v ]+/g, ' ').trim();

function sanitize(value) {
  if (typeof value === 'string') return stripTags(value);
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitize(item)]));
  return value;
}

const cleanCode = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32);
const pathSafeBase = (fileName) => String(fileName).split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || 'COURSE';
const uniqueId = (value, index, used) => {
  const base = String(value ?? `Q${index + 1}`).trim() || `Q${index + 1}`;
  let result = base;
  let suffix = 2;
  while (used.has(result)) result = `${base}-${suffix++}`;
  used.add(result);
  return result;
};

export function normalizeCourseDraft(input, { fileName = 'course' } = {}) {
  const draft = sanitize(input?.course || input || {});
  const sourceMeta = draft.courseMeta || {};
  const generatedCode = cleanCode(sourceMeta.courseCode || sourceMeta.code || sourceMeta.title || pathSafeBase(fileName)) || 'COURSE';
  const rawParts = Array.isArray(draft.studyParts) ? draft.studyParts : [];
  const partIdMap = new Map();
  const studyParts = rawParts.map((part, index) => {
    partIdMap.set(String(part?.id ?? index + 1), index + 1);
    return { ...part, id: index + 1 };
  });

  const usedQuestionIds = new Set();
  const questionsBank = (Array.isArray(draft.questionsBank) ? draft.questionsBank : []).map((question, index) => {
    const normalized = { ...question, id: uniqueId(question?.id, index, usedQuestionIds) };
    const mappedPart = partIdMap.get(String(question?.partId));
    if (mappedPart !== undefined) normalized.partId = mappedPart;
    else if (studyParts.length) normalized.partId = studyParts[0].id;
    const part = studyParts.find((item) => String(item.id) === String(normalized.partId));
    normalized.partLabel = normalized.partLabel || part?.shortTitle || part?.title || `Part ${normalized.partId}`;

    if (normalized.type === 'mcq') {
      const options = Array.isArray(normalized.options) ? normalized.options.filter((item) => typeof item === 'string' && item.trim()) : [];
      while (options.length < 2) options.push(`Review the source material (${options.length + 1})`);
      normalized.options = options.slice(0, 6);
      const answer = Number(normalized.answer);
      normalized.answer = Number.isInteger(answer) && answer >= 0 && answer < normalized.options.length ? answer : 0;
    } else if (normalized.type === 'tf') {
      normalized.options = ['True', 'False'];
      if (![true, false, 0, 1].includes(normalized.answer)) normalized.answer = false;
    } else if (normalized.type === 'fitb') {
      const displayAnswer = String(normalized.displayAnswer || normalized.acceptableAnswers?.[0] || 'Review the source material').trim();
      normalized.displayAnswer = displayAnswer;
      normalized.acceptableAnswers = Array.isArray(normalized.acceptableAnswers)
        ? [...new Set(normalized.acceptableAnswers.map((answer) => String(answer).trim()).filter(Boolean))]
        : [];
      if (!normalized.acceptableAnswers.length) normalized.acceptableAnswers = [displayAnswer];
    }
    return normalized;
  });

  return {
    courseMeta: {
      ...sourceMeta,
      courseCode: generatedCode,
      title: sourceMeta.title || generatedCode,
      sourceFile: sourceMeta.sourceFile || fileName,
      languageMode: sourceMeta.languageMode === 'bilingual' ? 'bilingual' : 'en',
    },
    coachTips: Array.isArray(draft.coachTips) && draft.coachTips.length ? draft.coachTips : ['Review one key idea, then test your recall.'],
    studyParts,
    questionsBank,
  };
}

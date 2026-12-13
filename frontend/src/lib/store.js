import { supabase } from './supabase.js';
import { getPartReview } from './fsrs.js';

const KEY = 'cognoscenti-app-state-v1';
const FSRS_KEY = 'cognoscenti-fsrs-v1';
const empty = () => ({ subjects: [], activeSubjectId: '11181118-1118-4118-8118-111811181118', activeView: 'subjects', activePartIdx: 0, activeCardIdx: 0 });
let state;

function writeLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export function loadAppState() {
  try { state = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { state = empty(); }
  if (state.activeSubjectId === 'hrm1118e-job-analysis') state.activeSubjectId = empty().activeSubjectId;
  return structuredClone(state);
}

export function getAppState() { return structuredClone(state || loadAppState()); }

export function saveAppState(patch) {
  state = { ...(state || loadAppState()), ...patch };
  writeLocal(KEY, state);
  return getAppState();
}

export function addSavedSubject(subject) {
  const next = { ...subject, id: subject.id || subject.courseMeta?.courseCode || crypto.randomUUID() };
  const current = state || loadAppState();
  state = { ...current, subjects: [...current.subjects.filter((item) => item.id !== next.id), next] };
  writeLocal(KEY, state);
  return next;
}

function localPartId(partId) {
  const numeric = Number(partId);
  return Number.isFinite(numeric) && String(numeric) === String(partId) ? numeric : String(partId);
}

export async function syncCloudLearnerData(user) {
  if (!supabase || !user?.id || user.guest) return { progressCount: 0, sessionCount: 0 };
  const [progressResult, sessionResult] = await Promise.all([
    supabase.from('part_progress')
      .select('course_id,part_id,completed,flashcard_confidence,attempted_count,correct_count,accuracy,stability_days,difficulty,last_reviewed_at,next_review_at')
      .eq('user_id', user.id),
    supabase.from('practice_sessions')
      .select('id,course_id,chapters_label,score_pct,correct_count,total_count,calibration_pct,duration_sec,missed_question_ids,next_review_at,answers,created_at,completed_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
  ]);
  if (progressResult.error) throw progressResult.error;
  if (sessionResult.error) throw sessionResult.error;

  const byCourse = new Map();
  const fsrsRecords = (() => {
    try { return JSON.parse(localStorage.getItem(FSRS_KEY) || '{}'); } catch { return {}; }
  })();
  for (const row of progressResult.data || []) {
    const id = String(row.course_id);
    const local = byCourse.get(id) || { byPart: {}, completed: [] };
    const partId = localPartId(row.part_id);
    const attempted = Number(row.attempted_count || 0);
    const correct = Number(row.correct_count || 0);
    local.byPart[String(partId)] = {
      attempted,
      correct,
      accuracy: row.accuracy == null ? null : Number(row.accuracy),
      lastReviewed: row.last_reviewed_at ? String(row.last_reviewed_at).slice(0, 10) : ''
    };
    if (row.completed) local.completed.push(partId);
    const reviewKey = `${id}:${partId}`;
    if (row.stability_days != null || row.difficulty != null || row.next_review_at) {
      fsrsRecords[reviewKey] = {
        ...(fsrsRecords[reviewKey] || {}),
        stabilityDays: Number(row.stability_days || 1),
        difficulty: Number(row.difficulty || 5),
        lastReviewedAt: row.last_reviewed_at,
        nextReviewAt: row.next_review_at,
        ...(row.accuracy == null ? {} : { lastQuizAccuracy: Number(row.accuracy) })
      };
    }
    local.flashcardConfidence ||= {};
    local.flashcardConfidence[String(partId)] = row.flashcard_confidence || {};
    byCourse.set(id, local);
  }

  for (const [courseId, snapshot] of byCourse) {
    writeLocal(`cognoscenti_parts_${courseId}`, snapshot);
    if (Object.keys(snapshot.flashcardConfidence).length) {
      writeLocal(`cognoscenti_cards_${courseId}`, snapshot.flashcardConfidence);
    }
  }
  writeLocal(FSRS_KEY, fsrsRecords);

  const sessionsByCourse = new Map();
  for (const row of sessionResult.data || []) {
    const id = String(row.course_id);
    const sessions = sessionsByCourse.get(id) || [];
    const createdAt = row.completed_at || row.created_at;
    const duration = Number(row.duration_sec || 0);
    const minutes = Math.floor(duration / 60);
    const seconds = String(duration % 60).padStart(2, '0');
    sessions.push({
      date: String(createdAt || '').slice(0, 10),
      chapters: row.chapters_label || '',
      scorePct: Number(row.score_pct || 0),
      correct: `${Number(row.correct_count || 0)} / ${Number(row.total_count || 0)}`,
      duration: `${minutes}m ${seconds}s`,
      calibrationPct: row.calibration_pct == null ? null : Number(row.calibration_pct),
      sessionId: row.id
    });
    sessionsByCourse.set(id, sessions);
  }
  for (const [courseId, sessions] of sessionsByCourse) {
    writeLocal(`cognoscenti_${courseId}_scores`, sessions);
  }

  return { progressCount: progressResult.data?.length || 0, sessionCount: sessionResult.data?.length || 0, courseIds: [...new Set([...byCourse.keys(), ...sessionsByCourse.keys()])] };
}

export async function persistPartState(course, part, completed, confidence = {}, progress = {}, reviewRecord = null) {
  if (!supabase || !course?.id || !part?.id || !/^[0-9a-f-]{36}$/i.test(String(course.id))) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const review = reviewRecord || getPartReview(course.id, part.id);
    const attempted = Math.max(0, Number(progress.attempted || 0));
    const correct = Math.max(0, Number(progress.correct || 0));
    const accuracy = attempted ? (correct / attempted) * 100 : (progress.accuracy != null && Number.isFinite(Number(progress.accuracy)) ? Number(progress.accuracy) : null);
    const { error } = await supabase.from('part_progress').upsert({
      user_id: session.user.id,
      course_id: course.id,
      part_id: String(part.id),
      completed: Boolean(completed),
      flashcard_confidence: confidence,
      attempted_count: attempted,
      correct_count: correct,
      accuracy,
      stability_days: review?.stabilityDays ?? null,
      difficulty: review?.difficulty ?? null,
      last_reviewed_at: review?.lastReviewedAt || progress.lastReviewed || null,
      next_review_at: review?.nextReviewAt || null,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id,course_id,part_id' });
    if (error) throw error;
  } catch (error) { console.warn('Progress sync unavailable:', error.message); }
}

export async function persistPracticeSession(course, session) {
  if (!supabase || !course?.id || !/^[0-9a-f-]{36}$/i.test(String(course.id))) return;
  try {
    const { data: { session: userSession } } = await supabase.auth.getSession();
    if (!userSession?.user) return;
    const { error } = await supabase.from('practice_sessions').insert({
      user_id: userSession.user.id,
      course_id: course.id,
      chapters_label: session.chapters_label,
      score_pct: session.score_pct,
      correct_count: session.correct_count,
      total_count: session.total_count,
      calibration_pct: session.calibration_pct,
      duration_sec: session.duration_sec,
      missed_question_ids: session.missed_question_ids,
      next_review_at: session.next_review_at,
      answers: session.answers
    });
    if (error) throw error;
  } catch (error) { console.warn('Practice history sync unavailable:', error.message); }
}

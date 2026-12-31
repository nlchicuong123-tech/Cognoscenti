import './features/main.js';
import { initAuth } from './features/auth.js';
import { initSubjects } from './features/subjects.js';
import { initMascot } from './features/mascot.js';
import { initStudy } from './features/study.js';
import { initPractice } from './features/practice.js';
import { initHistory } from './features/history.js';
import { loadAppState, saveAppState } from './lib/store.js';
import { persistStudyProgress } from './features/study.js';
import { syncPracticeSession } from './features/practice.js';
import { HRM1118E } from './data/hrm1118e.js';
import { initSubjectFlow } from './features/subjectFlow.js';
import { initAdmin } from './features/admin.js';
import { preloadMascotSprites } from './features/mascot.js';
import { beginLoading } from './lib/loading.js';

async function boot() {
  // Artwork must never delay access to the login screen.
  void preloadMascotSprites().catch(() => {});
  initAuth();
  initAdmin();
  initMascot();
  initStudy();
  initPractice();
  initHistory();
  initSubjectFlow();

  const state = loadAppState();
  const subjectsApi = await initSubjects({
    onCourse(course) {
      window.setCurrentCourse(course);
      saveAppState({ activeSubjectId: course.id, activeView: window.Cognoscenti.activeView || 'subjects', activePartIdx: 0, activeCardIdx: 0 });
    },
    onOpenCourse(course) { window.openSubjectMode(course); },
    onDueReview(item) { window.startDueReview(item); }
  });

  const legacyFlagshipId = 'hrm1118e-job-analysis';
  const restore = subjectsApi.getSubjects().find((course) => String(course.id) === String(state.activeSubjectId))
    || (state.activeSubjectId === legacyFlagshipId ? HRM1118E : null);
  if (restore) {
    if (restore.id !== HRM1118E.id) window.setCurrentCourse(restore);
    window.activePartIdx = Math.min(state.activePartIdx || 0, restore.studyParts.length - 1);
    window.activeCardIdx = state.activeCardIdx || 0;
    if (state.activeView === 'study') window.startStepStudy(window.activePartIdx, window.activeCardIdx);
    else if (state.activeView === 'practice') window.openPracticeWizard(1);
    else if (state.activeView === 'history') window.switchView('history');
    else if (state.activeView === 'subject-mode' || state.activeView === 'subject-lessons') {
      window.openSubjectMode(restore);
      if (state.selectedCourseMode) {
        window.chooseSubjectMode(state.selectedCourseMode);
        if (state.activeView === 'subject-mode') window.switchView('subject-mode');
      }
    }
  }

  function persistActiveProgress(partId = window.activePartIdx, reviewRecord = null) {
    const course = window.Cognoscenti?.activeCourse;
    const part = course?.studyParts?.find((item) => String(item.id) === String(partId)) || course?.studyParts?.[partId];
    if (!course || !part) return;
    const progress = window.loadPartProgressData?.()?.byPart?.[String(part.id)] || {};
    void persistStudyProgress(
      course,
      part,
      window.Cognoscenti?.isPartComplete?.(part.id),
      window.Cognoscenti?.getFlashcardConfidence?.(part.id),
      progress,
      reviewRecord
    );
  }

  function persistViewState() {
    const course = window.Cognoscenti?.activeCourse;
    const stateNow = loadAppState();
    const flow = window.getSubjectFlowState?.() || {};
    saveAppState({
      activeSubjectId: course?.id || stateNow.activeSubjectId,
      activeView: document.querySelector('.view-panel.active')?.id?.replace('view-', '') || 'subjects',
      selectedCourseMode: flow.selectedCourseMode || null,
      activePartIdx: window.activePartIdx || 0,
      activeCardIdx: window.activeCardIdx || 0
    });
    persistActiveProgress();
  }

  for (const name of ['switchView', 'startStepStudy', 'nextCard', 'prevCard', 'jumpToCard', 'jumpToPart']) {
    const original = window[name];
    if (typeof original !== 'function') continue;
    window[name] = function (...args) {
      const result = original.apply(this, args);
      persistViewState();
      return result;
    };
  }

  window.addEventListener('cognoscenti:course', (event) => saveAppState({ activeSubjectId: event.detail.id, activePartIdx: 0, activeCardIdx: 0 }));
  window.addEventListener('cognoscenti:practice-finished', (event) => {
    persistViewState();
    void syncPracticeSession(event.detail?.course, event.detail?.session || {});
  });
  window.addEventListener('cognoscenti:fsrs-updated', (event) => persistActiveProgress(event.detail?.partId, event.detail?.record));
  window.addEventListener('cognoscenti:part-progress-changed', (event) => persistActiveProgress(event.detail?.partId));
  window.addEventListener('cognoscenti:cloud-data', (event) => {
    const courseId = String(window.Cognoscenti?.activeCourse?.id || '');
    if (!courseId || event.detail?.courseIds?.includes(courseId)) window.refreshCloudLearningState?.();
  });
}

const finishStartup = beginLoading('Loading Cognoscenti…');
void boot().catch((error) => {
  console.error('Cognoscenti startup failed:', error);
  const status = document.getElementById('code-auth-status');
  if (status) status.textContent = 'Startup could not finish. Please refresh the page.';
}).finally(finishStartup);

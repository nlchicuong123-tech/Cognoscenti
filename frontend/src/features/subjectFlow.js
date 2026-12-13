let selectedCourse = null;
let selectedCourseMode = null;

const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const cleanLessonTitle = (title) => String(title || '').replace(/^Part\s+\d+\s*[—-]\s*/i, '');

function syncSubjectFlowNav() {
  const studyReturn = document.getElementById('study-return-lessons');
  const studySubjects = document.getElementById('study-return-subjects');
  const isStudyFlow = selectedCourseMode === 'study';
  if (studyReturn) studyReturn.hidden = !isStudyFlow;
  if (studySubjects) studySubjects.hidden = isStudyFlow;
}

function openSubjectMode(course) {
  selectedCourse = course || window.Cognoscenti?.activeCourse || null;
  selectedCourseMode = null;
  if (!selectedCourse) return;
  document.getElementById('subject-mode-course-title').textContent = selectedCourse.courseMeta?.title || 'Course';
  document.getElementById('subject-mode-course-code').textContent = selectedCourse.courseMeta?.courseCode || 'COURSE';
  syncSubjectFlowNav();
  window.switchView('subject-mode');
}

function chooseSubjectMode(mode) {
  if (!selectedCourse || !['study', 'practice'].includes(mode)) return;
  selectedCourseMode = mode;
  const parts = selectedCourse.studyParts || [];
  const courseTitle = selectedCourse.courseMeta?.title || 'Course';
  const lessonGrid = document.getElementById('subject-lessons-grid');
  const indicator = document.getElementById('subject-lessons-mode-indicator');
  const mixButton = document.getElementById('all-lessons-mix');
  document.getElementById('subject-lessons-title').textContent = `${courseTitle} — Select a Lesson (1–${parts.length})`;
  indicator.textContent = mode === 'study' ? 'STUDY MODE' : 'PRACTICE MODE';
  indicator.className = `subject-mode-indicator ${mode === 'study' ? 'mode-indicator-study' : 'mode-indicator-practice'}`;
  mixButton.hidden = mode !== 'practice';
  lessonGrid.innerHTML = parts.map((part, index) => {
    const questionCount = (selectedCourse.questionsBank || []).filter((question) => String(question.partId) === String(part.id)).length;
    const itemCount = mode === 'study' ? part.cards.length : questionCount;
    const unit = mode === 'study' ? 'Cards' : 'Qs';
    const action = mode === 'study' ? 'Start Study →' : 'Start Practice →';
    return `<button type="button" class="subject-lesson-choice" data-lesson-index="${index}">
      <span class="subject-lesson-top"><span class="nb-badge badge-yellow">LESSON ${index + 1}</span><span class="subject-lesson-count">${itemCount} ${unit}</span></span>
      <strong>${escapeHTML(cleanLessonTitle(part.title || part.shortTitle))}</strong>
      <span class="subject-lesson-action">${action}</span>
    </button>`;
  }).join('');
  syncSubjectFlowNav();
  window.switchView('subject-lessons');
}

function startSelectedLesson(index) {
  const part = selectedCourse?.studyParts?.[index];
  if (!part || !selectedCourseMode) return;
  if (selectedCourseMode === 'study') {
    window.startStepStudy(index, 0);
    return;
  }
  window.startPracticeForPart(part.id);
}

function returnToSubjects() {
  clearSubjectFlow();
  window.switchView('subjects');
}

function returnToSubjectMode() {
  if (!selectedCourse) return returnToSubjects();
  window.switchView('subject-mode');
}

function returnToSubjectLessons() {
  if (!selectedCourse || !selectedCourseMode) return returnToSubjects();
  window.switchView('subject-lessons');
}

function clearSubjectFlow() {
  selectedCourse = null;
  selectedCourseMode = null;
  syncSubjectFlowNav();
}

function getSubjectFlowState() {
  return { courseId: selectedCourse?.id || null, selectedCourseMode };
}

function isSubjectLessonFlow() {
  return Boolean(selectedCourse && selectedCourseMode);
}

export function initSubjectFlow() {
  document.querySelectorAll('[data-subject-mode]').forEach((button) => {
    button.addEventListener('click', () => chooseSubjectMode(button.dataset.subjectMode));
  });
  document.querySelector('[data-flow-back="subjects"]')?.addEventListener('click', returnToSubjects);
  document.querySelector('[data-flow-back="mode"]')?.addEventListener('click', returnToSubjectMode);
  document.getElementById('subject-lessons-grid')?.addEventListener('click', (event) => {
    const choice = event.target.closest('[data-lesson-index]');
    if (choice) startSelectedLesson(Number(choice.dataset.lessonIndex));
  });
  document.getElementById('all-lessons-mix')?.addEventListener('click', () => window.startAllLessonsPractice());
  document.getElementById('study-return-lessons')?.addEventListener('click', returnToSubjectLessons);
  window.syncSubjectFlowNav = syncSubjectFlowNav;
  Object.assign(window, { openSubjectMode, chooseSubjectMode, returnToSubjectLessons, clearSubjectFlow, getSubjectFlowState, isSubjectLessonFlow });
  syncSubjectFlowNav();
  return { openSubjectMode, getSubjectFlowState };
}

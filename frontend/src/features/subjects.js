import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { generateCourseFromSlides } from '../lib/aiClient.js';
import { addSavedSubject, loadAppState, saveAppState } from '../lib/store.js';
import { HRM1118E } from '../data/hrm1118e.js';
import { normalizeCourse } from './study.js';
import { getDueReviews } from '../lib/fsrs.js';
import { renderMascotStage, setMascotState } from './mascot.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const HRM1118E_COURSE_ID = '11181118-1118-4118-8118-111811181118';

function subjectCard(course) {
  const meta = course.courseMeta || {};
  const count = course.studyParts.reduce((total, part) => total + part.cards.length, 0);
  return `<article class="subject-card generated-subject-card" data-subject-card="${esc(course.id)}" role="button" tabindex="0" aria-label="Open ${esc(meta.title)} course">
    <div class="subject-card-top"><div class="subject-card-header-left"><div class="subject-icon-box" aria-hidden="true">${esc(meta.emoji || '📘')}</div><span class="course-code-tag">${esc(meta.courseCode)}</span></div><span class="subject-meta-pill">${course.studyParts.length} Parts • ${count} Cards • ${course.questionsBank.length} Qs</span></div>
    <div class="subject-card-body"><div class="subject-card-title">${esc(meta.title)}</div><p class="subject-desc">${esc(meta.description || 'AI-generated course from your uploaded learning materials.')}</p>
      <div><div class="mastery-row"><span>Subject Mastery</span><span>0%</span></div><div class="mastery-track"><div class="mastery-fill" style="width:0%"></div></div></div>
      <div class="subject-card-actions"><span class="subject-open-cta">Open Course →</span></div>
    </div></article>`;
}

export async function initSubjects({ onCourse = () => {}, onOpenCourse = () => {}, onDueReview = () => {} } = {}) {
  const grid = document.getElementById('subjects-grid');
  if (!grid) return;
  const heroSlot = document.getElementById('hero-mascot-slot');
  if (heroSlot) {
    heroSlot.innerHTML = `<button type="button" class="mascot-trigger" id="hero-mascot-trigger" aria-label="Interact with course instructor">${renderMascotStage('instructor', { id: 'subject-instructor-stage' })}</button>`;
    const heroRig = heroSlot.querySelector('.mascot-stage');
    setMascotState(heroRig, 'idle');
    heroSlot.querySelector('.mascot-trigger')?.addEventListener('click', () => {
      setMascotState(heroRig, 'happy', 800);
      const rect = heroRig?.getBoundingClientRect();
      if (rect) window.spawnSparkleBurst?.(rect.left + rect.width / 2, rect.top + rect.height / 3, 8);
    });
  }
  const state = loadAppState();
  let subjects = [HRM1118E, ...(state.subjects || []).map(normalizeCourse)];
  let lastGenerated = null;
  const dialog = document.getElementById('ai-generator-modal');
  const open = document.getElementById('open-ai-generator');
  const close = document.getElementById('close-ai-generator');
  const input = document.getElementById('slides-file');
  const drop = document.getElementById('slides-dropzone');
  const status = document.getElementById('generator-status');
  const progress = document.getElementById('generator-progress');
  const progressText = document.getElementById('generator-progress-text');
  const submit = document.getElementById('generate-course-button');
  const openCourse = document.getElementById('open-generated-course');
  const warmupPanel = document.getElementById('brain-warmup-panel');
  const warmupInput = document.getElementById('brain-warmup-keywords');
  const warmupCount = document.getElementById('brain-warmup-count');
  const dueBar = document.getElementById('due-review-bar');
  const dueCount = document.getElementById('due-review-count');
  const uploadNotice = document.getElementById('upload-signin-notice');
  const uploadSignIn = document.getElementById('upload-signin-button');

  const renderDueReview = () => {
    if (!dueBar) return;
    const due = getDueReviews(subjects);
    dueBar.hidden = due.length === 0;
    if (dueCount) dueCount.textContent = `${due.length} part${due.length === 1 ? '' : 's'} ready for review`;
  };
  const render = () => {
    grid.querySelectorAll('.generated-subject-card').forEach((node) => node.remove());
    const flagship = grid.querySelector('#job-analysis-card');
    if (flagship) flagship.dataset.subjectCard = String(subjects.find((item) => item.courseMeta?.courseCode === 'HRM1118E')?.id || HRM1118E.id);
    for (const course of subjects.filter((item) => String(item.courseMeta?.courseCode || '').toUpperCase() !== 'HRM1118E')) grid.insertAdjacentHTML('beforeend', subjectCard(course));
    const addCourseCard = grid.querySelector('.subject-card-add');
    if (addCourseCard) grid.append(addCourseCard);
    renderDueReview();
  };

  render();
  const getCourse = (id) => subjects.find((course) => String(course.id) === String(id));
  document.getElementById('start-due-review')?.addEventListener('click', () => {
    const due = getDueReviews(subjects)[0];
    if (due) onDueReview(due);
  });
  window.addEventListener('cognoscenti:fsrs-updated', renderDueReview);
  document.getElementById('subject-search')?.addEventListener('input', (event) => {
    const query = event.target.value.trim().toLowerCase();
    grid.querySelectorAll('.generated-subject-card').forEach((card) => {
      card.hidden = Boolean(query && !card.textContent.toLowerCase().includes(query));
    });
  });
  const openSelectedCourse = (card) => {
    if (!card || card.classList.contains('subject-card-add') || card.querySelector('[data-delete-course]')) return;
    const course = getCourse(card.dataset.subjectCard);
    if (!course) return;
    saveAppState({ activeSubjectId: course.id });
    onCourse(course);
    onOpenCourse(course);
  };
  grid.addEventListener('click', (event) => {
    const card = event.target.closest('.subject-card');
    if (!card || event.target.closest('[data-delete-course]')) return;
    openSelectedCourse(card);
  });
  grid.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.code !== 'Space') return;
    const card = event.target.closest('.subject-card[role="button"]');
    if (!card || card.classList.contains('subject-card-add')) return;
    event.preventDefault();
    openSelectedCourse(card);
  });

  open?.addEventListener('click', async () => {
    let signedIn = false;
    if (isSupabaseConfigured) {
      try { signedIn = Boolean((await supabase.auth.getSession()).data.session?.user); }
      catch (error) { console.warn('Could not check upload sign-in:', error.message); }
    }
    const guestDemo = Boolean(localStorage.getItem('cognoscenti-local-profile'));
    const requiresSignIn = !isSupabaseConfigured || !signedIn || guestDemo;
    if (uploadNotice) uploadNotice.hidden = !requiresSignIn;
    if (input) input.disabled = requiresSignIn;
    if (drop) drop.disabled = requiresSignIn;
    if (submit) submit.disabled = requiresSignIn;
    const languageSelect = document.getElementById('generator-language');
    if (languageSelect) languageSelect.disabled = requiresSignIn;
    if (requiresSignIn) {
      status.textContent = isSupabaseConfigured
        ? 'Sign in with a free account to generate a course. Guest Demo is still available for studying.'
        : 'AI slide generation requires a configured Supabase account. Guest Demo remains available for studying.';
    } else {
      status.textContent = 'Upload a lecture deck to build a course.';
    }
    dialog.showModal();
  });
  uploadSignIn?.addEventListener('click', () => {
    dialog.close();
    document.body.classList.remove('is-authenticated');
    window.switchView?.('login');
    document.getElementById('login-email')?.focus();
  });
  open?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.code !== 'Space') return;
    event.preventDefault();
    open.click();
  });
  close?.addEventListener('click', () => dialog.close());
  dialog?.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  drop?.addEventListener('click', (event) => { if (event.target !== input) input?.click(); });
  drop?.addEventListener('dragover', (event) => { event.preventDefault(); drop.classList.add('drag-over'); });
  drop?.addEventListener('dragleave', () => drop.classList.remove('drag-over'));
  drop?.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('drag-over');
    if (event.dataTransfer.files.length) {
      input.files = event.dataTransfer.files;
      status.textContent = input.files[0].name;
    }
  });
  input?.addEventListener('change', () => { status.textContent = input.files[0]?.name || 'Choose a slide file.'; });
  warmupInput?.addEventListener('input', () => {
    const count = warmupInput.value.split(/[,;\n]+/).map((term) => term.trim()).filter(Boolean).length;
    if (warmupCount) warmupCount.textContent = `${count}/2–3 keywords`;
  });
  openCourse?.addEventListener('click', async () => {
    if (!lastGenerated) return;
    const keywords = warmupInput.value.split(/[,;\n]+/).map((term) => term.trim()).filter(Boolean);
    if (keywords.length < 2 || keywords.length > 3) {
      status.textContent = 'Before opening the course, jot down 2–3 keywords you remember from the lecture.';
      warmupInput.focus();
      return;
    }
    const course = normalizeCourse(lastGenerated);
    saveAppState({ lastBrainWarmup: { courseId: course.id, keywords, createdAt: new Date().toISOString() } });
    subjects = [...subjects.filter((item) => item.id !== course.id), course];
    addSavedSubject(course);
    render();
    await loadRemote();
    const readyCourse = subjects.find((item) => String(item.id) === String(course.id))
      || subjects.find((item) => item.courseMeta?.courseCode === course.courseMeta?.courseCode)
      || course;
    saveAppState({ activeSubjectId: readyCourse.id });
    onCourse(readyCourse);
    onOpenCourse(readyCourse);
    dialog.close();
  });
  submit?.addEventListener('click', async () => {
    const file = input.files[0];
    if (!file) { status.textContent = 'Choose a PDF, PPTX, TXT, or Markdown file.'; return; }
    if (!/\.(pdf|pptx|txt|md)$/i.test(file.name)) { status.textContent = 'Supported formats: PDF, PPTX, TXT, MD.'; return; }
    submit.disabled = true;
    openCourse.hidden = true;
    warmupPanel.hidden = false;
    warmupInput.value = '';
    warmupCount.textContent = '0/2–3 keywords';
    progress.hidden = false;
    progress.value = 0;
    status.textContent = 'Uploading slides… While your deck is building, recall 2–3 lecture keywords.';
    const languageMode = document.getElementById('generator-language').value;
    try {
      const course = await generateCourseFromSlides({ file, languageMode, onProgress: (job) => {
        const pct = job.progress_pct ?? job.progress ?? 0;
        progress.value = pct;
        progressText.textContent = job.step || 'Đang xử lý...';
        status.textContent = job.status === 'starting'
          ? job.step
          : `${job.step || 'Đang tạo khóa học...'} ${pct}%`;
      } });
      lastGenerated = course;
      progress.value = 100;
      status.textContent = 'Course ready. Complete your 2–3 keyword warm-up before opening it.';
      progressText.textContent = 'Completed';
      openCourse.hidden = false;
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? 'Upload canceled.' : error.message;
      progressText.textContent = '';
    } finally {
      submit.disabled = false;
    }
  });

  const loadRemote = async () => {
    if (!supabase) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data, error } = await supabase.from('courses')
      .select('id,owner_id,code,course_code,title,description,emoji,content_json,content,is_public')
      .or(`is_public.eq.true,owner_id.eq.${session.user.id}`)
      .order('created_at', { ascending: false });
    if (error) { console.warn('Could not load cloud courses:', error.message); return; }
    const rows = data || [];
    const isFlagship = (row) => String(row.course_code || row.code || '').toUpperCase() === 'HRM1118E';
    const flagshipRow = rows.find((row) => String(row.id) === HRM1118E_COURSE_ID) || rows.find(isFlagship);
    const flagship = { ...HRM1118E, id: flagshipRow?.id || HRM1118E.id };
    const remote = rows.filter((row) => !isFlagship(row)).map(normalizeCourse).filter((course) => course.studyParts.length);
    const local = (loadAppState().subjects || []).map(normalizeCourse).filter((course) => String(course.courseMeta?.courseCode || '').toUpperCase() !== 'HRM1118E' && course.studyParts.length);
    const merged = new Map();
    [...local, ...remote].forEach((course) => merged.set(String(course.id), course));
    subjects = [flagship, ...merged.values()];
    remote.forEach(addSavedSubject);
    render();
  };
  window.addEventListener('cognoscenti:auth', () => void loadRemote());
  void loadRemote();
  return {
    getSubjects: () => subjects,
    addCourse: (course) => {
      const normalized = normalizeCourse(course);
      subjects = [...subjects.filter((item) => item.id !== normalized.id), normalized];
      addSavedSubject(normalized);
      render();
      return normalized;
    }
  };
}

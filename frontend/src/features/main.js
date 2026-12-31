import { STUDY_PARTS as HRM_STUDY_PARTS, QUESTIONS_BANK as HRM_QUESTIONS_BANK, KHOA_TIPS as HRM_KHOA_TIPS, LAN_TIPS as HRM_LAN_TIPS, COURSE_META } from '../data/hrm1118e.js';
import { supabase } from '../lib/supabase.js';
import { setCourseData, renderStudyCoachStage, setStudyCoachState as setInstructorState } from './study.js';
import { renderSlideSourcePill, renderCardBody as renderTypedCardBody, mountCardVisuals, destroyCardVisuals } from '../lib/cardRenderer.js';
import { recordPartReview, loadPartReviews, calculateRetrievability } from '../lib/fsrs.js';
import { getHistoryLearningMetrics } from './history.js';
import { calculateCalibrationPct, interleaveQuestionsByPart, setPracticeCoachState, reactPracticeAnswer } from './practice.js';

    


    let KHOA_TIPS = HRM_KHOA_TIPS;;

    /* =====================================================================
       2. COMPLETE HRM1118E LESSON 1 CURRICULUM (ALL 6 PARTS = 27 CARDS)
       ===================================================================== */
    let LAN_TIPS = HRM_LAN_TIPS;;

    let STUDY_PARTS = HRM_STUDY_PARTS;;

    /* =====================================================================
       3. 20 PRACTICE QUESTIONS ACROSS ALL 6 PARTS (MCQ, T/F & FITB)
       ===================================================================== */
    let QUESTIONS_BANK = HRM_QUESTIONS_BANK;;

    /* =====================================================================
       4. APPLICATION STATE & STORAGE HELPERS
       ===================================================================== */
    let activeCourse = { id: '11181118-1118-4118-8118-111811181118', courseMeta: COURSE_META };
    let activeSubjectId = '11181118-1118-4118-8118-111811181118';
    let activeView = "subjects";
    let activePartIdx = 0;
    let activeCardIdx = 0;
    let slideDirection = "right";
    let khoaTipCycle = 0;
    let lanTipCycle = 0;
    let flashcardFlipped = false;
    let FLASHCARD_CONFIDENCE_KEY = "cognoscenti_cards_11181118-1118-4118-8118-111811181118";
    function loadFlashcardConfidence() {
      try {
        const legacyKey = activeSubjectId === "11181118-1118-4118-8118-111811181118" ? "cognoscenti_hrm1118e_cards" : "";
        const saved = JSON.parse(localStorage.getItem(FLASHCARD_CONFIDENCE_KEY) || (legacyKey && localStorage.getItem(legacyKey)) || "{}");
        return saved && typeof saved === "object" ? saved : {};
      } catch (err) { return {}; }
    }
    let flashcardConfidence = loadFlashcardConfidence();
    function rateFlashcardConfidence(rating) {
      const part = STUDY_PARTS[activePartIdx];
      const card = part.cards[activeCardIdx];
      if (!flashcardConfidence[part.id]) flashcardConfidence[part.id] = {};
      flashcardConfidence[part.id][card.title] = { rating, ratedAt: new Date().toISOString().slice(0, 10) };
      try { localStorage.setItem(FLASHCARD_CONFIDENCE_KEY, JSON.stringify(flashcardConfidence)); } catch (err) {}
      recordPartReview({ courseId: activeCourse.id, partId: part.id, rating });
      setInstructorState(rating === "easy" ? "celebrate" : "encourage");
      document.querySelectorAll(".flashcard-confidence button").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.rating === rating));
      });
    }
    let typewriterTimer = null;
    let instructorSpeechRun = 0;
    let instructorStateTimer = null;
    let instructorActionTimers = [];
    let touchStartX = null;

    let PART_PROGRESS_STORAGE_KEY = "cognoscenti_parts_11181118-1118-4118-8118-111811181118";
    function loadPartProgressData() {
      try {
        const legacyKey = activeSubjectId === "11181118-1118-4118-8118-111811181118" ? "cognoscenti_hrm1118e_parts" : "";
        const saved = JSON.parse(localStorage.getItem(PART_PROGRESS_STORAGE_KEY) || (legacyKey && localStorage.getItem(legacyKey)) || "{}");
        return saved && typeof saved === "object" ? saved : {};
      } catch (err) { return {}; }
    }
    let partProgressData = loadPartProgressData();
    partProgressData.byPart = partProgressData.byPart && typeof partProgressData.byPart === "object" ? partProgressData.byPart : {};
    partProgressData.completed = Array.isArray(partProgressData.completed) ? partProgressData.completed : [];
    function savePartProgressData() {
      try { localStorage.setItem(PART_PROGRESS_STORAGE_KEY, JSON.stringify(partProgressData)); } catch (err) {}
    }
    let completedParts = new Set(partProgressData.completed);

    let selectedPracticeParts = new Set(STUDY_PARTS.map(p => p.id));
    let selectedQuestionCount = "5";
    let selectedQuestionOrder = "sequential";

    let activeQuizQuestions = [];
    let currentQuizIdx = 0;
    let userQuizAnswers = {};
    let questionConfidence = {};
    let correctAnswerStreak = 0;
    let quizStartTime = null;
    let quizElapsedSec = 0;
    let quizTimerHandle = null;

    function loadScoreHistory() {
      try {
        const raw = localStorage.getItem("cognoscenti_" + activeSubjectId + "_scores")
          || (activeSubjectId === "11181118-1118-4118-8118-111811181118" ? localStorage.getItem("cognoscenti_hrm1118e-job-analysis_scores") : null);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (err) {}
      return [
        { date: "2026-11-22", chapters: "Parts 1–2 (Warmup)", scorePct: 80, correct: "4 / 5", duration: "1m 45s" }
      ];
    }

    function saveScoreHistory(list) {
      try {
        localStorage.setItem("cognoscenti_" + activeSubjectId + "_scores", JSON.stringify(list));
      } catch (err) {}
    }

    let scoreHistory = loadScoreHistory();

    /* =====================================================================
       5. CELEBRATORY PARTICLE BURST & TYPEWRITER SPEECH
       ===================================================================== */
    function spawnSparkleBurst(x, y, count) {
      const total = count || 12;
      const symbols = ["★", "✦", "◆", "●", "✨"];
      const colors = ["#F6C324", "#E56399", "#22D3EE", "#92CC34", "#5B3CC4"];
      for (let i = 0; i < total; i++) {
        const el = document.createElement("span");
        el.className = "sparkle-particle";
        el.textContent = symbols[i % symbols.length];
        el.style.left = x + "px";
        el.style.top = y + "px";
        el.style.color = colors[i % colors.length];
        el.style.textShadow = "1.5px 1.5px 0 #020202";
        const angle = (Math.PI * 2 * i) / total + (Math.random() * 0.4 - 0.2);
        const dist = 46 + Math.random() * 64;
        el.style.setProperty("--dx", (Math.cos(angle) * dist) + "px");
        el.style.setProperty("--dy", (Math.sin(angle) * dist - 18) + "px");
        el.style.setProperty("--rot", Math.round(Math.random() * 260 - 130) + "deg");
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 750);
      }
    }

    

    function clearInstructorActionTimers() {
      instructorActionTimers.forEach(timer => clearTimeout(timer));
      instructorActionTimers = [];
    }

    function streamSpeechText(fullText, stateAfterSpeech) {
      clearInterval(typewriterTimer);
      typewriterTimer = null;
      clearInstructorActionTimers();
      const run = ++instructorSpeechRun;
      const tipEl = document.getElementById("teacher-tip");
      const bubbleEl = document.getElementById("speech-bubble-box");
      if (!tipEl || !bubbleEl) { setInstructorState("idle"); return; }
      setInstructorState("talking");
      bubbleEl.style.animation = "none";
      void bubbleEl.offsetWidth;
      bubbleEl.style.animation = "";
      tipEl.textContent = "";
      let idx = 0;
      typewriterTimer = setInterval(() => {
        if (run !== instructorSpeechRun) { clearInterval(typewriterTimer); typewriterTimer = null; return; }
        if (idx < fullText.length) {
          tipEl.textContent += fullText.charAt(idx++);
        } else {
          clearInterval(typewriterTimer);
          typewriterTimer = null;
          setInstructorState("idle");
          if (stateAfterSpeech && run === instructorSpeechRun) setInstructorState(stateAfterSpeech);
        }
      }, 14);
    }

    /* =====================================================================
       6. VIEW NAVIGATION & SUBJECTS INDEX LOGIC
       ===================================================================== */
    function switchView(viewName) {
      if (viewName !== "study") destroyCardVisuals();
      if (viewName === "subjects") window.clearSubjectFlow?.();
      activeView = viewName;
      document.querySelectorAll(".view-panel").forEach(el => el.classList.remove("active"));
      document.querySelectorAll(".nav-tab").forEach(el => el.classList.remove("active"));

      const target = document.getElementById("view-" + viewName);
      if (target) target.classList.add("active");

      const navViewName = viewName === "subject-mode" || viewName === "subject-lessons" ? "subjects" : viewName;
      const tab = document.getElementById("tab-" + navViewName);
      if (tab) tab.classList.add("active");
      window.syncSubjectFlowNav?.();

      if (viewName === "subjects") renderSubjectCardMeta();
      if (viewName === "study") renderStudyCard(true, false);
      if (viewName === "history") renderScoreHistory();
      if (window.matchMedia("(max-width: 880px)").matches) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    }

    function computeOverallMastery() {
      const studyWeight = (completedParts.size / STUDY_PARTS.length) * 50;
      const bestQuizPct = scoreHistory.length ? Math.max(...scoreHistory.map(h => h.scorePct)) : 0;
      const practiceWeight = (bestQuizPct / 100) * 50;
      return Math.round(studyWeight + practiceWeight);
    }

    let activeSubjectFilter = "all";

    function getSubjectTrackStart(filter) {
      return filter === "core" ? 0 : filter === "design" ? 3 : filter === "cases" ? 5 : activePartIdx;
    }

    function renderSubjectCardMeta() {
      const mastery = computeOverallMastery();
      document.getElementById("subject-mastery-pct").textContent = mastery + "%";
      document.getElementById("subject-mastery-bar").style.width = mastery + "%";

      const trackStart = getSubjectTrackStart(activeSubjectFilter);
      const nextPartNum = Math.min(trackStart + 1, STUDY_PARTS.length);
      const continueBtn = document.getElementById("hero-continue-btn");
      continueBtn.textContent = "Continue Part " + nextPartNum + " →";
      continueBtn.onclick = () => startStepStudy(trackStart, activeSubjectFilter === "all" ? activeCardIdx : 0);


    }

    function setSubjectFilter(filter, btn) {
      activeSubjectFilter = filter;
      document.querySelectorAll(".filter-pill").forEach(button => button.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("job-analysis-card").style.display = "flex";
      renderSubjectCardMeta();
    }

    function filterSubjects() {
      const q = document.getElementById("subject-search").value.trim().toLowerCase();
      const card = document.getElementById("job-analysis-card");
      if (!q) {
        card.style.display = "flex";
        return;
      }
      const haystack = (
        "job analysis hrm1118e lesson 1 " +
         STUDY_PARTS.map(p => p.title + " " + p.cards.map(c => [
           c.title,
           (c.html || "").replace(/<[^>]*>/g, " "),
           c.flashcard ? c.flashcard.q + " " + c.flashcard.a : ""
         ].join(" ")).join(" ")).join(" ")
      ).toLowerCase();
      card.style.display = haystack.includes(q) ? "flex" : "none";
    }

    /* =====================================================================
       7. FOCUSED SINGLE-CARD STUDY MODE + FIXED INSTRUCTOR (MS. MAI)
       ===================================================================== */
    function startStepStudy(pIdx, cIdx) {
      activePartIdx = Math.max(0, Math.min(pIdx, STUDY_PARTS.length - 1));
      const maxCard = STUDY_PARTS[activePartIdx].cards.length - 1;
      activeCardIdx = Math.max(0, Math.min(cIdx || 0, maxCard));
      flashcardFlipped = false;
      slideDirection = "right";
      switchView("study");
    }

    function interactCompanion(ev, who) {
      const rect = ev.currentTarget.getBoundingClientRect();
      const cx = ev.clientX || rect.left + rect.width / 2;
      const cy = ev.clientY || rect.top + rect.height / 2;
      spawnSparkleBurst(cx, cy, 14);

      if (who === "teacher") {
        const card = STUDY_PARTS[activePartIdx].cards[activeCardIdx];
        streamSpeechText(card.tip);
        const run = instructorSpeechRun;
        setInstructorState("waving");
        instructorActionTimers.push(setTimeout(() => { if (run === instructorSpeechRun && typewriterTimer !== null) setInstructorState("celebrate"); }, 420));
        instructorActionTimers.push(setTimeout(() => { if (run === instructorSpeechRun && typewriterTimer !== null) setInstructorState("talking"); }, 860));
      } else if (who === "khoa") {
        setPracticeCoachState("wave", 1200);
        const tip = KHOA_TIPS[khoaTipCycle % KHOA_TIPS.length];
        khoaTipCycle++;
        updateCompanionBubble("khoa", tip);
      } else if (who === "lan") {
        const tip = LAN_TIPS[lanTipCycle % LAN_TIPS.length];
        lanTipCycle++;
        updateCompanionBubble("lan", tip);
      }
    }

    function updateCompanionBubble(prefix, message) {
      const textEl = document.getElementById(prefix + "-speech-text");
      const boxEl = document.getElementById(prefix + "-bubble-box");
      if (!textEl || !boxEl) return;
      textEl.textContent = message;
      boxEl.style.animation = "none";
      void boxEl.offsetWidth;
      boxEl.style.animation = "";
    }

    function jumpToPart(pIdx) {
      slideDirection = pIdx >= activePartIdx ? "right" : "left";
      activePartIdx = pIdx;
      activeCardIdx = 0;
      flashcardFlipped = false;
      renderStudyCard(true, true);
    }

    function jumpToCard(cIdx) {
      slideDirection = cIdx >= activeCardIdx ? "right" : "left";
      activeCardIdx = cIdx;
      flashcardFlipped = false;
      renderStudyCard(true, false);
    }

    function prevCard() {
      const previousPartIdx = activePartIdx;
      slideDirection = "left";
      if (activeCardIdx > 0) {
        activeCardIdx--;
      } else if (activePartIdx > 0) {
        activePartIdx--;
        activeCardIdx = STUDY_PARTS[activePartIdx].cards.length - 1;
      } else {
        return;
      }
      flashcardFlipped = false;
      renderStudyCard(true, activePartIdx !== previousPartIdx);
    }

    function nextCard() {
      const previousPartIdx = activePartIdx;
      slideDirection = "right";
      const part = STUDY_PARTS[activePartIdx];
      if (activeCardIdx < part.cards.length - 1) {
        activeCardIdx++;
      } else {
        completedParts.add(part.id);
        partProgressData.completed = Array.from(completedParts);
        savePartProgressData();
        renderSubjectCardMeta();
        if (activePartIdx < STUDY_PARTS.length - 1) {
          activePartIdx++;
          activeCardIdx = 0;
        } else {
          openPracticeWizard(1);
          return;
        }
      }
      flashcardFlipped = false;
      renderStudyCard(true, activePartIdx !== previousPartIdx);
    }

    function toggleCurrentPartComplete() {
      const partId = STUDY_PARTS[activePartIdx].id;
      const markingComplete = !completedParts.has(partId);
      if (markingComplete) completedParts.add(partId);
      else completedParts.delete(partId);
      partProgressData.completed = Array.from(completedParts);
      savePartProgressData();
      window.dispatchEvent(new CustomEvent("cognoscenti:part-progress-changed", { detail: { partId } }));
      renderStudyCard(false, false);
      renderSubjectCardMeta();
      if (markingComplete) {
        setInstructorState("celebrate");
        const rig = document.querySelector("#teacher-figure-slot .mascot-stage");
        if (rig) { const rect = rig.getBoundingClientRect(); spawnSparkleBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 18); }
      }
    }

    function toggleFlashcard(ev) {
      flashcardFlipped = !flashcardFlipped;
      const card3d = document.getElementById("active-flashcard-3d");
      if (card3d) card3d.classList.toggle("is-flipped", flashcardFlipped);
      setInstructorState(flashcardFlipped ? "celebrate" : "thinking");
      const flipControl = document.querySelector(".flashcard-perspective");
      if (flipControl) flipControl.setAttribute("aria-pressed", String(flashcardFlipped));
      if (flashcardFlipped && ev) {
        const rect = ev.currentTarget.getBoundingClientRect();
        spawnSparkleBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 16);
      }
    }

    function recalcMps() {
      const clamp = v => Math.max(0, Math.min(7, Number(v) || 0));
      const sv = clamp(document.getElementById("mps-sv") && document.getElementById("mps-sv").value);
      const ti = clamp(document.getElementById("mps-ti") && document.getElementById("mps-ti").value);
      const ts = clamp(document.getElementById("mps-ts") && document.getElementById("mps-ts").value);
      const au = clamp(document.getElementById("mps-au") && document.getElementById("mps-au").value);
      const fb = clamp(document.getElementById("mps-fb") && document.getElementById("mps-fb").value);
      const avg = (sv + ti + ts) / 3;
      const mps = Math.round(avg * au * fb * 10) / 10;
      const avgEl = document.getElementById("mps-avg-out");
      const totEl = document.getElementById("mps-total-out");
      if (avgEl) avgEl.textContent = avg.toFixed(1);
      if (totEl) totEl.textContent = mps;
    }

    function escapeCardText(value) {
      return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      }[char]));
    }

    function renderFlashcardMarkup(card, flashcard) {
      const partId = STUDY_PARTS[activePartIdx].id;
      const storedRating = (flashcardConfidence[partId] && flashcardConfidence[partId][card.title] || {}).rating || "";
      const savedRating = storedRating === "reviewing" ? "hard" : storedRating === "nailed" ? "easy" : storedRating;
      return [
        '<div class="flashcard-perspective" role="button" tabindex="0" aria-label="Flip active recall card" aria-pressed="' + String(flashcardFlipped) + '" onclick="toggleFlashcard(event)" onkeydown="if(event.target === event.currentTarget && (event.key === \'Enter\' || event.code === \'Space\')){event.preventDefault(); toggleFlashcard(event);}">',
        '  <div class="flashcard-3d ' + (flashcardFlipped ? "is-flipped" : "") + '" id="active-flashcard-3d">',
        '    <div class="flashcard-face flashcard-front">',
        '      <span class="nb-badge badge-cyan" style="align-self:flex-start;">TAP CARD TO REVEAL ANSWER</span>',
        '      <div class="flashcard-q">' + escapeCardText(flashcard.q) + '</div>',
        '      <div class="flashcard-hint">Space or Enter flips card</div>',
        '    </div>',
        '    <div class="flashcard-face flashcard-back">',
        '      <span class="nb-badge badge-lime" style="align-self:flex-start;">MODEL ANSWER</span>',
        '      <div class="flashcard-q">' + escapeCardText(flashcard.a) + '</div>',
        '      <div class="flashcard-confidence" role="group" aria-label="Rate your recall confidence">',
        '        <button type="button" class="btn btn-sm btn-white" aria-pressed="' + String(savedRating === "forgot") + '" data-rating="forgot" onclick="event.stopPropagation(); rateFlashcardConfidence(\'forgot\')">Forgot</button>',
        '        <button type="button" class="btn btn-sm btn-yellow" aria-pressed="' + String(savedRating === "hard") + '" data-rating="hard" onclick="event.stopPropagation(); rateFlashcardConfidence(\'hard\')">Hard</button>',
        '        <button type="button" class="btn btn-sm btn-lime" aria-pressed="' + String(savedRating === "easy") + '" data-rating="easy" onclick="event.stopPropagation(); rateFlashcardConfidence(\'easy\')">Easy</button>',
        '      </div>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join("");
    }

    function renderCardBody(card) {
      if (['mermaid','formula','chart'].includes(card.type)) return renderTypedCardBody(card);
      if (card.flashcard) return renderFlashcardMarkup(card, card.flashcard);
      const safeText = value => escapeCardText(value).replace(/\*\*([^*]+)\*\*/g, '<mark class="kw">$1</mark>');
      if (card.type === 'definition') return '<section class="structured-definition"><h3>' + safeText(card.definition.term) + '</h3><p>' + safeText(card.definition.meaning) + '</p></section>';
      if (card.type === 'grid') return '<div class="mini-grid-2">' + card.grid.map(item => '<article class="mini-box"><h4>' + safeText(item.title) + '</h4><p>' + safeText(item.body) + '</p></article>').join('') + '</div>';
      if (card.type === 'table') return '<div class="nb-table-wrap"><table class="nb-table"><thead><tr>' + card.table.headers.map(x => '<th>' + safeText(x) + '</th>').join('') + '</tr></thead><tbody>' + card.table.rows.map(row => '<tr>' + row.map(x => '<td>' + safeText(x) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
      if (card.type === 'example') return '<aside class="example-block"><h3>' + safeText(card.example.scenario) + '</h3><p>' + safeText(card.example.analysis) + '</p></aside>';
      if (card.type === 'flashcard') return renderFlashcardMarkup(card, { q: card.flashcard.question, a: card.flashcard.answer });
      if (!Array.isArray(card.blocks)) return card.html || "";
      return card.blocks.map(block => {
        if (block.type === "definition") {
          return '<section class="structured-definition"><h3>' + escapeCardText(block.title || "Definition") + '</h3><p>' + escapeCardText(block.text) + '</p></section>';
        }
        if (block.type === "grid") {
          return '<div class="mini-grid-2">' + (block.items || []).map(item => '<article class="mini-box"><h4>' + escapeCardText(item.title) + '</h4><p>' + escapeCardText(item.text) + '</p></article>').join("") + '</div>';
        }
        if (block.type === "table") {
          return '<div class="nb-table-wrap"><table class="nb-table"><thead><tr>' + (block.headers || []).map(cell => '<th>' + escapeCardText(cell) + '</th>').join("") + '</tr></thead><tbody>' + (block.rows || []).map(row => '<tr>' + row.map(cell => '<td>' + escapeCardText(cell) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
        }
        if (block.type === "flashcard") return renderFlashcardMarkup(card, block);
        return "";
      }).join("");
    }

    function renderStudyCard(animateCard, animateTeacher) {
      const doAnimateCard = animateCard !== false;
      const doAnimateTeacher = animateTeacher !== false;
      const part = STUDY_PARTS[activePartIdx];
      const card = part.cards[activeCardIdx];
      const isPartDone = completedParts.has(part.id);

      const shell = document.getElementById("study-shell");
      shell.className = "study-stage-shell " + part.theme;

      document.getElementById("badge-part").textContent = "PART " + part.id + " OF " + STUDY_PARTS.length;
      document.getElementById("badge-card-count").textContent = "CARD " + (activeCardIdx + 1) + " OF " + part.cards.length;
      document.getElementById("study-part-heading").textContent = part.title;
      const courseBadge = document.getElementById("badge-course"); if (courseBadge) courseBadge.textContent = activeCourse.courseMeta?.courseCode || "COURSE";

      const pct = Math.round(((activeCardIdx + 1) / part.cards.length) * 100);
      document.getElementById("part-progress-fill").style.width = pct + "%";
      document.getElementById("study-progress-status").textContent =
        "Part " + part.id + " · Card " + (activeCardIdx + 1) + "/" + part.cards.length;

      document.getElementById("part-pills-bar").innerHTML = STUDY_PARTS.map((p, idx) => {
        const done = completedParts.has(p.id);
        return '<button type="button" class="part-pill-btn ' + (idx === activePartIdx ? "active" : "") + ' ' + (done ? "completed" : "") + '" onclick="jumpToPart(' + idx + ')">' +
          (done ? "✓ " : "") + "Part " + p.id +
          '</button>';
      }).join("");

      const bodyContent = renderCardBody(card);

      const slideCls = doAnimateCard
        ? (slideDirection === "left" ? "anim-slide-left" : "anim-slide-right")
        : "";

      const slot = document.getElementById("focus-card-slot");
      destroyCardVisuals();
      slot.innerHTML = [
        '<article class="focus-card ' + card.bgClass + ' ' + slideCls + '">',
        '  <div>',
        '    <div class="focus-card-header">',
        '      <h2 class="focus-card-title">' + escapeCardText(card.title) + '</h2>',
        '      <div class="focus-card-header-badges">' + renderSlideSourcePill(card) + '<span class="nb-badge ' + card.badgeClass + '">' + card.badge + '</span></div>',
        '    </div>',
        '    <div class="focus-card-body" style="margin-top:16px;">' + bodyContent + '</div>',
        '  </div>',
        '  <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;color:var(--muted);padding-top:8px;">',
        '    <span>Step ' + (activeCardIdx + 1) + ' of ' + part.cards.length + ' in Part ' + part.id + '</span>',
        '    <span>Swipe or use ← / → keys</span>',
        '  </div>',
        '</article>'
      ].join("");
      void mountCardVisuals(slot, card);

      slot.querySelectorAll("mark.kw").forEach((el, idx) => {
        el.style.setProperty("--kw-delay", (55 + idx * 50) + "ms");
      });

      document.getElementById("teacher-name").textContent = "Study Guide — HR Strategy Coach";
      const figureSlot = document.getElementById("teacher-figure-slot");
      const enterWrap = document.getElementById("teacher-figure-enter");
      if (doAnimateTeacher && enterWrap) {
        enterWrap.style.animation = "none";
        void enterWrap.offsetWidth;
        enterWrap.style.animation = "";
      }
      renderStudyCoachStage(figureSlot);
      const isMpsFormulaCard = /\bMPS\b|motivating potential score/i.test(card.title + " " + (card.html || ""));
      const thoughtfulCardState = (card.flashcard && !flashcardFlipped) || isMpsFormulaCard ? "thinking" : null;
      if (animateTeacher) setInstructorState("waving");
      streamSpeechText(card.tip, thoughtfulCardState);
      if (animateTeacher) {
        const run = instructorSpeechRun;
        instructorActionTimers.push(setTimeout(() => { if (run === instructorSpeechRun && typewriterTimer !== null) setInstructorState("waving"); }, 260));
      }

      const markBtn = document.getElementById("btn-mark-part");
      if (markBtn) {
        markBtn.textContent = isPartDone ? "✓ Part Completed" : "Mark Part Complete";
        markBtn.className = "btn btn-sm " + (isPartDone ? "btn-lime" : "btn-white");
      }

      document.getElementById("card-dots").innerHTML = part.cards.map((_, i) =>
        '<button type="button" class="card-dot ' + (i === activeCardIdx ? "active" : (i < activeCardIdx ? "done" : "")) + '" aria-label="Go to card ' + (i + 1) + '" onclick="jumpToCard(' + i + ')"></button>'
      ).join("");

      document.getElementById("btn-prev-card").disabled = (activePartIdx === 0 && activeCardIdx === 0);
      const isLastOverall = (activePartIdx === STUDY_PARTS.length - 1 && activeCardIdx === part.cards.length - 1);
      const isLastInPart = (activeCardIdx === part.cards.length - 1);
      document.getElementById("btn-next-card").textContent = isLastOverall
        ? "Start Practice Quiz ⚡"
        : (isLastInPart ? "Complete & Next: Part " + (part.id + 1) + " →" : "Next Card →");
    }

    /* =====================================================================
       8. VIEW 3: COMPACT 2-PART SPLIT-SCREEN PRACTICE WIZARD
       ===================================================================== */
    function openPracticeWizard(stepNum) {
      clearInterval(quizTimerHandle);
      switchView("practice");
      if (stepNum === 1 || stepNum === 2) setPracticeCoachState("wave", 1200);
      document.getElementById("view-practice").dataset.step = String(stepNum);
      if (stepNum === 1) renderPracticeStep1();
      else if (stepNum === 2) renderPracticeStep2();
      else if (stepNum === 3) renderPracticeStep3();
    }

    function startDueReview(item) {
      if (!item?.course || item.partId == null) return;
      setCurrentCourse(item.course);
      const partIndex = STUDY_PARTS.findIndex(part => String(part.id) === String(item.partId));
      if (partIndex < 0) return;
      const questionCount = QUESTIONS_BANK.filter(question => String(question.partId) === String(item.partId)).length;
      if (!questionCount) { startStepStudy(partIndex, 0); return; }
      selectedPracticeParts = new Set([STUDY_PARTS[partIndex].id]);
      selectedQuestionCount = "all";
      selectedQuestionOrder = "interleaved";
      openPracticeWizard(2);
      launchOneByOnePractice();
    }

    function setKhoaStepBadge(text) {
      const badge = document.getElementById("khoa-step-badge");
      if (badge) badge.textContent = text;
    }

    function getPoolForSelectedChapters() {
      return QUESTIONS_BANK.filter(q => selectedPracticeParts.has(q.partId));
    }

    function renderPracticeStepper(activeStep) {
      const labels = ["Chapters", "Length & Order", "Quiz"];
      const stepper = '<nav class="index-stepper practice-wizard-stepper" aria-label="Practice steps">' + labels.map((label, index) => {
        const step = index + 1;
        return (index ? '<span class="index-arrow" aria-hidden="true">→</span>' : '') +
          '<span class="index-step' + (step === activeStep ? ' current' : '') + '"' + (step === activeStep ? ' aria-current="step"' : '') + '><b>' + step + '</b> ' + label + '</span>';
      }).join('') + '</nav>';
      return window.isSubjectLessonFlow?.()
        ? '<div class="practice-flow-stepper-row"><button type="button" class="subject-flow-back" onclick="returnToSubjectLessons()">← All Lessons</button>' + stepper + '</div>'
        : stepper;
    }

    function renderPracticeStep1() {
      setKhoaStepBadge("STEP 1 OF 3");
      const allSelected = selectedPracticeParts.size === STUDY_PARTS.length;
      const poolCount = getPoolForSelectedChapters().length;
      const activeControl = document.activeElement && document.activeElement.closest && document.activeElement.closest("[data-practice-part], [data-practice-select-all]");
      const restorePartId = activeControl && activeControl.dataset.practicePart;
      const restoreSelectAll = Boolean(activeControl && activeControl.dataset.practiceSelectAll);

      updateCompanionBubble("khoa", poolCount > 0
        ? "Step 1: You have " + poolCount + " questions queued across " + selectedPracticeParts.size + " part(s). Click Next when ready!"
         : "Step 1: Select at least one " + escapeCardText(activeCourse.courseMeta.courseCode) + " chapter on the left to build your practice quiz.");

      const wizardBodyEl = document.getElementById("practice-wizard-body");
      wizardBodyEl.innerHTML = [
        '<div>',
        renderPracticeStepper(1),
        '  <div class="practice-step1-header">',
        '    <div><h2 style="font-size:1.3rem;font-weight:800;">Step 1 — Select Chapter(s)</h2><p style="color:var(--muted);font-weight:700;font-size:0.86rem;">Choose one or more ' + escapeCardText(activeCourse.courseMeta.courseCode) + ' parts to practice.</p></div>',
        '    <div class="practice-step1-controls"><span class="course-code-tag" style="background:var(--lime-soft);font-size:0.84rem;padding:5px 12px;">' + poolCount + ' Qs Available</span><button type="button" class="practice-select-toggle" data-practice-select-all="true" onclick="toggleAllPracticeChapters()">' + (allSelected ? 'Clear All' : 'Select All') + '</button></div>',
        '  </div>',
        '  <div class="cb-group">',
        STUDY_PARTS.map(p => {
          const qCount = QUESTIONS_BANK.filter(q => q.partId === p.id).length;
          const isChecked = selectedPracticeParts.has(p.id);
          const topic = p.title.replace(/^Part\s+\d+\s*[—-]\s*/i, "");
          return [
            '<div class="cb-item practice-chapter-tile ' + (isChecked ? "checked" : "") + '" data-practice-part="' + p.id + '" role="checkbox" aria-checked="' + String(isChecked) + '" tabindex="0" onkeydown="if(event.key === \'Enter\' || event.code === \'Space\'){event.preventDefault(); this.click();}" onclick="togglePracticeChapter(' + p.id + ')">',
            '  <div class="practice-tile-top"><div class="cb-box"><svg class="cb-check-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></div><span class="practice-part-label">PART ' + p.id + '</span><span class="course-code-tag">' + qCount + ' Qs</span></div>',
            '  <span class="practice-topic-name">' + topic + '</span>',
            '</div>'
          ].join("");
        }).join(""),
        '  </div>',
        '</div>',
        '<div class="wizard-step-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:14px;border-top:3px solid var(--black);flex-wrap:wrap;gap:10px;">',
        '  <button type="button" class="btn btn-white btn-sm" onclick="switchView(\'subjects\')">← Back to Subjects</button>',
        '  <button type="button" class="btn btn-pink" ' + (poolCount === 0 ? "disabled" : "") + ' onclick="openPracticeWizard(2)">Next: Question Count →</button>',
        '</div>'
      ].join("");
      if (restoreSelectAll) {
        const control = wizardBodyEl.querySelector('[data-practice-select-all="true"]');
        if (control) control.focus({ preventScroll: true });
      } else if (restorePartId) {
        const control = wizardBodyEl.querySelector('[data-practice-part="' + restorePartId + '"]');
        if (control) control.focus({ preventScroll: true });
      }
    }

    function togglePracticeChapter(partId) {
      if (selectedPracticeParts.has(partId)) selectedPracticeParts.delete(partId);
      else selectedPracticeParts.add(partId);
      renderPracticeStep1();
    }

    function toggleAllPracticeChapters() {
      if (selectedPracticeParts.size === STUDY_PARTS.length) selectedPracticeParts.clear();
      else selectedPracticeParts = new Set(STUDY_PARTS.map(p => p.id));
      renderPracticeStep1();
    }

    function renderPracticeStep2() {
      setKhoaStepBadge("STEP 2 OF 3");
      const pool = getPoolForSelectedChapters();
      const maxQ = pool.length;
      const selectedChapterNames = STUDY_PARTS
        .filter(p => selectedPracticeParts.has(p.id))
        .map(p => p.shortTitle)
        .join(", ");

      const countOptions = [
        { val: "3", label: "3 Qs (Warmup)" },
        { val: "5", label: "5 Qs (Standard)" },
        { val: "10", label: "10 Qs (Focused)" },
        { val: "15", label: "15 Qs (Deep Prep)" },
        { val: "all", label: "All " + maxQ + " Qs" }
      ].filter(opt => opt.val === "all" || parseInt(opt.val, 10) <= maxQ);

      if (selectedQuestionCount !== "all" && parseInt(selectedQuestionCount, 10) > maxQ) {
        selectedQuestionCount = "all";
      }

      const resolvedCount = selectedQuestionCount === "all" ? maxQ : Math.min(parseInt(selectedQuestionCount, 10), maxQ);

      updateCompanionBubble(
        "khoa",
        "Step 2: " + resolvedCount + " " + selectedQuestionOrder + " question(s) selected from " + maxQ + " available. Hit Start Practice when ready!"
      );

      document.getElementById("practice-wizard-body").innerHTML = [
        '<div>',
        renderPracticeStepper(2),
        '  <h2 style="font-size:1.3rem;font-weight:800;margin-bottom:4px;">Step 2 — Choose Question Count</h2>',
        '  <p style="color:var(--muted);font-weight:700;font-size:0.88rem;margin-bottom:14px;">Pick your session length from <strong>' + maxQ + ' available questions</strong>.</p>',
        '  <div class="alert alert-cyan" style="margin-bottom:16px;">',
        '    <span>📚</span>',
        '    <div>Selected (' + selectedPracticeParts.size + '): ' + selectedChapterNames + '</div>',
        '  </div>',
        '  <div style="margin-bottom:16px;">',
        '    <label style="display:block;font-weight:800;font-size:0.82rem;margin-bottom:6px;text-transform:uppercase;">Number of Questions</label>',
        '    <div class="preset-pills">',
        countOptions.map(opt =>
          '<button type="button" class="preset-pill ' + (opt.val === selectedQuestionCount ? "active" : "") + '" onclick="chooseQuestionCount(\'' + opt.val + '\')">' + opt.label + '</button>'
        ).join(""),
        '    </div>',
        '  </div>',
        '  <div>',
        '    <label style="display:block;font-weight:800;font-size:0.82rem;margin-bottom:6px;text-transform:uppercase;">Question Order</label>',
        '    <div style="display:flex;gap:10px;flex-wrap:wrap;">',
        '      <button type="button" class="preset-pill ' + (selectedQuestionOrder === "sequential" ? "active" : "") + '" onclick="setQuestionOrder(\'sequential\')">1 → N Sequential</button>',
        '      <button type="button" class="preset-pill ' + (selectedQuestionOrder === "shuffled" ? "active" : "") + '" onclick="setQuestionOrder(\'shuffled\')">🔀 Shuffled Order</button>',
        '      <button type="button" class="preset-pill ' + (selectedQuestionOrder === "interleaved" ? "active" : "") + '" onclick="setQuestionOrder(\'interleaved\')">Interleaved Mix (Recommended)</button>',
        '    </div>',
        '  </div>',
        '</div>',
        '<div class="wizard-step-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:14px;border-top:3px solid var(--black);flex-wrap:wrap;gap:10px;">',
        '  <button type="button" class="btn btn-white btn-sm" onclick="openPracticeWizard(1)">← Back to Chapters</button>',
        '  <button type="button" class="btn btn-lime" onclick="launchOneByOnePractice()">Start Practice (' + resolvedCount + ' Qs) →</button>',
        '</div>'
      ].join("");
    }

    function chooseQuestionCount(val) {
      selectedQuestionCount = val;
      renderPracticeStep2();
    }

    function setQuestionOrder(order) {
      selectedQuestionOrder = order;
      renderPracticeStep2();
    }

    function launchOneByOnePractice() {
      let pool = [...getPoolForSelectedChapters()];
      if (selectedQuestionOrder === "shuffled") {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = pool[i];
          pool[i] = pool[j];
          pool[j] = tmp;
        }
      } else if (selectedQuestionOrder === "interleaved") {
        pool = interleaveQuestionsByPart(pool, STUDY_PARTS.filter(part => selectedPracticeParts.has(part.id)));
      }
      const limit = selectedQuestionCount === "all" ? pool.length : Math.min(parseInt(selectedQuestionCount, 10), pool.length);
      activeQuizQuestions = pool.slice(0, limit);
      currentQuizIdx = 0;
      userQuizAnswers = {};
      questionConfidence = {};
      correctAnswerStreak = 0;
      quizStartTime = Date.now();
      quizElapsedSec = 0;

      clearInterval(quizTimerHandle);
      quizTimerHandle = setInterval(() => {
        quizElapsedSec = Math.floor((Date.now() - quizStartTime) / 1000);
        const timerEl = document.getElementById("quiz-live-timer");
        if (timerEl) timerEl.textContent = "⏱ " + formatSeconds(quizElapsedSec);
      }, 1000);

      renderPracticeStep3();
    }

    function startPracticeForPart(partId) {
      selectedPracticeParts = new Set(STUDY_PARTS.filter(part => String(part.id) === String(partId)).map(part => part.id));
      if (!selectedPracticeParts.size) return;
      selectedQuestionCount = "all";
      selectedQuestionOrder = "interleaved";
      questionConfidence = {};
      switchView("practice");
      launchOneByOnePractice();
    }

    function startAllLessonsPractice() {
      selectedPracticeParts = new Set(STUDY_PARTS.map(part => part.id));
      selectedQuestionCount = "all";
      selectedQuestionOrder = "interleaved";
      questionConfidence = {};
      switchView("practice");
      launchOneByOnePractice();
    }

    function formatSeconds(sec) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return m + "m " + String(s).padStart(2, "0") + "s";
    }

    function renderPracticeStep3() {
      const total = activeQuizQuestions.length;
      const q = activeQuizQuestions[currentQuizIdx];
      const existingAns = userQuizAnswers[currentQuizIdx];
      const confidence = questionConfidence[currentQuizIdx] || "confident";
      const pct = Math.round(((currentQuizIdx + 1) / total) * 100);
      document.getElementById("view-practice").dataset.step = "3";

      setKhoaStepBadge("Q " + (currentQuizIdx + 1) + " OF " + total);

      if (!existingAns) {
        updateCompanionBubble(
          "khoa",
          "Question " + (currentQuizIdx + 1) + " of " + total + " (" + q.partLabel + "): Read carefully and pick the sharpest " + escapeCardText(activeCourse.courseMeta.courseCode) + " answer!"
        );
      } else if (existingAns.isCorrect) {
        updateCompanionBubble(
          "khoa",
          "Spot on! Great job on Question " + (currentQuizIdx + 1) + ". Review the takeaway below, then move on to the next question."
        );
      } else {
        updateCompanionBubble(
          "khoa",
          "Good learning moment on Question " + (currentQuizIdx + 1) + "! Check the highlighted explanation so you nail it on exam day."
        );
      }

      let answerAreaHTML = "";
      if (q.type === "mcq" || q.type === "tf") {
        const letters = ["A", "B", "C", "D"];
        answerAreaHTML = q.options.map((opt, idx) => {
          let cls = "";
          if (existingAns) {
            if (idx === q.answer) cls = "correct";
            else if (idx === existingAns.value && !existingAns.isCorrect) cls = "wrong";
          }
          return [
            '<button type="button" class="option-btn ' + cls + '" ' + (existingAns ? "disabled" : "") + ' onclick="submitOptionAnswer(' + idx + ', event)">',
            '  <span class="option-letter">' + letters[idx] + '</span>',
            '  <span>' + opt + '</span>',
            '</button>'
          ].join("");
        }).join("");
      } else {
        answerAreaHTML = [
          '<form onsubmit="event.preventDefault(); submitFitbAnswer(event);" style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0;">',
          '  <input type="text" id="fitb-input" class="nb-input" style="max-width:340px;" placeholder="Type your answer..." value="' + (existingAns ? existingAns.value : "") + '" ' + (existingAns ? "disabled" : "") + ' autocomplete="off" />',
          !existingAns ? '<button type="submit" class="btn btn-cyan">Submit Answer</button>' : '',
          '</form>'
        ].join("");
      }

      const typeLabel = q.type === "mcq" ? "Multiple Choice" : (q.type === "tf" ? "True / False" : "Fill in the Blank");
      const feedbackTitle = existingAns
        ? (existingAns.isCorrect
            ? "Correct!"
            : "Incorrect — Correct Answer: " + (q.type === "fitb" ? q.displayAnswer : q.options[q.answer]))
        : "";

      document.getElementById("practice-wizard-body").innerHTML = [
        '<div>',
        renderPracticeStepper(3),
        '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">',
        '    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">',
        '      <span class="course-code-tag" style="background:var(--pink);color:var(--white);font-size:0.8rem;padding:3px 10px;">Question ' + (currentQuizIdx + 1) + ' of ' + total + '</span>',
        '      <span class="course-code-tag">' + q.partLabel + '</span>',
        '      <span class="course-code-tag" style="background:var(--purple-soft);">' + typeLabel + '</span>',
        '    </div>',
        '    <span class="course-code-tag" id="quiz-live-timer">⏱ ' + formatSeconds(quizElapsedSec) + '</span>',
        '  </div>',
        '  <div class="mastery-track" style="height:10px;margin-bottom:14px;">',
        '    <div class="mastery-fill" style="width:' + pct + '%;background:var(--pink);"></div>',
        '  </div>',
        '  <h2 style="font-size:1.15rem;font-weight:800;line-height:1.35;margin-bottom:12px;">' + q.prompt + '</h2>',
        '  <div class="quiz-confidence-toggle" role="group" aria-label="How confident are you in your answer?">',
        '    <span class="quiz-confidence-label">Confidence <kbd>C</kbd></span>',
        '    <button type="button" class="confidence-choice ' + (confidence === "unsure" ? "active" : "") + '" aria-pressed="' + String(confidence === "unsure") + '" ' + (existingAns ? "disabled" : "") + ' onclick="setQuizConfidence(\'unsure\')">🤔 Unsure</button>',
        '    <button type="button" class="confidence-choice ' + (confidence === "confident" ? "active" : "") + '" aria-pressed="' + String(confidence === "confident") + '" ' + (existingAns ? "disabled" : "") + ' onclick="setQuizConfidence(\'confident\')">🎯 Confident</button>',
        '  </div>',
        '  <div>' + answerAreaHTML + '</div>',
        existingAns ? [
          '<div class="alert ' + (existingAns.isCorrect ? "alert-green" : "alert-red") + '" style="margin-top:8px;">',
          '  <span>' + (existingAns.isCorrect ? "✓" : "✕") + '</span>',
          '  <div>',
          '    <div style="margin-bottom:2px;">' + feedbackTitle + '</div>',
          '    <div style="font-weight:600;font-size:0.85rem;line-height:1.4;">' + q.explanation + '</div>',
          '  </div>',
          '</div>'
        ].join("") : "",
        '</div>',
        '<div class="wizard-step-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:14px;border-top:3px solid var(--black);flex-wrap:wrap;gap:10px;">',
        '  <button type="button" class="btn btn-white btn-sm" ' + (currentQuizIdx === 0 ? "disabled" : "") + ' onclick="goQuizQuestion(' + (currentQuizIdx - 1) + ')">← Previous Q</button>',
        '  <button type="button" class="btn btn-sm" onclick="openPracticeWizard(1)">Change Setup</button>',
        currentQuizIdx < total - 1
          ? '<button type="button" class="btn btn-lime btn-sm" ' + (!existingAns ? "disabled" : "") + ' onclick="goQuizQuestion(' + (currentQuizIdx + 1) + ')">Next Question →</button>'
          : '<button type="button" class="btn btn-pink btn-sm" ' + (!existingAns ? "disabled" : "") + ' onclick="finishPracticeSession()">Finish &amp; Results ★</button>',
        '</div>'
      ].join("");

      if (q.type === "fitb" && !existingAns) {
        const inp = document.getElementById("fitb-input");
        if (inp) inp.focus();
      }
      if (!existingAns) setPracticeCoachState("thinking");
    }

    function setQuizConfidence(confidence) {
      if (userQuizAnswers[currentQuizIdx]) return;
      questionConfidence[currentQuizIdx] = confidence === "unsure" ? "unsure" : "confident";
      document.querySelectorAll(".confidence-choice").forEach(button => {
        const active = button.textContent.includes(confidence === "unsure" ? "Unsure" : "Confident");
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
    }

    function submitOptionAnswer(optionIdx, ev) {
      if (userQuizAnswers[currentQuizIdx]) return;
      const q = activeQuizQuestions[currentQuizIdx];
      const isCorrect = optionIdx === q.answer;
      userQuizAnswers[currentQuizIdx] = { value: optionIdx, isCorrect, confidence: questionConfidence[currentQuizIdx] || "confident" };
      correctAnswerStreak = isCorrect ? correctAnswerStreak + 1 : 0;
      renderPracticeStep3();
      reactPracticeAnswer({ isCorrect, confidence: userQuizAnswers[currentQuizIdx].confidence, streak: correctAnswerStreak, clue: (q.explanation || "Review the distinction between the related concepts.").split(/[.!?]/, 1)[0] });
    }

    function submitFitbAnswer(ev) {
      if (userQuizAnswers[currentQuizIdx]) return;
      const inputEl = document.getElementById("fitb-input");
      const raw = (inputEl && inputEl.value ? inputEl.value : "").trim();
      if (!raw) return;
      const q = activeQuizQuestions[currentQuizIdx];
      const normalized = raw.toLowerCase().replace(/\s+/g, "");
      const isCorrect = q.acceptableAnswers.some(a => a.toLowerCase().replace(/\s+/g, "") === normalized);
      userQuizAnswers[currentQuizIdx] = { value: raw, isCorrect, confidence: questionConfidence[currentQuizIdx] || "confident" };
      correctAnswerStreak = isCorrect ? correctAnswerStreak + 1 : 0;
      renderPracticeStep3();
      reactPracticeAnswer({ isCorrect, confidence: userQuizAnswers[currentQuizIdx].confidence, streak: correctAnswerStreak, clue: (q.explanation || "Review the distinction between the related concepts.").split(/[.!?]/, 1)[0] });
    }

    function goQuizQuestion(idx) {
      currentQuizIdx = Math.max(0, Math.min(idx, activeQuizQuestions.length - 1));
      renderPracticeStep3();
    }

    function finishPracticeSession() {
      clearInterval(quizTimerHandle);
      setKhoaStepBadge("RESULTS");
      const total = activeQuizQuestions.length;
      const correctCount = Object.values(userQuizAnswers).filter(a => a.isCorrect).length;
      const scorePct = Math.round((correctCount / total) * 100);
      const calibrationPct = calculateCalibrationPct(userQuizAnswers);
      const durationStr = formatSeconds(quizElapsedSec);

      const chapterSummary = selectedPracticeParts.size === STUDY_PARTS.length
        ? "All 6 Parts"
        : STUDY_PARTS.filter(p => selectedPracticeParts.has(p.id)).map(p => "Part " + p.id).join(", ");

      const now = new Date();
      const dateStr = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");

      scoreHistory.unshift({
        date: dateStr,
        chapters: chapterSummary,
        scorePct,
        correct: correctCount + " / " + total,
        duration: durationStr,
        calibrationPct
      });
      saveScoreHistory(scoreHistory);
      const reviewGapDays = scorePct < 70 ? 1 : scorePct < 90 ? 3 : 7;
      const nextReview = new Date(); nextReview.setDate(nextReview.getDate() + reviewGapDays);
      window.dispatchEvent(new CustomEvent('cognoscenti:practice-finished', {detail:{course:activeCourse,session:{chapters_label:chapterSummary,score_pct:scorePct,calibration_pct:calibrationPct,correct_count:correctCount,total_count:total,duration_sec:quizElapsedSec,missed_question_ids:activeQuizQuestions.filter((q,idx)=>!userQuizAnswers[idx]?.isCorrect).map(q=>q.id),next_review_at:nextReview.toISOString(),answers:activeQuizQuestions.map((q,idx)=>({question_id:q.id,answer:userQuizAnswers[idx]||null}))}}}));

      activeQuizQuestions.forEach((question, idx) => {
        const answer = userQuizAnswers[idx];
        if (!answer) return;
        const key = String(question.partId);
        const record = partProgressData.byPart[key] || { attempted: 0, correct: 0, lastReviewed: "" };
        record.attempted += 1;
        if (answer.isCorrect) record.correct += 1;
        record.lastReviewed = dateStr;
        partProgressData.byPart[key] = record;
      });
      const partQuestionGroups = new Map();
      activeQuizQuestions.forEach((question, idx) => {
        const group = partQuestionGroups.get(String(question.partId)) || { attempted: 0, correct: 0 };
        group.attempted += 1;
        if (userQuizAnswers[idx]?.isCorrect) group.correct += 1;
        partQuestionGroups.set(String(question.partId), group);
      });
      partQuestionGroups.forEach((group, partId) => {
        const accuracy = group.correct / group.attempted;
        recordPartReview({ courseId: activeCourse.id, partId, accuracy });
      });
      partProgressData.completed = Array.from(completedParts);
      savePartProgressData();

      renderSubjectCardMeta();
      const newMastery = computeOverallMastery();

      updateCompanionBubble(
        "khoa",
        scorePct >= 80
          ? "Awesome run—" + scorePct + "% (" + correctCount + "/" + total + ")! Your overall Subject Mastery is now " + newMastery + "%."
          : "Session complete: " + scorePct + "% (" + correctCount + "/" + total + "). Review missed parts in Study Cards to push mastery past " + newMastery + "%!"
      );
      setPracticeCoachState(scorePct >= 70 ? "celebrate" : "encourage");

      const bodyEl = document.getElementById("practice-wizard-body");
      const escapeHTML = value => String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      }[char]));
      const missedQuestions = activeQuizQuestions.filter((q, idx) => !userQuizAnswers[idx] || !userQuizAnswers[idx].isCorrect);
      const reviewItems = activeQuizQuestions.map((q, idx) => {
        const answer = userQuizAnswers[idx];
        const isCorrect = Boolean(answer && answer.isCorrect);
        const blindSpot = Boolean(answer && answer.confidence === "confident" && !isCorrect);
        const selectedAnswer = answer
          ? (q.type === "fitb" ? answer.value : q.options[answer.value])
          : "No answer submitted";
        const correctAnswer = q.type === "fitb" ? q.acceptableAnswers[0] : q.options[q.answer];
        return [
          '<article class="question-review-item' + (blindSpot ? ' calibration-blind-spot' : '') + '" style="padding:12px 14px;border-bottom:2px solid var(--ink);">',
          '  <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px;">',
          '    <strong>Question ' + (idx + 1) + '</strong>',
          '    <span class="nb-badge ' + (isCorrect ? "badge-lime" : "badge-pink") + '">' + (isCorrect ? "✓ Correct" : "✕ Missed") + '</span>',
          '  </div>',
          '  <p style="font-weight:800;margin:0 0 6px;">' + escapeHTML(q.prompt) + '</p>',
          '  <p style="margin:0 0 4px;"><strong>Your answer:</strong> ' + escapeHTML(selectedAnswer) + '</p>',
          '  <p style="margin:0 0 4px;"><strong>Confidence:</strong> ' + (answer?.confidence === "unsure" ? "Unsure" : "Confident") + (blindSpot ? ' · <strong>High-Confidence Blind Spot</strong>' : '') + '</p>',
          isCorrect ? "" : '<p style="margin:0 0 4px;"><strong>Correct answer:</strong> ' + escapeHTML(correctAnswer) + '</p>',
          '  <p style="margin:6px 0 0;color:var(--muted);"><strong>Explanation:</strong> ' + escapeHTML(q.explanation) + '</p>',
          '</article>'
        ].join("");
      }).join("");
      bodyEl.innerHTML = [
        '<div style="text-align:center;margin-bottom:14px;">',
        '  <span class="hero-kicker" style="margin-bottom:8px;">PRACTICE COMPLETE</span>',
        '  <h2 style="font-size:1.55rem;font-weight:800;">Session Results — ' + escapeCardText(activeCourse.courseMeta.title + ' (' + activeCourse.courseMeta.courseCode + ')') + '</h2>',
        '</div>',
        '<div class="stats-grid">',
        '  <div class="stat-card stat-lime"><div class="stat-label">Final Score</div><div class="stat-value">' + scorePct + '%</div></div>',
        '  <div class="stat-card stat-pink"><div class="stat-label">Correct Answers</div><div class="stat-value">' + correctCount + ' / ' + total + '</div></div>',
        '  <div class="stat-card stat-cyan"><div class="stat-label">Time Taken</div><div class="stat-value">' + durationStr + '</div></div>',
        '  <div class="stat-card stat-yellow"><div class="stat-label">Subject Mastery</div><div class="stat-value">' + newMastery + '%</div></div>',
        '  <div class="stat-card stat-cyan"><div class="stat-label">Calibration Accuracy</div><div class="stat-value">' + calibrationPct + '%</div></div>',
        '</div>',
        '<section aria-label="Question by question review" tabindex="0" style="max-height:270px;overflow-y:auto;text-align:left;margin-top:16px;border:3px solid var(--ink);border-radius:14px;background:var(--white);">',
        '  <h3 style="position:sticky;top:0;padding:10px 14px;background:var(--yellow);border-bottom:2px solid var(--ink);font-size:1rem;">Question review</h3>',
        reviewItems,
        '</section>',
        missedQuestions.length ? '<div style="text-align:center;margin-top:12px;"><button type="button" class="btn btn-cyan" onclick="retryMissedQuestions()">Retry Missed Questions (' + missedQuestions.length + ')</button></div>' : '',
        '<div class="wizard-step-footer" style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:16px;">',
        window.isSubjectLessonFlow?.() ? '  <button type="button" class="subject-flow-back" onclick="returnToSubjectLessons()">← All Lessons</button>' : '',
        '  <button type="button" class="btn btn-lime" onclick="openPracticeWizard(1)">Practice Again</button>',
        '  <button type="button" class="btn btn-yellow" onclick="switchView(\'history\')">View Score History</button>',
        '  <button type="button" class="btn btn-white" onclick="switchView(\'subjects\')">Back to Subjects</button>',
        '</div>'
      ].join("");

      if (scorePct >= 75) {
        const rect = bodyEl.getBoundingClientRect();
        spawnSparkleBurst(rect.left + rect.width / 2, rect.top + 80, 22);
      }
    }

    function retryMissedQuestions() {
      const missed = activeQuizQuestions.filter((question, idx) => !userQuizAnswers[idx] || !userQuizAnswers[idx].isCorrect);
      if (!missed.length) return;
      activeQuizQuestions = missed;
      selectedPracticeParts = new Set(missed.map(question => question.partId));
      currentQuizIdx = 0;
      userQuizAnswers = {};
      questionConfidence = {};
      correctAnswerStreak = 0;
      quizStartTime = Date.now();
      quizElapsedSec = 0;
      clearInterval(quizTimerHandle);
      quizTimerHandle = setInterval(() => {
        quizElapsedSec = Math.floor((Date.now() - quizStartTime) / 1000);
        const timerEl = document.getElementById("quiz-live-timer");
        if (timerEl) timerEl.textContent = "⏱ " + formatSeconds(quizElapsedSec);
      }, 1000);
      renderPracticeStep3();
    }

    /* =====================================================================
       9. VIEW 4: SCORE HISTORY (FIXED CHARACTER: PROF. LAN)
       ===================================================================== */
    function renderScoreHistory() {
      const totalSessions = scoreHistory.length;
      const avgScore = totalSessions
        ? Math.round(scoreHistory.reduce((acc, s) => acc + s.scorePct, 0) / totalSessions)
        : 0;
      const bestScore = totalSessions ? Math.max(...scoreHistory.map(s => s.scorePct)) : 0;
      const mastery = computeOverallMastery();
      const learningMetrics = getHistoryLearningMetrics({ courseId: activeCourse.id, parts: STUDY_PARTS, sessions: scoreHistory });

      updateCompanionBubble(
        "lan",
        mastery >= 80
          ? "Outstanding trajectory! You are at " + mastery + "% mastery with a " + bestScore + "% top score across " + completedParts.size + "/6 parts."
          : "You are at " + mastery + "% overall mastery (" + completedParts.size + "/6 parts done, " + bestScore + "% best score). Keep building your streak!"
      );

      document.getElementById("history-stats-grid").innerHTML = [
        '<div class="stat-card stat-lime"><div class="stat-label">Overall Mastery</div><div class="stat-value">' + mastery + '%</div></div>',
        '<div class="stat-card stat-pink"><div class="stat-label">Best Quiz Score</div><div class="stat-value">' + bestScore + '%</div></div>',
        '<div class="stat-card stat-cyan"><div class="stat-label">Average Score</div><div class="stat-value">' + avgScore + '%</div></div>',
        '<div class="stat-card stat-yellow"><div class="stat-label">Parts Completed</div><div class="stat-value">' + completedParts.size + ' / ' + STUDY_PARTS.length + '</div></div>',
        '<div class="stat-card stat-lime"><div class="stat-label">Memory Retrievability</div><div class="stat-value">' + learningMetrics.memoryRetrievabilityPct + '%</div></div>',
        '<div class="stat-card stat-pink"><div class="stat-label">Confidence Calibration</div><div class="stat-value">' + learningMetrics.calibrationPct + '%</div></div>'
      ].join("");

      const today = new Date();
      const masteryCards = STUDY_PARTS.map(part => {
        const record = partProgressData.byPart[String(part.id)] || { attempted: 0, correct: 0, lastReviewed: "" };
        const accuracy = record.attempted ? Math.round(record.correct / record.attempted * 100) : null;
        const fsrsRecord = loadPartReviews()[`${activeCourse.id}:${part.id}`];
        const nextReview = fsrsRecord?.nextReviewAt ? new Date(fsrsRecord.nextReviewAt) : null;
        const reviewDate = nextReview
          ? nextReview.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
          : "After first review";
        const retrievability = Math.round(calculateRetrievability(fsrsRecord) * 100);
        const status = completedParts.has(part.id) ? "Complete" : (record.attempted ? "In progress" : "Not started");
        return '<article class="mastery-review-card"><h3>Part ' + part.id + '</h3>' +
          '<p>' + escapeCardText(part.shortTitle) + '</p>' +
          '<dl><div><dt>Practice accuracy</dt><dd>' + (accuracy === null ? "Not practiced" : accuracy + "% (" + record.correct + "/" + record.attempted + ")") + '</dd></div>' +
          '<div><dt>Study status</dt><dd>' + status + '</dd></div>' +
          '<div><dt>Retrievability</dt><dd>' + retrievability + '%</dd></div>' +
          '<div><dt>Next review</dt><dd>' + reviewDate + (nextReview && nextReview <= today ? ' · Due today' : '') + '</dd></div></dl></article>';
      }).join("");
      document.getElementById("history-table-container").innerHTML = [
        '<section class="mastery-review-section" aria-labelledby="mastery-review-title">',
        '  <h2 id="mastery-review-title">Chapter Mastery &amp; Spaced Review Schedule</h2>',
        '  <div class="mastery-review-grid">' + masteryCards + '</div>',
        '</section>',
        '<div class="nb-table-wrap">',
        '  <table class="nb-table">',
        '    <thead><tr><th>Date</th><th>Subject</th><th>Chapters Covered</th><th>Score</th><th>Calibration</th><th>Correct</th><th>Duration</th></tr></thead>',
        '    <tbody>',
        scoreHistory.map(row =>
          '<tr>' +
          '  <td>' + row.date + '</td>' +
          '  <td><strong>' + escapeCardText(activeCourse.courseMeta.title + ' (' + activeCourse.courseMeta.courseCode + ')') + '</strong></td>' +
          '  <td>' + row.chapters + '</td>' +
          '  <td><span class="nb-badge ' + (row.scorePct >= 75 ? "badge-lime" : "badge-yellow") + '">' + row.scorePct + '%</span></td>' +
          '  <td>' + (Number.isFinite(row.calibrationPct) ? row.calibrationPct + '%' : '—') + '</td>' +
          '  <td>' + row.correct + '</td>' +
          '  <td>' + row.duration + '</td>' +
          '</tr>'
        ).join(""),
        '    </tbody>',
        '  </table>',
        '</div>'
      ].join("");
    }

    function refreshCloudLearningState() {
      flashcardConfidence = loadFlashcardConfidence();
      partProgressData = loadPartProgressData();
      partProgressData.byPart = partProgressData.byPart && typeof partProgressData.byPart === "object" ? partProgressData.byPart : {};
      partProgressData.completed = Array.isArray(partProgressData.completed) ? partProgressData.completed : [];
      completedParts = new Set(partProgressData.completed);
      scoreHistory = loadScoreHistory();
      renderSubjectCardMeta();
      if (activeView === "history") renderScoreHistory();
    }

    /* =====================================================================
       10. KEYBOARD & TOUCH SWIPE NAVIGATION + INITIALIZATION
       ===================================================================== */
    document.addEventListener("keydown", e => {
      const tag = (e.target && e.target.tagName) || "";
      const focusedNonConfidenceButton = tag === "BUTTON" && !(e.target.closest && e.target.closest(".confidence-choice"));
      if (activeView === "practice" && document.getElementById("view-practice")?.dataset.step === "3" && e.key.toLowerCase() === "c" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag) && !focusedNonConfidenceButton && !userQuizAnswers[currentQuizIdx]) {
        e.preventDefault();
        setQuizConfidence((questionConfidence[currentQuizIdx] || "confident") === "confident" ? "unsure" : "confident");
        return;
      }
      if (activeView !== "study") return;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.target.closest && e.target.closest(".speech-bubble") && (e.key === "ArrowUp" || e.key === "ArrowDown" || e.code === "Space")) return;
      if (e.key === "ArrowRight") nextCard();
      if (e.key === "ArrowLeft") prevCard();
      if (e.code === "Space" && e.target.closest && e.target.closest(".flashcard-perspective")) return;
      if (e.code === "Space" && tag !== "BUTTON" && STUDY_PARTS[activePartIdx].cards[activeCardIdx].flashcard) {
        e.preventDefault();
        toggleFlashcard();
      }
    });

    const studyShell = document.getElementById("study-shell");
    if (studyShell) {
      studyShell.addEventListener("touchstart", e => {
        if (e.touches && e.touches.length === 1) touchStartX = e.touches[0].clientX;
      }, { passive: true });
      studyShell.addEventListener("touchend", e => {
        if (touchStartX === null || !e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(dx) > 55) {
          if (dx < 0) nextCard();
          else prevCard();
        }
      }, { passive: true });
    }

    function setCurrentCourse(input) {
      const course = setCourseData(input); if (!course.studyParts.length) throw new Error('Course has no study parts.');
      activeCourse = course; activeSubjectId = String(course.id || course.courseMeta.courseCode); STUDY_PARTS = course.studyParts; QUESTIONS_BANK = course.questionsBank;
      KHOA_TIPS = course.coachTips.length ? course.coachTips : HRM_KHOA_TIPS; activePartIdx = 0; activeCardIdx = 0; flashcardFlipped = false;
      FLASHCARD_CONFIDENCE_KEY = 'cognoscenti_cards_' + activeSubjectId; PART_PROGRESS_STORAGE_KEY = 'cognoscenti_parts_' + activeSubjectId;
      flashcardConfidence = loadFlashcardConfidence(); partProgressData = loadPartProgressData(); partProgressData.byPart = partProgressData.byPart || {}; partProgressData.completed = Array.isArray(partProgressData.completed) ? partProgressData.completed : [];
      completedParts = new Set(partProgressData.completed); selectedPracticeParts = new Set(STUDY_PARTS.map(part => part.id)); scoreHistory = loadScoreHistory();
      const badge = document.getElementById('badge-course'); if (badge) badge.textContent = course.courseMeta.courseCode || 'COURSE';
      renderSubjectCardMeta(); renderStudyCard(false, false); window.dispatchEvent(new CustomEvent('cognoscenti:course', {detail:course})); return course;
    }
    const loginForm = document.getElementById("login-form");
    const loginNameField = document.getElementById("login-name-field");
    let loginMode = "login";
    function setLoginMode(mode) {
      loginMode = mode;
      const registering = mode === "register";
      loginNameField.hidden = !registering;
      document.getElementById("login-name").required = registering;
      document.getElementById("login-heading").innerHTML = registering ? 'Create your <span>Cognoscenti account</span>' : 'Welcome to <span>Cognoscenti</span>';
      document.getElementById("login-subtitle").textContent = registering ? "Create an account to sync your courses and learning progress." : "Study Job Analysis one focused lesson part at a time. Review with active recall, then check your understanding with practice.";
      document.getElementById("login-submit").textContent = registering ? "Create account →" : "Start studying →";
      document.querySelectorAll("[data-login-mode]").forEach(tab => {
        const active = tab.dataset.loginMode === mode;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
    }
    function enterStudySpace(name, remember) {
      const displayName = (name || "Alex Student").trim();
      document.getElementById("logged-user-name").textContent = displayName;
      document.body.classList.add("is-authenticated");
      if (remember) localStorage.setItem("cognoscenti-local-profile", displayName);
      else localStorage.removeItem("cognoscenti-local-profile");
      switchView("subjects");
    }
    function quickDemoLogin() {
      document.getElementById("login-email").value = "alex.student@cognoscenti.ai";
      document.getElementById("login-password").value = "study-demo";
      document.getElementById("remember-session").checked = true;
      enterStudySpace("Alex Student", true);
    }
    function signOut() {
      localStorage.removeItem("cognoscenti-local-profile");
      document.body.classList.remove("is-authenticated");
      document.querySelectorAll(".view-panel").forEach(panel => panel.classList.remove("active"));
      document.getElementById("view-login").classList.add("active");
      activeView = "login";
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    document.querySelectorAll("[data-login-mode]").forEach(tab => tab.addEventListener("click", () => setLoginMode(tab.dataset.loginMode)));
    document.getElementById("demo-login-top").addEventListener("click", quickDemoLogin);
    document.getElementById("use-demo").addEventListener("click", quickDemoLogin);
    document.getElementById("use-demo-secondary")?.addEventListener("click", quickDemoLogin);
    loginForm.addEventListener("submit", event => {
      event.preventDefault();
      const name = loginMode === "register" ? document.getElementById("login-name").value : document.getElementById("login-email").value.split("@")[0];
      enterStudySpace(name, document.getElementById("remember-session").checked);
    });
    const savedProfile = localStorage.getItem("cognoscenti-local-profile");
    if (savedProfile) enterStudySpace(savedProfile, true);
    renderSubjectCardMeta();
  
Object.assign(window, { loadFlashcardConfidence, rateFlashcardConfidence, loadPartProgressData, savePartProgressData, loadScoreHistory, saveScoreHistory, spawnSparkleBurst, clearInstructorActionTimers, streamSpeechText, switchView, computeOverallMastery, getSubjectTrackStart, renderSubjectCardMeta, setSubjectFilter, filterSubjects, startStepStudy, startDueReview, startPracticeForPart, startAllLessonsPractice, interactCompanion, updateCompanionBubble, jumpToPart, jumpToCard, prevCard, nextCard, toggleCurrentPartComplete, toggleFlashcard, recalcMps, escapeCardText, renderFlashcardMarkup, renderCardBody, renderStudyCard, openPracticeWizard, setKhoaStepBadge, getPoolForSelectedChapters, renderPracticeStepper, renderPracticeStep1, togglePracticeChapter, toggleAllPracticeChapters, renderPracticeStep2, chooseQuestionCount, setQuestionOrder, launchOneByOnePractice, formatSeconds, renderPracticeStep3, setQuizConfidence, submitOptionAnswer, submitFitbAnswer, goQuizQuestion, finishPracticeSession, retryMissedQuestions, renderScoreHistory, refreshCloudLearningState, setCurrentCourse, setLoginMode, enterStudySpace, quickDemoLogin, signOut });
Object.defineProperty(window, 'activePartIdx', { configurable:true, get:()=>activePartIdx, set:value=>{activePartIdx=value} });
Object.defineProperty(window, 'activeCardIdx', { configurable:true, get:()=>activeCardIdx, set:value=>{activeCardIdx=value} });
window.setCurrentCourse=setCurrentCourse;
window.Cognoscenti={supabase,setCurrentCourse,get activeCourse(){return activeCourse},get activeView(){return activeView},isPartComplete:id=>completedParts.has(id),getFlashcardConfidence:id=>flashcardConfidence[id]||{}};

# UX Rules

Permanent UX foundation for Cognoscenti. Apply these rules to every view, lesson, and future course.

## Usability foundations

- **Nielsen Norman Group’s 10 Usability Heuristics:** show status; use learner language; preserve user control; keep patterns consistent; prevent errors; favor recognition; support efficient interaction; keep interfaces focused; help recover from errors; provide concise help.
- Keep **one primary focal action per view**. Keep secondary actions in headers or action rows; never float buttons over character art.
- Give controls visible focus, clear names, and predictable feedback. Support keyboard and touch use.
- Apply **Fitts’s Law**: keep touch targets at least **44 × 44 px**, exceeding WCAG 2.2 AA’s minimum target-size requirement where practicable, and place frequent actions within easy reach.
- Keep content fully readable. Long speech, card, and modal content must remain available in scrollable containers; never use line clamping or hidden overflow that clips text mid-sentence.

## Accessibility and keyboard parity

- Follow W3C WCAG 2.2 and WAI-ARIA Authoring Practices (APG). Prefer native HTML controls; use custom roles only when needed.
- Custom checkbox controls use `role="checkbox"`, accurate `aria-checked` (`true`, `false`, or `mixed`), and `tabindex="0"`. `Enter` and `Space` activate them, with default scrolling prevented for `Space`.
- Custom button controls use `role="button"`, `tabindex="0"`, a clear accessible name, and both `Enter` and `Space` activation. Keep `aria-pressed` synchronized for toggle controls.
- Keep `ArrowLeft` / `ArrowRight` card navigation and `Space` flashcard flipping available without intercepting keys while a form field or button is focused.
- Give illustrations meaningful alternative text when informative; mark purely decorative imagery hidden from assistive technology.

## Learning and memory

- **Sweller’s Cognitive Load Theory:** group related ideas, remove decorative noise, and keep prose readable (`max-width: 62ch`, `line-height: 1.65`). Keep instructor tips concise, but always show the full message in a scrollable bubble.
- **Mayer’s Signaling Principle:** emphasize only 2–3 atomic terms per study card. Use highlights to direct attention to essential concepts.
- **SuperMemo’s 20 Rules:** favor one clear, answerable idea per prompt; use active recall, meaningful context, and feedback; break complex material into small, coherent items. Do not bundle unrelated facts into one card.
- Every practice result pairs score with question-by-question remediation: learner answer, correct answer when missed, and explanation. Let learners retry only missed questions.
- Show per-part mastery and completion status. Schedule next review using the project’s simple FSRS-style intervals: **+1 day** below 70%, **+3 days** from 70% through 89%, and **+7 days** at 90% or higher. Label these as recommendations, not guaranteed forgetting-curve predictions.
- Let learners rate flashcard confidence and persist ratings per card and part.
- Apply Bjork’s Desirable Difficulties through brief retrieval before revealing model answers; keep the effort answerable and follow it with corrective feedback.
- **Metacognitive calibration (Hacker et al.):** record confidence at the same time as each practice answer. Count Confident + Correct and Unsure + Missed as calibrated responses; surface Confident + Missed as High-Confidence Blind Spots for targeted remediation.
- **Interleaved practice (Rohrer & Agarwal):** offer interleaving as a recommended option. Round-robin questions across selected parts while preserving order within each part, so learners must discriminate between related frameworks.
- **FSRS-inspired review:** track part stability, difficulty, last review, and next review. Make due parts visible on Subjects, let one action start a due review, and show memory retrievability and calibration in History. Label retrievability as an estimate.

## Structured lesson content

Prefer JSON-like `card.blocks` for new lessons. Supported block types:

- `definition`: `{ type: "definition", title, text }`
- `grid`: `{ type: "grid", items: [{ title, text }] }`
- `table`: `{ type: "table", headers, rows }`
- `flashcard`: `{ type: "flashcard", q, a }`

Keep `card.html` as a compatibility fallback for existing lessons while moving new authoring toward structured blocks.


## Zero-Page-Scroll Viewport Budget (`100dvh`)

- On desktop viewports (`>= 881px`), keep the active view within `calc(100dvh - 64px)` and prevent outer document scrolling. Only inner card content, wizard panels, and data tables may scroll using `overflow-y: auto`.
- Keep mobile and tablet layouts (`<= 880px`) in natural vertical document flow.
- Use a fixed-frame App-Shell: compact top navigation, active view filling the remaining viewport, and bounded inner scroll regions. Reserve the same vertical space for repeated controls.

## Fixed Control Coordinates (Fitts’s Law) & Calm Transitions

- Keep primary navigation and `Previous` / `Next` stepper footers pinned at the same Y-coordinate across cards and wizard steps. Consistent positions reduce reach and visual-search costs under Fitts’s Law.
- Avoid horizontal motion beyond `8px` for routine transitions. Keep step changes calm and short; do not replay character entry/bounce on routine card changes. Reserve character motion for deliberate part changes or explicit taps.
- Apply Jakob’s Law: preserve familiar navigation and action placement across views and steps.
- Apply Wickens’ Multiple Resource Theory: avoid competing motion and visual changes while learners read; stabilize counters and controls so attention stays on lesson content.

## Shadow & Surface Restraint

- Apply Gestalt Common Region to group related controls, and Hick’s Law to keep each choice set clear and scannable.
- Reserve hard Neo-Brutalist offset shadows (`3px 3px 0 #020202`) for primary buttons, active tabs, and selected tiles. Keep unselected list and grid items flat: `2.5px solid #020202`, `box-shadow: none`, and `background: var(--canvas)`. Avoid stacked-box clutter.
- In `100dvh` split layouts, companion illustrations must scale dynamically with `flex: 1; min-height: 0; object-fit: contain;` so characters stay fully inside the frame.
- Use Sweller’s Cognitive Load Theory to limit competing visual containers. Follow NN/g Visibility of System Status with clear step progress, selection state, and available-question counts. Reuse established `.index-stepper` pattern for multi-step flows.

## Figure-Ground & Background Restraint

- Keep viewport canvas low-contrast: subtle `24px` dot-matrix on `#FAF6E9`, no intersecting ribbons behind content cards, and static corner accents without infinite peripheral pulsing. Preserve easy figure-ground separation for `4px` Neo-Brutalist cards and primary calls to action.
- Restrain pattern contrast and spatial frequency to prevent pattern glare. Apply Wickens’ Multiple Resource Theory: keep peripheral decoration quiet so visual attention stays on learning content and controls.
- Use UEF BizRecall Tutor’s dot-matrix canvas standard consistently across the global canvas and Index surfaces.

## Subject Index Card

- Keep course overview cards to one primary `Open Course` action. Do not duplicate full chapter chip lists or offer Study and Practice directly on the Index card; use the following mode screen to make that choice.
- Present Add Course as the final sibling in the Subject Card grid, using the same header/body/mastery/action skeleton and visual rhythm. Keep slide upload entry inside that card instead of floating a separate action above the grid. Use Gestalt Similarity so the action reads as part of the course collection while its dashed cyan treatment marks it as a creation action.

## Raster Character Integration

- Keep embedded character cutout interiors fully opaque (`alpha = 255`) and backgrounds transparent. Remove detached background spurs and color halos.
- Add a `1.2px` `#020202` ink contour so raster portraits match Neo-Brutalist SVG line weight.

## Articulated Study Companions

- Use preloaded transparent PNG expression sprites inside `.mascot-stage` for interactive study companions. Drive `idle`, `talking`, `thinking`, `happy`, `celebrate`, and `encourage` through `data-state` and CSS motion; fall back to the character’s idle PNG when an expression file is missing.
- Sync `talking` to speech typing and other states to learner actions.
- Honor `prefers-reduced-motion` for every companion animation. Keep gaze cues subtle and directed toward relevant study content.

## PNG Mascot Stage & Affective Feedback

- Give Ms. Mai and Mr. Khoa distinct stage instances, meaningful alternative text, bottom-centered image framing, and a quiet pill ground shadow. Keep images inside their illustration regions with `overflow: hidden`.
- Keep companions calm in `idle` while learners read. Use `talking` during speech typing and `thinking` before recall; reserve happy, celebrate, and encourage for deliberate learner actions.
- Give quiz responses a brief (`100–150ms` onset) emotional response: affirmative for correct answers, celebratory for confident or streaked retrieval, and warm, actionable encouragement for errors. Never shame or mock a learner.
- Support `prefers-reduced-motion`: remove continuous and bouncy transforms while preserving the selected expression image.


## Subject Card Ergonomics

- Subject Cards have natural content height and no internal scrollbars. Keep descriptions to two lines; place course code and course volume together in the header band.
- Give each overview card one primary lime `Open Course` action. Keep the action at least 44px high and move Study/Practice choices to the next mode screen. Do not add redundant chapter chip rows.

## One-Decision-Per-Screen Flow

- Progressive disclosure follows `Subject → Mode (Study | Practice) → Lesson (1..N) → Individual Function`. Each screen presents only the current decision; do not combine lesson selection with the mode choice.
- Subject cards contain a single `Open Course` action. The mode screen offers the two course modes; the lesson screen lists numbered lessons and, in Practice mode only, an optional all-lessons mix.
- Keep clear back actions at each step, preserve the Subjects navigation tab as the active location through mode and lesson selection, and provide a direct path back to all lessons from an individual study or practice session.

## CSS Cascade & Automated Guardrails

- `frontend/` is the only active UI source of truth. Treat `apps/_archive/Cog5.html` as a frozen legacy reference; never edit it.
- Establish cascade order explicitly with `@layer base, layout, components, utilities;`. Keep tokens, layout, and components in their matching layers.
- Every interactive button, filter/part pill, and badge rule that sets `background` or `background-color` must set its foreground `color` in that same CSS rule. Preserve a visible `:focus-visible` indicator whenever a control suppresses its default outline.
- Horizontal filter and pill rows must wrap with `flex-wrap: wrap` and stay within `max-width: 100%`.
- Outer subject cards and their bodies must not create internal vertical scrollbars. Reserve scrolling for intentionally bounded content regions.
- Read these rules before UI changes and run `npm run check` before completing work. The check includes `scripts/check-ui.mjs` and JavaScript syntax checks.
- Use Neo-Brutalist tactile detents consistently: on active press, move buttons `2px` down/right and retain a `2px 2px 0 var(--ink)` shadow. Pair each interactive surface’s background with an explicit foreground color in the same CSS rule.

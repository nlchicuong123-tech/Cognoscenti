import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(here, '../.env') });

const [{ generateJson, getGeminiKeys }, { buildPass1BlueprintPrompt, buildPass2PartPrompt, buildRepairPrompt }, { normalizeCourseDraft }, { CourseContentSchema }] = await Promise.all([
  import('./agent/geminiClient.js'),
  import('./agent/prompts.js'),
  import('./agent/normalizeCourseDraft.js'),
  import('@cognoscenti/shared'),
]);

const lecture = `Business and human resource management rely on job analysis to connect work requirements with fair, effective people practices. Job analysis is a systematic process for collecting and evaluating information about a job: its tasks, responsibilities, working conditions, and the human attributes required for successful performance. It describes the job rather than judging the person currently occupying it. This distinction helps organizations avoid confusing temporary individual performance with the enduring requirements of the role.\n\nA task inventory identifies observable work activities and can record their frequency, importance, and difficulty. Subject matter experts, incumbents, and supervisors can contribute evidence, while multiple sources reduce the risk that one person's perspective dominates. Analysts may use interviews, questionnaires, observation, work diaries, and existing records. The chosen method should fit the job: direct observation can reveal physical workflows, while interviews may be more useful for complex decisions that are difficult to observe.\n\nThe outputs of job analysis often include a job description and a job specification. A description summarizes duties, responsibilities, reporting relationships, and working conditions. A specification identifies the knowledge, skills, abilities, and other characteristics, commonly called KSAOs, needed to perform the work. Requirements should be linked to actual tasks and supported by evidence. A credential or personality preference that is not connected to job performance can create unnecessary barriers and weaken selection fairness.\n\nJob analysis also supports recruitment, selection, training, performance management, compensation, and legal defensibility. For selection, essential tasks and job-related KSAOs help define structured interview questions and work samples. For training, task gaps can be translated into learning objectives. For compensation, the relative contribution and responsibility of work can inform job evaluation. The analysis should be reviewed when technology, regulation, strategy, or work design changes because outdated requirements can mislead later decisions.\n\nA careful process documents its methods, participants, evidence, and decision rules. Analysts should distinguish essential from marginal tasks, validate conclusions with knowledgeable stakeholders, and check for bias in language and sampling. The final record should be clear enough that another reviewer can trace each requirement back to work evidence. Job analysis is therefore both a practical foundation for HR decisions and a governance tool: it makes assumptions visible, improves consistency, and helps organizations explain why a requirement is relevant. It does not guarantee that every later decision is fair, but it gives decision makers a more defensible and transparent basis for action.`;

const keys = getGeminiKeys();
if (!keys.length) {
  console.error('LIVE PIPELINE SMOKE TEST: FAIL — GEMINI_API_KEYS/GEMINI_API_KEY is not configured in backend/.env.');
  process.exit(1);
}

const metrics = [];
const startedAt = Date.now();
try {
  const blueprintPrompt = `${buildPass1BlueprintPrompt('en')}${lecture}\n\nSmoke-test constraint: return exactly 1 or 2 partsOutline entries, with no more than 2.`;
  const blueprint = await generateJson(blueprintPrompt, { onMetrics: (metric) => metrics.push(metric) });
  if (!Array.isArray(blueprint.partsOutline) || !blueprint.partsOutline.length) throw new Error('Pass 1 returned no partsOutline.');

  const outlines = blueprint.partsOutline.slice(0, 2);
  const studyParts = [];
  const questionsBank = [];
  for (let index = 0; index < outlines.length; index += 1) {
    if (index) await new Promise((resolvePromise) => setTimeout(resolvePromise, 2500));
    const partResult = await generateJson(`${buildPass2PartPrompt(outlines[index], 'en')}${lecture}`, { onMetrics: (metric) => metrics.push(metric) });
    studyParts.push(partResult.part || partResult);
    questionsBank.push(...(partResult.questionsBank || partResult.questions || []));
  }

  let draft = normalizeCourseDraft({
    courseMeta: { ...blueprint.courseMeta, sourceFile: 'hrm-business-smoke-test.txt', languageMode: 'en' },
    coachTips: blueprint.coachTips,
    studyParts,
    questionsBank,
  }, { fileName: 'hrm-business-smoke-test.txt' });
  let validation = CourseContentSchema.safeParse(draft);
  if (!validation.success) {
    const issues = validation.error.issues.map(({ path, message, code }) => ({ path, message, code }));
    const repaired = await generateJson(buildRepairPrompt(issues, draft), { onMetrics: (metric) => metrics.push(metric) });
    if (Array.isArray(repaired.patches)) {
      for (const patch of repaired.patches) {
        let target = draft;
        for (const segment of patch.path.slice(0, -1)) target = target?.[segment];
        if (target && typeof target === 'object') target[patch.path.at(-1)] = patch.value;
      }
      draft = normalizeCourseDraft(draft, { fileName: 'hrm-business-smoke-test.txt' });
    } else {
      draft = normalizeCourseDraft(repaired.course || repaired, { fileName: 'hrm-business-smoke-test.txt' });
    }
    validation = CourseContentSchema.safeParse(draft);
  }

  if (!validation.success) {
    const details = validation.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
    console.error(`Model(s): ${[...new Set(metrics.map((metric) => metric.model))].join(', ') || 'unknown'}`);
    console.error(`Latency: ${Date.now() - startedAt} ms total`);
    console.error(`Parts: ${draft.studyParts.length}; Cards: ${draft.studyParts.reduce((sum, part) => sum + (part.cards?.length || 0), 0)}; Questions: ${draft.questionsBank.length}`);
    console.error(`Zod validation: FAIL — ${details}`);
    process.exitCode = 1;
  } else {
    console.log(`Model(s): ${[...new Set(metrics.map((metric) => metric.model))].join(', ')}`);
    console.log(`Latency: ${Date.now() - startedAt} ms total (${metrics.map((metric) => `${metric.model} ${metric.latencyMs} ms`).join('; ')})`);
    console.log(`Parts: ${validation.data.studyParts.length}; Cards: ${validation.data.studyParts.reduce((sum, part) => sum + part.cards.length, 0)}; Questions: ${validation.data.questionsBank.length}`);
    console.log('Zod validation: PASS');
    console.log('Database writes: none');
  }
} catch (error) {
  console.error(`Model(s): ${[...new Set(metrics.map((metric) => metric.model))].join(', ') || 'none'}`);
  console.error(`Latency: ${Date.now() - startedAt} ms total`);
  console.error(`Live pipeline smoke test: FAIL — ${String(error?.message || error).slice(0, 500)}`);
  process.exitCode = 1;
}

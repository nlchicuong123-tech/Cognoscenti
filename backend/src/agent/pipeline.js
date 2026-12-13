import PQueue from 'p-queue';
import { supabaseAdmin } from '../lib/supabaseAdmin.js';
import { hashFile } from '../parsers/hashFile.js';
import { parseSource } from '../parsers/sourceParser.js';
import { CourseContentSchema } from '@cognoscenti/shared';
import { buildPass1BlueprintPrompt, buildPass2PartPrompt, buildRepairPrompt } from './prompts.js';
import { generateJson } from './geminiClient.js';
import { normalizeCourseDraft } from './normalizeCourseDraft.js';

const queue = new PQueue({ concurrency: 1, intervalCap: 8, interval: 60000 });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function applyPatches(draft, patches) {
  const result = structuredClone(draft);
  for (const patch of patches || []) {
    if (!Array.isArray(patch.path) || !patch.path.length) continue;
    let target = result;
    for (const segment of patch.path.slice(0, -1)) target = target?.[segment];
    if (target && typeof target === 'object') target[patch.path.at(-1)] = patch.value;
  }
  return result;
}

async function update(jobId, values) {
  const payload = { ...values };
  if ('progress_percent' in payload) payload.progress_pct = payload.progress_percent;
  const { error } = await supabaseAdmin.from('generation_jobs').update(payload).eq('id', jobId);
  if (error) throw error;
}

export function enqueueSlideJob(jobId) {
  return queue.add(() => runJob(jobId));
}

async function validateWithRepair(draft, fileName, inlineData) {
  let candidate = normalizeCourseDraft(draft, { fileName });
  let parsed = CourseContentSchema.safeParse(candidate);
  if (parsed.success) return parsed;

  const issues = parsed.error.issues.map(({ path, message, code }) => ({ path, message, code }));
  const repaired = await generateJson(buildRepairPrompt(issues, candidate), { inlineData });
  if (Array.isArray(repaired.patches)) candidate = applyPatches(candidate, repaired.patches);
  else candidate = repaired.course || repaired;
  candidate = normalizeCourseDraft(candidate, { fileName });
  parsed = CourseContentSchema.safeParse(candidate);
  if (!parsed.success) {
    const diagnostic = parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
    console.error('[pipeline] schema validation failed after targeted repair:', diagnostic);
    throw new Error(`Generated course failed validation after repair: ${diagnostic.slice(0, 360)}`);
  }
  return parsed;
}

async function runJob(jobId) {
  try {
    const { data: job, error } = await supabaseAdmin.from('generation_jobs').select('*').eq('id', jobId).single();
    if (error) throw error;
    await update(jobId, { status: 'extracting', progress_step: 'extracting', progress_percent: 15, error_message: null });
    const { data: file, error: downloadError } = await supabaseAdmin.storage.from('lecture-slides').download(job.source_path);
    if (downloadError) throw downloadError;
    const buffer = Buffer.from(await file.arrayBuffer());
    const actualHash = hashFile(buffer);
    if (job.source_sha256 && job.source_sha256 !== actualHash) throw new Error('Uploaded file integrity check failed.');

    const { data: cached, error: cacheError } = await supabaseAdmin.from('courses')
      .select('id,content,content_json,source_sha256').eq('owner_id', job.user_id).eq('source_sha256', actualHash).maybeSingle();
    if (cacheError) throw cacheError;
    if (cached) {
      await update(jobId, { status: 'completed', progress_step: 'completed', progress_percent: 100, course_id: cached.id, completed_at: new Date().toISOString() });
      return;
    }

    const isPdf = String(job.file_name || '').toLowerCase().endsWith('.pdf');
    if (isPdf && buffer.byteLength > 20 * 1024 * 1024) throw new Error('PDF files must be 20 MB or smaller.');
    const inlineData = isPdf ? { data: buffer.toString('base64'), mimeType: 'application/pdf' } : undefined;
    const sourceText = await parseSource(buffer, job.file_name);
    const source = `${sourceText ? `${sourceText}\n\n` : ''}${inlineData ? '[The source lecture is also attached as a native PDF. Use it as the closed-context source.]' : ''}`;
    const language = job.language_mode === 'bilingual' ? 'bilingual' : 'en';
    await update(jobId, { status: 'blueprint', progress_step: 'blueprint', progress_percent: 45 });
    const blueprint = await generateJson(buildPass1BlueprintPrompt(language) + source, { inlineData });
    const outlines = blueprint.partsOutline;
    if (!Array.isArray(outlines) || !outlines.length) throw new Error('Blueprint returned no part outlines.');
    const studyParts = [];
    const questionsBank = [];
    for (let index = 0; index < outlines.length; index += 1) {
      if (index) await wait(2500);
      const percent = 55 + Math.floor(((index + 1) / outlines.length) * 35);
      await update(jobId, { status: 'building_parts', progress_step: 'building_parts', progress_percent: percent });
      const partDraft = await generateJson(buildPass2PartPrompt(outlines[index], language) + source, { inlineData });
      studyParts.push(partDraft.part || partDraft);
      questionsBank.push(...(partDraft.questionsBank || partDraft.questions || []));
    }

    await update(jobId, { status: 'validating', progress_step: 'validating', progress_percent: 93 });
    const parsed = await validateWithRepair({
      courseMeta: { ...blueprint.courseMeta, sourceFile: job.file_name, languageMode: language },
      coachTips: blueprint.coachTips,
      studyParts,
      questionsBank,
    }, job.file_name, inlineData);
    const { data: course, error: insertError } = await supabaseAdmin.from('courses').insert({
      owner_id: job.user_id,
      code: `${parsed.data.courseMeta.courseCode}-${job.id}`,
      course_code: parsed.data.courseMeta.courseCode,
      title: parsed.data.courseMeta.title,
      description: parsed.data.courseMeta.description || null,
      emoji: '📘', content: parsed.data, content_json: parsed.data, source_sha256: actualHash,
    }).select('id').single();
    if (insertError) throw insertError;
    await update(jobId, { status: 'completed', progress_step: 'completed', progress_percent: 100, course_id: course.id, completed_at: new Date().toISOString() });
  } catch (error) {
    const safe = String(error?.message || 'Generation failed').replace(/[\r\n\t]+/g, ' ').slice(0, 420);
    try { await update(jobId, { status: 'failed', progress_step: 'failed', error_message: safe, completed_at: new Date().toISOString() }); }
    catch (updateError) { console.error('[pipeline] Could not mark job failed:', updateError.message); }
  }
}

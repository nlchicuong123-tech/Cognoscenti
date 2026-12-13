import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { supabaseAdmin, supabaseAdminEnabled, requireSupabaseAdmin } from './lib/supabaseAdmin.js';
import { verifySupabaseJwt } from './middleware/verifySupabaseJwt.js';
import { hashFile } from './parsers/hashFile.js';
import { enqueueSlideJob } from './agent/pipeline.js';
import { adminAuthRoutes } from './routes/adminAuth.routes.js';

const app = express();
app.disable('x-powered-by');

const allowedOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (process.env.NODE_ENV !== 'production') allowedOrigins.push('http://localhost:5173');
const originSet = new Set(allowedOrigins);

app.use(cors({
  origin(origin, callback) {
    if (!origin || originSet.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'X-File-Name', 'X-Language-Mode', 'X-Admin-Secret']
}));
app.use(express.json({ limit: '1mb' }));
app.use('/api', adminAuthRoutes);

app.get('/api/health', (_req, res) => {
  const geminiKeysConfigured = (process.env.GEMINI_API_KEYS || '').split(',').filter((key) => key.trim()).length;
  return res.json({
    ok: true,
    supabaseConfigured: supabaseAdminEnabled,
    geminiKeysConfigured,
    storageConfigured: supabaseAdminEnabled,
    aiConfigured: geminiKeysConfigured > 0
  });
});

const fileBody = express.raw({
  type: ['application/pdf', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'text/plain', 'text/markdown', 'application/octet-stream'],
  limit: '50mb'
});

app.post('/api/jobs/generate', requireSupabaseAdmin, verifySupabaseJwt, fileBody, async (req, res, next) => {
  try {
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const dailyLimit = Math.max(1, Number(process.env.MAX_DAILY_GENERATIONS || process.env.DAILY_USER_JOB_LIMIT || 5));
    const { count, error: countError } = await supabaseAdmin.from('generation_jobs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', req.user.id)
      .gte('created_at', dayStart.toISOString());
    if (countError) throw countError;
    if ((count || 0) >= dailyLimit) return res.status(429).json({ error: 'Daily generation limit reached.' });

    let filePath;
    let fileName;
    let buffer;
    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
      fileName = decodeURIComponent(req.get('x-file-name') || 'upload');
    } else if (req.body && typeof req.body === 'object') {
      filePath = String(req.body.file_path || '');
      fileName = String(req.body.file_name || 'upload');
      if (!filePath.startsWith(`${req.user.id}/`) || filePath.includes('..')) {
        return res.status(403).json({ error: 'Storage path must belong to the signed-in user.' });
      }
    } else {
      return res.status(400).json({ error: 'Upload bytes or provide a lecture-slides file_path.' });
    }

    const ext = fileName.split('.').pop().toLowerCase();
    if (!['pdf', 'pptx', 'txt', 'md'].includes(ext)) return res.status(415).json({ error: 'Supported files: PDF, PPTX, TXT, MD.' });
    if (!filePath) {
      const jobFolder = randomUUID();
      filePath = `${req.user.id}/${jobFolder}/${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error } = await supabaseAdmin.storage.from('lecture-slides').upload(filePath, buffer, {
        contentType: req.get('content-type') || 'application/octet-stream',
        upsert: false
      });
      if (error) throw error;
    }
    if (!buffer) {
      const { data, error } = await supabaseAdmin.storage.from('lecture-slides').download(filePath);
      if (error) throw error;
      buffer = Buffer.from(await data.arrayBuffer());
    }

    const digest = hashFile(buffer);
    const { data: cached, error: cacheError } = await supabaseAdmin.from('courses')
      .select('id,content_json,content,code,course_code,title,emoji')
      .eq('owner_id', req.user.id)
      .eq('source_sha256', digest)
      .maybeSingle();
    if (cacheError) throw cacheError;
    if (cached) {
      const course = cached.content_json || cached.content;
      return res.status(200).json({ status: 'completed', courseId: cached.id, course: { ...cached, content_json: course } });
    }

    const jobId = randomUUID();
    const { error: insertError } = await supabaseAdmin.from('generation_jobs').insert({
      id: jobId,
      user_id: req.user.id,
      file_path: filePath,
      source_path: filePath,
      source_hash: digest,
      source_sha256: digest,
      file_name: fileName,
      language_mode: req.body?.language_mode === 'bilingual' ? 'bilingual' : 'en',
      status: 'queued',
      progress_step: 'queued',
      progress_percent: 0,
      progress_pct: 0
    });
    if (insertError) throw insertError;
    void enqueueSlideJob(jobId);
    return res.status(202).json({ jobId, status: 'queued', progress_pct: 0 });
  } catch (error) { return next(error); }
});

app.get('/api/jobs/:id', requireSupabaseAdmin, verifySupabaseJwt, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('generation_jobs')
      .select('id,user_id,status,progress_step,progress_percent,progress_pct,course_id,error_message,created_at,completed_at')
      .eq('id', req.params.id)
      .maybeSingle();
    if (error) throw error;
    if (!data || data.user_id !== req.user.id) return res.status(404).json({ error: 'Job not found.' });
    let course = null;
    if (data.status === 'completed' && data.course_id) {
      const result = await supabaseAdmin.from('courses').select('id,code,course_code,title,emoji,content_json,content').eq('id', data.course_id).single();
      if (!result.error) course = { ...result.data, content_json: result.data.content_json || result.data.content };
    }
    const progress = data.progress_pct ?? data.progress_percent ?? 0;
    return res.json({ jobId: data.id, status: data.status, step: data.progress_step, progress_pct: progress, progress, courseId: data.course_id, course, error: data.error_message, createdAt: data.created_at, completedAt: data.completed_at });
  } catch (error) { return next(error); }
});

app.use((error, _req, res, _next) => {
  if (error.message === 'Origin is not allowed by CORS.') return res.status(403).json({ error: error.message });
  console.error('[api]', error);
  return res.status(500).json({ error: 'Request failed. Please retry.' });
});

async function failOrphanedJobs() {
  if (!supabaseAdmin) return;
  const { error } = await supabaseAdmin.from('generation_jobs')
    .update({ status: 'failed', progress_step: 'failed', error_message: 'Server restarted during generation. Please retry.', completed_at: new Date().toISOString() })
    .in('status', ['queued', 'extracting', 'blueprint', 'building_parts']);
  if (error) throw error;
}

const port = Number(process.env.PORT || 3001);
try {
  await failOrphanedJobs();
} catch (error) {
  console.error('[startup] Could not mark stale generation jobs as failed:', error.message);
}
app.listen(port, () => console.log(`Cognoscenti API listening on ${port}; allowed origins: ${[...originSet].join(', ') || '(none)'}`));

import { supabase, isSupabaseConfigured } from './supabase.js';

const API = (import.meta.env?.VITE_AI_WORKER_URL || 'http://localhost:3001').replace(/\/$/, '');
const STEP_MESSAGES = {
  extracting: 'Đang tải slide...',
  blueprint: 'Đang phân tích khung bài giảng (Pass 1)...',
  building_parts: 'Đang tạo thẻ học & câu hỏi (Pass 2)...',
  validating: 'Đang kiểm duyệt chuẩn sư phạm...',
  completed: 'Đã tạo xong khóa học.',
};

const presentProgress = (job, onProgress) => {
  const step = job.status === 'starting'
    ? 'Đang khởi động AI worker (có thể mất ~20 giây)...'
    : STEP_MESSAGES[job.progress_step || job.status] || job.step || job.progress_step || job.status;
  onProgress({ ...job, step });
};

export async function generateCourseFromSlides({ file, languageMode = 'en', onProgress = () => {}, signal }) {
  onProgress({ status: 'uploading', step: 'Đang tải slide...', progress_pct: 0 });
  if (!isSupabaseConfigured) throw new Error('AI slide generation requires a signed-in Supabase account. Guest Demo remains available for studying.');
  if (localStorage.getItem('cognoscenti-local-profile')) throw new Error('AI slide generation requires signing in with a free account. Guest Demo remains available for studying.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in with Supabase before uploading slides.');

  const health = await fetch(`${API}/api/health`, { signal }).catch(() => null);
  if (!health?.ok) throw new Error('AI worker is unavailable. Start the backend or check its deployment URL.');
  const config = await health.json();
  if (!config.storageConfigured || config.aiConfigured === false) throw new Error('Backend needs Supabase service credentials and at least one Gemini API key.');

  const cleanName = (file.name || 'slides').replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${session.user.id}/${crypto.randomUUID()}/${cleanName}`;
  const { error: uploadError } = await supabase.storage.from('lecture-slides').upload(filePath, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false
  });
  if (uploadError) throw new Error(`Slide upload failed: ${uploadError.message}`);

  const startRequest = fetch(`${API}/api/jobs/generate`, {
    method: 'POST',
    signal,
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_path: filePath, file_name: file.name, language_mode: languageMode })
  });
  const coldStartTimer = setTimeout(() => presentProgress({ progress_pct: 0, status: 'starting' }, onProgress), 3000);
  let start;
  try { start = await startRequest; }
  finally { clearTimeout(coldStartTimer); }
  if (!start.ok) throw new Error((await start.json().catch(() => ({ error: 'Could not start course generation.' }))).error);

  let job = await start.json();
  while (job.status !== 'completed') {
    presentProgress(job, onProgress);
    if (job.status === 'failed') throw new Error(job.error || 'Course generation failed.');
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 2000);
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new DOMException('Canceled', 'AbortError'));
      }, { once: true });
    });
    const response = await fetch(`${API}/api/jobs/${encodeURIComponent(job.jobId)}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
      signal
    });
    if (!response.ok) throw new Error('Could not read generation progress.');
    job = await response.json();
  }
  presentProgress(job, onProgress);
  if (job.course) return job.course;
  return { id: job.courseId, content_json: job.courseContent, course_code: job.courseContent?.courseMeta?.courseCode, title: job.courseContent?.courseMeta?.title };
}

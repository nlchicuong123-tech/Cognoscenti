import { GoogleGenAI } from '@google/genai';

let keyCursor = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isRetryable = (error) => [429, 503].includes(Number(error?.status || error?.code || error?.httpStatus))
  || /429|503|rate.?limit|overload|unavailable/i.test(String(error?.message || ''));

export function getGeminiKeys() {
  const values = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
  return [...new Set(values.split(',').map((key) => key.trim()).filter(Boolean))];
}

export function safeParseJson(rawText) {
  let text = String(rawText ?? '').trim()
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  const start = text.indexOf('{');
  if (start < 0) throw new Error('Gemini response did not contain a JSON object.');
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') quoted = false;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === '{') depth += 1;
    else if (char === '}' && --depth === 0) return JSON.parse(text.slice(start, index + 1));
  }
  throw new Error('Gemini response contained incomplete JSON.');
}

export async function generateJson(prompt, {
  primary = process.env.PRIMARY_GEMINI_MODEL || 'gemini-3.8-flash',
  fallback = process.env.FALLBACK_GEMINI_MODEL || 'gemini-3.5-flash-lite',
  inlineData,
  onMetrics = () => {},
} = {}) {
  const keys = getGeminiKeys();
  if (!keys.length) throw new Error('No Gemini API keys configured.');
  const firstKey = keyCursor % keys.length;
  keyCursor = (keyCursor + 1) % keys.length;
  const models = [...new Set([primary, fallback].filter(Boolean))];
  const waits = [3000, 6000];
  let lastError;
  let attempt = 0;

  for (let modelIndex = 0; modelIndex < models.length; modelIndex += 1) {
    const model = models[modelIndex];
    for (let retry = 0; retry < 3; retry += 1) {
      if (retry) await sleep(waits[retry - 1]);
      const apiKey = keys[(firstKey + retry + modelIndex) % keys.length];
      const client = new GoogleGenAI({ apiKey });
      const startedAt = Date.now();
      try {
        const contents = inlineData
          ? [{ role: 'user', parts: [{ text: prompt }, { inlineData }] }]
          : prompt;
        const response = await client.models.generateContent({
          model,
          contents,
          config: { responseMimeType: 'application/json' },
        });
        const parsed = safeParseJson(response.text);
        onMetrics({ model, latencyMs: Date.now() - startedAt, attempt: attempt + 1 });
        return parsed;
      } catch (error) {
        lastError = error;
        attempt += 1;
        if (!isRetryable(error)) break;
      }
    }
  }
  const reason = lastError?.cause?.message ? `${lastError.message} (${lastError.cause.message})` : lastError?.message || lastError || 'unknown error';
  throw new Error(`Gemini generation failed: ${String(reason).slice(0, 320)}`);
}

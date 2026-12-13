import path from 'node:path';
import pdf from 'pdf-parse';
import { parsePptx } from './pptxParser.js';

export const PDF_MAX_BYTES = 20 * 1024 * 1024;
export const INSUFFICIENT_TEXT_MESSAGE = 'File không đủ nội dung chữ (có thể slide chỉ chứa ảnh). Vui lòng xuất sang PDF hoặc dùng file có text.';

const decodeTextEntities = (text) => text
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'");

const ensureEnoughText = (text) => {
  if (String(text).replace(/\s/g, '').length < 120) throw new Error(INSUFFICIENT_TEXT_MESSAGE);
  return text;
};

export async function parseSource(buffer, fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.pdf') {
    if (buffer.byteLength > PDF_MAX_BYTES) throw new Error('PDF files must be 20 MB or smaller.');
    const result = await pdf(buffer);
    return result.text?.trim() || '';
  }

  if (ext === '.pptx') return ensureEnoughText(await parsePptx(buffer));
  if (ext === '.txt' || ext === '.md') {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return ensureEnoughText(decodeTextEntities(text).trim());
  }
  throw new Error('Supported files: PDF, PPTX, TXT, MD.');
}

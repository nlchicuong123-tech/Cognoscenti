// Render the PDF-compatible Illustrator source locally at 300 DPI.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
// Use the same canvas implementation as PDF.js for Path2D compatibility.
const pdfRequire = createRequire(require.resolve('pdfjs-dist/package.json'));
const { createCanvas, DOMMatrix, ImageData, Path2D } = pdfRequire('@napi-rs/canvas');
Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const folder = 'assets/characters/_raw/teacher-collection';
const pdf = await pdfjs.getDocument({ data: new Uint8Array(await readFile(folder + '/3777016.ai')), useSystemFonts: true }).promise;
const page = await pdf.getPage(1);
const viewport = page.getViewport({ scale: 300 / 72 });
const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
await page.render({ canvasContext: canvas.getContext('2d'), canvas, viewport, background: 'rgba(0,0,0,0)' }).promise;
await writeFile(folder + '/sheet-300dpi.png', canvas.toBuffer('image/png'));
console.log('Rendered', canvas.width, canvas.height);
await pdf.destroy();

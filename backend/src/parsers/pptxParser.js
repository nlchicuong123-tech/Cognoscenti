import JSZip from 'jszip';

const decodeXml = (value) => value
  .replace(/&#x([\da-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'");

const xmlText = (xml) => decodeXml(xml
  .replace(/<a:br\b[^>]*\/?\s*>/g, '\n')
  .replace(/<\/a:p\s*>/g, '\n')
  .replace(/<[^>]+>/g, ' '))
  .replace(/[\t\f\v ]+/g, ' ').replace(/ *\n */g, '\n').trim();

const slideNumber = (name) => Number(name.match(/slide(\d+)\.xml/)?.[1] || 0);

export async function parsePptx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => slideNumber(a) - slideNumber(b));
  const chunks = [];

  for (const name of slideNames) {
    const number = slideNumber(name);
    const slide = xmlText(await zip.file(name).async('string'));
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${number}.xml`);
    let notes = notesFile ? xmlText(await notesFile.async('string')) : '';
    notes = notes.replace(/\b\d+\s*$/, '').trim();
    chunks.push(`--- Slide ${number} ---\n${slide}${notes ? `\nSpeaker notes: ${notes}` : ''}`);
  }
  return chunks.join('\n\n').trim();
}

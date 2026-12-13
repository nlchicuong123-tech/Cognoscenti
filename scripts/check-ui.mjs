import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const stylesDir = path.resolve('frontend/src/styles');
const cssFiles = (await readdir(stylesDir)).filter((file) => file.endsWith('.css'));
const failures = [];
const allRules = [];

function findRules(source) {
  const rules = [];
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');

  function parseRange(start, end) {
    let cursor = start;
    while (cursor < end) {
      while (cursor < end && (css[cursor] === '}' || /\s/.test(css[cursor]))) cursor += 1;
      if (cursor >= end) break;

      const open = css.indexOf('{', cursor);
      if (open < 0 || open >= end) break;
      const header = css.slice(cursor, open).trim();
      let depth = 1;
      let close = open + 1;
      while (close < end && depth > 0) {
        if (css[close] === '{') depth += 1;
        if (css[close] === '}') depth -= 1;
        close += 1;
      }
      if (depth !== 0) break;

      const bodyEnd = close - 1;
      if (header.startsWith('@')) {
        parseRange(open + 1, bodyEnd);
      } else {
        const firstNested = css.indexOf('{', open + 1);
        const declarations = css.slice(open + 1, firstNested >= 0 && firstNested < bodyEnd ? firstNested : bodyEnd);
        rules.push({ selector: header, declarations });
        if (firstNested >= 0 && firstNested < bodyEnd) parseRange(firstNested + 1, bodyEnd);
      }
      cursor = close;
    }
  }

  parseRange(0, css.length);
  return rules;
}

const declarations = (block) => [...block.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;}]*)/g)]
  .map(([, property, value]) => [property.toLowerCase(), value.trim().toLowerCase()]);
const targetControl = /\.(?:btn(?:-[\w-]+)?|subject-btn-primary|subject-btn-secondary|subject-card-add|subject-add-(?:cta|builder-tag|format-tag)|subject-open-cta|subject-flow-back|subject-mode-choice|subject-lesson-choice|subject-all-lessons-mix|confidence-choice|filter-pill|part-pill(?:-btn)?|nb-badge|badge-[\w-]+)/i;

for (const file of cssFiles) {
  const rules = findRules(await readFile(path.join(stylesDir, file), 'utf8'));
  allRules.push(...rules.map((rule) => ({ ...rule, file })));

  for (const rule of rules) {
    const decls = declarations(rule.declarations);
    const props = new Map(decls);
    const detail = `${file}: ${rule.selector}`;

    if (targetControl.test(rule.selector) && (props.has('background') || props.has('background-color')) && !props.has('color')) {
      failures.push(`${detail} sets a background without an explicit color in the same rule.`);
    }

    if (/\.subject-card(?:-body)?\b/i.test(rule.selector) && /overflow-y\s*:\s*(?:auto|scroll)\b/i.test(rule.declarations)) {
      failures.push(`${detail} creates an internal subject-card vertical scrollbar.`);
    }

    if (/outline\s*:\s*none\b/i.test(rule.declarations) && !/:focus-visible\b/i.test(rule.selector)) {
      const baseSelector = rule.selector.replace(/:focus(?:-visible)?/gi, '').trim();
      const hasVisibleRing = rules.some((candidate) => {
        if (!candidate.selector.includes(':focus-visible')) return false;
        if (candidate.selector.replace(/:focus-visible/gi, '').trim() !== baseSelector) return false;
        return /(?:outline\s*:\s*(?!none\b)|box-shadow\s*:)/i.test(candidate.declarations);
      });
      if (!hasVisibleRing) failures.push(`${detail} suppresses outline without a matching :focus-visible ring.`);
    }
  }

}

for (const selector of ['.explore-header-row', '.filter-pills']) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = allRules.filter((rule) => new RegExp(`(?:^|[\\s,])${escaped}(?:$|[\\s,])`).test(rule.selector));
  if (!matches.some((rule) => /flex-wrap\s*:\s*wrap\b/i.test(rule.declarations))) {
    failures.push(`frontend/src/styles/*.css: ${selector} is missing flex-wrap: wrap.`);
  }
  if (!matches.some((rule) => /max-width\s*:\s*100%(?:\s|;|$)/i.test(rule.declarations))) {
    failures.push(`frontend/src/styles/*.css: ${selector} is missing max-width: 100%.`);
  }
}

if (failures.length) {
  console.error('UI/CSS regression checks failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`UI/CSS checks passed across ${cssFiles.length} stylesheet(s).`);
}

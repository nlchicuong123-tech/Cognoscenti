const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const format = (value) => esc(value).replace(/\*\*([^*]+)\*\*/g, '<mark class="kw">$1</mark>');
const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'H3', 'H4', 'UL', 'OL', 'LI', 'DIV', 'SPAN', 'SECTION', 'ARTICLE', 'ASIDE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'MARK']);

export function sanitizeLegacyCardHtml(html) {
  if (typeof DOMParser === 'undefined') return esc(html);
  const documentNode = new DOMParser().parseFromString(String(html), 'text/html');
  documentNode.querySelectorAll('script,style,iframe,object,embed,svg,math,template').forEach((node) => node.remove());
  const cleanNode = (node) => {
    for (const child of [...node.children]) {
      cleanNode(child);
      if (!ALLOWED_TAGS.has(child.tagName)) {
        child.replaceWith(...child.childNodes);
        continue;
      }
      for (const attribute of [...child.attributes]) {
        if (attribute.name !== 'class' || !/^[a-zA-Z0-9 _-]{1,100}$/.test(attribute.value)) child.removeAttribute(attribute.name);
      }
    }
  };
  cleanNode(documentNode.body);
  return documentNode.body.innerHTML;
}

export function renderSlideSourcePill(card) {
  return card?.slideRef
    ? `<span class="slide-source-pill" aria-label="Source: ${esc(card.slideRef)}">SLIDE ${esc(card.slideRef.replace(/^slides?\s*/i, ''))}</span>`
    : '';
}

export function renderCardBody(card) {
  if (card?.html) return sanitizeLegacyCardHtml(card.html);
  if (Array.isArray(card?.blocks)) return card.blocks.map(renderCardBody).join('');
  switch (card?.type) {
    case 'definition':
      return `<section class="structured-definition"><h3>${format(card.definition.term)}</h3><p>${format(card.definition.meaning)}</p></section>`;
    case 'grid':
      return `<div class="mini-grid-2">${card.grid.map((item) => `<article class="mini-box"><h4>${format(item.title)}</h4><p>${format(item.body)}</p></article>`).join('')}</div>`;
    case 'table':
      return `<div class="nb-table-wrap"><table class="nb-table"><thead><tr>${card.table.headers.map((item) => `<th>${format(item)}</th>`).join('')}</tr></thead><tbody>${card.table.rows.map((row) => `<tr>${row.map((item) => `<td>${format(item)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    case 'example':
      return `<aside class="example-block"><h3>${format(card.example.scenario)}</h3><p>${format(card.example.analysis)}</p></aside>`;
    case 'flashcard':
      return `<section class="flashcard-block"><strong>${format(card.flashcard.question)}</strong><p>${format(card.flashcard.answer)}</p></section>`;
    default:
      return '';
  }
}

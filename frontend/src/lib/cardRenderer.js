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
    case 'mermaid':
      return `<section class="visual-block"><h3>${format(card.title)}</h3><div class="visual-diagram" data-visual="mermaid"></div></section>`;
    case 'formula':
      return `<section class="visual-block"><h3>${format(card.title)}</h3><div class="visual-formula" data-visual="formula"></div>${(card.notes || []).map(n=>`<p>${format(n)}</p>`).join('')}</section>`;
    case 'chart':
      return `<section class="visual-block"><h3>${format(card.title)}</h3><div class="visual-chart" data-visual="chart"><canvas role="img" aria-label="${esc(card.title)}"></canvas></div><div class="nb-table-wrap"><table class="nb-table"><thead><tr><th></th>${card.labels.map(l=>`<th>${format(l)}</th>`).join('')}</tr></thead><tbody>${card.datasets.map(d=>`<tr><th>${format(d.label)}</th>${d.data.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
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

let activeCharts = [];
let visualRun = 0;
let diagramSequence = 0;
export function destroyCardVisuals() {
  visualRun++;
  activeCharts.forEach(chart => chart.destroy());
  activeCharts = [];
}

// Build fallback labels with textContent, including when a diagram is malformed.
function diagramFallback(target, code) {
  target.replaceChildren();
  const chain = document.createElement('div');
  chain.className = 'visual-flow-fallback';
  String(code).replace(/^flowchart\s+\w+\s*/i, '').split(/\s*-->\s*/).forEach((label, i) => {
    if (i) chain.append(document.createTextNode(' → '));
    const node = document.createElement('span');
    node.textContent = label.replace(/^\s*\w+\[|\]\s*$/g, '').trim();
    chain.append(node);
  });
  target.append(chain);
}

// Call after mounting. A generation token prevents slow imports/renders updating an old card.
export async function mountCardVisuals(root, card) {
  destroyCardVisuals();
  const run = visualRun;
  const target = root.querySelector('[data-visual]');
  if (!target) return;
  const current = () => run === visualRun && target.isConnected;
  if (card.type === 'mermaid') {
    try {
      const { default: mermaid } = await import('mermaid');
      if (!current()) return;
      mermaid.initialize({startOnLoad:false,securityLevel:'strict',suppressErrorRendering:true,theme:'base',themeVariables:{fontFamily:'Geist, sans-serif',primaryColor:'#FEF7DC',primaryTextColor:'#000000',primaryBorderColor:'#000000',lineColor:'#000000',secondaryColor:'#CFFAFE',tertiaryColor:'#ECFCCB'}});
      const { svg } = await mermaid.render('cog-diagram-' + (++diagramSequence), card.code);
      if (current()) target.innerHTML = svg;
    } catch {
      if (current()) diagramFallback(target, card.code);
    }
  } else if (card.type === 'formula') {
    try {
      const { default: katex } = await import('katex');
      await import('katex/dist/katex.min.css');
      if (current()) katex.render(card.latex, target, {throwOnError:true,trust:false,displayMode:true});
    } catch {
      if (current()) target.textContent = card.latex;
    }
  } else if (card.type === 'chart') {
    try {
      const { default: Chart } = await import('chart.js/auto');
      if (!current()) return;
      activeCharts.push(new Chart(target.querySelector('canvas'), {
        type:card.chartType,
        data:{labels:card.labels,datasets:card.datasets.map(ds=>({label:ds.label,data:ds.data,backgroundColor:ds.color,borderColor:'#000000',borderWidth:3,borderRadius:0}))},
        options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{labels:{font:{family:'Geist, sans-serif'}}}}}
      }));
    } catch {
      if (current()) target.hidden = true; // The accessible data table remains visible.
    }
  }
}

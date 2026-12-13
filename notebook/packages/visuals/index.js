/** Data-only notebook figures. Rendering returns escaped HTML, with no DOM or host dependency. */
const visualTitles = {
  steps: '어떤 순서로 진행할까?',
  equation: '각 기호는 무엇을 뜻할까?',
  comparison: '지표에 따라 결과가 어떻게 달라질까?'
};

function checkFigureFields(obj, keys, title) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(obj)) ||
      Object.keys(obj).some(key => !keys.includes(key))) {
    throw new Error(title + '에 허용되지 않는 항목이 있습니다.');
  }
}

function checkFigureText(text, name, max = 4000, empty = false) {
  if (typeof text !== 'string' || (!empty && !text.trim()) || text.includes('\x00')) {
    throw new Error(name + ' 내용을 확인하세요.');
  }
  if (text.length > max) throw new Error(name + ' 길이는 ' + max + '자를 넘을 수 없습니다.');
}

function checkFigureRows(rows, name, max = 100) {
  if (!Array.isArray(rows) || !rows.length || rows.length > max) {
    throw new Error(name + ' 수는 1개 이상 ' + max + '개 이하여야 합니다.');
  }
}

function uniqueFigureLabels(labels, name) {
  if (new Set(labels.map(s => s.trim())).size !== labels.length) {
    throw new Error(name + '에 중복된 값이 있습니다.');
  }
}

/** Throws on malformed, ambiguous or executable data. Input is never modified. */
export function validateVisual(value) {
  const type = value?.type;
  if (typeof type !== 'string' || !Object.hasOwn(visualTitles, type)) {
    throw new Error('지원하지 않는 그림 종류입니다.');
  }
  const extra = {steps: ['items'], equation: ['expression','terms'], comparison: ['labels','metrics']};
  checkFigureFields(value, ['type','title','source', ...extra[type]], '그림');
  if (Object.hasOwn(value,'title')) checkFigureText(value.title, '제목', 500);
  if (type === 'comparison' || Object.hasOwn(value,'source')) {
    checkFigureText(value.source, '출처', 2000, type !== 'comparison');
  }
  if (type === 'steps') {
    checkFigureRows(value.items, '단계');
    for (const item of value.items) {
      checkFigureFields(item, ['label','detail'], '단계');
      checkFigureText(item.label, '단계 이름', 200);
      checkFigureText(item.detail, '단계 설명');
    }
  } else if (type === 'equation') {
    checkFigureText(value.expression, '수식', 2000);
    checkFigureRows(value.terms, '기호');
    for (const term of value.terms) {
      checkFigureFields(term, ['symbol','meaning'], '기호');
      checkFigureText(term.symbol, '기호', 100);
      checkFigureText(term.meaning, '기호 풀이');
    }
    uniqueFigureLabels(value.terms.map(t => t.symbol), '기호');
  } else {
    checkFigureRows(value.labels, '비교 대상');
    for (const label of value.labels) checkFigureText(label, '대상 이름', 200);
    uniqueFigureLabels(value.labels, '비교 대상');
    checkFigureRows(value.metrics, '지표', 30);
    for (const metric of value.metrics) {
      checkFigureFields(metric, ['label','unit','lowerBetter','values'], '지표');
      checkFigureText(metric.label, '지표 이름', 200);
      checkFigureText(metric.unit, '단위', 100, true);
      if (typeof metric.lowerBetter !== 'boolean') throw new Error('지표의 비교 기준을 선택하세요.');
      if (!Array.isArray(metric.values) || metric.values.length !== value.labels.length) {
        throw new Error('각 비교 대상에 대응하는 값이 하나씩 필요합니다.');
      }
      for (const number of metric.values) {
        if (!Number.isFinite(number) || number < 0) throw new Error('측정값에 0 이상의 유한한 수를 입력하세요.');
      }
    }
    uniqueFigureLabels(value.metrics.map(m => m.label), '지표');
  }
  return true;
}

function figureText(str) {
  return str.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;');
}

const stepArrow = '<svg class="nb-arrow" viewBox="0 0 30 15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9Q16 5 27 8M19 2L28 8 20 13"/></svg>';
function stepCircle(n) {
  return '<span class="nb-circle" aria-hidden="true"><svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><path d="M12 3C28 -2 38 14 31 25S8 36 3 23C-1 13 7 2 20 3"/></svg>' + n + '</span>';
}

function figureChoices(rows, id, steps) {
  const group = steps ? 'nb-steps' + (rows.length > 4 ? ' nb-many' : '') : 'nb-symbols';
  const options = [], answers = [];
  for (const [i, row] of rows.entries()) {
    const name = figureText((steps ? row.label : row.symbol).trim());
    const detail = figureText(steps ? row.detail : row.meaning);
    const label = steps ? `aria-label="${i+1}단계 ${name}"` : '';
    options.push(`<button type="button" class="nb-choice" data-index="${i}" ${label} aria-pressed="${!i}" aria-controls="${id}-answer">${steps ? stepCircle(i+1) : ''}<span class="nb-option">${name}</span></button>`);
    answers.push(`<div data-answer="${i}"${i ? ' hidden' : ''}><strong class="nb-selected">${name}</strong> ${detail}</div>`);
  }
  return `<div class="${group}" role="group" aria-label="${steps ? '단계' : '기호'} 선택">${options.join(steps ? stepArrow : '')}</div>
    <div id="${id}-answer" class="nb-detail" aria-live="polite" aria-atomic="true">${answers.join('')}</div>`;
}

function figureEquation({expression, terms}, id) {
  // Prefer literal, longest matches, keeping the author's term order for the buttons.
  const symbols = terms.map(({symbol}, index) => ({text: symbol.trim(), index}))
    .sort((a,b) => b.text.length - a.text.length);
  let formula = '', start = 0, pos = 0;
  while (pos < expression.length) {
    const match = symbols.find(s => expression.startsWith(s.text, pos));
    if (!match) { pos++; continue; }
    formula += figureText(expression.slice(start, pos));
    formula += `<span class="nb-token${match.index ? '' : ' nb-lit'}" data-token="${match.index}">${figureText(match.text)}</span>`;
    pos += match.text.length;
    start = pos;
  }
  formula += figureText(expression.slice(start));
  return `<div class="nb-expression" role="math" aria-label="${figureText(expression)}">${formula}</div>` +
    figureChoices(terms, id, false);
}

function figureComparison({labels, metrics}, id) {
  const options = [], panels = [];
  for (const [i, metric] of metrics.entries()) {
    const {values, lowerBetter} = metric;
    const highest = Math.max(...values), best = lowerBetter ? Math.min(...values) : highest;
    const direction = lowerBetter ? '낮을수록 좋음' : '높을수록 좋음';
    const label = figureText(metric.label);
    options.push(`<option value="${i}">${label}</option>`);
    const bars = values.map((n,j) => {
      const width = highest ? n/highest*100 : 0;
      // Preserve very small measurements. Default locale formatting can round them to zero.
      const number = Number.isSafeInteger(n) ? n.toLocaleString('en-US') : String(n);
      return `<div class="nb-bar-row${n === best ? ' nb-best' : ''}" role="listitem"><span class="nb-label">${figureText(labels[j])}</span><span class="nb-track" aria-hidden="true"><span style="width:${width}%"></span></span><span class="nb-value">${number}${figureText(metric.unit)}</span></div>`;
    });
    panels.push(`<div data-answer="${i}"${i ? ' hidden' : ''}><div class="nb-direction">${direction} · 0부터 표시</div><div class="nb-bars" role="list" aria-label="${label}">${bars.join('')}</div></div>`);
  }
  const controls = metrics.length > 1
    ? `<label class="nb-choose">지표<select aria-controls="${id}-answer">${options.join('')}</select></label>`
    : `<strong class="nb-metric">${figureText(metrics[0].label)}</strong>`;
  return `${controls}<div id="${id}-answer" aria-live="polite" aria-atomic="true">${panels.join('')}</div>`;
}

/** Callers supply a unique ID and delegate choice, token and select events in the UI layer. */
export function renderVisual(value, uid) {
  validateVisual(value);
  if (typeof uid !== 'string' || !uid || /[\s\x00-\x1f]/u.test(uid)) throw new Error('그림 ID를 확인하세요.');
  const id = figureText(uid);
  const content = value.type === 'steps' ? figureChoices(value.items, id, true)
    : value.type === 'equation' ? figureEquation(value, id) : figureComparison(value, id);
  const source = value.source ? `<figcaption class="nb-source">${figureText(value.source)}</figcaption>` : '';
  return `<figure class="nb-block nb-${value.type}" id="${id}" aria-labelledby="${id}-name"><div id="${id}-name" class="nb-heading">${figureText(value.title ?? visualTitles[value.type])}</div>${content}${source}</figure>`;
}

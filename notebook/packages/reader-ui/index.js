import {locate} from '../host/index.js'
import {renderVisual} from '../visuals/index.js'

const colors = ['#254ba9', '#c54434', '#05735e', '#634898']
const washes = ['#ffe550', '#ffb69e', '#91ebc8', '#dac5ff']
const textTags = new Map([
  ['heading', 'h1'], ['paragraph', 'p'], ['brief', 'p'], ['jot', 'div'],
  ['caption', 'small'], ['highlight', 'p']
])

// Parse only inline emphasis. Preserve literal HTML, links, code and math such
// as π* as text. No generated sentence is interpreted as markup.
function appendText(parent, text) {
  const dom = parent.ownerDocument
  const pattern = /\*\*([^*\n]+)\*\*|==([^=\n]+)==|(?<![\p{L}\p{N}*])\*([^*\n]+)\*(?!\*)/gu
  let from = 0
  for (const match of text.matchAll(pattern)) {
    const content = match[1] ?? match[2] ?? match[3]
    if (content.trim() !== content) continue
    const run = dom.createElement(match[1] ? 'strong' : match[2] ? 'mark' : 'em')
    run.textContent = content
    parent.append(dom.createTextNode(text.slice(from, match.index)), run)
    from = match.index + match[0].length
  }
  parent.append(dom.createTextNode(text.slice(from)))
  return parent
}

function choose(figure, index) {
  for (const a of figure.querySelectorAll('[data-answer]')) a.hidden = a.dataset.answer !== index
  for (const t of figure.querySelectorAll('[data-token]')) t.classList.toggle('nb-lit', t.dataset.token === index)
  for (const c of figure.querySelectorAll('.nb-choice')) c.setAttribute('aria-pressed', String(c.dataset.index === index))
}

/** Mount a validated notebook. Only the build host may supply widget templates. */
export function mountNotebook({root, host, seed, templates = {}}) {
  const dom = root.ownerDocument
  const headings = new Map()
  function make(tag, cls = '', text = '') {
    const el = dom.createElement(tag)
    if (cls) el.className = cls
    if (text) el.textContent = text
    if (tag === 'button') el.type = 'button'
    return el
  }

  function terms(folio, page, pageIndex) {
    if (!page.terms?.length) return
    const row = make('div', 'termline')
    const def = make('div', 'definition')
    def.id = 'definition' + (pageIndex + 1)
    def.hidden = true
    page.terms.forEach(({term, meaning}, i) => {
      const button = make('button', 'term', term)
      button.dataset.term = (pageIndex + 1) + '-' + i
      button.setAttribute('aria-expanded', 'false')
      button.setAttribute('aria-controls', def.id)
      button.onclick = () => {
        const show = button.getAttribute('aria-expanded') !== 'true'
        for (const item of row.children) item.setAttribute('aria-expanded', String(item === button && show))
        def.hidden = !show
        def.replaceChildren(make('b', '', term))
        appendText(def, meaning)
      }
      row.append(button)
    })
    folio.append(row, def)
  }

  function content({type, id, value, group, evidence}) {
    if (type === 'widget') {
      const el = make('div', 'nb-widget')
      if (!Object.hasOwn(templates, value.key) || typeof templates[value.key] !== 'string') {
        el.textContent = '이 그림을 표시할 수 없습니다.'
      } else {
        el.innerHTML = templates[value.key]
      }
      return el
    }
    if (['steps', 'comparison', 'equation'].includes(type)) {
      const box = make('template')
      box.innerHTML = renderVisual(value, 'chart-' + id)
      return box.content.firstElementChild
    }
    if (type === 'title') {
      const title = make('h2')
      const linked = evidence.rects.length > 0
      const match = make(linked ? 'button' : 'span', linked ? 'match' : 'match static')
      match.dataset.id = group
      if (linked) {
        headings.set(group, evidence)
        match.title = '원문에서 이 부분 보기'
      }
      match.append(make('span', 'pin', group.split('-')[1]))
      title.append(appendText(match, value.text))
      return title
    }
    if (type === 'detail' || type === 'review') {
      const details = make('details', type)
      const summary = make('summary')
      if (type === 'review') {
        summary.append(make('span', '', '스스로 확인하기'), appendText(make('b'), value.title))
      } else appendText(summary, value.title)
      details.append(summary, appendText(make('p', 'nb-lines'), value.text))
      return details
    }
    if (!textTags.has(type)) throw new Error('지원하지 않는 해설 유형입니다.')
    const el = make(textTags.get(type), type + ' nb-lines')
    if (type === 'highlight') el.append(appendText(make('mark'), value.text))
    else appendText(el, value.text)
    return el
  }

  const folios = seed.pages.map((page, i) => {
    const folio = make('section', 'folio')
    folio.id = 'notes' + (i + 1)
    folio.dataset.page = i + 1
    const head = make('div', 'foliohead')
    head.append(make('span', '', page.section || page.name), make('span', '', 'p. ' + page.folio))
    folio.append(head)
    let thought, prose, number = 0
    for (const block of page.blocks) {
      if (block.type === 'title') {
        thought = make('section', 'thought')
        thought.dataset.id = block.group
        thought.style.setProperty('--c', colors[number % colors.length])
        thought.style.setProperty('--wash', washes[number % washes.length])
        number++
        prose = make('div', 'prose')
        thought.append(prose)
        folio.append(thought)
      }
      const el = content(block)
      el.dataset.kind = block.type
      el.dataset.block = block.id
      if (block.type === 'title' || block.type === 'brief') thought.insertBefore(el, prose)
      else if (block.group) prose.append(el)
      else folio.append(el)
      if (block.type === 'heading') terms(folio, page, i)
    }
    return folio
  })
  root.replaceChildren(...folios)

  function click(event) {
    const target = event.target
    const option = target.closest('.nb-choice,[data-token]')
    const figure = target.closest('.nb-block')
    if (option && figure) {
      choose(figure, option.dataset.index ?? option.dataset.token)
      return
    }
    const group = target.closest('button.match')?.dataset.id
    if (headings.has(group)) host.navigate(headings.get(group), group)
    const jump = target.closest('a')
    if (!jump) return
    event.preventDefault()
    const ref = jump.getAttribute('href')?.match(/^#p([1-9]\d*)$/)
    if (ref && Number(ref[1]) <= folios.length) host.navigate({pageIndex:Number(ref[1]) - 1})
  }
  function onChange({target}) {
    if (target.matches('.nb-choose select')) choose(target.closest('.nb-block'), target.value)
  }
  root.addEventListener('click', click)
  root.addEventListener('change', onChange)
  const unsubscribe = host.onSelection(selection => {
    const target = locate(seed, selection)
    if (target.status === 'found') host.focus(target.block.group)
    else if (target.status === 'page') folios[target.pageIndex]?.scrollIntoView({block:'start'})
    else host.notice('현재 판본에서 위치를 확인할 수 없습니다. 원문 연결을 확인하세요.')
  })
  return {
    setBrief(on) { root.classList.toggle('fast', Boolean(on)) },
    destroy() {
      unsubscribe()
      root.removeEventListener('click', click)
      root.removeEventListener('change', onChange)
      root.replaceChildren()
      root.classList.remove('fast')
    }
  }
}

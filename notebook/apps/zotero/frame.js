// Bundle this entry for the isolated HTML child only. No direct Zotero APIs
// are available here. Seed and templates are supplied by the trusted build.
import {readerHost} from '../../packages/host/index.js'
import {mountNotebook} from '../../packages/reader-ui/index.js'

// Gecko's privileged outer window is deliberately inaccessible to a sandboxed
// content document. Only use the private channel transferred on frame load.
let port
const queued=[]
window.addEventListener('message',event=>{
  if(port || event.data!=='pn-connect' || event.ports.length!==1)return
  port=event.ports[0]
  port.onmessage=e=>window.dispatchEvent(new CustomEvent('pn-data',{detail:e.data}))
  for(const data of queued.splice(0))port.postMessage(data)
})
function send(type, fields = {}) {
  const data=JSON.stringify({channel:'pn', type, ...fields})
  if(port)port.postMessage(data)
  else queued.push(data)
}

function element(tag, id, label) {
  const node = document.createElement(tag)
  if (id) node.id = id
  if (label) node.setAttribute('aria-label', label)
  return node
}

function action(id, text, label) {
  const button = element('button', id, label)
  button.type = 'button'
  button.title = label
  button.textContent = text
  return button
}

function start({seed, templates, pageIndex, mode, sync=true, ink=true}) {
  const count = seed.pages.length
  const validPage = n => Number.isInteger(n) && n >= 0 && n < count
  let current = validPage(pageIndex) ? pageIndex : 0
  let noticeTimer
  let activeGroup = '', hoverGroup = '', pulse = 0, suppressed = ''
  let followTimer, manualUntil = 0

  const header = element('header', 'panel-controls')
  const nav = element('nav', 'pages', '논문 쪽 이동')
  const prev = action('prev', '‹', '이전 쪽')
  const next = action('next', '›', '다음 쪽')
  const choose = element('select', 'page-select', '현재 쪽')
  seed.pages.forEach((page, i) => {
    const option = element('option')
    option.value = String(i + 1)
    option.textContent = (i + 1) + ' / ' + count
    option.title = page.name
    choose.append(option)
  })
  nav.append(prev, choose, next)
  const link = action('sync', '연동', 'PDF와 노트 스크롤 연동')
  const marks = action('ink', '', '원문에 해설 강조 표시')
  marks.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="m5 11 8-8 4 4-8 8H5zm0 3-2 2m6 1h8"/></svg><span>표시</span>'
  link.setAttribute('aria-pressed', String(sync))
  marks.setAttribute('aria-pressed', String(ink))
  const modes = element('div', 'modes', '해설 분량')
  modes.setAttribute('role', 'group')
  const brief = action('brief', '핵심', '핵심 해설')
  const full = action('full', '심화', '심화 해설')
  brief.title = 'Summary · 핵심 해설 보기'
  full.title = 'Pin Point Lesson · 심화 해설 보기'
  brief.dataset.method = 'Summary'
  full.dataset.method = 'Pin Point Lesson'
  modes.append(brief, full)
  header.append(nav, link, marks, modes)
  const view = element('main', 'notes', '한국어 필기 노트')
  view.tabIndex = 0
  const root = element('div', 'folios')
  view.append(root)
  const toast = element('div', 'notice')
  toast.setAttribute('role', 'status')
  document.body.append(header, view, toast)

  function notice(message) {
    clearTimeout(noticeTimer)
    toast.textContent = message
    noticeTimer = setTimeout(() => { toast.textContent = '' }, 3000)
  }

  function showPage(index) {
    current = index
    choose.value = String(index + 1)
    choose.title = seed.pages[index].name
    prev.disabled = index === 0
    next.disabled = index === count - 1
  }

  function cancelFollow() {
    manualUntil = 0
    clearTimeout(followTimer)
  }

  // Keep the scroll cursor even when the temporary cue has disappeared.
  function clearCue(){
    clearTimeout(pulse)
    pulse=0
    for(const n of root.querySelectorAll('.thought.hit'))n.classList.remove('hit')
  }
  function highlight(group) {
    clearCue()
    activeGroup = group
    if(group)pulse=setTimeout(clearCue,780)
    for (const node of root.querySelectorAll('.thought')) {
      const active = node.dataset.id === group
      node.classList.toggle('hit', active)
      node.querySelector('.match')?.setAttribute('aria-current', String(active))
    }
  }

  function reveal(target, gap = 0) {
    cancelFollow()
    view.scrollTop += target.getBoundingClientRect().top - view.getBoundingClientRect().top - gap
  }

  // Moving the panel in response to the reader must never navigate the reader again.
  function jump(index, notify = false) {
    if (!validPage(index)) return
    showPage(index)
    highlight('')
    reveal(root.children[index])
    if (notify) send('navigate', {pageIndex:index, group:''})
  }
  function focus(group, scroll = true) {
    const thought = Array.from(root.querySelectorAll('.thought')).find(el => el.dataset.id === group)
    if (!thought) return
    highlight(group)
    if (!scroll) return
    showPage(Number(thought.closest('.folio').dataset.page) - 1)
    reveal(thought, 9)
  }

  function modeButtons(fast) {
    brief.setAttribute('aria-pressed', String(fast))
    full.setAttribute('aria-pressed', String(!fast))
  }
  function setBrief(fast) {
    const visible = root.children[current]
    const threshold = view.getBoundingClientRect().top + 22
    const anchor = Array.from(visible.querySelectorAll('.thought')).filter(el =>
      el.getBoundingClientRect().top <= threshold).at(-1) || visible
    panel.setBrief(fast)
    modeButtons(fast)
    send('mode',{mode:fast?'brief':'full'})
    reveal(anchor, anchor === visible ? 0 : 12)
  }

  const host = readerHost({
    notice, focus,
    navigate(evidence, group = '') {
      const index = evidence.pageIndex
      if (!validPage(index)) return
      if (group) {
        cancelFollow()
        suppressed = group
        hover('')
        focus(group, false)
        send('navigate', {pageIndex:index, group})
      }
      else jump(index, true)
    }
  })

  const panel = mountNotebook({root, host, seed, templates})
  modes.hidden = !root.querySelector('.brief')
  modeButtons(mode === 'brief')
  panel.setBrief(mode === 'brief')
  brief.onclick = () => setBrief(true)
  full.onclick = () => setBrief(false)
  prev.onclick = () => jump(current - 1, true)
  next.onclick = () => jump(current + 1, true)
  choose.onchange = () => jump(Number(choose.value) - 1, true)
  link.onclick = () => {
    cancelFollow()
    sync = !sync
    link.setAttribute('aria-pressed', String(sync))
    send('sync', {on:sync})
  }
  marks.onclick = () => {
    ink = !ink
    marks.setAttribute('aria-pressed', String(ink))
    send('ink', {on:ink})
  }

  view.addEventListener('click', cancelFollow, true)

  function hover(group) {
    if (group === hoverGroup) return
    hoverGroup = group
    send('hover', {group})
  }
  // Scrolling moves headings under a stationary pointer. Only a real pointer
  // move may start a preview, otherwise it could mask the newly linked region.
  view.addEventListener('pointermove', e => {
    const id=e.target.closest('button.match')?.dataset.id || ''
    if(id!==suppressed)suppressed=''
    if (ink && e.pointerType === 'mouse')hover(suppressed?'':id)
  })
  view.addEventListener('pointerleave', () => { suppressed='';hover('') })

  // A scroll event alone is ambiguous: widget reflow, font loading, and PDF
  // navigation can all move the viewport. Only follow a recent user gesture.
  function armFollow() {
    if (sync) manualUntil = performance.now() + 270
  }
  view.addEventListener('wheel', e => { if (e.deltaY && !e.ctrlKey) armFollow() }, {passive:true})
  view.addEventListener('touchmove', armFollow, {passive:true})
  view.addEventListener('pointerdown', e => { if (e.target === view) armFollow() })
  view.addEventListener('pointermove', e => { if (e.buttons === 1 && e.target === view) armFollow() })
  view.addEventListener('keydown', e => {
    if (e.target.closest('input,select,textarea,button,summary')) return
    if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key)) armFollow()
  })

  function followPosition() {
    cancelFollow()
    if (!sync || !view.clientHeight) return
    const threshold = view.getBoundingClientRect().top + view.clientHeight * 0.23
    const bottom = view.scrollTop + view.clientHeight >= view.scrollHeight - 1
    const groups = Array.from(root.querySelectorAll('.thought:has(button.match)'))
    const thought = bottom ? groups.at(-1) : groups.filter(el => el.getBoundingClientRect().top <= threshold).at(-1) || groups[0]
    if (!thought || thought.dataset.id === activeGroup) return
    const index = Number(thought.closest('.folio').dataset.page) - 1
    highlight(thought.dataset.id)
    send('follow', {pageIndex:index, group:activeGroup})
  }
  view.addEventListener('scroll', () => {
    if (!view.clientHeight) return
    hover('')
    const threshold = view.getBoundingClientRect().top + 28
    let index = 0
    while (index + 1 < count && root.children[index + 1].getBoundingClientRect().top <= threshold) index++
    if (view.scrollTop + view.clientHeight >= view.scrollHeight - 1) index = count - 1
    if (index !== current) showPage(index)
    if (performance.now() > manualUntil || !sync) return
    clearTimeout(followTimer)
    followTimer = setTimeout(followPosition, 135)
  }, {passive:true})

  // An optional test harness in the isolated child only sends diagnostic results.
  window.addEventListener('pn-test-result',e=>send('result',{result:e.detail}))
  function receive(event) {
    if (typeof event.detail !== 'string') return
    let data
    try { data = JSON.parse(event.detail) } catch { return }
    if (data?.channel !== 'pn') return
    if (data.type === 'settled') {if(data.group===activeGroup)clearCue();return}
    if (data.type === 'mode' && ['brief','full'].includes(data.mode)) {
      setBrief(data.mode === 'brief')
      return
    }
    if (!validPage(data.pageIndex)) return
    if (data.type === 'focus') {
      if (data.group === '') highlight('')
      else if (typeof data.group === 'string' && data.group.startsWith((data.pageIndex + 1) + '-')) {
        focus(data.group, data.scroll === true)
      }
    }
    if (data.type === 'page') jump(data.pageIndex)
    if (data.type === 'selection') {
      const rects = data.rects ?? []
      if (!Array.isArray(rects) || !rects.every(r => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite))) return
      host.select({edition:seed.edition, pageIndex:data.pageIndex, rects,
        quote:typeof data.quote === 'string' ? data.quote : ''})
    }
  }
  window.addEventListener('pn-data', receive)
  window.addEventListener('pagehide', event => {
    if (event.persisted) return
    clearTimeout(noticeTimer)
    clearCue()
    cancelFollow()
    window.removeEventListener('pn-data', receive)
    panel.destroy()
    port?.close()
  })
  jump(current)
  // The reviewed widget script follows this one and changes the height of each page.
  const ready = () => {
    jump(current)
    send('ready', {pageIndex:current})
    const beforeFonts = view.scrollTop
    document.fonts.ready.then(() => {
      if (activeGroup || view.scrollTop !== beforeFonts || !current) return
      jump(current)
    })
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, {once:true})
  else ready()
}

try {
  start(JSON.parse(document.getElementById('payload').textContent))
} catch {
  const failure = element('p', 'load-error')
  failure.setAttribute('role', 'alert')
  failure.textContent = '필기 노트를 열지 못했습니다. 문서 형식과 원문 판본을 확인하세요.'
  document.body.replaceChildren(failure)
  send('error', {message:failure.textContent})
}

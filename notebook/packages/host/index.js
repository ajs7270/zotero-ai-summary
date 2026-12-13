/**
 * Host boundary. No application globals. The selection event represents an
 * existing reader annotation or region. Listening never writes to the reader.
 */
export function readerHost({navigate, notice = () => {}, focus}) {
  if (typeof navigate !== 'function') throw TypeError('탐색 구현이 필요합니다.')
  const listeners = new Set()
  return {
    navigate, notice, focus,
    onSelection(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    select(selection) {
      if (!Number.isInteger(selection?.pageIndex) || selection.pageIndex < 0) throw Error('쪽 번호를 확인하세요.')
      for (const fn of listeners) fn(selection)
    }
  }
}

// Reader rectangles use PDF points, with the origin at the top left of the rotated page.
export function locate(doc, {edition, pageIndex, group, annotationKey, rects = [], quote}) {
  const page = doc.pages[pageIndex]
  if (!page || edition !== doc.edition) return {status:'relink'}
  const candidates = page.blocks.filter(b => b.type === 'title')
  const matches = candidates.filter(b => {
    const ev = b.evidence
    if (group) return group === b.group
    if (annotationKey && ev.annotationKey === annotationKey) return true
    if (quote && ev.quote && (quote.includes(ev.quote) || ev.quote.includes(quote))) return true
    return rects.some(([a,y,c,d]) => ev.rects.some(([l,t,r,u]) => l < c && a < r && t < d && y < u))
  })
  if (matches.length === 1) return {status:'found', block:matches[0]}
  return {status:group || rects.length || quote || annotationKey ? 'relink' : 'page', pageIndex}
}

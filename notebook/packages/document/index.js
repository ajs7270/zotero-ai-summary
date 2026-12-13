import {validateVisual} from '../visuals/index.js'

const digest = /^[a-f0-9]{64}$/
const isText = s => typeof s==='string' && s.trim().length>0
function check(ok,message){ if(!ok)throw Error(message) }
function fields(x,list) {
  check(x && typeof x==='object' && !Array.isArray(x) &&
    Object.keys(x).sort().join('|')===list.split(' ').sort().join('|'),'필기 데이터의 필드를 확인하세요.')
}
function checkValue({type,value},widgets,seen) {
  if(['steps','comparison','equation'].includes(type)){
    check(value.type===type,'그림 유형이 일치하지 않습니다.')
    validateVisual(value)
  } else if(type==='widget') {
    fields(value,'key')
    check(isText(value.key)&&Object.hasOwn(widgets,value.key)&&!seen.has(value.key),'등록된 그림을 한 번만 사용할 수 있습니다.')
    seen.add(value.key)
  } else {
    const pair=type==='detail'||type==='review'
    check(pair||['heading','title','brief','paragraph','jot','caption','highlight'].includes(type),'알 수 없는 블록입니다.')
    fields(value,pair?'title text':'text')
    check(isText(value.text)&&(!pair||isText(value.title)),'비어 있는 해설입니다.')
  }
}

/** The panel accepts complete, data-only readings. Code and widget templates
 * come from the reviewed extension, never the generated file. */
export function validateNotebook(data,edition,widgets={}) {
  fields(data,'format seed overlays sources')
  check(data.format==='paper-notebook'&&digest.test(edition),'논문 필기 노트 파일이 필요합니다.')
  fields(data.sources,'summary pinpoint-lesson anchors')
  check(Object.values(data.sources).every(x=>digest.test(x)),'원본 자료의 해시를 확인하세요.')
  const {seed,overlays}=data
  fields(seed,'edition title label credit url pages')
  check(seed.edition===edition && isText(seed.title)&&isText(seed.label)&&typeof seed.credit==='string'&&
    typeof seed.url==='string'&&(!seed.url||/^https:\/\//i.test(seed.url)),'PDF와 노트가 일치하지 않습니다.')
  check(Array.isArray(seed.pages)&&seed.pages.length&&Array.isArray(overlays)&&overlays.length===seed.pages.length,'PDF 쪽수가 다릅니다.')
  const ids=new Set(),seen=new Set()
  for(const [i,p] of seed.pages.entries()){
    fields(p,'name folio section terms width height rotation blocks')
    check([p.name,p.folio,p.section].every(isText)&&[p.width,p.height].every(v=>Number.isFinite(v)&&v>0)
      &&[0,90,180,270].includes(p.rotation)&&Array.isArray(p.terms)&&Array.isArray(p.blocks),'쪽 정보를 확인하세요.')
    for(const t of p.terms){
      fields(t,'term meaning')
      check(isText(t.term)&&isText(t.meaning),'용어 내용이 없습니다.')
    }
    const layer=overlays[i]
    fields(layer,'svg pins')
    check(isText(layer.svg)&&/^<svg\s/.test(layer.svg)&&!/<(?!\/?(?:svg|text|path|g)\b)|url\s*\(/i.test(layer.svg)&&Array.isArray(layer.pins),
      '올바른 PDF 안내 표시가 필요합니다.')
    check(p.blocks[0]?.type==='heading','쪽 제목이 없습니다.')
    let count=0,group='',source='',last='',reviewed=false
    for(const [pos,b] of p.blocks.entries()){
      fields(b,'id type group value evidence')
      check(isText(b.id)&&/^[a-z0-9-]+$/.test(b.id)&&!ids.has(b.id),'중복되거나 잘못된 ID입니다.')
      ids.add(b.id)
      const ev=b.evidence
      fields(ev,'pageIndex folio width height rotation space quote rects')
      check(ev.pageIndex===i&&ev.space==='pdf-top-left'&&['folio','width','height','rotation'].every(k=>ev[k]===p[k])
        &&typeof ev.quote==='string'&&Array.isArray(ev.rects)&&ev.rects.every(r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)
        &&r[0]>=0&&r[1]>=0&&r[2]>r[0]&&r[3]>r[1]&&r[2]<=p.width&&r[3]<=p.height),'원문 좌표를 확인하세요.')
      check(!reviewed&&(pos===0||b.type!=='heading'),'잘못된 쪽 구조입니다.')
      if(b.type==='title'){
        group=(i+1)+'-'+(++count)
        source=JSON.stringify(ev)
        check(ev.rects.length&&p.blocks[pos+1]?.type==='brief'&&p.blocks[pos+2]?.group===group&&p.blocks[pos+2].type!=='title','핵심과 심화 해설을 모두 지정하세요.')
      }
      if(!b.group){group='';source=''}
      check(b.group===group&&(!(b.type==='title'||b.type==='brief')||group)
        &&(b.type!=='brief'||last==='title')&&(!group||source===JSON.stringify(ev)),'해설과 원문 연결이 다릅니다.')
      if(b.type==='review'){check(!group,'복습 위치가 잘못되었습니다.');reviewed=true}
      last=b.type
      checkValue(b,widgets,seen)
    }
    check(layer.pins.length===count,'원문 번호 수가 다릅니다.')
    for(const [n,pin] of layer.pins.entries()){
      fields(pin,'group x w y h')
      check(pin.group===(i+1)+'-'+(n+1)&&[pin.x,pin.y,pin.w,pin.h].every(a=>Number.isFinite(a)&&a>=0)
      &&pin.w>0&&pin.h>0&&pin.x+pin.w<=100.01&&pin.y+pin.h<=100.01,'원문 번호 위치가 잘못되었습니다.')
    }
  }
  return data
}

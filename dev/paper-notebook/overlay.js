// PDF.js page divs are recycled during navigation and zoom. Decorate only pages
// of a matched document. Never touch the text/annotation layers or PDF bytes.
function nativePDF(v){
  const inner=v.reader._internalReader?._primaryView?._iframeWindow
  const viewer=inner?.PDFViewerApplication?.pdfViewer
  if(!viewer)return null
  return {viewer,doc:viewer.container.ownerDocument,box:viewer.container}
}

function decorate(v,index,div){
  const doc=div.ownerDocument
  const {svg,pins}=v.book.overlays[index]
  const overlay=doc.createElementNS('http://www.w3.org/1999/xhtml','div')
  overlay.className='pn-guide'
  overlay.style.cssText='position:absolute;inset:0;pointer-events:none;user-select:none;z-index:7;overflow:hidden;mix-blend-mode:multiply;'
  // Allow only inert vector primitives and presentation attributes. Do not
  // transfer markup, executable code or links from a saved document.
  const source=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement
  const allowed=new Set(['viewBox','x','y','d','color','transform','stroke','stroke-width','stroke-linecap','fill','opacity','text-anchor','font-size','data-id'])
  function draw(element){
    const type=element.localName
    if(!['svg','g','text','path'].includes(type))throw Error('Unsupported overlay')
    const node=doc.createElementNS('http://www.w3.org/2000/svg',type)
    for(const attr of element.attributes){
      if(allowed.has(attr.name)&&!attr.value.includes('url('))node.setAttribute(attr.name,attr.value)
    }
    if(type==='text'){
      node.textContent=element.textContent
      node.setAttribute('fill','currentColor')
      node.style.fontFamily='NotebookPen, "Apple SD Gothic Neo", sans-serif'
    }
    for(const child of element.children)node.appendChild(draw(child))
    return node
  }
  const ink=draw(source)
  ink.setAttribute('aria-hidden','true')
  ink.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;'
  overlay.appendChild(ink)
  for(const pin of pins){
    const b=doc.createElementNS('http://www.w3.org/1999/xhtml','button')
    b.setAttribute('type','button')
    b.setAttribute('data-group',pin.group)
    b.setAttribute('aria-label',pin.group+' 해설로 이동')
    b.title=v.book.seed.pages[index].blocks.find(b=>b.type==='title'&&b.group===pin.group)?.value.text||'해설 보기'
    b.style.cssText='position:absolute;appearance:none;cursor:pointer;pointer-events:auto;border:0;padding:0;margin:0;background:transparent;border-radius:6px;left:'+pin.x+'%;top:'+pin.y+'%;width:'+pin.w+'%;height:'+pin.h+'%;'
    b.addEventListener('click',event=>{
      event.stopPropagation()
      event.preventDefault()
      activateGroup(v,pin.group,true)
    },false,true)
    overlay.appendChild(b)
  }
  div.appendChild(overlay)
  return overlay
}
function highlight(v,group){
  if(!v.guides)return
  for(const layer of v.guides.layers.values()){
    for(const mark of layer.querySelectorAll('g[data-id]')){
      const selected=mark.getAttribute('data-id')===group
      mark.style.transition='filter 160ms ease-out,opacity 160ms ease-out'
      mark.style.opacity=selected||!group?'1':'.76'
      mark.style.filter=selected?'drop-shadow(0 0 2px #ffe974)':'none'
    }
    for(const b of layer.querySelectorAll('button')){
      b.style.transition='background-color 160ms ease-out'
      b.style.background=b.getAttribute('data-group')===group?'#ffdd5655':'transparent'
    }
  }
}
function activateGroup(v,group,scroll){
  if(!group)return
  const pageIndex=Number(group.split('-')[0])-1
  v.link=group
  v.flash=group
  highlight(v,group)
  settleCue(v)
  send(v,'focus',{pageIndex,group,scroll})
  if(scroll) {
    const details=v.body.closest('item-details')
    if(details&&v.win.Zotero_Tabs.selectedID===v.tabID){
      const pane=details.getPane(paneKey)
      if(pane)pane.open=true
      details.scrollToPane(paneKey,'instant').catch(fail)
    }
  }
}
function connectPDF(v,api){
  const {doc,box,viewer}=api
  const style=doc.createElementNS('http://www.w3.org/1999/xhtml','style')
  style.textContent=notebookAssets.css.split('\n')[0].replace('font-family:Pen','font-family:NotebookPen')+
    '\n@media print{.pn-guide{display:none!important}} .pn-guide button:focus-visible{outline:1px dotted #4168ae!important}'
  doc.head.appendChild(style)
  const layers=new Map()
  let settle
  function click(e){
    if(!v.ink||e.button!==0||e.target.closest('button,a,input,textarea')||doc.getSelection()?.toString())return
    const tool=v.reader._internalReader?._state?.tool?.type
    if(tool&&tool!=='pointer')return
    const page=e.target.closest('.page[data-page-number]')
    if(!page)return
    const n=Number(page.dataset.pageNumber)-1
    const spec=v.book.seed.pages[n]
    if(!spec||!layers.get(n)?.isConnected||viewer.getPageView(n)?.viewport?.rotation!==0)return
    const r=page.getBoundingClientRect()
    const x=(e.clientX-r.left)/r.width*spec.width,y=(e.clientY-r.top)/r.height*spec.height
    const found=spec.blocks.find(b=>b.type==='title'&&b.evidence.rects.some(([l,t,r,d])=>x>=l&&x<=r&&y>=t&&y<=d))
    if(found)activateGroup(v,found.group,true)
  }
  function scroll(){
    if(v.flash)settleCue(v)
    if(!v.sync||Date.now()<v.skipUntil||!v.ready)return
    clearTimeout(settle)
    settle=setTimeout(()=>{
      if(!v.sync||Date.now()<v.skipUntil||v.win.Zotero_Tabs.selectedID!==v.tabID)return
      const index=pageOf(v.reader)
      if(index==null)return
      const layer=layers.get(index)
      if(!layer)return
      const r=layer.getBoundingClientRect(), outer=box.getBoundingClientRect()
      if(!r.height||r.top>=outer.bottom||r.bottom<=outer.top)return
      const page=v.book.seed.pages[index]
      const focus=(outer.top+outer.height*.33-r.top)/r.height*page.height
      const anchors=page.blocks.filter(b=>b.type==='title'&&b.evidence.rects.length)
      const closest=anchors.sort((a,b)=>Math.abs(a.evidence.rects[0][1]-focus)-Math.abs(b.evidence.rects[0][1]-focus))[0]
      if(!closest||closest.group===v.link)return
      activateGroup(v,closest.group,outer.top-r.top>45)
    },190)
  }
  doc.addEventListener('click',click,true,true)
  box.addEventListener('scroll',scroll,false,true)
  return {doc,viewer,layers,destroy(){
    clearTimeout(settle)
    doc.removeEventListener('click',click,true)
    box.removeEventListener('scroll',scroll,false)
    style.remove()
    for(const node of layers.values())node.remove()
  }}
}
function refreshPDF(v){
  const api=nativePDF(v)
  if(!api)return
  if(v.guides?.doc!==api.doc){
    v.guides?.destroy()
    v.guides=connectPDF(v,api)
  }
  const {layers,viewer}=v.guides
  let updated=false
  // Only decorate the current page and its neighbors. Clear detached pages
  // during long-document navigation without keeping the PDF canvases alive.
  const index=pageOf(v.reader)??v.last
  const nearby=new Set([index-1,index,index+1])
  for(const [i,node] of layers){
    if(!nearby.has(i)){node.remove();layers.delete(i)}
  }
  for(const i of nearby){
    if(i<0||i>=v.book.seed.pages.length)continue
    const page=viewer.getPageView(i)
    const prev=layers.get(i)
    if(!page?.div||page.viewport?.rotation!==0){prev?.remove();layers.delete(i);continue}
    if(!prev?.isConnected||prev.parentNode!==page.div){
      prev?.remove()
      const layer=decorate(v,i,page.div)
      layer.style.display=v.ink?'block':'none'
      layers.set(i,layer)
      updated=true
    }
  }
  if(updated)highlight(v,v.flash)
}
// Each new destination or frame of a smooth PDF scroll supersedes the last
// timer. Only the extra click feedback is removed; the annotation art stays.
function settleCue(v){
  clearTimeout(v.clearCue)
  v.clearCue=setTimeout(()=>{
    const group=v.flash
    v.flash=''
    highlight(v,'')
    send(v,'settled',{group})
  },620)
}

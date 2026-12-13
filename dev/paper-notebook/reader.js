// The native reader owns every annotation. The sandbox can request a jump
// to an existing group. Notebook updates are accepted only from the publisher.
const views=new Map()
function pageOf(reader){
  const page=reader._internalReader?._state?.primaryViewStats?.pageIndex
  return Number.isInteger(page)?page:null
}
function flip(rects,height){
  return rects.map(([x,y,r,b])=>[x,height-b,r,height-y])
}
function send(v,type,fields={}){
  if(views.get(v.body)!==v)return
  v.port?.postMessage(JSON.stringify({channel:'pn',type,...fields}))
}
function onSelection({reader,params}) {
  const a=params.annotation,pos=a?.position
  for(const v of views.values()){
    if(!v.ready||v.reader.tabID!==reader.tabID||!pos?.rects?.length)continue
    const page=v.book.seed.pages[pos.pageIndex]
    if(!page||page.rotation!==0)continue
    if(!v.sync)continue
    // Selection starts a new panel cue. A pending scroll cue can refer to
    // the same passage and must not clear that new selection when it expires.
    clearTimeout(v.clearCue)
    v.flash=''
    highlight(v,'')
    send(v,'selection',{pageIndex:pos.pageIndex,quote:a.text||'',rects:flip(pos.rects,page.height)})
    if(lab.probe)record('selection',{pageIndex:pos.pageIndex})
  }
}
function closeView(body){
  const v=views.get(body)
  if(!v)return
  views.delete(body)
  clearTimeout(v.clearCue)
  v.port?.close()
  v.guides?.destroy()
  v.stopSizing?.()
  if(v.timer)clearInterval(v.timer)
  if(v.watch)clearInterval(v.watch)
  v.frame?.remove()
}
function registerNotebook({id,rootURI}){
  const icon=rootURI+'icons/icon-32.png'
  Zotero.Reader.registerEventListener('renderTextSelectionPopup',onSelection,id)
  return Zotero.ItemPaneManager.registerSection({
    paneID:'paper-notebook',pluginID:id,
    header:{l10nID:'pn-section',icon,l10nArgs:'{}'},
    sidenav:{l10nID:'pn-section',icon,l10nArgs:'{}'},
    onItemChange({tabType,body,setEnabled}){
      const enabled=tabType==='reader'
      setEnabled(enabled)
      if(!enabled)closeView(body)
    },
    onRender({doc,body}){
      const details=body.closest('item-details')
      const tabID=details?.tabID||details?.dataset.tabId
      if(!tabID)return
      if(views.get(body)?.tabID===tabID)return
      closeView(body)
      const v={body,win:doc.defaultView,tabID}
      views.set(body,v)
      body.textContent='원문과 필기를 연결하는 중…'
      mount(v).catch(e=>{fail(e);if(views.get(body)===v)body.textContent='연결할 수 없습니다. 원문 판본과 필기 파일을 확인해 주세요.'})
    },
    onDestroy({body}){closeView(body)}
  })
}
function unregisterNotebook(key){
  for(const body of views.keys())closeView(body)
  Zotero.Reader.unregisterEventListener('renderTextSelectionPopup',onSelection)
  if(key)Zotero.ItemPaneManager.unregisterSection(key)
}
async function pdfIdentity(item){
  if(!item?.isPDFAttachment()||item.libraryID!==Zotero.Libraries.userLibraryID)return
  const path=await item.getFilePathAsync()
  if(!path)return
  if(typeof IOUtils.computeHexDigest==='function')return IOUtils.computeHexDigest(path,'sha256')
  const sha=await crypto.subtle.digest('SHA-256',await IOUtils.read(path))
  return Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join('')
}

async function readBook(v) {
  if(!await IOUtils.exists(v.path))return null
  const file=await IOUtils.stat(v.path)
  const stamp=file.lastModified+':'+file.size
  if(stamp===v.stamp)return null
  const data=JSON.parse(await IOUtils.readUTF8(v.path))
  const trusted=notebookAssets.widgets[v.hash]||{}
  NotebookDocument.validateNotebook(data,v.hash,trusted.templates||{})
  return {book:{...data,...trusted,name:data.seed.label},stamp}
}

async function checkForUpdate(v) {
  if(v.loading||!v.body.isConnected||views.get(v.body)!==v||v.win.Zotero_Tabs.selectedID!==v.tabID)return
  v.loading=true
  try {
    const fresh=await readBook(v)
    if(!fresh||views.get(v.body)!==v)return
    const {body,win,tabID,reader,item,hash,path}=v
    const state={sync:v.sync??true,ink:v.ink??true,mode:v.mode||'full'}
    closeView(body)
    const next={body,win,tabID,reader,item,hash,path,...fresh,...state,loading:true,ready:false}
    views.set(body,next)
    watch(next)
    try {await mountFrame(next)} finally {next.loading=false}
    record('publication',{name:next.book.name})
  } catch(e){
    if(!v.warned){fail(e);v.warned=true}
    if(!v.book&&views.get(v.body)===v)v.body.textContent='이 PDF의 필기 자료를 확인해 주세요.'
  } finally{v.loading=false}
}
function watch(v){
  v.watch=setInterval(()=>checkForUpdate(v),1300)
}
async function navigate(v,{pageIndex,group}){
  const page=v.book.seed.pages[pageIndex]
  if(!Number.isInteger(pageIndex)||!page||v.reader.itemID!==v.item.id)return
  const match=group&&page.blocks.find(b=>b.type==='title'&&b.group===group)
  if(group&&!match)return
  const rects=match?.evidence?.rects
  const target=rects?.length&&page.rotation===0?{position:{pageIndex,rects:flip(rects,page.height)}}:{pageIndex}
  v.last=pageIndex
  v.skipUntil=Date.now()+900
  if(group)activateGroup(v,group,false)
  else highlight(v,null)
  const pdf=v.reader._internalReader?._primaryView
  // Avoid stacking Zotero's built-in two-second flash on top of the brief
  // panel cue. Use the same PDF.js movement and our own settling timer.
  if(target.position&&typeof pdf?.navigateToPosition==='function'){
    const clone=value=>Components.utils.cloneInto(value,v.reader._iframeWindow)
    pdf.navigateToPosition(clone(target.position),clone({block:'center'}))
  }else await v.reader.navigate(target)
  if(lab.probe)record('navigate',{pageIndex,group,rects:rects?.length||0})
}
function incoming(v,event){
  if(typeof event.data!=='string'||event.data.length>16000000)return
  let msg
  try{msg=JSON.parse(event.data)}catch{return}
  if(msg?.channel!=='pn')return
  switch(msg.type){
    case 'ready':
      v.ready=true
      record('ready',{book:v.book.name,pageIndex:msg.pageIndex,sources:v.book.sources})
      break
    case 'error':record('frame-error',{message:String(msg.message).slice(0,200)});break
    case 'navigate':if(v.ready)navigate(v,msg).catch(fail);break
    case 'follow':
      if(v.ready&&v.sync&&msg.group!==v.link)navigate(v,msg).catch(fail)
      break
    case 'hover':highlight(v,msg.group||v.flash);break
    case 'sync':
      v.sync=msg.on===true
      if(v.sync)send(v,'page',{pageIndex:pageOf(v.reader)??0})
      break
    case 'ink':
      v.ink=msg.on===true
      for(const layer of v.guides?.layers.values()||[])layer.style.display=v.ink?'block':'none'
      break
    case 'mode':if(msg.mode==='brief'||msg.mode==='full')v.mode=msg.mode;break
    case 'result':if(lab.probe)v.result=msg.result;break
  }
}
async function mount(v){
  const {body,win,tabID}=v
  const reader=await until(()=>Zotero.Reader.getByTabID(tabID),'reader by tab')
  const item=Zotero.Items.get(reader.itemID)
  const hash=await pdfIdentity(item)
  if(views.get(body)!==v)return
  if(!hash||!/^[a-f0-9]{64}$/.test(hash)){
    body.textContent='개인 라이브러리의 PDF를 열어 주세요.'
    return
  }
  await reader._initPromise
  if(views.get(body)!==v)return
  const path=PathUtils.join(lab.notebooks,hash+'.json')
  Object.assign(v,{reader,item,hash,path})
  body.textContent='이 PDF에 연결된 필기 노트가 없습니다. 두 스킬로 노트를 만들면 이곳에 표시됩니다.'
  watch(v)
  await checkForUpdate(v)
}

async function mountFrame(v){
  const {body,win,tabID,reader,book}=v
  const frame=win.document.createElementNS('http://www.w3.org/1999/xhtml','iframe')
  frame.setAttribute('sandbox','allow-scripts')
  frame.setAttribute('title','논문 필기 노트')
  frame.style.cssText='border:1px solid #cdd3df;border-radius:6px;box-sizing:border-box;width:100%;height:calc(100vh - 116px);min-height:245px;display:block;background:#fffefa'
  const pageIndex=pageOf(reader)??0
  Object.assign(v,{frame,last:pageIndex,skipUntil:Date.now()+900})
  const connect=()=>{
    try{
      if(views.get(body)!==v||v.port)return
      record('frame-loaded',{state:frame.contentDocument?.readyState,url:frame.contentDocument?.URL?.slice(0,45),has:!!frame.contentDocument?.getElementById('folios')})
      if(frame.contentDocument?.URL!=='about:srcdoc')return
      const channel=new win.MessageChannel()
      v.port=channel.port1
      v.port.onmessage=e=>incoming(v,e)
      frame.contentWindow.postMessage('pn-connect','*',[channel.port2])
      record('connected',{name:book.name})
    }catch(e){fail(e)}
  }
  frame.addEventListener('load',connect,false,true)

  const payload=JSON.stringify({seed:book.seed,templates:book.templates||{},pageIndex,mode:v.mode,sync:v.sync,ink:v.ink}).replace(/</g,'\\u003c')
  const js=notebookAssets.js+'\n;'+(book.script||'')+'\n;'+(!lab.probe?'':frameProbe)
  const html='<!doctype html><html lang="ko"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; font-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'">'+
    '<style>'+notebookAssets.css+'\n'+(book.style||'')+'</style></head><body><script type="application/json" id="payload">'+payload+'</script>'+
    '<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>'
  frame.srcdoc=html
  body.replaceChildren(frame)
  fitSection(v)
  await until(()=>views.get(body)!==v||(frame.contentDocument?.URL==='about:srcdoc'&&frame.contentDocument.readyState!=='loading'),'sandbox document')
  if(views.get(body)!==v)return
  connect()
  record('mount',{name:book.name,pageIndex})
  function update(){
    if(!body.isConnected||win.Zotero_Tabs.selectedID!==tabID)return
    v.adjust?.()
    if(!v.noOverlay)try{refreshPDF(v)}catch(e){fail(e);v.noOverlay=true}
    if(!v.sync||Date.now()<v.skipUntil)return
    if(!v.ready||!body.isConnected||win.Zotero_Tabs.selectedID!==tabID)return
    const index=pageOf(reader)
    if(index===null||v.last===index||!book.seed.pages[index])return
    v.last=index
    send(v,'page',{pageIndex:index})
    const first=book.seed.pages[index].blocks.find(b=>b.type==='title')
    if(first)activateGroup(v,first.group,false)
  }
  update()
  v.timer=setInterval(update,175)
}
// Item-details adds virtual scroll height to support pinning a short last
// section. That value can outlive the PDF preview above us during tab switches.
// Size against the *visible* viewport and clamp only past our own last section.
function fitSection(v){
  const {frame,body,win}=v
  const details=body.closest('item-details')
  const pane=details?.getPane(paneKey)
  if(!pane)return
  const scroll=pane.parentElement
  const adjust=()=>{
    if(!frame.isConnected||!frame.clientHeight||!scroll.clientHeight||win.Zotero_Tabs.selectedID!==v.tabID)return
    const minHeight=215
    const rect=pane.getBoundingClientRect(), viewport=scroll.getBoundingClientRect()
    const h=Math.max(minHeight,Math.floor(scroll.clientHeight-rect.height+frame.offsetHeight))
    if(Math.abs(frame.offsetHeight-h)>1)frame.style.height=h+'px'
    if(rect.top<viewport.top-1&&h>minHeight&&details.getEnabledPanes().at(-1)===pane)
      scroll.scrollTop+=rect.top-viewport.top
  }
  const observer=new win.ResizeObserver(adjust)
  observer.observe(scroll)
  observer.observe(pane)
  scroll.addEventListener('scroll',adjust,false,true)
  v.adjust=adjust
  v.stopSizing=()=>{observer.disconnect();scroll.removeEventListener('scroll',adjust)}
  adjust()
}

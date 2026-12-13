// This overlay is shipped only in the generated lab XPI, under a different ID.
let paneKey, activeLab=false, trace=Promise.resolve()
function record(event, info={}) {
  if (!activeLab) return
  const line=JSON.stringify({time:Date.now(),event,...info})+'\n'
  trace=trace.catch(()=>{}).then(()=>IOUtils.writeUTF8(PathUtils.join(lab.profile,'notebook-events.jsonl'),line,{mode:'appendOrCreate'}))
}
function fail(err) {
  record('error',{message:String(err).slice(0,380),line:err?.lineNumber})
}
function startup(options) {
  if (options.id!==lab.id || Zotero.Profile.dir!==lab.profile ||
      Zotero.forceDataDir!==lab.data || Zotero.DataDirectory.dir!==lab.data ||
      Zotero.Prefs.get('httpServer.enabled')!==false ||
      Zotero.Prefs.get('sync.autoSync')!==false || Zotero.Users.getCurrentUserID()) return
  activeLab=true
  record('start',{version:Zotero.version,isolated:true})
  try {
    summary_startup(options)
    record('summary',{endpoints:aiSummaryScope.registeredEndpoints.length})
    paneKey=registerNotebook(options)
    record('registered',{key:paneKey})
    if (!paneKey)throw Error('Section registration failed')
    Zotero.uiReadyPromise.then(async()=>{
      try{await startLab()}catch(e){
        fail(e);await trace
        if(lab.probe)Services.startup.quit(Services.startup.eAttemptQuit)
      }
    })
  } catch(err){fail(err)}
}
async function shutdown(){
  if(!activeLab)return
  unregisterNotebook(paneKey)
  if (aiSummaryScope)summary_shutdown()
  record('shutdown')
  await trace
  activeLab=false
}
function onMainWindowLoad({window}){if(activeLab)loadStrings(window)}
function loadStrings(win){
  win.MozXULElement.insertFTLIfNeeded('paper-notebook.ftl')
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(read,label,count=150){
  for (let i=0;i<count;i++){
    const value=read()
    if(value)return value
    await delay(100)
  }
  throw Error('Timeout: '+label)
}
async function prepareItem(name,title){
  const source=PathUtils.join(lab.fixtures,name+'.pdf')
  const keyPath=PathUtils.join(lab.profile,name+'-key.txt')
  if(await IOUtils.exists(keyPath)){
    const item=Zotero.Items.getByLibraryAndKey(Zotero.Libraries.userLibraryID,await IOUtils.readUTF8(keyPath))
    if(!item?.isPDFAttachment())throw Error('Missing fixture attachment')
    return item
  }
  const item=await Zotero.Attachments.importFromFile({file:source,title,contentType:'application/pdf',libraryID:Zotero.Libraries.userLibraryID})
  await IOUtils.writeUTF8(keyPath,item.key)
  return item
}
async function showNotebook(win,reader){
  const context=win.ZoteroContextPane
  context.collapsed=false
  const outer=win.document.getElementById('zotero-context-pane')
  const panelWidth=Math.min(605,Math.floor(win.innerWidth*0.455))
  outer.setAttribute('width',String(panelWidth))
  outer.style.width=panelWidth+'px'
  if(context.context)context.context.mode='item'
  const details=await until(()=>win.document.getElementById(reader.tabID+'-context'),'reader context')
  const pane=await until(()=>details.getPane(paneKey),'registered pane')
  details.pinnedPane=paneKey
  pane.open=true
  const cs=pane.querySelector('collapsible-section')
  if(cs)cs.open=true
  await details.scrollToPane(paneKey,'instant')
  await delay(450)
  await details.scrollToPane(paneKey,'instant')
  record('visible',{width:pane.clientWidth,height:pane.clientHeight,hidden:pane.hidden,tabType:details.tabType})
}
async function startLab(){
  const win=await until(()=>Zotero.getMainWindow(),'main window')
  loadStrings(win)
  record('window')
  if(win.outerWidth<1180){
    win.resizeTo(!lab.probe?Math.min(1480,win.screen.availWidth-30):1440,!lab.probe?Math.min(1000,win.screen.availHeight-42):960)
  }
  await Zotero.Libraries.get(Zotero.Libraries.userLibraryID).waitForDataLoad('item')
  await delay(850)
  record('items-ready')
  const example=await prepareItem('classification','장면 분류기 비교 · 예제')
  const dagger=await prepareItem('dagger','DAgger · 논문 필기 노트')
  record('fixtures')
  for (let [item,pageIndex] of [[example,0],[dagger,3]]) {
    const reader=await Zotero.Reader.open(item.id,{pageIndex},{openInWindow:false}) ||
      await until(()=>Zotero.Reader.getByTabID(win.Zotero_Tabs.selectedID),'existing tab')
    record('opened',{tabID:reader.tabID})
    await reader._initPromise
    if(reader.itemID!==item.id)throw Error('Unexpected attachment')
    reader.toggleSidebar?.(false)
    record('reader',{pageIndex})
    await showNotebook(win,reader)
    const view=await until(()=>Array.from(views.values()).find(v=>v.reader===reader&&v.ready),'frame ready')
    reader.zoomPageWidth?.()
    await reader.navigate({pageIndex})
    await until(()=>pageOf(reader)===pageIndex,'initial PDF page')
    view.last=pageIndex
    view.skipUntil=Date.now()+950
    send(view,'page',{pageIndex})
    const first=view.book.seed.pages[pageIndex].blocks.find(b=>b.type==='title')
    if(first)activateGroup(view,first.group,false)
    await delay(520)
    view.adjust?.()
    const section=win.document.getElementById(reader.tabID+'-context').getPane(paneKey)
    const port=section.parentElement
    port.scrollTop+=section.getBoundingClientRect().top-port.getBoundingClientRect().top
    await delay(180)
    record('layout',{top:section.getBoundingClientRect().top-port.getBoundingClientRect().top,
      bottom:port.getBoundingClientRect().bottom-view.frame.getBoundingClientRect().bottom,width:view.frame.clientWidth,height:view.frame.clientHeight})
    if(lab.probe)await probePanel(view,win)
    else {
      const details=win.document.getElementById(reader.tabID+'-context')
      await details.scrollToPane(paneKey,'instant')
      record('preview',{name:view.book.name,pageIndex:pageOf(reader),width:view.frame.clientWidth,height:view.frame.clientHeight})
    }
  }
  if(lab.extra)await probeExtra(win)
  record('complete',{mode:lab.probe?'check':'preview'})
  if(lab.probe){
    await trace
    await delay(400)
    Services.startup.quit(Services.startup.eAttemptQuit)
  }
}

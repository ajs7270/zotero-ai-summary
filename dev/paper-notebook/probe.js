const frameProbe=';('+runFrameChecks.toString()+')();'
function runFrameChecks(){
  addEventListener('pn-data',event=>{
    if(typeof event.detail!=='string')return
    let message
    try{message=JSON.parse(event.detail)}catch{return}
    if(message.channel!=='pn'||message.type!=='check')return
    const get=s=>document.querySelector(s)
    const send=result=>window.dispatchEvent(new CustomEvent('pn-test-result',{detail:result}))
    try{
      const {action}=message
      if(action==='brief'||action==='full')get('#'+action).click()
      if(action==='ink'||action==='sync')get('#'+action).click()
      if(action==='follow'){
        const el=get('#notes'),target=get('.thought[data-id="2-1"]')
        el.dispatchEvent(new WheelEvent('wheel',{deltaY:350}))
        el.scrollTop+=target.getBoundingClientRect().top-el.getBoundingClientRect().top-10
      }
      if(action==='graph'){
        const round=get('[data-round="3"]')
        if(round)round.click()
        else get('.nb-steps .nb-choice[data-index="1"]').click()
      }
      if(action==='go')get('.match[data-id="'+message.group+'"]').click()
      const graph=get('#roundNote')?.textContent.startsWith('3회차')||get('.nb-steps .nb-choice[data-index="1"]')?.getAttribute('aria-pressed')==='true'
      send({page:Number(get('#page-select').value),pages:document.querySelectorAll('.folio').length,
        brief:get('.brief')?.textContent,lesson:get('[data-kind="paragraph"]')?.textContent,
        isBrief:get('#brief').getAttribute('aria-pressed')==='true',
        visibleBrief:get('.brief')?.getBoundingClientRect().height>0,
        visibleLesson:get('[data-kind="paragraph"]')?.getBoundingClientRect().height>0,
        readOnly:!get('textarea,[contenteditable=true],input:not([type=range]),.nb-mode,.nb-actions'),
        hit:get('.thought.hit')?.dataset.id,graph:!!graph,width:innerWidth,height:innerHeight,
        pen:document.fonts.check('20px Pen'),overflow:get('#notes').scrollWidth-get('#notes').clientWidth,
        isolated:typeof window.Zotero==='undefined'})
    }catch(e){send({error:String(e)})}
  })
}
async function probePanel(v,win){
  const check=async(action,fields={})=>{
    v.result=null;send(v,'check',{action,...fields})
    const result=await until(()=>v.result,'result '+action,50)
    record('check',{action,book:v.book.name,...result})
    if(result.error||!result.isolated||result.width<100||result.height<100||result.pages!==v.book.seed.pages.length)throw Error('Invalid panel '+action)
    return result
  }
  const first=await check('initial')
  const layers=v.guides?.layers
  const pins=Array.from(layers?.values()||[]).reduce((n,layer)=>n+layer.querySelectorAll('button').length,0)
  record('ink-summary',{name:v.book.name,pins,pages:layers?.size||0})
  const dagger=v.book.name==='DAgger'
  if(!first.pen||first.overflow>1||!first.readOnly||first.isBrief||first.visibleBrief||!first.visibleLesson)throw Error('Read-only layout failed')
  await delay(1350)
  if(dagger)await captureFixture(v,win,'lesson')
  const summary=await check('brief')
  if(!summary.isBrief||!summary.visibleBrief||summary.visibleLesson||!summary.brief||summary.brief===first.lesson)throw Error('Summary mode failed')
  if(dagger)await captureFixture(v,win,'summary')
  const lesson=await check('full')
  if(lesson.isBrief||!lesson.visibleLesson||!lesson.lesson)throw Error('Lesson mode failed')
  if(!(await check('graph')).graph)throw Error('Widget failure')
  if(dagger)await captureFixture(v,win,'round')
  await check('go',{group:'2-1'})
  await until(()=>pageOf(v.reader)===1,'native PDF navigation')
  await delay(1150)
  if((await check('settled-from-note')).hit||v.flash||v.reader._internalReader._primaryView._highlightedPosition)
    throw Error('Highlight remained after navigation to the paper')
  await v.reader.navigate({pageIndex:0})
  await until(()=>pageOf(v.reader)===0,'native page 1')
  await delay(600)
  if((await check('reverse')).page!==1)throw Error('Reverse navigation failed')
  const block=v.book.seed.pages[0].blocks.find(b=>b.type==='title')
  const ev=block.evidence
  // Select the same passage just before the preceding scroll cue expires.
  activateGroup(v,block.group,false)
  await delay(480)
  onSelection({reader:v.reader,params:{annotation:{position:{pageIndex:0,rects:flip(ev.rects,ev.height)},text:ev.quote}}})
  await delay(260)
  if((await check('selection')).hit!==block.group)throw Error('Selection event failed')
  const pin=()=>v.guides?.layers.get(0)?.querySelector('button[data-group="1-2"]')
  if(!pin()||pins<2)throw Error('PDF guide count')
  pin().click()
  await delay(260)
  if((await check('pin')).hit!=='1-2')throw Error('Margin note did not reach the panel')

  await delay(760)
  const cue=await check('settled-from-paper')
  const layer=v.guides.layers.get(0)
  if(cue.hit||v.flash||!layer.querySelector('svg path')||!pin().getBoundingClientRect().width||
    layer.querySelector('g[data-id="1-2"]').style.filter!=='none')throw Error('Temporary cue or original ink mismatch')
  record('cleared',{book:v.book.name,ink:true})

  const width=pin().getBoundingClientRect().width
  v.reader.zoomIn()
  await delay(900)
  const w2=pin()?.getBoundingClientRect().width
  if(!w2||Math.abs(width-w2)<0.5)throw Error('Pin did not resize with the page')
  record('zoom',{name:v.book.name,before:width,after:w2})
  v.reader.zoomPageWidth()
  await delay(400)
  await check('ink')
  if(v.ink||pin().getBoundingClientRect().width)throw Error('Hide ink failed')
  await check('ink')
  if(!v.ink||!pin().getBoundingClientRect().width)throw Error('Show ink failed')
  await check('sync')
  if(v.sync)throw Error('Sync off failed')
  await check('sync')
  if(!v.sync)throw Error('Sync on failed')
  await delay(550)
  await check('follow')
  await until(()=>pageOf(v.reader)===1,'follow panel scroll',55)
  record('passed',{book:v.book.name,mode:lab.probe})
}
async function captureFixture(v,win,name){
  if(!activeLab||!lab.probe||Zotero.Profile.dir!==lab.profile||
      win.Zotero_Tabs.selectedID!==v.reader.tabID)return
  try {
    const section=v.body.closest('item-details').getPane(paneKey)
    const port=section.parentElement
    record('viewport',{top:section.getBoundingClientRect().top-port.getBoundingClientRect().top,
      bottom:port.getBoundingClientRect().bottom-v.frame.getBoundingClientRect().bottom,scrollTop:port.scrollTop,contentHeight:port.scrollHeight,client:port.clientHeight})
    const rect=new win.DOMRect(0,0,win.innerWidth,win.innerHeight)
    const bitmap=await win.browsingContext.currentWindowGlobal.drawSnapshot(rect,1,'#ffffff')
    const canvas=win.document.createElementNS('http://www.w3.org/1999/xhtml','canvas')
    canvas.width=bitmap.width
    canvas.height=bitmap.height
    canvas.getContext('2d').drawImage(bitmap,0,0)
    bitmap.close()
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    await IOUtils.write(PathUtils.join(lab.profile,name+'.png'),new Uint8Array(await blob.arrayBuffer()))
    record('capture',{name,width:canvas.width,height:canvas.height})
  }catch(error){record('capture-failed',{message:String(error)})}
}

// At this point the extension is already loaded and both built-in examples
// have passed. A separate process publishes a third PDF and updates it twice.
async function probeExtra(win){
  const item=await prepareItem('extra','표식 재단 · 공개 테스트 자료')
  const reader=await Zotero.Reader.open(item.id,{pageIndex:0},{openInWindow:false}) ||
    await until(()=>Zotero.Reader.getByTabID(win.Zotero_Tabs.selectedID),'extra tab')
  await reader._initPromise
  await showNotebook(win,reader)
  const current=()=>Array.from(views.values()).find(v=>v.reader===reader)
  const empty=await until(()=>current()?.hash&&current(),'new attachment')
  if(empty.book||await IOUtils.exists(empty.path))throw Error('Third PDF was already bundled')
  record('request',{phase:'first'})
  for(const phase of ['first','summary','lesson']){
    const view=await until(()=>current()?.ready&&current()!==probeExtra.last&&current(),'publication '+phase,280)
    probeExtra.last=view
    await delay(450)
    const action=phase==='summary'?'brief':'full'
    view.result=null
    send(view,'check',{action})
    const snap=await until(()=>view.result,'read publication')
    if(!snap.readOnly||snap.pages!==1||snap.overflow>1||!snap.isolated)throw Error('Third panel layout failed')
    if(phase==='first'&&!snap.brief.includes('137mm'))throw Error('Summary did not load')
    if(phase!=='first'&&(!snap.brief.includes('한 장 부족')||snap.isBrief!==(phase==='summary')))throw Error('Summary update failed')
    if(phase==='lesson'&&(!snap.lesson.includes('자투리 검산')||!snap.visibleLesson))throw Error('Lesson update failed')
    record('reloaded',{phase,summaryShown:snap.visibleBrief,lessonShown:snap.visibleLesson})
    if(phase==='lesson')await captureFixture(view,win,'new-paper')
    else record('request',{phase:phase==='first'?'summary':'lesson'})
  }
}

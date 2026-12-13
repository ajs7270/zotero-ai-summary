import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {locate} from '../packages/host/index.js'
import {validateNotebook} from '../packages/document/index.js'
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const read=file=>readFileSync(file,'utf8')

test('app and libraries have explicit, acyclic public entry points',()=>{
  const tree=new Map()
  for(const layer of ['packages','apps']){
    for(const sub of readdirSync(resolve(repo,layer)).filter(s=>!s.startsWith('.'))){
      const dir=resolve(repo,layer,sub),spec=JSON.parse(read(resolve(dir,'package.json')))
      const entry=resolve(dir,spec.exports)
      const deps=Object.keys(spec.dependencies||{})
      tree.set(spec.name,{entry,deps,layer})
      read(entry)
      const source=read(entry)+(layer==='apps'?read(resolve(dir,'frame.js')):'')
      for(const [,target] of source.matchAll(/(?:from|import)\s*['"](\.\.[^'"]+)['"]/g)){
        assert.ok(target.endsWith('/index.js'))
        const dep=JSON.parse(read(resolve(dirname(resolve(dir,target)),'package.json')))
        assert.ok(deps.includes(dep.name),target)
      }
    }
  }
  function visit(key,seen=[]){
    assert.ok(!seen.includes(key))
    for(const dep of tree.get(key).deps){
      assert.equal(tree.get(dep)?.layer,'packages')
      visit(dep,[...seen,key])
    }
  }
  for(const key of tree.keys())visit(key)
  assert.deepEqual([...tree.values()].filter(s=>s.layer==='apps').map(s=>s.entry),[resolve(repo,'apps/zotero/index.js')])
})

test('only an unambiguous point or quoted span selects a thought in the exact PDF',()=>{
  const page={blocks:['1-1','1-2'].map((group,i)=>({type:'title',group,evidence:{quote:'text '+i,rects:[[0,12*i,30,12*i+10]]}}))}
  const doc={edition:'x',pages:[page]}
  const base={pageIndex:0,edition:'x'}
  assert.equal(locate(doc,{...base,rects:[[3,1,6,9]]}).block.group,'1-1')
  assert.equal(locate(doc,{...base,quote:'text 1'}).block.group,'1-2')
  assert.equal(locate(doc,{...base,quote:'text'}).status,'relink')
  assert.equal(locate(doc,{...base,edition:'y',group:'1-1'}).status,'relink')
})

test('the runtime refuses executable fields and mismatched editions',()=>{
  const h='f'.repeat(64)
  const data={format:'paper-notebook',seed:{title:'test',label:'test',credit:'',url:'',edition:h,pages:[]},overlays:[],
    sources:{summary:h,'pinpoint-lesson':h,anchors:h}}
  assert.throws(()=>validateNotebook({...data,script:'x'},h),/필드/)
  assert.throws(()=>validateNotebook(data,'a'.repeat(64)),/일치/)
})

test('both example pairs keep the two skill structures and evidence keys aligned',()=>{
  for(const name of ['dagger','classification']){
    const dir=resolve(repo,'examples',name)
    const summary=read(resolve(dir,'summary.md')),lesson=read(resolve(dir,'pinpoint-lesson.md'))
    const ids=body=>Array.from(body.matchAll(/<!-- pn:(\d+-\d+) -->/g),m=>m[1]).sort()
    assert.deepEqual(ids(summary),ids(lesson))
    assert.equal(ids(lesson).length,name==='dagger'?28:6)
    assert.equal((summary.match(/^## /gm)||[]).length,5)
    assert.equal((lesson.match(/^## /gm)||[]).length,14)
    assert.ok((lesson.match(/^Q\d+\. /gm)||[]).length>=5)
  }
})

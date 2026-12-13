import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {validateNotebook} from '../packages/document/index.js'
const data=JSON.parse(readFileSync(0,'utf8'))
let widgets={}
if(data.seed.pages.some(page=>page.blocks.some(b=>b.type==='widget'))){
  const directory=new URL('../examples/dagger/',import.meta.url)
  const hash=createHash('sha256').update(readFileSync(new URL('paper.pdf',directory))).digest('hex')
  if(hash===process.argv[2])widgets=JSON.parse(readFileSync(new URL('templates.json',directory),'utf8'))
}
try{validateNotebook(data,process.argv[2],widgets)}
catch(e){console.error(e.message);process.exitCode=1}

// Package only the reader, validator and reviewed, paper-specific drawings.
// Markdown and generated notebook files are distributed separately.
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'

const root=fileURLToPath(new URL('../',import.meta.url))
const output=resolve(root,'dist')
mkdirSync(output,{recursive:true})
const read=file=>readFileSync(resolve(root,file),'utf8')
const compile=async options=>(await build({absWorkingDir:root,bundle:true,format:'iife',target:'firefox140',
  platform:'browser',write:false,charset:'utf8',...options})).outputFiles[0].text
const js=await compile({entryPoints:['apps/zotero/index.js']})
const validator=await compile({entryPoints:['packages/document/index.js'],globalName:'NotebookDocument'})
writeFileSync(resolve(output,'document.js'),validator)
const font=readFileSync(resolve(root,'assets/pen.ttf')).toString('base64')
const css='@font-face{font-family:Pen;src:url(data:font/ttf;base64,'+font+') format("truetype");font-display:swap}\n'+
  ['notebook','blocks'].map(f=>read('packages/reader-ui/'+f+'.css')).join('\n')+'\n'+read('apps/zotero/frame.css')
const widgets={}
const name='examples/dagger/'
const digest=createHash('sha256').update(readFileSync(resolve(root,name+'paper.pdf'))).digest('hex')
widgets[digest]={script:read(name+'custom.js'),style:read(name+'custom.css'),templates:JSON.parse(read(name+'templates.json'))}
writeFileSync(resolve(output,'assets.js'),'var notebookAssets='+JSON.stringify({js,css,widgets})+';\n')
copyFileSync(resolve(root,'assets/pen-license.txt'),resolve(output,'pen-license.txt'))
console.log('Zotero reader bundle',js.length,'characters')

import test from 'node:test'
import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
import {readerHost} from '../host/index.js'
import {mountNotebook} from './index.js'

const evidence = {pageIndex:0, quote:'original', rects:[[5, 8, 45, 80]]}
const block = (type, value, group = '1-1', id = type) => ({type, id, value, group, evidence})
const text = value => ({text:value})
function fixture() {
  const {document} = parseHTML('<main></main>')
  const events = []
  const host = readerHost({
    navigate:(evidence, group) => events.push({evidence, group}),
    focus:group => events.push({group}),
    notice:message => events.push({message})
  })
  const blocks = [
    block('heading', text('원문과 함께 읽기'), ''),
    block('title', text('왜 **왼쪽**으로 돌릴까?')),
    block('brief', text('전문가가 ==조향==을 알려 준다.')),
    block('paragraph', text('정책 π*와 π* · *관찰* <img onerror=alert(1)>')),
    block('jot', text('바로 이 위치!')),
    block('steps', {type:'steps', items:[{label:'예측',detail:'직진'},{label:'정답',detail:'왼쪽'}]}),
    block('equation', {type:'equation', expression:'A+B', terms:[{symbol:'A',meaning:'첫째'},{symbol:'B',meaning:'둘째'}]}),
    block('widget', {key:'road'}),
    block('widget', {key:'toString'}, '1-1', 'unknown'),
    block('review', {title:'무엇을 학습할까?', text:'전문가의 조향'}, '')
  ]
  const seed = {edition:'test',pages:[{name:'예시',folio:'10',terms:[{term:'π',meaning:'정책'}],blocks}]}
  const root = document.querySelector('main')
  const templates = {road:'<div data-widget="road"></div>', paragraph:'<img>', unknown:'<img>'}
  const panel = mountNotebook({root,host,seed,templates})
  return {root,events,host,panel}
}

test('safe inline emphasis, literal math and build-only widget keys', () => {
  const {root, panel} = fixture()
  assert.equal(root.querySelector('.match strong').textContent, '왼쪽')
  assert.equal(root.querySelector('.brief mark').textContent, '조향')
  assert.equal(root.querySelector('.paragraph em').textContent, '관찰')
  assert.match(root.querySelector('.paragraph').textContent, /π\*와 π\*.*<img/)
  assert.equal(root.querySelectorAll('img,textarea,[contenteditable],script').length, 0)
  assert.equal(root.querySelectorAll('[data-widget=road]').length, 1)
  assert.equal(root.querySelector('.review p').textContent, '전문가의 조향')
  panel.setBrief(true)
  assert.ok(root.classList.contains('fast'))
  panel.setBrief(false)
  assert.ok(!root.classList.contains('fast'))
})

test('reader navigation, selection and disposal are scoped to this panel', () => {
  const {root, host, events, panel} = fixture()
  root.querySelector('.match strong').click()
  assert.deepEqual(events.shift(), {evidence, group:'1-1'})
  host.select({...evidence,edition:'test'})
  assert.deepEqual(events.shift(), {group:'1-1'})
  host.select({...evidence,edition:'wrong'})
  assert.match(events.shift().message, /판본/)
  panel.destroy()
  host.select({...evidence,edition:'test'})
  assert.deepEqual(events, [])
  assert.equal(root.children.length, 0)
})

test('glossary and visual choices work in both reading modes', () => {
  const {root, panel} = fixture()
  root.querySelector('.term').click()
  assert.equal(root.querySelector('.definition').textContent, 'π정책')
  assert.equal(root.querySelector('.definition').hidden, false)
  root.querySelector('.nb-steps .nb-choice[data-index="1"]').click()
  assert.equal(root.querySelector('.nb-steps [data-answer="1"]').hidden, false)
  panel.setBrief(true)
  root.querySelector('[data-token="1"]').click()
  assert.equal(root.querySelector('.nb-equation [data-answer="1"]').hidden, false)
  assert.equal(root.querySelector('.nb-steps [data-answer="1"]').hidden, false)
})

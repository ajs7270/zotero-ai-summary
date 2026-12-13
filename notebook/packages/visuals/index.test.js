import test from 'node:test';
import assert from 'node:assert/strict';
import {renderVisual, validateVisual} from './index.js';

function defaultVisual(type) {
  const base = {type, source: '사용자 작성 · 설명용 예시'};
  switch (type) {
    case 'steps':
      return {...base, title: '실험 순서', items: [
        {label: '준비', detail: '실험 조건을 정한다.'},
        {label: '측정', detail: '같은 조건에서 결과를 기록한다.'}
      ]};
    case 'equation':
      return {...base, title: '평균값 구하기', expression: 'μ = S / N', terms: [
        {symbol: 'μ', meaning: '평균값'}, {symbol: 'S', meaning: '측정값의 합'}, {symbol: 'N', meaning: '측정 횟수'}
      ]};
    case 'comparison':
      return {...base, title: '두 방법의 차이', labels: ['방법 A', '방법 B'], metrics: [
        {label: '소요 시간', unit: 'ms', lowerBetter: true, values: [20, 15]}
      ]};
    default: throw new Error('지원하지 않는 그림 종류입니다.');
  }
}

test('defaults create independent, renderable, portable data for each type', () => {
  for (const type of ['steps', 'equation', 'comparison']) {
    const original = defaultVisual(type);
    const snapshot = JSON.stringify(original);
    assert.equal(validateVisual(original), true);
    const html = renderVisual(original, 'a');
    assert.ok(html.includes('nb-' + type) && html.includes(original.source));
    assert.equal(JSON.stringify(original), snapshot);
    assert.deepEqual(defaultVisual(type), original);
  }
  assert.throws(() => defaultVisual('custom'));
});

test('steps use stable row numbers across generated labels and explanations', () => {
  const data = defaultVisual('steps');
  data.items[1] = {label: '점검', detail: '오차를 기록한다.'};
  assert.match(renderVisual(data, 'two'), /data-answer="1" hidden><strong class="nb-selected">점검<\/strong> 오차를 기록한다./);
});

test('equation matches literal symbols by longest match including repetitions', () => {
  const eq = {type:'equation', expression:'π* + π + π*', terms:[
    {symbol:'π', meaning:'현재 정책'}, {symbol:'π*', meaning:'전문가'}
  ]};
  const html = renderVisual(eq, 'eq-1');
  assert.deepEqual(Array.from(html.matchAll(/data-token="(\d+)"/g), m => m[1]), ['1','0','1']);
  assert.match(html, /nb-lit" data-token="0">π/);
  eq.terms.push({symbol:' π ',meaning:'다른 뜻'});
  assert.throws(() => validateVisual(eq), /중복/);
});

test('comparison preserves units, zero ties and nonzero small numbers, switching direction', () => {
  const data = defaultVisual('comparison');
  data.metrics[0].values = [0, 0];
  data.metrics.push({label:'증가량', unit:'%', values:[0.0001, 0.0002], lowerBetter:false});
  const html = renderVisual(data, 'compare');
  assert.match(html, /width:0%/);
  assert.match(html, /width:50%/);
  assert.match(html, /0.0001%/);
  assert.match(html, /0ms/);
  assert.match(html, /높을수록 좋음/);
  assert.equal(html.match(/nb-best/g).length, 3);
  assert.doesNotMatch(html, /NaN|Infinity/);
});

test('missing sources, ambiguous labels, illegal keys and non-finite values are rejected', () => {
  const cmp = defaultVisual('comparison');
  const met = cmp.metrics[0];
  for (const invalid of [
    null, [], {type:'__proto__'}, {type:'html'}, {...cmp, html:'...'}, {...cmp,source:''},
    {...cmp,labels:['same','same']}, {...cmp,labels:['A']},
    {...cmp,metrics:[{...met,unit:7}]}, {...cmp,metrics:[{...met,lowerBetter:'yes'}]},
    {...cmp,metrics:[{...met,script:'alert(1)'}]}, {...cmp,metrics:[{...met,values:[null,1]}]},
    {...cmp,metrics:[{...met,values:[-1,1]}]}, {...cmp,metrics:[{...met,values:[Infinity,1]}]},
    {...cmp,metrics:[{...met,values:[NaN,1]}]}, {...cmp,metrics:[{...met,values:[,1]}]},
    {...cmp,...JSON.parse('{"__proto__":{}}')}, {...defaultVisual('steps'),items:[]},
    {...defaultVisual('equation'),terms:[{symbol:'X',meaning:'words',html:'...'}]}
  ]) assert.throws(() => validateVisual(invalid));
});

test('literal notes resembling markup stay escaped in headings, captions, terms, labels and units', () => {
  const text = '\"><img/src=x/onerror=alert(1)>';
  for (const type of ['comparison','equation','steps']) {
    const data = defaultVisual(type);
    data.title = data.source = text;
    if (type === 'equation') data.expression = data.terms[0].symbol = text;
    if (type === 'comparison') data.labels[0] = data.metrics[0].unit = text;
    if (type === 'steps') data.items[0].label = data.items[0].detail = text;
    const html = renderVisual(data, text);
    assert.doesNotMatch(html, /<img/i);
    assert.ok(html.match(/&quot;&gt;&lt;img/g).length >= 5);
  }
});

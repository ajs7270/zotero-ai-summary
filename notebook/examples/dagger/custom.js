(()=>{
  const data=[[[[3.003,2.711,3.294],[0.308,0.008,0.599],[0.356,0.138,0.575],[0,0,0],[0,0,0]],[[3.003,2.711,3.294],[2.857,2.363,3.343],[3.156,2.825,3.488],[2.857,2.59,3.116],[3.958,3.65,4.257]],[[3.003,2.711,3.294],[2.355,1.934,2.768],[2.104,1.781,2.428],[1.853,1.489,2.218],[1.951,1.586,2.323]]],[[[1093,1077,1109],[2268,2243,2296],[2437,2409,2465],[2574,2550,2603],[2683,2659,2712],[2768,2740,2796],[2768,2740,2792],[2736,2712,2764],[2740,2712,2768],[2845,2817,2873],[2921,2893,2950],[2926,2897,2954],[2881,2853,2905],[2942,2917,2970],[2942,2917,2970],[2998,2974,3026],[2994,2970,3022],[2990,2962,3018],[2954,2926,2982],[3030,3006,3059]],[[1444,1424,1464],[1460,1440,1480],[1468,1448,1488],[1456,1436,1476],[1472,1452,1492],[1452,1432,1472],[1464,1444,1484],[1460,1440,1480],[1460,1436,1480],[1436,1416,1456],[1488,1468,1509],[1480,1460,1501],[1464,1444,1484],[1460,1440,1480],[1448,1428,1468],[1464,1444,1484],[1460,1440,1480],[1464,1440,1484],[1464,1444,1484],[1456,1436,1476]],[[1178,1161,1194],[1593,1573,1618],[2029,2005,2054],[2167,2142,2191],[2300,2276,2324],[2332,2308,2356],[2381,2356,2405],[2397,2372,2425],[2421,2397,2445],[2437,2413,2461],[2453,2425,2477],[2433,2409,2457],[2469,2445,2498],[2453,2429,2477],[2461,2437,2486],[2469,2445,2494],[2498,2469,2522],[2473,2449,2498],[2453,2425,2477],[2465,2437,2490]]],[[[83.67],[85.06],[85.3],[85.3],[85.31],[85.29],[85.39],[85.34],[85.27],[85.3],[85.31],[85.39],[85.27],[85.39],[85.39],[85.29],[85.44],[85.4],[85.39],[85.24]],[[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69],[83.69]],[[83.72],[83.94],[84.25],[84.31],[84.31],[84.32],[84.42],[84.46],[84.48],[84.52],[84.5],[84.5],[84.59],[84.6],[84.54],[84.63],[84.65],[84.66],[84.66],[84.73]]]];
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  const templates={
    road:`    <div class="viz-row text-small">
      <span class="dg-key"><svg class="dg-swatch" aria-hidden="true" viewBox="0 0 28 12"><line x1="0" y1="6" x2="28" y2="6" stroke="var(--da)" stroke-width="3"/></svg>DAgger</span>
      <span class="dg-key"><svg class="dg-swatch" aria-hidden="true" viewBox="0 0 28 12"><line x1="0" y1="6" x2="28" y2="6" stroke="var(--bc)" stroke-width="3" stroke-dasharray="7 4"/></svg>BC</span>
      <span class="dg-key"><svg class="dg-swatch" aria-hidden="true" viewBox="0 0 28 12"><line x1="2" y1="6" x2="26" y2="6" stroke="var(--soft)" stroke-width="3" stroke-linecap="round" stroke-dasharray=".1 6"/></svg>전문가</span>
    </div>
    <svg id="dg-road" class="dg-image dg-track" role="img" aria-label="같은 커브에서 조향이 늦어진 두 차량의 주행 예시. 행동 복제 차량은 바깥으로 벗어나고 DAgger 차량은 방향을 고쳐 가운데로 돌아온다."></svg>
    <div class="dg-play">
      <button type="button" class="btn btn-primary" id="dg-run">주행 재생</button>
      <div class="dg-time">
        <label class="dg-between text-small" for="dg-progress"><span>주행</span><span class="tabular-nums" id="dg-pct">100%</span></label>
        <input class="form-range" type="range" id="dg-progress" min="0" max="100" value="100" step="1">
      </div>
    </div>
`,
    loop:`      <div class="viz-controls" role="group" aria-label="학습 회차">
        <button type="button" class="btn" data-round="1" aria-pressed="false">1회차</button>
        <button type="button" class="btn" data-round="2" aria-pressed="true">2회차</button>
        <button type="button" class="btn" data-round="3" aria-pressed="false">3회차</button>
      </div>
    <svg id="dg-loop" class="dg-image dg-flow" role="img" aria-label="주행 중 방문한 상태마다 전문가의 행동을 정답으로 기록한 뒤 매 회차의 데이터를 합쳐 다음 정책을 학습하는 과정"></svg>
`,
    chart:`<div class="dg-heading" id="dg-topic"></div>
<div id="dg-values" class="dg-values" aria-live="polite"></div>
<svg id="dg-chart" class="dg-image dg-chart" role="img"></svg>
<label class="dg-ctrl"><span id="dg-round-num"></span><input aria-label="학습 회차" type="range" min="0" max="19" value="19" step="1" id="dg-checkpoint"></label>`
  };
  const checkpoints=[1,5,10,15,20];
  const steps=e=>e===0?checkpoints:Array.from({length:20},(_,i)=>i+1);
  for(const root of document.querySelectorAll('[data-widget]')){
    const kind=root.dataset.widget;
    if(!/^(road|loop|chart[012])$/.test(kind))continue;
    const isChart=kind.startsWith('chart');
    root.innerHTML=isChart?templates.chart.replaceAll('id="dg-','id="dg-'+kind+'-'):templates[kind];
    const reading=isChart?document.createElement('p'):null;
    if(isChart){
      reading.className='curveText';
      root.after(reading);
    }
    const get=id=>root.querySelector('#dg-'+(isChart?kind+'-':'')+id);
    const state={position:100,round:2,iteration:20,experiment:+kind.slice(-1)};
    const road=get('road'), loop=get('loop'), chart=get('chart');
    const progress=get('progress'), run=get('run'), checkpoint=get('checkpoint');
    const rounds=Array.from(root.querySelectorAll('[data-round]'));
    let view,playFrame=0,plot;
  const cs = ['var(--da)','var(--bc)','var(--sm)'];
  const clamp = (a,l=0,h=1) => Math.min(h,Math.max(l,a));
  const ease = (t,a,b) => {const q=clamp((t-a)/(b-a));return q*q*(3-2*q)};
  const point = (x,y) => x.toFixed(2)+' '+y.toFixed(2);
  const segment=(x1,y1,x2,y2,c='var(--rule)',w=1,extras='') => '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+c+'" stroke-width="'+w+'" '+extras+'/>';
  const path=(d,c,w=1,props='')=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linejoin="round" '+props+'/>';
  const disk=(x,y,r,c,props='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" '+props+'/>';
  const txt=(x,y,s,anchor='middle',cls='')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" class="'+cls+'">'+s+'</text>';
  const group=(t,body,props='')=>'<g transform="'+t+'" '+props+'>'+body+'</g>';
  const shift=(x,y)=>'translate('+point(x,y)+')';
  const place=(el,w,h,content)=>{
    el.setAttribute('viewBox','0 0 '+w+' '+h);
    el.setAttribute('height',h);
    el.innerHTML=content;
  };
  const arrowDef=(id,color)=>'<marker id="'+id+'" viewBox="0 0 10 10" orient="auto" markerUnits="userSpaceOnUse" refX="8" refY="5" markerWidth="10" markerHeight="10"><path d="M1 1L8 5 1 9" fill="none" stroke="'+color+'" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>';
  const marker=id=>'marker-end="url(#'+id+')"';
  const font=()=>parseFloat(getComputedStyle(root).fontSize)||14;
  const carArt = '<g stroke-linejoin="round">'+
    '<g fill="var(--ink)"><rect x="-14" y="-10" width="8.8" height="4.5" rx="1.8"/><rect x="-14" y="5.5" width="8.8" height="4.5" rx="1.8"/><rect x="6" y="-9.5" width="8" height="4.5" rx="1.8"/><rect x="6" y="5" width="8" height="4.5" rx="1.8"/></g>'+
    '<path d="M-16 -6Q-15 -8 -11 -8L5 -8Q14 -7 17 -4V4Q14 7 5 8L-11 8Q-15 8 -16 6Z" fill="currentColor" stroke="var(--paper)" stroke-width="1.1"/>'+
    '<path d="M-12 -5L-8 -6L-7 6L-12 5ZM4 -6L9 -4L9 4L4 6Z" fill="var(--ink)" opacity=".82"/>'+
    '<path d="M-5 -5L2 -5L2 5L-5 5Z" fill="var(--paper)" opacity=".83"/>'+
    '<path d="M11 -1H16V1H11ZM-17 -8H-14V8H-17Z" fill="var(--paper)"/>'+
    '<path d="M-17 -8V8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></g>';
  const car=(x,y,angle,scale,color,id='')=>group(shift(x,y)+' rotate('+angle+') scale('+scale+')',carArt,'color="'+color+'" '+(id?'id="dg-'+id+'"':''));
  function setupRoad(){
    const w=road.clientWidth;
    if(!w)return;
    const em=font(), small=w<380, h=Math.round(clamp(w*.42,170,264)+Math.max(0,em-16)*3);
    const pad=small?21:30, span=w-2*pad;
    const lane=clamp(w*.115,40,78);
    const x=t=>pad+t*span;
    const ideal=t=>h*(.696-.459*ease(t,.155,.715));
    const bc=t=>h*(.696-.071*ease(t,.16,.47)+.108*ease(t,.465,1.14));
    const turn=.322;
    const da=t=>{
      if(t<=turn)return bc(t);
      const d=t-turn;
      return ideal(t)+(bc(turn)-ideal(turn))*(1-ease(t,turn,.8))+h*.71*d*Math.exp(-d/.046)-lane*.077*ease(t,.74,.91);
    };
    const angle=(f,t)=>Math.atan2(f(t+.001)-f(t-.001),span*.002)*180/Math.PI;

    const line=(f,start=0,end=1,count=134)=>{
      let d='';
      for(let i=0;i<=count;i++){
        const t=start+(end-start)*i/count;
        d+=(i?'L':'M')+point(x(t),f(t));
      }return d;
    };
    const roadLine=line(ideal,-pad/span-.02,1+pad/span+.02);
    const check=(t)=>{
      let tiles='';
      const unit=lane/12;
      for(let row=0;row<12;row++)for(let col=0;col<3;col++){
        tiles+='<rect x="'+(col-1.5)*unit+'" y="'+(row-6)*unit+'" width="'+(unit+.2)+'" height="'+(unit+.2)+'" fill="'+((row+col)%2?'var(--paper)':'var(--edge)')+'"/>';
      }
      return group(shift(x(t),ideal(t)),tiles);
    };
    let s='<defs><clipPath id="dg-traveled"><rect id="dg-cut" x="0" y="0" width="'+w+'" height="'+h+'"/></clipPath></defs>';
    const stripe=small?3.8:5.5;
    s+=path(roadLine,'var(--rule)',lane+stripe*2+1.5)+path(roadLine,'var(--paper)',lane+stripe*2)+
       path(roadLine,'var(--edge)',lane+stripe*2,'stroke-dasharray="'+(small?'8 8':'12 12')+'" opacity=".73"')+
       path(roadLine,'var(--paper)',lane+1.6)+path(roadLine,'var(--asphalt)',lane-1)+
       path(roadLine,'var(--paper)',lane-8)+path(roadLine,'var(--asphalt)',lane-11);
    s+=check(.935);
    s+=path(line(ideal,0,.938),'var(--soft)',2.8,'stroke-dasharray=".1 7" stroke-linecap="round"');
    const common=path(line(bc,0,turn),'var(--ink)',3.1,'stroke-linecap="round"');
    const colored=path(line(bc,turn,1),'var(--bc)',3.4,'stroke-dasharray="8 6" stroke-linecap="round"')+
      path(line(da,turn,1),'var(--da)',3.8,'stroke-linecap="round"');
    s+='<g opacity=".23">'+common+colored+'</g><g clip-path="url(#dg-traveled)">'+common+colored+'</g>';
    const tx=x(turn),ty=bc(turn);
    const noteY=h*.926;
    s+=path('M'+point(tx,ty+8)+' V'+(noteY-5)+' H'+(tx-16),'var(--edge)',1.2);
    s+=txt(tx-21,noteY,'늦어진 조향','end');
    s+=disk(tx,ty,6.5,'var(--paper)','stroke="var(--ink)" stroke-width="1.6"')+disk(tx,ty,3,'var(--ink)');
    const kx=x(0), ky=ideal(0);
    s+=path('M'+point(kx,ky-7)+' V'+(h*.245+8),'var(--edge)',1.1);
    s+=txt(kx,h*.245,'출발','middle','text-small dg-aux');
    s+=disk(kx,ky,2.8,'var(--ink)');
    const right=w-5;
    s+=txt(right,Math.max(em,h*.237-lane*.5-stripe-9),small?'복귀':'DAgger · 중앙 복귀','end');
    s+=txt(right,h*.925,small?'이탈':'BC · 트랙 이탈','end');
    const scale=clamp(w/600,.78,1.26);
    s+=car(0,0,0,scale,'var(--bc)','orange')+car(0,0,0,scale,'var(--da)','blue');
    place(road,w,h,s);
    view={x,da,bc,turn,angle,scale,cut:get('cut'),blue:get('blue'),orange:get('orange')};
    drive(state.position);
  }
  function drive(p){
    state.position=p;
    progress.value=Math.round(p);
    const t=p/100;
    get('pct').textContent=Math.round(p)+'%';
    if(!view)return;
    const {x,da,bc,turn,angle,scale,cut,blue,orange}=view;
    cut.setAttribute('width',x(t));
    const move=(node,f)=>node.setAttribute('transform',shift(x(t),f(t))+' rotate('+angle(f,t)+') scale('+scale+')');
    move(orange,bc); move(blue,da);
    orange.setAttribute('opacity',clamp((t-turn)*9));
    blue.setAttribute('color',t<=turn?'var(--ink)':'var(--da)');
  }
  function pause(){
    if(playFrame)cancelAnimationFrame(playFrame);
    playFrame=0;
    run.textContent=reduce.matches?'다음 지점':state.position>0&&state.position<100?'이어 보기':'주행 재생';
  }
  function play(){
    if(playFrame){pause();return}
    if(reduce.matches){drive([0,30,43,58,80,100].find(n=>n>state.position)??0);return}
    if(state.position>=100)drive(0);
    const start=performance.now(),from=state.position;
    run.textContent='일시 정지';
    function tick(now){
      const pos=clamp(from+(now-start)/54,0,100);
      drive(pos);
      if(pos>=100){pause();}else playFrame=requestAnimationFrame(tick);
    }
    playFrame=requestAnimationFrame(tick);
  }
  if(road){
  run.addEventListener('click',play);
  progress.addEventListener('input',()=>{drive(+progress.value);pause()});

  reduce.addEventListener?.('change',pause);
  pause();
  }
  function drawLoop(){
    const w=loop.clientWidth;
    if(!w)return;
    const r=state.round, em=font(), stack=w<349;
    const plateW=stack?Math.min(112,w*.41):Math.min(210,(w-61)/3);
    const k=plateW/205;

    const arrow='var(--soft)';
    let g='<defs>'+arrowDef('dg-next',arrow)+arrowDef('dg-target','var(--expert)')+arrowDef('dg-control','var(--bc)')+
      '<clipPath id="dg-plate"><rect width="144" height="99"/></clipPath></defs>';
    const paper=(content,fill='var(--paper)')=>
      '<path d="M0 99H144l2 3.6H2Z M144 0l2 3.6v99l-2-3.6Z" fill="var(--side)" stroke="var(--edge)" stroke-width=".9" vector-effect="non-scaling-stroke"/>'+
      '<rect width="144" height="99" fill="'+fill+'" stroke="var(--edge)" stroke-width="1" vector-effect="non-scaling-stroke"/>'+
      '<g clip-path="url(#dg-plate)">'+content+'</g>';
    const proj=(left,top,b,extra=0)=>group('matrix('+k+' '+(.25*k)+' '+(-.55*k)+' '+(.68*k)+' '+(left+57*k)+' '+(top+extra*k)+')',b);
    const track='M-6 76 C58 76 60 22 113 22 L152 22';
    const route=['',track,'M-6 76 C53 76 69 62 116 63 L153 66','M-6 76 C67 76 77 26 115 28 L153 28'][r];
    const ink=['','var(--soft)','var(--bc)','var(--da)'][r];
    const roadway=path(track,'var(--edge)',44)+path(track,'var(--asphalt)',42)+
      path(track,'var(--paper)',37)+path(track,'var(--asphalt)',34)+path(track,'var(--soft)',2.6,'stroke-dasharray=".1 6" stroke-linecap="round"');
    const ax=81,ay=[0,30,64,40][r];
    const preview=paper(roadway+path(route,ink,3.8,'stroke-linecap="round"')+
      [0,1,2].map((n)=>disk([17,42,132][n],[[0],[72,60,22],[75,71,64],[73,64,28]][r][n],3.6,ink)).join('')+
      disk(ax,ay,17,'var(--paper)','fill-opacity=".9" stroke="var(--ink)" stroke-width="1.2"')+
      car(ax,ay,[0,-29,0,-32][r],.76,ink));
    const sceneX=[0,72,103,83][r];
    const targetX=[0,57,50,63][r];
    const steer=paper('<rect width="144" height="99" fill="var(--side)"/>'+
      path('M64 118 Q64 36 30 -20','var(--edge)',85)+path('M64 118 Q64 36 30 -20','var(--asphalt)',83)+
      path('M64 118 Q64 36 30 -20','var(--paper)',73)+path('M64 118 Q64 36 30 -20','var(--asphalt)',69)+
      path('M64 118 Q64 36 30 -20','var(--soft)',2,'stroke-linecap="round" stroke-dasharray=".1 7"')+
      (r===2?segment(sceneX,60,sceneX,14,'var(--bc)',2.6,'stroke-dasharray="5 3" '+marker('dg-control')):'')+
      path('M'+sceneX+' 60 Q'+sceneX+' 37 '+targetX+' 11','var(--expert)',4,marker('dg-target'))+
      car(sceneX,76,-90,1.15,ink));
    const record=n=>{
      const col=['','var(--soft)','var(--bc)','var(--da)'][n];
      let rows='<rect x="9" y="8" width="126" height="14" fill="var(--asphalt)"/>'+
        segment(14,15,54,15,'var(--soft)',3)+segment(87,15,117,15,'var(--soft)',3);
      for(let j=0;j<3;j++){
        const yy=34+j*23;
        rows+=segment(9,yy+10,135,yy+10)+
          '<rect x="15" y="'+(yy-8)+'" width="34" height="16" fill="var(--asphalt)"/>'+
          path('M18 '+(yy+5)+' Q28 '+(yy-8)+' 46 '+(yy-3),'var(--edge)',3)+
          disk(32,yy-3+(n===2?6:n===3?3:0),3.3,col)+
          segment(57,yy,72,yy,'var(--edge)',1.5)+
          path('M89 '+(yy+6)+' Q93 '+(yy-3)+' '+(j===1&&n===2?119:108)+' '+(yy-6),'var(--expert)',2.5,marker('dg-target'));
      }
      return paper(rows+segment(79,8,79,90)+segment(6,8,6,91,col,2.6));
    };
    const label=[
      [r===1?'전문가 주행':'모델 주행',r===1?'트랙 중앙':r===2?'바깥으로 이탈':'중앙으로 복귀'],
      ['전문가 라벨',r===2?'왼쪽으로 조향':r===1?'왼쪽으로 조향':'중앙을 향해 조향'],
      ['누적 학습',r===1?'1회차 시범':'1~'+r+'회차 전체']
    ];
    const cx=stack?[plateW/2+3,plateW/2+3,plateW/2+3]:[plateW/2+1,w/2,w-plateW/2-1];
    const dh=Math.round(145*k), dy=dh+19;

    for(let j=0;j<3;j++){
      const ox=cx[j]-plateW/2,oy=stack?j*dy:0;

      if(j<2)g+=proj(ox,oy+16*k,j===0?preview:steer);
      else for(let n=1;n<=r;n++)g+=proj(ox,oy+16*k,record(n),((r+1)/2-n)*14);
      const tx=stack?plateW+12:cx[j],ty=stack?oy+dh/2-em*.27:dh+em*1.12,an=stack?'start':'middle';
      g+=txt(tx,ty,label[j][0],an)+txt(tx,ty+em*1.5,label[j][1],an,'text-small dg-aux');
      if(j<2){
        g+=stack?segment(cx[j],oy+dh+2,cx[j],oy+dy-3,arrow,1.35,marker('dg-next')):
          segment(ox+plateW+4,dh/2,cx[j+1]-plateW/2-5,dh/2,arrow,1.4,marker('dg-next'));
      }
    }
    const bottom=stack?2*dy+dh:dh+em*3;
    if(!stack){
      const by=bottom+em*1.36;
      g+=path('M'+point(cx[2],bottom+6)+' V'+by+' H'+(w/2+em*5.7),'var(--edge)',1.3)+
        path('M'+point(w/2-em*5.7,by)+' H'+cx[0]+' V'+(bottom+6),'var(--edge)',1.3,marker('dg-next'))+
        txt(w/2,by+em*.3,'새 정책으로 다시 주행','middle','text-small dg-aux');
    }else{
      g+=txt(w/2,bottom+em*1.4,'↻ 새 정책으로 다시 주행','middle','text-small dg-aux');
    }
    place(loop,w,Math.ceil(bottom+em*2.05),g);
    rounds.forEach(b=>b.setAttribute('aria-pressed',+b.dataset.round===r?'true':'false'));
    loop.setAttribute('aria-label',r+'회차. '+label.map(pair=>pair.join(', ')).join('. ')+'. 다음 회차에서는 새 정책으로 주행합니다.');
  }
  for(const b of rounds)b.addEventListener('click',()=>{
    state.round=+b.dataset.round;drawLoop();
  });
  const experiments=[
    {title:'한 바퀴당 평균 이탈 횟수 ↓',method:'DAgger · 첫 회만 전문가가 운전',ticks:[0,1,2,3,4],min:0,max:4.5,fig:2,unit:'회',names:['DAgger','BC','SMILe'],desc:'DAgger는 15회와 20회 학습 후 모두 바퀴당 이탈이 0회였습니다.'},
    {title:'스테이지당 평균 이동 거리 ↑',method:'DAgger · 전문가 조작 확률 100% → 50% → 25% → …',ticks:[1000,1500,2000,2500,3000],min:1000,max:3200,fig:4,unit:'',names:['DAgger','BC','SMILe'],desc:'난이도 1, 제한 시간 60초. 회차당 표본 5천 개. 전문가 조작 확률을 매회 절반으로 줄인 DAgger의 20회차 평균 이동 거리는 3,030입니다.'},
    {title:'글자 단위 정확도 ↑',method:'DAgger · 2회차부터 앞 글자의 예측값 사용',ticks:[83.5,84,84.5,85,85.5],min:83.35,max:85.65,fig:5,unit:'%',names:['DAgger','지도학습','SMILe'],desc:'앞 글자의 예측값을 학습 데이터에 반영한 DAgger와 앞 글자의 정답만으로 훈련한 지도학습을 비교합니다.'}
  ];
  const dash=['','8 5','2 5'];
  const style=s=>s?'stroke-dasharray="'+dash[s]+'" stroke-linecap="round"':'stroke-linecap="round"';
  const shape=(index,x,y,r,extra='')=>{
    const style='fill="'+cs[index]+'" '+extra;
    if(index===0)return disk(x,y,r,cs[index],extra);
    if(index===1)return '<rect x="'+(x-r*.87)+'" y="'+(y-r*.87)+'" width="'+(r*1.74)+'" height="'+(r*1.74)+'" '+style+'/>';
    return '<polygon points="'+point(x,y-r*1.27)+' '+point(x+r*1.27,y)+' '+point(x,y+r*1.27)+' '+point(x-r*1.27,y)+'" '+style+'/>';
  };
  const symbol=s=>'<svg viewBox="0 0 28 14" class="dg-swatch" aria-hidden="true">'+segment(0,7,28,7,cs[s],2,style(s))+shape(s,14,7,3.4)+'</svg>';
  const value=(v,exp)=>v.toLocaleString('ko-KR',{maximumFractionDigits:exp===1?0:2})+experiments[exp].unit;
  function highlight(index){
    const {e,spec,a,x,y,top,bottom}=plot;
    const tx=x(a[index]);
    state.iteration=a[index];
    checkpoint.value=index;
    checkpoint.setAttribute('aria-valuetext',a[index]+'회차');
    get('round-num').textContent=a[index]+'회차';
    get('values').innerHTML=spec.names.map((label,j)=>'<span class="dg-key">'+symbol(j)+label+' <strong>'+value(data[e][j][index][0],e)+'</strong></span>').join('');
    const [da,bc]=data[e].map(row=>row[index][0]);
    const n=a[index];
    let message='';
    if(e===0){
      message=[
        '같은 출발점. 세 방법 모두 한 바퀴에 약 3번 떨어졌다.',
        '이탈 횟수는 BC가 약 2.86회, DAgger가 약 0.31회다. 평균으로 보면 세 바퀴에 한 번꼴이다.',
        '5회차의 0.31회에서 약 0.36회로 소폭 올랐다. 매번 좋아질 필요는 없다.',
        '15회차 평가에서 처음으로 이탈이 한 번도 관찰되지 않았다.',
        '20회차에도 DAgger의 이탈은 0회다. 같은 평가에서 BC는 한 바퀴에 약 4번 떨어졌다.'
      ][index];
    }else if(e===1){
      const diff=Math.abs(da-bc).toLocaleString('ko-KR');
      message=n===1?'처음에는 BC가 더 멀리 간다. 두 번째 회차에서 순서가 바뀐다.':
        n+'회차에 DAgger가 BC보다 평균 '+diff+'만큼 더 전진했다. '+(n<5?'초반 몇 회에 큰 차이가 생긴다.':n<13?'BC는 1,450 안팎에 머문다.':'후반에는 DAgger의 이동 거리가 3,000 안팎에서 오르내린다.');
    }else{
      const diff=(Math.abs(da-bc)).toFixed(1);
      message=n===1?'첫 회차에는 DAgger와 지도학습 모두 약 83.7%다.':
        n+'회차에 DAgger의 정확도는 지도학습보다 약 '+diff+'%p 높다. '+(n<4?'자신이 예측한 앞 글자로 연습한 직후 차이가 커진다.':'초반에 벌어진 격차가 이어진다.');
    }
    reading.textContent=message;
    const at=Array.from(new Set(data[e].map(row=>row[index][0])));
    const dots=at.map(v=>disk(tx,y(v),7.4,'none','stroke="var(--soft)" stroke-width="1.2"')).join('');
    get('focus').innerHTML=segment(tx,top,tx,bottom,'var(--edge)',1.2)+dots;
  }
  function drawPlot(){
    const w=chart.clientWidth;
    if(!w)return;

    const e=state.experiment, spec=experiments[e], a=steps(e);
    const em=font(),h=Math.round(clamp(w*.48,168,246)),top=13,bottom=h-em*2.2;
    const left=(e===0?1.6:e===1?3.5:3.8)*em,right=w-13;
    const x=r=>left+(r-1)*(right-left)/19;
    const y=v=>bottom-(v-spec.min)*(bottom-top)/(spec.max-spec.min);

    plot={w,e,spec,a,x,y,top,bottom,left,right};
    checkpoint.max=a.length-1;
    get('topic').textContent=spec.title;
    chart.setAttribute('aria-label',spec.title+'. '+spec.desc+' 그림 '+spec.fig+'에서 읽은 근삿값입니다.');
    let base='';
    for(const tick of spec.ticks){
      base+=segment(left,y(tick),right,y(tick),'var(--rule)',.85)+txt(left-9,y(tick)+em*.29,value(tick,e===2?2:1),'end','text-small dg-aux');
    }
    if(spec.min!==spec.ticks[0])base+=segment(left,bottom,right,bottom,'var(--rule)',.8);
    for(const n of checkpoints)base+=txt(x(n),bottom+em*1.49,n,'middle','text-small dg-aux');
    let whiskers='',marks='',lines='';
    for(const j of [2,1,0]){
      const row=data[e][j];
      for(let i=0;i<row.length;i++){
        const [mid,lo,hi]=row[i],xx=x(a[i]),yy=y(mid);
        if(hi!==undefined && hi>lo){
          const cap=e===0?4:2.2;
          whiskers+=segment(xx,y(lo),xx,y(hi),cs[j],1.45)+segment(xx-cap,y(lo),xx+cap,y(lo),cs[j],1.45)+segment(xx-cap,y(hi),xx+cap,y(hi),cs[j],1.45);
        }
        let tt=a[i]+'회차 · '+spec.names[j]+' 약 '+value(mid,e);
        if(hi!==undefined)tt+=' · 95% 신뢰구간 '+value(lo,e)+'–'+value(hi,e);
        if(e===0&&i===0)tt='1회차 · 세 방법 모두 약 3회 · 95% 신뢰구간 2.71–3.29회';
        const rad=(e===0?4.3:w<460?2.2:3.1);
        marks+='<g><title>'+tt+'</title>'+shape(j,xx,yy,rad)+'</g>';
      }
      lines+=path(row.map(([v],i)=>(i?'L':'M')+point(x(a[i]),y(v))).join(''),cs[j],j===0?2.55:1.95,style(j));
    }
    place(chart,w,h,base+'<g  opacity=".8" pointer-events="none">'+whiskers+'</g>'+lines+'<g id="dg-'+kind+'-focus" pointer-events="none"></g><g >'+marks+'</g>');
    const idx=a.reduce((b,v,i)=>Math.abs(v-state.iteration)<Math.abs(a[b]-state.iteration)?i:b,0);
    highlight(idx);
  }

  if(chart){
    checkpoint.addEventListener('input',()=>highlight(+checkpoint.value));
    chart.addEventListener('click',evt=>{
      const px=(evt.clientX-chart.getBoundingClientRect().left)*plot.w/chart.getBoundingClientRect().width;
      const id=plot.a.reduce((b,v,i)=>Math.abs(plot.x(v)-px)<Math.abs(plot.x(plot.a[b])-px)?i:b,0);
      highlight(id);
      checkpoint.dispatchEvent(new Event('change',{bubbles:true}));
    });
  }
  const draw=road?setupRoad:loop?drawLoop:drawPlot;
  let width=root.clientWidth;
  draw();
  const observer=new ResizeObserver(()=>{
    if(width!==root.clientWidth){width=root.clientWidth;draw()}
  });
  observer.observe(root);
  }
})();

(()=>{
  const $=id=>document.getElementById(id);
  $('notes').addEventListener('click',e=>{
    if(e.target.closest('[data-round]')){
      const r=Number(e.target.closest('[data-round]').dataset.round);
      $('roundWhy').textContent=[
        '',
        '전문가가 실제로 한 조향과 학습에 쓸 정답이 같다. 첫 모델은 중앙에서 커브를 도는 법을 배운다. 다만 이 시범에는 차가 바깥으로 밀려나는 장면이 거의 없다.',
        '차가 직진했기 때문에 다음 장면에는 트랙 바깥쪽이 더 크게 보인다. 하지만 직진을 그대로 정답으로 저장하면 다음에도 같은 실수를 가르치게 된다. 이 장면에서 전문가가 선택한 조향을 학습에 쓴다.',
        '모델이 왼쪽으로 꺾어 중앙에 가까워졌다고 하자. 첫 교정 때만큼 계속 꺾으면 반대편으로 밀릴 수 있다. 이번에는 언제 핸들을 풀어야 하는지도 전문가에게 배울 수 있다.'
      ][r];
      $('roundNote').textContent=['','1회차 · 전문가의 시범으로 첫 정책을 학습한다.','2회차 · 차가 직진한 그 위치에 ‘왼쪽으로 꺾기’를 기록!','3회차 · 복귀 중인 장면도 더한다. 이전 두 회차의 자료는 그대로.'][+e.target.closest('[data-round]').dataset.round];
    }
  });
  const outside=$('outsideCount');
  if(!outside)return;
  function calculateError(){
    const out=+outside.value, center=100-out, errors=(center*5+out*55)/100;
    $('mixCount').textContent='중앙 '+center+'장 · 바깥쪽 '+out+'장';
    outside.setAttribute('aria-valuetext','100장 중 바깥쪽 '+out+'장');
    $('outerStrip').style.width=out+'%';
    $('mixCalc').textContent=center+' × 0.05 + '+out+' × 0.55 = '+errors;
    $('rate').textContent='직접 주행 '+errors+'%';
  }
  outside.addEventListener('input',calculateError);
  calculateError();

})();

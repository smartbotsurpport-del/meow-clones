// The clone mirrors horizontal commands. A wall stops only the cat facing it.
const SIDE = 5;
const CELLS = SIDE * SIDE;
const directions = [[0,-1,'↑','위'],[-1,0,'←','왼쪽'],[0,1,'↓','아래'],[1,0,'→','오른쪽']];
const encode = (a, b) => a * CELLS + b;
const decode = state => [Math.floor(state / CELLS), state % CELLS];

function randomFor(seed) {
  let value = seed >>> 0;
  return () => ((value = (Math.imul(value,1664525) + 1013904223) >>> 0) / 4294967296);
}
function step(board, state, command) {
  const [a,b] = decode(state);
  const [dx,dy] = directions[command];
  function move(cell, horizontal) {
    const x = cell % SIDE + horizontal;
    const y = Math.floor(cell / SIDE) + dy;
    const next = y * SIDE + x;
    return x < 0 || x >= SIDE || y < 0 || y >= SIDE || board.has(next) ? cell : next;
  }
  return encode(move(a,dx),move(b,-dx));
}
function routes(board, start) {
  const seen = new Map([[start,{distance:0,first:-1}]]);
  const queue = [start];
  for (let head=0; head<queue.length; head++) {
    const here = queue[head];
    const path = seen.get(here);
    for(let i=0; i<directions.length; i++){
      const next = step(board,here,i);
      if(seen.has(next)) continue;
      seen.set(next,{distance:path.distance+1,first:head===0?i:path.first});
      queue.push(next);
    }
  }
  return seen;
}
function level(number) {
  const random = randomFor(Math.imul(number,2654435761));
  const start = encode(20,24);
  const target = Math.min(5+number,24);
  let best;
  for(let attempt=0; attempt<16; attempt++){
    const walls = new Set();
    while(walls.size < (number<3?4:6)){
      const cell = Math.floor(random()*CELLS);
      if(cell!==20 && cell!==24) walls.add(cell);
    }
    for(const [finish,path] of routes(walls,start)){
      const [a,b] = decode(finish);
      if(a===b || a===20 || b===24) continue;
      const difference = Math.abs(path.distance-target);
      if(!best || difference<best.difference) best={walls,start,finish,par:path.distance,difference};
      if(difference===0) return best;
    }
  }
  return best;
}
export function openPuzzle({renderShell,bridge,back}){
  const record = bridge.getPuzzle();
  let number = Math.min(1000000,Math.max(1,Math.trunc(Number(record.next)||1)));
  let map, state, history, won;
  function start(){
    map=level(number); state=map.start; history=[]; won=false;
    renderShell(`<div class="vault"><p class="vault-kicker">MEOW CLONES / 거울 금고</p>
      <h2>금고 ${String(number).padStart(2,'0')}</h2>
      <p class="vault-help">나비와 분신을 각자의 발판에 올려요. 좌우로 움직이면 분신은 반대로 가요. 벽에 닿은 고양이만 멈춰요.</p>
      <div class="vault-stats"><span>🐱 나비 <b>◆</b></span><span>🐈‍⬛ 분신 <b>○</b></span><span id="vault-count"></span></div>
      <div id="vault-board" class="vault-board" aria-label="거울 금고 지도" tabindex="0"></div>
      <p id="vault-message" class="vault-message" role="status"></p>
      <div class="vault-pad">${directions.map((d,i)=>`<button aria-label="${d[3]}로 이동" data-step="${i}">${d[2]}</button>`).join('')}</div>
      <div class="vault-actions"><button id="vault-undo">한 수 취소</button><button id="vault-hint">힌트</button><button id="vault-reset">처음부터</button><button id="vault-back">놀이 목록</button></div>
      <button hidden id="vault-next" class="mx-btn gold">다음 금고 열기　→</button></div>`);
    const board=document.getElementById('vault-board');
    const shell=board.closest('.mx-box');
    shell.querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>move(Number(btn.dataset.step)));
    shell.onkeydown=e=>{
      const index=['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].indexOf(e.key);
      if(index>=0){e.preventDefault();move(index)}
    };
    let point;
    board.onpointerdown=e=>{point=[e.clientX,e.clientY];board.setPointerCapture(e.pointerId)};
    board.onpointercancel=()=>point=null;
    board.onpointerup=e=>{
      if(!point)return;
      const dx=e.clientX-point[0],dy=e.clientY-point[1];point=null;
      if(Math.max(Math.abs(dx),Math.abs(dy))<16)return;
      move(Math.abs(dx)>Math.abs(dy)?(dx<0?1:3):(dy<0?0:2));
    };
    document.getElementById('vault-undo').onclick=()=>{if(history.length&&!won){state=history.pop();draw('한 수 되돌렸어요.')}};
    document.getElementById('vault-hint').onclick=()=>{
      const route=routes(map.walls,state).get(map.finish);
      draw(route?`다음 한 수는 ${directions[route.first][2]} · 여기서 최단 ${route.distance}수`:'여기서는 출구가 막혔어요. 한 수 되돌려 보세요.');
    };
    document.getElementById('vault-reset').onclick=start;
    document.getElementById('vault-back').onclick=back;
    document.getElementById('vault-next').onclick=()=>{number++;start()};
    draw('발판의 무늬를 맞춰요.');board.focus({preventScroll:true});
  }
  function move(command){
    if(won)return;
    const next=step(map.walls,state,command);
    if(next===state){draw('벽에 막혔어요. 다른 방향을 골라요.');return}
    history.push(state);state=next;
    if(state!==map.finish){draw('');return}
    won=true;
    const perfect=history.length===map.par;
    const reward=perfect?160:90;
    bridge.setPuzzle({next:number+1,perfect:(Number(bridge.getPuzzle().perfect)||0)+(perfect?1:0)});
    bridge.grantCoins(reward);
    draw(`${perfect?'최단 경로!':'금고 해제!'}　+${reward} 코인`);
  }
  function draw(message){
    const [cat,clone]=decode(state),[catGoal,cloneGoal]=decode(map.finish);
    const tiles=[];
    for(let i=0;i<CELLS;i++){
      const goal=i===catGoal?'◆':i===cloneGoal?'○':'';
      let occupant=i===cat?'🐱':'';
      if(i===clone)occupant=occupant?'🐾':'🐈‍⬛';
      const wall=map.walls.has(i);
      tiles.push(`<div class="vault-tile ${wall?'wall':''} ${goal==='◆'?'sun':goal?'moon':''}" aria-label="${1+Math.floor(i/SIDE)}행 ${1+i%SIDE}열 ${wall?'벽':goal} ${occupant}"><small>${goal}</small><span>${occupant}</span></div>`);
    }
    document.getElementById('vault-board').innerHTML=tiles.join('');
    document.getElementById('vault-message').textContent=message;
    document.getElementById('vault-count').textContent=`${history.length}수 / 최단 ${map.par}수`;
    document.getElementById('vault-next').hidden=!won;
    document.getElementById('vault-hint').disabled=won;
    document.getElementById('vault-undo').disabled=won||!history.length;
    document.getElementById('vault-reset').disabled=won;
  }
  start();
}

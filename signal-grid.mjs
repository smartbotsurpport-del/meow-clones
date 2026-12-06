const sides=[1,2,4,8],dx=[0,1,0,-1],dy=[-1,0,1,0];
const glyph={3:'└',6:'┌',12:'┐',9:'┘',5:'│',10:'─'};
export const rotate=mask=>((mask<<1)&15)|(mask>>3);
export function trace(board){
  const {size,tiles,start,end}=board,lit=new Set();
  let x=0,y=start,entry=8;
  while(x>=0&&x<size&&y>=0&&y<size){
    const index=y*size+x,mask=tiles[index];
    if(lit.has(index)||!(mask&entry))break;
    lit.add(index);
    const dir=sides.indexOf(mask^entry);
    if(dir<0)break;
    if(x===size-1&&y===end&&dir===1)return {lit,won:true};
    x+=dx[dir];y+=dy[dir];entry=sides[(dir+2)%4];
  }
  return {lit,won:false};
}
export function makeGrid(day,round){
  let seed=Number(day.replaceAll('-',''))+round*8123;
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
  const size=round===0?4:5,tiles=Array(size*size).fill(0),start=random(size);
  let y=start,previous=-1;
  function visit(x,row){
    const index=row*size+x;
    if(previous>=0){
      const diff=index-previous,dir=diff===1?1:diff===size?2:0;
      tiles[previous]|=sides[dir];tiles[index]|=sides[(dir+2)%4];
    }
    previous=index;
  }
  tiles[start*size]=8;
  for(let x=0;x<size;x++){
    visit(x,y);const target=(y+1+random(size-1))%size;
    while(y!==target){y+=Math.sign(target-y);visit(x,y)}
  }
  tiles[previous]|=2;
  const solution=tiles.map(mask=>mask||[3,6,9,12,5,10][random(6)]);
  const board={size,start,end:y,tiles:solution.map(mask=>{for(let n=random(4);n>0;n--)mask=rotate(mask);return mask})};
  while(board.tiles[start*size]&8)board.tiles[start*size]=rotate(board.tiles[start*size]);
  return {...board,solution};
}
export function openSignal({renderShell,bridge,back}){
  const day=bridge.signalDay();let round=0,moves=0;
  const next=()=>{
    const board=makeGrid(day,round);
    renderShell(`<h2>옥상 신호국</h2><p class="mx-sub">전선을 눌러 시계 방향으로 돌리세요. 왼쪽 송신기의 불빛을 오른쪽 수신기까지 보내면 됩니다.</p><div class="signal-meta"><b>회선 ${round+1}/3</b><span id="sg-moves">회전 ${moves}회</span></div><div id="sg-grid" class="signal-grid"></div><p id="sg-status" role="status"></p><button class="mx-btn" id="sg-next" hidden></button><button class="mx-btn" id="sg-back">놀이 목록</button>`);
    const grid=document.getElementById('sg-grid'),status=document.getElementById('sg-status'),forward=document.getElementById('sg-next');
    grid.style.setProperty('--n',board.size);
    document.getElementById('sg-back').onclick=back;
    let done=false;
    function paint(){
      const {lit,won}=trace(board);
      [...grid.children].forEach((button,i)=>{
        const wire=board.tiles[i],ends=sides.filter(bit=>wire&bit).map(bit=>['위','오른쪽','아래','왼쪽'][sides.indexOf(bit)]).join('·');
        button.querySelector('b').textContent=glyph[wire];button.classList.toggle('lit',lit.has(i));button.disabled=won;
        button.setAttribute('aria-label',`${Math.floor(i/board.size)+1}행 ${i%board.size+1}열 ${ends} 연결 ${button.querySelector('small').textContent}`);
      });
      document.getElementById('sg-moves').textContent='회전 '+moves+'회';
      status.textContent=won?'신호가 도착했어요!':'불이 켜진 전선 '+lit.size+'칸';
      if(!won||done)return;done=true;forward.hidden=false;
      if(round<2){forward.textContent='다음 회선';forward.onclick=()=>{round++;next()};return}
      const result=bridge.finishSignal(day,moves);
      status.textContent='3개 회선 연결 · '+moves+'회전 · 개인 최고 '+result.best+'회전'+(result.coins?' · 오늘의 보상 +200코인':'');
      forward.textContent='기록 다시 도전';forward.onclick=()=>{round=0;moves=0;next()};
      if(bridge.bonusLeft('signal')>0){
        const ad=document.createElement('button');ad.className='mx-btn';ad.textContent='광고 보고 정비 수당 +100코인';forward.after(ad);
        ad.onclick=async()=>{ad.disabled=true;const paid=await bridge.watchBonus('signal');ad.textContent=paid?'정비 수당 +100코인 지급':'광고 다시 시도';ad.disabled=paid||!bridge.bonusLeft('signal')};
      }
    }
    board.tiles.forEach((mask,i)=>{
      const btn=document.createElement('button');btn.className='signal-wire';btn.type='button';
      const label=i===board.start*board.size?'송신':i===board.end*board.size+board.size-1?'수신':'';
      btn.innerHTML='<b></b><small>'+label+'</small>';
      btn.onclick=()=>{if(done)return;board.tiles[i]=rotate(board.tiles[i]);moves++;paint()};
      btn.onkeydown=e=>{
        const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:board.size,ArrowUp:-board.size}[e.key];
        if(delta){e.preventDefault();grid.children[i+delta]?.focus()}
      };
      grid.append(btn);
    });
    paint();
  };
  next();
}

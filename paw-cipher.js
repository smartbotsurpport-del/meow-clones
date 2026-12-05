const signs = ['달', '물고기', '별', '발자국'];
const icons = ['☾', '🐟', '★', '🐾'];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Daily codes are identical across devices on the same Korean calendar date.
function dailyCodes(day) {
  let seed = Number(day.replaceAll('-', ''));
  return Array.from({length:5}, (_, round) => Array.from({length:round+3}, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed >>> 30;
  }));
}
export function openCipher({renderShell, bridge, back}) {
  const day = new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const codes = dailyCodes(day);
  renderShell(`<section id="cipher"><h2>발자국 암호</h2>
    <p>경비실 문이 다섯 개예요. 불이 켜지는 순서를 기억해 자물쇠를 푸세요. 마지막 두 문에서는 거꾸로 눌러요.</p>
    <div class="cipher-readout"><b id="cipher-round"></b><span id="cipher-lives"></span></div>
    <p id="cipher-prompt" role="status"></p>
    <div class="cipher-grid">${signs.map((s,i)=>`<button type="button" data-pad="${i}" disabled><b>${icons[i]}</b><span>${s}</span></button>`).join('')}</div>
    <div class="mx-row"><button class="mx-btn gold" id="cipher-go">작전 시작</button><button class="mx-btn" id="cipher-back">놀이 목록</button></div></section>`);
  const panel=document.getElementById('cipher');
  const pads=[...panel.querySelectorAll('[data-pad]')];
  const go=panel.querySelector('#cipher-go');
  const prompt=panel.querySelector('#cipher-prompt');
  const live=()=>panel.isConnected&&panel.closest('#mx-root')?.classList.contains('open');
  let round=0,lives=2,expected=[],index=0,accepting=false;
  function setInput(on){accepting=on;pads.forEach(p=>p.disabled=!on)}
  function stats(){
    panel.querySelector('#cipher-round').textContent=`경비실 ${round+1} / 5`;
    panel.querySelector('#cipher-lives').textContent=`남은 기회 ${lives}`;
  }
  async function show(){
    setInput(false);stats();go.hidden=true;
    const code=codes[round];
    expected=round>=3?[...code].reverse():code;index=0;
    prompt.textContent=round>=3?'기억하세요 · 이번 문은 역순':'기억하세요 · 보이는 순서대로';
    await pause(550);
    for(const n of code){
      if(!live())return;
      pads[n].classList.add('lit');await pause(490-round*35);
      pads[n].classList.remove('lit');await pause(180);
    }
    if(!live())return;
    prompt.textContent=round>=3?'마지막 신호부터 입력하세요.':'첫 신호부터 입력하세요.';
    setInput(true);
  }
  function restartButton(label){go.hidden=false;go.textContent=label}
  async function input(n){
    if(!accepting)return;
    if(n!==expected[index]){
      setInput(false);lives--;stats();
      prompt.textContent=lives?'경보! 같은 암호를 한 번 더 보여줄게요.':'경비에게 들켰어요. 오늘의 암호로 다시 도전해요.';
      if(lives){await pause(900);if(live())show()}else restartButton('다시 도전');
      return;
    }
    index++;
    prompt.textContent=`${index} / ${expected.length} 입력`;
    if(index!==expected.length)return;
    setInput(false);
    if(round===4){
      const reward=bridge.finishCipher(day);
      prompt.textContent=reward?'다섯 문 해제! 오늘의 첫 탈출 보상 250코인':'다섯 문 해제! 오늘의 첫 탈출 보상은 받았어요.';
      restartButton('다시 도전');return;
    }
    prompt.textContent='잠금 해제! 다음 경비실로 이동해요.';
    round++;await pause(700);if(live())show();
  }
  pads.forEach((pad,i)=>pad.onclick=()=>input(i));
  panel.onkeydown=e=>{if(/^[1-4]$/.test(e.key)&&!e.repeat){e.preventDefault();input(Number(e.key)-1)}};
  go.onclick=()=>{round=0;lives=2;panel.tabIndex=-1;panel.focus({preventScroll:true});show()};
  panel.querySelector('#cipher-back').onclick=back;
  stats();prompt.textContent='하루 첫 탈출 보상 · 250코인';
}

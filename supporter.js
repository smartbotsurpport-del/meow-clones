const paymentOrigin='https://meow-clones-pay.meowclones-studio.workers.dev';
export async function supporterPanel({renderShell,user,login,pretest}){
  renderShell(`<h2>별빛 서포터 배지</h2><p class="mx-sub">계정당 한 번 구매하는 프로필 장식입니다. 로비 프로필에 황금 별이 표시됩니다.</p><b>₩1,000 · 단건 결제</b><div class="mx-card" id="pass-body" role="status"></div>`);
  const box=document.getElementById('pass-body');
  if(pretest||!paymentOrigin){box.textContent=pretest?'사전 테스트에서는 구매할 수 없어요.':'결제 서버 연결을 준비하고 있어요.';return}
  try{
    const ready=await fetch(paymentOrigin+'/ready',{cache:'no-store',signal:AbortSignal.timeout?.(8000)});
    if(!box.isConnected)return;
    if(ready.status===503){box.textContent='판매자 결제 설정을 마무리하고 있어요.';return}
    if(!ready.ok||!(await ready.json()).ready)throw Error();
  }catch{box.textContent='결제 서버 연결을 확인할 수 없어요. 잠시 후 상점을 다시 열어 주세요.';return}
  if(!user?.emailVerified){box.innerHTML='<button class="mx-btn" type="button">이메일 인증 계정 연결</button>';box.firstChild.onclick=login;return}
  async function api(path,data){
    const res=await fetch(paymentOrigin+path,{method:data?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+await user.getIdToken(),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
    const reply=await res.json();if(!res.ok)throw Error(reply.error||'주문 조회에 실패했어요.');return reply;
  }
  async function refresh(){
    box.textContent='구매 기록 확인 중…';
    try{
      const {status}=await api('/pass');if(!box.isConnected)return;
      document.body.classList.toggle('star-supporter',status==='paid');
      if(status==='paid'){box.textContent='★ 구매 완료 · 프로필에 배지를 적용했어요.';return}
      if(status==='opening'||status==='review'){
        box.textContent=status==='review'?'부분 취소를 확인하고 있어요. ':'주문을 확인하고 있어요. ';
        const contact=document.createElement('a');contact.href='mailto:smartbotsurpport@gmail.com';contact.textContent='결제 문의';box.append(contact);retry();return;
      }
      box.innerHTML=status==='pending'?'진행 중인 결제가 있어요.':'<label class="mx-field">구매자 휴대전화 번호<input type="tel" autocomplete="tel" maxlength="15"></label><p>PayApp에 휴대전화 번호와 주문 정보를 전송합니다. 결제 완료 후 이 화면에서 구매 상태를 확인하세요.</p>';
      const button=document.createElement('button');button.className='mx-btn gold';button.textContent=status==='pending'?'기존 결제 계속':'1,000원 결제 진행';box.append(button);
      button.onclick=async()=>{
        try{
          button.disabled=true;
          const order=await api('/checkout',{phone:box.querySelector('input')?.value||''});
          if(!box.isConnected)return;
          if(order.payurl){const dest=new URL(order.payurl);if(dest.protocol!=='https:'||!/(^|\.)payapp\.kr$/.test(dest.hostname))throw Error('결제 주소를 확인할 수 없어요.');location.assign(dest.href)}
          else await refresh();
        }catch(e){box.textContent=e.message;retry()}
      };
      if(status==='pending')retry();
    }catch(e){box.textContent=e.message;retry()}
  }
  function retry(){const btn=document.createElement('button');btn.className='mx-btn';btn.textContent='다시 확인';btn.onclick=refresh;box.append(btn)}
  await refresh();
}
export async function restoreBadge(user){
  document.body.classList.remove('star-supporter');
  if(!paymentOrigin||!user?.emailVerified)return;
  const res=await fetch(paymentOrigin+'/pass',{cache:'no-store',headers:{Authorization:'Bearer '+await user.getIdToken()}});
  return res.ok&&(await res.json()).status==='paid';
}

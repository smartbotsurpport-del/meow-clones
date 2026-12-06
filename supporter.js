import {products} from './boutique.mjs';
const paymentOrigin='https://meow-clones-pay.meowclones-studio.workers.dev';
const priceLabel=value=>value.toLocaleString('ko-KR')+'원';
const effectClass=id=>id==='badge'?'star-supporter':'boutique-'+id;
let owner=null,disabled=new Set(),ownership={};
function syncEffects(){
  for(const p of products)document.body.classList.toggle(effectClass(p.id),ownership[p.id]==='paid'&&!disabled.has(p.id));
}
async function api(user,path,data){
  const token=await user.getIdToken();
  const res=await fetch(paymentOrigin+path,{method:data?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
  const json=await res.json();
  if(!res.ok)throw Error(json.error||'구매 상태를 확인할 수 없어요.');
  return json;
}
let revision=0;
async function refresh(user){
  const version=++revision;
  const result=await api(user,'/pass');
  if(owner!==user.uid||version!==revision)return;
  ownership=result.items||{badge:result.status};syncEffects();
}
export async function restoreBoutique(user){
  owner=user?.uid||null;revision++;ownership={};disabled=new Set();
  try{disabled=new Set(JSON.parse(localStorage.getItem('meow-effects:'+owner)||'[]'))}catch{}
  syncEffects();if(user?.emailVerified)await refresh(user);
}
export async function supporterPanel({renderShell,user,login,pretest}){
  let selected=products[0];
  if(user)try{selected=products.find(p=>p.id===sessionStorage.getItem('meow-last-product:'+user.uid))||selected}catch{}
  renderShell(`<h2>고양이 부티크</h2><p class="mx-sub">장식은 계정당 한 번 구매하고, 보관함에서 자유롭게 켜고 끌 수 있어요.</p><div class="bt-grid" id="bt-grid"></div><section class="bt-detail" id="bt-detail"></section><div class="mx-card" id="pass-body" role="status"></div>`);
  const grid=document.getElementById('bt-grid'),detail=document.getElementById('bt-detail'),box=document.getElementById('pass-body');
  let mode='loading',error='',busy=false;
  let preview=true;
  function select(p){if(busy)return;selected=p;preview=true;if(user)try{sessionStorage.setItem('meow-last-product:'+user.uid,p.id)}catch{};draw()}
  for(const p of products){
    const tile=document.createElement('button');tile.type='button';tile.className='bt-tile bt-'+p.id;tile.dataset.sku=p.id;
    tile.innerHTML=`<i aria-hidden="true">${p.icon}</i><small>${p.type}</small><b>${p.name}</b><span></span>`;
    tile.onclick=()=>select(p);grid.append(tile);
  }
  function button(label,action){
    const el=document.createElement('button');el.className='mx-btn';el.type='button';el.textContent=label;el.onclick=action;box.append(el);return el;
  }
  function draw(){
    if(!box.isConnected)return;
    const p=selected,status=ownership[p.id];
    for(const t of grid.children){
      const id=t.dataset.sku;t.setAttribute('aria-pressed',String(id===p.id));
      t.querySelector('span').textContent=ownership[id]==='paid'?'보유 중':priceLabel(products.find(v=>v.id===id).price);
      t.disabled=busy;
    }
    detail.className='bt-detail bt-'+p.id;
    detail.innerHTML=`<i aria-hidden="true">${p.icon}</i><div><small>${p.type} · 단건 구매</small><h3>${p.name}</h3><p>${p.detail}</p></div>`;
    const swatch=document.createElement('div');swatch.className='bt-swatch';swatch.dataset.style=preview?p.id:'plain';
    swatch.innerHTML='<div class="bt-scene" aria-hidden="true"><span class="bt-dust">✦ · ✧</span><span class="bt-cat">🐈</span><span class="bt-mark">★</span></div><button type="button"></button>';
    const toggle=swatch.querySelector('button');toggle.textContent=preview?'기본 모습 보기':'장식 미리보기';toggle.setAttribute('aria-pressed',String(preview));
    toggle.onclick=()=>{preview=!preview;swatch.dataset.style=preview?p.id:'plain';toggle.textContent=preview?'기본 모습 보기':'장식 미리보기';toggle.setAttribute('aria-pressed',String(preview))};
    detail.append(swatch);
    box.replaceChildren();
    if(mode==='pretest'){box.textContent='사전 테스트에서는 구매할 수 없어요.';return}
    if(mode==='loading'){box.textContent='상점을 확인하고 있어요…';return}
    if(mode==='setup'&&status!=='paid'){box.textContent='판매자 결제 설정을 마무리하고 있어요.';return}
    if(mode==='login'){button('이메일 인증 계정 연결',login);return}
    if(mode==='error'){box.textContent=error;button('다시 확인',load);return}
    if(status==='paid'){
      box.textContent=disabled.has(p.id)?'보관함에 보관 중':'게임에 적용 중';
      button(disabled.has(p.id)?'장착하기':'장착 해제',()=>{
        if(owner!==user.uid)return;
        if(disabled.has(p.id))disabled.delete(p.id);else disabled.add(p.id);
        try{localStorage.setItem('meow-effects:'+owner,JSON.stringify([...disabled]))}catch{}
        syncEffects();draw();
      });return;
    }
    if(status==='review'||status==='opening'){
      box.textContent=status==='review'?'부분 취소 확인 중입니다. ':'주문 접수 확인 중입니다. ';
      const help=document.createElement('a');help.href='mailto:smartbotsurpport@gmail.com';help.textContent='결제 문의';box.append(help);button('기록 새로고침',load);return;
    }
    if(status!=='pending')box.innerHTML='<label class="mx-field">구매자 휴대전화 번호<input type="tel" autocomplete="tel" maxlength="15"></label><small>결제에 필요한 전화번호를 PayApp에 전달합니다.</small>';
    else box.textContent='이 상품의 진행 중인 결제가 있어요.';
    const buy=button(status==='pending'?'기존 결제 계속':priceLabel(p.price)+' 결제 진행',async()=>{
      if(busy||owner!==user.uid)return;
      busy=true;buy.disabled=true;for(const t of grid.children)t.disabled=true;
      try{
        const order=await api(user,'/checkout',{sku:p.id,phone:box.querySelector('input')?.value||''});
        if(!box.isConnected||owner!==user.uid)return;
        if(order.payurl){
          const target=new URL(order.payurl);
          if(target.protocol!=='https:'||!/(^|\.)payapp\.kr$/.test(target.hostname))throw Error('결제 주소를 확인할 수 없어요.');
          location.assign(target.href);
        }else await load();
      }catch(e){mode='error';error=e.message}
      finally{busy=false;draw()}
    });
    if(status==='pending')button('기록 새로고침',load);
  }
  async function load(){
    if(pretest){mode='pretest';draw();return}
    mode='loading';draw();
    try{
      const res=await fetch(paymentOrigin+'/ready',{cache:'no-store',signal:AbortSignal.timeout?.(8000)});
      if(!box.isConnected)return;
      if(res.status===503){mode='setup';if(user?.emailVerified&&owner===user.uid)await refresh(user)}
      else if(!res.ok||!(await res.json()).ready)throw Error('결제 서버에 연결할 수 없어요.');
      else if(!user?.emailVerified||owner!==user.uid)mode='login';
      else{await refresh(user);mode=owner===user.uid?'shop':'login'}
    }catch(e){mode='error';error=e.message}
    draw();
  }
  draw();await load();
}

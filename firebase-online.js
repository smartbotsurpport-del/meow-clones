import {supporterPanel,restoreBoutique} from './supporter.js';
import {openSignal} from './signal-grid.mjs';
import { openPuzzle } from './clone-puzzle.js';
import { openCipher } from './paw-cipher.js';
const BUILD = document.body.dataset.build === 'pretest' ? 'pretest' : 'release';
const PLAYERS = BUILD === 'pretest' ? 'players_pretest' : 'players';
const ROOM_ROOT = BUILD === 'pretest' ? 'duels_pretest' : 'duels';
const inviteMatch=location.hash.match(/^#room=([A-HJ-NP-Z2-9]{6})$/i);
let pendingCode=inviteMatch?inviteMatch[1].toUpperCase():'';
const firebaseConfig = {
  apiKey: 'AIzaSyB3MtULSsM06LGr3r_4CMg1TPJO4gUFdMI',
  authDomain: 'meowclones.firebaseapp.com',
  databaseURL: 'https://meowclones-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'meowclones',
  storageBucket: 'meowclones.firebasestorage.app',
  messagingSenderId: '606672464110',
  appId: '1:606672464110:web:a6223e987b21151b47ebff',
  measurementId: 'G-7RREEV3J2H'
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayKey = () => { const d=new Date(); return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`; };
let sdkReady=false, fbError='', fb={}, app=null, auth=null, db=null, rtdb=null;
let currentUser=null, playerName='', connected=false, hubOpen=false;
let cloudTimer=0, roomOff=null, activeRoom=null, roomState=null, raceTicker=0;
let localProgress=0, localTaps=0, localLastTap=0, lastWritten=0, lastWrittenProgress=-1, startTriggered=false;
let roomBusy=false, transport=false;
function roomConnection(needed){
  if(!rtdb||transport===needed)return;
  transport=needed;
  if(needed)fb.goOnline(rtdb);else fb.goOffline(rtdb);
}
function releaseConnection(){if(!hubOpen&&!activeRoom&&!roomBusy)roomConnection(false)}
let lastBoostBeat=-1;
let finalScore=null;
let arcadeTimer=0, arcadeView=false, arcadeRound=0, arcadeTimes=[], arcadePhase='idle', arcadeShownAt=0;
let root=$('mx-root');
const bridge=window.MeowGameBridge;
const infoRoot=() => ROOM_ROOT;
const errorText = (e) => {
  const c=e?.code||'';
  return ({'auth/email-already-in-use':'이미 가입된 이메일이에요. 로그인해 주세요.','auth/invalid-email':'이메일 주소를 확인해 주세요.','auth/invalid-credential':'이메일 또는 비밀번호를 확인해 주세요.','auth/weak-password':'비밀번호는 6자 이상으로 입력해 주세요.','auth/too-many-requests':'요청이 많아요. 잠시 후 다시 시도해 주세요.','auth/network-request-failed':'네트워크 연결을 확인해 주세요.','permission-denied':'Firebase 보안 규칙에서 요청을 거부했어요. 설정 안내를 확인해 주세요.','PERMISSION_DENIED':'Firebase 보안 규칙에서 요청을 거부했어요. 설정 안내를 확인해 주세요.'})[c] || e?.message || '연결에 실패했어요. 설정과 네트워크를 확인해 주세요.';
};
function setStatus(message, kind='') {
  const el=$('mx-status'); if(!el) return;
  el.textContent=message||''; el.style.color=kind==='error'?'#ff9bac':kind==='ok'?'#9ff3c9':'#ffe590';
}
function makeRoot(){
  if(root) return root;
  root=document.createElement('div'); root.id='mx-root'; root.setAttribute('aria-live','polite'); root.setAttribute('aria-modal','true'); root.setAttribute('role','dialog');
  document.body.append(root); return root;
}
function renderShell(content){
  makeRoot(); root.innerHTML=`<section class="mx-box"><button class="mx-x" id="mx-close" aria-label="닫기">✕</button>${content}</section>`;
  $('mx-close').onclick=closeOverlay;
  root.onclick=e=>{if(e.target===root)closeOverlay()};
}
function openHub(){
  hubOpen=true; arcadeView=false; makeRoot(); root.classList.add('open'); renderHub();
}
function closeOverlay(){
  hubOpen=false; arcadeView=false; clearTimeout(arcadeTimer); arcadeTimer=0;
  leaveRoom().finally(releaseConnection);
  root?.classList.remove('open');
}
function renderHub(){
  hubOpen=true; makeRoot(); root.classList.add('open');
  roomConnection(!!currentUser?.emailVerified);
  $('buildChip').textContent=BUILD==='pretest'?'사전 테스트 · 저장 분리':'출시 후보';
  if(!sdkReady&&!fbError){renderShell('<h2>온라인 대전</h2><p>계정을 연결하는 중…</p>');return}
  if(!sdkReady){
    renderShell(`<span class="mx-eyebrow">${BUILD==='pretest'?'PRETEST':'ONLINE PLAY'}</span><h2>온라인·계정</h2><p class="mx-sub">Firebase SDK에 연결하지 못했어요. 페이지를 HTTPS 또는 localhost로 열고 네트워크를 확인해 주세요.</p><div class="mx-card">${esc(fbError||'Firebase 초기화 대기 중')}</div><p class="mx-muted">오프라인 스테이지와 오늘의 반사신경 놀이는 계속 플레이할 수 있어요.</p><div class="mx-row"><button class="mx-btn mint" id="mxArcade">🐾 반사신경 놀이</button></div><div class="mx-status" id="mx-status"></div>`);
    $('mxArcade').onclick=openArcade; bindFeedback(); return;
  }
  if(!currentUser){
    renderShell(`<span class="mx-eyebrow">EMAIL ACCOUNT · ${BUILD.toUpperCase()}</span><h2>계정 연결</h2><p class="mx-sub">이메일 인증 계정으로 진행도를 Firestore에 동기화하고 1:1 실시간 질주를 열 수 있어요. 로컬 스테이지는 로그인 없이도 계속할 수 있습니다.</p>
      <label class="mx-field">닉네임 (가입할 때)<input id="mx-name" maxlength="16" autocomplete="nickname" placeholder="예: 나비냥"></label>
      <label class="mx-field">이메일<input id="mx-email" type="email" maxlength="160" autocomplete="email" placeholder="cat@example.com"></label>
      <label class="mx-field">비밀번호<input id="mx-pass" type="password" minlength="6" autocomplete="current-password" placeholder="6자 이상"></label>
      <div class="mx-row"><button class="mx-btn gold" id="mx-signin">로그인</button><button class="mx-btn mint" id="mx-signup">이메일로 가입</button></div>
      <div class="mx-row"><button class="mx-btn" id="mx-reset">비밀번호 재설정 메일</button><button class="mx-btn" id="mxArcade">🐾 반사신경 놀이</button>${BUILD==='pretest'?'<button class="mx-btn" id="mx-feedback">테스트 정보 복사</button>':''}</div>
      <p class="mx-muted">가입 시 Firebase Authentication에서 확인 메일을 보냅니다. 온라인 대전과 클라우드 동기화는 이메일 인증 후 사용할 수 있어요.</p><p class="mx-muted">사전 테스트는 출시 후보와 저장 데이터·대전방이 분리됩니다.</p><div class="mx-status" id="mx-status"></div>`);
    $('mx-signin').onclick=()=>doAuth('signin'); $('mx-signup').onclick=()=>doAuth('signup'); $('mx-reset').onclick=doReset; $('mxArcade').onclick=openArcade; bindFeedback(); return;
  }
  const verified=!!currentUser.emailVerified;
  renderShell(`<span class="mx-eyebrow">${BUILD==='pretest'?'PRETEST CLOUD':'FIREBASE ACCOUNT'}</span><h2>온라인 대전</h2>
    <div class="mx-card"><div><b>${esc(playerName||currentUser.displayName||'냥이')}</b> <span class="mx-pill">${verified?'이메일 인증 완료':'이메일 인증 필요'}</span></div><div class="mx-muted" style="margin-top:5px">${esc(currentUser.email)}</div><div class="mx-muted" style="margin-top:5px">${BUILD==='pretest'?'테스트 세이브 공간':'출시 후보 세이브 공간'} · ${connected?'실시간 DB 연결됨':'실시간 DB 연결 대기 중'}</div></div>
    ${verified?'':'<div class="mx-card"><b>인증 메일을 확인해 주세요.</b><p class="mx-muted">메일의 링크를 누른 뒤 아래 버튼으로 인증 상태를 새로고침하면 클라우드 저장과 대전을 사용할 수 있어요.</p><div class="mx-row"><button class="mx-btn mint" id="mx-verify">인증 메일 다시 보내기</button><button class="mx-btn" id="mx-refresh">인증 확인</button></div></div>'}
    <label class="mx-field">대전 닉네임<input id="mx-name" maxlength="16" autocomplete="nickname" value="${esc(playerName||currentUser.displayName||bridge?.getNick?.()||'')}"></label>
    <div class="mx-row"><button class="mx-btn" id="mx-name-save">닉네임 저장</button><button class="mx-btn" id="mx-signout">로그아웃</button></div>
    <div class="mx-card"><b>코드로 1:1 질주</b><p class="mx-muted">방 만들기를 누르고 6자리 코드를 친구와 공유하세요. 상대가 코드를 입력하면 둘이 동시에 출발합니다. 결승까지 버튼을 빠르게 탭하세요.</p>
      <div class="mx-row"><button class="mx-btn gold" id="mx-create" ${verified?'':'disabled'}>방 만들기</button></div>
      <label class="mx-field">친구 방 코드<input class="mx-code-input" id="mx-room-code" maxlength="6" inputmode="latin" autocomplete="off" placeholder="6자리 코드"></label>
      <div class="mx-row"><button class="mx-btn mint" id="mx-join" ${verified?'':'disabled'}>코드로 참가</button></div>
    </div>
    <div class="mx-row"><button class="mx-btn" id="mxArcade">🐾 오늘의 반사신경 놀이</button>${BUILD==='pretest'?'<button class="mx-btn" id="mx-feedback">테스트 정보 복사</button>':''}</div>
    <div class="mx-status" id="mx-status">${verified?esc(cloudMessage||'진행도를 불러오는 중…'):'이메일 인증 후 온라인 기능이 열립니다.'}</div>`);
  if(!verified){$('mx-verify').onclick=resendVerification; $('mx-refresh').onclick=refreshVerification;}
  const passButton=document.createElement('button');passButton.className='mx-btn';passButton.textContent='고양이 부티크 · 보관함';$('mx-signout').after(passButton);passButton.onclick=openPassShop;
  $('mx-name-save').onclick=saveNickname; $('mx-signout').onclick=async()=>{try{await flushCloud();await fb.signOut(auth)}catch(e){setStatus(errorText(e),'error')}}; $('mx-create').onclick=createRoom; $('mx-join').onclick=joinRoom; $('mxArcade').onclick=openArcade;
  $('mx-room-code').value=pendingCode;
  $('mx-room-code').addEventListener('input',e=>{pendingCode=e.target.value=e.target.value.replace(/[^a-z0-9]/gi,'').toUpperCase()});
  if(BUILD==='pretest') $('mx-feedback').onclick=copyFeedback;
  bindFeedback();
}
function bindFeedback(){const b=$('mx-feedback'); if(b)b.onclick=copyFeedback;}
async function copyFeedback(){
  const note=`야옹 분신 작전 ${BUILD==='pretest'?'사전 테스트':'출시 후보'}\n화면: ${innerWidth}×${innerHeight}\n브라우저: ${navigator.userAgent}\nFirebase: ${sdkReady?'SDK loaded':'unavailable'}`;
  try{await navigator.clipboard.writeText(note);setStatus('기기·버전 정보만 복사했어요. 이메일이나 저장 데이터는 포함하지 않습니다.','ok')}
  catch{setStatus('클립보드 접근을 허용할 수 없어요. HTTPS/localhost에서 다시 눌러 주세요.','error')}
}
async function doAuth(mode){
  const email=$('mx-email')?.value.trim(), pass=$('mx-pass')?.value||'', name=$('mx-name')?.value.trim();
  if(!email||!pass){setStatus('이메일과 비밀번호를 입력해 주세요.','error');return}
  try{
    setStatus(mode==='signin'?'로그인 중…':'계정 만드는 중…');
    if(mode==='signin') await fb.signInWithEmailAndPassword(auth,email,pass);
    else{
      if(!name){setStatus('닉네임을 입력해 주세요.','error');return}
      const cred=await fb.createUserWithEmailAndPassword(auth,email,pass);
      await fb.updateProfile(cred.user,{displayName:name.slice(0,16)});
      await fb.sendEmailVerification(cred.user);
      playerName=name.slice(0,16); renderHub(); setStatus('가입했어요. 받은편지함에서 인증 메일을 확인해 주세요.','ok'); return;
    }
    renderHub();
  }catch(e){setStatus(errorText(e),'error')}
}
async function doReset(){
  const email=$('mx-email')?.value.trim(); if(!email){setStatus('먼저 이메일을 입력해 주세요.','error');return}
  try{await fb.sendPasswordResetEmail(auth,email);setStatus('비밀번호 재설정 메일을 보냈어요.','ok')}catch(e){setStatus(errorText(e),'error')}
}
async function resendVerification(){try{await fb.sendEmailVerification(auth.currentUser);setStatus('인증 메일을 다시 보냈어요.','ok')}catch(e){setStatus(errorText(e),'error')}}
async function refreshVerification(){
  try{await fb.reload(auth.currentUser);await fb.getIdToken(auth.currentUser,true);currentUser=auth.currentUser;renderHub();if(currentUser.emailVerified)await syncCloud();}
  catch(e){setStatus(errorText(e),'error')}
}
function profileRefFor(uid=currentUser?.uid){return fb.doc(db,PLAYERS,uid)}
let syncUser='', cloudMessage='', pendingSave=null, cloudChain=Promise.resolve();
function stamp(raw){try{return JSON.parse(raw).t||0}catch{return 0}}
function baseKey(uid){return 'meow-cloud-base:'+PLAYERS+':'+uid}
async function syncCloud(){
  const user=currentUser;
  if(!user?.emailVerified||!sdkReady)return;
  const uid=user.uid,ref=profileRefFor(uid);
  try{
    const snapshot=await fb.getDocFromServer(ref);
    if(currentUser?.uid!==uid)return;
    let local=bridge.readSave();
    const remote=snapshot.data(),base=Number(localStorage.getItem(baseKey(uid)));
    if(remote){
      playerName=remote.displayName||user.displayName;
      if(!base||stamp(remote.save)!==base||stamp(local)<=base){
        if(!bridge.restoreSave(remote.save))throw new Error('클라우드 저장을 읽을 수 없어요.');
        local=remote.save;
      }
      localStorage.setItem(baseKey(uid),String(stamp(remote.save)));
    }
    syncUser=uid;
    bridge.setCloudSaveHandler(queueCloudSave);
    if(!remote||local!==remote.save){queueCloudSave(local);await flushCloud()}
    cloudMessage='클라우드에 진행도를 저장했어요.';
    if(hubOpen&&!activeRoom)renderHub();
  }catch(e){cloudMessage=errorText(e);if(hubOpen)setStatus(cloudMessage,'error')}
}
function queueCloudSave(raw){
  if(!syncUser||syncUser!==currentUser?.uid)return;
  pendingSave={raw,uid:syncUser,name:(playerName||currentUser.displayName||'냥이').slice(0,16)};
  if(!cloudTimer)cloudTimer=setTimeout(()=>flushCloud().catch(()=>{}),5000);
}
function flushCloud(){
  clearTimeout(cloudTimer);cloudTimer=0;
  const job=pendingSave;pendingSave=null;
  if(!job)return cloudChain.catch(()=>{});
  cloudChain=cloudChain.catch(()=>{}).then(async()=>{
    if(job.uid!==currentUser?.uid)return;
    const ref=profileRefFor(job.uid);
    await fb.runTransaction(db,async tx=>{
      const snapshot=await tx.get(ref);
      if(currentUser?.uid!==job.uid)throw new Error('계정이 바뀌었어요.');
      if(snapshot.exists()&&stamp(snapshot.data().save)!==Number(localStorage.getItem(baseKey(job.uid))))throw new Error('다른 기기에 새 진행도가 있어요. 새로고침하면 해당 기록을 불러옵니다.');
      tx.set(ref,{displayName:job.name,save:job.raw,updatedAt:fb.serverTimestamp()});
    });
    localStorage.setItem(baseKey(job.uid),String(stamp(job.raw)));
    cloudMessage='클라우드에 진행도를 저장했어요.';
  }).catch(e=>{cloudMessage=errorText(e);if(hubOpen)setStatus(cloudMessage,'error');throw e});
  return cloudChain;
}
window.addEventListener('pagehide',()=>flushCloud().catch(()=>{}));
async function saveNickname(){
  const name=$('mx-name')?.value.trim();
  if(!name){setStatus('닉네임을 입력해 주세요.','error');return}
  playerName=name.slice(0,16); bridge?.setNick?.(playerName);
  try{
    if(currentUser?.emailVerified){queueCloudSave(bridge.readSave());await flushCloud()}
    await fb.updateProfile(currentUser,{displayName:playerName});
    renderHub();setStatus('닉네임을 저장했어요.','ok');
  }catch(e){setStatus(errorText(e),'error')}
}
function requireVerified(){
  if(!sdkReady){setStatus('Firebase SDK가 연결되지 않았어요. HTTPS 또는 localhost에서 열어 주세요.','error');return false}
  if(!currentUser){setStatus('온라인 대전은 이메일 로그인 후 이용할 수 있어요.','error');return false}
  if(!currentUser.emailVerified){setStatus('이메일 인증을 마친 뒤 대전할 수 있어요.','error');return false}
  if(!connected){setStatus('Realtime Database 연결을 기다리고 있어요.','error');return false}
  return true;
}
function roomCode(){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s='';
  const bytes=new Uint8Array(6); crypto.getRandomValues(bytes);
  for(const b of bytes)s+=alphabet[b%alphabet.length]; return s;
}
let clockOffset=0;
const serverNow=()=>Date.now()+clockOffset;
function attachRoom(code,role){
  lastBoostBeat=-1;finalScore=null;
  activeRoom={code,role,uid:currentUser.uid,root:infoRoot()}; roomState=null; localProgress=0;localTaps=0;localLastTap=0;lastWritten=0;lastWrittenProgress=-1;startTriggered=false;
  renderRace();
  const rr=fb.ref(rtdb,`${ROOM_ROOT}/${code}`);
  roomOff=fb.onValue(rr,async snap=>{
    if(!activeRoom||activeRoom.code!==code)return;
    if(!snap.exists()){
      if($('mx-tap'))$('mx-tap').disabled=true;
      if(!finalScore&&$('mx-race-state'))$('mx-race-state').textContent='방이 종료되었어요';
      roomState=null; setStatus('방이 종료되었거나 연결이 끊겼어요.');
      if(activeRoom?.role==='guest'){activeRoom=null;if(raceTicker){clearInterval(raceTicker);raceTicker=0}}
      return;
    }
    roomState=snap.val();
    if(activeRoom?.role==='host'&&roomState.guest&&roomState.status==='waiting'&&!startTriggered){
      startTriggered=true;
      const when=serverNow()+3500;
      try{await fb.update(rr,{startedAt:when,status:'racing'})}
      catch(e){setStatus(errorText(e),'error')}
    }
    updateRaceView();
    if(roomState?.status==='racing'&&!raceTicker)raceTicker=setInterval(tickRace,160);
    if(roomState?.status!=='racing'&&raceTicker){clearInterval(raceTicker);raceTicker=0}
    if(roomState?.status==='racing'&&activeRoom?.role==='host'){
      const vals=Object.values(roomState.players||{});
      if(!roomState.guest||vals.some(p=>(+p.progress||0)>=100)||serverNow()>(+roomState.startedAt||0)+45000)fb.set(fb.ref(rtdb,`${ROOM_ROOT}/${code}/status`),'finished').catch(()=>{});
    }
  },e=>setStatus(errorText(e),'error'));
}

async function createRoom(){
  if(!requireVerified()||roomBusy||activeRoom)return;
  roomBusy=true;
  try{
    setStatus('대전방을 만들고 있어요…');
    let code='';
    for(let i=0;i<8;i++){code=roomCode();const snap=await fb.get(fb.ref(rtdb,`${ROOM_ROOT}/${code}`));if(!snap.exists())break;code=''}
    if(!code)throw new Error('방 코드를 만들지 못했어요. 다시 눌러 주세요.');
    const name=(playerName||currentUser.displayName||`냥이${currentUser.uid.slice(-4)}`).slice(0,16);
    const rr=fb.ref(rtdb,`${ROOM_ROOT}/${code}`);
    await fb.set(rr,{host:{uid:currentUser.uid,name},guest:null,status:'waiting',createdAt:Date.now(),startedAt:0,players:{[currentUser.uid]:{progress:0,taps:0,updatedAt:Date.now()}}});
    await fb.onDisconnect(rr).remove();
    if(!hubOpen){await fb.remove(rr);await fb.onDisconnect(rr).cancel();return}
    attachRoom(code,'host');
  }catch(e){setStatus(errorText(e),'error')}finally{roomBusy=false;releaseConnection()}
}
async function joinRoom(){
  if(!requireVerified()||roomBusy||activeRoom)return;
  const code=$('mx-room-code')?.value.trim().toUpperCase();
  if(!/^[A-HJ-NP-Z2-9]{6}$/.test(code||'')){setStatus('6자리 방 코드를 확인해 주세요.','error');return}
  roomBusy=true;
  try{
    setStatus('방을 확인하고 있어요…');
    const base=`${ROOM_ROOT}/${code}`,rr=fb.ref(rtdb,base),snap=await fb.get(rr),room=snap.val();
    if(!room||room.status!=='waiting'||room.guest||room.host?.uid===currentUser.uid)throw new Error('참가 가능한 대기방이 아니에요. 코드를 다시 확인해 주세요.');
    const name=(playerName||currentUser.displayName||`냥이${currentUser.uid.slice(-4)}`).slice(0,16);
    await fb.update(rr,{guest:{uid:currentUser.uid,name},['players/'+currentUser.uid]:{progress:0,taps:0,updatedAt:serverNow()}});
    await fb.onDisconnect(rr).update({guest:null,['players/'+currentUser.uid]:null});
    if(!hubOpen){await fb.update(rr,{guest:null,['players/'+currentUser.uid]:null});await fb.onDisconnect(rr).cancel();return}
    attachRoom(code,'guest');
  }catch(e){setStatus(errorText(e),'error')}finally{roomBusy=false;releaseConnection()}
}
function renderRace(){
  const code=activeRoom?.code||'';
  renderShell(`<span class="mx-eyebrow">LIVE CAT DASH · 1 VS 1</span><h2>냥냥 결승 질주</h2><p class="mx-sub">코드 <b class="mx-code">${esc(code)}</b> · 친구에게 공유해 주세요.</p>
    <div class="mx-card"><b id="mx-race-state">상대를 기다리고 있어요…</b><div class="mx-lane"><div class="mx-lane-label"><span id="mx-me-name">나</span><span id="mx-me-value">0 m</span></div><div class="mx-track"><i id="mx-me-bar"></i></div></div><div class="mx-lane"><div class="mx-lane-label"><span id="mx-op-name">상대</span><span id="mx-op-value">0 m</span></div><div class="mx-track op"><i id="mx-op-bar"></i></div></div><div class="mx-status" id="mx-status">상대가 참가하면 3초 뒤 출발합니다.</div></div>
    <button class="mx-tap" id="mx-tap" disabled>🐾 상대를 기다리는 중</button><p class="mx-muted">45초 안에 100m를 달려요. 발바닥이 황금색일 때 맞춰 누르면 3m 더 도약합니다.</p><div class="mx-row"><button class="mx-btn" id="mx-leave">나가기</button></div>`);
  $('mx-tap').onclick=tapRace; $('mx-leave').onclick=()=>{leaveRoom();renderHub()};
  if(activeRoom?.role==='host'){
    const share=document.createElement('button');share.className='mx-btn mint';share.id='mx-share-room';share.textContent='초대 링크 공유';
    $('mx-leave').before(share);
    share.onclick=async()=>{
      const link=new URL(BUILD==='pretest'?'pretest.html':'index.html',location.href);
      link.hash='room='+code;
      try{
        if(navigator.share)await navigator.share({title:'MEOW CLONES 친구 질주',text:'대전 탭에서 참가하세요. 방 코드 '+code,url:link.href});
        else{await navigator.clipboard.writeText(link.href);share.textContent='초대 링크 복사됨'}
      }catch(e){if(e.name!=='AbortError')share.textContent='친구에게 코드 '+code+' 전달'}
    };
  }
  updateRaceView();
}
function updateRaceView(){
  if(!activeRoom||!roomState||!$('mx-race-state'))return;
  const me=roomState.players?.[currentUser.uid]||{progress:localProgress,taps:localTaps};
  const oppId=activeRoom.role==='host'?roomState.guest?.uid:roomState.host?.uid;
  const opp=oppId?roomState.players?.[oppId]:null;
  $('mx-me-name').textContent='🐱 '+(activeRoom.role==='host'?roomState.host?.name:roomState.guest?.name||playerName||'나');
  $('mx-op-name').textContent=oppId?'🐾 '+(activeRoom.role==='host'?roomState.guest?.name:roomState.host?.name):'상대 대기 중';
  setMeter('mx-me',me.progress||localProgress);setMeter('mx-op',opp?.progress||0);
  const state=$('mx-race-state'),tap=$('mx-tap'),status=$('mx-status');
  if(!connected){tap.disabled=true;state.textContent='네트워크 재연결 중…';return}
  if(roomState.status==='waiting'){
    state.textContent=roomState.guest?'출발 준비 중…':'상대가 참가하면 출발합니다.';tap.disabled=true;tap.textContent='🐾 상대를 기다리는 중';status.textContent='친구가 6자리 코드를 입력하면 자동으로 시작해요.';
  }else if(roomState.status==='racing'){
    const left=(+roomState.startedAt||0)-serverNow();
    if(left>0){state.textContent='출발까지 '+Math.ceil(left/1000);tap.disabled=true;tap.textContent='🚦 준비!';status.textContent='화면을 탭할 준비를 하세요.'}
    else{
      const time=-left,beat=Math.floor(time/1600);
      const golden=time%1600<430 && beat!==lastBoostBeat;
      state.textContent='남은 시간 '+Math.max(0,Math.ceil((45000-time)/1000))+'초';
      tap.classList.toggle('gold-step',golden);tap.disabled=time>=45000;
      tap.textContent=golden?'✨ 황금 발걸음!':'🐾 탭해서 질주!';
      status.textContent=`내 탭 ${localTaps}회 · ${Math.round(localProgress)}m`;
    }
  }else if(roomState.status==='finished'){
    tap.disabled=true;tap.textContent='🏁 대전 종료';
    if(!finalScore){
      const host=+roomState.players?.[roomState.host?.uid]?.progress||0, guest=+roomState.players?.[roomState.guest?.uid]?.progress||0;
      const title=!roomState.guest?'상대가 나갔어요':host===guest?'무승부!':(host>guest?roomState.host.name:roomState.guest.name)+' 승리!';
      finalScore={host,guest,title};
    }
    state.textContent=finalScore.title;status.textContent=`최종 거리 ${Math.floor(finalScore.host)}m : ${Math.floor(finalScore.guest)}m`;
    setMeter('mx-me',activeRoom.role==='host'?finalScore.host:finalScore.guest);setMeter('mx-op',activeRoom.role==='host'?finalScore.guest:finalScore.host);
  }
}
function setMeter(prefix,value){const n=Math.max(0,Math.min(100,+value||0));const b=$(prefix+'-bar'),v=$(prefix+'-value');if(b)b.style.width=n+'%';if(v)v.textContent=Math.floor(n)+' m'}
function tapRace(){
  if(!activeRoom||!connected||roomState?.status!=='racing'||serverNow()<+roomState.startedAt||localProgress>=100)return;
  const now=performance.now();if(now-localLastTap<75)return;localLastTap=now;localTaps++;
  const elapsed=serverNow()-roomState.startedAt,beat=Math.floor(elapsed/1600);
  if(elapsed>=45000)return;
  const boost=elapsed%1600<430&&beat!==lastBoostBeat;
  if(boost)lastBoostBeat=beat;
  localProgress=Math.min(100,localProgress+.9+(boost?3:0));updateRaceView();
}
function tickRace(){
  if(!activeRoom||roomState?.status!=='racing'){if(raceTicker){clearInterval(raceTicker);raceTicker=0}updateRaceView();return}
  updateRaceView();
  const now=serverNow();
  if(localProgress!==lastWrittenProgress&&now-lastWritten>180){
    lastWritten=now;lastWrittenProgress=localProgress;
    fb.set(fb.ref(rtdb,`${ROOM_ROOT}/${activeRoom.code}/players/${currentUser.uid}`),{progress:localProgress,taps:localTaps,updatedAt:now}).catch(e=>{if(hubOpen)setStatus(errorText(e),'error')});
  }
  if(activeRoom.role==='host'&&now>(+roomState.startedAt||0)+45000)fb.set(fb.ref(rtdb,`${ROOM_ROOT}/${activeRoom.code}/status`),'finished').catch(()=>{});
}
async function leaveRoom(){
  clearInterval(raceTicker);raceTicker=0;
  if(roomOff){roomOff();roomOff=null}
  const old=activeRoom;activeRoom=null;roomState=null;
  if(!old||!rtdb)return;
  const base=`${ROOM_ROOT}/${old.code}`;
  const room=fb.ref(rtdb,base);
  try{
    if(old.role==='host')await fb.remove(room);
    else await fb.update(room,{guest:null,['players/'+old.uid]:null});
    await fb.onDisconnect(room).cancel();
  }catch{}
}
function openArcade(){
  arcadeView=true; hubOpen=false;leaveRoom().finally(releaseConnection); clearTimeout(arcadeTimer); makeRoot(); root.classList.add('open');
  const a=bridge?.getArcade?.()||{day:'',plays:0,best:0};
  const today=dayKey(),played=a.day===today&&a.plays>0;
  renderShell(`<button class="mx-btn clone-choice" id="mx-puzzle"><b>거울 금고</b><small>두 고양이로 푸는 무제한 퍼즐　›</small></button><span class="mx-eyebrow">PAW REFLEX · DAILY MINI GAME</span><h2>간식 반사신경</h2><p class="mx-sub">5라운드 동안 눈을 크게 뜨세요. 고양이 발자국이 쿠키로 바뀌는 순간 탭하면 됩니다.</p>
    <div class="mx-card"><div id="mx-arcade-status">${played?'오늘 기록을 완료했어요. 내일 새 기록에 도전하세요.':'오늘의 기회 1회'}</div><div class="mx-arena"><button class="mx-stim" id="mx-stim" aria-label="간식" ${played?'disabled':''}>🐾</button></div><div class="mx-muted" id="mx-arcade-result">최고 반응 기록 ${a.best?Math.round(a.best)+'ms':'아직 없음'} · 보상은 하루 한 번, 최대 600 코인</div><div class="mx-row"><button class="mx-btn gold" id="mx-arcade-start" ${played?'disabled':''}>${played?'오늘 완료':'도전 시작'}</button><button class="mx-btn" id="mx-hub-back">계정·대전으로</button></div></div><div class="mx-status" id="mx-status"></div>`);
  const cipherButton=document.createElement('button');
  cipherButton.id='mx-cipher';cipherButton.className='mx-btn clone-choice cipher-choice';
  cipherButton.innerHTML='<b>발자국 암호</b><small>오늘의 경비실 다섯 문 탈출　›</small>';
  $('mx-puzzle').after(cipherButton);
  const drillButton=document.createElement('button');
  drillButton.className='mx-btn clone-choice';drillButton.id='mx-drill';
  drillButton.innerHTML='<b>옥상 훈련</b><small>이동부터 그림자 교대까지 · 5단계 기록 도전　›</small>';
  $('mx-puzzle').before(drillButton);
  drillButton.onclick=()=>{closeOverlay();bridge.startDrill()};
  const signal=document.createElement('button');signal.className='mx-btn clone-choice signal-choice';signal.id='mx-signal';
  signal.innerHTML='<b>옥상 신호국</b><small>전선을 돌려 오늘의 회선 3개 연결　›</small>';
  drillButton.before(signal);signal.onclick=()=>{clearTimeout(arcadeTimer);arcadeView=false;openSignal({renderShell,bridge,back:openArcade})};
  cipherButton.onclick=()=>{clearTimeout(arcadeTimer);arcadeView=false;openCipher({renderShell,bridge,back:openArcade})};
  $('mx-puzzle').onclick=()=>{clearTimeout(arcadeTimer);arcadeView=false;openPuzzle({renderShell,bridge,back:openArcade})};
  $('mx-hub-back').onclick=()=>{arcadeView=false;renderHub()};
  $('mx-arcade-start').onclick=()=>startArcade(a);
}
function startArcade(state){
  if(state.day===dayKey()&&state.plays>0){setStatus('오늘 기회는 이미 사용했어요.','error');return}
  arcadeRound=0;arcadeTimes=[];arcadePhase='wait';
  state={day:dayKey(),plays:1,best:state.best||0};bridge?.setArcade?.(state);
  $('mx-arcade-start').disabled=true; $('mx-arcade-start').textContent='진행 중'; nextArcadeRound();
}
function nextArcadeRound(){
  arcadeRound++; arcadePhase='wait';
  const stim=$('mx-stim'),label=$('mx-arcade-status'); if(!stim||!label)return;
  stim.classList.remove('go');stim.textContent='🐾';stim.disabled=false;
  label.textContent=`${arcadeRound}/5 · 발자국이 바뀔 때까지 기다리세요.`;
  arcadeTimer=setTimeout(()=>{
    if(!arcadeView)return;
    arcadePhase='go';arcadeShownAt=performance.now();stim.textContent='🍪';stim.disabled=false;stim.classList.add('go');
  },750+Math.random()*1550);
  stim.onclick=()=>{
    if(arcadePhase==='wait'){
      clearTimeout(arcadeTimer);arcadeTimes.push(1800);setStatus('너무 빨랐어요! 다음 신호를 기다려요.');
    }else if(arcadePhase==='go'){
      arcadeTimes.push(performance.now()-arcadeShownAt);setStatus('좋아요! 반응 기록을 저장했어요.','ok');
    }else return;
    stim.disabled=true;arcadePhase='done';
    if(arcadeRound<5)arcadeTimer=setTimeout(nextArcadeRound,600);else arcadeTimer=setTimeout(finishArcade,600);
  };
}
function finishArcade(){
  const avg=arcadeTimes.reduce((a,b)=>a+b,0)/Math.max(1,arcadeTimes.length);
  const coins=Math.max(100,Math.min(600,Math.round((700-(avg-250)*.65)/10)*10));
  const prev=bridge?.getArcade?.()||{day:dayKey(),plays:1,best:0};
  bridge?.setArcade?.({day:dayKey(),plays:1,best:prev.best?Math.min(prev.best,avg):avg});
  bridge?.grantCoins?.(coins);
  const stim=$('mx-stim');if(stim){stim.textContent='🎉';stim.disabled=true;stim.classList.remove('go')}
  const label=$('mx-arcade-status');if(label)label.textContent=`평균 ${Math.round(avg)}ms · ${coins} 코인 획득!`;
  const result=$('mx-arcade-result');if(result)result.textContent='내일 다시 도전할 수 있어요. 반응 속도는 기기에 따라 달라집니다.';
  const start=$('mx-arcade-start');if(start){start.textContent='오늘 완료';start.disabled=true}
  setStatus('오늘의 반사신경 기록을 저장했어요.','ok');
}
async function initializeFirebase(){
  try{
    fb=await import('./firebase-sdk.js');
    if(/^(meowclones\.(web\.app|firebaseapp\.com))$/.test(location.hostname)){
      try{
        const res=await fetch('/__/firebase/init.json',{signal:AbortSignal.timeout(3500)});
        if(res.ok){const config=await res.json();if(config.projectId===firebaseConfig.projectId&&config.databaseURL)firebaseConfig.databaseURL=config.databaseURL}
      }catch{}
    }
    app=fb.initializeApp(firebaseConfig);
    auth=fb.getAuth(app); db=fb.getFirestore(app); rtdb=fb.getDatabase(app,firebaseConfig.databaseURL);
    sdkReady=true;
    fb.goOffline(rtdb);
    fb.onValue(fb.ref(rtdb,'.info/serverTimeOffset'),snap=>{clockOffset=Number(snap.val())||0});
    fb.onValue(fb.ref(rtdb,'.info/connected'),snap=>{connected=!!snap.val();if(hubOpen&&currentUser&&!activeRoom)renderHub()});
    fb.onAuthStateChanged(auth,async user=>{
      clearTimeout(cloudTimer);cloudTimer=0;pendingSave=null;syncUser='';cloudMessage='';
      bridge.setCloudSaveHandler(null);
      if(activeRoom)leaveRoom();
      bridge.selectProfile(user?.uid);
      if(BUILD==='release')restoreBoutique(user).catch(()=>{});
      currentUser=user; playerName=user?.displayName||'';
      if(document.querySelector('#mx-root.open #pass-body'))openPassShop();
      if(BUILD==='release'&&location.hash==='#supporter'){
        history.replaceState(null,'',location.pathname+location.search);openPassShop();
      }
      if(user?.emailVerified)await syncCloud();
      if(hubOpen&&!activeRoom&&!arcadeView)renderHub();
    });
    bridge?.disablePurchases?.();

  }catch(e){fbError=errorText(e);if(hubOpen)renderHub();console.warn('Firebase initialization failed',e)}
}
function openPassShop(){
  hubOpen=false;arcadeView=false;makeRoot().classList.add('open');releaseConnection();
  supporterPanel({renderShell,user:currentUser,login:openHub,pretest:BUILD==='pretest'});
}
document.addEventListener('click',e=>{if(e.target.closest('[data-supporter]'))openPassShop()});
document.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-ad-supply]');if(!btn||btn.disabled)return;
  btn.disabled=true;
  const paid=await bridge.watchBonus('supply'),left=bridge.bonusLeft('supply');
  btn.textContent=paid?(left?'150코인 지급 · 한 번 더 받기':'오늘의 보급 완료'):'광고 다시 시도';
  btn.disabled=!left;
});
window.MeowOpenOnline=openHub;
if(inviteMatch&&$('navOnline')){
  $('navOnline').innerHTML='<span>✉️</span>초대 대전';
  $('navOnline').setAttribute('aria-label','친구가 초대한 대전에 참가');
}
$('navOnline')?.addEventListener('click',openHub);
$('navFun')?.addEventListener('click',openArcade);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&root?.classList.contains('open'))closeOverlay()});
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('./sw.js').catch(()=>{});
initializeFirebase();

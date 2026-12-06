import {products} from '../boutique.mjs';
const orderTable=sku=>sku==='badge'?'orders':'cosmetic_orders';
const cancelStates=new Set(['8','9','32','64']);
async function hash(text){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function equal(a,b){
  if(typeof a!=='string'||!b||a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
export async function notify(fields,e){
  const val=k=>fields.get(k);
  if(!equal(val('userid'),e.SELLER)||!equal(val('linkkey'),e.LINKKEY)||!equal(val('linkval'),e.LINKVAL))return 403;
  const state=val('pay_state'),order=val('var1'),number=val('mul_no');
  const partial=state==='70'||state==='71';
  const original=partial?val('orig_mul_no'):number;
  if(!/^\d+$/.test(number||'')||!/^\d+$/.test(original||'')||!order)return 400;
  const row=await e.DB.prepare('SELECT * FROM boutique_orders WHERE id=?').bind(order).first();
  if(!row)return 404;
  const price=row.amount;
  if(partial){
    if(val('orig_price')!==String(price)||!/^\d+$/.test(val('price')||'')||Number(val('price'))<1||Number(val('price'))>price)return 400;
  }else if(val('price')!==String(price))return 400;
  if(row.mul_no&&row.mul_no!==original)return 409;
  if(state==='1'||state==='10')return 200;
  const date=val('responsedate');
  if(!e.REQUESTKEY||!/^\d{14}$/.test(date||'')||!equal(val('hash')?.toLowerCase(),await hash(e.SELLER+date+e.REQUESTKEY)))return 403;
  if(state!=='4'&&!partial&&!cancelStates.has(state))return 422;
  const next=partial?'review':state==='4'?'paid':'cancelled';
  // A signed notice may arrive before the checkout response, or after a refund.
  await e.DB.prepare(`UPDATE ${orderTable(row.sku)} SET status=?,mul_no=?,payurl=NULL WHERE id=?
    AND (mul_no IS NULL OR mul_no=?) AND
    (status IN ('opening','pending') OR (status='paid' AND ?!='paid') OR (status='review' AND ?='cancelled'))`)
    .bind(next,original,order,original,next,next).run();
  return 200;
}
export default {async fetch(req,e){
 const url=new URL(req.url),headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':e.GAME_ORIGIN,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Vary':'Origin'};
 const reply=(data,status=200)=>Response.json(data,{status,headers});
 try{
  if(url.pathname==='/return'&&['GET','POST'].includes(req.method))return Response.redirect(e.GAME_ORIGIN+'/#supporter',303);
  const inventoryRequest=url.pathname==='/pass'&&['GET','OPTIONS'].includes(req.method);
  const merchantReady=e.LINKKEY&&e.LINKVAL&&e.REQUESTKEY;
  if(!e.DB||(!inventoryRequest&&!merchantReady))return reply({error:'결제 준비 중입니다.'},503);
  if(url.pathname==='/ready'&&req.method==='GET'){
    await e.DB.prepare('SELECT id FROM boutique_orders LIMIT 1').first();
    return reply({ready:true,origin:e.GAME_ORIGIN});
  }
  if(url.pathname==='/feedback'&&req.method==='POST'){
    const status=await notify(new URLSearchParams(await req.text()),e);
    return new Response(status===200?'SUCCESS':'RETRY',{status,headers:{'Cache-Control':'no-store'}});
  }
  if(req.headers.get('Origin')!==e.GAME_ORIGIN)return reply({},403);
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(!((url.pathname==='/pass'&&req.method==='GET')||(url.pathname==='/checkout'&&req.method==='POST')))return reply({},404);
  const bearer=req.headers.get('Authorization')||'';
  if(!bearer.startsWith('Bearer '))return reply({},401);
  const lookup=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+e.FIREBASE_KEY,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:bearer.slice(7)})});
  const user=(await lookup.json()).users?.[0];
  if(!lookup.ok||!user?.emailVerified||!user.localId)return reply({error:'이메일 인증 계정으로 로그인해 주세요.'},401);
  const statuses="status IN ('opening','pending','paid','review')";
  if(req.method==='GET'){
    const {results}=await e.DB.prepare(`SELECT sku,status FROM boutique_orders WHERE uid=? AND ${statuses}`).bind(user.localId).all();
    return reply({status:results.find(row=>row.sku==='badge')?.status||'none',items:Object.fromEntries(results.map(row=>[row.sku,row.status]))});
  }
  const data=await req.json().catch(()=>null);
  if(!data||typeof data!=='object')return reply({error:'주문 내용을 확인해 주세요.'},400);
  const product=products.find(item=>item.id===(data.sku===undefined?'badge':data.sku));
  if(!product)return reply({error:'등록되지 않은 상품입니다.'},400);
  const {id:sku,price,name:title}=product,table=orderTable(sku);
  const active=()=>e.DB.prepare(`SELECT status,payurl FROM boutique_orders WHERE uid=? AND sku=? AND ${statuses}`).bind(user.localId,sku).first();
  const row=await active();
  if(row)return reply({status:row.status,payurl:row.payurl});
  const phone=String(data.phone||'').replace(/[- ]/g,'');
  if(!/^01\d{8,9}$/.test(phone))return reply({error:'구매자 휴대전화 번호를 확인해 주세요.'},400);
  const id=crypto.randomUUID();
  const lock=sku==='badge'
    ?await e.DB.prepare("INSERT OR IGNORE INTO orders(id,uid,amount,status,created) VALUES(?,?,?,'opening',?)").bind(id,user.localId,price,Date.now()).run()
    :await e.DB.prepare("INSERT OR IGNORE INTO cosmetic_orders(id,uid,sku,amount,status,created) VALUES(?,?,?,?,'opening',?)").bind(id,user.localId,sku,price,Date.now()).run();
  if(!lock.meta.changes)return reply({error:'진행 중인 주문이 있습니다. 잠시 후 확인해 주세요.'},409);
  const date=new Date(Date.now()+9*3600000).toISOString().slice(0,19).replace(/\D/g,'');
  const body=new URLSearchParams({cmd:'payrequest',userid:e.SELLER,shopname:'MEOW CLONES',goodname:title,price:String(price),recvphone:phone,smsuse:'n',checkretry:'y',var1:id,requestdate:date,hash:await hash(e.SELLER+date+e.REQUESTKEY),feedbackurl:url.origin+'/feedback',returnurl:url.origin+'/return'});
  const res=await fetch('https://api.payapp.kr/oapi/v2',{method:'POST',body});
  const response=new URLSearchParams(await res.text());
  if(res.ok&&response.get('state')==='0'){
    await e.DB.prepare(`UPDATE ${table} SET status='failed' WHERE id=? AND status='opening'`).bind(id).run();
    return reply({error:'PayApp이 주문을 접수하지 않았습니다.'},400);
  }
  const payurl=new URL(response.get('payurl')),num=response.get('mul_no');
  if(!res.ok||response.get('state')!=='1'||!/^\d+$/.test(num||'')||!['https:','http:'].includes(payurl.protocol)||payurl.username||payurl.password||payurl.port||!/(^|\.)payapp\.kr$/.test(payurl.hostname))throw Error('unknown order');
  payurl.protocol='https:';
  await e.DB.prepare(`UPDATE ${table} SET status='pending',mul_no=?,payurl=? WHERE id=? AND status='opening'`).bind(num,payurl.href,id).run();
  return reply(await active()||{status:'cancelled'});
 }catch{return reply({error:'주문 상태를 확인할 수 없습니다. 잠시 후 다시 확인해 주세요.'},503)}
}};

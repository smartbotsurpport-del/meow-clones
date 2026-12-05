import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {delimiter,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {styleText} from 'node:util';

const directory=dirname(fileURLToPath(import.meta.url)),game=resolve(directory,'..');
const read=file=>readFileSync(file,'utf8');
const configName='wrangler.local.jsonc';
const config=JSON.parse(read(resolve(directory,'wrangler.jsonc')));
// npm exec places the selected CLI packages on PATH. Invoke their JS entry points
// directly so paths with spaces work and secret entry stays in the user's terminal.
function cli(entry){
  for(const bin of process.env.PATH.split(delimiter)){
    const path=resolve(bin,'..',entry);
    if(existsSync(path))return path;
  }
  throw Error('setup-payments.cmd로 실행해 주세요.');
}
const wrangler=cli('wrangler/bin/wrangler.js'),firebase=cli('firebase-tools/lib/bin/firebase.js');
function run(binary,args,{capture=false,cwd=directory}={}){
  const result=spawnSync(process.execPath,[binary,...args],{cwd,encoding:'utf8',stdio:capture?['inherit','pipe','inherit']:'inherit',env:{...process.env,NO_COLOR:'1',WRANGLER_SEND_METRICS:'false'}});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(args[0]+' 단계에서 중단됐습니다. 같은 파일을 다시 실행할 수 있습니다.');
  return (result.stdout||'').trim();
}
const cf=(args,capture=false)=>run(wrangler,[...args,'--config',configName],{capture});
const saveConfig=()=>writeFileSync(resolve(directory,configName),JSON.stringify(config,null,2)+'\n');
async function setup(){
  const binding=config.d1_databases[0];
  config.d1_databases=[];saveConfig();
  console.log('결제 서버를 소유할 Cloudflare 계정을 연결합니다.');
  const identity=JSON.parse(cf(['whoami','--json'],true));
  if(!identity.loggedIn)cf(['login','--scopes','account:read','user:read','workers_scripts:write','d1:write']);
  const list=()=>JSON.parse(cf(['d1','list','--json'],true));
  const lookup=()=>list().find(row=>row.name===binding.database_name);
  let db=lookup();
  if(!db){cf(['d1','create',binding.database_name,'--no-update-config']);db=lookup()}
  if(!db?.uuid)throw Error('Cloudflare D1 데이터베이스를 확인해 주세요.');
  binding.database_id=db.uuid;config.d1_databases=[binding];saveConfig();
  cf(['d1','execute',binding.database_name,'--remote','--file','schema.sql','--yes']);
  const deploy=cf(['deploy'],true);
  const address=deploy.match(/https:\/\/meow-clones-pay\.[a-z0-9-]+\.workers\.dev\b/i)?.[0];
  if(!address)throw Error('Cloudflare 대시보드에서 workers.dev 하위 도메인을 설정한 후 다시 실행해 주세요.');
  if(process.argv.includes('--prepare')){console.log('결제 서버 배포 완료 '+address);return}
  const existing=JSON.parse(cf(['secret','list'],true)).map(s=>s.name);
  for(const [name,label] of [['LINKKEY','연동 KEY'],['LINKVAL','연동 VALUE'],['REQUESTKEY','결제 KEY (requestkey)']]){
    if(existing.includes(name))continue;
    console.log('PayApp 판매자 설정의 '+label+' 값을 다음 비공개 입력란에 붙여넣고 Enter를 누르세요.');
    cf(['secret','put',name]);
  }
  let ready=false;
  for(let i=0;i<12;i++){
    try{
      const res=await fetch(address+'/ready',{cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(res.ok){const check=await res.json();if(check.ready&&check.origin===config.vars.GAME_ORIGIN){ready=true;break}}
    }catch{}
    await new Promise(r=>setTimeout(r,2500));
  }
  if(!ready)throw Error('결제 서버가 준비 상태를 반환하지 않았습니다. Cloudflare 설정을 확인해 주세요.');
  const supporter=resolve(game,'supporter.js'),sw=resolve(game,'sw.js');
  const source=read(supporter),cache=read(sw);
  if(!/^const paymentOrigin='[^']*';$/m.test(source)||!/^const CACHE='[^']*';$/m.test(cache))throw Error('게임 버전과 설치 파일이 일치하지 않습니다.');
  writeFileSync(supporter,source.replace(/^const paymentOrigin='[^']*';$/m,"const paymentOrigin='"+address+"';"));
  const suffix=createHash('sha256').update(address).digest('hex').slice(0,10);
  writeFileSync(sw,cache.replace(/^const CACHE='([^']*)';$/m,(_,v)=>"const CACHE='"+v.replace(/-pay-[0-9a-f]{10}$/,'')+'-pay-'+suffix+"';"));
  run(firebase,['deploy','--only','hosting','--project','meowclones'],{cwd:game});
  console.log(styleText('green','게임에 결제 서버를 연결했습니다. 상점에서 확인하세요.'));
}
setup().catch(e=>{console.error(e.message);process.exitCode=1});

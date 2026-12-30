'use strict';
// Worker exclusivo do repositório André. Sem dependências e sem gravação no Rota Dev.
// Credenciais somente em GitHub Actions Secrets. Não registrar respostas, tokens ou PVs.
const {createHash}=require('node:crypto');
const {buildSnapshot}=require('../../rota-official.js');
const {validateSnapshot,project}=require('../../coverage.js');
const ORIGIN='https://qenkaiybtjrpmzsmxukg.supabase.co',API_KEY='sb_publishable_mkO664cCI8h2oxOni-JosQ_XUhlWmk4';
const FIREBASE_PROJECT='dm-field-novos-negocios',FIREBASE_KEY='AIzaSyDMiP8fMyQTHtqudjmoXgtD2XZVHRPT_1o';
const DB='projects/'+FIREBASE_PROJECT+'/databases/(default)/documents',API='https://firestore.googleapis.com/v1/'+DB;
const OWNERS=['André','João Victor'];
const KAREN_REPO='karenoliveiragyn2-stack/desempenho';
const KAREN_PATH='frontend/data/payload.json';
const DAY=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
const sha=v=>createHash('sha256').update(v).digest('hex');
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const json=x=>JSON.stringify(stable(x));
const bytes=x=>Buffer.byteLength(x,'utf8');
function fields(obj){return Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,{stringValue:String(v)}]));}
function key(owner,month){return month+'_'+(owner===OWNERS[0]?'B':'A')}
function error(label,status){return Error(label+(status?' (HTTP '+status+')':''))}
async function http(url,options,label,allow404=false){
 let r;try{r=await fetch(url,{...options,signal:AbortSignal.timeout(20000),redirect:'error'});}catch{throw error(label+' indisponível')}
 if(allow404&&r.status===404)return null;
 if(!r.ok){
  let code='';
  if(label==='Autenticação Firebase'){
    try{
      const data=await r.json();
      const msg=String(data?.error?.message||'');
      if(/^[A-Z_]{3,80}$/.test(msg))code=' ['+msg+']';
    }catch{}
  }
  throw error(label+code,r.status);
}
 try{return await r.json()}catch{throw error(label+' retornou formato inválido')}
}
async function officialLogin(email,password){
 const payload=await http(ORIGIN+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:API_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password})},'Autenticação Rota Dev');
 if(typeof payload.access_token!=='string')throw error('Rota Dev sem sessão');
 const token=payload.access_token;
 const rpc=(name,args)=>{if(!['quem_sou','minhas_pesquisas','minha_variavel'].includes(name))throw error('RPC não permitido');return http(ORIGIN+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:API_KEY,Authorization:'Bearer '+token,'Content-Profile':'rtm','Accept-Profile':'rtm','Content-Type':'application/json'},body:JSON.stringify(args)},'Consulta '+name)};
 const q=await rpc('quem_sou',{});
 if(q?.papel!=='desenvolvedor')throw error('Conta oficial sem perfil autorizado');
 const categories=(q.categorias||[]).filter(c=>c?.id&&(c.id==='nn'||/novos/i.test(c.nome||'')));
 if(!categories.length)throw error('Conta oficial sem Novos Negócios');
 return{rpc,categories:categories.map(c=>String(c.id))};
}
async function firebaseLogin(email,password){
 const r=await http('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+FIREBASE_KEY,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})},'Autenticação Firebase');
 if(typeof r.idToken!=='string'||typeof r.localId!=='string')throw error('Firebase sem sessão');
 const headers={Authorization:'Bearer '+r.idToken,'Content-Type':'application/json'};
 // Verifica a autorização restrita ANTES de consultar qualquer carteira.
 const member=await http(API+'/dmFieldMembers/'+encodeURIComponent(r.localId),{headers},'Autorização do integrador',true);
 if(member?.fields?.authorized?.booleanValue!==true||member?.fields?.role?.stringValue!=='sync')throw error('Firebase: configure o perfil sync autorizado (não admin)');
 return {
  get:(name)=>http(API+'/'+name,{headers},'Leitura de integração Firebase',true),
  commit:(writes)=>http(API+':commit',{method:'POST',headers,body:JSON.stringify({writes})},'Gravação de integração Firebase')
 };
}
function projectPolls(polls,variable,owner,month,captured,allowPartial=false){
 // Roster vem APENAS da pesquisa desta carteira. O aplicativo cruza os PVs com seus cadastros.
 const codes=[...new Set((Array.isArray(polls)?polls:[]).flatMap(p=>Array.isArray(p?.clientes)?p.clientes.map(c=>String(c?.cod??'')):[]))];
 const {privateDetails,...snap}=buildSnapshot(polls,variable,owner,month,codes,DAY.format(new Date(captured)));
 snap.capturedAt=captured;validateSnapshot(snap);
 if(snap.roster.length!==200&&!allowPartial)throw error('Carteira incompleta; a base esperada atualmente é de 200 PVs');
 return {snap,privateDetails};
}
// Consulta a versão exata do arquivo publicada pela Karen, não confunde horário
// da leitura com data de atualização dos dados.
async function fetchKaren(){
 const commits=await http('https://api.github.com/repos/'+KAREN_REPO+'/commits?path='+encodeURIComponent(KAREN_PATH)+'&per_page=1',{headers:{Accept:'application/vnd.github+json','User-Agent':'DM-Field-Sync'}},'Data da fonte Big Bets');
 const c=commits?.[0],at=c?.commit?.committer?.date;
 if(!/^[a-f0-9]{40}$/i.test(c?.sha||'')||!Number.isFinite(Date.parse(at)))throw error('Big Bets sem versão identificada');
 const payload=await http('https://raw.githubusercontent.com/'+KAREN_REPO+'/'+c.sha+'/'+KAREN_PATH,{},'Arquivo Big Bets');
 return {payload,at:new Date(at).toISOString()};
}
function withPurchases(snapshot,karen,previous){
 // Nunca atualizar o carimbo do Rota Dev com uma consulta comercial.
 const result={...snapshot};delete result.purchaseFlags;delete result.purchaseMonth;delete result.purchaseUpdated;
 let use=null;
 if(previous?.purchaseMonth===snapshot.period&&previous.purchaseFlags&&Number.isFinite(Date.parse(previous.purchaseUpdated))){
  use={flags:Object.fromEntries(snapshot.roster.filter(p=>Array.isArray(previous.purchaseFlags[p])).map(p=>[p,previous.purchaseFlags[p]])),at:previous.purchaseUpdated};
 }
 if(karen){
  try{
   const p=project(karen.payload,snapshot.roster);
   if(p.month===snapshot.period&&p.flags.size&&(!use||Date.parse(karen.at)>=Date.parse(use.at)))use={flags:Object.fromEntries(p.flags),at:karen.at};
  }catch{/* Preserve latest valid data. */}
 }
 if(use){result.purchaseFlags=use.flags;result.purchaseMonth=result.period;result.purchaseUpdated=use.at;}
 validateSnapshot(result);return result;
}
function decodePrevious(old,owner,month){
 try{const v=JSON.parse(old?.fields?.payload?.stringValue||'null');if(v?.owner!==owner||v?.period!==month)return null;validateSnapshot(v);return v;}catch{return null;}
}
function purchasesOnlyWrite(old,snap){
 const generation=old?.fields?.generation?.stringValue,parts=old?.fields?.parts?.stringValue;
 if(!/^[a-f0-9]{64}$/.test(generation||'')||!/^\d{1,3}$/.test(parts||''))throw error('Metadados de integração inválidos; consulta anterior preservada');
 return write('dmFieldOfficial/'+key(snap.owner,snap.period),{owner:snap.owner,period:snap.period,payload:json(snap),generation,parts});
}
function shardDetails(details,max=600000){
 const chunks=[];let current={};for(const [pv,value] of Object.entries(details).sort(([a],[b])=>a.localeCompare(b))){
  if(bytes(json({[pv]:value}))>max)throw error('Resposta maior que limite seguro do Firebase');
  const candidate={...current,[pv]:value};
  if(bytes(json(candidate))>max){chunks.push(current);current={[pv]:value};}else current=candidate;
 }
 if(Object.keys(current).length)chunks.push(current);
 if(chunks.length>100)throw error('Detalhamento excede limite de armazenamento seguro');
 return chunks;
}
function write(path,data){
 return {update:{name:DB+'/'+path,fields:fields(data)},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]};
}
function prepareWrites(result,old){
 const {snap,privateDetails}=result,k=key(snap.owner,snap.period);
 const detailHash=sha(json(privateDetails)),parts=shardDetails(privateDetails);
 const publicFields={owner:snap.owner,period:snap.period,payload:json(snap),generation:detailHash,parts:String(parts.length)};
 const writes=[];
 if(old?.fields?.generation?.stringValue!==detailHash||old?.fields?.parts?.stringValue!==String(parts.length)){
  parts.forEach((p,i)=>writes.push(write('dmFieldOfficialDetails/'+k+'_'+String(i).padStart(2,'0'),{owner:snap.owner,period:snap.period,generation:detailHash,part:String(i),payload:json(p)})));
 }
 // Atualiza a data da consulta mesmo se não houve alteração. Sem replicar visitas locais.
 writes.push(write('dmFieldOfficial/'+k,publicFields));return writes;
}
async function main(env=process.env,now=new Date()){
 const required=['ROTA_EMAIL','ROTA_PASSWORD','DM_SYNC_EMAIL','DM_SYNC_PASSWORD'];
 if(required.some(k=>!env[k]))throw error('Configuração pendente: cadastre os quatro GitHub Actions Secrets');
 if(Boolean(env.ROTA_EMAIL_2)!==Boolean(env.ROTA_PASSWORD_2))throw error('Segunda conta oficial incompleta');
 const fb=await firebaseLogin(env.DM_SYNC_EMAIL,env.DM_SYNC_PASSWORD);
 const accounts=[[env.ROTA_EMAIL,env.ROTA_PASSWORD],...(env.ROTA_EMAIL_2?[[env.ROTA_EMAIL_2,env.ROTA_PASSWORD_2]]:[])];
 const month=DAY.format(now).slice(0,7),captured=now.toISOString();
 let karen=null;try{karen=await fetchKaren();console.log('Big Bets: versão da fonte identificada em '+karen.at+'.');}catch(e){console.warn('Big Bets indisponível; preservando os indicadores anteriores.');}
 const candidates=new Map(),conflicts=new Set(),confirmingAccounts=new Map();
 for(const [i,[email,password]] of accounts.entries()){
  const account='Conta Rota '+(i+1);
  try{const a=await officialLogin(email,password);console.log(account+': autenticação e perfil confirmados; '+a.categories.length+' categoria(s).');
  for(const cat of a.categories){try{
   const p=await a.rpc('minhas_pesquisas',{p_versoes:{},p_categoria:cat});
   const polls=Array.isArray(p?.pesquisas)?p.pesquisas:[];
   console.log(account+': '+polls.length+' pesquisa(s) retornada(s).');
   for(const poll of polls.slice(0,30)){
    const n=String(poll?.nome??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const aLabel=/rgyn\s*a/.test(n),bLabel=/rgyn\s*b/.test(n);
    const months=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    const monthOk=n.includes(months[Number(month.slice(5))-1])&&n.includes(month.slice(0,4));
    console.log(account+': pesquisa '+(aLabel?'RGYN A':bLabel?'RGYN B':'sem identificador RGYN')+'; mês '+(monthOk?'compatível':'diferente')+'; título '+(/spirit/.test(n)?'Spirits':/candies/.test(n)?'Candies':'outro')+'; lista '+(Array.isArray(poll?.clientes)?poll.clientes.length:'ausente')+'; respostas '+(Array.isArray(poll?.respostas)?poll.respostas.length:'ausentes')+'.');
   }
   let variable=null;try{variable=await a.rpc('minha_variavel',{p_mes:month,p_categoria:cat})}catch{}
   for(const owner of OWNERS){try{
    const x=projectPolls(p?.pesquisas,variable,owner,month,captured,owner===OWNERS[1]&&accounts.length===2);
    const prior=candidates.get(owner);
    // Never replace inconsistent results from two accounts with arbitrary data.
    if(prior){const signature=s=>json({roster:[...s.roster].sort(),pending:[...s.pending].sort(),returning:[...s.stages.returning].sort(),completed:[...s.stages.completed].sort(),unclassified:[...s.stages.unclassified].sort(),situations:s.situations});if(signature(prior.snap)!==signature(x.snap))conflicts.add(owner);}
    else candidates.set(owner,x);
    const confirmed=confirmingAccounts.get(owner)||new Set();confirmed.add(String(email).trim().toLowerCase());confirmingAccounts.set(owner,confirmed);
    console.log(account+': '+(owner===OWNERS[0]?'RGYN B':'RGYN A')+' aceita pela validação ('+x.snap.roster.length+' PVs).');
   }catch(e){
    const m=String(e?.message||'');
    const reason=m.includes('Carteira incompleta')?'base abaixo da esperada (200 PVs)':m.includes('não está disponível com lista e total')?'nenhuma pesquisa compatível':m.includes('carteira local não está disponível')?'lista indisponível':m.includes('divergentes')?'dados divergentes':m.includes('Detalhamento')||m.includes('Status oficial')?'detalhamento inválido':'validação não concluída';
    console.log(account+': '+(owner===OWNERS[0]?'RGYN B':'RGYN A')+' — '+reason+'.');
   }}
  }catch(e){console.warn('Consulta de uma categoria falhou; preservando dados anteriores.');}}
  }catch(e){const m=String(e?.message||'');const safe=/^(Autenticação Rota Dev|Consulta quem_sou|Rota Dev sem sessão|Conta oficial sem perfil autorizado|Conta oficial sem Novos Negócios)(?: indisponível| retornou formato inválido| \(HTTP \d{3}\))?$/.test(m);console.warn(account+': '+(safe?m:'consulta não concluída')+'; dados anteriores preservados.');}
 }
 const rotaOk=new Set(),commercialOk=new Set();
 for(const owner of OWNERS){const result=candidates.get(owner);
  try{const old=await fb.get('dmFieldOfficial/'+key(owner,month));
   const prior=decodePrevious(old,owner,month);
   // Em falha de Rota, ainda atualizar Big Bets se houver base anterior.
   // Preserva inclusive a data e os detalhes oficiais de visita.
   const partialUnconfirmed=!!result&&result.snap.roster.length<200&&(confirmingAccounts.get(owner)?.size||0)<2;
   if(!result||conflicts.has(owner)||partialUnconfirmed){
    if(prior&&karen){
     const next=withPurchases(prior,karen,prior);
     if(next.purchaseFlags&&next.purchaseUpdated===karen.at){
      if(json(next)!==json(prior))await fb.commit([purchasesOnlyWrite(old,next)]);
      commercialOk.add(owner);
     }
    }
    console.warn((owner===OWNERS[0]?'RGYN B':'RGYN A')+' não confirmada no Rota Dev.'+(conflicts.has(owner)?' Resultados divergentes entre contas.':partialUnconfirmed?' Base parcial sem concordância de duas contas distintas.':''));continue;
   }
   if(prior?.capturedAt&&Date.parse(prior.capturedAt)>Date.parse(captured))throw error('Consulta anterior mais recente preservada');
   result.snap=withPurchases(result.snap,karen,prior);
   await fb.commit(prepareWrites(result,old));rotaOk.add(owner);
   if(karen&&result.snap.purchaseFlags&&result.snap.purchaseUpdated===karen.at)commercialOk.add(owner);
   console.log((owner===OWNERS[0]?'RGYN B':'RGYN A')+': consulta confirmada no Firebase. '+result.snap.roster.length+'/200 PVs oficiais.'+(result.snap.roster.length<200?' Base parcial confirmada pelas duas contas; '+(200-result.snap.roster.length)+' PVs sem confirmação nesta fonte.':''));
  }catch(e){console.warn((owner===OWNERS[0]?'RGYN B':'RGYN A')+': não foi possível confirmar a gravação. '+e.message);}
 }
 console.log('Big Bets: '+commercialOk.size+'/2 carteiras confirmadas com a versão da fonte.');
 const expectedOwners=env.ROTA_EMAIL_2?OWNERS:[OWNERS[0]];
 if(expectedOwners.some(owner=>!rotaOk.has(owner)||!commercialOk.has(owner)))throw error('Sincronização parcial: Rota Dev '+rotaOk.size+'/2; Big Bets '+commercialOk.size+'/2. Últimas consultas válidas preservadas.');
 if(rotaOk.size!==OWNERS.length||commercialOk.size!==OWNERS.length){
  console.warn('RGYN B sincronizada; RGYN A pendente de acesso/consulta autorizada. Dados anteriores preservados quando disponíveis.');
 }else{
  console.log('Sincronização completa das duas carteiras.');
 }
}
module.exports={main,prepareWrites,projectPolls,shardDetails,key,withPurchases,purchasesOnlyWrite,decodePrevious};
if(require.main===module)main().catch(e=>{console.error('DM Field: '+e.message);process.exitCode=1;});



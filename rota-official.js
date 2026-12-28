/* Conector de leitura Rota Dev. A chave pública faz parte do app oficial.
   A senha nunca é armazenada. Sessão na aba somente com consentimento explícito.
   Não são chamadas funções de gravação, pesquisa, visita ou cadastro. */
(function(root){
'use strict';
const CONFIG={"url":"https://qenkaiybtjrpmzsmxukg.supabase.co","key":"sb_publishable_mkO664cCI8h2oxOni-JosQ_XUhlWmk4"};
const INTERVAL=60000, SESSION_KEY="dm-field-rota-session-v12";
const OWNERS=['André','João Victor'],MONTHS=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pv=v=>/^\d+$/.test(String(v??'').trim())?String(Number(v)):'';
const today=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-')};
// O Rota Dev distingue retorno pela situação registrada; não pelo simples fato de existir resposta.
const RETURN_STATES=new Set(['funcionario','ausente','fechado','noturno']);
const SITUATION_LABELS={falou:'Falou com o responsável',funcionario:'Somente funcionário',ausente:'Responsável ausente',fechado:'Fechado no momento',noturno:'Funciona à noite',novo_dono:'Trocou de dono',nao_existe:'Não existe neste endereço',recusou:'Não quis responder'};
const RETURN_PERIODS={manha:'De manhã',tarde:'À tarde',noite:'À noite',nao_sei:'Não informado'};
const safeText=(v,max=4000)=>typeof v==='string'?v.slice(0,max):typeof v==='number'||typeof v==='boolean'?String(v):'';
function projectOfficialResponse(g,questions){
 const raw=g.r&&typeof g.r==='object'&&!Array.isArray(g.r)?g.r:{};
 const situacao=typeof g.situacao==='string'&&g.situacao.trim()?g.situacao:typeof raw.situacao==='string'?raw.situacao:'';
 const stage=!situacao?'unclassified':RETURN_STATES.has(situacao)?'returning':'completed';
 const defs=new Map((Array.isArray(questions)?questions:[]).filter(q=>q&&typeof q.id==='string').map(q=>[q.id,q]));
 const labels={situacao:'Situação da chegada',volta_quando:'Melhor período para voltar',obs_chegada:'Observação da chegada',obs:'Observação',observacoes:'Observações'};
 const answerList=[];
 for(const [key,value] of Object.entries(raw)){
  if(!key||key.endsWith('_outro')||value==null||value===''||answerList.length>=100)continue;
  const q=defs.get(key)||{},id=key.toLowerCase();
  if(q.tipo==='foto'||/(?:foto|imagem|image|base64|token|senha|password|cpf|cnpj|gps|latitude|longitude)/i.test(id))continue;
  const answer=x=>{if(x==='outro'&&raw[key+'_outro']!=null)return 'Outro: '+safeText(raw[key+'_outro']);const opt=Array.isArray(q.ops)?q.ops.find(o=>Array.isArray(o)&&o[0]===x):null;return safeText(opt?.[1]??(key==='situacao'?SITUATION_LABELS[x]:key==='volta_quando'?RETURN_PERIODS[x]:undefined)??x)};
  const text=Array.isArray(value)?value.map(answer).filter(Boolean).join(', '):answer(value);
  if(text)answerList.push({label:safeText(q.c||q.t||labels[key]||key.replace(/_/g,' '),180),value:text.slice(0,4000)});
 }
 const obs=answerList.filter(x=>/observa|obs/i.test(x.label)).map(x=>x.value);
 return {stage,reason:Object.hasOwn(SITUATION_LABELS,situacao)?situacao:'',details:{stage,situation:SITUATION_LABELS[situacao]||safeText(situacao,120),returnPeriod:RETURN_PERIODS[raw.volta_quando]||safeText(raw.volta_quando,100),date:safeText(g.data,40),time:safeText(g.hora,30),at:safeText(g.quando,50),attempts:Number.isInteger(g.tentativas)&&g.tentativas>0?g.tentativas:null,observations:obs,answers:answerList}};
}
function buildSnapshot(polls,variable,owner,period,codes,captured=today()){
 if(!OWNERS.includes(owner)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('Carteira ou período inválido.');
 const expected=new Set(codes.map(pv).filter(Boolean));
 if(!expected.size)throw Error('A carteira local não está disponível.');
 const m=MONTHS[Number(period.slice(5))-1],year=period.slice(0,4),target=owner==='André'?/candies.*rgyn\s*b|rgyn\s*b.*candies/:/spirit[sz]?.*rgyn\s*a|rgyn\s*a.*spirit[sz]?/;
 let candidates=[];
 for(const p of Array.isArray(polls)?polls:[]){
  const name=norm(p?.nome);
  if(!target.test(name)||!name.includes(m)||!name.includes(year)||!Array.isArray(p.clientes)||!Array.isArray(p.respostas))continue;
  const roster=new Set(p.clientes.map(c=>pv(c.cod)));
  if(roster.has('')||roster.size<1||roster.size>200||roster.size!==p.clientes.length||![...roster].some(k=>expected.has(k)))continue;
  const done=new Set(),stages={returning:[],completed:[],unclassified:[]},situations={},privateDetails={};
  // A consulta oficial usa um registro por PV; em caso de repetição mantém o primeiro, como no portal.
  for(const r of p.respostas){const id=pv(r?.cod);if(!r?.r||!roster.has(id)||done.has(id))continue;done.add(id);const x=projectOfficialResponse(r,p.perguntas);stages[x.stage].push(id);if(x.reason)situations[id]=x.reason;privateDetails[id]=x.details;}

  // A variável é pessoal: nunca use o total de André para validar a pesquisa de João Victor.
  let aggregate={};
  if(owner==='André'&&variable?.mes===period&&Number(variable?.eu?.base)===roster.size&&Number.isInteger(Number(variable.eu.visitados))){
   if(done.size===Number(variable.eu.visitados))aggregate={candies:Number(variable.eu.candiesCobertura)||0,spirits:Number(variable.eu.spirits)||0,artd:Number(variable.eu.artd)||0};
  }
  candidates.push({format:'dm-rota-dev-v1',owner,period,captured,roster:[...roster],pending:[...roster].filter(k=>!done.has(k)),official:{total:roster.size,visits:done.size,...aggregate},stages,situations,privateDetails,source:'Rota Dev oficial — pesquisa autenticada; PVs não listados permanecem sem confirmação'});
 }
 if(!candidates.length)throw Error('A pesquisa de '+owner+' não está disponível com lista e total oficiais compatíveis nesta conta. Nenhum PV foi presumido.');
 if(candidates.some(x=>JSON.stringify(x.pending.slice().sort())!==JSON.stringify(candidates[0].pending.slice().sort())||['returning','completed','unclassified'].some(k=>JSON.stringify(x.stages[k].slice().sort())!==JSON.stringify(candidates[0].stages[k].slice().sort()))))throw Error('Há pesquisas divergentes para esta carteira; conferência manual necessária.');
 return candidates[0]
}
if(typeof module==='object'&&module.exports){module.exports={buildSnapshot,projectOfficialResponse};return}
const W=root,D=W.document,el=id=>D.getElementById(id),admin=()=>W.dmRole==='admin';
let accounts=new Map(),syncing=false,epoch=0,last=0,restoredUid='',activeUid='',lastResult='';
const currentUid=()=>W.dmCloud?.sellerRestoreIdentity?.()||'';
function saveSessions(){
 try{const uid=currentUid(),rows=[...accounts.entries()].filter(([,a])=>a.remember).map(([key,a])=>({key,session:a.session,categories:a.categories,name:a.name}));
 if(uid&&rows.length)W.sessionStorage.setItem(SESSION_KEY,JSON.stringify({uid,rows}));else W.sessionStorage.removeItem(SESSION_KEY);return true}catch{return false}
}
function restoreSessions(){
 const uid=currentUid();if(!uid||restoredUid===uid)return;restoredUid=uid;activeUid=uid;
 try{const saved=JSON.parse(W.sessionStorage.getItem(SESSION_KEY)||'null');if(!saved)return;if(saved.uid!==uid){W.sessionStorage.removeItem(SESSION_KEY);return}
 for(const row of saved.rows||[]){if(typeof row.key==='string'&&row.session?.access&&row.session?.refresh&&Number.isFinite(row.session.expires)&&Array.isArray(row.categories)&&row.categories.length)accounts.set(row.key,{...row,remember:true})}
 if(accounts.size){status('Restaurando conexão oficial desta aba…');sync(true)}}catch{try{W.sessionStorage.removeItem(SESSION_KEY)}catch{}}
}
function localTime(){return new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}

const status=t=>{if(el('dmRotaConnectionStatus'))el('dmRotaConnectionStatus').textContent=t};
async function api(path,body,token=null){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{const headers={apikey:CONFIG.key,'Content-Type':'application/json'};if(token){headers.Authorization='Bearer '+token;headers['Content-Profile']='rtm';headers['Accept-Profile']='rtm'}
 const r=await fetch(CONFIG.url+path,{method:'POST',body:JSON.stringify(body||{}),headers,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});if(!r.ok)throw Error(r.status===401?'Sessão oficial não autorizada ou expirada.':'Consulta oficial recusada ('+r.status+').');return await r.json()
 }finally{clearTimeout(timer)}
}
function makeSession(j){if(!j?.access_token||!j?.refresh_token)throw Error('O servidor oficial não forneceu sessão válida.');return {access:j.access_token,refresh:j.refresh_token,expires:Date.now()+(Number(j.expires_in)||3600)*1000}}
async function rpc(a,name,args,cat){
 if(!['quem_sou','minhas_pesquisas','minha_variavel'].includes(name))throw Error('Função de gravação bloqueada.');
 if(Date.now()>a.session.expires-60000){a.session=makeSession(await api('/auth/v1/token?grant_type=refresh_token',{refresh_token:a.session.refresh}));if(a.remember)saveSessions()}
 return api('/rest/v1/rpc/'+name,{...args,...(cat?{p_categoria:cat}:{})},a.session.access);
}
async function connect(){
 if(!admin())return status('Acesso administrativo necessário.');
 const email=el('dmRotaEmail').value.trim(),pass=el('dmRotaPassword').value,permission=el('dmRotaConsent').checked;el('dmRotaPassword').value='';
 if(!permission||!email||!pass)return status('Informe sua conta oficial e confirme a autorização para esta integração.');
 const remember=!!el('dmRotaRemember')?.checked,mark=epoch;el('dmRotaConnect').disabled=true;status('Validando acesso no servidor oficial do Rota Dev…');
 try{const a={session:makeSession(await api('/auth/v1/token?grant_type=password',{email,password:pass}))};const q=await rpc(a,'quem_sou',{});if(!admin()||epoch!==mark)return;if(q?.papel!=='desenvolvedor')throw Error('Esta integração exige uma conta oficial de desenvolvedor.');
 const cats=(Array.isArray(q.categorias)?q.categorias:[]).filter(c=>c?.id&&(c.id==='nn'||/novos/.test(norm(c.nome))));if(!cats.length)throw Error('A conta não possui categoria Novos Negócios.');
 a.categories=cats.map(c=>String(c.id));a.name=String(q.nome||q.login||'Conta autorizada');a.remember=remember;activeUid=currentUid();restoredUid=activeUid;accounts.set(String(q.login||email.toLowerCase()),a);saveSessions();el('dmRotaEmail').value='';status('Conta oficial conectada. Conferindo as carteiras autorizadas.');await sync(true)
 }catch(e){status('Não foi possível conectar: '+String(e.message||e))}finally{el('dmRotaConnect').disabled=false}
}
async function sync(force=true){
 if(!admin()||!accounts.size||syncing||(!force&&Date.now()-last<INTERVAL))return;
 const mark=epoch;syncing=true;last=Date.now();const month=el('routeMonth')?.value||today().slice(0,7),clients=W.dmCoverageClients?.()||[];let success=new Map(),errors=[];
 status('Consultando somente os dados oficiais autorizados…');
 try{for(const a of accounts.values()){for(const cat of a.categories){try{
 let variable=null;try{variable=await rpc(a,'minha_variavel',{p_mes:month},cat)}catch{}const j=await rpc(a,'minhas_pesquisas',{p_versoes:{}},cat);if(!admin()||epoch!==mark)return;
 for(const owner of OWNERS){try{const {privateDetails,...snap}=buildSnapshot(j?.pesquisas,variable,owner,month,clients.filter(c=>c.owner===owner).map(c=>c.pv));snap.capturedAt=new Date().toISOString();W.dmCoverage.importOfficial(snap);W.dmSaveOfficialDetails?.(owner,month,privateDetails);success.set(owner,{...snap.official,returning:snap.stages.returning.length,completed:snap.stages.completed.length,unclassified:snap.stages.unclassified.length});}catch(e){errors.push(String(e.message||e))}}
 }catch(e){errors.push(String(e.message||e));}}}
 if(admin()&&epoch===mark){lastResult=success.size?'Rota Dev · '+localTime()+' · '+[...success].map(([o,v])=>o+': '+v.visits+' com visita / '+(v.total-v.visits)+' sem visita · '+v.returning+' para voltar · '+v.completed+' feitas'+(v.unclassified?' · '+v.unclassified+' sem detalhe':'')).join(' · ')+(success.size<2?' · Outra carteira não confirmada nesta consulta.':''):'Rota Dev · Falha às '+localTime()+' · '+(errors[0]||'Confira o acesso e o período.')+' · Últimas listas preservadas.';
 status(lastResult+' Próxima consulta em até 1 minuto enquanto a aba estiver aberta e ativa.');W.dmCoverage?.setRotaStatus?.(lastResult);}

 }finally{syncing=false}
}
function disconnect(){epoch++;accounts.clear();last=0;saveSessions();lastResult='Rota Dev desconectado · dados da última consulta';W.dmCoverage?.setRotaStatus?.(lastResult);status('Sessões oficiais encerradas neste painel. As listas consultadas continuam salvas no DM Field.');if(el('dmRotaPassword'))el('dmRotaPassword').value=''}
function auth(){if(el('dmRotaConnectBox'))el('dmRotaConnectBox').hidden=!admin();if(!admin()){if(accounts.size)disconnect();return}
 const uid=currentUid();if(activeUid&&uid&&activeUid!==uid){disconnect();restoredUid='';activeUid=''}
 if(uid)restoreSessions();if(!accounts.size){W.dmCoverage?.setRotaStatus?.('Rota Dev · conexão não ativa; lista da última consulta. Conecte sua conta em Integrações e localização.')}
}
W.dmRotaOfficial={sync,disconnect};
if(el('dmRotaConnect')){el('dmRotaConnect').onclick=connect;el('dmRotaDisconnect').onclick=disconnect;el('dmRotaSyncNow').onclick=()=>{if(!accounts.size)status('Conecte uma conta oficial primeiro.');else sync(true)}}
W.addEventListener('dm-cloud-status',auth);D.addEventListener('visibilitychange',()=>{if(!D.hidden)sync(true)});W.addEventListener('focus',()=>{if(!D.hidden)sync(false)});W.addEventListener('online',()=>sync(true));setInterval(()=>{if(!D.hidden)sync(false)},INTERVAL);auth();
})(typeof window==='undefined'?globalThis:window);

/* Conector de leitura Rota Dev. A chave pública faz parte do app oficial.
   A senha vai diretamente ao Supabase oficial e nunca é armazenada; sessões ficam em memória.
   Não são chamadas funções de gravação, pesquisa, visita ou cadastro. */
(function(root){
'use strict';
const CONFIG={"url":"https://qenkaiybtjrpmzsmxukg.supabase.co","key":"sb_publishable_mkO664cCI8h2oxOni-JosQ_XUhlWmk4"};
const OWNERS=['André','João Victor'],MONTHS=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pv=v=>/^\d+$/.test(String(v??'').trim())?String(Number(v)):'';
const today=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-')};
function buildSnapshot(polls,variable,owner,period,codes,captured=today()){
 if(!OWNERS.includes(owner)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('Carteira ou período inválido.');
 const expected=new Set(codes.map(pv).filter(Boolean));
 if(expected.size!==200)throw Error('A carteira local precisa ter os 200 códigos oficiais únicos.');
 if(variable?.mes!==period||variable?.eu?.base!==200||!Number.isInteger(variable.eu.visitados)||variable.eu.visitados<0||variable.eu.visitados>200)throw Error('A variável oficial não confirmou o mês e a base de 200 clientes.');
 const m=MONTHS[Number(period.slice(5))-1],year=period.slice(0,4),target=owner==='André'?/candies.*rgyn\s*b|rgyn\s*b.*candies/:/spirits?.*rgyn\s*a|rgyn\s*a.*spirits?/;
 let candidates=[];
 for(const p of Array.isArray(polls)?polls:[]){
  const name=norm(p?.nome);
  if(!target.test(name)||!name.includes(m)||!name.includes(year)||!Array.isArray(p.clientes)||!Array.isArray(p.respostas))continue;
  const roster=new Set(p.clientes.map(c=>pv(c.cod)));
  if(roster.has('')||roster.size!==expected.size||![...expected].every(k=>roster.has(k)))continue;
  const done=new Set(p.respostas.filter(r=>r&&r.r&&roster.has(pv(r.cod))).map(r=>pv(r.cod)));
  if(done.size!==variable.eu.visitados)continue;
  candidates.push({format:'dm-rota-dev-v1',owner,period,captured,roster:[...roster],pending:[...roster].filter(k=>!done.has(k)),official:{total:200,visits:done.size,candies:Number(variable.eu.candiesCobertura)||0,spirits:Number(variable.eu.spirits)||0,artd:Number(variable.eu.artd)||0},source:'Rota Dev oficial — leitura autenticada'});
 }
 if(!candidates.length)throw Error('A pesquisa de '+owner+' não está disponível com lista e total oficiais compatíveis nesta conta. Nenhum PV foi presumido.');
 if(candidates.some(x=>JSON.stringify(x.pending.slice().sort())!==JSON.stringify(candidates[0].pending.slice().sort())))throw Error('Há pesquisas divergentes para esta carteira; conferência manual necessária.');
 return candidates[0]
}
if(typeof module==='object'&&module.exports){module.exports={buildSnapshot};return}
const W=root,D=W.document,el=id=>D.getElementById(id),admin=()=>W.dmRole==='admin';
let accounts=new Map(),syncing=false,epoch=0,last=0;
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
 if(Date.now()>a.session.expires-60000)a.session=makeSession(await api('/auth/v1/token?grant_type=refresh_token',{refresh_token:a.session.refresh}));
 return api('/rest/v1/rpc/'+name,{...args,...(cat?{p_categoria:cat}:{})},a.session.access);
}
async function connect(){
 if(!admin())return status('Acesso administrativo necessário.');
 const email=el('dmRotaEmail').value.trim(),pass=el('dmRotaPassword').value,permission=el('dmRotaConsent').checked;el('dmRotaPassword').value='';
 if(!permission||!email||!pass)return status('Informe sua conta oficial e confirme a autorização para esta integração.');
 const mark=epoch;el('dmRotaConnect').disabled=true;status('Validando acesso no servidor oficial do Rota Dev…');
 try{const a={session:makeSession(await api('/auth/v1/token?grant_type=password',{email,password:pass}))};const q=await rpc(a,'quem_sou',{});if(!admin()||epoch!==mark)return;if(q?.papel!=='desenvolvedor')throw Error('Esta integração exige uma conta oficial de desenvolvedor.');
 const cats=(Array.isArray(q.categorias)?q.categorias:[]).filter(c=>c?.id&&(c.id==='nn'||/novos/.test(norm(c.nome))));if(!cats.length)throw Error('A conta não possui categoria Novos Negócios.');
 a.categories=cats.map(c=>String(c.id));a.name=String(q.nome||q.login||'Conta autorizada');accounts.set(String(q.login||email.toLowerCase()),a);el('dmRotaEmail').value='';status('Conta oficial conectada. Conferindo as carteiras autorizadas.');await sync(true)
 }catch(e){status('Não foi possível conectar: '+String(e.message||e))}finally{el('dmRotaConnect').disabled=false}
}
async function sync(force=true){
 if(!admin()||!accounts.size||syncing||(!force&&Date.now()-last<300000))return;
 const mark=epoch;syncing=true;last=Date.now();const month=el('routeMonth')?.value||today().slice(0,7),clients=W.dmCoverageClients?.()||[];let success=new Set(),errors=[];
 status('Consultando somente os dados oficiais autorizados…');
 try{for(const a of accounts.values()){for(const cat of a.categories){try{
 const variable=await rpc(a,'minha_variavel',{p_mes:month},cat),j=await rpc(a,'minhas_pesquisas',{p_versoes:{}},cat);if(!admin()||epoch!==mark)return;
 for(const owner of OWNERS){try{const snap=buildSnapshot(j?.pesquisas,variable,owner,month,clients.filter(c=>c.owner===owner).map(c=>c.pv));W.dmCoverage.importOfficial(snap);success.add(owner)}catch(e){errors.push(String(e.message||e))}}
 }catch(e){errors.push(String(e.message||e));}}}
 if(admin()&&epoch===mark)status(success.size?'Atualização oficial confirmada: '+[...success].join(', ')+'. '+(success.size<2?'A outra carteira exige acesso oficial autorizado. ':'')+'Próxima consulta em até 5 minutos com o DM Field aberto.':'Nenhuma lista oficial atualizada. '+(errors[0]||'Confira o acesso e o período.')+' As listas anteriores foram preservadas.');
 }finally{syncing=false}
}
function disconnect(){epoch++;accounts.clear();last=0;status('Sessões oficiais encerradas neste painel. As listas consultadas continuam no dispositivo.');if(el('dmRotaPassword'))el('dmRotaPassword').value=''}
function auth(){if(el('dmRotaConnectBox'))el('dmRotaConnectBox').hidden=!admin();if(!admin()&&accounts.size)disconnect()}
W.dmRotaOfficial={sync,disconnect};
if(el('dmRotaConnect')){el('dmRotaConnect').onclick=connect;el('dmRotaDisconnect').onclick=disconnect;el('dmRotaSyncNow').onclick=()=>{if(!accounts.size)status('Conecte uma conta oficial primeiro.');else sync(true)}}
W.addEventListener('dm-cloud-status',auth);D.addEventListener('visibilitychange',()=>{if(!D.hidden)sync(true)});setInterval(()=>{if(!D.hidden)sync(false)},300000);auth();
})(typeof window==='undefined'?globalThis:window);

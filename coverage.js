/* DM Field — indicadores externos de compra e visitação Rota Dev (somente RGYN B). */
(function(root){
'use strict';
const KEYS=['PERFETTI TT','CAMPARI','DREHER','APEROL','ARTD KO'];
const MONTHS=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const PV=v=>/^\d+$/.test(String(v??'').trim())?String(Number(v)).trim():'';
function period(label){
 const m=String(label??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/^([a-z]+)\s*\/\s*(\d{2}|\d{4})$/);
 if(!m||!MONTHS.includes(m[1]))return null;
 return (m[2].length===2?'20'+m[2]:m[2])+'-'+String(MONTHS.indexOf(m[1])+1).padStart(2,'0');
}
function project(payload,codes){
 const month=period(payload?.MES_LABEL),group=payload?.COV_GRUPO?.NOVOS_NEG;
 if(!month||payload?.FONTES?.venda!==true||!Array.isArray(group)||!KEYS.every(k=>group.includes(k))||!payload.CLIENT_ROSTER||!payload.COBERTOS||!Object.keys(payload.CLIENT_ROSTER).length)throw Error('Painel sem dados comerciais válidos');
 const wanted=new Set(codes.map(PV).filter(Boolean)), flags=new Map();
 for(const [route,rows] of Object.entries(payload.CLIENT_ROSTER)){
  if(!Array.isArray(rows))throw Error('Cadastro inválido');
  const coverage=KEYS.map(k=>{const r=payload.COBERTOS[route]?.[k];if(r!==undefined&&!Array.isArray(r))throw Error('Cobertura inválida');return new Set((r||[]).map(PV))});
  for(const row of rows){const id=PV(row?.[0]);if(!wanted.has(id))continue;
   const prior=flags.get(id)||[false,false,false,false,false];flags.set(id,prior.map((v,i)=>v||coverage[i].has(id)));
  }
 }
 return {month,flags};
}
function validateSnapshot(v){
 if(v?.format!=='dm-rota-dev-v1'||v.owner!=='André'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period)||!/^\d{4}-\d{2}-\d{2}$/.test(v.captured)||!Array.isArray(v.roster)||!Array.isArray(v.pending))throw Error('Arquivo de visitação inválido');
 const roster=new Set(v.roster.map(PV)),pending=new Set(v.pending.map(PV));
 if(roster.has('')||pending.has('')||roster.size!==200||roster.size!==v.roster.length||pending.size!==v.pending.length||![...pending].every(p=>roster.has(p))||v.official?.visits!==roster.size-pending.size||v.official?.total!==200)throw Error('Base oficial ou total de visitas divergente');
 const purchaseFlags=new Map();
 if(v.purchaseFlags!==undefined){
  if(typeof v.purchaseFlags!=='object'||Array.isArray(v.purchaseFlags)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.purchaseMonth)||!/^[0-9TZ:+.\-]{10,40}$/.test(v.purchaseUpdated))throw Error('Indicadores comerciais inválidos');
  for(const [id,flags] of Object.entries(v.purchaseFlags)){if(!roster.has(PV(id))||!Array.isArray(flags)||flags.length!==5||flags.some(x=>typeof x!=='boolean'))throw Error('Indicador comercial inválido');purchaseFlags.set(PV(id),flags);}
 }
 return {month:v.period,date:v.captured,roster,pending,purchaseFlags,purchaseMonth:v.purchaseMonth,purchaseUpdated:v.purchaseUpdated};
}
function categories(flags){return flags?{candies:flags[0],spirits:flags.slice(1,4).some(Boolean),artd:flags[4]}:null;}
if(typeof module==='object'&&module.exports){module.exports={PV,period,project,validateSnapshot,categories};return;}
const W=root,D=W.document;
const el=id=>D.getElementById(id);
const authorized=()=>W.dmRole==='admin'||W.dmRole==='operator';
const admin=()=>W.dmRole==='admin';
const isB=c=>c?.owner==='André';
let data=null,snapshot=null,request=null,lastAttempt=0,stale=false,message='Entre no DM Field para consultar os indicadores.';
const base='https://karenoliveiragyn2-stack.github.io/desempenho/';
const paths=['frontend/data/','data/'];
function report(){if(el('dmCoveragePanel'))el('dmCoveragePanel').hidden=!authorized();if(el('dmCoverageImport'))el('dmCoverageImport').hidden=!admin();if(el('dmCoverageStatus'))el('dmCoverageStatus').textContent=message+(snapshot?' · Rota Dev: '+snapshot.date+' ('+(snapshot.roster.size-snapshot.pending.size)+' visitados, '+snapshot.pending.size+' pendentes).':'');}
function rerender(){report();if(typeof W.renderAll==='function')W.renderAll();}
function currentCodes(){return (W.dmCoverageClients?.()||[]).filter(isB).map(c=>c.pv);}
function purchase(c,m){if(!authorized()||!isB(c))return null;if(data?.month===m)return data.flags.get(PV(c.pv))||null;if(admin()&&snapshot?.purchaseMonth===m)return snapshot.purchaseFlags.get(PV(c.pv))||null;return null;}
function official(c,m){if(!admin()||!isB(c)||snapshot?.month!==m||!snapshot.roster.has(PV(c.pv)))return null;return snapshot.pending.has(PV(c.pv))?'pending':'done';}
function badge(label,state){return '<span class="dmCovChip '+(state===true?'yes':state===false?'no':'unknown')+'">'+label+(state===true?' · compra':state===false?' · sem compra':' · sem dados')+'</span>';}
function badgeHtml(c,m){if(!authorized()||!isB(c))return '';const raw=purchase(c,m),cat=categories(raw),v=official(c,m);
 const brands=raw?['Campari','Dreher','Aperol'].filter((_,i)=>raw[i+1]).join(', '):'';
 return '<div class="dmCovBlock"><div class="dmCovChips">'+badge('Candies / Perfetti',cat?.candies)+badge('Spirits',cat?.spirits)+badge('ARTD',cat?.artd)+'</div>'+
 (brands?'<small>Indicadores Spirits: '+brands+'</small>':'')+
 (cat?.candies&&cat?.spirits&&cat?.artd?'<small class="dmCovLead">Compra nas três categorias — conferir qualificação da variável.</small>':'')+
 (v?'<small class="dmCovVisit '+(v==='done'?'yes':'no')+'">Rota Dev: '+(v==='done'?'visitado':'pendente')+' · '+snapshot.date+'</small>':'')+
 (raw&&data?.month!==m&&snapshot?.purchaseMonth===m?'<small>Compra: arquivo de referência do painel '+snapshot.purchaseUpdated.slice(0,10).split('-').reverse().join('/')+'.</small>':'')+
 (stale&&raw&&data?.month===m?'<small>Última consulta disponível; atualização falhou.</small>':'')+'</div>';
}
function matches(c,m){const f=el('dmCoverageFilter')?.value||'all';if(!authorized()||f==='all')return true;if(!isB(c))return false;
 const v=official(c,m),x=categories(purchase(c,m));
 if(f==='rotaPending')return v==='pending';
 if(f==='rotaDone')return v==='done';
 if(f==='rotaUnknown')return v===null;
 if(f==='unknown')return !x;
 if(!x)return false;
 return f==='candies'?!x.candies:f==='spirits'?!x.spirits:f==='artd'?!x.artd:f==='allBuy'?x.candies&&x.spirits&&x.artd:true;
}
async function json(url,signal){const r=await fetch(url,{cache:'no-cache',credentials:'omit',referrerPolicy:'no-referrer',signal});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
async function refresh(force=false){
 if(!authorized()||request||(!force&&(Date.now()-lastAttempt<900000)))return;
 const controller=new AbortController();request=controller;lastAttempt=Date.now();message='Consultando painel comercial…';report();
 const timer=setTimeout(()=>controller.abort(),18000);
 try{
  let next=null;
  for(const p of paths){
   try{next=project(await json(base+p+'payload.json',controller.signal),currentCodes());break;}
   catch(e){if(controller.signal.aborted)throw e;}
  }
  if(!next)throw Error('Painel não disponível');
  if(!authorized())return;
  data=next;stale=false;message='Compra no painel '+next.month+' · consultado '+new Date().toLocaleString('pt-BR')+'. Não comprova cobertura qualificada.';
 }catch(e){if(authorized()){stale=!!data;message=data?'Falha na atualização. Exibindo a última consulta de '+data.month+'.':'Painel indisponível. Nenhum indicador presumido.';}}
 finally{clearTimeout(timer);if(request===controller)request=null;rerender();}
}
function authChanged(){
 if(!authorized()){if(request)request.abort();data=null;snapshot=null;stale=false;lastAttempt=0;message='Entre no DM Field para consultar os indicadores.';reset();rerender();return;}
 if(!admin()&&snapshot){snapshot=null;reset();rerender();}
 report();refresh();
}
function reset(){if(el('dmCoverageFilter'))el('dmCoverageFilter').value='all';}
W.dmCoverage={badgeHtml,matches,reset,refresh};
const panel=el('dmCoveragePanel');
if(panel){
 el('dmCoverageRefresh').addEventListener('click',()=>refresh(true));
 el('dmCoverageFilter').addEventListener('change',()=>{if(el('dmCoverageFilter').value!=='all')el('routeStatus').value='all';W.renderRoute?.();});
 el('dmCoverageFile').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file||!admin())return;
  try{const next=validateSnapshot(JSON.parse(await file.text()));if(!admin())return;snapshot=next;el('dmCoverageFilter').value='rotaPending';el('routeStatus').value='all';rerender();}
  catch(err){message='Importação recusada: '+String(err.message);report();}
  finally{e.target.value='';}
 });
 el('dmCoverageClear').addEventListener('click',()=>{snapshot=null;reset();rerender()});
}
W.addEventListener('dm-cloud-status',authChanged);
D.addEventListener('visibilitychange',()=>{if(!D.hidden)refresh()});
setInterval(()=>{if(!D.hidden)refresh()},900000);
if(authorized())authChanged();else report();
})(typeof window==='undefined'?globalThis:window);

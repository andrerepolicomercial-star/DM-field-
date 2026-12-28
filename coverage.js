/* DM Field — leitura dos indicadores de compra nas DUAS carteiras, snapshots oficiais privados. */
(function(root){
'use strict';
const KEYS=['PERFETTI TT','CAMPARI','DREHER','APEROL','ARTD KO'],OWNERS=['André','João Victor'];
const MONTHS=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const stamp=v=>typeof v?.capturedAt==='string'&&Number.isFinite(Date.parse(v.capturedAt))?Date.parse(v.capturedAt):Date.parse((v?.captured||'1970-01-01')+'T00:00:00-03:00')||0;
const PV=v=>/^\d+$/.test(String(v??'').trim())?String(Number(v)).trim():'';
function period(label){const m=String(label??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/^([a-z]+)\s*\/\s*(\d{2}|\d{4})$/);return m&&MONTHS.includes(m[1])?(m[2].length===2?'20'+m[2]:m[2])+'-'+String(MONTHS.indexOf(m[1])+1).padStart(2,'0'):null}
function project(payload,codes){
 const month=period(payload?.MES_LABEL),group=payload?.COV_GRUPO?.NOVOS_NEG;
 if(!month||payload?.FONTES?.venda!==true||!Array.isArray(group)||!KEYS.every(k=>group.includes(k))||!payload.CLIENT_ROSTER||!payload.COBERTOS||!Object.keys(payload.CLIENT_ROSTER).length)throw Error('Painel sem dados comerciais válidos');
 const covKeys=[...new Set([...KEYS,...(Array.isArray(payload.COV_GRUPO.ICS_GC)?payload.COV_GRUPO.ICS_GC:[])])].filter(k=>typeof k==='string');
 const volumeKeys=Array.isArray(payload.COV_GRUPO.VOLUME)?payload.COV_GRUPO.VOLUME.filter(k=>typeof k==='string'):[];
 const wanted=new Set(codes.map(PV).filter(Boolean)),flags=new Map(),allCoverage=new Map(),volume=new Map();
 const ksSegments=new Set(['LANCHONETE','RESTAURANTE','BOTECO','PADARIAS']);
 for(const [route,rows] of Object.entries(payload.CLIENT_ROSTER)){
  if(!Array.isArray(rows))throw Error('Cadastro inválido');
  const cov=covKeys.map(k=>{const r=payload.COBERTOS[route]?.[k];if(r!==undefined&&!Array.isArray(r))throw Error('Cobertura inválida');return new Set((r||[]).map(PV))});
  for(const row of rows){
   const id=PV(row?.[0]);if(!wanted.has(id))continue;
   const prior=allCoverage.get(id)||{};const next={...prior};
   covKeys.forEach((k,i)=>{const eligible=k!=='KS TT'||ksSegments.has(String(payload.SEGS?.[row[2]]||'').toUpperCase());const v=eligible?cov[i].has(id):null;next[k]=prior[k]===true||v===true?true:prior[k]===false||v===false?false:null;});
   allCoverage.set(id,next);flags.set(id,KEYS.map(k=>next[k]===true));
   const raw=payload.VOLUME_CLIENTE?.[route]?.[id],prev=volume.get(id)||{},curr={...prev};
   volumeKeys.forEach((k,i)=>{const v=raw?.[i];if(!Array.isArray(v)||v.length<4||v.slice(0,4).some(n=>typeof n!=='number'||!Number.isFinite(n))||![0,1,2].includes(v[3]))return;const priorVol=curr[k];if(priorVol==='ambiguous')return;if(priorVol&&JSON.stringify(priorVol)!==JSON.stringify(v.slice(0,4)))curr[k]='ambiguous';else curr[k]=v.slice(0,4);});
   volume.set(id,curr);
  }
 }
 return {month,flags,allCoverage,volume,coverageKeys:covKeys,volumeKeys};
}
function summarizeClients(clients,getPurchase,getOfficial,getOrigin){
 const unique=new Map();for(const c of clients){const id=PV(c.pv);if(id&&!unique.has(id))unique.set(id,c);}
 const commercial=[...unique.values()].map(c=>getPurchase(c)).filter(x=>Array.isArray(x)&&x.length===KEYS.length);
 const known=commercial.length,visit=clients.map(c=>getOfficial(c)),officialKnown=visit.filter(v=>v==='done'||v==='pending').length;
 return {total:clients.length,unique:unique.size,known,missing:unique.size-known,
  candies:commercial.filter(x=>categories(x).candies).length,spirits:commercial.filter(x=>categories(x).spirits).length,artd:commercial.filter(x=>categories(x).artd).length,
  brands:KEYS.map((name,i)=>({name,covered:commercial.filter(x=>x[i]===true).length,eligible:known})),
  allThree:commercial.filter(x=>{const y=categories(x);return y.candies&&y.spirits&&y.artd}).length,
  official:visit.filter(v=>v==='done').length,officialPending:visit.filter(v=>v==='pending').length,officialKnown,officialUnknown:clients.length-officialKnown,
  shared:clients.filter(c=>{const source=getOrigin(c);return source&&source.owner!==c.owner}).length};
}
function validateSnapshot(v){
 if(v?.format!=='dm-rota-dev-v1'||!OWNERS.includes(v.owner)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period)||!/^\d{4}-\d{2}-\d{2}$/.test(v.captured)||!Array.isArray(v.roster)||!Array.isArray(v.pending))throw Error('Arquivo de visitação inválido');
 const roster=new Set(v.roster.map(PV)),pending=new Set(v.pending.map(PV));
 if(roster.has('')||pending.has('')||roster.size<1||roster.size>200||roster.size!==v.roster.length||pending.size!==v.pending.length||![...pending].every(p=>roster.has(p))||v.official?.visits!==roster.size-pending.size||v.official?.total!==roster.size)throw Error('Base oficial ou total de visitas divergente');
 const stage=new Map(),situations=new Map(),validReasons=new Set(['falou','funcionario','ausente','fechado','noturno','novo_dono','nao_existe','recusou']);
 for(const id of pending)stage.set(id,'unvisited');
 if(v.stages!==undefined){
  if(!v.stages||typeof v.stages!=='object')throw Error('Detalhamento oficial inválido');
  for(const k of ['returning','completed','unclassified']){
   if(!Array.isArray(v.stages[k]))throw Error('Detalhamento oficial incompleto');
   for(const id0 of v.stages[k]){const id=PV(id0);if(!roster.has(id)||stage.has(id))throw Error('Status oficial por PV divergente');stage.set(id,k);}
  }
  if(stage.size!==roster.size)throw Error('Detalhamento oficial não cobre a lista');
 }else for(const id of roster)if(!stage.has(id))stage.set(id,'unclassified');
 for(const [id0,v0] of Object.entries(v.situations||{})){const id=PV(id0);if(roster.has(id)&&!pending.has(id)&&validReasons.has(v0))situations.set(id,v0);}
 const purchaseFlags=new Map();
 if(v.purchaseFlags!==undefined){if(typeof v.purchaseFlags!=='object'||Array.isArray(v.purchaseFlags)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.purchaseMonth)||!/^[0-9TZ:+.\-]{10,40}$/.test(v.purchaseUpdated))throw Error('Indicadores comerciais inválidos');for(const [id,flags] of Object.entries(v.purchaseFlags)){if(!roster.has(PV(id))||!Array.isArray(flags)||flags.length!==5||flags.some(x=>typeof x!=='boolean'))throw Error('Indicador comercial inválido');purchaseFlags.set(PV(id),flags)}}
 const variable={};for(const k of ['candies','spirits','artd']){const n=v.official?.[k];if(Number.isInteger(n)&&n>=0&&n<=roster.size)variable[k]=n;}
 return {owner:v.owner,month:v.period,date:v.captured,at:v.capturedAt||v.captured,roster,pending,stage,situations,variable,purchaseFlags,purchaseMonth:v.purchaseMonth,purchaseUpdated:v.purchaseUpdated};
}
function categories(flags){return flags?{candies:flags[0],spirits:flags.slice(1,4).some(Boolean),artd:flags[4]}:null}
if(typeof module==='object'&&module.exports){module.exports={PV,period,project,validateSnapshot,categories,summarizeClients};return}
const W=root,D=W.document,el=id=>D.getElementById(id),authorized=()=>['admin','operator','viewer'].includes(W.dmRole),admin=()=>W.dmRole==='admin',validClient=c=>OWNERS.includes(c?.owner),storageKey='dm-field-official-rota-v2';
let workerSnapshots={},workerMetadata={},workerDetails={},workerError='',workerReceived=false;
let clientSignature='',data=null,snapshots=new Map(),rawSnapshots={},request=null,lastAttempt=0,stale=false,message='Entre no DM Field para consultar os indicadores.',storageMessage='',restored=false,rotaStatus='Rota Dev · conexão não ativa; lista da última consulta.';
const base='https://karenoliveiragyn2-stack.github.io/desempenho/',paths=['frontend/data/','data/'];
const karenRepo='karenoliveiragyn2-stack/desempenho',karenPath='frontend/data/payload.json';
function currentClients(){return (W.dmCoverageClients?.()||[]).filter(validClient)}
function currentCodes(){return currentClients().map(c=>c.pv)}
function snapshotKey(owner,m){return owner+'|'+m}
function matchesRoster(s){const keys=new Set(currentClients().filter(c=>c.owner===s.owner).map(c=>PV(c.pv)).filter(Boolean));return [...s.roster].some(x=>keys.has(x))}
function report(){if(el('dmCoveragePanel'))el('dmCoveragePanel').hidden=!authorized();if(el('dmCoverageImport'))el('dmCoverageImport').hidden=!admin();if(el('dmCoverageStatus'))el('dmCoverageStatus').textContent=message+(snapshots.size?' · '+[...snapshots.values()].map(s=>s.owner+' '+s.month+': '+(s.roster.size-s.pending.size)+' visitados / '+s.pending.size+' pendentes, consulta '+(s.at.includes('T')?new Date(s.at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):s.date)).join(' · '):'')+(storageMessage?' · '+storageMessage:'');if(el('dmRotaLiveStatus')){
 const m=el('routeMonth')?.value||new Date().toISOString().slice(0,7),owner=W.dmCurrentRouteOwner?.(),list=Object.values(workerSnapshots).filter(v=>v.period===m&&(!owner||v.owner===owner)),latest=[...snapshots.values()].filter(s=>s.month===m&&(!owner||s.owner===owner)).map(s=>s.at||s.date).filter(Boolean).sort().at(-1);
 const fmt=t=>t.includes('T')?new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):t;
 const cloud=list.sort((a,b)=>stamp(b)-stamp(a))[0];
 if(!authorized())el('dmRotaLiveStatus').textContent='Aguardando conexão à nuvem.';
 else if(cloud){const delayed=Date.now()-stamp(cloud)>15*60000;el('dmRotaLiveStatus').textContent='Rota Dev · '+(delayed?'sincronização em atraso':'consulta automática na nuvem')+' · '+fmt(cloud.capturedAt)+' · '+(delayed?'última consulta disponível':'sem depender do computador')+(workerError?' · conexão à nuvem indisponível':'');}
 else el('dmRotaLiveStatus').textContent='Rota Dev · integração em nuvem '+(workerError?'ainda não habilitada ou indisponível':workerReceived?'aguardando a primeira execução':'conectando')+(latest?' · lista anterior de '+fmt(latest):'')+(admin()?' · '+rotaStatus:'');
 }}
function rerender(){report();W.renderAll?.()}
function stored(){try{const r=JSON.parse(localStorage.getItem(storageKey)||'{}');return r&&typeof r==='object'&&!Array.isArray(r)?r:{}}catch{return {}}}
function restore(){
 if(!authorized()||!currentClients().length)return false;
 const cloudRaw={};for(const c of currentClients())for(const [k,v] of Object.entries(c.dmOfficialSnapshots||{})){if(v?.owner===c.owner&&(!cloudRaw[k]||stamp(v)>=stamp(cloudRaw[k])))cloudRaw[k]=v;}
 const localRaw=admin()?stored():{},merged={...cloudRaw};for(const [k,v] of Object.entries(localRaw)){if(!merged[k]||stamp(v)>stamp(merged[k]))merged[k]=v;}
 for(const [k,v] of Object.entries(workerSnapshots)){if(!merged[k]||stamp(v)>=stamp(merged[k])){const old=merged[k];merged[k]=!v.purchaseFlags&&old?.purchaseFlags?{...v,purchaseFlags:old.purchaseFlags,purchaseMonth:old.purchaseMonth,purchaseUpdated:old.purchaseUpdated}:v;}}
 const fingerprint=JSON.stringify(merged)+'|'+currentClients().map(c=>c.owner+'|'+c.pv).sort().join(';');
 if(restored===fingerprint)return false;restored=fingerprint;rawSnapshots={};snapshots=new Map();
 for(const v of Object.values(merged)){try{const next=validateSnapshot(v);if(matchesRoster(next)){const k=snapshotKey(next.owner,next.month);rawSnapshots[k]=v;snapshots.set(k,next)}}catch{}}
 storageMessage=Object.keys(cloudRaw).length?'Listas compartilhadas no armazenamento do DM Field.':snapshots.size?'Lista local recuperada; envie para a nuvem ao sincronizar.':'';
 return true;
}
function accept(raw){
 if(raw?.privateDetails){const {privateDetails,...publicSnapshot}=raw;raw=publicSnapshot;}
 if(!admin())throw Error('Use o dispositivo administrador para importar dados oficiais.');
 const next=validateSnapshot(raw);if(!matchesRoster(next))throw Error('Nenhum PV desta lista corresponde à carteira local.');const k=snapshotKey(next.owner,next.month),old=rawSnapshots[k];
 if(old&&stamp(old)>stamp(raw))throw Error('Já existe uma lista mais recente para esta carteira.');
 if(!raw.purchaseFlags&&old?.purchaseFlags&&old.purchaseMonth===raw.period)raw={...raw,purchaseFlags:old.purchaseFlags,purchaseMonth:old.purchaseMonth,purchaseUpdated:old.purchaseUpdated};
 const substantive=v=>JSON.stringify({...v,captured:undefined,capturedAt:undefined});
 if(old&&substantive(old)===substantive(raw)&&stamp(raw)-stamp(old)<300000){return next;}
 const nextRaw={...rawSnapshots,[k]:raw};localStorage.setItem(storageKey,JSON.stringify(nextRaw));rawSnapshots=nextRaw;snapshots.set(k,validateSnapshot(raw));
 const result=W.dmSaveOfficialSnapshots?.([raw]);storageMessage=result?'Lista armazenada na carteira; envio à nuvem sujeito à confirmação.':'Lista salva neste dispositivo.';
 rerender();return next;
}
function importBundle(value){const list=value?.format==='dm-rota-dev-bundle-v1'?value.snapshots:[value];if(!Array.isArray(list)||!list.length)throw Error('Arquivo oficial sem listas.');for(const v of list){const x=validateSnapshot(v);if(!matchesRoster(x))throw Error('Nenhum PV correspondente em '+x.owner);}
 for(const v of list)accept(v);return list.length;}
function hasSnapshot(owner,m){return authorized()&&snapshots.has(snapshotKey(owner,m))}
function sourceSnapshot(c,m){
 if(!authorized()||!validClient(c))return null;const id=PV(c.pv),own=snapshots.get(snapshotKey(c.owner,m));if(own?.roster.has(id))return own;
 // Same actual PV, not just similar name; both owners must have it in the local base.
 const inOther=currentClients().find(x=>x.owner!==c.owner&&PV(x.pv)===id);
 if(inOther){const shared=snapshots.get(snapshotKey(inOther.owner,m));if(shared?.roster.has(id))return shared}return null;
}
function purchase(c,m){if(!authorized()||!validClient(c))return null;const id=PV(c.pv),refs=[...snapshots.values()].filter(s=>s.purchaseMonth===m&&s.purchaseFlags.size&&s.roster.has(id)).sort((a,b)=>Date.parse(b.purchaseUpdated)-Date.parse(a.purchaseUpdated)),ref=refs[0];if(data?.month===m&&(!ref||(data.sourceAt&&Date.parse(data.sourceAt)>=Date.parse(ref.purchaseUpdated))))return data.flags.get(id)||null;if(ref)return ref.purchaseFlags.get(id)||null;return data?.month===m?data.flags.get(id)||null:null}
function official(c,m){const s=sourceSnapshot(c,m);return s?s.pending.has(PV(c.pv))?'pending':'done':null}
function officialStage(c,m){return sourceSnapshot(c,m)?.stage.get(PV(c.pv))||null}
function officialSituation(c,m){return sourceSnapshot(c,m)?.situations.get(PV(c.pv))||null}
function officialOrigin(c,m){const s=sourceSnapshot(c,m);return s?(s.owner===c.owner?'Rota Dev':'PV compartilhado · '+s.owner):null}

function badge(label,state,compact){return '<span class="dmCovChip '+(state===true?'yes':state===false?'no':'unknown')+'">'+(compact?(state===true?'✓ ':state===false?'× ':'— ')+label:label+(state===true?' · compra':state===false?' · sem compra':' · sem dados'))+'</span>'}
function badgeHtml(c,m,compact=false){if(!authorized()||!validClient(c))return '';const raw=purchase(c,m),cat=categories(raw),v=official(c,m),s=sourceSnapshot(c,m);const brands=raw?['Campari','Dreher','Aperol'].filter((_,i)=>raw[i+1]).join(', '):'';
 return '<div class="dmCovBlock"><div class="dmCovChips">'+badge('Candies',cat?.candies,compact)+badge('Spiritz',cat?.spirits,compact)+badge('ARTD',cat?.artd,compact)+'</div>'+(compact?'':(brands?'<small>Indicadores Spiritz: '+brands+'</small>':'')+(cat?.candies&&cat?.spirits&&cat?.artd?'<small class="dmCovLead">Compra nas três categorias — conferir qualificação da variável.</small>':'')+(v?'<small class="dmCovVisit '+(v==='done'?'yes':'no')+'">'+officialOrigin(c,m)+': '+(v==='done'?'visitado':'pendente')+' · '+s.date+'</small>':'')+(raw&&data?.month!==m?'<small>Indicador no arquivo de referência.</small>':'')+(stale&&raw&&data?.month===m?'<small>Última consulta disponível; atualização falhou.</small>':'') )+'</div>'}
function matches(c,m){const f=el('dmCoverageFilter')?.value||'all';if(!authorized()||f==='all')return true;if(!validClient(c))return false;const v=official(c,m),x=categories(purchase(c,m));if(f==='rotaPending')return v==='pending';if(f==='rotaDone')return v==='done';if(f==='rotaUnknown')return v===null;if(f==='unknown')return !x;if(!x)return false;return f==='candies'?!x.candies:f==='spirits'?!x.spirits:f==='artd'?!x.artd:f==='allBuy'?x.candies&&x.spirits&&x.artd:true}
async function json(url,signal){const r=await fetch(url,{cache:'no-cache',credentials:'omit',referrerPolicy:'no-referrer',signal});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
async function refresh(force=false){const sig=currentCodes().slice().sort().join(';');if(sig!==clientSignature){clientSignature=sig;force=true;}if(!authorized()||!sig||request||(!force&&Date.now()-lastAttempt<300000))return;const controller=new AbortController();request=controller;lastAttempt=Date.now();message='Consultando painel comercial…';report();const timer=setTimeout(()=>controller.abort(),28000);try{
 let next=null,sourceAt=null;
 // Identifica a versão real da fonte. Se a consulta da versão falhar, mantém
 // o fallback público sem atribuir ao arquivo a hora em que foi baixado.
 try{const list=await json('https://api.github.com/repos/'+karenRepo+'/commits?path='+encodeURIComponent(karenPath)+'&per_page=1',controller.signal),c=list?.[0],at=c?.commit?.committer?.date;if(!/^[a-f0-9]{40}$/i.test(c?.sha||'')||!Number.isFinite(Date.parse(at)))throw Error('Versão indisponível');next=project(await json('https://raw.githubusercontent.com/'+karenRepo+'/'+c.sha+'/'+karenPath,controller.signal),currentCodes());sourceAt=new Date(at).toISOString();}catch(e){if(controller.signal.aborted)throw e}
 if(!next)for(const p of paths){try{next=project(await json(base+p+'payload.json',controller.signal),currentCodes());break}catch(e){if(controller.signal.aborted)throw e}}
 if(!next)throw Error('Painel não disponível');if(!authorized())return;
 if(data?.month===next.month&&data.sourceAt&&(!sourceAt||Date.parse(sourceAt)<Date.parse(data.sourceAt))){stale=true;message='Versão anterior verificada mantida. A fonte não confirmou versão mais recente.';return}
 data={...next,sourceAt,updatedAt:new Date().toISOString()};stale=false;message='Compras no painel '+next.month+' · '+next.flags.size+' PVs encontrados · '+(sourceAt?'arquivo publicado '+new Date(sourceAt).toLocaleString('pt-BR'):'data de publicação não confirmada')+'. Não comprova cobertura qualificada.';
 }catch(e){if(authorized()){stale=!!data;message=data?'Falha na atualização. Última consulta de '+data.month+'.':'Painel indisponível. Nenhum indicador presumido.'}}finally{clearTimeout(timer);if(request===controller)request=null;rerender()}}
function reset(){if(el('dmCoverageFilter'))el('dmCoverageFilter').value='all'}
function authChanged(){if(!admin())workerDetails={};if(!authorized()){if(request)request.abort();data=null;snapshots.clear();rawSnapshots={};workerSnapshots={};workerMetadata={};workerDetails={};workerError='';workerReceived=false;restored=false;storageMessage='';stale=false;lastAttempt=0;message='Entre no DM Field para consultar os indicadores.';reset();rerender();return}if(restore())rerender();if(admin()&&W.dmCloud?.canRestoreSellerDirectory?.()){try{W.dmSaveOfficialSnapshots?.(Object.entries(rawSnapshots).filter(([k,v])=>!workerSnapshots[k]||stamp(v)>stamp(workerSnapshots[k])).map(([,v])=>v))}catch{}}report();refresh()}
function dashboardSummary(owner,m,subset){
 const full=currentClients().filter(c=>owner==='all'||c.owner===owner),c=Array.isArray(subset)?subset.filter(x=>validClient(x)&&(owner==='all'||x.owner===owner)):full;
 const x=summarizeClients(c,t=>purchase(t,m),t=>official(t,m),t=>sourceSnapshot(t,m)),ids=[...new Set(c.map(t=>PV(t.pv)).filter(Boolean))];
 const live=data?.month===m,refDates=[...snapshots.values()].filter(t=>t.purchaseMonth===m&&t.purchaseFlags.size).map(t=>t.purchaseUpdated).filter(Boolean).sort();
 const dates=[...new Set(c.map(t=>sourceSnapshot(t,m)?.date).filter(Boolean))].sort();
 const filtered=c.length!==full.length,vars=[];
 if(!filtered)for(const o of OWNERS){if(owner!=='all'&&owner!==o)continue;const sn=snapshots.get(snapshotKey(o,m));if(sn&&Object.keys(sn.variable).length)vars.push({owner:o,base:sn.roster.size,date:sn.date,...sn.variable});}
 const extras=live?data.coverageKeys.filter(k=>!KEYS.includes(k)).map(name=>{let eligible=0,covered=0,ineligible=0;for(const id of ids){const v=data.allCoverage.get(id)?.[name];if(v===true||v===false){eligible++;if(v)covered++;}else if(v===null)ineligible++;}return{name,eligible,covered,ineligible,unknown:ids.length-eligible-ineligible}}):[];
 const volume=live?data.volumeKeys.map(name=>{let known=0,met=0,pace=0,behind=0,ambiguous=0;for(const id of ids){const v=data.volume.get(id)?.[name];if(v==='ambiguous'){ambiguous++;continue;}if(Array.isArray(v)){known++;if(v[3]===2)met++;else if(v[3]===1)pace++;else behind++;}}return{name,known,met,pace,behind,ambiguous,unknown:ids.length-known-ambiguous};}):[];
 const stages=c.map(t=>officialStage(t,m)),verifiedDates=[...refDates,...(live&&data.sourceAt?[data.sourceAt]:[])].sort(),verifiedAt=verifiedDates.at(-1)||null;return {...x,returning:stages.filter(v=>v==='returning').length,completed:stages.filter(v=>v==='completed').length,unclassified:stages.filter(v=>v==='unclassified').length,month:m,commercialSource:x.known&&verifiedAt?'snapshot':live?(stale?'stale':'live'):x.known?'snapshot':'none',commercialAt:verifiedAt||(live?data.updatedAt:null),officialDates:dates,variables:vars,filtered,extras,volume};
}
function setWorkerSnapshots(rows,error=''){
 if(!authorized())return;workerError=error;workerReceived=!error;
 if(!error){const next={},meta={};
  for(const row of Array.isArray(rows)?rows:[]){try{const v=JSON.parse(row.payload);if(v.privateDetails||v.owner!==row.owner||v.period!==row.period||!v.capturedAt||!Number.isFinite(Date.parse(v.capturedAt))||typeof row.generation!=='string')continue;validateSnapshot(v);const k=snapshotKey(v.owner,v.period);next[k]=v;meta[k]=row.generation;}catch{}}
  workerSnapshots=next;workerMetadata=meta;
 }
 restore();rerender();
}
function setWorkerDetails(rows){if(!admin()){workerDetails={};return;}const next={};
 for(const row of Array.isArray(rows)?rows:[]){try{const k=snapshotKey(row.owner,row.period),d=JSON.parse(row.payload);if(!d||typeof d!=='object'||Array.isArray(d))continue;const byGen=next[k]??={};Object.assign(byGen[row.generation]??={},d);}catch{}}
 workerDetails=next;W.renderAll?.();
}
function workerDetail(c,m){if(!admin())return null;const s=sourceSnapshot(c,m);if(!s)return null;const k=snapshotKey(s.owner,m),v=workerSnapshots[k];if(!v||s.at!==v.capturedAt)return null;return workerDetails[k]?.[workerMetadata[k]]?.[PV(c.pv)]||null;}
function workerIsSource(c,m){const s=sourceSnapshot(c,m),v=s&&workerSnapshots[snapshotKey(s.owner,m)];return !!(v&&s.at===v.capturedAt);}
W.dmCoverage={setWorkerSnapshots,setWorkerDetails,workerDetail,workerIsSource,setRotaStatus(t){rotaStatus=t;report()},badgeHtml,matches,reset,refresh,officialStatus:official,officialStage,officialSituation,officialOrigin,hasSnapshot,importOfficial:accept,importBundle,exportOfficial:()=>admin()?Object.values(rawSnapshots):[],purchase,summary:dashboardSummary};

if(el('dmCoveragePanel')){el('dmCoverageRefresh').onclick=()=>{refresh(true);W.dmRotaOfficial?.sync?.()};el('dmCoverageFilter').onchange=()=>{W.renderRoute?.()};el('dmCoverageFile').onchange=async e=>{const f=e.target.files?.[0];if(!f||!admin())return;try{importBundle(JSON.parse(await f.text()));el('routeStatus').value='pending';W.dmFacets?.setStatus('pending');reset();W.renderRoute?.()}catch(err){storageMessage='Importação recusada: '+String(err.message);report()}finally{e.target.value=''}};el('dmCoverageClear').onclick=()=>{if(!admin()||!confirm('Remover as listas oficiais salvas neste dispositivo? Os registros de visita permanecem.'))return;try{localStorage.removeItem(storageKey)}catch{}rawSnapshots={};snapshots.clear();storageMessage='Listas removidas.';reset();restore();rerender()}}
W.addEventListener('dm-cloud-status',authChanged);D.addEventListener('visibilitychange',()=>{if(!D.hidden)refresh()});setInterval(()=>{if(!D.hidden)refresh()},300000);if(authorized())authChanged();else report();
})(typeof window==='undefined'?globalThis:window);

/* DM Field — leitura dos indicadores de compra nas DUAS carteiras, snapshots oficiais privados. */
(function(root){
'use strict';
const KEYS=['PERFETTI TT','CAMPARI','DREHER','APEROL','ARTD KO'],OWNERS=['André','João Victor'];
const MONTHS=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const PV=v=>/^\d+$/.test(String(v??'').trim())?String(Number(v)).trim():'';
function period(label){const m=String(label??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/^([a-z]+)\s*\/\s*(\d{2}|\d{4})$/);return m&&MONTHS.includes(m[1])?(m[2].length===2?'20'+m[2]:m[2])+'-'+String(MONTHS.indexOf(m[1])+1).padStart(2,'0'):null}
function project(payload,codes){
 const month=period(payload?.MES_LABEL),group=payload?.COV_GRUPO?.NOVOS_NEG;
 if(!month||payload?.FONTES?.venda!==true||!Array.isArray(group)||!KEYS.every(k=>group.includes(k))||!payload.CLIENT_ROSTER||!payload.COBERTOS||!Object.keys(payload.CLIENT_ROSTER).length)throw Error('Painel sem dados comerciais válidos');
 const wanted=new Set(codes.map(PV).filter(Boolean)),flags=new Map();
 for(const [route,rows] of Object.entries(payload.CLIENT_ROSTER)){if(!Array.isArray(rows))throw Error('Cadastro inválido');const coverage=KEYS.map(k=>{const r=payload.COBERTOS[route]?.[k];if(r!==undefined&&!Array.isArray(r))throw Error('Cobertura inválida');return new Set((r||[]).map(PV))});
  for(const row of rows){const id=PV(row?.[0]);if(!wanted.has(id))continue;const prior=flags.get(id)||[false,false,false,false,false];flags.set(id,prior.map((v,i)=>v||coverage[i].has(id)));}
 }
 return {month,flags};
}
function validateSnapshot(v){
 if(v?.format!=='dm-rota-dev-v1'||!OWNERS.includes(v.owner)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period)||!/^\d{4}-\d{2}-\d{2}$/.test(v.captured)||!Array.isArray(v.roster)||!Array.isArray(v.pending))throw Error('Arquivo de visitação inválido');
 const roster=new Set(v.roster.map(PV)),pending=new Set(v.pending.map(PV));
 if(roster.has('')||pending.has('')||roster.size<1||roster.size>200||roster.size!==v.roster.length||pending.size!==v.pending.length||![...pending].every(p=>roster.has(p))||v.official?.visits!==roster.size-pending.size||v.official?.total!==roster.size)throw Error('Base oficial ou total de visitas divergente');
 const purchaseFlags=new Map();
 if(v.purchaseFlags!==undefined){if(typeof v.purchaseFlags!=='object'||Array.isArray(v.purchaseFlags)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.purchaseMonth)||!/^[0-9TZ:+.\-]{10,40}$/.test(v.purchaseUpdated))throw Error('Indicadores comerciais inválidos');for(const [id,flags] of Object.entries(v.purchaseFlags)){if(!roster.has(PV(id))||!Array.isArray(flags)||flags.length!==5||flags.some(x=>typeof x!=='boolean'))throw Error('Indicador comercial inválido');purchaseFlags.set(PV(id),flags)}}
 return {owner:v.owner,month:v.period,date:v.captured,roster,pending,purchaseFlags,purchaseMonth:v.purchaseMonth,purchaseUpdated:v.purchaseUpdated};
}
function categories(flags){return flags?{candies:flags[0],spirits:flags.slice(1,4).some(Boolean),artd:flags[4]}:null}
if(typeof module==='object'&&module.exports){module.exports={PV,period,project,validateSnapshot,categories};return}
const W=root,D=W.document,el=id=>D.getElementById(id),authorized=()=>['admin','operator'].includes(W.dmRole),admin=()=>W.dmRole==='admin',validClient=c=>OWNERS.includes(c?.owner),storageKey='dm-field-official-rota-v2';
let clientSignature='',data=null,snapshots=new Map(),rawSnapshots={},request=null,lastAttempt=0,stale=false,message='Entre no DM Field para consultar os indicadores.',storageMessage='',restored=false;
const base='https://karenoliveiragyn2-stack.github.io/desempenho/',paths=['frontend/data/','data/'];
function currentClients(){return (W.dmCoverageClients?.()||[]).filter(validClient)}
function currentCodes(){return currentClients().map(c=>c.pv)}
function snapshotKey(owner,m){return owner+'|'+m}
function matchesRoster(s){const keys=new Set(currentClients().filter(c=>c.owner===s.owner).map(c=>PV(c.pv)).filter(Boolean));return [...s.roster].some(x=>keys.has(x))}
function report(){if(el('dmCoveragePanel'))el('dmCoveragePanel').hidden=!authorized();if(el('dmCoverageImport'))el('dmCoverageImport').hidden=!admin();if(el('dmCoverageStatus'))el('dmCoverageStatus').textContent=message+(snapshots.size?' · '+[...snapshots.values()].map(s=>s.owner+' '+s.month+': '+(s.roster.size-s.pending.size)+' visitados / '+s.pending.size+' pendentes, consulta '+s.date).join(' · '):'')+(storageMessage?' · '+storageMessage:'');}
function rerender(){report();W.renderAll?.()}
function stored(){try{const r=JSON.parse(localStorage.getItem(storageKey)||'{}');return r&&typeof r==='object'&&!Array.isArray(r)?r:{}}catch{return {}}}
function restore(){
 if(!authorized()||!currentClients().length)return false;
 const cloudRaw={};for(const c of currentClients())for(const [k,v] of Object.entries(c.dmOfficialSnapshots||{})){if(v?.owner===c.owner&&(!cloudRaw[k]||String(v.captured)>=String(cloudRaw[k].captured)))cloudRaw[k]=v;}
 const localRaw=admin()?stored():{},merged={...localRaw,...cloudRaw};
 const fingerprint=JSON.stringify(merged)+'|'+currentClients().map(c=>c.owner+'|'+c.pv).sort().join(';');
 if(restored===fingerprint)return false;restored=fingerprint;rawSnapshots={};snapshots=new Map();
 for(const v of Object.values(merged)){try{const next=validateSnapshot(v);if(matchesRoster(next)){const k=snapshotKey(next.owner,next.month);rawSnapshots[k]=v;snapshots.set(k,next)}}catch{}}
 storageMessage=Object.keys(cloudRaw).length?'Listas compartilhadas no armazenamento do DM Field.':snapshots.size?'Lista local recuperada; envie para a nuvem ao sincronizar.':'';
 return true;
}
function accept(raw){
 if(!admin())throw Error('Use o dispositivo administrador para importar dados oficiais.');
 const next=validateSnapshot(raw);if(!matchesRoster(next))throw Error('Nenhum PV desta lista corresponde à carteira local.');const k=snapshotKey(next.owner,next.month),old=rawSnapshots[k];
 if(old&&String(old.captured)>String(raw.captured))throw Error('Já existe uma lista mais recente para esta carteira.');
 if(!raw.purchaseFlags&&old?.purchaseFlags&&old.purchaseMonth===raw.period)raw={...raw,purchaseFlags:old.purchaseFlags,purchaseMonth:old.purchaseMonth,purchaseUpdated:old.purchaseUpdated};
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
function purchase(c,m){if(!authorized()||!validClient(c))return null;const id=PV(c.pv);if(data?.month===m&&data.flags.has(id))return data.flags.get(id);for(const s of snapshots.values())if(s.purchaseMonth===m&&s.purchaseFlags.has(id))return s.purchaseFlags.get(id);return null}
function official(c,m){const s=sourceSnapshot(c,m);return s?s.pending.has(PV(c.pv))?'pending':'done':null}
function officialOrigin(c,m){const s=sourceSnapshot(c,m);return s?(s.owner===c.owner?'Rota Dev':'PV compartilhado · '+s.owner):null}

function badge(label,state,compact){return '<span class="dmCovChip '+(state===true?'yes':state===false?'no':'unknown')+'">'+(compact?(state===true?'✓ ':state===false?'× ':'— ')+label:label+(state===true?' · compra':state===false?' · sem compra':' · sem dados'))+'</span>'}
function badgeHtml(c,m,compact=false){if(!authorized()||!validClient(c))return '';const raw=purchase(c,m),cat=categories(raw),v=official(c,m),s=sourceSnapshot(c,m);const brands=raw?['Campari','Dreher','Aperol'].filter((_,i)=>raw[i+1]).join(', '):'';
 return '<div class="dmCovBlock"><div class="dmCovChips">'+badge('Candies',cat?.candies,compact)+badge('Spiritz',cat?.spirits,compact)+badge('ARTD',cat?.artd,compact)+'</div>'+(compact?'':(brands?'<small>Indicadores Spiritz: '+brands+'</small>':'')+(cat?.candies&&cat?.spirits&&cat?.artd?'<small class="dmCovLead">Compra nas três categorias — conferir qualificação da variável.</small>':'')+(v?'<small class="dmCovVisit '+(v==='done'?'yes':'no')+'">'+officialOrigin(c,m)+': '+(v==='done'?'visitado':'pendente')+' · '+s.date+'</small>':'')+(raw&&data?.month!==m?'<small>Indicador no arquivo de referência.</small>':'')+(stale&&raw&&data?.month===m?'<small>Última consulta disponível; atualização falhou.</small>':'') )+'</div>'}
function matches(c,m){const f=el('dmCoverageFilter')?.value||'all';if(!authorized()||f==='all')return true;if(!validClient(c))return false;const v=official(c,m),x=categories(purchase(c,m));if(f==='rotaPending')return v==='pending';if(f==='rotaDone')return v==='done';if(f==='rotaUnknown')return v===null;if(f==='unknown')return !x;if(!x)return false;return f==='candies'?!x.candies:f==='spirits'?!x.spirits:f==='artd'?!x.artd:f==='allBuy'?x.candies&&x.spirits&&x.artd:true}
async function json(url,signal){const r=await fetch(url,{cache:'no-cache',credentials:'omit',referrerPolicy:'no-referrer',signal});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
async function refresh(force=false){const sig=currentCodes().slice().sort().join(';');if(sig!==clientSignature){clientSignature=sig;force=true;}if(!authorized()||!sig||request||(!force&&Date.now()-lastAttempt<900000))return;const controller=new AbortController();request=controller;lastAttempt=Date.now();message='Consultando painel comercial…';report();const timer=setTimeout(()=>controller.abort(),18000);try{let next=null;for(const p of paths){try{next=project(await json(base+p+'payload.json',controller.signal),currentCodes());break}catch(e){if(controller.signal.aborted)throw e}}if(!next)throw Error('Painel não disponível');if(!authorized())return;data=next;stale=false;message='Compras no painel '+next.month+' · '+next.flags.size+' PVs encontrados · '+new Date().toLocaleString('pt-BR')+'. Não comprova cobertura qualificada.';}catch(e){if(authorized()){stale=!!data;message=data?'Falha na atualização. Última consulta de '+data.month+'.':'Painel indisponível. Nenhum indicador presumido.'}}finally{clearTimeout(timer);if(request===controller)request=null;rerender()}}
function reset(){if(el('dmCoverageFilter'))el('dmCoverageFilter').value='all'}
function authChanged(){if(!authorized()){if(request)request.abort();data=null;snapshots.clear();rawSnapshots={};restored=false;storageMessage='';stale=false;lastAttempt=0;message='Entre no DM Field para consultar os indicadores.';reset();rerender();return}if(restore())rerender();if(admin()&&W.dmCloud?.canRestoreSellerDirectory?.()){try{W.dmSaveOfficialSnapshots?.(Object.values(rawSnapshots))}catch{}}report();refresh()}
W.dmCoverage={badgeHtml,matches,reset,refresh,officialStatus:official,officialOrigin,hasSnapshot,importOfficial:accept,importBundle,exportOfficial:()=>admin()?Object.values(rawSnapshots):[],purchase,summary(owner,m){const c=currentClients().filter(c=>owner==='all'||c.owner===owner),known=c.filter(x=>purchase(x,m));return{total:c.length,known:known.length,candies:known.filter(x=>categories(purchase(x,m)).candies).length,spirits:known.filter(x=>categories(purchase(x,m)).spirits).length,artd:known.filter(x=>categories(purchase(x,m)).artd).length,official:c.filter(x=>official(x,m)==='done').length,officialKnown:c.filter(x=>official(x,m)!==null).length,shared:c.filter(x=>{const s=sourceSnapshot(x,m);return s&&s.owner!==x.owner}).length}}};
if(el('dmCoveragePanel')){el('dmCoverageRefresh').onclick=()=>{refresh(true);W.dmRotaOfficial?.sync?.()};el('dmCoverageFilter').onchange=()=>{W.renderRoute?.()};el('dmCoverageFile').onchange=async e=>{const f=e.target.files?.[0];if(!f||!admin())return;try{importBundle(JSON.parse(await f.text()));el('routeStatus').value='pending';reset();W.renderRoute?.()}catch(err){storageMessage='Importação recusada: '+String(err.message);report()}finally{e.target.value=''}};el('dmCoverageClear').onclick=()=>{if(!admin()||!confirm('Remover as listas oficiais salvas neste dispositivo? Os registros de visita permanecem.'))return;try{localStorage.removeItem(storageKey)}catch{}rawSnapshots={};snapshots.clear();storageMessage='Listas removidas.';reset();restore();rerender()}}
W.addEventListener('dm-cloud-status',authChanged);D.addEventListener('visibilitychange',()=>{if(!D.hidden)refresh()});setInterval(()=>{if(!D.hidden)refresh()},900000);if(authorized())authChanged();else report();
})(typeof window==='undefined'?globalThis:window);

/* DM Field: projeção de visitas com correções imutáveis. Não altera o Rota Dev. */
(function(root){
'use strict';
const isChange=r=>r&&r.dmChange&&['edit','delete','reset'].includes(r.dmChange.kind);
const isSame=(a,b)=>a?.client===b?.client&&a?.owner===b?.owner;
const month=r=>String(r?.date||'').slice(0,7);
const id=r=>String(r?.id||'');
const validDate=x=>/^\d{4}-\d{2}-\d{2}T/.test(String(x||''))&&Number.isFinite(Date.parse(x));
function compare(a,b){return String(a.dmChange.at).localeCompare(String(b.dmChange.at))||id(a).localeCompare(id(b))}
function clean(r){const {dmChange,dmEditedAt,dmEditedBy,dmEventId,...rest}=r;return rest}
function project(rows){
 const active=new Map(),seen=new Set(),audit=[];
 for(const r of rows||[]){if(!r||!id(r)||seen.has(id(r)))continue;seen.add(id(r));if(!r.dmChange)active.set(id(r),r);}
 const events=(rows||[]).filter(r=>isChange(r)&&id(r)&&validDate(r.dmChange.at)).slice().sort(compare),processed=new Set();
 for(const r of events){
  if(processed.has(id(r))||active.has(id(r)))continue;processed.add(id(r));
  const ch=r.dmChange,stamp={dmEditedAt:ch.at,dmEditedBy:String(ch.actor||'Operador autorizado'),dmEventId:id(r)};
  if(ch.kind==='edit'||ch.kind==='delete'){
    const target=active.get(String(ch.target||''));if(!target||!isSame(r,target))continue;
    if(ch.kind==='delete')active.delete(id(target));
    else if(r.att==='Sim'||r.att==='Não'){
     active.set(id(target),{...clean(r),id:id(target),...stamp,createdAt:target.createdAt||r.createdAt,dmNoVisit:r.att==='Não'&&!!r.dmNoVisit});
    }else continue;
    audit.push({...r,dmApplied:true});
  }else{
    if(r.att!=='Não'||!Array.isArray(ch.targets)||!/^\d{4}-\d{2}$/.test(month(r)))continue;
    const targets=[...new Set(ch.targets.map(String))];
    let removed=0;
    for(const k of targets){const target=active.get(k);if(target&&isSame(r,target)&&month(target)===month(r)){active.delete(k);removed++;}}
    active.set(id(r),{...clean(r),...stamp,dmNoVisit:true,dmReset:!!ch.resetExisting});
    audit.push({...r,dmApplied:true,dmRemovedCount:removed});
  }
 }
 return {active:[...active.values()],audit:audit.slice().reverse()};
}
function change(visit,kind,options={}){
 if(!['edit','delete','reset'].includes(kind)||!visit?.client||!visit?.owner||!options.id||!validDate(options.at))throw Error('Correção inválida');
 if(kind==='reset'&&visit.att!=='Não')throw Error('Não atendimento necessário');
 const base=clean(visit);
 const meta={kind,at:options.at,actor:String(options.actor||'Operador autorizado')};
 if(kind==='reset'){meta.targets=[...new Set((options.targets||[]).map(String))];meta.resetExisting=!!options.resetExisting;}
 else {meta.target=id(visit);if(!meta.target)throw Error('Visita original necessária');}
 return {...base,id:String(options.id),dmChange:meta};
}
const api={project,change,isChange,countsAsVisit:v=>!!v&&!v.dmNoVisit};
if(typeof module==='object'&&module.exports)module.exports=api;else root.dmVisitLedger=api;
})(typeof window==='object'?window:globalThis);
